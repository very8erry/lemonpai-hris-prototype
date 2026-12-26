import type {
  AttendanceMonthlySummary,
  DailyWorkRecord,
  Dependent,
  EmployeeView,
  LeaveCase,
  LeaveKind,
  PayrollEntry,
  PayrollResult,
  PayrollRun,
  SocialInsuranceProfile,
} from '../../domain/types'
import type { CompanyInfo } from './companyInfo'
import {
  evaluateEmployeeInsuranceIssues,
  type EmployeeInsuranceIssueSummary,
} from './insuranceReductions'

export const remunerationFields = [
  '성명',
  '주민(외국인)등록번호',
  '① 보험료 부과구분',
  '산재보험 취득일(전입일)',
  '산재보험 전보일(전출일)',
  '② 산재보험 연간 보수총액(원)',
  '고용보험 취득일(전입일)',
  '고용보험 전보일(전출일)',
  '③ 종사지 코드(우편번호)',
  '④ 고용보험 연간 보수총액(원)',
] as const

export const summaryFields = [
  '⑤ 산재보험 일용근로자 보수총액',
  '⑥ 고용보험 일용근로자 보수총액(근로자)',
  '⑥ 고용보험 일용근로자 보수총액(예술인)',
  '⑥-1 실업급여 적용제외 일용근로자 보수총액',
  '⑦ 월 60시간 미만 단시간근로자 보수총액',
  '⑧ 산재 고용정보 미신고 외국인근로자 보수총액',
  '⑭ 자활·노조전임 산재보험 보수총액',
  '⑮ 자활·노조전임 고용보험 보수총액',
] as const

export type RemunerationFieldKey = (typeof remunerationFields)[number]
export type ReconciliationStatus = '일치' | '차액 발생' | '휴직 검토' | '공단값 미입력'
export type DiffVerificationStatus = '일치' | '차액 사유 확인' | '상세 확인 요망' | '공단값 미입력'
export type AgencySource = 'AUTO_BASE' | 'FILE' | 'MANUAL' | 'NONE'

export interface MonthlyDiffComponent {
  kind:
    | 'BASE_MISMATCH'
    | 'PRORATION'
    | 'LEAVE_BASE'
    | 'VARIABLE_PAY'
    | 'CLASSIFICATION'
    | 'UNPAID_DEDUCTION'
  label: string
  amount: number
  source: string
}

export interface MonthlyRemunerationItem {
  period: string
  runStatus: PayrollRun['status']
  payDate: string
  grossPay: number
  nonTaxable: number
  ledgerTaxable: number
  reportedBase: number
  baseDiff: number
  monthlyBasePay: number
  prorationRate: number
  bonus: number
  overtimePay: number
  taxableAllowance: number
  retroPay: number
  otherEarnings: number
  additionalTaxablePay: number
  unpaidDeduction: number
  nationalPension: number
  healthInsurance: number
  longTermCare: number
  employmentInsurance: number
  attendanceMemo: string
  entryMemo: string
  diffComponents: MonthlyDiffComponent[]
  explainedDiff: number
  residualDiff: number
  verificationStatus: Exclude<DiffVerificationStatus, '공단값 미입력'>
  verificationDetail: string
  insuranceIssues: EmployeeInsuranceIssueSummary
}

export interface RemunerationRow extends Record<RemunerationFieldKey, string | number | null> {
  id: string
  employmentId: string
  employeeNumber: string
  organizationName: string
  paidMonths: number
  hasLeave: boolean
  leaveNote: string
  ledgerGrossTotal: number
  ledgerNonTaxTotal: number
  ledgerTaxableTotal: number
  agencyIndustrialTotal: number | null
  agencyEmploymentTotal: number | null
  agencySource: AgencySource
  monthlyBreakdown: MonthlyRemunerationItem[]
  insuranceIssueCount: number
  insuranceIssueSummary: string
  hasLtcReduction: boolean
  ltcReductionBasisLabel: string
  annualExpectedNoticeDiff: number
}

export interface RemunerationDataset {
  year: number
  runMode: 'PAID' | 'FALLBACK' | 'NONE'
  usedRunCount: number
  paidRunCount: number
  totalYearRunCount: number
  usedRunIds: string[]
  usedPeriods: string[]
  rows: RemunerationRow[]
  summary: Record<string, number>
}

export interface EvaluatedRemunerationRow {
  filedIndustrial: number
  filedEmployment: number
  industrialDiff: number | null
  employmentDiff: number | null
  primaryDiff: number | null
  filingVsLedgerDiff: boolean
  status: ReconciliationStatus
  verificationStatus: DiffVerificationStatus
  verificationReason: string
  verifiedDiffMonths: number
  unexplainedDiffMonths: number
  agencyVsReportedDiff: number
  unexplainedDiffAmount: number
}

export interface RemunerationSummaryStats {
  totalCount: number
  matchedCount: number
  mismatchCount: number
  verifiedDiffCount: number
  needsDetailCheckCount: number
  leaveReviewCount: number
  missingAgencyCount: number
  insuranceIssueRowCount: number
  ledgerGrossSum: number
  ledgerNonTaxSum: number
  ledgerTaxableSum: number
  agencyIndustrialSum: number
  agencyEmploymentSum: number
  totalIndustrialDiff: number
  totalEmploymentDiff: number
  filedIndustrialSum: number
  filedEmploymentSum: number
  grandIndustrialTotal: number
  grandEmploymentTotal: number
}

const leaveKindLabels: Record<LeaveKind, string> = {
  PARENTAL: '육아휴직',
  MATERNITY: '출산휴가',
  FAMILY_CARE: '가족돌봄휴직',
  SICK: '병휴직',
  OCCUPATIONAL: '산재휴직',
  PERSONAL: '개인휴직',
  UNCLASSIFIED: '휴직',
}

const LEGACY_ITEM_CODES = new Set(['P101', 'P138', 'P120', 'P130', 'P132', 'P133', 'P139', 'P140'])

const EXTRA_ITEM_LABELS: Record<string, string> = {
  P121: '야간수당',
  P122: '휴일수당',
  P123: '추가근로수당',
  P104: '식대(과세분)',
  P105: '자가운전보조비(과세분)',
  P108: '직책수당',
  P109: '자격수당',
  P110: '직무수당',
  P111: '해외근무수당',
  P131: '성과상여',
  P134: '연차수당',
  P135: '보육수당(과세분)',
  P136: '출산지원금(과세분)',
  P137: '실비정산(과세분)',
  P141: '연구활동비(과세분)',
  P142: '보상휴가 정산액',
  P143: '기타 휴무 정산액',
}

function makeRowId(): string {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `rem-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

export function createBlankRemunerationRow(): RemunerationRow {
  return {
    id: makeRowId(),
    employmentId: '',
    employeeNumber: '',
    organizationName: '',
    paidMonths: 0,
    hasLeave: false,
    leaveNote: '',
    ledgerGrossTotal: 0,
    ledgerNonTaxTotal: 0,
    ledgerTaxableTotal: 0,
    agencyIndustrialTotal: null,
    agencyEmploymentTotal: null,
    agencySource: 'NONE',
    monthlyBreakdown: [],
    insuranceIssueCount: 0,
    insuranceIssueSummary: '',
    hasLtcReduction: false,
    ltcReductionBasisLabel: '',
    annualExpectedNoticeDiff: 0,
    '성명': '',
    '주민(외국인)등록번호': '',
    '① 보험료 부과구분': '',
    '산재보험 취득일(전입일)': '',
    '산재보험 전보일(전출일)': '',
    '② 산재보험 연간 보수총액(원)': '',
    '고용보험 취득일(전입일)': '',
    '고용보험 전보일(전출일)': '',
    '③ 종사지 코드(우편번호)': '',
    '④ 고용보험 연간 보수총액(원)': '',
  }
}

export function parseAmount(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined) return null
  if (typeof value === 'number') return Number.isFinite(value) && value >= 0 ? Math.round(value) : null
  const cleaned = String(value).replaceAll(',', '').replaceAll('원', '').replaceAll(' ', '').trim()
  if (!cleaned) return null
  const num = Number(cleaned)
  return Number.isFinite(num) && num >= 0 ? Math.round(num) : null
}

function extractPostalCode(address: string | undefined): string {
  if (!address) return ''
  const match = address.match(/\b(\d{5})\b/)
  return match ? match[1] : ''
}

export function availableRemunerationYears(runs: PayrollRun[], currentYear: number): number[] {
  const set = new Set<number>([currentYear, currentYear - 1, currentYear - 2])
  for (const r of runs) {
    const y = Number(r.period.slice(0, 4))
    if (Number.isInteger(y) && y >= 2000 && y <= 2100) set.add(y)
  }
  return [...set].sort((a, b) => b - a)
}

function buildAttendanceMemoText(summary: AttendanceMonthlySummary | undefined): string {
  if (!summary) return '기타메모 없음 (근태 특이사항 미기록)'
  const parts: string[] = []
  if (summary.issueNote?.trim()) parts.push(summary.issueNote.trim())
  if ((summary.absenceHours ?? 0) > 0) parts.push(`결근 ${summary.absenceHours}h`)
  if ((summary.unpaidHours ?? 0) > 0) parts.push(`무급 ${summary.unpaidHours}h`)
  if ((summary.sickUnpaidHours ?? 0) > 0) parts.push(`무급병가 ${summary.sickUnpaidHours}h`)
  if (
    summary.editReason?.trim() &&
    !summary.editReason.includes('더미 근태 보강') &&
    !parts.some((p) => p.includes(summary.editReason!.trim()))
  ) {
    parts.push(summary.editReason.trim())
  }
  return parts.length > 0 ? parts.join(' · ') : '기타메모 특이사항 없음'
}

function analyzeMonthlyDiff(input: {
  period: string
  entry?: PayrollEntry
  result: PayrollResult
  reportedBase: number
  ledgerTaxable: number
  baseDiff: number
  attendanceSummary?: AttendanceMonthlySummary
  leaves: LeaveCase[]
  employee?: EmployeeView
}): {
  monthlyBasePay: number
  prorationRate: number
  bonus: number
  overtimePay: number
  taxableAllowance: number
  retroPay: number
  otherEarnings: number
  additionalTaxablePay: number
  unpaidDeduction: number
  attendanceMemo: string
  entryMemo: string
  diffComponents: MonthlyDiffComponent[]
  explainedDiff: number
  residualDiff: number
  verificationStatus: Exclude<DiffVerificationStatus, '공단값 미입력'>
  verificationDetail: string
} {
  const {
    period,
    entry,
    result,
    reportedBase,
    baseDiff,
    attendanceSummary,
    leaves,
    employee,
  } = input
  const attendanceMemo = buildAttendanceMemoText(attendanceSummary)
  const entryMemo = entry?.memo?.trim() ?? ''
  const applied = result.appliedItemAmounts

  const bonus = Math.round(applied?.P130 ?? entry?.bonus ?? 0)
  const overtimePay = Math.round(applied?.P120 ?? entry?.overtimePay ?? 0)
  const taxableAllowance = Math.round(applied?.P138 ?? entry?.taxableAllowance ?? 0)
  const retroPay = Math.round(applied?.P132 ?? entry?.retroPay ?? 0)
  const otherEarnings = Math.round(applied?.P133 ?? entry?.otherEarnings ?? 0)
  const unpaidDeduction = Math.round(applied?.P140 ?? entry?.unpaidDeduction ?? 0)
  const monthlyBasePay = Math.round(entry?.monthlyBasePay ?? reportedBase)
  const prorationRate = entry ? Math.min(1, Math.max(0, entry.prorationRate)) : 1

  const additionalItems: Array<{ label: string; amount: number }> = []
  if (result.nonTaxInsuranceBreakdown && result.nonTaxInsuranceBreakdown.length > 0) {
    for (const row of result.nonTaxInsuranceBreakdown) {
      if (!row.code.startsWith('P') || LEGACY_ITEM_CODES.has(row.code)) continue
      const amt = Math.round(row.taxable ?? 0)
      if (amt > 0) {
        additionalItems.push({
          label: row.exempt > 0 ? `${row.name} 비과세 한도초과 과세분` : row.name,
          amount: amt,
        })
      }
    }
  } else if (applied) {
    for (const [code, rawAmt] of Object.entries(applied)) {
      if (!code.startsWith('P') || LEGACY_ITEM_CODES.has(code)) continue
      const amt = Math.round(rawAmt ?? 0)
      if (amt > 0) {
        additionalItems.push({
          label: EXTRA_ITEM_LABELS[code] ?? `추가 과세수당(${code})`,
          amount: amt,
        })
      }
    }
  }
  const additionalTaxablePay = additionalItems.reduce((s, x) => s + x.amount, 0)

  if (baseDiff === 0) {
    return {
      monthlyBasePay,
      prorationRate,
      bonus,
      overtimePay,
      taxableAllowance,
      retroPay,
      otherEarnings,
      additionalTaxablePay,
      unpaidDeduction,
      attendanceMemo,
      entryMemo,
      diffComponents: [],
      explainedDiff: 0,
      residualDiff: 0,
      verificationStatus: '일치',
      verificationDetail: '급여대장 과세보수와 공단 기신고 보수월액 일치',
    }
  }

  if (!entry) {
    return {
      monthlyBasePay,
      prorationRate,
      bonus,
      overtimePay,
      taxableAllowance,
      retroPay,
      otherEarnings,
      additionalTaxablePay,
      unpaidDeduction,
      attendanceMemo,
      entryMemo,
      diffComponents: [],
      explainedDiff: 0,
      residualDiff: baseDiff,
      verificationStatus: '상세 확인 요망',
      verificationDetail: `급여 입력원장 미확인으로 차액(${formatSignedWon(baseDiff)}) 검증 불가 · 급여명세 직접 대조 요망`,
    }
  }

  const diffComponents: MonthlyDiffComponent[] = []
  const y = Number(period.slice(0, 4))
  const m = Number(period.slice(5, 7))
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const monthStart = `${period}-01`
  const monthEnd = `${period}-${String(daysInMonth).padStart(2, '0')}`
  const overlappingLeaves = leaves.filter(
    (l) =>
      l.employmentId === entry.employmentId &&
      l.startDate <= monthEnd &&
      (!l.endDate || l.endDate >= monthStart),
  )

  // 1. 월 기준급여 vs 공단 기신고 보수월액 차이 (보수월액 변경 미신고/조정)
  const baseChangeDiff = monthlyBasePay - reportedBase
  if (baseChangeDiff !== 0) {
    const leaveWithBaseOverride = overlappingLeaves.find((l) => l.employmentBaseOverride !== null)
    diffComponents.push({
      kind: 'BASE_MISMATCH',
      label: leaveWithBaseOverride
        ? '휴직기간 공단 보수월액 조정'
        : `보수월액 변동 미반영 (월기준급여 ${monthlyBasePay.toLocaleString()}원 vs 공단신고 ${reportedBase.toLocaleString()}원)`,
      amount: baseChangeDiff,
      source: '기준급여·신고보수 대조',
    })
  }

  // 2. 중도 입사·퇴사 일할계산 차액
  const expectedProratedBase = Math.round(monthlyBasePay * prorationRate)
  const prorationDiff = expectedProratedBase - monthlyBasePay
  if (prorationDiff !== 0) {
    const hireDate = employee?.hireDate || entry.hireDateSnapshot || ''
    const termDate = employee?.terminationDate ?? entry.terminationDateSnapshot
    const isMidHire = hireDate.startsWith(period) && Number(hireDate.slice(8, 10)) > 1
    const isMidTerm = Boolean(termDate && termDate.startsWith(period) && Number(termDate.slice(8, 10)) < daysInMonth)
    let label = `일할계산 적용 (${(prorationRate * 100).toFixed(1)}%)`
    if (isMidHire && !isMidTerm) {
      const workedDays = daysInMonth - Number(hireDate.slice(8, 10)) + 1
      label = `${hireDate} 중도입사 일할계산 (${workedDays}/${daysInMonth}일)`
    } else if (isMidTerm && !isMidHire && termDate) {
      const workedDays = Number(termDate.slice(8, 10))
      label = `${termDate} 중도퇴사 일할계산 (${workedDays}/${daysInMonth}일)`
    } else if (isMidHire && isMidTerm && termDate) {
      const workedDays = Number(termDate.slice(8, 10)) - Number(hireDate.slice(8, 10)) + 1
      label = `월 중 입·퇴사 일할계산 (${workedDays}/${daysInMonth}일)`
    }
    diffComponents.push({
      kind: 'PRORATION',
      label,
      amount: prorationDiff,
      source: '입·퇴사 일할계산',
    })
  }

  // 3. 휴직·육아기 근로시간 단축 등 기본급 차감
  let leaveDeductionRate = 0
  if (overlappingLeaves.length > 0) {
    for (let d = 1; d <= daysInMonth; d += 1) {
      const date = `${period}-${String(d).padStart(2, '0')}`
      if (
        date < entry.hireDateSnapshot ||
        (entry.terminationDateSnapshot && date > entry.terminationDateSnapshot)
      ) {
        continue
      }
      const matched = overlappingLeaves.find(
        (l) => l.startDate <= date && (!l.endDate || l.endDate >= date),
      )
      if (matched) leaveDeductionRate += (1 - matched.companyPayRate) / daysInMonth
    }
  }
  const expectedBaseWithLeave = Math.round(monthlyBasePay * Math.max(0, prorationRate - leaveDeductionRate))
  const leaveBaseDiff = expectedBaseWithLeave - expectedProratedBase
  if (leaveBaseDiff !== 0) {
    const leaveDesc = overlappingLeaves
      .filter((l) => l.companyPayRate < 1)
      .map((l) => {
        if (l.kind === 'PARENTAL' && l.companyPayRate > 0) {
          return `육아기 근로시간 단축(기본급 ${Math.round(l.companyPayRate * 100)}%)`
        }
        return `${leaveKindLabels[l.kind] ?? '휴직'}(지급률 ${Math.round(l.companyPayRate * 100)}%)`
      })
      .join(', ')
    diffComponents.push({
      kind: 'LEAVE_BASE',
      label: leaveDesc || '휴직·단축근무 기본급 차감',
      amount: leaveBaseDiff,
      source: '휴직·기타메모 대조',
    })
  }

  // 4. 변동급 (상여·연장·과세수당·소급·기타·추가과세항목·정정)
  if (bonus !== 0) {
    diffComponents.push({ kind: 'VARIABLE_PAY', label: '정기상여', amount: bonus, source: '변동급' })
  }
  if (overtimePay !== 0) {
    diffComponents.push({ kind: 'VARIABLE_PAY', label: '연장수당', amount: overtimePay, source: '변동급' })
  }
  if (taxableAllowance !== 0) {
    diffComponents.push({ kind: 'VARIABLE_PAY', label: '과세수당', amount: taxableAllowance, source: '변동급' })
  }
  if (retroPay !== 0) {
    diffComponents.push({ kind: 'VARIABLE_PAY', label: '소급지급', amount: retroPay, source: '변동급' })
  }
  if (otherEarnings !== 0) {
    diffComponents.push({ kind: 'VARIABLE_PAY', label: '기타수당', amount: otherEarnings, source: '변동급' })
  }
  for (const extra of additionalItems) {
    diffComponents.push({
      kind: 'VARIABLE_PAY',
      label: extra.label,
      amount: extra.amount,
      source: '추가 과세항목',
    })
  }
  const classificationAdj = Math.round(entry.classificationAdjustment ?? 0)
  if (classificationAdj !== 0) {
    diffComponents.push({
      kind: 'CLASSIFICATION',
      label: '과세·비과세 정정',
      amount: classificationAdj,
      source: '과세 정정',
    })
  }

  // 5. 무급공제 (결근·무급휴무)
  if (unpaidDeduction > 0) {
    diffComponents.push({
      kind: 'UNPAID_DEDUCTION',
      label: '무급결근·휴무 차감',
      amount: -unpaidDeduction,
      source: '근태·기타메모 공제',
    })
  }

  const explainedDiff = diffComponents.reduce((sum, c) => sum + c.amount, 0)
  const residualDiff = baseDiff - explainedDiff

  // Strict verification: NEVER force-fit if residual exceeds 10원 rounding tolerance or no component exists
  const isVerified = diffComponents.length > 0 && Math.abs(residualDiff) <= 10
  const verificationStatus: Exclude<DiffVerificationStatus, '공단값 미입력'> = isVerified
    ? '차액 사유 확인'
    : '상세 확인 요망'

  const componentText = diffComponents
    .map((c) => `${c.label} ${formatSignedWon(c.amount)}`)
    .join(' + ')

  const verificationDetail = isVerified
    ? `${componentText}${residualDiff === 0 ? ' → 차액 정확 일치' : ` (원단위 차이 ${formatSignedWon(residualDiff)})`}`
    : diffComponents.length > 0
      ? `확인 항목(${componentText}) 반영 후 미확인 잔여 차액 ${formatSignedWon(residualDiff)} · 급여명세·기타메모·공단 보수월액 직접 대조 필요`
      : `기타메모·일할계산·변동급·휴직 차감·보수월액 변동 기준에서 차액(${formatSignedWon(baseDiff)}) 일치 원인을 찾지 못함 · 상세 확인 요망`

  return {
    monthlyBasePay,
    prorationRate,
    bonus,
    overtimePay,
    taxableAllowance,
    retroPay,
    otherEarnings,
    additionalTaxablePay,
    unpaidDeduction,
    attendanceMemo,
    entryMemo,
    diffComponents,
    explainedDiff,
    residualDiff,
    verificationStatus,
    verificationDetail,
  }
}

export function buildRemunerationDataset(input: {
  year: number
  employees: EmployeeView[]
  runs: PayrollRun[]
  resultsByRun: Map<string, PayrollResult[]>
  entriesByRun: Map<string, PayrollEntry[]>
  leaves: LeaveCase[]
  dailyRecords: DailyWorkRecord[]
  companyInfo: CompanyInfo
  attendanceMonthly?: AttendanceMonthlySummary[]
  socialInsuranceProfiles?: SocialInsuranceProfile[]
  dependents?: Dependent[]
}): RemunerationDataset {
  const {
    year,
    employees,
    runs,
    resultsByRun,
    entriesByRun,
    leaves,
    dailyRecords,
    companyInfo,
    attendanceMonthly = [],
    socialInsuranceProfiles = [],
    dependents = [],
  } = input
  const yearPrefix = `${year}-`
  const yearRuns = runs
    .filter((r) => r.period.startsWith(yearPrefix))
    .sort((a, b) => a.period.localeCompare(b.period))
  const paidRuns = yearRuns.filter((r) => r.status === 'PAID')
  const nonDraftRuns = yearRuns.filter((r) => r.status !== 'DRAFT')
  const selectedRuns = paidRuns.length > 0 ? paidRuns : nonDraftRuns.length > 0 ? nonDraftRuns : yearRuns
  const runMode: RemunerationDataset['runMode'] =
    paidRuns.length > 0 ? 'PAID' : selectedRuns.length > 0 ? 'FALLBACK' : 'NONE'

  const empMap = new Map(employees.map((e) => [e.employmentId, e]))
  const attMap = new Map(attendanceMonthly.map((a) => [`${a.employmentId}|${a.period}`, a]))
  const profileMap = new Map<string, SocialInsuranceProfile>()
  for (const p of socialInsuranceProfiles) {
    const prev = profileMap.get(p.employmentId)
    if (!prev || p.effectiveStartDate >= prev.effectiveStartDate) {
      profileMap.set(p.employmentId, p)
    }
  }

  type Agg = {
    employmentId: string
    nameSnapshot: string
    employeeNumberSnapshot: string
    orgSnapshot: string
    hireDateSnapshot: string
    terminationDateSnapshot: string | null
    paidMonths: number
    ledgerGrossTotal: number
    ledgerNonTaxTotal: number
    ledgerTaxableTotal: number
    reportedBaseSum: number
    monthlyBreakdown: MonthlyRemunerationItem[]
  }

  const aggs = new Map<string, Agg>()
  for (const run of selectedRuns) {
    const results = resultsByRun.get(run.id) ?? []
    const entries = entriesByRun.get(run.id) ?? []
    const entryMap = new Map(entries.map((e) => [e.employmentId, e]))

    for (const res of results) {
      const entry = entryMap.get(res.employmentId)
      const emp = empMap.get(res.employmentId)
      const prev = aggs.get(res.employmentId) ?? {
        employmentId: res.employmentId,
        nameSnapshot: entry?.employeeNameSnapshot ?? '',
        employeeNumberSnapshot: entry?.employeeNumberSnapshot ?? '',
        orgSnapshot: entry?.organizationNameSnapshot ?? '',
        hireDateSnapshot: entry?.hireDateSnapshot ?? '',
        terminationDateSnapshot: entry?.terminationDateSnapshot ?? null,
        paidMonths: 0,
        ledgerGrossTotal: 0,
        ledgerNonTaxTotal: 0,
        ledgerTaxableTotal: 0,
        reportedBaseSum: 0,
        monthlyBreakdown: [],
      }
      const grossPay = Math.round(res.grossPay)
      const nonTaxable = Math.round(res.nonTaxableEarnings)
      const ledgerTaxable = Math.max(0, grossPay - nonTaxable)
      const monthlyReported = Math.round(
        entry?.employmentInsuranceBaseMonthly || entry?.healthBaseMonthly || entry?.monthlyBasePay || 0,
      )
      const baseDiff = ledgerTaxable - monthlyReported
      const attendanceSummary = attMap.get(`${res.employmentId}|${run.period}`)

      const analyzed = analyzeMonthlyDiff({
        period: run.period,
        entry,
        result: res,
        reportedBase: monthlyReported,
        ledgerTaxable,
        baseDiff,
        attendanceSummary,
        leaves,
        employee: emp,
      })

      const insuranceIssues = evaluateEmployeeInsuranceIssues({
        employee: emp,
        employmentId: res.employmentId,
        employeeNumber: emp?.employeeNumber ?? entry?.employeeNumberSnapshot ?? '',
        employeeName: emp?.name ?? entry?.employeeNameSnapshot ?? '',
        period: run.period,
        profile: profileMap.get(res.employmentId),
        dependents,
        leaves,
        entry,
        result: res,
      })

      prev.paidMonths += 1
      prev.ledgerGrossTotal += grossPay
      prev.ledgerNonTaxTotal += nonTaxable
      prev.ledgerTaxableTotal += ledgerTaxable
      prev.reportedBaseSum += monthlyReported
      prev.monthlyBreakdown.push({
        period: run.period,
        runStatus: run.status,
        payDate: run.payDate,
        grossPay,
        nonTaxable,
        ledgerTaxable,
        reportedBase: monthlyReported,
        baseDiff,
        monthlyBasePay: analyzed.monthlyBasePay,
        prorationRate: analyzed.prorationRate,
        bonus: analyzed.bonus,
        overtimePay: analyzed.overtimePay,
        taxableAllowance: analyzed.taxableAllowance,
        retroPay: analyzed.retroPay,
        otherEarnings: analyzed.otherEarnings,
        additionalTaxablePay: analyzed.additionalTaxablePay,
        unpaidDeduction: analyzed.unpaidDeduction,
        nationalPension: Math.round(res.nationalPension ?? 0),
        healthInsurance: Math.round(res.healthInsurance ?? 0),
        longTermCare: Math.round(res.longTermCareInsurance ?? 0),
        employmentInsurance: Math.round(res.employmentInsurance ?? 0),
        attendanceMemo: analyzed.attendanceMemo,
        entryMemo: analyzed.entryMemo,
        diffComponents: analyzed.diffComponents,
        explainedDiff: analyzed.explainedDiff,
        residualDiff: analyzed.residualDiff,
        verificationStatus: analyzed.verificationStatus,
        verificationDetail: analyzed.verificationDetail,
        insuranceIssues,
      })
      if (!prev.nameSnapshot && entry?.employeeNameSnapshot) prev.nameSnapshot = entry.employeeNameSnapshot
      if (!prev.employeeNumberSnapshot && entry?.employeeNumberSnapshot) {
        prev.employeeNumberSnapshot = entry.employeeNumberSnapshot
      }
      if (!prev.orgSnapshot && entry?.organizationNameSnapshot) prev.orgSnapshot = entry.organizationNameSnapshot
      if (!prev.hireDateSnapshot && entry?.hireDateSnapshot) prev.hireDateSnapshot = entry.hireDateSnapshot
      if (!prev.terminationDateSnapshot && entry?.terminationDateSnapshot) {
        prev.terminationDateSnapshot = entry.terminationDateSnapshot
      }
      aggs.set(res.employmentId, prev)
    }
  }

  const postalCode = extractPostalCode(companyInfo.address)
  const impositionCode = companyInfo.impositionCode ?? ''
  const yearStart = `${year}-01-01`
  const yearEnd = `${year}-12-31`

  const rows: RemunerationRow[] = [...aggs.values()]
    .map((agg) => {
      const emp = empMap.get(agg.employmentId)
      const matchingLeaves = leaves.filter(
        (l) =>
          l.employmentId === agg.employmentId &&
          l.startDate <= yearEnd &&
          (!l.endDate || l.endDate >= yearStart),
      )
      const hasLeave = matchingLeaves.length > 0
      const leaveNote = matchingLeaves
        .map((l) => `${leaveKindLabels[l.kind] ?? '휴직'} ${l.startDate}~${l.endDate ?? '진행중'}`)
        .join(', ')
      const hireDate = emp?.hireDate ?? agg.hireDateSnapshot ?? ''
      const rawTerm = emp?.terminationDate ?? agg.terminationDateSnapshot
      const termDate = rawTerm && rawTerm.startsWith(yearPrefix) ? rawTerm : ''
      const reportedSum = agg.reportedBaseSum > 0 ? agg.reportedBaseSum : null

      const uniqueBadges = new Set<string>()
      let annualExpectedNoticeDiff = 0
      let hasLtcReduction = false
      let ltcReductionBasisLabel = ''
      for (const m of agg.monthlyBreakdown) {
        annualExpectedNoticeDiff += m.insuranceIssues.noticeDiffTotal
        if (m.insuranceIssues.hasLtcReduction) {
          hasLtcReduction = true
          ltcReductionBasisLabel = m.insuranceIssues.ltcReductionBasisLabel
        }
        for (const iss of m.insuranceIssues.issues) {
          uniqueBadges.add(iss.shortBadge)
        }
      }

      return {
        id: `rem-${year}-${agg.employmentId}`,
        employmentId: agg.employmentId,
        employeeNumber: emp?.employeeNumber ?? agg.employeeNumberSnapshot ?? '',
        organizationName: emp?.organizationName ?? agg.orgSnapshot ?? '',
        paidMonths: agg.paidMonths,
        hasLeave,
        leaveNote,
        ledgerGrossTotal: agg.ledgerGrossTotal,
        ledgerNonTaxTotal: agg.ledgerNonTaxTotal,
        ledgerTaxableTotal: agg.ledgerTaxableTotal,
        agencyIndustrialTotal: reportedSum,
        agencyEmploymentTotal: reportedSum,
        agencySource: reportedSum !== null ? 'AUTO_BASE' : 'NONE',
        monthlyBreakdown: agg.monthlyBreakdown,
        insuranceIssueCount: uniqueBadges.size,
        insuranceIssueSummary: [...uniqueBadges].join(' · '),
        hasLtcReduction,
        ltcReductionBasisLabel,
        annualExpectedNoticeDiff,
        '성명': emp?.name ?? agg.nameSnapshot ?? '',
        '주민(외국인)등록번호': emp?.syntheticIdentifier ?? '',
        '① 보험료 부과구분': impositionCode,
        '산재보험 취득일(전입일)': hireDate,
        '산재보험 전보일(전출일)': termDate,
        '② 산재보험 연간 보수총액(원)': agg.ledgerTaxableTotal,
        '고용보험 취득일(전입일)': hireDate,
        '고용보험 전보일(전출일)': termDate,
        '③ 종사지 코드(우편번호)': postalCode,
        '④ 고용보험 연간 보수총액(원)': agg.ledgerTaxableTotal,
      } satisfies RemunerationRow
    })
    .sort((a, b) => {
      const byNum = a.employeeNumber.localeCompare(b.employeeNumber, 'ko')
      return byNum !== 0 ? byNum : String(a['성명'] ?? '').localeCompare(String(b['성명'] ?? ''), 'ko')
    })

  const dailySum = dailyRecords
    .filter((r) => r.workDate.startsWith(yearPrefix))
    .reduce((sum, r) => sum + Math.round(r.grossPay), 0)

  const summary: Record<string, number> = Object.fromEntries(summaryFields.map((k) => [k, 0]))
  summary[summaryFields[0]] = dailySum
  summary[summaryFields[1]] = dailySum

  return {
    year,
    runMode,
    usedRunCount: selectedRuns.length,
    paidRunCount: paidRuns.length,
    totalYearRunCount: yearRuns.length,
    usedRunIds: selectedRuns.map((r) => r.id),
    usedPeriods: selectedRuns.map((r) => r.period),
    rows,
    summary,
  }
}

export function evaluateRemunerationRow(row: RemunerationRow): EvaluatedRemunerationRow {
  const filedIndustrial = parseAmount(row['② 산재보험 연간 보수총액(원)']) ?? 0
  const filedEmployment = parseAmount(row['④ 고용보험 연간 보수총액(원)']) ?? 0
  const industrialDiff =
    row.agencyIndustrialTotal === null ? null : row.ledgerTaxableTotal - row.agencyIndustrialTotal
  const employmentDiff =
    row.agencyEmploymentTotal === null ? null : row.ledgerTaxableTotal - row.agencyEmploymentTotal
  const primaryDiff = employmentDiff ?? industrialDiff
  const filingVsLedgerDiff =
    filedIndustrial !== row.ledgerTaxableTotal || filedEmployment !== row.ledgerTaxableTotal

  let status: ReconciliationStatus
  if (row.agencyIndustrialTotal === null && row.agencyEmploymentTotal === null) {
    status = '공단값 미입력'
  } else if (
    (industrialDiff !== null && industrialDiff !== 0) ||
    (employmentDiff !== null && employmentDiff !== 0)
  ) {
    status = '차액 발생'
  } else if (row.hasLeave) {
    status = '휴직 검토'
  } else {
    status = '일치'
  }

  const reportedMonthlySum = row.monthlyBreakdown.reduce((s, m) => s + m.reportedBase, 0)
  const verifiedDiffMonths = row.monthlyBreakdown.filter(
    (m) => m.verificationStatus === '차액 사유 확인',
  ).length
  const unexplainedDiffMonths = row.monthlyBreakdown.filter(
    (m) => m.verificationStatus === '상세 확인 요망',
  ).length
  const agencyBaseForCompare = row.agencyEmploymentTotal ?? row.agencyIndustrialTotal
  const agencyVsReportedDiff =
    agencyBaseForCompare === null ? 0 : agencyBaseForCompare - reportedMonthlySum
  const monthlyResidualSum = row.monthlyBreakdown.reduce((s, m) => s + m.residualDiff, 0)
  const unexplainedDiffAmount =
    agencyBaseForCompare === null
      ? 0
      : monthlyResidualSum - agencyVsReportedDiff

  let verificationStatus: DiffVerificationStatus
  let verificationReason: string

  if (status === '공단값 미입력') {
    verificationStatus = '공단값 미입력'
    verificationReason = '공단 보수총액 미입력'
  } else if (
    (industrialDiff === 0 || industrialDiff === null) &&
    (employmentDiff === 0 || employmentDiff === null) &&
    unexplainedDiffMonths === 0 &&
    Math.abs(agencyVsReportedDiff) <= 10
  ) {
    verificationStatus = '일치'
    verificationReason =
      verifiedDiffMonths > 0
        ? `연간 합계 일치 (월별 상계 변동 ${verifiedDiffMonths}개월 검증 완료)`
        : '급여대장 과세보수와 공단 기신고 보수총액 일치'
  } else if (row.monthlyBreakdown.length === 0) {
    verificationStatus = '상세 확인 요망'
    verificationReason = '연동된 월별 급여 실행 내역 없음 · 급여대장 및 공단 파일 직접 대조 요망'
  } else if (Math.abs(agencyVsReportedDiff) > 10) {
    verificationStatus = '상세 확인 요망'
    verificationReason = `공단 기재액과 당사 기신고 보수월액 누계 차이 ${formatSignedWon(agencyVsReportedDiff)} · 공단 취득·변경신고 이력 직접 확인 요망`
  } else if (unexplainedDiffMonths > 0) {
    verificationStatus = '상세 확인 요망'
    verificationReason = `미확인 차액 ${unexplainedDiffMonths}개월 (잔여 ${formatSignedWon(monthlyResidualSum)}) · 기타메모·급여명세 상세 확인 요망`
  } else if (verifiedDiffMonths > 0) {
    verificationStatus = '차액 사유 확인'
    const topCauses = row.monthlyBreakdown
      .filter((m) => m.verificationStatus === '차액 사유 확인')
      .flatMap((m) => m.diffComponents)
      .slice(0, 3)
      .map((c) => `${c.label} ${formatSignedWon(c.amount)}`)
    verificationReason = `${verifiedDiffMonths}개월 차액 사유 검증 완료 (${topCauses.join(', ')})`
  } else {
    verificationStatus = '상세 확인 요망'
    verificationReason = `산재·고용 공단 기재액 상호 불일치 또는 미확인 차액 · 상세 확인 요망`
  }

  return {
    filedIndustrial,
    filedEmployment,
    industrialDiff,
    employmentDiff,
    primaryDiff,
    filingVsLedgerDiff,
    status,
    verificationStatus,
    verificationReason,
    verifiedDiffMonths,
    unexplainedDiffMonths,
    agencyVsReportedDiff,
    unexplainedDiffAmount,
  }
}

export function summarizeRemuneration(
  rows: RemunerationRow[],
  summary: Record<string, number>,
): RemunerationSummaryStats {
  let matchedCount = 0
  let mismatchCount = 0
  let verifiedDiffCount = 0
  let needsDetailCheckCount = 0
  let leaveReviewCount = 0
  let missingAgencyCount = 0
  let insuranceIssueRowCount = 0
  let ledgerGrossSum = 0
  let ledgerNonTaxSum = 0
  let ledgerTaxableSum = 0
  let agencyIndustrialSum = 0
  let agencyEmploymentSum = 0
  let totalIndustrialDiff = 0
  let totalEmploymentDiff = 0
  let filedIndustrialSum = 0
  let filedEmploymentSum = 0

  for (const row of rows) {
    const ev = evaluateRemunerationRow(row)
    if (ev.status === '일치') matchedCount += 1
    else if (ev.status === '차액 발생') mismatchCount += 1
    else if (ev.status === '휴직 검토') leaveReviewCount += 1
    else missingAgencyCount += 1

    if (ev.verificationStatus === '차액 사유 확인') verifiedDiffCount += 1
    else if (ev.verificationStatus === '상세 확인 요망') needsDetailCheckCount += 1

    if (row.insuranceIssueCount > 0) insuranceIssueRowCount += 1

    ledgerGrossSum += row.ledgerGrossTotal
    ledgerNonTaxSum += row.ledgerNonTaxTotal
    ledgerTaxableSum += row.ledgerTaxableTotal
    if (row.agencyIndustrialTotal !== null) {
      agencyIndustrialSum += row.agencyIndustrialTotal
      totalIndustrialDiff += ev.industrialDiff ?? 0
    }
    if (row.agencyEmploymentTotal !== null) {
      agencyEmploymentSum += row.agencyEmploymentTotal
      totalEmploymentDiff += ev.employmentDiff ?? 0
    }
    filedIndustrialSum += ev.filedIndustrial
    filedEmploymentSum += ev.filedEmployment
  }

  const grandIndustrialTotal =
    filedIndustrialSum + [0, 4, 5, 6].reduce((n, i) => n + (summary[summaryFields[i]] ?? 0), 0)
  const grandEmploymentTotal =
    filedEmploymentSum + [1, 2, 7].reduce((n, i) => n + (summary[summaryFields[i]] ?? 0), 0)

  return {
    totalCount: rows.length,
    matchedCount,
    mismatchCount,
    verifiedDiffCount,
    needsDetailCheckCount,
    leaveReviewCount,
    missingAgencyCount,
    insuranceIssueRowCount,
    ledgerGrossSum,
    ledgerNonTaxSum,
    ledgerTaxableSum,
    agencyIndustrialSum,
    agencyEmploymentSum,
    totalIndustrialDiff,
    totalEmploymentDiff,
    filedIndustrialSum,
    filedEmploymentSum,
    grandIndustrialTotal,
    grandEmploymentTotal,
  }
}

function pickValue(record: Record<string, unknown>, keys: string[]): unknown {
  for (const key of keys) {
    if (key in record && record[key] !== undefined && record[key] !== null && String(record[key]).trim() !== '') {
      return record[key]
    }
  }
  const normalized = new Map(
    Object.entries(record).map(([k, v]) => [k.replaceAll(' ', '').trim(), v]),
  )
  for (const key of keys) {
    const val = normalized.get(key.replaceAll(' ', '').trim())
    if (val !== undefined && val !== null && String(val).trim() !== '') return val
  }
  return undefined
}

const idKeys = ['주민(외국인)등록번호', '주민등록번호', '등록번호']
const empNoKeys = ['사번', '직원번호', 'employeeNumber']
const nameKeys = ['성명', '이름', '근로자명', 'name']
const indKeys = [
  '공단 산재 보수총액',
  '공단 기재 산재 보수총액',
  '② 산재보험 연간 보수총액(원)',
  '산재 보수총액',
  '산재보수총액',
  '공단 보수총액',
  '보수총액',
]
const empKeys = [
  '공단 고용 보수총액',
  '공단 기재 고용 보수총액',
  '④ 고용보험 연간 보수총액(원)',
  '고용 보수총액',
  '고용보수총액',
  '공단 보수총액',
  '보수총액',
]

export function mergeAgencyRemunerationImport(
  existingRows: RemunerationRow[],
  imported: Record<string, unknown>[],
): { rows: RemunerationRow[]; matched: number; added: number } {
  if (!imported.length) {
    throw new Error('업로드한 파일에 보수총액 데이터가 없습니다.')
  }
  const sampleKeys = Object.keys(imported[0] ?? {}).map((k) => k.replaceAll(' ', '').trim())
  const hasIdentity = [...idKeys, ...empNoKeys, ...nameKeys].some((k) =>
    sampleKeys.includes(k.replaceAll(' ', '').trim()),
  )
  const hasAmount = [...indKeys, ...empKeys].some((k) =>
    sampleKeys.includes(k.replaceAll(' ', '').trim()),
  )
  if (!hasIdentity || !hasAmount) {
    throw new Error(
      '공단 비교 파일에는 성명(또는 사번·주민번호)과 산재/고용 보수총액 열이 포함되어야 합니다.',
    )
  }

  const next = existingRows.map((r) => ({ ...r }))
  let matched = 0
  let added = 0

  for (const raw of imported) {
    const idVal = String(pickValue(raw, idKeys) ?? '').trim()
    const empNoVal = String(pickValue(raw, empNoKeys) ?? '').trim()
    const nameVal = String(pickValue(raw, nameKeys) ?? '').trim()
    if (!idVal && !empNoVal && !nameVal) continue

    const agencyInd = parseAmount(pickValue(raw, indKeys) as string | number | undefined)
    const agencyEmp = parseAmount(pickValue(raw, empKeys) as string | number | undefined)

    const idx = next.findIndex((r) => {
      if (idVal && String(r['주민(외국인)등록번호'] ?? '').trim() === idVal) return true
      if (empNoVal && r.employeeNumber.trim() === empNoVal) return true
      if (nameVal && String(r['성명'] ?? '').trim() === nameVal) return true
      return false
    })

    if (idx >= 0) {
      matched += 1
      next[idx] = {
        ...next[idx],
        agencyIndustrialTotal: agencyInd ?? next[idx].agencyIndustrialTotal,
        agencyEmploymentTotal: agencyEmp ?? next[idx].agencyEmploymentTotal,
        agencySource: 'FILE',
      }
    } else {
      added += 1
      const blank = createBlankRemunerationRow()
      next.push({
        ...blank,
        employeeNumber: empNoVal,
        '성명': nameVal,
        '주민(외국인)등록번호': idVal,
        '② 산재보험 연간 보수총액(원)': agencyInd ?? '',
        '④ 고용보험 연간 보수총액(원)': agencyEmp ?? '',
        agencyIndustrialTotal: agencyInd,
        agencyEmploymentTotal: agencyEmp,
        agencySource: 'FILE',
      })
    }
  }

  if (matched === 0 && added === 0) {
    throw new Error('유효한 근로자 행을 찾지 못했습니다.')
  }

  return { rows: next, matched, added }
}

export function formatSignedWon(value: number | null): string {
  if (value === null) return '-'
  if (value === 0) return '0원'
  return `${value > 0 ? '+' : ''}${value.toLocaleString()}원`
}

export function summarizeMonthlyDiffCauses(items: MonthlyRemunerationItem[]) {
  const diffMonths = items.filter((m) => m.baseDiff !== 0)
  const verifiedMonths = diffMonths.filter((m) => m.verificationStatus === '차액 사유 확인')
  const unexplainedMonths = diffMonths.filter((m) => m.verificationStatus === '상세 확인 요망')
  const totalBonus = diffMonths.reduce((s, m) => s + m.bonus, 0)
  const totalOvertime = diffMonths.reduce((s, m) => s + m.overtimePay, 0)
  const totalAllowance = diffMonths.reduce((s, m) => s + m.taxableAllowance, 0)
  const totalProrationDiff = diffMonths.reduce(
    (s, m) => s + m.diffComponents.filter((c) => c.kind === 'PRORATION').reduce((a, b) => a + b.amount, 0),
    0,
  )
  const totalLeaveDiff = diffMonths.reduce(
    (s, m) => s + m.diffComponents.filter((c) => c.kind === 'LEAVE_BASE').reduce((a, b) => a + b.amount, 0),
    0,
  )
  const totalBaseMismatch = diffMonths.reduce(
    (s, m) =>
      s + m.diffComponents.filter((c) => c.kind === 'BASE_MISMATCH').reduce((a, b) => a + b.amount, 0),
    0,
  )
  const totalResidual = diffMonths.reduce((s, m) => s + m.residualDiff, 0)

  const parts: string[] = []
  if (totalProrationDiff !== 0) parts.push(`중도입·퇴사 일할계산 ${formatSignedWon(totalProrationDiff)}`)
  if (totalLeaveDiff !== 0) parts.push(`휴직·단축근무 차감 ${formatSignedWon(totalLeaveDiff)}`)
  if (totalBaseMismatch !== 0) parts.push(`보수월액 변동 미반영 ${formatSignedWon(totalBaseMismatch)}`)
  if (totalBonus > 0) parts.push(`상여금 ${totalBonus.toLocaleString()}원`)
  if (totalOvertime > 0) parts.push(`연장·야간·휴일수당 ${totalOvertime.toLocaleString()}원`)
  if (totalAllowance > 0) parts.push(`과세수당 ${totalAllowance.toLocaleString()}원`)

  let causeText: string
  if (diffMonths.length === 0) {
    causeText = '모든 지급월이 공단 기신고 보수월액과 일치합니다.'
  } else if (unexplainedMonths.length === 0) {
    causeText = `차액 사유 확인 (${verifiedMonths.length}개월 정확 검증) · ${parts.join(', ')}`
  } else {
    causeText = `상세 확인 요망 (${unexplainedMonths.length}개월 미확인 잔여 ${formatSignedWon(totalResidual)}${
      parts.length > 0 ? ` · 확인 항목: ${parts.join(', ')}` : ''
    })`
  }

  return {
    diffMonths,
    verifiedMonths,
    unexplainedMonths,
    totalBonus,
    totalOvertime,
    totalAllowance,
    totalProrationDiff,
    totalLeaveDiff,
    totalBaseMismatch,
    totalResidual,
    causeText,
  }
}
