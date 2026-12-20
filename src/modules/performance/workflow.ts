import {
  check,
  history,
  uid,
  active,
  finalScore,
  phases,
  type Actor,
  type State,
  type Round,
  type Subject,
  type Review,
  type Goal,
  type Source,
  type Catalog,
  type PromotionPolicy,
  type RewardPolicy,
  type Override,
  type Change,
} from './model'
import { addSubjects, emptyRound, flags, initializeMarks, targets, validateCatalog } from './structure'
import { calculate, reviewerScore, validateGoals, validateRound, validatePolicy } from './scoring'
import {
  eligibility,
  checkPromotion,
  simulate,
  readyToApprove,
  validatePay,
} from '../compensation/decisions'

export type Command =
  | { kind: '직무·역량 저장'; catalog: Catalog }
  | { kind: '회차 저장'; draft: Round }
  | { kind: '회차 삭제' | '단계 진행' }
  | { kind: '대상 추가'; ids: string[] }
  | { kind: '평가자 변경'; ids: string[]; index: number; by: string; reason: string }
  | { kind: '대상 제외' | '제외 해제'; ids: string[]; reason: string }
  | { kind: '조직 목표'; org: string; name: string }
  | { kind: '목표 저장' | '실적 등록'; id: string; goals: Goal[] }
  | { kind: '목표 승인'; ids: string[] }
  | { kind: '평가 저장' | '평가 제출'; rows: { id: string; review: Review }[] }
  | { kind: '검토 완료'; ids: string[]; reason: string }
  | { kind: '조정 요청' | '정정 요청'; id: string; score: number; grade: string; reason: string }
  | { kind: '조정 승인' | '정정 승인' | '요청 반려'; id: string; reason: string }
  | { kind: '이의신청' | '이의 처리'; id: string; reason: string }
  | { kind: '승진 기준 저장'; policy: PromotionPolicy }
  | { kind: '추천' | '검토' | '승인'; id: string; reason: string; qualified: boolean }
  | { kind: '보상정책 저장'; policy: RewardPolicy; overrides: Record<string, Override> }
  | { kind: '모의 산출'; title: string; ids: string[] }
  | { kind: '보상 승인' | '보상 확정'; scenario: string }
export function subject(r: Round, id: string) {
  const s = r.subjects.find((v) => v.person.id === id)
  check(s, '대상자 없음')
  return s
}
export function scopeView(r: Round, a: Actor) {
  if (a.role === '인사담당자' || a.role === '위원회') return r.subjects
  if (a.role === '평가자')
    return r.subjects.filter((s) => !s.excluded && s.reviews.some((v) => v.by === a.id))
  return r.phase === 7 ? active(r).filter((s) => s.person.id === a.id) : []
}
function allowed(a: Actor, cmd: Command) {
  if (a.role === '인사담당자')
    return !['조정 승인', '정정 승인', '요청 반려', '승인', '보상 승인', '이의신청'].includes(cmd.kind)
  if (a.role === '위원회')
    return [
      '조정 승인',
      '정정 승인',
      '요청 반려',
      '승인',
      '보상 승인',
      '검토 완료',
      '검토',
      '이의 처리',
    ].includes(cmd.kind)
  if (a.role === '직원') return cmd.kind === '이의신청' && cmd.id === a.id
  return (
    (cmd.kind === '평가 저장' || cmd.kind === '평가 제출') && cmd.rows.every((x) => x.review.by === a.id)
  )
}
export const pending = (s: Subject) => s.changes.find((v) => !v.approvedBy && !v.resolution)
export const unresolved = (s: Subject) => pending(s) || s.appeals.some((x) => !x.reply)
export function advance(r: Round, src: Source) {
  const rows = active(r)
  check(rows.length && r.phase < 7, '대상이 없거나 공개가 끝났습니다.')
  switch (r.phase) {
    case 0:
      validateRound(r, src)
      r.policy.version = r.id.slice(0, 8) + '-' + Date.now()
      break
    case 1:
      for (const s of rows) {
        validateGoals(r, s)
        check(
          s.goals.every((x) => x.approved),
          s.person.number + ' 미승인 목표가 있습니다.',
        )
        initializeMarks(s)
      }
      break
    case 2:
      for (const s of rows) {
        validateGoals(r, s, true)
        check(
          s.reviews.every((v) => v.submitted),
          s.person.number + ' 미제출 평가가 있습니다.',
        )
      }
      break
    case 3:
      validatePolicy(r)
      for (const s of rows) s.original = calculate(r, s)
      break
    case 4:
      check(
        rows.every((x) => x.original),
        '미산출 항목 확인',
      )
      break
    case 5:
      for (const s of rows) {
        check(!unresolved(s) && s.reviewed, s.person.number + ' 검토 또는 조정 승인 대기')
        check(JSON.stringify(calculate(r, s)) === JSON.stringify(s.original), '산출값 불일치')
      }
      break
  }
  r.phase++
}
// All mutations run on an isolated copy read inside the IndexedDB write transaction.
export function execute(st: State, src: Source, rid: string, a: Actor, c: Command) {
  check(allowed(a, c), '현재 역할로 처리할 수 없습니다.')
  const action = c.kind
  if (c.kind === '직무·역량 저장') {
    validateCatalog(c.catalog)
    check(
      src.assignments.every((v) => !v.job.trim() || c.catalog.jobs.some((j) => j.job === v.job)),
      '직원 직무 누락',
    )
    history(st, a, action, undefined, undefined, '사전 변경', st.catalog, c.catalog)
    st.catalog = structuredClone(c.catalog)
    return
  }
  let r = st.rounds.find((x) => x.id === rid)
  if (c.kind === '회차 저장') {
    check(c.draft.id === rid, '저장 대상 회차가 다릅니다.')
    check(!r || !r.phase, '시작된 평가회차는 변경할 수 없습니다.')
    const d = c.draft,
      next = r ?? emptyRound(src.company, st.catalog, Number(d.start.slice(0, 4)))
    const before = r ? { policy: r.policy, start: r.start, end: r.end, asOf: r.asOf } : undefined
    const reset =
      !!r &&
      (r.asOf !== d.asOf ||
        r.start !== d.start ||
        r.end !== d.end ||
        JSON.stringify(r.policy.reviewers) !== JSON.stringify(d.policy.reviewers))
    Object.assign(
      next,
      structuredClone({
        name: d.name,
        purpose: d.purpose,
        asOf: d.asOf,
        start: d.start,
        end: d.end,
        windows: d.windows,
        policy: { ...d.policy, version: '' },
        catalog: st.catalog,
      }),
    )
    validatePolicy(next)
    next.reward.ranks = structuredClone(next.policy.ranks)
    if (!r) {
      next.id = d.id
      check(!st.rounds.some((x) => x.id === next.id), '회차 중복')
      st.rounds.unshift(next)
    }
    if (reset) {
      const ids = next.subjects.map((x) => x.person.id)
      next.subjects = []
      const all = targets(src, st.catalog, d.asOf)
      addSubjects(
        next,
        src,
        all.filter((p) => ids.includes(p.id)),
        all,
      )
    }
    history(st, a, action, next, undefined, next.name, before, {
      policy: next.policy,
      start: d.start,
      end: d.end,
      asOf: d.asOf,
    })
    return
  }
  check(r, '평가회차 없음')
  const each = (ids: string[], fn: (s: Subject) => void) => {
    check(ids.length && ids.length === new Set(ids).size, '대상 선택 또는 중복 확인')
    for (const id of ids) fn(subject(r!, id))
  }
  const note = 'reason' in c ? c.reason.trim() : ''
  const get = (id: string) => {
    const s = subject(r!, id)
    check(!s.excluded, '제외된 대상입니다.')
    return s
  }
  switch (c.kind) {
    case '회차 삭제':
      check(!r.phase, '준비 단계만 삭제 가능합니다.')
      history(st, a, action, r, undefined, r.name, r)
      st.rounds = st.rounds.filter((x) => x.id !== rid)
      return
    case '단계 진행': {
      if (!r.phase) {
        r.catalog = structuredClone(st.catalog)
        const all = targets(src, r.catalog, r.asOf)
        for (const s of active(r)) {
          const p = all.find((x) => x.id === s.person.id)
          check(
            p &&
              p.assignmentId === s.person.assignmentId &&
              p.grade === s.person.grade &&
              p.job === s.person.job &&
              p.org === s.person.org,
            '기준일 인사 변경. 대상 재구성 필요',
          )
          s.person = p
          s.flags = flags(src, r, p)
        }
      }
      advance(r, src)
      history(st, a, phases[r.phase], r, undefined, r.policy.version)
      return
    }
    case '대상 추가': {
      check(!r.phase, '준비 단계에서만 대상 추가 가능')
      r.catalog = structuredClone(st.catalog)
      const all = targets(src, r.catalog, r.asOf),
        count = r.subjects.length
      addSubjects(
        r,
        src,
        all.filter((v) => c.ids.includes(v.id)),
        all,
      )
      check(c.ids.length && r.subjects.length - count === c.ids.length, '대상 범위·중복 확인')
      history(st, a, action, r, undefined, c.ids.join(', '))
      return
    }
    case '평가자 변경': {
      check(r.phase <= 2 && note, '평가자 변경 사유 또는 단계 확인')
      const all = targets(src, r.catalog, r.asOf)
      check(
        all.some((x) => x.id === c.by),
        '기준일에 없는 평가자',
      )
      each(c.ids, (s) => {
        const v = s.reviews[c.index]
        check(
          v &&
            !v.submitted &&
            v.role !== '자기' &&
            c.by !== s.person.id &&
            !s.reviews.some((x) => x.by === c.by),
          '중복·제출 완료·자기평가 배정 확인',
        )
        const before = structuredClone(v)
        v.by = c.by
        v.goals = {}
        v.skills = {}
        history(st, a, action, r, s, note, before, v)
      })
      return
    }
    case '대상 제외':
    case '제외 해제':
      check(
        r.phase <= 2 && note && (c.kind === '대상 제외' || r.phase === 0),
        '제외 사유 확인. 해제는 준비 단계만 가능합니다.',
      )
      each(c.ids, (s) => {
        check(!s.reviews.some((v) => v.submitted), '제출된 평가가 있습니다.')
        s.excluded = c.kind === '대상 제외' ? note : ''
        history(st, a, action, r, s, note)
      })
      return
    case '조직 목표': {
      check(r.phase <= 1 && c.name.trim() && src.organs[c.org], '목표명·조직 확인')
      const obj = r.objectives.find((o) => o.org === c.org)
      history(st, a, action, r, undefined, c.org, obj?.name, c.name)
      if (obj) {
        obj.name = c.name
        for (const s of r.subjects) for (const g of s.goals) if (g.parent === obj.id) g.approved = false
      } else r.objectives.push({ id: uid(), org: c.org, name: c.name })
      return
    }
    case '목표 저장':
    case '실적 등록': {
      const s = get(c.id),
        actual = c.kind === '실적 등록'
      check(
        r.policy.performance > 0 &&
          (actual ? r.phase === 2 : r.phase === 1) &&
          !s.reviews.some((x) => x.submitted),
        '목표 또는 실적 수정 단계가 아닙니다.',
      )
      const old = s.goals
      if (actual) {
        check(c.goals.length === s.goals.length, '목표 수 변경 불가')
        s.goals = old.map((g, i) => {
          const x = c.goals[i]
          check(x.id === g.id, '목표 항목 변경 불가')
          return { ...g, actual: x.actual, evidence: x.evidence, check: x.check }
        })
      } else
        s.goals = c.goals.map((g) => ({ ...g, approved: false, actual: null, check: '', evidence: '' }))
      validateGoals(r, s, actual)
      history(st, a, action, r, s, '', old, s.goals)
      return
    }
    case '목표 승인':
      check(r.phase === 1, '목표 확정 단계가 아닙니다.')
      each(c.ids, (s) => {
        validateGoals(r!, s)
        s.goals.forEach((g) => (g.approved = true))
        history(st, a, action, r, s)
      })
      return
    case '평가 저장':
    case '평가 제출': {
      const seen = new Set<string>()
      check(r.phase === 2 && c.rows.length, '평가 진행 단계 또는 행 확인')
      for (const { id, review: v } of c.rows) {
        const s = get(id),
          i = s.reviews.findIndex((x) => x.by === v.by && x.role === v.role),
          key = id + '|' + v.by
        check(i >= 0 && !seen.has(key) && !s.reviews[i].submitted, '평가자 불일치·중복·제출 잠금')
        seen.add(key)
        const next = { ...v, submitted: c.kind === '평가 제출' }
        if (next.submitted) {
          validateGoals(r, s, true)
          reviewerScore(r, s, next)
        }
        history(st, a, action, r, s, v.role + ' · ' + v.by, s.reviews[i], next)
        s.reviews[i] = next
      }
      return
    }
    case '검토 완료':
      check(r.phase === 5 && note, '검토 의견과 단계 확인')
      each(c.ids, (s) => {
        check(s.original && !unresolved(s), '조정 미완료')
        s.reviewed = note
        history(st, a, action, r, s, note)
      })
      return
    case '정정 요청':
    case '조정 요청': {
      const s = get(c.id),
        old = finalScore(s)
      check(
        (c.kind === '정정 요청' ? r.phase >= 6 : r.phase === 5) && old && !pending(s) && note,
        '조정 단계·사유 또는 승인 대기를 확인하세요.',
      )
      check(
        !['승인', '발령'].includes(r.candidates[c.id]?.step) &&
          !r.scenarios.some((p) => p.state !== '모의' && p.offers.some((o) => o.id === c.id)),
        '연계된 승진·보상 결정 검토가 선행되어야 합니다.',
      )
      check(
        Number.isFinite(c.score) &&
          c.score >= 0 &&
          c.score <= 100 &&
          r.policy.ranks.some((x) => x.name === c.grade),
        '점수·등급을 확인하세요.',
      )
      const change: Change = {
        kind: r.phase >= 6 ? '정정' : '조정',
        score: c.score,
        grade: c.grade,
        reason: note,
        author: a.id,
        at: new Date().toISOString(),
        before: old.total,
        oldGrade: old.grade,
      }
      s.changes.push(change)
      if (r.phase === 5) s.reviewed = ''
      history(st, a, action, r, s, note, old, change)
      return
    }
    case '정정 승인':
    case '조정 승인':
    case '요청 반려': {
      const s = get(c.id),
        p = pending(s)
      check(p && a.id !== p.author && note, '승인 대기 건과 별도 검토 의견 확인')
      if (c.kind !== '요청 반려') {
        check(c.kind === p.kind + ' 승인', '승인 구분 확인')
        p.approvedBy = a.id
        p.approvedAt = new Date().toISOString()
        if (r.candidates[c.id]) {
          history(st, a, '정정에 따른 재심사', r, s, note, r.candidates[c.id])
          delete r.candidates[c.id]
        }
      }
      p.resolution = note
      history(st, a, action, r, s, note, undefined, p)
      return
    }
    case '이의신청':
    case '이의 처리': {
      const s = get(c.id),
        open = s.appeals.find((v) => !v.reply)
      check(r.phase === 7 && note, '결과 공개와 신청·답변 내용 확인')
      if (c.kind === '이의신청') {
        check(!open, '처리 중인 신청이 있습니다.')
        s.appeals.push({ request: note, date: new Date().toISOString() })
      } else {
        check(open, '미처리 신청 없음')
        Object.assign(open, { reply: note, closed: new Date().toISOString(), by: a.id })
      }
      history(st, a, action, r, s, note)
      return
    }
    case '승진 기준 저장':
      check(!Object.keys(r.candidates).length, '추천 이후 심사 기준은 잠깁니다.')
      checkPromotion(c.policy)
      history(st, a, action, r, undefined, '', r.promotion, c.policy)
      r.promotion = c.policy
      return
    case '추천':
    case '검토':
    case '승인': {
      const s = get(c.id),
        current = r.candidates[c.id],
        q = eligibility(st, r, s, c.qualified)
      check(
        !q.reasons.length &&
          !unresolved(s) &&
          note &&
          { 추천: !current, 검토: current?.step === '추천', 승인: current?.step === '검토' }[c.kind],
        q.reasons.join(' · ') || '승진 단계·이의·검토 사유 확인',
      )
      const next = { step: c.kind, next: q.next, reason: note, qualified: c.qualified }
      history(st, a, '승진 ' + action, r, s, note, current, next)
      r.candidates[c.id] = next
      return
    }
    case '보상정책 저장':
      validatePay(c.policy, r)
      history(st, a, action, r, undefined, '', { rule: r.reward, overrides: r.overrides }, c)
      r.reward = c.policy
      r.overrides = c.overrides
      return
    case '모의 산출': {
      const plan = simulate(r, c.title, c.ids, a.id)
      r.scenarios.push(plan)
      history(st, a, action, r, undefined, plan.title + ' · ' + plan.id)
      return
    }
    case '보상 승인':
    case '보상 확정': {
      const plan = r.scenarios.find((v) => v.id === c.scenario)
      check(
        plan &&
          (c.kind === '보상 승인'
            ? plan.state === '모의' && a.id !== plan.by
            : plan.state === '승인' && plan.approver !== a.id),
        '보상 승인 단계 확인',
      )
      readyToApprove(r, plan)
      check(
        !st.log.some(
          (h) =>
            h.round === r!.id &&
            h.action === '정정 승인' &&
            plan.offers.some((o) => o.id === h.subject) &&
            st.log.findIndex(
              (x) => x.round === r!.id && x.action === '모의 산출' && x.note.endsWith(plan.id),
            ) > st.log.indexOf(h),
        ),
        '정정 후 다시 산출하세요.',
      )
      if (c.kind === '보상 승인') {
        plan.state = '승인'
        plan.approver = a.id
      } else plan.state = '확정'
      history(st, a, action, r, undefined, plan.title + ' · ' + plan.id)
      return
    }
  }
}
