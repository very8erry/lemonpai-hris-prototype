import type { PolicyDocument } from '../operations/operations'
import { workRuleSteps } from '../../infrastructure/db/workRulesSeed'

export const practices = [
  ['교대근로', '2주 단위 탄력적 근로시간제', '선택적 근로시간제', '해당 없음', '잘 모르겠음'],
  [
    '승급(호봉)',
    '가족수당',
    '상여금·성과급',
    '식비 직원 부담',
    '작업용품 직원 부담',
    '교육시설',
    '해당 없음',
  ],
]
export function toggleChoice(chosen: string[], item: string) {
  const exclusive = (s: string) => ['해당 없음', '잘 모르겠음'].includes(s)
  if (chosen.includes(item)) return chosen.filter((v) => v !== item)
  return exclusive(item) ? [item] : [...chosen.filter((v) => !exclusive(v)), item]
}

export type Check = {
  label: string
  law: string
  note: string
  evidence: string
  ok: boolean
  fix?: string
}
type Topic = [string, string, RegExp[], string?, string?]
// A keyword match locates evidence. It never certifies the legal adequacy of the clause.
const core: Topic[] = [
  [
    '근무시간·휴게·휴일·휴가',
    '1',
    [/시업|시작\s*시각|출근\s*시각/, /종업|종료\s*시각|퇴근\s*시각/, /휴게/, /휴일/, /휴가/],
  ],
  [
    '임금 결정·계산·지급',
    '2',
    [/임금/, /결정|책정/, /산정기간|계산기간|기산일/, /지급일|지급시기/, /지급방법|지급 방법|계좌/],
  ],
  ['퇴직', '4', [/퇴직|정년/]],
  ['퇴직급여·최저임금', '5', [/퇴직급여|퇴직금|퇴직연금/, /최저임금/]],
  ['모성 보호·일과 가정', '8', [/출산전후|출산휴가/, /육아휴직/]],
  ['안전과 보건', '9', [/안전/, /보건/]],
  [
    '근로자 특성에 따른 환경 개선',
    '9의2',
    [/(성별|연령|신체적 조건).{0,100}(작업|사업장|근무)환경|환경.{0,80}(신체적 조건|연령|성별)/],
    '성별·연령·신체적 조건을 고려한 환경 개선 조항을 확인하세요.',
    '회사는 근로자의 성별, 연령과 신체적 조건 등을 고려하여 작업환경을 점검하고 작업대, 설비, 이동 동선과 휴게시설을 개선한다.',
  ],
  ['업무상·업무 외 재해부조', '10', [/업무상\s*재해|산업재해/, /업무\s*외.{0,32}(부조|재해)/]],
  ['괴롭힘 예방·발생 시 조치', '11', [/괴롭힘/, /예방/, /조사/, /피해.*보호|보호조치/]],
  ['표창과 제재', '12', [/표창|포상/, /징계|제재/]],
  ['사업장 공통사항', '13', [/적용범위|적용 범위|전 직원|전체 근로자/]],
  ['의견청취·불이익 변경 동의', '94', [/과반수/, /의견/, /불리|불이익/, /동의/]],
]
const conditions: Record<string, [string, RegExp, RegExp, string]> = {
  교대근로: [
    '1',
    /교대근로|교대제|교대근무/,
    /교대제.{0,10}운영하지|교대.{0,8}없다/,
    '교대조별 시간·휴게와 근무표를 확인하세요.',
  ],
  '2주 단위 탄력적 근로시간제': [
    '1',
    /2주.{0,30}탄력|탄력.{0,30}2주/,
    /탄력.{0,12}운영하지/,
    '단순 유연근무와 구별해 단위기간 및 근로일별 시간을 적으세요.',
  ],
  '선택적 근로시간제': [
    '1',
    /선택적\s*근로시간/,
    /운영할 수 있|운영하지/,
    '도입 여부와 서면합의·정산기간을 확인하세요.',
  ],
  '승급(호봉)': [
    '2',
    /승급|호봉/,
    /자동승급을 보장하지|승급.{0,12}없다/,
    '승급 조건과 시기를 대조하세요.',
  ],
  가족수당: ['3', /가족수당/, /지급하지|없다|미지급/, '지급 대상·금액·계산 방법을 확인하세요.'],
  '상여금·성과급': ['5', /상여|성과급/, /지급하지|미지급/, '지급 요건과 계산·지급 시기를 확인하세요.'],
  '식비 직원 부담': [
    '6',
    /식비|식대/,
    /식비.{0,15}회사.{0,6}부담한다/,
    '식비 중 근로자가 부담하는 범위를 적으세요.',
  ],
  '작업용품 직원 부담': [
    '6',
    /작업용품|작업 용품|지정 장비/,
    /회사[가의]? 부담|회사에서 부담/,
    '회사 부담 장비와 직원 부담분을 구분하세요.',
  ],
  교육시설: ['7', /교육시설|교육 시설/, /두지 않|없다/, '시설과 이용 조건을 확인하세요.'],
}
export function bodyOnly(text: string) {
  const lines = text.split(/\r?\n/),
    toc = lines.findIndex((l) => l.trim() === '목차')
  const first = lines[toc + 1]?.trim()
  const start = toc >= 0 && first ? lines.findIndex((l, i) => i > toc + 1 && l.trim() === first) : -1
  return lines
    .slice(start < 0 ? 0 : start)
    .join('\n')
    .split(/^\s*(?:부칙|별표\s*1)\s*$/m)[0]
}
export function reviewRules(text: string, selected: string[], day: number): Check[] {
  const body = bodyOnly(text)
  let here = ''
  const lines = body.split('\n').map((line) => {
    const match = line.match(
      /^\s*(?:(?:법정·기본|300인\+ IT|회사보호)\s+)?(제\s*\d+\s*조(?:의\d+)?)(?:\s*\(([^)]+)\))?/,
    )
    if (match) here = match[1]
    return { line: line.trim(), here }
  })
  const cite = (pattern: RegExp) => {
    const found = lines.filter(({ line }) => pattern.test(line))
    return found.find(({ line }) => !line.endsWith(')')) ?? found[0]
  }
  const evidence = (re: RegExp) => {
    const hit = cite(re)
    return hit ? [hit.here, hit.line.slice(0, 138)].join(' · ') : ''
  }
  const checks: Check[] = core.map(([label, law, patterns, note, fix]) => {
    const ok = patterns.every((r) => r.test(body))
    return {
      label,
      law: law === '94' ? '제94조' : '제93조 ' + (law === '9의2' ? '제9호의2' : '제' + law + '호'),
      ok,
      note: ok
        ? '관련 표현을 찾았습니다.'
        : (note ?? '일부 표현을 찾지 못했습니다. 해당 조문을 대조하세요.'),
      evidence: evidence(patterns[0]),
      fix: ok ? undefined : fix,
    }
  })
  for (const label of selected) {
    const cond = conditions[label]
    if (!cond) continue
    const [law, pattern, conflict, note] = cond
    const section = lines.find((v) => v.here && v.line.endsWith(')') && pattern.test(v.line))
    const relevant = section ? lines.filter((v) => v.here === section.here && v !== section) : []
    const hit = relevant.find((v) => pattern.test(v.line)) ?? relevant[0] ?? cite(pattern)
    const ok = !!hit && !conflict.test(hit.line)
    checks.push({
      label,
      law: '사업장 선택 · ' + law + '호',
      ok,
      note: ok ? '관련 표현을 찾았습니다.' : note,
      evidence: hit ? [hit.here, hit.line.slice(0, 156)].join(' · ') : '',
    })
  }
  if (selected.includes('잘 모르겠음'))
    checks.push({
      label: '근무형태 미정',
      law: '사업장 선택',
      ok: false,
      note: '교대·탄력·선택근무의 실제 운영 여부를 확인하세요.',
      evidence: '',
    })
  const pay = /지급일.{0,22}매월\s*(\d{1,2})일/
  const payday = body.match(pay)
  checks.push({
    label: '회사 지급일',
    law: '급여 설정',
    ok: Number(payday?.[1]) === day,
    evidence: evidence(pay),
    note: '기준일은 매월 ' + day + '일입니다.',
  })
  const blanks = text.match(/\[(?:회사명|\s*)\]/g)
  checks.push({
    label: '회사명·시행일 등 빈칸',
    law: '문서 정보',
    ok: !blanks,
    evidence: blanks?.join(' · ') ?? '',
    note: blanks ? '입력되지 않은 표시를 채우세요.' : '기본 자리표시자 없음',
  })
  return checks.sort((a, b) => Number(a.ok) - Number(b.ok))
}

export type Clause = { id: string; name: string; body: string; on: boolean; custom?: boolean }
// Only explicitly tagged company topics may be detached. Keep general safeguards intact.
const companyTopics = [
  '생성형 AI 사용',
  '재택·원격·하이브리드 근무',
  '당직·온콜·장애대응',
  '겸업·이해상충',
  '수습',
  '성과개선지원',
]
const heading = /^\s*(?:(?:법정·기본|300인\+ IT|회사보호)\s+)?(?:제\s*\d+\s*(?:장|조)|부칙|별표\s*\d+)/
export function splitOptions(source: string) {
  const parts: Clause[] = []
  for (const line of source.split(/\r?\n/)) {
    const custom = line.match(/^\[추가 조항 · ([^\]]+)\]$/)
    if (custom) {
      parts.push({ id: 'part-' + parts.length, name: custom[1], on: true, body: '', custom: true })
      continue
    }
    if (!parts.length || heading.test(line)) {
      const option = companyTopics.find((t) => heading.test(line) && line.trim().endsWith('(' + t + ')'))
      parts.push({ id: 'part-' + parts.length, name: option ?? '', on: true, body: line })
    } else {
      const part = parts[parts.length - 1]
      part.body += (part.custom && !part.body ? '' : '\n') + line
    }
  }
  return parts
}
export function assemble(parts: Clause[]) {
  const included = parts.filter((p) => p.on)
  const extra = included
    .filter((p) => p.custom)
    .map((p) => '[추가 조항 · ' + p.name.trim() + ']\n' + p.body.trim())
  const base = included.filter((p) => !p.custom).map((p) => p.body)
  if (extra.length) {
    // A table of contents can also contain a standalone 부칙 label.
    let i = base.length - 1
    while (i >= 0 && !/^\s*부칙\s*$/.test(base[i])) i--
    base.splice(i < 0 ? base.length : i, 0, ...extra)
  }
  return base.join('\n')
}
// Align unchanged paragraphs without quadratic memory on a long imported file.
export function compareLines(before: string, after: string) {
  const a = before.split(/\r?\n/),
    b = after.split(/\r?\n/),
    positions = new Map<string, number[]>()
  b.forEach((s, i) => {
    if (!positions.has(s)) positions.set(s, [])
    positions.get(s)!.push(i)
  })
  const rows: { before: string; after: string; line: number }[] = []
  let x = 0,
    y = 0
  function add(i: number, j: number) {
    if (i !== x || j !== y)
      rows.push({ before: a.slice(x, i).join('\n'), after: b.slice(y, j).join('\n'), line: x + 1 })
    x = i + 1
    y = j + 1
  }
  for (let i = 0; i < a.length; i++) {
    const list = positions.get(a[i])
    if (!list) continue
    let lo = 0,
      hi = list.length
    while (lo < hi) {
      const mid = (lo + hi) >>> 1
      if (list[mid] < y) lo = mid + 1
      else hi = mid
    }
    if (lo < list.length) add(i, list[lo])
  }
  add(a.length, b.length)
  return rows
}
export function ruleDraft(
  title: string,
  contents: string,
  date: string,
  reason: string,
  source: string,
  original: string,
  choices: string[],
): PolicyDocument {
  if (!title.trim() || !contents.trim() || !reason.trim())
    throw Error('제목, 문서 본문과 변경 사유를 입력하세요.')
  return {
    id: crypto.randomUUID(),
    category: 'COMPANY_OPERATION',
    purpose: 'WORK_RULES',
    title: title.trim(),
    version: 1,
    effectiveDate: date,
    status: 'Draft',
    source,
    contents,
    reviewRequired: true,
    history: [
      {
        at: new Date().toISOString(),
        version: 1,
        contents: original,
        reason: reason.trim() + ' · ' + choices.join(' / '),
      },
    ],
    workflow: workRuleSteps.map((_, i) => ({
      id: i + 1,
      status: '대기',
      owner: '',
      dueDate: '',
      note: '',
    })),
  }
}
