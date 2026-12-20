import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import Excel from 'exceljs'
import { IndexedDbHrRepository } from '../src/infrastructure/db/indexedDb'
import { admin, board, finalScore, active, type Actor } from '../src/modules/performance/model'
import {
  addSubjects,
  emptyRound,
  flags,
  match,
  targets,
  withNewJobs,
  inScope,
} from '../src/modules/performance/structure'
import {
  achievement,
  calculate,
  goalPoints,
  recommendations,
  reviewerScore,
  validatePolicy,
  validateRound,
} from '../src/modules/performance/scoring'
import { scopeView, type Command } from '../src/modules/performance/workflow'
import { template, parseSheet, results } from '../src/modules/performance/workbook'
import { eligibility } from '../src/modules/compensation/decisions'
const pass = (s: string) => console.log('PASS performance · ' + s)
const repo = new IndexedDbHrRepository()
await repo.initialize()
const old = await repo.exportDatabase(),
  api = repo.performance()
let { state: st, src } = await api.load()
const snapshot = structuredClone(st.rounds[2])
const runId = st.rounds[0].id
function current(id = runId) {
  return st.rounds.find((r) => r.id === id)!
}
async function doIt(c: Command, a: Actor = admin, id = runId) {
  const out = await api.save(st.rev, id, a, c)
  st = out.state
  src = out.src
}
const historical = st.rounds[1],
  p = historical.subjects[0],
  pid = p.person.id
assert.equal(st.rounds.length, 3)
// Check all eligible records on each sample date, without writing new subjects to the saved rounds.
for (const sample of st.rounds) {
  const people = targets(src, sample.catalog, sample.asOf)
  const eligible = new Map(people.map((person) => [person.id, person]))
  assert.equal(eligible.size, people.length)
  assert.equal(new Set(people.map((person) => person.number)).size, people.length)
  for (const s of sample.subjects) {
    assert.deepEqual(s.person, eligible.get(s.person.id))
    assert.deepEqual(s.checks, match(sample.catalog, s.person.job, s.person.grade, sample.asOf))
  }
  const trial = structuredClone(sample)
  trial.subjects = []
  trial.policy.reviewers.push({ role: '다면', reference: true, weight: 0 })
  addSubjects(trial, src, people, people)
  assert.equal(trial.subjects.length, people.length)
  validateRound(trial, src)
  for (const s of trial.subjects) {
    assert(s.person.orgName && s.person.family && s.person.grade && s.person.salary > 0)
    assert.equal(s.checks.length, 3)
    assert.equal(s.reviews.length, 3)
    assert.equal(eligible.get(s.reviews[2].by)?.org, s.person.org)
  }
  pass(sample.asOf + ' · ' + people.length + ' linked targets, job skills, distinct self/manager/peer')
}
const id = runId
const fresh = emptyRound(src.company, st.catalog, 2027)
await assert.rejects(doIt({ kind: '회차 저장', draft: fresh }), /저장 대상/)
await doIt({ kind: '회차 저장', draft: fresh }, admin, fresh.id)
assert.equal(current(fresh.id).phase, 0)
await doIt({ kind: '회차 삭제' }, admin, fresh.id)
assert.deepEqual(st.rounds[2], snapshot)
const extra = withNewJobs(st.catalog, {
  ...src,
  assignments: [...src.assignments, { ...src.assignments[0], job: '신규 직무' }],
})
assert.equal(extra.jobs.length, st.catalog.jobs.length + 1)
assert.deepEqual(extra.jobs.slice(0, -1), st.catalog.jobs)
assert.equal(match(extra, '신규 직무', '대리', fresh.asOf).length, 3)
assert(
  inScope(
    { ...p.person, orgPath: ['PARENT', p.person.org] },
    { ...fresh.policy, scope: '조직', value: 'PARENT' },
    src.company,
  ),
)
pass('new cycle alongside locked cycles, new job mapping and parent organization')
const r = structuredClone(historical)
r.subjects[0].goals[0].actual = 90
for (const v of r.subjects[0].reviews) for (const m of Object.values(v.skills)) m.value = 4
const score = () => calculate(r, r.subjects[0])
assert.equal(score().total, 86)
// A multi-rater opinion should affect the final score only when assigned a nonzero weight.
const multi = structuredClone(r)
multi.subjects = multi.subjects.slice(0, 1)
const evaluated = multi.subjects[0]
multi.policy.reviewers.push({ role: '다면', reference: true, weight: 0 })
const peers = targets(src, multi.catalog, multi.asOf)
const peer = peers.find(
  (x) => x.org === evaluated.person.org && !evaluated.reviews.some((v) => v.by === x.id),
)!
const opinion = structuredClone(evaluated.reviews[1])
opinion.role = '다면'
opinion.by = peer.id
for (const mark of Object.values(opinion.skills)) mark.value = 1
evaluated.reviews.push(opinion)
validateRound(multi, src)
assert.equal(calculate(multi, evaluated).total, 86)
multi.policy.reviewers[1].weight = 75
multi.policy.reviewers[2] = { role: '다면', reference: false, weight: 25 }
validateRound(multi, src)
assert.equal(calculate(multi, evaluated).total, 80)
assert.equal(score().total, 86)
pass('multi-rater reference vs 25% weighted score, original round unchanged')
r.policy.performance = 30
r.policy.competency = 70
assert.equal(score().total, 83)
for (const [performance, competency, expected] of [
  [100, 0, 90],
  [0, 100, 80],
]) {
  const standalone = structuredClone(r)
  standalone.policy.performance = performance
  standalone.policy.competency = competency
  const item = standalone.subjects[0]
  if (!performance) item.goals = []
  if (!competency) item.checks = []
  validatePolicy(standalone)
  assert.equal(calculate(standalone, item).total, expected)
}
const methods = structuredClone(r)
for (const method of ['OKR', 'MBO', 'BSC'] as const) {
  const goal = methods.subjects[0].goals[0]
  goal.method = method
  goal.extra = ''
  assert.throws(() => calculate(methods, methods.subjects[0]), /핵심결과/)
  goal.extra = { OKR: 'KR1', MBO: '오류율 개선', BSC: '내부 프로세스' }[method]
  assert.equal(calculate(methods, methods.subjects[0]).total, 83)
}
const weightedReview = structuredClone(r)
const firstSubject = weightedReview.subjects[0]
for (const m of Object.values(firstSubject.reviews[0].skills)) m.value = 1
assert.equal(calculate(weightedReview, firstSubject).competency, 80)
weightedReview.policy.reviewers[0].reference = false
weightedReview.policy.reviewers[0].weight = 25
weightedReview.policy.reviewers[1].weight = 75
validatePolicy(weightedReview)
assert.equal(calculate(weightedReview, firstSubject).competency, 65)
pass('standalone evaluations, OKR/MBO/BSC inputs, reference vs weighted reviewer')
r.policy.competency = 69
assert.throws(() => validatePolicy(r), /100%/)
r.policy.competency = 70
r.policy.ranks[0].min = 92
assert.throws(() => validatePolicy(r), /등급/)
pass('90/80 at 60:40 = 86, 30:70 = 83, invalid weights and overlapping boundaries blocked')
const changed = structuredClone(src)
const h = changed.assignments.find((x) => x.employmentId === pid)!
h.effectiveTo = '2026-02-28'
changed.assignments.push({
  ...h,
  id: 'move',
  effectiveFrom: '2026-03-01',
  effectiveTo: null,
  grade: '차장',
  job: '급여 운영',
  organizationId: 'ORG-2',
})
const e = changed.people.find((x) => x.id === pid)!
e.hireDate = '2026-01-02'
e.terminationDate = '2026-06-27'
changed.leaves.push({
  ...changed.leaves[0],
  employmentId: pid,
  startDate: '2026-04-01',
  endDate: '2026-05-05',
})
const changedTarget = targets(changed, r.catalog, '2026-03-01').find((x) => x.id === pid)!
assert.equal(changedTarget.job, '급여 운영')
assert.equal(changedTarget.grade, '차장')
assert.notDeepEqual(match(r.catalog, changedTarget.job, changedTarget.grade, '2026-03-01'), p.checks)
for (const issue of ['중도입사', '퇴사', '휴직', '복직', '조직 이동', '직무 변경', '직급 변경'])
  assert(flags(changed, r, p.person).includes(issue), issue)
assert.equal(p.person.grade, '대리')
pass('as-of job/grade and match, join/leave/return/transfer/exit flags; original snapshot stable')
const draft = emptyRound(src.company, st.catalog, 2026),
  all = targets(src, st.catalog, draft.asOf)
addSubjects(draft, src, all.slice(0, 1), all)
const first = draft.subjects[0],
  v = first.reviews[1]
v.by = ''
assert.throws(() => validateRound(draft, src), /평가자 누락/)
v.by = pid
assert.throws(() => validateRound(draft, src))
draft.policy.reviewers.push({ ...draft.policy.reviewers[1], role: '동료', reference: true, weight: 0 })
v.by = all[1].id
first.reviews.push({ ...v, role: '동료' })
assert.throws(() => validateRound(draft, src), /중복/)
pass('missing, self substitution, duplicate reviewer denied')
const policy = structuredClone(historical.policy),
  g = { ...p.goals[0], target: 0, actual: 1 }
assert.equal(achievement(g, policy), null)
assert.throws(() => goalPoints(g, policy, null))
assert.equal(goalPoints(g, policy, 4), 80)
policy.zero = '일치 시 만점'
assert.equal(goalPoints(g, policy, null), 0)
g.direction = '하향'
g.target = 8
g.actual = 4
assert.equal(achievement(g, policy), 200)
assert.equal(goalPoints(g, policy, null), 100)
policy.bands = [
  { from: 0, points: 5 },
  { from: 120, points: 90 },
]
assert.equal(goalPoints(g, policy, null), 90)
g.actual = 0
assert.equal(achievement(g, policy), null)
pass('0 target, exceptional denominator, negative direction, cap and bands')
const exclude = structuredClone(p.reviews[1])
const skill = Object.values(exclude.skills)[0]
skill.state = '미평가'
assert.throws(() => reviewerScore(historical, p, exclude), /미평가/)
for (const state of ['평가 제외', '해당 없음'] as const) {
  skill.state = state
  assert.equal(reviewerScore(historical, p, exclude).competency, 100)
}
const strict = structuredClone(historical)
strict.policy.missing = '산출 보류'
assert.throws(() => reviewerScore(strict, p, exclude), /보류/)
const tie = structuredClone(historical)
tie.policy.mode = '상대'
tie.subjects = tie.subjects.slice(0, 2)
tie.subjects[1].original!.total = tie.subjects[0].original!.total
tie.policy.ranks.forEach((rank, i) => (rank.quota = i < 2 ? 50 : 0))
const raw = JSON.stringify(tie.subjects)
assert.deepEqual([...recommendations(tie).values()], ['S', 'S'])
tie.policy.tie = '성과 우선'
assert.equal(new Set(recommendations(tie).values()).size, 2)
assert.equal(JSON.stringify(tie.subjects), raw)
pass('unrated blocked; not applicable / exempt reweighting; ties and advisory distribution')
const nums = new Map(all.map((p) => [p.id, p.number])),
  by = current().subjects[1].reviews[1].by
const actor: Actor = { role: '평가자', id: by }
const bytes = await template(current(), actor, by, nums)
const rows = await parseSheet(bytes, current(), actor, by, nums)
assert(rows.length > 1)
for (const row of rows)
  assert.deepEqual(
    row.review,
    current()
      .subjects.find((s) => s.person.id === row.id)!
      .reviews.find((x) => x.by === by),
  )
for (const col of [1, 2, 5, 7, 15, 0]) {
  const book = new Excel.Workbook()
  await book.xlsx.load(bytes)
  const sh = book.worksheets[0]
  if (!col) sh.getRow(3).values = sh.getRow(2).values
  else sh.getCell(2, col).value = col === 15 ? '' : '잘못된 값'
  await assert.rejects(parseSheet(await book.xlsx.writeBuffer(), current(), actor, by, nums))
}
assert.throws(() => template(current(), { ...actor, id: 'x' }, by, nums), /평가자/)
await assert.rejects(doIt({ kind: '평가 제출', rows }, { ...actor, id: 'x' }))
await assert.rejects(doIt({ kind: '평가 제출', rows: [rows[0], rows[0]] }, actor))
assert.equal((await api.load()).state.rev, st.rev)
await doIt({ kind: '평가 제출', rows }, actor)
pass(
  'real ExcelJS export and reimport, invalid form/round/reviewer/employee/evidence/duplicates, rollback',
)
const before = st.rev
await assert.rejects(doIt({ kind: '단계 진행' }), /미제출/)
const missing = current().subjects.flatMap((x) =>
  x.reviews.filter((v) => !v.submitted).map((review) => ({ id: x.person.id, review })),
)
await doIt({ kind: '평가 제출', rows: missing })
await assert.rejects(api.save(before, id, admin, { kind: '단계 진행' }), /다른 탭/)
for (let i = 0; i < 3; i++) await doIt({ kind: '단계 진행' })
const original = structuredClone(current().subjects[0].original)
assert.equal(original!.grade, 'A')
await doIt({ kind: '조정 요청', id: pid, reason: '객관적 근거 재검토', score: 96, grade: 'S' })
assert.equal(finalScore(current().subjects[0])!.grade, 'A')
await assert.rejects(doIt({ kind: '조정 승인', id: pid, reason: '동일인' }))
await doIt({ kind: '조정 승인', id: pid, reason: '위원회 검토' }, board)
assert.equal(finalScore(current().subjects[0])!.grade, 'S')
assert.equal(finalScore(current().subjects[0])!.total, 96)
await assert.rejects(doIt({ kind: '단계 진행' }))
await doIt({
  kind: '검토 완료',
  ids: active(current()).map((s) => s.person.id),
  reason: '편차 및 근거 확인',
})
await doIt({ kind: '단계 진행' })
const person: Actor = { role: '직원', id: pid }
assert.equal(scopeView(current(), person).length, 0)
await assert.rejects(doIt({ kind: '회차 저장', draft: current() }))
await doIt({ kind: '단계 진행' })
assert.equal(scopeView(current(), person).length, 1)
await doIt({ kind: '이의신청', id: pid, reason: '추가 증빙' }, person)
await doIt({ kind: '이의 처리', id: pid, reason: '재검토 수용' })
await doIt({ kind: '정정 요청', id: pid, reason: '승인 근거 반영', score: 93, grade: 'A' })
await doIt({ kind: '정정 승인', id: pid, reason: '위원회 승인' }, board)
assert.deepEqual(current().subjects[0].original, original)
assert.equal(finalScore(current().subjects[0])!.total, 93)
assert.equal(finalScore(current().subjects[0])!.grade, 'A')
assert.equal(current().subjects[0].changes.length, 2)
const resultBook = new Excel.Workbook()
await resultBook.xlsx.load(await results(current(), admin))
assert.equal(resultBook.worksheets[0].rowCount, 19)
pass('submit→score→calibration→lock→publish→appeal→amendment; permissions, stale writes, results xlsx')
const serious = structuredClone(historical)
serious.promotion.months = 600
assert(eligibility(st, serious, p, true).reasons.length)
assert.equal(eligibility(st, historical, p, true).reasons.length, 0)
await assert.rejects(api.appoint(st.rev, historical.id, pid, '2027-03-01', admin))
await doIt({ kind: '검토', id: pid, qualified: true, reason: '심사' }, admin, historical.id)
await doIt({ kind: '승인', id: pid, qualified: true, reason: '승인' }, board, historical.id)
const result = await api.appoint(st.rev, historical.id, pid, '2098-03-01', admin)
assert.equal(result.status, 'SCHEDULED')
assert.equal(result.after.grade, '과장')
st = (await api.load()).state
await assert.rejects(api.appoint(st.rev, historical.id, pid, '2098-03-01', admin))
pass('promotion eligibility, no automatic decisions, review and board approval through personnel event')
const period = '2027-01'
const pay = await repo.createPayrollRun({ period, payDate: period + '-25', note: '실습' })
const entry = () => repo.getPayrollEntry(pay.id, pid)
const source = await entry()
const reward = { ...current().reward, budget: 1 }
await doIt({ kind: '보상정책 저장', policy: reward, overrides: {} })
await doIt({ kind: '모의 산출', title: '예산 초과', ids: [pid] })
const over = current().scenarios.at(-1)!
await assert.rejects(doIt({ kind: '보상 승인', scenario: over.id }, board), /예산/)
assert.deepEqual(await entry(), source)
await doIt({
  kind: '보상정책 저장',
  policy: { ...reward, budget: 30000000 },
  overrides: { [pid]: { bonus: 112200, rate: 5, reason: '시범' } },
})
await doIt({ kind: '모의 산출', title: '조정', ids: [pid] })
const plan = current().scenarios.at(-1)!
assert.notEqual(over.cost, plan.cost)
await assert.rejects(api.deliver(st.rev, id, plan.id, admin))
await doIt({ kind: '보상 승인', scenario: plan.id }, board)
await doIt({ kind: '보상 확정', scenario: plan.id })
assert.deepEqual(await entry(), source)
const beforePay = await repo.exportDatabase()
for (const status of ['CALCULATED', 'VALIDATED', 'CONFIRMED', 'CLOSED', 'PAID'] as const) {
  const locked = structuredClone(beforePay)
  locked.data.payrollRuns.find((v) => v.id === pay.id)!.status = status
  await repo.importDatabase(locked)
  await assert.rejects(api.deliver(st.rev, id, plan.id, admin), /미계산/)
  assert.deepEqual(await entry(), source)
  assert.deepEqual((await api.load()).state, st)
}
await repo.importDatabase(beforePay)
pass('calculated, validated, confirmed, closed, paid payroll reject transfer without a partial write')
await api.deliver(st.rev, id, plan.id, admin)
st = (await api.load()).state
const after = await entry()
assert.equal(after!.bonus, source!.bonus + 112200)
assert.equal(after!.monthlyBasePay, Math.round((source!.annualSalarySnapshot * 1.05) / 12))
await assert.rejects(api.deliver(st.rev, id, plan.id, admin))
const projected = (await api.load()).src
assert.equal(
  targets(projected, st.catalog, '2026-12-31').find((x) => x.id === pid)!.salary,
  source!.annualSalarySnapshot,
)
assert.equal(
  targets(projected, st.catalog, '2027-01-01').find((x) => x.id === pid)!.salary,
  after!.annualSalarySnapshot,
)
const later = await repo.createPayrollRun({ period: '2027-02', payDate: '2027-02-25', note: '실습' })
const monthly = await repo.getPayrollEntry(later.id, pid)
assert.equal(monthly!.monthlyBasePay, after!.monthlyBasePay)
assert.equal(monthly!.performanceAward?.bonus, 0)
assert.deepEqual((await repo.exportDatabase()).data.compensations, old.data.compensations)
pass(
  'budget gate, two simulations, salary master isolation, approved draft handoff once, recurring salary without double bonus',
)
const saved = await repo.exportDatabase()
const tampered = structuredClone(saved)
tampered.data.performance![0].value.rounds[0].scenarios.at(-1)!.offers[0].bonus += 1
await assert.rejects(repo.importDatabase(tampered), /보상액/)
assert.deepEqual((await api.load()).state, st)
assert.deepEqual(await entry(), after)
await repo.importDatabase(old)
assert.equal((await repo.exportDatabase()).data.performance, undefined)
await repo.importDatabase(saved)
assert.deepEqual((await api.load()).state, st)
await repo.importDatabase(JSON.parse(JSON.stringify(saved)))
const loaded = await api.load()
assert.deepEqual(loaded.state.rounds[2], snapshot)
assert.deepEqual(loaded.state, st)
assert.deepEqual(await entry(), after)
pass('legacy backup, restored payroll linkage and exact previous round policies, changes and results')

await assert.rejects(repo.calculatePayrollRun(pay.id), /2025~2026/)
assert.deepEqual(await entry(), after)
pass('unsupported payroll year rejects calculation and preserves the draft')
await repo.importDatabase(old)
const again = await api.load()
st = again.state
const earlier = st.rounds[1]
const priorPay = await repo.createPayrollRun({
  period: '2026-10',
  payDate: '2026-10-25',
  note: '보상 검증',
})
const prior = await repo.getPayrollEntry(priorPay.id, pid)
await doIt(
  {
    kind: '보상정책 저장',
    policy: { ...earlier.reward, date: '2026-10-01' },
    overrides: { [pid]: { bonus: 112200, rate: 5, reason: '상반기 검증' } },
  },
  admin,
  earlier.id,
)
await doIt({ kind: '모의 산출', title: '10월 지급', ids: [pid] }, admin, earlier.id)
const activePlan = current(earlier.id).scenarios.at(-1)!
await doIt({ kind: '보상 승인', scenario: activePlan.id }, board, earlier.id)
await doIt({ kind: '보상 확정', scenario: activePlan.id }, admin, earlier.id)
await api.deliver(st.rev, earlier.id, activePlan.id, admin)
const calculated = (await repo.calculatePayrollRun(priorPay.id)).find((x) => x.employmentId === pid)!
assert.equal(calculated.appliedItemAmounts?.P130, prior!.bonus + 112200)
assert.equal(calculated.basePay, Math.round((prior!.annualSalarySnapshot * 1.05) / 12))
pass('approved raise and one-time bonus reach existing payroll engine')
