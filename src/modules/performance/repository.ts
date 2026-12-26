import type {
  Assignment,
  AuditLog,
  Company,
  CompensationSnapshot,
  Employment,
  Organization,
  PayrollEntry,
  PayrollRun,
  Person,
  PersonnelActionInput,
  PersonnelEvent,
} from '../../domain/types'
import { STORES as S } from '../../infrastructure/db/config'
import { transactionDone, requestToPromise as req } from '../../infrastructure/db/idbUtils'
import {
  check,
  history,
  uid,
  active,
  finalScore,
  sum,
  type Actor,
  type Source,
  type State,
} from './model'
import { execute, subject, unresolved, type Command } from './workflow'
import { initialState } from './demo'
import { calculate, validatePolicy } from './scoring'
import { buildStageWindows, validateCatalog } from './structure'
import { eligibility, readyToApprove } from '../compensation/decisions'

export const key = 'performance-v1'
const sources = [
  S.company,
  S.persons,
  S.employments,
  S.organizations,
  S.assignments,
  S.compensations,
  S.managerRelationships,
  S.personnelEvents,
  S.leaveCases,
]
// Project approved raises for subsequent reviews without changing the contract ledger.
function projectSalary(salaries: CompensationSnapshot[], state: State) {
  const plans = state.rounds
    .flatMap((r) => r.scenarios)
    .filter((p) => p.state === '전달')
    .sort((a, b) => a.rule.date.localeCompare(b.rule.date))
  for (const plan of plans) {
    const date = plan.rule.date
    for (const offer of plan.offers) {
      const prev = salaries.find(
        (x) =>
          x.employmentId === offer.id &&
          x.effectiveFrom <= date &&
          (!x.effectiveTo || date <= x.effectiveTo),
      )
      if (!prev || prev.effectiveFrom === date) continue
      salaries.push({
        ...prev,
        id: '평가-' + plan.id + '-' + offer.id,
        effectiveFrom: date,
        annualSalary: offer.salary,
      })
      prev.effectiveTo = new Date(Date.parse(date) - 86400000).toISOString().slice(0, 10)
    }
  }
}
async function source(tx: IDBTransaction, state?: State): Promise<Source> {
  const all = <T>(name: string): Promise<T[]> => req(tx.objectStore(name).getAll())
  const [companies, people, contracts, orgs, assignments, salaries, managers, events, leaves] =
    await Promise.all([
      all<Company>(S.company),
      all<Person>(S.persons),
      all<Employment>(S.employments),
      all<Organization>(S.organizations),
      all<Assignment>(S.assignments),
      all<CompensationSnapshot>(S.compensations),
      all<Source['managers'][number]>(S.managerRelationships),
      all<PersonnelEvent>(S.personnelEvents),
      all<Source['leaves'][number]>(S.leaveCases),
    ])
  if (state) projectSalary(salaries, state)
  const names = new Map(people.map((p) => [p.id, p.fullName]))
  return {
    company: companies[0].id,
    people: contracts
      .filter((e) => names.has(e.personId))
      .map((e) => ({ ...e, name: names.get(e.personId)! })),
    parents: Object.fromEntries(orgs.map((o) => [o.id, o.parentId])),
    organs: Object.fromEntries(orgs.map((o) => [o.id, o.name])),
    assignments,
    salaries,
    managers,
    events,
    leaves,
  }
}
export type RecordRow = { id: typeof key; value: State }
export type Register = (
  i: PersonnelActionInput,
  link: (tx: IDBTransaction, event: PersonnelEvent) => Promise<void>,
) => Promise<PersonnelEvent>
function write(tx: IDBTransaction, st: State, a: Actor, action: string, id: string) {
  st.rev++
  tx.objectStore(S.meta).put({ id: key, value: st } satisfies RecordRow)
  tx.objectStore(S.auditLogs).add({
    id: 'AUD-' + uid(),
    actor: a.id,
    action: 'PERFORMANCE',
    entityType: 'PERFORMANCE',
    entityId: id || key,
    occurredAt: new Date().toISOString(),
    detail: '인사평가 · ' + action + ' · ' + st.rev + '차 저장',
  } satisfies AuditLog)
}
async function read(tx: IDBTransaction, rev?: number) {
  const row = (await req(tx.objectStore(S.meta).get(key))) as RecordRow | undefined
  if (rev !== undefined)
    check(row && row.value.rev === rev, '다른 탭에서 변경되었습니다. 새로고침 후 다시 확인하세요.')
  return row?.value
}
export function verifyRecord(rows: RecordRow[], company: string) {
  check(
    rows.length === 1 &&
      rows[0].id === key &&
      rows[0].value.version === 1 &&
      rows[0].value.company === company &&
      Array.isArray(rows[0].value.rounds) &&
      Number.isSafeInteger(rows[0].value.rev),
    '인사평가 백업 버전·회사 불일치',
  )
  const st = rows[0].value
  validateCatalog(st.catalog)
  check(
    Array.isArray(st.log) && new Set(st.rounds.map((r) => r.id)).size === st.rounds.length,
    '인사평가 이력·회차 중복 오류',
  )
  const transferred = new Set<string>()
  for (const r of st.rounds) {
    check(
      r.id &&
        Number.isInteger(r.phase) &&
        r.phase >= 0 &&
        r.phase <= 7 &&
        Array.isArray(r.scenarios) &&
        new Set(r.subjects.map((s) => s.person.id)).size === r.subjects.length,
      '평가회차 단계·대상 오류',
    )
    validatePolicy(r)
    if (r.phase >= 4)
      for (const s of active(r)) {
        const computed = calculate(r, s)
        check(
          s.original &&
            computed.total === s.original.total &&
            computed.grade === s.original.grade &&
            computed.performance === s.original.performance &&
            computed.competency === s.original.competency,
          '평가 원점수 불일치',
        )
      }
    for (const plan of r.scenarios) {
      if (plan.state === '모의') continue
      check(
        r.phase >= 6 &&
          plan.approver &&
          plan.approver !== plan.by &&
          plan.offers.length &&
          plan.cost === sum(plan.offers.map((o) => o.cost)) &&
          plan.cost <= plan.rule.budget,
        '승인 보상 합계·승인자 오류',
      )
      for (const o of plan.offers) {
        const s = subject(r, o.id)
        check(
          !s.excluded &&
            o.old === s.person.salary &&
            finalScore(s)?.grade === o.grade &&
            o.salary === Math.round(o.old * (1 + o.rate / 100)) &&
            Number.isSafeInteger(o.bonus) &&
            o.bonus >= 0 &&
            o.cost === o.salary - o.old + o.bonus,
          '승인 보상액 불일치',
        )
        if (plan.state === '전달') {
          const key = o.id + '|' + plan.rule.date
          check(plan.run && !transferred.has(key), '전달된 보상 중복 또는 급여월 누락')
          transferred.add(key)
        }
      }
    }
  }
}
async function transact<T>(db: IDBDatabase, extra: string[], fn: (tx: IDBTransaction) => Promise<T>) {
  const tx = db.transaction([...sources, S.meta, S.auditLogs, ...extra], 'readwrite'),
    done = transactionDone(tx)
  try {
    const value = await fn(tx)
    await done
    return value
  } catch (e) {
    try {
      tx.abort()
    } catch {}
    await done.catch(() => {})
    throw e
  }
}
export class ReviewRepository {
  constructor(
    private db: IDBDatabase,
    private register: Register,
  ) {}
  async load() {
    return transact(this.db, [], async (tx) => {
      const saved = await read(tx)
      const src = await source(tx, saved)
      const state = saved ?? initialState(src)
      check(state.company === src.company, '회사 정보 불일치')
      let upgraded = false
      if (saved) {
        for (const r of state.rounds) {
          if (
            r.sample &&
            r.windows.length === 8 &&
            r.windows.every((w) => w.from === r.start && w.to === r.end)
          ) {
            r.windows = buildStageWindows(r.start, r.end)
            if (r.purpose === '승진 및 보상 심사') {
              r.purpose = '승진 및 보상 심사 (정규직 1년 이상 표본 18명)'
            }
            if (r.end === '2026-06-30' && r.reward.date === '2027-01-01') {
              r.reward.date = '2026-07-01'
              for (const sc of r.scenarios) {
                if (sc.state === '모의' && sc.rule.date === '2027-01-01') {
                  sc.rule.date = '2026-07-01'
                }
              }
            }
            upgraded = true
          }
        }
      }
      if (!saved) {
        write(tx, state, { id: 'SYSTEM', role: '인사담당자' }, '직무사전 및 실습 회차 구성', '')
      } else if (upgraded) {
        tx.objectStore(S.meta).put({ id: key, value: state } satisfies RecordRow)
      }
      return { state, src }
    })
  }
  async save(rev: number, rid: string, a: Actor, cmd: Command) {
    return transact(this.db, [], async (tx) => {
      const state = (await read(tx, rev))!,
        src = await source(tx, state)
      check(state.company === src.company, '회사 정보 불일치')
      execute(state, src, rid, a, cmd)
      write(tx, state, a, cmd.kind, rid)
      return { state, src }
    })
  }
  async appoint(rev: number, rid: string, id: string, day: string, a: Actor) {
    check(a.role === '인사담당자', '발령 권한 확인')
    const { state } = await this.load()
    const r = state.rounds.find((v) => v.id === rid)!,
      candidate = r.candidates[id]
    check(
      candidate?.step === '승인' &&
        day > r.end &&
        Number.isFinite(Date.parse(day)) &&
        new Date(day).toISOString().slice(0, 10) === day,
      '승인 또는 발령일을 확인하세요.',
    )
    return this.register(
      {
        employmentId: id,
        effectiveDate: day,
        eventType: 'PROMOTION',
        value: candidate.next,
        reason: r.name + ' · ' + candidate.reason,
      },
      async (tx, event) => {
        const st = (await read(tx, rev))!,
          cycle = st.rounds.find((v) => v.id === rid)!,
          s = subject(cycle, id),
          p = cycle.candidates[id]
        const current = (await req(tx.objectStore(S.employments).get(id))) as Employment
        const assignment = (await req(
          tx.objectStore(S.assignments).get(s.person.assignmentId),
        )) as Assignment
        check(
          assignment &&
            assignment.employmentId === id &&
            !assignment.effectiveTo &&
            assignment.job === s.person.job &&
            assignment.grade === s.person.grade &&
            assignment.organizationId === s.person.org,
          '승인 이후 직무·직급·조직 변경',
        )
        check(
          st.company === current?.companyId &&
            current.status === 'ACTIVE' &&
            !(current.terminationDate && current.terminationDate < day) &&
            event.sourceAssignmentId === s.person.assignmentId &&
            event.before.grade === s.person.grade,
          '기준일 이후 소속·직급·재직 상태가 변경되었습니다.',
        )
        check(
          p.step === '승인' && !unresolved(s) && !eligibility(st, cycle, s, p.qualified).reasons.length,
          '승진 자격 재검토',
        )
        p.step = '발령'
        p.event = event.id
        p.date = day
        history(st, a, '발령 등록', cycle, s, event.id)
        write(tx, st, a, '승진 발령 등록', rid)
      },
    )
  }
  async deliver(rev: number, rid: string, id: string, a: Actor) {
    check(a.role === '인사담당자', '급여 전달 권한 확인')
    return transact(this.db, [S.payrollRuns, S.payrollEntries, S.payrollResults], async (tx) => {
      const st = (await read(tx, rev))!,
        r = st.rounds.find((v) => v.id === rid)!,
        plan = r.scenarios.find((p) => p.id === id)
      check(plan?.state === '확정' && plan.approver, '확정된 보상만 한 번 전달할 수 있습니다.')
      readyToApprove(r, plan)
      const period = plan.rule.date.slice(0, 7)
      const runs = (await req(tx.objectStore(S.payrollRuns).getAll())) as PayrollRun[]
      const run = runs.find((x) => x.period === period)
      check(
        run?.status === 'DRAFT' && run.companyId === st.company,
        '적용월 ' +
          period +
          '의 미계산 급여월을 먼저 생성하세요. 계산·확정·마감·지급 자료는 변경할 수 없습니다.',
      )
      const store = tx.objectStore(S.payrollEntries)
      const entries = (await req(store.index('byRunId').getAll(run.id))) as PayrollEntry[]
      const results = await req(tx.objectStore(S.payrollResults).index('byRunId').count(run.id))
      check(!results, '계산 결과가 존재하는 급여월입니다.')
      const src = await source(tx, st)
      const transferred = st.rounds.flatMap((x) => x.scenarios).filter((x) => x.state === '전달')
      for (const offer of plan.offers) {
        check(
          !transferred.some(
            (x) => x.rule.date >= plan.rule.date && x.offers.some((v) => v.id === offer.id),
          ),
          '동일 또는 이후 적용일의 보상이 이미 전달되었습니다.',
        )
        const salary = src.salaries.find(
          (x) =>
            x.employmentId === offer.id &&
            x.effectiveFrom <= plan.rule.date &&
            (!x.effectiveTo || x.effectiveTo >= plan.rule.date),
        )
        check(
          salary && salary.effectiveFrom < plan.rule.date && salary.annualSalary === offer.old,
          '적용월 연봉이 변경되었습니다. 보상 기준을 다시 확인하세요.',
        )
        const entry = entries.find((x) => x.employmentId === offer.id)
        const e = src.people.find((x) => x.id === offer.id)
        check(
          e?.companyId === st.company &&
            (!e.terminationDate || e.terminationDate >= plan.rule.date) &&
            entry?.status === 'DRAFT' &&
            (!entry.performanceAward ||
              transferred.some(
                (x) =>
                  x.id === entry.performanceAward?.scenario &&
                  x.rule.date < plan.rule.date &&
                  x.offers.some((v) => v.id === offer.id),
              )) &&
            entry.annualSalarySnapshot === offer.old &&
            entry.monthlyBasePay === Math.round(offer.old / 12),
          '대상자·원 연봉·개별 기본급·중복 보상 확인',
        )
        for (const later of runs.filter((x) => x.period > period)) {
          check(
            !(await req(store.index('byRunEmployment').count([later.id, offer.id]))),
            '이미 생성된 후속 급여월이 있습니다. 적용월을 검토하세요.',
          )
        }
        applyOffer(entry, offer.salary, id, offer.bonus)
        store.put(entry)
      }
      plan.state = '전달'
      plan.run = run.id
      history(st, a, '보상 급여 전달', r, undefined, run.period + ' · ' + id)
      write(tx, st, a, '보상 급여 전달 ' + period, rid)
    })
  }
}
function applyOffer(entry: PayrollEntry, salary: number, id: string, bonus: number) {
  const old = entry.monthlyBasePay,
    next = Math.round(salary / 12)
  entry.performanceAward = { scenario: id, previousSalary: entry.annualSalarySnapshot, bonus }
  entry.annualSalarySnapshot = salary
  entry.monthlyBasePay = next
  entry.bonus += bonus
  if (entry.deriveEmploymentBase && entry.employmentInsuranceBaseMonthly === old)
    entry.employmentInsuranceBaseMonthly = next
  entry.updatedAt = new Date().toISOString()
  entry.memo = [entry.memo, '평가 보상 ' + id.slice(0, 8)].filter(Boolean).join(' · ')
}
// A later contract takes precedence. Recreating a deleted draft restores the bonus once.
export async function applyDelivered(tx: IDBTransaction, entries: PayrollEntry[], period: string) {
  const st = await read(tx)
  if (!st) return
  const plans = st.rounds
    .flatMap((r) => r.scenarios)
    .filter((p) => p.state === '전달' && p.rule.date.slice(0, 7) <= period)
    .sort((a, b) => b.rule.date.localeCompare(a.rule.date))
  if (!plans.length) return
  const salaries = (await req(tx.objectStore(S.compensations).getAll())) as CompensationSnapshot[]
  for (const e of entries) {
    const plan = plans.find((p) => p.offers.some((x) => x.id === e.employmentId))
    const offer = plan?.offers.find((x) => x.id === e.employmentId)
    if (
      !plan ||
      !offer ||
      e.performanceAward ||
      salaries.some(
        (s) =>
          s.employmentId === e.employmentId &&
          s.effectiveFrom >= plan.rule.date &&
          s.effectiveFrom.slice(0, 7) <= period,
      )
    )
      continue
    applyOffer(e, offer.salary, plan.id, period === plan.rule.date.slice(0, 7) ? offer.bonus : 0)
  }
}
