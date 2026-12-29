import assert from 'node:assert/strict'
import { solve, grade, plans, valid, parse, type Case, type Run } from '../src/modules/simulation/engine'
const row: Case = {
  id: 'SAMPLE',
  agency: 2240,
  months: [
    {
      id: 'SAMPLE',
      month: '2025-02',
      gross: 710,
      exempt: 10,
      base: 1000,
      paid: 600,
      reported: 1000,
      bonus: 0,
      allow: 100,
    },
    {
      id: 'SAMPLE',
      month: '2025-03',
      gross: 1220,
      exempt: 20,
      base: 1000,
      paid: 1000,
      reported: 1000,
      bonus: 150,
      allow: 50,
    },
  ],
}
const answer = [-340, 2, -300, -400, 0, 100, -100, -240, '기신고 이력 확인']
assert.deepEqual(solve(row), answer)
assert.equal(solve({ ...row, agency: 2000 })[8], '대조 완료')
assert.equal(solve({ ...row, agency: 2010 })[8], '대조 완료')
assert.equal(solve({ ...row, agency: 2011 })[8], '기신고 이력 확인')
assert.equal(parse('−1,234'), -1234)
assert.ok(Number.isNaN(parse('')))
assert.ok(Number.isNaN(parse('1,2')))
const run: Run = {
  rows: [row],
  answers: [answer.map(String)],
  day: 0,
  start: 1000,
  end: 3000,
  issue: '',
  events: [],
}
assert(valid(run))
assert(!valid({ ...run, issue: '방해' }))
assert(!valid({ ...run, aborted: true }))
run.answers[0][8] = '대조 완료'
assert(!valid(run))
assert.equal(grade(run)[0].filter(Boolean).length, 8)
assert.deepEqual(
  plans.map((x) => x.mode),
  ['Excel', 'LemonpAI', 'LemonpAI', 'Excel'],
)
assert.equal(new Set(plans.flatMap((p) => p.codes)).size, 8)
console.log(
  'PASS simulation signed gap, peak, residual, tolerance, numeric formats, interruption, ABBA and scoring',
)
