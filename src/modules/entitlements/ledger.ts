import type {
  AnnualLeaveLedger,
  AttendanceDailyRecord,
  AttendanceSetting,
  Company,
  EmployeeView,
  PayrollEntry,
  PayrollRun,
  WorkSchedule,
} from '../../domain/types'
import type { CalendarEvent } from '../operations/operations'
import { dayPolicy } from '../operations/operations'
import { contractHours, resolveContract, weekDays } from '../attendance/workContract'
import { calculateAttendanceDay } from '../attendance/timeRules'
import { active, annual, available, check, round, type Grant, type Office, type Payment } from './model'
export function hoursAt(settings: AttendanceSetting[], schedules: WorkSchedule[], id: string, date: string) {
  const s = settings.find((s) => s.employmentId === id)
  const contract = resolveContract(
    s,
    schedules.find((c) => c.id === s?.workScheduleId),
    date,
  )
  return contract ? { ...contract, ...contractHours(contract) } : undefined
}
export function workKey(d: AttendanceDailyRecord) {
  return JSON.stringify([
    d.employmentId,
    d.workDate,
    d.startTime,
    d.endTime,
    d.breakMinutes,
    d.workedHours,
    d.overtimeHours,
    d.nightHours,
    d.holidayHours,
    d.holidayOvertimeHours,
    d.dayKind,
  ])
}
export const isAnnualDay = (d?: AttendanceDailyRecord) =>
  d?.activity === 'ANNUAL_LEAVE' || d?.nonWorkKind === 'ANNUAL_LEAVE'
export function postUsage(
  o: Office,
  days: AttendanceDailyRecord[],
  old: AttendanceDailyRecord[],
  ledgers: AnnualLeaveLedger[],
  settings: AttendanceSetting[],
  schedules: WorkSchedule[],
  events: CalendarEvent[],
  employees: Map<string, EmployeeView>,
  now: string,
) {
  const changed = new Set<AnnualLeaveLedger>()
  for (const r of days) {
    const prev = old.find((d) => d.id === r.id),
      date = r.workDate,
      gs = o.grants.filter((g) => g.employee === r.employmentId)
    for (const g of gs)
      if (g.conversion?.date === date)
        check(
          g.conversion.signature === workKey(r),
          '보상휴가로 전환된 근로 원본입니다. 먼저 전환을 정정하세요.',
        )
    if (r.timeOffId)
      check(
        !isAnnualDay(r) && (r.activity === 'OFF' || r.nonWorkKind === 'OFF'),
        '휴무 연결을 해제하고 중복 사용을 확인하세요.',
      )
    const debits = gs.filter((g) => g.uses.some((u) => u.id === r.id))
    if (!debits.length && !r.timeOffId && !isAnnualDay(r)) {
      check(!isAnnualDay(prev) || !gs.some(annual), '기존 연차 사용 이력의 귀속을 먼저 확인하세요.')
      continue
    }
    if (!debits.length && !r.timeOffId && !gs.some(annual)) {
      check(!active(o, date), '발생분 배분 후 연차를 사용하세요.')
      continue
    }
    if (!debits.length && isAnnualDay(prev) && isAnnualDay(r)) {
      check(prev?.payTreatment === r.payTreatment, '기존 연차 유급 여부를 확인하세요.')
      check(prev?.leaveHours === r.leaveHours, '기존 연차 사용 이력의 귀속을 먼저 확인하세요.')
      continue
    }
    function update(g: Grant, delta: number) {
      check(g.close?.status !== '확정', '마감 확정된 발생분입니다. 정정 절차가 필요합니다.')
      if (annual(g)) {
        const l = ledgers.find((l) => l.id === g.ledger)
        check(l && !l.confirmedAt && l.employmentId === g.employee, '확정 또는 누락된 연차 원장')
        l.usedDays = round(l.usedDays + delta)
        l.remainingDays = round(l.remainingDays - delta)
        check(l.usedDays >= 0 && l.remainingDays >= 0, '기존 원장 잔액과 사용 이력을 대조하세요.')
        l.updatedAt = now
        l.updatedBy = 'HR_ADMIN'
        changed.add(l)
      }
      delete g.close
      g.history.push({ at: now, by: 'HR_ADMIN', action: date + ' 사용 증감 ' + delta })
    }
    const before = debits[0]?.uses.find((u) => u.id === r.id)?.before ?? prev
    for (const g of debits) {
      const usage = g.uses.find((u) => u.id === r.id)!
      if (
        g.paid === (r.payTreatment !== `UNPAID`) &&
        debits.length === 1 &&
        usage.hours === (isAnnualDay(r) ? r.leaveHours : r.paidCreditHours) &&
        ((isAnnualDay(r) && annual(g)) || (r.timeOffId === g.id && g.paid))
      )
        continue
      update(g, -usage.qty)
      g.uses = g.uses.filter((u) => u.id !== r.id)
    }
    if (debits.some((g) => g.uses.some((u) => u.id === r.id))) continue
    if (!r.timeOffId && !isAnnualDay(r)) continue
    const c = hoursAt(settings, schedules, r.employmentId, date),
      p = active(o, date)
    const holiday = dayPolicy(date, events, employees.get(r.employmentId))
    check(
      c &&
        c.dailyHours > 0 &&
        c.workDays.includes(weekDays[new Date(date).getUTCDay()]) &&
        !c.contractHolidayWeekDays?.includes(weekDays[new Date(date).getUTCDay()]) &&
        !holiday.statutory &&
        !holiday.companyOff &&
        !r.holiday,
      '계약·근무일·휴일 확인 필요',
    )
    const hours = isAnnualDay(r)
      ? r.leaveHours
      : r.nonWorkKind === 'OFF'
        ? calculateAttendanceDay({ ...r, nonWorkKind: 'ANNUAL_LEAVE' }).leaveHours
        : c.dailyHours
    check(hours && hours > 0 && hours <= c.dailyHours, '사용시간이 소정근로시간을 벗어납니다.')
    if (r.timeOffId)
      check(
        Math.abs((r.paidCreditHours ?? 0) - (r.payTreatment === 'UNPAID' ? 0 : hours)) < 1e-7,
        '유급 인정시간과 휴무시간을 대조하세요.',
      )
    if (isAnnualDay(r))
      check(
        r.payTreatment !== 'UNPAID' &&
          (!p ||
            p.unit === '시간' ||
            (p.unit === '반일' && hours * 2 === c.dailyHours) ||
            hours === c.dailyHours),
        '유급 연차 사용 단위를 확인하세요.',
      )
    let need = round(isAnnualDay(r) ? hours / c.dailyHours : hours)
    const candidates = gs
      .filter(
        (g) =>
          (r.timeOffId ? g.id === r.timeOffId && !annual(g) : annual(g)) &&
          g.date <= date &&
          g.expiry >= date &&
          !g.blocked &&
          available(g) > 0,
      )
      .sort(
        (a, b) =>
          (p?.order === '발생일순' ? a.date.localeCompare(b.date) : a.expiry.localeCompare(b.expiry)) ||
          a.date.localeCompare(b.date) ||
          a.id.localeCompare(b.id),
      )
    for (const g of candidates) {
      if (!need) break
      check(g.paid === (r.payTreatment !== 'UNPAID'), '원장 유·무급 기준 불일치')
      const qty = Math.min(available(g), need)
      update(g, qty)
      g.uses.push({ date, id: r.id, qty, hours: annual(g) ? round(qty * c.dailyHours) : qty, before })
      need = round(need - qty)
    }
    check(need === 0, '사용 가능 발생분·잔여 또는 기한을 확인하세요.')
  }
  return [...changed]
}
export function payments(company: Company, run: PayrollRun, employee: string): Payment[] {
  const out: Payment[] = []
  for (const g of company.timeOffice?.grants ?? []) {
    if (g.employee !== employee) continue
    const c = g.close,
      v = g.conversion
    if (c?.status === '확정' && c.period === run.period && c.amount) {
      check(
        c.payDate === run.payDate && (!c.runId || c.runId === run.id),
        '지급일 또는 기지급 이력을 확인하고 정산을 정정하세요.',
      )
      out.push({
        grant: g.id,
        code: annual(g) ? 'P134' : v ? 'P142' : 'P143',
        amount: c.amount,
        hours: c.hours,
        hourly: c.hourly,
        retiring: c.retiring,
        source: c.at,
      })
    }
    if (v && v.date.startsWith(run.period))
      out.push({
        grant: g.id,
        code: v.code,
        amount: -Math.round(v.converted * v.hourly),
        hours: v.converted,
        hourly: v.hourly,
        retiring: false,
        conversion: v,
        source: v.date,
      })
    if (!g.paid) {
      const hours = g.uses.filter((u) => u.date.startsWith(run.period)).reduce((n, u) => n + u.hours, 0)
      if (hours)
        out.push({ grant: g.id, code: 'P140', hours, hourly: 0, amount: 0, retiring: false, source: g.date })
    }
  }
  return out
}
export function withPayments(e: PayrollEntry, links: Payment[]) {
  const itemAmounts = { ...e.itemAmounts }
  for (const code of ['P134', 'P142', 'P143']) {
    const n = links.filter((p) => p.code === code).reduce((s, p) => s + p.amount, 0)
    if (n) {
      check(!itemAmounts[code], code + ' 수기 금액과 정산 중복')
      itemAmounts[code] = n
    }
  }
  if (links.some((p) => p.code === 'P140'))
    check(!e.unpaidDeduction && !itemAmounts.P140, '무급 휴무와 수기 차감 중복')
  if (links.some((p) => p.conversion)) check(e.calculationInputs, '보상휴가는 근태 연동 계산이 필요합니다.')
  return { ...e, itemAmounts, timeLinks: links }
}
export function guardPayments(company: Company, run: PayrollRun, entries: PayrollEntry[]) {
  for (const g of company.timeOffice?.grants ?? []) {
    const links = payments(company, run, g.employee)
    if (!links.length) continue
    const entry = entries.find((e) => e.runId === run.id && e.employmentId === g.employee)
    check(
      entry && JSON.stringify(entry.timeLinks) === JSON.stringify(links),
      '연차·휴무 지급 대상 또는 계산 근거가 바뀌었습니다. 급여를 다시 계산하세요.',
    )
  }
  for (const e of entries)
    if (e.runId === run.id && e.timeLinks?.length)
      check(
        JSON.stringify(payments(company, run, e.employmentId)) === JSON.stringify(e.timeLinks),
        '원장 정정 후 재계산이 필요합니다.',
      )
}
