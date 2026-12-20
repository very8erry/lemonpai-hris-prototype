import {
  check,
  round,
  sum,
  full,
  validDate,
  active,
  roles,
  mean,
  finalScore,
  type Round,
  type Goal,
  type Subject,
  type Policy,
  type Source,
  type Mark,
  type Review,
  type Score,
  type State,
} from './model'
import { validateCatalog, match, inScope, targets } from './structure'
export function weights(values: number[], label: string) {
  check(
    values.every((x) => Number.isFinite(x) && x >= 0 && x <= 100) && Math.abs(sum(values) - 100) < 1e-7,
    label + ' 가중치 합계는 100%여야 합니다.',
  )
}
export function validatePolicy(r: Round) {
  const p = r.policy
  check(
    full([r.name, r.purpose, p.value]) &&
      [r.start, r.end, r.asOf].every(validDate) &&
      r.start <= r.asOf &&
      r.asOf <= r.end,
    '평가명·목적·범위와 기간 내 기준일을 확인하세요.',
  )
  check(
    r.windows.length === 8 &&
      r.windows.every(
        (w, i) =>
          w.phase === i &&
          validDate(w.from) &&
          validDate(w.to) &&
          w.from <= w.to &&
          (!i || (w.from >= r.windows[i - 1].from && w.to >= r.windows[i - 1].to)),
      ),
    '단계별 시작일·마감일과 순서를 확인하세요.',
  )
  weights([p.performance, p.competency], '성과·역량')
  weights(
    p.reviewers.map((x) => x.weight),
    '평가자',
  )
  check(
    p.reviewers.every((x) => roles.includes(x.role) && (x.reference ? x.weight === 0 : x.weight > 0)),
    '참고용 가중치는 0%, 반영용은 0% 초과로 설정하세요.',
  )
  check(
    Number.isInteger(p.scale) &&
      p.scale >= 2 &&
      p.scale <= 100 &&
      p.threshold > 0 &&
      Number.isFinite(p.threshold) &&
      p.cap > 0 &&
      p.cap <= 200,
    '정성 척도·급변 기준·상한을 확인하세요.',
  )
  if (p.competency)
    weights(
      r.catalog.types.map((x) => p.kindWeights[x] ?? 0),
      '역량 유형',
    )
  check(
    new Set(p.bands.map((b) => b.from)).size === p.bands.length &&
      (!p.bands.length || p.bands.some((b) => b.from === 0)) &&
      p.bands.every((b) => Number.isFinite(b.from) && b.from >= 0 && b.points >= 0 && b.points <= p.cap),
    '점수 구간은 0%부터 중복 없이 설정하세요.',
  )
  const grades = [...p.ranks].sort((a, b) => a.min - b.min)
  check(
    grades.length > 0 &&
      grades[0].min === 0 &&
      grades.at(-1)!.max === 100 &&
      new Set(grades.map((g) => g.name.trim())).size === grades.length &&
      grades.every((g, i) => g.name.trim() && g.min < g.max && (!i || grades[i - 1].max === g.min)),
    '등급명 또는 점수 구간이 중복되거나 누락되었습니다. 0~100점 전체를 연결하세요.',
  )
  if (p.mode === '상대')
    weights(
      p.ranks.map((x) => x.quota),
      '등급 배분',
    )
}
export function validateRound(r: Round, src: Source) {
  validateCatalog(r.catalog)
  validatePolicy(r)
  const all = targets(src, r.catalog, r.asOf),
    p = r.policy
  check(active(r).length > 0, '평가 대상자를 선택하세요.')
  check(new Set(r.subjects.map((s) => s.person.id)).size === r.subjects.length, '중복 대상자')
  for (const s of active(r)) {
    const t = s.person
    check(
      all.some((x) => x.id === t.id && x.assignmentId === t.assignmentId) && inScope(t, p, src.company),
      t.number + ' 기준일 소속 또는 적용 범위가 다릅니다. 대상을 다시 설정하세요.',
    )
    check(
      s.reviews.length === p.reviewers.length &&
        s.reviews.every(
          (v, i) =>
            v.role === p.reviewers[i].role &&
            all.some((x) => x.id === v.by) &&
            (v.role === '자기') === (v.by === t.id),
        ),
      t.number + ' 평가자 누락 또는 자기평가 오류',
    )
    check(new Set(s.reviews.map((x) => x.by)).size === s.reviews.length, t.number + ' 평가자 중복')
    s.checks = p.competency ? match(r.catalog, t.job, t.grade, r.asOf) : []
    for (const kind of r.catalog.types.filter((k) => p.competency && p.kindWeights[k] > 0)) {
      const group = s.checks.filter((x) =>
        r.catalog.skills.some((c) => c.code === x.code && c.kind === kind),
      )
      weights(
        group.map((x) => x.weight),
        t.number + ' ' + kind + ' 매칭 및 항목',
      )
    }
    if (!p.performance) s.goals = []
  }
}
export function validateGoals(r: Round, s: Subject, actual = false) {
  if (!r.policy.performance) return
  weights(
    s.goals.map((g) => g.weight),
    s.person.number + ' 목표',
  )
  check(new Set(s.goals.map((g) => g.id)).size === s.goals.length, '목표 중복')
  for (const g of s.goals) {
    check(
      g.weight > 0 &&
        full([g.name, g.basis, g.metric, g.unit]) &&
        r.objectives.some((o) => o.id === g.parent && o.org === s.person.org && o.name.trim()),
      s.person.number + ' 상위 조직 목표·지표·근거·단위 누락',
    )
    check(
      ['KPI', 'MBO', 'BSC', 'OKR'].includes(g.method) && (g.method === 'KPI' || g.extra.trim()),
      '핵심결과·완료조건·BSC 관점을 확인하세요.',
    )
    check(
      validDate(g.from) && validDate(g.to) && r.start <= g.from && g.from <= g.to && g.to <= r.end,
      '목표 측정 기간을 확인하세요.',
    )
    if (g.direction !== '정성')
      check(g.target !== null && Number.isFinite(g.target) && g.target >= 0, '목표값을 확인하세요.')
    if (actual)
      check(
        g.approved &&
          g.evidence.trim() &&
          (!r.policy.checkpoint || g.check.trim()) &&
          (g.direction === '정성' || (g.actual !== null && Number.isFinite(g.actual) && g.actual >= 0)),
        s.person.number + ' 목표 승인·실적·근거·중간점검 누락',
      )
  }
}
// 0으로 나누는 대신 수기 심사 또는 정책의 명시적 예외를 사용한다.
export function achievement(g: Goal, p: Policy) {
  if (g.direction === '정성' || g.actual === null || g.target === null) return null
  if (g.target === 0) return p.zero === '일치 시 만점' ? (g.actual === 0 ? 100 : 0) : null
  if (g.direction === '하향' && g.actual === 0) return null
  const ratio = g.direction === '하향' ? g.target / g.actual : g.actual / g.target
  return round(ratio * 100)
}
export function goalPoints(g: Goal, p: Policy, value: number | null) {
  const a = achievement(g, p)
  if (a === null) {
    check(
      value != null && Number.isFinite(value) && value >= 0 && value <= p.scale,
      '정성·예외 심사 점수를 입력하세요.',
    )
    return Math.min(p.cap, (value / p.scale) * 100)
  }
  if (g.target === 0) return Math.min(a, p.cap)
  const band = [...p.bands].sort((x, y) => y.from - x.from).find((v) => a >= v.from)
  return Math.min(p.cap, band?.points ?? a)
}
function marked(m: Mark | undefined, p: Policy) {
  check(m && ['평가', '해당 없음', '평가 제외'].includes(m.state), '미평가 항목이 있습니다.')
  check(m.reason.trim(), '평가 또는 제외 근거가 누락되었습니다.')
  if (m.state !== '평가')
    check(p.missing === '재배분', '제외 항목이 있어 정책에 따라 산출을 보류합니다.')
  return m.state === '평가'
}
function weighted(values: { n: number; w: number }[]) {
  const w = sum(values.map((x) => x.w))
  check(w > 0, '반영할 평가항목이 없습니다.')
  return sum(values.map((x) => x.n * x.w)) / w
}
export function reviewerScore(r: Round, s: Subject, v: Review) {
  const p = r.policy
  const goals = s.goals
    .filter((g) => marked(v.goals[g.id], p))
    .map((g) => ({ n: goalPoints(g, p, v.goals[g.id].value), w: g.weight }))
  const levels: Record<string, number> = {}
  const kinds = r.catalog.types.flatMap((k) => {
    const items = s.checks
      .filter(
        (q) =>
          r.catalog.skills.find((x) => x.code === q.code)?.kind === k && marked(v.skills[q.code], p),
      )
      .map((q) => {
        const n = v.skills[q.code].value
        check(
          n !== null && Number.isInteger(n) && n >= 1 && n <= 5,
          q.code + ' 행동 수준 1~5를 선택하세요.',
        )
        levels[q.code] = n
        return { n: n * 20, w: q.weight }
      })
    return items.length && p.kindWeights[k] ? [{ n: weighted(items), w: p.kindWeights[k] }] : []
  })
  const performance = p.performance ? weighted(goals) : 0,
    competency = p.competency ? weighted(kinds) : 0
  return {
    performance,
    competency,
    levels,
    total: round(Math.min(100, (performance * p.performance + competency * p.competency) / 100)),
  }
}
export function grade(p: Policy, n: number) {
  const rank = p.ranks.find((x) => n >= x.min && (n < x.max || (x.max === 100 && n === 100)))
  check(rank, '등급 범위 오류')
  return rank.name
}
export function calculate(r: Round, s: Subject): Score {
  check(
    !s.excluded && s.reviews.length === r.policy.reviewers.length && s.reviews.every((x) => x.submitted),
    '미제출 평가자가 있습니다.',
  )
  validateGoals(r, s, true)
  const values = s.reviews
    .map((v, i) => ({ ...reviewerScore(r, s, v), w: r.policy.reviewers[i].weight }))
    .filter((x) => x.w)
  const performance = round(weighted(values.map((x) => ({ n: x.performance, w: x.w })))),
    competency = round(weighted(values.map((x) => ({ n: x.competency, w: x.w }))))
  const levels: Record<string, number> = {}
  for (const q of s.checks) {
    const xs = values.filter((v) => v.levels[q.code] != null)
    if (xs.length) levels[q.code] = round(weighted(xs.map((x) => ({ n: x.levels[q.code], w: x.w }))))
  }
  const total = round(
    Math.min(100, (performance * r.policy.performance + competency * r.policy.competency) / 100),
  )
  return { performance, competency, total, grade: grade(r.policy, total), levels }
}
export function recommendations(r: Round) {
  const result = new Map<string, string>(),
    p = r.policy
  const key = (v: Score) =>
    p.tie === '성과 우선' ? v.performance : p.tie === '역량 우선' ? v.competency : 0
  const rows = active(r)
    .flatMap((s) => (s.original ? [{ id: s.person.id, v: s.original }] : []))
    .sort((a, b) => b.v.total - a.v.total || key(b.v) - key(a.v))
  const ranks = [...p.ranks].sort((a, b) => b.min - a.min)
  let pos = 0
  rows.forEach(({ v, id }, i) => {
    if (i === 0 || rows[i - 1].v.total !== v.total || key(rows[i - 1].v) !== key(v)) pos = i
    let upto = 0
    const suggestion = ranks.find((g) => {
      upto += g.quota
      return Math.round((rows.length * upto) / 100) > pos
    })
    result.set(id, p.mode === '절대' ? v.grade : (suggestion?.name ?? v.grade))
  })
  return result
}
export function previous(st: State, r: Round, id: string) {
  return st.rounds
    .filter((x) => x.phase >= 6 && x.id !== r.id && x.end < r.start)
    .sort((a, b) => b.end.localeCompare(a.end))
    .flatMap((x) => {
      const s = x.subjects.find((t) => t.person.id === id),
        score = s && finalScore(s)
      return score ? [{ r: x, s: s!, score }] : []
    })
}
export function anomalies(st: State, r: Round, s: Subject) {
  const alerts: string[] = []
  const last = previous(st, r, s.person.id)[0]?.score
  if (last && s.original && Math.abs(s.original.total - last.total) >= r.policy.threshold)
    alerts.push('전회 대비 급변')
  if (s.reviews.some((v) => !v.submitted)) alerts.push('미제출')
  const scores = s.reviews.filter((x) => x.submitted).map((v) => reviewerScore(r, s, v).total)
  if (scores.length > 1 && Math.max(...scores) - Math.min(...scores) >= r.policy.threshold)
    alerts.push('평가자 편차')
  return alerts
}
export function distribution(nums: number[]) {
  const avg = mean(nums)
  return {
    avg,
    sd: avg === null ? null : round(Math.sqrt(sum(nums.map((x) => (x - avg) ** 2)) / nums.length)),
  }
}
