import { useState, useEffect, useMemo, type ReactNode } from 'react'
import { ArrowRight, ExternalLink, Files, UserRound } from 'lucide-react'
import { Button } from '../../components/ui/button'
import { NativeSelect } from '../../components/ui/native-select'
import type { EmployeeView } from '../../domain/types'
import { seoulDate } from '../payroll/companyInfo'
import type { Letter } from './model'
import type { LetterRepository } from './repository'
import { DirectoryFilters } from './Roster'
import {
  blankFilter,
  byName,
  groupLetters,
  linked,
  matches,
  newestFirst,
  retention,
  type Member,
} from './register'

const states = ['초안', '서명 대기', '교부 대기', '교부 완료']
export function progress(d?: Letter) {
  return !d
    ? '미작성'
    : d.phase === '초안'
      ? '초안'
      : !d.signedOn
        ? '서명 대기'
        : !d.issuedOn
          ? '교부 대기'
          : '교부 완료'
}
type Row = { person: Member; doc?: Letter; attached: boolean; count: number }
function registry(docs: Letter[], people: EmployeeView[], companyId: string, delivery: boolean) {
  const groups = groupLetters(docs)
  const result: Row[] = []
  const seen = new Set<string>()
  const replaced = new Set(docs.map((d) => d.previous))
  for (const e of people) {
    const all = groups.get(e.employmentId)?.filter((d) => linked(d, e, companyId)) ?? []
    all.forEach((d) => seen.add(d.id))
    if (delivery && !all.length && e.employmentType !== 'DISPATCH')
      result.push({ person: e, attached: false, count: 0 })
    const latest = all.find((d) => !replaced.has(d.id)) ?? all[0]
    for (const d of delivery ? (latest ? [latest] : []) : all)
      result.push({ person: e, doc: d, attached: true, count: all.length })
  }
  // History remains searchable without guessing a new employee from a reused name or number.
  for (const d of docs)
    if (!seen.has(d.id)) {
      const s = d.source
      result.push({
        person: {
          name: s.worker,
          employeeNumber: s.number,
          employmentId: s.employmentId,
          personId: s.personId,
          hireDate: s.hire,
          employmentType: s.type,
          terminationDate: null,
          organizationId: '',
          organizationName: '연결 확인',
          job: s.job,
          grade: '',
        },
        doc: d,
        count: 1,
        attached: false,
      })
    }
  return result.sort(
    (a, b) => byName(a.person, b.person) || (a.doc && b.doc ? newestFirst(a.doc, b.doc) : 0),
  )
}
export function Registry({
  employees,
  companyId,
  repo,
  docs,
  scope,
  pin,
  delivery,
  history,
  begin,
  open,
  openEmployee,
  onCompareSync,
  syncRevision = 0,
  children,
}: {
  employees: EmployeeView[]
  companyId: string
  repo: LetterRepository
  docs: Letter[]
  scope: string
  pin: (id: string) => void
  delivery: boolean
  history: (id: string) => void
  begin: (employee?: EmployeeView) => void
  open: (d: Letter) => void
  openEmployee: (id: string) => void
  onCompareSync?: (d: Letter) => void
  syncRevision?: number
  children: ReactNode
}) {
  const [filter, set] = useState(blankFilter),
    [state, select] = useState(''),
    [year, yearOf] = useState(''),
    [employment, setEmployment] = useState('')
  const [comparison, compare] = useState<Map<string, readonly string[]>>()
  const today = seoulDate()
  const pinned = employees.find((e) => e.employmentId === scope)
  const rows = useMemo(
    () => registry(docs, employees, companyId, delivery),
    [employees, companyId, docs, delivery],
  )
  useEffect(() => {
    let active = true
    compare(undefined)
    void repo
      .compareSources(rows.flatMap((r) => (r.doc && r.attached ? [r.doc] : [])))
      .then((map) => {
        if (active) compare(map)
      })
      .catch(() => {
        if (active) compare(new Map())
      })
    return () => {
      active = false
    }
  }, [repo, rows, syncRevision])
  const scoped = rows.filter(
    ({ person: e, attached }) =>
      !scope ||
      (attached && scope === e.employmentId) ||
      (!attached && !pinned && scope === e.employmentId),
  )
  const base = scoped.filter(({ person: e, doc: d }) => {
    const former = !!e.terminationDate && e.terminationDate <= today
    return (
      (!year || d?.terms.start.startsWith(year)) &&
      (!employment || (employment === '퇴직' ? former : !former)) &&
      matches(e, { ...filter, q: '' }) &&
      [e.name, e.employeeNumber, d?.source.worker, d?.source.number, d?.terms.title]
        .join(' ')
        .toLowerCase()
        .includes(filter.q.trim().toLowerCase())
    )
  })
  const display = base.filter((r) => !state || progress(r.doc) === state)
  const availableYears = [...new Set(docs.map((d) => d.terms.start.slice(0, 4)))].sort().reverse()
  function clear() {
    set(blankFilter)
    select('')
    yearOf('')
    setEmployment('')
  }
  return (
    <div className="studioShelf">
      <div className="studioHeading">
        <h3>{delivery ? '직원별 교부 현황' : '근로계약서 관리'}</h3>
        <div className="registryOptions">
          {scope && (
            <Button
              variant="outline"
              onClick={() => {
                pin('')
                clear()
              }}
            >
              {pinned?.name} · {pinned?.employeeNumber} ×
            </Button>
          )}
          {!delivery && (
            <NativeSelect
              aria-label="근로 시작 연도"
              value={year}
              onChange={(e) => yearOf(e.target.value)}
            >
              <option value="">전체 연도</option>
              {availableYears.map((y) => (
                <option key={y} value={y}>
                  {y}년
                </option>
              ))}
            </NativeSelect>
          )}
          <NativeSelect
            aria-label="재직 구분"
            value={employment}
            onChange={(e) => setEmployment(e.target.value)}
          >
            <option value="">재직·퇴직 전체</option>
            <option>재직</option>
            <option>퇴직</option>
          </NativeSelect>
        </div>
      </div>
      {delivery && (
        <p className="registerHint">
          직원별 최근 적용일의 문서 한 건을 표시합니다. 초안과 적용 예정 건을 포함하며, 이전 문서는
          이력에서 볼 수 있습니다.
        </p>
      )}
      <div className="studioStats" data-count={delivery ? 6 : 5}>
        {['', ...(delivery ? ['미작성'] : []), ...states].map((label) => (
          <button
            key={label}
            aria-pressed={state === label}
            onClick={() => select(label === state ? '' : label)}
          >
            {label || (delivery ? '전체 직원' : '전체 문서')}
            <strong>{base.filter((r) => !label || progress(r.doc) === label).length}</strong>
          </button>
        ))}
      </div>
      <DirectoryFilters
        people={employees}
        filter={filter}
        set={(f) => {
          if (f === blankFilter) clear()
          else set(f)
        }}
        contracts
      />
      {children}
      {display.length ? (
        <div className="registryBody">
          <div className="studioTable tableWrap">
            <table aria-label={delivery ? '교부 대상자 명단' : '근로계약서 조회'} data-freeze-index="0">
              <thead>
                <tr>
                  {[
                    '성명 · 사번',
                    '계약서',
                    '진행 상태',
                    '직원 서명',
                    '교부일 · 방법',
                    '직원관리',
                    '보존 기한',
                    delivery ? '이력' : '근로 시작일',
                  ].map((v) => (
                    <th key={v}>{v}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {display.map(({ person: e, doc: d, attached, count }) => {
                  const active = employees.find(
                    (p) => p.employmentId === e.employmentId && p.personId === e.personId,
                  )
                  const diff = d && comparison?.get(d.id)
                  return (
                    <tr key={d?.id ?? 'missing:' + e.employmentId}>
                      <td>
                        <strong>{d?.source.worker ?? e.name}</strong> ·{' '}
                        {d?.source.number ?? e.employeeNumber}
                        <small>
                          {e.organizationName} · {e.grade}
                        </small>
                      </td>
                      <td>
                        {d ? (
                          <>
                            <button className="studioLink" onClick={() => open(d)}>
                              {d.phase === '초안' ? '열기' : '원문 조회'}
                              <ArrowRight size={13} />
                            </button>
                            <small className="registerTitle" title={d.terms.title}>
                              {d.previous ? '변경 · ' : ''}
                              {d.terms.title}
                            </small>
                          </>
                        ) : (
                          <Button variant="outline" size="sm" onClick={() => begin(active)}>
                            작성
                          </Button>
                        )}
                      </td>
                      <td>
                        <span className="studioBadge" data-done={!!d?.issuedOn}>
                          {progress(d)}
                        </span>
                        {delivery && d && (
                          <small>
                            {d.terms.start}
                            {d.terms.start > today ? ' 예정' : ''}
                          </small>
                        )}
                      </td>
                      <td>
                        {d?.signedOn ?? '미서명'}
                        {d?.signedOn && <small>{d.hasSignedCopy ? '서명본 보관' : '서명일 기록'}</small>}
                      </td>
                      <td>
                        {d?.issuedOn ?? '미교부'}
                        {d?.issuedOn && <small>{d.via}</small>}
                      </td>
                      <td>
                        {!d ? (
                          '—'
                        ) : !attached ? (
                          '연결 확인'
                        ) : (
                          <>
                            <button className="studioLink" onClick={() => openEmployee(e.employmentId)}>
                              {d.text ? '문서 반영' : '초안 · 미반영'}
                              <ExternalLink size={12} />
                            </button>
                            {d.text &&
                              (!diff ? (
                                <small>{comparison ? '원장 확인 실패' : '원장 확인 중'}</small>
                              ) : diff.length ? (
                                <>
                                  {onCompareSync && (
                                    <button
                                      type="button"
                                      className="studioLink"
                                      onClick={() => onCompareSync(d)}
                                    >
                                      비교·승인 반영 ({diff.length}건)
                                    </button>
                                  )}
                                  <details>
                                    <summary>원장 대조 필요</summary>
                                    <small className="registerDetails">{diff.join(' · ')}</small>
                                  </details>
                                </>
                              ) : (
                                <small>대조 항목 일치</small>
                              ))}
                          </>
                        )}
                      </td>
                      <td>
                        {!d?.text ? '—' : retention(attached ? e.terminationDate : undefined, today)}
                        {attached && e.terminationDate && <small>퇴직일 {e.terminationDate}</small>}
                      </td>
                      <td>
                        {delivery ? (
                          count && attached ? (
                            <button
                              className="studioLink"
                              aria-label={e.employeeNumber + ' 계약서 이력'}
                              onClick={() => history(e.employmentId)}
                            >
                              {count}건
                            </button>
                          ) : (
                            '—'
                          )
                        ) : (
                          d?.terms.start
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <p className="registerHint">
            직원관리의 첨부문서에 완료본을 표시합니다. 원장 대조는 계약 시작일(적용일) 기준이며, 상이
            항목은 비교·선택·승인 시 적용일에 맞춰 직원관리·근태·미지급 급여에 반영됩니다(기지급 급여 제외).
          </p>
        </div>
      ) : (
        <div className="studioEmpty">
          <Files size={32} />
          <h3>
            {!docs.length && !delivery
              ? '직원 정보로 근로계약서를 작성하세요'
              : '조건에 맞는 내역이 없습니다.'}
          </h3>
          {!docs.length && !delivery ? (
            <Button variant="outline" onClick={() => begin()}>
              <UserRound />
              직원 선택
            </Button>
          ) : (
            <Button variant="outline" onClick={clear}>
              모든 조건 해제
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
