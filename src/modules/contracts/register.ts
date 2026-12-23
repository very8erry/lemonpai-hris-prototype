import type { EmployeeView, Assignment, Organization } from '../../domain/types'
import { dateOK, startLetter, type Letter, type Source } from './model'
import { seoulDate } from '../payroll/companyInfo'

const korean = new Intl.Collator('ko', { numeric: true })
export type Member = Pick<
  EmployeeView,
  | 'employmentId'
  | 'personId'
  | 'name'
  | 'employeeNumber'
  | 'organizationName'
  | 'organizationId'
  | 'grade'
  | 'job'
  | 'hireDate'
  | 'terminationDate'
  | 'employmentType'
>
export const byName = (a: Member, b: Member) =>
  korean.compare(a.name, b.name) ||
  korean.compare(a.employeeNumber, b.employeeNumber) ||
  korean.compare(a.employmentId, b.employmentId)
export const newestFirst = (a: Letter, b: Letter) =>
  b.terms.start.localeCompare(a.terms.start) || b.updated.localeCompare(a.updated)
export function linked(d: Letter, e: Member | undefined, companyId: string) {
  return (
    !!e &&
    !!companyId &&
    d.source.companyId === companyId &&
    d.source.employmentId === e.employmentId &&
    d.source.personId === e.personId
  )
}
export function employeeFile(docs: Letter[], e: Member, companyId: string) {
  return docs.filter((d) => linked(d, e, companyId) && d.phase !== '초안' && !!d.text).sort(newestFirst)
}
// An end date on a fixed-term letter is not evidence that employment actually ended.
export function retention(exit: string | null | undefined, today = seoulDate()) {
  if (exit === undefined || (exit && !dateOK(exit))) return '종료일 확인'
  if (!exit || exit > today) return '근로관계 종료 후 3년'
  const year = Number(exit.slice(0, 4)) + 3
  const end = year + exit.slice(4)
  const until = dateOK(end) ? end : year + '-02-28'
  return until < today ? '기간 경과 · ' + until : until + '까지'
}
export const blankFilter = { q: '', organizationId: '', job: '', grade: '', hiredBy: '' }
export type Filters = typeof blankFilter
export function matches(e: Member, f: Filters) {
  return (
    (!f.organizationId || e.organizationId === f.organizationId) &&
    (!f.job || e.job === f.job) &&
    (!f.grade || e.grade === f.grade) &&
    (!f.hiredBy || e.hireDate <= f.hiredBy) &&
    [e.name, e.employeeNumber, e.organizationName, e.job, e.grade]
      .join(' ')
      .toLowerCase()
      .includes(f.q.trim().toLowerCase())
  )
}
export function selectResults(selected: string[], subset: string[], on: boolean) {
  const ids = new Set(selected)
  for (const id of subset)
    if (on) ids.add(id)
    else ids.delete(id)
  return Array.from(ids)
}
export function rosterAt(
  employees: EmployeeView[],
  assignments: Assignment[],
  orgs: Organization[],
  date: string,
) {
  if (!dateOK(date)) return []
  const orgNames = new Map(orgs.map((o) => [o.id, o.name]))
  const rows = new Map<string, Assignment | null>()
  for (const a of assignments)
    if (a.effectiveFrom <= date && (!a.effectiveTo || a.effectiveTo >= date))
      rows.set(a.employmentId, rows.has(a.employmentId) ? null : a)
  return employees
    .filter(
      (e) =>
        e.employmentType !== 'DISPATCH' &&
        e.hireDate <= date &&
        (!e.terminationDate || e.terminationDate >= date),
    )
    .map((e) => {
      const a = rows.get(e.employmentId)
      return {
        employmentId: e.employmentId,
        personId: e.personId,
        employeeNumber: e.employeeNumber,
        name: e.name,
        employmentType: e.employmentType,
        hireDate: e.hireDate,
        terminationDate: e.terminationDate,
        organizationId: a?.organizationId ?? '',
        organizationName: a ? (orgNames.get(a.organizationId) ?? '미지정') : '발령 확인',
        grade: a?.grade ?? '',
        job: a?.job ?? '',
        invalid: !a,
      }
    })
    .sort(byName)
}
export function groupLetters(docs: Letter[]) {
  const groups = new Map<string, Letter[]>()
  for (const d of docs) {
    if (!groups.has(d.source.employmentId)) groups.set(d.source.employmentId, [])
    groups.get(d.source.employmentId)!.push(d)
  }
  for (const rows of groups.values()) rows.sort(newestFirst)
  return groups
}

export const changes = {
  job: '담당 업무',
  location: '근무장소',
  extras: '수당 및 기타 임금',
  bonus: '상여금',
  method: '지급 방법',
  holiday: '휴일',
  annual: '연차 유급휴가',
  clause: '특약 추가',
}
export type Change = { key: keyof typeof changes; value: string; reason: string; clauseTitle: string }
export const blankChange: Change = { key: 'job', value: '', reason: '', clauseTitle: '' }
export function changeError(c: Change) {
  if (
    !Object.hasOwn(changes, c.key) ||
    !c.value.trim() ||
    !c.reason.trim() ||
    (c.key === 'clause' && !c.clauseTitle.trim())
  )
    return '변경 내용과 사유를 모두 입력하세요.'
  return ''
}
// Only one latest completed predecessor is safe to amend. A pending amendment is never overwritten.
export function eligible(docs: Letter[], date: string, amend: boolean): { why: string; prior?: Letter } {
  if (!amend) return { why: docs.some((d) => d.terms.start === date) ? '같은 시작일의 문서 있음' : '' }
  if (docs.some((d) => d.phase === '초안')) return { why: '작성 중인 초안 있음' }
  if (!docs.length) return { why: '기존 계약 없음' }
  const latest = [...docs].sort(newestFirst)[0].terms.start
  if (latest >= date) return { why: '기존 계약일 이후로 지정' }
  const parents = new Set(docs.map((d) => d.previous))
  const last = docs.filter((d) => d.terms.start === latest && !parents.has(d.id))
  if (last.length !== 1) return { why: '변경 원본 개별 확인' }
  const prior = last[0]
  if (prior.terms.fixed && prior.terms.end < date) return { why: '기간 만료 · 개별 확인' }
  return { why: '', prior }
}
export function amendment(prior: Letter, source: Source, change: Change) {
  const error = changeError(change)
  if (error) throw Error(error)
  if (
    prior.phase === '초안' ||
    !prior.text ||
    prior.source.employmentId !== source.employmentId ||
    prior.source.personId !== source.personId ||
    prior.source.companyId !== source.companyId
  )
    throw Error('기존 계약과 고용관계가 일치하지 않습니다.')
  const next = startLetter(source)
  next.previous = prior.id
  next.terms = {
    ...structuredClone(prior.terms),
    start: source.asOf,
    date: next.terms.date,
    contact: '',
    reason: change.reason.trim(),
    confirmed: false,
  }
  if (change.key === 'clause') {
    if (next.terms.additional.some((a) => a.name.trim() === change.clauseTitle.trim()))
      throw Error('이미 같은 이름의 특약이 있습니다.')
    next.terms.additional.push({ name: change.clauseTitle.trim(), body: change.value.trim(), on: true })
  } else next.terms[change.key] = change.value.trim()
  return next
}
