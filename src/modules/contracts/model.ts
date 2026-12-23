import type { EmploymentType } from '../../domain/types'
import { weekDays, contractHours, validateContract, type WorkContract } from '../attendance/workContract'
import { seoulDate } from '../payroll/companyInfo'

export interface Source {
  companyId: string
  employmentId: string
  personId: string
  number: string
  worker: string
  employer: string
  representative: string
  address: string
  phone: string
  hire: string
  exit: string | null
  type: EmploymentType
  location: string
  job: string
  annualSalary: number
  insurance: string
  payday: number
  work: WorkContract | null
  asOf: string
}
export type Extra = { name: string; body: string; on: boolean }
export type Terms = {
  title: string
  date: string
  start: string
  end: string
  fixed: boolean
  part: boolean
  job: string
  location: string
  days: string[]
  begin: string
  finish: string
  minutes: number
  pause: string
  rest: string
  unit: '월급' | '시급' | '일급'
  basic: number
  extras: string
  bonus: string
  formula: string
  period: string
  payday: number
  method: string
  holiday: string
  annual: string
  insurance: string
  contact: string
  additional: Extra[]
  reason: string
  confirmed: boolean
}
export type Phase = '초안' | '작성 완료' | '서명 확인' | '교부 확인'
export interface Letter {
  id: string
  rev: number
  source: Source
  terms: Terms
  phase: Phase
  previous?: string
  text?: string
  signedOn?: string
  hasSignedCopy?: true
  issuedOn?: string
  via?: string
  updated: string
}
export const extras: Extra[] = [
  {
    name: '재택근무',
    body: '재택근무 장소와 근무일은 당사자가 별도 협의하고, 실제 근로시간과 휴게시간을 기록한다.',
    on: false,
  },
  {
    name: '비밀유지',
    body: '업무상 알게 된 영업비밀을 보호한다. 법령에 따른 신고와 권리 행사를 제한하지 않는다.',
    on: false,
  },
  {
    name: '생성형 AI 사용',
    body: '승인된 도구만 사용하며 개인정보와 회사 기밀을 외부 서비스에 입력하지 않는다.',
    on: false,
  },
]
export const kor = (d: string) =>
  '일월화수목금토'[weekDays.indexOf(d as (typeof weekDays)[number])] ?? ''
const week = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN']
export const workWeek = week
export const won = (value: number) => value.toLocaleString('ko-KR') + '원'
export const dateOK = (d: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(d) &&
  Number.isFinite(Date.parse(d)) &&
  new Date(d).toISOString().slice(0, 10) === d
export function startLetter(source: Source, template?: Extra[]): Letter {
  const c = source.work
  const terms: Terms = {
    title: '근로계약서',
    start: source.asOf,
    end: source.type === 'REGULAR' ? '' : (source.exit ?? ''),
    date: seoulDate(),
    fixed: source.type !== 'REGULAR',
    part: c?.kind === 'PART_TIME' || !!c?.partTimeCompared,
    job: source.job,
    location: source.location,
    days: c?.workDays ?? [],
    begin: c?.startTime ?? '',
    finish: c?.endTime ?? '',
    minutes: c?.breakMinutes ?? 0,
    pause: c?.breakMinutes === 60 && c.startTime === '09:00' && c.endTime === '18:00' ? '12:00' : '',
    rest: c?.weeklyRestDay ?? '',
    unit: '월급',
    basic: Math.round(source.annualSalary / 12),
    extras: '없음',
    bonus: '없음',
    formula:
      '기본급은 월 정액으로 지급하고, 월 중 입·퇴사 시 재직 일수에 따라 일할 계산한다. 연장·야간·휴일근로수당은 실제 근로시간과 적용 가산율에 따라 별도로 지급한다.',
    period: '매월 1일부터 말일까지',
    payday: source.payday,
    method: '근로자 본인 명의 계좌로 이체',
    holiday: '주휴일과 공휴일·대체공휴일은 관계 법령에 따라 유급으로 부여한다.',
    annual: '근로기준법 제60조 등 관계 법령에 따라 연차 유급휴가를 부여한다.',
    insurance: source.insurance,
    contact: '',
    additional: structuredClone(template ?? extras),
    reason: '',
    confirmed: false,
  }
  return { id: crypto.randomUUID(), rev: 0, phase: '초안', updated: '', source, terms }
}
export function timeOf(t: string) {
  return Number(t.slice(0, 2)) * 60 + Number(t.slice(3))
}
export function endBreak(t: Terms) {
  const m = (timeOf(t.pause) + t.minutes) % 1440
  return [Math.floor(m / 60), m % 60].map((v) => String(v).padStart(2, '0')).join(':')
}
export function hours(t: Terms) {
  return contractHours({
    workDays: t.days,
    startTime: t.begin,
    endTime: t.finish,
    breakMinutes: t.minutes,
  } as WorkContract)
}
export function deltas({ source: s, terms: t }: Letter) {
  const c = s.work
  return [
    s.job !== t.job && '담당 업무',
    s.location !== t.location && '근무장소',
    t.fixed !== (s.type !== 'REGULAR') && '계약기간 구분',
    (t.unit !== '월급' || t.basic !== Math.round(s.annualSalary / 12)) && '연봉 환산액',
    s.payday !== t.payday && '지급일',
    s.insurance !== t.insurance && '사회보험',
    !c && '근무일정 없음',
    c &&
      [c.startTime, c.endTime, c.breakMinutes, c.weeklyRestDay, ...[...c.workDays].sort()].join('|') !==
        [t.begin, t.finish, t.minutes, t.rest, ...[...t.days].sort()].join('|') &&
      '근로시간·요일',
    c && t.part !== (c.kind === 'PART_TIME' || !!c.partTimeCompared) && '단시간 구분',
    c && c.to !== '9999-12-31' && (!t.end || t.end > c.to) && '근무조건 적용 종료일',
  ].filter(Boolean) as string[]
}
export function reviewLetter(l: Letter) {
  const { terms: t, source: s } = l,
    missing: string[] = []
  const has = (...values: string[]) => values.every((v) => typeof v === 'string' && v.trim())
  if (!has(s.worker, s.employer, s.representative, s.address, t.title))
    missing.push('회사·직원 정보와 문서명')
  if (
    !dateOK(t.date) ||
    !dateOK(t.start) ||
    t.start !== s.asOf ||
    t.start < s.hire ||
    (s.exit && t.start > s.exit) ||
    (t.fixed ? !dateOK(t.end) || t.end < t.start || (!!s.exit && t.end > s.exit) : !!t.end)
  )
    missing.push('고용기간 및 계약 시작·종료일')
  if (!has(t.job, t.location)) missing.push('근무장소와 담당 업무')
  try {
    const contract = {
      id: l.id,
      from: t.start,
      to: t.end || '9999-12-31',
      reason: '계약서',
      recordedAt: '',
      workDays: t.days,
      startTime: t.begin,
      endTime: t.finish,
      breakMinutes: t.minutes,
      weeklyRestDay: t.rest,
      weeklyPaidRestHours: 0,
      ordinaryMonthlyHours: 1,
      kind: 'STANDARD',
    } satisfies WorkContract
    validateContract(contract)
    const offset = (timeOf(t.pause) - timeOf(t.begin) + 1440) % 1440
    if (
      !Number.isInteger(t.minutes) ||
      t.minutes < 0 ||
      (t.minutes > 0 &&
        (!/^([01]\d|2[0-3]):[0-5]\d$/.test(t.pause) ||
          offset <= 0 ||
          offset + t.minutes >= Math.round(hours(t).spanHours * 60)))
    )
      throw Error()
  } catch {
    missing.push('근무요일·일별 시간·근무 중 휴게·주휴일')
  }
  if (
    !['월급', '시급', '일급'].includes(t.unit) ||
    !Number.isSafeInteger(t.basic) ||
    t.basic <= 0 ||
    !has(t.extras, t.bonus, t.formula)
  )
    missing.push('임금 구성·금액·계산방법')
  if (!Number.isInteger(t.payday) || t.payday < 1 || t.payday > 31 || !has(t.period, t.method))
    missing.push('임금 산정기간·지급일·지급방법')
  if (!has(t.insurance) || t.insurance.includes('확인 필요')) missing.push('사회보험 적용 여부')
  if (!has(t.holiday, t.annual)) missing.push('휴일·연차 유급휴가')
  if (t.additional.some((a) => a.on && (!has(a.name, a.body) || /\{\{.*?\}\}/.test(fill(a.body, l)))))
    missing.push('선택한 특약의 제목·내용·변수')
  if ((l.previous || deltas(l).length) && !t.reason.trim()) missing.push('변경·원천 차이 사유')
  if (!t.confirmed) missing.push('채용공고와 실제 합의한 임금·조건 대조 확인')
  return missing
}
export const fields = ['회사명', '성명', '업무', '근무장소', '시작일', '기본급'] as const
export function fill(body: string, l: Letter) {
  const s = l.source,
    t = l.terms,
    values = [s.employer, s.worker, t.job, t.location, t.start, won(t.basic)]
  return body.replace(/\{\{([^{}]+)\}\}/g, (whole, key) => values[fields.indexOf(key)] ?? whole)
}
export function paragraphs(l: Letter): [string, string][] {
  const { source: s, terms: t } = l,
    h = hours(t),
    duration = t.fixed ? t.start + ' ~ ' + t.end : t.start + '부터 기간의 정함이 없음'
  const span = t.begin + ' ~ ' + t.finish + (timeOf(t.finish) < timeOf(t.begin) ? ' (다음 날)' : '')
  const pause = t.minutes ? t.pause + ' ~ ' + endBreak(t) + ' (' + t.minutes + '분)' : '없음'
  const day = Number(h.dailyHours.toFixed(3)),
    weekly = Number(h.weeklyHours.toFixed(3))
  const days = week.filter((d) => t.days.includes(d)).map(kor)
  const timetable = t.part
    ? days.map((d) => d + '요일 ' + span + ' · ' + day + '시간').join('\n')
    : days.join('·') + '요일 ' + span
  const rows: [string, string][] = [
    ['계약기간', duration + (t.part ? ' · 단시간 근로' : '')],
    ['근무장소와 업무', t.location + ' · ' + t.job],
    [
      '소정근로시간과 휴게',
      timetable + '\n소정근로 1일 ' + day + '시간 · 1주 ' + weekly + '시간 / 근무일별 휴게 ' + pause,
    ],
    ['휴일과 휴가', '주휴일은 ' + kor(t.rest) + '요일로 정한다. ' + t.holiday + '\n' + t.annual],
    [
      '임금',
      '기본급 ' +
        t.unit +
        ' ' +
        won(t.basic) +
        '\n수당 및 기타 임금 ' +
        t.extras +
        '\n상여금 ' +
        t.bonus +
        '\n' +
        t.formula,
    ],
    [
      '지급 방법',
      t.period +
        ' · 매월 ' +
        t.payday +
        '일 지급 (해당일이 없는 달은 말일, 휴일이면 직전 영업일)\n' +
        t.method,
    ],
  ]
  if (t.insurance.trim()) rows.push(['사회보험', t.insurance])
  for (const x of t.additional) if (x.on) rows.push([x.name, fill(x.body, l)])
  rows.push([
    '계약서 교부와 이행',
    '사용자는 계약 체결 시 근로자에게 계약서 한 부를 교부한다. 양 당사자는 근로계약과 적용되는 취업규칙을 성실히 이행하고, 정하지 않은 사항은 관계 법령과 단체협약 등에 따른다.',
  ])
  return rows
}
export function renderText(l: Letter) {
  const { source: s, terms: t } = l
  return [
    t.title,
    s.employer + '(사용자)와 ' + s.worker + '(근로자)는 다음과 같이 근로계약을 체결한다.',
    ...paragraphs(l).map(([k, v], i) => '제' + (i + 1) + '조 (' + k + ')\n' + v),
    t.date,
    '사용자   ' +
      s.employer +
      '   ' +
      s.address +
      '\n대표자   ' +
      s.representative +
      '  (서명 또는 인)   ' +
      s.phone,
    '근로자   ' + s.worker + '  (서명 또는 인)' + (t.contact ? '\n' + t.contact : ''),
  ].join('\n\n')
}
