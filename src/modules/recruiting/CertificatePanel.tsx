import { useState } from 'react'
import { Button } from '../../components/ui/button'
import { Input } from '../../components/ui/input'
import { blank, readQualification, type Certificate, type Qualification } from './certificate'

type Props = { entries: Certificate[]; locked: boolean; save: (rows: Certificate[]) => boolean }
const fields = { name: '자격증명', issuer: '발급 기관', number: '자격증 번호', acquired: '취득일 (선택)' }

export function CertificatePanel({ locked, ...props }: Props) {
  if (locked) return <p>블라인드 잠금 또는 보유 기간 만료로 자격증 정보가 숨겨졌습니다.</p>
  return <Editor {...props} />
}

function Editor({ entries, save }: Omit<Props, 'locked'>) {
  const [draft, setDraft] = useState<Qualification | null>(null)
  const [editing, setEditing] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [reviewId, setReviewId] = useState('')
  function persist(next: Certificate[], note: string) {
    if (!save(next)) { setMessage('저장하지 못했습니다. 브라우저 저장 공간을 확인해 주세요.'); return }
    setMessage(note)
    setEditing('')
    setDraft(null)
    setReviewId('')
  }
  async function load(file: File) {
    setBusy(true)
    setMessage('자격증 정보를 읽고 있습니다…')
    try {
      const data = await readQualification(file)
      setDraft(data)
      setMessage(Object.values(data).some(Boolean)
        ? '원본과 대조하고 빈칸은 직접 입력해 주세요. 발급 기관의 진위 확인은 별도입니다.'
        : '인식 가능한 항목이 없습니다. 스캔본이나 다른 양식은 직접 입력해 주세요.')
    } catch (error) {
      setMessage(error instanceof Error && /^(10MB|5쪽|서로 다른|PDF 형식)/.test(error.message)
        ? error.message : 'PDF를 읽지 못했습니다. 암호나 파일 손상 여부를 확인해 주세요.')
    } finally { setBusy(false) }
  }
  function apply() {
    if (!draft) return
    const row = { id: editing || crypto.randomUUID(), name: draft.name.trim(),
      number: draft.number.trim(), issuer: draft.issuer.trim(), acquired: draft.acquired }
    if (!row.name || !row.issuer || !row.number) return setMessage('자격증명, 발급 기관과 자격증 번호를 입력해 주세요.')
    if (entries.some(c => c.id !== editing && c.issuer === row.issuer && c.number.toUpperCase() === row.number.toUpperCase()))
      return setMessage('같은 발급 기관과 번호로 등록된 자격증이 있습니다.')
    persist(editing ? entries.map(c => c.id === editing ? row : c) : [...entries, row], '지원자 정보에 저장했습니다. 진위는 미확인 상태입니다.')
  }
  return <section style={{ minWidth: 0, display: 'grid', gap: 18, borderTop: '1px solid var(--border)', paddingTop: 24, overflowWrap: 'anywhere' }}>
    <div>
      <h3>지원서 자격증 · {entries.length}건</h3>
      <p>실습용 자료만 사용하세요. PDF는 이 기기에서 읽고 원본은 저장하지 않습니다. 입력한 정보는 이 브라우저에 저장됩니다.</p>
    </div>
    {entries.map(c => <article key={c.id} style={{ background: 'var(--muted)', padding: 14, borderRadius: 10, display: 'grid', gap: 10 }}>
      <strong>{c.name}</strong>
      <span>{c.issuer} · {c.number}{c.acquired && ' · ' + c.acquired}</span>
      <span>{c.review ? '담당자 수동 대조 · ' + c.review.result + ' · ' + new Date(c.review.at).toLocaleDateString('ko-KR') : '진위 미확인'}</span>
      {!draft && !busy && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        <Button onClick={() => setReviewId(reviewId === c.id ? '' : c.id)}>기관 조회 결과 기록</Button>
        <Button onClick={() => { setEditing(c.id); setDraft(c); setMessage('수정 후 저장하면 진위 확인 상태가 초기화됩니다.'); setReviewId('') }}>수정</Button>
        <Button onClick={() => persist(entries.filter(x => x.id !== c.id), '자격증을 삭제했습니다.')}>삭제</Button>
      </div>}
      {reviewId === c.id && <div>
        <p>자동 조회가 아닙니다. 발급 기관에서 직접 조회한 뒤 원본과 대조한 결과를 기록하세요.</p>
        {(['일치','불일치','미확인'] as const).map(result => <Button key={result} onClick={() => {
          const review = result === '미확인' ? undefined : { result, at: new Date().toISOString() }
          persist(entries.map(x => x.id === c.id ? { ...x, review } : x), '담당자 확인 상태를 저장했습니다.')
        }}>{result}</Button>)}
      </div>}
    </article>)}
    {!draft && !reviewId && <div style={{ display: 'grid', gap: 12, minWidth: 0 }}>
      <label style={{ display: 'grid', gap: 6 }}>자격증 PDF 불러오기 · 한 건씩, 최대 10MB / 5쪽
        <Input type="file" accept=".pdf,application/pdf" disabled={busy} style={{ minWidth: 0, width: '100%' }}
          onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void load(file) }} />
      </label>
      <Button disabled={busy} onClick={() => { setDraft(blank); setMessage('') }}>직접 입력</Button>
    </div>}
    {message && <p role="status">{message}</p>}
    {draft && <>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%, 210px),1fr))', gap: 18 }}>
        {(Object.keys(fields) as (keyof Qualification)[]).map(k =>
          <label key={k} style={{ display: 'grid', gap: 6, minWidth: 0 }}>{fields[k]}
            <Input type={k === 'acquired' ? 'date' : 'text'} maxLength={100} value={draft[k]}
              onChange={e => setDraft({ ...draft, [k]: e.target.value })} />
          </label>)}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        <Button variant="default" onClick={apply}>지원서에 저장</Button>
        <Button onClick={() => { setDraft(null); setEditing(''); setMessage('') }}>취소</Button>
      </div>
    </>}
  </section>
}
