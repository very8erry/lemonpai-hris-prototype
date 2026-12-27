import { useEffect, useState } from 'react'
import type { EmployeeView, AnnualLeaveLedger, AttendanceDailyRecord } from '../../domain/types'
import { ScrollTable } from '../../components/ScrollTable'
import { Button } from '../../components/ui/button'
import { DownloadActions } from '../../components/DownloadActions'
import { Modal } from '../../components/ui/modal'
import type { PayrollService } from '../payroll/payrollService'
import type { Change, GrantInput } from '../../infrastructure/db/timeOffice'
import { seoulDate } from '../payroll/companyInfo'
import { addMonths, addDays } from '../operations/workSchedule'
import { leaveComparison } from '../attendance/leaveComparison'
import { readTable } from '../attendance/attendanceFiles'
import { calculateAttendanceDay } from '../attendance/timeRules'
import { hoursAt } from './ledger'
import {
  suggestions,
  active,
  annual,
  available,
  balance,
  check,
  empty,
  plan,
  proposal,
  reviewKey,
  round,
  units,
  used,
  type Grant,
  type Policy,
} from './model'
import { weekDays } from '../attendance/workContract'
import { dayPolicy } from '../operations/operations'

export function useBook(service: PayrollService) {
  const [o, set] = useState(empty),
    [msg, message] = useState(''),
    [owner, actor] = useState('HR_ADMIN')
  const [ready, loaded] = useState(false)
  const refresh = async () => {
    const current = await service.office()
    set((old) => (old.rev > current.rev ? old : current))
    loaded(true)
  }
  useEffect(() => {
    void refresh().catch((e) => message(e.message))
  }, [service])
  async function save(change: Change, reason: string) {
    await service.changeOffice({ change, reason, owner, rev: o.rev })
    await refresh()
  }
  const act = async (fn: () => Promise<unknown>) => {
    message('')
    try {
      await fn()
      message('저장했습니다.')
    } catch (e) {
      message((e as Error).message)
    }
  }
  return { ready, o, save, msg, message, owner, actor, act, refresh }
}
export function Policies({ service }: { service: PayrollService }) {
  const { ready, o, save, msg, act } = useBook(service),
    [p, set] = useState<Policy>({ ...proposal, from: seoulDate(), owner: 'HR_ADMIN' })
  const field = (k: keyof Policy, label: string, opts?: string[]) => {
    const value = p[k],
      update = (v: unknown) => set({ ...p, [k]: v })
    return (
      <label key={k}>
        {label}
        {opts ? (
          <select value={String(value)} onChange={(e) => update(e.target.value)}>
            {opts.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        ) : typeof value === 'boolean' ? (
          <input type="checkbox" checked={value} onChange={(e) => update(e.target.checked)} />
        ) : (
          <input
            type={k === 'from' ? 'date' : typeof value === 'number' ? 'number' : 'text'}
            value={value}
            onChange={(e) => update(typeof value === 'number' ? +e.target.value : e.target.value)}
          />
        )}
      </label>
    )
  }
  return (
    <section className="panel timeBox">
      <h3>연차 운영 · 회계연도 1월 ~ 12월</h3>
      <p>입사일 기준 권리 대조 · 발생분별 만료 후 첫 정기 지급일 · 퇴직 시 별도 기한</p>
      <div className="timeForm">
        {field('from', '적용일')}
        {field('frequency', '사용 권장', ['사용 안 함', '월별', '분기별'])}
        {field('target', '기간당 권장일')}
        {field('promotion', '사용촉진')}
        {field('lead', '촉진 사전 알림일')}
        {field('settlementLead', '정산 사전 알림일')}
        {field('carry', '이월 조건')}
        {field('cap', '이월 한도(일)')}
        {field('months', '이월 사용기간(월)')}
        {field('unit', '연차 사용 단위', ['시간', '반일', '일'])}
        {field('order', '차감 순서', ['만료일순', '발생일순'])}
        {field('wage', '잔여 일수 정산 기준', ['통상임금', '평균임금'])}
        {field('retirement', '퇴직 대조 기준')}
        {field('reason', '변경 사유')}
        {field('evidence', '시행 규정·합의 문서번호')}
        {field('approved', '필요 절차·근거 확인')}
      </div>
      <Button disabled={!ready} onClick={() => void act(() => save({ type: 'policy', policy: p }, p.reason))}>
        {p.approved ? '신규 발생분에 적용' : '검토안 저장'}
      </Button>{' '}
      <span role="status">{msg}</span>
      <details>
        <summary>취업규칙 연계 · 개정 검토안</summary>
        <p>
          제37~39조 보완안　회계연도로 부여하고 입사일 기준 부족분은 보전한다. 월 개근분은 최초 1년의
          종료일까지 구분한다. 권장 실적은 차감과 무관하며 서면 촉구·도달·회신·지정·사용 가능성을 각각
          확인한다.
        </p>
        <p>
          제29·41조 보완안　휴일대체는 사전 서면합의 및 개별 통보 후 실시한다. 보상휴가는 근로자대표
          서면합의에 따라 가산 포함 금액 중 전환분을 시간으로 적립하고 미사용분은 임금으로 지급한다.
          특별휴가의 대상·유급 여부·기한은 개별 근거를 명시한다.
        </p>
        <p>
          제51조 연계안　합의한 이월분을 분리하고 수당은 사용기한 종료 후 첫 정기 지급일에 지급한다. 퇴직 시
          법정기한이 우선한다. 의견청취·불이익 변경 동의·신고·서면합의 여부를 취업규칙 이력에서 확인한다.
        </p>
      </details>
      <h4>정책 이력 · 직원별 신규 부여 / 근태 / 급여 / 퇴직정산</h4>
      {o.policies.map((x, i) => (
        <details key={x.at}>
          <summary>
            {x.from}　{x.approved ? '시행 근거 확인' : '검토 필요'}　{x.reason} · {x.owner}
          </summary>
          {[
            ...o.policies
              .slice(0, i)
              .filter((y) => y.approved)
              .slice(-1),
            x,
          ].map((y) => (
            <p key={y.at}>
              {x === y ? '변경' : '이전'}　{y.from} · {y.frequency} {y.target}일 · 촉진{' '}
              {y.promotion ? '실시' : '미실시'} · 알림 {y.lead}/{y.settlementLead}일 · {y.carry} {y.cap}일 /{' '}
              {y.months}개월 · {y.wage} · {y.order} · {y.unit} · {y.retirement} · {y.evidence}
            </p>
          ))}
          <Button onClick={() => set({ ...x, approved: false, reason: '', from: seoulDate() })}>
            변경안 작성
          </Button>
        </details>
      ))}
    </section>
  )
}

type Props = {
  readOnly?: boolean
  service: PayrollService
  employees: EmployeeView[]
  rows?: AnnualLeaveLedger[]
  year: number
  onChanged: () => Promise<unknown>
}
const heads = [
  '발생ID',
  '사번',
  '성명',
  '조직',
  '직급',
  '유형',
  '발생일',
  '사용기한',
  '수량',
  '조정',
  '기사용',
  '유급',
  '근거',
  '사유',
  '보류 사유',
  '전환항목',
  '합의일',
]
export function OfficePanel({ service, employees, rows, year, onChanged, readOnly=false }: Props) {
  const { ready, o, save, act, msg, message, owner, actor, refresh } = useBook(service)
  const [data, load] = useState<Awaited<ReturnType<typeof get>> | null>(null),
    [q, query] = useState(''),
    [mode, unit] = useState('시간'),
    [id, choose] = useState(''),
    [dialog, open] = useState(''),
    [picked, pick] = useState<string[]>([])
  const today = seoulDate(),
    isAL = !!rows
  async function get() {
    const [ctx, ops, days, runs, all] = await Promise.all([
      service.policyContext(),
      service.operations(),
      service.dailyAttendance(),
      service.runs(),
      service.annualLeave(),
    ])
    const office = await service.office()
    const selected = runs.filter(
      (r) =>
        r.calculatedAt &&
        !r.attendanceStale &&
        office.grants.some(
          (g) => g.close?.period === r.period && g.close.status === '확정' && !g.close.paidAt,
        ),
    )
    const links = (await Promise.all(selected.map((r) => service.results(r.id))))
      .flat()
      .filter((r) => !r.errors.length)
      .flatMap((r) => r.timeLinks ?? [])
    return { ctx, ops, days, runs, all, links }
  }
  useEffect(() => {
    let ok = true
    void Promise.all([get(), refresh()])
      .then(([v]) => {
        if (ok) load(v)
      })
      .catch((e) => message(e.message))
    return () => {
      ok = false
    }
  }, [service, rows, year])
  const visible = employees.filter((e) =>
    [e.name, e.employeeNumber, e.organizationName].join(' ').includes(q.trim()),
  )
  const emp = visible.find((e) => e.employmentId === id) ?? visible[0]
  const found = o.grants.filter(
    (g) =>
      annual(g) === isAL &&
      visible.some((e) => e.employmentId === g.employee) &&
      +g.date.slice(0, 4) <= year &&
      +g.expiry.slice(0, 4) >= year,
  )
  const [current, edit] = useState<Grant>(),
    [date, setDate] = useState(today),
    [kind, type] = useState(isAL ? '회계연도' : '추가휴무')
  const [reason, why] = useState(''),
    [proof, doc] = useState(''),
    [expiry, end] = useState(today),
    [qty, amount] = useState(1)
  const e = employees.find((r) => r.employmentId === current?.employee) ?? emp
  const events = data?.ops.calendarEvents ?? []
  const [useDate, when] = useState(today)
  const context = (eid: string, d: string) => data && hoursAt(data.ctx.settings, data.ctx.schedules, eid, d)
  const contract = e && context(e.employmentId, useDate)
  const run = async (fn: () => Promise<unknown>) =>
    act(async () => {
      await fn()
      open('')
      edit(undefined)
      pick([])
      load(await get())
      await onChanged()
    })
  const source = o.grants.filter((x) => x.employee === emp?.employmentId)
  const linked = data?.all.filter((l) => l.employmentId === emp?.employmentId) ?? []
  const asOf = today < year + '-12-31' ? today : year + '-12-31'
  const comparison = emp && leaveComparison(emp.hireDate, asOf, emp.terminationDate, 'FAVORABLE')
  const granted = linked.filter((l) => l.year <= year).reduce((n, l) => n + l.grantedDays + l.adjustedDays, 0)
  const cells = (g: Grant) => {
    const x = employees.find((r) => r.employmentId === g.employee)
    return [
      g.id,
      x?.employeeNumber,
      x?.name,
      x?.organizationName,
      x?.grade,
      g.kind,
      g.date,
      g.expiry,
      g.qty,
      g.adjustment,
      g.opening,
      g.paid ? 'Y' : 'N',
      g.proof,
      g.reason,
      g.blocked ?? '',
      g.conversion?.code ?? '',
      g.conversion?.agreement ?? '',
    ]
  }
  const upload = async (file: File) => {
    const lines = await readTable(file)
    const batch = lines.map((r) => {
      const x = visible.find((e) => e.employeeNumber === String(r['사번']))
      check(x && ['Y', 'N'].includes(String(r['유급'])), '조회 범위·사번·유급 확인')
      return {
        id: String(r['발생ID'] ?? '') || undefined,
        employee: x.employmentId,
        kind: r['유형'],
        date: String(r['발생일']),
        expiry: String(r['사용기한']),
        qty: +String(r['수량']),
        adjustment: Number(r['조정'] || 0),
        opening: Number(r['기사용'] || 0),
        blocked: String(r['보류 사유'] ?? ''),
        paid: r['유급'] === 'Y',
        reason: String(r['사유'] ?? ''),
        proof: String(r['근거'] ?? ''),
        code: r['전환항목'],
        agreement: r['합의일'],
      } as GrantInput
    })
    check(confirm('휴무 ' + batch.length + '건 등록·수정하시겠습니까?'), '취소')
    await save({ type: 'grant', rows: batch }, reason || '휴무 파일 등록·수정')
  }
  const start = (view: string, g?: Grant) => {
    edit(g)
    open(view)
    message('')
    doc(g?.proof ?? '')
    why('')
    setDate(g?.date ?? (isAL ? year + '-01-01' : today))
    end(g?.expiry ?? year + '-12-31')
    amount(g?.qty ?? 1)
    type(g?.kind ?? (isAL ? '회계연도' : '추가휴무'))
    when(g && g.date > today ? g.date : today)
  }
  const use = async (g: Grant, cancel: string, from = '', to = '') => {
    const d = cancel || useDate,
      c = context(g.employee, d)
    check(c && reason.trim(), '계약 및 사유 필요')
    const old = data?.days.find((r) => r.employmentId === g.employee && r.workDate === d)
    const base: AttendanceDailyRecord = {
      id: old?.id ?? '',
      employmentId: g.employee,
      workDate: d,
      startTime: c.startTime,
      endTime: c.endTime,
      endNextDay: c.endTime < c.startTime,
      breakStart: old?.breakStart || '12:00',
      breakMinutes: c.breakMinutes,
      holiday: false,
      absence: false,
      workedHours: 0,
      overtimeHours: 0,
      nightHours: 0,
      holidayHours: 0,
      holidayOvertimeHours: 0,
      updatedAt: '',
      updatedBy: owner,
      editReason: reason,
      activity: 'WORK',
    }
    let r = { ...base, ...old }
    if (cancel) {
      check(
        old && g.uses.some((u) => u.id === old.id && u.before),
        '사용 전 근태가 없습니다. 일별 근태에서 실제 근무내역을 입력하고 연결을 해제하세요.',
      )
      r = { ...base, ...g.uses.find((u) => u.id === old.id)?.before, updatedAt: old.updatedAt }
    } else {
      check(
        old &&
          !old.nonWorkKind &&
          !old.absence &&
          old.activity === 'WORK' &&
          !old.overtimeHours &&
          !old.holidayHours &&
          !old.manualEdited,
        '근태 원본이 없거나 이미 사용·수기·시간외 기록이 있습니다. 일별 근태를 확인하세요.',
      )
      const k = annual(g) ? 'ANNUAL_LEAVE' : 'OFF'
      if (from || to) {
        r.nonWorkKind = k
        r.nonWorkStartTime = from
        r.nonWorkEndTime = to
        r.nonWorkNextDay = c.endTime < c.startTime && to < c.startTime
      } else r.activity = k
      r.timeOffId = annual(g) ? undefined : g.id
      r.payTreatment = g.paid ? 'PAID' : 'UNPAID'
      r.paidCreditHours = g.paid
        ? from
          ? calculateAttendanceDay({ ...r, nonWorkKind: 'ANNUAL_LEAVE' }).leaveHours
          : c.dailyHours
        : 0
    }
    await service.saveAttendanceBatch([], [r], reason)
    await refresh()
  }
  async function submit(form: HTMLFormElement) {
    const f = new FormData(form),
      s = (k: string) => String(f.get(k) ?? ''),
      n = (k: string) => Number(s(k))
    check(e && reason.trim(), '직원·사유를 확인하세요.')
    if (isAL && (dialog === '개별 등록' || dialog === '일괄 등록' || dialog === '수정'))
      check(f.has('qualified'), '개근·출근율 및 기존 부여 확인 필요')
    if (dialog === '수정' && current?.conversion && f.has('revoke')) {
      check(confirm('해당 보상휴가 전환을 취소하고 수당을 다시 계산하시겠습니까?'), '취소')
      return save({ type: 'revoke', id: current.id }, reason)
    }
    if (dialog === '사용' && current) return use(current, '', s('from'), s('to'))
    if (dialog === '휴일대체')
      return save(
        {
          type: 'swap',
          employee: e.employmentId,
          original: date,
          replacement: expiry,
          notified: s('notified'),
          agreement: s('agreement'),
          proof,
        },
        reason,
      )
    if (dialog === '정산' && current)
      return save(
        {
          type: 'close',
          id: current.id,
          step: s('step') as '초안',
          average: n('average'),
          carry: n('carry'),
          waive: n('waive'),
          verified: !!s('verified'),
          proof,
        },
        reason,
      )
    const list = dialog === '일괄 등록' ? picked : [e.employmentId]
    const batch = list.map((employee) => ({
      id: current?.id,
      employee,
      kind: kind as Grant['kind'],
      date,
      expiry,
      qty,
      adjustment: n('adjust'),
      opening: n('opening'),
      paid: isAL || !!s('paid'),
      proof,
      reason,
      existing: !!s('existing'),
      blocked: s('blocked'),
      agreement: s('agreement'),
      code: s('code'),
    }))
    check(
      confirm(batch.length + '건 · ' + kind + ' ' + qty + (isAL ? '일' : '시간') + ' 저장하시겠습니까?'),
      '취소',
    )
    await save({ type: 'grant', rows: batch }, reason)
  }
  const [month, selectMonth] = useState(today.slice(5, 7))
  const period = year + '-' + month
  const records = new Map(
    data?.days
      .filter((d) => d.employmentId === emp?.employmentId && d.workDate.startsWith(period))
      .map((d) => [d.workDate, d]),
  )
  const schedule =
    emp && !isAL && data
      ? Array.from({ length: new Date(Date.UTC(year, +month, 0)).getUTCDate() }, (_, i) => {
          const date = addDays(period + '-01', i),
            d = records.get(date),
            cal = dayPolicy(date, events, emp)
          const c = context(emp.employmentId, date),
            weekday = weekDays[new Date(date).getUTCDay()]
          const swap = events.find(
            (v) =>
              v.swap &&
              v.employmentIds?.includes(emp.employmentId) &&
              [v.swap.original, v.startDate].includes(date),
          )
          const kind =
            date < emp.hireDate || (emp.terminationDate && date > emp.terminationDate)
              ? '재직기간 외'
              : swap
                ? date === swap.startDate
                  ? '대체 휴일'
                  : '휴일대체 근무일'
                : cal.statutory
                  ? '법정 공휴일'
                  : cal.companyOff
                    ? '회사 휴무'
                    : !c
                      ? '계약 검토'
                      : c.weeklyRestDay === weekday
                        ? '주휴일'
                        : c.contractHolidayWeekDays?.includes(weekday)
                          ? '약정휴일'
                          : !c.workDays.includes(weekday)
                            ? '무급휴무일'
                            : '근무일'
          return {
            date,
            kind,
            titles: cal.titles.join(' '),
            hours: d?.workedHours,
            actual: d?.timeOffId
              ? source.find((x) => x.id === d.timeOffId)?.kind
              : d?.activity === 'OFF'
                ? '개인 휴무'
                : d?.activity === 'ANNUAL_LEAVE'
                  ? '연차'
                  : '',
          }
        })
      : []
  const shown = (g: Grant, v: number) =>
    annual(g) ? round(v) + '일' : units(v, context(g.employee, g.date)?.dailyHours, mode)
  const title = isAL ? '연차' : '휴무'
  if (!ready || !data) return <p role="status">{msg || '근태·원장 불러오는 중'}</p>
  return (
    <section className="timeBox panel">
      <div className="timeLine">
        <h3>{title} 발생분별 내역</h3>
        <input
          placeholder="이름 / 사번 / 조직"
          value={q}
          onChange={(v) => {
            query(v.target.value)
            pick([])
          }}
        />
        <select
          aria-label="원장 직원"
          value={emp?.employmentId ?? ''}
          onChange={(v) => choose(v.target.value)}
        >
          {visible.map((x) => (
            <option key={x.employmentId} value={x.employmentId}>
              {x.employeeNumber} · {x.name}
            </option>
          ))}
        </select>
        {!readOnly && <input aria-label="원장 담당자" value={owner} onChange={(e) => actor(e.target.value)} />}
        {!isAL && (
          <select aria-label="휴무 단위" value={mode} onChange={(e) => unit(e.target.value)}>
            {['시간', '일수', '일수 + 시간'].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        )}
        {!readOnly && <><Button disabled={!emp} onClick={() => start('개별 등록')}>
          발생분 등록
        </Button>
        {!isAL && (
          <>
            <Button onClick={() => start('일괄 등록')}>일괄 등록</Button>
            <Button disabled={!emp} onClick={() => start('휴일대체')}>
              휴일대체
            </Button>
            <label className="timeUpload">
              일괄 수정·업로드
              <input
                type="file"
                hidden
                accept=".xlsx,.csv,.json"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file) void run(() => upload(file))
                  e.target.value = ''
                }}
              />
            </label>
          </>
        )}
        </>}
        <DownloadActions
          name={title + '_발생분'}
          label="원장 다운로드"
          headers={heads}
          rows={found.map(cells)}
        />
      </div>
      {msg && !dialog && <p role="status">{msg}</p>}
      <details>
        <summary>
          직원별 합계 · {visible.length}명 · {isAL ? '일' : '시간'} / 원
        </summary>
        <ScrollTable>
          <table>
            <thead>
              <tr>
                {[
                  '사번',
                  '성명',
                  '조직',
                  '발생',
                  '이월',
                  '조정',
                  '누적 사용',
                  '만료 전 사용 가능',
                  '정산 검토',
                  '이월 확정',
                  '소멸 확정',
                  '지급 대상',
                  '지급 완료액',
                  ...(isAL ? ['기존 미배분', '검토 상태'] : []),
                ].map((k) => (
                  <th key={k}>{k}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visible.map((v) => {
                const l = rows?.find((x) => x.employmentId === v.employmentId && x.year === year),
                  gg = found.filter((g) => g.employee === v.employmentId),
                  rv = l && o.reviews[l.id]
                const sum = (fn: (g: Grant) => number) => round(gg.reduce((n, g) => n + fn(g), 0))
                const due = (g: Grant) =>
                  g.expiry < today || g.blocked || (v.terminationDate && v.terminationDate <= today)
                return (
                  <tr key={v.employmentId}>
                    {[
                      v.employeeNumber,
                      v.name,
                      v.organizationName,
                      sum((g) => (g.kind === '이월' ? 0 : g.qty)),
                      sum((g) => (g.kind === '이월' ? g.qty : 0)),
                      sum((g) => g.adjustment),
                      sum(used),
                      sum((g) => (!due(g) && g.date <= today ? available(g) : 0)),
                      sum((g) => (due(g) ? available(g) : 0)),
                      ...(['carry', 'waive', 'pay'] as const).map((k) =>
                        sum((g) => (g.close?.status === '확정' ? g.close[k] : 0)),
                      ),
                      sum((g) => (g.close?.paidAt ? g.close.amount : 0)).toLocaleString(),
                      ...(isAL
                        ? [
                            l
                              ? round(l.remainingDays - sum((g) => (g.ledger === l.id ? balance(g) : 0)))
                              : '—',
                            l && rv
                              ? rv.signature === reviewKey(l, o, events)
                                ? rv.owner + ' ' + rv.at.slice(0, 10)
                                : '재검토 필요'
                              : '미검토',
                          ]
                        : []),
                    ].map((s, i) => (
                      <td key={i}>{s}</td>
                    ))}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </ScrollTable>
      </details>
      {emp && (
        <details open>
          <summary>
            {emp.name} · {year}년　발생{' '}
            {source
              .filter((x) => annual(x) === isAL && x.date.startsWith(String(year)))
              .reduce((s, g) => s + g.qty, 0)}
            　사용{' '}
            {round(found.filter((x) => x.employee === emp.employmentId).reduce((s, g) => s + used(g), 0))}
            　미정산 잔여{' '}
            {round(
              found.filter((x) => x.employee === emp.employmentId).reduce((s, g) => s + available(g), 0),
            )}
            {isAL ? '일' : '시간'}
          </summary>
          {isAL && comparison ? (
            <p>
              입사일 기준 예상 {comparison.hire}일 · 회계연도 예상 {comparison.fiscal}일 · 원장 누적 부여{' '}
              {granted}일 · 부족 검토 {Math.max(0, round(comparison.hire - granted))}일　
              {emp.terminationDate ? '퇴직 정산 기한 ' + addDays(emp.terminationDate, 14) : ''}　개근·출근율
              및 이전 원장 확인
            </p>
          ) : (
            <details>
              <summary>근무표 · 주휴 / 휴무 / 약정·공휴일 / 대체</summary>
              <div className="timeList">
                {events
                  .filter((v) => v.swap && v.employmentIds?.includes(emp.employmentId))
                  .map((v) => (
                    <p key={v.id}>
                      {v.swap?.original} → {v.startDate} · {v.swap?.proof}
                    </p>
                  ))}
                <select aria-label="근무표 월" value={month} onChange={(v) => selectMonth(v.target.value)}>
                  {Array.from({ length: 12 }, (_, i) => (
                    <option key={i} value={String(i + 1).padStart(2, '0')}>
                      {i + 1}월
                    </option>
                  ))}
                </select>
                <table>
                  <thead>
                    <tr>
                      <th>일자</th>
                      <th>근무표</th>
                      <th>일정</th>
                      <th>개인 사용</th>
                      <th>실근로</th>
                    </tr>
                  </thead>
                  <tbody>
                    {schedule.map((d) => (
                      <tr key={d.date}>
                        <td>{d.date}</td>
                        <td>{d.kind}</td>
                        <td>{d.titles}</td>
                        <td>{d.actual}</td>
                        <td>{d.hours == null ? '—' : d.hours + '시간'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          )}
          {isAL && (
            <details>
              <summary>부여 후보 · 개근·출근율과 기존 원장 대조</summary>
              {suggestions(emp.hireDate, year, today, emp.terminationDate).map((g) => (
                <div key={g.kind + g.date} className="timeLine">
                  <span>
                    {g.kind}　{g.date} ~ {g.expiry}　{g.qty}일
                  </span>
                  {!readOnly && <Button
                    disabled={!!source.find((x) => x.kind === g.kind && x.date === g.date)}
                    onClick={() => {
                      start('개별 등록')
                      setDate(g.date)
                      end(g.expiry)
                      amount(g.qty)
                      type(g.kind)
                    }}
                  >
                    근거 검토·등록
                  </Button>}
                </div>
              ))}
            </details>
          )}
          {isAL &&
            linked
              .filter((l) => l.year === year)
              .map((l) => {
                const rv = o.reviews[l.id],
                  target = plan(l, o, today, emp.hireDate)
                return (
                  <div className="timeLine" key={l.id}>
                    미배분{' '}
                    {round(
                      l.remainingDays -
                        source.filter((g) => g.ledger === l.id).reduce((s, g) => s + balance(g), 0),
                    )}
                    일 · 월 권장 {target.per} / 누적 {target.total} / 차이 {target.delta ?? '사용일 검토'}　
                    {rv && rv.signature === reviewKey(l, o, events)
                      ? '검토 ' + rv.owner + ' ' + rv.at.slice(0, 10)
                      : rv
                        ? '재검토 필요'
                        : '미검토'}
                    {!readOnly && <Button
                      onClick={() => void run(() => save({ type: 'review', ledger: l.id }, '원장 검토'))}
                    >
                      검토 확인
                    </Button>}
                  </div>
                )
              })}
        </details>
      )}
      <ScrollTable>
        <table>
          <thead>
            <tr>
              {[
                '사번',
                '성명',
                '소속',
                '직급',
                '발생구분',
                '발생일',
                '사용기한',
                '발생',
                '조정',
                '사용',
                '잔여',
                '유급',
                '처리 상태',
                '이월',
                '소멸',
                '정산 대상',
                '산출액',
                '귀속월',
                '지급일',
                '근거',
                '관리',
              ].map((v) => (
                <th key={v}>{v}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {found.map((g) => {
              const x = employees.find((e) => e.employmentId === g.employee),
                c = g.close,
                reflected =
                  c?.amount &&
                  data.links.some((p) => p.grant === g.id && p.source === c.at && p.amount === c.amount)
              return (
                <tr key={g.id}>
                  {[
                    x?.employeeNumber,
                    x?.name,
                    x?.organizationName,
                    x?.grade,
                    g.kind,
                    g.date,
                    g.expiry,
                    shown(g, g.qty),
                    shown(g, g.adjustment),
                    shown(g, used(g)),
                    shown(g, available(g)),
                    g.paid ? '유급' : '무급',
                    c?.paidAt
                      ? '지급 완료'
                      : c?.status === '확정' && reflected
                        ? '급여 반영'
                        : (c?.status ??
                          (g.blocked
                            ? '검토 필요'
                            : g.expiry < today
                              ? '정산 검토'
                              : g.expiry <= addDays(today, 30)
                                ? '만료 예정'
                                : '사용 중')),
                    c?.carry,
                    c?.waive,
                    c?.pay,
                    c?.amount?.toLocaleString(),
                    c?.period,
                    c?.payDate,
                    g.proof,
                  ].map((s, i) => (
                    <td key={i}>{s ?? '—'}</td>
                  ))}
                  <td>
                    <Button onClick={() => start('이력', g)}>이력</Button>
                    {!readOnly && <><Button disabled={!available(g)} onClick={() => start('사용', g)}>
                      사용
                    </Button>
                    <Button disabled={!!g.close || !!g.parent} onClick={() => start('수정', g)}>
                      수정
                    </Button>
                    <Button onClick={() => start('정산', g)}>정산</Button></>}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </ScrollTable>
      {!isAL && o.revoked?.some((g) => g.employee === emp?.employmentId) && (
        <details>
          <summary>보상휴가 전환 취소 이력</summary>
          {o.revoked
            .filter((g) => g.employee === emp?.employmentId)
            .map((g) => (
              <p key={g.id}>
                {g.date} · {g.qty}시간 · {g.proof} · {g.history.at(-1)?.action}
              </p>
            ))}
        </details>
      )}
      {!found.length && (
        <p>
          연결된 발생분이 없습니다.{' '}
          {isAL ? '기존 합계는 발생분 등록에서 근거 확인 후 배분할 수 있습니다.' : ''}
        </p>
      )}
      {dialog && (!readOnly || dialog==='이력') && (
        <Modal onClose={() => open('')} className="modalBackdrop">
          <form
            role="dialog"
            className="modal timeBox"
            onSubmit={(v) => {
              v.preventDefault()
              if (readOnly) return
              const f = v.currentTarget
              void run(() => submit(f))
            }}
          >
            <div className="modalHead">
              <h3>
                {dialog} · {dialog === '일괄 등록' ? picked.length + '명' : e?.name} · {title}
              </h3>
              <Button type="button" onClick={() => open('')}>
                닫기
              </Button>
            </div>
            {dialog === '일괄 등록' && (
              <>
                <Button
                  type="button"
                  onClick={() => pick(picked.length ? [] : visible.map((x) => x.employmentId))}
                >
                  조회 전체 선택 / 해제
                </Button>
                <div className="timeList">
                  {visible.map((x) => (
                    <label key={x.employmentId}>
                      <input
                        type="checkbox"
                        checked={picked.includes(x.employmentId)}
                        onChange={(v) =>
                          pick(
                            v.target.checked
                              ? [...picked, x.employmentId]
                              : picked.filter((id) => id !== x.employmentId),
                          )
                        }
                      />
                      {x.employeeNumber} {x.name}　
                    </label>
                  ))}
                </div>
              </>
            )}
            {current && (
              <p>
                {current.date} ~ {current.expiry} · {current.reason} · {current.blocked}　잔여{' '}
                {shown(current, balance(current))}　
                {current.conversion &&
                  current.conversion.code +
                    ' 환산 ' +
                    current.conversion.hours +
                    'h 중 전환 ' +
                    current.qty +
                    'h / 임금 ' +
                    round(current.conversion.hours - current.qty) +
                    'h'}
                {current.close &&
                  ' · ' +
                    current.close.basis +
                    ' ' +
                    current.close.hourly.toFixed(2) +
                    '원 × ' +
                    current.close.hours +
                    'h = ' +
                    current.close.amount +
                    '원 · ' +
                    current.close.status}
              </p>
            )}
            <div className="timeForm">
              {dialog === '사용' ? (
                <>
                  <label>
                    사용일
                    <input type="date" value={useDate} onChange={(v) => when(v.target.value)} />
                  </label>
                  <label>
                    부분 시작
                    <input type="time" name="from" />
                  </label>
                  <label>
                    부분 종료
                    <input type="time" name="to" />
                  </label>
                  <p>
                    {contract?.dailyHours}시간 · {active(o, useDate)?.order}
                  </p>
                </>
              ) : dialog === '정산' ? (
                <>
                  <label>
                    처리
                    <select name="step">
                      {[
                        current?.close?.status === '검토'
                          ? '확정'
                          : current?.close?.status === '초안'
                            ? '검토'
                            : current?.close
                              ? ''
                              : '초안',
                        current?.close ? '정정' : '',
                      ]
                        .filter(Boolean)
                        .map((x) => (
                          <option key={x}>{x}</option>
                        ))}
                    </select>
                  </label>
                  {isAL && (
                    <label>
                      이월 일수
                      <input
                        type="number"
                        step="any"
                        name="carry"
                        defaultValue={current?.close?.carry ?? 0}
                      />
                    </label>
                  )}
                  <label>
                    소멸 수량
                    <input type="number" step="any" name="waive" defaultValue={current?.close?.waive ?? 0} />
                  </label>
                  <label>
                    평균임금 일액
                    <input type="number" name="average" />
                  </label>
                  <label>
                    근거·사용 가능·귀책 확인
                    <input type="checkbox" name="verified" />
                  </label>
                </>
              ) : dialog === '이력' ? null : (
                <>
                  {dialog !== '휴일대체' && (
                    <label>
                      유형
                      <select disabled={!!current} value={kind} onChange={(v) => type(v.target.value)}>
                        {(isAL
                          ? ['회계연도', '월 개근', '이월', '추가 부여', '퇴직 보전']
                          : ['보상휴가', '추가휴무', '특별휴가']
                        ).map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                      </select>
                    </label>
                  )}
                  <label>
                    {dialog === '휴일대체' ? '원래 휴일' : '발생일'}
                    <input
                      readOnly={!!current}
                      type="date"
                      value={date}
                      onChange={(v) => {
                        setDate(v.target.value)
                        if (kind === '월 개근') end(addDays(addMonths(e.hireDate, 12), -1))
                      }}
                    />
                  </label>
                  <label>
                    {dialog === '휴일대체' ? '대체 휴일' : '사용기한'}
                    <input
                      readOnly={!!current}
                      type="date"
                      value={expiry}
                      onChange={(v) => end(v.target.value)}
                    />
                  </label>
                  {dialog === '휴일대체' ? (
                    <label>
                      통보일
                      <input type="date" name="notified" />
                    </label>
                  ) : (
                    <>
                      <label>
                        {isAL ? '부여일수' : '부여시간'}
                        <input
                          type="number"
                          step="any"
                          readOnly={!!current && isAL}
                          value={qty}
                          onChange={(v) => amount(+v.target.value)}
                        />
                      </label>
                      <label>
                        조정
                        <input
                          type="number"
                          step="any"
                          name="adjust"
                          defaultValue={current?.adjustment ?? 0}
                        />
                      </label>
                      {isAL ? (
                        <>
                          <label>
                            개근·출근율 및 기부여 검토
                            <input type="checkbox" name="qualified" />
                          </label>
                          <label>
                            기존 원장 배분
                            <input
                              type="checkbox"
                              name="existing"
                              defaultChecked={linked.some((l) => l.year === year)}
                            />
                          </label>
                          <label>
                            배분한 기사용 일수
                            <input
                              type="number"
                              step="any"
                              name="opening"
                              defaultValue={current?.opening ?? 0}
                              readOnly={!!current}
                            />
                          </label>
                        </>
                      ) : (
                        <label>
                          유급
                          <input type="checkbox" name="paid" defaultChecked={current?.paid ?? true} />
                        </label>
                      )}
                      <label>
                        보류 사유
                        <input name="blocked" defaultValue={current?.blocked} />
                      </label>
                    </>
                  )}
                  {dialog === '수정' && current?.conversion && (
                    <label>
                      전환 취소 · 급여 재계산 필요
                      <input type="checkbox" name="revoke" />
                    </label>
                  )}
                  {kind === '보상휴가' && (
                    <label>
                      전환 근로
                      <select name="code" defaultValue={current?.conversion?.code}>
                        <option value="P120">연장</option>
                        <option value="P121">야간</option>
                        <option value="P122">휴일 · 8시간 초과 포함</option>
                      </select>
                    </label>
                  )}
                  {(kind === '보상휴가' || dialog === '휴일대체') && (
                    <label>
                      대표 서면합의일
                      <input type="date" name="agreement" defaultValue={current?.conversion?.agreement} />
                    </label>
                  )}
                </>
              )}
              <label>
                처리 사유
                <input value={reason} onChange={(v) => why(v.target.value)} />
              </label>
              {!['사용', '이력'].includes(dialog) && (
                <label>
                  근거 · 증빙번호
                  <input value={proof} onChange={(v) => doc(v.target.value)} />
                </label>
              )}
            </div>
            {dialog === '이력' ? (
              <>
                {current?.conversion && (
                  <p>
                    가산 포함 {current.conversion.hours}시간 중 {current.conversion.converted}시간 전환 · 임금
                    잔여 {round(current.conversion.hours - current.conversion.converted)}시간 · 배율{' '}
                    {current.conversion.rate} · 합의 {current.conversion.agreement}
                  </p>
                )}
                {current?.close && (
                  <p>
                    지급의무 {current.close.obligation} · {current.close.basis} · {current.close.hours}시간 ×{' '}
                    {current.close.hourly.toLocaleString()}원 → {current.close.amount.toLocaleString()}원 ·{' '}
                    {current.close.by} · {current.close.reason}
                  </p>
                )}
                {current?.uses.map((u) => (
                  <p key={u.id}>
                    {u.date} · {u.hours}시간 · {u.id}{' '}
                    <Button
                      type="button"
                      onClick={() => {
                        if (confirm('해당 사용 기록을 취소하시겠습니까?'))
                          void run(() => use(current, u.date))
                      }}
                    >
                      사용 취소
                    </Button>
                  </p>
                ))}
                {current?.history.map((h, i) => (
                  <p key={i}>
                    {h.at.slice(0, 10)} · {h.by} · {h.action}
                  </p>
                ))}
              </>
            ) : (
              <Button className="primary" type="submit">
                저장
              </Button>
            )}
            <p role="status">{msg}</p>
          </form>
        </Modal>
      )}
    </section>
  )
}
