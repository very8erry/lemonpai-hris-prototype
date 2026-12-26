import { useEffect, useMemo, useRef, useState } from 'react'
import {
  CalendarClock,
  CalendarDays,
  Download,
  ExternalLink,
  FileEdit,
  Plus,
  Printer,
  Save,
  Search,
  Trash2,
  Upload,
  UserRoundPlus,
  X,
} from 'lucide-react'
import type { EmployeeView, PayrollEntry, PayrollResult, PayrollRun } from '../../domain/types'
import type { PayrollService } from './payrollService'
import type { FilingDraft } from '../operations/operations'
import { Button } from '../../components/ui/button'
import { CurrencyInput } from '../../components/ui/CurrencyInput'
import { Input } from '../../components/ui/input'
import { Modal } from '../../components/ui/modal'
import { NativeSelect } from '../../components/ui/native-select'
import { MonthPicker } from '../../components/MonthPicker'
import { ScrollTable } from '../../components/ScrollTable'
import { seoulDate } from './companyInfo'
import { ediFields, emptyEdi, exportEdi, readEdi, type EdiKind, type EdiRow } from './ediFiling'
import { nextCalendarDay } from './filingWorksheet'
import { buildEdiPrintableHtml } from './nhisWebForms'
import { NhisOfficialFormFrame, type NhisOfficialFormFrameHandle } from './NhisOfficialFormFrame'

type ReportStatusKind = 'PRE_SCHEDULED' | 'PERIOD_PENDING' | 'RECENT_PENDING' | 'SAVED' | 'EXISTING'

interface MonthlyFilingRecord {
  key: string
  employmentId: string
  employeeNumber: string
  name: string
  organizationName: string
  eventDate: string
  reportedPeriod: string
  statusKind: ReportStatusKind
  statusLabel: string
  employmentBase: number | string
  healthBase: number | string
  occupationCode: string
  sourceRow?: EdiRow
}

export function EdiInsuranceWorksheet({
  kind,
  employees,
  runs,
  service,
}: {
  kind: EdiKind
  employees: EmployeeView[]
  runs: PayrollRun[]
  service: PayrollService
}) {
  const today = seoulDate()
  const [period, setPeriod] = useState(today.slice(0, 7))
  const [rows, setRows] = useState<EdiRow[]>([emptyEdi(kind)])
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [drafts, setDrafts] = useState<FilingDraft[]>([])
  const [viewMode, setViewMode] = useState<'EDIT' | 'SCHEDULED' | 'MONTHLY'>('EDIT')
  const [monthFilter, setMonthFilter] = useState<string>('ALL')
  const [statusFilter, setStatusFilter] = useState<'ALL' | ReportStatusKind>('ALL')
  const [query, setQuery] = useState('')
  const [pickedScheduledKeys, setPickedScheduledKeys] = useState<string[]>([])
  const [quickPreName, setQuickPreName] = useState('')
  const [quickPreDate, setQuickPreDate] = useState(today)
  const [quickPrePay, setQuickPrePay] = useState('3500000')
  const [showOfficialModal, setShowOfficialModal] = useState(false)
  const [allEntries, setAllEntries] = useState<PayrollEntry[]>([])
  const [companyMeta, setCompanyMeta] = useState<{
    name: string
    managementNumber: string
    address: string
    representative: string
    telephone: string
    occupationCode: string
    nationalityCode: string
    impositionCode: string
    impositionReasonCode: string
  }>({
    name: '',
    managementNumber: '',
    address: '',
    representative: '',
    telephone: '',
    occupationCode: '',
    nationalityCode: '100',
    impositionCode: '',
    impositionReasonCode: '',
  })

  const upload = useRef<HTMLInputElement>(null)
  const officialFrameRef = useRef<NhisOfficialFormFrameHandle>(null)
  const fields = ediFields(kind)
  const title = kind === 'ACQUISITION' ? '자격취득신고서' : '자격상실신고서'
  const formShort = kind === 'ACQUISITION' ? '별지 제6호' : '별지 제8호'
  const dateLabel = kind === 'ACQUISITION' ? '취득일(입사일)' : '상실일(퇴사익일)'
  const formCodeText =
    kind === 'ACQUISITION'
      ? '국민건강보험법 시행규칙 [별지 제6호서식] · 4대보험 공통'
      : '국민건강보험법 시행규칙 [별지 제8호서식] · 4대보험 공통'
  const officialFormUrl =
    kind === 'ACQUISITION'
      ? 'https://www.nhis.or.kr/static/html/wbdb/f/wbdbf0101.html'
      : 'https://www.nhis.or.kr/static/html/wbdb/f/wbdbf0201.html'

  useEffect(() => {
    void service.operations().then((o) =>
      setDrafts(o.filingDrafts.filter((d) => d.kind === kind && d.ruleVersion === 'NHIS-EDI-v078')),
    )
    void service.companyInfo().then((c) =>
      setCompanyMeta({
        name: c.name,
        managementNumber: c.managementNumber,
        address: c.address,
        representative: c.representative,
        telephone: c.telephone,
        occupationCode: c.occupationCode,
        nationalityCode: c.nationalityCode ?? '100',
        impositionCode: c.impositionCode ?? '',
        impositionReasonCode: c.impositionReasonCode ?? '',
      }),
    )
  }, [kind, service])

  useEffect(() => {
    let alive = true
    const latestRun = [...runs].sort((a, b) => b.period.localeCompare(a.period))[0]
    if (!latestRun) {
      setAllEntries([])
      return
    }
    void service
      .entries(latestRun.id)
      .then((list) => {
        if (alive) setAllEntries(list)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [runs, service])

  const entryByEmp = useMemo(() => new Map(allEntries.map((e) => [e.employmentId, e])), [allEntries])

  const latestActiveEventMonth = useMemo(() => {
    const months = employees
      .map((e) => (kind === 'ACQUISITION' ? e.hireDate : e.terminationDate ? nextCalendarDay(e.terminationDate) : ''))
      .filter(Boolean)
      .map((d) => d.slice(0, 7))
      .sort((a, b) => b.localeCompare(a))
    return months[0] ?? period
  }, [employees, kind, period])

  const monthlyRecords = useMemo<MonthlyFilingRecord[]>(() => {
    const map = new Map<string, MonthlyFilingRecord>()
    const empById = new Map(employees.map((e) => [e.employmentId, e]))
    const empByName = new Map(employees.map((e) => [e.name, e]))

    for (const draft of [...drafts].sort((a, b) => b.createdAt.localeCompare(a.createdAt))) {
      for (const raw of draft.rows) {
        const empId = String(raw.employeeId ?? '')
        const name = String(raw.c1 ?? '').trim()
        if (!name && !empId) continue
        const emp = (empId ? empById.get(empId) : undefined) ?? empByName.get(name)
        const key = emp?.employmentId ?? `${draft.period}-${name}`
        if (map.has(key)) continue
        const rawDate = kind === 'ACQUISITION' ? String(raw.c9 ?? '') : String(raw.c4 ?? '')
        const formattedDate =
          rawDate.length === 8
            ? `${rawDate.slice(0, 4)}-${rawDate.slice(4, 6)}-${rawDate.slice(6, 8)}`
            : kind === 'ACQUISITION'
              ? (emp?.hireDate ?? '')
              : emp?.terminationDate
                ? nextCalendarDay(emp.terminationDate)
                : ''
        map.set(key, {
          key,
          employmentId: emp?.employmentId ?? '',
          employeeNumber: emp?.employeeNumber ?? '신고이력',
          name: name || emp?.name || '',
          organizationName: emp?.organizationName ?? '',
          eventDate: formattedDate,
          reportedPeriod: (formattedDate || draft.period).slice(0, 7),
          statusKind: 'SAVED',
          statusLabel: `신고 저장 (${draft.period})`,
          employmentBase: kind === 'ACQUISITION' ? (raw.c26 ?? '') : '',
          healthBase: kind === 'ACQUISITION' ? (raw.c14 ?? '') : '',
          occupationCode: kind === 'ACQUISITION' ? String(raw.c22 ?? emp?.occupationCode ?? '') : '',
          sourceRow: { ...raw },
        })
      }
    }

    for (const e of employees) {
      if (map.has(e.employmentId)) continue
      const eventDate =
        kind === 'ACQUISITION'
          ? e.hireDate
          : e.terminationDate
            ? nextCalendarDay(e.terminationDate)
            : ''
      if (!eventDate) continue
      const evMonth = eventDate.slice(0, 7)
      const isPreScheduled =
        kind === 'ACQUISITION'
          ? e.status === 'PRE_HIRE' || e.hireDate > today
          : Boolean(e.terminationDate && e.terminationDate > today)
      const isPeriodPending = !isPreScheduled && evMonth === period
      const isRecentPending = !isPreScheduled && !isPeriodPending && evMonth === latestActiveEventMonth
      const statusKind: ReportStatusKind = isPreScheduled
        ? 'PRE_SCHEDULED'
        : isPeriodPending
          ? 'PERIOD_PENDING'
          : isRecentPending
            ? 'RECENT_PENDING'
            : 'EXISTING'
      const statusLabel = isPreScheduled
        ? kind === 'ACQUISITION'
          ? '사전 취득예정 (입사 전)'
          : '사전 상실예정 (퇴사 전)'
        : isPeriodPending
          ? kind === 'ACQUISITION'
            ? `${period} 취득 예정`
            : `${period} 상실 예정`
          : isRecentPending
            ? kind === 'ACQUISITION'
              ? `최근 미신고 (${evMonth})`
              : `최근 미신고 (${evMonth})`
            : kind === 'ACQUISITION'
              ? '기존 취득자'
              : '기존 상실자'

      const entry = entryByEmp.get(e.employmentId)
      map.set(e.employmentId, {
        key: e.employmentId,
        employmentId: e.employmentId,
        employeeNumber: e.employeeNumber,
        name: e.name,
        organizationName: e.organizationName,
        eventDate,
        reportedPeriod: evMonth,
        statusKind,
        statusLabel,
        employmentBase: (entry?.employmentInsuranceBaseMonthly ?? Math.round((e.annualSalary || 0) / 12)) || '',
        healthBase: (entry?.healthBaseMonthly ?? Math.round((e.annualSalary || 0) / 12)) || '',
        occupationCode: e.occupationCode ?? companyMeta.occupationCode ?? '',
      })
    }

    return [...map.values()].sort(
      (a, b) => b.eventDate.localeCompare(a.eventDate) || a.employeeNumber.localeCompare(b.employeeNumber),
    )
  }, [companyMeta.occupationCode, drafts, employees, entryByEmp, kind, latestActiveEventMonth, period, today])

  const scheduledRecords = useMemo(
    () =>
      monthlyRecords.filter((rec) =>
        ['PRE_SCHEDULED', 'PERIOD_PENDING', 'RECENT_PENDING'].includes(rec.statusKind),
      ),
    [monthlyRecords],
  )

  const directScheduledCount = useMemo(
    () =>
      monthlyRecords.filter(
        (rec) => rec.statusKind === 'PRE_SCHEDULED' || rec.statusKind === 'PERIOD_PENDING',
      ).length,
    [monthlyRecords],
  )

  const monthOptions = useMemo(() => {
    const counts = new Map<string, number>()
    for (const r of monthlyRecords) {
      if (!r.reportedPeriod) continue
      counts.set(r.reportedPeriod, (counts.get(r.reportedPeriod) ?? 0) + 1)
    }
    if (!counts.has(period)) counts.set(period, 0)
    return [...counts.entries()].sort((a, b) => b[0].localeCompare(a[0]))
  }, [monthlyRecords, period])

  const filteredMonthly = useMemo(() => {
    const q = query.trim().toLowerCase()
    return monthlyRecords.filter((rec) => {
      if (monthFilter !== 'ALL' && rec.reportedPeriod !== monthFilter) return false
      if (statusFilter !== 'ALL' && rec.statusKind !== statusFilter) return false
      if (!q) return true
      return [rec.name, rec.employeeNumber, rec.organizationName, rec.occupationCode, rec.statusLabel, rec.reportedPeriod]
        .join(' ')
        .toLowerCase()
        .includes(q)
    })
  }, [monthFilter, monthlyRecords, query, statusFilter])

  const act = async (fn: () => Promise<void>) => {
    setBusy(true)
    setMessage('')
    try {
      await fn()
    } catch (e) {
      setMessage((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const buildRowFromEmployee = (
    e: EmployeeView,
    entry?: PayrollEntry,
    lossTotals?: { currTotal: number; currMonths: number; prevTotal: number; prevMonths: number },
  ): EdiRow => {
    const r = emptyEdi(kind)
    const fallbackMonthly = Math.round((e.annualSalary || 0) / 12) || ''
    const rawEventDate = kind === 'ACQUISITION' ? e.hireDate : nextCalendarDay(e.terminationDate!)
    const date = rawEventDate.replaceAll('-', '')
    r.employeeId = e.employmentId
    r.c0 = 'YYYY'
    r.c1 = e.name
    if (kind === 'ACQUISITION') {
      r.c3 = e.domesticForeignType === 'DOMESTIC' ? '100' : (companyMeta.nationalityCode || '100')
      r.c5 = '2'
      r.c6 = entry?.pensionBaseMonthly ?? fallbackMonthly
      r.c7 = '2'
      r.c8 = '01'
      r.c9 = date
      r.c10 = '0'
      r.c11 = '0'
      r.c12 = '000'
      r.c13 = companyMeta.name
      r.c14 = entry?.healthBaseMonthly ?? fallbackMonthly
      r.c15 = '00'
      r.c16 = date
      r.c18 = '2'
      for (const k of [21, 30]) r['c' + k] = date
      for (const k of [22, 31]) r['c' + k] = e.occupationCode ?? companyMeta.occupationCode
      for (const k of [23, 32]) r['c' + k] = '40'
      for (const k of [26, 35]) r['c' + k] = entry?.employmentInsuranceBaseMonthly ?? fallbackMonthly
      for (const k of [24, 33]) r['c' + k] = e.employmentType === 'CONTRACT' ? '1' : '2'
      for (const k of [28, 37]) r['c' + k] = companyMeta.impositionCode
      for (const k of [29, 38]) r['c' + k] = companyMeta.impositionReasonCode
    } else {
      r.c3 = companyMeta.telephone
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
    return r
  }

  const computeLossTotals = async (targetPeriod: string) => {
    const lossYear = targetPeriod.slice(0, 4)
    const prevYear = String(Number(lossYear) - 1)
    const lossAgg = new Map<string, { currTotal: number; currMonths: number; prevTotal: number; prevMonths: number }>()
    if (kind !== 'LOSS') return lossAgg
    const relevantRuns = runs.filter(
      (r) => r.status === 'PAID' && (r.period.startsWith(`${lossYear}-`) || r.period.startsWith(`${prevYear}-`)),
    )
    const resultsList: Array<{ period: string; results: PayrollResult[] }> = await Promise.all(
      relevantRuns.map(async (run) => ({ period: run.period, results: await service.results(run.id) })),
    )
    for (const item of resultsList) {
      const isCurr = item.period.startsWith(`${lossYear}-`)
      for (const res of item.results) {
        const prev = lossAgg.get(res.employmentId) ?? { currTotal: 0, currMonths: 0, prevTotal: 0, prevMonths: 0 }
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

  const loadEmployeesIntoWorksheet = async (targets: EmployeeView[], labelPeriod: string) => {
    const company = await service.companyInfo()
    const periodEntries = (
      await Promise.all(runs.filter((r) => r.period === labelPeriod).map((r) => service.entries(r.id)))
    ).flat()
    const lossAgg = await computeLossTotals(labelPeriod)
    const existing = rows.filter((r) => r.c1)
    const additions = targets
      .filter((e) => !existing.some((r) => r.employeeId === e.employmentId))
      .map((e) => {
        const entry = periodEntries.find((x) => x.employmentId === e.employmentId) ?? entryByEmp.get(e.employmentId)
        const r = buildRowFromEmployee(e, entry, lossAgg.get(e.employmentId))
        if (kind === 'ACQUISITION') r.c13 = company.name
        else r.c3 = company.telephone
        return r
      })
    const next = [...existing, ...additions]
    setRows(next.length ? next : [emptyEdi(kind)])
    return additions.length
  }

  const loadScheduledTargets = async () => {
    const savedEmpIds = new Set(drafts.flatMap((d) => d.sourceEmployees))
    const directTargets = employees.filter((e) => {
      if (savedEmpIds.has(e.employmentId)) return false
      if (kind === 'ACQUISITION') {
        return e.status === 'PRE_HIRE' || e.hireDate > today || e.hireDate.startsWith(period)
      }
      return Boolean(
        e.terminationDate && (e.terminationDate > today || e.terminationDate.startsWith(period)),
      )
    })

    if (directTargets.length > 0) {
      const added = await loadEmployeesIntoWorksheet(directTargets, period)
      setMessage(
        kind === 'LOSS'
          ? `신고예정자 ${added}명을 불러왔습니다. (당해/전년도 보수총액·근무개월수 자동 집계)`
          : `신고예정자 ${added}명(선택월 ${period} 및 입사 전 사전신고 대상)을 불러왔습니다.`,
      )
      return
    }

    // No direct target in selected month: switch to SCHEDULED view so HR immediately sees unreported months or can pre-register!
    setViewMode('SCHEDULED')
    setMessage(
      `${period} 기준 신규 ${kind === 'ACQUISITION' ? '입사자 및 사전 입사예정자' : '퇴사자 및 퇴사예정자'}가 0명입니다. 아래 최근 미신고자(${latestActiveEventMonth})를 선택해 불러오거나 사전 신고예정자를 직접 추가할 수 있습니다.`,
    )
  }

  const loadSelectedScheduled = async () => {
    const selectedRecs = scheduledRecords.filter((r) => pickedScheduledKeys.includes(r.key))
    const targetEmps = selectedRecs
      .map((rec) => employees.find((e) => e.employmentId === rec.employmentId))
      .filter((e): e is EmployeeView => Boolean(e))
    if (!targetEmps.length) {
      setMessage('불러올 신고예정자를 먼저 선택하세요.')
      return
    }
    const added = await loadEmployeesIntoWorksheet(targetEmps, selectedRecs[0].reportedPeriod || period)
    setPickedScheduledKeys([])
    setViewMode('EDIT')
    setMessage(`선택한 신고예정자 ${added}명을 신고서 작성 표에 불러왔습니다.`)
  }

  const addQuickPreScheduledRow = () => {
    if (!quickPreName.trim() || !quickPreDate) {
      setMessage('사전 신고할 성명과 예정일을 입력하세요.')
      return
    }
    const r = emptyEdi(kind)
    const pay = Number(quickPrePay.replace(/[^\d]/g, '')) || 0
    const date8 = (kind === 'ACQUISITION' ? quickPreDate : nextCalendarDay(quickPreDate)).replaceAll('-', '')
    r.c0 = 'YYYY'
    r.c1 = quickPreName.trim()
    if (kind === 'ACQUISITION') {
      r.c3 = companyMeta.nationalityCode || '100'
      r.c5 = '2'
      r.c6 = pay || ''
      r.c7 = '2'
      r.c8 = '01'
      r.c9 = date8
      r.c10 = '0'
      r.c11 = '0'
      r.c12 = '000'
      r.c13 = companyMeta.name
      r.c14 = pay || ''
      r.c15 = '00'
      r.c16 = date8
      r.c18 = '2'
      for (const k of [21, 30]) r['c' + k] = date8
      for (const k of [22, 31]) r['c' + k] = companyMeta.occupationCode
      for (const k of [23, 32]) r['c' + k] = '40'
      for (const k of [24, 33]) r['c' + k] = '2'
      for (const k of [26, 35]) r['c' + k] = pay || ''
    } else {
      r.c3 = companyMeta.telephone
      for (const k of [4, 7, 16, 19]) r['c' + k] = date8
      r.c5 = '03'
      r.c6 = '2'
      r.c8 = '01'
      r.c11 = '0'
      r.c14 = '11'
      r.c15 = '개인사정 자진퇴사'
    }
    setRows((prev) => [...prev.filter((x) => x.c1), r])
    setQuickPreName('')
    setViewMode('EDIT')
    setMessage(`${r.c1} (${quickPreDate} 예정) 사전 신고 행을 추가했습니다. '공식 서식 인쇄 (${formShort})'에서 바로 확인·수정할 수 있습니다.`)
  }

  const loadSingleRecordToEditor = async (rec: MonthlyFilingRecord) => {
    const emp = employees.find((e) => e.employmentId === rec.employmentId)
    if (rec.sourceRow) {
      setRows((prev) => {
        const filled = prev.filter((r) => r.c1)
        if (rec.employmentId && filled.some((r) => r.employeeId === rec.employmentId)) return filled
        return [...filled, { ...rec.sourceRow }]
      })
      setViewMode('EDIT')
      setMessage(`${rec.name} (${rec.statusLabel}) 정보를 신고서에 불러왔습니다.`)
      return
    }
    if (!emp) return
    await loadEmployeesIntoWorksheet([emp], rec.reportedPeriod || period)
    setViewMode('EDIT')
    setMessage(`${rec.name} (${rec.reportedPeriod}) 정보를 신고서에 불러왔습니다.`)
  }

  const officialModalHtml = useMemo(() => {
    if (!showOfficialModal) return ''
    return buildEdiPrintableHtml({
      kind,
      companyInfo: {
        name: companyMeta.name,
        businessNumber: '',
        managementNumber: companyMeta.managementNumber,
        address: companyMeta.address,
        representative: companyMeta.representative,
        telephone: companyMeta.telephone,
        occupationCode: companyMeta.occupationCode,
        insuranceCode: 5,
        departureCode: 1,
        leavePolicy: 'FAVORABLE',
      },
      ediRows: rows.filter((r) => r.c1),
      today,
      includeToolbar: false,
    })
  }, [companyMeta, kind, rows, showOfficialModal, today])

  const saveDraft = async () => {
    const filled = rows.filter((r) => r.c1)
    if (!filled.length) throw new Error('성명을 입력하세요.')
    const draft: FilingDraft = {
      id: crypto.randomUUID(),
      kind,
      period,
      createdAt: new Date().toISOString(),
      ruleVersion: 'NHIS-EDI-v078',
      sourceEmployees: filled.map((r) => String(r.employeeId ?? '')).filter(Boolean),
      sourcePayroll: [],
      rows: filled,
      status: 'DRAFT',
      note: '건강보험 EDI 통합 자격 신고 입력자료',
    }
    await service.saveOperation('filingDrafts', draft)
    setDrafts(
      (await service.operations()).filingDrafts.filter(
        (d) => d.kind === kind && d.ruleVersion === 'NHIS-EDI-v078',
      ),
    )
    setMessage('신고 입력자료를 저장했습니다.')
  }

  return (
    <section>
      <div className="ediHeaderBar">
        <div className="ediTitleGroup">
          <div className="ediTitleRow">
            <h3>{title}</h3>
            <a
              className="remPdfLink"
              href={officialFormUrl}
              target="_blank"
              rel="noreferrer"
              title="국민건강보험공단 공식 웹서식 원문 보기"
            >
              <ExternalLink size={12} />
              공단 원문
            </a>
          </div>
          <span className="ediSubtitle">{formCodeText}</span>
        </div>

        <div className="ediSegment" role="tablist" aria-label={`${title} 보기 전환`}>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'EDIT'}
            className={viewMode === 'EDIT' ? 'active' : ''}
            onClick={() => setViewMode('EDIT')}
          >
            <FileEdit size={13} />
            신고서 작성
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'SCHEDULED'}
            className={viewMode === 'SCHEDULED' ? 'active' : ''}
            onClick={() => setViewMode('SCHEDULED')}
          >
            <CalendarClock size={13} />
            신고예정자 ({scheduledRecords.length}명)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'MONTHLY'}
            className={viewMode === 'MONTHLY' ? 'active' : ''}
            onClick={() => setViewMode('MONTHLY')}
          >
            <CalendarDays size={13} />
            월별 신고자 조회 ({monthlyRecords.length}명)
          </button>
        </div>
      </div>

      {viewMode === 'EDIT' && (
        <>
          <div className="ediActionBar">
            <div className="ediActionGroup">
              <MonthPicker
                value={period}
                onChange={(e) => {
                  if (
                    rows.some((r) => r.c1) &&
                    !window.confirm('입력 중인 목록을 비우고 조회월을 변경하시겠습니까?')
                  )
                    return
                  setPeriod(e.target.value)
                  setRows([emptyEdi(kind)])
                  setMessage('')
                }}
              />
              <Button size="sm" variant="outline" disabled={busy} onClick={() => void act(loadScheduledTargets)}>
                <UserRoundPlus size={14} />
                신고예정자 불러오기
              </Button>
              <Button size="sm" variant="outline" onClick={() => setRows([...rows, emptyEdi(kind)])}>
                <Plus size={14} />
                행 추가
              </Button>
            </div>

            <div className="ediActionGroup">
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => void act(() => exportEdi(kind, rows.filter((r) => r.c1)))}
              >
                <Download size={14} />
                엑셀 다운로드
              </Button>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => upload.current?.click()}>
                <Upload size={14} />
                엑셀 업로드
              </Button>
              <span className="ediActionDivider" aria-hidden="true" />
              <Button size="sm" variant="outline" onClick={() => setShowOfficialModal(true)}>
                <Printer size={14} />
                공식 서식 인쇄 ({formShort})
              </Button>
              <Button size="sm" variant="default" disabled={busy} onClick={() => void act(saveDraft)}>
                <Save size={14} />
                저장
              </Button>
            </div>

            <input
              hidden
              type="file"
              ref={upload}
              accept=".xlsx"
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.currentTarget.value = ''
                if (file)
                  void act(async () => {
                    setRows(await readEdi(file, kind))
                    setMessage('엑셀 목록을 불러왔습니다.')
                  })
              }}
            />
          </div>

          {directScheduledCount === 0 && !rows.some((r) => r.c1) && (
            <div className="ediEmptyNotice">
              <span>
                현재 조회월(<strong>{period}</strong>) 및 향후 사전 {kind === 'ACQUISITION' ? '입사예정자' : '퇴사예정자'}는{' '}
                <strong>0명</strong>입니다. 최근 미신고자({latestActiveEventMonth})를 확인하거나 입사 전 사전 취득신고를
                등록할 수 있습니다.
              </span>
              <div className="ediActionGroup">
                <Button size="sm" variant="outline" onClick={() => setViewMode('SCHEDULED')}>
                  신고예정자 확인 ({scheduledRecords.length}명)
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setMonthFilter(latestActiveEventMonth)
                    setViewMode('MONTHLY')
                  }}
                >
                  {latestActiveEventMonth} 월별 조회
                </Button>
              </div>
            </div>
          )}

          {message && <p role="status">{message}</p>}

          <ScrollTable>
            <table>
              <thead>
                <tr>
                  {fields.map((c) => (
                    <th key={c.key}>{c.label}</th>
                  ))}
                  <th>삭제</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i}>
                    {fields.map((c) => (
                      <td key={c.key}>
                        <Input
                          aria-label={`${i + 1}행 ${c.label}`}
                          value={r[c.key] ?? ''}
                          onChange={(e) =>
                            setRows((v) =>
                              v.map((x, j) => (i === j ? { ...x, [c.key]: e.target.value } : x)),
                            )
                          }
                        />
                      </td>
                    ))}
                    <td>
                      <Button
                        size="sm"
                        variant="outline"
                        aria-label={`${r.c1 || i + 1} 신고행 삭제`}
                        onClick={() =>
                          setRows((v) => (v.length === 1 ? [emptyEdi(kind)] : v.filter((_, j) => j !== i)))
                        }
                      >
                        <Trash2 size={14} />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollTable>

          <details style={{ marginTop: 10 }}>
            <summary>저장한 입력자료 ({drafts.filter((d) => d.period === period).length}건)</summary>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
              {drafts
                .filter((d) => d.period === period)
                .map((d) => (
                  <Button key={d.id} size="sm" variant="outline" onClick={() => setRows(d.rows)}>
                    {d.createdAt.slice(0, 16).replace('T', ' ')} · {d.rows.length}명
                  </Button>
                ))}
            </div>
          </details>
        </>
      )}

      {viewMode === 'SCHEDULED' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="ediActionBar">
            <div className="ediActionGroup">
              <strong style={{ fontSize: 12.5 }}>
                {kind === 'ACQUISITION' ? '사전 입사예정자 즉시 추가 (입사일 기준 미리 신고)' : '퇴사예정자 즉시 추가'}
              </strong>
              <Input
                aria-label="사전 신고 성명"
                placeholder="성명"
                value={quickPreName}
                onChange={(e) => setQuickPreName(e.target.value)}
                style={{ width: 120 }}
              />
              <Input
                type="date"
                aria-label="사전 신고 예정일"
                value={quickPreDate}
                onChange={(e) => setQuickPreDate(e.target.value)}
                style={{ width: 145 }}
              />
              {kind === 'ACQUISITION' && (
                <CurrencyInput
                  variant="box"
                  nullable
                  aria-label="사전 신고 보수월액"
                  placeholder="보수월액(원)"
                  value={quickPrePay}
                  onValueChange={(v) => setQuickPrePay(v === null ? '' : String(v))}
                  style={{ width: 132 }}
                />
              )}
              <Button size="sm" variant="outline" onClick={addQuickPreScheduledRow}>
                <Plus size={14} />
                사전신고 행 추가
              </Button>
            </div>
            <div className="ediActionGroup">
              <Button
                size="sm"
                variant="default"
                disabled={busy || pickedScheduledKeys.length === 0}
                onClick={() => void act(loadSelectedScheduled)}
              >
                <UserRoundPlus size={14} />
                선택 {pickedScheduledKeys.length}명 신고서에 불러오기
              </Button>
            </div>
          </div>

          {message && <p role="status">{message}</p>}

          <ScrollTable>
            <table>
              <thead>
                <tr>
                  <th style={{ width: 38 }}>
                    <input
                      type="checkbox"
                      aria-label="신고예정자 전체 선택"
                      checked={
                        scheduledRecords.length > 0 &&
                        scheduledRecords.every((r) => pickedScheduledKeys.includes(r.key))
                      }
                      onChange={(e) =>
                        setPickedScheduledKeys(e.target.checked ? scheduledRecords.map((r) => r.key) : [])
                      }
                    />
                  </th>
                  <th>사번</th>
                  <th>성명</th>
                  <th>소속</th>
                  <th>{dateLabel}</th>
                  <th>예정 구분</th>
                  <th>보수월액(고용/건강)</th>
                  <th>직종코드</th>
                  <th>작업</th>
                </tr>
              </thead>
              <tbody>
                {scheduledRecords.length === 0 ? (
                  <tr>
                    <td colSpan={9} style={{ textAlign: 'center', padding: 20, color: '#64748b' }}>
                      현재 대기 중인 신고예정자가 없습니다. 상단 입력란에서 입사/퇴사 예정자를 바로 추가할 수 있습니다.
                    </td>
                  </tr>
                ) : (
                  scheduledRecords.map((rec) => (
                    <tr key={rec.key}>
                      <td>
                        <input
                          type="checkbox"
                          aria-label={`${rec.name} 선택`}
                          checked={pickedScheduledKeys.includes(rec.key)}
                          onChange={(e) =>
                            setPickedScheduledKeys((prev) =>
                              e.target.checked ? [...prev, rec.key] : prev.filter((k) => k !== rec.key),
                            )
                          }
                        />
                      </td>
                      <td>{rec.employeeNumber}</td>
                      <td>
                        <strong>{rec.name}</strong>
                      </td>
                      <td>{rec.organizationName || '—'}</td>
                      <td>{rec.eventDate || '—'}</td>
                      <td>
                        <span
                          className={`status ${
                            rec.statusKind === 'PRE_SCHEDULED'
                              ? 'active'
                              : rec.statusKind === 'PERIOD_PENDING'
                                ? 'leave'
                                : 'terminated'
                          }`}
                        >
                          {rec.statusLabel}
                        </span>
                      </td>
                      <td>
                        {rec.employmentBase || rec.healthBase
                          ? `${Number(rec.employmentBase || 0).toLocaleString()} / ${Number(rec.healthBase || 0).toLocaleString()}원`
                          : '—'}
                      </td>
                      <td>{rec.occupationCode || '—'}</td>
                      <td>
                        <Button size="sm" variant="outline" onClick={() => void act(() => loadSingleRecordToEditor(rec))}>
                          신고서 불러오기
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </ScrollTable>
        </div>
      )}

      {viewMode === 'MONTHLY' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="ediActionBar">
            <div className="ediActionGroup">
              <NativeSelect
                aria-label="월별 신고 조회월"
                value={monthFilter}
                onChange={(e) => setMonthFilter(e.target.value)}
                style={{ width: 175 }}
              >
                <option value="ALL">전체 월 ({monthlyRecords.length}명)</option>
                {monthOptions.map(([ym, cnt]) => (
                  <option key={ym} value={ym}>
                    {ym} ({cnt}명)
                  </option>
                ))}
              </NativeSelect>
              <NativeSelect
                aria-label="신고 상태 필터"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'ALL' | ReportStatusKind)}
                style={{ width: 175 }}
              >
                <option value="ALL">모든 상태</option>
                <option value="PRE_SCHEDULED">사전 예정 (입사·퇴사 전)</option>
                <option value="PERIOD_PENDING">당월 신고예정</option>
                <option value="RECENT_PENDING">최근 미신고</option>
                <option value="SAVED">신고 저장 완료</option>
                <option value="EXISTING">기존 완료</option>
              </NativeSelect>
              <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
                <Search size={14} style={{ position: 'absolute', left: 10, color: '#64748b' }} />
                <Input
                  aria-label="월별 신고자 검색"
                  placeholder="성명·사번·부서·직종코드"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  style={{ paddingLeft: 30, width: 210 }}
                />
              </div>
            </div>
            <span style={{ fontSize: 12.5, color: '#64748b' }}>
              조회 결과 <strong>{filteredMonthly.length}명</strong>
            </span>
          </div>

          {message && <p role="status">{message}</p>}

          <ScrollTable>
            <table>
              <thead>
                <tr>
                  <th>귀속월</th>
                  <th>사번</th>
                  <th>성명</th>
                  <th>소속</th>
                  <th>{dateLabel}</th>
                  <th>신고 상태</th>
                  <th>보수월액(고용/건강)</th>
                  <th>직종코드</th>
                  <th>작업</th>
                </tr>
              </thead>
              <tbody>
                {filteredMonthly.length === 0 ? (
                  <tr>
                    <td colSpan={9} style={{ textAlign: 'center', padding: 20, color: '#64748b' }}>
                      선택한 월({monthFilter})에 해당하는 신고 대상자가 없습니다. 상단 월별 드롭다운에서 다른 월을 선택해
                      확인하세요.
                    </td>
                  </tr>
                ) : (
                  filteredMonthly.map((rec) => (
                    <tr key={rec.key}>
                      <td>{rec.reportedPeriod || '—'}</td>
                      <td>{rec.employeeNumber}</td>
                      <td>
                        <strong>{rec.name}</strong>
                      </td>
                      <td>{rec.organizationName || '—'}</td>
                      <td>{rec.eventDate || '—'}</td>
                      <td>
                        <span
                          className={`status ${
                            rec.statusKind === 'SAVED' || rec.statusKind === 'PRE_SCHEDULED'
                              ? 'active'
                              : rec.statusKind === 'PERIOD_PENDING' || rec.statusKind === 'RECENT_PENDING'
                                ? 'leave'
                                : 'terminated'
                          }`}
                        >
                          {rec.statusLabel}
                        </span>
                      </td>
                      <td>
                        {rec.employmentBase || rec.healthBase
                          ? `${Number(rec.employmentBase || 0).toLocaleString()} / ${Number(rec.healthBase || 0).toLocaleString()}원`
                          : '—'}
                      </td>
                      <td>{rec.occupationCode || '—'}</td>
                      <td>
                        <Button size="sm" variant="outline" onClick={() => void act(() => loadSingleRecordToEditor(rec))}>
                          신고서 불러오기
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </ScrollTable>
        </div>
      )}

      {showOfficialModal && (
        <Modal className="modalBackdrop" onClose={() => setShowOfficialModal(false)}>
          <div className="panel ediOfficialModal" role="dialog" aria-label={`${title} 공식 서식 작성 및 인쇄`}>
            <div className="ediOfficialModalHead">
              <div>
                <h4 style={{ margin: 0 }}>
                  {title} 공식 서식 ({formShort}) — 직접 입력·인쇄
                </h4>
                <small style={{ color: '#64748b', fontSize: 12 }}>
                  국민건강보험공단 공식 원문 서식 그대로 표시됩니다. 빈칸이나 수정할 항목을 클릭해 직접 입력한 뒤 바로
                  인쇄(PDF 저장)하세요.
                </small>
              </div>
              <div className="ediActionGroup">
                <Button size="sm" variant="default" onClick={() => officialFrameRef.current?.print()}>
                  <Printer size={14} />
                  바로 인쇄 / PDF 저장
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    officialFrameRef.current?.downloadHtml(
                      `${kind === 'ACQUISITION' ? '별지제6호_자격취득신고서' : '별지제8호_자격상실신고서'}_${period}.html`,
                    )
                    setMessage(`입력 가능한 ${formShort} 공식 서식 HTML을 저장했습니다.`)
                  }}
                >
                  <Download size={14} />
                  작성본 HTML 저장
                </Button>
                <Button size="sm" variant="ghost" aria-label="닫기" onClick={() => setShowOfficialModal(false)}>
                  <X size={16} />
                </Button>
              </div>
            </div>
            <NhisOfficialFormFrame
              ref={officialFrameRef}
              title={`${title} (${formShort})`}
              html={officialModalHtml}
              height={680}
            />
          </div>
        </Modal>
      )}
    </section>
  )
}
