import React from 'react'
import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { renderToStaticMarkup } from 'react-dom/server'
import { IndexedDbHrRepository } from '../src/infrastructure/db/indexedDb'
import { PayrollService } from '../src/modules/payroll/payrollService'
import { RemunerationWorksheet, remunerationFields } from '../src/modules/payroll/RemunerationWorksheet'
import { InsuranceFilingPanel } from '../src/modules/payroll/InsuranceFilingPanel'
import { InsuranceReductionRatesPanel } from '../src/modules/payroll/InsuranceReductionRatesPanel'
import { FilingPanel } from '../src/modules/payroll/FilingPanel'
import {
  CurrencyInput,
  formatCurrencyInput,
  parseCurrencyInput,
} from '../src/components/ui/CurrencyInput'
import {
  evaluateEmployeeInsuranceIssues,
  INSURANCE_REDUCTION_RATE_RULES,
  LTC_REDUCTION_COMPARISON,
  STATUTORY_BASIC_RATES_2025_2026,
} from '../src/modules/payroll/insuranceReductions'
import {
  availableRemunerationYears,
  buildRemunerationDataset,
  evaluateRemunerationRow,
  mergeAgencyRemunerationImport,
  summarizeRemuneration,
  summaryFields,
} from '../src/modules/payroll/remunerationReconciliation'
import type { DailyWorkRecord, LeaveCase, PayrollEntry, PayrollResult, PayrollRun } from '../src/domain/types'

Object.assign(globalThis, { React })

const repo = new IndexedDbHrRepository()
await repo.initialize()
const service = new PayrollService(repo)
const employees = await repo.listEmployees()
const companyInfo = await service.companyInfo()
assert(employees.length >= 3, '기본 데모 직원이 최소 3명 이상 있어야 함')

const empA = employees[0]
const empB = employees[1]
const empC = employees[2]

function makeRun(year: number, month: number, status: PayrollRun['status']): PayrollRun {
  const period = `${year}-${String(month).padStart(2, '0')}`
  return {
    id: `RUN-${period}`,
    companyId: 'COMP-1',
    period,
    payDate: `${period}-25`,
    status,
    ruleVersion: 'KR-2026',
    note: '',
    createdAt: `${period}-01T00:00:00Z`,
    calculatedAt: `${period}-20T00:00:00Z`,
    validatedAt: `${period}-22T00:00:00Z`,
    confirmedAt: `${period}-23T00:00:00Z`,
    paidAt: status === 'PAID' ? `${period}-25T00:00:00Z` : null,
    closedAt: null,
  }
}

function makeEntry(run: PayrollRun, emp: (typeof employees)[number], reportedBase: number): PayrollEntry {
  return {
    id: `ENT-${run.id}-${emp.employmentId}`,
    runId: run.id,
    employmentId: emp.employmentId,
    employeeNumberSnapshot: emp.employeeNumber,
    employeeNameSnapshot: emp.name,
    organizationNameSnapshot: emp.organizationName,
    gradeSnapshot: emp.grade,
    titleSnapshot: emp.title,
    jobSnapshot: emp.job,
    hireDateSnapshot: emp.hireDate,
    terminationDateSnapshot: emp.terminationDate,
    annualSalarySnapshot: emp.annualSalary,
    monthlyBasePay: reportedBase,
    prorationRate: 1,
    taxableAllowance: 0,
    nonTaxableAllowance: 200000,
    overtimePay: 0,
    bonus: 0,
    retroPay: 0,
    otherEarnings: 0,
    unpaidDeduction: 0,
    otherDeductions: 0,
    pensionBaseMonthly: reportedBase,
    healthBaseMonthly: reportedBase,
    employmentInsuranceBaseMonthly: reportedBase,
    nationalPensionEligible: true,
    healthInsuranceEligible: true,
    employmentInsuranceEligible: true,
    industrialAccidentInsuranceEligible: true,
    basicDeductionCount: 1,
    childDeductionCount: 0,
    incomeTaxManual: 0,
    memo: '',
    status: 'CALCULATED',
    updatedAt: `${run.period}-20T00:00:00Z`,
  }
}

function makeResult(
  run: PayrollRun,
  emp: (typeof employees)[number],
  grossPay: number,
  nonTaxableEarnings: number,
): PayrollResult {
  const taxable = grossPay - nonTaxableEarnings
  return {
    id: `RES-${run.id}-${emp.employmentId}`,
    runId: run.id,
    employmentId: emp.employmentId,
    basePay: taxable,
    taxableEarnings: taxable,
    nonTaxableEarnings,
    grossPay,
    nationalPension: 0,
    healthInsurance: 0,
    longTermCareInsurance: 0,
    employmentInsurance: 0,
    incomeTax: 0,
    localIncomeTax: 0,
    otherDeductions: 0,
    totalDeductions: 0,
    netPay: grossPay,
    calculatedAt: `${run.period}-20T00:00:00Z`,
    ruleVersion: 'KR-2026',
    warnings: [],
    errors: [],
  }
}

const runs: PayrollRun[] = []
const resultsByRun = new Map<string, PayrollResult[]>()
const entriesByRun = new Map<string, PayrollEntry[]>()

for (let m = 1; m <= 12; m += 1) {
  const run25 = makeRun(2025, m, 'PAID')
  runs.push(run25)
  entriesByRun.set(run25.id, [
    makeEntry(run25, empA, 4000000),
    makeEntry(run25, empB, 3500000),
    makeEntry(run25, empC, 3000000),
  ])
  resultsByRun.set(run25.id, [
    // empA: exact match (4,200,000 gross - 200,000 nonTax = 4,000,000 == reportedBase)
    makeResult(run25, empA, 4200000, 200000),
    // empB: bonus in Dec -> diff +1,000,000
    makeResult(run25, empB, m === 12 ? 4700000 : 3700000, 200000),
    // empC: leave case, matches reported base
    makeResult(run25, empC, 3200000, 200000),
  ])
}

for (let m = 1; m <= 12; m += 1) {
  const run26 = makeRun(2026, m, m <= 11 ? 'PAID' : 'CALCULATED')
  runs.push(run26)
  entriesByRun.set(run26.id, [makeEntry(run26, empA, 4100000)])
  resultsByRun.set(run26.id, [makeResult(run26, empA, 4300000, 200000)])
}

const leaves: LeaveCase[] = [
  {
    id: 'LC-REM-TEST',
    employmentId: empC.employmentId,
    kind: 'PARENTAL',
    startDate: '2025-07-01',
    endDate: '2025-09-30',
    companyPayRate: 0,
    pensionExceptionApproved: true,
    healthDeferred: true,
    healthPremiumOverride: null,
    employmentBaseOverride: null,
    benefitAmount: 0,
    averageWageExcluded: false,
    yearEndNote: '',
    note: '',
    updatedAt: '2025-07-01T00:00:00Z',
  },
]

const dailyRecords: DailyWorkRecord[] = [
  {
    id: 'DWR-2025-1',
    dailyWorkerId: 'DW-1',
    workDate: '2025-05-12',
    hours: 8,
    grossPay: 180000,
    nonTaxablePay: 0,
    incomeTax: 0,
    localIncomeTax: 0,
    employmentInsurance: 0,
    netPay: 180000,
    note: '',
  },
  {
    id: 'DWR-2026-1',
    dailyWorkerId: 'DW-1',
    workDate: '2026-03-10',
    hours: 8,
    grossPay: 200000,
    nonTaxablePay: 0,
    incomeTax: 0,
    localIncomeTax: 0,
    employmentInsurance: 0,
    netPay: 200000,
    note: '',
  },
]

// 1. Available years cover 2025 & 2026
const years = availableRemunerationYears(runs, 2026)
assert(years.includes(2026) && years.includes(2025), '연도 목록에 2025, 2026이 포함되어야 함')

// 2. 2025 dataset (12 PAID runs) & 2026 dataset (11 PAID runs, excluding CALCULATED Dec)
const ds25 = buildRemunerationDataset({
  year: 2025,
  employees,
  runs,
  resultsByRun,
  entriesByRun,
  leaves,
  dailyRecords,
  companyInfo,
})
assert.equal(ds25.paidRunCount, 12)
assert.equal(ds25.usedRunCount, 12)
assert.equal(ds25.runMode, 'PAID')
assert.equal(ds25.rows.length, 3)

const rowA = ds25.rows.find((r) => r.employmentId === empA.employmentId)!
const rowB = ds25.rows.find((r) => r.employmentId === empB.employmentId)!
const rowC = ds25.rows.find((r) => r.employmentId === empC.employmentId)!

assert.equal(rowA.ledgerGrossTotal, 50400000)
assert.equal(rowA.ledgerNonTaxTotal, 2400000)
assert.equal(rowA.ledgerTaxableTotal, 48000000)
assert.equal(rowA.agencyEmploymentTotal, 48000000)
assert.equal(rowA.agencySource, 'AUTO_BASE')
assert.equal(evaluateRemunerationRow(rowA).status, '일치')

assert.equal(rowB.ledgerTaxableTotal, 43000000)
assert.equal(rowB.agencyEmploymentTotal, 42000000)
assert.equal(evaluateRemunerationRow(rowB).employmentDiff, 1000000)
assert.equal(evaluateRemunerationRow(rowB).status, '차액 발생')

assert.equal(rowC.hasLeave, true)
assert(rowC.leaveNote.includes('육아휴직'))
assert.equal(evaluateRemunerationRow(rowC).status, '휴직 검토')

assert.equal(
  evaluateRemunerationRow({ ...rowA, agencyIndustrialTotal: null, agencyEmploymentTotal: null }).status,
  '공단값 미입력',
)

const stats25 = summarizeRemuneration(ds25.rows, ds25.summary)
assert.equal(stats25.totalCount, 3)
assert.equal(stats25.matchedCount, 1)
assert.equal(stats25.mismatchCount, 1)
assert.equal(stats25.leaveReviewCount, 1)
assert.equal(stats25.missingAgencyCount, 0)
assert.equal(stats25.ledgerTaxableSum, 48000000 + 43000000 + 36000000)
assert.equal(stats25.totalEmploymentDiff, 1000000)
assert.equal(ds25.summary[summaryFields[0]], 180000)
assert.equal(ds25.summary[summaryFields[1]], 180000)
assert.equal(stats25.grandIndustrialTotal, stats25.filedIndustrialSum + 180000)
assert.equal(stats25.grandEmploymentTotal, stats25.filedEmploymentSum + 180000)

const ds26 = buildRemunerationDataset({
  year: 2026,
  employees,
  runs,
  resultsByRun,
  entriesByRun,
  leaves,
  dailyRecords,
  companyInfo,
})
assert.equal(ds26.paidRunCount, 11, '지급완료 11개월만 집계하고 CALCULATED 12월은 제외해야 함')
assert.equal(ds26.rows[0].ledgerTaxableTotal, 4100000 * 11)
assert.equal(ds26.summary[summaryFields[0]], 200000)

// 3. Agency comparison file import preserves ledger totals & appends unmatched workers
const merged = mergeAgencyRemunerationImport(
  [rowA],
  [
    {
      사번: rowA.employeeNumber,
      성명: rowA['성명'],
      '공단 산재 보수총액': '50,000,000',
      '공단 고용 보수총액': '49,500,000',
    },
    {
      사번: 'EMP-9999',
      성명: '공단만존재',
      '산재 보수총액': 12000000,
      '고용 보수총액': 12000000,
    },
  ],
)
assert.equal(merged.matched, 1)
assert.equal(merged.added, 1)
assert.equal(merged.rows[0].ledgerTaxableTotal, rowA.ledgerTaxableTotal, '급여대장 금액은 보존되어야 함')
assert.equal(merged.rows[0].agencyIndustrialTotal, 50000000)
assert.equal(merged.rows[0].agencyEmploymentTotal, 49500000)
assert.equal(merged.rows[0].agencySource, 'FILE')
assert.equal(merged.rows[1].ledgerTaxableTotal, 0)
assert.equal(evaluateRemunerationRow(merged.rows[1]).status, '차액 발생')

// 4. Exact mid-month hire proration verification (E00001 2025-02 -151,786원) vs strict anti-force-fit (상세 확인 요망)
const emp1 = employees.find((e) => e.employeeNumber === 'E00001')!
assert.equal(emp1.hireDate, '2025-02-02')
const runFeb25 = makeRun(2025, 2, 'PAID')
const entryFeb25: PayrollEntry = {
  ...makeEntry(runFeb25, emp1, 4250000),
  prorationRate: 27 / 28,
  nonTaxableAllowance: 0,
}
const resFeb25: PayrollResult = {
  ...makeResult(runFeb25, emp1, 4098214, 0),
  nationalPension: 191250,
  healthInsurance: 150660,
  longTermCareInsurance: 19510,
  employmentInsurance: 38250,
}
const dsFebExact = buildRemunerationDataset({
  year: 2025,
  employees,
  runs: [runFeb25],
  resultsByRun: new Map([[runFeb25.id, [resFeb25]]]),
  entriesByRun: new Map([[runFeb25.id, [entryFeb25]]]),
  leaves: [],
  dailyRecords: [],
  companyInfo,
})
const e1Row = dsFebExact.rows[0]
assert.equal(e1Row.monthlyBreakdown[0].baseDiff, -151786)
assert.equal(e1Row.monthlyBreakdown[0].residualDiff, 0)
assert.equal(e1Row.monthlyBreakdown[0].verificationStatus, '차액 사유 확인')
assert(
  e1Row.monthlyBreakdown[0].verificationDetail.includes('2025-02-02 중도입사 일할계산 (27/28일)'),
  '2025-02-02 중도입사 일할계산 사유가 정확히 표기되어야 함',
)
assert.equal(evaluateRemunerationRow(e1Row).verificationStatus, '차액 사유 확인')
assert(
  e1Row.monthlyBreakdown[0].insuranceIssues.issues.some(
    (i) => i.code === 'MID_MONTH_ACQUISITION_EXEMPT' && i.severity === 'WARNING',
  ),
  '중도입사 취득월 건강·장기·연금 선공제 검토 이슈가 검출되어야 함',
)

// Unexplained diff MUST NEVER be force-fitted -> 상세 확인 요망
assert.equal(
  evaluateRemunerationRow(rowB).verificationStatus,
  '상세 확인 요망',
  '원인 항목이 없는 차액은 억지로 맞추지 않고 상세 확인 요망이어야 함',
)
assert.equal(
  evaluateRemunerationRow(merged.rows[0]).verificationStatus,
  '상세 확인 요망',
  '공단 업로드 금액이 당사 기신고 보수월액 누계와 다르면 상세 확인 요망이어야 함',
)

// 5. Contradiction-free LTC 30% reduction dummy data & 2025-2026 statutory rate table
const siProfiles = await service.socialInsuranceProfiles()
const allDeps = await service.dependents()
const ltcProfiles = siProfiles.filter((p) => p.longTermCareReduction)
assert(ltcProfiles.length >= 5, '장기요양 30% 감면 더미 대상자 5명(본인 2명 + 장애피부양자 3명)이 있어야 함')
assert.equal(
  siProfiles.filter((p) => p.basicLivelihoodReduction).length,
  0,
  '일반 상용직 고소득 더미에 기초생활수급 감면 모순 설정이 없어야 함',
)
const emp6 = employees.find((e) => e.employeeNumber === 'E00006')!
const emp6Profile = siProfiles.find((p) => p.employmentId === emp6.employmentId)!
assert.equal(emp6Profile.longTermCareReduction, true)
assert.equal(emp6Profile.longTermCareReductionBasis, 'SELF_RARE_DISEASE')
const emp6Eval = evaluateEmployeeInsuranceIssues({
  employee: emp6,
  employmentId: emp6.employmentId,
  employeeNumber: emp6.employeeNumber,
  employeeName: emp6.name,
  period: '2026-11',
  profile: emp6Profile,
  dependents: allDeps,
  leaves: [],
  result: {
    ...makeResult(makeRun(2026, 11, 'PAID'), emp6, 6833333, 0),
    healthInsurance: 245650,
    longTermCareInsurance: 32270,
  },
})
assert.equal(emp6Eval.hasLtcReduction, true)
assert.equal(emp6Eval.expectedAgencyNotice.longTermCare, Math.floor((32270 * 0.7) / 10) * 10)
assert(emp6Eval.issues[0].incomeDecileNote.includes('소득분위 무관'))

const emp97 = employees.find((e) => e.employeeNumber === 'E00097')!
const emp97Deps = allDeps.filter((d) => d.employmentId === emp97.employmentId && d.disabilityStatus)
assert(emp97Deps.length >= 1, 'E00097은 등록 장애인 피부양자가 있어야 함')
const emp97Profile = siProfiles.find((p) => p.employmentId === emp97.employmentId)!
assert.equal(emp97Profile.longTermCareReductionBasis, 'DEPENDENT_SEVERE_DISABILITY')

assert.equal(STATUTORY_BASIC_RATES_2025_2026.length, 5)
assert(INSURANCE_REDUCTION_RATE_RULES.length >= 10)
assert(LTC_REDUCTION_COMPARISON.some((r) => r.premiumReduction30.includes('소득분위와 무관')))

// 6. Public contract & SSR layout assertions
assert.equal(remunerationFields.length, 10)
const markup = renderToStaticMarkup(
  <RemunerationWorksheet service={service} employees={employees} onOpenReductionRates={() => {}} />,
)
assert(markup.includes('<select'), '연도 선택은 compact select 드롭다운이어야 함')
assert(markup.includes('aria-label="보수총액 신고연도"'))
assert(markup.includes('연간 급여 불러오기'))
assert(markup.includes('행 추가'))
assert(markup.includes('저장'))
assert(markup.includes('급여대장 실질 보수총액'))
assert(markup.includes('공단 신고서 기재 보수총액'))
assert(markup.includes('급여대장 vs 공단 차액'))
assert(markup.includes('공단 신고서 비교 업로드'))
assert(markup.includes('보수총액신고서 공식 원본 PDF'))
assert(markup.includes('차액 사유 확인'))
assert(markup.includes('상세 확인 요망'))
assert(markup.includes('감면·면제 요율표'))

const panelMarkup = renderToStaticMarkup(
  <InsuranceFilingPanel runs={[runFeb25]} service={service} employees={employees} />,
)
assert(panelMarkup.includes('감면·면제 요율표'), '4대보험 신고 메뉴에 감면·면제 요율표 탭이 있어야 함')
assert(panelMarkup.includes('공단 예상 고지 (감면 반영)'), '개인별 보험료에 공단 예상 고지 열이 있어야 함')
assert(panelMarkup.includes('보험 감면·고지 이슈'), '개인별 보험료에 감면·고지 이슈 열이 있어야 함')
assert(panelMarkup.includes('보수총액 연동'), '개인별 보험료에 보수총액 연동 열이 있어야 함')

const ratesMarkup = renderToStaticMarkup(
  <InsuranceReductionRatesPanel employees={employees} runs={[runFeb25]} service={service} />,
)
assert(ratesMarkup.includes('2025~2026 4대보험 감면·면제·경감 요율표'))
assert(ratesMarkup.includes('노인장기요양보험법 시행령 제5조'))
assert(ratesMarkup.includes('소득분위와 무관'))
assert(ratesMarkup.includes('본인부담금 40%/60% 감경'))
assert(ratesMarkup.includes('두루누리'))

const premiumMarkup = renderToStaticMarkup(
  <FilingPanel runs={[runFeb25]} service={service} employees={employees} insurance />,
)
assert(premiumMarkup.includes('장기요양 30% 감면 (소득분위 무관)'))
assert(premiumMarkup.includes('보수총액 연동'))

// 7. CurrencyInput comma formatting, parsing, and borderless inline cell UX
assert.equal(formatCurrencyInput(46750000), '46,750,000')
assert.equal(formatCurrencyInput('48849466'), '48,849,466')
assert.equal(formatCurrencyInput(null), '')
assert.equal(formatCurrencyInput(-50000, { allowNegative: true }), '-50,000')
assert.equal(parseCurrencyInput('46,750,000원'), 46750000)
assert.equal(parseCurrencyInput('', { nullable: true }), null)
assert.equal(parseCurrencyInput(''), 0)
assert.equal(parseCurrencyInput('-12,300', { allowNegative: true }), -12300)

const cellCurrencyHtml = renderToStaticMarkup(
  <CurrencyInput
    variant="cell"
    nullable
    aria-label="공단 산재 보수총액"
    value={46750000}
    onValueChange={() => {}}
  />,
)
assert(cellCurrencyHtml.includes('value="46,750,000"'), '금액 셀 입력칸에 천단위 쉼표가 표시되어야 함')
assert(cellCurrencyHtml.includes('currencyCellInput'), '테이블 금액 입력칸은 borderless cell 클래스를 사용해야 함')
assert(cellCurrencyHtml.includes('inputMode="numeric"'), '모바일 숫자 키패드 힌트(inputMode="numeric")가 있어야 함')
assert(!markup.includes('type="number"'), '보수총액신고서의 금액 입력칸에 type="number"가 남지 않아야 함')

// 8. Regression: deduction codes (T101~T107) in appliedItemAmounts must NEVER leak into additionalItems
const emp2 = employees.find((e) => e.employeeNumber === 'E00002')!
const runOct26 = makeRun(2026, 10, 'PAID')
const entryOct26: PayrollEntry = {
  ...makeEntry(runOct26, emp2, 4916667),
  taxableAllowance: 244000,
  nonTaxableAllowance: 0,
  memo: '가상 계절수당',
}
const resOct26: PayrollResult = {
  ...makeResult(runOct26, emp2, 5160667, 0),
  basePay: 4916667,
  nationalPension: 233510,
  healthInsurance: 176750,
  longTermCareInsurance: 23220,
  employmentInsurance: 44250,
  incomeTax: 280000,
  localIncomeTax: 28000,
  appliedItemAmounts: {
    P101: 4916667,
    P138: 244000,
    T101: 280000,
    T102: 28000,
    T103: 233510,
    T104: 176750,
    T105: 23220,
    T106: 44250,
  },
  nonTaxInsuranceBreakdown: [],
}
const dsOct26Regression = buildRemunerationDataset({
  year: 2026,
  employees,
  runs: [runOct26],
  resultsByRun: new Map([[runOct26.id, [resOct26]]]),
  entriesByRun: new Map([[runOct26.id, [entryOct26]]]),
  leaves: [],
  dailyRecords: [],
  companyInfo,
})
const e2Oct = dsOct26Regression.rows[0].monthlyBreakdown[0]
assert.equal(e2Oct.baseDiff, 244000)
assert.equal(e2Oct.additionalTaxablePay, 0, 'T* 공제 코드가 추가 과세수당에 합산되지 않아야 함')
assert.equal(e2Oct.residualDiff, 0, '과세수당 +244,000원이 정확히 소명되어 잔여 차액 0원이어야 함')
assert.equal(e2Oct.verificationStatus, '차액 사유 확인')
assert(
  !e2Oct.verificationDetail.includes('T103') && !e2Oct.verificationDetail.includes('T101'),
  '검증 문구에 공제 코드(T101/T103)가 노출되지 않아야 함',
)
assert(
  !e2Oct.diffComponents.some((c) => c.label.includes('T10')),
  '차액 사유 항목에 공제 코드(T10*)가 포함되지 않아야 함',
)

// 8b. Check real seeded 2026 payroll runs for E00002 (no T* leakage across seeded runs)
const allRuns = await repo.listPayrollRuns()
const seed2026Runs = allRuns.filter((r) => r.period.startsWith('2026-'))
const seedResultsByRun = new Map<string, PayrollResult[]>()
const seedEntriesByRun = new Map<string, PayrollEntry[]>()
for (const r of seed2026Runs) {
  seedResultsByRun.set(r.id, await repo.listPayrollResults(r.id))
  seedEntriesByRun.set(r.id, await repo.listPayrollEntries(r.id))
}
const seedDs26 = buildRemunerationDataset({
  year: 2026,
  employees,
  runs: seed2026Runs,
  resultsByRun: seedResultsByRun,
  entriesByRun: seedEntriesByRun,
  leaves: await repo.listLeaveCases(),
  dailyRecords: await repo.listDailyWorkRecords(),
  companyInfo,
})
const seedE2 = seedDs26.rows.find((r) => r.employeeNumber === 'E00002')
if (seedE2) {
  for (const m of seedE2.monthlyBreakdown) {
    assert(
      !m.verificationDetail.includes('T103') && !m.verificationDetail.includes('T101'),
      `시드 데이터 E00002 ${m.period}에 공제 코드 오혼입이 없어야 함: ${m.verificationDetail}`,
    )
  }
  const seedE2Oct = seedE2.monthlyBreakdown.find((m) => m.period === '2026-10')
  if (seedE2Oct) {
    assert.equal(
      seedE2Oct.verificationStatus,
      '차액 사유 확인',
      `시드 데이터 E00002 2026-10은 차액 사유 확인이어야 함 (실제: ${seedE2Oct.verificationStatus} / ${seedE2Oct.verificationDetail})`,
    )
    assert.equal(seedE2Oct.residualDiff, 0)
  }
}

// 9. Static assertions for detail modal wrapping & whitespace reallocation
const worksheetSrc = readFileSync(
  new URL('../src/modules/payroll/RemunerationWorksheet.tsx', import.meta.url),
  'utf8',
)
const remCssSrc = readFileSync(
  new URL('../src/modules/payroll/remuneration.css', import.meta.url),
  'utf8',
)
assert(worksheetSrc.includes('remDetailTable'), '월별 상세 모달 테이블은 remDetailTable 클래스를 사용해야 함')
assert(worksheetSrc.includes('isCompactIssue'), '이슈가 없는 경우 공단 고지·감면 이슈 열을 축소해야 함')
assert(worksheetSrc.includes('remVerifyCell'), '차액 사유 검증 열은 remVerifyCell 클래스를 사용해야 함')
assert(worksheetSrc.includes('remIssueCol'), '공단 고지·감면 이슈 열은 remIssueCol 클래스를 사용해야 함')
assert(!worksheetSrc.includes('remReasonCell'), '잘림을 유발하던 공용 remReasonCell을 제거해야 함')
assert(
  remCssSrc.includes('.dataTableViewport .remDetailTable td.remVerifyCell') &&
    remCssSrc.includes('white-space: normal;'),
  'remVerifyCell은 dataTableViewport nowrap을 덮어써 줄바꿈되어야 함',
)
assert(
  remCssSrc.includes('.dataTableViewport .remDetailTable.isCompactIssue td.remIssueCol'),
  '이슈 없는 경우 remIssueCol이 컴팩트하게 축소되는 CSS가 있어야 함',
)

console.log('✅ Remuneration reconciliation, diff verification, reduction rates, currency UX, T* filter & detail modal layout test passed')
