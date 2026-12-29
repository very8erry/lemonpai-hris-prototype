import { useEffect, useState } from 'react'
import type { PayrollService } from '../payroll/payrollService'
import { useWorkSchedule } from '../operations/useWorkSchedule'
import { WorkDetail } from '../operations/WorkDetail'
import type { CalendarEvent } from '../operations/operations'
import {
  workTemplates,
  addDays,
  type WorkStage,
  validDate,
} from '../operations/workSchedule'
import { seoulDate } from '../payroll/companyInfo'
import type { EmployeeView, YearEndTaxCase } from '../../domain/types'
import { defaultYearEndRequirements } from '../payroll/yearEndDocuments'
import { Button } from '../../components/ui/button'
import { ScrollTable } from '../../components/ScrollTable'
import { DownloadActions } from '../../components/DownloadActions'
import { HistorySkeleton } from '../../components/HistorySkeleton'
import { useHistorySync } from '../../components/HistorySyncContext'
import { check } from './model'

export function documentState(row: YearEndTaxCase) {
  const checks = defaultYearEndRequirements.map((d) =>
    row.documentReview?.find((c) => c.requirementId === d.id),
  )
  if (row.collection?.excluded || checks.every((c) => c?.status === '해당없음' && c.note.trim()))
    return '대상 제외'
  if (checks.some((c) => c?.status === '보완요청')) return '보완 요청'
  if (checks.every((c) => c && ['검토완료', '해당없음'].includes(c.status))) return '검증 완료'
  if (checks.every((c) => c && c.status !== '미제출')) return '제출 완료'
  if (checks.some((c) => c && ['수령', '검토완료'].includes(c.status))) return '일부 제출'
  return '미제출'
}
const missing = (r: YearEndTaxCase) => ['미제출', '일부 제출', '보완 요청'].includes(documentState(r))
const cycles: Record<string, string> = {
  'ANNUAL-12-4': '연말정산',
  'ANNUAL-11-3': '연말정산',
  'ANNUAL-1-0': '연말정산',
  'ANNUAL-2-0': '연말정산',
  'ANNUAL-3-0': '연말정산',
  'ANNUAL-6-2': '연차 사용촉진',
  'ANNUAL-7-0': '연차 사용촉진',
  'ANNUAL-10-0': '연차 사용촉진',
  'ANNUAL-12-3': '신년도 기초자료',
  'ANNUAL-1-3': '신년도 기초자료',
  RULES: '취업규칙',
}
const isGroupedCycle = (e: CalendarEvent) => !!cycles[e.work!.templateId] || !!e.work!.workflowDocumentId
const annualIds = new Set(workTemplates.filter((t) => t.repeat === '연간').map((t) => t.id))
export function annualGroup(e: CalendarEvent) {
  const w = e.work!
  const year = +e.startDate.slice(0, 4),
    cycle = cycles[w.templateId]
  if (cycle === '연말정산') {
    const taxYear = w.templateId === 'ANNUAL-12-4' || w.templateId === 'ANNUAL-11-3' ? year : year - 1
    return `${taxYear}년 귀속 연말정산 (${taxYear}.12 사전준비 ~ ${taxYear + 1}.03 신고)`
  }
  if (cycle === '신년도 기초자료') {
    return `${year + (w.templateId === 'ANNUAL-12-3' ? 1 : 0)}년 신년도 기초자료`
  }
  if (cycle === '연차 사용촉진') {
    return `${year}년 연차 사용촉진`
  }
  if (cycle === '취업규칙' || w.workflowDocumentId) {
    return `${year}년 취업규칙 제·개정 절차`
  }
  return e.title
}
export function sortAnnualGroups(entries: [string, CalendarEvent[]][]) {
  return [...entries].sort(([keyA, groupA], [keyB, groupB]) => {
    const endA = groupA.reduce((m, e) => (e.endDate > m ? e.endDate : m), '')
    const endB = groupB.reduce((m, e) => (e.endDate > m ? e.endDate : m), '')
    if (endA !== endB) return endB.localeCompare(endA)
    const startA = groupA.reduce((m, e) => (e.startDate > m ? e.startDate : m), '')
    const startB = groupB.reduce((m, e) => (e.startDate > m ? e.startDate : m), '')
    if (startA !== startB) return startB.localeCompare(startA)
    return keyB.localeCompare(keyA)
  })
}
export const annualEvent = (e: CalendarEvent) =>
  !!e.work &&
  (annualIds.has(e.work.templateId) ||
    !!e.work.annual ||
    !!e.work.grantId ||
    !!e.work.workflowDocumentId ||
    e.work.recurrence?.frequency === 'YEAR')
// Keep the saved acknowledgement format so an existing confirmation stays effective.
function stagePrefix(id: string, index: number, s: WorkStage) {
  return [id, index, s.startDate, s.endDate, ''].join('|')
}
function todayStage(e: CalendarEvent, today: string) {
  const w = e.work
  if (
    !w || !annualEvent(e) || e.supersededBy || w.deletedAt ||
    e.startDate > today || e.endDate < today ||
    w.alert?.enabled === false || w.applicability === '적용 제외' ||
    w.status === '완료' || w.status === '취소'
  ) return

  // Stage boundaries can overlap. Show one task, giving today's deadline priority.
  return w.stages
    .filter(
      (s) => s.startDate <= today && today <= s.endDate && s.status !== '완료' && s.status !== '취소',
    )
    .sort((a, b) => a.endDate.localeCompare(b.endDate))[0]
}
const collectsDocuments = (e: CalendarEvent) =>
  e.work?.templateId === 'ANNUAL-12-4' ||
  e.work?.templateId === 'ANNUAL-1-0' ||
  e.work?.templateId === 'ANNUAL-11-3'

export function alertsFor(events: CalendarEvent[], today: string, cases: YearEndTaxCase[]) {
  return events
    .flatMap((e) => {
      const w = e.work
      const s = todayStage(e, today)
      if (!w || !s) return []
      const kind =
        today === s.endDate
          ? '마감'
          : today >= addDays(s.endDate, -(w.alert?.lead ?? 0))
            ? '임박'
            : '진행'
      const count = collectsDocuments(e)
        ? cases.filter(
            (c) =>
              c.taxYear === +w.period.slice(0, 4) - (w.templateId === 'ANNUAL-1-0' ? 1 : 0) && missing(c),
          ).length
        : 0
      const key = stagePrefix(e.id, w.stages.indexOf(s), s) + [kind, '', count].join('|')
      if (w.acknowledgements?.some((a) => a.key === key)) return []
      return [
        {
          e,
          s,
          kind,
          key,
          text: [
            s.title.startsWith(e.title) ? '' : e.title,
            s.title,
            count ? '미제출·보완 ' + count + '명' : '',
            kind,
          ].filter(Boolean).join(' · '),
        },
      ]
    })
    .sort((a, b) => a.s.endDate.localeCompare(b.s.endDate))
}
export function acknowledge(e: CalendarEvent, key: string, at: string) {
  const copy = structuredClone(e),
    w = copy.work!
  if (w.acknowledgements?.some((x) => x.key === key) || ['완료', '취소'].includes(w.status)) return copy
  const step = w.stages.find((s, i) => key.startsWith(stagePrefix(e.id, i, s)))
  if (!step || ['완료', '취소'].includes(step.status)) return copy
  ;(w.acknowledgements ??= []).push({ key, at, by: 'HR_ADMIN' })
  if (w.status === '예정') w.status = '진행중'
  if (step.status === '예정') step.status = '진행중'
  return copy
}
export function Alerts({ service }: { service: PayrollService }) {
  const [today, change] = useState(seoulDate),
    data = useWorkSchedule(service, +today.slice(0, 4)),
    [cases, set] = useState<YearEndTaxCase[]>([]),
    [busy, wait] = useState(false)
  useEffect(() => {
    const refreshDay = () => change(seoulDate())
    const t = setInterval(refreshDay, 30000)
    window.addEventListener('focus', refreshDay)
    return () => {
      clearInterval(t)
      window.removeEventListener('focus', refreshDay)
    }
  }, [])
  useEffect(() => {
    let live = true
    if (data.events.some((e) => collectsDocuments(e) && todayStage(e, today)))
      void service
        .yearEndTaxCases()
        .then((c) => {
          if (live) set(c)
        })
        .catch((e) => data.setError(e.message))
    return () => {
      live = false
    }
  }, [data.events, service, today])
  const items = alertsFor(data.events, today, cases)
  return (
    <div className="timeAlerts" aria-busy={data.busy || busy}>
      <strong>오늘 알림 ({items.length})</strong>
      <div>
        {data.error}
        {items.map((a) => (
          <span key={a.key} title={a.s.startDate + ' ~ ' + a.s.endDate}>
            {a.text}
            <Button
              disabled={busy}
              onClick={async () => {
                wait(true)
                try {
                  await service.saveWorkEvents([acknowledge(a.e, a.key, new Date().toISOString())])
                  await data.reload()
                } catch (e) {
                  data.setError((e as Error).message)
                } finally {
                  wait(false)
                }
              }}
            >
              확인
            </Button>
          </span>
        ))}
      </div>
    </div>
  )
}
function Collection({
  service,
  year,
  employees,
}: {
  service: PayrollService
  year: number
  employees: EmployeeView[]
}) {
  const { historyReady } = useHistorySync()
  const [rows, set] = useState<YearEndTaxCase[]>([]),
    [ids, pick] = useState<string[]>([]),
    [query, search] = useState(''),
    [msg, message] = useState(''),
    [filter, choose] = useState(''),
    [state, status] = useState('요청')
  const load = async () => set((await service.yearEndTaxCases()).filter((r) => r.taxYear === year))
  useEffect(() => {
    pick([])
    void load().catch((e) => message(e.message))
  }, [service, year, historyReady])
  const who = (r: YearEndTaxCase) => employees.find((e) => e.employmentId === r.employmentId)
  const eligible = rows.filter((r) => documentState(r) !== '대상 제외'),
    complete = eligible.filter((r) => !missing(r)).length
  const view = rows.filter(
    (r) =>
      (!filter || filter === documentState(r)) &&
      [who(r)?.employeeNumber, who(r)?.name, who(r)?.organizationName].join(' ').includes(query),
  )
  const headers = ['사번', '성명', '조직', '단계', '자료 요청', '제출', '보완 요청', '제외 사유', '정산 상태']
  const cells = (r: YearEndTaxCase) =>
    [
      who(r)?.employeeNumber,
      who(r)?.name,
      who(r)?.organizationName,
      documentState(r),
      r.collection?.requested,
      r.collection?.received,
      r.collection?.supplement,
      r.collection?.excluded,
      r.status,
    ].map((x) => x ?? '')
  async function submit(form: HTMLFormElement) {
    try {
      const fields = new FormData(form),
        d = String(fields.get('date')),
        note = String(fields.get('note') ?? ''),
        item = String(fields.get('item') ?? '')
      check(validDate(d) && d <= seoulDate() && note.trim(), '처리일과 검토 근거를 입력하세요.')
      const changes = view
        .filter((r) => ids.includes(r.id) && r.status !== 'CONFIRMED')
        .map((r) => {
          const c = {
            requested: '',
            received: '',
            supplement: '',
            excluded: '',
            owner: 'HR_ADMIN',
            ...r.collection,
          }
          if (state === '요청') c.requested = d
          else if (state === '대상 제외') c.excluded = note
          else if (state === '제외 취소') c.excluded = ''
          else {
            check(!c.excluded && (!c.requested || d >= c.requested), '제외 상태 또는 요청일 확인')
            if (state === '수령') c.received = d
            if (state === '보완요청') c.supplement = d
          }
          const checks = [...(r.documentReview ?? [])]
          if (['수령', '보완요청', '검토완료', '해당없음'].includes(state))
            for (const req of defaultYearEndRequirements) {
              if (item && req.id !== item) continue
              const prev = checks.find((x) => x.requirementId === req.id)
              if (!item && prev && ['검토완료', '해당없음'].includes(prev.status)) continue
              if (state === '검토완료') check(prev?.status === '수령', '서류별 수령 후 검증하세요.')
              const x = {
                requirementId: req.id,
                status: state as '수령',
                reviewer: 'HR_ADMIN',
                reviewedAt: d,
                note,
                files: prev?.files ?? [],
              }
              if (prev) checks[checks.indexOf(prev)] = x
              else checks.push(x)
            }
          return { ...r, collection: c, documentReview: checks }
        })
      check(
        changes.length && confirm(changes.length + '명 · ' + state + ' 처리하시겠습니까?'),
        '선택 대상 또는 확정 여부 확인',
      )
      await service.saveYearEnd(changes, '자료수집 · ' + state + ' · ' + note)
      pick([])
      await load()
      message('저장했습니다.')
    } catch (e) {
      message((e as Error).message)
    }
  }
  return (
    <details className="timeBox panel annualCollectionBox">
      <summary className="annualCollectionSummary">
        <span className="annualCollectionTitle">연말정산 자료수집 · {year} 귀속</span>
        {!historyReady ? (
          <HistorySkeleton variant="inlineCount" label="연말정산 대상자 집계 중" />
        ) : (
          <span className="annualCollectionStats">
            {eligible.length > 0 ? (
              <>
                <strong>
                  {complete}/{eligible.length}명
                </strong>{' '}
                <span>({Math.floor((100 * complete) / eligible.length)}%)</span> · 미제출·보완{' '}
                {rows.filter(missing).length}명
              </>
            ) : (
              <span>집계된 {year}년 귀속 자료 없음 — 연말정산 탭 또는 이전 연도 확인</span>
            )}
          </span>
        )}
        <span className="annualCollectionHint">펼쳐서 관리</span>
      </summary>
      <div className="timeLine">
        <input placeholder="사번 / 이름 / 조직" onChange={(e) => search(e.target.value)} />
        <select onChange={(e) => choose(e.target.value)}>
          <option value="">진행상태</option>
          {['미제출', '일부 제출', '제출 완료', '보완 요청', '검증 완료', '대상 제외'].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <DownloadActions
          label="대상자 명단"
          name="연말정산_대상"
          headers={headers}
          rows={eligible.map(cells)}
        />
        <DownloadActions
          label="미제출·보완 명단"
          name="연말정산_재안내"
          headers={headers}
          rows={rows.filter(missing).map(cells)}
        />
      </div>
      <form
        className="timeLine"
        onSubmit={(v) => {
          v.preventDefault()
          void submit(v.currentTarget)
        }}
      >
        <select name="item">
          <option value="">모든 미완료 서류</option>
          {defaultYearEndRequirements.map((x) => (
            <option key={x.id} value={x.id}>
              {x.title}
            </option>
          ))}
        </select>
        <select aria-label="자료수집 처리" onChange={(e) => status(e.target.value)}>
          {['요청', '수령', '보완요청', '검토완료', '해당없음', '대상 제외', '제외 취소'].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <input name="date" type="date" defaultValue={seoulDate()} />
        <input name="note" placeholder="근거 / 제외 사유" />
        <Button type="submit">선택 저장</Button>
        {msg}
      </form>
      <ScrollTable>
        <table>
          <thead>
            <tr>
              <th>
                <input
                  type="checkbox"
                  aria-label="자료수집 전체"
                  checked={!!view.length && view.every((r) => ids.includes(r.id) || r.status === 'CONFIRMED')}
                  onChange={(e) =>
                    pick(
                      e.target.checked ? view.filter((r) => r.status !== 'CONFIRMED').map((r) => r.id) : [],
                    )
                  }
                />
              </th>
              {headers.map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {view.map((r) => (
              <tr key={r.id}>
                <td>
                  <input
                    type="checkbox"
                    disabled={r.status === 'CONFIRMED'}
                    checked={ids.includes(r.id)}
                    onChange={(e) =>
                      pick(e.target.checked ? [...ids, r.id] : ids.filter((id) => id !== r.id))
                    }
                  />
                </td>
                {cells(r).map((s, i) => (
                  <td key={i}>{s}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollTable>
    </details>
  )
}
export function AnnualBoard({ service }: { service: PayrollService }) {
  const [year, select] = useState(+seoulDate().slice(0, 4)),
    [month, filter] = useState(''),
    [category, set] = useState(''),
    [status, state] = useState(''),
    [owner, find] = useState(''),
    [all, show] = useState(false),
    [tax, taxYear] = useState(year)
  const data = useWorkSchedule(service, year),
    { sources, events, info } = data
  const [current, edit] = useState<{ event: CalendarEvent; stageId?: string }>()
  const list = events.filter(
    (e) =>
      e.work && (all || annualEvent(e)) && e.startDate <= year + '-12-31' && e.endDate >= year + '-01-01',
  )
  const filtered = list.filter(
    (e) =>
      (!month ||
        (e.startDate.slice(0, 7) <= year + '-' + month && e.endDate.slice(0, 7) >= year + '-' + month)) &&
      (!category || category === e.work!.category) &&
      (!status || status === e.work!.status) &&
      (!owner || [e.work!.owner, ...e.work!.stages.map((s) => s.owner)].join(' ').includes(owner)),
  )
  const grouped = new Map<string, CalendarEvent[]>()
  for (const e of filtered.sort((a, b) => a.startDate.localeCompare(b.startDate))) {
    const id = isGroupedCycle(e) ? annualGroup(e) : e.id
    if (!grouped.has(id)) grouped.set(id, [])
    grouped.get(id)!.push(e)
  }
  if (!month && !category && !status && !owner)
    for (const [k, g] of grouped) {
      if (!isGroupedCycle(g[0])) continue
      const cycle = events.filter((e) => e.work && isGroupedCycle(e) && annualGroup(e) === k)
      grouped.set(
        k,
        cycle.sort((a, b) => a.startDate.localeCompare(b.startDate)),
      )
    }
  // Avoid duplicate Work Rules card when a live document-linked workflow already exists for the same year.
  for (const [k, g] of grouped) {
    if (g.length > 1 && g.some((e) => !!e.work?.workflowDocumentId) && g.some((e) => e.work?.templateId === 'RULES')) {
      grouped.set(
        k,
        g.filter((e) => !(e.work?.templateId === 'RULES' && !e.work.manual && !e.work.stages.some((s) => s.manual))),
      )
    }
  }
  const save = async (e: CalendarEvent) => {
    try {
      await service.saveWorkEvents([e])
      await data.reload()
    } catch (x) {
      data.setError((x as Error).message)
    }
  }
  const step = (s: WorkStage, e: CalendarEvent) => (
    <button
      key={e.id + s.id}
      className="timeStep"
      data-state={s.status}
      title={s.title + ' · ' + s.startDate + ' ~ ' + s.endDate}
      onClick={() => edit({ event: e, stageId: s.id })}
    >
      <i />
      {s.title}
      <small>
        {s.startDate} · {s.status}
      </small>
    </button>
  )
  return (
    <section>
      <div className="pageTitle">
        <h2>연간업무관리</h2>
      </div>
      <div className="timeLine">
        <select
          aria-label="연도"
          value={year}
          onChange={(e) => {
            select(+e.target.value)
            taxYear(+e.target.value)
          }}
        >
          {Array.from({ length: 81 }, (_, i) => (
            <option key={i}>{i + 2020}</option>
          ))}
        </select>
        <select aria-label="조회 월" onChange={(e) => filter(e.target.value)}>
          <option value="">모든 월</option>
          {Array.from({ length: 12 }, (_, i) => (
            <option key={i} value={String(i + 1).padStart(2, '0')}>
              {i + 1}월
            </option>
          ))}
        </select>
        <select aria-label="업무구분" onChange={(e) => set(e.target.value)}>
          <option value="">업무구분</option>
          {[...new Set(list.map((e) => e.work!.category))].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <select onChange={(e) => state(e.target.value)}>
          <option value="">진행상태</option>
          {['예정', '진행중', '외부 회신 대기', '완료', '취소'].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <input placeholder="담당자" onChange={(e) => find(e.target.value)} />
        <label>
          <input type="checkbox" checked={all} onChange={(e) => show(e.target.checked)} /> 월별·수시 포함
        </label>{' '}
        {grouped.size}건
      </div>
      <div className="timeLine">
        <label className="taxYearLabel">
          자료수집 귀속연도
          <select aria-label="자료수집 귀속연도" value={tax} onChange={(e) => taxYear(+e.target.value)}>
            {[year, year - 1].map((y) => (
              <option key={y} value={y}>
                {y}년 귀속 ({y}.12 사전준비 · {y + 1}.01~03 정산)
              </option>
            ))}
          </select>
        </label>
      </div>
      {sources && <Collection service={service} employees={sources.employees} year={tax} />}
      {data.error && <p role="alert">{data.error}</p>}
      {[...sortAnnualGroups([...grouped.entries()])].map(([key, group]) => (
        <article className="timeBox panel" key={key}>
          <h3>{isGroupedCycle(group[0]) ? key : group[0].title}</h3>
          {group.map((e) => {
            const w = e.work!
            return (
              <div key={e.id} className="timeTrack">
                <div>
                  <button onClick={() => edit({ event: e })}>
                    {group.length > 1 ? e.title : w.category} · {w.status}
                  </button>
                  <small>
                    {w.certificate ? e.startDate + ' ~ ' + e.endDate : w.period} · {w.rule.kind} · {w.owner} · {w.applicability} {w.exclusionReason}
                  </small>
                  <details>
                    <summary>알림 설정 · 확인 {w.acknowledgements?.length ?? 0}건</summary>
                    <form
                      onSubmit={(v) => {
                        v.preventDefault()
                        const f = new FormData(v.currentTarget)
                        void save({
                          ...e,
                          work: { ...w, alert: { enabled: f.has('enabled'), lead: Number(f.get('lead')) } },
                        })
                      }}
                    >
                      <label>
                        <input name="enabled" type="checkbox" defaultChecked={w.alert?.enabled ?? true} />{' '}
                        알림
                      </label>{' '}
                      <input
                        aria-label="마감 임박 기준 일수"
                        type="number"
                        min="0"
                        max="365"
                        name="lead"
                        defaultValue={w.alert?.lead ?? 0}
                      />
                      일 전부터 마감 임박 <Button type="submit">저장</Button>
                    </form>
                    {w.acknowledgements?.map((a) => (
                      <small key={a.key}>
                        {a.at.slice(0, 10)} · {a.by}
                      </small>
                    ))}
                  </details>
                </div>
                <div className="timeSteps">{w.stages.map((s) => step(s, e))}</div>
              </div>
            )
          })}
        </article>
      ))}
      {current && info && sources && (
        <WorkDetail
          {...current}
          service={service}
          employees={sources.employees}
          info={info}
          runs={sources.runs}
          events={events}
          onClose={() => edit(undefined)}
          onSaved={() => {
            edit(undefined)
            void data.reload()
          }}
        />
      )}
    </section>
  )
}
