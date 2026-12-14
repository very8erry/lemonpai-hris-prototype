import type {
  AnnualLeaveLedger,
  AttendanceDailyRecord,
  EmployeeView,
  LeaveCase,
  PayrollRun,
} from '../../domain/types'
import { leaveComparison } from '../attendance/leaveComparison'
import type { CalendarEvent } from '../operations/operations'
import { addDays, addMonths, annualPromotion, makeTask, stage, validDate } from '../operations/workSchedule'

export interface Policy {
  from: string
  reason: string
  evidence: string
  approved: boolean
  owner: string
  frequency: '사용 안 함' | '월별' | '분기별'
  target: number
  promotion: boolean
  lead: number
  settlementLead: number
  carry: string
  cap: number
  months: number
  wage: '통상임금' | '평균임금'
  unit: '시간' | '반일' | '일'
  order: '만료일순' | '발생일순'
  retirement: string
  at: string
}
export const proposal: Policy = {
  from: '',
  reason: '',
  evidence: '',
  approved: false,
  owner: '',
  frequency: '사용 안 함',
  target: 0,
  promotion: false,
  lead: 0,
  settlementLead: 0,
  carry: '',
  cap: 0,
  months: 0,
  wage: '통상임금',
  unit: '시간',
  order: '만료일순',
  retirement: '입사일 기준 부족분 추가 정산 및 기지급액 대조',
  at: '',
}
export type Kind =
  | '회계연도'
  | '월 개근'
  | '이월'
  | '추가 부여'
  | '퇴직 보전'
  | '보상휴가'
  | '추가휴무'
  | '특별휴가'
export const annual = (g: Pick<Grant, 'kind'>) => !['보상휴가', '추가휴무', '특별휴가'].includes(g.kind)
export interface Conversion {
  date: string
  signature: string
  hours: number
  converted: number
  rate: number
  code: string
  hourly: number
  agreement: string
}
export interface Close {
  status: '초안' | '검토' | '확정'
  carry: number
  waive: number
  pay: number
  hours: number
  amount: number
  hourly: number
  day: number
  at: string
  by: string
  basis: string
  obligation: string
  period: string
  payDate: string
  retiring: boolean
  paidAt?: string
  runId?: string
  reason: string
}
export interface Grant {
  id: string
  employee: string
  ledger?: string
  kind: Kind
  date: string
  expiry: string
  qty: number
  adjustment: number
  opening: number
  paid: boolean
  reason: string
  proof: string
  conversion?: Conversion
  parent?: string
  blocked?: string
  policy?: string
  uses: { date: string; id: string; qty: number; hours: number; before?: AttendanceDailyRecord }[]
  close?: Close
  history: { at: string; by: string; action: string }[]
}
export interface Payment {
  grant: string
  code: string
  amount: number
  hours: number
  hourly: number
  retiring: boolean
  conversion?: Conversion
  source: string
}
export interface Notice {
  first: string
  receipt: string
  reply: string
  planned: string
  days: number
  second: string
  designated: string
  delivered: string
  proof: string
  owner: string
  reason: string
  balance?: number
}
export const blankNotice: Notice = {
  first: '',
  receipt: '',
  reply: '',
  planned: '',
  days: 0,
  second: '',
  designated: '',
  delivered: '',
  proof: '',
  owner: '',
  reason: '',
}
export interface Office {
  rev: number
  policies: Policy[]
  grants: Grant[]
  revoked?: Grant[]
  reviews: Record<string, { at: string; owner: string; signature: string }>
}
export const empty = (): Office => ({ rev: 0, policies: [], grants: [], reviews: {} })
export function active(o: Office, date: string) {
  return o.policies
    .filter((p) => p.approved && p.from <= date)
    .sort((a, b) => b.from.localeCompare(a.from))[0]
}
export function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw Error(message)
}
export const round = (n: number) => Math.round(n * 1e9) / 1e9
export const used = (g: Grant) => round(g.opening + g.uses.reduce((n, u) => n + u.qty, 0))
export const balance = (g: Grant) => round(g.qty + g.adjustment - used(g))
export const available = (g: Grant) => (g.close?.status === '확정' ? 0 : balance(g))
export function reviewKey(l: AnnualLeaveLedger, o: Office, events: CalendarEvent[]) {
  const gs = o.grants.filter((g) => g.ledger === l.id)
  return JSON.stringify([
    l,
    gs,
    events
      .filter((e) => e.work?.grantId && gs.some((g) => g.id === e.work!.grantId))
      .map((e) => [e.id, e.work?.revision, e.work?.status])
      .sort(),
    o.policies.map((p) => p.at),
  ])
}
export function plan(l: AnnualLeaveLedger, o: Office, date: string, hire: string) {
  if (date < l.year + '-01-01') return { per: 0, total: 0, delta: null }
  if (date > l.year + '-12-31') date = l.year + '-12-31'
  const p = active(o, date),
    start = [l.year + '-01-01', hire, p?.from ?? ''].sort().pop()!
  const months = Math.max(
    0,
    (+date.slice(0, 4) - +start.slice(0, 4)) * 12 + +date.slice(5, 7) - +start.slice(5, 7) + 1,
  )
  const per = !p || p.frequency === '사용 안 함' ? 0 : p.target / (p.frequency === '분기별' ? 3 : 1)
  const total = Math.min(Math.max(0, l.grantedDays + l.carriedDays + l.adjustedDays), per * months)
  const gs = o.grants.filter((g) => g.ledger === l.id),
    actual = gs
      .flatMap((g) => g.uses)
      .filter((u) => u.date <= date)
      .reduce((s, u) => s + u.qty, 0)
  const verified =
    gs.length > 0 &&
    !gs.some((g) => g.opening) &&
    Math.abs(gs.reduce((n, g) => n + used(g), 0) - l.usedDays) < 1e-7
  return {
    per: months === 0 ? 0 : round(Math.max(0, Math.min(per, total - per * (months - 1)))),
    total: round(total),
    delta: verified ? round(actual - total) : null,
  }
}
// Candidates only. Attendance qualification, exceptions and existing allocations require a decision.
export function suggestions(hire: string, year: number, through: string, end?: string | null) {
  const dates: { kind: Kind; date: string; expiry: string; qty: number }[] = []
  const january = year + '-01-01'
  if (hire < january) {
    const prior = +hire.slice(0, 4) === year - 1
    const qty = prior
      ? (15 * (Date.parse(january) - Date.parse(hire))) /
        (Date.parse(january) - Date.parse(year - 1 + '-01-01'))
      : Math.min(25, 15 + Math.floor(Math.max(0, year - Number(hire.slice(0, 4)) - 2) / 2))
    dates.push({ kind: '회계연도', date: january, expiry: year + '-12-31', qty: round(qty) })
  }
  for (let m = 1; m <= 11; m++) {
    const date = addMonths(hire, m)
    if (date.startsWith(year + '-'))
      dates.push({ kind: '월 개근', date, expiry: addDays(addMonths(hire, 12), -1), qty: 1 })
  }
  return dates.filter((d) => d.date <= through && (!end || d.date <= end))
}
export function terminationReview(
  employee: string,
  hire: string,
  last: string,
  o: Office,
  ledgers: AnnualLeaveLedger[],
) {
  const records = ledgers.filter((l) => l.employmentId === employee && l.year <= +last.slice(0, 4))
  const grants = o.grants.filter((g) => g.employee === employee && g.date <= last)
  const compare = leaveComparison(hire, last, last)
  const total = records.reduce((s, l) => s + l.grantedDays + l.adjustedDays, 0)
  const unlinked = records.some(
    (l) =>
      Math.abs(
        l.remainingDays - grants.filter((g) => g.ledger === l.id).reduce((n, g) => n + balance(g), 0),
      ) > 1e-7,
  )
  const outstanding = grants.filter((g) => available(g) > 0 || (g.close?.amount && !g.close.paidAt))
  const short = Math.max(0, round(compare.hire - total))
  const hours = (kind: Kind) =>
    round(
      outstanding.filter((g) => g.kind === kind).reduce((s, g) => s + (g.close?.hours ?? available(g)), 0),
    )
  const paid = grants.filter((g) => g.close?.paidAt).reduce((s, g) => s + g.close!.amount, 0)
  const usedDays = records.reduce((s, l) => s + l.usedDays, 0)
  const closed = grants.filter((g) => annual(g) && g.close?.status === '확정')
  const carry = closed.reduce((s, g) => s + g.close!.carry, 0),
    waive = closed.reduce((s, g) => s + g.close!.waive, 0)
  const partial = unlinked || records.length !== +last.slice(0, 4) - +hire.slice(0, 4) + 1
  return {
    short,
    review: partial || short > 0 || !!outstanding.length,
    note: `퇴직 정산 기한 ${addDays(last, 14)} · 개근·출근율 가정 입사일 ${compare.hire}일, 회계연도 ${compare.fiscal}일, 원장 부여·조정 ${round(total)}일 / 사용 ${round(usedDays)}일 / 이월 ${round(carry)}일 / 소멸 ${round(waive)}일. ${partial ? '원장 기간·배분 불완전 · ' : ''}부족 검토 ${short}일. 미정산 ${outstanding.length}건 (보상 ${hours('보상휴가')}시간, 추가 ${hours('추가휴무')}시간, 특별 ${hours('특별휴가')}시간). 연결된 기지급 ${paid.toLocaleString()}원.${hours('보상휴가') || grants.some((g) => !annual(g) && g.close?.amount) ? ' 휴무 정산금의 귀속·평균임금 및 부담금 산입 검토.' : ''}`,
  }
}
export function promptKind(g: Grant, o: Office, events: CalendarEvent[]) {
  if (g.kind !== '월 개근') return '일반'
  const earlier = events.some(
    (e) =>
      e.work?.notice?.first &&
      e.work.notice.first < g.date &&
      e.work.annual?.expiryDate === g.expiry &&
      o.grants.some((x) => x.id === e.work?.grantId && x.employee === g.employee && x.kind === '월 개근'),
  )
  return earlier ? '추가 발생' : '1년 미만'
}
export function taskFor(g: Grant, o: Office, events: CalendarEvent[], end = g.expiry) {
  const p = o.policies.find((x) => x.at === g.policy) ?? active(o, g.date),
    tasks: CalendarEvent[] = []
  const key = g.employee
  if (annual(g) && ['회계연도', '월 개근'].includes(g.kind) && p?.promotion && end === g.expiry) {
    const kind = promptKind(g, o, events)
    const ev = annualPromotion(
      makeTask('ANNUAL-PROMOTION-' + g.id, g.expiry, '연차촉진 · ' + g.date, '연차', [], key),
      g.expiry,
      kind,
      g.ledger!,
    )
    ev.work!.grantId = g.id
    ev.work!.alert = { enabled: true, lead: p.lead }
    tasks.push(ev)
  }
  const due = addDays(end, 1)
  const ev = makeTask(
    'TIME-CLOSE',
    due,
    (annual(g) ? '연차' : '휴무') + ' 정산 · ' + g.date,
    '연차·휴무',
    [
      stage('사용·이월 및 지급의무 검토', due, due),
      stage('원장 마감 확정', due, due, '승인'),
      stage('급여 반영·지급', due, g.close?.payDate || due, '지급'),
    ],
    key,
  )
  ev.id += '-' + g.id
  ev.work!.grantId = g.id
  ev.work!.alert = { enabled: true, lead: p?.settlementLead ?? 0 }
  tasks.push(ev)
  return tasks
}
export function classify(
  g: Grant,
  ev: CalendarEvent | undefined,
  employee: Pick<EmployeeView, 'terminationDate' | 'hireDate'>,
  leaves: LeaveCase[],
  now: string,
  n = ev?.work?.notice ?? blankNotice,
) {
  const steps = ev?.work?.stages,
    first = steps?.[0],
    last = steps?.[2],
    deadline = n.receipt ? addDays(n.receipt, 10) : ''
  const unresolved = Math.max(0, round(Math.min(n.balance ?? balance(g), balance(g)) - n.days))
  let label = '예정',
    reason = '촉구기간 전'
  if (
    g.close?.status === '확정' ||
    !balance(g) ||
    (employee.terminationDate && employee.terminationDate <= now)
  ) {
    label = '비대상'
    reason = '마감·잔여 없음 또는 퇴직'
  } else if (
    g.blocked ||
    leaves.some(
      (l) => l.employmentId === g.employee && l.startDate <= now && (!l.endDate || l.endDate >= now),
    )
  ) {
    label = '검토 필요'
    reason = g.blocked || '휴직·사용 가능 여부'
  } else if (['추가 부여', '이월', '퇴직 보전'].includes(g.kind)) {
    label = '비대상'
    reason = '일반 법정 촉진과 구별 · 별도 부여 근거 확인'
  } else if (
    !first ||
    !last ||
    ev?.work?.deletedAt ||
    ev?.work?.applicability === '적용 제외' ||
    ev?.work?.status === '취소'
  ) {
    label = '검토 필요'
    reason = '해당 제도·시행 근거 또는 기존 일정 확인'
  } else if (now > g.expiry) {
    label = '정산 검토'
    reason = '사용기간 종료'
  } else if (now < g.date) {
    reason = '발생 전'
  } else if (!n.first) {
    if (now > first.endDate) {
      label = '검토 필요'
      reason = '1차 기한 경과'
    } else if (now >= first.startDate) {
      label = '1차 대상'
      reason = '미촉구'
    }
  } else if (!n.receipt) {
    label = '미수령'
    reason = '실제 수령일 필요'
  } else if (n.second) {
    label = n.delivered ? '2차 수령' : '2차 통보'
    reason = n.delivered ? '지정일 사용 확인' : '도달 증빙 필요'
  } else if (!unresolved) {
    label = '회신 완료'
    reason = '사용계획 확인'
  } else {
    label =
      now > deadline && now <= last.endDate
        ? '2차 대상'
        : now > last.endDate
          ? '검토 필요'
          : n.reply
            ? '일부 회신'
            : '미회신'
    reason =
      (n.reply ? '일부 미회신 ' : '미회신 ') + unresolved + '일' + (now > last.endDate ? ' · 기한 경과' : '')
  }
  return { label, reason, deadline, unresolved, first, last }
}
export function validateNotice(g: Grant, event: CalendarEvent, n: Notice, today: string) {
  const [a, , b] = event.work!.stages
  check(n.owner.trim() && n.proof.trim() && n.reason.trim(), '담당자·서면 증빙 번호·처리 사유 필요')
  check(
    [n.first, n.receipt, n.reply, n.second, n.delivered].every((d) => !d || (validDate(d) && d <= today)),
    '실제 처리일을 확인하세요.',
  )
  check(n.first >= g.date && n.first >= a.startDate && n.first <= a.endDate, '1차 서면 촉구 기간 오류')
  check(!n.receipt || (n.receipt >= n.first && n.receipt <= a.endDate), '1차 수령일 또는 도달기한 오류')
  check(n.days >= 0 && n.days <= (n.balance ?? balance(g)), '회신 일수 오류')
  check(
    (!n.reply && !n.days && !n.planned) ||
      (n.receipt &&
        n.reply >= n.receipt &&
        n.days > 0 &&
        validDate(n.planned) &&
        n.planned >= n.reply &&
        n.planned <= g.expiry),
    '회신·사용예정일 확인',
  )
  if (n.second)
    check(
      n.receipt &&
        n.second > addDays(n.receipt, 10) &&
        n.second <= b.endDate &&
        n.days < Math.min(n.balance ?? balance(g), balance(g)) &&
        validDate(n.designated) &&
        n.designated > n.second &&
        n.designated <= g.expiry,
      '2차 기한·미회신 잔여·지정일 확인',
    )
  check(!n.designated || n.second, '2차 통보일 확인')
  check(!n.second || !n.reply || n.reply <= n.second, '2차 통보 이후 회신은 별도 검토 필요')
  check(
    !n.delivered ||
      (n.second && n.delivered >= n.second && n.delivered <= b.endDate && n.delivered < n.designated),
    '2차 수령일 오류',
  )
}
export function nextRun(runs: PayrollRun[], end: string, retiring: boolean) {
  const run = runs.filter((r) => r.payDate > end).sort((a, b) => a.payDate.localeCompare(b.payDate))[0]
  check(
    run && new Date(run.payDate).getTime() <= new Date(addMonths(end, 1)).getTime() + 86400000,
    '첫 정기 지급월을 생성하고 지급일을 확인하세요.',
  )
  check(!retiring || run.payDate <= addDays(end, 14), '퇴직 후 14일 기한 확인 · 별도 정산 필요')
  return run
}
export function units(qty: number, hours: number | undefined, mode: string) {
  if (mode === '시간') return round(qty) + '시간'
  if (!hours || hours <= 0) return round(qty) + '시간 · 환산 검토'
  return mode === '일수'
    ? +(qty / hours).toFixed(4) + '일'
    : Math.floor(qty / hours) + '일 ' + round(qty % hours) + '시간'
}
