import React from 'react'
import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import { renderToStaticMarkup } from 'react-dom/server'
import { IndexedDbHrRepository } from '../src/infrastructure/db/indexedDb'
import { PayrollService } from '../src/modules/payroll/payrollService'
import { InsuranceFilingPanel } from '../src/modules/payroll/InsuranceFilingPanel'
import { EdiInsuranceWorksheet } from '../src/modules/payroll/EdiInsuranceWorksheet'
import { NhisWebFormsPanel } from '../src/modules/payroll/NhisWebFormsPanel'
import { validateEdi } from '../src/modules/payroll/ediFiling'
import {
  buildEdiLabeledRowFromEmployee,
  computeLossRemunerationTotals,
  computeMonthlyFilingStatus,
  labeledRowsToEdiRows,
  pageCountForForm,
  parseUploadedFormRows,
} from '../src/modules/payroll/nhisInsuranceFiling'
import {
  autoBuildNhisForm,
  buildEdiPrintableHtml,
  buildNhisPrintableHtml,
  nhisFormCatalog,
  type NhisFormId,
} from '../src/modules/payroll/nhisWebForms'
import type { FilingDraft } from '../src/modules/operations/operations'
import type { LeaveCase, PayrollEntry, PayrollResult, PayrollRun } from '../src/domain/types'

Object.assign(globalThis, { React })

const repo = new IndexedDbHrRepository()
await repo.initialize()
const service = new PayrollService(repo)
const employees = await repo.listEmployees()
const companyInfo = await service.companyInfo()
assert(employees.length >= 10, '데모 직원이 최소 10명 이상 있어야 함')

// 1. All 11 NHIS web form menu items exist (12 entries incl. 2-1 & 2-2) and 2-1/3 are integrated natively
assert.equal(nhisFormCatalog.length, 12)
assert(nhisFormCatalog.some((f) => f.id === 'ACQUISITION' && f.menuNo === '2-1'))
assert(nhisFormCatalog.some((f) => f.id === 'ACQUISITION_WITH_DEP' && f.menuNo === '2-2'))
assert(nhisFormCatalog.some((f) => f.id === 'LOSS' && f.menuNo === '3'))

const emp0 = employees[0]
const runJan: PayrollRun = {
  id: 'RUN-2025-01',
  companyId: 'C1',
  period: '2025-01',
  payDate: '2025-01-25',
  status: 'PAID',
  ruleVersion: 'KR-2025',
  note: '',
  createdAt: '2025-01-01T00:00:00Z',
  calculatedAt: null,
  validatedAt: null,
  confirmedAt: null,
  paidAt: '2025-01-25T09:00:00Z',
  closedAt: null,
}
const runFeb: PayrollRun = { ...runJan, id: 'RUN-2025-02', period: '2025-02', payDate: '2025-02-25' }
const makeEntry = (run: PayrollRun, healthBase: number): PayrollEntry => ({
  id: `E-${run.id}`,
  runId: run.id,
  employmentId: emp0.employmentId,
  employeeNumberSnapshot: emp0.employeeNumber,
  employeeNameSnapshot: emp0.name,
  organizationNameSnapshot: emp0.organizationName,
  gradeSnapshot: emp0.grade,
  titleSnapshot: emp0.title,
  jobSnapshot: emp0.job,
  hireDateSnapshot: emp0.hireDate,
  terminationDateSnapshot: emp0.terminationDate,
  annualSalarySnapshot: emp0.annualSalary,
  monthlyBasePay: healthBase,
  prorationRate: 1,
  taxableAllowance: 0,
  nonTaxableAllowance: 200000,
  overtimePay: 0,
  bonus: 0,
  retroPay: 0,
  otherEarnings: 0,
  unpaidDeduction: 0,
  otherDeductions: 0,
  pensionBaseMonthly: healthBase,
  healthBaseMonthly: healthBase,
  employmentInsuranceBaseMonthly: healthBase,
  nationalPensionEligible: true,
  healthInsuranceEligible: true,
  employmentInsuranceEligible: true,
  industrialAccidentInsuranceEligible: true,
  basicDeductionCount: 1,
  childDeductionCount: 0,
  incomeTaxManual: 0,
  memo: '',
  status: 'CALCULATED',
  updatedAt: '2025-01-01T00:00:00Z',
})
const makeResult = (run: PayrollRun, grossPay: number): PayrollResult => ({
  id: `R-${run.id}`,
  runId: run.id,
  employmentId: emp0.employmentId,
  basePay: grossPay - 200000,
  taxableEarnings: grossPay - 200000,
  nonTaxableEarnings: 200000,
  grossPay,
  nationalPension: 180000,
  healthInsurance: 140000,
  longTermCareInsurance: 18000,
  employmentInsurance: 36000,
  incomeTax: 100000,
  localIncomeTax: 10000,
  otherDeductions: 0,
  totalDeductions: 484000,
  netPay: grossPay - 484000,
  calculatedAt: '2025-01-25T09:00:00Z',
  ruleVersion: 'KR-2025',
  warnings: [],
  errors: [],
})

const entriesByRun = new Map<string, PayrollEntry[]>([
  [runJan.id, [makeEntry(runJan, 4000000)]],
  [runFeb.id, [makeEntry(runFeb, 4500000)]],
])
const resultsByRun = new Map<string, PayrollResult[]>([
  [runJan.id, [makeResult(runJan, 4200000)]],
  [runFeb.id, [makeResult(runFeb, 4700000)]],
])
const leaves: LeaveCase[] = [
  {
    id: 'LC-NHIS-1',
    employmentId: emp0.employmentId,
    kind: 'PARENTAL',
    startDate: '2026-07-01',
    endDate: '2026-09-30',
    companyPayRate: 0,
    pensionExceptionApproved: true,
    healthDeferred: true,
    healthPremiumOverride: null,
    employmentBaseOverride: null,
    benefitAmount: 0,
    averageWageExcluded: false,
    yearEndNote: '',
    note: '',
    updatedAt: '2026-07-01T00:00:00Z',
  },
]

const allFormIds: NhisFormId[] = [
  'ACQUISITION',
  'LOSS',
  'DEPENDENT',
  'ACQUISITION_WITH_DEP',
  'WORKPLACE_CHANGE',
  'INFO_CHANGE',
  'REMUNERATION_NOTICE',
  'SALARY_CHANGE',
  'WORKPLACE_APPLY',
  'WORKPLACE_MODIFY',
  'WORKPLACE_WITHDRAW',
  'UNPAID_CEO',
]

for (const formId of allFormIds) {
  const built = autoBuildNhisForm({
    formId,
    companyInfo,
    employees,
    runs: [runJan, runFeb],
    entriesByRun,
    resultsByRun,
    leaves,
    today: '2026-12-26',
    selectedEmployeeId: emp0.employmentId,
  })
  assert.equal(built.fields.companyName, companyInfo.name, `${formId} 회사명 자동 입력`)
  assert(built.autoNote.length > 0, `${formId} 안내 문구 존재`)

  if (formId === 'ACQUISITION') {
    assert.equal(built.tableHeaders.length, 39, '자격취득 EDI 39열 유지')
  }
  if (formId === 'LOSS') {
    assert.equal(built.tableHeaders.length, 22, '자격상실 EDI 22열 유지')
  }
  if (formId === 'WORKPLACE_MODIFY') {
    assert.equal(built.rows.length, 12, '별지 제3호서식 사업장 변경 12개 항목 존재')
    assert(built.autoNote.includes('2024. 8. 1.'))
    const html = buildNhisPrintableHtml(built)
    assert(html.includes('별지 제3호서식') && html.includes('행정정보 공동이용 동의서') && html.includes(companyInfo.name))
  }
  if (formId === 'WORKPLACE_CHANGE') {
    assert.equal(built.rows.length, 1)
    assert(built.autoNote.includes('12회'))
  }
  if (formId === 'REMUNERATION_NOTICE') {
    assert.equal(built.rows[0]['⑦ 전년도 보수총액(원)'], '8500000')
    assert(built.autoNote.includes('간이지급명세서'))
    assert(built.autoNote.includes('3월 31일'))
  }
  if (formId === 'SALARY_CHANGE') {
    assert.equal(built.rows.length, 1, '연속 급여월 보수월액 변동 자동 감지')
    assert.equal(built.rows[0]['변경 후 보수월액(건강)'], '4500000')
  }
  if (formId === 'DEPENDENT') {
    assert(built.autoNote.includes('7일'))
  }
}

// 2. Monthly filing status summary & pending -> completed transition
const sepStatusBefore = computeMonthlyFilingStatus({
  period: '2026-09',
  employees,
  drafts: [],
  today: '2026-12-26',
})
assert.equal(sepStatusBefore.latestEventPeriod, '2026-09')
assert(sepStatusBefore.acqPending.length === 9, `2026-09 가입예정자는 9명이어야 함 (실제: ${sepStatusBefore.acqPending.length})`)
assert(sepStatusBefore.lossPending.length === 5, `2026-09 상실예정자는 5명이어야 함 (실제: ${sepStatusBefore.lossPending.length})`)
assert.equal(sepStatusBefore.acqCompleted.length, 0)
assert.equal(sepStatusBefore.lossCompleted.length, 0)

const firstAcqEmp = sepStatusBefore.acqPending[0].employee!
const firstLossEmp = sepStatusBefore.lossPending[0].employee!
const mockDrafts: FilingDraft[] = [
  {
    id: 'DRAFT-ACQ-1',
    kind: 'ACQUISITION',
    period: '2026-09',
    createdAt: '2026-12-26T10:00:00Z',
    ruleVersion: 'NHIS-EDI-v078',
    sourceEmployees: [firstAcqEmp.employmentId],
    sourcePayroll: [],
    rows: [buildEdiLabeledRowFromEmployee({ kind: 'ACQUISITION', employee: firstAcqEmp, companyInfo })],
    status: 'DRAFT',
    note: 'test',
  },
  {
    id: 'DRAFT-LOSS-1',
    kind: 'LOSS',
    period: '2026-09',
    createdAt: '2026-12-26T10:05:00Z',
    ruleVersion: 'NHIS-EDI-v078',
    sourceEmployees: [firstLossEmp.employmentId],
    sourcePayroll: [],
    rows: [buildEdiLabeledRowFromEmployee({ kind: 'LOSS', employee: firstLossEmp, companyInfo })],
    status: 'DRAFT',
    note: 'test',
  },
]
const sepStatusAfter = computeMonthlyFilingStatus({
  period: '2026-09',
  employees,
  drafts: mockDrafts,
  today: '2026-12-26',
})
assert.equal(sepStatusAfter.acqCompleted.length, 1, '저장 후 취득 완료 1명으로 전환되어야 함')
assert.equal(sepStatusAfter.acqPending.length, 8, '저장 후 가입예정자 8명으로 감소해야 함')
assert.equal(sepStatusAfter.lossCompleted.length, 1, '저장 후 상실 완료 1명으로 전환되어야 함')
assert.equal(sepStatusAfter.lossPending.length, 4, '저장 후 상실예정자 4명으로 감소해야 함')

// 3. Excel upload smart parsing -> draft.rows -> official form auto-fill & EDI validation
const acqBuilt6 = autoBuildNhisForm({
  formId: 'ACQUISITION',
  companyInfo,
  employees,
  runs: [runJan, runFeb],
  entriesByRun,
  resultsByRun,
  leaves,
  today: '2026-12-26',
  targetPeriod: '2026-09',
  targetEmployees: employees.slice(0, 6),
})
const uploadedRows = [
  {
    '공단 구분': 'YYYY',
    성명: '홍길동',
    주민등록번호: '9001011234567',
    국적: '100',
    '국민연금 · 소득월액': '4200000',
    '국민연금 · 취득부호': '01',
    '국민연금 · 자격취득일': '20261201',
    '국민연금 · 취득월 납부여부': '2',
    '국민연금 · 특수직종': '0',
    '국민연금 · 직역연금 부호': '0',
    '건강보험 · 단위사업장 기호': '000',
    '건강보험 · 보수월액': '4200000',
    '건강보험 · 취득부호': '00',
    '건강보험 · 자격취득일': '20261201',
    '건강보험 · 건강보험증 사업장발송여부': '2',
    '고용보험 · 자격취득일': '20261201',
    '고용보험 · 직종': '029',
    '고용보험 · 주소정 근로시간': '40',
    '고용보험 · 계약직여부': '2',
    '고용보험 · 월평균보수': '4200000',
    '산재보험 · 자격취득일': '20261201',
    '산재보험 · 직종': '029',
    '산재보험 · 주소정 근로시간': '40',
    '산재보험 · 계약직여부': '2',
    '산재보험 · 월평균보수': '4200000',
  },
]
const parsedUpload = parseUploadedFormRows({
  rawRows: uploadedRows,
  formId: 'ACQUISITION',
  tableHeaders: acqBuilt6.tableHeaders,
  employees,
})
assert.equal(parsedUpload.rows.length, 1)
assert.equal(parsedUpload.rows[0]['공통 · 성명'], '홍길동')
assert.equal(parsedUpload.rows[0]['건강보험 · 보수월액'], '4200000')
const validatedUpload = validateEdi('ACQUISITION', labeledRowsToEdiRows('ACQUISITION', parsedUpload.rows))
assert.equal(validatedUpload.length, 1)
const uploadedOfficialHtml = buildNhisPrintableHtml({ ...acqBuilt6, rows: parsedUpload.rows })
assert(
  uploadedOfficialHtml.includes('홍길동') && uploadedOfficialHtml.includes('4,200,000'),
  '업로드된 엑셀 데이터가 공식 서식(별지 제6호)에 자동 매핑되어야 함',
)

// 4. Multi-page automatic pagination (ACQUISITION 6 -> 2p, LOSS 5 -> 2p, ACQUISITION_WITH_DEP 7 -> 2p, REMUNERATION_NOTICE 12 -> 2p)
assert.equal(pageCountForForm('ACQUISITION', 6), 2)
const acq6Html = buildNhisPrintableHtml(acqBuilt6)
assert.equal((acq6Html.match(/class="nhis-sheet nhis-sheet-page"/g) ?? []).length, 2, '자격취득 6명은 2페이지로 분할')
assert(acq6Html.includes('break-before: page'), '인쇄 시 별지 분할 CSS 필요')
assert(acq6Html.includes('id="p2_b03"'), '2페이지 DOM ID 충돌 방지 접두사(p2_) 필요')
assert(acq6Html.includes(employees[5].name), '6번째 직원이 2페이지에 포함되어야 함')

const lossBuilt5 = autoBuildNhisForm({
  formId: 'LOSS',
  companyInfo,
  employees,
  runs: [runJan, runFeb],
  entriesByRun,
  resultsByRun,
  leaves,
  today: '2026-12-26',
  targetPeriod: '2026-09',
  targetEmployees: employees.slice(0, 5),
})
const loss5Html = buildNhisPrintableHtml(lossBuilt5)
assert.equal((loss5Html.match(/class="nhis-sheet nhis-sheet-page"/g) ?? []).length, 2, '자격상실 5명은 2페이지로 분할')
assert(loss5Html.includes('별지 2 / 2쪽'))
assert(loss5Html.includes(employees[4].name))

const depAcqBuilt7 = autoBuildNhisForm({
  formId: 'ACQUISITION_WITH_DEP',
  companyInfo,
  employees,
  runs: [runJan, runFeb],
  entriesByRun,
  resultsByRun,
  leaves,
  today: '2026-12-26',
  selectedEmployeeId: emp0.employmentId,
})
depAcqBuilt7.rows = Array.from({ length: 7 }, (_, i) => ({
  관계: '자녀',
  성명: `가족${i + 1}`,
  '주민(외국인)등록번호': '',
  '장애인·유공자 종별부호': '',
  등록일: '',
  '외국인 국적': '',
  '체류자격·체류기간': '',
}))
const depAcq7Html = buildNhisPrintableHtml(depAcqBuilt7)
assert.equal((depAcq7Html.match(/class="nhis-sheet nhis-sheet-page"/g) ?? []).length, 2, '피부양자 동시 7명은 2페이지로 분할')
assert(depAcq7Html.includes('가족7'))

const remBuilt12 = autoBuildNhisForm({
  formId: 'REMUNERATION_NOTICE',
  companyInfo,
  employees,
  runs: [runJan, runFeb],
  entriesByRun,
  resultsByRun,
  leaves,
  today: '2026-12-26',
})
remBuilt12.rows = Array.from({ length: 12 }, (_, i) => ({
  '① 일련번호': String(i + 1),
  '③ 성명': `보수대상${i + 1}`,
  '④ 주민(외국인)등록번호': '',
  '⑤ 자격취득일': '2025-01-01',
  '⑥ 전년도 보험료 부과총액(원)': '100000',
  '⑦ 전년도 보수총액(원)': '40000000',
  '⑧ 근무개월수': '12',
}))
const rem12Html = buildNhisPrintableHtml(remBuilt12)
assert.equal((rem12Html.match(/class="nhis-sheet nhis-sheet-page"/g) ?? []).length, 2, '보수총액통보서 12명은 2페이지로 분할')
assert(rem12Html.includes('보수대상12'))

// 5. Loss remuneration aggregation helper check
const lossTestService = {
  ...service,
  results: async (runId: string) => resultsByRun.get(runId) ?? [],
} as unknown as PayrollService
const lossTotals = await computeLossRemunerationTotals([runJan, runFeb], lossTestService, '2025-12')
assert.equal(lossTotals.get(emp0.employmentId)?.currTotal, 8500000, '당해년도 보수총액 자동 집계 확인')
assert.equal(lossTotals.get(emp0.employmentId)?.currMonths, 2, '당해년도 산정월수 자동 집계 확인')
const lossTotalsNextYear = await computeLossRemunerationTotals([runJan, runFeb], lossTestService, '2026-09')
assert.equal(lossTotalsNextYear.get(emp0.employmentId)?.prevTotal, 8500000, '전년도 보수총액 자동 집계 확인')
assert.equal(lossTotalsNextYear.get(emp0.employmentId)?.prevMonths, 2, '전년도 산정월수 자동 집계 확인')

// 6. Legacy helper compatibility: printable HTML for EDI 별지 제6호 & 제8호
const acqHtml = buildEdiPrintableHtml({
  kind: 'ACQUISITION',
  companyInfo,
  headers: ['성명'],
  rows: [[emp0.name]],
  today: '2026-12-25',
})
assert(
  acqHtml.includes('별지 제6호서식') &&
    acqHtml.includes(emp0.name) &&
    acqHtml.includes('<input') &&
    acqHtml.includes('select_box') &&
    acqHtml.includes('사업장관리번호'),
  '별지 제6호서식 공단 공식 입력가능 양식 포함 확인',
)
const lossHtml = buildEdiPrintableHtml({
  kind: 'LOSS',
  companyInfo,
  headers: ['성명'],
  rows: [[emp0.name]],
  today: '2026-12-25',
})
assert(
  lossHtml.includes('별지 제8호서식') &&
    lossHtml.includes(emp0.name) &&
    lossHtml.includes('<input') &&
    lossHtml.includes('select_box') &&
    lossHtml.includes('상실연월일'),
  '별지 제8호서식 공단 공식 입력가능 양식 포함 확인',
)

// 7. SSR checks for refactored InsuranceFilingPanel (no duplicate tabs!) & NhisWebFormsPanel
const panelMarkup = renderToStaticMarkup(
  <InsuranceFilingPanel runs={[runJan, runFeb]} service={service} employees={employees} />,
)
assert(panelMarkup.includes('4대보험 민원서식 (12종)'), '통합 탭 명칭이 4대보험 민원서식 (12종)이어야 함')
assert(
  !panelMarkup.includes('>자격취득</button>') && !panelMarkup.includes('>자격상실</button>'),
  '상단 중복 자격취득/자격상실 탭이 제거되어야 함',
)

const webFormsMarkup = renderToStaticMarkup(
  <NhisWebFormsPanel employees={employees} runs={[runJan, runFeb]} service={service} />,
)
assert(webFormsMarkup.includes('월별 신고 현황'), '월별 신고 현황 요약 바 필요')
assert(webFormsMarkup.includes('취득 완료 (기신고)'), '취득 완료 카드 필요')
assert(webFormsMarkup.includes('상실 완료 (기신고)'), '상실 완료 카드 필요')
assert(webFormsMarkup.includes('가입예정자 (미신고)'), '가입예정자 카드 필요')
assert(webFormsMarkup.includes('상실예정자 (미신고)'), '상실예정자 카드 필요')
assert(webFormsMarkup.includes('aria-label="민원서식 목록 접기"'), '좌측 패널 접기 토글 버튼 필요')
assert(webFormsMarkup.includes('가입예정자 불러오기'), '취득 서식에 가입예정자 불러오기 버튼 필요')
assert(webFormsMarkup.includes('EDI 신고용 엑셀'), 'EDI 신고용 엑셀 내보내기 버튼 통합 필요')

const lossFormsMarkup = renderToStaticMarkup(
  <NhisWebFormsPanel
    employees={employees}
    runs={[runJan, runFeb]}
    service={service}
    initialFormId="LOSS"
  />,
)
assert(lossFormsMarkup.includes('상실예정자 불러오기'), '상실 서식에 상실예정자 불러오기 버튼 필요')

const modifyMarkup = renderToStaticMarkup(
  <NhisWebFormsPanel
    employees={employees}
    runs={[runJan, runFeb]}
    service={service}
    initialFormId="WORKPLACE_MODIFY"
  />,
)
assert(modifyMarkup.includes('사업장(기관) 변경신고서'))
assert(modifyMarkup.includes('2024.8.1'))
assert(modifyMarkup.includes('공단 공식 양식 직접 작성'))

// Keep EdiInsuranceWorksheet backward compatibility test intact
for (const kind of ['ACQUISITION', 'LOSS'] as const) {
  const ediMarkup = renderToStaticMarkup(
    <EdiInsuranceWorksheet kind={kind} employees={employees} runs={[runJan, runFeb]} service={service} />,
  )
  assert(ediMarkup.includes('공식 서식 인쇄'))
  assert(ediMarkup.includes('신고예정자 불러오기'))
  assert(ediMarkup.includes('월별 신고자 조회'))
  assert(!ediMarkup.includes('샘플 다운로드'))
}

console.log('✅ Unified NHIS 4-insurance forms, monthly status, collapsible sidebar, Excel→official sync & multi-page split check passed')

assert(webFormsMarkup.includes('12. 이직확인서') && !panelMarkup.includes('이직확인서'))
const separationPanel=renderToStaticMarkup(<InsuranceFilingPanel initialKind="SEPARATION" employees={employees} runs={[runJan]} service={service}/>)
assert(separationPanel.includes('separation-original.hwp') && separationPanel.includes('민원서식 선택 (12종)'))
