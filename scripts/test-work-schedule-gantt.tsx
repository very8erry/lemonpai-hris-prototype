import {createPlans,detect,finalize} from '../src/modules/operations/stagePlan'
import {approveAssignment,candidates} from '../src/modules/operations/workAssignment'
import 'fake-indexeddb/auto'
import {schedulePlans,schedulePurpose} from '../src/modules/operations/schedulePurpose'
import {payrollTask,makeTask,stage} from '../src/modules/operations/workSchedule'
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
import { annualGroup, sortAnnualGroups } from '../src/modules/entitlements/AnnualBoard'
import { demoDay, scenarioIds } from '../src/fixtures/scenarios'
import { monthlyStatus } from '../src/app/monthlyStatus'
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
{
 const tax=adj2026.find(e=>e.work?.templateId==='ANNUAL-1-0')!
 assert.deepEqual(tax.work!.stages.map(s=>s.endDate),['2027-01-14','2027-01-19','2027-01-31'])
 for(const row of [decPrep2026,tax,jan2026,feb2026,marPay2026])assert.equal(scheduleTopic(row),'연말정산')
 for(const row of adj2026.filter(e=>['ANNUAL-12-3','ANNUAL-1-3'].includes(e.work!.templateId)))assert.equal(scheduleTopic(row),'신년 준비')
 const pay=payrollTask('2026-12',undefined,defaultWorkSettings,[])
 const doc=makeTask('DOC-NOTICE-STAFF-MATERIAL-202610-03','2026-12','개인별 명세서 교부·오류 후속 확인','문서 연동',[stage('본문·첨부와 적용대상 확인','2026-12-01','2026-12-28')])
 const before=JSON.stringify([pay,doc])
 const plans=schedulePlans([pay,doc])
 assert.equal(plans.length,1)
 assert.equal(plans[0].work!.stages.length,11)
 assert(plans[0].work!.stages[1].checks.some(c=>c.label.includes('미확정')&&c.required))
 assert.equal(JSON.stringify([pay,doc]),before)
 assert.deepEqual(schedulePlans(plans),plans)
 doc.work!.manual=true
 assert.equal(schedulePlans([pay,doc]).length,2)
 const exit=makeTask('EXIT','2026-12-22','퇴사','인사 변동',[stage('원천·적용조건 확인','2026-12-19','2026-12-22')])
 assert(schedulePurpose(exit).work!.stages[0].materials.includes('사직일'))
 exit.work!.status='완료'
 assert.equal(schedulePurpose(exit),exit)
 console.log('PASS payroll prerequisites, separate annual cycles, source preservation and exit evidence')
}

assert(adj2026.some((e) => e.work?.templateId === 'ANNUAL-12-4' && e.work.period === '2025-12'))
assert(adj2026.some((e) => e.work?.templateId === 'ANNUAL-1-0' && e.work.period === '2027-01'))
assert(adj2026.some((e) => e.work?.templateId === 'ANNUAL-3-0' && e.work.period === '2027-03'))
assert(
  annualGroup(adj2026.find((e) => e.work?.templateId === 'ANNUAL-1-0')!).includes('2026년 귀속 연말정산'),
)

// 1b. Annual board sorting: most recent / upcoming first
const sortedGroups = sortAnnualGroups([
  ['2025년 귀속 연말정산', [jan2026, feb2026, marPay2026]],
  ['2026년 귀속 연말정산', [decPrep2026]],
])
assert.equal(sortedGroups[0][0], '2026년 귀속 연말정산')
assert.equal(sortedGroups[1][0], '2025년 귀속 연말정산')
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

// 7. Derived leave issues processed through cutoff — NO skipped '해당없음' on parental leave review!
const parentalIssue = ops.issues.find((i) => i.id === 'CASE-LC-DEMO-V074-parental')!
assert.equal(parentalIssue.status, 'CLOSED')
assert.equal(parentalIssue.category, '육아')
assert.equal(parentalIssue.progress?.length, 7)
assert(parentalIssue.progress?.every((p) => p.status === '완료'), 'All 7 Shin Seoyeon parental steps must be 완료')

assert.equal(ops.issues.find((i) => i.id === 'CASE-LC-DEMO-V074-family')?.status, 'CLOSED')
const matIssue = ops.issues.find((i) => i.id === 'CASE-LC-DEMO-V074-maternity')!
assert.equal(matIssue.status, 'OPEN')
assert.equal(matIssue.progress?.[4]?.status, '완료', 'Step 4 육아휴직 검토·처리 must be 완료, not 해당없음')
assert(matIssue.progress?.[4]?.note.includes('추후 분할사용'))
assert.equal(matIssue.progress?.[5]?.status, '진행')

const personal1 = ops.issues.find((i) => i.id === 'ISS-LEMON-PERSONAL-1')!
assert.equal(personal1.status, 'CLOSED')
assert(personal1.progress?.every((p) => p.status === '완료'))
assert.equal(ops.issues.find((i) => i.id === 'ISS-LEMON-PERSONAL-0')?.status, 'OPEN')

// 7b. December 2026 demoDay produces real sick, annual, personal off, and training counts
const testIds = scenarioIds(allEmps)
const decDays = []
for (const e of allEmps.slice(0, 120)) {
  for (let d = 1; d <= 18; d++) {
    decDays.push(demoDay(e, `2026-12-${String(d).padStart(2, '0')}`, testIds))
  }
}
const decTotals = { sick: 0, annual: 0, off: 0, other: 0 }
for (let d = 1; d <= 18; d++) {
  const s = monthlyStatus(decDays, `2026-12-${String(d).padStart(2, '0')}`, [], [], '2026-12-25')
  decTotals.sick += s.sick
  decTotals.annual += s.annual
  decTotals.off += s.off
  decTotals.other += s.other
}
assert(decTotals.sick > 0, 'December should have sick leave records')
assert(decTotals.annual > 0, 'December should have annual leave records')
assert(decTotals.off > 0, 'December should have personal off records')
assert(decTotals.other > 0, 'December should have other (training) records')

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
assert.equal(decPayroll.startDate, '2026-12-21')
assert.equal(decPayroll.endDate, '2026-12-24')
const monthClose = ops.calendarEvents.find(e=>e.work?.templateId==='MONTH-0' && e.work.period==='2026-12')!
assert.equal(monthClose.startDate,'2026-12-31')
assert.equal(monthClose.endDate,'2026-12-31')
assert(monthClose.work!.stages.some(s=>s.title.includes('차이')))
assert.equal(monthClose.work!.status,'예정')
assert.equal(decPayroll.work!.status, '예정')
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
assert.equal(dec15.gantt.length, 0, 'No payroll tasks before the review week')
assert.equal(dayTodoSummary(decEvents, '2026-12-18').gantt.length, 0)
assert.equal(dayTodoSummary(decEvents, '2026-12-19').gantt.length, 0, 'Skip idle weekend')
assert.equal(dayTodoSummary(decEvents, '2026-12-24').gantt.length, 1)
assert.equal(dayTodoSummary(decEvents, '2026-12-28').gantt.length, 0)
assert(dayTodoSummary(decEvents, '2026-12-31').regular.some(e=>e.work?.templateId==='MONTH-0'))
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
{
 const staff=['A','B','C','D','E'].map(id=>({employeeNumber:id,employmentId:id,name:id,organizationName:'인사팀',job:'급여 운영',status:'ACTIVE' as const,hireDate:'2020-01-01',terminationDate:null}))
 const tasks=manualScheduleRows({title:'급여 검토',start:'2026-12-10',end:'2026-12-10',repeat:'WEEK',interval:1,until:'2026-12-17',note:''})
 const busy=structuredClone(tasks[0])
 busy.work!.owner='A'
 staff[3].hireDate='2026-12-12'
 staff[4].organizationName='영업팀'
 const list=candidates(tasks,staff,[{employmentId:'C',startDate:'2026-12-17',endDate:null}],[busy])
 assert.deepEqual(list.map(p=>p.id),['B','A','E'])
 assert.throws(()=>approveAssignment(tasks,list,'C'))
 const assigned=approveAssignment(tasks,list,'A')
 assert.equal(assigned.length,2)
 assert(assigned.every(e=>e.work!.assignment?.recommended==='B (B)'&&e.work!.owner==='A (A)'&&e.work!.stages[0].owner==='A (A)'))
 assert(!tasks[0].work!.assignment)
 assert.equal(candidates(urgentRows,[{...staff[0],status:'TERMINATED'}],[],[]).length,0)
 console.log('PASS assignment ranking, workload, repeated leave, review override and original preservation')
}
{
 // This suite keeps only three employees. Assign explicit roles in the isolated planning input.
 const sources=await service.scheduleSources()
 const ctx={sources:{...sources,employees:sources.employees.map((p,i)=>({...p,job:['인사 운영','급여 운영','재무 관리'][i],organizationName:'인사팀',status:'ACTIVE' as const,hireDate:'2025-01-01',terminationDate:null})),leaves:[]},events:decEvents}
 const tasks=manualScheduleRows({title:'급여 등록 검증',start:'2026-12-21',end:'2026-12-24',repeat:'WEEK',interval:1,until:'2026-12-28',note:''})
 const plans=createPlans(tasks,detect(tasks[0].title),ctx)
 assert.equal(plans.length,2)
 assert.equal(plans[0].lines.length,11)
 assert.equal(plans[0].lines[10].phase.startDate,'2026-12-24')
 assert(new Set(plans[0].lines.map(l=>l.employeeId)).size>1)
 assert.equal(createPlans(urgentRows,'채용',ctx)[0].lines.length,6)
 assert.equal(detect('퇴직 급여 정산'),'퇴직정산')
 const last=plans[1].lines[10]
 const id=last.employeeId
 last.employeeId=''
 assert.throws(()=>finalize(plans,ctx),/2회차 11단계/)
 last.employeeId=id
 last.phase.startDate='2026-12-01'
 assert.throws(()=>finalize(plans,ctx),/기간/)
 last.phase.startDate=last.phase.endDate
 const rows=finalize(plans,ctx)
 assert.equal(new Set(rows.flatMap(r=>r.work!.stages.map(s=>s.assignment!.reviewedAt))).size,1)
 await service.saveWorkEvents(rows)
 const saved=(await service.operations()).calendarEvents.filter(e=>rows.some(r=>r.id===e.id))
 assert.equal(saved.length,2)
 assert(saved.every(e=>e.work!.stages.length===11&&e.work!.stages.every(s=>s.owner===s.assignment?.owner)))
 console.log('PASS stage assignment, repeat validation and 22 approved stages persisted')
}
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
assert(ganttHtml.includes('12/21') && ganttHtml.includes('12/24'))
assert(ganttHtml.includes('월말') && ganttHtml.includes('명세서'))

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
for (const text of ['월 전체', '1일', '15일', '31일', '긴급 추가', '수기입력', '업무 단계', '달력', '목록']) {
  assert(pageHtml.includes(text), `WorkSchedulePage should include "${text}"`)
}
assert(pageHtml.includes('월간 업무 간트'))
for (const extra of ['12개월 현황','급여 단계','summaryCalendar','ganttPanel','<table','연간 업무 간트','aria-label="업무 분야"']) {
  assert(!pageHtml.includes(extra), 'Initial view should not duplicate '+extra)
}
assert(!pageHtml.includes('aria-label="특정일 검색"'), 'WorkSchedulePage should not render redundant date input')
assert(!pageHtml.includes('>특정일<'), 'WorkSchedulePage should not render redundant 특정일 button')
assert(!pageHtml.includes('변경안 검토'))
assert(!pageHtml.includes('기존 기획 예시'))
assert(!pageHtml.includes('직원별 연차 촉진'))

// 15. Existing-browser migration: pre-existing 2026-09 PAID + missing 2026-09-28..30/11/12 + unpaid 2026-10 DRAFT
{
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.deleteDatabase(DB_NAME)
    req.onsuccess = () => resolve()
    req.onerror = () => reject(req.error)
  })
  const migRepo = new IndexedDbHrRepository()
  await migRepo.initialize()
  const migIssuesSeed = (await migRepo.operations()).issues
  const migIssueEmpIds = new Set(migIssuesSeed.map((i) => i.employmentId).filter(Boolean) as string[])
  const migAll = await migRepo.listEmployees()
  const migEmps = [
    ...migAll.filter((e) => migIssueEmpIds.has(e.employmentId)),
    ...migAll.filter(
      (e) =>
        !migIssueEmpIds.has(e.employmentId) &&
        /^EMPLOY-\d{5}$/.test(e.employmentId) &&
        e.hireDate < '2025-01-01' &&
        !e.terminationDate,
    ),
  ].slice(0, 12)
  const migDb = await requestToPromise<IDBDatabase>(indexedDB.open(DB_NAME, DB_VERSION))
  const migC = await migRepo.getCompany()
  const mTx = migDb.transaction([STORES.company, STORES.meta, STORES.employments, STORES.visas, STORES.payrollRuns, STORES.payrollEntries, STORES.payrollResults, STORES.attendanceDailyRecords, STORES.attendanceMonthlySummaries, STORES.issues], 'readwrite')
  const mDone = transactionDone(mTx)
  mTx.objectStore(STORES.meta).delete(DEMO_WORK_META_KEY)
  mTx.objectStore(STORES.company).put({ ...migC, demoHistoryVersion: 1, demoPayrollVersion: 1, demoScenarioVersion: 4, attendanceClosed: {} })
  const mEmpStore = mTx.objectStore(STORES.employments)
  for (const e of await requestToPromise<Employment[]>(mEmpStore.getAll())) {
    if (!migEmps.some((p) => p.employmentId === e.id)) mEmpStore.delete(e.id)
  }
  const mVisaStore = mTx.objectStore(STORES.visas)
  for (const v of await requestToPromise<{ id: string; employmentId: string }[]>(mVisaStore.getAll())) {
    if (!migEmps.some((p) => p.employmentId === v.employmentId)) mVisaStore.delete(v.id)
  }
  const mIssues = mTx.objectStore(STORES.issues)
  for (const iss of await requestToPromise<{ id: string; employmentId?: string }[]>(mIssues.getAll())) {
    if (iss.employmentId && !migEmps.some((p) => p.employmentId === iss.employmentId)) mIssues.delete(iss.id)
  }
  const mDaily = mTx.objectStore(STORES.attendanceDailyRecords)
  for (const d of await requestToPromise<{ id: string; workDate: string }[]>(mDaily.getAll())) {
    if (d.workDate >= '2026-09-28') mDaily.delete(d.id)
  }
  const mMonthly = mTx.objectStore(STORES.attendanceMonthlySummaries)
  for (const m of await requestToPromise<{ id: string; period: string }[]>(mMonthly.getAll())) {
    if (m.period >= '2026-10') mMonthly.delete(m.id)
  }
  const mRuns = mTx.objectStore(STORES.payrollRuns)
  for (const r of await requestToPromise<{ id: string; period: string }[]>(mRuns.getAll())) {
    if (r.period >= '2026-09') mRuns.delete(r.id)
  }
  mTx.objectStore(STORES.payrollEntries).clear()
  mTx.objectStore(STORES.payrollResults).clear()
  await mDone
  migDb.close()
  for (const emp of migEmps) {
    await qualifyFixture(migRepo, emp.employmentId)
    await attendanceFixture(migRepo, emp.employmentId, '2026-10', '2026-10-31')
  }
  const migDb2 = await requestToPromise<IDBDatabase>(indexedDB.open(DB_NAME, DB_VERSION))
  const mTx2 = migDb2.transaction([STORES.payrollRuns, STORES.attendanceDailyRecords], 'readwrite')
  const mDone2 = transactionDone(mTx2)
  const mDaily2 = mTx2.objectStore(STORES.attendanceDailyRecords)
  for (const d of await requestToPromise<{ id: string; workDate: string }[]>(mDaily2.getAll())) {
    if (d.workDate >= '2026-09-28' && d.workDate <= '2026-09-30') mDaily2.delete(d.id)
  }
  mTx2.objectStore(STORES.payrollRuns).put({
    id: 'PAYRUN-2026-09',
    period: '2026-09',
    payDate: '2026-09-25',
    status: 'PAID',
    note: '가상 월별 실습 급여',
    createdAt: '2026-09-25T00:00:00Z',
    updatedAt: '2026-09-25T00:00:00Z',
    paidAt: '2026-09-25T09:00:00+09:00',
  })
  await mDone2
  migDb2.close()
  await migRepo.createPayrollRun({ period: '2026-10', payDate: '2026-10-23', note: '가상 월별 실습 급여' }, true)
  await migRepo.ensureDemoHistory()
  const migRuns = await migRepo.listPayrollRuns()
  assert.equal(migRuns.find((r) => r.period === '2026-10')?.status, 'PAID', 'Existing unpaid Oct run must transition to PAID')
  assert.equal(migRuns.find((r) => r.period === '2026-11')?.status, 'PAID', 'Missing Nov run must be backfilled and PAID')
  assert.equal(migRuns.find((r) => r.period === '2026-12')?.status, 'CALCULATED', 'Missing Dec run must be backfilled and CALCULATED')
  assert((await migRepo.listAttendanceDailyRecords()).some((d) => d.workDate === '2026-09-30'), 'Boundary week 2026-09-28..30 must be backfilled')
  const migSnap1 = await migRepo.exportDatabase()
  await migRepo.ensureDemoHistory()
  assert.deepEqual((await migRepo.exportDatabase()).data, migSnap1.data, 'Second migration run must be idempotent')
}

console.log(
  'PASS full 12/18 operational sync: Oct/Nov PAID, Dec CALCULATED, withholding drafts, daily 2026-11 closed, leave issues, 2025/2026 year-end, retirements, NTS/COMWEL schedule alignment, idempotency, Gantt/calendar SSR',
)
