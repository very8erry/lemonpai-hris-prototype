import 'fake-indexeddb/auto'
import { payrollSummary } from '../src/modules/payroll/UnifiedPayroll'
import { buildSimplifiedEarned } from '../src/modules/payroll/simplifiedEarned'
import { initialWithholding } from '../src/modules/payroll/withholdingForm'
import { mock } from 'node:test'
import assert from 'node:assert/strict'
import { IndexedDbHrRepository } from '../src/infrastructure/db/indexedDb'
import { PayrollService } from '../src/modules/payroll/payrollService'
import { qualifyFixture, attendanceFixture } from './helpers/payroll-qualification-fixture'
import {
  addDays,
  annualPromotion,
  makeTask,
  stage,
  updateReceipt,
} from '../src/modules/operations/workSchedule'
import { dayPolicy } from '../src/modules/operations/operations'
import { alertsFor, acknowledge, documentState } from '../src/modules/entitlements/AnnualBoard'
import {
  suggestions,
  terminationReview,
  nextRun,
  annual,
  blankNotice,
  proposal,
  balance,
  units,
  plan,
  classify,
  validateNotice,
  reviewKey,
  empty,
  taskFor,
} from '../src/modules/entitlements/model'
import { withPayments } from '../src/modules/entitlements/ledger'
import { defaultYearEndRequirements } from '../src/modules/payroll/yearEndDocuments'
import { retirementByPlan } from '../src/modules/payroll/retirementCalculation'
import { statementPresentation } from '../src/modules/payroll/statementPresentation'
import type { Change, GrantInput } from '../src/infrastructure/db/timeOffice'
// Fixed local training date. None of these tests connects to a live browser profile.
const asOf = (s: string) => Date.parse(s + 'T03:00:00Z')
mock.timers.enable({ apis: ['Date'], now: asOf('2026-12-14') })
const task = makeTask('TEST', '2026-11', '시험', '인사', [
  stage('등록', '2026-11-01', '2026-11-03'),
  stage('확인', '2026-11-03', '2026-11-04'),
])
task.work!.alert = { enabled: true, lead: 2 }
const notifications = (e, d) => alertsFor([e], d, [])
assert.equal(notifications(task, '2026-11-01').length, 0, '일반 업무는 당일에도 연간 알림에서 제외')
const yearly = structuredClone(task)
yearly.work!.recurrence = { group: 'test', frequency: 'YEAR', interval: 1, until: '2028-12-31' }
assert.equal(notifications(yearly, '2026-10-30').length, 0, '사전 일수가 있어도 시작 전에는 숨김')
assert.equal(notifications(yearly, '2026-11-05').length, 0, '기간이 지난 미처리 업무는 일정에만 유지')
assert.equal(notifications(yearly, '2026-11-01')[0].kind, '임박')
assert.equal(notifications({ ...yearly, supersededBy: 'replaced' }, '2026-11-01').length, 0)
const confirmed = structuredClone(yearly)
confirmed.work!.acknowledgements = [{
  key: yearly.id + '|0|2026-11-01|2026-11-03|임박||0',
  at: '2026-11-01', by: 'HR_ADMIN',
}]
assert.equal(notifications(confirmed, '2026-11-01').length, 0, '기존 알림 확인 이력 유지')
assert.equal(notifications(confirmed, '2026-11-03')[0].kind, '마감')
const overlap = notifications(yearly, '2026-11-03')
assert.equal(overlap.length, 1, '두 단계가 겹치는 날에도 업무당 한 건')
assert.equal(overlap[0].kind, '마감')
assert.equal(overlap[0].s.title, '등록')
const notice = notifications(yearly, '2026-11-04')[0]
assert.equal(notice.s.title, '확인', '이전 단계 미완료 시에도 당일 단계 표시')
const ack = acknowledge(yearly, notice.key, '2026-11-04')
assert.equal(ack.work!.status, '진행중')
assert.deepEqual(ack.work!.stages.map((s) => s.status), ['예정', '진행중'])
assert.equal(notifications(ack, '2026-11-04').length, 0)
assert.equal(acknowledge(ack, notice.key, '2026-11-04').work!.acknowledgements!.length, 1)
assert.equal(yearly.work!.status, '예정')
assert.equal(yearly.work!.acknowledgements, undefined)
for (const patch of [
  { status: '완료' }, { status: '취소' }, { applicability: '적용 제외' },
  { deletedAt: '2026-11-01' }, { alert: { enabled: false, lead: 5 } },
]) {
  const off = structuredClone(yearly)
  Object.assign(off.work!, patch)
  assert.equal(notifications(off, '2026-11-02').length, 0)
}
const gap = structuredClone(yearly)
gap.work!.stages[0].endDate = '2026-11-01'
assert.equal(notifications(gap, '2026-11-02').length, 0, '단계 사이의 공백일')
gap.work!.stages[1].status = '취소'
assert.equal(notifications(gap, '2026-11-04').length, 0)
gap.work!.stages[0].status = '완료'
assert.equal(notifications(gap, '2026-11-01').length, 0)
const history = Array.from({ length: 302 }, (_, i) => ({ ...yearly, id: 'past-' + i }))
const todayOnly = makeTask('ANNUAL-12-0', '2026-12', '오늘 업무', '인사', [
  stage('당일 처리', '2026-12-15', '2026-12-15'),
])
const inbox = alertsFor([...history, todayOnly], '2026-12-15', [])
assert.deepEqual(inbox.map((a) => a.s.title), ['당일 처리'])
assert.equal(history.length, 302)
assert.equal(alertsFor(history, '2026-12-15', []).length, 0)
console.log('PASS 오늘 연간 알림 · 이월 302건 제외 · 겹침·공백·상태·당일 단계만 확인')
const first = annualPromotion(structuredClone(task), '2028-02-29', '일반', 'L')
assert.equal(first.startDate, '2027-09-01')
assert.equal(first.work!.stages[2].endDate, '2027-12-31')
const extra = annualPromotion(structuredClone(task), '2026-12-31', '추가 발생', 'L')
assert.equal(extra.work!.stages[0].endDate, '2026-12-05')
updateReceipt(extra.work!, extra.work!.stages[1].id, '2026-12-05')
assert.equal(extra.work!.stages[1].endDate, '2026-12-15')
const g = {
  date: '2026-03-01',
  expiry: '2026-12-31',
  id: 'G',
  employee: 'e',
  kind: '회계연도',
  opening: 0,
  adjustment: 0,
  qty: 4,
  uses: [],
}
const n = {
  ...blankNotice,
  owner: '관리자',
  proof: '증빙 A',
  reason: '검증',
  first: '2026-12-01',
  receipt: '2026-12-02',
  reply: '2026-12-03',
  days: 1,
  planned: '2026-12-17',
  second: '2026-12-13',
  designated: '2026-12-20',
  delivered: '2026-12-14',
}
validateNotice(g, extra, n, '2026-12-14')
for (const bad of [
  { first: '2026-12-06' },
  { second: '2026-12-12' },
  { proof: '' },
  { receipt: '' },
  { days: 4 },
])
  assert.throws(() => validateNotice(g, extra, { ...n, ...bad }, '2026-12-14'))
assert.equal(classify(g, extra, {}, [], '2026-12-13', { ...n, second: '', delivered: '' }).unresolved, 3)
assert.equal(units(9, 6, '일수 + 시간'), '1일 3시간')
assert.match(units(9, undefined, '일수'), /검토/)
const db = (amount: number, retiring: boolean) =>
  retirementByPlan(
    '2021-01-01',
    '2026-11-30',
    [{ id: 'r', period: '2026-11', payDate: '2026-11-25' }],
    [
      {
        runId: 'r',
        grossPay: 3000000 + amount,
        appliedItemAmounts: { P134: amount },
        timeLinks: [{ code: 'P134', amount, retiring }],
      },
    ],
    [],
    { planType: 'DB', annualBonus: 0 },
  )
assert.equal(db(0, false).averageDailyWage, db(100000, true).averageDailyWage)
assert(Math.abs((db(100000, false).averageDailyWage - db(0, false).averageDailyWage) * 91 - 25000) < 0.01)
console.log('PASS 기한·윤년·부분회신·서면·알림·개인 환산·DB형 중복 방지')
const fiscal = suggestions('2025-07-01', 2026, '2026-12-14')
assert.equal(fiscal[0].qty, Math.round(((15 * 184) / 365) * 1e9) / 1e9)
assert.equal(fiscal.filter((i) => i.kind === '월 개근').length, 6)
assert.equal(fiscal[1].expiry, '2026-06-30')
assert.equal(suggestions('2024-02-29', 2024, '2024-12-31')[0].expiry, '2025-02-27')
const monthly = { ...g, kind: '월 개근', id: 'B', date: '2026-11-01' }
const monthlyBook = {
  ...empty(),
  policies: [{ ...proposal, from: '2026-01-01', approved: true, promotion: true }],
  grants: [{ ...monthly, id: 'A', date: '2026-02-01' }, monthly],
}
const monthlyNotices = taskFor(monthlyBook.grants[0], monthlyBook, [])
const m1 = monthlyNotices[0].work!
assert.equal(m1.stages[0].startDate, '2026-10-01')
assert.equal(m1.stages[2].endDate, '2026-11-30')
m1.notice = { ...blankNotice, first: '2026-10-01' }
assert.equal(taskFor(monthly, monthlyBook, monthlyNotices)[0].work!.annual!.kind, '추가 발생')
assert.equal(
  classify(monthly, monthlyNotices[0], {}, [{ employmentId: 'e', startDate: '2026-09-01' }], '2026-11-01')
    .label,
  '검토 필요',
)
const former = terminationReview('A', '2024-01-01', '2026-11-30', empty(), [])
assert(former.short > 0 && former.review && former.note.includes('2026-12-14'))
assert.throws(() => nextRun([{ payDate: '2026-12-24' }], '2026-11-30', true), /14일/)
const dc = retirementByPlan(
  '2021-01-01',
  '2026-11-30',
  [{ id: 'r', period: '2026-11', payDate: '2026-11-25' }],
  [{ runId: 'r', grossPay: 3600000, appliedItemAmounts: { P134: 300000 } }],
  [],
  { planType: 'DC', dcPaidContribution: 100000, dcAccountBalance: 900000 },
)
assert.equal(dc.dcRequiredContribution, 300000)
assert.equal(dc.retirementPay, 1100000)
const docs = defaultYearEndRequirements.map((r) => ({ requirementId: r.id, status: '수령', note: '실습' }))
assert.equal(documentState({}), '미제출')
assert.equal(documentState({ documentReview: docs.slice(1) }), '일부 제출')
assert.equal(documentState({ documentReview: docs }), '제출 완료')
assert.equal(documentState({ documentReview: docs.map((d) => ({ ...d, status: '검토완료' })) }), '검증 완료')
assert.equal(documentState({ documentReview: [{ ...docs[0], status: '보완요청' }] }), '보완 요청')
assert.equal(documentState({ collection: { excluded: '퇴사' } }), '대상 제외')
console.log('PASS 회계연도 비례·개근·퇴직 기한·부족분·DC·서류 분류 6종')
const repo = new IndexedDbHrRepository()
await repo.initialize()
const svc = new PayrollService(repo)
const base = await repo.exportDatabase()
const run = await svc.createRun({ period: '2026-11', payDate: '2026-11-25', note: '연계검증' })
const entry = (await svc.entries(run.id))[0],
  id = entry.employmentId
const employee = (await repo.getEmployee(id))!
const send = async (change: Change) =>
  svc.changeOffice({ change, rev: (await svc.office()).rev, owner: 'TEST', reason: '검증' })
const policy = {
  ...proposal,
  approved: true,
  from: '2026-01-01',
  promotion: true,
  target: 1,
  frequency: '월별',
  evidence: '실습용 의결 기록',
  cap: 2,
  months: 3,
  carry: '근로자 신청',
}
await send({ type: 'policy', policy })
await assert.rejects(
  svc.changeOffice({ change: { type: 'policy', policy }, rev: 0, owner: 'TEST', reason: 'stale' }),
)
await qualifyFixture(repo, id)
await attendanceFixture(repo, id, '2026-11', '2026-11-14')
const row: GrantInput = {
  employee: id,
  kind: '추가 부여',
  date: '2026-11-02',
  expiry: '2026-11-30',
  paid: true,
  opening: 0,
  adjustment: 0,
  qty: 4,
  proof: '가상 의결서',
  reason: '검증',
}
await assert.rejects(send({ type: 'grant', rows: [row, row] }), /중복/)
assert.equal((await svc.office()).grants.length, 0)
await send({
  type: 'grant',
  rows: [row, { ...row, kind: '특별휴가', qty: 6, date: '2026-11-03', expiry: '2026-12-31' }],
})
const added = (await svc.office()).grants[0]
await send({ type: 'grant', rows: [{ ...row, id: added.id, adjustment: 1 }] })
assert.equal(balance((await svc.office()).grants[0]), 5)
await send({ type: 'grant', rows: [{ ...row, id: added.id, adjustment: 0 }] })
const ledger = async () => (await svc.annualLeave()).find((l) => l.employmentId === id && l.year === 2026)!
let l = await ledger()
await send({ type: 'review', ledger: l.id })
const original = await svc.office()
const samplePlan = { ...l, grantedDays: 15, carriedDays: 0, adjustedDays: 0, usedDays: 0 }
assert.equal(plan(samplePlan, original, '2026-06-30', employee.hireDate).total, 6)
assert.equal(plan(samplePlan, original, '2027-03-01', employee.hireDate).total, 12)
assert.equal(plan(samplePlan, original, '2025-12-31', employee.hireDate).total, 0)
const days = await svc.dailyAttendance(),
  day = days.find((d) => d.employmentId === id && d.workDate === '2026-11-04')!
const dayAt = async (date: string) =>
  (await svc.dailyAttendance()).find((d) => d.employmentId === id && d.workDate === date)!
const write = (d) => svc.saveAttendanceBatch([], [d], '사용 검증')
await write({ ...day, activity: 'ANNUAL_LEAVE', payTreatment: 'PAID' })
assert.equal((await ledger()).usedDays, l.usedDays + 1)
assert.equal(balance((await svc.office()).grants[0]), 3)
assert.notEqual(
  original.reviews[l.id].signature,
  reviewKey(await ledger(), await svc.office(), (await svc.operations()).calendarEvents),
)
await write({ ...day, updatedAt: (await dayAt(day.workDate)).updatedAt })
assert.equal((await ledger()).usedDays, l.usedDays)
const rest = original.grants[1].id
await assert.rejects(
  write({ ...day, updatedAt: '', activity: 'OFF', timeOffId: rest, paidCreditHours: 8 }),
  /잔여/,
)
await write({
  ...day,
  updatedAt: '',
  timeOffId: rest,
  nonWorkKind: 'OFF',
  nonWorkStartTime: '14:00',
  nonWorkEndTime: '17:00',
  paidCreditHours: 3,
  payTreatment: 'PAID',
})
assert.equal(balance((await svc.office()).grants[1]), 3)
await write({ ...day, updatedAt: (await dayAt(day.workDate)).updatedAt })
assert.equal(balance((await svc.office()).grants[1]), 6)
console.log('PASS 기존 원장·원자성·사용·취소·잔여 초과·검토 무효화')
for (const other of await svc.entries(run.id))
  if (other.id !== entry.id) await svc.deleteEntry(run.id, other.employmentId)
await svc.syncAttendance(run.id)
await svc.calculate(run.id)
const before = (await svc.results(run.id))[0]
const credit = { ...row, kind: '보상휴가', date: '2026-11-14', expiry: '2026-11-30', qty: 1.5, code: 'P120' }
await assert.rejects(send({ type: 'grant', rows: [credit] }))
await send({ type: 'grant', rows: [{ ...credit, agreement: '2026-11-01' }] })
await svc.validate(run.id)
const after = (await svc.results(run.id))[0]
assert.deepEqual(after.errors, [])
assert.equal(
  before.grossPay - after.grossPay,
  Math.round((await svc.office()).grants[2].conversion!.hourly * 1.5),
)
assert.equal(after.appliedItemAmounts?.P121, before.appliedItemAmounts?.P121)
console.log('PASS 대표 합의·일부 전환·야간 보존', before.grossPay, after.grossPay)
const fixture = await repo.exportDatabase()
const offday = await dayAt('2026-11-17')
await send({ type: 'grant', rows: [{ ...row, kind: '추가휴무', paid: false, qty: 8 }] })
const un = (await svc.office()).grants.at(-1)!
await assert.rejects(write({ ...offday, activity: 'ANNUAL_LEAVE', timeOffId: un.id }), /중복/)
const changedWeek = await dayAt('2026-11-10')
await assert.rejects(
  write({ ...changedWeek, activity: 'OFF', timeOffId: un.id, payTreatment: 'UNPAID', paidCreditHours: 0 }),
  /전환/,
)
assert.equal(balance((await svc.office()).grants.at(-1)!), 8)
await write({ ...offday, activity: 'OFF', timeOffId: un.id, payTreatment: 'UNPAID', paidCreditHours: 0 })
await svc.syncAttendance(run.id)
await svc.validate(run.id)
const unpaid = (await svc.results(run.id))[0]
assert.deepEqual(unpaid.errors, [])
assert(unpaid.appliedItemAmounts!.P140 > 0)
assert.equal(after.grossPay - unpaid.grossPay, unpaid.appliedItemAmounts!.P140)
await write({ ...offday, updatedAt: (await dayAt(offday.workDate)).updatedAt })
assert.equal(balance((await svc.office()).grants.at(-1)!), 8)
const holiday = await dayAt('2026-11-22')
await write({
  ...holiday,
  activity: 'WORK',
  startTime: '13:00',
  endTime: '00:00',
  endNextDay: true,
  breakStart: '19:00',
  breakMinutes: 60,
})
const hd = await dayAt(holiday.workDate)
assert.equal(hd.holidayHours, 10)
assert.equal(hd.holidayOvertimeHours, 2)
assert.equal(hd.nightHours, 2)
await svc.syncAttendance(run.id)
await svc.validate(run.id)
const holidayBefore = (await svc.results(run.id))[0]
const hdInput = { ...credit, agreement: '2026-11-01', date: holiday.workDate, code: 'P122' }
await assert.rejects(send({ type: 'grant', rows: [{ ...hdInput, qty: 17 }] }), /전환한도/)
await send({
  type: 'grant',
  rows: [
    { ...hdInput, qty: 2 },
    { ...hdInput, code: 'P121', qty: 0.5 },
  ],
})
const converted = (await svc.office()).grants.slice(-2)
assert.equal(converted[0].conversion!.hours, 16)
assert.equal(converted[1].conversion!.hours, 1)
await svc.validate(run.id)
const hAfter = (await svc.results(run.id))[0]
assert.deepEqual(hAfter.errors, [])
assert.equal(
  holidayBefore.grossPay - hAfter.grossPay,
  converted.reduce((n, x) => n + Math.round(x.qty * x.conversion!.hourly), 0),
)
const compDay = await dayAt('2026-11-24')
await write({
  ...compDay,
  timeOffId: converted[0].id,
  nonWorkKind: 'OFF',
  nonWorkStartTime: '14:00',
  nonWorkEndTime: '16:00',
  paidCreditHours: 2,
  payTreatment: 'PAID',
})
assert.equal(balance((await svc.office()).grants.at(-2)!), 0)
await write({ ...compDay, updatedAt: (await dayAt(compDay.workDate)).updatedAt })
assert.equal(balance((await svc.office()).grants.at(-2)!), 2)
console.log(
  'PASS 휴일 10시간·8시간 초과 2시간·야간 2시간 중첩·부분 전환·사용 복원·무급 공제',
  holidayBefore.grossPay - hAfter.grossPay,
  unpaid.appliedItemAmounts!.P140,
)
await send({ type: 'revoke', id: converted[0].id })
assert.equal((await svc.office()).revoked!.length, 1)
await assert.rejects(send({ type: 'revoke', id: converted[0].id }))
await repo.importDatabase(fixture)
const pay = await svc.createRun({ period: '2026-12', payDate: '2026-12-24', note: '지급 검증' })
for (const other of await svc.entries(pay.id))
  if (other.employmentId !== id) await svc.deleteEntry(pay.id, other.employmentId)
await attendanceFixture(repo, id, '2026-12', '2026-12-12')
await svc.syncAttendance(pay.id)
await svc.validate(run.id)
await svc.validate(pay.id)
const withoutPayout = (await svc.results(pay.id))[0]
const close = (id, step, carry = 0, waive = 0) =>
  send({ type: 'close', id, step, carry, waive, average: 0, proof: '시험 근거', verified: true })
const noSpecial = await repo.exportDatabase()
await send({
  type: 'grant',
  rows: [{ ...row, date: '2026-11-11', kind: '추가휴무', qty: 2, proof: '실습용 추가휴무 미사용 지급 근거' }],
})
const special = (await svc.office()).grants.at(-1)!
for (const step of ['초안', '검토', '확정']) await close(special.id, step)
await svc.validate(pay.id)
const specialResult = (await svc.results(pay.id))[0]
assert.deepEqual(specialResult.errors, [])
assert.equal(specialResult.appliedItemAmounts!.P143, specialResult.grossPay - withoutPayout.grossPay)
assert(specialResult.appliedItemAmounts!.P143 > 0 && !specialResult.appliedItemAmounts!.P134)
console.log('PASS 별도 가상 지급근거 추가휴무 P143 단독 정산', specialResult.appliedItemAmounts!.P143)
await repo.importDatabase(noSpecial)
await assert.rejects(close(original.grants[0].id, '초안', 0, 3))
for (const step of ['초안', '검토', '확정', '정정', '초안', '검토', '확정'])
  await close(original.grants[0].id, step)
for (const step of ['초안', '검토', '확정']) await close((await svc.office()).grants[2].id, step)
const payEntry = (await svc.entries(pay.id))[0]
await svc.saveEntry({ ...payEntry, itemAmounts: { ...payEntry.itemAmounts, P134: 200 } })
await assert.rejects(svc.calculate(pay.id), /중복/)
await svc.saveEntry({ ...payEntry, itemAmounts: { ...payEntry.itemAmounts, P134: 0 } })
await svc.validate(pay.id)
const result = (await svc.results(pay.id))[0],
  book = await svc.office()
assert.deepEqual(result.errors, [])
assert.equal(result.appliedItemAmounts!.P134, book.grants[0].close!.amount)
assert.equal(result.appliedItemAmounts!.P142, book.grants[2].close!.amount)
assert.equal(result.netPay, result.grossPay - result.totalDeductions)
assert.equal(book.grants[0].close!.payDate, '2026-12-24')
assert.equal((await svc.entries(pay.id))[0].itemAmounts?.P134, 0)
assert((await svc.yearEndTaxCases()).some((r) => r.employmentId === id && r.taxYear === 2026))
await svc.status(pay.id, 'CONFIRMED')
await svc.closeAttendance(pay.period)
await svc.status(pay.id, 'CLOSED')
await svc.status(pay.id, 'PAID')
assert((await svc.office()).grants[0].close?.paidAt)
await assert.rejects(close(original.grants[0].id, '정정'))
const statement = statementPresentation({
  run: (await svc.runs()).find((r) => r.id === pay.id),
  entry: (await svc.entries(pay.id))[0],
  result,
})
for (const code of ['P134', 'P142'])
  assert.match(statement.payments.find((p) => p.code === code)!.method, /시간 ×/)
assert.equal(result.taxableEarnings + result.nonTaxableEarnings, result.grossPay)
await assert.rejects(repo.resetScope('ATTENDANCE_PAYROLL', '2026-12', true), /연차·휴무/)
const statements = (await svc.yearEndTaxCases()).filter((r) => r.employmentId === id && r.taxYear === 2026)
assert.equal(statements.length, 1)
const increment = book.grants[0].close!.amount + book.grants[2].close!.amount
assert.equal(result.grossPay - withoutPayout.grossPay, increment)
assert.equal(result.taxableEarnings - withoutPayout.taxableEarnings, increment)
for (const code of ['pension', 'health', 'employment'])
  assert.equal(result.insuranceBaseCheck![code] - withoutPayout.insuranceBaseCheck![code], increment)
assert.equal(result.healthInsurance, withoutPayout.healthInsurance)
assert.equal(result.nationalPension, withoutPayout.nationalPension)
const summary = (await payrollSummary(svc)).find((s) => s.period === pay.period)!
assert.equal(summary.regular, result.grossPay)
const paidRun = (await svc.runs()).find((r) => r.id === pay.id)!
const earned = buildSimplifiedEarned(2026, 2, [employee], [paidRun], await svc.entries(pay.id), [result])
assert.equal(earned[0].salary, result.taxableEarnings)
const line = initialWithholding(paidRun, [result], await svc.entries(pay.id), []).lines.find(
  (l) => l.code === 'A01',
)!
assert.equal(line.gross, result.grossPay)
assert.equal(line.tax, result.incomeTax)
const allResults = (await repo.exportDatabase()).data.payrollResults
const activeRuns = (await svc.runs()).filter((r) => r.period.startsWith('2026-') && r.status !== 'DRAFT')
assert.equal(
  statements[0].grossPay,
  allResults
    .filter((r) => r.employmentId === id && activeRuns.some((s) => s.id === r.runId))
    .reduce((sum, r) => sum + r.taxableEarnings, 0),
)
console.log(
  'PASS 지급 전후 비교 · 보험 후보액·고지 보존·급여요약·A01·간이지급·연말정산',
  increment,
  withoutPayout.grossPay,
  result.grossPay,
  withoutPayout.incomeTax,
  result.incomeTax,
)
console.log('PASS 명세서 연결 산식·과세 합계·원장 월 초기화 보호')
const incentive = { ...row, date: '2026-11-10', qty: 1, proof: '이월 신청' }
await send({ type: 'grant', rows: [incentive] })
const carry = (await svc.office()).grants.at(-1)!
for (const step of ['초안', '검토', '확정']) await close(carry.id, step, 1)
const rolled = (await svc.office()).grants.filter((g) => g.parent === carry.id)
assert.equal(rolled.length, 1)
assert.equal(rolled[0].expiry, '2027-02-28')
await assert.rejects(close(carry.id, '정정'))
const selected = (await repo.listEmployees())
  .filter(
    (v) =>
      v.hireDate < '2026-01-01' &&
      !v.terminationDate &&
      v.employmentId !== id &&
      !base.data.annualLeaveLedgers.some(
        (l) => l.year === 2026 && l.employmentId === v.employmentId && (l.confirmedAt || l.remainingDays < 4),
      ),
  )
  .slice(0, 2)
assert.equal(selected.length, 2)
mock.timers.setTime(asOf('2026-07-03'))
const yLedgers = await svc.annualLeave()
const fiscalRows = selected.map((v) => ({
  ...row,
  date: '2026-01-01',
  kind: '회계연도',
  expiry: '2026-12-31',
  employee: v.employmentId,
  existing: yLedgers.some((l) => l.year === 2026 && l.employmentId === v.employmentId && l.grantedDays > 0),
}))
for (const r of fiscalRows) {
  const l = yLedgers.find((l) => l.year === 2026 && l.employmentId === r.employee)
  if (l && r.existing) {
    r.qty = Math.min(4, l.remainingDays, l.grantedDays)
    assert(r.qty >= 1)
  }
}
await send({ type: 'grant', rows: fiscalRows })
const annuals = (await svc.office()).grants.filter((g) => g.kind === '회계연도')
assert.equal(annuals.length, 2)
const firstBatch = async () => {
  const ev = (await svc.operations()).calendarEvents
  return annuals.map((g) => {
    const task = ev.find((e) => e.work?.annual && e.work.grantId === g.id)!
    return {
      id: g.id,
      revision: task.work!.revision,
      notice: { ...blankNotice, first: '2026-07-02', receipt: '2026-07-03', proof: '송달 기록' },
    }
  })
}
const bulk = await firstBatch()
await send({ type: 'notice', rows: bulk })
await assert.rejects(send({ type: 'notice', rows: bulk }), /변경된/)
const second = await firstBatch()
mock.timers.setTime(asOf('2026-07-13'))
const register = second.map((b, i) => ({
  ...b,
  notice: {
    ...b.notice,
    ...(i ? { reply: '2026-07-08', planned: '2026-08-19', days: 2 } : {}),
    second: '2026-07-13',
    designated: '2026-08-26',
    delivered: '2026-07-13',
  },
}))
await assert.rejects(send({ type: 'notice', rows: register }), /2차/)
mock.timers.setTime(asOf('2026-07-14'))
for (const b of register) b.notice.second = b.notice.delivered = '2026-07-14'
await send({ type: 'notice', rows: register })
const noticeEvents = (await svc.operations()).calendarEvents.filter((e) => e.work?.notice?.second)
assert.equal(noticeEvents.length, 2)
assert.equal(
  noticeEvents.reduce((n, e) => n + e.work!.notice!.days, 0),
  2,
)
const changed = structuredClone(noticeEvents[0])
changed.work!.stages[0].endDate = '2026-08-30'
await assert.rejects(repo.saveWorkEvents([changed]))
mock.timers.setTime(asOf('2026-12-14'))
console.log('PASS 이월·원장 연결·촉진 통보 수령·일부/미회신 2차 일괄·중복·기한 보호')
const swap = {
  type: 'swap',
  employee: selected[0].employmentId,
  original: '2027-01-01',
  replacement: '2027-01-05',
  agreement: '2026-12-10',
  notified: '2026-12-14',
  proof: '사전 합의·수령',
}
const cal = (await svc.operations()).calendarEvents
if (!dayPolicy(swap.original, cal, selected[0]).statutory) {
  const template = cal.find(
    (e) =>
      e.scope === 'COMPANY' && e.affectsAttendance && e.eventType === 'STATUTORY' && e.appliesTo === 'ALL',
  )!
  assert(template)
  await svc.saveOperation('calendarEvents', {
    ...template,
    id: 'TEST-JAN',
    title: '가상 휴일',
    startDate: swap.original,
    endDate: swap.original,
  })
}
await assert.rejects(send({ ...swap, original: '2026-05-01' }))
await assert.rejects(send({ ...swap, proof: '' }))
await send(swap)
const schedule = (await svc.operations()).calendarEvents
assert.equal(dayPolicy(swap.original, schedule, selected[0]).statutory, false)
assert.equal(dayPolicy(swap.replacement, schedule, selected[0]).statutory, true)
assert.equal(dayPolicy(swap.original, schedule, selected[1]).statutory, true)
await assert.rejects(send(swap))
console.log('PASS 사전 휴일대체·법정휴일·대상 격리·소급·증빙·중복 제한')
const waiveCase = noticeEvents.find((e) => !e.work!.notice!.days)!
const expectedGrant = annuals.find((g) => g.id === waiveCase.work!.grantId)!
mock.timers.setTime(asOf('2027-01-02'))
await assert.rejects(close(expectedGrant.id, '초안', 0, expectedGrant.qty), /서면/)
const evidence = structuredClone(waiveCase)
for (const index of [0, 2])
  evidence.work!.stages[index].files.push({
    id: 'proof-' + index,
    name: '시험서면.txt',
    type: 'text/plain',
    size: 4,
    dataUrl: 'data:text/plain;base64,dGVzdA==',
    uploadedAt: '2026-07-14',
  })
await repo.saveWorkEvents([evidence])
for (const step of ['초안', '검토', '확정']) await close(expectedGrant.id, step, 0, expectedGrant.qty)
const resolved = (await svc.office()).grants.find((g) => g.id === expectedGrant.id)!
assert.equal(resolved.close!.waive, expectedGrant.qty)
assert.equal(resolved.close!.pay, 0)
console.log('PASS 촉진 체크만으로 소멸 차단 · 양 단계의 서면·수령·별도 검토·마감 후 분리')
const backup = await repo.exportDatabase()
assert.deepEqual(
  backup.data.payrollResults.filter((r) => base.data.payrollResults.some((b) => b.id === r.id)),
  base.data.payrollResults,
)
await repo.importDatabase(backup)
assert.deepEqual(await svc.office(), backup.data.company.timeOffice)
console.log(
  'PASS P134·P142 정산·급여 반영·수기 중복·마감·지급·기존 이력·백업 복원',
  result.appliedItemAmounts?.P134,
  result.appliedItemAmounts?.P142,
)
