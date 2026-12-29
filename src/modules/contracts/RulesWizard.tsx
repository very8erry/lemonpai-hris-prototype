import { useEffect, useState } from 'react'
import { Download, Plus, Save, Trash2 } from 'lucide-react'
import { Button } from '../../components/ui/button'
import { Input } from '../../components/ui/input'
import { NativeSelect } from '../../components/ui/native-select'
import { Textarea } from '../../components/ui/textarea'
import type { PayrollService } from '../payroll/payrollService'
import type { PolicyDocument } from '../operations/operations'
import { Difference, LocalInput, ScopeChoices, Studio, downloadText } from './Shared'
import {
  assemble,
  compareLines,
  practices,
  reviewRules,
  ruleDraft,
  splitOptions,
  toggleChoice,
  type Clause,
} from './rules'
import fixture from '../../fixtures/workRulesAttachments.json'

export function RulesWizard({
  doc,
  service,
  onClose,
  onSaved,
}: {
  doc?: PolicyDocument
  service: PayrollService
  onClose: () => void
  onSaved: (id: string) => void
}) {
  const [step, go] = useState(0),
    [busy, setBusy] = useState(false),
    [error, fail] = useState('')
  const [company, setCompany] = useState<{ name: string; day: number }>()
  useEffect(() => {
    void service
      .companyInfo()
      .then((c) => setCompany({ name: c.name, day: c.defaultPayrollDay ?? 25 }))
      .catch((e) => fail(e.message))
  }, [service])
  const initial = useState(doc)[0]
  const base = initial?.contents || fixture.paragraphs.join('\n'),
    label = initial ? initial.title + ' · v' + initial.version : '기본 취업규칙 검토안'
  const [before, original] = useState(base),
    [source, from] = useState(label),
    [mode, kind] = useState('base')
  const [choices, choose] = useState<string[][]>([[], []]),
    [parts, change] = useState<Clause[]>([]),
    [manual, edit] = useState<string>()
  const [title, setTitle] = useState('취업규칙 개정안'),
    [date, setDate] = useState(''),
    [reason, setReason] = useState('')
  const [extra, name] = useState(''),
    [content, body] = useState('')
  const built = assemble(parts),
    after = manual ?? built
  const checks = reviewRules(after, choices.flat(), company?.day ?? 25)
  const absent =
    step === 1
      ? splitOptions(fixture.paragraphs.join('\n')).filter(
          (p) => p.name && !parts.some((v) => v.name === p.name),
        )
      : []
  const issues = checks.filter((c) => !c.ok),
    ready = !!company && choices.every((g) => g.length) && !!before.trim()
  function reset(text: string, name: string, mode = 'local') {
    if (parts.length && !confirm('작성 중인 변경안을 닫고 다른 원문을 불러올까요?')) return
    original(text)
    from(name)
    kind(mode)
    change([])
    edit(undefined)
    fail('')
  }
  function move(i: number) {
    if (step === 0 && i === 1 && !parts.length) {
      const named = before.replaceAll('[회사명]', () => company!.name)
      change(splitOptions(named))
    }
    go(i)
    fail('')
  }
  function patch(next: Clause[]) {
    if (
      manual !== undefined &&
      manual !== built &&
      !confirm('신구대조표에서 직접 수정한 내용을 선택한 조항으로 다시 구성할까요?')
    )
      return
    edit(undefined)
    change(next)
  }
  function add(n: string, s: string) {
    if (!n.trim() || !s.trim()) return
    if (parts.some((p) => p.name === n.trim())) {
      fail('같은 이름의 조항이 있습니다. 선택 항목을 확인하세요.')
      return
    }
    fail('')
    patch([
      ...parts,
      { id: crypto.randomUUID(), name: n.trim(), body: s.trim(), on: true, custom: true },
    ])
  }
  async function save() {
    setBusy(true)
    try {
      const draft = ruleDraft(title, after, date, reason, source, before, choices.flat())
      await service.saveOperation('policyDocuments', draft)
      onSaved(draft.id)
    } catch (e) {
      fail((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Studio
      title="취업규칙 생성"
      steps={['사업장·원문 선택', '검토결과 확인', '신구대조표 확인']}
      step={step}
      go={move}
      close={() => {
        if (!parts.length || confirm('작성 중인 취업규칙을 저장하지 않고 닫을까요?')) onClose()
      }}
      busy={busy}
      blocked={step === 0 && !ready}
      actions={
        step === 2 && (
          <>
            <Button
              variant="outline"
              onClick={() =>
                downloadText(
                  title + ' 신구대조표',
                  source +
                    '\n\n' +
                    compareLines(before, after)
                      .map((r) =>
                        [
                          '원문 ' + r.line + '행',
                          '기존',
                          r.before || '추가',
                          '변경',
                          r.after || '제외',
                        ].join('\n'),
                      )
                      .join('\n\n'),
                )
              }
            >
              <Download />
              대조표
            </Button>
            <Button variant="outline" onClick={() => downloadText(title, after)}>
              <Download />
              개정안
            </Button>
            <Button className="studioPrimary" disabled={busy} onClick={() => void save()}>
              <Save />새 초안 저장
            </Button>
          </>
        )
      }
    >
      {step === 0 && (
        <>
          <div className="studioIntro">
            <h3>
              사업장에 맞는 <em>취업규칙</em>을 점검하세요
            </h3>
            <p>{company?.name} · 근무형태와 운영 중인 제도를 각각 선택하세요.</p>
          </div>
          <div className="studioSplit">
            <div className="studioStack">
              {practices.map((g, i) => (
                <ScopeChoices
                  key={i}
                  label={i ? '02   운영 중인 제도' : '01   근무형태'}
                  values={g}
                  selected={choices[i]}
                  onToggle={(v) => choose(choices.map((a, n) => (n === i ? toggleChoice(a, v) : a)))}
                />
              ))}
            </div>
            <div className="studioStack">
              <label>
                검토할 원문
                <NativeSelect
                  value={mode}
                  onChange={(e) =>
                    e.target.value === 'base'
                      ? reset(base, label, 'base')
                      : e.target.value === 'fixture'
                        ? reset(fixture.paragraphs.join('\n'), '기본 취업규칙 검토안', 'fixture')
                        : reset('', '직접 입력')
                  }
                >
                  <option value="base">{label}</option>
                  {initial && <option value="fixture">기본 취업규칙 검토안</option>}
                  <option value="local">{mode === 'local' ? source : '직접 입력'}</option>
                </NativeSelect>
              </label>
              <LocalInput busy={setBusy} onRead={reset} />
              <details open={!before}>
                <summary>원문 확인·붙여넣기 · {before.length.toLocaleString()}자</summary>
                <Textarea
                  aria-label="검토 원문"
                  rows={9}
                  value={before}
                  onChange={(e) => reset(e.target.value, '직접 입력')}
                />
              </details>
            </div>
          </div>
        </>
      )}
      {step === 1 && (
        <>
          <div className="studioIntro">
            <h3>
              문구 대조 <em>{checks.length}개</em> · 추가 확인 {issues.length}개
            </h3>
            <p>
              본문에서 관련 표현과 선택한 제도를 대조합니다. 검색된 조문도 실제 운영 조건을 확인하세요.
            </p>
          </div>
          <div className="studioSplit">
            <div className="studioChecks">
              {checks.map((c) => (
                <details key={c.label} open={!c.ok}>
                  <summary>
                    <b className={c.ok ? 'good' : 'review'}>{c.ok ? '문구 있음' : '확인'}</b>
                    {c.label}
                    <small>{c.law}</small>
                  </summary>
                  <p>{c.note}</p>
                  {c.evidence && <blockquote>{c.evidence}</blockquote>}
                  {c.fix && (
                    <>
                      <p>{c.fix}</p>
                      <Button size="sm" onClick={() => add(c.label, c.fix!)}>
                        보완 문구 추가
                      </Button>
                    </>
                  )}
                </details>
              ))}
            </div>
            <div className="studioStack">
              <div>
                <h4>회사 선택 조항</h4>
                <p>사내 기준은 선택한 조항만 초안에 남습니다. 기존 조 번호는 유지합니다.</p>
              </div>
              <div className="studioOptions">
                {parts
                  .filter((p) => p.name)
                  .map((p) => (
                    <div key={p.id}>
                      <label className="studioTick">
                        <input
                          type="checkbox"
                          checked={p.on}
                          onChange={() =>
                            patch(parts.map((a) => (a.id === p.id ? { ...a, on: !a.on } : a)))
                          }
                        />
                        {p.name}
                      </label>
                      {p.custom && (
                        <Button
                          aria-label={p.name + ' 조항 삭제'}
                          size="icon"
                          variant="ghost"
                          onClick={() => patch(parts.filter((a) => a.id !== p.id))}
                        >
                          <Trash2 />
                        </Button>
                      )}
                    </div>
                  ))}
              </div>
              {absent.length > 0 && (
                <details>
                  <summary>사내 조항 불러오기</summary>
                  <div className="studioVariables">
                    {absent.map((p) => (
                      <button
                        key={p.id}
                        onClick={() => add(p.name, p.body.slice(p.body.indexOf('\n') + 1))}
                      >
                        + {p.name}
                      </button>
                    ))}
                  </div>
                </details>
              )}
              <label>
                추가 항목명
                <Input
                  value={extra}
                  onChange={(e) => name(e.target.value)}
                  placeholder="예시 · 업무용 기기 반납"
                />
              </label>
              <label>
                조항 내용
                <Textarea rows={3} value={content} onChange={(e) => body(e.target.value)} />
              </label>
              <Button
                variant="outline"
                disabled={!extra.trim() || !content.trim()}
                onClick={() => {
                  add(extra, content)
                  name('')
                  body('')
                }}
              >
                <Plus />
                선택 조항 추가
              </Button>
            </div>
          </div>
        </>
      )}
      {step === 2 && (
        <>
          <div className="studioFields">
            <label>
              개정안 제목
              <Input value={title} onChange={(e) => setTitle(e.target.value)} />
            </label>
            <label>
              시행 예정일
              <Input
                type="date"
                value={date}
                onChange={(e) => {
                  const d = e.target.value
                  setDate(d)
                  if (d) {
                    const sentence =
                      '이 규칙은 ' + d.replace('-', '년 ').replace('-', '월 ') + '일부터 시행한다.'
                    edit(
                      after.replace(
                        /이 규칙은 (?:\d{4}년 \[  \]월 \[  \]일|\d{4}년 \d\d월 \d\d일)부터 시행한다\./,
                        sentence,
                      ),
                    )
                  }
                }}
              />
            </label>
            <label>
              변경 사유
              <Input value={reason} onChange={(e) => setReason(e.target.value)} />
            </label>
          </div>
          <div className="studioNote">
            원본 보존 · 회사정보 &gt; 취업규칙에 새 검토 건으로 저장되며, 급여설정 &gt; 취업규칙에서 기준값을 대조하고 연간업무관리에서 7단계 절차를 추적합니다. 의견청취·불이익 변경 동의와 신고·게시 절차는 별도로 진행하세요.
          </div>
          <details>
            <summary>개정안 전체 편집 · {after.length.toLocaleString()}자</summary>
            <Textarea
              rows={15}
              aria-label="개정안 전체 편집"
              value={after}
              onChange={(e) => edit(e.target.value)}
            />
          </details>
          <h4>신구대조표 · {compareLines(before, after).length}곳 변경</h4>
          <Difference before={before} after={after} />
          {issues.length > 0 && (
            <p className="studioWarn">추가 확인 · {issues.map((c) => c.label).join(' / ')}</p>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </Studio>
  )
}
