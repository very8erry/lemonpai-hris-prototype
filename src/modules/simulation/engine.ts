import {
  practiceNotices,
  noticeRules,
  categoryFor,
  reference,
  type PracticeNotice,
} from './insurancePractice'
import type { PayrollService } from '../payroll/payrollService'
import { downloadBlob } from '../attendance/attendanceFiles'

export const plans = ['Excel', 'LemonpAI', 'LemonpAI', 'Excel'].map((mode, i) => ({
  name: 'Day ' + (i + 1),
  mode,
}))
export const fields = ['최초 발생월', '원인', '근거 자료', '최초 월 차이(원)', '후속 조치']
export const rules = [
  ['휴직 차감 누락', '인사·휴직', '급여 정정 검토'],
  ['연장수당 과다', '근태·수당', '급여 정정 검토'],
  ['상여 중복', '근태·수당', '급여 정정 검토'],
  ['비과세 분류 오류', '비과세 승인', '과세 구분 검토'],
  ['변경 신고 미반영', '보수 변경', '신고 이력 확인'],
  ['감면 적용 누락', '감면·고지', '보험료 공제 정정 검토'],
  ['수당 지급월 오류', '근태·수당', '귀속월 정정 검토'],
  ...noticeRules,
] as const
export const options = [
  Array.from({ length: 12 }, (_, i) => String(i + 1)),
  ...[0, 1, 2].map((k) => [...new Set(rules.map((x) => x[k]))].sort()),
]
options.splice(3, 0, [])
type Month = [number, number, number, number, number, number, number, number, number, number]
export type Case = {
  insuranceCase?: PracticeNotice
  id: string
  months: Month[]
  event?: number
  when?: number
  hire: string
  exit: string
}
export type EventRow = { at: number; label: string }
export type Run = {
  reviewed?: boolean
  day: number
  start: number
  end?: number
  form?: number
  rows: Case[]
  answers: string[][]
  events: EventRow[]
  issue: string
  aborted?: boolean
  note?: string
}
export const parse = (s: string) =>
  /^[+−-]?(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(s.trim())
    ? Number(s.trim().replaceAll(',', '').replace('−', '-'))
    : NaN

// Training-only copies. Keep the approval, payment, filing and notice as separate records.
export function evidence(c: Case) {
  return c.months.map(([month, gross, exempt, base, paid, bonus, allow, ot, ltc, reported]) => {
    const event = month === c.when ? c.event : undefined
    const period = '2025-' + String(month).padStart(2, '0')
    const leave = event === 0 || event === 7 ? Math.round(paid / 2) : 0
    const change = event === 4 || event === 8 ? Math.round(base * 0.05) : 0
    const reduction = event === 5 || event === 9 ? Math.floor((ltc * 0.3) / 10) * 10 : 0
    const approvedOT = event === 1 ? 60000 : 0
    const paidOT = event === 1 ? 90000 : 0
    const award = event === 2 || event === 10 ? Math.round(base / 4) : 0
    const bonusPaid = event === 2 ? award * 2 : award
    const shift = c.event === 6 ? (month === c.when ? 50000 : month === Number(c.when) + 1 ? -50000 : 0) : 0
    const due = shift ? 50000 : 0
    const extra = event === 3 ? 100000 : 0
    const approved = gross - leave + change + approvedOT + award + due + extra
    const payment = gross - (event === 0 ? 0 : leave) + change + paidOT + bonusPaid + due + shift + extra
    const filed = reported + (event === 4 ? 0 : change)
    const line = c.insuranceCase
    const notice = line?.billed ?? ltc - reduction
    const deduction = line?.deducted ?? (event === 5 ? ltc : notice)
    return {
      line,
      period,
      month,
      base,
      paid,
      bonus,
      allow,
      ot,
      reported,
      exempt,
      leave,
      change,
      approvedOT,
      paidOT,
      award,
      bonusPaid,
      shift,
      due,
      approvedExempt: exempt + extra,
      approved,
      payment,
      filed,
      notice,
      deduction,
      reduction,
      ltc,
      pending: event === 10 ? award : 0,
      draft: approved - exempt - extra + (filed - reported - change) - (event === 10 ? award : 0),
      paidBase: paid + change - (event === 0 ? 0 : leave),
    }
  })
}
type Evidence = ReturnType<typeof evidence>[number]
function finding(m: Evidence) {
  if (m.line) {
    const difference = m.deduction - m.notice
    if (!difference) return
    const [cause, source, action] = noticeRules.find((r) => r[0] === m.line!.cause)!
    return [String(m.month), cause, source, String(difference), action]
  }
  const differences = [
    m.paidBase - (m.paid + m.change - m.leave),
    m.paidOT - m.approvedOT,
    m.bonusPaid - m.award,
    m.exempt - m.approvedExempt,
    m.filed - (m.reported + m.change),
    m.deduction - m.notice,
    m.shift,
  ]
  const index = differences.findIndex((x) => x !== 0)
  if (index < 0) return
  const [cause, source, action] = rules[index]
  return [String(m.month), cause, source, String(differences[index]), action]
}
export function solve(c: Case) {
  for (const m of evidence(c)) {
    const answer = finding(m)
    if (answer) return answer
  }
  return fields.map(() => '')
}
export function grade(r: Run) {
  return r.rows.map((c, j) =>
    solve(c).map((x, k) =>
      k === 3 && x !== '' ? parse(r.answers[j][k]) === Number(x) : x === r.answers[j][k],
    ),
  )
}
export function valid(r: Run) {
  return !!r.end && !r.aborted && !r.issue && grade(r).flat().every(Boolean)
}
export async function readCases(service: PayrollService, day: number) {
  const people = new Map<string, Case>()
  const runs = (await service.runs())
    .filter((x) => x.period.startsWith('2025-') && x.status === 'PAID')
    .sort((a, b) => a.period.localeCompare(b.period))
  if (runs.length !== 12 || runs.some((r, i) => Number(r.period.slice(5)) !== i + 1))
    throw Error('2025년 지급완료 12개월을 확인하세요.')
  for (const run of runs) {
    const [entries, results] = await Promise.all([service.entries(run.id), service.results(run.id)])
    const lookup = new Map(results.map((x) => [x.employmentId, x]))
    for (const e of entries) {
      const id = e.employeeNumberSnapshot
      const result = lookup.get(e.employmentId)
      if (!result) throw Error(id + ' ' + run.period + ' 급여 결과 누락')
      const a = result.appliedItemAmounts || {}
      const c: Case = people.get(id) ?? { id, months: [], hire: e.hireDateSnapshot || '', exit: '' }
      const row: Month = [
        Number(run.period.slice(5)),
        result.grossPay,
        result.nonTaxableEarnings,
        e.monthlyBasePay,
        a.P101 ?? result.basePay,
        a.P130 ?? e.bonus ?? 0,
        a.P138 ?? e.taxableAllowance ?? 0,
        a.P120 ?? e.overtimePay ?? 0,
        result.longTermCareInsurance,
        e.employmentInsuranceBaseMonthly ?? e.monthlyBasePay,
      ]
      if (!row.every(Number.isFinite) || c.months.at(-1)?.[0] === row[0])
        throw Error(id + ' ' + run.period + ' 지급 자료 중복 또는 금액 누락')
      c.months.push(row)
      if (e.terminationDateSnapshot) c.exit = e.terminationDateSnapshot
      people.set(id, c)
    }
  }
  const rows = [...people.values()].sort((a, b) => a.id.localeCompare(b.id))
  const pool = rows.filter(
    (c) => c.months.length === 12 && c.months.every((m) => m[8] >= 1000 && m[4] === m[3] && m[3] > 0),
  )
  if (pool.length < 11)
    throw Error('연중 기준급여와 장기요양 공제 이력이 있는 실습 직원 11명 이상이 필요합니다.')
  for (let i = 0; i < 11; i++) {
    const c = pool[(day * 13 + Math.floor((i * pool.length) / 11)) % pool.length]
    c.event = i
    c.when = 1 + ((i * 7 + day * 3) % 11)
  }
  for (const { id, month, notice, hire, pay } of practiceNotices(day)) {
    if (people.has(id)) throw Error('실습 전용 사번 중복 ' + id)
    rows.push({
      id,
      hire,
      exit: '',
      insuranceCase: notice,
      months: [[month, pay, 0, pay, pay, 0, 0, 0, 0, pay]],
    })
  }
  return rows
}
export function summary(c: Case) {
  const ms = evidence(c)
  return {
    topic: c.insuranceCase?.category ?? (ms.some((m) => m.reduction) ? '장기요양 경감' : ''),
    group: c.insuranceCase
      ? categoryFor(c.insuranceCase.code)
      : ms.some((m) => m.reduction)
        ? '감면·면제·지원'
        : '',
    annual: ms.reduce((s, m) => s + m.payment - m.exempt - m.draft, 0),
    draft: ms.reduce((s, m) => s + m.draft, 0),
    flagged: ms
      .filter((m) => m.line || finding(m) || m.reduction || m.leave || m.change || m.award)
      .map((m) => m.month),
  }
}
export const headers = [
  [
    '급여대장',
    '총지급',
    '비과세',
    '지급 기본급',
    '정기상여',
    '과세수당',
    '연장수당',
    '검토 보험',
    '해당 보험 공제',
    '기타 지급·차감 합계',
  ],
  ['신고이력', '변경 전 신고월액', '반영 신고월액', '공단 비교 대상액(월)', '마감 후 승인 상여(다음 반영)'],
  [
    '인사·휴직',
    '입사일',
    '퇴사일',
    '변경 전 지급 기본급',
    '승인 인상액',
    '휴직 구분',
    '승인 차감액',
    '지급 예정 기본급',
  ],
  [
    '근태·수당',
    '기존 연장수당',
    '추가 승인 시간',
    '승인 시간당 금액',
    '승인 연장수당 합계',
    '승인 상여 합계',
    '승인 과세수당 합계',
  ],
  ['비과세 승인', '승인 비과세액', '지급 승인 총액', '보수 비교 기준액'],
  ['보수 변경', '기존 기준급여', '변경 승인액', '적용 시작', '적용 종료', '신고 예정월액'],
  [
    '감면·고지',
    '보험 구분',
    '검토 구분',
    '항목 코드',
    '적용 내역',
    '승인·자격·정산 근거',
    '적용월',
    '조정 전',
    '승인 조정액(±)',
    '공단 고지액',
    '급여 공제액',
  ],
]
export function records(c: Case, m: Evidence) {
  return [
    [
      m.payment,
      m.exempt,
      m.paidBase,
      m.bonus + m.bonusPaid,
      m.allow + m.due + m.shift,
      m.ot + m.paidOT,
      m.line?.insurance ?? '장기요양',
      m.deduction,
      m.payment - m.paidBase - m.bonus - m.bonusPaid - m.allow - m.due - m.shift - m.ot - m.paidOT,
    ],
    [m.reported, m.filed, m.draft, m.pending],
    [
      c.hire,
      c.exit,
      m.paid,
      m.change,
      m.line?.code === 'RED-NP-PARENTAL' ? '육아휴직' : m.leave ? '부분 유급휴직' : '',
      m.leave,
      m.paid + m.change - m.leave,
    ],
    [
      m.ot,
      m.approvedOT ? 2 : 0,
      m.approvedOT ? 30000 : 0,
      m.ot + m.approvedOT,
      m.bonus + m.award,
      m.allow + m.due,
    ],
    [m.approvedExempt, m.approved, m.approved - m.approvedExempt],
    [m.base, m.change, m.change ? m.period : '', m.change ? m.period : '', m.reported + m.change],
    [
      m.line?.insurance ?? '장기요양',
      m.line ? categoryFor(m.line.code) : m.reduction ? '감면·면제·지원' : '일반',
      m.line?.code ?? (m.reduction ? 'RED-LTC-30' : ''),
      m.line?.category ?? (m.reduction ? '장기요양 경감' : '해당 없음'),
      m.line?.basis ?? (m.reduction ? '30% 경감 승인' : ''),
      m.period,
      m.line?.before ?? m.ltc,
      m.line?.adjustment ?? -m.reduction,
      m.notice,
      m.deduction,
    ],
  ]
}
export async function workbook(r: Run, answer = false) {
  const { default: Excel } = await import('exceljs'),
    book = new Excel.Workbook()
  function sheet(name: string, header: string[], rows: (string | number)[][]) {
    const s = book.addWorksheet(name)
    s.views = [
      { state: 'frozen', ySplit: 1, xSplit: name === '검토 기준' ? 0 : header[1] === '귀속월' ? 2 : 1 },
    ]
    s.addRow(header)
    s.addRows(rows)
    s.autoFilter = { from: 'A1', to: { row: rows.length + 1, column: header.length } }
    s.columns.forEach((c, i) => (c.width = Math.max(17, header[i].length * 2 + 6)))
    s.eachRow((row, i) => {
      row.height = 22
      row.eachCell((c) => {
        if (typeof c.value === 'number') c.numFmt = '#,##0;[Red]-#,##0;0'
        c.font = { bold: i === 1, color: { argb: i === 1 ? 'FFFFFFFF' : 'FF183F39' } }
        c.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: i === 1 ? 'FF165E53' : i % 2 ? 'FFEAF4F0' : 'FFFFFFFF' },
        }
      })
    })
  }
  const p = plans[r.day]
  if (answer)
    sheet(
      '제출 대조표',
      ['사번', ...fields],
      r.rows.map((c, i) => [c.id, ...r.answers[i].map((x, k) => (k === 3 && x ? parse(x) : x))]),
    )
  else {
    sheet(
      '공단비교',
      ['사번', '공단 산재 보수총액', '공단 고용 보수총액'],
      r.rows.map((c) => {
        const { draft } = summary(c)
        return [c.id, draft, draft]
      }),
    )
    const data = r.rows.flatMap((c) =>
      evidence(c).map((m) => ({ id: c.id, period: m.period, values: records(c, m) })),
    )
    headers.forEach(([name, ...cols], i) =>
      sheet(
        name,
        ['사번', '귀속월', ...cols],
        data.map((d) => [d.id, d.period, ...d.values[i]]),
      ),
    )
    sheet(
      '검토 기준',
      ['분류', '실습 기준 및 확인 순서'],
      guide.map((x, i) => [i + 1, x]),
    )
    sheet('감면·면제 참고', ['항목 코드', '급여 설정 요율표 항목', '보험 구분'], reference)
    book.getWorksheet('감면·면제 참고')!.getColumn(2).width = 90
    book.getWorksheet('감면·고지')!.getColumn(7).width = 66
    book.getWorksheet('감면·고지')!.getColumn(5).width = 30
    const guideSheet = book.getWorksheet('검토 기준')!
    guideSheet.getColumn(2).width = 100
    guideSheet.getColumn(2).alignment = { wrapText: true, vertical: 'middle' }
    guideSheet.eachRow((row) => {
      row.height = 44
    })
    book.getWorksheet('감면·고지')!.properties.tabColor = { argb: 'FF146655' }
  }
  const bytes = await book.xlsx.writeBuffer()
  downloadBlob(
    new Blob([bytes as BlobPart], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
    p.name + '_' + (answer ? '제출대조표' : p.mode + '검토원자료') + '.xlsx',
  )
}
export const guide = [
  '2025년 지급완료 전 직원의 실습용 사본입니다. 공단 비교액과 승인 내역은 가상 자료이며 실제 신고용으로 사용하지 마세요.',
  '사번과 귀속월로 연결하세요. 총지급에서 비과세를 뺀 금액과 공단 비교액이 같아도 월별 지급·공제·신고를 확인하세요.',
  '기존 지급액은 검토 완료이며 마감 후 승인된 상여는 다음 반영 예정으로 봅니다. 추가 승인된 인상·휴직·연장·상여·수당과 지급 기본급, 항목별 금액을 대조하세요.',
  '보수 변경은 적용 기간의 신고 예정월액과 반영 신고월액을 비교하세요. 지급 기준과 신고 기준의 차이만으로 오류를 판단하지 마세요.',
  'SIM 사번은 별도 사업장·자격을 가정한 가상 단월 사례입니다. 검토 보험 한 항목의 확정 통지액을 사용하며 원장에 저장하지 않습니다.',
  '감면·고지에서 항목 코드와 근거를 확인하세요. 조정 전 금액에 승인 조정액을 더한 고지액과 급여대장의 해당 보험 공제액을 대조하세요.',
  '양수는 과다 공제, 음수는 과소 공제입니다. 일반 공제·정산에서도 중복 공제, 정산 환급, 고지 변경을 확인하세요.',
  '장기요양 실습 승인율은 30%이며 감면액의 10원 미만을 버립니다. 감면 전 금액에서 승인 감면액을 뺀 금액이 해당 월 고지액입니다.',
  '장기요양 감면은 승인 기간과 고지액을 급여 공제액과 비교하세요. 감면액을 보수총액에서 빼지 않습니다.',
  '오류만 등록하세요. 최초 월의 실제 지급·분류·신고·공제액에서 해당 승인액 또는 고지액을 뺀 차이를 부호와 함께 입력하세요.',
  '비과세는 실제 비과세액에서 승인 비과세액을 뺍니다. 월별 과세수당이 서로 상쇄되면 최초 발생월의 차이를 사용하세요.',
]
