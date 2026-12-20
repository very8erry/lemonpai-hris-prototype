import {
  active,
  check,
  finalScore,
  full,
  round,
  sum,
  uid,
  validDate,
  type Round,
  type State,
  type Subject,
  type Scenario,
  type Offer,
  type RewardPolicy,
  type PromotionPolicy,
} from '../performance/model'
import { weights, previous } from '../performance/scoring'
import { match } from '../performance/structure'

export function checkPromotion(p: PromotionPolicy) {
  check(
    Number.isInteger(p.rounds) &&
      p.rounds > 0 &&
      Number.isInteger(p.months) &&
      p.months >= 0 &&
      p.min >= 0 &&
      p.min <= 100 &&
      [p.limit, ...Object.values(p.limits)].every((x) => Number.isInteger(x) && x >= 0) &&
      p.grades.length >= 2 &&
      new Set(p.grades).size === p.grades.length &&
      full(p.grades),
    '승진 기준 및 직급 순서를 확인하세요.',
  )
}
export function eligibility(st: State, r: Round, s: Subject, confirmed = false) {
  const p = r.promotion,
    t = s.person,
    idx = p.grades.indexOf(t.grade),
    next = idx < 0 ? '' : (p.grades[idx + 1] ?? '')
  const score = finalScore(s),
    scores = [score, ...previous(st, r, t.id).map((x) => x.score)].slice(0, p.rounds)
  const reasons: string[] = []
  const a = new Date(t.since),
    b = new Date(r.asOf)
  const months =
    (b.getUTCFullYear() - a.getUTCFullYear()) * 12 +
    b.getUTCMonth() -
    a.getUTCMonth() -
    (b.getUTCDate() < a.getUTCDate() ? 1 : 0)
  if (r.phase < 6 || !score || scores.length < p.rounds || scores.some((x) => !x || x.total < p.min))
    reasons.push('최근 ' + p.rounds + '회 각 ' + p.min + '점 미만 또는 이력 부족')
  if (!next) reasons.push('차상위 직급 없음')
  if (months < p.months) reasons.push('현 직급 ' + months + '개월')
  const needs = match(r.catalog, t.job, next, r.asOf)
  if (!needs.length) reasons.push('요구역량 없음')
  if (next)
    for (const q of needs)
      if ((score?.levels[q.code] ?? 0) < q.level) reasons.push(q.code + ' ' + q.level + '단계 미달')
  if (p.experience && !t.experience.includes(p.experience)) reasons.push(p.experience + ' 경험 필요')
  if (p.condition && !confirmed) reasons.push(p.condition)
  if (s.excluded || t.status !== '재직') reasons.push('대상 상태 검토')
  const count = r.subjects.filter(
    (x) =>
      x.person.org === t.org &&
      x.person.id !== t.id &&
      ['승인', '발령'].includes(r.candidates[x.person.id]?.step),
  ).length
  const quota = p.limits[t.org] ?? p.limit
  if (count >= quota) reasons.push('조직 정원 마감')
  return { next, reasons, months, quota, count, scores: scores.map((x) => x?.total) }
}
export function validatePay(p: RewardPolicy, r: Round) {
  weights([p.individual, p.org, p.company], '개인·조직·전사')
  check(
    validDate(p.date) && p.date.endsWith('-01') && p.date > r.end,
    '평가기간 이후 적용월의 첫날을 지정하세요.',
  )
  check(
    Number.isSafeInteger(p.budget) &&
      p.budget >= 0 &&
      p.min >= -100 &&
      p.min <= p.max &&
      Number.isFinite(p.max) &&
      p.floor > 0 &&
      p.floor <= p.ceiling,
    '보상 예산·범위·연봉 밴드를 확인하세요.',
  )
  check(
    [p.companyIndex, ...Object.values(p.orgIndex)].every((x) => Number.isFinite(x) && x >= 0),
    '성과지수 오류',
  )
  check(
    p.ranks.length === r.policy.ranks.length &&
      r.policy.ranks.every(
        (k) =>
          p.ranks.filter(
            (x) =>
              x.name === k.name && x.bonus >= 0 && Number.isFinite(x.bonus) && Number.isFinite(x.raise),
          ).length === 1,
      ),
    '등급별 인상률·성과급률 누락',
  )
  const keys = p.bands.map((x) => x.job + '|' + x.grade)
  check(
    new Set(keys).size === keys.length &&
      p.bands.every(
        (x) => (x.job || x.grade) && x.floor > 0 && x.floor <= x.ceiling && Number.isFinite(x.extra),
      ),
    '직급·직무 보상 구간 중복 또는 누락',
  )
}
export function simulate(r: Round, title: string, ids: string[], by: string): Scenario {
  check(r.phase >= 6 && title.trim() && ids.length > 0, '확정된 평가 대상과 시나리오명을 선택하세요.')
  const p = r.reward
  validatePay(p, r)
  const offers: Offer[] = active(r)
    .filter((s) => ids.includes(s.person.id))
    .map((s) => {
      const t = s.person,
        o = r.overrides[t.id],
        sc = finalScore(s)
      check(sc && t.salary > 0, '확정 점수·기준 연봉 누락')
      const rank = p.ranks.find((x) => x.name === sc.grade)!
      const bands = p.bands.filter(
        (b) => (!b.job || t.job === b.job) && (!b.grade || b.grade === t.grade),
      )
      const band = bands.find((x) => x.grade && x.job) ?? bands.find((x) => x.job) ?? bands[0]
      const rate = round(o?.rate ?? rank.raise + (band?.extra ?? 0))
      const salary = Math.round(t.salary * (1 + rate / 100))
      const factor =
        (sc.total * p.individual + (p.orgIndex[t.org] ?? 100) * p.org + p.companyIndex * p.company) /
        10000
      const bonus = o?.bonus ?? Math.round(((t.salary * rank.bonus) / 100) * factor)
      check(!o || (o.rate === null && o.bonus === null) || o.reason.trim(), '예외 보상 사유 누락')
      check(
        rate >= p.min &&
          rate <= p.max &&
          salary >= (band?.floor ?? p.floor) &&
          salary <= (band?.ceiling ?? p.ceiling) &&
          Number.isSafeInteger(salary) &&
          Number.isSafeInteger(bonus) &&
          bonus >= 0,
        t.number + ' 인상률·연봉 한도·성과급을 확인하세요.',
      )
      return {
        id: t.id,
        grade: sc.grade,
        old: t.salary,
        rate,
        salary,
        bonus,
        cost: salary - t.salary + bonus,
        reason: o?.reason ?? '',
      }
    })
  check(offers.length === ids.length, '중복 또는 제외된 보상 대상')
  return {
    id: uid(),
    title,
    rule: structuredClone(p),
    offers,
    cost: sum(offers.map((x) => x.cost)),
    state: '모의',
    by,
  }
}
export function readyToApprove(r: Round, plan: Scenario) {
  validatePay(plan.rule, r)
  check(
    plan.offers.length > 0 &&
      plan.cost === sum(plan.offers.map((x) => x.cost)) &&
      plan.cost <= plan.rule.budget,
    '보상 예산 초과 또는 합계 오류',
  )
  const allocated = sum(
    r.scenarios.filter((x) => x.id !== plan.id && x.state !== '모의').map((x) => x.cost),
  )
  check(allocated + plan.cost <= plan.rule.budget, '기승인분을 합산한 회차 예산 초과')
  for (const o of plan.offers) {
    const s = active(r).find((x) => x.person.id === o.id)
    check(
      s &&
        finalScore(s)?.grade === o.grade &&
        s.person.salary === o.old &&
        !s.changes.some((c) => !c.approvedBy && !c.resolution) &&
        !s.appeals.some((a) => !a.reply),
      '결과 정정 또는 미처리 이의가 있어 다시 검토하세요.',
    )
    check(
      !r.scenarios.some(
        (p) => p.id !== plan.id && p.state !== '모의' && p.offers.some((x) => x.id === o.id),
      ),
      '이미 승인된 보상 대상입니다.',
    )
  }
}
