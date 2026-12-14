import type {
  Assignment,
  AnnualLeaveLedger,
  AttendanceDailyRecord,
  AttendanceSetting,
  Company,
  Employment,
  LeaveCase,
  PayrollEntry,
  PayrollResult,
  PayrollRun,
  WorkSchedule,
} from '../../domain/types'
import {
  active,
  annual,
  balance,
  available,
  check,
  empty,
  nextRun,
  reviewKey,
  round,
  taskFor,
  validateNotice,
  classify,
  type Policy,
  type Grant,
  type Kind,
  type Notice,
  type Close,
} from '../../modules/entitlements/model'
import { hoursAt, workKey } from '../../modules/entitlements/ledger'
import { dayPolicy, type CalendarEvent } from '../../modules/operations/operations'
import {
  payrollTask,
  defaultWorkSettings,
  validDate,
  addDays,
  addMonths,
  updateReceipt,
} from '../../modules/operations/workSchedule'
import { seoulDate } from '../../modules/payroll/companyInfo'
import { weekDays } from '../../modules/attendance/workContract'
import { workMultipliers } from '../../modules/payroll/itemCalculation'
import { STORES } from './config'
import { requestToPromise, transactionDone } from './idbUtils'

export interface GrantInput {
  id?: string
  employee: string
  kind: Kind
  date: string
  expiry: string
  qty: number
  adjustment: number
  opening: number
  paid: boolean
  reason: string
  proof: string
  blocked?: string
  existing?: boolean
  code?: string
  agreement?: string
}
export type Change =
  | { type: 'policy'; policy: Policy }
  | { type: 'review'; ledger: string }
  | { type: 'revoke'; id: string }
  | { type: 'grant'; rows: GrantInput[] }
  | {
      type: 'swap'
      employee: string
      original: string
      replacement: string
      notified: string
      agreement: string
      proof: string
    }
  | { type: 'notice'; rows: { id: string; notice: Notice; revision: number }[] }
  | {
      type: 'close'
      id: string
      step: Close['status'] | '정정'
      carry: number
      waive: number
      average: number
      proof: string
      verified: boolean
    }
export interface Command {
  rev: number
  owner: string
  reason: string
  change: Change
}
const locked = (r?: PayrollRun) => !!r && ['CONFIRMED', 'CLOSED', 'PAID'].includes(r.status)
export async function saveOffice(db: IDBDatabase, cmd: Command) {
  const tx = db.transaction(
    [
      STORES.company,
      STORES.assignments,
      STORES.annualLeaveLedgers,
      STORES.calendarEvents,
      STORES.attendanceDailyRecords,
      STORES.attendanceSettings,
      STORES.workSchedules,
      STORES.employments,
      STORES.leaveCases,
      STORES.payrollRuns,
      STORES.payrollEntries,
      STORES.payrollResults,
      STORES.auditLogs,
    ],
    'readwrite',
  )
  const done = transactionDone(tx)
  try {
    const all = <T>(s: string) => requestToPromise<T[]>(tx.objectStore(s).getAll()),
      put = (s: string, r: unknown) => tx.objectStore(s).put(r)
    const company = (await all<Company>(STORES.company))[0],
      o = company.timeOffice ?? empty(),
      before = structuredClone(o)
    const { change: c, reason, owner: by } = cmd,
      today = seoulDate(),
      at = new Date().toISOString()
    check(o.rev === cmd.rev, '다른 창에서 원장이 변경되었습니다. 새로고침 후 다시 확인하세요.')
    check(by.trim() && reason.trim(), '담당자와 사유를 입력하세요.')
    const ledgers = await all<AnnualLeaveLedger>(STORES.annualLeaveLedgers),
      events = await all<CalendarEvent>(STORES.calendarEvents)
    const staff = await all<Employment>(STORES.employments),
      runs = await all<PayrollRun>(STORES.payrollRuns)
    const settings = await all<AttendanceSetting>(STORES.attendanceSettings),
      schedules = await all<WorkSchedule>(STORES.workSchedules)
    const entryFor = async (run: PayrollRun, id: string) =>
      (await all<PayrollEntry>(STORES.payrollEntries)).find(
        (e) => e.runId === run.id && e.employmentId === id,
      )
    const wage = async (run: PayrollRun, id: string, monthly: number) => {
      const e = await entryFor(run, id),
        r = (await all<PayrollResult>(STORES.payrollResults)).find(
          (r) => r.runId === run.id && r.employmentId === id,
        )
      check(
        e &&
          r &&
          run.calculatedAt &&
          !r.errors.length &&
          run.itemSnapshot &&
          !run.attendanceStale &&
          monthly > 0,
        '기준월의 계약·검증된 임금 계산 결과가 필요합니다.',
      )
      const amount =
        e.monthlyBasePay +
        run.itemSnapshot
          .filter((i) => i.ordinaryWage && !['P101', 'P120', 'P121', 'P122', 'P123'].includes(i.code))
          .reduce((s, i) => s + (r.appliedItemAmounts?.[i.code] ?? 0), 0)
      check(amount > 0, '통상임금 구성 확인')
      return amount / monthly
    }
    function log(g: Grant, action: string) {
      g.history.push({ by, at, action: action + ' · ' + reason })
    }
    function saveEvent(e: CalendarEvent) {
      if (e.work) {
        e.work.revision++
        e.work.history.push({ at, reason: by + ' · ' + reason })
        e.work.approval = { approvedAt: at, approvedBy: by, proposalId: 'OFFICE-' + o.rev }
      }
      e.updatedAt = at
      put(STORES.calendarEvents, e)
    }
    function schedule(g: Grant) {
      const last = staff.find((s) => s.id === g.employee)?.terminationDate
      for (const task of taskFor(g, o, events, last && last < g.expiry ? last : g.expiry)) {
        const w = task.work!
        const prior = events.find((e) => e.work?.grantId === g.id && !!e.work.annual === !!w.annual)
        if (prior) {
          if (
            prior.work?.annual &&
            prior.work.annual.kind !== w.annual?.kind &&
            !prior.work.notice &&
            prior.work.status === '예정'
          ) {
            prior.work.stages = w.stages
            prior.work.annual = w.annual
            prior.startDate = task.startDate
            prior.endDate = task.endDate
            saveEvent(prior)
          }
          continue
        }
        if (
          w.annual &&
          events.some(
            (e) =>
              e.work?.annual?.ledgerId === g.ledger &&
              !e.work?.grantId &&
              e.work?.annual?.expiryDate === g.expiry,
          )
        )
          continue
        task.appliesTo = 'EMPLOYEE'
        task.employmentIds = [g.employee]
        w.target = g.employee
        task.title += ' · ' + (staff.find((e) => e.id === g.employee)?.employeeNumber ?? '')
        events.push(task)
        saveEvent(task)
      }
    }
    function postGrant(g: Grant, existing = false) {
      if (annual(g)) {
        const year = +g.date.slice(0, 4)
        let l = ledgers.find((x) => x.employmentId === g.employee && x.year === year)
        check(!l?.confirmedAt, '기존 확정 원장은 정정 검토가 필요합니다.')
        if (!l) {
          check(!existing, '배분할 원장이 없습니다.')
          l = {
            id: 'AL-' + crypto.randomUUID(),
            employmentId: g.employee,
            year,
            grantedDays: 0,
            adjustedDays: 0,
            usedDays: 0,
            carriedDays: 0,
            remainingDays: 0,
            ruleVersion: 'FISCAL-1',
          }
          ledgers.push(l)
        }
        g.ledger = l.id
        const key = g.kind === '이월' ? 'carriedDays' : 'grantedDays'
        if (existing) {
          const linked = o.grants.filter((x) => x.ledger === l!.id)
          check(
            g.qty +
              linked
                .filter((x) => (x.kind === '이월') === (g.kind === '이월'))
                .reduce((n, x) => n + x.qty, 0) <=
              l[key] &&
              g.opening + linked.reduce((n, x) => n + x.opening + x.uses.reduce((s, u) => s + u.qty, 0), 0) <=
                l.usedDays &&
              g.adjustment + linked.reduce((n, x) => n + x.adjustment, 0) <= Math.max(0, l.adjustedDays) &&
              balance(g) + linked.reduce((n, x) => n + balance(x), 0) <= l.remainingDays + 1e-7,
            '배분액이 기존 원장 잔액·부여·사용을 초과합니다.',
          )
        } else {
          check(!g.opening, '신규 부여에 기사용을 중복 입력할 수 없습니다.')
          l[key] += g.qty
          l.adjustedDays += g.adjustment
          l.remainingDays += balance(g)
          l.updatedAt = at
          l.updatedBy = by
          put(STORES.annualLeaveLedgers, l)
        }
      }
      log(g, existing ? '기존 원장 배분' : '부여')
      o.grants.push(g)
      schedule(g)
    }
    if (c.type === 'policy') {
      const p = c.policy
      check(
        validDate(p.from) &&
          [p.lead, p.settlementLead, p.months].every((x) => Number.isInteger(x) && x >= 0 && x <= 365) &&
          [p.target, p.cap].every((x) => Number.isFinite(x) && x >= 0) &&
          (!p.cap || (p.carry.trim() && p.months)),
        '적용일·권장·알림·이월 조건 확인',
      )
      if (p.approved)
        check(
          p.evidence.trim() &&
            !o.policies.some((x) => x.approved && x.from >= p.from) &&
            !o.grants.some((g) => g.date >= p.from),
          '시행 근거·적용일 확인. 기존 부여에 소급 적용할 수 없습니다.',
        )
      o.policies.push({ ...p, owner: by, reason, at })
    } else if (c.type === 'review') {
      const l = ledgers.find((r) => r.id === c.ledger)
      check(l, '원장 없음')
      o.reviews[l.id] = { at, owner: by, signature: reviewKey(l, o, events) }
    } else if (c.type === 'swap') {
      const { employee: id, original: d, replacement: h, notified, agreement, proof } = c
      const emp = staff.find((e) => e.id === id)
      check(
        emp &&
          [d, h, notified, agreement].every(validDate) &&
          agreement <= notified &&
          notified <= today &&
          addDays(notified, 2) <= d &&
          addDays(notified, 2) <= h &&
          d > today &&
          h > today &&
          proof.trim() &&
          !d.endsWith('05-01'),
        '사전 서면합의·통보 및 증빙 필요. 소급·근로자의 날 대체 불가',
      )
      const records = await all<AttendanceDailyRecord>(STORES.attendanceDailyRecords)
      for (const date of [d, h]) {
        const contract = hoursAt(settings, schedules, id, date),
          day = weekDays[new Date(date).getUTCDay()]
        check(
          contract?.workDays.includes(day) &&
            !contract.contractHolidayWeekDays?.includes(day) &&
            date >= emp.hireDate &&
            (!emp.terminationDate || date <= emp.terminationDate) &&
            !records.some((r) => r.employmentId === id && r.workDate === date) &&
            !company.attendanceClosed?.[date.slice(0, 7)] &&
            !runs.some((r) => r.period === date.slice(0, 7) && locked(r)),
          '근무표·기존 근태·마감 확인',
        )
        const matches = (await all<Assignment>(STORES.assignments)).filter(
          (a) =>
            a.employmentId === id && a.effectiveFrom <= date && (!a.effectiveTo || a.effectiveTo >= date),
        )
        check(matches.length === 1, '대체일의 조직 이력을 확인하세요.')
        const p = dayPolicy(date, events, { employmentId: id, organizationId: matches[0].organizationId })
        check(
          !p.companyOff &&
            p.statutory === (date === d) &&
            !events.some(
              (e) => e.swap && e.employmentIds?.includes(id) && [e.swap.original, e.startDate].includes(date),
            ),
          '원래 공휴일 및 대체할 근무일 확인',
        )
      }
      saveEvent({
        id: 'SWAP-' + crypto.randomUUID(),
        title: '대체휴일 · ' + d,
        scope: 'COMPANY',
        eventType: 'STATUTORY',
        appliesTo: 'EMPLOYEE',
        employmentIds: [id],
        affectsAttendance: true,
        affectsPayroll: true,
        startDate: h,
        endDate: h,
        note: reason,
        createdAt: at,
        updatedAt: at,
        source: by,
        swap: { original: d, notified, agreement, proof },
      })
    } else if (c.type === 'revoke') {
      const g = o.grants.find((g) => g.id === c.id)
      check(g?.conversion && !g.close && !g.uses.length, '사용·정산 전 보상휴가만 전환 취소할 수 있습니다.')
      const run = runs.find((r) => r.period === g.date.slice(0, 7))
      check(run && !locked(run), '확정·마감·지급 급여는 정정 절차를 먼저 진행하세요.')
      log(g, '전환 취소')
      ;(o.revoked ??= []).push(g)
      o.grants = o.grants.filter((x) => x !== g)
      for (const e of events.filter((e) => e.work?.grantId === g.id)) {
        e.work!.status = '취소'
        e.work!.exclusionReason = reason
        saveEvent(e)
      }
      put(STORES.payrollRuns, { ...run, status: 'DRAFT', calculatedAt: null, validatedAt: null })
    } else if (c.type === 'grant') {
      check(c.rows.length, '대상 없음')
      for (const input of c.rows) {
        const { employee: id, date, kind, expiry, qty, adjustment, opening, proof } = input,
          p = active(o, date)
        const emp = staff.find((e) => e.id === id),
          old = input.id ? o.grants.find((x) => x.id === input.id) : undefined
        check(
          emp &&
            validDate(date) &&
            validDate(expiry) &&
            date >= emp.hireDate &&
            (!emp.terminationDate || date <= emp.terminationDate) &&
            expiry >= date &&
            proof?.trim() &&
            [qty, adjustment, opening].every(Number.isFinite) &&
            qty > 0 &&
            opening >= 0 &&
            qty + adjustment >= opening,
          '부여일·사용기한·수량·근거 확인',
        )
        check(
          [
            '회계연도',
            '월 개근',
            '이월',
            '추가 부여',
            '퇴직 보전',
            '보상휴가',
            '추가휴무',
            '특별휴가',
          ].includes(kind),
          '유형 오류',
        )
        check(
          !input.id ||
            (old &&
              old.employee === id &&
              old.kind === kind &&
              old.date === date &&
              old.expiry === expiry &&
              !old.close &&
              !old.parent &&
              (!old.uses.length || annual(old))),
          '발생·사용·이월·마감 이력을 확인하세요.',
        )
        check(
          !o.grants.some(
            (x) =>
              x.id !== old?.id &&
              x.employee === id &&
              x.kind === kind &&
              x.date === date &&
              (kind !== '보상휴가' || x.conversion?.code === input.code),
          ),
          '동일 발생분 중복',
        )
        const g: Grant = {
          id: old?.id ?? crypto.randomUUID(),
          employee: id,
          kind,
          date,
          expiry,
          qty,
          adjustment,
          opening,
          proof,
          reason,
          blocked: input.blocked,
          paid: input.paid,
          uses: [],
          history: old?.history ?? [],
          policy: p?.at,
        }
        if (old && annual(old)) {
          const l = ledgers.find((l) => l.id === old.ledger),
            delta = round(adjustment - old.adjustment)
          check(
            l &&
              !l.confirmedAt &&
              old.qty === qty &&
              old.opening === opening &&
              g.paid &&
              balance(old) + delta >= 0,
            '원본 부여·기사용 유지 및 조정 후 잔액 확인',
          )
          check(
            !delta || !events.some((e) => e.work?.grantId === old.id && e.work.notice),
            '이미 통보된 발생분입니다. 통보 이력 대조 필요',
          )
          l.adjustedDays = round(l.adjustedDays + delta)
          l.remainingDays = round(l.remainingDays + delta)
          check(l.remainingDays >= 0, '원장 잔여 부족')
          l.updatedAt = at
          l.updatedBy = by
          put(STORES.annualLeaveLedgers, l)
          Object.assign(old, { adjustment, proof, reason, blocked: input.blocked })
          log(old, '조정 및 근거 정정')
          continue
        }
        if (annual(g)) {
          check(g.paid && (p || input.existing), '연차는 유급이며 시행 기준이 필요합니다.')
          if (kind === '월 개근')
            check(
              expiry === addDays(addMonths(emp.hireDate, 12), -1) &&
                Array.from({ length: 11 }, (_, i) => addMonths(emp.hireDate, i + 1)).includes(date) &&
                qty <= 1,
              '최초 1년 개근 발생일·기한 확인',
            )
          if (kind === '회계연도')
            check(
              emp.hireDate < date && date.endsWith('-01-01') && expiry === date.slice(0, 4) + '-12-31',
              '회계연도 기준일 오류',
            )
          if (!input.existing && ['월 개근', '회계연도'].includes(kind)) {
            const prior = ledgers.find((x) => x.employmentId === id && x.year === +date.slice(0, 4))
            if (prior)
              check(
                Math.abs(
                  prior.grantedDays -
                    o.grants
                      .filter((x) => x.ledger === prior.id && x.kind !== '이월')
                      .reduce((sum, x) => sum + x.qty, 0),
                ) < 1e-7,
                '기존 부여분을 먼저 배분하세요. 신규 부여 중복 위험이 있습니다.',
              )
          }
          if (kind === '이월') check(input.existing, '이월은 이전 발생분 마감에서 처리하세요.')
          if (kind === '퇴직 보전') check(emp.terminationDate === date && expiry === date, '퇴직일 확인')
        } else check(!opening && !input.existing && p, '휴무 시행 근거 확인 필요')
        if (old?.conversion) check(old.conversion.code === input.code, '보상휴가 원천 항목 변경 불가')
        if (kind === '보상휴가') {
          const r = (await all<AttendanceDailyRecord>(STORES.attendanceDailyRecords)).find(
            (r) => r.employmentId === id && r.workDate === date,
          )
          const run = runs.find((x) => x.period === date.slice(0, 7)),
            code = input.code ?? '',
            contract = hoursAt(settings, schedules, id, date)
          check(
            r &&
              !r.premiumReview?.length &&
              contract &&
              run &&
              !locked(run) &&
              run.itemSnapshot &&
              input.agreement &&
              validDate(input.agreement) &&
              input.agreement <= date &&
              date <= today &&
              g.paid &&
              !adjustment,
            '서면합의·유급·실제 근태·원천월 급여 계산 및 미확정 상태 확인',
          )
          const rates = workMultipliers(run.itemSnapshot, run.period)
          const h =
            code === 'P120'
              ? r.overtimeHours
              : code === 'P121'
                ? r.nightHours
                : code === 'P122'
                  ? r.holidayHours
                  : 0
          const rate =
            code === 'P120' ? rates.연장가산율 : code === 'P121' ? rates.야간가산율 : rates.휴일가산율
          const hours = round(
            h * rate + (code === 'P122' ? r.holidayOvertimeHours * rates.휴일초과가산율 : 0),
          )
          check(
            qty <= hours && rate >= (code === 'P121' ? 0.5 : 1.5) && rates.휴일초과가산율 >= 0.5,
            '전환한도 ' + hours + '시간 또는 가산율 오류',
          )
          g.conversion = {
            date,
            code,
            hours,
            rate,
            converted: qty,
            signature: workKey(r),
            agreement: input.agreement,
            hourly: await wage(run, id, contract.ordinaryMonthlyHours),
          }
        }
        if (g.conversion) {
          const run = runs.find((r) => r.period === g.date.slice(0, 7))!
          put(STORES.payrollRuns, { ...run, status: 'DRAFT', calculatedAt: null, validatedAt: null })
        }
        if (old) {
          log(g, '정정')
          o.grants[o.grants.indexOf(old)] = g
        } else postGrant(g, input.existing)
      }
    } else if (c.type === 'notice') {
      const leaves = await all<LeaveCase>(STORES.leaveCases)
      for (const row of c.rows) {
        const g = o.grants.find((x) => x.id === row.id),
          e = events.find((e) => e.work?.grantId === g?.id && e.work?.annual)
        check(
          g && e?.work && e.work.revision === row.revision && available(g) > 0 && !g.close,
          '변경된 촉진 일정·잔여·마감 확인',
        )
        const emp = staff.find((x) => x.id === g.employee)!
        const n = { ...row.notice, owner: by, reason, balance: e.work.notice?.balance ?? balance(g) }
        const status = classify(g, e, emp, leaves, today)
        check(!['검토 필요', '비대상', '정산 검토'].includes(status.label), status.reason)
        validateNotice(g, e, n, today)
        e.work.notice = n
        e.work.status = '진행중'
        const phases = e.work.stages
        for (const [i, d] of [n.first, n.reply, n.second && n.delivered].entries()) {
          const s = phases[i]
          s.status = d ? '완료' : '예정'
          s.completedAt = d || ''
          s.owner = by
          s.note = n.proof
        }
        updateReceipt(e.work, phases[1].id, n.receipt)
        if (n.delivered || (n.receipt && n.days >= Math.min(n.balance, balance(g)))) {
          phases[1].status = n.reply ? '완료' : '취소'
          phases[2].status = n.delivered ? '완료' : '취소'
        }
        if (n.second) phases[2].startDate = n.second
        saveEvent(e)
        log(g, '촉진 기록')
      }
      o.grants.filter((g) => g.kind === '월 개근' && !g.close).forEach((g) => schedule(g))
    } else {
      const g = o.grants.find((x) => x.id === c.id)
      check(g && !g.close?.paidAt, '발생분 또는 기지급 확인')
      const emp = staff.find((e) => e.id === g.employee)!,
        retiring = !!emp.terminationDate && emp.terminationDate <= g.expiry
      const end = retiring ? emp.terminationDate! : g.expiry,
        obligation = addDays(end, 1),
        p = active(o, g.date)
      const l = ledgers.find((l) => l.id === g.ledger)
      check(!l?.confirmedAt, '과거 확정 원장 정정 검토 필요')
      const targetToInvalidate = g.close?.period
      if (c.step === '정정') {
        const child = o.grants.find((x) => x.parent === g.id)
        check(
          g.close && !child && !runs.some((r) => r.period === g.close?.period && locked(r)),
          '이월 이력 또는 확정 급여가 있어 별도 정정 필요',
        )
        delete g.close
        log(g, '마감 정정')
      } else {
        check(
          p && end < today && !g.blocked && c.verified && c.proof.trim(),
          '사용기간 종료·시행 근거·사용 귀책·중복 지급 검토 필요',
        )
        check(
          (g.close?.status ?? '신규') === { 초안: '신규', 검토: '초안', 확정: '검토' }[c.step],
          '정산 순서 확인',
        )
        const { carry, waive } = c,
          pay = round(balance(g) - carry - waive)
        check(
          [pay, carry, waive].every((x) => Number.isFinite(x) && x >= 0),
          '잔여·이월·소멸 합계 오류',
        )
        const carried = o.grants
          .filter(
            (x) =>
              x.id !== g.id &&
              x.employee === g.employee &&
              x.expiry.slice(0, 4) === g.expiry.slice(0, 4) &&
              x.close?.status === '확정',
          )
          .reduce((n, x) => n + x.close!.carry, 0)
        if (carry)
          check(annual(g) && !retiring && carry + carried <= p.cap && p.months && p.carry, '이월 조건 미충족')
        if (waive) {
          const event = events.find((e) => e.work?.grantId === g.id && e.work.annual),
            n = event?.work?.notice
          check(!g.conversion && !retiring, '보상휴가·중도퇴직 소멸 불가')
          if (annual(g)) {
            check(
              event &&
                n &&
                n.delivered &&
                n.proof.trim() &&
                [0, 2].every((i) =>
                  event.work!.stages[i].files.some((f) => f.size > 0 && f.dataUrl.startsWith('data:')),
                ) &&
                !event.work!.deletedAt &&
                event.work!.applicability !== '적용 제외' &&
                event.work!.status !== '취소' &&
                waive <= Math.min(balance(g), n.balance ?? 0) - n.days,
              '1차·2차 단계별 서면 첨부, 도달, 미사용 및 무귀책 증빙을 확인하세요.',
            )
            validateNotice(g, event, n, today)
          }
        }
        const contract = hoursAt(settings, schedules, g.employee, end)
        check(contract && contract.dailyHours > 0, '적용 계약 확인 필요')
        const day = contract.dailyHours,
          hours = round(annual(g) ? pay * day : pay)
        let hourly = 0,
          period = '',
          payDate = ''
        if (pay) {
          const run = nextRun(runs, end, retiring)
          const settingsForPay = {
            ...defaultWorkSettings,
            ...company.reportingInfo?.workPlanning,
            defaultPayrollDay: company.reportingInfo?.defaultPayrollDay ?? 25,
          }
          for (const period of [end.slice(0, 7), addMonths(end, 1).slice(0, 7)]) {
            if (!runs.some((r) => r.period === period)) {
              const expected = payrollTask(period, undefined, settingsForPay, events).work?.payrollAnchor
              check(
                !expected || expected <= end || expected >= run.payDate,
                '앞선 정기 급여월의 실제 지급일 확인 필요',
              )
            }
          }
          check(!locked(run), '지급대상 급여가 이미 확정되었습니다.')
          const entry = await entryFor(run, g.employee)
          check(
            entry && !entry.itemAmounts?.[annual(g) ? 'P134' : g.conversion ? 'P142' : 'P143'],
            '지급대상 직원 및 수기 지급액 확인',
          )
          period = run.period
          payDate = run.payDate
          const source = runs.find((x) => x.period === end.slice(0, 7))
          if (g.conversion) hourly = g.conversion.hourly
          else if (p.wage === '평균임금') hourly = c.average / day
          else {
            check(source, '기준월 급여 필요')
            hourly = await wage(source, g.employee, contract.ordinaryMonthlyHours)
          }
          check(Number.isFinite(hourly) && hourly > 0, '기준임금 확인')
        }
        const amount = Math.round(hours * hourly)
        if (g.close)
          check(
            g.close.amount === amount &&
              g.close.payDate === payDate &&
              g.close.carry === carry &&
              g.close.waive === waive &&
              g.close.pay === pay &&
              g.close.hourly === hourly,
            '근거 변경 · 정정 후 다시 검토하세요.',
          )
        g.close = {
          at,
          by,
          status: c.step,
          carry,
          waive,
          pay,
          hours,
          amount,
          day,
          hourly,
          obligation,
          period,
          payDate,
          retiring,
          reason: reason + ' · ' + c.proof,
          basis: g.conversion ? '발생일 통상시급' : p.wage,
        }
        log(g, '정산 ' + c.step)
        if (carry && c.step === '확정')
          postGrant({
            id: crypto.randomUUID(),
            employee: g.employee,
            parent: g.id,
            kind: '이월',
            date: obligation,
            expiry: addDays(addMonths(obligation, p.months), -1),
            qty: carry,
            adjustment: 0,
            opening: 0,
            paid: true,
            uses: [],
            history: [],
            reason,
            proof: c.proof,
            policy: p.at,
          })
      }
      const target = runs.find((r) => r.period === (g.close?.period || targetToInvalidate))
      if (target && (c.step === '확정' || c.step === '정정')) {
        check(!locked(target), '확정 급여는 정정 절차를 먼저 진행하세요.')
        put(STORES.payrollRuns, { ...target, status: 'DRAFT', calculatedAt: null, validatedAt: null })
      }
      const promo = events.find((e) => e.work?.grantId === g.id && e.work.annual)
      if (
        promo?.work &&
        g.close?.status === '확정' &&
        promo.work.status !== '완료' &&
        !promo.work.deletedAt
      ) {
        promo.work.status = '취소'
        promo.work.exclusionReason = '발생분 정산 확정 · 촉진 이력 보존'
        saveEvent(promo)
      } else if (
        promo?.work &&
        c.step === '정정' &&
        promo.work.exclusionReason === '발생분 정산 확정 · 촉진 이력 보존'
      ) {
        promo.work.status = '진행중'
        promo.work.exclusionReason = ''
        saveEvent(promo)
      }
      const e = events.find((e) => e.work?.grantId === g.id && e.work.templateId === 'TIME-CLOSE')
      if (e?.work) {
        const w = e.work
        for (const [i, s] of w.stages.entries()) {
          const done = g.close && (!i || (g.close.status === '확정' && (i === 1 || !g.close.amount)))
          s.status = done ? '완료' : '예정'
          s.completedAt = done ? today : ''
          if (i === 2 && g.close?.payDate) {
            s.startDate = s.endDate = g.close.payDate
            e.endDate = s.endDate
          }
        }
        w.status = g.close?.status === '확정' && !g.close.amount ? '완료' : '진행중'
        saveEvent(e)
      }
    }
    o.rev++
    put(STORES.company, { ...company, timeOffice: o })
    put(STORES.auditLogs, {
      id: crypto.randomUUID(),
      entityType: 'TIME_OFFICE',
      entityId: String(o.rev),
      action: c.type,
      actor: by,
      occurredAt: at,
      detail: JSON.stringify({
        reason,
        change: c,
        before: before.grants.filter(
          (g) => JSON.stringify(o.grants.find((x) => x.id === g.id)) !== JSON.stringify(g),
        ),
        previous: before.policies.at(-1),
      }),
    })
    await done
  } catch (e) {
    try {
      tx.abort()
    } catch {}
    await done.catch(() => {})
    throw e
  }
}
