import type { PayrollService } from '../payroll/payrollService'
import { downloadBlob } from '../attendance/attendanceFiles'

export const plans = [
  { name: 'Day 1', mode: 'Excel', codes: ['E00181', 'E00006'], offset: [0, 165000] },
  { name: 'Day 2', mode: 'LemonpAI', codes: ['E00282', 'E00027'], offset: [-185000, 0] },
  { name: 'Day 3', mode: 'LemonpAI', codes: ['E00023', 'E00067'], offset: [0, 245000] },
  { name: 'Day 4', mode: 'Excel', codes: ['E00044', 'E00088'], offset: [-225000, 0] },
]
export const fields = [
  '연간 차액',
  '최대 월',
  '해당 월 차액',
  '일할 증감',
  '정기상여',
  '과세수당',
  '연간 설명액',
  '잔여 차액',
  '후속 조치',
]
export const decisions = ['대조 완료', '기신고 이력 확인', '급여 원장 재검토', '미판정']
export type Raw = {
  id: string
  month: string
  gross: number
  exempt: number
  base: number
  paid: number
  reported: number
  bonus: number
  allow: number
}
export type Case = { id: string; months: Raw[]; agency: number }
export type EventRow = { at: number; label: string }
export type Run = {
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
export function solve(c: Case) {
  const diff = (m: Raw) => m.gross - m.exempt - m.reported
  const peak = c.months.reduce((a, b) => (Math.abs(diff(b)) > Math.abs(diff(a)) ? b : a))
  const gap = c.months.reduce((s, m) => s + m.gross - m.exempt, 0) - c.agency
  const explained = c.months.reduce((s, m) => s + m.paid - m.base + m.bonus + m.allow, 0)
  const left = gap - explained
  const unexplained = c.months.some((m) => m.gross - m.exempt !== m.paid + m.bonus + m.allow)
  const checkReport = c.months.some((m) => m.reported !== m.base) || Math.abs(left) > 10
  return [
    gap,
    Number(peak.month.slice(-2)),
    diff(peak),
    peak.paid - peak.base,
    peak.bonus,
    peak.allow,
    explained,
    left,
    unexplained ? decisions[2] : checkReport ? decisions[1] : decisions[0],
  ]
}
export function grade(r: Run) {
  return r.rows.map((c, j) =>
    solve(c).map((v, k) => (typeof v === 'number' ? parse(r.answers[j][k]) === v : r.answers[j][k] === v)),
  )
}
export function valid(r: Run) {
  return !!r.end && !r.aborted && !r.issue && grade(r).flat().every(Boolean)
}
export async function readCases(service: PayrollService, day: number): Promise<Case[]> {
  const plan = plans[day],
    raw: Raw[] = []
  const runs = (await service.runs()).filter((x) => x.period.startsWith('2025-') && x.status === 'PAID')
  if (runs.length !== 12 || new Set(runs.map((x) => x.period)).size !== 12)
    throw Error(
      '2025년 지급완료 12개월이 필요합니다. 기존 자료를 초기화하지 말고 기본 실습 환경을 사용하세요.',
    )
  for (const run of runs.sort((a, b) => a.period.localeCompare(b.period))) {
    const [entries, results] = await Promise.all([service.entries(run.id), service.results(run.id)])
    for (const e of entries.filter((x) => plan.codes.includes(x.employeeNumberSnapshot))) {
      const result = results.find((x) => x.employmentId === e.employmentId)
      if (!result) throw Error('급여 결과 누락')
      const a = result.appliedItemAmounts || {}
      const m = {
        id: e.employeeNumberSnapshot,
        month: run.period,
        gross: result.grossPay,
        exempt: result.nonTaxableEarnings,
        base: e.monthlyBasePay,
        paid: a.P101 ?? result.basePay,
        reported: e.employmentInsuranceBaseMonthly || e.healthBaseMonthly || e.monthlyBasePay,
        bonus: a.P130 ?? e.bonus ?? 0,
        allow: a.P138 ?? e.taxableAllowance ?? 0,
      }
      if (![m.gross, m.exempt, m.base, m.paid, m.reported, m.bonus, m.allow].every(Number.isFinite))
        throw Error(`${m.id} · ${m.month} 급여 금액이 누락되었거나 올바르지 않습니다. 급여 조회에서 확인하세요.`)
      raw.push(m)
    }
  }
  return plan.codes.map((id, i) => {
    const months = raw.filter((m) => m.id === id)
    if (
      ![6, 8, 10, 12].includes(months.length) ||
      raw.length !== 18 ||
      new Set(months.map((m) => m.month)).size !== months.length
    )
      throw Error('과제의 가상 직원 또는 지급 월이 달라졌습니다. 기본 실습 환경에서 다시 시작하세요.')
    return { id, months, agency: months.reduce((s, m) => s + m.reported, 0) + plan.offset[i] }
  })
}
export async function workbook(r: Run, answer = false) {
  const { default: Excel } = await import('exceljs'),
    book = new Excel.Workbook()
  function sheet(name: string, header: string[], rows: (string | number)[][]) {
    const s = book.addWorksheet(name)
    s.views = [{ state: 'frozen', ySplit: 1 }]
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
  const p = plans[r.day],
    all = r.rows.flatMap((c) => c.months).sort((a, b) => a.month.localeCompare(b.month))
  if (answer)
    sheet(
      '제출 대조표',
      ['사번', ...fields],
      r.rows.map((c, i) => [
        c.id,
        ...r.answers[i].map((x, j) => (j === 8 ? x : Number.isSafeInteger(parse(x)) ? parse(x) : '미응답')),
      ]),
    )
  else {
    sheet(
      '공단비교',
      ['사번', '공단 산재 보수총액', '공단 고용 보수총액'],
      r.rows.map((c) => [c.id, c.agency, c.agency]),
    )
    if (p.mode === 'Excel') {
      sheet(
        '급여대장',
        ['사번', '귀속월', '총지급', '비과세', '기준급여', '지급 기본급', '정기상여', '과세수당'],
        all.map((m) => [m.id, m.month, m.gross, m.exempt, m.base, m.paid, m.bonus, m.allow]),
      )
      sheet(
        '신고이력',
        ['사번', '귀속월', '기신고 보수월액'],
        [...all].reverse().map((m) => [m.id, m.month, m.reported]),
      )
    }
  }
  const bytes = await book.xlsx.writeBuffer()
  downloadBlob(
    new Blob([bytes as BlobPart], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
    p.name + '_' + (answer ? '제출대조표' : p.mode === 'Excel' ? 'Excel원자료' : '공단비교') + '.xlsx',
  )
}
