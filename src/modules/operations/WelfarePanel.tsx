import { useEffect, useState } from 'react'
import { BookOpen, Plus, RotateCcw } from 'lucide-react'
import type { EmployeeView } from '../../domain/types'
import type { PayrollService } from '../payroll/payrollService'
import type { WelfareCase } from './operations'
import { Button } from '../../components/ui/button'
import { Input } from '../../components/ui/input'
import { Modal } from '../../components/ui/modal'
import { NativeSelect } from '../../components/ui/native-select'
import { Textarea } from '../../components/ui/textarea'
import { ScrollTable } from '../../components/ScrollTable'
import {
  buildDemoWelfareCases,
  calculateCriterionScore,
  calculateWelfareTotal,
  defaultWelfareRubric,
  findRubricDef,
  rubricItemLabels,
  toggleRubricItem,
} from './welfareRubric'

const welfareStatusLabels: Record<WelfareCase['status'], string> = {
  APPLIED: '신청',
  EVALUATING: '평가중',
  SELECTED: '선정',
  WAITLIST: '대기',
  REJECTED: '탈락',
  USING: '이용중',
  ENDED: '이용종료',
}

function emptyWelfareCase(employees: EmployeeView[]): WelfareCase {
  return {
    id: crypto.randomUUID(),
    employeeId: employees[0]?.employmentId ?? '',
    status: 'APPLIED',
    evaluationCriteria: defaultWelfareRubric.map((r) => ({
      name: r.name,
      weight: r.weight,
      score: 0,
      checkedIds: [],
    })),
    score: 0,
    result: '',
    reviewer: '',
    reason: '',
    history: [],
  }
}

export function WelfarePanel({
  service,
  employees,
}: {
  service: PayrollService
  employees: EmployeeView[]
}) {
  const [rows, setRows] = useState<WelfareCase[]>([])
  const [edit, setEdit] = useState<WelfareCase | null>(null)
  const [showRubric, setShowRubric] = useState(true)
  const [error, setError] = useState('')
  const [seeded, setSeeded] = useState(false)

  const load = async () => {
    const d = await service.operations()
    if (d.welfareCases.length === 0 && !seeded && employees.length > 0) {
      const demo = buildDemoWelfareCases(employees)
      if (demo.length) {
        for (const item of demo) {
          await service.saveOperation('welfareCases', item)
        }
        setSeeded(true)
        const reloaded = await service.operations()
        setRows(reloaded.welfareCases)
        return
      }
    }
    setRows(d.welfareCases)
  }

  useEffect(() => {
    void load().catch((e) => setError((e as Error).message))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [service, employees.length])

  const restoreDemo = async () => {
    const demo = buildDemoWelfareCases(employees)
    for (const item of demo) {
      await service.saveOperation('welfareCases', item)
    }
    const d = await service.operations()
    setRows(d.welfareCases)
  }

  const score = edit ? calculateWelfareTotal(edit.evaluationCriteria) : 0

  return (
    <section className="panel welfarePage">
      <div className="welfareHeader">
        <div>
          <h2>복지</h2>
          <p style={{ margin: '2px 0 0', fontSize: 13, color: '#64748b' }}>
            직장어린이집 신청·선정 · 객관적 체크리스트 기준표(메뉴판)로 점수를 산정하고 HR이 최종 확정합니다.
          </p>
        </div>
        <div className="toolbar">
          <Button variant={showRubric ? 'default' : 'outline'} onClick={() => setShowRubric((v) => !v)}>
            <BookOpen size={14} />
            {showRubric ? '평가 기준표 접기' : '평가 기준표(메뉴판) 보기'}
          </Button>
          <Button variant="outline" onClick={() => void restoreDemo().catch((e) => setError(e.message))}>
            <RotateCcw size={14} />
            더미 신청 복원
          </Button>
          <Button variant="default" onClick={() => setEdit(emptyWelfareCase(employees))}>
            <Plus size={14} />
            직원 신청
          </Button>
        </div>
      </div>

      {showRubric && (
        <div className="welfareRubricPanel" aria-label="직장어린이집 평가 기준표 메뉴판">
          <h4>직장어린이집 평가 기준 메뉴판 (총 100점 · 항목별 체크 합산 최대 5.0점)</h4>
          <div className="welfareRubricGrid">
            {defaultWelfareRubric.map((def) => (
              <div className="welfareRubricCard" key={def.key}>
                <div className="welfareRubricCardHead">
                  {def.name}
                  <span>가중치 {def.weight}%</span>
                </div>
                <p style={{ margin: 0, fontSize: 11.5, color: '#64748b' }}>{def.description}</p>
                <ul>
                  {def.items.map((item) => (
                    <li key={item.id}>
                      <span>
                        {item.label}
                        <span className="welfareRubricHint">증빙: {item.evidenceHint}</span>
                      </span>
                      <strong>+{item.points.toFixed(1)}점</strong>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}

      {error && <p role="alert">{error}</p>}

      <ScrollTable>
        <table>
          <thead>
            <tr>
              <th>직원</th>
              <th>상태</th>
              <th>총점</th>
              <th>항목별 점수 · 체크된 기준</th>
              <th>결과·사유</th>
              <th>담당자</th>
              <th>평가</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ textAlign: 'center', padding: 20, color: '#64748b' }}>
                  등록된 복지 신청이 없습니다.
                </td>
              </tr>
            ) : (
              rows.map((r) => {
                const emp = employees.find((e) => e.employmentId === r.employeeId)
                return (
                  <tr key={r.id}>
                    <td>
                      <strong>{emp?.name ?? r.employeeId}</strong>
                      <small className="cellSub">
                        {emp ? `${emp.employeeNumber} · ${emp.organizationName}` : ''}
                      </small>
                    </td>
                    <td>
                      <span
                        className={`status ${
                          r.status === 'SELECTED' || r.status === 'USING'
                            ? 'active'
                            : r.status === 'WAITLIST' || r.status === 'EVALUATING'
                              ? 'leave'
                              : 'terminated'
                        }`}
                      >
                        {welfareStatusLabels[r.status] ?? r.status}
                      </span>
                    </td>
                    <td>
                      <strong>{r.score ?? '—'}</strong>
                      <small className="cellSub">/ 100점</small>
                    </td>
                    <td>
                      <div className="welfareCriteriaSummary">
                        {r.evaluationCriteria.map((c, idx) => {
                          const labels = rubricItemLabels(c.name, c.checkedIds)
                          return (
                            <div className="welfareCritRow" key={idx}>
                              <strong>
                                {c.name} ({c.score}/5 · {c.weight}%)
                              </strong>
                              {labels.length > 0 ? (
                                labels.map((lbl) => (
                                  <span key={lbl} className="welfareCritChip">
                                    ✓ {lbl}
                                  </span>
                                ))
                              ) : (
                                <span className="welfareCritChip">수기 점수</span>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    </td>
                    <td>{r.reason || '—'}</td>
                    <td>{r.reviewer || '—'}</td>
                    <td>
                      <Button onClick={() => setEdit(structuredClone(r))}>평가·선정</Button>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </ScrollTable>

      {edit && (
        <Modal onClose={() => setEdit(null)} className="modalBackdrop">
          <form
            className="modal welfareModal"
            role="dialog"
            aria-modal="true"
            onSubmit={(e) => {
              e.preventDefault()
              const next: WelfareCase = {
                ...edit,
                score,
                history: [
                  ...edit.history,
                  {
                    at: new Date().toISOString(),
                    status: edit.status,
                    reviewer: edit.reviewer,
                    reason: edit.reason,
                  },
                ],
              }
              void service
                .saveOperation('welfareCases', next)
                .then(() => {
                  setEdit(null)
                  setError('')
                  return load()
                })
                .catch((err) => setError((err as Error).message))
            }}
          >
            <h3>복지 신청 · 기준표 체크 평가</h3>
            <div className="formGrid">
              <label>
                직원
                <NativeSelect
                  value={edit.employeeId}
                  onChange={(e) => setEdit({ ...edit, employeeId: e.target.value })}
                >
                  {employees.map((e) => (
                    <option key={e.employmentId} value={e.employmentId}>
                      {e.employeeNumber} · {e.name} ({e.organizationName})
                    </option>
                  ))}
                </NativeSelect>
              </label>
              <label>
                상태
                <NativeSelect
                  value={edit.status}
                  onChange={(e) => setEdit({ ...edit, status: e.target.value as WelfareCase['status'] })}
                >
                  {Object.entries(welfareStatusLabels).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </NativeSelect>
              </label>
            </div>

            {edit.evaluationCriteria.map((c, i) => {
              const def = findRubricDef(c.name)
              const checkedIds = c.checkedIds ?? []
              return (
                <div className="welfareCriterionBox" key={i}>
                  <div className="formGrid">
                    <label>
                      평가 항목
                      <Input
                        value={c.name}
                        onChange={(e) =>
                          setEdit({
                            ...edit,
                            evaluationCriteria: edit.evaluationCriteria.map((x, j) =>
                              i === j ? { ...x, name: e.target.value } : x,
                            ),
                          })
                        }
                      />
                    </label>
                    <label>
                      가중치 (%)
                      <Input
                        type="number"
                        min="0"
                        max="100"
                        value={c.weight}
                        onChange={(e) =>
                          setEdit({
                            ...edit,
                            evaluationCriteria: edit.evaluationCriteria.map((x, j) =>
                              i === j ? { ...x, weight: Number(e.target.value) } : x,
                            ),
                          })
                        }
                      />
                    </label>
                    <label>
                      점수 (0~5)
                      <Input
                        type="number"
                        step="0.1"
                        min="0"
                        max="5"
                        value={c.score}
                        onChange={(e) =>
                          setEdit({
                            ...edit,
                            evaluationCriteria: edit.evaluationCriteria.map((x, j) =>
                              i === j ? { ...x, score: Number(e.target.value) } : x,
                            ),
                          })
                        }
                      />
                    </label>
                  </div>
                  {def && (
                    <div className="welfareCheckList">
                      {def.items.map((item) => {
                        const checked = checkedIds.includes(item.id)
                        return (
                          <label
                            key={item.id}
                            className={`welfareCheckItem${checked ? ' checked' : ''}`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => {
                                const nextIds = toggleRubricItem(def, checkedIds, item.id)
                                const nextScore = calculateCriterionScore(def, nextIds)
                                setEdit({
                                  ...edit,
                                  evaluationCriteria: edit.evaluationCriteria.map((x, j) =>
                                    i === j ? { ...x, checkedIds: nextIds, score: nextScore } : x,
                                  ),
                                })
                              }}
                            />
                            <span>
                              <strong>
                                {item.label} (+{item.points.toFixed(1)}점)
                              </strong>
                              <span className="welfareRubricHint">{item.evidenceHint}</span>
                            </span>
                          </label>
                        )
                      })}
                    </div>
                  )}
                </div>
              )
            })}

            <Button
              type="button"
              variant="outline"
              onClick={() =>
                setEdit({
                  ...edit,
                  evaluationCriteria: [
                    ...edit.evaluationCriteria,
                    { name: '추가 회사정책', weight: 0, score: 0, checkedIds: [] },
                  ],
                })
              }
            >
              기준 추가
            </Button>

            <div className="welfareScoreBar">
              <span>계산 총점: {score} / 100점</span>
              <span style={{ fontWeight: 500, fontSize: 12 }}>
                자동 선정하지 않으며 HR 확정자와 사유 입력 후 최종 저장됩니다.
              </span>
            </div>

            <div className="formGrid">
              <label>
                HR 확정자
                <Input
                  value={edit.reviewer}
                  onChange={(e) => setEdit({ ...edit, reviewer: e.target.value })}
                />
              </label>
              <label>
                선정·평가 사유
                <Textarea
                  value={edit.reason}
                  onChange={(e) => setEdit({ ...edit, reason: e.target.value })}
                />
              </label>
            </div>

            {edit.history.length > 0 && (
              <details>
                <summary>평가·변경 이력 ({edit.history.length}건)</summary>
                {edit.history.map((h, i) => (
                  <p key={i} style={{ fontSize: 12 }}>
                    {h.at.slice(0, 16).replace('T', ' ')} · {welfareStatusLabels[h.status as WelfareCase['status']] ?? h.status} · {h.reviewer} · {h.reason}
                  </p>
                ))}
              </details>
            )}

            <div className="toolbar">
              <Button type="submit" variant="default">
                저장 · HR 확정
              </Button>
              <Button type="button" variant="outline" onClick={() => setEdit(null)}>
                닫기
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  )
}
