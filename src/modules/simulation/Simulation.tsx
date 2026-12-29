import { useEffect, useState, useRef } from 'react'
import { HistorySkeleton } from '../../components/HistorySkeleton'
import { useHistorySync } from '../../components/HistorySyncContext'
import type { PayrollService } from '../payroll/payrollService'
import { downloadBlob } from '../attendance/attendanceFiles'
import { plans, solve, grade, valid, readCases, workbook, fields, decisions, parse, type Run } from './engine'

const KEY = 'lemonpai.simulation.remuneration.2025.v1'
const load = (): Run[] => JSON.parse(localStorage.getItem(KEY) || '[]')
const fmt = (v: number | string) => v.toLocaleString('ko-KR')
const secs = (n: number) => (n / 1000).toFixed(1)
const elapsed = (r: Run) => (r.end ?? Date.now()) - r.start
function json(runs: Run[]) {
  downloadBlob(
    new Blob([JSON.stringify({ version: 1, year: 2025, runs }, null, 2)], { type: 'application/json' }),
    '보수총액_행동기록.json',
  )
}
function Guide() {
  return (
    <details className="simGuide">
      <summary>업무 기준과 두 방식의 진행 방법</summary>
      <p>
        마감 전 두 직원의 급여대장과 고용보험 공단 기재액을 대조하고, 연간 차액을 설명할 증빙과 후속 조치를
        남깁니다. 이 과제는 가상 자료의 내부 대조입니다.
      </p>
      <ol>
        <li>
          <b>연간 차액</b>은 연간 과세보수(총지급 − 비과세)의 합에서 공단 고용 보수총액을 뺀 값입니다.
        </li>
        <li>
          <b>최대 월</b>은 월별 과세보수 − 해당 월 기신고 보수월액의 절댓값이 가장 큰 달입니다. 동률이면 빠른
          달을 씁니다. 차액과 원인 금액은 부호를 유지하세요.
        </li>
        <li>
          그 달의 지급 기본급 − 기준급여, 정기상여, 과세수당을 각각 기입하세요. 없으면 0입니다. 기준급여와 기신고 보수월액도 월별로 대조하세요.
        </li>
        <li>
          <b>연간 설명액</b>은 위 세 원인의 전체 지급월 합계입니다. 부호를 유지합니다. <b>잔여 차액</b>은 연간
          차액 − 연간 설명액입니다. 한 달이라도 총지급에서 비과세를 뺀 금액이 지급 기본급·정기상여·과세수당 합계와 다르면 급여 원장 재검토를 우선 선택하세요.
          그 외에는 기준급여와 기신고 보수월액이 다르거나 잔여 차액의 절댓값이 10원을 초과하면 기신고 이력 확인, 나머지는 대조 완료입니다.
        </li>
      </ol>
      <p>
        <b>Excel</b>　시작과 함께 내려받은 통합문서의 급여대장·신고이력·공단비교를 사번과 귀속월 기준으로
        대조합니다. 정렬, 조회 함수, 피벗, Power Query와 사용하던 양식을 허용합니다. 원본 HRIS를 조회하지
        마세요.
      </p>
      <p>
        <b>LemonpAI</b>　급여 → 4대보험 신고 → 보수총액에서 2025년 연동 완료 후 ‘공단 신고서 비교 업로드’에
        방금 받은 해당 Day 파일을 넣습니다. 2명 매칭을 확인하고 사번을 검색해 각 행의 ‘월별 비교’를 여세요.
        연간 합계의 월 보수 차액은 기신고 기준입니다. 신고서 저장·일괄 적용은 필요 없습니다.
      </p>
      <p>
        결과표를 열어도 계속 측정합니다. 본 과제의 채점은 4회 이후 공개합니다. 제출을 누르면 결과표가
        확정됩니다. 중단 사유와 사용 도구는 제출 후 기록합니다. 다른 탭에서 동시에 실행하지 마세요. 원자료는
        가상 고용보험 대조에만 사용하세요.
      </p>
    </details>
  )
}
function phases(r: Run) {
  const first = r.form ?? r.end ?? r.start
  const offset = first - r.start
  return [offset, elapsed(r) - offset]
}
function Report({ runs }: { runs: Run[] }) {
  const complete = runs.length === 4
  const pairs = [
      [0, 1],
      [3, 2],
    ],
    diff = ([x, y]: number[]) => elapsed(runs[x]) - elapsed(runs[y])
  const ok = complete && runs.every(valid)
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
                '정확한 행',
                '항목',
                '확인 누락',
                '과잉 확인',
                '비교 상태',
              ].map((t) => (
                <th key={t}>{t}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {runs.map((r, i) => {
              const s = grade(r),
                fail = (need: boolean) =>
                  s.filter(
                    (row, j) =>
                      !row[8] &&
                      (solve(r.rows[j])[8] !== decisions[0]) === need &&
                      (need || [decisions[1], decisions[2]].includes(r.answers[j][8])),
                  ).length
              return (
                <tr key={i}>
                  <td>{plans[i].name}</td>
                  <td>{plans[i].mode}</td>
                  <td>{r.form ? secs(r.form - r.start) + '초' : '—'}</td>
                  <td>{r.form ? secs(phases(r)[1]) + '초' : '—'}</td>
                  <td>{secs(elapsed(r))}초</td>
                  <td>{complete ? s.filter((x) => x.every(Boolean)).length + '/2' : '—'}</td>
                  <td>{complete ? s.flat().filter(Boolean).length + '/18' : '—'}</td>
                  <td>{complete ? fail(true) : '—'}</td>
                  <td>{complete ? fail(false) : '—'}</td>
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
            r.rows.map((c, j) => (
              <div key={c.id}>
                <b>{c.id} · 내 답 → 기준값</b>
                <p>
                  {solve(c).map((x, k) =>
                    grade(r)[j][k] ? null : (
                      <span className="simErr" key={k}>
                        {fields[k]} {r.answers[j][k] || '미응답'} → {fmt(x)}　
                      </span>
                    ),
                  )}
                  {grade(r)[j].every(Boolean) && '모두 일치'}
                </p>
                <p>
                  연간 차액 {fmt(solve(c)[0])}원 = 설명액 {fmt(solve(c)[6])}원 + 잔여 {fmt(solve(c)[7])}원 ·{' '}
                  {solve(c)[8]}
                </p>
              </div>
            ))}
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
    const click = (ev: Event) => {
      const el = ev.target as Element
      if (!el.closest || el.closest('.simLab')) return
      const b = el.closest('button')
      if (!b) return
      const name = b.textContent?.trim() || ''
      if (b.matches('.remDetailBtn')) {
        const t = b.closest('tr')?.querySelector('.remEmployeeSub')?.textContent || ''
        log('월별 비교 ' + (r.rows.find((x) => t.includes(x.id))?.id || '기타'))
        return
      }
      if (
        b.closest('nav,.moduleTabs,.remFilterPills,.remActionGroup,.remDetailModal') ||
        name === '연간 급여 불러오기'
      ) {
        const label = [
          '급여',
          '4대보험 신고',
          '보수총액',
          '개인별 보험료',
          '공단 신고서 비교 업로드',
          '연간 급여 불러오기',
          '상세 확인 요망',
          '차액 발생',
          '차액 사유 확인',
          '전체',
          '닫기',
        ].find((s) => name === s || name.startsWith(s + ' '))
        log(label || '기타 메뉴·필터')
      }
    }
    const change = (ev: Event) => {
      const t = ev.target as HTMLElement
      const label = t.getAttribute('aria-label')
      if (label === '공단 보수총액신고서 비교 파일 업로드') log('공단 파일 선택')
      if (label === '보수총액 대상자 검색') log('대상자 검색')
      if (label === '보수총액 신고연도') log('신고연도 선택')
    }
    const matched = () => {
      if (p.mode !== 'LemonpAI' || r.events.some((e) => e.label === '공단 자료 반영')) return
      const trs = Array.from(document.querySelectorAll('tr:has(.remSourceTag.file)'))
      if (
        r.rows.every((c) =>
          trs.some(
            (tr) =>
              tr.querySelector('.remEmployeeSub')?.textContent?.includes(c.id) &&
              Number((tr.querySelectorAll('input')[1]?.value || '').replace(/[^0-9]/g, '')) === c.agency,
          ),
        )
      )
        log('공단 자료 반영')
    }
    const watcher = new MutationObserver(matched)
    if (p.mode === 'LemonpAI')
      watcher.observe(document.querySelector('main')!, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['class'],
      })
    window.addEventListener('blur', blur)
    window.addEventListener('focus', focus)
    document.addEventListener('click', click, true)
    document.addEventListener('change', change, true)
    return () => {
      clearInterval(timer)
      watcher.disconnect()
      window.removeEventListener('blur', blur)
      window.removeEventListener('focus', focus)
      document.removeEventListener('click', click, true)
      document.removeEventListener('change', change, true)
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
    if (
      !abort &&
      r.answers.some((row) =>
        row.some((x, k) =>
          k === 8 ? !x : !Number.isSafeInteger(parse(x)) || (k === 1 && (parse(x) < 1 || parse(x) > 12)),
        ),
      )
    ) {
      err('금액은 정수, 최대 월은 1~12, 사유가 없는 금액은 0으로 입력하고 조치를 선택하세요.')
      return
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
    if (!abort && p.mode === 'LemonpAI' && !r.events.some((e) => e.label === '공단 자료 반영'))
      reason += ' 공단 파일 매칭 기록 없음'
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
        <HistorySkeleton variant="panel" label="보수총액 시뮬레이션용 2025년 전체 급여 이력을 동기화하고 있습니다…" />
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
          <small>실무 시뮬레이션　 /　급여 · 2025년</small>
          <h2>보수총액 차액 원인 규명</h2>
          <p>
            두 직원의 연간 차액을 월별 지급 내역으로 설명하고, 남은 금액과 후속 조치를 대조표에 기록하세요.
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
                시작하면 {p.mode === 'Excel' ? '원자료 3시트' : '공단 비교 파일'}를 다운로드하고 시간을
                잽니다. 앱을 미리 열어 두고 다운로드를 허용하세요. 시작부터 제출까지 창 전환과 대기를
                포함합니다. 새로고침은 비교에서 제외됩니다.
              </p>
              <p>
                가상 자료 전용 · 각 회차는 직원 2명의 월별 급여 18건입니다. 하루 한 회를 권장합니다. 모든
                과제의 공단 기재액은 실습용으로 구성했습니다. 이 브라우저에 입력한 대조표와 실습 자료, 행동
                시각을 보관합니다. 검색어와 Excel 내부 조작은 수집하지 않습니다.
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
        <span>{p.codes.join('　')}</span>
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
              ? '다운로드한 원자료 세 시트를 Excel에서 대조하세요.'
              : '왼쪽 급여 → 4대보험 신고 → 보수총액 → 2025년 → 공단 신고서 비교 업로드 → 2명 매칭 후 월별 비교. 급여 화면 위에서 결과표를 열 수 있습니다.'}
          </p>
          <Guide />
        </>
      )}
      {open && (
        <section>
          <h3>팀장 제출용 대조표 · 원 단위</h3>
          <p>
            일할 증감·정기상여·과세수당은 최대 월 금액만 입력하세요. 차감은 음수, 없으면 0입니다. 직원별 숫자
            8칸을 Excel에서 한 줄로 붙여넣을 수 있습니다.
          </p>
          {r.rows.map((c, j) => (
            <fieldset disabled={busy} key={c.id}>
              <legend>{c.id}</legend>
              <div className="simFields">
                {fields.map((f, k) => {
                  const edit = (v: string) => {
                    if (!r.form) {
                      r.form = Date.now()
                      log('첫 입력')
                    }
                    r.answers[j][k] = v
                    store()
                  }
                  const paste = (e: React.ClipboardEvent<HTMLInputElement>) => {
                    const text = e.clipboardData.getData('text/plain').trimEnd()
                    if (!text.includes('\t')) return
                    e.preventDefault()
                    const values = text.split('\t')
                    if (values.length + k > 8 || values.some((x) => !Number.isSafeInteger(parse(x)))) {
                      err('한 직원의 숫자 열만 순서대로 붙여넣으세요.')
                      return
                    }
                    if (!r.form) {
                      r.form = Date.now()
                      log('첫 입력')
                    }
                    values.forEach((v, h) => (r.answers[j][k + h] = v))
                    err('')
                    log('금액 묶음 입력')
                  }
                  return (
                    <label key={f}>
                      {f}
                      {k === 8 ? (
                        <select
                          aria-label={c.id + ' ' + f}
                          value={r.answers[j][k]}
                          onChange={(e) => edit(e.target.value)}
                        >
                          <option value="">선택</option>
                          {decisions.map((d) => (
                            <option key={d}>{d}</option>
                          ))}
                        </select>
                      ) : (
                        <input
                          aria-label={c.id + ' ' + f}
                          onPaste={paste}
                          maxLength={18}
                          autoComplete="off"
                          value={r.answers[j][k]}
                          onChange={(e) => edit(e.target.value)}
                          onBlur={() => log(c.id + ' ' + f + ' 입력란 이탈')}
                        />
                      )}
                    </label>
                  )
                })}
              </div>
            </fieldset>
          ))}
          <button disabled={busy} className="em" onClick={() => end()}>
            대조표 제출 · 시간 종료
          </button>
        </section>
      )}
      {msg}
    </div>
  )
}
