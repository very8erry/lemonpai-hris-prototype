import { useEffect, useState } from 'react'
import { ArrowRight, ExternalLink, FilePlus2, Files, Save, Search, UserRound } from 'lucide-react'
import type { EmployeeView } from '../../domain/types'
import { Button } from '../../components/ui/button'
import { Input } from '../../components/ui/input'
import { NativeSelect } from '../../components/ui/native-select'
import { seoulDate } from '../payroll/companyInfo'
import { employmentTypeLabel } from '../core-hr/labels'
import { reviewLetter, deltas, renderText, startLetter, type Letter, type Terms } from './model'
import { LetterRepository } from './repository'
import { Difference, LocalInput, Studio } from './Shared'
import { TermsEditor } from './TermsEditor'
import { Paper } from './Paper'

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
const steps = ['직원·양식 선택', '계약 내용 확인', '검토결과 확인', '계약서 미리보기']
const keywords = ['임금', '계산', '지급', '근로시간', '휴게', '휴일', '연차', '근무장소', '업무', '교부']
function comparison(text: string) {
  const compact = text.replace(/\s/g, '')
  return keywords.filter((k) => !compact.includes(k))
}
export function ContractsPage({
  employees,
  repo,
  initial,
  openEmployee,
}: {
  employees: EmployeeView[]
  repo: LetterRepository
  initial: string
  openEmployee: (id: string) => void
}) {
  const [docs, list] = useState<Letter[]>([]),
    [pending, busy] = useState(false),
    [error, fail] = useState(''),
    [message, say] = useState('')
  const [scope, filter] = useState(initial),
    [q, search] = useState(''),
    [status, phase] = useState('')
  const [step, go] = useState(-1),
    [letter, show] = useState<Letter>(),
    [date, asOf] = useState(seoulDate()),
    [targets, pick] = useState<string[]>([])
  const [term, find] = useState(''),
    [template, choose] = useState(''),
    [reference, read] = useState(''),
    [filename, file] = useState('')
  const [photos, images] = useState<File[]>([])
  const [when, setWhen] = useState(seoulDate()),
    [via, method] = useState('')
  const pinned = employees.find((e) => e.employmentId === scope)
  const locked = letter && letter.phase !== '초안',
    t = letter?.terms
  const issues = letter ? reviewLetter(letter) : [],
    changed = letter ? deltas(letter) : []
  const previous = docs.find((d) => d.id === letter?.previous)
  const extra = docs.find((d) => d.id === template)?.terms.additional
  const results = employees.filter(
    (e) =>
      e.employmentType !== 'DISPATCH' &&
      [e.name, e.employeeNumber, e.organizationName]
        .join(' ')
        .toLowerCase()
        .includes(term.trim().toLowerCase()),
  )
  const visible = docs.filter(
    (d) =>
      (!scope || scope === d.source.employmentId) &&
      (!status || d.phase === status) &&
      [d.source.worker, d.source.number, d.terms.title]
        .join(' ')
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  )
  const counts = docs.filter((d) => !scope || d.source.employmentId === scope)
  useEffect(() => {
    void repo
      .list()
      .then(list)
      .catch((e) => fail(e.message))
  }, [repo])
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
    find('')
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
  function begin() {
    reset()
    if (pinned) {
      pick([pinned.employmentId])
      find(pinned.employeeNumber)
      asOf(
        pinned.hireDate > seoulDate()
          ? pinned.hireDate
          : pinned.terminationDate && pinned.terminationDate < seoulDate()
            ? pinned.terminationDate
            : seoulDate(),
      )
    }
    go(0)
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
    if (step === 0 && next === 1) {
      await run(async () => {
        if (targets.length > 1) {
          await repo.batch(targets, date, extra)
          list(await repo.list())
          go(-1)
          filter('')
          phase('')
          search('')
          say(targets.length + '명의 개별 초안을 저장했습니다.')
          return
        }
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
      say(kind === '초안' ? '개인별 초안을 저장했습니다.' : kind + ' 기록을 저장했습니다.')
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
  return (
    <section className="contractsPage">
      <div className="studioHeading">
        <h2>계약서 작성</h2>
        {step === -1 ? (
          <Button className="studioPrimary" onClick={begin}>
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
          className="active"
          aria-pressed="true"
          onClick={() => {
            if (step === -1) {
              filter('')
              phase('')
              search('')
            } else if (
              !pending &&
              (locked || !letter || confirm('저장하지 않은 편집을 닫고 목록으로 갈까요?'))
            )
              void advance(-1)
          }}
        >
          근로계약서
        </Button>
      </div>
      {step === -1 && (
        <div className="studioShelf">
          <div className="studioHeading">
            <h3>근로계약서 관리</h3>
            {pinned && (
              <Button variant="outline" onClick={() => filter('')}>
                {pinned.name} · {pinned.employeeNumber} ×
              </Button>
            )}
          </div>
          <div className="studioStats">
            {['', '초안', '작성 완료', '서명 확인', '교부 확인'].map((label) => (
              <button key={label} aria-pressed={status === label} onClick={() => phase(label)}>
                {label || '전체 문서'}
                <strong>{counts.filter((d) => !label || d.phase === label).length}</strong>
              </button>
            ))}
          </div>
          <div className="studioFind">
            <Search size={16} />
            <Input
              aria-label="계약서 검색"
              value={q}
              onChange={(e) => search(e.target.value)}
              placeholder="이름, 사번 또는 문서명"
            />
          </div>
          {messages}
          {visible.length ? (
            <div className="studioTable">
              <table>
                <thead>
                  <tr>
                    {['근로자', '제목', '근로 시작일', '상태', '최종 기록일', ''].map((v) => (
                      <th key={v}>{v}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {visible.map((d) => (
                    <tr key={d.id}>
                      <td>
                        <button
                          className="studioLink"
                          onClick={() => openEmployee(d.source.employmentId)}
                        >
                          {d.source.worker} · {d.source.number} <ExternalLink size={12} />
                        </button>
                      </td>
                      <td>
                        {d.terms.title}
                        {d.previous ? ' · 변경' : ''}
                      </td>
                      <td>{d.terms.start}</td>
                      <td>
                        <span className="studioBadge">{d.phase}</span>
                      </td>
                      <td>{new Date(d.updated).toLocaleDateString('ko-KR')}</td>
                      <td>
                        <Button variant="outline" size="sm" onClick={() => open(d)}>
                          열기
                          <ArrowRight />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="studioEmpty">
              <Files size={36} />
              <h3>
                {counts.length
                  ? '검색 조건에 맞는 계약서가 없습니다.'
                  : '직원 정보로 근로계약서를 작성하세요'}
              </h3>
              {!counts.length && (
                <>
                  <p>회사·직무·근무시간·연봉을 불러와 개인별 초안을 만듭니다.</p>
                  <Button variant="outline" onClick={begin}>
                    <UserRound />
                    직원 선택
                  </Button>
                </>
              )}
            </div>
          )}
        </div>
      )}
      {step >= 0 && (
        <Studio
          title={locked ? letter.terms.title : '근로계약서 작성'}
          steps={steps}
          step={step}
          go={(s) => {
            if (!locked) void advance(s)
          }}
          close={() => {
            if (locked || !letter || confirm('저장하지 않은 편집을 닫을까요?')) void advance(-1)
          }}
          busy={pending}
          blocked={(step === 0 && !targets.length) || (step === 2 && !!issues.length)}
          readOnly={!!locked}
          nextText={step === 0 && targets.length > 1 ? targets.length + '명 초안 저장' : undefined}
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
              <div className="studioIntro">
                <h3>
                  계약할 <em>직원과 양식</em>을 선택하세요
                </h3>
                <p>한 명을 선택하면 바로 작성하고, 여러 명을 선택하면 직원별 초안을 저장합니다.</p>
              </div>
              <div className="studioSplit">
                <div className="studioStack">
                  <div className="studioPair">
                    <label>
                      근로 시작일
                      <Input type="date" value={date} onChange={(e) => asOf(e.target.value)} />
                    </label>
                    <label>
                      작성 양식
                      <NativeSelect value={template} onChange={(e) => choose(e.target.value)}>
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
                  </div>
                  {template && (
                    <p className="studioWarn">
                      기존 특약을 가져옵니다. 다른 사람의 이름·금액 등 고정 문구를 확인하세요.
                    </p>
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
                  <div className="studioSample">
                    <strong>근로계약서</strong>
                    <p>
                      <mark>회사명</mark>과 <mark>성명</mark>은 다음과 같이 근로계약을 체결한다.
                    </p>
                    <b>제1조 계약기간</b>
                    <p>근로 시작일 · 기간제 종료일</p>
                    <b>제2조 근무장소와 업무</b>
                    <p>
                      <mark>근무장소</mark> · <mark>담당 업무</mark>
                    </p>
                  </div>
                </div>
                <div className="studioStack">
                  <label>
                    직원 검색 · {targets.length}명 선택
                    <Input
                      type="search"
                      placeholder="성명, 사번, 조직"
                      value={term}
                      onChange={(e) => find(e.target.value)}
                    />
                  </label>
                  {!!targets.length && (
                    <div className="studioVariables">
                      {targets.map((id) => (
                        <button key={id} onClick={() => pick(targets.filter((v) => v !== id))}>
                          {employees.find((e) => e.employmentId === id)?.employeeNumber} ×
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="studioRoster">
                    {results.map((e) => (
                      <label key={e.employmentId}>
                        <input
                          type="checkbox"
                          checked={targets.includes(e.employmentId)}
                          onChange={() =>
                            pick(
                              targets.includes(e.employmentId)
                                ? targets.filter((v) => v !== e.employmentId)
                                : [...targets, e.employmentId],
                            )
                          }
                        />
                        <span>
                          <strong>{e.name}</strong> · {e.employeeNumber}
                          <small>
                            {e.organizationName} · {e.job}
                          </small>
                        </span>
                        <small>{employmentTypeLabel[e.employmentType]}</small>
                      </label>
                    ))}
                    {!results.length && <p>조건에 맞는 직원이 없습니다.</p>}
                  </div>
                </div>
              </div>
            </>
          )}
          {step === 1 && reference && (
            <details>
              <summary>참고 계약서 · {filename}</summary>
              <pre>{reference}</pre>
            </details>
          )}
          {step === 1 && photos.length > 0 && (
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
                    ? letter.phase
                    : '작성 완료 후 원문은 보존되며 변경 계약을 새로 작성할 수 있습니다.'}
                </p>
                {locked && (
                  <>
                    <Button variant="outline" onClick={() => openEmployee(letter.source.employmentId)}>
                      <UserRound />
                      직원 정보 보기
                    </Button>
                    <div className="studioStack">
                      <h4>서명·교부 기록</h4>
                      <p>외부에서 처리한 결과를 기록합니다. 자동 발송과 전자서명은 수행하지 않습니다.</p>
                      {letter.signedOn && <strong>양측 서명 확인 · {letter.signedOn}</strong>}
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
                            {letter.signedOn ? '교부 확인 기록' : '서명 확인 기록'}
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
    </section>
  )
}
