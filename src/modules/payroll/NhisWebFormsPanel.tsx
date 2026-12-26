import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Download, ExternalLink, FileSpreadsheet, FileText, Plus, Printer, RefreshCw, Save, Trash2 } from 'lucide-react'
import type { EmployeeView, PayrollEntry, PayrollResult, PayrollRun } from '../../domain/types'
import type { FilingDraft } from '../operations/operations'
import type { PayrollService } from './payrollService'
import { seoulDate } from './companyInfo'
import { Button } from '../../components/ui/button'
import { Input } from '../../components/ui/input'
import { NativeSelect } from '../../components/ui/native-select'
import { ScrollTable } from '../../components/ScrollTable'
import { WorkbookActions } from '../../components/WorkbookActions'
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

export function NhisWebFormsPanel({
  employees,
  runs,
  service,
  onJumpEdi,
  initialFormId = 'WORKPLACE_MODIFY',
}: {
  employees: EmployeeView[]
  runs: PayrollRun[]
  service: PayrollService
  onJumpEdi?: (kind: 'ACQUISITION' | 'LOSS') => void
  initialFormId?: NhisFormId
}) {
  const [activeId, setActiveId] = useState<NhisFormId>(initialFormId)
  const [selectedEmpId, setSelectedEmpId] = useState<string>(employees[0]?.employmentId ?? '')
  const [draft, setDraft] = useState<NhisFormDraftState | null>(null)
  const [savedDrafts, setSavedDrafts] = useState<FilingDraft[]>([])
  const [editorMode, setEditorMode] = useState<'OFFICIAL' | 'TABLE'>('OFFICIAL')
  const [renderNonce, setRenderNonce] = useState(0)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const frameRef = useRef<NhisOfficialFormFrameHandle>(null)

  const meta = formMeta(activeId)
  const needsEmployeePicker = ['DEPENDENT', 'ACQUISITION_WITH_DEP', 'INFO_CHANGE'].includes(activeId)

  const populate = useCallback(
    async (targetFormId: NhisFormId, empId?: string) => {
      setBusy(true)
      try {
        const [companyInfo, leaves, operations, allRuns] = await Promise.all([
          service.companyInfo(),
          service.leaveCases(),
          service.operations(),
          runs.length ? Promise.resolve(runs) : service.runs(),
        ])
        const entriesByRun = new Map<string, PayrollEntry[]>()
        const resultsByRun = new Map<string, PayrollResult[]>()
        if (targetFormId === 'REMUNERATION_NOTICE' || targetFormId === 'SALARY_CHANGE') {
          await Promise.all(
            allRuns.map(async (run) => {
              const [ent, res] = await Promise.all([service.entries(run.id), service.results(run.id)])
              entriesByRun.set(run.id, ent)
              resultsByRun.set(run.id, res)
            }),
          )
        }
        const built = autoBuildNhisForm({
          formId: targetFormId,
          companyInfo,
          employees,
          runs: allRuns,
          entriesByRun,
          resultsByRun,
          leaves,
          today: seoulDate(),
          selectedEmployeeId: empId || selectedEmpId || employees[0]?.employmentId,
        })
        setDraft(built)
        setRenderNonce((n) => n + 1)
        setSavedDrafts(
          operations.filingDrafts.filter(
            (d) => d.kind === 'NHIS_WEB_FORM' && d.ruleVersion === `NHIS-${targetFormId}`,
          ),
        )
        setMessage(built.autoNote)
      } catch (e) {
        setMessage((e as Error).message)
      } finally {
        setBusy(false)
      }
    },
    [employees, runs, selectedEmpId, service],
  )

  useEffect(() => {
    setEditorMode('OFFICIAL')
    void populate(activeId, selectedEmpId)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId, service])

  const officialHtml = useMemo(() => {
    if (!draft) return ''
    return buildNhisPrintableHtml(draft, { includeToolbar: false })
  }, [draft])

  const handlePrint = () => {
    if (frameRef.current) {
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
    const filename = `${meta.shortTitle.replaceAll(' ', '_')}_${draft.filingDate}.html`
    if (frameRef.current) {
      frameRef.current.downloadHtml(filename)
    } else {
      const html = buildNhisPrintableHtml(draft, { includeToolbar: true })
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    }
    setMessage('입력 가능한 공식 서식 HTML을 저장했습니다. 브라우저에서 열어 수정·인쇄(PDF 저장)할 수 있습니다.')
  }

  const handleSave = async () => {
    if (!draft) return
    setBusy(true)
    try {
      const validIds = new Set(employees.map((e) => e.employmentId))
      const payload: FilingDraft = {
        id: crypto.randomUUID(),
        kind: 'NHIS_WEB_FORM',
        period: (draft.filingDate || seoulDate()).slice(0, 7),
        createdAt: new Date().toISOString(),
        ruleVersion: `NHIS-${draft.formId}`,
        sourceEmployees: draft.sourceEmployeeIds.filter((id) => validIds.has(id)),
        sourcePayroll: [],
        rows: [
          { 구분: '양식기본정보', ...draft.fields },
          ...draft.rows.map((r) => ({ ...r })),
        ],
        status: 'DRAFT',
        note: `${meta.title} (${meta.formCode}) 공단 공식서식 저장본`,
      }
      await service.saveOperation('filingDrafts', payload)
      const ops = await service.operations()
      setSavedDrafts(
        ops.filingDrafts.filter(
          (d) => d.kind === 'NHIS_WEB_FORM' && d.ruleVersion === `NHIS-${draft.formId}`,
        ),
      )
      setMessage(`${meta.title} 작성 내용을 저장했습니다.`)
    } catch (e) {
      setMessage((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="nhisWorkspace">
      <aside className="nhisSidebar" aria-label="건강보험 민원서식 선택하기">
        <h4>건강보험 민원서식 선택 (11종)</h4>
        {groups.map((grp) => (
          <div key={grp} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div className="nhisGroupLabel">{grp}</div>
            {nhisFormCatalog
              .filter((item) => item.category === grp)
              .map((item) => {
                const isActive = item.id === activeId
                return (
                  <button
                    key={item.menuNo}
                    type="button"
                    className={`nhisMenuBtn${isActive ? ' active' : ''}`}
                    onClick={() => {
                      if (item.id === 'LINK_ACQUISITION') {
                        onJumpEdi?.('ACQUISITION')
                        return
                      }
                      if (item.id === 'LINK_LOSS') {
                        onJumpEdi?.('LOSS')
                        return
                      }
                      setActiveId(item.id)
                    }}
                  >
                    <span>
                      {item.menuNo}. {item.shortTitle}
                    </span>
                    <small>{item.revisionBadge}</small>
                  </button>
                )
              })}
          </div>
        ))}
      </aside>

      <div className="nhisEditorCard">
        <div className="nhisEditorHead">
          <div>
            <div className="nhisTitleLine">
              <h4>
                {meta.menuNo}. {meta.title}
              </h4>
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
            <Button size="sm" variant="outline" disabled={busy} onClick={() => void populate(activeId, selectedEmpId)}>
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
            <Button size="sm" variant="default" disabled={busy || !draft} onClick={() => void handleSave()}>
              <Save size={14} />
              저장
            </Button>
          </div>
        </div>

        <div className="nhisRevBanner">
          <strong>공단 공식 양식 직접 작성:</strong> 국민건강보험공단 공식 웹서식 원본 양식에 HR 데이터가 자동
          입력되어 있으며, 각 입력란을 클릭해 직접 수정·보완 후 바로 인쇄(PDF 저장)할 수 있습니다. ({meta.post2024Note})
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
                    void populate(activeId, id)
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
                onClick={() => setEditorMode('OFFICIAL')}
              >
                <FileText size={13} />
                공식 서식 직접 작성
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={editorMode === 'TABLE'}
                className={editorMode === 'TABLE' ? 'active' : ''}
                onClick={() => setEditorMode('TABLE')}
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
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
              <h5>명세 데이터 일괄 편집 ({draft.rows.length}행 · 편집 후 '공식 서식 직접 작성'에 자동 반영)</h5>
              <div className="toolbar" style={{ gap: 6 }}>
                <WorkbookActions
                  name={meta.shortTitle}
                  headers={draft.tableHeaders}
                  rows={draft.rows.map((r) => draft.tableHeaders.map((h) => r[h] ?? ''))}
                  onImport={async (input) => {
                    setDraft({
                      ...draft,
                      rows: input.map((raw) =>
                        Object.fromEntries(draft.tableHeaders.map((h) => [h, String(raw[h] ?? '')])),
                      ),
                    })
                    setRenderNonce((n) => n + 1)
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

        {savedDrafts.length > 0 && (
          <details className="remDraftsBox">
            <summary>저장한 {meta.shortTitle} 자료 ({savedDrafts.length}건)</summary>
            <div className="remDraftList">
              {savedDrafts.map((d) => (
                <span key={d.id} className="remSyncBadge empty">
                  {d.createdAt.slice(0, 16).replace('T', ' ')} · {d.period}
                </span>
              ))}
            </div>
          </details>
        )}
      </div>
    </div>
  )
}
