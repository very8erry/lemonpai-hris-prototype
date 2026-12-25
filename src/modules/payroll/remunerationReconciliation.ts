import type {
  DailyWorkRecord,
  EmployeeView,
  LeaveCase,
  LeaveKind,
  PayrollEntry,
  PayrollResult,
  PayrollRun,
} from '../../domain/types'
import type { CompanyInfo } from './companyInfo'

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
export type AgencySource = 'AUTO_BASE' | 'FILE' | 'MANUAL' | 'NONE'

export interface MonthlyRemunerationItem {
  period: string
  runStatus: PayrollRun['status']
  payDate: string
  grossPay: number
  nonTaxable: number
  ledgerTaxable: number
  reportedBase: number
  baseDiff: number
  bonus: number
  overtimePay: number
  taxableAllowance: number
  nationalPension: number
  healthInsurance: number
  longTermCare: number
  employmentInsurance: number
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
}

export interface RemunerationSummaryStats {
  totalCount: number
  matchedCount: number
  mismatchCount: number
  leaveReviewCount: number
  missingAgencyCount: number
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

export function buildRemunerationDataset(input: {
  year: number
  employees: EmployeeView[]
  runs: PayrollRun[]
  resultsByRun: Map<string, PayrollResult[]>
  entriesByRun: Map<string, PayrollEntry[]>
  leaves: LeaveCase[]
  dailyRecords: DailyWorkRecord[]
  companyInfo: CompanyInfo
}): RemunerationDataset {
  const { year, employees, runs, resultsByRun, entriesByRun, leaves, dailyRecords, companyInfo } = input
  const yearPrefix = `${year}-`
  const yearRuns = runs
    .filter((r) => r.period.startsWith(yearPrefix))
    .sort((a, b) => a.period.localeCompare(b.period))
  const paidRuns = yearRuns.filter((r) => r.status === 'PAID')
  const nonDraftRuns = yearRuns.filter((r) => r.status !== 'DRAFT')
  const selectedRuns = paidRuns.length > 0 ? paidRuns : nonDraftRuns.length > 0 ? nonDraftRuns : yearRuns
  const runMode: RemunerationDataset['runMode'] =
    paidRuns.length > 0 ? 'PAID' : selectedRuns.length > 0 ? 'FALLBACK' : 'NONE'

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
        baseDiff: ledgerTaxable - monthlyReported,
        bonus: Math.round(entry?.bonus ?? 0),
        overtimePay: Math.round(entry?.overtimePay ?? 0),
        taxableAllowance: Math.round(entry?.taxableAllowance ?? 0),
        nationalPension: Math.round(res.nationalPension ?? 0),
        healthInsurance: Math.round(res.healthInsurance ?? 0),
        longTermCare: Math.round(res.longTermCareInsurance ?? 0),
        employmentInsurance: Math.round(res.employmentInsurance ?? 0),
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

  const empMap = new Map(employees.map((e) => [e.employmentId, e]))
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

  return {
    filedIndustrial,
    filedEmployment,
    industrialDiff,
    employmentDiff,
    primaryDiff,
    filingVsLedgerDiff,
    status,
  }
}

export function summarizeRemuneration(
  rows: RemunerationRow[],
  summary: Record<string, number>,
): RemunerationSummaryStats {
  let matchedCount = 0
  let mismatchCount = 0
  let leaveReviewCount = 0
  let missingAgencyCount = 0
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
    leaveReviewCount,
    missingAgencyCount,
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
  const totalBonus = diffMonths.reduce((s, m) => s + m.bonus, 0)
  const totalOvertime = diffMonths.reduce((s, m) => s + m.overtimePay, 0)
  const totalAllowance = diffMonths.reduce((s, m) => s + m.taxableAllowance, 0)
  const parts: string[] = []
  if (totalBonus > 0) parts.push(`상여금 ${totalBonus.toLocaleString()}원`)
  if (totalOvertime > 0) parts.push(`연장·야간·휴일수당 ${totalOvertime.toLocaleString()}원`)
  if (totalAllowance > 0) parts.push(`과세수당 ${totalAllowance.toLocaleString()}원`)
  const causeText =
    diffMonths.length === 0
      ? '모든 지급월이 공단 기신고 보수월액과 일치합니다.'
      : parts.length > 0
        ? `차액 발생 ${diffMonths.length}개월 · 주요 변동 요인: ${parts.join(', ')}`
        : `차액 발생 ${diffMonths.length}개월 (일할계산·보수월액 변경 또는 소급분 확인 필요)`
  return {
    diffMonths,
    totalBonus,
    totalOvertime,
    totalAllowance,
    causeText,
  }
}
