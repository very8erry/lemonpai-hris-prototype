import React from 'react'
import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import { renderToStaticMarkup } from 'react-dom/server'
import { IndexedDbHrRepository } from '../src/infrastructure/db/indexedDb'
import { PayrollService } from '../src/modules/payroll/payrollService'
import { RemunerationWorksheet, remunerationFields } from '../src/modules/payroll/RemunerationWorksheet'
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

// 4. Public contract & SSR layout assertions
assert.equal(remunerationFields.length, 10)
const markup = renderToStaticMarkup(<RemunerationWorksheet service={service} employees={employees} />)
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

console.log('✅ Remuneration reconciliation & UI test passed')
