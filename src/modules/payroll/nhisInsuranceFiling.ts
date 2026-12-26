import type {
  Dependent,
  EmployeeView,
  PayrollEntry,
  PayrollResult,
  PayrollRun,
} from '../../domain/types'
import type { FilingDraft } from '../operations/operations'
import type { CompanyInfo } from './companyInfo'
import type { PayrollService } from './payrollService'
import { ediFields, emptyEdi, type EdiKind, type EdiRow } from './ediFiling'
import { nextCalendarDay } from './filingWorksheet'
import type { NhisFormId } from './nhisWebForms'

export const PAGE_ROW_CAPACITY: Partial<Record<NhisFormId, number>> = {
  ACQUISITION: 4,
  LOSS: 4,
  ACQUISITION_WITH_DEP: 6,
  DEPENDENT: 8,
  WORKPLACE_CHANGE: 5,
  SALARY_CHANGE: 4,
  INFO_CHANGE: 4,
  REMUNERATION_NOTICE: 10,
}

export function pageCountForForm(formId: NhisFormId, rowCount: number): number {
  const cap = PAGE_ROW_CAPACITY[formId]
  if (!cap || rowCount <= 0) return 1
  return Math.max(1, Math.ceil(rowCount / cap))
}

export interface FilingPersonStatus {
  key: string
  employmentId: string
  employeeNumber: string
  name: string
  organizationName: string
  eventDate: string
  period: string
  kind: 'ACQUISITION' | 'LOSS'
  isCompleted: boolean
  isPreScheduled: boolean
  statusLabel: string
  savedAt?: string
  monthlyBase: number
  occupationCode: string
  employee?: EmployeeView
  sourceRow?: Record<string, string>
}

export interface MonthlyFilingStatusSummary {
  period: string
  acqCompleted: FilingPersonStatus[]
  acqPending: FilingPersonStatus[]
  lossCompleted: FilingPersonStatus[]
  lossPending: FilingPersonStatus[]
  totalCompleted: number
  totalPending: number
  latestEventPeriod: string
  availablePeriods: Array<{ period: string; acqCount: number; lossCount: number; total: number }>
}

export interface LossRemunerationTotal {
  currTotal: number
  currMonths: number
  prevTotal: number
  prevMonths: number
}

function normalizeHeader(s: string): string {
  return s
    .replace(/^[①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳]\s*/u, '')
    .replace(/[·ㆍ\s()\-_,]/g, '')
    .toLowerCase()
}

function extractNameFromDraftRow(row: Record<string, string | number | null>): string {
  return String(
    row['공통 · 성명'] ??
      row['c1'] ??
      row['성명'] ??
      row['③ 성명'] ??
      row['④ 성명'] ??
      row['⑧ 성명'] ??
      row['subscriberName'] ??
      '',
  ).trim()
}

function extractEventDateFromDraftRow(
  kind: EdiKind,
  row: Record<string, string | number | null>,
): string {
  const raw =
    kind === 'ACQUISITION'
      ? String(
          row['국민연금 · 자격취득일'] ??
            row['건강보험 · 자격취득일'] ??
            row['고용보험 · 자격취득일'] ??
            row.c9 ??
            row.c16 ??
            row.hireDate ??
            '',
        )
      : String(
          row['국민연금 · 상실일'] ??
            row['건강보험 · 상실일'] ??
            row['고용보험 · 상실일'] ??
            row.c4 ??
            row.c7 ??
            '',
        )
  const digits = raw.replace(/[^\d]/g, '')
  if (digits.length === 8) {
    return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}`
  }
  return raw
}

export function ediRowsToLabeledRows(kind: EdiKind, ediRows: EdiRow[]): Record<string, string>[] {
  const fields = ediFields(kind)
  return ediRows.map((raw) => {
    const out: Record<string, string> = {}
    for (const c of fields) {
      out[c.label] = String(raw[c.key] ?? '')
    }
    if (raw.employeeId) out._empId = String(raw.employeeId)
    return out
  })
}

export function labeledRowsToEdiRows(
  kind: EdiKind,
  rows: Record<string, string>[],
  employees?: EmployeeView[],
): EdiRow[] {
  const fields = ediFields(kind)
  const empByName = new Map((employees ?? []).map((e) => [e.name, e]))
  return rows.map((row) => {
    const edi = emptyEdi(kind)
    for (const c of fields) {
      const val = row[c.label] ?? row[c.key] ?? ''
      edi[c.key] = String(val)
    }
    const empId = row._empId || empByName.get(String(edi.c1 ?? '').trim())?.employmentId || ''
    if (empId) edi.employeeId = empId
    return edi
  })
}

export function buildEdiLabeledRowFromEmployee(input: {
  kind: EdiKind
  employee: EmployeeView
  companyInfo: CompanyInfo
  entry?: PayrollEntry
  lossTotals?: LossRemunerationTotal
}): Record<string, string> {
  const { kind, employee: e, companyInfo, entry, lossTotals } = input
  const r = emptyEdi(kind)
  const fallbackMonthly = Math.round((e.annualSalary || 0) / 12) || ''
  const rawEventDate =
    kind === 'ACQUISITION'
      ? e.hireDate
      : e.terminationDate
        ? nextCalendarDay(e.terminationDate)
        : ''
  const date = rawEventDate.replaceAll('-', '')
  r.employeeId = e.employmentId
  r.c0 = 'YYYY'
  r.c1 = e.name
  r.c2 = ''

  if (kind === 'ACQUISITION') {
    r.c3 = e.domesticForeignType === 'DOMESTIC' ? '100' : companyInfo.nationalityCode || '100'
    r.c5 = '2'
    r.c6 = entry?.pensionBaseMonthly ?? fallbackMonthly
    r.c7 = '2'
    r.c8 = '01'
    r.c9 = date
    r.c10 = '0'
    r.c11 = '0'
    r.c12 = '000'
    r.c13 = companyInfo.name
    r.c14 = entry?.healthBaseMonthly ?? fallbackMonthly
    r.c15 = '00'
    r.c16 = date
    r.c18 = '2'
    for (const k of [21, 30]) r['c' + k] = date
    for (const k of [22, 31]) r['c' + k] = e.occupationCode ?? companyInfo.occupationCode ?? ''
    for (const k of [23, 32]) r['c' + k] = '40'
    for (const k of [24, 33]) r['c' + k] = e.employmentType === 'CONTRACT' ? '1' : '2'
    for (const k of [26, 35]) r['c' + k] = entry?.employmentInsuranceBaseMonthly ?? fallbackMonthly
    for (const k of [28, 37]) r['c' + k] = companyInfo.impositionCode ?? ''
    for (const k of [29, 38]) r['c' + k] = companyInfo.impositionReasonCode ?? ''
  } else {
    r.c3 = companyInfo.telephone ?? ''
    for (const k of [4, 7, 16, 19]) r['c' + k] = date
    r.c5 = '03'
    r.c6 = '2'
    r.c8 = '01'
    if (lossTotals) {
      r.c9 = lossTotals.currTotal
      r.c10 = lossTotals.currMonths
      r.c11 = lossTotals.prevTotal > 0 ? '1' : '0'
      r.c12 = lossTotals.prevTotal
      r.c13 = lossTotals.prevMonths
      r.c17 = lossTotals.currTotal
      r.c18 = lossTotals.prevTotal
      r.c20 = lossTotals.currTotal
      r.c21 = lossTotals.prevTotal
    } else {
      r.c11 = '0'
    }
    r.c14 = e.departureReasonCode ?? '11'
    r.c15 = e.departureReason ?? '개인사정 자진퇴사'
  }

  return ediRowsToLabeledRows(kind, [r])[0]
}

export function buildPreScheduledLabeledRow(input: {
  kind: EdiKind
  name: string
  eventDate: string
  monthlyPay: number
  companyInfo: CompanyInfo
}): Record<string, string> {
  const { kind, name, eventDate, monthlyPay, companyInfo } = input
  const r = emptyEdi(kind)
  const date8 = (kind === 'ACQUISITION' ? eventDate : nextCalendarDay(eventDate)).replaceAll('-', '')
  r.c0 = 'YYYY'
  r.c1 = name.trim()
  if (kind === 'ACQUISITION') {
    r.c3 = companyInfo.nationalityCode || '100'
    r.c5 = '2'
    r.c6 = monthlyPay || ''
    r.c7 = '2'
    r.c8 = '01'
    r.c9 = date8
    r.c10 = '0'
    r.c11 = '0'
    r.c12 = '000'
    r.c13 = companyInfo.name
    r.c14 = monthlyPay || ''
    r.c15 = '00'
    r.c16 = date8
    r.c18 = '2'
    for (const k of [21, 30]) r['c' + k] = date8
    for (const k of [22, 31]) r['c' + k] = companyInfo.occupationCode ?? ''
    for (const k of [23, 32]) r['c' + k] = '40'
    for (const k of [24, 33]) r['c' + k] = '2'
    for (const k of [26, 35]) r['c' + k] = monthlyPay || ''
    for (const k of [28, 37]) r['c' + k] = companyInfo.impositionCode ?? ''
    for (const k of [29, 38]) r['c' + k] = companyInfo.impositionReasonCode ?? ''
  } else {
    r.c3 = companyInfo.telephone ?? ''
    for (const k of [4, 7, 16, 19]) r['c' + k] = date8
    r.c5 = '03'
    r.c6 = '2'
    r.c8 = '01'
    r.c11 = '0'
    r.c14 = '11'
    r.c15 = '개인사정 자진퇴사'
  }
  return ediRowsToLabeledRows(kind, [r])[0]
}

export async function computeLossRemunerationTotals(
  runs: PayrollRun[],
  service: PayrollService,
  targetPeriod: string,
): Promise<Map<string, LossRemunerationTotal>> {
  const lossYear = targetPeriod.slice(0, 4)
  const prevYear = String(Number(lossYear) - 1)
  const lossAgg = new Map<string, LossRemunerationTotal>()
  const relevantRuns = runs.filter(
    (r) =>
      r.status === 'PAID' &&
      (r.period.startsWith(`${lossYear}-`) || r.period.startsWith(`${prevYear}-`)),
  )
  const resultsList: Array<{ period: string; results: PayrollResult[] }> = await Promise.all(
    relevantRuns.map(async (run) => ({ period: run.period, results: await service.results(run.id) })),
  )
  for (const item of resultsList) {
    const isCurr = item.period.startsWith(`${lossYear}-`)
    for (const res of item.results) {
      const prev = lossAgg.get(res.employmentId) ?? {
        currTotal: 0,
        currMonths: 0,
        prevTotal: 0,
        prevMonths: 0,
      }
      const taxable = Math.max(0, Math.round(res.grossPay - res.nonTaxableEarnings))
      if (isCurr) {
        prev.currTotal += taxable
        prev.currMonths += 1
      } else {
        prev.prevTotal += taxable
        prev.prevMonths += 1
      }
      lossAgg.set(res.employmentId, prev)
    }
  }
  return lossAgg
}

export function buildDependentsTableRows(
  employee: EmployeeView | undefined,
  dependents: Dependent[],
  formId: 'ACQUISITION_WITH_DEP' | 'DEPENDENT',
  today: string,
): Record<string, string>[] {
  if (!employee) return []
  const matched = dependents.filter((d) => d.employmentId === employee.employmentId)
  if (!matched.length) return []
  if (formId === 'ACQUISITION_WITH_DEP') {
    return matched.map((d) => ({
      관계: d.relation,
      성명: d.name,
      '주민(외국인)등록번호': '',
      '장애인·유공자 종별부호': d.disabilityStatus ? '장애인(등록확인)' : '',
      등록일: d.effectiveStartDate ?? '',
      '외국인 국적': '',
      '체류자격·체류기간': '',
    }))
  }
  return matched.map((d) => ({
    '⑦ 관계': d.relation,
    '⑧ 성명': d.name,
    '⑨ 주민(외국인)등록번호': '',
    '⑩ 취득(상실)일': employee.hireDate || today,
    '⑪ 취득(상실)부호': '05 (직장가입자 취득)',
    '⑫ 장애인·유공자': d.disabilityStatus ? '장애인(등록확인)' : '',
    '⑬ 외국인(국적·체류자격)': '',
  }))
}

export function computeMonthlyFilingStatus(input: {
  period: string
  employees: EmployeeView[]
  drafts: FilingDraft[]
  today: string
  entriesByEmp?: Map<string, PayrollEntry>
}): MonthlyFilingStatusSummary {
  const { period, employees, drafts, today, entriesByEmp } = input
  const empById = new Map(employees.map((e) => [e.employmentId, e]))
  const empByName = new Map(employees.map((e) => [e.name, e]))

  // Available event periods across HR master & saved drafts
  const periodCounts = new Map<string, { acqCount: number; lossCount: number }>()
  const bump = (ym: string, kind: 'ACQUISITION' | 'LOSS') => {
    if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return
    const prev = periodCounts.get(ym) ?? { acqCount: 0, lossCount: 0 }
    if (kind === 'ACQUISITION') prev.acqCount += 1
    else prev.lossCount += 1
    periodCounts.set(ym, prev)
  }
  for (const e of employees) {
    if (e.hireDate) bump(e.hireDate.slice(0, 7), 'ACQUISITION')
    if (e.terminationDate) bump(e.terminationDate.slice(0, 7), 'LOSS')
  }
  for (const d of drafts) {
    if (d.kind === 'ACQUISITION' || (d.kind === 'NHIS_WEB_FORM' && d.ruleVersion === 'NHIS-ACQUISITION_WITH_DEP')) {
      bump(d.period, 'ACQUISITION')
    } else if (d.kind === 'LOSS') {
      bump(d.period, 'LOSS')
    }
  }
  const availablePeriods = [...periodCounts.entries()]
    .map(([ym, c]) => ({ period: ym, ...c, total: c.acqCount + c.lossCount }))
    .sort((a, b) => b.period.localeCompare(a.period))
  const latestEventPeriod = availablePeriods[0]?.period ?? period

  // Track saved drafts by empId or name for ACQUISITION and LOSS
  const acqSavedByEmpId = new Map<string, { draft: FilingDraft; row?: Record<string, string> }>()
  const acqSavedByName = new Map<string, { draft: FilingDraft; row?: Record<string, string> }>()
  const lossSavedByEmpId = new Map<string, { draft: FilingDraft; row?: Record<string, string> }>()
  const lossSavedByName = new Map<string, { draft: FilingDraft; row?: Record<string, string> }>()

  const sortedDrafts = [...drafts].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  for (const d of sortedDrafts) {
    const isAcq =
      d.kind === 'ACQUISITION' ||
      (d.kind === 'NHIS_WEB_FORM' &&
        (d.ruleVersion === 'NHIS-ACQUISITION' || d.ruleVersion === 'NHIS-ACQUISITION_WITH_DEP'))
    const isLoss =
      d.kind === 'LOSS' || (d.kind === 'NHIS_WEB_FORM' && d.ruleVersion === 'NHIS-LOSS')
    if (!isAcq && !isLoss) continue

    const byId = isAcq ? acqSavedByEmpId : lossSavedByEmpId
    const byName = isAcq ? acqSavedByName : lossSavedByName

    for (const id of d.sourceEmployees) {
      if (id && !byId.has(id)) byId.set(id, { draft: d })
    }
    for (const raw of d.rows) {
      if (raw['구분'] === '양식기본정보') {
        const subName = String(raw.subscriberName ?? '').trim()
        if (subName && !byName.has(subName)) {
          byName.set(subName, { draft: d })
          const matchedEmp = empByName.get(subName)
          if (matchedEmp && !byId.has(matchedEmp.employmentId)) {
            byId.set(matchedEmp.employmentId, { draft: d })
          }
        }
        continue
      }
      const strRow = Object.fromEntries(
        Object.entries(raw).map(([k, v]) => [k, String(v ?? '')]),
      )
      const empId = String(raw.employeeId ?? raw._empId ?? '').trim()
      const name = extractNameFromDraftRow(raw)
      if (empId && !byId.has(empId)) byId.set(empId, { draft: d, row: strRow })
      if (name && !byName.has(name)) {
        byName.set(name, { draft: d, row: strRow })
        const matchedEmp = empByName.get(name)
        if (matchedEmp && !byId.has(matchedEmp.employmentId)) {
          byId.set(matchedEmp.employmentId, { draft: d, row: strRow })
        }
      }
    }
  }

  const acqCompleted: FilingPersonStatus[] = []
  const acqPending: FilingPersonStatus[] = []
  const lossCompleted: FilingPersonStatus[] = []
  const lossPending: FilingPersonStatus[] = []

  const seenAcqKeys = new Set<string>()
  const seenLossKeys = new Set<string>()
  const isCurrentMonth = period === today.slice(0, 7)

  for (const e of employees) {
    const entry = entriesByEmp?.get(e.employmentId)
    const fallbackMonthly = Math.round((e.annualSalary || 0) / 12)
    const monthlyBase = entry?.healthBaseMonthly ?? fallbackMonthly

    // Acquisition check
    const isPreHire = e.status === 'PRE_HIRE' || e.hireDate > today
    const matchesAcqPeriod =
      e.hireDate.startsWith(period) || (isCurrentMonth && isPreHire)
    if (matchesAcqPeriod) {
      seenAcqKeys.add(e.employmentId)
      const hit = acqSavedByEmpId.get(e.employmentId) ?? acqSavedByName.get(e.name)
      if (hit) {
        acqCompleted.push({
          key: `ACQ-${e.employmentId}`,
          employmentId: e.employmentId,
          employeeNumber: e.employeeNumber,
          name: e.name,
          organizationName: e.organizationName,
          eventDate: e.hireDate,
          period: e.hireDate.slice(0, 7),
          kind: 'ACQUISITION',
          isCompleted: true,
          isPreScheduled: isPreHire,
          statusLabel: `기신고 (${hit.draft.period})`,
          savedAt: hit.draft.createdAt,
          monthlyBase,
          occupationCode: e.occupationCode ?? '',
          employee: e,
          sourceRow: hit.row,
        })
      } else {
        acqPending.push({
          key: `ACQ-${e.employmentId}`,
          employmentId: e.employmentId,
          employeeNumber: e.employeeNumber,
          name: e.name,
          organizationName: e.organizationName,
          eventDate: e.hireDate,
          period: e.hireDate.slice(0, 7),
          kind: 'ACQUISITION',
          isCompleted: false,
          isPreScheduled: isPreHire,
          statusLabel: isPreHire ? '사전 가입예정' : '가입예정 (미신고)',
          monthlyBase,
          occupationCode: e.occupationCode ?? '',
          employee: e,
        })
      }
    }

    // Loss check
    if (e.terminationDate) {
      const isFutureTerm = e.terminationDate > today
      const matchesLossPeriod =
        e.terminationDate.startsWith(period) || (isCurrentMonth && isFutureTerm)
      if (matchesLossPeriod) {
        seenLossKeys.add(e.employmentId)
        const hit = lossSavedByEmpId.get(e.employmentId) ?? lossSavedByName.get(e.name)
        const lossDate = nextCalendarDay(e.terminationDate)
        if (hit) {
          lossCompleted.push({
            key: `LOSS-${e.employmentId}`,
            employmentId: e.employmentId,
            employeeNumber: e.employeeNumber,
            name: e.name,
            organizationName: e.organizationName,
            eventDate: lossDate,
            period: e.terminationDate.slice(0, 7),
            kind: 'LOSS',
            isCompleted: true,
            isPreScheduled: isFutureTerm,
            statusLabel: `기신고 (${hit.draft.period})`,
            savedAt: hit.draft.createdAt,
            monthlyBase,
            occupationCode: e.occupationCode ?? '',
            employee: e,
            sourceRow: hit.row,
          })
        } else {
          lossPending.push({
            key: `LOSS-${e.employmentId}`,
            employmentId: e.employmentId,
            employeeNumber: e.employeeNumber,
            name: e.name,
            organizationName: e.organizationName,
            eventDate: lossDate,
            period: e.terminationDate.slice(0, 7),
            kind: 'LOSS',
            isCompleted: false,
            isPreScheduled: isFutureTerm,
            statusLabel: isFutureTerm ? '사전 상실예정' : '상실예정 (미신고)',
            monthlyBase,
            occupationCode: e.occupationCode ?? '',
            employee: e,
          })
        }
      }
    }
  }

  // Include manual/pre-registered saved drafts in this period that are not yet in employee master
  for (const d of sortedDrafts) {
    if (d.period !== period) continue
    const isAcq =
      d.kind === 'ACQUISITION' ||
      (d.kind === 'NHIS_WEB_FORM' &&
        (d.ruleVersion === 'NHIS-ACQUISITION' || d.ruleVersion === 'NHIS-ACQUISITION_WITH_DEP'))
    const isLoss =
      d.kind === 'LOSS' || (d.kind === 'NHIS_WEB_FORM' && d.ruleVersion === 'NHIS-LOSS')
    if (!isAcq && !isLoss) continue

    for (const raw of d.rows) {
      if (raw['구분'] === '양식기본정보') continue
      const name = extractNameFromDraftRow(raw)
      const empId = String(raw.employeeId ?? raw._empId ?? '').trim()
      if (!name && !empId) continue
      const emp = (empId ? empById.get(empId) : undefined) ?? empByName.get(name)
      const key = emp?.employmentId ?? `${d.id}-${name}`
      const seen = isAcq ? seenAcqKeys : seenLossKeys
      if (seen.has(key)) continue
      seen.add(key)
      const evDate = extractEventDateFromDraftRow(isAcq ? 'ACQUISITION' : 'LOSS', raw) || `${period}-01`
      const strRow = Object.fromEntries(
        Object.entries(raw).map(([k, v]) => [k, String(v ?? '')]),
      )
      const record: FilingPersonStatus = {
        key: `${isAcq ? 'ACQ' : 'LOSS'}-${key}`,
        employmentId: emp?.employmentId ?? '',
        employeeNumber: emp?.employeeNumber ?? '신고이력',
        name: name || emp?.name || '',
        organizationName: emp?.organizationName ?? '사전신고/직접입력',
        eventDate: evDate,
        period: d.period,
        kind: isAcq ? 'ACQUISITION' : 'LOSS',
        isCompleted: true,
        isPreScheduled: evDate > today,
        statusLabel: `기신고 (${d.period})`,
        savedAt: d.createdAt,
        monthlyBase: Number(
          String(
            isAcq
              ? (raw['건강보험 · 보수월액'] ?? raw.c14 ?? raw['국민연금 · 소득월액'] ?? raw.c6 ?? 0)
              : 0,
          ).replace(/[^\d]/g, ''),
        ),
        occupationCode: String(raw['고용보험 · 직종'] ?? raw.c22 ?? emp?.occupationCode ?? ''),
        employee: emp,
        sourceRow: strRow,
      }
      if (isAcq) acqCompleted.push(record)
      else lossCompleted.push(record)
    }
  }

  const byDateDesc = (a: FilingPersonStatus, b: FilingPersonStatus) =>
    b.eventDate.localeCompare(a.eventDate) || a.employeeNumber.localeCompare(b.employeeNumber)

  return {
    period,
    acqCompleted: acqCompleted.sort(byDateDesc),
    acqPending: acqPending.sort(byDateDesc),
    lossCompleted: lossCompleted.sort(byDateDesc),
    lossPending: lossPending.sort(byDateDesc),
    totalCompleted: acqCompleted.length + lossCompleted.length,
    totalPending: acqPending.length + lossPending.length,
    latestEventPeriod,
    availablePeriods,
  }
}

export function parseUploadedFormRows(input: {
  rawRows: Record<string, unknown>[]
  formId: NhisFormId
  tableHeaders: string[]
  employees?: EmployeeView[]
}): {
  rows: Record<string, string>[]
  matchedEmployeeIds: string[]
} {
  const { rawRows, formId, tableHeaders, employees = [] } = input
  if (!rawRows.length) return { rows: [], matchedEmployeeIds: [] }

  const isEdi = formId === 'ACQUISITION' || formId === 'LOSS'
  const ediCols = isEdi ? ediFields(formId) : []
  const empByName = new Map(employees.map((e) => [e.name, e]))
  const matchedIds = new Set<string>()

  const rows = rawRows
    .map((raw) => {
      const normalizedMap = new Map<string, string>()
      for (const [k, v] of Object.entries(raw)) {
        normalizedMap.set(normalizeHeader(k), String(v ?? '').trim())
      }

      const rawKeys = Object.keys(raw)
      const out: Record<string, string> = {}

      tableHeaders.forEach((header, idx) => {
        if (header in raw && raw[header] !== undefined) {
          out[header] = String(raw[header] ?? '').trim()
          return
        }
        const norm = normalizeHeader(header)
        if (normalizedMap.has(norm)) {
          out[header] = normalizedMap.get(norm) ?? ''
          return
        }
        if (isEdi) {
          const ediCol = ediCols[idx]
          if (ediCol && ediCol.key in raw) {
            out[header] = String(raw[ediCol.key] ?? '').trim()
            return
          }
          if (ediCol) {
            const altNorm = normalizeHeader(ediCol.field)
            if (normalizedMap.has(altNorm)) {
              out[header] = normalizedMap.get(altNorm) ?? ''
              return
            }
          }
        }
        // Fallback: positional match only when column counts align exactly
        if (rawKeys.length === tableHeaders.length && idx < rawKeys.length) {
          out[header] = String(raw[rawKeys[idx]] ?? '').trim()
          return
        }
        out[header] = ''
      })

      const name = extractNameFromDraftRow(out)
      const empId = String(raw.employeeId ?? raw._empId ?? '').trim()
      const emp =
        (empId ? employees.find((e) => e.employmentId === empId) : undefined) ??
        empByName.get(name)
      if (emp) {
        out._empId = emp.employmentId
        matchedIds.add(emp.employmentId)
      }
      return out
    })
    .filter((row) =>
      Object.entries(row).some(([k, v]) => !k.startsWith('_') && String(v ?? '').trim() !== ''),
    )

  return {
    rows,
    matchedEmployeeIds: [...matchedIds],
  }
}
