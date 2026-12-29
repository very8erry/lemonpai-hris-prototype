import assert from 'node:assert/strict'
import {
  grade,
  plans,
  valid,
  parse,
  readCases,
  solve,
  evidence,
  summary,
  fields,
  type Run,
} from '../src/modules/simulation/engine'
assert.equal(parse('−1,234'), -1234)
assert.ok(Number.isNaN(parse('1,2')))
assert.ok(Number.isNaN(parse('')))
assert.deepEqual(
  plans.map((p) => p.mode),
  ['Excel', 'LemonpAI', 'LemonpAI', 'Excel'],
)
const runs = Array.from({ length: 12 }, (_, i) => ({
  id: i,
  status: 'PAID',
  period: '2025-' + String(i + 1).padStart(2, '0'),
}))
const ids = Array.from({ length: 336 }, (_, i) => 'E' + String(i + 1).padStart(5, '0'))
const results = ids.map((employmentId) => ({
  employmentId,
  basePay: 3000000,
  grossPay: 3120000,
  nonTaxableEarnings: 0,
  longTermCareInsurance: 12000,
}))
const before = JSON.stringify(results)
const service = {
  runs: async () => runs,
  entries: async () =>
    ids.map((id) => ({
      employeeNumberSnapshot: id,
      employmentId: id,
      monthlyBasePay: 3000000,
      bonus: 100000,
      taxableAllowance: 20000,
    })),
  results: async (i: number) =>
    i
      ? results.map((r) => ({ ...r, appliedItemAmounts: { P101: 3000000, P130: 100000, P138: 20000 } }))
      : results,
} as unknown as Parameters<typeof readCases>[0]
for (const day of plans.keys()) {
  const rows = await readCases(service, day)
  assert.equal(rows.length, 336)
  assert.deepEqual(await readCases(service, day), rows)
  const samples = rows.filter((c) => c.event !== undefined).sort((a, b) => a.event! - b.event!)
  assert.deepEqual(
    samples.map((c) => summary(c).annual),
    [1500000, 30000, 750000, 100000, 150000, 0, 0, 0, 0, 0, 750000],
  )
  assert.deepEqual(
    samples.map((c) => Number(solve(c)[3])),
    [1500000, 30000, 750000, -100000, -150000, 3600, 50000, 0, 0, 0, 0],
  )
  assert.equal(solve(samples[5])[1], '감면 적용 누락')
  assert.equal(solve(samples[6])[0], String(samples[6].when))
  assert.equal(summary(samples[6]).flagged.length, 2)
  assert.equal(evidence(samples[9]).find((m) => m.reduction)!.deduction, 8400)
  assert.equal(rows.filter((c) => solve(c)[0]).length, 7)
  const run: Run = { rows, answers: rows.map(solve), day, start: 1, end: 2, events: [], issue: '' }
  assert(valid(run))
  assert(!valid({ ...run, aborted: true }))
  assert(!valid({ ...run, issue: '방해' }))
  run.answers[rows.indexOf(samples[0])] = fields.map(() => '')
  run.answers[rows.indexOf(samples[9])] = solve(samples[5])
  assert.equal(grade(run).filter((g) => !g.every(Boolean)).length, 2)
  assert(!valid(run))
}
assert.equal(JSON.stringify(results), before)
console.log(
  'PASS simulation ABBA, 336 people, legacy, 7 faults, 4 controls, monthly offsets, reduction, missed and false positives, original preservation',
)
