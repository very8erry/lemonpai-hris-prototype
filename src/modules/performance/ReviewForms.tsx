import { useState, useRef } from 'react'
import { Btn, Field, Num, Table, Tick, Panel, choices, opts, useDraft, type Context } from './ui'
import {
  blank,
  label,
  active,
  finalScore,
  type Goal,
  type Subject,
  type Mark,
  type Review,
  type Competency,
} from './model'
import { inScope, flags, newGoal } from './structure'
import { previous, achievement, goalPoints } from './scoring'
import {
  getCompetencyRubric,
  getSubjectStageBadge,
  qualitativeGoalChecklist,
  recommendLevelFromChecklist,
} from './rubrics'
import { EvidenceInspectorModal } from './EvidenceInspectorModal'
import { template, parseSheet, download } from './workbook'
import { FileDown, Upload } from 'lucide-react'

export function PersonList({ ctx, close }: { ctx: Context; close: () => void }) {
  const { src, all, r, send } = ctx
  const [q, set] = useState(''),
    [org, orgSet] = useState(''),
    [job, jobSet] = useState(''),
    [grade, gradeSet] = useState('')
  const [selected, choose] = useState<string[]>([])
  const pool = all.filter(
    (x) => !r.subjects.some((s) => s.person.id === x.id) && inScope(x, r.policy, src.company),
  )
  const list = pool.filter(
    (x) =>
      (!org || x.orgName === org) &&
      (!job || x.job === job) &&
      (!grade || x.grade === grade) &&
      label(x).includes(q.trim()),
  )
  return (
    <Panel
      title={'평가 대상 추가 · ' + list.length + '명'}
      close={close}
      footer={
        <>
          <Btn onClick={close}>취소</Btn>
          <Btn
            primary
            disabled={!selected.length}
            onClick={() => send({ kind: '대상 추가', ids: selected }, close)}
          >
            {selected.length}명 추가
          </Btn>
        </>
      }
    >
      <div className="ev-line">
        <Field name="성명·사번" value={q} on={set} />
        <Field
          name="조직"
          value={org}
          options={opts(
            pool.map((x) => x.orgName),
            '모든 조직',
          )}
          on={orgSet}
        />
        <Field
          name="직무"
          value={job}
          options={opts(
            pool.map((x) => x.job),
            '모든 직무',
          )}
          on={jobSet}
        />
        <Field
          name="직급"
          value={grade}
          options={opts(
            pool.map((x) => x.grade),
            '모든 직급',
          )}
          on={gradeSet}
        />
      </div>
      <Table
        heads={[
          <Tick
            title="대상 전체 선택"
            value={!!list.length && list.every((p) => selected.includes(p.id))}
            on={(v) =>
              choose(
                v
                  ? [...new Set([...selected, ...list.map((p) => p.id)])]
                  : selected.filter((id) => !list.some((p) => p.id === id)),
              )
            }
          />,
          '직원',
          '조직',
          '직무',
          '직급',
          '상태',
        ]}
      >
        {list.map((p) => (
          <tr key={p.id}>
            <td>
              <Tick
                title={p.number}
                value={selected.includes(p.id)}
                on={(v) => choose(v ? [...selected, p.id] : selected.filter((id) => id !== p.id))}
              />
            </td>
            <td>{label(p)}</td>
            <td>{p.orgName}</td>
            <td>{p.job}</td>
            <td>{p.grade}</td>
            <td>{p.status}</td>
          </tr>
        ))}
      </Table>
    </Panel>
  )
}
export function Roster(ctx: Context) {
  const { rows, src, r, ids, selection, all, hr, send } = ctx
  const [add, set] = useState(false),
    [index, setIndex] = useState(
      Math.max(
        0,
        r.policy.reviewers.findIndex((v) => v.role !== '자기'),
      ),
    ),
    [by, setBy] = useState(''),
    [reason, setReason] = useState('')
  const [id, detail] = useState('')
  const s = rows.find((x) => x.person.id === id)
  const names = new Map(all.map((p) => [p.id, label(p)]))
  const can = hr && r.phase <= 2
  return (
    <>
      {can && (
        <div className="ev-line">
          {!r.phase && (
            <Btn primary onClick={() => set(true)}>
              + 대상 추가
            </Btn>
          )}
          <Field
            name="배정 단계"
            value={index}
            options={r.policy.reviewers.flatMap((v, i) =>
              v.role === '자기' ? [] : [[String(i), i + 1 + ' · ' + v.role] as [string, string]],
            )}
            on={(x) => setIndex(Number(x))}
          />
          <Field
            name="변경할 평가자"
            options={choices(all.map((x) => ({ id: x.id, name: label(x) + ' · ' + x.orgName })))}
            value={by}
            on={setBy}
          />
          <Field name="변경·제외 사유" required value={reason} on={setReason} />
          <Btn
            disabled={!ids.length || !by}
            onClick={() => send({ kind: '평가자 변경', ids, index, by, reason })}
          >
            일괄 배정
          </Btn>
          <Btn disabled={!ids.length} onClick={() => send({ kind: '대상 제외', ids, reason })}>
            제외
          </Btn>
          {r.phase === 0 && (
            <Btn disabled={!ids.length} onClick={() => send({ kind: '제외 해제', ids, reason })}>
              제외 해제
            </Btn>
          )}
        </div>
      )}
      <Table
        heads={[
          <Tick
            title="조회 대상 전체 선택"
            value={rows.length > 0 && ids.length === rows.length}
            on={(v) =>
              selection.toggle(
                rows.map((x) => x.person.id),
                v,
              )
            }
          />,
          '사번 · 성명',
          '조직',
          '직무',
          '직급',
          '직책',
          '평가자',
          '제출',
          '인사 변동',
          '상태',
        ]}
      >
        {rows.map((x) => {
          const t = x.person,
            issues = [...new Set([...x.flags, ...flags(src, r, t)])]
          return (
            <tr key={t.id}>
              <td>
                <Tick
                  title={t.number + ' 선택'}
                  value={ids.includes(t.id)}
                  on={(v) => selection.toggle([t.id], v)}
                />
              </td>
              <td>
                <button className="ev-link" onClick={() => detail(t.id)}>
                  {label(t)}
                </button>
              </td>
              <td>{t.orgName}</td>
              <td>{t.job}</td>
              <td>{t.grade}</td>
              <td>{t.title}</td>
              <td>
                {x.reviews
                  .map((v) => v.role + ' ' + (names.get(v.by)?.split(' · ')[1] ?? '미배정'))
                  .join(' / ')}
              </td>
              <td>
                {x.reviews.filter((v) => v.submitted).length} / {x.reviews.length}
              </td>
              <td className={issues.length ? 'ev-warn' : ''}>{issues.join(', ') || '—'}</td>
              <td>
                {x.excluded
                  ? '제외 · ' + x.excluded
                  : r.phase >= 6
                    ? '확정'
                    : x.reviews.every((v) => v.submitted)
                      ? '제출 완료'
                      : r.phase === 2
                        ? '진행 중'
                        : r.phase === 1
                          ? '목표 설정'
                          : '준비'}
              </td>
            </tr>
          )
        })}
      </Table>
      {!rows.length && <p>조회된 대상이 없습니다.</p>}
      {add && <PersonList ctx={ctx} close={() => set(false)} />}
      {s && (
        <Panel title={label(s.person) + ' · 기준일 ' + r.asOf} close={() => detail('')}>
          <p>
            {[s.person.orgName, s.person.job, s.person.grade, s.person.title, s.person.status].join(
              ' · ',
            )}
          </p>
          <h4>평가자 및 제출 상태</h4>
          {s.reviews.map((v, i) => (
            <div className="ev-line" key={i}>
              <b>{v.role}</b>
              <span>{names.get(v.by) ?? '배정 필요'}</span>
              <span>
                {r.policy.reviewers[i].reference ? '참고용' : r.policy.reviewers[i].weight + '%'}
              </span>
              <span>{v.submitted ? '제출' : '대기'}</span>
            </div>
          ))}
          <h4>기간 중 변동</h4>
          <p>{[...new Set([...s.flags, ...flags(src, r, s.person)])].join(' · ') || '특이사항 없음'}</p>
          {src.assignments
            .filter((x) => x.employmentId === id)
            .map((x) => (
              <p key={x.id}>
                {x.effectiveFrom} ~ {x.effectiveTo ?? '현재'} · {src.organs[x.organizationId]} · {x.job}{' '}
                · {x.grade}
              </p>
            ))}
          {src.leaves
            .filter((x) => x.employmentId === id)
            .map((x) => (
              <p key={x.id}>
                {x.startDate} ~ {x.endDate ?? '계속'} · 휴직
              </p>
            ))}
          <Gap ctx={ctx} s={s} />
        </Panel>
      )}
    </>
  )
}
export function Gap({ ctx, s }: { ctx: Context; s: Subject }) {
  const { r, st } = ctx,
    prev = previous(st, r, s.person.id)[0],
    sc = finalScore(s)
  return (
    <>
      <h4>역량별 요구 수준과 실제 수준</h4>
      <Table heads={['역량', '요구', '실제', '격차', '전회', '변화']}>
        {s.checks.map((q) => {
          const level = sc?.levels[q.code],
            last = prev?.score.levels[q.code]
          return (
            <tr key={q.code}>
              <td>{r.catalog.skills.find((x) => x.code === q.code)?.name}</td>
              <td>{q.level}</td>
              <td>{level ?? '—'}</td>
              <td>{level ? +(level - q.level).toFixed(2) : '—'}</td>
              <td>{last ?? '—'}</td>
              <td>{level && last ? +(level - last).toFixed(2) : '—'}</td>
            </tr>
          )
        })}
      </Table>
    </>
  )
}
const extra = { OKR: '핵심결과 (KR)', MBO: '완료 조건', BSC: 'BSC 관점', KPI: '측정 기준' }
function GoalPanel({ ctx, s, close }: { ctx: Context; s: Subject; close: () => void }) {
  const { send, r, hr } = ctx,
    { d, change } = useDraft(s.goals)
  const plan = hr && r.phase === 1,
    actual = hr && r.phase === 2 && !s.reviews.some((x) => x.submitted)
  const edit = (i: number, fn: (g: Goal) => void) => change((x) => fn(x[i]))
  const totalWeight = d.reduce((sum, g) => sum + (Number.isFinite(g.weight) ? g.weight : 0), 0)
  const approvedCount = d.filter((g) => g.approved).length
  const weightedScore = totalWeight
    ? Math.round(
        (d.reduce((sum, g) => {
          const pts = achievement(g, r.policy) === null ? null : goalPoints(g, r.policy, null)
          return sum + (pts ?? 0) * g.weight
        }, 0) /
          totalWeight) *
          10,
      ) / 10
    : null
  const avgAch = (() => {
    const measured = d.map((g) => ({ g, ach: achievement(g, r.policy) })).filter((x) => x.ach !== null)
    if (!measured.length) return null
    const w = measured.reduce((sum, x) => sum + x.g.weight, 0) || measured.length
    return (
      Math.round(
        (measured.reduce((sum, x) => sum + (x.ach ?? 0) * (measured.reduce((a, b) => a + b.g.weight, 0) ? x.g.weight : 1), 0) /
          w) *
          10,
      ) / 10
    )
  })()

  return (
    <Panel
      close={close}
      title={label(s.person) + ' · 목표 및 실적'}
      footer={
        plan || actual ? (
          <>
            <Btn onClick={close}>취소</Btn>
            <Btn
              primary
              onClick={() =>
                send({ kind: plan ? '목표 저장' : '실적 등록', id: s.person.id, goals: d }, close)
              }
            >
              {plan ? '목표 저장' : '실적 등록'}
            </Btn>
          </>
        ) : undefined
      }
    >
      <div className="ev-goal-hero">
        <div className="ev-goal-profile">
          <div className="ev-goal-avatar">{s.person.name.slice(0, 1)}</div>
          <div>
            <strong>{label(s.person)}</strong>
            <div className="ev-goal-badges">
              <span>{s.person.orgName}</span>
              <span>{s.person.job}</span>
              <span>{s.person.grade}</span>
            </div>
          </div>
        </div>
        <div className="ev-goal-hero-kpis">
          <div>
            <small>가중치 합계</small>
            <strong>{totalWeight}%</strong>
          </div>
          <div>
            <small>승인 현황</small>
            <strong>
              {approvedCount} / {d.length}
            </strong>
          </div>
          <div>
            <small>가중 달성률</small>
            <strong>{avgAch === null ? '정성' : `${avgAch}%`}</strong>
          </div>
          {weightedScore !== null && !plan && (
            <div>
              <small>예상 환산 점수</small>
              <strong>{weightedScore}점</strong>
            </div>
          )}
        </div>
      </div>

      {d.map((g, i) => {
        const ach = achievement(g, r.policy)
        const pts = ach === null ? null : goalPoints(g, r.policy, null)
        const progressPct = ach === null ? 0 : Math.min(100, Math.max(0, ach))
        const progressTone =
          ach === null ? 'muted' : ach >= 100 ? 'ok' : ach >= 80 ? 'good' : 'warn'
        const parentName = r.objectives.find((o) => o.id === g.parent)?.name
        return (
          <section key={g.id} className="ev-goal-card">
            <div className="ev-goal-card-head">
              <div className="ev-goal-card-title">
                <span className="ev-goal-index">#{i + 1}</span>
                <span className="ev-goal-method">{g.method}</span>
                <h4>{g.name || '새 목표'}</h4>
              </div>
              <div className="ev-goal-card-pills">
                <span className="ev-goal-pill">가중치 {g.weight}%</span>
                <span className={`ev-goal-pill ${g.approved ? 'ok' : 'pending'}`}>
                  {g.approved ? '승인 완료' : '작성 중'}
                </span>
                {plan && d.length > 1 && (
                  <Btn
                    onClick={() => {
                      if (confirm('이 목표를 삭제하시겠습니까?')) change((x) => x.splice(i, 1))
                    }}
                  >
                    삭제
                  </Btn>
                )}
              </div>
            </div>

            {plan ? (
              <div className="ev-goal-form">
                <div className="ev-line">
                  <Field
                    name="목표 방식"
                    options={['KPI', 'MBO', 'OKR', 'BSC']}
                    value={g.method}
                    on={(v) =>
                      edit(i, (x) => {
                        x.method = v as Goal['method']
                        x.extra = ''
                        x.direction = v === 'MBO' ? '정성' : '상향'
                      })
                    }
                  />
                  <Field
                    name="상위 조직 목표"
                    required
                    value={g.parent}
                    options={choices(r.objectives.filter((o) => o.org === s.person.org))}
                    on={(v) => edit(i, (x) => (x.parent = v))}
                  />
                  <Num name="가중치 (%)" n={g.weight} on={(v) => edit(i, (x) => (x.weight = v))} />
                </div>
                <div className="ev-line">
                  <Field
                    width={270}
                    name={g.method === 'OKR' ? '목표 (Objective)' : '목표명'}
                    required
                    value={g.name}
                    on={(v) => edit(i, (x) => (x.name = v))}
                  />
                  {g.method !== 'KPI' && (
                    <Field
                      name={extra[g.method]}
                      required
                      value={g.extra}
                      options={
                        g.method === 'BSC'
                          ? opts(['재무', '고객', '내부 프로세스', '학습과 성장'])
                          : undefined
                      }
                      on={(v) => edit(i, (x) => (x.extra = v))}
                    />
                  )}
                </div>
                <Field
                  name="설정 근거"
                  required
                  value={g.basis}
                  on={(v) => edit(i, (x) => (x.basis = v))}
                />
                <div className="ev-line">
                  <Field
                    name="지표"
                    required
                    value={g.metric}
                    on={(v) => edit(i, (x) => (x.metric = v))}
                  />
                  <Field name="단위" width={75} value={g.unit} on={(v) => edit(i, (x) => (x.unit = v))} />
                  <Field
                    name="방향"
                    value={g.direction}
                    options={['상향', '하향', '정성']}
                    on={(v) => edit(i, (x) => (x.direction = v as Goal['direction']))}
                  />
                  {g.direction !== '정성' && (
                    <Field
                      type="number"
                      width={85}
                      name="목표값"
                      required
                      value={g.target}
                      on={(v) => edit(i, (x) => (x.target = v === '' ? null : +v))}
                    />
                  )}
                </div>
                <div className="ev-line">
                  <Field
                    name="측정 시작"
                    type="date"
                    value={g.from}
                    on={(v) => edit(i, (x) => (x.from = v))}
                  />
                  <Field
                    name="측정 종료"
                    type="date"
                    value={g.to}
                    on={(v) => edit(i, (x) => (x.to = v))}
                  />
                </div>
              </div>
            ) : (
              <>
                <div className="ev-goal-meta">
                  <div>
                    <small>상위 조직 목표</small>
                    <span>{parentName || '—'}</span>
                  </div>
                  <div>
                    <small>측정 지표 · 기준</small>
                    <span>
                      {[g.metric, g.direction, g.direction === '정성' ? '정성평가' : `${g.target}${g.unit}`]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </div>
                  <div>
                    <small>설정 근거</small>
                    <span>{g.basis || '—'}</span>
                  </div>
                  <div>
                    <small>측정 기간</small>
                    <span>
                      {g.from} ~ {g.to}
                    </span>
                  </div>
                </div>

                {g.direction !== '정성' && (
                  <div className="ev-goal-progress">
                    <div className="ev-goal-progress-top">
                      <span>
                        실적 <strong>{g.actual ?? '미입력'}</strong> / 목표{' '}
                        <strong>
                          {g.target}
                          {g.unit}
                        </strong>{' '}
                        ({g.direction})
                      </span>
                      <span className={`ev-goal-ach ${progressTone}`}>
                        {ach === null ? '달성률 대기' : `달성률 ${ach}%`}
                        {pts !== null ? ` · 환산 ${pts}점` : ''}
                      </span>
                    </div>
                    <div className="ev-goal-bar">
                      <i className={progressTone} style={{ width: `${progressPct}%` }} />
                    </div>
                  </div>
                )}

                <div className="ev-goal-form">
                  {g.direction !== '정성' && (
                    <div className="ev-goal-actual-row">
                      <Field
                        width={180}
                        name={`실적값${g.unit ? ` (${g.unit})` : ''}`}
                        type="number"
                        value={g.actual}
                        disabled={!actual}
                        on={(v) => edit(i, (x) => (x.actual = v === '' ? null : +v))}
                      />
                      <span className="ev-goal-actual-hint">
                        목표 대비 {ach === null ? '—' : `${ach}%`}
                        {g.actual !== null && g.target !== null
                          ? ` (${g.actual - g.target >= 0 ? '+' : ''}${(g.actual - g.target).toLocaleString()}${g.unit})`
                          : ''}
                      </span>
                    </div>
                  )}
                  <Field
                    name="실적 근거"
                    required
                    disabled={!actual}
                    type="area"
                    value={g.evidence}
                    on={(v) => edit(i, (x) => (x.evidence = v))}
                  />
                  <Field
                    name="중간점검 의견"
                    required={r.policy.checkpoint}
                    disabled={!actual}
                    value={g.check}
                    on={(v) => edit(i, (x) => (x.check = v))}
                  />
                </div>
              </>
            )}
          </section>
        )
      })}
      {plan && <Btn onClick={() => change((x) => x.push(newGoal(r, s.person.org)))}>+ 개인 목표</Btn>}
    </Panel>
  )
}
export function Goals(ctx: Context) {
  const { r, rows, ids, hr, selection, send } = ctx
  const [id, set] = useState(''),
    [org, setOrg] = useState(r.objectives[0]?.org ?? ''),
    [name, rename] = useState(r.objectives[0]?.name ?? '')
  const s = rows.find((x) => x.person.id === id)
  if (!r.policy.performance) return <p>역량 단독 회차입니다.</p>
  return (
    <>
      {hr && r.phase <= 1 && (
        <div className="ev-line">
          <Field
            name="조직"
            options={r.objectives.map((o) => [o.org, ctx.src.organs[o.org]] as [string, string])}
            value={org}
            on={(v) => {
              setOrg(v)
              rename(r.objectives.find((o) => o.org === v)?.name ?? '')
            }}
          />
          <Field name="조직 성과목표" width={280} required value={name} on={rename} />
          <Btn onClick={() => send({ kind: '조직 목표', org, name })}>조직 목표 저장</Btn>
          <Btn
            primary
            disabled={!ids.length || r.phase !== 1}
            onClick={() => send({ kind: '목표 승인', ids })}
          >
            선택 승인
          </Btn>
        </div>
      )}
      <Table
        heads={[
          <Tick
            title="목표 전체 선택"
            value={!!rows.length && ids.length === rows.length}
            on={(v) =>
              selection.toggle(
                rows.map((x) => x.person.id),
                v,
              )
            }
          />,
          '직원',
          '상위 조직 목표',
          '개인 목표',
          '승인',
          '실적',
          '중간점검',
          '상세',
        ]}
      >
        {rows.map((x) => (
          <tr key={x.person.id}>
            <td>
              <Tick
                title={x.person.number}
                value={ids.includes(x.person.id)}
                on={(v) => selection.toggle([x.person.id], v)}
              />
            </td>
            <td>{label(x.person)}</td>
            <td>{r.objectives.find((o) => o.org === x.person.org)?.name}</td>
            <td>
              {x.goals[0]?.name || '미등록'} {x.goals.length > 1 ? '외 ' + (x.goals.length - 1) : ''}
            </td>
            <td>{x.goals.every((g) => g.approved) ? '완료' : '대기'}</td>
            <td>
              {x.goals.filter((g) => g.evidence).length}/{x.goals.length}
            </td>
            <td>{x.goals.every((g) => g.check) ? '완료' : '—'}</td>
            <td>
              <Btn onClick={() => set(x.person.id)}>목표·실적</Btn>
            </td>
          </tr>
        ))}
      </Table>
      {s && <GoalPanel ctx={ctx} s={s} close={() => set('')} />}
    </>
  )
}

function MarkLine({
  m,
  on,
  max,
  auto,
  bars,
  rubric,
  round,
  skill,
  subjectId,
  disabled,
  onInspect,
}: {
  m: Mark
  on: (m: Mark) => void
  max: number
  auto?: number
  bars?: string[]
  rubric?: ReturnType<typeof getCompetencyRubric>
  round?: Context['r']
  skill?: Competency
  subjectId?: string
  disabled: boolean
  onInspect?: (target: { level?: number; toolName?: string }) => void
}) {
  const checklist = rubric ? rubric.checklist : auto === undefined && !bars ? qualitativeGoalChecklist : null
  const [checkedIds, setCheckedIds] = useState<string[]>(() => {
    if (!checklist || m.state !== '평가' || m.value === null) return []
    return checklist.filter((item) => item.indicatorLevel <= m.value!).map((item) => item.id)
  })
  const tools = rubric ? rubric.psychometricTools : ['STAR 행동근거', '기대성과 체크리스트']
  const rec = checklist ? recommendLevelFromChecklist(checkedIds, checklist, tools) : null

  const selectLevel = (lvl: number) => {
    on({ ...m, value: lvl, state: '평가' })
    if (checklist) {
      setCheckedIds(checklist.filter((item) => item.indicatorLevel <= lvl).map((item) => item.id))
    }
  }

  return (
    <>
      <div className="ev-line">
        <Field
          name="구분"
          disabled={disabled}
          options={['미평가', '평가', '해당 없음', '평가 제외']}
          value={m.state}
          on={(v) => {
            on({ ...m, state: v as Mark['state'], value: null })
            if (v !== '평가') setCheckedIds([])
          }}
        />
        {auto !== undefined ? (
          <strong>{auto}점</strong>
        ) : bars ? (
          <Field
            name="행동 수준"
            disabled={disabled || m.state !== '평가'}
            value={m.value}
            options={opts(['1', '2', '3', '4', '5'])}
            on={(v) => {
              const lvl = v ? +v : null
              on({ ...m, value: lvl })
              if (checklist && lvl !== null) {
                setCheckedIds(checklist.filter((item) => item.indicatorLevel <= lvl).map((item) => item.id))
              }
            }}
          />
        ) : (
          <Field
            name={'평점 (0~' + max + ')'}
            disabled={disabled || m.state !== '평가'}
            type="number"
            value={m.value}
            on={(v) => on({ ...m, value: v !== '' ? +v : null })}
          />
        )}
        <Field
          name="평가 근거"
          required
          width={245}
          disabled={disabled}
          value={m.reason}
          on={(v) => on({ ...m, reason: v })}
        />
      </div>

      {checklist && (
        <div className="ev-rubric-box">
          <div className="ev-rubric-head">
            <div>
              <strong>
                {rubric ? '지표 기준 메뉴판 (행동·발화·심리/직무 진단 체크)' : '정성 성과 STAR 기준 메뉴판'}
              </strong>
              {m.state === '평가' && m.value !== null && (
                <small style={{ marginLeft: 8 }}>
                  평정 {m.value}단계 기준 확인 항목 {checkedIds.length}/{checklist.length}건
                </small>
              )}
            </div>
            <div className="ev-rubric-tags">
              {tools.map((t) =>
                onInspect ? (
                  <button
                    type="button"
                    key={t}
                    className="ev-rubric-tag-btn"
                    title={`${t} 측정 기준 및 실제 데이터 근거 확인`}
                    onClick={() => onInspect({ toolName: t })}
                  >
                    {t} ↗
                  </button>
                ) : (
                  <span key={t} className="ev-rubric-tag">
                    {t}
                  </span>
                ),
              )}
            </div>
          </div>
          <div className="ev-rubric-checklist">
            {checklist.map((item) => {
              const checked = checkedIds.includes(item.id)
              return (
                <label key={item.id} className={`ev-rubric-check${checked ? ' checked' : ''}`}>
                  <input
                    type="checkbox"
                    disabled={disabled}
                    checked={checked}
                    onChange={() =>
                      setCheckedIds((prev) =>
                        prev.includes(item.id) ? prev.filter((x) => x !== item.id) : [...prev, item.id],
                      )
                    }
                  />
                  <span>
                    <b>
                      [{item.category} · {item.indicatorLevel}단계]
                    </b>{' '}
                    {item.label}
                    <small>{item.evidenceHint}</small>
                  </span>
                </label>
              )
            })}
          </div>
          {!disabled && rec && (
            <div className="ev-rubric-apply">
              <span>
                체크 기준 추천:{' '}
                <strong>
                  {Math.min(bars ? 5 : max, rec.level)}
                  {bars ? '단계' : '점'}
                </strong>
              </span>
              <Btn
                primary
                onClick={() =>
                  on({
                    ...m,
                    state: '평가',
                    value: Math.min(bars ? 5 : max, rec.level),
                    reason: rec.summaryReason,
                  })
                }
              >
                체크 기준으로 점수·근거 자동 반영
              </Btn>
            </div>
          )}
        </div>
      )}

      {bars && (
        <ol className="ev-bars">
          {bars.map((b, i) => {
            const lvl = i + 1
            const detail = rubric?.levels[i]
            const badge =
              round && skill && subjectId
                ? getSubjectStageBadge(round, skill, lvl, subjectId)
                : null
            const tone =
              badge?.verdict === '충족'
                ? 'ok'
                : badge?.verdict === '부분 충족'
                  ? 'pending'
                  : 'fail'
            return (
              <li key={i} className={`ev-bar-card${m.value === lvl ? ' selected' : ''}`}>
                <button
                  type="button"
                  className="ev-bar-select"
                  disabled={disabled}
                  onClick={() => selectLevel(lvl)}
                >
                  <span className="ev-bar-title">
                    {m.value === lvl && <span className="ev-bar-check">✓</span>}
                    <strong>{detail ? detail.opmTitle : `${lvl}단계`}</strong> · {b}
                  </span>
                  {detail && (
                    <span className="ev-bar-sub">
                      행동·발화 예: {detail.behaviors.join(' / ')} · 검증: {detail.verificationMethod}
                    </span>
                  )}
                </button>
                {detail && onInspect && (
                  <div className="ev-bar-footer">
                    {badge && (
                      <div className="ev-bar-verdict">
                        <span className={`ev-goal-pill ${tone}`}>{badge.verdict}</span>
                        <small>{badge.summary}</small>
                      </div>
                    )}
                    <button
                      type="button"
                      className="ev-evidence-link-btn"
                      onClick={(e) => {
                        e.stopPropagation()
                        onInspect({ level: lvl })
                      }}
                    >
                      {lvl}단계 지표 근거 확인 ↗
                    </button>
                  </div>
                )}
              </li>
            )
          })}
        </ol>
      )}
    </>
  )
}
function Rate({
  ctx,
  s,
  review,
  close,
}: {
  ctx: Context
  s: Subject
  review: Review
  close: () => void
}) {
  const { r, send } = ctx,
    { d, change } = useDraft(review),
    lock = d.submitted || r.phase !== 2 || ctx.committee
  const [inspector, setInspector] = useState<{
    skill: Competency
    level?: number
    toolName?: string
  } | null>(null)
  const save = (submit: boolean) =>
    send({ kind: submit ? '평가 제출' : '평가 저장', rows: [{ id: s.person.id, review: d }] }, close)
  return (
    <>
      <Panel
        title={label(s.person) + ' · ' + d.role + '평가'}
        close={close}
        footer={
          lock ? undefined : (
            <>
              <Btn onClick={() => save(false)}>임시 저장</Btn>
              <Btn primary onClick={() => save(true)}>
                평가 제출
              </Btn>
            </>
          )
        }
      >
        {s.goals.map((g) => {
          const a = achievement(g, r.policy)
          return (
            <section key={g.id}>
              <h4>
                성과 · {g.method} · {g.name} ({g.weight}%)
              </h4>
              <p>
                {[
                  g.extra,
                  g.metric,
                  g.direction,
                  g.direction === '정성' ? '' : (g.actual ?? '미등록') + ' / ' + g.target + g.unit,
                  a === null ? '수기 평가' : '달성률 ' + a + '%',
                  g.evidence,
                  g.check,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              <MarkLine
                m={d.goals[g.id] ?? blank()}
                disabled={lock}
                on={(m) => change((v) => (v.goals[g.id] = m))}
                max={r.policy.scale}
                auto={a === null ? undefined : goalPoints(g, r.policy, null)}
              />
            </section>
          )
        })}
        {s.checks.map((q) => {
          const skill = r.catalog.skills.find((c) => c.code === q.code)!
          const rubric = getCompetencyRubric(skill)
          return (
            <section key={q.code}>
              <h4>
                {skill.kind} · {skill.name} · 요구 {q.level}단계
              </h4>
              <p>{skill.definition}</p>
              <MarkLine
                disabled={lock}
                max={5}
                m={d.skills[q.code] ?? blank()}
                bars={skill.bars}
                rubric={rubric}
                round={r}
                skill={skill}
                subjectId={s.person.id}
                on={(m) => change((v) => (v.skills[q.code] = m))}
                onInspect={(target) => setInspector({ skill, ...target })}
              />
            </section>
          )
        })}
      </Panel>
      {inspector && (
        <EvidenceInspectorModal
          ctx={ctx}
          skill={inspector.skill}
          level={inspector.level}
          toolName={inspector.toolName}
          subjectId={s.person.id}
          close={() => setInspector(null)}
        />
      )}
    </>
  )
}
export function Forms(ctx: Context) {
  const { r, rows, hr, all, a, commit, action } = ctx,
    [open, set] = useState(''),
    input = useRef<HTMLInputElement>(null)
  const names = new Map(all.map((p) => [p.id, label(p)])),
    numbers = new Map(all.map((p) => [p.id, p.number]))
  const [pick, assign] = useState(''),
    by = a.role === '평가자' ? a.id : pick
  const people = rows
    .flatMap((s) => s.reviews.map((v) => ({ s, v, key: s.person.id + '|' + v.by })))
    .filter((x) => !by || x.v.by === by)
  const chosen = people.find((p) => p.key === open)
  const pending = active(r).filter((s) => s.reviews.some((v) => v.by === by && !v.submitted)).length
  if (r.phase < 2) return <p>목표 확정 후 평가표가 열립니다.</p>
  return (
    <>
      {r.phase === 2 && !ctx.committee && (
        <div className="ev-line">
          {hr && (
            <Field
              name="평가자별 양식"
              options={choices(
                [...new Set(active(r).flatMap((s) => s.reviews.map((v) => v.by)))].map((id) => ({
                  id,
                  name: names.get(id) ?? id,
                })),
                '모든 평가자',
              )}
              value={pick}
              on={assign}
            />
          )}
          {by && <small>배정된 미제출 {pending}명 전체</small>}
          <Btn
            disabled={!pending}
            onClick={() =>
              action(async () =>
                download(await template(r, a, by, numbers), '평가표_' + numbers.get(by)),
              )
            }
          >
            <FileDown />
            양식 다운로드
          </Btn>
          <Btn disabled={!pending} onClick={() => input.current?.click()}>
            <Upload />
            결과 일괄 업로드
          </Btn>
          <input
            hidden
            type="file"
            accept=".xlsx"
            ref={input}
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f)
                action(async () => {
                  const parsed = await parseSheet(await f.arrayBuffer(), r, a, by, numbers)
                  if (confirm(parsed.length + '명의 평가를 제출하고 잠그시겠습니까?'))
                    await commit({ kind: '평가 제출', rows: parsed })
                })
            }}
          />
        </div>
      )}
      <Table
        heads={['대상자', '조직', '단계', '평가자', '반영률', '성과', '역량', '진행 상태', '평가표']}
      >
        {people.map(({ s, v, key }) => {
          const rule = r.policy.reviewers[s.reviews.indexOf(v)]
          return (
            <tr key={key}>
              <td>{label(s.person)}</td>
              <td>{s.person.orgName}</td>
              <td>{v.role}</td>
              <td>{names.get(v.by)}</td>
              <td>{rule.reference ? '참고' : rule.weight + '%'}</td>
              <td>{s.goals.length}건</td>
              <td>{s.checks.length}건</td>
              <td>{v.submitted ? '제출 완료' : '작성 중'}</td>
              <td>
                <Btn onClick={() => set(key)}>{v.submitted || ctx.committee ? '열람' : '작성'}</Btn>
              </td>
            </tr>
          )
        })}
      </Table>
      {chosen && <Rate ctx={ctx} s={chosen.s} review={chosen.v} close={() => set('')} />}
    </>
  )
}
