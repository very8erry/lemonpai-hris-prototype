import assert from 'node:assert/strict'
import { readCases, solve, grade, plans, valid, parse, type Case, type Run } from '../src/modules/simulation/engine'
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

for (const [day, plan] of plans.entries()) {
  const runs = Array.from({ length: 12 }, (_, i) => ({
    id: i, status: 'PAID', period: '2025-' + String(i + 1).padStart(2, '0'),
  }))
  const ids = (i: number) => plan.codes.slice(0, i < 6 ? 1 : 2)
  const service = {
    runs: async () => runs,
    entries: async (i: number) => ids(i).map(id => ({
      employeeNumberSnapshot: id, employmentId: id, monthlyBasePay: 1000,
      prorationRate: 1, bonus: 100, taxableAllowance: 20, employmentInsuranceBaseMonthly: 1000,
    })),
    results: async (i: number) => ids(i).map(employmentId => ({
      employmentId, basePay: 1000, grossPay: 1120, nonTaxableEarnings: 0,
      appliedItemAmounts: i ? { P101: 1000, P130: 100, P138: 20 } : undefined,
    })),
  } as unknown as Parameters<typeof readCases>[0]
  const cases = await readCases(service, day)
  assert.deepEqual(cases.map(c => c.months.length), [12, 6])
  assert.equal(solve(cases[0])[7], -plan.offset[0] || 0)
  cases[0].months[0].reported += 1
  assert.equal(solve(cases[0])[8], '기신고 이력 확인')
  cases[0].months[0].gross += 100
  cases[0].months[1].gross -= 100
  assert.equal(solve(cases[0])[8], '급여 원장 재검토')
}
console.log('PASS four mixed historical ledgers and offsetting monthly differences')
