import type {
  Assignment,
  AttendanceDailyRecord,
  AttendanceMonthlySummary,
  AttendanceSetting,
  AuditLog,
  Company,
  CompensationSnapshot,
  Dependent,
  Employment,
  LeaveCase,
  Organization,
  PayrollEntry,
  PayrollItemMaster,
  PayrollResult,
  PayrollRun,
  Person,
  PersonnelEvent,
  SocialInsuranceProfile,
  WorkSchedule,
} from '../../domain/types'
import type { CalendarEvent, OccupationMapping, PolicyDocument } from '../operations/operations'
import { occupationCode } from '../operations/operations'
import { STORES as S } from '../../infrastructure/db/config'
import { requestToPromise as req, transactionDone } from '../../infrastructure/db/idbUtils'
import {
  contractHours,
  resolveContract,
  validateContract,
  type WorkContract,
} from '../attendance/workContract'
import {
  derivePremiumTime,
  premiumRecordWindow,
  premiumSourceSignature,
  weekOf,
} from '../attendance/premiumTime'
import { attendanceBasis, summaryWithBasis } from '../attendance/attendanceBasis'
import {
  applyInsurance,
  beforeQualification,
  insuranceKinds,
  insuranceNames,
  resolveInsurance,
  type InsuranceKind,
  type InsuranceQualification,
} from '../payroll/insuranceQualification'
import { defaultCompanyInfo, defaultSettlements, seoulDate } from '../payroll/companyInfo'
import { extraItems } from '../payroll/itemDefaults'
import { calculatePayrollEntry } from '../payroll/payrollRules'
import { kor, won, workWeek, type Letter, type Terms } from './model'

export type ContractSyncKey =
  | 'job'
  | 'location'
  | 'employmentPeriod'
  | 'compensation'
  | 'workHours'
  | 'insurance'
  | 'payday'

export interface ContractDiffItem {
  key: ContractSyncKey
  label: string
  targets: string
  beforeDisplay: string
  afterDisplay: string
}

export interface ContractSyncApprovalRecord {
  id: string
  letterId: string
  letterRev: number
  employmentId: string
  effectiveDate: string
  approvedKeys: ContractSyncKey[]
  approvedAt: string
  approvedBy: string
  note: string
  updatedPayrollPeriods: string[]
  protectedPaidPeriods: string[]
  updatedAttendancePeriods: string[]
}

export interface ContractSyncPreview {
  letterId: string
  letterRev: number
  phase: Letter['phase']
  employmentId: string
  employeeNumber: string
  employeeName: string
  effectiveDate: string
  effectiveTo: string | null
  items: ContractDiffItem[]
  paidProtectedPeriods: string[]
  allPaidPeriodsCount: number
  updatablePayrollPeriods: string[]
  updatableAttendancePeriods: string[]
  lastApproval?: ContractSyncApprovalRecord
}

const syncStores = [
  S.company,
  S.meta,
  S.organizations,
  S.persons,
  S.employments,
  S.assignments,
  S.compensations,
  S.dependents,
  S.socialInsuranceProfiles,
  S.workSchedules,
  S.attendanceSettings,
  S.attendanceDailyRecords,
  S.attendanceMonthlySummaries,
  S.leaveCases,
  S.calendarEvents,
  S.policyDocuments,
  S.occupationCodeMappings,
  S.payrollItemMasters,
  S.payrollRuns,
  S.payrollEntries,
  S.payrollResults,
  S.personnelEvents,
  S.auditLogs,
] as const

export const contractSyncStoreNames = [...syncStores]

function dayBefore(date: string): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - 1)
  return d.toISOString().slice(0, 10)
}

function dayAfter(date: string): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}

function monthStart(period: string): string {
  return `${period}-01`
}

function monthEnd(period: string): string {
  const [year, month] = period.split('-').map(Number)
  return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10)
}

function isPaidRun(run: PayrollRun): boolean {
  return run.status === 'PAID' || Boolean(run.paidAt)
}

export function deriveContractWorkSpec(terms: Terms, idSeed: string, reason: string): WorkContract {
  const base: WorkContract = {
    id: `WC-LETTER-${idSeed}`,
    from: terms.start,
    to: terms.fixed && terms.end ? terms.end : '9999-12-31',
    workDays: [...terms.days],
    startTime: terms.begin,
    endTime: terms.finish,
    breakMinutes: terms.minutes,
    weeklyRestDay: terms.rest,
    weeklyPaidRestHours: 0,
    ordinaryMonthlyHours: 209,
    kind: terms.part ? 'PART_TIME' : 'STANDARD',
    partTimeCompared: terms.part,
    extraWorkConsent: terms.part ? /연장|초과/.test(terms.formula) : undefined,
    reason: reason.trim() || '근로계약서 변경 승인 반영',
    recordedAt: new Date().toISOString(),
  }
  const h = contractHours(base)
  base.weeklyPaidRestHours =
    h.weeklyHours >= 15 ? Math.round(((h.weeklyHours / 40) * 8) * 100) / 100 : 0
  base.ordinaryMonthlyHours = Math.max(
    1,
    Math.round(((h.weeklyHours + base.weeklyPaidRestHours) * 365) / 7 / 12),
  )
  validateContract(base)
  return base
}

export function deriveCompensationFromTerms(
  terms: Terms,
  ordinaryMonthlyHours: number,
  dailyHours: number,
): { monthlyBase: number; annualSalary: number } {
  const safeMonthlyHours = ordinaryMonthlyHours > 0 ? ordinaryMonthlyHours : 209
  const safeDailyHours = dailyHours > 0 ? dailyHours : 8
  const monthlyBase =
    terms.unit === '월급'
      ? Math.round(terms.basic)
      : terms.unit === '시급'
        ? Math.round(terms.basic * safeMonthlyHours)
        : Math.round((terms.basic / safeDailyHours) * safeMonthlyHours)
  return { monthlyBase, annualSalary: monthlyBase * 12 }
}

function formatWorkDisplay(c: WorkContract | null): string {
  if (!c) return '미등록'
  const h = contractHours(c)
  const days = workWeek
    .filter((d) => c.workDays.includes(d))
    .map(kor)
    .join('·')
  const kindLabel = c.kind === 'PART_TIME' || c.partTimeCompared ? '단시간' : '통상'
  const endLabel = c.to === '9999-12-31' ? '무기한' : c.to
  return `${kindLabel} · ${days}요일 ${c.startTime}~${c.endTime} (휴게 ${c.breakMinutes}분, 주휴 ${kor(c.weeklyRestDay)}요일, 주 ${Number(h.weeklyHours.toFixed(2))}h, 월환산 ${c.ordinaryMonthlyHours}h, ~${endLabel})`
}

function parseInsuranceText(text: string): Partial<Record<InsuranceKind, 'ELIGIBLE' | 'EXCLUDED'>> | null {
  const out: Partial<Record<InsuranceKind, 'ELIGIBLE' | 'EXCLUDED'>> = {}
  for (const kind of insuranceKinds) {
    const label = insuranceNames[kind]
    if (new RegExp(`${label}\\s*적용`).test(text)) out[kind] = 'ELIGIBLE'
    else if (new RegExp(`${label}\\s*제외`).test(text)) out[kind] = 'EXCLUDED'
    else return null
  }
  return out
}

function formatInsuranceSnapshot(profiles: SocialInsuranceProfile[], employmentId: string, at: string): string {
  const snapshot = resolveInsurance(profiles, employmentId, at)
  return insuranceKinds
    .map((k) => {
      const label = insuranceNames[k]
      const q = snapshot.qualifications[k]
      if (snapshot.errors.some((err) => err.startsWith(label)) || !q || q.status === 'UNKNOWN')
        return `${label} 확인 필요`
      return `${label} ${q.status === 'ELIGIBLE' ? '적용' : '제외'}`
    })
    .join(' · ')
}

function effectiveAt<T extends { effectiveFrom: string; effectiveTo: string | null }>(
  rows: T[],
  at: string,
): T | undefined {
  return (
    rows
      .filter((r) => r.effectiveFrom <= at && (!r.effectiveTo || r.effectiveTo >= at))
      .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))[0] ??
    rows.slice().sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))[0]
  )
}

/**
 * Guarantees strictly contiguous, non-overlapping [effectiveFrom, effectiveTo] intervals
 * so dataIntegrity.inspectIntegrity() never reports OVERLAPPING_PERIOD or INVALID_PERIOD.
 */
export function upsertEffectiveTimeline<
  T extends { id: string; effectiveFrom: string; effectiveTo: string | null },
>(
  rows: T[],
  effectiveFrom: string,
  idPrefix: string,
  patch: (base: T) => T,
): { keep: T[]; deleteIds: string[] } {
  const sorted = rows.slice().sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom))
  if (!sorted.length) return { keep: [], deleteIds: [] }
  const out: T[] = []
  let inserted = false

  for (const row of sorted) {
    const rowEnd = row.effectiveTo ?? '9999-12-31'
    if (rowEnd < effectiveFrom) {
      out.push(row)
      continue
    }
    if (row.effectiveFrom < effectiveFrom && rowEnd >= effectiveFrom) {
      out.push({ ...row, effectiveTo: dayBefore(effectiveFrom) })
      out.push(
        patch({
          ...structuredClone(row),
          id: `${idPrefix}${crypto.randomUUID()}`,
          effectiveFrom,
          effectiveTo: row.effectiveTo,
        }),
      )
      inserted = true
      continue
    }
    if (row.effectiveFrom === effectiveFrom) {
      out.push(patch({ ...structuredClone(row) }))
      inserted = true
      continue
    }
    // row.effectiveFrom > effectiveFrom
    if (!inserted) {
      const nextBoundary = dayBefore(row.effectiveFrom)
      out.push(
        patch({
          ...structuredClone(row),
          id: `${idPrefix}${crypto.randomUUID()}`,
          effectiveFrom,
          effectiveTo: nextBoundary >= effectiveFrom ? nextBoundary : effectiveFrom,
        }),
      )
      inserted = true
    }
    out.push(patch({ ...structuredClone(row) }))
  }

  if (!inserted) {
    const last = out[out.length - 1]
    if (last && (last.effectiveTo === null || last.effectiveTo >= effectiveFrom)) {
      last.effectiveTo = dayBefore(effectiveFrom)
    }
    out.push(
      patch({
        ...structuredClone(sorted[sorted.length - 1]),
        id: `${idPrefix}${crypto.randomUUID()}`,
        effectiveFrom,
        effectiveTo: null,
      }),
    )
  }

  const keepIds = new Set(out.map((r) => r.id))
  const deleteIds = sorted.filter((r) => !keepIds.has(r.id)).map((r) => r.id)
  return { keep: out, deleteIds }
}

export function mergeWorkContractHistory(
  histories: WorkContract[],
  incoming: WorkContract,
): WorkContract[] {
  const out: WorkContract[] = []
  for (const c of histories) {
    if (c.id === incoming.id) continue
    if (c.to < incoming.from || c.from > incoming.to) {
      out.push(c)
      continue
    }
    if (c.from < incoming.from) {
      out.push({ ...c, to: dayBefore(incoming.from) })
    }
    if (c.to > incoming.to && incoming.to < '9999-12-31') {
      const resumeFrom = dayAfter(incoming.to)
      out.push({ ...c, id: `${c.id}-RESUME-${resumeFrom}`, from: resumeFrom })
    }
  }
  out.push(incoming)
  return out.sort((a, b) => a.from.localeCompare(b.from))
}

function blendedMonthlyBaseForPeriod(
  period: string,
  effectiveDate: string,
  hireDate: string,
  terminationDate: string | null,
  oldMonthlyBase: number,
  newMonthlyBase: number,
): number {
  if (period > effectiveDate.slice(0, 7)) return newMonthlyBase
  if (period < effectiveDate.slice(0, 7)) return oldMonthlyBase
  const start = hireDate > monthStart(period) ? hireDate : monthStart(period)
  const end = terminationDate && terminationDate < monthEnd(period) ? terminationDate : monthEnd(period)
  if (effectiveDate <= start) return newMonthlyBase
  if (effectiveDate > end) return oldMonthlyBase
  const startDay = Number(start.slice(8, 10))
  const endDay = Number(end.slice(8, 10))
  const effDay = Number(effectiveDate.slice(8, 10))
  const beforeDays = Math.max(0, effDay - startDay)
  const afterDays = Math.max(0, endDay - effDay + 1)
  const totalDays = beforeDays + afterDays
  return totalDays > 0
    ? Math.round((oldMonthlyBase * beforeDays + newMonthlyBase * afterDays) / totalDays)
    : newMonthlyBase
}

async function byEmploymentInTx<T extends { employmentId: string }>(
  tx: IDBTransaction,
  storeName: string,
  employmentId: string,
): Promise<T[]> {
  const store = tx.objectStore(storeName)
  if (store.indexNames.contains('byEmploymentId')) {
    return req<T[]>(store.index('byEmploymentId').getAll(employmentId))
  }
  const allRows = await req<T[]>(store.getAll())
  return allRows.filter((r) => r.employmentId === employmentId)
}

async function computePreviewInTx(
  tx: IDBTransaction,
  letter: Letter,
  approvals: ContractSyncApprovalRecord[],
): Promise<ContractSyncPreview> {
  const employmentId = letter.source.employmentId
  const at = letter.terms.start
  const t = letter.terms

  const [
    companies,
    employment,
    assignments,
    compensations,
    settings,
    schedules,
    insuranceProfiles,
    runs,
    summaries,
  ] = await Promise.all([
    req<Company[]>(tx.objectStore(S.company).getAll()),
    req<Employment | undefined>(tx.objectStore(S.employments).get(employmentId)),
    byEmploymentInTx<Assignment>(tx, S.assignments, employmentId),
    byEmploymentInTx<CompensationSnapshot>(tx, S.compensations, employmentId),
    byEmploymentInTx<AttendanceSetting>(tx, S.attendanceSettings, employmentId),
    req<WorkSchedule[]>(tx.objectStore(S.workSchedules).getAll()),
    byEmploymentInTx<SocialInsuranceProfile>(tx, S.socialInsuranceProfiles, employmentId),
    req<PayrollRun[]>(tx.objectStore(S.payrollRuns).getAll()),
    byEmploymentInTx<AttendanceMonthlySummary>(tx, S.attendanceMonthlySummaries, employmentId),
  ])

  const company = companies[0]
  if (!company || !employment) throw new Error('직원 원장 또는 회사 정보를 찾을 수 없습니다.')
  const person = await req<Person | undefined>(tx.objectStore(S.persons).get(employment.personId))
  if (!person) throw new Error('직원 개인정보를 찾을 수 없습니다.')

  const info = { ...defaultCompanyInfo, name: company.name, ...company.reportingInfo }
  const currentAssignment = effectiveAt(assignments, at)
  const currentComp = effectiveAt(compensations, at)
  if (!currentAssignment || !currentComp) {
    throw new Error(`${at} 기준 직무 또는 보상 원장 이력을 찾을 수 없습니다.`)
  }

  const setting = settings[0]
  const schedule = setting ? schedules.find((s) => s.id === setting.workScheduleId) : undefined
  const currentContract = resolveContract(setting, schedule, at)
  const targetContract = deriveContractWorkSpec(t, letter.id, t.reason || '근로계약서')
  const contractH = contractHours(targetContract)
  const existingH = currentContract ? contractHours(currentContract) : contractH

  const items: ContractDiffItem[] = []

  if (currentAssignment.job !== t.job) {
    items.push({
      key: 'job',
      label: '담당 업무 (직무)',
      targets: '직원관리 · 근태 · 미지급 급여',
      beforeDisplay: currentAssignment.job,
      afterDisplay: t.job,
    })
  }

  if (currentAssignment.workLocation !== t.location) {
    items.push({
      key: 'location',
      label: '근무장소',
      targets: '직원관리',
      beforeDisplay: currentAssignment.workLocation,
      afterDisplay: t.location,
    })
  }

  const isExistingFixed = employment.employmentType !== 'REGULAR'
  if (t.fixed !== isExistingFixed) {
    items.push({
      key: 'employmentPeriod',
      label: '계약기간 · 고용형태 구분',
      targets: '직원관리',
      beforeDisplay: isExistingFixed ? `기간제 (${employment.employmentType})` : '기간의 정함 없음 (정규직)',
      afterDisplay: t.fixed ? `기간제 (${t.start} ~ ${t.end})` : '기간의 정함 없음 (정규직)',
    })
  }

  const workChanged =
    !currentContract ||
    [
      currentContract.startTime,
      currentContract.endTime,
      currentContract.breakMinutes,
      currentContract.weeklyRestDay,
      ...[...currentContract.workDays].sort(),
    ].join('|') !==
      [t.begin, t.finish, t.minutes, t.rest, ...[...t.days].sort()].join('|') ||
    t.part !== (currentContract.kind === 'PART_TIME' || !!currentContract.partTimeCompared) ||
    (currentContract.to !== '9999-12-31' && (!t.end || t.end > currentContract.to)) ||
    (t.fixed && !!t.end && currentContract.to !== t.end)

  if (workChanged) {
    items.push({
      key: 'workHours',
      label: '소정근로시간 · 요일 · 휴게 · 단시간 구분',
      targets: '직원관리 · 미지급 근태 · 미지급 급여',
      beforeDisplay: formatWorkDisplay(currentContract),
      afterDisplay: formatWorkDisplay(targetContract),
    })
  }

  const basisMonthlyHours = workChanged
    ? targetContract.ordinaryMonthlyHours
    : (currentContract?.ordinaryMonthlyHours ?? setting?.ordinaryMonthlyHours ?? 209)
  const basisDailyHours = workChanged ? contractH.dailyHours : existingH.dailyHours
  const { monthlyBase: newMonthlyBase, annualSalary: newAnnualSalary } = deriveCompensationFromTerms(
    t,
    basisMonthlyHours,
    basisDailyHours,
  )
  const oldMonthlyBase = Math.round(currentComp.annualSalary / 12)
  const compChanged =
    t.unit === '월급'
      ? t.basic !== oldMonthlyBase
      : currentComp.annualSalary !== newAnnualSalary

  if (compChanged) {
    items.push({
      key: 'compensation',
      label: '임금 · 연봉 기준액',
      targets: '직원관리 · 미지급 급여 (적용일 일할 반영)',
      beforeDisplay: `연봉 ${won(currentComp.annualSalary)} (월 기본급 ${won(oldMonthlyBase)})`,
      afterDisplay: `${t.unit} ${won(t.basic)} → 연봉 환산 ${won(newAnnualSalary)} (월 기본급 ${won(newMonthlyBase)})`,
    })
  }

  const currentInsuranceText = formatInsuranceSnapshot(insuranceProfiles, employmentId, at)
  if (currentInsuranceText !== t.insurance && parseInsuranceText(t.insurance)) {
    items.push({
      key: 'insurance',
      label: '4대 사회보험 적용 구분',
      targets: '직원관리 · 미지급 급여',
      beforeDisplay: currentInsuranceText,
      afterDisplay: t.insurance,
    })
  }

  const currentPayday = info.defaultPayrollDay ?? 25
  if (currentPayday !== t.payday) {
    items.push({
      key: 'payday',
      label: '급여 지급일',
      targets: '회사 기본 지급일 · 미지급 급여월',
      beforeDisplay: `매월 ${currentPayday}일`,
      afterDisplay: `매월 ${t.payday}일`,
    })
  }

  const startPeriod = at.slice(0, 7)
  const endPeriod = t.fixed && t.end ? t.end.slice(0, 7) : '9999-12'
  const paidRuns = runs.filter(isPaidRun)
  const paidPeriods = new Set(paidRuns.map((r) => r.period))
  const paidProtectedPeriods = paidRuns
    .filter((r) => r.period >= startPeriod && r.period <= endPeriod)
    .map((r) => r.period)
    .sort()
  const updatablePayrollPeriods = runs
    .filter((r) => !isPaidRun(r) && r.period >= startPeriod && r.period <= endPeriod)
    .map((r) => r.period)
    .sort()
  const updatableAttendancePeriods = summaries
    .filter((m) => m.period >= startPeriod && m.period <= endPeriod && !paidPeriods.has(m.period))
    .map((m) => m.period)
    .sort()

  const lastApproval = approvals
    .filter((a) => a.letterId === letter.id)
    .sort((a, b) => b.approvedAt.localeCompare(a.approvedAt))[0]

  return {
    letterId: letter.id,
    letterRev: letter.rev,
    phase: letter.phase,
    employmentId,
    employeeNumber: employment.employeeNumber,
    employeeName: person.fullName,
    effectiveDate: at,
    effectiveTo: t.fixed && t.end ? t.end : null,
    items,
    paidProtectedPeriods,
    allPaidPeriodsCount: paidRuns.length,
    updatablePayrollPeriods,
    updatableAttendancePeriods,
    lastApproval,
  }
}

export async function previewContractMasterSync(
  db: IDBDatabase,
  letter: Letter,
  approvals: ContractSyncApprovalRecord[],
): Promise<ContractSyncPreview> {
  const tx = db.transaction(contractSyncStoreNames, 'readonly')
  return computePreviewInTx(tx, letter, approvals)
}

export async function executeContractMasterSync(
  db: IDBDatabase,
  input: {
    letter: Letter
    keys: ContractSyncKey[]
    note: string
    saveApproval: (tx: IDBTransaction, record: ContractSyncApprovalRecord) => Promise<void>
  },
): Promise<ContractSyncApprovalRecord> {
  const { letter, keys, note, saveApproval } = input
  if (letter.phase === '초안') {
    throw new Error('먼저 근로계약서 작성을 완료한 뒤 직원관리·근태·급여 반영을 승인하세요.')
  }
  const uniqueKeys = [...new Set(keys)]
  if (!uniqueKeys.length) {
    throw new Error('반영할 상이 항목을 하나 이상 선택하세요.')
  }
  const reason = (note.trim() || letter.terms.reason.trim() || '근로계약서 변경 승인 반영').trim()

  const tx = db.transaction(contractSyncStoreNames, 'readwrite')
  const done = transactionDone(tx)

  try {
    const preview = await computePreviewInTx(tx, letter, [])
    const validKeySet = new Set(preview.items.map((i) => i.key))
    const activeKeys = uniqueKeys.filter((k) => validKeySet.has(k))
    if (!activeKeys.length) {
      throw new Error('선택한 항목이 이미 원장과 일치합니다. 새로고침 후 다시 확인하세요.')
    }

    const employmentId = letter.source.employmentId
    const at = letter.terms.start
    const t = letter.terms
    const startPeriod = at.slice(0, 7)
    const endPeriod = t.fixed && t.end ? t.end.slice(0, 7) : '9999-12'
    const now = new Date().toISOString()
    const today = seoulDate()

    const all = <T>(s: string) => req<T[]>(tx.objectStore(s).getAll())
    const byEmp = <T extends { employmentId: string }>(s: string) =>
      byEmploymentInTx<T>(tx, s, employmentId)

    const [
      companies,
      orgs,
      employment,
      assignments,
      compensations,
      dependents,
      insuranceProfiles,
      schedules,
      settings,
      dailyRecords,
      monthlySummaries,
      leaves,
      calendarEvents,
      policyDocuments,
      occupationMappings,
      storedItems,
      runs,
      allEntries,
      allResults,
      personnelEvents,
    ] = await Promise.all([
      all<Company>(S.company),
      all<Organization>(S.organizations),
      req<Employment | undefined>(tx.objectStore(S.employments).get(employmentId)),
      byEmp<Assignment>(S.assignments),
      byEmp<CompensationSnapshot>(S.compensations),
      byEmp<Dependent>(S.dependents),
      byEmp<SocialInsuranceProfile>(S.socialInsuranceProfiles),
      all<WorkSchedule>(S.workSchedules),
      byEmp<AttendanceSetting>(S.attendanceSettings),
      byEmp<AttendanceDailyRecord>(S.attendanceDailyRecords),
      byEmp<AttendanceMonthlySummary>(S.attendanceMonthlySummaries),
      all<LeaveCase>(S.leaveCases),
      all<CalendarEvent>(S.calendarEvents),
      all<PolicyDocument>(S.policyDocuments),
      all<OccupationMapping>(S.occupationCodeMappings),
      all<PayrollItemMaster>(S.payrollItemMasters),
      all<PayrollRun>(S.payrollRuns),
      all<PayrollEntry>(S.payrollEntries),
      all<PayrollResult>(S.payrollResults),
      byEmp<PersonnelEvent>(S.personnelEvents),
    ])

    let company = companies[0]
    if (!company || !employment) throw new Error('회사 또는 고용 원장을 찾을 수 없습니다.')
    const person = await req<Person | undefined>(tx.objectStore(S.persons).get(employment.personId))
    if (!person) throw new Error('직원 개인정보를 찾을 수 없습니다.')

    const info = { ...defaultCompanyInfo, name: company.name, ...company.reportingInfo }
    const paidRuns = runs.filter(isPaidRun)
    const paidRunIds = new Set(paidRuns.map((r) => r.id))
    const paidPeriods = new Set(paidRuns.map((r) => r.period))

    // 1. Employment Type (계약기간 · 고용형태)
    let updatedEmployment = employment
    if (activeKeys.includes('employmentPeriod')) {
      const nextType = t.fixed
        ? employment.employmentType === 'REGULAR'
          ? 'CONTRACT'
          : employment.employmentType
        : 'REGULAR'
      updatedEmployment = { ...employment, employmentType: nextType }
      tx.objectStore(S.employments).put(updatedEmployment)
    }

    // 2. Assignment (담당 업무 / 근무장소)
    let currentAssignments = assignments
    if (activeKeys.includes('job') || activeKeys.includes('location')) {
      const baseAssign = effectiveAt(assignments, at)!
      const { keep, deleteIds } = upsertEffectiveTimeline(assignments, at, 'ASN-', (row) => {
        const nextJob = activeKeys.includes('job') ? t.job : row.job
        const nextLoc = activeKeys.includes('location') ? t.location : row.workLocation
        const nextOcc =
          activeKeys.includes('job') && !row.occupationCodeManual
            ? occupationCode(
                occupationMappings,
                at,
                row.organizationId,
                nextJob,
                info.occupationCode,
              )
            : row.occupationCode
        return {
          ...row,
          job: nextJob,
          workLocation: nextLoc,
          occupationCode: nextOcc,
          occupationCodeSource:
            activeKeys.includes('job') && !row.occupationCodeManual
              ? `근로계약 승인 · ${at}`
              : row.occupationCodeSource,
        }
      })
      for (const id of deleteIds) tx.objectStore(S.assignments).delete(id)
      for (const row of keep) tx.objectStore(S.assignments).put(row)
      currentAssignments = keep

      const eventTypes: Array<{
        type: 'JOB_CHANGE' | 'LOCATION_CHANGE'
        before: Record<string, string | number | null>
        after: Record<string, string | number | null>
      }> = []
      if (activeKeys.includes('job') && baseAssign.job !== t.job) {
        eventTypes.push({
          type: 'JOB_CHANGE',
          before: { job: baseAssign.job },
          after: { job: t.job },
        })
      }
      if (activeKeys.includes('location') && baseAssign.workLocation !== t.location) {
        eventTypes.push({
          type: 'LOCATION_CHANGE',
          before: { workLocation: baseAssign.workLocation },
          after: { workLocation: t.location },
        })
      }
      for (const ev of eventTypes) {
        const sameDayExists = personnelEvents.some(
          (p) => p.effectiveDate === at && p.eventType === ev.type,
        )
        if (!sameDayExists) {
          tx.objectStore(S.personnelEvents).put({
            id: `PE-CONTRACT-${crypto.randomUUID()}`,
            employmentId,
            eventType: ev.type,
            effectiveDate: at,
            before: ev.before,
            after: ev.after,
            reason: `[근로계약 승인] ${reason}`,
            createdAt: now,
            status: 'APPLIED',
          } satisfies PersonnelEvent)
        }
      }
    }

    // 3. WorkContract & WorkSchedule & Attendance (소정근로시간 · 요일 · 휴게 · 단시간)
    let currentSetting = settings[0]
    let currentSchedule = currentSetting
      ? schedules.find((s) => s.id === currentSetting.workScheduleId)
      : undefined
    const targetContract = deriveContractWorkSpec(t, letter.id, reason)
    const updatedAttendancePeriods: string[] = []
    let reconciledDaily = dailyRecords
    const refreshedSummariesByPeriod = new Map<string, AttendanceMonthlySummary>(
      monthlySummaries.map((m) => [m.period, m]),
    )

    if (activeKeys.includes('workHours')) {
      if (!currentSetting) {
        const scheduleId = `WS-CONTRACT-${employmentId}`
        currentSchedule = {
          id: scheduleId,
          name: t.part ? '단시간 근로계약' : '개별 근로계약',
          timezone: 'Asia/Seoul',
          workDays: [...t.days],
          startTime: t.begin,
          endTime: t.finish,
          breakMinutes: t.minutes,
        }
        tx.objectStore(S.workSchedules).put(currentSchedule)
        currentSetting = {
          id: `ATTSET-${employmentId}`,
          employmentId,
          workScheduleId: scheduleId,
          timezone: 'Asia/Seoul',
          attendancePin: '',
          badgeId: '',
          rfidId: '',
          ordinaryMonthlyHours: targetContract.ordinaryMonthlyHours,
          contractRevision: 1,
          contracts: [targetContract],
        }
      } else {
        const mergedContracts = mergeWorkContractHistory(
          currentSetting.contracts ?? [],
          targetContract,
        )
        let scheduleId = currentSetting.workScheduleId
        // If effective today or earlier, use a dedicated WorkSchedule so shared schedules of other employees stay untouched.
        if (at <= today && targetContract.to >= today) {
          scheduleId = `WS-CONTRACT-${employmentId}`
          currentSchedule = {
            id: scheduleId,
            name: t.part ? '단시간 근로계약' : '개별 근로계약',
            timezone: currentSetting.timezone || 'Asia/Seoul',
            workDays: [...t.days],
            startTime: t.begin,
            endTime: t.finish,
            breakMinutes: t.minutes,
          }
          tx.objectStore(S.workSchedules).put(currentSchedule)
        }
        currentSetting = {
          ...currentSetting,
          workScheduleId: scheduleId,
          ordinaryMonthlyHours:
            at <= today && targetContract.to >= today
              ? targetContract.ordinaryMonthlyHours
              : currentSetting.ordinaryMonthlyHours,
          contractRevision: (currentSetting.contractRevision ?? 0) + 1,
          contracts: mergedContracts,
        }
      }
      tx.objectStore(S.attendanceSettings).put(currentSetting)
    } else if (activeKeys.includes('job')) {
      // Even if workHours wasn't changed, update jobSnapshot on unpaid monthly summaries >= startPeriod
      for (const m of monthlySummaries) {
        if (m.period >= startPeriod && m.period <= endPeriod && !paidPeriods.has(m.period)) {
          const updatedSummary: AttendanceMonthlySummary = {
            ...m,
            jobSnapshot: t.job,
          }
          tx.objectStore(S.attendanceMonthlySummaries).put(updatedSummary)
          refreshedSummariesByPeriod.set(m.period, updatedSummary)
          updatedAttendancePeriods.push(m.period)
        }
      }
    }

    const activeAssignForView = effectiveAt(currentAssignments, at)!
    const orgName =
      orgs.find((o) => o.id === activeAssignForView.organizationId)?.name ??
      activeAssignForView.organizationId
    const employeeForAttendance = {
      employmentId,
      organizationId: activeAssignForView.organizationId,
      hireDate: updatedEmployment.hireDate,
      terminationDate: updatedEmployment.terminationDate,
    }

    if (activeKeys.includes('workHours') && currentSetting) {
      const h = contractHours(targetContract)
      // Update scheduledHours on daily records in [at, targetContract.to] excluding PAID payroll periods
      const adjustedDaily = dailyRecords.map((r) => {
        if (
          r.workDate < at ||
          r.workDate > targetContract.to ||
          paidPeriods.has(r.workDate.slice(0, 7))
        ) {
          return r
        }
        return { ...r, scheduledHours: h.dailyHours }
      })
      const startWeek = weekOf(at, targetContract.weekStartDay ?? 'MON')[0]
      const endWeek =
        targetContract.to === '9999-12-31'
          ? '9999-12-31'
          : weekOf(targetContract.to, targetContract.weekStartDay ?? 'MON')[6]

      const derived = derivePremiumTime(
        adjustedDaily,
        employeeForAttendance as never,
        currentSetting,
        currentSchedule,
        calendarEvents,
        policyDocuments,
      )

      const oldMap = new Map(dailyRecords.map((d) => [d.id, d]))
      const minWorkDate = startWeek > at ? startWeek : at
      const changedDaily = derived.filter(
        (r) =>
          r.workDate >= minWorkDate &&
          r.workDate <= endWeek &&
          !paidPeriods.has(r.workDate.slice(0, 7)) &&
          JSON.stringify(r) !== JSON.stringify(oldMap.get(r.id)),
      )
      const changedMap = new Map(changedDaily.map((d) => [d.id, d]))
      reconciledDaily = dailyRecords.map((r) => changedMap.get(r.id) ?? r)
      for (const r of changedDaily) {
        tx.objectStore(S.attendanceDailyRecords).put(r)
      }

      const affectedPeriods = new Set<string>([
        ...monthlySummaries
          .filter(
            (m) =>
              m.period >= startPeriod && m.period <= endPeriod && !paidPeriods.has(m.period),
          )
          .map((m) => m.period),
        ...changedDaily.map((r) => r.workDate.slice(0, 7)).filter((p) => !paidPeriods.has(p)),
      ])

      const reopenedAttendanceClosed = { ...(company.attendanceClosed ?? {}) }
      let closedChanged = false

      for (const period of [...affectedPeriods].sort()) {
        if (paidPeriods.has(period)) continue
        if (reopenedAttendanceClosed[period]) {
          delete reopenedAttendanceClosed[period]
          closedChanged = true
        }
        const existingSummary = monthlySummaries.find((m) => m.period === period) ?? {
          id: `ATT-${employmentId}-${period}`,
          employmentId,
          period,
          organizationNameSnapshot: orgName,
          gradeSnapshot: activeAssignForView.grade,
          jobSnapshot: activeKeys.includes('job') ? t.job : activeAssignForView.job,
          scheduledHours: 0,
          workedHours: 0,
          overtimeHours: 0,
          nightHours: 0,
          holidayHours: 0,
          leaveDays: 0,
          absenceHours: 0,
          lateMinutes: 0,
          earlyLeaveMinutes: 0,
        }
        const basis = attendanceBasis(
          period,
          employeeForAttendance as never,
          currentSetting,
          currentSchedule,
          reconciledDaily,
          calendarEvents,
        )
        const recomputed: AttendanceMonthlySummary = {
          ...summaryWithBasis(
            {
              ...existingSummary,
              jobSnapshot: activeKeys.includes('job') ? t.job : existingSummary.jobSnapshot,
            },
            reconciledDaily,
            basis,
          ),
          confirmedAt: undefined,
          confirmedBy: undefined,
          revision: (existingSummary.revision ?? 0) + 1,
          updatedAt: now,
          updatedBy: 'HR_ADMIN',
          editReason: `[근로계약 승인 반영 · ${at}] ${reason}`,
        }
        tx.objectStore(S.attendanceMonthlySummaries).put(recomputed)
        refreshedSummariesByPeriod.set(period, recomputed)
        updatedAttendancePeriods.push(period)
      }

      if (closedChanged) {
        company = { ...company, attendanceClosed: reopenedAttendanceClosed }
        tx.objectStore(S.company).put(company)
      }
    }

    // 4. Compensation (임금 · 연봉 기준액)
    const oldCompAtEffective = effectiveAt(compensations, at)!
    const oldMonthlyBase = Math.round(oldCompAtEffective.annualSalary / 12)
    const effectiveContract = resolveContract(currentSetting, currentSchedule, at)
    const effectiveDailyHours = effectiveContract ? contractHours(effectiveContract).dailyHours : 8
    const effectiveMonthlyHours =
      effectiveContract?.ordinaryMonthlyHours ?? currentSetting?.ordinaryMonthlyHours ?? 209
    const { monthlyBase: newMonthlyBase, annualSalary: newAnnualSalary } =
      deriveCompensationFromTerms(t, effectiveMonthlyHours, effectiveDailyHours)

    if (activeKeys.includes('compensation')) {
      const { keep, deleteIds } = upsertEffectiveTimeline(compensations, at, 'COMP-', (row) => ({
        ...row,
        annualSalary: newAnnualSalary,
      }))
      for (const id of deleteIds) tx.objectStore(S.compensations).delete(id)
      for (const row of keep) tx.objectStore(S.compensations).put(row)
    }

    // 5. Social Insurance (4대 사회보험 적용 구분)
    let currentInsuranceProfiles = insuranceProfiles
    if (activeKeys.includes('insurance')) {
      const parsed = parseInsuranceText(t.insurance)
      if (parsed) {
        const sortedProfiles = insuranceProfiles
          .slice()
          .sort((a, b) => b.effectiveStartDate.localeCompare(a.effectiveStartDate))
        const oldProfile = sortedProfiles[0]
        const prevQualifications = oldProfile
          ? resolveInsurance([oldProfile], employmentId, oldProfile.effectiveStartDate)
              .qualifications
          : {}
        const nextProfile: SocialInsuranceProfile = {
          ...(oldProfile ?? {
            id: `SI-${employmentId}`,
            employmentId,
            effectiveStartDate: updatedEmployment.hireDate,
            effectiveEndDate: updatedEmployment.terminationDate,
            nationalPensionEligible: true,
            healthInsuranceEligible: true,
            employmentInsuranceEligible: true,
            industrialAccidentInsuranceEligible: true,
          }),
        }
        const nextQualifications = { ...(oldProfile?.qualifications ?? {}) }
        let nextHistory = { ...(oldProfile?.qualificationHistory ?? {}) }
        for (const kind of insuranceKinds) {
          const status = parsed[kind]
          if (!status) continue
          const priorQ = oldProfile?.qualifications?.[kind] ?? prevQualifications[kind]
          if (priorQ && at > priorQ.from && priorQ.status !== status) {
            nextHistory = {
              ...nextHistory,
              [kind]: [...(nextHistory[kind] ?? []), beforeQualification(priorQ, at)],
            }
          }
          const updatedQ: InsuranceQualification = {
            status,
            from: priorQ && at > priorQ.from ? at : (priorQ?.from ?? updatedEmployment.hireDate),
            to: updatedEmployment.terminationDate,
            acquiredOn:
              status === 'ELIGIBLE'
                ? (priorQ?.acquiredOn ?? (at > (priorQ?.from ?? '') ? at : updatedEmployment.hireDate))
                : undefined,
            acquisitionMonthPayment:
              status === 'ELIGIBLE'
                ? (priorQ?.acquisitionMonthPayment ??
                  ((at > (priorQ?.from ?? '') ? at : updatedEmployment.hireDate).endsWith('-01')
                    ? 'CHARGE'
                    : 'NEXT_MONTH'))
                : undefined,
            reason: `[근로계약 승인 · ${at}] ${reason}`,
            payment: 'NORMAL',
          }
          nextQualifications[kind] = updatedQ
          nextProfile[`${kind}Eligible`] = status === 'ELIGIBLE'
        }
        nextProfile.qualifications = nextQualifications
        nextProfile.qualificationHistory = nextHistory
        tx.objectStore(S.socialInsuranceProfiles).put(nextProfile)
        currentInsuranceProfiles = [
          nextProfile,
          ...insuranceProfiles.filter((p) => p.id !== nextProfile.id),
        ]
      }
    }

    // 6. Payday (급여 지급일 - 회사 기본 지급일 및 미지급 급여월 지급일)
    if (activeKeys.includes('payday')) {
      company = {
        ...company,
        reportingInfo: {
          ...info,
          defaultPayrollDay: t.payday,
        },
      }
      tx.objectStore(S.company).put(company)
    }

    // 7. Payroll Runs / Entries / Results (적용일 이후 미지급 급여만 반영 · 기지급 급여 절대 보호!)
    const allItems = [
      ...storedItems.map((i) =>
        i.code === 'P101'
          ? {
              ordinaryWage: true,
              minimumWage: true,
              pensionIncluded: true,
              healthIncluded: true,
              employmentIncluded: true,
              ...i,
            }
          : i,
      ),
      ...extraItems.filter((i) => !storedItems.some((r) => r.code === i.code)),
    ].sort((a, b) => a.sortOrder - b.sortOrder)

    const updatedPayrollPeriods: string[] = []
    const protectedPaidPeriods = paidRuns
      .filter((r) => r.period >= startPeriod && r.period <= endPeriod)
      .map((r) => r.period)
      .sort()

    const candidateRuns = runs
      .filter((r) => !paidRunIds.has(r.id) && r.period >= startPeriod && r.period <= endPeriod)
      .sort((a, b) => a.period.localeCompare(b.period))

    const payrollRelevant = activeKeys.some((k) =>
      ['job', 'compensation', 'workHours', 'insurance', 'payday'].includes(k),
    )

    if (payrollRelevant) {
      for (const run of candidateRuns) {
        let nextPayDate = run.payDate
        if (activeKeys.includes('payday')) {
          const maxDay = Number(monthEnd(run.period).slice(8, 10))
          const clampedDay = String(Math.min(t.payday, maxDay)).padStart(2, '0')
          nextPayDate = `${run.period}-${clampedDay}`
        }

        const existingEntry = allEntries.find(
          (e) => e.runId === run.id && e.employmentId === employmentId,
        )
        if (!existingEntry && nextPayDate === run.payDate) continue

        let updatedRun: PayrollRun = { ...run, payDate: nextPayDate }

        if (existingEntry) {
          let nextEntry: PayrollEntry = { ...existingEntry, updatedAt: now }

          if (activeKeys.includes('job')) {
            nextEntry.jobSnapshot = t.job
          }

          if (activeKeys.includes('compensation')) {
            const appliedBase = blendedMonthlyBaseForPeriod(
              run.period,
              at,
              nextEntry.hireDateSnapshot,
              nextEntry.terminationDateSnapshot,
              oldMonthlyBase,
              newMonthlyBase,
            )
            nextEntry.annualSalarySnapshot = newAnnualSalary
            nextEntry.monthlyBasePay = appliedBase
            nextEntry.pensionBaseMonthly = appliedBase
            nextEntry.healthBaseMonthly = appliedBase
            nextEntry.employmentInsuranceBaseMonthly = appliedBase
          }

          if (activeKeys.includes('insurance')) {
            nextEntry = applyInsurance(nextEntry, currentInsuranceProfiles, run.period)
          }

          const summary = refreshedSummariesByPeriod.get(run.period)
          if (activeKeys.includes('workHours') || summary) {
            const contractAtMonthEnd = resolveContract(
              currentSetting,
              currentSchedule,
              monthEnd(run.period),
            )
            const nextOrdHours =
              summary?.basis?.ordinaryMonthlyHours ??
              contractAtMonthEnd?.ordinaryMonthlyHours ??
              nextEntry.ordinaryMonthlyHoursSnapshot ??
              209
            nextEntry.ordinaryMonthlyHoursSnapshot = nextOrdHours
            if (summary?.basis) nextEntry.attendanceBasisSnapshot = summary.basis
            if (nextEntry.calculationInputs !== null && summary) {
              const windowDaily = premiumRecordWindow(reconciledDaily, run.period)
              const over8 = reconciledDaily
                .filter((d) => d.workDate.startsWith(run.period))
                .reduce((sum, d) => sum + d.holidayOvertimeHours, 0)
              nextEntry.calculationInputs = {
                ordinaryMonthlyHours: nextOrdHours,
                overtimeHours: summary.overtimeHours,
                nightHours: summary.nightHours,
                holidayHours: summary.holidayHours,
                holidayOvertimeHours: over8,
              }
              nextEntry.attendanceRevision = summary.revision ?? 0
              nextEntry.premiumSourceSignature = premiumSourceSignature(
                windowDaily,
                employeeForAttendance as never,
                currentSetting,
                currentSchedule,
                calendarEvents,
                policyDocuments,
                run.period,
              )
            }
          }

          const activeDeps = dependents.filter(
            (d) =>
              d.basicDeductionEligible &&
              d.effectiveStartDate <= nextPayDate &&
              (d.effectiveEndDate === null || d.effectiveEndDate >= nextPayDate),
          )
          nextEntry.basicDeductionCount = Math.max(nextEntry.basicDeductionCount, activeDeps.length)

          const syncTag = `[근로계약 승인 반영 · ${at}]`
          if (!nextEntry.memo.includes(syncTag)) {
            nextEntry.memo = nextEntry.memo ? `${nextEntry.memo} / ${syncTag}` : syncTag
          }

          const runItems = run.itemSnapshot ?? allItems
          const settlements = run.settlementSnapshot ?? company.settlements ?? defaultSettlements
          const existingResult = allResults.find(
            (r) => r.runId === run.id && r.employmentId === employmentId,
          )

          if (run.status === 'DRAFT' && !existingResult) {
            nextEntry.status = 'DRAFT'
            tx.objectStore(S.payrollEntries).put(nextEntry)
          } else {
            const firstCalc = calculatePayrollEntry(
              nextEntry,
              run.period,
              runItems,
              run.itemOverrides,
              leaves,
              nextPayDate,
              settlements,
            )
            if (nextEntry.calculationInputs) {
              nextEntry = {
                ...nextEntry,
                overtimePay: firstCalc.appliedItemAmounts?.P120 ?? nextEntry.overtimePay,
                itemAmounts: {
                  ...nextEntry.itemAmounts,
                  ...(firstCalc.appliedItemAmounts?.P121 !== undefined
                    ? { P121: firstCalc.appliedItemAmounts.P121 }
                    : {}),
                  ...(firstCalc.appliedItemAmounts?.P122 !== undefined
                    ? { P122: firstCalc.appliedItemAmounts.P122 }
                    : {}),
                },
              }
            }
            const finalResult = calculatePayrollEntry(
              nextEntry,
              run.period,
              runItems,
              run.itemOverrides,
              leaves,
              nextPayDate,
              settlements,
            )
            nextEntry.status = finalResult.errors.length ? 'ERROR' : 'CALCULATED'
            tx.objectStore(S.payrollEntries).put(nextEntry)
            tx.objectStore(S.payrollResults).put(finalResult)
            updatedRun = {
              ...updatedRun,
              status: 'CALCULATED',
              calculatedAt: now,
              validatedAt: null,
              confirmedAt: null,
              closedAt: null,
              attendanceStale: false,
            }
          }
        } else if (nextPayDate !== run.payDate && run.status !== 'DRAFT') {
          updatedRun = {
            ...updatedRun,
            status: 'CALCULATED',
            validatedAt: null,
            confirmedAt: null,
            closedAt: null,
          }
        }

        tx.objectStore(S.payrollRuns).put(updatedRun)
        updatedPayrollPeriods.push(run.period)
      }
    }

    const approvalRecord: ContractSyncApprovalRecord = {
      id: `CSYNC-${crypto.randomUUID()}`,
      letterId: letter.id,
      letterRev: letter.rev,
      employmentId,
      effectiveDate: at,
      approvedKeys: activeKeys,
      approvedAt: now,
      approvedBy: 'HR_ADMIN',
      note: reason,
      updatedPayrollPeriods,
      protectedPaidPeriods,
      updatedAttendancePeriods: [...new Set(updatedAttendancePeriods)].sort(),
    }

    await saveApproval(tx, approvalRecord)

    tx.objectStore(S.auditLogs).put({
      id: `AUD-${crypto.randomUUID()}`,
      occurredAt: now,
      actor: 'HR_ADMIN',
      action: 'APPROVE_CONTRACT_MASTER_SYNC',
      entityType: '근로계약서',
      entityId: letter.id,
      detail: JSON.stringify({
        employmentId,
        employeeNumber: employment.employeeNumber,
        employeeName: person.fullName,
        effectiveDate: at,
        approvedKeys: activeKeys,
        updatedPayrollPeriods,
        protectedPaidPeriods,
        updatedAttendancePeriods: approvalRecord.updatedAttendancePeriods,
        reason,
      }),
    } satisfies AuditLog)

    await done
    return approvalRecord
  } catch (e) {
    try {
      tx.abort()
    } catch {}
    await done.catch(() => {})
    throw e
  }
}
