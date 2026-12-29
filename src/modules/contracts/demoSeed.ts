import type { AuditLog, EmployeeView } from '../../domain/types'
import { STORES as S } from '../../infrastructure/db/config'
import { getOneFromStore, requestToPromise as req, transactionDone } from '../../infrastructure/db/idbUtils'
import { renderText, reviewLetter, startLetter, type Letter } from './model'
import { LetterRepository, letterKey, type Book } from './repository'

export const DEMO_CONTRACTS_META_KEY = 'demoContractsSeededV1'

/**
 * Seed realistic sample employment letters across workflow phases ONLY when:
 * - demo company workspace
 * - not imported user backup
 * - not previously seeded (so user deletions stick)
 * - no letters exist yet
 *
 * Intentionally NOT called from repo.initialize() so unit tests like
 * test-contract-studio.ts continue to start with an empty contract book.
 */
export async function seedDemoContractsIfEmpty(
  db: IDBDatabase,
  employees: EmployeeView[],
  companyId: string,
): Promise<boolean> {
  if (!companyId.startsWith('DEMO')) return false
  const [imported, seeded, existingBook] = await Promise.all([
    getOneFromStore(db, S.meta, 'importedData'),
    getOneFromStore(db, S.meta, DEMO_CONTRACTS_META_KEY),
    getOneFromStore<Book>(db, S.meta, letterKey),
  ])
  if (imported || seeded) return false
  if ((existingBook?.letters?.length ?? 0) > 0) {
    const tx = db.transaction(S.meta, 'readwrite')
    tx.objectStore(S.meta).put({ id: DEMO_CONTRACTS_META_KEY, value: 'existing' })
    await transactionDone(tx)
    return false
  }

  const repo = new LetterRepository(db)
  const candidates = employees
    .filter(
      (e) =>
        /^EMPLOY-\d{5}$/.test(e.employmentId) &&
        e.employmentType === 'REGULAR' &&
        e.status === 'ACTIVE' &&
        e.hireDate <= '2026-09-01' &&
        !e.terminationDate,
    )
    .sort((a, b) => a.employeeNumber.localeCompare(b.employeeNumber))
    .slice(0, 5)

  const plan: Array<{
    phase: Letter['phase']
    asOf: string
    date: string
    signedOn?: string
    issuedOn?: string
    via?: string
    reason: string
  }> = [
    {
      phase: '초안',
      asOf: '2026-12-01',
      date: '2026-12-01',
      reason: '연봉 조정 반영 초안 검토 중',
    },
    {
      phase: '작성 완료',
      asOf: '2026-11-01',
      date: '2026-10-28',
      reason: '입사·갱신 조건 확인 완료, 서명 대기',
    },
    {
      phase: '서명 확인',
      asOf: '2026-10-01',
      date: '2026-09-25',
      signedOn: '2026-09-30',
      reason: '전자서명 완료, 교부 진행 예정',
    },
    {
      phase: '교부 확인',
      asOf: '2026-09-01',
      date: '2026-08-26',
      signedOn: '2026-08-29',
      issuedOn: '2026-09-01',
      via: '이메일 교부',
      reason: '근로계약서 최종 체결 및 이메일 교부',
    },
    {
      phase: '교부 확인',
      asOf: '2026-09-01',
      date: '2026-08-25',
      signedOn: '2026-08-28',
      issuedOn: '2026-08-31',
      via: '서면 교부',
      reason: '근로계약서 최종 체결 및 서면 교부',
    },
  ]

  const letters: Letter[] = []
  const now = new Date().toISOString()

  for (let i = 0; i < Math.min(candidates.length, plan.length); i += 1) {
    const emp = candidates[i]
    const spec = plan[i]
    try {
      const source = await repo.source(emp.employmentId, spec.asOf)
      const base = startLetter(source)
      const pause =
        base.terms.minutes === 60 && base.terms.begin === '09:00' && base.terms.finish === '18:00'
          ? '12:00'
          : base.terms.minutes === 60 && base.terms.begin === '08:00' && base.terms.finish === '17:00'
            ? '12:00'
            : base.terms.minutes === 60 && base.terms.begin === '10:00' && base.terms.finish === '19:00'
              ? '12:30'
              : base.terms.pause

      const drafted: Letter = {
        ...base,
        id: `LTR-DEMO-${String(i + 1).padStart(3, '0')}`,
        rev: spec.phase === '초안' ? 1 : spec.phase === '작성 완료' ? 2 : spec.phase === '서명 확인' ? 3 : 4,
        phase: spec.phase,
        updated: now,
        terms: {
          ...base.terms,
          date: spec.date,
          pause,
          reason: spec.reason,
          confirmed: spec.phase !== '초안',
        },
      }

      if (spec.phase !== '초안') {
        const issues = reviewLetter(drafted)
        if (issues.length > 0) continue
        drafted.text = renderText(drafted)
      }
      if (spec.phase === '서명 확인' || spec.phase === '교부 확인') {
        drafted.signedOn = spec.signedOn
      }
      if (spec.phase === '교부 확인') {
        drafted.issuedOn = spec.issuedOn
        drafted.via = spec.via
      }
      letters.push(drafted)
    } catch {
      // Skip employees whose historical snapshot is missing or incomplete
    }
  }

  const tx = db.transaction([S.meta, S.auditLogs], 'readwrite')
  const done = transactionDone(tx)
  const liveBook = await req<Book | undefined>(tx.objectStore(S.meta).get(letterKey))
  if (!liveBook?.letters?.length && letters.length > 0) {
    tx.objectStore(S.meta).put({ id: letterKey, letters } satisfies Book)
    tx.objectStore(S.auditLogs).add({
      id: `AUD-DEMO-CONTRACTS-${Date.now()}`,
      occurredAt: now,
      actor: 'SYSTEM',
      action: 'SEED_DEMO_CONTRACTS',
      entityType: '근로계약서',
      entityId: 'DEMO',
      detail: JSON.stringify({ count: letters.length, phases: letters.map((l) => l.phase) }),
    } satisfies AuditLog)
  }
  tx.objectStore(S.meta).put({ id: DEMO_CONTRACTS_META_KEY, value: String(letters.length) })
  await done
  return letters.length > 0
}
