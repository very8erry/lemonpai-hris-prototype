import { ArrowLeft, ArrowRight, ArrowUpRight, CheckCircle2, Clock } from 'lucide-react'
import { Btn, Panel, Stat, Table, type Context } from './ui'
import { active, finalScore, label, mean, phases } from './model'
import { achievement, anomalies } from './scoring'
import { seoulDate } from '../payroll/companyInfo'

export interface StageGuide {
  phase: number
  name: string
  summary: string
  gateRule: string
  targetTab: string
  deliverables: string[]
}

export const stageGuides: StageGuide[] = [
  {
    phase: 0,
    name: phases[0],
    summary: '평가제도(성과·역량 비율, 등급 구간, 평가자 가중치)를 확정하고 기준일 재직자 중 대상자·평가자를 배정합니다.',
    gateRule: '대상자 1명 이상, 평가자 누락·중복 0건, 직무별 요구역량 가중치 100% 충족 시 기준 버전 잠금',
    targetTab: '평가 현황',
    deliverables: ['평가제도 기준 버전 확정', '평가 대상자 명단 및 제외자 확정', '자기·1차·다면 평가자 매핑 완료'],
  },
  {
    phase: 1,
    name: phases[1],
    summary: '상위 조직 목표를 개인 KPI·OKR·MBO·BSC 목표로 전개하고 가중치 합계 100%와 측정 지표를 승인합니다.',
    gateRule: '전 대상자 목표 가중치 100%, 측정기간·지표 입력 및 목표 승인 100% 완료 시 평가표 생성',
    targetTab: '목표·실적',
    deliverables: ['조직 성과목표 확정', '개인 목표·지표·가중치 승인', '평가표 문항(성과+역량) 초기화'],
  },
  {
    phase: 2,
    name: phases[2],
    summary: '기간 중 목표를 수행하고 중간점검(Check-in) 의견과 실적 근거를 기록하며 행동 관찰 평가를 진행합니다.',
    gateRule: '실적값·실적 근거·중간점검 의견 100% 기재 완료',
    targetTab: '목표·실적',
    deliverables: ['개인별 실적값 및 증빙 등록', '중간점검 피드백 기재', '행동 근거 체크리스트 수집'],
  },
  {
    phase: 3,
    name: phases[3],
    summary: '자기평가·1차평가·다면평가자가 BARS 1~5단계 행동지표와 근거를 입력하고 평가표를 최종 제출·잠금합니다.',
    gateRule: '배정된 전 평가자 제출 완료 및 모든 항목 근거 입력(미평가 0건)',
    targetTab: '평가 작성',
    deliverables: ['자기평가(참고) 제출', '1차·다면 평가(반영) 제출', '제출 완료 평가표 수정 잠금'],
  },
  {
    phase: 4,
    name: phases[4],
    summary: '성과 점수(달성률/정성 환산)와 역량 점수(BARS 1~5단계 × 20점)를 정책 비율로 가중 합산해 원점수·원등급을 산출합니다.',
    gateRule: '전 대상자 원점수(original) 산출 완료 및 등급 구간 매핑 일치',
    targetTab: '검증·조정',
    deliverables: ['개인별 성과·역량·종합 원점수 산출', '원등급 및 상대 배분안 산출', '역량 요구수준 대비 격차 집계'],
  },
  {
    phase: 5,
    name: phases[5],
    summary: '평가위원회가 평가자 편차·전회 대비 급변 이상치를 점검하고, 필요 시 조정 요청→별도 승인자(위원회) 승인을 거쳐 검토를 마칩니다.',
    gateRule: '전 대상자 위원회 검토 완료 및 미결 조정 요청 0건, 원점수 대사 일치',
    targetTab: '검증·조정',
    deliverables: ['이상치(편차·급변) 점검', '조정 요청 및 위원회 분리 승인', '전원 검토 완료 의견 기록'],
  },
  {
    phase: 6,
    name: phases[6],
    summary: '최종 평가 점수와 등급을 동결하고 승진 심사 및 보상 시뮬레이션(예산 게이트)의 기준 데이터로 확정합니다.',
    gateRule: '확정 이후 원점수 불변 보존(변경은 정정 요청·승인 이력으로만 누적)',
    targetTab: '승진 심사',
    deliverables: ['최종 점수·등급 동결', '승진 자격 요건 자동 판정 개시', '보상 시뮬레이션 연계 개시'],
  },
  {
    phase: 7,
    name: phases[7],
    summary: '정책상 공개 범위(상세/종합만)에 따라 대상 직원에게 결과를 공개하고 피드백 면담 및 이의신청·정정 절차를 운영합니다.',
    gateRule: '직원 역할 열람 개방, 이의신청 접수·답변 및 필요 시 정정 승인 이력 관리',
    targetTab: '이력',
    deliverables: ['대상자 개인 결과 공개', '피드백 면담 및 이의신청 처리', '확정 후 정정 감사 이력 보존'],
  },
]

export function stageStatusLabel(phaseIdx: number, currentPhase: number, toDate: string): string {
  if (currentPhase > phaseIdx) return '완료'
  if (currentPhase === phaseIdx) {
    if (phaseIdx === 7) return '공개'
    return seoulDate() > toDate ? '기한 경과' : '진행 중'
  }
  return '예정'
}

export function summarizeStageSnapshot(ctx: Context, phaseIdx: number): {
  headline: string
  metrics: [string, string][]
  details: string[]
} {
  const { r, st } = ctx
  const subjects = active(r)
  const totalCount = subjects.length
  const forms = subjects.flatMap((s) => s.reviews)
  const submittedForms = forms.filter((v) => v.submitted)

  switch (phaseIdx) {
    case 0: {
      const assigned = forms.filter((v) => v.by).length
      const skillCount = subjects.reduce((acc, s) => acc + s.checks.length, 0)
      return {
        headline: `대상 ${totalCount}명 편성(제외 ${r.subjects.length - totalCount}명) · 평가자 ${assigned}/${forms.length}건 배정`,
        metrics: [
          ['편성 대상', `${totalCount}명`],
          ['회차 내 제외', `${r.subjects.length - totalCount}명`],
          ['평가자 배정', `${assigned} / ${forms.length}건`],
          ['역량 매핑', `${skillCount}항목`],
        ],
        details: [
          `적용 범위: ${r.policy.scope} (${r.policy.value}) · 포함: ${r.policy.include || '전체'} · 제외: ${r.policy.exclude || '없음'}`,
          `종합 배점: 성과 ${r.policy.performance}% + 역량 ${r.policy.competency}% (${r.policy.mode}평가 · ${r.policy.tie})`,
          `기준 버전: ${r.policy.version ? `v${r.policy.version.split('-')[0]} (잠금 완료)` : '준비 중'}`,
        ],
      }
    }
    case 1: {
      const goals = subjects.flatMap((s) => s.goals)
      const approved = goals.filter((g) => g.approved).length
      const methods = [...new Set(goals.map((g) => g.method))].join(', ')
      return {
        headline: `조직 목표 ${r.objectives.length}개 · 개인 목표 ${approved}/${goals.length}건 승인`,
        metrics: [
          ['상위 조직 목표', `${r.objectives.length}개`],
          ['개인 목표 총수', `${goals.length}건`],
          ['목표 승인', `${approved} / ${goals.length}건`],
          ['적용 방식', methods || '—'],
        ],
        details: [
          `조직별 상위 목표: ${r.objectives.slice(0, 4).map((o) => o.name).join(' / ')}${r.objectives.length > 4 ? ` 외 ${r.objectives.length - 4}개` : ''}`,
          `중간점검 정책: ${r.policy.checkpoint ? '필수 기재' : '선택 기재'} · 성과 상한 ${r.policy.cap}점`,
        ],
      }
    }
    case 2: {
      const goals = subjects.flatMap((s) => s.goals)
      const evDone = goals.filter((g) => g.evidence.trim()).length
      const chkDone = goals.filter((g) => g.check.trim()).length
      const achs = goals.map((g) => achievement(g, r.policy)).filter((v): v is number => v !== null)
      const avgAch = mean(achs)
      return {
        headline: `실적 근거 ${evDone}/${goals.length}건 · 중간점검 ${chkDone}/${goals.length}건 · 평균 달성률 ${avgAch ?? '—'}%`,
        metrics: [
          ['실적 근거 등록', `${evDone} / ${goals.length}건`],
          ['중간점검 완료', `${chkDone} / ${goals.length}건`],
          ['평균 달성률', avgAch === null ? '—' : `${avgAch}%`],
          ['평가표 작성·제출', `${submittedForms.length} / ${forms.length}건`],
        ],
        details: [
          `중간점검을 통해 기간 중 실적 진척과 지연 사유를 선제 확인했습니다.`,
          `평가 진행 단계에서 목표 실적과 역량 행동 근거(BARS 체크리스트)가 누적됩니다.`,
        ],
      }
    }
    case 3: {
      const byRole = r.policy.reviewers.map((rv) => {
        const list = forms.filter((v) => v.role === rv.role)
        const ok = list.filter((v) => v.submitted).length
        return `${rv.role} ${ok}/${list.length}건`
      })
      const unsubmitted = subjects
        .filter((s) => s.reviews.some((v) => !v.submitted))
        .slice(0, 5)
        .map((s) => label(s.person))
      return {
        headline: `전체 평가표 ${submittedForms.length}/${forms.length}건 제출 (${byRole.join(' · ')})`,
        metrics: [
          ['총 평가표', `${forms.length}건`],
          ['제출 완료', `${submittedForms.length}건`],
          ['미제출', `${forms.length - submittedForms.length}건`],
          ['제출률', `${forms.length ? Math.round((submittedForms.length / forms.length) * 100) : 0}%`],
        ],
        details: [
          `평가자 역할별 제출 현황: ${byRole.join(' · ')}`,
          unsubmitted.length
            ? `미제출 대상자: ${unsubmitted.join(', ')}${subjects.filter((s) => s.reviews.some((v) => !v.submitted)).length > 5 ? ' 외' : ''}`
            : '전 대상자 평가표 제출 및 수정 잠금이 완료되었습니다.',
        ],
      }
    }
    case 4: {
      const scored = subjects.filter((s) => s.original)
      const perfAvg = mean(scored.map((s) => s.original!.performance))
      const compAvg = mean(scored.map((s) => s.original!.competency))
      const totAvg = mean(scored.map((s) => s.original!.total))
      const dist = r.policy.ranks
        .map((g) => `${g.name} ${scored.filter((s) => s.original!.grade === g.name).length}명`)
        .join(' · ')
      return {
        headline: scored.length
          ? `${scored.length}명 원점수 산출 완료 · 평균 ${totAvg}점 (${dist})`
          : '평가 제출 완료 후 산출 예정',
        metrics: [
          ['산출 인원', `${scored.length} / ${totalCount}명`],
          ['성과 평균', perfAvg === null ? '—' : `${perfAvg}점`],
          ['역량 평균', compAvg === null ? '—' : `${compAvg}점`],
          ['종합 평균', totAvg === null ? '—' : `${totAvg}점`],
        ],
        details: [
          scored.length ? `원등급 분포: ${dist}` : '아직 원점수가 산출되지 않았습니다.',
          `산식: 성과 ${r.policy.performance}% + 역량 ${r.policy.competency}% (상한 ${r.policy.cap}점)`,
        ],
      }
    }
    case 5: {
      const reviewed = subjects.filter((s) => s.reviewed).length
      const anomalyList = subjects.filter((s) => anomalies(st, r, s).length > 0)
      const changes = subjects.flatMap((s) => s.changes.filter((c) => c.kind === '조정'))
      const approvedChanges = changes.filter((c) => c.approvedBy).length
      return {
        headline: `위원회 검토 ${reviewed}/${totalCount}명 · 이상치 점검 ${anomalyList.length}명 · 조정 ${approvedChanges}/${changes.length}건`,
        metrics: [
          ['검토 완료', `${reviewed} / ${totalCount}명`],
          ['편차·급변 감지', `${anomalyList.length}명`],
          ['조정 요청', `${changes.length}건`],
          ['위원회 승인', `${approvedChanges}건`],
        ],
        details: [
          `이상치 감지 기준: 평가자 간 편차 또는 전회 대비 급변 ±${r.policy.threshold}점 이상`,
          changes.length
            ? `조정 이력: ${changes.map((c) => `${c.before}(${c.oldGrade})→${c.score}(${c.grade})`).join(', ')}`
            : '원점수 대비 조정 건수 없음 — 전 대상자 원점수 유지로 위원회 검토 완료',
        ],
      }
    }
    case 6: {
      const confirmed = r.phase >= 6 ? totalCount : 0
      const promoCount = Object.keys(r.candidates).length
      const rewardCount = r.scenarios.length
      const finalDist = r.policy.ranks
        .map((g) => `${g.name} ${subjects.filter((s) => finalScore(s)?.grade === g.name).length}명`)
        .join(' · ')
      return {
        headline: confirmed
          ? `${confirmed}명 최종 확정 완료 · 승진 추천 ${promoCount}건 · 보상안 ${rewardCount}건 연계`
          : '검증·조정 완료 후 최종 확정 예정',
        metrics: [
          ['최종 확정', `${confirmed} / ${totalCount}명`],
          ['승진 추천·심사', `${promoCount}건`],
          ['보상 시나리오', `${rewardCount}건`],
          ['원점수 보존', confirmed ? '잠금 완료' : '대기'],
        ],
        details: [
          confirmed ? `확정 등급 분포: ${finalDist}` : '최종 확정 전 단계입니다.',
          `확정 이후에는 원점수가 동결되며, 정정 요청·위원회 승인 절차로만 사후 변경이 가능합니다.`,
        ],
      }
    }
    default: {
      const appeals = subjects.flatMap((s) => s.appeals)
      const resolved = appeals.filter((a) => a.reply).length
      const corrections = subjects.flatMap((s) => s.changes.filter((c) => c.kind === '정정'))
      return {
        headline:
          r.phase === 7
            ? `${totalCount}명 결과 공개 (${r.policy.release}) · 이의신청 ${resolved}/${appeals.length}건 처리`
            : '최종 확정 완료 후 결과 공개 예정',
        metrics: [
          ['공개 상태', r.phase === 7 ? '공개 완료' : '비공개'],
          ['공개 범위', r.policy.release],
          ['이의신청', `${resolved} / ${appeals.length}건`],
          ['확정 후 정정', `${corrections.length}건`],
        ],
        details: [
          `직원 역할 실습에서 '${r.name}'의 본인 결과와 역량별 요구/실제 격차를 열람할 수 있습니다.`,
          appeals.length
            ? `이의신청 내역 ${appeals.length}건 중 ${resolved}건 처리 완료`
            : '현재 접수된 이의신청이 없습니다.',
        ],
      }
    }
  }
}

export function StageDetailPanel({
  ctx,
  phaseIdx,
  onChangePhase,
  close,
}: {
  ctx: Context
  phaseIdx: number
  onChangePhase: (next: number) => void
  close: () => void
}) {
  const { r, st } = ctx
  const guide = stageGuides[phaseIdx] ?? stageGuides[0]
  const win = r.windows[phaseIdx]
  const status = stageStatusLabel(phaseIdx, r.phase, win?.to ?? r.end)
  const snapshot = summarizeStageSnapshot(ctx, phaseIdx)

  const stageActionKeywords: Record<number, string[]> = {
    0: ['평가 준비', '회차 저장', '대상 추가', '대상 제외', '제외 해제', '평가자 변경', '실습 회차 구성'],
    1: ['목표 확정', '조직 목표', '목표 저장', '목표 승인'],
    2: ['평가 진행', '실적 등록', '평가 저장'],
    3: ['평가 제출'],
    4: ['점수 산출'],
    5: ['검증 및 조정', '검토 완료', '조정 요청', '조정 승인', '요청 반려'],
    6: ['최종 확정', '승진', '보상', '모의 산출'],
    7: ['결과 공개', '이의신청', '이의 처리', '정정 요청', '정정 승인'],
  }
  const keys = stageActionKeywords[phaseIdx] ?? []
  const logs = st.log.filter(
    (h) => h.round === r.id && keys.some((k) => h.action.includes(k)),
  )

  return (
    <Panel
      title={`${phaseIdx + 1} / 8단계 · ${guide.name}`}
      close={close}
      footer={
        <>
          <Btn disabled={phaseIdx <= 0} onClick={() => onChangePhase(phaseIdx - 1)}>
            <ArrowLeft size={14} />
            이전 단계
          </Btn>
          <Btn disabled={phaseIdx >= 7} onClick={() => onChangePhase(phaseIdx + 1)}>
            다음 단계
            <ArrowRight size={14} />
          </Btn>
          <Btn
            onClick={() => {
              close()
              ctx.go(guide.targetTab)
            }}
          >
            {guide.targetTab} 탭으로 이동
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
            <strong>
              {phaseIdx + 1}단계 · {guide.name}
            </strong>
            <small>
              <Clock size={12} /> 일정: {win?.from ?? r.start} ~ {win?.to ?? r.end} · {r.name}
            </small>
          </div>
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
        </div>
        <div className="ev-inspector-grid">
          <div>
            <small>이 단계에서 수행하는 업무</small>
            <p>{guide.summary}</p>
          </div>
          <div>
            <small>다음 단계 진행 조건 (Gate)</small>
            <p>{guide.gateRule}</p>
          </div>
        </div>
        <div className="ev-inspector-q">
          <small>핵심 산출물</small>
          <ul>
            {guide.deliverables.map((d, i) => (
              <li key={i}>
                <CheckCircle2 size={13} />
                <span>{d}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <Stat entries={snapshot.metrics} />

      <section>
        <h4>이번 회차 수행 내역 요약</h4>
        <ul className="ev-stage-bullets">
          {snapshot.details.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
      </section>

      <section>
        <h4>단계 처리 이력 ({logs.length}건)</h4>
        {logs.length === 0 ? (
          <p>
            {r.phase < phaseIdx
              ? '아직 도래하지 않은 예정 단계입니다.'
              : '해당 단계의 세부 변경 로그가 기록되지 않았습니다.'}
          </p>
        ) : (
          <Table heads={['일시', '처리자', '구분', '대상', '처리 내용']}>
            {logs.map((h, idx) => (
              <tr key={idx}>
                <td style={{ whiteSpace: 'nowrap' }}>{h.time.slice(0, 10)}</td>
                <td>{h.actor}</td>
                <td>
                  <strong>{h.action}</strong>
                </td>
                <td>{r.subjects.find((s) => s.person.id === h.subject)?.person.number || '회차 전체'}</td>
                <td style={{ whiteSpace: 'normal', minWidth: 220 }}>{h.note || '—'}</td>
              </tr>
            ))}
          </Table>
        )}
      </section>
    </Panel>
  )
}
