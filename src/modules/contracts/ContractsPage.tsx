import {ResignationPage} from './ResignationPage'
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Download, FilePlus2, Files, Save, Upload, UserRound } from 'lucide-react'
import type { PolicyDocument } from '../operations/operations'
import type { EmployeeView } from '../../domain/types'
import { Button } from '../../components/ui/button'
import { Input } from '../../components/ui/input'
import { NativeSelect } from '../../components/ui/native-select'
import { seoulDate } from '../payroll/companyInfo'
import { storeFile } from '../../domain/attachments'
import { Registry, progress } from './Registry'
import { BatchEditor, Roster, type Candidate } from './Roster'
import { blankChange, changeError, eligible, groupLetters, linked, rosterAt, retention } from './register'
import { reviewLetter, deltas, renderText, startLetter, type Letter, type Terms } from './model'
import { LetterRepository, batchGuard } from './repository'
import { Difference, LocalInput, Studio } from './Shared'
import { TermsEditor } from './TermsEditor'
import { Paper } from './Paper'
import { ContractSyncModal } from './ContractSyncModal'

function ReferencePhotos({ files }: { files: File[] }) {
  const [urls, set] = useState<string[]>([])
  useEffect(() => {
    const next = files.map((f) => URL.createObjectURL(f))
    set(next)
    return () => next.forEach((url) => URL.revokeObjectURL(url))
  }, [files])
  return (
    <div className="studioPhotos">
      {urls.map((url, i) => (
        <img src={url} key={url} alt={'대조할 원문 ' + (i + 1) + '쪽'} />
      ))}
    </div>
  )
}
const RulesWizard = lazy(() => import('./RulesWizard').then(m => ({ default: m.RulesWizard })))
const steps = ['직원·양식 선택', '계약 내용 확인', '검토결과 확인', '계약서 미리보기']
const keywords = ['임금', '계산', '지급', '근로시간', '휴게', '휴일', '연차', '근무장소', '업무', '교부']
function comparison(text: string) {
  const compact = text.replace(/\s/g, '')
  return keywords.filter((k) => !compact.includes(k))
}
export function ContractsPage({ payroll,companyName,
  employees,
  companyId,
  initialDocument,
  repo,
  initial,
  openEmployee,
  onMasterSynced,
}: {
  payroll: import('../payroll/payrollService').PayrollService
  companyName:string
  employees: EmployeeView[]
  companyId: string
  initialDocument: string
  repo: LetterRepository
  initial: string
  openEmployee: (id: string) => void
  onMasterSynced?: (message: string) => Promise<void> | void
}) {
  const [resigning,setResigning]=useState(false)
  const [rulesMode,setRulesMode]=useState(false)
  const [rulesWizard,setRulesWizard]=useState<PolicyDocument|'new'|null>(null)
  const [workRulesDocs,setWorkRulesDocs]=useState<PolicyDocument[]>([])
  const [docs, list] = useState<Letter[]>([]),
    [pending, busy] = useState(false),
    [error, fail] = useState(''),
    [message, say] = useState('')
  const [scope, filter] = useState(initial),
    [delivery, ledger] = useState(false)
  const [directory, roster] = useState<Awaited<ReturnType<LetterRepository['rosterData']>>>()
  const [amend, mode] = useState(false),
    [change, editChange] = useState(blankChange)
  const initialId = useRef(initialDocument)
  const signedInput = useRef<HTMLInputElement>(null)
  const [step, go] = useState(-1),
    [letter, show] = useState<Letter>(),
    [date, asOf] = useState(seoulDate()),
    [targets, pick] = useState<string[]>([])
  const [template, choose] = useState(''),
    [reference, read] = useState(''),
    [filename, file] = useState('')
  const [photos, images] = useState<File[]>([])
  const [when, setWhen] = useState(seoulDate()),
    [via, method] = useState('')
  const [syncTarget, setSyncTarget] = useState<Letter | null>(null)
  const [syncRevision, setSyncRevision] = useState(0)
  const [lockedDiffs, setLockedDiffs] = useState<string[]>([])
  const pinned = employees.find((e) => e.employmentId === scope)
  const locked = letter && letter.phase !== '초안',
    t = letter?.terms
  const issues = letter ? reviewLetter(letter) : [],
    changed = letter ? deltas(letter) : []
  const previous = docs.find((d) => d.id === letter?.previous)
  const extra = docs.find((d) => d.id === template)?.terms.additional
  const candidates: Candidate[] = useMemo(() => {
    if (!directory || step < 0) return []
    const groups = groupLetters(docs)
    return rosterAt(employees, directory.assignments, directory.orgs, date).map((e) => {
      const { prior, why } = eligible(groups.get(e.employmentId) ?? [], date, amend)
      return { ...e, prior, why: e.invalid ? '발령 확인' : why }
    })
  }, [employees, directory, date, docs, amend, step])
  const chosen = candidates.filter((e) => targets.includes(e.employmentId))
  const ready = !!targets.length && chosen.length === targets.length && chosen.every((e) => !e.why)
  const batch = amend || targets.length > 1
  const owner = letter && employees.find((e) => linked(letter, e, companyId))
  useEffect(() => {
    let live = true
    void Promise.all([repo.list(), repo.rosterData()])
      .then(([all, r]) => {
        if (!live) return
        list(all)
        roster(r)
        if (initialId.current) {
          const row = all.find((d) => d.id === initialId.current && linked(d, pinned, companyId))
          if (row) open(row)
          else fail('직원과 계약서 연결을 확인하세요.')
          initialId.current = ''
        }
      })
      .catch((e) => {
        if (live) fail(e.message)
      })
    return () => {
      live = false
    }
  }, [repo])
  useEffect(() => {
    let live = true
    if (!letter || letter.phase === '초안') {
      setLockedDiffs([])
      return
    }
    void repo
      .previewMasterSync(letter.id)
      .then((res) => {
        if (live) setLockedDiffs(res.items.map((i) => i.label))
      })
      .catch(() => {
        if (live) setLockedDiffs([])
      })
    return () => {
      live = false
    }
  }, [repo, letter?.id, letter?.rev, letter?.phase, syncRevision])
  async function run(task: () => Promise<void>) {
    if (pending) return
    busy(true)
    fail('')
    say('')
    try {
      await task()
    } catch (e) {
      fail((e as Error).message)
    } finally {
      busy(false)
    }
  }
  function reset() {
    fail('')
    say('')
    images([])
    show(undefined)
    pick([])
    mode(false)
    editChange(blankChange)
    choose('')
    read('')
    file('')
    method('')
    setWhen(seoulDate())
    asOf(seoulDate())
  }
  function open(d: Letter) {
    reset()
    show(d)
    go(d.phase === '초안' ? 1 : 3)
  }
  function begin(person = pinned) {
    reset()
    if (person) {
      filter(person.employmentId)
      const start =
        person.hireDate > seoulDate()
          ? person.hireDate
          : person.terminationDate && person.terminationDate < seoulDate()
            ? person.terminationDate
            : seoulDate()
      if (!docs.some((d) => d.source.employmentId === person.employmentId && d.terms.start === start))
        pick([person.employmentId])
      asOf(start)
    }
    go(0)
  }
  const loadWorkRules = async () => {
    const ops = await payroll.operations()
    setWorkRulesDocs(ops.policyDocuments.filter((d) => d.purpose === 'WORK_RULES'))
  }
  useEffect(() => {
    if (!rulesMode) return
    void loadWorkRules().catch((e) => fail((e as Error).message))
  }, [rulesMode, payroll])
  function changeView(next: boolean) {
    if (pending || (!locked && letter && !confirm('저장하지 않은 편집을 닫고 목록으로 갈까요?'))) return
    setRulesMode(false)
    setRulesWizard(null)
    reset()
    go(-1)
    ledger(next)
    filter('')
  }
  async function uploadSigned(file: File) {
    if (
      !letter ||
      !confirm(
        letter.source.worker +
          ' · ' +
          letter.terms.start +
          ' 계약서의 서명본을 등록할까요? 보관한 원본은 덮어쓸 수 없습니다.',
      )
    )
      return
    await run(async () => {
      const saved = await repo.attachSigned(letter, await storeFile(file))
      show(saved)
      list(await repo.list())
      say('서명본을 보관했습니다.')
    })
  }
  async function downloadSigned() {
    if (!letter) return
    await run(async () => {
      const file = await repo.signedCopy(letter)
      const a = document.createElement('a')
      a.download = '서명본_' + letter.source.number + '_' + letter.terms.start + '.pdf'
      a.href = file.dataUrl
      a.click()
    })
  }
  function update(patch: Partial<Terms>) {
    if (letter && !locked) {
      show({ ...letter, terms: { ...letter.terms, confirmed: false, ...patch } })
      say('')
      fail('')
    }
  }
  async function advance(next: number) {
    fail('')
    say('')
    if (next < 0) {
      go(-1)
      reset()
      return
    }
    if (next === 0 && letter && !confirm('작성 중인 편집을 닫고 대상을 다시 선택할까요?')) return
    if (step === 1 && next === 2 && batch && !letter) {
      if (!ready || (amend && changeError(change))) return
      await run(async () => {
        await repo.batch(targets, date, extra, {
          targets: new Map(chosen.map((e) => [e.employmentId, batchGuard(e, e.prior)])),
          change: amend ? change : undefined,
        })
        list(await repo.list())
        reset()
        go(-1)
        filter('')
        ledger(false)
        say(targets.length + '명의 ' + (amend ? '변경' : '신규') + ' 계약서 초안을 저장했습니다.')
      })
      return
    }
    if (step === 0 && next === 1) {
      if (!ready) return
      if (batch) {
        go(1)
        return
      }
      await run(async () => {
        const source = await repo.source(targets[0], date)
        show(startLetter(source, extra))
        go(1)
      })
      return
    }
    if (next === 0) show(undefined)
    go(next)
  }
  async function save(kind: '초안' | '작성 완료' | '서명 확인' | '교부 확인') {
    if (!letter) return
    await run(async () => {
      const saved = await repo.save(letter, { kind, at: when, via })
      show(saved)
      list(await repo.list())
      say(
        kind === '초안'
          ? '개인별 초안을 저장했습니다.'
          : kind === '교부 확인'
            ? '교부일과 방법을 등록했습니다.'
            : kind === '서명 확인'
              ? '서명일을 등록했습니다.'
              : '작성 완료본을 직원관리 첨부문서에 반영했습니다.',
      )
    })
  }
  async function reload() {
    if (
      !letter ||
      !confirm('기본급·담당 업무·근무장소·근무일정·지급일을 직원 원장 기준으로 다시 불러올까요?')
    )
      return
    await run(async () => {
      const source = await repo.source(letter.source.employmentId, letter.terms.start)
      const next = startLetter(source).terms
      const { job, location, begin, finish, minutes, days, rest, pause, payday, basic, part } = next
      show({
        ...letter,
        source,
        terms: {
          ...letter.terms,
          job,
          location,
          begin,
          finish,
          minutes,
          days,
          rest,
          pause,
          payday,
          basic,
          part,
          unit: next.unit,
          formula: next.formula,
          insurance: next.insurance,
          contact: '',
          confirmed: false,
        },
      })
    })
  }
  async function renew() {
    if (!letter) return
    await run(async () => {
      const start = date,
        source = await repo.source(letter.source.employmentId, start)
      const draft = startLetter(source, letter.terms.additional)
      show({
        ...draft,
        previous: letter.id,
        terms: {
          ...draft.terms,
          title: letter.terms.title,
          extras: letter.terms.extras,
          bonus: letter.terms.bonus,
          holiday: letter.terms.holiday,
          annual: letter.terms.annual,
          insurance: letter.terms.insurance,
          method: letter.terms.method,
        },
      })
      go(1)
    })
  }
  const messages = (
    <>
      {error && (
        <p role="alert" className="studioWarn">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="studioNote">
          {message}
        </p>
      )}
    </>
  )
  if(resigning)return <ResignationPage employees={employees} company={companyName} service={payroll} back={next=>{setResigning(false);changeView(next)}} onRules={()=>{setResigning(false);reset();setRulesMode(true);setRulesWizard(null)}}/>
  return (
    <section className="contractsPage">
      <div className="studioHeading">
        <h2>서류작성</h2>
        {rulesMode ? (
          rulesWizard ? (
            <Button variant="outline" onClick={() => setRulesWizard(null)}>
              <Files />
              취업규칙 목록
            </Button>
          ) : (
            <Button className="studioPrimary" onClick={() => setRulesWizard('new')}>
              <FilePlus2 />새 취업규칙 / 개정안 작성
            </Button>
          )
        ) : step === -1 ? (
          <Button className="studioPrimary" onClick={() => begin()}>
            <FilePlus2 />새 근로계약서
          </Button>
        ) : (
          <Button
            variant="outline"
            disabled={pending}
            onClick={() => {
              if (locked || !letter || confirm('저장하지 않은 편집을 닫고 목록으로 갈까요?'))
                void advance(-1)
            }}
          >
            <Files />
            계약서 목록
          </Button>
        )}
      </div>
      <div className="moduleTabs">
        <Button
          className={!rulesMode && (!delivery || step >= 0) ? 'active' : ''}
          aria-pressed={!rulesMode && (!delivery || step >= 0)}
          onClick={() => changeView(false)}
        >
          근로계약서
        </Button>
        <Button
          className={!rulesMode && delivery && step < 0 ? 'active' : ''}
          aria-pressed={!rulesMode && delivery && step < 0}
          onClick={() => changeView(true)}
        >
          교부 현황
        </Button>
        <Button disabled={step>=0||pending} onClick={()=>{setRulesMode(false);setRulesWizard(null);setResigning(true)}}>사직서</Button>
        <Button
          className={rulesMode ? 'active' : ''}
          aria-pressed={rulesMode}
          disabled={step >= 0 || pending}
          onClick={() => {
            reset()
            setRulesMode(true)
            setRulesWizard(null)
          }}
        >
          취업규칙
        </Button>
      </div>
      {rulesMode && (
        <section className="panel" aria-label="취업규칙 작성">
          <div className="studioNote" style={{ marginBottom: 16 }}>
            서류작성에서 작성·저장 → 회사정보 &gt; 취업규칙 보관 → 급여설정 &gt; 취업규칙 기준 대조 → 연간업무관리 7단계 절차 추적
          </div>
          {messages}
          {rulesWizard ? (
            <Suspense fallback={<p>취업규칙 작성 마법사를 불러오는 중…</p>}>
              <RulesWizard
                doc={rulesWizard === 'new' ? undefined : rulesWizard}
                service={payroll}
                onClose={() => setRulesWizard(null)}
                onSaved={async () => {
                  setRulesWizard(null)
                  await loadWorkRules()
                  say('취업규칙을 회사정보 > 취업규칙에 저장했습니다. 급여설정 > 취업규칙에서 기준값을 대조하고 연간업무관리에서 7단계 절차를 추적하세요.')
                }}
              />
            </Suspense>
          ) : (
            <div style={{ display: 'grid', gap: 12 }}>
              {workRulesDocs.length === 0 ? (
                <p>저장된 취업규칙 문서가 없습니다. 상단의 &apos;새 취업규칙 / 개정안 작성&apos;으로 시작하세요.</p>
              ) : (
                workRulesDocs.map((d) => (
                  <article
                    key={d.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 12,
                      flexWrap: 'wrap',
                      padding: '14px 16px',
                      border: '1px solid var(--border)',
                      borderRadius: 8,
                      background: '#fff',
                    }}
                  >
                    <div>
                      <strong>{d.title}</strong>
                      <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
                        v{d.version} · {d.status === 'Draft' ? '초안' : d.status} · 시행 {d.effectiveDate || '미정'}
                      </div>
                    </div>
                    <Button variant="outline" onClick={() => setRulesWizard(d)}>
                      이 문서 기반 개정안 작성
                    </Button>
                  </article>
                ))
              )}
            </div>
          )}
        </section>
      )}
      {!rulesMode && step === -1 && (
        <Registry
          key={String(delivery) + scope}
          employees={employees}
          companyId={companyId}
          repo={repo}
          docs={docs}
          scope={scope}
          pin={filter}
          delivery={delivery}
          history={(id) => {
            filter(id)
            ledger(false)
          }}
          begin={begin}
          open={open}
          openEmployee={openEmployee}
          onCompareSync={setSyncTarget}
          syncRevision={syncRevision}
        >
          {messages}
        </Registry>
      )}
      {!rulesMode && step >= 0 && (
        <Studio
          title={locked ? letter.terms.title : '근로계약서 작성'}
          steps={batch && !letter ? [steps[0], '대상·내용 검토', '초안 저장'] : steps}
          step={step}
          go={(s) => {
            if (!locked) void advance(s)
          }}
          close={() => {
            if (locked || !letter || confirm('저장하지 않은 편집을 닫을까요?')) void advance(-1)
          }}
          busy={pending}
          blocked={
            (step === 0 && !ready) ||
            (step === 1 && batch && !letter && (!ready || (amend && !!changeError(change)))) ||
            (step === 2 && !!issues.length)
          }
          readOnly={!!locked}
          nextText={step === 1 && batch && !letter ? targets.length + '명 초안 저장' : undefined}
          actions={
            letter && !locked ? (
              <>
                <Button disabled={pending} variant="outline" onClick={() => void save('초안')}>
                  <Save />
                  초안 저장
                </Button>
                {step === 3 && (
                  <Button
                    className="studioPrimary"
                    disabled={pending || !!issues.length}
                    onClick={() => void save('작성 완료')}
                  >
                    작성 완료
                  </Button>
                )}
              </>
            ) : null
          }
        >
          {step === 0 && (
            <>
              <div className="studioStack rosterSetup">
                <div className="rosterFields">
                  <label>
                    작성 구분
                    <NativeSelect
                      aria-label="작성 구분"
                      value={amend ? 'change' : 'new'}
                      onChange={(e) => {
                        mode(e.target.value === 'change')
                        pick([])
                        choose('')
                      }}
                    >
                      <option value="new">신규 계약</option>
                      <option value="change">변경 계약</option>
                    </NativeSelect>
                  </label>
                  <label>
                    {amend ? '변경 적용일' : '근로 시작일'}
                    <Input
                      type="date"
                      value={date}
                      onChange={(e) => {
                        asOf(e.target.value)
                        pick([])
                      }}
                    />
                  </label>
                  {!amend ? (
                    <label>
                      작성 양식
                      <NativeSelect
                        aria-label="작성 양식"
                        value={template}
                        onChange={(e) => choose(e.target.value)}
                      >
                        <option value="">표준 근로계약서</option>
                        {docs
                          .filter((d) => d.terms.additional.some((a) => a.on))
                          .map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.source.number} · {d.terms.start} 특약 재사용
                            </option>
                          ))}
                      </NativeSelect>
                    </label>
                  ) : (
                    <p>기존 완료본을 유지하고 선택한 내용만 바꾼 새 초안을 만듭니다.</p>
                  )}
                </div>
                {template && (
                  <p className="studioWarn">특약에 다른 사람의 이름이나 고정 금액이 있는지 확인하세요.</p>
                )}
                <details>
                  <summary>참고 계약서 불러오기</summary>
                  <div className="studioStack">
                    <p>개인정보를 지운 원문을 현재 화면에서만 대조합니다.</p>
                    <LocalInput
                      busy={busy}
                      onRead={(s, n) => {
                        read(s)
                        file(n)
                      }}
                    />
                    {reference && (
                      <p>
                        {filename} · 본문 {reference.length.toLocaleString()}자
                      </p>
                    )}
                    <label>
                      사진과 직접 대조 · 최대 5장
                      <Input
                        type="file"
                        multiple
                        accept="image/png,image/jpeg,image/webp"
                        onChange={(e) => {
                          const selected = Array.from(e.target.files ?? [])
                          e.target.value = ''
                          if (
                            selected.length > 5 ||
                            selected.some(
                              (f) =>
                                f.size > 10 * 1024 * 1024 ||
                                !['image/png', 'image/jpeg', 'image/webp'].includes(f.type),
                            )
                          ) {
                            fail('사진은 장당 10MB 이내의 PNG, JPG, WebP로 5장까지 선택하세요.')
                            return
                          }
                          fail('')
                          images(selected)
                        }}
                      />
                    </label>
                    {photos.length > 0 && (
                      <Button variant="outline" onClick={() => images([])}>
                        선택한 사진 {photos.length}장 해제
                      </Button>
                    )}
                    {(photos.length > 0 || reference) && (
                      <p>
                        참고 자료는 한 명씩 작성할 때 대조할 수 있습니다. 사진은 직접 읽고 확인합니다.
                      </p>
                    )}
                  </div>
                </details>
              </div>
              <Roster
                rows={candidates}
                targets={targets}
                pick={pick}
                busy={pending}
                amend={amend}
                initial={pinned?.employeeNumber}
              />
            </>
          )}
          {step === 1 && !letter && batch && (
            <BatchEditor
              people={chosen}
              date={date}
              change={amend ? change : undefined}
              set={editChange}
            />
          )}
          {step === 1 && letter && reference && (
            <details>
              <summary>참고 계약서 · {filename}</summary>
              <pre>{reference}</pre>
            </details>
          )}
          {step === 1 && letter && photos.length > 0 && (
            <details>
              <summary>원문 사진 보기 · {photos.length}장</summary>
              <ReferencePhotos files={photos} />
            </details>
          )}
          {step === 1 && letter && (
            <TermsEditor
              letter={letter}
              set={update}
              reload={reload}
              contact={() =>
                void run(async () => {
                  const value = await repo.contact(letter.source)
                  if (!value) throw Error('연결된 주소·연락처가 없습니다.')
                  update({ contact: value })
                })
              }
              loading={pending}
            />
          )}
          {step === 2 && letter && t && (
            <>
              <div className="studioIntro">
                <h3>
                  {letter.source.worker} · <em>계약 조건 대조</em>
                </h3>
                <p>
                  필수 입력과 HRIS 원천 차이를 점검합니다. 최저임금과 특약의 적법성은 별도 판단이
                  필요합니다.
                </p>
              </div>
              <div className="studioSplit">
                <div className="studioStack">
                  {changed.length > 0 && <p className="studioWarn">원천 차이 · {changed.join(', ')}</p>}
                  {!!(changed.length || previous) && (
                    <label>
                      변경·원천 차이 사유
                      <Input value={t.reason} onChange={(e) => update({ reason: e.target.value })} />
                    </label>
                  )}
                  <label className="studioTick">
                    <input
                      type="checkbox"
                      checked={t.confirmed}
                      onChange={(e) => update({ confirmed: e.target.checked })}
                    />
                    채용공고 및 합의한 근로조건과 임금 구성·수당을 대조했습니다.
                  </label>
                  {issues.length ? (
                    <div className="studioWarn">
                      <b>보완 {issues.length}건</b>
                      {issues.map((m) => (
                        <p key={m}>{m}</p>
                      ))}
                    </div>
                  ) : (
                    <p className="studioNote">입력 항목 확인 완료</p>
                  )}
                  {photos.length > 0 && (
                    <details open>
                      <summary>계약서 사진 · 직접 대조</summary>
                      <ReferencePhotos files={photos} />
                    </details>
                  )}
                  {reference && (
                    <details open>
                      <summary>{filename} · 참고 문서 대조</summary>
                      <p>검색되지 않은 표현 · {comparison(reference).join(' / ') || '없음'}</p>
                      <Difference before={reference} after={renderText(letter)} />
                    </details>
                  )}
                  {previous?.text && (
                    <details open>
                      <summary>이전 계약과 비교</summary>
                      <Difference before={previous.text} after={renderText(letter)} />
                    </details>
                  )}
                </div>
                <Paper compact letter={letter} />
              </div>
            </>
          )}
          {step === 3 && letter && (
            <div className="studioSplit final">
              <Paper letter={letter} />
              <div className="studioStack">
                <h3>
                  {letter.source.worker} · {letter.source.number}
                </h3>
                <p className="studioNote">
                  {locked
                    ? progress(letter)
                    : '작성 완료 후 원문은 보존되며 변경 계약을 새로 작성할 수 있습니다.'}
                </p>
                {locked && (
                  <>
                    <Button
                      variant="outline"
                      disabled={!owner}
                      onClick={() => openEmployee(letter.source.employmentId)}
                    >
                      <UserRound />
                      직원 정보 보기
                    </Button>
                    {owner && (
                      <div className="studioStack">
                        <h4>직원관리 · 근태 · 급여 반영</h4>
                        {lockedDiffs.length > 0 ? (
                          <p className="studioWarn">
                            기존 직원정보와 상이 {lockedDiffs.length}건 · {lockedDiffs.join(', ')}
                          </p>
                        ) : (
                          <p className="studioNote">
                            적용일({letter.terms.start}) 기준 직원관리·근태·급여 원장과 일치합니다.
                          </p>
                        )}
                        <Button
                          className={lockedDiffs.length > 0 ? 'studioPrimary' : ''}
                          variant={lockedDiffs.length > 0 ? undefined : 'outline'}
                          disabled={pending}
                          onClick={() => setSyncTarget(letter)}
                        >
                          {lockedDiffs.length > 0
                            ? `상이 항목 비교 · 선택 · 승인 (${lockedDiffs.length}건)`
                            : '원장 비교 · 승인 내역 확인'}
                        </Button>
                      </div>
                    )}
                    <div className="studioStack">
                      <h4>서명·교부 기록</h4>
                      <p>
                        교부 대상 · {letter.source.worker} ({letter.source.number})
                      </p>
                      <p>보존 기한 · {retention(owner?.terminationDate)}</p>
                      <p>외부에서 처리한 결과를 기록합니다. 자동 발송과 전자서명은 수행하지 않습니다.</p>
                      {letter.signedOn && <strong>양측 서명 확인 · {letter.signedOn}</strong>}
                      {letter.signedOn &&
                        (letter.hasSignedCopy ? (
                          <Button
                            variant="outline"
                            disabled={pending}
                            onClick={() => void downloadSigned()}
                          >
                            <Download />
                            서명본 다운로드
                          </Button>
                        ) : (
                          <>
                            <Button
                              variant="outline"
                              disabled={pending}
                              onClick={() => signedInput.current?.click()}
                            >
                              <Upload />
                              서명본 등록 (PDF)
                            </Button>
                            <input
                              ref={signedInput}
                              hidden
                              disabled={pending}
                              type="file"
                              aria-label="서명본 PDF"
                              accept="application/pdf,.pdf"
                              onChange={(e) => {
                                const f = e.target.files?.[0]
                                e.target.value = ''
                                if (f) void uploadSigned(f)
                              }}
                            />
                          </>
                        ))}
                      {letter.issuedOn ? (
                        <strong>
                          {letter.via} 교부 · {letter.issuedOn}
                        </strong>
                      ) : (
                        <>
                          <label>
                            {letter.signedOn ? '교부일' : '양측 서명일'}
                            <Input type="date" value={when} onChange={(e) => setWhen(e.target.value)} />
                          </label>
                          {letter.signedOn && (
                            <label>
                              교부 방법
                              <NativeSelect value={via} onChange={(e) => method(e.target.value)}>
                                {['', '직접', '이메일', '전자계약 서비스', '우편'].map((v) => (
                                  <option key={v} value={v}>
                                    {v || '선택'}
                                  </option>
                                ))}
                              </NativeSelect>
                            </label>
                          )}
                          <Button
                            className="studioPrimary"
                            disabled={pending}
                            onClick={() => void save(letter.signedOn ? '교부 확인' : '서명 확인')}
                          >
                            {letter.signedOn ? '교부 등록' : '서명 등록'}
                          </Button>
                        </>
                      )}
                    </div>
                    {previous?.text && (
                      <details>
                        <summary>이전 계약과 비교</summary>
                        <Difference before={previous.text} after={letter.text!} />
                      </details>
                    )}
                    <details>
                      <summary>변경 계약 작성</summary>
                      <div className="studioStack">
                        <label>
                          새 적용일
                          <Input type="date" value={date} onChange={(e) => asOf(e.target.value)} />
                        </label>
                        <Button disabled={pending} variant="outline" onClick={() => void renew()}>
                          변경 계약 시작
                        </Button>
                      </div>
                    </details>
                  </>
                )}
              </div>
            </div>
          )}
          {messages}
        </Studio>
      )}
      {syncTarget && (
        <ContractSyncModal
          letter={syncTarget}
          repo={repo}
          onClose={() => setSyncTarget(null)}
          onApproved={async (_rec, msg) => {
            setSyncTarget(null)
            setSyncRevision((v) => v + 1)
            say(msg)
            await onMasterSynced?.(msg)
          }}
        />
      )}
    </section>
  )
}
