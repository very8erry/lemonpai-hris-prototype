import { useState, useEffect, useMemo, useRef } from 'react'
import { ArrowRight, Plus, RefreshCw, LockKeyhole } from 'lucide-react'
import { seoulDate } from '../payroll/companyInfo'
import { active, admin, board, label, phases, type Actor, type Source, type State } from './model'
import { scopeView } from './workflow'
import type { ReviewRepository } from './repository'
import { targets, emptyRound } from './structure'
import { Btn, Field, useSelection, opts, type Context } from './ui'
import { Dictionary, PolicyView, RoundForm } from './Setup'
import { Forms, Goals, Roster } from './ReviewForms'
import { Results, Analysis, HistoryView } from './Results'
import { Promotions, Rewards } from './Decisions'
import { EligibilityModal, TargetCountChip } from './EligibilityModal'
import { StageDetailPanel } from './StageDetailPanel'
import { TheoryReference } from './TheoryReference'
import './review.css'

const pages: Record<string, (ctx: Context) => React.ReactNode> = {
  '평가 현황': Roster,
  '직무·역량': Dictionary,
  평가제도: PolicyView,
  '목표·실적': Goals,
  '평가 작성': Forms,
  '검증·조정': Results,
  '승진 심사': Promotions,
  '보상 시뮬레이션': Rewards,
  분석: Analysis,
  이력: HistoryView,
  '평가 이론·로직': TheoryReference,
  '내 결과': Results,
}
const committeePages = [
  '평가 현황',
  '평가제도',
  '평가 작성',
  '검증·조정',
  '승진 심사',
  '보상 시뮬레이션',
  '분석',
  '이력',
  '평가 이론·로직',
]
export function PerformancePage({
  repo,
  onChanged,
}: {
  repo: ReviewRepository
  onChanged: () => Promise<void>
}) {
  const [loaded, put] = useState<{ state: State; src: Source }>(),
    [alert, message] = useState(''),
    [busy, wait] = useState(false)
  const pending = useRef(false)
  const action = async (fn: () => Promise<void>, notice?: string) => {
    if (pending.current) return
    pending.current = true
    wait(true)
    message('')
    try {
      await fn()
      if (notice) message(notice)
    } catch (e) {
      message('확인 필요 · ' + (e as Error).message)
    } finally {
      pending.current = false
      wait(false)
    }
  }
  const reload = async () => put(await repo.load())
  useEffect(() => {
    void action(reload)
  }, [])
  useEffect(() => {
    if (!alert || alert.startsWith('확인 필요')) return
    const timeout = setTimeout(() => message(''), 3000)
    return () => clearTimeout(timeout)
  }, [alert])
  return (
    <div className="ev" aria-busy={busy}>
      {alert && (
        <button
          role="alert"
          className={'ev-notice ' + (alert.startsWith('확인') ? 'err' : '')}
          onClick={() => message('')}
        >
          {alert}　×
        </button>
      )}
      {loaded ? (
        <Workspace {...{ ...loaded, repo, put, onChanged, action, reload }} />
      ) : (
        <Btn onClick={() => action(reload)}>{busy ? '평가 준비 중' : '다시 열기'}</Btn>
      )}
    </div>
  )
}
function Workspace({
  state: st,
  src,
  repo,
  put,
  action,
  reload,
  onChanged,
}: {
  state: State
  src: Source
  repo: ReviewRepository
  put: (x: { state: State; src: Source }) => void
  action: Context['action']
  reload: () => Promise<void>
  onChanged: () => Promise<void>
}) {
  const [rid, select] = useState(''),
    [page, go] = useState('평가 현황'),
    [a, actor] = useState<Actor>(admin),
    [modal, edit] = useState(''),
    [stageView, setStageView] = useState<number | null>(null),
    [showEligibility, setShowEligibility] = useState(false)
  const [org, setOrg] = useState(''),
    [grade, level] = useState(''),
    [job, setJob] = useState(''),
    [query, search] = useState(''),
    [status, stage] = useState('')
  const selection = useSelection(),
    hr = a.role === '인사담당자',
    committee = a.role === '위원회',
    manager = hr || committee
  const list = st.rounds.filter((x) => a.role !== '직원' || x.phase === 7)
  const r =
    list.find((x) => x.id === rid) ??
    list[0] ??
    emptyRound(src.company, st.catalog, +seoulDate().slice(0, 4))
  const all = useMemo(() => targets(src, r.catalog, r.asOf), [src, r.asOf, r.catalog])
  const tabs = hr
    ? Object.keys(pages).slice(0, -1)
    : committee
      ? committeePages
      : a.role === '평가자'
        ? ['평가 작성']
        : ['내 결과']
  const people = scopeView(r, a).filter((x) => page === '평가 현황' || !x.excluded)
  const rows = people.filter(
    (s) =>
      (!query || label(s.person).includes(query.trim())) &&
      (!org || s.person.org === org) &&
      (!grade || s.person.grade === grade) &&
      (!job || s.person.job === job) &&
      (!status ||
        s.reviews.filter((v) => manager || v.by === a.id).every((v) => v.submitted) ===
          (status === '제출 완료')),
  )
  const ids = rows.filter((x) => selection.ids.includes(x.person.id)).map((x) => x.person.id)
  function clear() {
    selection.set([])
    search('')
    setOrg('')
    level('')
    setJob('')
    stage('')
  }
  const switchRound = (id: string) => {
    select(id)
    clear()
    if (!manager) actor({ ...a, id: '' })
  }
  const commit: Context['commit'] = async (cmd, after) => {
    const updated = await repo.save(st.rev, cmd.kind === '회차 저장' ? cmd.draft.id : r.id, a, cmd)
    put(updated)
    selection.set([])
    after?.()
  }
  const send: Context['send'] = (cmd, after) => action(() => commit(cmd, after), cmd.kind + ' 완료')
  const ctx: Context = {
    r,
    st,
    src,
    a,
    all,
    rows,
    ids,
    hr,
    committee,
    selection,
    send,
    commit,
    action,
    reload,
    go,
    appoint: (id, day) =>
      action(async () => {
        const e = await repo.appoint(st.rev, r.id, id, day, a)
        await reload()
        await onChanged()
        if (e.reviewReason) throw Error(e.reviewReason)
      }, '인사발령 등록 완료'),
    deliver: (id) =>
      action(async () => {
        await repo.deliver(st.rev, r.id, id, a)
        await reload()
        await onChanged()
      }, '급여 전달 완료'),
  }
  const Sheet = pages[page],
    subjects = active(r),
    forms = subjects.flatMap((s) => s.reviews),
    done = forms.filter((v) => v.submitted).length
  const onRole = (role: string) => {
    actor(
      role === '인사담당자'
        ? admin
        : role === '위원회'
          ? board
          : { id: '', role: role as Actor['role'] },
    )
    go(role === '평가자' ? '평가 작성' : role === '직원' ? '내 결과' : '평가 현황')
    clear()
  }
  const choices = all.filter((t) =>
    a.role === '평가자' ? forms.some((v) => v.by === t.id) : subjects.some((s) => s.person.id === t.id),
  )
  const current = r.windows[r.phase],
    late = r.phase < 7 && current?.to < seoulDate()
  return (
    <>
      <div className="ev-top">
        <h2>인사평가</h2>
        <div className="ev-line">
          <Field
            name="평가회차"
            width={205}
            value={r.id}
            options={list.map((x) => [x.id, x.name] as [string, string])}
            on={switchRound}
          />
          <Field
            name="역할 실습"
            width={132}
            options={['인사담당자', '평가자', '위원회', '직원']}
            value={a.role}
            on={onRole}
          />
          {!manager && (
            <Field
              name={a.role}
              value={a.id}
              on={(id) => actor({ ...a, id })}
              options={[['', '본인 선택'], ...choices.map((t) => [t.id, label(t)] as [string, string])]}
            />
          )}
          {hr && (
            <Btn primary onClick={() => edit('new')}>
              <Plus />새 회차
            </Btn>
          )}
          <Btn tip="다시 불러오기" onClick={() => action(reload)}>
            <RefreshCw />
            <span>갱신</span>
          </Btn>
        </div>
      </div>
      <div className="ev-tabs">
        {tabs.map((t) => (
          <button
            key={t}
            aria-pressed={page === t}
            onClick={() => {
              go(t)
              clear()
            }}
          >
            {t}
          </button>
        ))}
      </div>
      {list.length === 0 && page !== '직무·역량' ? (
        <p>{hr ? '새 회차를 만드세요.' : '열람할 수 있는 평가회차가 없습니다.'}</p>
      ) : !manager && !a.id ? (
        <p>역할 실습에서 본인을 선택하세요.</p>
      ) : (
        <>
          {manager && ['평가 현황', '평가제도'].includes(page) && (
            <div className="ev-overview">
              <div className="ev-line">
                <strong>{r.name}</strong>
                <span>
                  {r.start} ~ {r.end}
                </span>
                <span className="ev-grow" />
                {!!r.phase && (
                  <small>
                    <LockKeyhole size={13} /> 기준 {r.policy.version.split('-')[0]}
                  </small>
                )}
                {hr && !r.phase && (
                  <>
                    <Btn onClick={() => edit('edit')}>기준 수정</Btn>
                    <Btn
                      onClick={() => {
                        if (confirm(r.name + ' 회차를 삭제하시겠습니까?'))
                          send({ kind: '회차 삭제' }, () => switchRound(''))
                      }}
                    >
                      회차 삭제
                    </Btn>
                  </>
                )}
                {hr && r.phase < 7 && (
                  <Btn
                    primary
                    onClick={() => {
                      if (
                        confirm(
                          r.name +
                            ' · ' +
                            phases[r.phase + 1] +
                            ' 단계로 진행하시겠습니까?' +
                            (!r.phase ? ' 적용 기준과 대상을 보존합니다.' : ''),
                        )
                      )
                        send({ kind: '단계 진행' })
                    }}
                  >
                    {
                      [
                        '평가 시작',
                        '목표 확정',
                        '제출 마감',
                        '점수 산출',
                        '검증 시작',
                        '최종 확정',
                        '결과 공개',
                      ][r.phase]
                    }
                    <ArrowRight />
                  </Btn>
                )}
              </div>
              <ol className="ev-steps">
                {phases.map((t, i) => {
                  const win = r.windows[i]
                  return (
                    <li key={t} className={i < r.phase ? 'done' : i === r.phase ? 'current' : ''}>
                      <button
                        type="button"
                        className="ev-step-btn"
                        title={`${i + 1}단계 ${t} (${win?.from ?? ''} ~ ${win?.to ?? ''}) 수행 내역 보기`}
                        onClick={() => setStageView(i)}
                      >
                        <span>{i < r.phase ? '✓' : i + 1}</span>
                        {t}
                        {win && (
                          <small>
                            {win.from.slice(5)}~{win.to.slice(5)}
                          </small>
                        )}
                      </button>
                    </li>
                  )
                })}
              </ol>
              <div className="ev-progress">
                <span className={late ? 'ev-warn' : ''}>
                  {late ? '마감 경과' : r.phase === 7 ? '공개일정' : '현 단계'} · {current.from} ~{' '}
                  {current.to}
                </span>
                <progress value={done} max={forms.length || 1} />
                <b>
                  {done} / {forms.length}건 제출
                </b>
                <span>
                  대상 {subjects.length}명　제외 {r.subjects.length - subjects.length}명{' '}
                  <button
                    type="button"
                    className="ev-evidence-link-btn"
                    onClick={() => setShowEligibility(true)}
                  >
                    전체 재직 {all.length}명 중 선정 사유
                  </button>
                </span>
              </div>
            </div>
          )}
          {manager && !['직무·역량', '평가제도', '이력', '평가 이론·로직'].includes(page) && (
            <div className="ev-line ev-search">
              <Field
                name="조직"
                value={org}
                on={setOrg}
                options={[
                  ['', '모든 조직'],
                  ...Array.from(new Set(people.map((s) => s.person.org))).map(
                    (x) => [x, src.organs[x] || x] as [string, string],
                  ),
                ]}
              />
              <Field
                name="직무"
                value={job}
                on={setJob}
                options={opts(
                  people.map((s) => s.person.job),
                  '모든 직무',
                )}
              />
              <Field
                name="직급"
                value={grade}
                width={96}
                on={level}
                options={opts(
                  people.map((s) => s.person.grade),
                  '모든 직급',
                )}
              />
              <Field
                name="제출 상태"
                value={status}
                width={105}
                on={stage}
                options={opts(['미제출', '제출 완료'], '모든 상태')}
              />
              <Field name="직원 검색" width={140} value={query} on={search} hint="이름 또는 사번" />
              <Btn onClick={clear}>필터 해제</Btn>
              <TargetCountChip
                filteredCount={rows.length}
                totalEnrolled={people.length}
                totalEligible={all.length}
                isFiltered={Boolean(org || job || grade || status || query.trim())}
                onOpenReason={() => setShowEligibility(true)}
              />
            </div>
          )}
          <div className="ev-content">
            <Sheet key={page + r.id + st.rev + a.id} {...ctx} />
          </div>
        </>
      )}
      {stageView !== null && (
        <StageDetailPanel
          ctx={ctx}
          phaseIdx={stageView}
          onChangePhase={setStageView}
          close={() => setStageView(null)}
        />
      )}
      {showEligibility && (
        <EligibilityModal ctx={ctx} close={() => setShowEligibility(false)} />
      )}
      {modal && (
        <RoundForm
          ctx={ctx}
          create={modal === 'new'}
          close={() => edit('')}
          select={(id) => {
            switchRound(id)
            go('평가 현황')
          }}
        />
      )}
    </>
  )
}
