import { insuranceKinds, insuranceNames, resolveInsurance } from '../payroll/insuranceQualification'
import type {
  Address,
  SocialInsuranceProfile,
  Assignment,
  AttendanceSetting,
  Company,
  CompensationSnapshot,
  Employment,
  Person,
  SeedBundle,
  WorkSchedule,
  AuditLog,
} from '../../domain/types'
import { STORES as S } from '../../infrastructure/db/config'
import {
  getOneFromStore,
  requestToPromise as req,
  transactionDone,
} from '../../infrastructure/db/idbUtils'
import { resolveContract } from '../attendance/workContract'
import { defaultCompanyInfo, seoulDate } from '../payroll/companyInfo'
import {
  dateOK,
  renderText,
  reviewLetter,
  startLetter,
  type Letter,
  type Source,
  type Extra,
} from './model'

export const letterKey = 'employment-letters-v1'
export interface Book {
  id: typeof letterKey
  letters: Letter[]
}
const scopes = [
  S.company,
  S.persons,
  S.employments,
  S.assignments,
  S.compensations,
  S.attendanceSettings,
  S.workSchedules,
  S.socialInsuranceProfiles,
]
const single = <T>(rows: T[], label: string) => {
  if (rows.length > 1) throw Error(label + ' 자료가 중복됩니다. 직원 정보를 확인하세요.')
  return rows[0] as T | undefined
}
function effective<T extends Assignment | CompensationSnapshot>(rows: T[], at: string, label: string) {
  const row = single(
    rows.filter((r) => r.effectiveFrom <= at && (!r.effectiveTo || r.effectiveTo >= at)),
    label,
  )
  if (!row) throw Error(at + ' 기준 ' + label + ' 이력이 없습니다.')
  return row
}
async function readSource(tx: IDBTransaction, id: string, at: string): Promise<Source> {
  const get = <T>(k: string, key: string) => req<T | undefined>(tx.objectStore(k).get(key))
  const rows = <T>(k: string) => req<T[]>(tx.objectStore(k).index('byEmploymentId').getAll(id))
  const e = await get<Employment>(S.employments, id)
  if (!e || !e.companyId || e.employmentType === 'DISPATCH')
    throw Error('직접 고용된 직원과 소속 회사를 먼저 확인하세요.')
  if (!dateOK(at) || at < e.hireDate || (e.terminationDate && at > e.terminationDate))
    throw Error('직원의 재직 기간에 속하는 계약 시작일을 선택하세요.')
  const [company, p, assignments, salaries, settings, profiles] = await Promise.all([
    get<Company>(S.company, e.companyId),
    get<Person>(S.persons, e.personId),
    rows<Assignment>(S.assignments),
    rows<CompensationSnapshot>(S.compensations),
    rows<AttendanceSetting>(S.attendanceSettings),
    rows<SocialInsuranceProfile>(S.socialInsuranceProfiles),
  ])
  if (!company || !p) throw Error('회사 또는 인사 원장이 없습니다.')
  const info = { ...defaultCompanyInfo, name: company.name, ...company.reportingInfo }
  const a = effective(assignments, at, '직무'),
    salary = effective(salaries, at, '연봉'),
    setting = single(settings, '근무설정')
  const schedule = setting ? await get<WorkSchedule>(S.workSchedules, setting.workScheduleId) : undefined
  const snapshot = resolveInsurance(profiles, id, at)
  const insurance = insuranceKinds
    .map((k) => {
      const label = insuranceNames[k],
        q = snapshot.qualifications[k]
      if (snapshot.errors.some((err) => err.startsWith(label)) || !q || q.status === 'UNKNOWN')
        return label + ' 확인 필요'
      return label + (q.status === 'ELIGIBLE' ? ' 적용' : ' 제외')
    })
    .join(' · ')
  const work = resolveContract(setting, schedule, at)
  // A reason can include health information. The letter needs only the hours and period.
  return {
    insurance,
    companyId: e.companyId,
    employmentId: id,
    personId: e.personId,
    worker: p.fullName,
    number: e.employeeNumber,
    employer: info.name,
    representative: info.representative,
    address: info.address,
    phone: info.telephone,
    hire: e.hireDate,
    exit: e.terminationDate,
    type: e.employmentType,
    location: a.workLocation,
    job: a.job,
    annualSalary: salary.annualSalary,
    payday: info.defaultPayrollDay ?? 25,
    asOf: at,
    work: work
      ? { ...work, reason: '', kind: work.kind === 'PART_TIME' ? 'PART_TIME' : 'STANDARD' }
      : null,
  }
}

export function checkBook(book: Book, data: Pick<SeedBundle, 'company' | 'employments' | 'persons'>) {
  if (book?.id !== letterKey || !Array.isArray(book.letters))
    throw Error('근로계약서 백업 형식을 확인하세요.')
  const ids = new Set<string>()
  for (const doc of book.letters) {
    const s = doc.source,
      e = data.employments.find((v) => v.id === s.employmentId)
    if (
      !e ||
      !s.companyId ||
      e.companyId !== data.company.id ||
      s.companyId !== e.companyId ||
      s.personId !== e.personId ||
      !data.persons.some((p) => p.id === s.personId)
    )
      throw Error('계약서와 직원·회사 연결을 확인하세요.')
    if (
      !doc.id ||
      ids.has(doc.id) ||
      !Number.isInteger(doc.rev) ||
      doc.rev < 1 ||
      !['초안', '작성 완료', '서명 확인', '교부 확인'].includes(doc.phase)
    )
      throw Error('근로계약서 식별자·상태가 올바르지 않습니다.')
    ids.add(doc.id)
    if (
      doc.previous &&
      !book.letters.some(
        (d) =>
          d.id === doc.previous &&
          d.id !== doc.id &&
          d.phase !== '초안' &&
          d.source.employmentId === s.employmentId,
      )
    )
      throw Error('이전 계약서 연결을 확인하세요.')
    if (
      !Array.isArray(doc.terms.additional) ||
      !Array.isArray(doc.terms.days) ||
      !doc.terms.title.trim() ||
      (doc.phase === '초안'
        ? doc.text !== undefined
        : reviewLetter(doc).length > 0 || doc.text !== renderText(doc))
    )
      throw Error('근로계약서 내용과 저장 원본이 일치하지 않습니다.')
    if (
      (['서명 확인', '교부 확인'].includes(doc.phase) &&
        (!dateOK(doc.signedOn ?? '') || doc.signedOn! < doc.terms.date)) ||
      (doc.phase === '교부 확인' &&
        (!dateOK(doc.issuedOn ?? '') || doc.issuedOn! < doc.signedOn! || !doc.via?.trim()))
    )
      throw Error('계약서 서명·교부 이력을 확인하세요.')
  }
}
type Action =
  | { kind: '초안' | '작성 완료' }
  | { kind: '서명 확인' | '교부 확인'; at: string; via?: string }
export class LetterRepository {
  constructor(private db: IDBDatabase) {}
  async list() {
    const found = await getOneFromStore<Book>(this.db, S.meta, letterKey)
    return found?.letters ?? []
  }
  async contact(s: Source) {
    const tx = this.db.transaction([S.employments, S.persons, S.addresses], 'readonly')
    const emp = await req<Employment>(tx.objectStore(S.employments).get(s.employmentId))
    if (!emp || emp.personId !== s.personId || emp.companyId !== s.companyId)
      throw Error('직원 정보가 달라졌습니다.')
    const p = await req<Person>(tx.objectStore(S.persons).get(emp.personId))
    const addresses = await req<Address[]>(
      tx.objectStore(S.addresses).index('byPersonId').getAll(emp.personId),
    )
    const a = single(
      addresses.filter(
        (a) => a.effectiveStartDate <= s.asOf && (!a.effectiveEndDate || s.asOf <= a.effectiveEndDate),
      ),
      '주소',
    )
    return [a && '주소 ' + a.addressLine1 + ' ' + a.addressLine2, p?.mobile && '연락처 ' + p.mobile]
      .filter(Boolean)
      .join(' · ')
  }
  async source(id: string, date: string) {
    return readSource(this.db.transaction(scopes, 'readonly'), id, date)
  }
  private async commit(make: (tx: IDBTransaction, docs: Letter[]) => Promise<Letter[]>) {
    const tx = this.db.transaction([...scopes, S.meta, S.auditLogs], 'readwrite'),
      done = transactionDone(tx)
    try {
      const store = tx.objectStore(S.meta),
        book: Book = (await req(store.get(letterKey))) ?? { id: letterKey, letters: [] }
      const changes = await make(tx, book.letters)
      const ids = new Set(changes.map((d) => d.id))
      if (!ids.size || ids.size !== changes.length)
        throw Error('계약서 선택이 중복되거나 비어 있습니다.')
      const next = {
        id: letterKey,
        letters: [...changes, ...book.letters.filter((d) => !ids.has(d.id))],
      } satisfies Book
      store.put(next)
      for (const d of changes)
        tx.objectStore(S.auditLogs).add({
          id: crypto.randomUUID(),
          occurredAt: d.updated,
          actor: 'HR_ADMIN',
          action: 'EMPLOYMENT_LETTER',
          entityType: '근로계약서',
          entityId: d.id,
          detail: JSON.stringify({
            employmentId: d.source.employmentId,
            reason: d.phase,
            revision: d.rev,
          }),
        } satisfies AuditLog)
      await done
      return changes
    } catch (e) {
      try {
        tx.abort()
      } catch {}
      await done.catch(() => {})
      throw e
    }
  }
  async batch(ids: string[], date: string, template?: Extra[]) {
    return this.commit(async (tx, docs) => {
      if (new Set(ids).size !== ids.length) throw Error('선택된 직원이 중복됩니다.')
      return Promise.all(
        ids.map(async (id) => {
          const source = await readSource(tx, id, date)
          if (docs.some((d) => d.source.employmentId === id && d.terms.start === date))
            throw Error(source.number + ' 동일 시작일 계약서가 있습니다. 기존 문서를 열어 주세요.')
          return { ...startLetter(source, template), rev: 1, updated: new Date().toISOString() }
        }),
      )
    })
  }
  async save(input: Letter, action: Action) {
    const copy = structuredClone(input)
    const [letter] = await this.commit(async (tx, docs) => {
      const old = docs.find((d) => d.id === copy.id)
      if ((old?.rev ?? 0) !== copy.rev || (old && old.source.employmentId !== copy.source.employmentId))
        throw Error('다른 화면에서 변경되었습니다. 계약서 목록을 다시 여세요.')
      const result = { rev: copy.rev + 1, updated: new Date().toISOString() }
      if (action.kind === '서명 확인' || action.kind === '교부 확인') {
        if (!old || old.phase !== (action.kind === '서명 확인' ? '작성 완료' : '서명 확인'))
          throw Error('서명과 교부 순서를 확인하세요.')
        if (
          !dateOK(action.at) ||
          action.at < (old.signedOn || old.terms.date) ||
          action.at > seoulDate()
        )
          throw Error('실제 처리일과 처리 순서를 확인하세요.')
        if (action.kind === '교부 확인' && !action.via?.trim()) throw Error('교부 방법을 선택하세요.')
        return [
          {
            ...old,
            ...result,
            phase: action.kind,
            ...(action.kind === '서명 확인'
              ? { signedOn: action.at }
              : { issuedOn: action.at, via: action.via }),
          },
        ]
      }
      if ((old && old.phase !== '초안') || copy.phase !== '초안' || copy.text !== undefined)
        throw Error('작성 완료된 문서는 새 계약으로 변경하세요.')
      if (!copy.terms.title.trim()) throw Error('계약서 제목을 입력하세요.')
      const actual = await readSource(tx, copy.source.employmentId, copy.terms.start)
      if (JSON.stringify(actual) !== JSON.stringify(copy.source))
        throw Error('원천 정보 또는 시작일이 달라졌습니다. 직원 정보를 다시 불러오세요.')
      if (
        copy.previous &&
        !docs.some(
          (d) =>
            d.id === copy.previous &&
            d.source.employmentId === actual.employmentId &&
            d.phase !== '초안',
        )
      )
        throw Error('이전 계약서와 직원이 일치하지 않습니다.')
      if (
        !copy.previous &&
        docs.some(
          (d) =>
            d.id !== copy.id &&
            d.source.employmentId === actual.employmentId &&
            d.terms.start === actual.asOf,
        )
      )
        throw Error('동일 직원과 시작일의 계약서가 있습니다. 기존 문서에서 변경 계약을 작성하세요.')
      if (action.kind === '작성 완료') {
        const issues = reviewLetter(copy)
        if (issues.length) throw Error(issues.join(' · '))
        copy.text = renderText(copy)
      }
      return [{ ...copy, ...result, phase: action.kind }]
    })
    return letter
  }
}
