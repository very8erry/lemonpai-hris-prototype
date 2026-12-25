import React from 'react'
import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import JSZip from 'jszip'
import ExcelJS from 'exceljs'
import { renderToStaticMarkup } from 'react-dom/server'
import { IndexedDbHrRepository } from '../src/infrastructure/db/indexedDb'
import { PayrollService } from '../src/modules/payroll/payrollService'
import { CompanyInfoPage } from '../src/modules/payroll/CompanyInfoPage'
import { OccupationPanel } from '../src/modules/operations/OccupationPanel'
import { DailyWorkerPage } from '../src/modules/payroll/DailyWorkerPage'
import { startLetter } from '../src/modules/contracts/model'
import {
  buildBlankWorkReport,
  buildWorkReport,
  comwelWorkReportHeaders,
} from '../src/modules/payroll/workReport'
import {
  dailyWorkerHeaders,
  dailyWorkerValues,
  parseDailyWorkerRoster,
} from '../src/modules/payroll/dailyWorkerFiles'
import { exportTable, readTable } from '../src/modules/attendance/attendanceFiles'
import { qualifyFixture, attendanceFixture } from './helpers/payroll-qualification-fixture'

Object.assign(globalThis, { React })

let capturedBlob: Blob | undefined
let attached = false
Object.assign(globalThis, {
  document: {
    baseURI: 'http://127.0.0.1:5173/',
    body: {
      appendChild() {
        attached = true
      },
    },
    createElement: () => ({
      href: '',
      download: '',
      hidden: false,
      click() {
        if (this.hidden) assert(attached)
      },
      remove() {
        attached = false
      },
    }),
  },
})
const origTimeout = globalThis.setTimeout
globalThis.setTimeout = ((cb: () => void, ms: number, ...args: unknown[]) => {
  const t = origTimeout(cb, ms, ...args)
  if (ms >= 1000 && typeof t === 'object' && t && 'unref' in t) t.unref()
  return t
}) as typeof setTimeout
URL.createObjectURL = (blob: Blob) => {
  capturedBlob = blob
  return 'blob:test-sync'
}
URL.revokeObjectURL = () => {}

const repo = new IndexedDbHrRepository()
await repo.initialize()
const svc = new PayrollService(repo)

// 1. 회사정보 > 공단코드 메뉴명 변경 및 공단코드(국적·체류자격·보험·이직사유) 검증
const employees = await repo.listEmployees()
const orgs = await repo.listOrganizations()
const companyMarkup = renderToStaticMarkup(
  <CompanyInfoPage employees={employees} service={svc} onNotice={() => {}} />,
)
assert(companyMarkup.includes('공단코드'), '회사정보 탭에 공단코드 메뉴가 표시되어야 함')
assert(!companyMarkup.includes('>직종코드<'), '기존 직종코드 탭명은 공단코드로 변경되어야 함')

const panelMarkup = renderToStaticMarkup(
  <OccupationPanel employees={employees} service={svc} onNotice={() => {}} />,
)
assert(panelMarkup.includes('공단코드 · 직종코드'))
assert(panelMarkup.includes('근로복지공단 양식 작성용 회사 기본코드'))
assert(panelMarkup.includes('근로복지공단 국적코드'))
assert(panelMarkup.includes('외국인 체류자격코드'))

const baseCompanyInfo = await svc.companyInfo()
assert.equal(baseCompanyInfo.nationalityCode, '100')
await assert.rejects(
  () => svc.saveCompanyInfo({ ...baseCompanyInfo, nationalityCode: '12' }),
  /3자리/,
)
await svc.saveCompanyInfo({
  ...baseCompanyInfo,
  nationalityCode: '100',
  ntsDailyTaxReport: 'Y',
  customComwelCodes: [
    {
      id: 'CUSTOM-NAT-1',
      category: 'NATIONALITY',
      code: '199',
      name: '테스트국가',
      description: '검증용 사용자 추가 국적코드',
    },
  ],
})
assert.equal((await svc.companyInfo()).customComwelCodes?.length, 1)
console.log('PASS 공단코드 메뉴 개편 및 근로복지공단 국적·체류자격·신고 기본코드 저장 검증')

// 2. 근로계약서 변경 -> 비교·선택·승인 -> 적용일 기준 직원관리·근태·미지급 급여 반영 & 기지급 급여 보호
const targetEmp = employees.find(
  (e) => e.status === 'ACTIVE' && e.employmentType === 'REGULAR' && e.hireDate <= '2025-01-01',
)!
assert(targetEmp)
await qualifyFixture(repo, targetEmp.employmentId)
await attendanceFixture(repo, targetEmp.employmentId, '2026-08', '2026-08-15')
await attendanceFixture(repo, targetEmp.employmentId, '2026-09', '2026-09-12')
// 2026-09 실근로를 단시간 계약(10:00~17:00, 주 30시간) 한도 내로 기록하여 법정 초과근로 한도(주 12h) 준수 검증
const septDays = (await repo.listAttendanceDailyRecords()).filter(
  (r) =>
    r.employmentId === targetEmp.employmentId &&
    r.workDate >= '2026-08-31' &&
    r.workDate <= '2026-10-04' &&
    r.workDate >= '2026-09-01',
)
await svc.saveAttendanceBatch(
  [],
  septDays.map((r) =>
    r.activity === 'WORK'
      ? {
          ...r,
          startTime: '10:00',
          endTime: '17:00',
          endNextDay: false,
          breakStart: '12:00',
          breakMinutes: 60,
        }
      : r,
  ),
  '9월 단시간 실근로 기록',
)

// 2026-08 급여 Run 생성 -> 계산·검증·확정·근태마감·급여마감·지급완료(PAID) 전환
const paidRunInit = await svc.createRun({
  period: '2026-08',
  payDate: '2026-08-25',
  note: '기지급 급여 보호 검증',
})
for (const e of await svc.entries(paidRunInit.id)) {
  if (e.employmentId !== targetEmp.employmentId) await svc.deleteEntry(paidRunInit.id, e.employmentId)
}
await svc.syncAttendance(paidRunInit.id)
await svc.calculate(paidRunInit.id)
await svc.validate(paidRunInit.id)
await svc.status(paidRunInit.id, 'CONFIRMED')
await svc.closeAttendance('2026-08')
await svc.status(paidRunInit.id, 'CLOSED')
const latestPaidRun = await svc.status(paidRunInit.id, 'PAID')
assert.equal(latestPaidRun.status, 'PAID')

// 2026-09 미지급 급여 Run 생성 -> 계산 상태(CALCULATED)
const unpaidRun = await svc.createRun({
  period: '2026-09',
  payDate: '2026-09-25',
  note: '미지급 급여 반영 검증',
})
for (const e of await svc.entries(unpaidRun.id)) {
  if (e.employmentId !== targetEmp.employmentId) await svc.deleteEntry(unpaidRun.id, e.employmentId)
}
await svc.syncAttendance(unpaidRun.id)
await svc.calculate(unpaidRun.id)

const paidRunSnapshotBefore = structuredClone(await svc.run(latestPaidRun.id))
const paidEntryTargetBefore = structuredClone((await svc.entries(latestPaidRun.id))[0])
const paidResultTargetBefore = structuredClone((await svc.results(latestPaidRun.id))[0])
const paidAttendanceBefore = structuredClone(
  (await svc.attendance()).find(
    (a) => a.employmentId === targetEmp.employmentId && a.period === '2026-08',
  ),
)

const lettersApi = repo.letters()
// 최초 계약서 완료 등록
const initialSrc = await lettersApi.source(targetEmp.employmentId, targetEmp.hireDate)
const initialDraft = startLetter(initialSrc)
initialDraft.terms.date = targetEmp.hireDate
initialDraft.terms.pause = '12:00'
initialDraft.terms.confirmed = true
const completedInitial = await lettersApi.save(initialDraft, { kind: '작성 완료' })

// 기지급 월('2026-08-01')을 적용일로 하는 변경 근로계약서 작성 (기지급 급여 보호 + 이후 미지급 급여 반영 동시 검증)
const amendStart = '2026-08-01'
const amendSrc = await lettersApi.source(targetEmp.employmentId, amendStart)
const amendDraft = startLetter(amendSrc)
amendDraft.previous = completedInitial.id
Object.assign(amendDraft.terms, {
  date: amendStart,
  job: 'AI 플랫폼 아키텍트',
  location: '판교 R&D 센터',
  part: true,
  days: ['MON', 'TUE', 'WED', 'THU', 'FRI'],
  begin: '10:00',
  finish: '17:00',
  pause: '12:00',
  minutes: 60,
  rest: 'SUN',
  unit: '월급',
  basic: 5_500_000,
  reason: '직무 개편 및 육아기 단시간·연봉 변경 합의',
  confirmed: true,
})
const completedAmend = await lettersApi.save(amendDraft, { kind: '작성 완료' })

// 승인 전에는 원장이 자동 변경되지 않아야 함
const empBeforeApprove = (await repo.getEmployee(targetEmp.employmentId))!
assert.equal(empBeforeApprove.job, targetEmp.job)
assert.equal(empBeforeApprove.annualSalary, targetEmp.annualSalary)

const preview1 = await lettersApi.previewMasterSync(completedAmend.id)
assert.deepEqual(
  preview1.items.map((i) => i.key).sort(),
  ['compensation', 'job', 'location', 'workHours'],
)
assert(
  preview1.paidProtectedPeriods.includes('2026-08'),
  '적용일 구간에 속한 기지급 급여월(2026-08)이 보호 대상으로 표시되어야 함',
)
assert(
  preview1.updatablePayrollPeriods.includes('2026-09'),
  '적용일 이후 미지급 급여월(2026-09)이 반영 대상으로 표시되어야 함',
)

// 2-A: 일부 항목(담당업무, 근무장소)만 선택하여 1차 승인
await lettersApi.approveMasterSync({
  letterId: completedAmend.id,
  keys: ['job', 'location'],
  note: '1차 직무·근무지 선택 승인',
})
const empAfterPartial = (await repo.getEmployee(targetEmp.employmentId))!
assert.equal(empAfterPartial.job, 'AI 플랫폼 아키텍트')
assert.equal(empAfterPartial.workLocation, '판교 R&D 센터')
assert.equal(empAfterPartial.annualSalary, targetEmp.annualSalary, '미선택한 연봉은 변경되지 않아야 함')

const preview2 = await lettersApi.previewMasterSync(completedAmend.id)
assert.deepEqual(preview2.items.map((i) => i.key).sort(), ['compensation', 'workHours'])

// 2-B: 나머지 항목(임금, 근로시간) 선택 승인
await lettersApi.approveMasterSync({
  letterId: completedAmend.id,
  keys: ['compensation', 'workHours'],
  note: '2차 임금·단시간 근로시간 승인',
})

const preview3 = await lettersApi.previewMasterSync(completedAmend.id)
assert.equal(preview3.items.length, 0, '모든 상이 항목 승인 후 원장 차이가 0건이어야 함')
assert.equal(
  (await lettersApi.compareSources([completedAmend])).get(completedAmend.id)?.length,
  0,
  '계약서 목록 원장 대조에서도 일치로 표시되어야 함',
)

// 직원관리 반영 확인
const empAfterFull = (await repo.getEmployee(targetEmp.employmentId))!
assert.equal(empAfterFull.annualSalary, 66_000_000)
const masterAfterFull = (await repo.getEmployeeMaster(targetEmp.employmentId))!
assert(
  masterAfterFull.attendanceSetting?.contracts?.some(
    (c) =>
      c.from === amendStart &&
      c.startTime === '10:00' &&
      c.endTime === '17:00' &&
      c.kind === 'PART_TIME',
  ),
  '직원관리 근태설정에 승인된 계약 근로시간 이력이 저장되어야 함',
)

// 기지급(PAID) 급여는 단 1바이트도 변경되지 않았는지 검증!
assert.deepEqual(await svc.run(latestPaidRun.id), paidRunSnapshotBefore, '기지급 PayrollRun 불변')
assert.deepEqual((await svc.entries(latestPaidRun.id))[0], paidEntryTargetBefore, '기지급 PayrollEntry 불변')
assert.deepEqual(
  (await svc.results(latestPaidRun.id))[0],
  paidResultTargetBefore,
  '기지급 PayrollResult 불변',
)
assert.deepEqual(
  (await svc.attendance()).find(
    (a) => a.employmentId === targetEmp.employmentId && a.period === '2026-08',
  ),
  paidAttendanceBefore,
  '기지급 월 근태 요약 불변',
)

// 미지급 급여(2026-09) 및 근태에는 적용일 기준으로 반영되고 검증·확정까지 통과하는지 확인!
const updatedUnpaidEntry = (await svc.entries(unpaidRun.id))[0]
assert.equal(updatedUnpaidEntry.monthlyBasePay, 5_500_000)
assert.equal(updatedUnpaidEntry.annualSalarySnapshot, 66_000_000)
assert.equal(updatedUnpaidEntry.jobSnapshot, 'AI 플랫폼 아키텍트')
assert.equal(updatedUnpaidEntry.ordinaryMonthlyHoursSnapshot, 156)
const updatedUnpaidResult = (await svc.results(unpaidRun.id))[0]
assert(updatedUnpaidResult && updatedUnpaidResult.basePay === 5_500_000)
await svc.validate(unpaidRun.id)
assert.equal((await svc.run(unpaidRun.id))?.status, 'VALIDATED')

const updatedUnpaidAtt = (await svc.attendance()).find(
  (a) => a.employmentId === targetEmp.employmentId && a.period === '2026-09',
)!
assert.equal(updatedUnpaidAtt.jobSnapshot, 'AI 플랫폼 아키텍트')
assert.equal(updatedUnpaidAtt.basis?.weeklyHours, 30)

// 2-C: 월 중 적용일(2026-10-16) 급여 일할 계산 검증
const octRun = await svc.createRun({
  period: '2026-10',
  payDate: '2026-10-25',
  note: '월중 계약변경 검증',
})
const secondEmp = employees.find(
  (e) =>
    e.employmentId !== targetEmp.employmentId &&
    e.status === 'ACTIVE' &&
    e.employmentType === 'REGULAR' &&
    e.hireDate <= '2026-01-01',
)!
const octEntryBefore = (await svc.entries(octRun.id)).find(
  (e) => e.employmentId === secondEmp.employmentId,
)!
const oldOctBase = octEntryBefore.monthlyBasePay
const newOctBase = oldOctBase + 620_000

const midDate = '2026-10-16'
const midSrc = await lettersApi.source(secondEmp.employmentId, midDate)
const midLetter = startLetter(midSrc)
Object.assign(midLetter.terms, {
  date: midDate,
  pause: '12:00',
  basic: newOctBase,
  reason: '10월 16일자 연봉 인상 계약',
  confirmed: true,
})
const savedMid = await lettersApi.save(midLetter, { kind: '작성 완료' })
await lettersApi.approveMasterSync({
  letterId: savedMid.id,
  keys: ['compensation'],
  note: '월중 연봉 변경 일할 반영 검증',
})
const octEntryAfter = (await svc.entries(octRun.id)).find(
  (e) => e.employmentId === secondEmp.employmentId,
)!
// 10월(31일): 1~15일(15일) 기존 기본급 + 16~31일(16일) 신규 기본급
const expectedBlended = Math.round((oldOctBase * 15 + newOctBase * 16) / 31)
assert.equal(octEntryAfter.monthlyBasePay, expectedBlended, '월 중 적용일 기준 일할 기본급 일치')

// 전체 DB 정합성(dataIntegrity) 무결성 검사
const findings = await repo.integrityFindings()
assert.deepEqual(findings, [], `정합성 오류 0건이어야 함: ${JSON.stringify(findings)}`)
console.log(
  'PASS 근로계약서 비교·선택·승인 -> 직원관리·근태·미지급 급여(월중 일할 포함) 반영 및 기지급 급여 보호·무결성 검증',
)

// 3. 일용직 확인용 더미데이터 2명(내국인 국적코드 100 / 외국인 베트남 국적코드 185·체류자격 H25) 및 공단 엑셀·빈칸 샘플·목록 양식 검증
const dailyWorkers = await svc.dailyWorkers()
const dailyRecords = await svc.dailyWorkRecords()
const dummyDomestic = dailyWorkers.find((w) => w.workerNumber === 'D0025')
const dummyForeign = dailyWorkers.find((w) => w.workerNumber === 'D0026')
assert(dummyDomestic, '확인용 내국인 일용직 더미 D0025(강현우)가 존재해야 함')
assert(dummyForeign, '확인용 외국인 일용직 더미 D0026(응우옌민)이 존재해야 함')
assert.equal(dummyDomestic.nationalityCode, '100')
assert.equal(dummyForeign.nationalityCode, '185')
assert.equal(dummyForeign.stayQualificationCode, 'H25')

const decRecords = dailyRecords.filter((r) => r.workDate.startsWith('2026-12'))
assert.equal(
  decRecords.filter((r) => r.dailyWorkerId === dummyDomestic.id).length,
  5,
  'D0025 2026-12 근무기록 5건',
)
assert.equal(
  decRecords.filter((r) => r.dailyWorkerId === dummyForeign.id).length,
  4,
  'D0026 2026-12 근무기록 4건',
)

const templateBuf = await fs.readFile('public/work-report-template.xlsx')
const liveCompany = await svc.companyInfo()

// 3-A: 신고자료 확정 전에는 confirmedOnly 내보내기가 차단되어야 함
await assert.rejects(
  () =>
    buildWorkReport(templateBuf, dailyWorkers, dailyRecords, '2026-12', liveCompany, {
      confirmedOnly: true,
    }),
  /확정된 신고자료가 없습니다/,
)

// D0025 전체(5건)와 D0026 중 3건만 확정하고 1건은 미확정으로 남겨 확정분만 정확히 집계되는지 검증!
const domesticIds = decRecords
  .filter((r) => r.dailyWorkerId === dummyDomestic.id)
  .map((r) => r.id)
const foreignRecords = decRecords
  .filter((r) => r.dailyWorkerId === dummyForeign.id)
  .sort((a, b) => a.workDate.localeCompare(b.workDate))
await svc.confirmRecords('daily', [...domesticIds, ...foreignRecords.slice(0, 3).map((r) => r.id)])

const afterConfirmRecords = await svc.dailyWorkRecords()
const filledReport = await buildWorkReport(
  templateBuf,
  dailyWorkers,
  afterConfirmRecords,
  '2026-12',
  liveCompany,
  { confirmedOnly: true },
)

// 3-B: 빈칸 샘플 생성 (공단 원본 양식과 100% 동일한 시트·열·검증 규칙 + 하단 작성란 빈칸)
const blankSample = await buildBlankWorkReport(templateBuf)

const templateZip = await JSZip.loadAsync(templateBuf)
const filledZip = await JSZip.loadAsync(filledReport)
const blankZip = await JSZip.loadAsync(blankSample)
assert.deepEqual(Object.keys(filledZip.files), Object.keys(templateZip.files))
assert.deepEqual(Object.keys(blankZip.files), Object.keys(templateZip.files))
for (const name of Object.keys(templateZip.files)) {
  if (name !== 'xl/worksheets/sheet1.xml' && !templateZip.files[name].dir) {
    const origBytes = await templateZip.files[name].async('uint8array')
    assert.deepEqual(await filledZip.files[name].async('uint8array'), origBytes, `filled ${name}`)
    assert.deepEqual(await blankZip.files[name].async('uint8array'), origBytes, `blank ${name}`)
  }
}

const filledWb = new ExcelJS.Workbook()
await filledWb.xlsx.load(Buffer.from(filledReport) as never)
const blankWb = new ExcelJS.Workbook()
await blankWb.xlsx.load(Buffer.from(blankSample) as never)

const filledSheet = filledWb.getWorksheet('서식')!
const blankSheet = blankWb.getWorksheet('서식')!

// 샘플과 근로내용확인신고서 내보내기의 헤더(54개 열, A1:BB1)가 완벽히 일치하고 샘플의 2행 이하는 빈칸이어야 함
assert.equal(filledSheet.columnCount, comwelWorkReportHeaders.length)
assert.equal(blankSheet.columnCount, comwelWorkReportHeaders.length)
assert.deepEqual(filledSheet.getRow(1).values, blankSheet.getRow(1).values)
assert.equal(blankSheet.rowCount, 1, '샘플 엑셀은 헤더만 있고 하단 입력칸은 빈칸이어야 함')
assert.equal(blankSheet.getCell('A2').value, null)

// 확정된 2명(강현우 5일, 응우옌민 확정분 3일 — 미확정 1일 제외!)만 공단 서식에 자동 작성되었는지 검증
assert.equal(filledSheet.rowCount, 3)
assert.equal(filledSheet.getCell('A2').value, 5)
assert.equal(filledSheet.getCell('B2').value, '강현우')
assert.equal(filledSheet.getCell('D2').value, '100')
assert.equal(filledSheet.getCell('E2').value, null)
assert.equal(filledSheet.getCell('I2').value, '026')
assert.equal(filledSheet.getCell('AO2').value, 5)
assert.equal(filledSheet.getCell('AP2').value, 8)
assert.equal(filledSheet.getCell('AQ2').value, 5)
assert.equal(filledSheet.getCell('AR2').value, 850000)
assert.equal(filledSheet.getCell('AS2').value, 850000)
assert.equal(filledSheet.getCell('AT2').value, 1)
assert.equal(filledSheet.getCell('AW2').value, 'Y')
assert.equal(filledSheet.getCell('AX2').value, '202612')

assert.equal(filledSheet.getCell('A3').value, 5)
assert.equal(filledSheet.getCell('B3').value, '응우옌민')
assert.equal(filledSheet.getCell('D3').value, '185')
assert.equal(filledSheet.getCell('E3').value, 'H25')
assert.equal(filledSheet.getCell('I3').value, '624')
assert.equal(filledSheet.getCell('AO3').value, 3, '확정된 3일만 신고서에 반영되어야 함')
assert.equal(filledSheet.getCell('AR3').value, 600000)
assert.equal(filledSheet.getCell('BA3').value, 4050)
assert.equal(filledSheet.getCell('BB3').value, 390)

// 3-C: 화면과 일용직 목록 다운로드·업로드 양식 일치 검증
const dailyPageMarkup = renderToStaticMarkup(
  <DailyWorkerPage service={svc} organizations={orgs} onNotice={() => {}} />,
)
assert(dailyPageMarkup.includes('근로내용확인신고 내보내기'))
assert(dailyPageMarkup.includes('샘플 다운로드'))
assert(dailyPageMarkup.includes('일용직 목록 다운로드'))
assert(dailyPageMarkup.includes('일용직 목록 업로드'))
for (const h of dailyWorkerHeaders) {
  assert(dailyPageMarkup.includes(`<th>${h}</th>`), `화면 테이블에 ${h} 열이 표시되어야 함`)
}

// 미확정 대상자 목록 다운로드 -> 수정·신규 행 추가 -> 업로드 라운드트립
const unconfirmedWorker = dailyWorkers.find(
  (w) => !afterConfirmRecords.some((r) => r.dailyWorkerId === w.id && r.confirmedAt),
)!
const rosterRow = dailyWorkerValues(
  unconfirmedWorker,
  afterConfirmRecords,
  orgs,
  '2026-12-01',
  '2026-12-31',
)
const newRosterRow = [
  'D0099',
  '가상신규일용',
  '112',
  'F411',
  orgs.find((o) => o.id === 'ORG-111')!.name,
  '현장 지원',
  '029',
  150000,
  '2026-12-01',
  '',
  '가상은행 C',
  'DW-****-00099',
  '2026-12-01',
  '2026-12-31',
  0,
  0,
  0,
]
await exportTable('일용직_목록_검증', dailyWorkerHeaders, [rosterRow, newRosterRow], 'xlsx')
assert(capturedBlob)
const uploadedRows = await readTable(new File([capturedBlob], '일용직_목록_검증.xlsx'))
assert.deepEqual(Object.keys(uploadedRows[0]), dailyWorkerHeaders)
uploadedRows[0]['일급'] = 165000
const parsedRoster = parseDailyWorkerRoster(uploadedRows, dailyWorkers, orgs)
assert.equal(parsedRoster.updated.length, 1)
assert.equal(parsedRoster.updated[0].dailyRate, 165000)
assert.equal(parsedRoster.created.length, 1)
assert.equal(parsedRoster.created[0].nationalityCode, '112')
assert.equal(parsedRoster.created[0].stayQualificationCode, 'F411')
await svc.saveDailyWorkers(parsedRoster.updated)
const createdWorker = await svc.createDailyWorker(parsedRoster.created[0])
assert.equal(createdWorker.nationalityCode, '112')
assert.equal(createdWorker.stayQualificationCode, 'F411')

assert.deepEqual(await repo.integrityFindings(), [])
console.log(
  'PASS 일용직 공단 엑셀 자동 작성(확정 기준)·빈칸 샘플·화면 일치 목록 업로드 및 더미 2명(D0025/D0026) 검증',
)
