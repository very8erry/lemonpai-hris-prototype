import { useState } from 'react'
import { CheckCheck, Search, X } from 'lucide-react'
import { Input } from '../../components/ui/input'
import { NativeSelect } from '../../components/ui/native-select'
import { Button } from '../../components/ui/button'
import { Textarea } from '../../components/ui/textarea'
import { employmentTypeLabel } from '../core-hr/labels'
import {
  blankFilter,
  changes,
  matches,
  selectResults,
  type Member,
  type Filters,
  type Change,
} from './register'
import type { Letter } from './model'

export function DirectoryFilters({
  people,
  filter,
  set,
  contracts = false,
}: {
  people: Member[]
  filter: Filters
  set: (f: Filters) => void
  contracts?: boolean
}) {
  const teams = new Map(
    people.filter((e) => e.organizationId).map((e) => [e.organizationId, e.organizationName]),
  )
  function dropdown(key: 'organizationId' | 'job' | 'grade', label: string) {
    const values =
      key === 'organizationId'
        ? [...teams.keys()]
        : [...new Set(people.map((e) => e[key]).filter(Boolean))]
    const name = (v: string) => (key === 'organizationId' ? teams.get(v)! : v)
    return (
      <label>
        {label}
        <NativeSelect
          aria-label={label}
          value={filter[key]}
          onChange={(e) => set({ ...filter, [key]: e.target.value })}
        >
          <option value="">전체 {label}</option>
          {values
            .sort((a, b) => name(a).localeCompare(name(b), 'ko', { numeric: true }))
            .map((v) => (
              <option key={v} value={v}>
                {name(v)}
              </option>
            ))}
        </NativeSelect>
      </label>
    )
  }
  return (
    <div className={'directoryFilters' + (contracts ? ' contractFilters' : '')}>
      <label>
        {contracts ? '계약서 검색' : '직원 검색'}
        <span className="studioFind">
          <Search size={15} aria-hidden />
          <Input
            type="search"
            aria-label={contracts ? '계약서 검색' : '직원 검색'}
            value={filter.q}
            onChange={(e) => set({ ...filter, q: e.target.value })}
            placeholder={contracts ? '이름, 사번, 문서명' : '이름 또는 사번'}
          />
        </span>
      </label>
      {dropdown('organizationId', '팀')}
      {dropdown('job', '직무')}
      {dropdown('grade', '직급')}
      {!contracts && (
        <label>
          입사일 기준 (이전·당일)
          <Input
            type="date"
            value={filter.hiredBy}
            onChange={(e) => set({ ...filter, hiredBy: e.target.value })}
          />
        </label>
      )}
      <Button variant="outline" onClick={() => set(blankFilter)}>
        필터 해제
      </Button>
    </div>
  )
}

export type Candidate = Member & { why: string; prior?: Letter }
export function Roster({
  rows,
  targets,
  pick,
  busy,
  amend,
  initial = '',
}: {
  rows: Candidate[]
  targets: string[]
  pick: (ids: string[]) => void
  busy: boolean
  amend: boolean
  initial?: string
}) {
  const [filters, set] = useState({ ...blankFilter, q: initial })
  const [only, restrict] = useState(false)
  const selected = new Set(targets)
  const shown = rows.filter((e) => matches(e, filters) && (!only || selected.has(e.employmentId)))
  const available = shown.filter((e) => !e.why).map((e) => e.employmentId)
  const selectedShown = available.filter((id) => selected.has(id)).length
  const full = !!available.length && selectedShown === available.length
  function select(ids: string[], on: boolean) {
    const next = selectResults(targets, ids, on)
    pick(next)
    if (!next.length) restrict(false)
  }
  return (
    <div className="directoryPanel">
      <DirectoryFilters people={rows} filter={filters} set={set} />
      <div className="rosterBar">
        <b aria-live="polite">
          조회 {shown.length.toLocaleString()}명 <span>·</span> 선택 {targets.length.toLocaleString()}명
        </b>
        {targets.length > selectedShown && (
          <span>다른 조건에서 선택 {targets.length - selectedShown}명</span>
        )}
        <div>
          <Button
            variant="outline"
            disabled={busy || !available.length}
            onClick={() => select(available, !full)}
          >
            <CheckCheck />
            {full ? '조회 결과 선택 해제' : '조회 결과 전체 선택'}
          </Button>
          <Button
            variant="outline"
            aria-pressed={only}
            disabled={busy || !targets.length}
            onClick={() => {
              set(blankFilter)
              restrict(!only)
            }}
          >
            {only ? '전체 보기' : '선택만 보기'}
          </Button>
          <Button
            variant="outline"
            disabled={busy || !targets.length}
            onClick={() => select(targets, false)}
          >
            <X />
            전체 해제
          </Button>
        </div>
      </div>
      <div className="studioRoster" role="group" aria-label="근로계약 대상자">
        <div className="rosterLine rosterHead">
          <input
            aria-label="조회 결과 전체 선택"
            type="checkbox"
            disabled={busy || !available.length}
            checked={full}
            ref={(el) => {
              if (el) el.indeterminate = selectedShown > 0 && !full
            }}
            onChange={(e) => select(available, e.target.checked)}
          />
          <span>성명 · 사번</span>
          <span>팀</span>
          <span>직무</span>
          <span>직급</span>
          <span>입사일</span>
          <span>{amend ? '변경 원본' : '고용 형태'}</span>
        </div>
        {shown.map((e) => (
          <label className="rosterLine" key={e.employmentId} aria-disabled={!!e.why}>
            <input
              type="checkbox"
              disabled={busy || !!e.why}
              checked={selected.has(e.employmentId)}
              onChange={(event) => select([e.employmentId], event.target.checked)}
            />
            <span>
              <strong>{e.name}</strong> <small>{e.employeeNumber}</small>
            </span>
            <span>{e.organizationName}</span>
            <span>{e.job}</span>
            <span>{e.grade}</span>
            <span>{e.hireDate}</span>
            <span className={e.why ? 'unavailable' : ''}>
              {e.why || e.prior?.terms.start || employmentTypeLabel[e.employmentType]}
            </span>
          </label>
        ))}
        {!shown.length && <p className="rosterBlank">조건에 맞는 직원이 없습니다.</p>}
      </div>
      {amend && (
        <p>
          변경할 수 있는 완료본이 있는 직원만 선택할 수 있습니다. 초안이 있으면 계약서 목록에서 먼저
          확인하세요.
        </p>
      )}
    </div>
  )
}

export function BatchEditor({
  people,
  date,
  change,
  set,
}: {
  people: Candidate[]
  date: string
  change?: Change
  set: (change: Change) => void
}) {
  return (
    <>
      <div className="studioIntro">
        <h3>
          {people.length}명 · {change ? '변경 계약' : '신규 계약'} 검토
        </h3>
        <p>
          {date} 적용 · 직원별 초안을 저장합니다. 서명과 교부는 각 계약서를 검토하고 완료한 뒤 기록합니다.
        </p>
      </div>
      {change && (
        <div className="batchFields">
          <label>
            변경 항목
            <NativeSelect
              aria-label="변경 항목"
              value={change.key}
              onChange={(e) => set({ ...change, key: e.target.value as Change['key'], value: '' })}
            >
              {Object.entries(changes).map(([key, label]) => (
                <option value={key} key={key}>
                  {label}
                </option>
              ))}
            </NativeSelect>
          </label>
          {change.key === 'clause' && (
            <label>
              특약명
              <Input
                value={change.clauseTitle}
                onChange={(e) => set({ ...change, clauseTitle: e.target.value })}
              />
            </label>
          )}
          <label>
            변경 사유
            <Input value={change.reason} onChange={(e) => set({ ...change, reason: e.target.value })} />
          </label>
          <label>
            공통 변경 내용
            <Textarea value={change.value} onChange={(e) => set({ ...change, value: e.target.value })} />
          </label>
        </div>
      )}
      <div className="studioTable tableWrap">
        <table aria-label="초안 저장 대상">
          <thead>
            <tr>
              <th>성명 · 사번</th>
              <th>팀 · 직무 · 직급</th>
              <th>입사일</th>
              {change && (
                <>
                  <th>원본 적용일</th>
                  <th>변경 전</th>
                  <th>변경 후</th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {people.map((e) => (
              <tr key={e.employmentId}>
                <td>
                  {e.name} · {e.employeeNumber}
                </td>
                <td>
                  {e.organizationName} · {e.job} · {e.grade}
                </td>
                <td>{e.hireDate}</td>
                {change && (
                  <>
                    <td>{e.prior?.terms.start}</td>
                    <td className="batchText">
                      {change.key === 'clause' ? '추가 예정' : e.prior?.terms[change.key]}
                    </td>
                    <td className="batchText">{change.value || '—'}</td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}
