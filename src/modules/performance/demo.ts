import { admin, board, history, phases, type State, type Source } from './model'
import {
  targets,
  emptyRound,
  createCatalog,
  addSubjects,
  initializeMarks,
  buildStageWindows,
} from './structure'
import { advance } from './workflow'
import { simulate } from '../compensation/decisions'

function skillReason(code: string, job: string, role: string, level: number): string {
  if (code === 'CORE') {
    const base =
      level >= 4
        ? '부서 간 쟁점 조정·협업 가이드 운영 및 360° 다면 피드백 우수'
        : level === 3
          ? '의사결정 근거·대안 정리 및 이해관계자 합의 도출 사례 확인'
          : '정기 회의 일정·리스크 공유 및 동료 체크인 이력 확인'
    return `${role}평가 · ${base}`
  }
  if (code === 'LEAD') {
    const base =
      level >= 4
        ? '팀 목표·리소스 우선순위 조정 및 MLQ·코칭 피드백 우수'
        : level === 3
          ? '동료 1:1 코칭 로그 및 실행 점검 피드백 확인'
          : '주간 우선순위 설정·일정 준수 및 중간점검 이행 확인'
    return `${role}평가 · ${base}`
  }
  const base =
    level >= 5
      ? `${job} 직무 표준·자동화 프로세스 설계 및 전문가 리뷰 통과`
      : level === 4
        ? `${job} 비정형 예외 RCA 원인분석·재발 방지 대책 수립`
        : level === 3
          ? `${job} 실무과제(Work Sample) 및 기한 내 독립 완결(SLA) 충족`
          : `${job} NCS 표준 매뉴얼 준수 및 기초 산출물 검증 완료`
  return `${role}평가 · ${base}`
}

export function initialState(src: Source): State {
  const catalog = createCatalog(src.assignments.map((a) => a.job).filter((x) => x.trim()))
  const st: State = { version: 1, rev: 0, company: src.company, catalog, rounds: [], log: [] }
  if (src.company !== 'DEMO-CO-001') return st
  const permanent = src.people.filter(
    (e) =>
      e.id.startsWith('EMPLOY-') &&
      e.hireDate <= '2025-12-31' &&
      !e.terminationDate &&
      e.status === 'ACTIVE',
  )
  for (const [n, [name, start, end]] of [
    ['2025년 종합평가', '2025-01-01', '2025-12-31'],
    ['2026년 상반기', '2026-01-01', '2026-06-30'],
    ['2026년 하반기', '2026-07-01', '2026-12-31'],
  ].entries()) {
    const r = emptyRound(src.company, catalog, Number(start.slice(0, 4)))
    Object.assign(r, {
      sample: true,
      name: name + ' · 실습',
      purpose: '승진 및 보상 심사 (정규직 1년 이상 표본 18명)',
      start,
      end,
      asOf: end,
      windows: buildStageWindows(start, end),
    })
    if (end === '2026-06-30') {
      r.reward.date = '2026-07-01'
    }
    const all = targets(src, catalog, end)
    addSubjects(
      r,
      src,
      all.filter(
        (x) =>
          permanent.some((e) => e.id === x.id) &&
          x.salary > 0 &&
          x.salary <= 150000000 &&
          x.salary >= 20000000,
      ),
      all,
    )
    r.subjects = r.subjects
      .filter((s) => s.reviews.every((v) => v.by) && s.checks.length === 3)
      .slice(0, 18)
    if (!r.subjects.length) continue
    r.subjects.forEach((s, i) => {
      const v = 80 + ((i * 7 + n * 3) % 28)
      Object.assign(s.goals[0], {
        name: s.person.job + ' 기한 내 처리',
        basis: '조직 운영계획',
        metric: '기한 내 완료 건수',
        unit: '건',
        actual: v,
        approved: true,
        evidence: '반기 업무대장 ' + v + '건',
        check: '중간 실적과 지연 사유 검토',
      })
    })
    const stageNotes: [number, typeof admin | typeof board, string][] = []
    advance(r, src)
    stageNotes.push([
      0,
      admin,
      `평가 기준 확정(${r.policy.version.split('-')[0]}) · 대상 ${r.subjects.length}명·평가자 배정 완료`,
    ])
    advance(r, src)
    stageNotes.push([
      1,
      admin,
      `조직 목표 ${r.objectives.length}건 및 개인 목표 ${r.subjects.length}건 합의·승인 완료`,
    ])
    r.subjects.forEach((s, i) => {
      initializeMarks(s)
      for (const v of s.reviews) {
        v.goals[s.goals[0].id] = { state: '평가', value: null, reason: '처리 이력과 완료일 대조' }
        for (const [j, x] of s.checks.entries()) {
          const val = i === 0 ? 5 : Math.min(5, 2 + ((i + j + n) % 4) + (v.role === '자기' ? 1 : 0))
          v.skills[x.code] = {
            state: '평가',
            value: val,
            reason: skillReason(x.code, s.person.job, v.role, val),
          }
        }
        v.submitted = n < 2 || i > 4 || v.role === '자기'
      }
    })
    if (n < 2) {
      advance(r, src)
      stageNotes.push([
        2,
        admin,
        `대상 ${r.subjects.length}명 실적 등록·중간점검 및 평가표 ${r.subjects.length * 2}건 제출 완료`,
      ])
      advance(r, src)
      stageNotes.push([3, admin, `자기·1차 평가표 전수 제출 마감 및 산출 준비 완료`])
      advance(r, src)
      stageNotes.push([
        4,
        admin,
        `성과 ${r.policy.performance}% + 역량 ${r.policy.competency}% 가중 합산 · 원점수·원등급 산출 완료`,
      ])
      for (const s of r.subjects) s.reviewed = '실습용 위원회 검토 완료'
      advance(r, src)
      stageNotes.push([5, board, `평가자 편차·이상치 점검 및 위원회 ${r.subjects.length}명 검토 완료`])
      advance(r, src)
      stageNotes.push([6, admin, `평가위원회 최종 의결·점수 동결 완료`])
      stageNotes.push([7, admin, `대상자 ${r.subjects.length}명 평가 결과(${r.policy.release}) 공개`])
      if (n === 1) {
        const first = r.subjects[0]
        if (first.person.grade === '대리')
          r.candidates[first.person.id] = {
            next: '과장',
            reason: '독립 수행 및 협업 사례 확인',
            qualified: true,
            step: '추천',
          }
        r.scenarios.push(
          simulate(
            r,
            '상반기 기준안',
            r.subjects.slice(0, 6).map((s) => s.person.id),
            admin.id,
          ),
        )
      }
    } else {
      stageNotes.push([
        2,
        admin,
        `진행 중 · 실적 등록 완료, 평가표 ${r.subjects.flatMap((s) => s.reviews).filter((v) => v.submitted).length}/${r.subjects.length * 2}건 제출`,
      ])
    }
    st.rounds.unshift(r)
    history(st, admin, '실습 회차 구성', r, undefined, name)
    for (const [phaseIdx, actorObj, noteText] of stageNotes) {
      const win = r.windows[phaseIdx]
      st.log.unshift({
        time: (win?.to ?? end) + 'T09:00:00.000Z',
        actor: actorObj.id,
        action: phases[phaseIdx],
        round: r.id,
        subject: '',
        note: noteText,
      })
    }
  }
  return st
}
