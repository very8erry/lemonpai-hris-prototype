import { useState } from 'react'
import { Btn, Field, Num, Table, Tick, opts, Panel, useDraft, type Context } from './ui'
import { phases, roles, scopes, type Policy, type Catalog, type Round, type Competency } from './model'
import { emptyRound, match, targets, withNewJobs, buildStageWindows } from './structure'
import { getCompetencyRubric, opmLevels } from './rubrics'
import { EvidenceInspectorModal } from './EvidenceInspectorModal'
import { StageDetailPanel, stageGuides, stageStatusLabel, summarizeStageSnapshot } from './StageDetailPanel'
import { seoulDate } from '../payroll/companyInfo'

export function RoundForm({
  ctx,
  create,
  close,
  select,
}: {
  ctx: Context
  create: boolean
  close: () => void
  select: (id: string) => void
}) {
  const { st, r, src, send } = ctx
  const { d, change } = useDraft<Round>(
    create ? emptyRound(src.company, st.catalog, +seoulDate().slice(0, 4)) : r,
  )
  const p = d.policy,
    edit = (fn: (p: Policy) => void) => change((x) => fn(x.policy))
  const values = targets(src, st.catalog, d.asOf)
  const scopeList =
    p.scope === '회사'
      ? [src.company]
      : p.scope === '조직'
        ? Object.entries(src.organs)
        : p.scope === '평가그룹'
          ? undefined
          : opts(
              values.map((x) =>
                p.scope === '직군'
                  ? x.family
                  : p.scope === '직무'
                    ? x.job
                    : p.scope === '직책'
                      ? x.title
                      : x.grade,
              ),
            )
  return (
    <Panel
      title={create ? '평가회차 만들기' : '평가제도 편집'}
      close={close}
      footer={
        <>
          <Btn onClick={close}>취소</Btn>
          <Btn
            primary
            onClick={() => {
              if (
                !create &&
                r.subjects.length &&
                (d.asOf !== r.asOf ||
                  d.start !== r.start ||
                  d.end !== r.end ||
                  JSON.stringify(p.reviewers) !== JSON.stringify(r.policy.reviewers)) &&
                !confirm(
                  '대상과 평가자를 다시 매칭합니다. 기존 수동 배정과 제외 설정이 초기화됩니다. 진행할까요?',
                )
              )
                return
              send({ kind: '회차 저장', draft: d }, () => {
                select(d.id)
                close()
              })
            }}
          >
            저장
          </Btn>
        </>
      }
    >
      <section>
        <h4>기본 정보</h4>
        <div className="ev-line">
          <Field name="회차명" required value={d.name} on={(v) => change((x) => (x.name = v))} />
          <Field name="목적" required value={d.purpose} on={(v) => change((x) => (x.purpose = v))} />
        </div>
        <div className="ev-line">
          {(['start', 'end', 'asOf'] as const).map((k, i) => (
            <Field
              key={k}
              required
              type="date"
              name={['평가 시작', '평가 종료', '기준일'][i]}
              value={d[k]}
              on={(v) =>
                change((x) => {
                  if (k === 'end' && x.end === x.asOf) x.asOf = v
                  x[k] = v
                  if (k === 'start' || k === 'end') {
                    x.windows = buildStageWindows(x.start, x.end)
                  }
                })
              }
            />
          ))}
        </div>
        <div className="ev-line">
          <Field
            name="적용 단위"
            value={p.scope}
            options={scopes}
            on={(v) =>
              edit((x) => {
                x.scope = v as Policy['scope']
                x.value = v === '회사' ? src.company : ''
              })
            }
          />
          <Field
            name={p.scope === '평가그룹' ? '그룹 사번 (쉼표 구분)' : '적용 범위'}
            required
            value={p.value}
            options={scopeList}
            on={(v) => edit((x) => (x.value = v))}
          />
        </div>
        <div className="ev-line">
          <Field
            name="포함 조건"
            value={p.include}
            hint="사번, 팀명, 직급, 재직 상태"
            on={(v) => edit((x) => (x.include = v))}
          />
          <Field
            name="제외 조건"
            value={p.exclude}
            hint="사번, 팀명, 직급, 재직 상태"
            on={(v) => edit((x) => (x.exclude = v))}
          />
        </div>
      </section>
      <section>
        <h4>반영 비율 (%)</h4>
        <div className="ev-line">
          <Num name="성과" n={p.performance} on={(v) => edit((x) => (x.performance = v))} />
          <Num name="역량" n={p.competency} on={(v) => edit((x) => (x.competency = v))} />
          <Field
            name="공개 범위"
            options={['종합만', '상세']}
            value={p.release}
            on={(v) => edit((x) => (x.release = v as Policy['release']))}
          />
        </div>
        <div className="ev-line">
          {st.catalog.types.map((k) => (
            <Num
              key={k}
              name={k}
              n={p.kindWeights[k] ?? 0}
              on={(v) => edit((x) => (x.kindWeights[k] = v))}
            />
          ))}
        </div>
      </section>
      <section>
        <h4>평가자별 반영</h4>
        {p.reviewers.map((q, i) => (
          <div className="ev-line" key={i}>
            <Field
              name={'평가자 ' + (i + 1)}
              value={q.role}
              options={roles}
              on={(v) => edit((x) => (x.reviewers[i].role = v as typeof q.role))}
            />
            <Field
              name="용도"
              value={q.reference ? '참고' : '점수 반영'}
              options={['참고', '점수 반영']}
              on={(v) =>
                edit((x) => {
                  x.reviewers[i].reference = v === '참고'
                  x.reviewers[i].weight = 0
                })
              }
            />
            <Num
              name="가중치 (%)"
              n={q.weight}
              disabled={q.reference}
              on={(v) => edit((x) => (x.reviewers[i].weight = v))}
            />
            <Btn onClick={() => edit((x) => x.reviewers.splice(i, 1))}>행 빼기</Btn>
          </div>
        ))}
        <Btn onClick={() => edit((x) => x.reviewers.push({ role: '동료', weight: 0, reference: true }))}>
          + 평가자
        </Btn>
      </section>
      <section>
        <h4>성과 산정과 검증</h4>
        <div className="ev-line">
          <Num name="점수 상한" n={p.cap} on={(v) => edit((x) => (x.cap = v))} />
          <Num name="정성 척도 최댓값" n={p.scale} on={(v) => edit((x) => (x.scale = v))} />
          <Num name="급변·편차 기준" n={p.threshold} on={(v) => edit((x) => (x.threshold = v))} />
        </div>
        <div className="ev-line">
          <Field
            name="목표값 0"
            value={p.zero}
            options={['일치 시 만점', '수기 심사']}
            on={(v) => edit((x) => (x.zero = v as Policy['zero']))}
          />
          <Field
            name="해당 없음·제외"
            value={p.missing}
            options={['재배분', '산출 보류']}
            on={(v) => edit((x) => (x.missing = v as Policy['missing']))}
          />
          <Field
            name="중간점검"
            value={p.checkpoint ? '필수' : '선택'}
            options={['필수', '선택']}
            on={(v) => edit((x) => (x.checkpoint = v === '필수'))}
          />
        </div>
        {p.bands.map((b, i) => (
          <div className="ev-line" key={i}>
            <Num name="달성률 이상 (%)" n={b.from} on={(v) => edit((x) => (x.bands[i].from = v))} />
            <Num name="환산점수" n={b.points} on={(v) => edit((x) => (x.bands[i].points = v))} />
            <Btn onClick={() => edit((x) => x.bands.splice(i, 1))}>행 빼기</Btn>
          </div>
        ))}
        <Btn onClick={() => edit((x) => x.bands.push({ from: 0, points: 0 }))}>+ 달성률 구간</Btn>
        {!p.bands.length && <small>구간이 없으면 달성률에 상한을 적용합니다.</small>}
      </section>
      <section>
        <h4>등급 구간 · 상한 미만, 100점 포함</h4>
        <div className="ev-line">
          <Field
            name="등급 방식"
            options={['절대', '상대']}
            value={p.mode}
            on={(v) => edit((x) => (x.mode = v as Policy['mode']))}
          />
          <Field
            name="동점 처리"
            options={['동점 동급', '성과 우선', '역량 우선']}
            value={p.tie}
            on={(v) => edit((x) => (x.tie = v as Policy['tie']))}
          />
        </div>
        {p.ranks.map((g, i) => (
          <div key={i} className="ev-line">
            <Field
              width={68}
              name="등급"
              value={g.name}
              on={(v) => edit((x) => (x.ranks[i].name = v))}
            />
            {(['min', 'max', 'quota'] as const).map((k, j) => (
              <Num
                key={k}
                name={['이상', '상한', '배분 %'][j]}
                n={g[k]}
                on={(v) => edit((x) => (x.ranks[i][k] = v))}
              />
            ))}
            <Btn onClick={() => edit((x) => x.ranks.splice(i, 1))}>행 빼기</Btn>
          </div>
        ))}
        <Btn
          onClick={() =>
            edit((x) => x.ranks.push({ name: '', min: 0, max: 0, quota: 0, raise: 0, bonus: 0 }))
          }
        >
          + 등급
        </Btn>
      </section>
      <section>
        <div className="ev-line" style={{ justifyContent: 'space-between' }}>
          <h4>단계별 일정 (8단계 순차 배분)</h4>
          <Btn onClick={() => change((x) => (x.windows = buildStageWindows(x.start, x.end)))}>
            기간 기준 8단계 자동 배분
          </Btn>
        </div>
        {d.windows.map((w, i) => (
          <div key={i} className="ev-line">
            <b>{phases[i]}</b>
            <Field
              type="date"
              name="시작일"
              value={w.from}
              on={(v) => change((x) => (x.windows[i].from = v))}
            />
            <Field
              type="date"
              name="마감일"
              value={w.to}
              on={(v) => change((x) => (x.windows[i].to = v))}
            />
          </div>
        ))}
      </section>
    </Panel>
  )
}

export function PolicyView(ctx: Context) {
  const { r } = ctx
  const p = r.policy
  const [stageIdx, setStageIdx] = useState<number | null>(null)
  return (
    <>
      <div className="ev-line">
        <b>{r.purpose}</b>
        <span>
          {p.scope} · {p.value}
        </span>
        <span>기준일 {r.asOf}</span>
        <span className="ev-goal-pill" title={p.version || '준비 중'}>
          {p.version ? `기준 확정 v${p.version.split('-')[0]}` : '기준 준비 중'}
        </span>
      </div>
      <div className="ev-grid">
        <section>
          <h4>종합 산식</h4>
          <strong>
            성과 {p.performance}% + 역량 {p.competency}%
          </strong>
          <p>
            {Object.entries(p.kindWeights)
              .map(([k, v]) => k + ' ' + v + '%')
              .join(' · ')}
          </p>
          <p>
            {p.reviewers.map((x) => x.role + ' ' + (x.reference ? '참고' : x.weight + '%')).join(' · ')}
          </p>
          <p>
            정성 0~{p.scale} · 행동척도 1~5 · 성과 상한 {p.cap}점
          </p>
          <p>
            0 목표 {p.zero} · 제외 {p.missing} · 중간점검 {p.checkpoint ? '필수' : '선택'}
          </p>
          <p>
            {p.bands.map((b) => b.from + '% 이상 ' + b.points + '점').join(' / ') || '달성률 직접 반영'}
          </p>
          <p>
            포함 {p.include || '전체'} · 제외 {p.exclude || '없음'} · 공개 {p.release}
          </p>
        </section>
        <section>
          <h4>
            {p.mode}평가 · {p.tie}
          </h4>
          <Table heads={['등급', '점수 구간', '배분안']}>
            {p.ranks.map((g) => (
              <tr key={g.name}>
                <td>{g.name}</td>
                <td>
                  {g.min} ~ {g.max}
                </td>
                <td>{p.mode === '상대' ? g.quota + '%' : '—'}</td>
              </tr>
            ))}
          </Table>
        </section>
      </div>
      <div className="ev-line" style={{ justifyContent: 'space-between' }}>
        <h4>8단계 평가 일정 및 수행 내역</h4>
        <small>각 단계를 클릭하면 해당 순서에서 수행한 실제 내역과 처리 이력을 확인할 수 있습니다.</small>
      </div>
      <Table heads={['순서', '단계', '시작', '마감', '상태', '수행 요약', '상세']}>
        {r.windows.map((w, i) => {
          const status = stageStatusLabel(i, r.phase, w.to)
          const snap = summarizeStageSnapshot(ctx, i)
          return (
            <tr key={i} className="ev-stage-row" onClick={() => setStageIdx(i)}>
              <td>{i + 1}단계</td>
              <td>
                <button
                  type="button"
                  className="ev-link"
                  onClick={(e) => {
                    e.stopPropagation()
                    setStageIdx(i)
                  }}
                >
                  {phases[i]}
                </button>
              </td>
              <td>{w.from}</td>
              <td>{w.to}</td>
              <td>
                <span
                  className={`ev-goal-pill ${
                    status === '완료' || status === '공개'
                      ? 'ok'
                      : status === '기한 경과'
                        ? 'fail'
                        : 'pending'
                  }`}
                >
                  {status}
                </span>
              </td>
              <td style={{ whiteSpace: 'normal', minWidth: 240 }}>
                {r.phase >= i ? snap.headline : stageGuides[i].summary}
              </td>
              <td>
                <Btn
                  onClick={() => setStageIdx(i)}
                >
                  수행 내역
                </Btn>
              </td>
            </tr>
          )
        })}
      </Table>
      {stageIdx !== null && (
        <StageDetailPanel
          ctx={ctx}
          phaseIdx={stageIdx}
          onChangePhase={setStageIdx}
          close={() => setStageIdx(null)}
        />
      )}
    </>
  )
}

export function Dictionary(ctx: Context) {
  const { st, send, src } = ctx
  const { d, change } = useDraft<Catalog>(withNewJobs(st.catalog, src))
  const [i, job] = useState(0),
    [n, ability] = useState(0),
    [g, setGrade] = useState('공통'),
    [page, tab] = useState('직무기술서'),
    [expandedSkillCode, setExpandedSkillCode] = useState<string | null>(null),
    [inspector, setInspector] = useState<{
      skill: Competency
      level?: number
      toolName?: string
    } | null>(null)
  const j = d.jobs[i],
    v = d.skills[n]
  const save = () => send({ kind: '직무·역량 저장', catalog: d })
  if (!j) return <p>직원관리에서 직무를 먼저 등록하세요.</p>
  const grades = [
    ...new Set(['공통', ...src.assignments.map((a) => a.grade), ...j.requirements.map((x) => x.grade)]),
  ]
  const visible = j.requirements.map((x, k) => ({ x, k })).filter(({ x }) => x.grade === g)
  return (
    <>
      <div className="ev-line">
        {['직무기술서', '요구역량', '역량사전', '유형 관리'].map((k) => (
          <Btn key={k} primary={page === k} onClick={() => tab(k)}>
            {k}
          </Btn>
        ))}
        <span className="ev-grow" />
        {d.jobs.length > st.catalog.jobs.length && (
          <small>신규 직무 {d.jobs.length - st.catalog.jobs.length}개 · 저장 전</small>
        )}
        <Btn primary onClick={save}>
          변경 저장
        </Btn>
      </div>
      {i >= 0 && ['직무기술서', '요구역량'].includes(page) && (
        <div className="ev-line">
          <Field
            name="직무"
            value={j.job}
            options={d.jobs.map((j) => j.job)}
            on={(v) => job(d.jobs.findIndex((x) => x.job === v))}
          />
          <Field
            name="직군"
            required
            value={j.family}
            on={(v) => change((x) => (x.jobs[i].family = v))}
          />
          <Field
            name="직렬"
            required
            value={j.series}
            on={(v) => change((x) => (x.jobs[i].series = v))}
          />
        </div>
      )}
      {page === '직무기술서' && (
        <div className="ev-grid">
          {(['purpose', 'responsibilities', 'tasks', 'knowledge', 'skills', 'attitude'] as const).map(
            (k, m) => (
              <Field
                key={k}
                name={['직무 목적', '주요 책임', '수행업무', '지식 K', '기술 S', '태도 A'][m]}
                value={j[k]}
                on={(v) => change((x) => (x.jobs[i][k] = v))}
                type="area"
                required
              />
            ),
          )}
        </div>
      )}
      {page === '요구역량' && (
        <>
          <div className="ev-line">
            <Field name="직급" value={g} options={grades} on={setGrade} />
            <Btn
              onClick={() =>
                change((x) =>
                  x.jobs[i].requirements.push({
                    grade: g,
                    level: 3,
                    code: d.skills[0].code,
                    weight: 100,
                  }),
                )
              }
            >
              + 요구역량
            </Btn>
          </div>
          {visible.map(({ x, k }) => {
            const skill = d.skills.find((s) => s.code === x.code)
            const rubric = skill ? getCompetencyRubric(skill) : null
            const lv = rubric?.levels[Math.max(0, Math.min(4, (x.level || 1) - 1))]
            const isOpen = expandedSkillCode === `${k}-${x.code}`
            return (
              <div className="ev-req-block" key={k}>
                <div className="ev-line">
                  <Field
                    name="행동 역량"
                    width={260}
                    options={d.skills.map((v) => [v.code, v.name + ' · ' + v.kind] as [string, string])}
                    value={x.code}
                    on={(v) => change((c) => (c.jobs[i].requirements[k].code = v))}
                  />
                  <Num
                    name="수준 (1~5)"
                    n={x.level}
                    on={(v) => change((c) => (c.jobs[i].requirements[k].level = v))}
                  />
                  <Num
                    name="유형 내 비율 (%)"
                    n={x.weight}
                    on={(v) => change((c) => (c.jobs[i].requirements[k].weight = v))}
                  />
                  <Btn onClick={() => setExpandedSkillCode(isOpen ? null : `${k}-${x.code}`)}>
                    {isOpen ? '메뉴판 접기' : '1~5단계 지표 기준 메뉴판'}
                  </Btn>
                  <Btn onClick={() => change((c) => c.jobs[i].requirements.splice(k, 1))}>행 빼기</Btn>
                </div>
                {rubric && lv && skill && (
                  <div className="ev-req-rubric-card">
                    <div className="ev-rubric-head">
                      <span>
                        <strong>{lv.opmTitle}</strong> · {lv.anchor}
                      </span>
                      <div className="ev-rubric-tags">
                        {rubric.psychometricTools.map((t) => (
                          <button
                            type="button"
                            key={t}
                            className="ev-rubric-tag-btn"
                            title={`${t} 측정 기준 및 실제 데이터 근거 확인`}
                            onClick={() => setInspector({ skill, toolName: t })}
                          >
                            {t} ↗
                          </button>
                        ))}
                      </div>
                    </div>
                    <small>
                      관찰 행동·발화 예: {lv.behaviors.join(' / ')} · 검증 수단: {lv.verificationMethod}{' '}
                      <button
                        type="button"
                        className="ev-evidence-link-btn"
                        onClick={() => setInspector({ skill, level: lv.level })}
                      >
                        지표 근거 확인 ↗
                      </button>
                    </small>
                    {isOpen && (
                      <div className="ev-req-matrix">
                        {rubric.levels.map((item) => (
                          <div
                            key={item.level}
                            className={`ev-req-matrix-row${item.level === x.level ? ' active' : ''}`}
                          >
                            <strong>{item.opmTitle}</strong>
                            <span>{item.anchor}</span>
                            <small>
                              행동 예: {item.behaviors.join(' / ')} · 진단: {item.verificationMethod}{' '}
                              <button
                                type="button"
                                className="ev-evidence-link-btn"
                                onClick={() => setInspector({ skill, level: item.level })}
                              >
                                지표 근거 확인 ↗
                              </button>
                            </small>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          })}
          <p>
            직급별 행이 없으면 공통 기준을 적용합니다. 현재 유효한 항목{' '}
            {match(d, j.job, g, seoulDate()).length}개
          </p>
        </>
      )}
      {page === '역량사전' && (
        <>
          <div className="ev-line">
            <Field
              name="역량 선택"
              value={n}
              options={d.skills.map((x, i) => [String(i), x.code + ' · ' + x.name] as [string, string])}
              on={(v) => ability(+v)}
            />
            <Btn
              onClick={() => {
                ability(d.skills.length)
                change((x) =>
                  x.skills.push({
                    name: '',
                    code: '',
                    bars: ['', '', '', '', ''],
                    enabled: true,
                    kind: d.types[0],
                    from: seoulDate(),
                    to: '2099-12-31',
                    definition: '',
                    audience: '',
                  }),
                )
              }}
            >
              + 역량
            </Btn>
          </div>
          <div className="ev-line">
            <Field
              name="역량코드"
              required
              disabled={!!st.catalog.skills[n]}
              value={v.code}
              on={(t) => change((x) => (x.skills[n].code = t))}
            />
            <Field
              name="역량명"
              required
              value={v.name}
              on={(t) => change((x) => (x.skills[n].name = t))}
            />
            <Field
              name="유형"
              options={d.types}
              value={v.kind}
              on={(t) => change((x) => (x.skills[n].kind = t))}
            />
            <label>
              <Tick
                title="역량 사용"
                value={v.enabled}
                on={(t) => change((x) => (x.skills[n].enabled = t))}
              />{' '}
              사용
            </label>
          </div>
          <div className="ev-line">
            <Field
              name="정의"
              value={v.definition}
              required
              width={340}
              on={(t) => change((x) => (x.skills[n].definition = t))}
            />
            <Field
              name="적용 대상"
              value={v.audience}
              required
              on={(t) => change((x) => (x.skills[n].audience = t))}
            />
          </div>
          <div className="ev-line">
            <Field
              type="date"
              name="적용 시작"
              value={v.from}
              on={(t) => change((x) => (x.skills[n].from = t))}
            />
            <Field
              type="date"
              name="적용 종료"
              value={v.to}
              on={(t) => change((x) => (x.skills[n].to = t))}
            />
          </div>
          <h4>수준별 행동지표 (BARS · OPM 5단계 · Spencer &amp; Spencer)</h4>
          <div className="ev-rubric-tags" style={{ marginBottom: 6 }}>
            {getCompetencyRubric(v).psychometricTools.map((t) => (
              <button
                type="button"
                key={t}
                className="ev-rubric-tag-btn"
                title={`${t} 측정 기준 및 실제 데이터 근거 확인`}
                onClick={() => setInspector({ skill: v, toolName: t })}
              >
                {t} ↗
              </button>
            ))}
            {[1, 2, 3, 4, 5].map((lvNum) => (
              <button
                type="button"
                key={`lv-${lvNum}`}
                className="ev-evidence-link-btn"
                onClick={() => setInspector({ skill: v, level: lvNum })}
              >
                {lvNum}단계 진단 근거 ↗
              </button>
            ))}
          </div>
          {v.bars.map((b, k) => (
            <Field
              name={`${opmLevels[k]?.title ?? `${k + 1}단계`} (${opmLevels[k]?.autonomy ?? ''})`}
              key={k}
              value={b}
              on={(t) => change((x) => (x.skills[n].bars[k] = t))}
            />
          ))}
        </>
      )}
      {page === '유형 관리' && (
        <>
          {d.types.map((t, k) => (
            <Field
              key={k}
              name={'유형 ' + (k + 1)}
              required
              value={t}
              on={(v) =>
                change((x) => {
                  x.types[k] = v
                  for (const skill of x.skills) if (skill.kind === t) skill.kind = v
                })
              }
            />
          ))}
          <Btn onClick={() => change((x) => x.types.push('신규 유형'))}>+ 유형</Btn>
        </>
      )}
      {inspector && (
        <EvidenceInspectorModal
          ctx={ctx}
          skill={inspector.skill}
          level={inspector.level}
          toolName={inspector.toolName}
          job={page === '요구역량' ? j.job : undefined}
          grade={page === '요구역량' ? g : undefined}
          close={() => setInspector(null)}
        />
      )}
    </>
  )
}
