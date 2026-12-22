import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import { IndexedDbHrRepository } from '../src/infrastructure/db/indexedDb'
import {
  assemble,
  splitOptions,
  toggleChoice,
  compareLines,
  ruleDraft,
  reviewRules,
} from '../src/modules/contracts/rules'
import { startLetter, reviewLetter, renderText } from '../src/modules/contracts/model'
import { checkBook } from '../src/modules/contracts/repository'
import { authority } from '../src/modules/operations/planningReview'

const repo = new IndexedDbHrRepository()
await repo.initialize()
const api = repo.letters()
const before = await repo.exportDatabase()
const existing = before.data.policyDocuments.find((d) => d.id === 'WORK-RULES-202610')!
const text = existing.contents
assert.equal((text.match(/^\s*(법정·기본|회사보호|300인\+ IT)\s+제\d+조\(/gm) ?? []).length, 95)
assert.deepEqual(toggleChoice(['교대근로'], '잘 모르겠음'), ['잘 모르겠음'])
assert.deepEqual(toggleChoice(['해당 없음'], '승급(호봉)'), ['승급(호봉)'])
const checks = reviewRules(
  text,
  ['교대근로', '가족수당', '작업용품 직원 부담', '2주 단위 탄력적 근로시간제'],
  25,
)
for (const label of [
  '근로자 특성에 따른 환경 개선',
  '교대근로',
  '가족수당',
  '작업용품 직원 부담',
  '2주 단위 탄력적 근로시간제',
])
  assert.equal(checks.find((c) => c.label === label)?.ok, false, label)
assert.equal(checks.find((c) => c.label === '회사 지급일')?.ok, true)
assert.equal(reviewRules(text, [], 13).find((c) => c.label === '회사 지급일')?.ok, false)
const parts = splitOptions(text)
assert.equal(assemble(parts), text)
assert.equal(parts.filter((p) => p.name).length, 6)
const ai = parts.find((p) => p.name === '생성형 AI 사용')!
ai.on = false
const changed = assemble(parts)
assert(!changed.includes('제18조(생성형 AI 사용)'))
assert(changed.includes('제19조(개인정보 및 모니터링)'))
assert(compareLines(text, changed).some((d) => d.before.includes('제18조')))
ai.on = true
assert.deepEqual(compareLines(text, assemble(parts)), [])
const extra = assemble([
  ...parts,
  { id: 'custom', name: '항목', body: '사내 기준', on: true, custom: true },
])
assert(extra.indexOf('[추가 조항 · 항목]') > extra.indexOf('제95조('))
assert(extra.indexOf('[추가 조항 · 항목]') < extra.indexOf('\n부칙\n 법정'))
assert.equal(assemble(splitOptions(extra)), extra)
const fix = checks.find((c) => c.fix)!
const amended = assemble([
  ...parts,
  { id: 'supplement', name: fix.label, body: fix.fix!, on: true, custom: true },
])
assert.equal(reviewRules(amended, [], 25).find((c) => c.label === fix.label)?.ok, true)
const draft = ruleDraft('새 규칙', changed, '2027-01-01', '점검', existing.title, text, ['가족수당'])
assert.equal(draft.history[0].contents, text)
assert.equal(draft.workflow?.length, 7)
assert(!authority(draft, '2027-01-02').confirmed)
await repo.saveOperation('policyDocuments', draft)
const policies = (await repo.operations()).policyDocuments
assert.deepEqual(
  policies.find((p) => p.id === existing.id),
  existing,
)
assert.equal(policies.find((p) => p.id === draft.id)?.status, 'Draft')
console.log(
  'PASS rules · 95 articles, selected practices, opt-in/out, original retained, independent draft',
)

const people = (await repo.listEmployees()).filter(
  (e) => e.hireDate <= '2026-09-01' && !e.terminationDate && e.employmentType === 'REGULAR',
)
const id = people[0].employmentId
const date = '2026-09-01'
const s = await api.source(id, date)
assert.equal(s.worker, people[0].name)
assert.equal(s.employmentId, id)
assert.equal(s.companyId, before.data.company.id)
assert.ok(s.work)
assert.equal(s.work.reason, '')
assert.match(s.insurance, /건강보험/)
assert(!s.insurance.includes('확인 필요'), s.insurance)
assert(!renderText(startLetter(s)).includes(people[0].mobile))
await assert.rejects(api.source(id, '1900-01-01'), /재직/)
await assert.rejects(api.batch([people[1].employmentId, 'missing'], date))
assert.equal((await api.list()).length, 0)
const first = startLetter(s)
assert.equal(first.terms.basic, Math.round(s.annualSalary / 12))
first.terms.additional.push({ name: '업무 안내', body: '{{성명}}의 업무는 {{업무}}이다.', on: true })
first.terms.pause = '12:00'
first.terms.date = date
assert.match(reviewLetter(first).join(' '), /대조/)
await assert.rejects(api.save(first, { kind: '작성 완료' }), /대조/)
const original = await api.save(first, { kind: '초안' })
const invalid = structuredClone(original)
invalid.terms.fixed = true
invalid.terms.end = ''
invalid.terms.pause = invalid.terms.begin
invalid.terms.confirmed = true
invalid.terms.extras = ''
invalid.terms.annual = ''
const missing = reviewLetter(invalid).join('/')
for (const label of ['종료일', '휴게', '임금 구성', '연차']) assert(missing.includes(label))
const short = structuredClone(original)
Object.assign(short.terms, {
  part: true,
  days: ['MON', 'WED'],
  begin: '10:00',
  finish: '15:00',
  pause: '12:00',
  minutes: 30,
  confirmed: true,
  reason: '단시간 계약',
})
assert.deepEqual(reviewLetter(short), [])
assert.match(renderText(short), /월요일 10:00 ~ 15:00 · 4.5시간\n수요일 10:00/)
const stale = structuredClone(original)
stale.source.annualSalary += 1
await assert.rejects(api.save(stale, { kind: '초안' }), /원천/)
original.terms.confirmed = true
const attempts = await Promise.allSettled([
  api.save(original, { kind: '작성 완료' }),
  api.save(original, { kind: '작성 완료' }),
])
assert.equal(attempts.filter((a) => a.status === 'fulfilled').length, 1)
const [saved] = await api.list()
assert(saved.text?.includes(s.worker + '의 업무는 ' + s.job))
assert(!saved.text?.includes('{{'))
assert.equal(saved.phase, '작성 완료')
await assert.rejects(api.save(saved, { kind: '초안' }))
await assert.rejects(api.save(saved, { kind: '교부 확인', at: date, via: '직접' }))
const signed = await api.save(saved, { kind: '서명 확인', at: date })
const issued = await api.save(signed, { kind: '교부 확인', at: date, via: '직접' })
assert.equal(issued.text, saved.text)
const renew = startLetter(s)
renew.previous = issued.id
renew.terms.confirmed = true
await assert.rejects(api.save(renew, { kind: '작성 완료' }), /사유/)
renew.terms.reason = '조건 변경'
await api.save(renew, { kind: '초안' })
await api.batch([people[1].employmentId, people[2].employmentId], date)
assert.equal((await api.list()).length, 4)
console.log(
  'PASS employment letters · employee source, wages, hours, disclosure, concurrency, batch rollback, signing, delivery, amendment',
)

const backup = await repo.exportDatabase()
for (const k of [
  'persons',
  'employments',
  'assignments',
  'compensations',
  'attendanceSettings',
  'attendanceDailyRecords',
  'payrollRuns',
  'payrollEntries',
  'payrollResults',
] as const)
  assert.deepEqual(backup.data[k], before.data[k], k)
const copy = structuredClone(backup.data.employmentLetters!)
copy.letters[0].source.employmentId = 'unrelated'
assert.throws(() => checkBook(copy, backup.data))
const tampered = structuredClone(backup)
tampered.data.employmentLetters!.letters.find((l) => l.id === issued.id)!.text = '다른 문서'
await assert.rejects(repo.importDatabase(tampered))
assert.deepEqual(await api.list(), backup.data.employmentLetters!.letters)
await repo.importDatabase(before)
assert.deepEqual(await api.list(), [])
await repo.importDatabase(JSON.parse(JSON.stringify(backup)))
assert.deepEqual(await api.list(), JSON.parse(JSON.stringify(backup.data.employmentLetters!.letters)))
assert.deepEqual(
  (await repo.operations()).policyDocuments.find((d) => d.id === draft.id),
  draft,
)
console.log(
  'PASS letters · unchanged HR, attendance, payroll, rejected tampering, legacy/new backup restore',
)
