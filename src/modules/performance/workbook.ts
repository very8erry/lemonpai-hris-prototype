import {
  active,
  blank,
  check,
  finalScore,
  type Actor,
  type Round,
  type Review,
  type Subject,
  type Mark,
} from './model'
import { achievement, reviewerScore, validateGoals } from './scoring'
import { scopeView } from './workflow'
import { downloadBlob } from '../attendance/attendanceFiles'

const version = 'LEMON-REVIEW-1'
const fields = [
  '양식버전',
  '회차ID',
  '기준버전',
  '평가명',
  '평가자 사번',
  '역할',
  '대상 사번',
  '성명',
  '유형',
  '항목ID',
  '평가항목',
  '평가 기준',
  '구분',
  '수준·점수',
  '평가 근거',
]
type Row = { s: Subject; v: Review; group: 'goals' | 'skills'; key: string; cells: (string | number)[] }
function layout(r: Round, a: Actor, by: string, numbers: Map<string, string>) {
  check(
    r.phase === 2 &&
      by &&
      numbers.get(by) &&
      (a.role === '인사담당자' || (a.role === '평가자' && a.id === by)),
    '해당 평가자의 진행 중인 회차만 가능합니다.',
  )
  const out: Row[] = []
  for (const s of active(r)) {
    const v = s.reviews.find((x) => x.by === by && !x.submitted)
    if (!v) continue
    const push = (group: Row['group'], key: string, name: string, hint: string) => {
      const m = v[group][key] ?? blank()
      out.push({
        s,
        v,
        group,
        key,
        cells: [
          version,
          r.id,
          r.policy.version,
          r.name,
          numbers.get(by)!,
          v.role,
          s.person.number,
          s.person.name,
          group === 'skills' ? '역량' : '성과',
          key,
          name,
          hint,
          m.state,
          m.value ?? '',
          m.reason,
        ],
      })
    }
    for (const g of s.goals)
      push(
        'goals',
        g.id,
        g.name,
        [
          g.actual ?? '미등록',
          g.unit,
          g.evidence,
          g.check,
          achievement(g, r.policy) === null ? '수기 0~' + r.policy.scale : '정량 자동 산출 · 점수 공란',
        ].join(' · '),
      )
    for (const q of s.checks) {
      const skill = r.catalog.skills.find((x) => x.code === q.code)!
      push('skills', q.code, skill.name, skill.bars.map((b, i) => i + 1 + '. ' + b).join('\n'))
    }
  }
  check(out.length, '미제출 평가표가 없습니다.')
  return out
}
async function workbook(headers: string[], rows: (string | number)[][], template = false) {
  const { default: Excel } = await import('exceljs')
  const book = new Excel.Workbook(),
    sheet = book.addWorksheet(template ? '평가입력' : '평가결과')
  sheet.views = [{ state: 'frozen', xSplit: template ? 0 : 2, ySplit: 1 }]
  sheet.addRow(headers)
  sheet.columns.forEach((c, i) => {
    c.width = template ? [20, 40, 30, 24, 16, 12, 16, 14, 10, 40, 28, 55, 16, 14, 36][i] : 20
  })
  sheet.getRow(1).eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } }
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF17423C' } }
  })
  rows.forEach((row) => {
    const item = sheet.addRow(row)
    if (template) {
      item.getCell(12).alignment = { wrapText: true, vertical: 'middle' }
      item.height = 88
      for (const n of [13, 14, 15])
        item.getCell(n).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE5F3EF' } }
      item.getCell(13).dataValidation = {
        type: 'list',
        formulae: ['"미평가,평가,해당 없음,평가 제외"'],
        showErrorMessage: true,
      }
    }
  })
  return book.xlsx.writeBuffer()
}
export function template(r: Round, a: Actor, by: string, numbers: Map<string, string>) {
  return workbook(
    fields,
    layout(r, a, by, numbers).map((x) => x.cells),
    true,
  )
}
export async function parseSheet(
  data: ArrayBuffer,
  r: Round,
  a: Actor,
  by: string,
  numbers: Map<string, string>,
) {
  const rows = layout(structuredClone(r), a, by, numbers)
  const { default: Excel } = await import('exceljs')
  const book = new Excel.Workbook()
  await book.xlsx.load(data)
  const sheet = book.worksheets[0]
  check(
    book.worksheets.length === 1 &&
      sheet.name === '평가입력' &&
      sheet.columnCount === fields.length &&
      fields.every((h, i) => sheet.getCell(1, i + 1).value === h),
    '양식 열 또는 버전 오류',
  )
  const items = new Map(rows.map((x) => [JSON.stringify(x.cells.slice(0, 12)), x]))
  check(items.size === rows.length, '사번·평가항목이 중복되었습니다.')
  const updated = new Map<string, { id: string; review: Review }>()
  check(sheet.rowCount === rows.length + 1, '누락된 행 또는 추가된 행이 있습니다.')
  for (let i = 2; i <= sheet.rowCount; i++) {
    const values = fields.map((_, n) => sheet.getCell(i, n + 1).value ?? '')
    const key = JSON.stringify(values.slice(0, 12)),
      item = items.get(key)
    check(item, i + '행 양식버전·회차·평가자·사번·기준 불일치 또는 중복')
    items.delete(key)
    const [state, note] = [values[12], values[14]]
    check(
      typeof state === 'string' &&
        ['평가', '해당 없음', '평가 제외'].includes(state) &&
        typeof note === 'string' &&
        note.trim(),
      i + '행 평가구분 또는 근거 누락',
    )
    const val = values[13]
    check(val === '' || (typeof val === 'number' && Number.isFinite(val)), i + '행 숫자만 입력하세요.')
    const { s, v, group, key: code } = item
    const automatic =
      group === 'goals' && achievement(s.goals.find((g) => g.id === code)!, r.policy) !== null
    check(
      state === '평가' && !automatic ? val !== '' : val === '',
      i + '행 자동 산출·제외 점수는 비우고 수기 점수만 입력하세요.',
    )
    v[group][code] = { state: state as Mark['state'], value: val === '' ? null : val, reason: note }
    updated.set(s.person.id, { id: s.person.id, review: v })
  }
  for (const { s, v } of rows) {
    validateGoals(r, s, true)
    reviewerScore(r, s, v)
  }
  return [...updated.values()]
}
export function results(r: Round, a: Actor) {
  check(
    (a.role === '위원회' || a.role === '인사담당자') && r.phase >= 4,
    '산출 후 담당자만 다운로드할 수 있습니다.',
  )
  return workbook(
    [
      '회차',
      '정책',
      '사번',
      '성명',
      '조직',
      '직무',
      '직급',
      '성과',
      '역량',
      '종합 원점수',
      '원등급',
      '조정 후',
      '등급',
      '검토 의견',
      '조정·정정 사유',
    ],
    scopeView(r, a)
      .filter((x) => x.original)
      .map((s) => {
        const p = s.person,
          f = finalScore(s)!
        return [
          r.name,
          r.policy.version,
          p.number,
          p.name,
          p.orgName,
          p.job,
          p.grade,
          f.performance,
          f.competency,
          s.original!.total,
          s.original!.grade,
          f.total,
          f.grade,
          s.reviewed ?? '',
          s.changes
            .filter((x) => x.approvedBy)
            .map((x) => x.reason)
            .join(' / '),
        ]
      }),
  )
}
export const download = (blob: ArrayBuffer, name: string) =>
  downloadBlob(
    new Blob([blob], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    name + '.xlsx',
  )
