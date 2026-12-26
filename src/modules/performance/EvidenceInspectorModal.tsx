import { ArrowUpRight, CheckCircle2, ClipboardList, Info, Target } from 'lucide-react'
import { Btn, Panel, Table, type Context } from './ui'
import type { Competency } from './model'
import {
  collectStageEvidence,
  getLevelEvidenceSpec,
  getToolEvidenceSpec,
} from './rubrics'

export function EvidenceInspectorModal({
  ctx,
  skill,
  level,
  toolName,
  job,
  grade,
  subjectId,
  close,
}: {
  ctx: Context
  skill: Competency
  level?: number
  toolName?: string
  job?: string
  grade?: string
  subjectId?: string
  close: () => void
}) {
  const spec = toolName
    ? getToolEvidenceSpec(toolName)
    : getLevelEvidenceSpec(skill, level ?? 1)

  const report = collectStageEvidence({
    round: ctx.r,
    skill,
    level,
    toolName,
    job,
    grade,
    subjectId,
  })

  const jump = (tab: '목표·실적' | '평가 작성' | '검증·조정' | '분석') => {
    close()
    ctx.go(tab)
  }

  const verdictTone = (v: '충족' | '부분 충족' | '미충족') =>
    v === '충족' ? 'ok' : v === '부분 충족' ? 'pending' : 'fail'

  return (
    <Panel
      title={`지표 근거 · 진단 확인 — ${spec.title}`}
      close={close}
      footer={
        <>
          {report.usesGoalMetrics && (
            <Btn onClick={() => jump('목표·실적')}>
              <Target size={14} />
              목표·실적 바로 보기
              <ArrowUpRight size={13} />
            </Btn>
          )}
          <Btn onClick={() => jump('평가 작성')}>
            <ClipboardList size={14} />
            평가 작성 보기
            <ArrowUpRight size={13} />
          </Btn>
          <Btn onClick={() => jump('검증·조정')}>
            검증·조정 보기
            <ArrowUpRight size={13} />
          </Btn>
          <Btn primary onClick={close}>
            닫기
          </Btn>
        </>
      }
    >
      <div className="ev-inspector-card">
        <div className="ev-inspector-head">
          <div>
            <strong>{spec.title}</strong>
            <small>
              {spec.framework} · 척도: {spec.scale}
            </small>
          </div>
          <div className="ev-line" style={{ gap: 6 }}>
            <span className="ev-goal-pill">{report.scopeLabel}</span>
            <span className={`ev-goal-pill ${verdictTone(report.overallVerdict)}`}>
              {report.targetLevel}단계 검증: {report.overallVerdict}
            </span>
          </div>
        </div>
        <div className="ev-inspector-grid">
          <div>
            <small>이 지표를 어떻게 측정·확인하는가?</small>
            <p>{spec.howMeasured}</p>
          </div>
          <div>
            <small>충족 기준 (Passing Criteria)</small>
            <p>{spec.passingCriteria}</p>
          </div>
        </div>
        <div className="ev-inspector-q">
          <small>실제 평가·진단 시 확인하는 질문 / 체크 포인트</small>
          <ul>
            {spec.verificationQuestions.map((q, i) => (
              <li key={i}>
                <CheckCircle2 size={13} />
                <span>{q}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="ev-inspector-kpis">
        <div>
          <small>조회 대상</small>
          <strong>{report.subjectCount}명</strong>
        </div>
        <div>
          <small>{report.targetLevel}단계 검증 판정</small>
          <strong className={`ev-verdict-text ${verdictTone(report.overallVerdict)}`}>
            {report.overallVerdict}
          </strong>
        </div>
        <div>
          <small>{report.headlineMetricLabel}</small>
          <strong style={{ fontSize: 13.5 }}>{report.headlineMetricValue}</strong>
        </div>
        <div>
          <small>{skill.name} 최종 평정</small>
          <strong>
            {report.avgRatedLevel === null ? '미제출' : `${report.avgRatedLevel}단계`}
            {report.requiredLevel !== null && (
              <small style={{ marginLeft: 4 }}>
                (요구 {report.requiredLevel}단계)
              </small>
            )}
          </strong>
        </div>
      </div>

      <section>
        <div className="ev-line" style={{ justifyContent: 'space-between' }}>
          <h4>
            1. {report.targetLevel}단계 실측 검증 값 ({report.verificationMethod})
          </h4>
          <small>
            충족 {report.passCount} · 부분 충족 {report.partialCount} · 미충족 {report.failCount}
          </small>
        </div>
        {report.metricRows.length === 0 ? (
          <p>현재 조회 범위에 해당하는 대상자 검증 기록이 없습니다.</p>
        ) : (
          <Table
            heads={[
              '직원',
              '측정 지표',
              '검증 수단',
              '실측 확인 값',
              '통과 기준',
              '확인일 · 출처',
              '판정',
            ]}
          >
            {report.metricRows.map((m, idx) => (
              <tr key={`${m.subjectId}-${idx}`}>
                <td>
                  <strong>{m.employeeLabel}</strong>
                  <div style={{ fontSize: 11, color: '#64748b' }}>
                    {m.job} · {m.grade}
                  </div>
                </td>
                <td>{m.metricName}</td>
                <td>{m.toolUsed}</td>
                <td>
                  <strong>{m.measuredValue}</strong>
                </td>
                <td>{m.passingCriterion}</td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  {m.verifiedAt} · {m.sourceSystem}
                </td>
                <td>
                  <span className={`ev-goal-pill ${verdictTone(m.verdict)}`}>{m.verdict}</span>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </section>

      <div className={`ev-relation-note${report.usesGoalMetrics ? ' linked' : ''}`}>
        <Info size={14} />
        <span>{report.goalRelationNote}</span>
      </div>

      {report.usesGoalMetrics && (
        <section>
          <div className="ev-line" style={{ justifyContent: 'space-between' }}>
            <h4>
              2. 연동된 OKR/KPI 진척률 · SLA 실적 원천 ({report.goalRows.length}건)
            </h4>
            <Btn onClick={() => jump('목표·실적')}>
              목표·실적 탭으로 이동 <ArrowUpRight size={13} />
            </Btn>
          </div>
          {report.goalRows.length === 0 ? (
            <p>현재 조회 범위에 등록된 OKR/KPI 목표가 없습니다.</p>
          ) : (
            <Table
              heads={[
                '직원',
                '방식·목표명',
                '측정기간',
                '실적 / 목표',
                '달성률',
                '실적 근거',
                '중간점검',
              ]}
            >
              {report.goalRows.map((g, idx) => (
                <tr key={`${g.subjectId}-${idx}`}>
                  <td>
                    <strong>{g.employeeLabel}</strong>
                    <div style={{ fontSize: 11, color: '#64748b' }}>
                      {g.job} · {g.grade}
                    </div>
                  </td>
                  <td>
                    <span className="ev-goal-method" style={{ marginRight: 5 }}>
                      {g.method}
                    </span>
                    {g.goalName}
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>{g.period}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    {g.actualText} / {g.targetText}
                  </td>
                  <td>
                    <strong>{g.attainmentPct === null ? '정성' : `${g.attainmentPct}%`}</strong>
                  </td>
                  <td>{g.evidence || '미등록'}</td>
                  <td>{g.check || '미점검'}</td>
                </tr>
              ))}
            </Table>
          )}
        </section>
      )}

      <section>
        <div className="ev-line" style={{ justifyContent: 'space-between' }}>
          <h4>
            {report.usesGoalMetrics ? '3' : '2'}. 평가자 행동 관찰 · 다면 평정 기록 ({report.reviewRows.length}건)
          </h4>
          <Btn onClick={() => jump('평가 작성')}>
            평가 작성 탭으로 이동 <ArrowUpRight size={13} />
          </Btn>
        </div>
        {report.reviewRows.length === 0 ? (
          <p>
            아직 제출·기록된 {skill.name} 역량 평정 근거가 없습니다. 평가 작성 탭에서 체크리스트 메뉴판으로
            평가할 수 있습니다.
          </p>
        ) : (
          <Table heads={['대상자', '평가자 구분', '상태', '평정 수준', '단계 대조', '기록된 행동·진단 근거']}>
            {report.reviewRows.map((rv, idx) => {
              const meets = rv.level !== null && rv.level >= report.targetLevel
              return (
                <tr key={`${rv.subjectId}-${idx}`}>
                  <td>{rv.employeeLabel}</td>
                  <td>{rv.raterRole}</td>
                  <td>{rv.submitted ? '제출완료' : '작성중'}</td>
                  <td>
                    <strong>{rv.level ? `${rv.level}단계` : rv.state}</strong>
                  </td>
                  <td>
                    {rv.level !== null ? (
                      <span className={`ev-goal-pill ${meets ? 'ok' : 'fail'}`}>
                        {meets
                          ? `${report.targetLevel}단계 충족`
                          : `${report.targetLevel}단계 미도달`}
                      </span>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td>{rv.reason || '근거 미입력'}</td>
                </tr>
              )
            })}
          </Table>
        )}
      </section>
    </Panel>
  )
}
