import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { IndexedDbHrRepository } from '../src/infrastructure/db/indexedDb'
import { DB_NAME, DB_VERSION, STORES } from '../src/infrastructure/db/config'
import { requestToPromise, transactionDone } from '../src/infrastructure/db/idbUtils'
import { PayrollService } from '../src/modules/payroll/payrollService'
import {
  DEMO_WORK_CUTOFF,
  DEMO_WORK_META_KEY,
  buildCompletedLeaveIssues,
  completeRetirementsThroughCutoff,
  completeWorkEventThroughCutoff,
  completeYearEndCasesThroughCutoff,
  syncIssueProgressThroughCutoff,
} from '../src/modules/operations/demoWorkCompletion'
import {
  adjacentCycles,
  defaultWorkSettings,
  templateTask,
  validateWork,
  workTemplates,
} from '../src/modules/operations/workSchedule'
import { annualGroup } from '../src/modules/entitlements/AnnualBoard'
import {
  dayTodoSummary,
  isGanttWorkflow,
  isUrgentSchedule,
  payrollPhaseGroup,
  scheduleTopic,
} from '../src/modules/operations/schedulePresentation'
import { manualScheduleRows } from '../src/modules/operations/manualSchedule'
import { GanttTimeline } from '../src/modules/operations/GanttTimeline'
import { PeriodCalendar } from '../src/modules/operations/PeriodCalendar'
import { WorkSchedulePage } from '../src/modules/operations/WorkSchedulePage'
import { projectWork } from '../src/modules/operations/planningReview'
import { seoulDate } from '../src/modules/payroll/companyInfo'
import { qualifyFixture, attendanceFixture } from './helpers/payroll-qualification-fixture'
import type { Employment, LeaveCase, RetirementSettlement } from '../src/domain/types'

Object.assign(globalThis, { React })

// 1. Verify 2026 NTS / COMWEL year-end & total-pay schedules and tax-year grouping
assert(!workTemplates.some((t) => t.id === 'ANNUAL-11-3'), 'ANNUAL-11-3 should be moved out of November')
const decPrep2026 = templateTask(workTemplates.find((t) => t.id === 'ANNUAL-12-4')!, '2026-12', defaultWorkSettings)!
assert.equal(decPrep2026.startDate, '2026-12-01')
assert.equal(decPrep2026.endDate, '2026-12-31')
assert(annualGroup(decPrep2026).includes('2026년 귀속 연말정산'))

const jan2026 = templateTask(workTemplates.find((t) => t.id === 'ANNUAL-1-0')!, '2026-01', defaultWorkSettings)!
assert.equal(jan2026.startDate, '2026-01-15', 'NTS simplified service opens Jan 15')
assert.equal(jan2026.endDate, '2026-01-31')
assert(annualGroup(jan2026).includes('2025년 귀속 연말정산'))

const feb2026 = templateTask(workTemplates.find((t) => t.id === 'ANNUAL-2-0')!, '2026-02', defaultWorkSettings)!
assert.equal(feb2026.startDate, '2026-02-01')
assert.equal(feb2026.endDate, '2026-02-28')
assert(annualGroup(feb2026).includes('2025년 귀속 연말정산'))

const marPay2026 = templateTask(workTemplates.find((t) => t.id === 'ANNUAL-3-0')!, '2026-03', defaultWorkSettings)!
assert.equal(marPay2026.endDate, '2026-03-10')
assert(annualGroup(marPay2026).includes('2025년 귀속 연말정산'))

const marTotal2026 = templateTask(workTemplates.find((t) => t.id === 'ANNUAL-3-1')!, '2026-03', defaultWorkSettings)!
assert.equal(marTotal2026.endDate, '2026-03-16', '2026-03-15 is Sunday so rolls to Monday 2026-03-16')

const adj2026 = adjacentCycles(2026, defaultWorkSettings)
assert(adj2026.some((e) => e.work?.templateId === 'ANNUAL-12-4' && e.work.period === '2025-12'))
assert(adj2026.some((e) => e.work?.templateId === 'ANNUAL-1-0' && e.work.period === '2027-01'))
assert(adj2026.some((e) => e.work?.templateId === 'ANNUAL-3-0' && e.work.period === '2027-03'))
assert(
  annualGroup(adj2026.find((e) => e.work?.templateId === 'ANNUAL-1-0')!).includes('2026년 귀속 연말정산'),
)

// 2. Real IndexedDB test with lightweight 3-employee fixture covering Oct/Nov PAID, Dec CALCULATED,
// withholding drafts, daily worker 2026-11 closed, leaves/issues, year-end 2025/2026, retirements.
const repo = new IndexedDbHrRepository()
await repo.initialize()
const service = new PayrollService(repo)
const allEmps = await repo.listEmployees()
const existingIssues = (await repo.operations()).issues
const issueEmpIds = new Set(existingIssues.map((i) => i.employmentId).filter(Boolean) as string[])
const picked = [
  ...allEmps.filter((e) => issueEmpIds.has(e.employmentId)),
  ...allEmps.filter(
    (e) =>
      !issueEmpIds.has(e.employmentId) &&
      /^EMPLOY-\d{5}$/.test(e.employmentId) &&
      e.hireDate < '2025-01-01' &&
      !e.terminationDate,
  ),
].slice(0, 3)

const db = await requestToPromise<IDBDatabase>(indexedDB.open(DB_NAME, DB_VERSION))
const company = await repo.getCompany()
const txInit = db.transaction([STORES.company, STORES.employments, STORES.visas, STORES.leaveCases, STORES.retirementSettlements], 'readwrite')
const doneInit = transactionDone(txInit)
txInit.objectStore(STORES.company).put({
  ...company,
  demoHistoryVersion: 1,
  demoPayrollVersion: 1,
  demoScenarioVersion: 4,
})
const empStore = txInit.objectStore(STORES.employments)
for (const e of await requestToPromise<Employment[]>(empStore.getAll())) {
  if (!picked.some((p) => p.employmentId === e.id)) empStore.delete(e.id)
}
const visaStore = txInit.objectStore(STORES.visas)
for (const v of await requestToPromise<{ id: string; employmentId: string }[]>(visaStore.getAll())) {
  if (!picked.some((p) => p.employmentId === v.employmentId)) visaStore.delete(v.id)
}
const sampleLeaves: LeaveCase[] = [
  {
    id: 'LC-DEMO-V074-parental',
    employmentId: picked[0].employmentId,
    kind: 'PARENTAL',
    startDate: '2026-07-01',
    endDate: '2026-09-30',
    companyPayRate: 0,
    pensionExceptionApproved: true,
    healthDeferred: true,
    healthPremiumOverride: null,
    employmentBaseOverride: null,
    benefitAmount: 2500000,
    averageWageExcluded: false,
    yearEndNote: '육아휴직',
    note: '육아휴직 3개월',
    updatedAt: '2026-07-01T00:00:00Z',
  },
  {
    id: 'LC-DEMO-V074-maternity',
    employmentId: picked[1].employmentId,
    kind: 'MATERNITY',
    startDate: '2026-07-19',
    endDate: '2026-09-16',
    companyPayRate: 1,
    pensionExceptionApproved: false,
    healthDeferred: false,
    healthPremiumOverride: null,
    employmentBaseOverride: null,
    benefitAmount: 0,
    averageWageExcluded: true,
    yearEndNote: '출산',
    note: '출산전후휴가 60일',
    updatedAt: '2026-07-19T00:00:00Z',
  },
  {
    id: 'LC-DEMO-V074-family',
    employmentId: picked[2].employmentId,
    kind: 'FAMILY_CARE',
    startDate: '2026-10-02',
    endDate: '2026-10-02',
    companyPayRate: 0,
    pensionExceptionApproved: false,
    healthDeferred: false,
    healthPremiumOverride: null,
    employmentBaseOverride: null,
    benefitAmount: 0,
    averageWageExcluded: false,
    yearEndNote: '돌봄',
    note: '가족돌봄휴가',
    updatedAt: '2026-10-02T00:00:00Z',
  },
]
sampleLeaves.forEach((l) => txInit.objectStore(STORES.leaveCases).put(l))
const sampleRetirements: RetirementSettlement[] = [
  {
    id: 'RET-PAST',
    employmentId: picked[0].employmentId,
    calculationDate: '2026-11-30',
    terminationDate: '2026-11-30',
    serviceDays: 700,
    averageDailyWage: 150000,
    ordinaryDailyWage: 140000,
    appliedDailyWage: 150000,
    retirementPay: 5000000,
    status: 'DRAFT',
    ruleVersion: 'KR-RBA-2026',
    note: '과거 퇴직',
  },
  {
    id: 'RET-RECENT',
    employmentId: picked[1].employmentId,
    calculationDate: '2026-12-10',
    terminationDate: '2026-12-10',
    serviceDays: 700,
    averageDailyWage: 150000,
    ordinaryDailyWage: 140000,
    appliedDailyWage: 150000,
    retirementPay: 5000000,
    status: 'DRAFT',
    ruleVersion: 'KR-RBA-2026',
    note: '최근 퇴직(14일 이내)',
  },
]
sampleRetirements.forEach((r) => txInit.objectStore(STORES.retirementSettlements).put(r))
await doneInit
db.close()

for (const emp of picked) {
  await qualifyFixture(repo, emp.employmentId)
  await attendanceFixture(repo, emp.employmentId, '2026-10', '2026-10-31')
  await attendanceFixture(repo, emp.employmentId, '2026-11', '2026-11-30')
  await attendanceFixture(repo, emp.employmentId, '2026-12', '2026-12-18')
}

await repo.ensureDemoHistory()
const snapshot1 = await repo.exportDatabase()
const ops = await service.operations()
const employees = await repo.listEmployees()

// 3. Payroll 2026-10 & 2026-11 PAID, 2026-12 CALCULATED, withholding drafts saved
const runs = await repo.listPayrollRuns()
assert.equal(runs.find((r) => r.period === '2026-10')?.status, 'PAID', '2026-10 payroll must be PAID')
assert.equal(runs.find((r) => r.period === '2026-11')?.status, 'PAID', '2026-11 payroll must be PAID')
assert.equal(runs.find((r) => r.period === '2026-12')?.status, 'CALCULATED', '2026-12 payroll must be CALCULATED')
assert.equal((await repo.withholdingDraft('PAYRUN-2026-10'))?.reviewed, true)
assert.equal((await repo.withholdingDraft('PAYRUN-2026-11'))?.reviewed, true)

// 4. Daily worker 2026-11 generated, confirmed & closed; 2026-12 stays unconfirmed
const dailyClosed = await repo.dailyClosedPeriods()
assert(dailyClosed['2026-11'], '2026-11 daily work should be closed (due 2026-12-15)')
assert(!dailyClosed['2026-12'], '2026-12 daily work should remain open until 2027-01-15')
const dailyRecords = await repo.listDailyWorkRecords()
assert(dailyRecords.some((r) => r.workDate.startsWith('2026-11') && !!r.confirmedAt))
assert(dailyRecords.filter((r) => r.workDate.startsWith('2026-12')).every((r) => !r.confirmedAt))

// 5. Year-end cases: 2025 CONFIRMED, 2026 unconfirmed prep annotated with 12/15 notice
const yeCases = await repo.listYearEndTaxCases()
assert(yeCases.filter((c) => c.taxYear === 2025).every((c) => c.status === 'CONFIRMED'))
assert(
  yeCases.some(
    (c) =>
      c.taxYear === 2026 &&
      c.status !== 'CONFIRMED' &&
      c.grossPay > 0 &&
      c.collection?.requested === '2026-12-15',
  ),
)

// 6. Retirements: termination <= 2026-12-04 CONFIRMED, newer stays DRAFT
const rets = await repo.listRetirementSettlements()
assert.equal(rets.find((r) => r.id === 'RET-PAST')?.status, 'CONFIRMED')
assert.equal(rets.find((r) => r.id === 'RET-RECENT')?.status, 'DRAFT')

// 7. Derived leave issues processed through cutoff
assert.equal(ops.issues.find((i) => i.id === 'CASE-LC-DEMO-V074-parental')?.status, 'CLOSED')
assert.equal(ops.issues.find((i) => i.id === 'CASE-LC-DEMO-V074-family')?.status, 'CLOSED')
assert.equal(ops.issues.find((i) => i.id === 'CASE-LC-DEMO-V074-maternity')?.status, 'OPEN')
assert.equal(
  ops.issues.find((i) => i.id === 'CASE-LC-DEMO-V074-maternity')?.progress?.[5]?.status,
  '진행',
)
assert.equal(ops.issues.find((i) => i.id === 'ISS-LEMON-PERSONAL-1')?.status, 'CLOSED')
assert.equal(ops.issues.find((i) => i.id === 'ISS-LEMON-PERSONAL-0')?.status, 'OPEN')

// Also validate pure helpers directly
const pureIssues = buildCompletedLeaveIssues(sampleLeaves, [], DEMO_WORK_CUTOFF)
assert.equal(pureIssues.length, 3)
const pureRets = completeRetirementsThroughCutoff(sampleRetirements, DEMO_WORK_CUTOFF)
assert.deepEqual(pureRets.map((r) => r.id), ['RET-PAST'])
const pureYe = completeYearEndCasesThroughCutoff([], picked, [], [], DEMO_WORK_CUTOFF)
assert.equal(pureYe.length, 3)

// 8. Validate all 2026 work events after completion
const work2026 = ops.calendarEvents.filter(
  (e) => e.work && !e.work.deletedAt && (e.startDate.startsWith('2026-') || e.work.period.startsWith('2026')),
)
assert(work2026.length > 100, '2026 work events should be populated')
for (const e of work2026) {
  if (e.work!.workflowDocumentId) continue
  validateWork(projectWork(e, ops.policyDocuments), employees)
}
// Legacy ANNUAL-11-3 should not be active
assert(!ops.calendarEvents.some((e) => e.work?.templateId === 'ANNUAL-11-3' && !e.work.deletedAt))

// 9. December 2026 payroll stages: aligned to real payDate 2026-12-24
const decPayroll = ops.calendarEvents.find(
  (e) => e.work?.templateId === 'PAYROLL' && e.work.period === '2026-12',
)!
assert(decPayroll, '2026-12 payroll task should exist')
assert.equal(decPayroll.work!.payrollAnchor, '2026-12-24')
assert.equal(decPayroll.work!.status, '진행중')
for (const s of decPayroll.work!.stages) {
  if (s.endDate <= DEMO_WORK_CUTOFF) {
    assert.equal(s.status, '완료', `Stage ${s.title} ending ${s.endDate} should be 완료`)
    assert.equal(s.completedAt, s.endDate)
    assert(s.checks.every((c) => c.done))
    if (s.evidenceRequired) assert(s.files.length > 0)
  } else if (s.startDate > DEMO_WORK_CUTOFF) {
    assert.equal(s.status, '예정', `Stage ${s.title} starting ${s.startDate} should be 예정`)
  }
}

// 10. Urgent demo tasks seeded with expected states
const urgentIds = ['URGENT-DEMO-20261215', 'URGENT-DEMO-20261222', 'URGENT-DEMO-20261224']
const urgentEvents = urgentIds.map((id) => ops.calendarEvents.find((e) => e.id === id)!)
assert(urgentEvents.every(Boolean), 'All 3 urgent demo events must exist')
assert.deepEqual(
  urgentEvents.map((e) => e.work!.status),
  ['완료', '예정', '진행중'],
)
assert(urgentEvents.every((e) => isUrgentSchedule(e) && e.important && scheduleTopic(e) === '긴급·수시'))

// 11. Idempotency: second ensureDemoHistory() call must be a complete no-op
await repo.ensureDemoHistory()
const snapshot2 = await repo.exportDatabase()
assert.deepEqual(snapshot2.data, snapshot1.data, 'Second ensureDemoHistory() must be a no-op')

const dbCheck = await requestToPromise<IDBDatabase>(indexedDB.open(DB_NAME, DB_VERSION))
const txCheck = dbCheck.transaction(STORES.meta, 'readonly')
const metaMarker = await requestToPromise<{ id: string; value: string } | undefined>(
  txCheck.objectStore(STORES.meta).get(DEMO_WORK_META_KEY),
)
await transactionDone(txCheck)
dbCheck.close()
assert.equal(metaMarker?.value, DEMO_WORK_CUTOFF)

// 12. Issue sync helper
const manualIssueSync = syncIssueProgressThroughCutoff(
  {
    id: 'ISS-TEST',
    occurredDate: '2026-11-01',
    category: '산재·요양',
    severity: 'HIGH',
    title: '테스트 이슈',
    description: '검증용',
    sourceType: 'MANUAL',
    sourceId: 'TEST',
    status: 'OPEN',
    manual: true,
    createdAt: '2026-11-01T00:00:00Z',
  },
  DEMO_WORK_CUTOFF,
)
assert(manualIssueSync.changed)

// 13. dayTodoSummary & payrollPhaseGroup
const decEvents = ops.calendarEvents.filter((e) => !e.supersededBy && !e.work?.deletedAt)
const dec15 = dayTodoSummary(decEvents, '2026-12-15')
assert.equal(dec15.gantt.length, 1)
assert.equal(dec15.urgent.length, 1)
assert.equal(dec15.urgentPending, 0)
assert(dec15.regular.length > 0)

const dec22 = dayTodoSummary(decEvents, '2026-12-22')
assert.equal(dec22.urgent.length, 1)
assert.equal(dec22.urgentPending, 1)

const dec25 = dayTodoSummary(decEvents, '2026-12-25')
assert(dec25.holidays.some((h) => h.title === '성탄절'))
assert(!dec25.regular.some((e) => e.title === '성탄절'))

assert.equal(payrollPhaseGroup('근태·수당·공제·인사변동 취합').label, '근태')
assert.equal(payrollPhaseGroup('내부 검증·전달본 확정').label, '검증')
assert.equal(payrollPhaseGroup('내부 급여 계산·질의·회신').label, '급여')
assert.equal(payrollPhaseGroup('회사 최종 승인').label, '승인·이체')
assert.equal(payrollPhaseGroup('급여 지급 확인').label, '지급')
assert.equal(payrollPhaseGroup('세무사에게 최종 지급자료 전달').label, '명세·신고')

// 14. Manual urgent schedule persistence & SSR checks
const urgentRows = manualScheduleRows({
  id: 'URGENT-TEST-ROW',
  title: '긴급 테스트 할일',
  start: '2026-12-23',
  end: '2026-12-23',
  repeat: 'NONE',
  interval: 1,
  until: '2026-12-31',
  note: '수시 발생',
  urgent: true,
})
await service.saveWorkEvents(urgentRows)
assert.equal(completeWorkEventThroughCutoff(urgentRows[0], DEMO_WORK_CUTOFF, employees).changed, false)

const ganttHtml = renderToStaticMarkup(
  <GanttTimeline
    month="2026-12"
    events={[decPayroll]}
    selectedDate="2026-12-15"
    onSelectStage={() => {}}
    onSelectDay={() => {}}
  />,
)
assert(ganttHtml.includes('근태'))
assert(ganttHtml.includes('기준일 2026-12-18'))

const summaryCalHtml = renderToStaticMarkup(
  <PeriodCalendar
    month="2026-12"
    events={[...decEvents, ...urgentRows]}
    summaryMode
    ganttEvents={decEvents.filter(isGanttWorkflow)}
    selectedDate="2026-12-22"
    onSelect={() => {}}
    onDay={() => {}}
  />,
)
assert(summaryCalHtml.includes('급여 외'))
assert(summaryCalHtml.includes('긴급 추가'))

const pageHtml = renderToStaticMarkup(<WorkSchedulePage service={service} />)
for (const text of ['월 전체', '특정일', '긴급 추가', '수기입력', `${seoulDate().slice(0, 7)} 전체 적용업무표`]) {
  assert(pageHtml.includes(text), `WorkSchedulePage should include "${text}"`)
}
assert(!pageHtml.includes('변경안 검토'))
assert(!pageHtml.includes('기존 기획 예시'))
assert(!pageHtml.includes('직원별 연차 촉진'))

console.log(
  'PASS full 12/18 operational sync: Oct/Nov PAID, Dec CALCULATED, withholding drafts, daily 2026-11 closed, leave issues, 2025/2026 year-end, retirements, NTS/COMWEL schedule alignment, idempotency, Gantt/calendar SSR',
)
