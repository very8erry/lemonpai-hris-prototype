import { useCallback, useEffect, useState } from 'react'
import { ExternalLink, Plus, Printer, RefreshCw, Save, Trash2 } from 'lucide-react'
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
  getFormFieldDefs,
  nhisFormCatalog,
  type NhisFormDraftState,
  type NhisFormId,
} from './nhisWebForms'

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
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  const meta = formMeta(activeId)
  const defs = getFormFieldDefs(activeId)
  const sections = [...new Set(defs.map((d) => d.section))]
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
    void populate(activeId, selectedEmpId)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId, service])

  const handlePrintDownload = () => {
    if (!draft) return
    const html = buildNhisPrintableHtml(draft)
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${meta.shortTitle.replaceAll(' ', '_')}_${draft.filingDate}.html`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    setMessage('인쇄/PDF 저장용 HTML 서식을 다운로드했습니다. 브라우저에서 열어 인쇄하세요.')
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
        note: `${meta.title} (${meta.formCode}) 자동작성 저장본`,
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
            <h4>
              {meta.menuNo}. {meta.title}
            </h4>
            <div className="nhisFormCode">
              ■ {meta.formCode} · 처리기간: {meta.processingPeriod}
            </div>
          </div>
          <div className="toolbar" style={{ flexWrap: 'wrap' }}>
            <Button disabled={busy} onClick={() => void populate(activeId, selectedEmpId)}>
              <RefreshCw size={14} />
              자동 작성 새로고침
            </Button>
            <Button disabled={!draft} onClick={handlePrintDownload}>
              <Printer size={14} />
              공식 서식 인쇄 / HTML
            </Button>
            <Button variant="default" disabled={busy || !draft} onClick={() => void handleSave()}>
              <Save size={14} />
              저장
            </Button>
            <a className="remPdfLink" href={meta.nhisUrl} target="_blank" rel="noreferrer">
              <ExternalLink size={13} />
              공단 원문
            </a>
          </div>
        </div>

        <div className="nhisRevBanner">
          <strong>2024.8.1 이후 개정 검토:</strong> {meta.post2024Note}
        </div>

        {needsEmployeePicker && (
          <div className="toolbar" style={{ flexWrap: 'wrap' }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12.5 }}>
              대상 직장가입자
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
          </div>
        )}

        {message && (
          <p className="remStatusNote" role="status">
            {message}
          </p>
        )}

        {draft && (
          <>
            {meta.shared4Insure && (
              <div className="nhisAgencyChecks" role="group" aria-label="4대보험 신고 구분">
                <strong>신고 기관 선택 (4대보험 공통):</strong>
                {(
                  [
                    ['nps', '국민연금'],
                    ['nhis', '건강보험'],
                    ['ei', '고용보험'],
                    ['iai', '산재보험'],
                  ] as const
                ).map(([k, label]) => (
                  <label key={k}>
                    <input
                      type="checkbox"
                      checked={draft.agencies[k]}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          agencies: { ...draft.agencies, [k]: e.target.checked },
                        })
                      }
                    />
                    {label}
                  </label>
                ))}
              </div>
            )}

            {sections.map((sec) => (
              <div className="nhisSectionBlock" key={sec}>
                <h5>{sec}</h5>
                <div className="nhisFieldGrid">
                  {defs
                    .filter((d) => d.section === sec)
                    .map((d) => (
                      <label key={d.key} className={d.wide ? 'wide' : ''}>
                        <span>{d.label}</span>
                        {d.type === 'select' && d.options ? (
                          <NativeSelect
                            value={draft.fields[d.key] ?? ''}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                fields: { ...draft.fields, [d.key]: e.target.value },
                              })
                            }
                          >
                            {d.options.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </NativeSelect>
                        ) : (
                          <Input
                            type={d.type ?? 'text'}
                            placeholder={d.placeholder}
                            value={draft.fields[d.key] ?? ''}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                fields: { ...draft.fields, [d.key]: e.target.value },
                              })
                            }
                          />
                        )}
                      </label>
                    ))}
                </div>
              </div>
            ))}

            {draft.tableHeaders.length > 0 && (
              <div className="nhisSectionBlock">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                  <h5>신고·변경 상세 명세 ({draft.rows.length}행)</h5>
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
                      }}
                      label="엑셀 다운로드"
                    />
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          rows: [
                            ...draft.rows,
                            Object.fromEntries(draft.tableHeaders.map((h) => [h, ''])),
                          ],
                        })
                      }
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
                                onChange={(e) =>
                                  setDraft({
                                    ...draft,
                                    rows: draft.rows.map((x, j) =>
                                      j === rIdx ? { ...x, [h]: e.target.value } : x,
                                    ),
                                  })
                                }
                              />
                            </td>
                          ))}
                          <td>
                            <Button
                              size="sm"
                              aria-label={`${rIdx + 1}행 삭제`}
                              onClick={() =>
                                setDraft({
                                  ...draft,
                                  rows:
                                    draft.rows.length === 1
                                      ? [Object.fromEntries(draft.tableHeaders.map((h) => [h, '']))]
                                      : draft.rows.filter((_, j) => j !== rIdx),
                                })
                              }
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

            <div className="nhisConsentBox">
              {activeId !== 'UNPAID_CEO' ? (
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, maxWidth: 520 }}>
                  <input
                    type="checkbox"
                    checked={draft.consentSharedAdminInfo}
                    onChange={(e) =>
                      setDraft({ ...draft, consentSharedAdminInfo: e.target.checked })
                    }
                  />
                  <span>
                    <strong>행정정보 공동이용 동의</strong> (「전자정부법」 제36조제2항 — 사업자등록증명·법인등기사항증명서 등 공단 직접 확인)
                  </span>
                </label>
              ) : (
                <span>필수 첨부: 이사회 회의록(보수 미지급 결의) 또는 정관 사본</span>
              )}
              <div className="toolbar" style={{ gap: 8 }}>
                <Input
                  type="date"
                  aria-label="신고일자"
                  value={draft.filingDate}
                  onChange={(e) => setDraft({ ...draft, filingDate: e.target.value })}
                  style={{ width: 145 }}
                />
                <Input
                  aria-label="신고인(대표자)"
                  placeholder="신고인 성명"
                  value={draft.declarant}
                  onChange={(e) => setDraft({ ...draft, declarant: e.target.value })}
                  style={{ width: 140 }}
                />
              </div>
            </div>
          </>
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
