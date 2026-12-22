import { useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, Check, CloudUpload, FileCheck2, LockKeyhole, X } from 'lucide-react'
import { Button } from '../../components/ui/button'
import { storeFile } from '../../domain/attachments'
import { candidateText } from '../recruiting/candidateText'
import { compareLines } from './rules'
import './studio.css'

export function Studio({
  title,
  steps,
  step,
  go,
  close,
  children,
  actions,
  readOnly = false,
  nextText,
  blocked = false,
  busy = false,
}: {
  title: string
  steps: string[]
  step: number
  go: (s: number) => void
  close: () => void
  children: ReactNode
  actions?: ReactNode
  readOnly?: boolean
  nextText?: string
  blocked?: boolean
  busy?: boolean
}) {
  const ref = useRef<HTMLElement>(null)
  const jump = (s: number) => {
    go(s)
    ref.current?.scrollIntoView({ block: 'start' })
  }
  return (
    <section className="docStudio" ref={ref} aria-label={title}>
      <header className="studioTop">
        <FileCheck2 size={20} />
        <strong>{title}</strong>
        <span>
          <LockKeyhole size={14} /> 로컬 문서
        </span>
        <button aria-label="작성 닫기" disabled={busy} onClick={close}>
          <X size={19} />
        </button>
      </header>
      <div className="studioInner">
        <ol className="studioSteps">
          {steps.map((s, i) => (
            <li className={i <= step ? 'reached' : ''} key={s}>
              <button
                disabled={busy || readOnly || i >= step}
                onClick={() => jump(i)}
                aria-current={i === step ? 'step' : undefined}
              >
                <b>{i < step ? <Check size={16} /> : i + 1}</b>
                <span>
                  <small>STEP 0{i + 1}</small>
                  {s}
                </span>
              </button>
            </li>
          ))}
        </ol>
        {children}
        <div className="studioActions">
          {step > 0 && !readOnly && (
            <Button variant="outline" disabled={busy} onClick={() => jump(step - 1)}>
              <ArrowLeft />
              이전
            </Button>
          )}
          <div className="studioRight">
            {actions}
            {step < steps.length - 1 && (
              <Button
                className="studioPrimary"
                disabled={busy || blocked}
                onClick={() => jump(step + 1)}
              >
                {nextText ?? steps[step + 1]}
                <ArrowRight />
              </Button>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
export function LocalInput({
  onRead,
  busy,
}: {
  onRead: (text: string, name: string) => void
  busy: (v: boolean) => void
}) {
  const [err, error] = useState(''),
    [loading, set] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  async function read(f?: File) {
    if (!f || loading) return
    error('')
    busy(true)
    set(true)
    try {
      if (!/\.(txt|docx|hwpx|pdf)$/i.test(f.name))
        throw Error('TXT, DOCX, HWPX 또는 문자 PDF를 선택하세요.')
      const value = await candidateText(await storeFile(f))
      if (value.length > 200000 || value.includes('\u0000'))
        throw Error('문서를 20만 자 이내의 텍스트로 다시 등록하세요.')
      onRead(value, f.name)
    } catch (e) {
      error((e as Error).message)
    } finally {
      set(false)
      busy(false)
    }
  }
  return (
    <div>
      <button
        type="button"
        disabled={loading}
        className="studioDrop"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault()
          void read(e.dataTransfer.files[0])
        }}
        onClick={() => input.current?.click()}
      >
        <CloudUpload size={24} />
        <strong>{loading ? '문서 읽는 중…' : '파일을 끌어 놓거나 찾아보기'}</strong>
        <span>TXT · DOCX · HWPX · 문자 PDF / 10 MB</span>
      </button>
      <input
        ref={input}
        type="file"
        hidden
        accept=".txt,.docx,.hwpx,.pdf"
        onChange={(e) => {
          void read(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      {err && <p role="alert">{err}</p>}
    </div>
  )
}
export function Difference({ before, after }: { before: string; after: string }) {
  const diff = compareLines(before, after)
  return diff.length ? (
    <div className="studioDiff">
      <div>
        <b>기존 문안</b>
        <b>변경 문안</b>
      </div>
      {diff.map((r) => (
        <div key={r.line}>
          <p>{r.before || '추가'}</p>
          <p>{r.after || '제외'}</p>
        </div>
      ))}
    </div>
  ) : (
    <p className="studioNote">문안이 같습니다.</p>
  )
}
export function downloadText(name: string, value: string) {
  const url = URL.createObjectURL(new Blob(['\uFEFF', value], { type: 'text/plain;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name.replace(/[\\/:*?"<>|]/g, '_') + '.txt'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}
export function ScopeChoices({
  label,
  values,
  selected,
  onToggle,
}: {
  label: string
  values: readonly string[]
  selected: string[]
  onToggle: (s: string) => void
}) {
  return (
    <fieldset className="studioChoice">
      <legend>{label}</legend>
      {values.map((v) => (
        <button key={v} aria-pressed={selected.includes(v)} onClick={() => onToggle(v)}>
          {selected.includes(v) && <Check size={14} />}
          {v}
        </button>
      ))}
    </fieldset>
  )
}
