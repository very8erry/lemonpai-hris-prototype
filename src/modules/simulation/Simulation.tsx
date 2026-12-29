import { reference } from './insurancePractice'
import { useMemo, useEffect, useState, useRef } from 'react'
import { HistorySkeleton } from '../../components/HistorySkeleton'
import { useHistorySync } from '../../components/HistorySyncContext'
import type { PayrollService } from '../payroll/payrollService'
import { downloadBlob } from '../attendance/attendanceFiles'
import {
  plans,
  solve,
  grade,
  valid,
  readCases,
  workbook,
  fields,
  options,
  summary,
  evidence,
  records,
  headers,
  guide,
  parse,
  type Run,
} from './engine'

const KEY = 'lemonpai.simulation.remuneration.2025.v3'
const load = (): Run[] => JSON.parse(localStorage.getItem(KEY) || '[]')
const fmt = (v: number | string) => v.toLocaleString('ko-KR')
const secs = (n: number) => (n / 1000).toFixed(1)
const elapsed = (r: Run) => (r.end ?? Date.now()) - r.start
function json(runs: Run[]) {
  downloadBlob(
    new Blob([JSON.stringify({ version: 3, year: 2025, runs }, null, 2)], { type: 'application/json' }),
    '보수총액_행동기록.json',
  )
}
function Guide() {
  return (
    <details className="simGuide">
      <summary>검토 기준과 제출 방법</summary>
      <ol>
        {guide.map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ol>
      <p>
        Excel 회차는 내려받은 자료로 검토합니다. LemonpAI 회차는 아래 월별 비교에서 자동 선별된 직원과 원천
        내역을 확인하세요. 실습 내역은 실제 신고 화면에 업로드하지 마세요.
      </p>
    </details>
  )
}

function Review({
  r,
  log,
  store,
  busy,
}: {
  r: Run
  log: (s: string) => void
  store: () => void
  busy: boolean
}) {
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('전체')
  const [current, select] = useState('')
  const hris = plans[r.day].mode === 'LemonpAI'
  const totals = useMemo(() => r.rows.map(summary), [r.rows])
  const indices = r.rows
    .map((_, i) => i)
    .filter(
      (i) =>
        r.rows[i].id.toLowerCase().includes(search.toLowerCase().trim()) &&
        (filter === '등록 건'
          ? r.answers[i].some(Boolean)
          : filter === '감면·면제·지원' || filter === '일반 공제·정산'
            ? totals[i].group === filter
            : filter === '변동·불일치'
              ? totals[i].flagged.length > 0
              : true),
    )
  const j = indices.find((i) => r.rows[i].id === current) ?? indices[0]
  const c = r.rows[j]
  const edit = (k: number, v: string) => {
    if (!r.form) {
      r.form = Date.now()
      log('첫 입력')
    }
    r.reviewed = false
    r.answers[j][k] = v
    store()
  }
  return (
    <>
      <h3>검토 결과 · {r.answers.filter((a) => a.some(Boolean)).length}명 등록</h3>
      <p>조치가 필요한 직원만 등록하세요. 비워 둔 직원은 정상으로 제출됩니다.</p>
      <div className="simFields">
        <label>
          사번 검색
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="사번 일부 입력" />
        </label>
        <label>
          검토 범위
          <select value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option>전체</option>
            {hris && (
              <>
                <option>변동·불일치</option>
                <option>감면·면제·지원</option>
                <option>일반 공제·정산</option>
              </>
            )}
            <option>등록 건</option>
          </select>
        </label>
        <label>
          직원 · {indices.length}명
          <select
            value={c?.id || ''}
            onChange={(e) => {
              select(e.target.value)
              log('직원 선택 ' + e.target.value)
            }}
          >
            {indices.map((i) => (
              <option value={r.rows[i].id} key={i}>
                {r.rows[i].id}
                {r.answers[i].some(Boolean) ? ' · 작성' : ''}
              </option>
            ))}
          </select>
        </label>
      </div>
      {c ? (
        <>
          {hris && (
            <>
              <p>
                지급 대상 {r.rows.filter((x) => !x.insuranceCase).length}명 · SIM{' '}
                {r.rows.filter((x) => x.insuranceCase).length}명 자동 대조 · 정상 변동을 포함한 확인 대상{' '}
                {totals.filter((t) => t.flagged.length).length}명
              </p>
              <details className="simGuide">
                <summary>감면·면제 요율표 항목 참고</summary>
                <ul>
                  {reference.map(([code, name]) => (
                    <li key={code}>
                      {code} · {name}
                    </li>
                  ))}
                </ul>
              </details>
              <div className="simScroll simQueue">
                <table>
                  <thead>
                    <tr>
                      <th>사번</th>
                      <th>보험 검토</th>
                      <th>보수 차액</th>
                      <th>확인할 월</th>
                      <th>기록</th>
                    </tr>
                  </thead>
                  <tbody>
                    {indices.map((i) => (
                      <tr key={i}>
                        <td>
                          <button
                            type="button"
                            className={i === j ? 'em' : ''}
                            onClick={() => {
                              select(r.rows[i].id)
                              log('월별 비교 ' + r.rows[i].id)
                            }}
                          >
                            {r.rows[i].id}
                          </button>
                        </td>
                        <td>{totals[i].topic || '—'}</td>
                        <td>{fmt(totals[i].annual)}원</td>
                        <td>{totals[i].flagged.join(', ') || '—'}</td>
                        <td>{r.answers[i].some(Boolean) ? '작성' : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <h3>{c.id} · 월별 비교</h3>
              <p>각 월을 열어 지급 내역과 승인 자료를 대조하세요. 금액 단위는 원입니다.</p>
              {evidence(c).map((m) => (
                <details key={c.id + m.month} className="simGuide" open={totals[j].flagged.includes(m.month)}>
                  <summary>
                    {m.period}　보수 차액 {fmt(m.payment - m.exempt - m.draft)}원　
                    {m.line?.insurance ?? '장기요양'} 공제 차액 {fmt(m.deduction - m.notice)}원
                  </summary>
                  <div className="simScroll">
                    <table>
                      <thead>
                        <tr>
                          <th>자료</th>
                          <th>항목별 내역</th>
                        </tr>
                      </thead>
                      <tbody>
                        {records(c, m).map((values, i) => (
                          <tr key={i}>
                            <th>{headers[i][0]}</th>
                            <td style={{ whiteSpace: 'normal' }}>
                              {values.map((v, k) => (
                                <span key={k} style={{ display: 'inline-block', marginRight: 14 }}>
                                  {headers[i][k + 1]} <b>{fmt(v) || '—'}</b>
                                </span>
                              ))}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              ))}
            </>
          )}
          <fieldset disabled={busy}>
            <legend>{c.id} · 이슈 등록</legend>
            <div className="simFields">
              {fields.map((f, k) => (
                <label key={f}>
                  {f}
                  {k === 3 ? (
                    <input
                      value={r.answers[j][k]}
                      maxLength={18}
                      onChange={(e) => edit(k, e.target.value)}
                      placeholder="부호 포함"
                    />
                  ) : (
                    <select value={r.answers[j][k]} onChange={(e) => edit(k, e.target.value)}>
                      <option value="">선택</option>
                      {options[k].map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  )}
                </label>
              ))}
            </div>
            <button
              onClick={() => {
                r.reviewed = false
                r.answers[j] = fields.map(() => '')
                store()
              }}
            >
              이 직원 기록 지우기
            </button>
          </fieldset>
        </>
      ) : (
        <p>해당 직원이 없습니다.</p>
      )}
      <label>
        <input
          type="checkbox"
          checked={!!r.reviewed}
          onChange={(e) => {
            r.reviewed = e.target.checked
            store()
          }}
        />
        전체 대상을 검토했고 등록하지 않은 직원은 정상으로 분류합니다.
      </label>
    </>
  )
}

function Report({ runs }: { runs: Run[] }) {
  const complete = runs.length === 4
  const pairs = [
      [0, 1],
      [3, 2],
    ],
    diff = ([x, y]: number[]) => elapsed(runs[x]) - elapsed(runs[y])
  const ok = complete && runs.every(valid)
  const grades = runs.map(grade)
  return (
    <div className="simReport">
      <h2>보수총액 차액 원인 규명 · {complete ? '결과 보고서' : '수행 기록'}</h2>
      <div className="simScroll">
        <table>
          <thead>
            <tr>
              {[
                '회차',
                '방식',
                '첫 작성까지',
                '첫 입력 이후',
                '전체 시간',
                '발견율',
                '원인·증빙·조치 등 정답률',
                '확인 누락',
                '정상 오판율',
                '비교 상태',
              ].map((t) => (
                <th key={t}>{t}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {runs.map((r, i) => {
              const s = grades[i],
                need = r.rows.map((c) => !!solve(c)[0]),
                missed = need.filter((x, j) => x && !r.answers[j].some(Boolean)).length,
                extra = need.filter((x, j) => !x && r.answers[j].some(Boolean)).length
              return (
                <tr key={i}>
                  <td>{plans[i].name}</td>
                  <td>{plans[i].mode}</td>
                  <td>{r.form ? secs(r.form - r.start) + '초' : '—'}</td>
                  <td>{r.form ? secs(elapsed(r) - (r.form - r.start)) + '초' : '—'}</td>
                  <td>{secs(elapsed(r))}초</td>
                  <td>
                    {complete ? ((1 - missed / need.filter(Boolean).length) * 100).toFixed(1) + '%' : '—'}
                  </td>
                  <td>
                    {complete
                      ? (
                          (100 * s.filter((x, j) => need[j] && x.every(Boolean)).length) /
                          need.filter(Boolean).length
                        ).toFixed(1) + '%'
                      : '—'}
                  </td>
                  <td>{complete ? missed : '—'}</td>
                  <td>
                    {complete
                      ? extra + '명 · ' + ((100 * extra) / need.filter((x) => !x).length).toFixed(1) + '%'
                      : '—'}
                  </td>
                  <td>
                    {r.aborted
                      ? '중단'
                      : r.issue
                        ? '제외'
                        : !complete
                          ? '채점 대기'
                          : valid(r)
                            ? '유효'
                            : '오답'}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {complete && (
        <>
          <h3>총 소요시간 · Excel − LemonpAI</h3>
          {pairs.map((p) => (
            <p key={p[0]}>
              {plans[p[0]].name} − {plans[p[1]].name}　
              {p.every((k) => valid(runs[k])) ? secs(diff(p)) + '초' : '비교 보류'}
            </p>
          ))}
          <p className="simHint">
            {ok
              ? '두 짝 평균 차이 ' +
                secs((diff(pairs[0]) + diff(pairs[1])) / 2) +
                '초입니다. 양수면 LemonpAI가 빠르고 음수면 Excel이 빠릅니다. ' +
                (diff(pairs[0]) * diff(pairs[1]) < 0 ? '두 짝의 방향이 달라 일관된 우위가 없습니다.' : '')
              : '중단·원장 변경·오답 등이 있는 짝은 시간 비교를 보류합니다. 정확도와 누락을 먼저 확인하세요.'}
          </p>
          <p>
            동일인이 두 방식을 반복하고 순서에 따른 학습·피로를 줄이기 위해 ABBA로 배치했습니다. 같은 짝은
            지급 개월 수와 원인 유형이 유사한 다른 직원으로 구성했습니다. 하나의 사례에서 얻은 결과로 전체
            담당자 효과나 개별 기능의 인과관계를 확정할 수 없습니다.
          </p>
          <p>
            원장 구축과 앱 초기화는 제외하고 다운로드부터 공통 대조표 제출까지 측정합니다. 첫 작성은 최초 입력
            시각이며 판단 종료 시각을 뜻하지 않습니다. 창 전환 시간을 포함합니다. Excel 내부 동작은 관찰하지
            않습니다.
          </p>
        </>
      )}
      {runs.map((r, i) => (
        <section key={i}>
          <h3>
            {plans[i].name} · {plans[i].mode}　{new Date(r.start).toLocaleString('ko-KR')}
          </h3>
          <p>
            {r.issue || '중단 신고 없음'}　{r.note}
          </p>
          {complete &&
            r.rows.map((c, j) =>
              !solve(c)[0] && !r.answers[j].some(Boolean) ? null : (
                <div key={c.id}>
                  <b>{c.id} · 내 답 → 기준값</b>
                  <p>
                    {solve(c).map((x, k) =>
                      grades[i][j][k] ? null : (
                        <span className="simErr" key={k}>
                          {fields[k]} {r.answers[j][k] || '미응답'} → {x || '정상'}
                        </span>
                      ),
                    )}
                    {grades[i][j].every(Boolean) && '모두 일치'}
                  </p>
                  <p>
                    연간 차액 {fmt(summary(c).annual)}원 ·{' '}
                    {solve(c)[0]
                      ? solve(c)
                          .map((x, k) => (k === 0 ? x + '월' : k === 3 ? fmt(Number(x)) + '원' : x))
                          .join(' / ')
                      : '정상'}
                  </p>
                </div>
              ),
            )}
          <details>
            <summary>
              행동 이력 {r.events.length}건 · 월별 비교{' '}
              {r.events.filter((x) => x.label.startsWith('월별 비교')).length}회 · 창 이탈{' '}
              {r.events.filter((x) => x.label === '창 이탈').length}회
            </summary>
            {r.events.map((e, k) => (
              <div key={k}>
                +{secs(e.at - r.start)}초　{e.label}
              </div>
            ))}
          </details>
          <button onClick={() => void workbook(r, true)}>제출 대조표 XLSX</button>
        </section>
      ))}
      <button onClick={() => json(runs)}>행동 로그 JSON</button>{' '}
      {complete && (
        <>
          <button onClick={() => window.print()}>보고서 인쇄 · PDF</button>
          <p>처음 수행한 기록만 이번 비교에 사용하세요. 재실습은 별도 브라우저 프로필에서 진행하세요.</p>
        </>
      )}
    </div>
  )
}

export function Simulation({ service, view }: { service: PayrollService; view: string }) {
  const active = view === 'simulation'
  const [requested, request] = useState(active)
  useEffect(() => {
    if (active && !ready) request(true)
  }, [active])
  const runs = useRef<Run[]>([])
  const [ready, setReady] = useState(false),
    [locked, setLocked] = useState(false),
    [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false),
    [error, err] = useState(''),
    [, redraw] = useState(0)
  const [done, setDone] = useState(false)
  const { historyReady } = useHistorySync()
  const last = runs.current.at(-1),
    r = last && !last.end ? last : undefined
  const day = runs.current.length,
    p = plans[r?.day ?? day]
  const update = () => redraw((v) => v + 1)
  const store = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(runs.current))
    } catch {
      err('저장 공간이 부족합니다. 창을 닫기 전에 기록을 내보내세요.')
    }
    update()
  }
  function log(label: string, at = Date.now()) {
    if (r && !r.end) {
      r.events.push({ at, label })
      store()
    }
  }
  useEffect(() => {
    let stop = false,
      release = () => {}
    async function init() {
      try {
        if (!requested && !localStorage.getItem(KEY)) return
        const data = load()
        if (!requested && (!data.length || data.at(-1)?.end)) return
        await navigator.locks.request(KEY, { ifAvailable: true }, async (lock) => {
          if (stop) return
          if (!lock) {
            setLocked(true)
            return
          }
          setLocked(false)
          runs.current = load()
          const prior = runs.current.at(-1)
          if (prior && !prior.end) {
            prior.events.push({ at: Date.now(), label: '새로고침·복귀' })
            prior.issue = '진행 중 새로고침·복귀'
            store()
          }
          setReady(true)
          await new Promise<void>((ok) => {
            release = ok
          })
        })
      } catch {
        err('이 브라우저에서 실험 기록을 열 수 없습니다. Chrome 일반 창에서 실행하세요.')
      }
    }
    void init()
    return () => {
      stop = true
      release()
    }
  }, [requested])
  useEffect(() => {
    if (!r) return
    const timer = setInterval(update, 500)
    const focus = () => log('창 복귀'),
      blur = () => log('창 이탈')
    window.addEventListener('blur', blur)
    window.addEventListener('focus', focus)
    return () => {
      clearInterval(timer)
      window.removeEventListener('blur', blur)
      window.removeEventListener('focus', focus)
    }
  }, [r])
  useEffect(() => {
    if (r) {
      if (view === 'payroll' && p.mode === 'Excel') r.issue = 'Excel 회차 중 급여 화면 진입'
      log('화면 · ' + view)
    }
  }, [view, r])
  async function begin() {
    setBusy(true)
    err('')
    try {
      const start = Date.now(),
        rows = await readCases(service, day)
      const run: Run = {
        day,
        rows,
        start,
        events: [{ at: start, label: '업무 시작' }],
        answers: rows.map(() => fields.map(() => '')),
        issue: '',
      }
      await workbook(run)
      run.events.push({ at: Date.now(), label: '자료 다운로드 요청' })
      runs.current.push(run)
      setOpen(false)
      setDone(false)
      store()
    } catch (e) {
      err(String(e))
    } finally {
      setBusy(false)
    }
  }
  async function end(abort = false) {
    if (!r || busy || r.end) return
    if (abort && !confirm('이 회차를 미완료로 확정하고 다음 회차로 넘길까요?')) return
    if (!abort) {
      const invalid = r.answers.findIndex(
        (row) => row.some(Boolean) && (!row.every(Boolean) || !Number.isSafeInteger(parse(row[3]))),
      )
      if (invalid >= 0) {
        err(r.rows[invalid].id + '의 미입력 항목과 정수 금액을 확인하세요.')
        return
      }
      if (!r.reviewed) {
        err('전체 대상 검토를 확인하세요.')
        return
      }
    }
    const at = Date.now()
    setBusy(true)
    err('')
    let reason = ''
    try {
      if (!abort && JSON.stringify(await readCases(service, r.day)) !== JSON.stringify(r.rows))
        reason = '실행 중 원장 변경'
    } catch {
      reason = '원장 재확인 실패'
    }
    if (elapsed(r) < 0 || r.events.some((e, j) => e.at < (r.events[j - 1]?.at ?? r.start)))
      reason = '시계 변경 감지'
    if (abort) reason = '미완료'
    r.issue = [r.issue, reason].filter(Boolean).join(' · ')
    r.end = at
    r.aborted = abort
    r.events = r.events.filter((e) => e.at <= at)
    r.events.push({ at, label: abort ? '중단' : '대조표 제출' })
    store()
    setBusy(false)
    setOpen(false)
    setDone(true)
  }
  if (!active && !r && !done) return null
  if (active && !historyReady)
    return (
      <div className="simLab">
        <HistorySkeleton
          variant="panel"
          label="보수총액 시뮬레이션용 2025년 전체 급여 이력을 동기화하고 있습니다…"
        />
      </div>
    )
  if (!ready)
    return (
      <div className="simLab">
        {locked
          ? '다른 탭에서 이 실험을 사용 중입니다. 해당 탭에서 계속하거나 닫은 뒤 새로고침하세요.'
          : error || '실습 환경 확인 중…'}
      </div>
    )
  const msg = error && (
    <p role="alert" className="simErr">
      {error}
    </p>
  )
  if (!r && done && last)
    return (
      <div className="simLab">
        <section>
          <h2>
            {plans[last.day].name} · {last.aborted ? '미완료' : '제출 완료'} · {secs(elapsed(last))}초
          </h2>
          <p>제출한 대조표는 잠겼습니다. 채점 결과는 Day 4 이후 공개합니다.</p>
          {last.issue && <p className="simErr">{last.issue}</p>}
          <label>
            사용한 도구와 오래 걸린 이유
            <input
              value={last.note || ''}
              maxLength={250}
              onChange={(e) => {
                last.note = e.target.value
                store()
              }}
            />
          </label>
          <label>
            <input
              type="checkbox"
              disabled={!!last.issue && last.issue !== '외부 방해'}
              checked={!!last.issue}
              onChange={(e) => {
                last.issue = e.target.checked ? '외부 방해' : ''
                store()
              }}
            />{' '}
            중단·방해 또는 비교 제외 사유 있음
          </label>
          <button onClick={() => void workbook(last, true)}>제출 대조표 XLSX</button>{' '}
          <button className="em" onClick={() => setDone(false)}>
            {active ? '수행 기록 보기' : '닫기 · 시뮬레이션 메뉴에서 기록 확인'}
          </button>
          {msg}
        </section>
      </div>
    )
  if (!r)
    return (
      <div className="simLab">
        <section>
          {['v1', 'v2'].map((v) => {
            const data = localStorage.getItem(KEY.replace('v3', v))
            return data ? (
              <details key={v}>
                <summary>이전 실습 기록 보관함 · {v}</summary>
                <button
                  onClick={() =>
                    downloadBlob(new Blob([data], { type: 'application/json' }), '이전실습-' + v + '.json')
                  }
                >
                  이전 기록 JSON 받기
                </button>
              </details>
            ) : null
          })}
          <small>실무 시뮬레이션　 /　급여 · 2025년</small>
          <h2>보수총액 차액 원인 규명</h2>
          <p>
            전체 지급 대상자와 실습 전용 SIM 사번 중 정정이 필요한 직원을 찾아 최초 발생월, 원인, 근거와 후속
            조치를 기록하세요.
          </p>
          <div className="simSteps">
            {plans.map((q, i) => (
              <div key={q.name} className={day === i ? 'current' : ''}>
                {q.name}　{q.mode}
                <br />
                {day > i
                  ? runs.current[i].aborted
                    ? '중단'
                    : '제출 완료'
                  : day === i
                    ? '다음 과제'
                    : '대기'}
              </div>
            ))}
          </div>
          {p && (
            <>
              <Guide />
              <p className="simHint">
                시작하면 검토 자료 10개 시트를 다운로드하고 시간을 잽니다. 앱을 미리 열어 두고 다운로드를
                허용하세요. 시작부터 제출까지 창 전환과 대기를 포함합니다. 새로고침은 비교에서 제외됩니다.
              </p>
              <p>
                가상 자료 전용 · 각 회차는 2025년 지급완료 원장 전체를 복사해 구성합니다. 하루 한 회를
                권장합니다. 모든 과제의 공단 기재액은 실습용으로 구성했습니다. 이 브라우저에 입력한 대조표와
                실습 자료, 행동 시각을 보관합니다. 검색어와 Excel 내부 조작은 수집하지 않습니다.
              </p>
              <button className="em" disabled={busy} onClick={begin}>
                {busy ? '원장 확인 중…' : p.name + ' ' + p.mode + ' 시작 · XLSX 받기'}
              </button>
            </>
          )}
          {msg}
        </section>
        {day > 0 && <Report runs={runs.current} />}
      </div>
    )
  return (
    <div className="simLab">
      <div className="simBar">
        <b>
          {p.name}　{p.mode} · {secs(elapsed(r))}초
        </b>
        <span>
          {r.rows.length}명 · {r.rows.reduce((n, c) => n + c.months.length, 0)}건
        </span>
        <button
          onClick={() => {
            log('자료 다시 받기')
            void workbook(r)
          }}
        >
          자료 다시 받기
        </button>
        <button
          className="em"
          onClick={() => {
            log(open ? '결과표 닫기' : '결과표 열기')
            setOpen(!open)
          }}
        >
          {open ? '결과표 접기' : '결과표 작성'}
        </button>
        <button disabled={busy} onClick={() => end(true)}>
          중단
        </button>
      </div>
      {(active || open) && (
        <>
          <p>
            {p.mode === 'Excel'
              ? 'Excel에서 사번과 귀속월을 기준으로 대조하세요.'
              : '결과표를 열고 변동·불일치 필터로 월별 증빙을 비교하세요.'}
          </p>
          <Guide />
        </>
      )}
      {open && (
        <section>
          <Review r={r} store={store} log={log} busy={busy} />
          <button disabled={busy} className="em" onClick={() => end()}>
            대조표 제출 · 시간 종료
          </button>
        </section>
      )}
      {msg}
    </div>
  )
}
