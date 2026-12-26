import React from 'react'
import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import { renderToStaticMarkup } from 'react-dom/server'
import { IndexedDbHrRepository } from '../src/infrastructure/db/indexedDb'
import { PayrollService } from '../src/modules/payroll/payrollService'
import { InsuranceFilingPanel } from '../src/modules/payroll/InsuranceFilingPanel'
import { EdiInsuranceWorksheet } from '../src/modules/payroll/EdiInsuranceWorksheet'
import { NhisWebFormsPanel } from '../src/modules/payroll/NhisWebFormsPanel'
import {
  autoBuildNhisForm,
  buildEdiPrintableHtml,
  buildNhisPrintableHtml,
  nhisFormCatalog,
  type NhisFormId,
} from '../src/modules/payroll/nhisWebForms'
import type { LeaveCase, PayrollEntry, PayrollResult, PayrollRun } from '../src/domain/types'

Object.assign(globalThis, { React })

const repo = new IndexedDbHrRepository()
await repo.initialize()
const service = new PayrollService(repo)
const employees = await repo.listEmployees()
const companyInfo = await service.companyInfo()
assert(employees.length >= 2, '데모 직원이 최소 2명 이상 있어야 함')

// 1. All 11 NHIS web form menu items exist (12 entries incl. 2-1 & 2-2)
assert.equal(nhisFormCatalog.length, 12)
assert(nhisFormCatalog.some((f) => f.id === 'LINK_ACQUISITION'))
assert(nhisFormCatalog.some((f) => f.id === 'LINK_LOSS'))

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

const standaloneIds: NhisFormId[] = [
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

for (const formId of standaloneIds) {
  const built = autoBuildNhisForm({
    formId,
    companyInfo,
    employees,
    runs: [runJan, runFeb],
    entriesByRun,
    resultsByRun,
    leaves,
    today: '2026-12-25',
    selectedEmployeeId: emp0.employmentId,
  })
  assert.equal(built.fields.companyName, companyInfo.name, `${formId} 회사명 자동 입력`)
  assert(built.autoNote.length > 0, `${formId} 안내 문구 존재`)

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

// 2. Printable HTML for EDI 별지 제6호 & 제8호 uses EXACT official NHIS form with editable inputs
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
const depAcqBuilt = autoBuildNhisForm({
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
const depAcqHtml = buildNhisPrintableHtml(depAcqBuilt)
assert(
  depAcqHtml.includes('id="b22"') &&
    depAcqHtml.includes(emp0.name) &&
    depAcqHtml.includes('put31') &&
    depAcqHtml.includes('<select'),
  '자격취득(피부양자 있는 경우) 공단 공식 원문 양식(wbdbf0102) 및 입력칸 확인',
)

// 3. SSR checks
const panelMarkup = renderToStaticMarkup(
  <InsuranceFilingPanel runs={[runJan, runFeb]} service={service} employees={employees} />,
)
assert(panelMarkup.includes('건강보험 민원서식 (11종)'))

const webFormsMarkup = renderToStaticMarkup(
  <NhisWebFormsPanel employees={employees} runs={[runJan, runFeb]} service={service} />,
)
assert(webFormsMarkup.includes('사업장(기관) 변경신고서'))
assert(webFormsMarkup.includes('2024.8.1'))
assert(webFormsMarkup.includes('공단 공식 양식 직접 작성'))

for (const kind of ['ACQUISITION', 'LOSS'] as const) {
  const ediMarkup = renderToStaticMarkup(
    <EdiInsuranceWorksheet kind={kind} employees={employees} runs={[runJan, runFeb]} service={service} />,
  )
  assert(ediMarkup.includes('공식 서식 인쇄'), `${kind} 공식 서식 인쇄 버튼 필요`)
  assert(ediMarkup.includes('신고예정자 불러오기'), `${kind} 신고예정자 불러오기 버튼 필요`)
  assert(ediMarkup.includes('월별 신고자 조회'), `${kind} 월별 신고자 조회 탭 필요`)
  assert(!ediMarkup.includes('샘플 다운로드'), `${kind} 샘플 다운로드 제거 확인`)
}

console.log('✅ NHIS 11 web forms auto-fill, post-2024.8.1 revisions & EDI print check passed')
