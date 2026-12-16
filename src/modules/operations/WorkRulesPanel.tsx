import {ArrowLeft,Megaphone,Paperclip,PencilLine,Plus} from 'lucide-react'
import {RegulationReader} from './RegulationReader'
import {DocumentWorkConnections,PolicyStandardsEditor} from './PolicyConnections'
import {useEffect,useState} from 'react'
import type {PayrollService} from '../payroll/payrollService'
import type {PolicyDocument,PolicyAttachment,PolicyStep} from './operations'
import {workRuleSteps} from '../../infrastructure/db/workRulesSeed'
import {Button} from '../../components/ui/button'
import {Input} from '../../components/ui/input'
import {Textarea} from '../../components/ui/textarea'
import {NativeSelect} from '../../components/ui/native-select'

function Attachments({files=[],onRemove}:{files?:PolicyAttachment[];onRemove?:(id:string)=>void}){return <div className="policyAttachments">{files.map(f=><div key={f.id} className="policyAttachmentRow"><a href={f.dataUrl} download={f.name}>↓ {f.name} <small>({Math.ceil(f.size/1024)} KB)</small></a>{onRemove&&<Button type="button" variant="outline" aria-label={`${f.name} 첨부 삭제`} onClick={()=>onRemove(f.id)}>첨부 삭제</Button>}</div>)}</div>}
async function readFiles(files:FileList|null):Promise<PolicyAttachment[]>{return Promise.all(Array.from(files??[]).map(async f=>{if(f.size>10*1024*1024)throw new Error('파일당 10MB 이하로 첨부하세요.');if(!/\.(docx|pdf|hwp|hwpx|xlsx|txt)$/i.test(f.name))throw new Error('문서 파일을 첨부하세요.');return {id:crypto.randomUUID(),name:f.name,size:f.size,mimeType:f.type,dataUrl:await new Promise<string>((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result));r.onerror=()=>reject(new Error('파일 읽기 실패'));r.readAsDataURL(f)}),uploadedAt:new Date().toISOString()}}))}
function revision(row:PolicyDocument,reason:string){return {...row,version:row.version+1,history:[...row.history,{at:new Date().toISOString(),version:row.version,contents:JSON.stringify({contents:row.contents,workflow:row.workflow,notice:row.notice}),reason}]}}
export function WorkRulesPanel({service}:{service:PayrollService}){
 const [selectedStep,setSelectedStep]=useState(1);
 const [rows,setRows]=useState<PolicyDocument[]>([]),[edit,setEdit]=useState<PolicyDocument|null>(null),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 const load=async(selectedId?:string)=>{const r=(await service.operations()).policyDocuments.filter(d=>d.purpose==='WORK_RULES');setRows(r);const selected=r.find(d=>d.id===selectedId)??r[0];setEdit(selected?structuredClone(selected):null)};useEffect(()=>{void load().catch(e=>setMessage(e.message))},[service]);
 const update=(id:number,patch:Partial<PolicyStep>)=>setEdit(d=>d?{...d,workflow:d.workflow?.map(s=>s.id===id?{...s,...patch}:s)}:d);
 return <section className="panel workRulesPanel"><div className="dashboardHeading"><div><h3>제도</h3></div><Button onClick={()=>setEdit({id:crypto.randomUUID(),purpose:'WORK_RULES',category:'COMPANY_OPERATION',title:'새 취업규칙 개정안',version:1,effectiveDate:'',source:'인사팀',status:'Draft',contents:'개정 목적과 주요 변경사항을 작성하세요.',reviewRequired:true,history:[],workflow:workRuleSteps.map((_,i)=>({id:i+1,status:'대기',owner:'',dueDate:'',note:''}))})}>개정 건 추가</Button></div>{message&&<p role="status">{message}</p>}<div className="moduleTabs">{rows.map(r=><Button key={r.id} variant={edit?.id===r.id?'default':'outline'} onClick={()=>setEdit(structuredClone(r))}>{r.title}</Button>)}</div>{edit&&<form onSubmit={e=>{e.preventDefault();setBusy(true);void service.saveOperation('policyDocuments',revision(edit,'취업규칙 진행상황 및 문서 수정')).then(async()=>{await load(edit.id);setMessage('진행상황을 저장했습니다.')}).catch(e=>setMessage(e.message)).finally(()=>setBusy(false))}}><div className="policyMeta"><label>개정안 제목<Input required value={edit.title} onChange={e=>setEdit({...edit,title:e.target.value})}/></label><label>시행 예정일<Input type="date" value={edit.effectiveDate} onChange={e=>setEdit({...edit,effectiveDate:e.target.value})}/></label></div><p className="chartNote">검토안 · {edit.workflow?.filter(s=>s.status==='완료').length??0}/7단계 완료 · 파일 등록만으로 검토·동의·신고가 완료되지 않습니다.</p><progress aria-label="취업규칙 개정 진행률" value={edit.workflow?.filter(s=>s.status==='완료').length??0} max={7}/><ol className="institutionStages" aria-label="제도 진행단계">{edit.workflow?.map(s=><li key={s.id} className={s.status==='완료'?'done':s.status==='진행중'?'active':s.status==='보류'?'hold':''}><button type="button" aria-pressed={selectedStep===s.id} onClick={()=>setSelectedStep(s.id)}><span>{s.status==='완료'?'✓':s.id}</span><strong>{workRuleSteps[s.id-1]}</strong><small>{s.status}</small></button></li>)}</ol><div className="policyWorkflow">{edit.workflow?.filter(s=>s.id===selectedStep).map(s=><article key={s.id} className={'policyStep '+(s.status==='완료'?'complete':'')}><div className="policyStepHeading"><span>{s.id}</span><h4>{workRuleSteps[s.id-1]}</h4><NativeSelect aria-label={`${s.id}단계 상태`} value={s.status} onChange={e=>update(s.id,{status:e.target.value as PolicyStep['status'],completedAt:e.target.value==='완료'?new Date().toISOString():undefined})}>{['대기','진행중','완료','보류'].map(v=><option key={v}>{v}</option>)}</NativeSelect></div><div className="policyMeta"><label>담당자<Input value={s.owner} onChange={e=>update(s.id,{owner:e.target.value})}/></label><label>시작일<Input type="date" value={s.startDate??''} onChange={e=>update(s.id,{startDate:e.target.value})}/></label><label>예정일<Input type="date" value={s.dueDate} onChange={e=>update(s.id,{dueDate:e.target.value})}/></label></div><label>검토 메모·절차 근거<Textarea rows={2} value={s.note} onChange={e=>update(s.id,{note:e.target.value})}/></label>{s.id===6&&<div className="workChecks">{(s.checks??['신고 접수','직원 게시','개별 공지'].map((label,i)=>({id:'RULE6-'+i,label,required:true,done:false}))).map(c=><label key={c.id}><input type="checkbox" checked={c.done} onChange={e=>update(s.id,{checks:(s.checks??['신고 접수','직원 게시','개별 공지'].map((label,i)=>({id:'RULE6-'+i,label,required:true,done:false}))).map(x=>x.id===c.id?{...x,done:e.target.checked}:x)})}/>{c.label}</label>)}</div>}{s.completedAt&&<small>완료 기록: {new Date(s.completedAt).toLocaleString('ko-KR')}</small>}</article>)}</div><details><summary>문서 내용 및 변경 이력</summary><Textarea aria-label="취업규칙 내용" rows={12} value={edit.contents} onChange={e=>setEdit({...edit,contents:e.target.value})}/>{edit.history.map((h,i)=><p key={i}>{h.at} · v{h.version} · {h.reason}</p>)}</details><PolicyStandardsEditor document={edit} onChange={setEdit}/><h4>검토용 첨부파일 · 색상 구분본</h4><Attachments files={edit.attachments} onRemove={id=>setEdit({...edit,attachments:edit.attachments?.filter(f=>f.id!==id)})}/><label>파일 추가<Input type="file" multiple accept=".docx,.pdf,.hwp,.hwpx,.xlsx,.txt" onChange={e=>{void readFiles(e.target.files).then(files=>setEdit(d=>d?{...d,attachments:[...d.attachments??[],...files]}:d)).catch(e=>setMessage(e.message))}}/></label><Button disabled={busy}>{busy?'저장중…':'진행상황 저장'}</Button><Button type="button" variant="outline" onClick={()=>void load(edit.id)}>취소·원본 다시 읽기</Button></form>}{edit&&<DocumentWorkConnections documentId={edit.id} service={service}/>}</section>
}

export function NoticeBoard({ service }: { service: PayrollService }) {
  const [rows, setRows] = useState<PolicyDocument[]>([]),
    [selected, setSelected] = useState<PolicyDocument | null>(null)
  const [edit, setEdit] = useState(false),
    [query, setQuery] = useState(''),
    [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false),
    [uploading, setUploading] = useState(false)
  const load = async () => {
    const docs = (await service.operations()).policyDocuments
      .filter((d) => d.purpose === 'NOTICE')
      .sort((a, b) => (b.notice?.postedAt ?? '').localeCompare(a.notice?.postedAt ?? ''))
    setRows(docs)
    return docs
  }
  useEffect(() => {
    void load().catch((e) => setMessage(e.message))
  }, [service])
  const shown = rows.filter((d) => (d.title + ' ' + d.contents).includes(query.trim()))
  const open = (doc: PolicyDocument | null, writing = false) => {
    setMessage('')
    setSelected(doc ? structuredClone(doc) : null)
    setEdit(writing)
  }
  const create = () =>
    open(
      {
        id: crypto.randomUUID(),
        purpose: 'NOTICE',
        category: 'COMPANY_OPERATION',
        title: '',
        contents: '',
        version: 1,
        effectiveDate: '',
        source: '인사팀',
        status: 'Draft',
        reviewRequired: false,
        history: [],
        notice: { state: '임시저장', postedAt: new Date().toISOString(), author: '인사팀' },
        attachments: [],
      },
      true,
    )
  async function save() {
    if (busy || uploading || !selected?.notice) return
    setBusy(true)
    const next = rows.some((r) => r.id === selected.id)
      ? revision(selected, '공지 작성·수정')
      : { ...selected, notice: { ...selected.notice, postedAt: new Date().toISOString() } }
    try {
      await service.saveOperation('policyDocuments', next)
      const current = await load()
      open(current.find((doc) => doc.id === next.id) ?? next)
      setMessage('공지를 저장했습니다.')
    } catch (e) {
      setMessage((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="panel noticeBoard">
      <header className="policyToolbar">
        {selected ? (
          <>
            <Button type="button" variant="ghost" disabled={busy || uploading} onClick={() => open(null)}>
              <ArrowLeft />
              공지 목록
            </Button>
            {!edit && (
              <Button type="button" variant="outline" onClick={() => open(selected, true)}>
                <PencilLine />
                공지 수정
              </Button>
            )}
          </>
        ) : (
          <>
            <div className="docChoice">
              <Megaphone size={17} aria-hidden="true" />
              <h3>공지게시판</h3>
              <span>{shown.length}건</span>
            </div>
            <div className="docActions">
              <Input
                type="search"
                aria-label="공지 검색"
                placeholder="제목·내용 검색"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <Button type="button" onClick={create}>
                <Plus />
                공지 작성
              </Button>
            </div>
          </>
        )}
      </header>
      {message && <p role="status">{message}</p>}
      {!selected ? (
        <div className="noticeList">
          <div className="noticeColumns" aria-hidden="true">
            <span>상태</span>
            <span>제목</span>
            <span>작성자</span>
            <span>게시일</span>
            <span>첨부</span>
          </div>
          {shown.map((d) => (
            <button type="button" key={d.id} className="noticeRow" onClick={() => open(d)}>
              <span className="noticeState" data-state={d.notice?.state}>
                {d.notice?.state}
              </span>
              <strong title={d.title}>{d.title}</strong>
              <span>{d.notice?.author}</span>
              <time>{d.notice?.postedAt.slice(0, 10)}</time>
              <span className="fileCount">
                {!!d.attachments?.length && <Paperclip size={13} aria-hidden="true" />}
                {d.attachments?.length ?? 0}건
              </span>
            </button>
          ))}
          {!shown.length && <p className="noticeEmpty">표시할 공지가 없습니다.</p>}
        </div>
      ) : (
        <article className="noticeDetail">
          {edit ? (
            <form
              className="policyEdit"
              onSubmit={(e) => {
                e.preventDefault()
                void save()
              }}
            >
              <label>
                제목
                <Input
                  required
                  value={selected.title}
                  onChange={(e) => setSelected({ ...selected, title: e.target.value })}
                />
              </label>
              <div className="policyFields">
                <label>
                  작성자
                  <Input
                    required
                    value={selected.notice?.author ?? ''}
                    onChange={(e) =>
                      setSelected({ ...selected, notice: { ...selected.notice!, author: e.target.value } })
                    }
                  />
                </label>
                <label>
                  게시 상태
                  <NativeSelect
                    value={selected.notice?.state}
                    onChange={(e) =>
                      setSelected({
                        ...selected,
                        notice: {
                          ...selected.notice!,
                          state: e.target.value as NonNullable<PolicyDocument['notice']>['state'],
                        },
                      })
                    }
                  >
                    {['임시저장', '게시', '보관'].map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </NativeSelect>
                </label>
                <label>
                  문서 상태
                  <NativeSelect
                    value={selected.status}
                    onChange={(e) =>
                      setSelected({ ...selected, status: e.target.value as PolicyDocument['status'] })
                    }
                  >
                    {['Draft', '검토중', '적용', '폐기'].map((v) => (
                      <option key={v} value={v}>
                        {v === 'Draft' ? '초안' : v}
                      </option>
                    ))}
                  </NativeSelect>
                </label>
                <label>
                  시행일
                  <Input
                    type="date"
                    value={selected.effectiveDate}
                    onChange={(e) => setSelected({ ...selected, effectiveDate: e.target.value })}
                  />
                </label>
              </div>
              <label>
                <input
                  type="checkbox"
                  checked={selected.reviewRequired}
                  onChange={(e) => setSelected({ ...selected, reviewRequired: e.target.checked })}
                />
                검토 필요
              </label>
              <label>
                내용
                <Textarea
                  aria-label="내용"
                  rows={8}
                  required
                  value={selected.contents}
                  onChange={(e) => setSelected({ ...selected, contents: e.target.value })}
                />
              </label>
              <PolicyStandardsEditor document={selected} onChange={setSelected} metadata={false} />
              <Attachments
                files={selected.attachments}
                onRemove={(id) =>
                  setSelected({
                    ...selected,
                    attachments: selected.attachments?.filter((f) => f.id !== id),
                  })
                }
              />
              <label>
                첨부파일
                <Input
                  type="file"
                  multiple
                  disabled={uploading || busy}
                  accept=".docx,.pdf,.hwp,.hwpx,.xlsx,.txt"
                  onChange={(e) => {
                    const input = e.currentTarget
                    setUploading(true)
                    void readFiles(input.files)
                      .then((files) =>
                        setSelected((d) =>
                          d ? { ...d, attachments: [...(d.attachments ?? []), ...files] } : d,
                        ),
                      )
                      .catch((e) => setMessage(e.message))
                      .finally(() => {
                        input.value = ''
                        setUploading(false)
                      })
                  }}
                />
              </label>
              <div className="docActions">
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy || uploading}
                  onClick={() => open(rows.find((r) => r.id === selected.id) ?? null)}
                >
                  취소
                </Button>
                <Button disabled={busy || uploading}>공지 저장</Button>
              </div>
            </form>
          ) : (
            <>
              <div className="noticeSheet">
                <header className="paperHead">
                  <div className="paperMeta">
                    <span className="paperState">{selected.notice?.state}</span>
                    <span>{selected.notice?.author}</span>
                    <time>{selected.notice?.postedAt.slice(0, 10)}</time>
                  </div>
                  <h3>{selected.title}</h3>
                  <div className="paperByline">
                    <span>{selected.status === 'Draft' ? '초안' : selected.status}</span>
                    <span>시행일 {selected.effectiveDate || '미정'}</span>
                    {selected.reviewRequired && <span>검토 필요</span>}
                  </div>
                </header>
                <RegulationReader key={selected.id + selected.version} contents={selected.contents} />
                <Attachments files={selected.attachments} />
              </div>
              <details className="noticeConnections">
                <summary>연결 업무·전달·교육 기록</summary>
                <DocumentWorkConnections documentId={selected.id} service={service} />
              </details>
            </>
          )}
        </article>
      )}
    </section>
  )
}
