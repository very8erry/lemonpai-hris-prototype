import {currentDepartures} from './departure'
import { InsuranceWorksheet } from './InsuranceWorksheet'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Trash2,
  UserRoundCheck,
  UserRoundMinus,
  UserRoundPlus,
  X,
} from 'lucide-react'
import type {
  Dependent,
  EmployeeView,
  PayrollEntry,
  PayrollResult,
  PayrollRun,
} from '../../domain/types'
import type { FilingDraft } from '../operations/operations'
import type { PayrollService } from './payrollService'
import { seoulDate, type CompanyInfo } from './companyInfo'
import { exportEdi } from './ediFiling'
import { Button } from '../../components/ui/button'
import { CurrencyInput } from '../../components/ui/CurrencyInput'
import { Input } from '../../components/ui/input'
import { Modal } from '../../components/ui/modal'
import { NativeSelect } from '../../components/ui/native-select'
import { MonthPicker } from '../../components/MonthPicker'
import { ScrollTable } from '../../components/ScrollTable'
import { WorkbookActions } from '../../components/WorkbookActions'
import {
  buildDependentsTableRows,
  buildEdiLabeledRowFromEmployee,
  buildPreScheduledLabeledRow,
  computeLossRemunerationTotals,
  computeMonthlyFilingStatus,
  labeledRowsToEdiRows,
  PAGE_ROW_CAPACITY,
  pageCountForForm,
  parseUploadedFormRows,
  type FilingPersonStatus,
} from './nhisInsuranceFiling'
import {
  autoBuildNhisForm,
  buildNhisPrintableHtml,
  formMeta,
  nhisFormCatalog,
  type NhisFormDraftState,
  type NhisFormId,
} from './nhisWebForms'
import { NhisOfficialFormFrame, type NhisOfficialFormFrameHandle } from './NhisOfficialFormFrame'

const groups: Array<'가입자·자격' | '보수·정산' | '사업장·대표자'> = [
  '가입자·자격',
  '보수·정산',
  '사업장·대표자',
]

type StatusDrawerKey = 'ACQ_DONE' | 'LOSS_DONE' | 'ACQ_PENDING' | 'LOSS_PENDING' | null

function detectInitialPeriod(employees: EmployeeView[], today: string): string {
  const curMonth = today.slice(0, 7)
  const hasCurrentEvents = employees.some(
    (e) =>
      e.hireDate.startsWith(curMonth) ||
      e.status === 'PRE_HIRE' ||
      e.hireDate > today ||
      (e.terminationDate && (e.terminationDate.startsWith(curMonth) || e.terminationDate > today)),
  )
  if (hasCurrentEvents) return curMonth
  const months = employees
    .flatMap((e) => [e.hireDate?.slice(0, 7), e.terminationDate?.slice(0, 7)])
    .filter((m): m is string => Boolean(m && /^\d{4}-\d{2}$/.test(m)))
    .sort((a, b) => b.localeCompare(a))
  return months[0] ?? curMonth
}

export function NhisWebFormsPanel({
  employees,
  runs,
  service,
  initialFormId = 'ACQUISITION',
  initialSeparation = false,
}: {
  employees: EmployeeView[]
  runs: PayrollRun[]
  service: PayrollService
  onJumpEdi?: (kind: 'ACQUISITION' | 'LOSS') => void
  initialFormId?: NhisFormId
  initialSeparation?: boolean
}) {
  const today = seoulDate()
  const [separation, setSeparation] = useState(initialSeparation)
  const [visitedSeparation, setVisitedSeparation] = useState(initialSeparation)
  function showSeparation(enabled: boolean) {
    if (enabled) setVisitedSeparation(true)
    setSeparation(enabled)
  }
  const [activeId, selectNhis] = useState<NhisFormId>(initialFormId)
  function setActiveId(id: NhisFormId) {
    showSeparation(false)
    selectNhis(id)
  }
  const [selectedPeriod, setSelectedPeriod] = useState<string>(() =>
    detectInitialPeriod(employees, today),
  )
  const [selectedEmpId, setSelectedEmpId] = useState<string>(employees[0]?.employmentId ?? '')
  const [draft, setDraft] = useState<NhisFormDraftState | null>(null)
  const [allDrafts, setAllDrafts] = useState<FilingDraft[]>([])
  const [companyInfo, setCompanyInfo] = useState<CompanyInfo | null>(null)
  const [latestEntries, setLatestEntries] = useState<PayrollEntry[]>([])
  const [dependents, setDependents] = useState<Dependent[]>([])
  const [editorMode, setEditorMode] = useState<'OFFICIAL' | 'TABLE'>('OFFICIAL')
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [openStatusKey, setOpenStatusKey] = useState<StatusDrawerKey>(null)
  const [pendingModalKind, setPendingModalKind] = useState<
    'ACQUISITION' | 'ACQUISITION_WITH_DEP' | 'LOSS' | null
  >(null)
  const [pickedIds, setPickedIds] = useState<string[]>([])
  const [quickPreName, setQuickPreName] = useState('')
  const [quickPreDate, setQuickPreDate] = useState(today)
  const [quickPrePay, setQuickPrePay] = useState('3500000')
  const [renderNonce, setRenderNonce] = useState(0)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const frameRef = useRef<NhisOfficialFormFrameHandle>(null)
  const skipNextAutoRef = useRef(false)

  const meta = formMeta(activeId)
  const isEdiForm = activeId === 'ACQUISITION' || activeId === 'LOSS'
  const isAcqForm = activeId === 'ACQUISITION' || activeId === 'ACQUISITION_WITH_DEP'
  const needsEmployeePicker = ['DEPENDENT', 'ACQUISITION_WITH_DEP', 'INFO_CHANGE'].includes(activeId)
  const pageCapacity = PAGE_ROW_CAPACITY[activeId]
  const totalPages = draft ? pageCountForForm(activeId, draft.rows.length) : 1

  const entryByEmp = useMemo(
    () => new Map(latestEntries.map((e) => [e.employmentId, e])),
    [latestEntries],
  )

  const refreshMetadata = useCallback(async () => {
    const [ops, comp, deps, allRuns] = await Promise.all([
      service.operations(),
      service.companyInfo(),
      service.dependents(),
      runs.length ? Promise.resolve(runs) : service.runs(),
    ])
    setAllDrafts(ops.filingDrafts)
    setCompanyInfo(comp)
    setDependents(deps)
    const latestRun = [...allRuns].sort((a, b) => b.period.localeCompare(a.period))[0]
    if (latestRun) {
      setLatestEntries(await service.entries(latestRun.id))
    } else {
      setLatestEntries([])
    }
    return { ops, comp, deps, allRuns }
  }, [runs, service])

  const monthlyStatus = useMemo(
    () =>
      computeMonthlyFilingStatus({
        period: selectedPeriod,
        employees,
        drafts: allDrafts,
        today,
        entriesByEmp: entryByEmp,
      }),
    [allDrafts, employees, entryByEmp, selectedPeriod, today],
  )

  const savedDraftsForActive = useMemo(() => {
    return allDrafts
      .filter((d) => {
        if (activeId === 'ACQUISITION' || activeId === 'LOSS') {
          return d.kind === activeId && d.ruleVersion === 'NHIS-EDI-v078'
        }
        return d.kind === 'NHIS_WEB_FORM' && d.ruleVersion === `NHIS-${activeId}`
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }, [activeId, allDrafts])

  const syncFromOfficialFrame = useCallback(
    (base: NhisFormDraftState | null): NhisFormDraftState | null => {
      if (!base) return null
      if (editorMode === 'OFFICIAL' && frameRef.current) {
        return frameRef.current.extractDraft(base)
      }
      return base
    },
    [editorMode],
  )

  const populate = useCallback(
    async (
      targetFormId: NhisFormId,
      options?: {
        empId?: string
        targetEmployees?: EmployeeView[]
        targetPeriod?: string
      },
    ) => {
      setBusy(true)
      try {
        const { comp, deps, allRuns } = await refreshMetadata()
        const leaves = await service.leaveCases()
        const entriesByRun = new Map<string, PayrollEntry[]>()
        const resultsByRun = new Map<string, PayrollResult[]>()

        if (
          targetFormId === 'REMUNERATION_NOTICE' ||
          targetFormId === 'SALARY_CHANGE' ||
          targetFormId === 'ACQUISITION' ||
          targetFormId === 'LOSS'
        ) {
          await Promise.all(
            allRuns.map(async (run) => {
              const [ent, res] = await Promise.all([
                service.entries(run.id),
                targetFormId === 'REMUNERATION_NOTICE' || targetFormId === 'LOSS'
                  ? service.results(run.id)
                  : Promise.resolve([]),
              ])
              entriesByRun.set(run.id, ent)
              resultsByRun.set(run.id, res)
            }),
          )
        }

        const effectivePeriod = options?.targetPeriod ?? selectedPeriod
        const lossTotalsByEmp =
          targetFormId === 'LOSS' && options?.targetEmployees?.length
            ? await computeLossRemunerationTotals(allRuns, service, effectivePeriod)
            : undefined

        const built = autoBuildNhisForm({
          formId: targetFormId,
          companyInfo: comp,
          employees,
          runs: allRuns,
          entriesByRun,
          resultsByRun,
          leaves,
          today,
          selectedEmployeeId: options?.empId || selectedEmpId || employees[0]?.employmentId,
          dependents: deps,
          targetPeriod: effectivePeriod,
          targetEmployees: targetFormId==='LOSS'&&options?.targetEmployees?await currentDepartures(service,options.targetEmployees):options?.targetEmployees,
          lossTotalsByEmp,
        })
        setDraft(built)
        setRenderNonce((n) => n + 1)
        setMessage(built.autoNote)
      } catch (e) {
        setMessage((e as Error).message)
      } finally {
        setBusy(false)
      }
    },
    [employees, refreshMetadata, selectedEmpId, selectedPeriod, service, today],
  )

  useEffect(() => {
    void refreshMetadata()
  }, [refreshMetadata])

  useEffect(() => {
    if (skipNextAutoRef.current) {
      skipNextAutoRef.current = false
      return
    }
    setEditorMode('OFFICIAL')
    void populate(activeId, { empId: selectedEmpId })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId, service])

  const officialHtml = useMemo(() => {
    if (!draft) return ''
    return buildNhisPrintableHtml(draft, { includeToolbar: false })
  }, [draft])

  const handleModeSwitch = (next: 'OFFICIAL' | 'TABLE') => {
    if (next === editorMode) return
    if (editorMode === 'OFFICIAL' && draft && frameRef.current) {
      const synced = frameRef.current.extractDraft(draft)
      setDraft(synced)
    }
    if (next === 'OFFICIAL') {
      setRenderNonce((n) => n + 1)
    }
    setEditorMode(next)
  }

  const handlePrint = () => {
    if (editorMode === 'OFFICIAL' && frameRef.current) {
      frameRef.current.print()
      return
    }
    if (!draft) return
    const html = buildNhisPrintableHtml(draft, { includeToolbar: true })
    const win = window.open('', '_blank')
    if (win) {
      win.document.write(html)
      win.document.close()
      win.focus()
      setTimeout(() => win.print(), 250)
    }
  }

  const handleDownloadHtml = () => {
    if (!draft) return
    const synced = syncFromOfficialFrame(draft) ?? draft
    const filename = `${meta.shortTitle.replaceAll(' ', '_')}_${synced.filingDate}.html`
    if (editorMode === 'OFFICIAL' && frameRef.current) {
      frameRef.current.downloadHtml(filename)
    } else {
      const html = buildNhisPrintableHtml(synced, { includeToolbar: true })
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    }
    const pageMsg =
      totalPages > 1 ? ` (총 ${synced.rows.length}건 · ${totalPages}페이지 자동 분할)` : ''
    setMessage(
      `입력 가능한 공식 서식 HTML을 저장했습니다.${pageMsg} 브라우저에서 열어 수정·인쇄(PDF 저장)할 수 있습니다.`,
    )
  }

  const handleExportEdi = async () => {
    if (!draft || !isEdiForm) return
    const synced = syncFromOfficialFrame(draft) ?? draft
    const filled = synced.rows.filter((r) => String(r['공통 · 성명'] ?? '').trim())
    if (!filled.length) {
      setMessage('EDI 엑셀로 내보낼 인원 행이 없습니다. 예정자를 불러오거나 명세 표에 입력하세요.')
      return
    }
    setBusy(true)
    try {
      const ediRows = labeledRowsToEdiRows(activeId, filled, employees)
      await exportEdi(activeId, ediRows, false)
      setDraft(synced)
      setMessage(
        `${meta.shortTitle} EDI 신고용 엑셀(${ediRows.length}명) 검증 및 내보내기를 완료했습니다.`,
      )
    } catch (e) {
      setMessage((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const handleSave = async () => {
    if (!draft) return
    const synced = syncFromOfficialFrame(draft) ?? draft
    setBusy(true)
    try {
      const validIds = new Set(employees.map((e) => e.employmentId))
      const empByName = new Map(employees.map((e) => [e.name, e]))

      let payload: FilingDraft
      if (activeId === 'ACQUISITION' || activeId === 'LOSS') {
        const filled = synced.rows.filter((r) => String(r['공통 · 성명'] ?? '').trim())
        if (!filled.length) {
          throw new Error('저장할 신고 대상자의 성명을 입력하거나 예정자를 불러오세요.')
        }
        const ediRows = labeledRowsToEdiRows(activeId, filled, employees)
        const sourceEmployeeIds = [
          ...new Set(
            [
              ...synced.sourceEmployeeIds,
              ...ediRows.map((r) => String(r.employeeId ?? '')),
              ...filled.map(
                (r) => empByName.get(String(r['공통 · 성명'] ?? '').trim())?.employmentId ?? '',
              ),
            ].filter((id) => validIds.has(id)),
          ),
        ]
        payload = {
          id: crypto.randomUUID(),
          kind: activeId,
          period: selectedPeriod,
          createdAt: new Date().toISOString(),
          ruleVersion: 'NHIS-EDI-v078',
          sourceEmployees: sourceEmployeeIds,
          sourcePayroll: [],
          rows: ediRows,
          status: 'DRAFT',
          note: `${meta.title} (${meta.formCode}) 통합 민원서식 저장본`,
        }
      } else {
        const subName = String(synced.fields.subscriberName ?? '').trim()
        const subEmpId = empByName.get(subName)?.employmentId ?? ''
        const sourceEmployeeIds = [
          ...new Set([...synced.sourceEmployeeIds, subEmpId].filter((id) => validIds.has(id))),
        ]
        payload = {
          id: crypto.randomUUID(),
          kind: 'NHIS_WEB_FORM',
          period: selectedPeriod,
          createdAt: new Date().toISOString(),
          ruleVersion: `NHIS-${synced.formId}`,
          sourceEmployees: sourceEmployeeIds,
          sourcePayroll: [],
          rows: [{ 구분: '양식기본정보', ...synced.fields }, ...synced.rows.map((r) => ({ ...r }))],
          status: 'DRAFT',
          note: `${meta.title} (${meta.formCode}) 공단 공식서식 저장본`,
        }
      }

      await service.saveOperation('filingDrafts', payload)
      const ops = await service.operations()
      setAllDrafts(ops.filingDrafts)
      setDraft(synced)
      const converted =
        activeId === 'ACQUISITION' || activeId === 'ACQUISITION_WITH_DEP' || activeId === 'LOSS'
          ? ` (신고예정자 → 기신고자 상태 반영 · 대상 ${payload.sourceEmployees.length}명)`
          : ''
      setMessage(`${meta.title} 작성 내용을 저장했습니다.${converted}`)
    } catch (e) {
      setMessage((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const openPendingModal = (targetKind: 'ACQUISITION' | 'ACQUISITION_WITH_DEP' | 'LOSS') => {
    const list =
      targetKind === 'LOSS' ? monthlyStatus.lossPending : monthlyStatus.acqPending
    setPendingModalKind(targetKind)
    setPickedIds(list.map((p) => p.employmentId).filter(Boolean))
  }

  const applyPendingSelection = async (
    targetKind: 'ACQUISITION' | 'ACQUISITION_WITH_DEP' | 'LOSS',
    chosenEmpIds: string[],
  ) => {
    showSeparation(false)
    let targetEmps = employees.filter((e) => chosenEmpIds.includes(e.employmentId))
    if (!targetEmps.length) {
      setMessage('불러올 대상자를 1명 이상 선택하세요.')
      return
    }
    setBusy(true)
    try {
      const comp = companyInfo ?? (await service.companyInfo())
      const allRuns = runs.length ? runs : await service.runs()
      const deps = dependents.length ? dependents : await service.dependents()

      if (targetKind === 'ACQUISITION_WITH_DEP') {
        const primary = targetEmps[0]
        setSelectedEmpId(primary.employmentId)
        if (activeId !== targetKind) {
          skipNextAutoRef.current = true
          setActiveId(targetKind)
        }
        const leaves = await service.leaveCases()
        const built = autoBuildNhisForm({
          formId: 'ACQUISITION_WITH_DEP',
          companyInfo: comp,
          employees,
          runs: allRuns,
          entriesByRun: new Map(),
          resultsByRun: new Map(),
          leaves,
          today,
          selectedEmployeeId: primary.employmentId,
          dependents: deps,
          targetPeriod: selectedPeriod,
        })
        const depRows = buildDependentsTableRows(primary, deps, 'ACQUISITION_WITH_DEP', today)
        if (depRows.length) {
          built.rows = depRows
        }
        setDraft(built)
        setRenderNonce((n) => n + 1)
        setEditorMode('OFFICIAL')
        setPendingModalKind(null)
        setOpenStatusKey(null)
        setMessage(
          `가입예정자 ${primary.name} (${primary.hireDate}) 정보를 피부양자 동시 취득신고서(별지 제6호 부속)에 자동 작성했습니다.`,
        )
        return
      }

      if(targetKind==='LOSS')targetEmps=await currentDepartures(service,targetEmps)
      const lossTotals =
        targetKind === 'LOSS'
          ? await computeLossRemunerationTotals(allRuns, service, selectedPeriod)
          : undefined
      const newRows = targetEmps.map((emp) =>
        buildEdiLabeledRowFromEmployee({
          kind: targetKind,
          employee: emp,
          companyInfo: comp,
          entry: entryByEmp.get(emp.employmentId),
          lossTotals: lossTotals?.get(emp.employmentId),
        }),
      )

      const isSwitchingForm = activeId !== targetKind
      if (isSwitchingForm) {
        skipNextAutoRef.current = true
        setActiveId(targetKind)
      }

      const leaves = await service.leaveCases()
      const baseBuilt = autoBuildNhisForm({
        formId: targetKind,
        companyInfo: comp,
        employees,
        runs: allRuns,
        entriesByRun: new Map(),
        resultsByRun: new Map(),
        leaves,
        today,
        targetPeriod: selectedPeriod,
        targetEmployees: targetEmps,
        lossTotalsByEmp: lossTotals,
      })

      // Merge cleanly with any existing non-blank rows if staying on the same form
      if (!isSwitchingForm && draft && draft.formId === targetKind) {
        const existingFilled = (syncFromOfficialFrame(draft) ?? draft).rows.filter((r) =>
          String(r['공통 · 성명'] ?? '').trim(),
        )
        const existingIds = new Set(existingFilled.map((r) => r._empId).filter(Boolean))
        const existingNames = new Set(
          existingFilled.map((r) => String(r['공통 · 성명'] ?? '').trim()),
        )
        const dedupedNew = newRows.filter(
          (r) => r._empId ? !existingIds.has(r._empId) : !existingNames.has(String(r['공통 · 성명'] ?? '').trim()),
        )
        // Re-importing a selected departure refreshes only its linked reason fields.
        const merged = [...existingFilled.map(row=>{
          const fresh=targetKind==='LOSS'&&row._empId?newRows.find(n=>n._empId===row._empId):undefined
          if(!fresh)return row
          return {...row,...Object.fromEntries(['고용보험 · 구체적 상실사유','고용보험 · 상실사유'].map(k=>[k,fresh[k]??'']))}
        }), ...dedupedNew]
        baseBuilt.rows = merged.length ? merged : newRows
        baseBuilt.sourceEmployeeIds = [
          ...new Set([...draft.sourceEmployeeIds, ...targetEmps.map((e) => e.employmentId)]),
        ]
      }

      setDraft(baseBuilt)
      setRenderNonce((n) => n + 1)
      setPendingModalKind(null)
      setOpenStatusKey(null)
      const pagesCount = pageCountForForm(targetKind, baseBuilt.rows.length)
      const splitNote = pagesCount > 1 ? ` · 공식 서식 ${pagesCount}페이지 자동 분할` : ''
      setMessage(
        `${selectedPeriod} ${targetKind === 'LOSS' ? '상실예정자' : '가입예정자'} ${targetEmps.length}명을 명세 표와 공식 서식에 자동 작성했습니다.${splitNote}`,
      )
    } catch (e) {
      setMessage((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const handleQuickPreAdd = async () => {
    if (!pendingModalKind || !quickPreName.trim() || !quickPreDate) {
      setMessage('사전 신고할 성명과 예정일을 입력하세요.')
      return
    }
    const comp = companyInfo ?? (await service.companyInfo())
    const targetKind = pendingModalKind === 'LOSS' ? 'LOSS' : 'ACQUISITION'
    const pay = Number(quickPrePay.replace(/[^\d]/g, '')) || 0
    const row = buildPreScheduledLabeledRow({
      kind: targetKind,
      name: quickPreName.trim(),
      eventDate: quickPreDate,
      monthlyPay: pay,
      companyInfo: comp,
    })
    const leaves = await service.leaveCases()
    const isSwitching = activeId !== targetKind
    if (isSwitching) {
      skipNextAutoRef.current = true
      setActiveId(targetKind)
    }
    const base =
      !isSwitching && draft && draft.formId === targetKind
        ? (syncFromOfficialFrame(draft) ?? draft)
        : autoBuildNhisForm({
            formId: targetKind,
            companyInfo: comp,
            employees,
            runs,
            entriesByRun: new Map(),
            resultsByRun: new Map(),
            leaves,
            today,
            targetPeriod: selectedPeriod,
          })
    const existingFilled = base.rows.filter((r) => String(r['공통 · 성명'] ?? '').trim())
    setDraft({ ...base, rows: [...existingFilled, row] })
    setRenderNonce((n) => n + 1)
    setQuickPreName('')
    setPendingModalKind(null)
    setMessage(
      `${row['공통 · 성명']} (${quickPreDate} 예정) 사전 신고 행을 명세 표 및 공식 서식에 추가했습니다.`,
    )
  }

  const handleLoadSavedDraft = (saved: FilingDraft) => {
    if (!draft) return
    if (activeId === 'ACQUISITION' || activeId === 'LOSS') {
      const parsed = parseUploadedFormRows({
        rawRows: saved.rows,
        formId: activeId,
        tableHeaders: draft.tableHeaders,
        employees,
      })
      setDraft({
        ...draft,
        rows: parsed.rows.length
          ? parsed.rows
          : [Object.fromEntries(draft.tableHeaders.map((h) => [h, '']))],
        sourceEmployeeIds: parsed.matchedEmployeeIds.length
          ? parsed.matchedEmployeeIds
          : saved.sourceEmployees,
      })
    } else {
      const infoRow = saved.rows.find((r) => r['구분'] === '양식기본정보')
      const bodyRows = saved.rows.filter((r) => r['구분'] !== '양식기본정보')
      const nextFields = { ...draft.fields }
      if (infoRow) {
        for (const [k, v] of Object.entries(infoRow)) {
          if (k === '구분') continue
          nextFields[k] = String(v ?? '')
        }
      }
      setDraft({
        ...draft,
        fields: nextFields,
        rows: bodyRows.map((r) =>
          Object.fromEntries(draft.tableHeaders.map((h) => [h, String(r[h] ?? '')])),
        ),
        sourceEmployeeIds: saved.sourceEmployees,
      })
    }
    setRenderNonce((n) => n + 1)
    setMessage(`저장된 ${meta.shortTitle} (${saved.createdAt.slice(0, 16).replace('T', ' ')}) 작성본을 불러왔습니다.`)
  }

  const drawerList: FilingPersonStatus[] = useMemo(() => {
    switch (openStatusKey) {
      case 'ACQ_DONE':
        return monthlyStatus.acqCompleted
      case 'LOSS_DONE':
        return monthlyStatus.lossCompleted
      case 'ACQ_PENDING':
        return monthlyStatus.acqPending
      case 'LOSS_PENDING':
        return monthlyStatus.lossPending
      default:
        return []
    }
  }, [monthlyStatus, openStatusKey])

  const drawerMeta = useMemo(() => {
    switch (openStatusKey) {
      case 'ACQ_DONE':
        return { label: '취득 완료 (기신고자)', targetForm: 'ACQUISITION' as const, isPending: false }
      case 'LOSS_DONE':
        return { label: '상실 완료 (기신고자)', targetForm: 'LOSS' as const, isPending: false }
      case 'ACQ_PENDING':
        return { label: '가입예정자 (미신고)', targetForm: 'ACQUISITION' as const, isPending: true }
      case 'LOSS_PENDING':
        return { label: '상실예정자 (미신고)', targetForm: 'LOSS' as const, isPending: true }
      default:
        return null
    }
  }, [openStatusKey])

  const pendingModalList =
    pendingModalKind === 'LOSS' ? monthlyStatus.lossPending : monthlyStatus.acqPending

  const sampleRowsForWorkbook = useMemo(() => {
    if (!draft) return undefined
    const filled = draft.rows.filter((r) =>
      draft.tableHeaders.some((h) => String(r[h] ?? '').trim() !== ''),
    )
    if (filled.length > 0) return filled.slice(0, 3).map((r) => draft.tableHeaders.map((h) => r[h] ?? ''))
    return [draft.tableHeaders.map(() => '')]
  }, [draft])

  return (
    <div className="nhisContainer">
      {/* 2. 월별 총 기신고자 · 신고예정자 현황 요약 바 */}
      <div className="nhisStatusBar" aria-label="월별 4대보험 신고 현황">
        <div className="nhisStatusTop">
          <div className="nhisStatusPeriod">
            <strong style={{ fontSize: 13.5 }}>월별 신고 현황</strong>
            <MonthPicker
              aria-label="신고 현황 기준 연월"
              value={selectedPeriod}
              onChange={(e) => {
                setSelectedPeriod(e.target.value)
                setOpenStatusKey(null)
              }}
            />
            {monthlyStatus.latestEventPeriod !== selectedPeriod && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setSelectedPeriod(monthlyStatus.latestEventPeriod)
                  setOpenStatusKey(null)
                }}
              >
                최근 변동월({monthlyStatus.latestEventPeriod}) 보기
              </Button>
            )}
          </div>
          <div className="nhisStatusTotals">
            <span>
              기신고 총 <strong>{monthlyStatus.totalCompleted}명</strong>
            </span>
            <span className="nhisDotSep">·</span>
            <span>
              신고예정 총 <strong className="isPending">{monthlyStatus.totalPending}명</strong>
            </span>
          </div>
        </div>

        <div className="nhisStatusGrid">
          <button
            type="button"
            className={`nhisStatusCard done${openStatusKey === 'ACQ_DONE' ? ' active' : ''}`}
            onClick={() => setOpenStatusKey((k) => (k === 'ACQ_DONE' ? null : 'ACQ_DONE'))}
          >
            <div className="nhisStatusCardHead">
              <CheckCircle2 size={14} />
              <span>취득 완료 (기신고)</span>
            </div>
            <strong>{monthlyStatus.acqCompleted.length}명</strong>
          </button>

          <button
            type="button"
            className={`nhisStatusCard done${openStatusKey === 'LOSS_DONE' ? ' active' : ''}`}
            onClick={() => setOpenStatusKey((k) => (k === 'LOSS_DONE' ? null : 'LOSS_DONE'))}
          >
            <div className="nhisStatusCardHead">
              <UserRoundCheck size={14} />
              <span>상실 완료 (기신고)</span>
            </div>
            <strong>{monthlyStatus.lossCompleted.length}명</strong>
          </button>

          <button
            type="button"
            className={`nhisStatusCard pending${openStatusKey === 'ACQ_PENDING' ? ' active' : ''}`}
            onClick={() => setOpenStatusKey((k) => (k === 'ACQ_PENDING' ? null : 'ACQ_PENDING'))}
          >
            <div className="nhisStatusCardHead">
              <Clock size={14} />
              <span>가입예정자 (미신고)</span>
            </div>
            <strong>{monthlyStatus.acqPending.length}명</strong>
          </button>

          <button
            type="button"
            className={`nhisStatusCard pending loss${openStatusKey === 'LOSS_PENDING' ? ' active' : ''}`}
            onClick={() => setOpenStatusKey((k) => (k === 'LOSS_PENDING' ? null : 'LOSS_PENDING'))}
          >
            <div className="nhisStatusCardHead">
              <UserRoundMinus size={14} />
              <span>상실예정자 (미신고)</span>
            </div>
            <strong>{monthlyStatus.lossPending.length}명</strong>
          </button>
        </div>

        {openStatusKey && drawerMeta && (
          <div className="nhisStatusDrawer">
            <div className="nhisStatusDrawerHead">
              <strong>
                {selectedPeriod} · {drawerMeta.label} ({drawerList.length}명)
              </strong>
              <div className="nhisActionCluster">
                {drawerMeta.isPending && drawerList.length > 0 && (
                  <Button
                    size="sm"
                    variant="default"
                    disabled={busy}
                    onClick={() =>
                      void applyPendingSelection(
                        drawerMeta.targetForm,
                        drawerList.map((p) => p.employmentId).filter(Boolean),
                      )
                    }
                  >
                    <UserRoundPlus size={13} />
                    전체 {drawerList.length}명{' '}
                    {drawerMeta.targetForm === 'ACQUISITION' ? '2-1 취득신고서' : '3 상실신고서'}로 작성
                  </Button>
                )}
                <Button size="sm" variant="ghost" aria-label="목록 닫기" onClick={() => setOpenStatusKey(null)}>
                  <X size={14} />
                </Button>
              </div>
            </div>
            {drawerList.length === 0 ? (
              <p className="nhisEmptyLine">
                {selectedPeriod}에 해당하는 {drawerMeta.label} 인원이 없습니다.
              </p>
            ) : (
              <ScrollTable>
                <table className="nhisMiniTable">
                  <thead>
                    <tr>
                      <th>사번</th>
                      <th>성명</th>
                      <th>소속</th>
                      <th>{drawerMeta.targetForm === 'ACQUISITION' ? '취득일(입사일)' : '상실일(퇴사익일)'}</th>
                      <th>보수월액</th>
                      <th>상태</th>
                      <th>연결 작성</th>
                    </tr>
                  </thead>
                  <tbody>
                    {drawerList.map((p) => (
                      <tr key={p.key}>
                        <td>{p.employeeNumber}</td>
                        <td>
                          <strong>{p.name}</strong>
                        </td>
                        <td>{p.organizationName || '—'}</td>
                        <td>{p.eventDate || '—'}</td>
                        <td style={{ textAlign: 'right' }}>
                          {p.monthlyBase > 0 ? `${p.monthlyBase.toLocaleString()}원` : '—'}
                        </td>
                        <td>
                          <span className={`status ${p.isCompleted ? 'active' : 'leave'}`}>
                            {p.statusLabel}
                          </span>
                        </td>
                        <td>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={!p.employmentId || busy}
                            onClick={() =>
                              void applyPendingSelection(drawerMeta.targetForm, [p.employmentId])
                            }
                          >
                            {drawerMeta.targetForm === 'ACQUISITION' ? '2-1 취득 작성' : '3 상실 작성'}
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </ScrollTable>
            )}
          </div>
        )}
      </div>

      {/* 3. 접기 가능한 좌측 민원서식 패널 + 우측 통합 작업 영역 */}
      <div className={`nhisWorkspace${sidebarCollapsed ? ' sidebarCollapsed' : ''}`}>
        {!sidebarCollapsed && (
          <aside className="nhisSidebar" aria-label="민원서식 선택하기">
            <div className="nhisSidebarHead">
              <h4>민원서식 선택 (12종)</h4>
              <button
                type="button"
                className="nhisCollapseBtn"
                aria-label="민원서식 목록 접기"
                title="좌측 목록 접기"
                onClick={() => setSidebarCollapsed(true)}
              >
                <PanelLeftClose size={15} />
              </button>
            </div>
            {groups.map((grp) => (
              <div key={grp} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div className="nhisGroupLabel">{grp}</div>
                {nhisFormCatalog
                  .filter((item) => item.category === grp)
                  .map((item) => {
                    const isActive = !separation && item.id === activeId
                    const pendingBadge =
                      item.id === 'ACQUISITION'
                        ? monthlyStatus.acqPending.length
                        : item.id === 'LOSS'
                          ? monthlyStatus.lossPending.length
                          : 0
                    return (
                      <button
                        key={item.menuNo}
                        type="button"
                        className={`nhisMenuBtn${isActive ? ' active' : ''}`}
                        onClick={() => setActiveId(item.id)}
                      >
                        <span className="nhisMenuTitleRow">
                          <span>
                            {item.menuNo}. {item.shortTitle}
                          </span>
                          {pendingBadge > 0 && (
                            <em className="nhisMenuBadge">{pendingBadge}</em>
                          )}
                        </span>
                        <small>{item.revisionBadge}</small>
                      </button>
                    )
                  })}
              </div>
            ))}
            <div className="nhisGroupLabel">고용보험</div>
            <button type="button" className={separation ? 'nhisMenuBtn active' : 'nhisMenuBtn'}
              aria-pressed={separation} onClick={() => showSeparation(true)}>
              <span className="nhisMenuTitleRow">12. 이직확인서</span>
              <small>피보험자 이직확인서 · 별지 제75호의4</small>
            </button>
          </aside>
        )}

        <div className="nhisFormBody" style={{minWidth:0}}>
          {sidebarCollapsed && (
            <div className="nhisTitleLine" style={{marginBottom:12}}>
              <Button
                size="sm"
                variant="outline"
                aria-label="민원서식 목록 펼치기"
                onClick={() => setSidebarCollapsed(false)}
              >
                <PanelLeftOpen size={14} />
                서식 목록
              </Button>
              <NativeSelect
                aria-label="민원서식 빠른 선택"
                value={separation ? 'SEPARATION' : activeId}
                onChange={(e) => e.target.value === 'SEPARATION' ? showSeparation(true) : setActiveId(e.target.value as NhisFormId)}
                style={{ width: 225, height: 32 }}
              >
                {nhisFormCatalog.map((item) => (
                  <option key={item.menuNo} value={item.id}>
                    {item.menuNo}. {item.shortTitle}
                  </option>
                ))}
                <option value="SEPARATION">12. 이직확인서</option>
              </NativeSelect>
            </div>
          )}
          {visitedSeparation && <div className="nhisEditorCard" style={separation ? undefined : {display:'none'}}>
            <small>고용보험 · 피보험자 이직확인서 · {selectedPeriod} 퇴사자 기준</small>
            <InsuranceWorksheet key={selectedPeriod} kind="SEPARATION" filingPeriod={selectedPeriod}
              employees={employees} runs={runs} service={service}/>
          </div>}
          <div className="nhisEditorCard" style={separation ? {display:'none'} : undefined}>
          <div className="nhisEditorHead">
            <div className="nhisEditorTitleCol">
              <div className="nhisTitleLine">
                <h4>
                  {meta.menuNo}. {meta.title}
                </h4>
                {totalPages > 1 && (
                  <span className="nhisPageSplitBadge">
                    총 {draft?.rows.length ?? 0}건 · {totalPages}페이지 (자동 분할)
                  </span>
                )}
                <a className="remPdfLink" href={meta.nhisUrl} target="_blank" rel="noreferrer">
                  <ExternalLink size={12} />
                  공단 원문
                </a>
              </div>
              <div className="nhisFormCode">
                ■ {meta.formCode} · 처리기간: {meta.processingPeriod}
              </div>
            </div>

            <div className="nhisActionCluster">
              {(isAcqForm || activeId === 'LOSS') && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() =>
                    openPendingModal(
                      activeId === 'LOSS'
                        ? 'LOSS'
                        : activeId === 'ACQUISITION_WITH_DEP'
                          ? 'ACQUISITION_WITH_DEP'
                          : 'ACQUISITION',
                    )
                  }
                >
                  <UserRoundPlus size={14} />
                  {activeId === 'LOSS'
                    ? `상실예정자 불러오기 (${monthlyStatus.lossPending.length})`
                    : `가입예정자 불러오기 (${monthlyStatus.acqPending.length})`}
                </Button>
              )}
              {isEdiForm && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy || !draft}
                  onClick={() => void handleExportEdi()}
                >
                  <FileSpreadsheet size={14} />
                  EDI 신고용 엑셀
                </Button>
              )}
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => void populate(activeId, { empId: selectedEmpId })}
              >
                <RefreshCw size={14} />
                자동 채우기
              </Button>
              <Button size="sm" variant="outline" disabled={!draft} onClick={handlePrint}>
                <Printer size={14} />
                공식 서식 인쇄
              </Button>
              <Button size="sm" variant="outline" disabled={!draft} onClick={handleDownloadHtml}>
                <Download size={14} />
                HTML 저장
              </Button>
              <Button
                size="sm"
                variant="default"
                disabled={busy || !draft}
                onClick={() => void handleSave()}
              >
                <Save size={14} />
                저장
              </Button>
            </div>
          </div>

          <div className="nhisRevBanner">
            <strong>공단 공식 양식 직접 작성:</strong> 국민건강보험공단 공식 웹서식 원본 양식에 HR
            데이터가 자동 입력되며, 엑셀 업로드·예정자 불러오기·명세 표 수정 내용이 공식 서식(초과 시
            자동 별지 분할)에 즉시 반영됩니다. ({meta.post2024Note})
          </div>

          <div className="nhisSubBar">
            <div className="nhisSubLeft">
              {needsEmployeePicker && (
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12.5 }}>
                  <span>대상 직장가입자</span>
                  <NativeSelect
                    aria-label="건강보험 민원서식 대상 직원"
                    value={selectedEmpId}
                    onChange={(e) => {
                      const id = e.target.value
                      setSelectedEmpId(id)
                      void populate(activeId, { empId: id })
                    }}
                    style={{ width: 240 }}
                  >
                    {employees.map((e) => (
                      <option key={e.employmentId} value={e.employmentId}>
                        {e.employeeNumber} · {e.name} ({e.organizationName})
                      </option>
                    ))}
                  </NativeSelect>
                </label>
              )}
            </div>
            {draft && draft.tableHeaders.length > 0 && (
              <div className="ediSegment" role="tablist" aria-label="서식 편집 방식">
                <button
                  type="button"
                  role="tab"
                  aria-selected={editorMode === 'OFFICIAL'}
                  className={editorMode === 'OFFICIAL' ? 'active' : ''}
                  onClick={() => handleModeSwitch('OFFICIAL')}
                >
                  <FileText size={13} />
                  공식 서식 직접 작성
                  {totalPages > 1 ? ` (${totalPages}쪽)` : ''}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={editorMode === 'TABLE'}
                  className={editorMode === 'TABLE' ? 'active' : ''}
                  onClick={() => handleModeSwitch('TABLE')}
                >
                  <FileSpreadsheet size={13} />
                  명세 표·엑셀 연동 ({draft.rows.length}행)
                </button>
              </div>
            )}
          </div>

          {message && (
            <p className="remStatusNote" role="status">
              {message}
            </p>
          )}

          {draft && editorMode === 'OFFICIAL' && (
            <NhisOfficialFormFrame
              key={`${activeId}-${renderNonce}`}
              ref={frameRef}
              title={meta.title}
              html={officialHtml}
              height={780}
            />
          )}

          {draft && editorMode === 'TABLE' && draft.tableHeaders.length > 0 && (
            <div className="nhisSectionBlock">
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 8,
                }}
              >
                <h5>
                  명세 데이터 일괄 편집 ({draft.rows.length}행
                  {pageCapacity ? ` · 1장당 ${pageCapacity}행 기준 ${totalPages}쪽 자동 분할` : ''} ·
                  공식 서식 자동 반영)
                </h5>
                <div className="toolbar" style={{ gap: 6, flexWrap: 'wrap' }}>
                  {(isAcqForm || activeId === 'LOSS') && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() =>
                        openPendingModal(
                          activeId === 'LOSS'
                            ? 'LOSS'
                            : activeId === 'ACQUISITION_WITH_DEP'
                              ? 'ACQUISITION_WITH_DEP'
                              : 'ACQUISITION',
                        )
                      }
                    >
                      <UserRoundPlus size={13} />
                      {activeId === 'LOSS' ? '상실예정자 불러오기' : '가입예정자 불러오기'}
                    </Button>
                  )}
                  <WorkbookActions
                    name={meta.shortTitle}
                    headers={draft.tableHeaders}
                    rows={draft.rows.map((r) => draft.tableHeaders.map((h) => r[h] ?? ''))}
                    sampleRows={sampleRowsForWorkbook}
                    onImport={async (input) => {
                      const parsed = parseUploadedFormRows({
                        rawRows: input,
                        formId: activeId,
                        tableHeaders: draft.tableHeaders,
                        employees,
                      })
                      if (!parsed.rows.length) {
                        throw new Error('업로드된 파일에 유효한 데이터 행이 없습니다.')
                      }
                      setDraft({
                        ...draft,
                        rows: parsed.rows,
                        sourceEmployeeIds: parsed.matchedEmployeeIds.length
                          ? parsed.matchedEmployeeIds
                          : draft.sourceEmployeeIds,
                      })
                      setRenderNonce((n) => n + 1)
                      const nextPages = pageCountForForm(activeId, parsed.rows.length)
                      setMessage(
                        `엑셀 ${parsed.rows.length}행을 명세 표에 반영했으며 '공식 서식 직접 작성'(${nextPages}쪽)에 자동 매핑했습니다.`,
                      )
                    }}
                    label="엑셀 다운로드"
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setDraft({
                        ...draft,
                        rows: [
                          ...draft.rows,
                          Object.fromEntries(draft.tableHeaders.map((h) => [h, ''])),
                        ],
                      })
                      setRenderNonce((n) => n + 1)
                    }}
                  >
                    <Plus size={13} />
                    행 추가
                  </Button>
                </div>
              </div>
              <ScrollTable>
                <table>
                  <thead>
                    <tr>
                      {draft.tableHeaders.map((h) => (
                        <th key={h}>{h}</th>
                      ))}
                      <th>삭제</th>
                    </tr>
                  </thead>
                  <tbody>
                    {draft.rows.map((row, rIdx) => (
                      <tr key={rIdx}>
                        {draft.tableHeaders.map((h) => (
                          <td key={h}>
                            <Input
                              aria-label={`${rIdx + 1}행 ${h}`}
                              value={row[h] ?? ''}
                              onChange={(e) => {
                                setDraft({
                                  ...draft,
                                  rows: draft.rows.map((x, j) =>
                                    j === rIdx ? { ...x, [h]: e.target.value } : x,
                                  ),
                                })
                                setRenderNonce((n) => n + 1)
                              }}
                            />
                          </td>
                        ))}
                        <td>
                          <Button
                            size="sm"
                            aria-label={`${rIdx + 1}행 삭제`}
                            onClick={() => {
                              setDraft({
                                ...draft,
                                rows:
                                  draft.rows.length === 1
                                    ? [Object.fromEntries(draft.tableHeaders.map((h) => [h, '']))]
                                    : draft.rows.filter((_, j) => j !== rIdx),
                              })
                              setRenderNonce((n) => n + 1)
                            }}
                          >
                            <Trash2 size={13} />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </ScrollTable>
            </div>
          )}

          {savedDraftsForActive.length > 0 && (
            <details className="remDraftsBox">
              <summary>
                저장한 {meta.shortTitle} 자료 ({savedDraftsForActive.length}건 · 클릭해 불러오기)
              </summary>
              <div className="remDraftList">
                {savedDraftsForActive.map((d) => (
                  <Button
                    key={d.id}
                    size="sm"
                    variant="outline"
                    onClick={() => handleLoadSavedDraft(d)}
                  >
                    {d.createdAt.slice(0, 16).replace('T', ' ')} · {d.period} ({d.rows.filter((r) => r['구분'] !== '양식기본정보').length}행)
                  </Button>
                ))}
              </div>
            </details>
          )}
          </div>
        </div>
      </div>

      {/* 5. 가입예정자 · 상실예정자 불러오기 모달 */}
      {pendingModalKind && (
        <Modal className="modalBackdrop" onClose={() => setPendingModalKind(null)}>
          <div
            className="panel nhisPendingModal"
            role="dialog"
            aria-modal="true"
            aria-label={pendingModalKind === 'LOSS' ? '상실예정자 불러오기' : '가입예정자 불러오기'}
          >
            <div className="ediOfficialModalHead">
              <div>
                <h4 style={{ margin: 0 }}>
                  {selectedPeriod}{' '}
                  {pendingModalKind === 'LOSS'
                    ? '상실예정자 (미신고 퇴사자) 불러오기'
                    : pendingModalKind === 'ACQUISITION_WITH_DEP'
                      ? '가입예정자 선택 (피부양자 동시 취득신고)'
                      : '가입예정자 (미신고 입사자) 불러오기'}
                </h4>
                <small style={{ color: '#64748b', fontSize: 12 }}>
                  선택한 인원의 기본정보·보수월액{pendingModalKind === 'LOSS' ? '·당해/전년도 보수총액' : ''}이
                  명세 표와 공식 서식에 자동 작성됩니다.
                </small>
              </div>
              <Button
                size="sm"
                variant="ghost"
                aria-label="닫기"
                onClick={() => setPendingModalKind(null)}
              >
                <X size={16} />
              </Button>
            </div>

            <div className="ediActionBar" style={{ marginBottom: 4 }}>
              <div className="ediActionGroup">
                <span style={{ fontSize: 12, color: '#475569' }}>기준 연월</span>
                <MonthPicker
                  aria-label="예정자 조회 연월"
                  value={selectedPeriod}
                  onChange={(e) => {
                    setSelectedPeriod(e.target.value)
                    setPickedIds([])
                  }}
                />
                {monthlyStatus.latestEventPeriod !== selectedPeriod && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setSelectedPeriod(monthlyStatus.latestEventPeriod)}
                  >
                    최근 변동월({monthlyStatus.latestEventPeriod})로 이동
                  </Button>
                )}
              </div>
              <Button
                size="sm"
                variant="default"
                disabled={busy || pickedIds.length === 0}
                onClick={() => void applyPendingSelection(pendingModalKind, pickedIds)}
              >
                <UserRoundPlus size={14} />
                선택 {pickedIds.length}명 불러오기
              </Button>
            </div>

            <ScrollTable>
              <table className="nhisMiniTable">
                <thead>
                  <tr>
                    <th style={{ width: 38 }}>
                      <input
                        type="checkbox"
                        aria-label="예정자 전체 선택"
                        checked={
                          pendingModalList.length > 0 &&
                          pendingModalList.every((p) => pickedIds.includes(p.employmentId))
                        }
                        onChange={(e) =>
                          setPickedIds(
                            e.target.checked
                              ? pendingModalList.map((p) => p.employmentId).filter(Boolean)
                              : [],
                          )
                        }
                      />
                    </th>
                    <th>사번</th>
                    <th>성명</th>
                    <th>소속</th>
                    <th>{pendingModalKind === 'LOSS' ? '상실일(퇴사익일)' : '취득일(입사일)'}</th>
                    <th>보수월액</th>
                    <th>직종코드</th>
                    <th>상태</th>
                  </tr>
                </thead>
                <tbody>
                  {pendingModalList.length === 0 ? (
                    <tr>
                      <td colSpan={8} style={{ textAlign: 'center', padding: 20, color: '#64748b' }}>
                        {selectedPeriod} 기준 미신고{' '}
                        {pendingModalKind === 'LOSS' ? '상실예정자' : '가입예정자'}가 없습니다.
                        {monthlyStatus.latestEventPeriod !== selectedPeriod
                          ? ` 상단 버튼으로 최근 변동월(${monthlyStatus.latestEventPeriod})을 확인하거나 아래에서 사전신고 행을 바로 추가하세요.`
                          : ' 아래에서 사전신고 행을 직접 추가할 수 있습니다.'}
                      </td>
                    </tr>
                  ) : (
                    pendingModalList.map((p) => (
                      <tr key={p.key}>
                        <td>
                          <input
                            type="checkbox"
                            aria-label={`${p.name} 선택`}
                            checked={pickedIds.includes(p.employmentId)}
                            onChange={(e) => {
                              if (pendingModalKind === 'ACQUISITION_WITH_DEP') {
                                setPickedIds(e.target.checked ? [p.employmentId] : [])
                                return
                              }
                              setPickedIds((prev) =>
                                e.target.checked
                                  ? [...prev, p.employmentId]
                                  : prev.filter((id) => id !== p.employmentId),
                              )
                            }}
                          />
                        </td>
                        <td>{p.employeeNumber}</td>
                        <td>
                          <strong>{p.name}</strong>
                        </td>
                        <td>{p.organizationName || '—'}</td>
                        <td>{p.eventDate || '—'}</td>
                        <td style={{ textAlign: 'right' }}>
                          {p.monthlyBase > 0 ? `${p.monthlyBase.toLocaleString()}원` : '—'}
                        </td>
                        <td>{p.occupationCode || '—'}</td>
                        <td>
                          <span className="status leave">{p.statusLabel}</span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </ScrollTable>

            <div className="nhisQuickPreBox">
              <strong style={{ fontSize: 12.5 }}>
                {pendingModalKind === 'LOSS'
                  ? '사전 퇴사예정자 즉시 추가'
                  : '사전 입사예정자 즉시 추가 (입사일 기준 미리 신고)'}
              </strong>
              <div className="ediActionGroup">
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
                {pendingModalKind !== 'LOSS' && (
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
                <Button size="sm" variant="outline" onClick={() => void handleQuickPreAdd()}>
                  <Plus size={14} />
                  사전신고 행 추가
                </Button>
              </div>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
