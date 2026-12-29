import {DepartureReview} from '../payroll/DepartureReview'
import {Studio} from './Shared'
import {DirectoryFilters} from './Roster'
import {blankFilter,byName,matches} from './register'
import {nextCalendarDay} from '../payroll/filingWorksheet'
import {resignationKey} from '../payroll/resignation'
import {FilePlus2, Files} from 'lucide-react'

import {useEffect,useState} from 'react'
import {Button} from '../../components/ui/button'
import type {EmployeeView} from '../../domain/types'
import type {StoredFile} from '../../domain/attachments'
import type {PayrollService} from '../payroll/payrollService'
import {ResignationCell} from '../payroll/ResignationCell'
import {seoulDate} from '../payroll/companyInfo'
import {resignationForm} from './resignationForm'

type Props={employee:EmployeeView;service:PayrollService}

export function EmployeeResignation({employee:e,service,draft,reason}:Props & {draft?:StoredFile;reason?:string}){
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
      await service.saveResignation({...row,file:draft,reason:reason?.trim()})
      setFile(draft)
    }catch(err){fail((err as Error).message)}finally{pending(false)}
  }
  return <section className="resignRecord">
    <strong>사직서 · 마지막 근무일 {row.terminationDate} · 사직일 {nextCalendarDay(row.terminationDate)}</strong>
    <span>{file?.name??(ready?'미첨부':'')}</span>
    {ready&&!busy&&<ResignationCell row={row} person={e.name+' · '+e.employeeNumber} file={file} save={async record=>{
      await service.saveResignation(record,file?.id)
      setFile(record.file)
    }}/>}
    {ready&&draft&&!file&&<Button disabled={busy} onClick={()=>void attach()}>작성본을 직원관리에 첨부</Button>}
    {file&&<DepartureReview key={file.id} service={service} id={row.employmentId} end={row.terminationDate}/>}
    <small>퇴직정산과 같은 파일입니다. 서명을 받은 후 확인 창에서 서명본으로 교체하세요.</small>
    {error&&<span role="alert">{error}</span>}
  </section>
}

export function ResignationPage({employees,company,service,back,onRules}:{employees:EmployeeView[];company:string;service:PayrollService;back:(delivery:boolean)=>void;onRules?:()=>void}){
  const [step,go]=useState(-1),[filter,setFilter]=useState(blankFilter)
  const [status,scope]=useState('전체'),[id,pick]=useState('')
  const [address,setAddress]=useState('')
  const [end,setEnd]=useState(''),[date,setDate]=useState(''),[reason,setReason]=useState('')
  const [file,preview]=useState<StoredFile>(),[error,fail]=useState('')
  const [files,load]=useState<Map<string,StoredFile>>()
  useEffect(()=>{
    let active=true
    if(step<=0)service.resignationFiles().then(rows=>{
      if(active)load(new Map(rows.map(r=>[resignationKey(r),r.file])))
    }).catch(err=>{if(active)fail(err.message)})
    return ()=>{active=false}
  },[service,step])
  function attachment(e:EmployeeView){
    return e.terminationDate?files?.get(resignationKey({employmentId:e.employmentId,terminationDate:e.terminationDate})):undefined
  }
  const people=employees.filter(e=>matches(e,filter)).sort(byName)
  const subset=(s:string)=>people.filter(e=>s==='전체'||s===(e.terminationDate?attachment(e)?'첨부 완료':'퇴직 · 미첨부':'마지막 근무일 미등록'))
  const e=employees.find(x=>x.employmentId===id)
  function select(x:EmployeeView){
    setAddress(x.address==='-'?'':x.address.trim());pick(x.employmentId);setEnd(x.terminationDate??'');setDate(seoulDate())
    setReason('');preview(undefined);fail('');go(1)
  }
  function leave(){
    if(step>0&&reason&&!window.confirm('작성 화면을 닫을까요? 입력한 내용은 사라지며 첨부된 파일은 유지됩니다.'))return false
    pick('');preview(undefined);fail('');go(-1);return true
  }
  function advance(next:number){
    fail('')
    if(next===0){if(leave())go(0);return}
    if(!e)return
    if(next===2){
      if(!date||!end||date<e.hireDate||end<e.hireDate)return fail('작성일과 마지막 근무일을 입사일 이후로 입력하세요.')
      if(!address.trim())return fail('신청인 주소를 입력하세요.')
      if(!reason.trim())return fail('직원이 밝힌 사직 사유를 입력하세요.')
    }
    if(next===3){
      try{preview(resignationForm({...e,address:address.trim()},company,end,date,reason))}
      catch(err){fail((err as Error).message);return}
    }
    go(next)
  }
  const directory=<div className="studioStack">
    <DirectoryFilters people={employees} filter={filter} set={setFilter}/>
    <div className="exitCounts">{['전체','퇴직 · 미첨부','첨부 완료','마지막 근무일 미등록'].map(s=>
      <Button key={s} variant="outline" aria-pressed={s===status} onClick={()=>scope(s)}>{s} · {files?subset(s).length:'…'}</Button>)}</div>
    <div className="exitRows">
      {files&&subset(status).map(x=><button key={x.employmentId} onClick={()=>select(x)}>
        <span><strong>{x.name}</strong> · {x.employeeNumber}<small>{x.organizationName} · {x.job} · {x.grade}</small></span>
        <span>{x.terminationDate||'마지막 근무일 미등록'}<small>{attachment(x)?'첨부 완료':x.terminationDate?'미첨부':'작성 가능'}</small></span>
      </button>)}
      {files&&!subset(status).length&&<p>조건에 맞는 직원이 없습니다.</p>}
    </div>
  </div>
  return <section className="contractsPage">
    <div className="studioHeading"><h2>서류작성</h2>
      {step<0?<Button className="studioPrimary" onClick={()=>{scope('전체');setFilter(blankFilter);go(0)}}><FilePlus2/>새 사직서</Button>:
        <Button variant="outline" onClick={leave}><Files/>사직서 목록</Button>}
    </div>
    <div className="moduleTabs">
      <Button onClick={()=>leave()&&back(false)}>근로계약서</Button>
      <Button onClick={()=>leave()&&back(true)}>교부 현황</Button>
      <Button className="active" aria-pressed="true">사직서</Button>
      <Button onClick={()=>leave()&&onRules?.()}>취업규칙</Button>
    </div>
    {step<0?<section className="resignIndex"><h3>사직서 관리</h3><p>직원을 선택해 사직서를 작성하거나 기존 첨부 문서를 확인하세요.</p>{directory}</section>:
    <Studio title="사직서 작성" steps={['직원 선택','사직 내용 입력','제출 내용 검토','사직서 미리보기']}
      step={step} go={advance} close={leave} blocked={!e} nextText={['직원을 선택하세요','검토하기','사직서 자동 작성'][step]}>
      {step===0&&directory}
      {e&&step>0&&<div className="resignLayout">
        <div className="studioStack">
          <h3>{e.name} · {e.employeeNumber}</h3>
          <p>{e.organizationName} · {e.job} · {e.grade}</p>
          <p>입사일 {e.hireDate}</p>
          {step===1?<><label>작성일<input type="date" required min={e.hireDate} value={date} onChange={ev=>setDate(ev.target.value)}/></label>
            <label>주소<input value={address} onChange={ev=>setAddress(ev.target.value)}/></label>
            <label>마지막 근무일<input type="date" required min={e.hireDate} readOnly={!!e.terminationDate} value={end} onChange={ev=>setEnd(ev.target.value)}/></label>
            <label>사직일<input type="date" readOnly value={nextCalendarDay(end)}/></label>
            <small>직원관리의 퇴직일은 마지막 근무일입니다. 사직일은 다음 달력일로 자동 계산합니다.</small>
            <label>사직 사유<textarea required maxLength={100} rows={4} placeholder="직원이 직접 밝힌 사유 (100자 이내)" value={reason} onChange={ev=>setReason(ev.target.value)}/></label></>:
            <><p>작성일 {date}</p><p>주소 {address}</p><p>마지막 근무일 {end}</p><p>사직일 {nextCalendarDay(end)}</p><p>사직 사유 · {reason}</p>{date>end&&<p className="studioWarn">퇴직일 이후 작성하는 문서입니다.</p>}</>}
          {e.terminationDate?<EmployeeResignation key={id} employee={e} service={service} reason={reason} draft={step===3?file:undefined}/>:
            <p>작성해도 재직 상태는 유지됩니다. 퇴직일 등록 후 직원관리에 첨부할 수 있습니다.</p>}
        </div>
        <section className="resignPaper">
          {step===3&&file?<><a href={file.dataUrl} download={file.name}>작성본 다운로드 (PNG)</a>
            <img alt="사직서 작성본" src={file.dataUrl}/></>:
            <article><h2>사 직 원</h2><p>{e.name} · {e.organizationName} · {e.grade}</p><p>주소 {address}</p>
            <p>마지막 근무일 {end||'미입력'}</p>
            <p>{reason.trim()||'사직 사유를 입력하세요.'}</p>
            <p>사직일 {nextCalendarDay(end)||'미입력'}</p><p>위 사유로 사직하고자 사직원을 제출합니다.</p>
            <p>{date}</p><p>신청인　{e.name}　　 (서명 또는 인)</p><strong>{company} 귀하</strong></article>}
        </section>
      </div>}
      {error&&<p role="alert">{error}</p>}
    </Studio>}
    {step<0&&error&&<p role="alert">{error}</p>}
  </section>
}
