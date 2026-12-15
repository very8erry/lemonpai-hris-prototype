import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import { IndexedDbHrRepository } from '../src/infrastructure/db/indexedDb'
import { PayrollService } from '../src/modules/payroll/payrollService'
import { defaultCompanyInfo } from '../src/modules/payroll/companyInfo'
import { acknowledge, alertsFor, annualEvent } from '../src/modules/entitlements/AnnualBoard'
import { type CalendarEvent } from '../src/modules/operations/operations'
import { demoFile } from '../src/domain/attachments'
import { generatePlanningChanges } from '../src/modules/operations/planningReview'
import { schedulesForDay } from '../src/modules/operations/schedulePresentation'
import {
  defaultWorkSettings,
  generateWorkYear,
  makeTask,
  stage,
  validateWork,
  workTemplates,
  rescheduleCertificate,
  validateWorkSettings,
  type WorkSettings,
} from '../src/modules/operations/workSchedule'

const empty = { employees: [], runs: [], leaves: [], ledgers: [], visas: [] }
const renewals = (rows: CalendarEvent[]) => rows.filter((e) => e.work?.templateId === 'SME-RENEW')
const generate = (year: number, rows: CalendarEvent[] = [], info = defaultCompanyInfo) =>
  renewals(generateWorkYear(year, empty, info, rows))
const rows = generate(2027)
assert.equal(rows.length, 1, '연간업무 화면을 열기 전 업무일정에 확인서 일정 1건이 있어야 합니다.')
const task = rows[0]
const w = task.work!
assert.equal(workTemplates.filter((t) => t.id === 'SME-RENEW' && t.repeat === '연간').length, 1)
assert.equal(task.title, '중소기업확인서 발급·갱신')
assert(annualEvent(task))
assert.equal(w.applicability, '확인 필요')
assert.equal(w.rule.kind, '내부 마감')
assert.equal(task.affectsPayroll, false)
assert.equal(task.affectsAttendance, false)
assert.equal(w.certificate?.expiresOn, '2027-03-31')
assert.equal(task.startDate.slice(0, 7), '2027-03')
assert.equal(task.endDate.slice(0, 7), '2027-04')
assert.equal(w.stages.length, 4)
assert.equal(w.stages[1].endDate, '2027-03-31')
assert.equal(w.stages[2].startDate, '2027-04-01')
assert(w.stages[1].evidenceRequired && w.stages[3].evidenceRequired)
assert(w.stages.every((s) => s.status === '예정' && !s.completedAt && !s.files.length))
for (const [day, count] of [
  ['2027-02-28', 0],
  ['2027-03-19', 1],
  ['2027-03-31', 1],
  ['2027-04-01', 1],
  ['2027-05-01', 0],
] as const)
  assert.equal(schedulesForDay(rows, day).length, count)
assert.deepEqual(generate(2027, rows), rows)
validateWork(task, [])
console.log('PASS 연간 템플릿 · 3월 준비/신청 → 4월 심사/발급 · 동일 일정 · 급여·근태 독립')

const withOptions = (option: WorkSettings['templateOverrides'][string]) => ({
  ...defaultCompanyInfo,
  workPlanning: { ...defaultWorkSettings, templateOverrides: { 'SME-RENEW': option } },
})
assert.equal(generate(2027, [], withOptions({ enabled: false })).length, 0)
assert.equal(generate(2027, [], { ...defaultCompanyInfo, businessNumber: 'other' }).length, 0)
assert.equal(generate(2027, [], withOptions({ enabled: true, closingMonth: null })).length, 0)
const june = withOptions({ enabled: true, closingMonth: 6, startDay: 22, endDay: 5 })
validateWorkSettings(june.workPlanning)
const alternate = generate(2027, [], june)[0]
assert.deepEqual(
  [alternate.startDate, alternate.endDate, alternate.work!.certificate!.expiresOn],
  ['2027-09-22', '2027-10-05', '2027-09-30'],
)
assert.equal(
  generate(2028, [], withOptions({ enabled: true, closingMonth: 11 }))[0].work!.certificate!.expiresOn,
  '2028-02-29',
)
assert.equal(
  generate(2027, [], withOptions({ enabled: true, expiresOn: '2027-05-10' }))[0].work!.certificate!.expiresOn,
  '2027-05-10',
)
assert.throws(
  () => validateWorkSettings(withOptions({ enabled: true, closingMonth: 13 }).workPlanning),
  /결산월/,
)
assert.throws(
  () => validateWorkSettings(withOptions({ enabled: true, expiresOn: '2027-02-29' }).workPlanning),
  /만료일/,
)
const dec = withOptions({ enabled: true, closingMonth: 9 })
const spanning = generate(2027, [], dec)
assert.equal(schedulesForDay(spanning, '2027-01-04').length, 1)
assert.equal(schedulesForDay(generate(2028, spanning, dec), '2028-01-04').length, 1)
for (const year of [2027, 2028])
  for (let m = 1; m <= 12; m++) {
    const config = withOptions({ enabled: true, closingMonth: m })
    const set = generate(year, [], config)
    const single = set.filter((r) => r.work!.period === String(year))
    assert.equal(single.length, 1)
    const x = single[0]
    assert.equal(+x.work!.certificate!.expiresOn.slice(5, 7), ((m + 2) % 12) + 1)
    assert.equal(x.work!.stages.at(-1)!.endDate, x.endDate)
    validateWork(x, [])
  }
console.log('PASS 12개 결산월 × 2년 · 윤년·연도 경계·만료일 우선·비대상·미설정')

const manual = makeTask(
  'SME-RENEW',
  '2027-12-30',
  '중소기업확인서 갱신',
  '기업 증명',
  [
    stage('기업 규모·적용 대상 확인', '2027-12-14', '2027-12-14'),
    stage('증빙·신청', '2027-12-14', '2027-12-30', '신고 접수'),
    stage('기관 심사', '2027-12-14', '2027-12-30', '외부 작업'),
    stage('발급 및 유효기간 등록', '2027-12-14', '2027-12-30', '수령'),
  ],
  '전체',
  '전 사업장',
  '기존 가상 등록 근거',
)
const aligned = rescheduleCertificate(manual, '2027-03-31', defaultWorkSettings)
assert.equal(aligned.endDate, '2027-04-20')
assert.deepEqual(
  aligned.work!.stages.map((s) => s.id),
  manual.work!.stages.map((s) => s.id),
)
assert.equal(manual.endDate, '2027-12-30')
assert.throws(() => rescheduleCertificate(task, '2028-03-31', defaultWorkSettings), /만료일/)
manual.work!.stages[1].files.push(demoFile('신청.txt', '이전 신청 메모'))
manual.work!.history.push({ at: '2026-12-14T00:00:00Z', reason: '기존 등록' })
manual.important = true
assert.throws(() => rescheduleCertificate(manual, '2027-03-31', defaultWorkSettings), /처리 이력/)
const oldRows = [manual]
assert.deepEqual(generate(2027, oldRows), oldRows)
const previous = structuredClone(manual)
previous.work!.deletedAt = '2027-12-31T00:00:00Z'
assert.deepEqual(generate(2027, [previous]), [previous])
const excluded = structuredClone(task)
excluded.work!.applicability = '적용 제외'
assert.throws(() => validateWork(excluded, []), /제외 사유/)
excluded.work!.exclusionReason = '가상 비대상'
validateWork(excluded, [])
assert.equal(alertsFor([excluded], '2027-03-21', []).length, 0)
assert.equal(alertsFor(rows, '2027-03-04', []).length, 0)
const first = alertsFor(rows, '2027-03-05', [])
assert.equal(first.length, 1)
const ack = acknowledge(task, first[0].key, '2027-03-05T01:00:00Z')
assert.equal(ack.work!.status, '진행중')
assert.equal(alertsFor([ack], '2027-03-05', []).length, 0)
const march = alertsFor([ack], '2027-03-31', [])[0]
assert.equal(march.kind, '마감')
assert.equal(march.s.title, '결산자료 준비·신청')
const april = alertsFor([ack], '2027-04-01', [])[0]
assert.equal(april.s.title, '기관 심사·보완 확인')
assert(!april.text.includes('03-05'), '오늘 알림에 지난달의 시작일을 노출하지 않음')
const aprilAck = acknowledge(ack, april.key, '2027-04-01T01:00:00Z')
assert.deepEqual(aprilAck.work!.stages.map((s) => s.status), ['진행중', '예정', '진행중', '예정'])
assert.equal(alertsFor([aprilAck], '2027-04-01', []).length, 0)
assert.equal(alertsFor([ack], '2027-04-21', []).length, 0)
assert.deepEqual(generate(2027, [ack]), [ack])
const completed = structuredClone(ack)
completed.work!.status = '완료'
completed.work!.applicability = '적용'
completed.work!.certificate!.issuedFrom = '2027-04-01'
completed.work!.certificate!.issuedTo = '2027-03-31'
assert.throws(() => validateWork(completed, []), /유효기간/)
completed.work!.certificate!.issuedTo = '2028-06-30'
for (const s of completed.work!.stages) {
  s.completedAt = s.startDate
  s.status = '완료'
  for (const c of s.checks) c.done = true
}
assert.throws(() => validateWork(completed, []), /증빙/)
for (const s of completed.work!.stages)
  if (s.evidenceRequired) s.files.push(demoFile(s.id + '.txt', '가상 증빙'))
validateWork(completed, [])
assert.equal(alertsFor([completed], '2027-05-01', []).length, 0)
assert.equal(
  generate(2028, [completed]).find((e) => e.work!.period === '2028')!.work!.certificate!.expiresOn,
  '2028-06-30',
)
const byException = structuredClone(completed)
byException.work!.exceptionReason = '예외 완료'
assert.equal(
  generate(2028, [byException]).find((e) => e.work!.period === '2028')!.work!.certificate!.expiresOn,
  '2028-03-31',
)
console.log('PASS 기존 만료일 등록·직접 조정·당일 단계 알림 확인·발급 증빙·신규 유효기한에 따른 다음 연도 생성')

const repo = new IndexedDbHrRepository()
await repo.initialize()
const service = new PayrollService(repo)
await service.saveWorkEvents([manual])
const stored = async () => renewals((await service.operations()).calendarEvents)
const oldRecord = (await stored()).find((e) => e.id === manual.id)!
const original = await repo.exportDatabase()
await service.populateWorkYear(2027)
await service.populateWorkYear(2027)
assert.deepEqual(
  (await stored()).filter((r) => r.work!.period.startsWith('2027')),
  [oldRecord],
)
const proposals = generatePlanningChanges(2027, empty, defaultCompanyInfo, [oldRecord], [], [])
assert(!proposals.some((c) => c.title === '중소기업확인서 발급·갱신'))
await Promise.all([service.populateWorkYear(2028), service.populateWorkYear(2028)])
const current = (await stored()).filter((e) => e.work!.period === '2028')
assert.equal(current.length, 1)
const pending = alertsFor(current, '2028-03-05', [])[0]
await service.saveWorkEvents([acknowledge(current[0], pending.key, '2028-03-05T03:00:00Z')])
await assert.rejects(() => service.saveWorkEvents([current[0]]), /다른 화면/)
const saved = await stored()
await service.populateWorkYear(2028)
assert.deepEqual(await stored(), saved)
const b = await repo.exportDatabase()
for (const key of [
  'persons',
  'employments',
  'attendanceMonthlySummaries',
  'payrollRuns',
  'payrollEntries',
  'payrollResults',
  'annualLeaveLedgers',
] as const) {
  assert(key in original.data, key)
  assert.deepEqual(b.data[key], original.data[key], key)
}
await repo.importDatabase(b)
assert.deepEqual(await stored(), saved)
const removing = (await stored()).find((e) => e.id === current[0].id)!
removing.work!.deletedAt = '2028-03-05T04:00:00Z'
await service.saveWorkEvents([removing])
await service.populateWorkYear(2028)
assert.equal((await stored()).filter((r) => r.work!.period === '2028' && !r.work!.deletedAt).length, 0)
console.log(
  'PASS 실제 저장소 경로 · 기존 첨부/메모/PK · 동시·반복 초기화 · 검토안 · 백업 복원 · 삭제 복구 방지 · 급여/근태 불변',
)
