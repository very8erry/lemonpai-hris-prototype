import { admin, history, type State, type Source } from './model'
import { targets, emptyRound, createCatalog, addSubjects, initializeMarks } from './structure'
import { advance } from './workflow'
import { simulate } from '../compensation/decisions'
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
    Object.assign(r, { sample: true, name: name + ' · 실습', start, end, asOf: end })
    r.windows.forEach((w) => {
      w.from = start
      w.to = end
    })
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
    advance(r, src)
    advance(r, src)
    r.subjects.forEach((s, i) => {
      initializeMarks(s)
      for (const v of s.reviews) {
        v.goals[s.goals[0].id] = { state: '평가', value: null, reason: '처리 이력과 완료일 대조' }
        for (const [j, x] of s.checks.entries()) {
          v.skills[x.code] = {
            state: '평가',
            value: i === 0 ? 5 : Math.min(5, 2 + ((i + j + n) % 4) + (v.role === '자기' ? 1 : 0)),
            reason: '분기별 산출물과 동료 검토 기록',
          }
        }
        v.submitted = n < 2 || i > 4 || v.role === '자기'
      }
    })
    if (n < 2) {
      advance(r, src)
      advance(r, src)
      advance(r, src)
      for (const s of r.subjects) s.reviewed = '실습용 위원회 검토 완료'
      advance(r, src)
      advance(r, src)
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
    }
    st.rounds.unshift(r)
    history(st, admin, '실습 회차 구성', r, undefined, name)
  }
  return st
}
