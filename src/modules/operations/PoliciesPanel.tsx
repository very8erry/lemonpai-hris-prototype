import { lazy, Suspense, useEffect, useState } from 'react'
import { FileText, PencilLine, Plus, ExternalLink } from 'lucide-react'
import type { PayrollService } from '../payroll/payrollService'
import type { PolicyDocument } from './operations'
import { Textarea } from '../../components/ui/textarea'
import { NativeSelect } from '../../components/ui/native-select'
import { Input } from '../../components/ui/input'
import { Modal } from '../../components/ui/modal'
import { Button } from '../../components/ui/button'
import { RegulationReader } from './RegulationReader'
import { ethicsId } from './ethicsCode'
import { seoulDate } from '../payroll/companyInfo'

const RulesWizard = lazy(() => import('../contracts/RulesWizard').then(m => ({ default: m.RulesWizard })))
const badges = {
  MOEL_STANDARD: '고용노동부 표준',
  COMPANY_OPERATION: '회사 운영규정',
  TECH_OPERATION: '기술 운영규정',
  BYLAW: '세칙',
}
const states = { Draft: '초안', 검토중: '검토중', 적용: '적용', 폐기: '폐기' }
export type PolicyKind = '취업규칙' | '세칙' | '윤리강령'
function documentsFor(rows: PolicyDocument[], kind: PolicyKind) {
  if (kind === '윤리강령') return rows.filter((d) => d.id === ethicsId)
  const filtered = rows.filter(
    (d) =>
      d.purpose !== 'NOTICE' &&
      d.id !== ethicsId &&
      (kind === '세칙' ? d.category === 'BYLAW' : d.category !== 'BYLAW'),
  )
  const rank = (d: PolicyDocument) =>
    d.purpose === 'WORK_RULES' ? (d.status === '적용' ? 0 : d.status === '폐기' ? 4 : 1) : 2
  return filtered.sort((a, b) => rank(a) - rank(b))
}
export function PoliciesPanel({ service, kind }: { service: PayrollService; kind: PolicyKind }) {
  const [wizard, showWizard] = useState(false)
  const [rows, setRows] = useState<PolicyDocument[]>([]),
    [id, select] = useState('')
  const [edit, setEdit] = useState<PolicyDocument | null>(null),
    [reason, setReason] = useState('')
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState('')
  const ethics = kind === '윤리강령'
  const bylaw = kind === '세칙'
  const load = async () => setRows(documentsFor((await service.operations()).policyDocuments, kind))
  useEffect(() => {
    void load().catch((e) => setError(e.message))
  }, [service, kind])
  const doc = rows.find((d) => d.id === id) ?? rows[0]
  const begin = (d: PolicyDocument) => {
    setError('')
    setReason('')
    setMessage('')
    setEdit(structuredClone(d))
  }
  const close = () => {
    if (!busy) {
      setEdit(null)
      setError('')
    }
  }
  async function save() {
    if (!edit || busy) return
    if (!reason.trim()) {
      setError('변경 사유를 입력하세요.')
      return
    }
    const old = rows.find((r) => r.id === edit.id)
    const next = {
      ...edit,
      version: old ? old.version + 1 : 1,
      history: [
        ...edit.history,
        {
          at: new Date().toISOString(),
          version: old?.version ?? 1,
          contents: old?.contents ?? edit.contents,
          reason: reason.trim(),
        },
      ],
    }
    setBusy(true)
    try {
      await service.saveOperation('policyDocuments', next)
      await load()
      select(next.id)
      setEdit(null)
      setError('')
      setMessage('문서를 저장했습니다.')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  if (wizard && kind === '취업규칙') return <Suspense fallback={<p>검토 도구를 불러오고 있습니다.</p>}>
    <RulesWizard doc={doc} service={service} onClose={()=>showWizard(false)} onSaved={id=>{
      select(id)
      showWizard(false)
      setMessage('새 취업규칙 초안을 저장했습니다.')
      void load().catch(e=>setError(e.message))
    }}/>
  </Suspense>
  return (
    <section className="panel policyLibrary">
      <header className="policyToolbar">
        <div className="docChoice">
          <FileText size={17} aria-hidden="true" />
          <strong>{kind}</strong>
          {rows.length > 1 && (
            <NativeSelect
              aria-label="문서 선택"
              value={doc.id}
              onChange={(e) => {
                select(e.target.value)
                setMessage('')
              }}
            >
              {rows.map((d) => (
                <option value={d.id} key={d.id}>
                  {d.title}
                </option>
              ))}
            </NativeSelect>
          )}
        </div>
        <div className="docActions">
          {kind === '취업규칙' && <Button type="button" variant="default" onClick={()=>{setMessage('');setError('');showWizard(true)}}><Plus/>취업규칙 생성</Button>}
          {!ethics && (
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                begin({
                  id: crypto.randomUUID(),
                  category: bylaw ? 'BYLAW' : 'COMPANY_OPERATION',
                  title: '',
                  version: 1,
                  effectiveDate: seoulDate(),
                  source: bylaw ? '회사 운영세칙' : '회사 자체 초안',
                  status: 'Draft',
                  contents: '',
                  reviewRequired: true,
                  history: [],
                })
              }
            >
              <Plus />
              문서 추가
            </Button>
          )}
          {doc && (
            <Button type="button" onClick={() => begin(doc)}>
              <PencilLine />
              확인·수정
            </Button>
          )}
        </div>
      </header>
      {!edit && error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      {doc && (
        <article key={doc.id + '-' + doc.version} className="policyPaper">
          <header className="paperHead">
            <div className="paperMeta">
              <span className="paperState">{states[doc.status]}</span>
              <span>{ethics ? '기업 윤리' : badges[doc.category]}</span>
              <span>제{doc.version}판</span>
              <span>
                {doc.status === '적용' || doc.status === '폐기' ? '시행일' : '시행 예정일'}{' '}
                {doc.effectiveDate || '미정'}
              </span>
            </div>
            <h3>{doc.title}</h3>
            <div className="paperByline">
              {doc.source &&
                (/^https?:\/\//i.test(doc.source) ? (
                  <a href={doc.source} target="_blank" rel="noopener noreferrer">
                    출처 열기 <ExternalLink size={13} />
                  </a>
                ) : (
                  <span>{doc.source}</span>
                ))}
              {doc.reviewRequired && (
                <span>{ethics ? '내부 검토 필요' : '근로자 동의·노무 검토 필요'}</span>
              )}
            </div>
          </header>
          <RegulationReader contents={doc.contents} />
          {!!doc.attachments?.length && (
            <footer className="paperFiles">
              {doc.attachments.map((f) => (
                <a key={f.id} href={f.dataUrl} download={f.name}>
                  <FileText size={16} />
                  {f.name}
                </a>
              ))}
            </footer>
          )}
        </article>
      )}
      {edit && (
        <Modal onClose={close}>
          <form
            aria-label="문서 기준"
            className="modal wideModal policyEdit"
            onSubmit={(e) => {
              e.preventDefault()
              void save()
            }}
          >
            <h3>{kind} 문서 기준</h3>
            <div className="policyFields">
              {!ethics && (
                <label>
                  구분
                  <NativeSelect
                    value={edit.category}
                    onChange={(e) =>
                      setEdit({ ...edit, category: e.target.value as PolicyDocument['category'] })
                    }
                  >
                    {Object.entries(badges).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </NativeSelect>
                </label>
              )}
              <label>
                제목
                <Input
                  required
                  value={edit.title}
                  onChange={(e) => setEdit({ ...edit, title: e.target.value })}
                />
              </label>
              <label>
                출처
                <Input value={edit.source} onChange={(e) => setEdit({ ...edit, source: e.target.value })} />
              </label>
              <label>
                효력일
                <Input
                  type="date"
                  required={edit.status === '적용' || (!ethics && edit.purpose !== 'WORK_RULES')}
                  value={edit.effectiveDate}
                  onChange={(e) => setEdit({ ...edit, effectiveDate: e.target.value })}
                />
              </label>
              <label>
                상태
                <NativeSelect
                  value={edit.status}
                  onChange={(e) => setEdit({ ...edit, status: e.target.value as PolicyDocument['status'] })}
                >
                  {Object.entries(states).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </NativeSelect>
              </label>
            </div>
            <label>
              내용
              <Textarea
                aria-label="내용"
                rows={12}
                required
                value={edit.contents}
                onChange={(e) => setEdit({ ...edit, contents: e.target.value })}
              />
            </label>
            <label>
              변경 사유
              <Textarea rows={2} required value={reason} onChange={(e) => setReason(e.target.value)} />
            </label>
            <label>
              <input
                type="checkbox"
                checked={edit.reviewRequired}
                onChange={(e) => setEdit({ ...edit, reviewRequired: e.target.checked })}
              />
              {ethics ? '내부 검토 필요' : '근로자 동의/노무 검토 필요'}
            </label>
            <details>
              <summary>변경 이력</summary>
              {edit.history.map((h, i) => (
                <p key={i}>
                  {h.at} · v{h.version} · {h.reason}
                </p>
              ))}
            </details>
            {error && <p role="alert">{error}</p>}
            <div className="docActions">
              <Button type="button" disabled={busy} variant="outline" onClick={close}>
                닫기
              </Button>
              <Button disabled={busy}>저장</Button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  )
}
