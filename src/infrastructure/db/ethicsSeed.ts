import { ethicsDraft, ethicsId } from '../../modules/operations/ethicsCode'
import { STORES } from './config'
import { requestToPromise, transactionDone } from './idbUtils'

// A single read/write transaction prevents duplicate records if two tabs open together.
export async function seedEthicsCode(db: IDBDatabase) {
  const marker = 'ethicsDraftV1'
  const tx = db.transaction([STORES.policyDocuments, STORES.meta, STORES.auditLogs], 'readwrite')
  const done = transactionDone(tx)
  const meta = tx.objectStore(STORES.meta)
  const policies = tx.objectStore(STORES.policyDocuments)
  if (!(await requestToPromise(meta.getKey(marker)))) {
    if (!(await requestToPromise(policies.getKey(ethicsId)))) {
      const draft = ethicsDraft()
      policies.add(draft)
      tx.objectStore(STORES.auditLogs).add({
        id: crypto.randomUUID(),
        occurredAt: new Date().toISOString(),
        actor: 'SYSTEM',
        action: 'CREATE',
        entityType: 'policyDocuments',
        entityId: draft.id,
        detail: JSON.stringify({
          reason: '임직원 윤리강령 검토용 초안 추가',
          after: { title: draft.title },
        }),
      })
    }
    meta.add({ id: marker, value: '1' })
  }
  await done
}
