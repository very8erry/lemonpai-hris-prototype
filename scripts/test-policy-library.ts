import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { STORES } from '../src/infrastructure/db/config'
import { getAllFromStore, requestToPromise, transactionDone } from '../src/infrastructure/db/idbUtils'
import { seedEthicsCode } from '../src/infrastructure/db/ethicsSeed'
import { seedWorkRules } from '../src/infrastructure/db/workRulesSeed'
import { documentTasks } from '../src/modules/operations/planningReview'
import { ethicsId } from '../src/modules/operations/ethicsCode'
import type { PolicyDocument } from '../src/modules/operations/operations'
import { RegulationReader, splitRegulation } from '../src/modules/operations/RegulationReader'

const request = indexedDB.open('policy-library-test', 1)
request.onupgradeneeded = () => {
  for (const store of [STORES.policyDocuments, STORES.auditLogs, STORES.meta])
    request.result.createObjectStore(store, { keyPath: 'id' })
}
const db = await requestToPromise(request)
const docs = () => getAllFromStore<PolicyDocument>(db, STORES.policyDocuments)
const logs = () => getAllFromStore<{ entityId: string }>(db, STORES.auditLogs)
await seedWorkRules(db)
const original = await docs()
await Promise.all([seedEthicsCode(db), seedEthicsCode(db)])
await seedEthicsCode(db)
const after = await docs()
assert.deepEqual(
  after.filter((doc) => doc.id !== ethicsId),
  original,
)
assert.equal(after.length, original.length + 1)
assert.equal((await logs()).filter((l) => l.entityId === ethicsId).length, 1)
const draft = after.find((doc) => doc.id === ethicsId)!
assert.equal(draft.status, 'Draft')
assert.equal(draft.effectiveDate, '')
assert.equal(draft.reviewRequired, true)
assert.equal(draft.notice, undefined)
assert.equal(draft.workflow, undefined)
assert.equal(draft.standards, undefined)
assert.deepEqual(documentTasks(2026, [draft]), [])
const code = splitRegulation(draft.contents)
assert.equal(code.sections.length, 3)
assert.equal(code.sections.flatMap((c) => c.lines).filter((line) => /^제\d+조\(/u.test(line)).length, 10)
assert.match(code.sections[1].title, /AI/)
const updated = { ...draft, version: 2, contents: draft.contents + '\n검토자 메모' }
// A restored database may contain the edited row without its local seed marker.
const tx = db.transaction([STORES.policyDocuments, STORES.meta], 'readwrite')
const done = transactionDone(tx)
tx.objectStore(STORES.policyDocuments).put(updated)
tx.objectStore(STORES.meta).clear()
await done
await seedEthicsCode(db)
assert.deepEqual(
  (await docs()).find((d) => d.id === ethicsId),
  updated,
)
assert.equal((await logs()).length, 1)
db.close()
console.log(
  'PASS ethics draft created once, no activation or notice, existing rules and restored edits preserved',
)

const originalText = original.find((d) => d.purpose === 'WORK_RULES')!.contents
const { intro, sections, lines } = splitRegulation(originalText)
assert.ok(intro.includes('목차'))
assert.equal(sections.length, 16)
assert.equal(sections[0].title, '총칙')
assert.equal(sections[13].number, '제14장')
assert.match(sections[14].number, /부\s*칙/)
assert.match(sections[15].number, /별표/)
assert.deepEqual(
  [...intro, ...sections.flatMap((s) => [(s.number + ' ' + s.title).trim(), ...s.lines])].map((s) =>
    s.replace(/\s/g, ''),
  ),
  lines.map((s) => s.replace(/\s/g, '')),
)
Object.assign(globalThis, { React })
const render = (contents: string) =>
  renderToStaticMarkup(React.createElement(RegulationReader, { contents }))
const unstructured = render('첫 문단\r\n다음 문단 <script>종료</script>')
assert.ok(unstructured.includes('첫 문단</p><p>다음 문단'))
assert.ok(unstructured.includes('&lt;script&gt;') && !unstructured.includes('<script>'))
const sample = render('제1장 총칙\n제1조(목적) 목적 본문\n① 첫째 항\n② 둘째 항')
assert.ok(sample.includes('목적 본문') && sample.includes('regArticle'))
assert.equal(sample.match(/class="regPoint"/g)?.length, 2)
console.log(
  'PASS work rules contents, chapter index, articles and clauses, plain notices and text escaping',
)
