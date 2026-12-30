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
import {
  byName,
  employeeFile,
  groupLetters,
  eligible,
  blankFilter,
  matches,
  retention,
  rosterAt,
  selectResults,
} from '../src/modules/contracts/register'
import { batchGuard, checkBook } from '../src/modules/contracts/repository'
import { authority } from '../src/modules/operations/planningReview'

const repo = new IndexedDbHrRepository()
await repo.initialize()
const api = repo.letters()
const before = await repo.exportDatabase()
const existing = before.data.policyDocuments.find((d) => d.id === 'WORK-RULES-202610')!
const text = existing.contents
assert.equal((text.match(/^\s*(법정·기본|회사보호|300인\+ IT)\s+제\d+조\(/gm) ?? []).length, 95)
assert.deepEqual(toggleChoice(['교대근로'], '일반·통상근무 (해당 없음)'), ['일반·통상근무 (해당 없음)'])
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

const { orgs, assignments } = await api.rosterData()
const e1 = people[1],
  e2 = people[2]
const future = '2026-10-01'
const list = rosterAt(people, assignments, orgs, future)
assert(list.length > 100)
assert(list.every((r, i) => !i || byName(list[i - 1], r) <= 0))
assert(
  byName(
    { ...list[0], name: '동명', employeeNumber: 'E2' },
    { ...list[0], name: '동명', employeeNumber: 'E11' },
  ) < 0,
)
const dev = list.find((r) => r.job.includes('프론트') && r.organizationName.includes('개발'))!
assert(dev)
const devs = list.filter((r) =>
  matches(r, { ...blankFilter, job: dev.job, organizationId: dev.organizationId }),
)
assert(devs.length > 0 && devs.every((e) => e.job === dev.job && e.organizationId === dev.organizationId))
assert(!matches(dev, { ...blankFilter, hiredBy: '2001-01-01' }))
assert(matches(dev, { ...blankFilter, hiredBy: dev.hireDate, grade: dev.grade }))
const assistants = list.filter((r) => matches(r, { ...blankFilter, grade: '대리' }))
const ids = assistants.map((e) => e.employmentId)
assert(ids.length > 3)
assert.deepEqual(selectResults(selectResults(['other'], ids, true), ids.slice(0, 2), false), [
  'other',
  ...ids.slice(2),
])
assert(!list.some((r) => r.employmentType === 'DISPATCH'))
assert(!rosterAt([{ ...people[0], terminationDate: '2026-09-30' }], assignments, orgs, future).length)
assert.equal(retention(null, future), '근로관계 종료 후 3년')
assert.equal(retention('2024-02-29', future), '2027-02-28까지')
assert.equal(retention('2026-10-02', future), '근로관계 종료 후 3년')
assert.equal(retention('2023-10-01', future), '2026-10-01까지')
assert.equal(retention('2023-09-30', future), '기간 경과 · 2026-09-30')
assert.equal(retention(undefined, future), '종료일 확인')
const beforeChanges = await api.list()
const isAssigned = employeeFile(beforeChanges, people[0], s.companyId)
assert.deepEqual(isAssigned, [issued])
assert.equal(employeeFile(beforeChanges, people[0], 'wrong-company').length, 0)
assert.equal(employeeFile(beforeChanges, { ...people[0], personId: 'other' }, s.companyId).length, 0)
assert.equal((await api.compareSources([issued])).get(issued.id)?.length, 0)
assert(eligible(groupLetters(beforeChanges).get(id)!, future, true).why.includes('초안'))
const established = []
for (const person of [e1, e2]) {
  const d = beforeChanges.find((l) => l.source.employmentId === person.employmentId)!
  Object.assign(d.terms, { confirmed: true, bonus: '기존 특별상여', date, pause: '12:00' })
  established.push(await api.save(d, { kind: '작성 완료' }))
}
const request = {
  key: 'location' as const,
  value: '공동 개발센터',
  reason: '근무지 변경',
  clauseTitle: '',
}
const changes = new Map(
  established.map((d) => {
    const row = list.find((e) => e.employmentId === d.source.employmentId)!
    return [row.employmentId, batchGuard(row, d)] as const
  }),
)
const toAmend = Array.from(changes.keys())
const stalePlan = new Map(changes)
stalePlan.set(toAmend[1], { ...changes.get(toAmend[1])!, grade: '다른 직급' })
const previousAll = await api.list()
await assert.rejects(
  api.batch(toAmend, future, undefined, { change: request, targets: stalePlan }),
  /발령/,
)
assert.deepEqual(await api.list(), previousAll)
const plan = { change: request, targets: changes }
const drafts = await api.batch(toAmend, future, undefined, plan)
assert.equal(drafts.length, 2)
for (const [i, d] of drafts.entries()) {
  assert.equal(d.previous, established[i].id)
  assert.equal(d.terms.bonus, '기존 특별상여')
  assert.equal(d.terms.location, request.value)
  assert.equal(d.terms.confirmed, false)
  assert.equal(d.terms.basic, established[i].terms.basic)
  assert.equal(d.phase, '초안')
  assert(!d.signedOn && !d.text && !d.issuedOn)
  assert.deepEqual(
    (await api.list()).find((row) => row.id === d.previous),
    established[i],
  )
}
assert.equal((await api.list()).filter((d) => d.previous === issued.id).length, 1)
await assert.rejects(api.batch(toAmend, future, undefined, plan), /초안/)
assert.equal((await api.list()).length, 6)
const content = '%PDF-1.4\n% mock copy \n%%EOF'
const pdf = {
  id: 'signed',
  name: 'signed.pdf',
  type: 'application/pdf',
  size: content.length,
  dataUrl: 'data:application/pdf;base64,' + btoa(content),
  uploadedAt: new Date().toISOString(),
}
await assert.rejects(api.attachSigned(drafts[0], pdf))
await assert.rejects(api.attachSigned(issued, { ...pdf, type: 'text/plain' }))
const withCopy = await api.attachSigned(issued, pdf)
assert.equal(withCopy.text, saved.text)
assert.equal(withCopy.issuedOn, date)
await assert.rejects(api.attachSigned(withCopy, pdf))
assert.deepEqual(await api.signedCopy(withCopy), pdf)
console.log(
  'PASS sorted roster, combined filters, exceptions, retention, linked originals, atomic amendments, signed copies',
)
const backup = await repo.exportDatabase()
assert.equal(backup.data.employmentLetters?.signedCopies?.length, 1)
const missingFile = structuredClone(backup.data.employmentLetters!)
delete missingFile.signedCopies
assert.throws(() => checkBook(missingFile, backup.data), /누락/)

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
await assert.rejects(api.signedCopy(withCopy))
await repo.importDatabase(JSON.parse(JSON.stringify(backup)))
assert.deepEqual(await api.signedCopy(withCopy), pdf)
assert.deepEqual(await api.list(), JSON.parse(JSON.stringify(backup.data.employmentLetters!.letters)))
assert.deepEqual(
  (await repo.operations()).policyDocuments.find((d) => d.id === draft.id),
  draft,
)
console.log(
  'PASS letters · unchanged HR, attendance, payroll, rejected tampering, legacy/new backup restore',
)
