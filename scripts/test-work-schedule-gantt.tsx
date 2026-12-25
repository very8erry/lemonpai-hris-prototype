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
  completeWorkEventThroughCutoff,
  syncIssueProgressThroughCutoff,
} from '../src/modules/operations/demoWorkCompletion'
import { validateWork } from '../src/modules/operations/workSchedule'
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

Object.assign(globalThis, { React })

const repo = new IndexedDbHrRepository()
await repo.initialize()
const service = new PayrollService(repo)

// Skip the unrelated 21-month payroll generation loop (covered by test-requested.ts)
// while still exercising the real ensureDemoHistory() -> ensureDemoWorkCompleted() path.
const db = await requestToPromise<IDBDatabase>(indexedDB.open(DB_NAME, DB_VERSION))
const company = await repo.getCompany()
const tx = db.transaction(STORES.company, 'readwrite')
const done = transactionDone(tx)
tx.objectStore(STORES.company).put({
  ...company,
  demoHistoryVersion: 1,
  demoPayrollVersion: 1,
  demoScenarioVersion: 4,
})
await done
db.close()

await repo.ensureDemoHistory()
const snapshot1 = await repo.exportDatabase()
const ops = await service.operations()
const employees = await repo.listEmployees()

// 1. Validate all 2026 work events after completion
const work2026 = ops.calendarEvents.filter(
  (e) => e.work && !e.work.deletedAt && (e.startDate.startsWith('2026-') || e.work.period.startsWith('2026')),
)
assert(work2026.length > 200, '2026 work events should be populated')
for (const e of work2026) {
  if (e.work!.workflowDocumentId) continue
  validateWork(projectWork(e, ops.policyDocuments), employees)
}

// 2. December 2026 payroll stages: 0..3 done (<= 12/18), 4..10 planned (> 12/18)
const decPayroll = ops.calendarEvents.find(
  (e) => e.work?.templateId === 'PAYROLL' && e.work.period === '2026-12',
)!
assert(decPayroll, '2026-12 payroll task should exist')
assert.equal(decPayroll.work!.status, '진행중')
for (let i = 0; i <= 3; i++) {
  const s = decPayroll.work!.stages[i]
  assert.equal(s.status, '완료', `Payroll stage ${i} (${s.title}) should be 완료`)
  assert.equal(s.completedAt, s.endDate)
  assert(s.checks.every((c) => c.done), `Payroll stage ${i} checks should be done`)
  if (s.evidenceRequired) assert(s.files.length > 0, `Payroll stage ${i} requires evidence`)
}
for (let i = 4; i < decPayroll.work!.stages.length; i++) {
  const s = decPayroll.work!.stages[i]
  assert.equal(s.status, '예정', `Payroll stage ${i} (${s.title}) should stay 예정`)
  assert.equal(s.completedAt, '')
}

// 3. Past Dec tasks (<= 12/18) completed; future Dec tasks (> 12/18) stay 예정
const decTax = ops.calendarEvents.find(
  (e) => e.work?.templateId === 'TAX' && e.work.period === '2026-12',
)!
assert.equal(decTax.work!.status, '완료')
const futureContract = ops.calendarEvents.find((e) =>
  e.work?.templateId.startsWith('CONTRACT-FREELANCE-DEMO-1'),
)!
if (futureContract) assert.equal(futureContract.work!.status, '예정')

// 4. Urgent demo tasks seeded with expected states
const urgentIds = ['URGENT-DEMO-20261215', 'URGENT-DEMO-20261222', 'URGENT-DEMO-20261224']
const urgentEvents = urgentIds.map((id) => ops.calendarEvents.find((e) => e.id === id)!)
assert(urgentEvents.every(Boolean), 'All 3 urgent demo events must exist')
assert.deepEqual(
  urgentEvents.map((e) => e.work!.status),
  ['완료', '예정', '진행중'],
)
assert(urgentEvents.every((e) => isUrgentSchedule(e) && e.important && scheduleTopic(e) === '긴급·수시'))

// 5. Idempotency: second ensureDemoHistory() call must be a complete no-op
await repo.ensureDemoHistory()
const snapshot2 = await repo.exportDatabase()
assert.deepEqual(snapshot2.data, snapshot1.data, 'Second ensureDemoHistory() must be a no-op')

// Verify meta key marker stored
const dbCheck = await requestToPromise<IDBDatabase>(indexedDB.open(DB_NAME, DB_VERSION))
const txCheck = dbCheck.transaction(STORES.meta, 'readonly')
const metaMarker = await requestToPromise<{ id: string; value: string } | undefined>(
  txCheck.objectStore(STORES.meta).get(DEMO_WORK_META_KEY),
)
await transactionDone(txCheck)
dbCheck.close()
assert.equal(metaMarker?.value, DEMO_WORK_CUTOFF)

// 6. Integrity check
assert.deepEqual(await repo.integrityFindings(), [], 'Repository integrity must remain clean')

// 7. Personal issue progress synced through cutoff
const testIssue = ops.issues.find((i) => i.id === 'ISS-LEMON-PERSONAL-0')
if (testIssue) {
  assert(testIssue.progress?.some((p) => p.status === '완료'), 'Issue steps <= 12/18 should be 완료')
  assert(testIssue.progress?.some((p) => p.status === '진행'), 'Issue step straddling 12/18 should be 진행')
}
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
assert(manualIssueSync.issue.progress!.every((p) => p.status === '완료' || p.status === '진행' || p.status === '대기'))

// 8. dayTodoSummary splits gantt, regular, urgent, and holidays cleanly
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

// 9. Payroll phase mapping
assert.equal(payrollPhaseGroup('근태·수당·공제·인사변동 취합').label, '근태')
assert.equal(payrollPhaseGroup('내부 검증·전달본 확정').label, '검증')
assert.equal(payrollPhaseGroup('내부 급여 계산·질의·회신').label, '급여')
assert.equal(payrollPhaseGroup('회사 최종 승인').label, '승인·이체')
assert.equal(payrollPhaseGroup('급여 지급 확인').label, '지급')
assert.equal(payrollPhaseGroup('세무사에게 최종 지급자료 전달').label, '명세·신고')

// 10. Manual urgent schedule row creation & persistence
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
assert.equal(urgentRows.length, 1)
assert.equal(urgentRows[0].work!.urgent, true)
assert.equal(urgentRows[0].important, true)
assert.equal(urgentRows[0].work!.category, '긴급·수시')
assert.equal(scheduleTopic(urgentRows[0]), '긴급·수시')
await service.saveWorkEvents(urgentRows)
assert((await service.operations()).calendarEvents.some((e) => e.id === urgentRows[0].id && e.work?.urgent))

// 11. Manual task untouched by completion helper
const skipped = completeWorkEventThroughCutoff(urgentRows[0], DEMO_WORK_CUTOFF, employees)
assert.equal(skipped.changed, false)

// 12. SSR checks: GanttTimeline, PeriodCalendar summaryMode, WorkSchedulePage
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
assert(ganttHtml.includes('검증'))
assert(ganttHtml.includes('급여'))
assert(ganttHtml.includes('승인·이체'))
assert(ganttHtml.includes('지급'))
assert(ganttHtml.includes('명세·신고'))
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
assert(summaryCalHtml.includes('aria-pressed="true"'))

const pageHtml = renderToStaticMarkup(<WorkSchedulePage service={service} />)
for (const text of ['월 전체', '특정일', '긴급 추가', '수기입력', `${seoulDate().slice(0, 7)} 전체 적용업무표`]) {
  assert(pageHtml.includes(text), `WorkSchedulePage should include "${text}"`)
}
assert(!pageHtml.includes('변경안 검토'))
assert(!pageHtml.includes('기존 기획 예시'))
assert(!pageHtml.includes('직원별 연차 촉진'))

console.log(
  'PASS work schedule gantt: 12/18 completion & idempotency, urgent demo tasks, dayTodoSummary, PM GanttTimeline, summary PeriodCalendar, month/day scope toggle',
)
