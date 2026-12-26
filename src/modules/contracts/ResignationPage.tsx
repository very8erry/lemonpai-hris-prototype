import {useEffect,useState} from 'react'
import {Button} from '../../components/ui/button'
import type {EmployeeView} from '../../domain/types'
import type {StoredFile} from '../../domain/attachments'
import type {PayrollService} from '../payroll/payrollService'
import {ResignationCell} from '../payroll/ResignationCell'
import {seoulDate} from '../payroll/companyInfo'
import {resignationForm} from './resignationForm'

type Props={employee:EmployeeView;service:PayrollService}

export function EmployeeResignation({employee:e,service,draft}:Props & {draft?:StoredFile}){
  const [file,setFile]=useState<StoredFile>(),[ready,setReady]=useState(false)
  const [error,fail]=useState(''),[busy,pending]=useState(false)
  const row={employmentId:e.employmentId,terminationDate:e.terminationDate??''}
  useEffect(()=>{
    let active=true
    service.resignationFiles().then(list=>{
      if(!active)return
      setFile(list.find(x=>x.employmentId===e.employmentId&&x.terminationDate===e.terminationDate)?.file)
      setReady(true)
    }).catch(err=>{if(active)fail(err.message)})
    return ()=>{active=false}
  },[service,e.employmentId,e.terminationDate])
  async function attach(){
    if(!draft||busy||file)return
    pending(true)
    try{
      await service.saveResignation({...row,file:draft})
      setFile(draft)
    }catch(err){fail((err as Error).message)}finally{pending(false)}
  }
  return <section className="resignRecord">
    <strong>사직서 · 퇴직일 {row.terminationDate}</strong>
    <span>{file?.name??(ready?'미첨부':'')}</span>
    {ready&&!busy&&<ResignationCell row={row} person={e.name+' · '+e.employeeNumber} file={file} save={async record=>{
      await service.saveResignation(record,file?.id)
      setFile(record.file)
    }}/>}
    {ready&&draft&&!file&&<Button disabled={busy} onClick={()=>void attach()}>작성본을 직원관리에 첨부</Button>}
    <small>퇴직정산과 같은 파일입니다. 서명을 받은 후 확인 창에서 서명본으로 교체하세요.</small>
    {error&&<span role="alert">{error}</span>}
  </section>
}

function Editor({employee:e,company,service}:Props & {company:string}){
  const [end,setEnd]=useState(e.terminationDate??''),[date,setDate]=useState(seoulDate())
  const [reason,setReason]=useState((e.departureReason??'').slice(0,100))
  const [file,preview]=useState<StoredFile>(),[error,fail]=useState('')
  return <div className="resignLayout">
    <div>
      <h3>{e.name} · {e.employeeNumber}</h3>
      <p>{company} · {e.organizationName} · {e.job} · {e.grade}</p>
      <form onChange={()=>preview(undefined)} onSubmit={event=>{
        event.preventDefault()
        try{
          if(date<e.hireDate)throw new Error('작성일이 입사일보다 빠릅니다.')
          if(!reason.trim())throw new Error('사직 사유를 입력하세요.')
          preview(resignationForm(e,company,end,date,reason));fail('')
        }catch(err){fail((err as Error).message)}
      }}>
        <label>작성일<input type="date" required value={date} onChange={ev=>setDate(ev.target.value)}/></label>
        <label>퇴직일<input type="date" required min={e.hireDate} readOnly={!!e.terminationDate} value={end} onChange={ev=>setEnd(ev.target.value)}/></label>
        <label>사직 사유<textarea required maxLength={100} rows={3} placeholder="본인이 밝힌 사유를 입력하세요 (100자 이내)" value={reason} onChange={ev=>setReason(ev.target.value)}/></label>
        <button className="resignGenerate" type="submit">사직서 자동 작성</button>
        {error&&<span role="alert">{error}</span>}
      </form>
      {e.terminationDate?<EmployeeResignation employee={e} service={service} draft={file}/>:
        <p>작성해도 재직 상태는 유지됩니다. 퇴직일 등록 후 직원 관리의 첨부문서에서 서명본을 첨부하세요.</p>}
    </div>
    <section className="resignPaper">
      {file?<><a href={file.dataUrl} download={file.name}>작성본 다운로드 (PNG)</a>
        <img alt="사직서 작성본" src={file.dataUrl}/></>:<p>작성일과 퇴직일, 사유를 확인한 후 자동 작성을 누르면 이곳에 서명 전 문서가 표시됩니다.</p>}
    </section>
  </div>
}

export function ResignationPage({employees,company,service,back}:{employees:EmployeeView[];company:string;service:PayrollService;back:(delivery:boolean)=>void}){
  const [query,search]=useState(''),[id,pick]=useState('')
  const list=employees.filter(e=>[e.name,e.employeeNumber,e.organizationName].some(v=>v.toLowerCase().includes(query.trim().toLowerCase())))
    .sort((a,b)=>a.name.localeCompare(b.name,'ko')||a.employeeNumber.localeCompare(b.employeeNumber))
  const selected=list.find(e=>e.employmentId===id)
  return <section className="contractsPage">
    <div className="studioHeading"><h2>서류작성</h2></div>
    <div className="moduleTabs">
      <Button onClick={()=>back(false)}>근로계약서</Button>
      <Button onClick={()=>back(true)}>교부 현황</Button>
      <Button className="active" aria-pressed="true">사직서</Button>
    </div>
    <div className="resignSearch">
      <label>직원 검색<input type="search" placeholder="성명, 사번, 소속" value={query} onChange={ev=>{search(ev.target.value);pick('')}}/></label>
      <label>작성 대상<select value={id} onChange={ev=>pick(ev.target.value)}>
        <option value="">직원 선택 · {list.length}명</option>
        {list.map(e=><option key={e.employmentId} value={e.employmentId}>{e.name} · {e.employeeNumber} · {e.organizationName} {e.terminationDate?'(퇴직)':''}</option>)}
      </select></label>
    </div>
    {selected&&<Editor key={id} employee={selected} company={company} service={service}/>}
  </section>
}
