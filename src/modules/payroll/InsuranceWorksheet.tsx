import {currentDepartures} from './departure'
import {buildSeparations} from './separation'
import {SeparationPreview} from './SeparationPreview'
import {useEffect,useState} from 'react'
import {UserRoundPlus,Plus,Save,Trash2} from 'lucide-react'
import {MonthPicker} from '../../components/MonthPicker'
import {Button} from '../../components/ui/button'
import {Input} from '../../components/ui/input'
import {ScrollTable} from '../../components/ScrollTable'
import {WorkbookActions} from '../../components/WorkbookActions'
import type {EmployeeView,PayrollRun} from '../../domain/types'
import type {FilingDraft} from '../operations/operations'
import type {PayrollService} from './payrollService'
import {seoulDate} from './companyInfo'
import {blankFilingRow,fieldsFor,filingValue,importFilingRows,nextCalendarDay} from './filingWorksheet'
const labels={ACQUISITION:'자격취득신고서',LOSS:'자격상실신고서',SEPARATION:'이직확인서',REMUNERATION:'보수총액'}
export function InsuranceWorksheet({kind,employees,runs,service,filingPeriod}:{filingPeriod?:string;kind:'ACQUISITION'|'LOSS'|'REMUNERATION'|'SEPARATION';employees:EmployeeView[];runs:PayrollRun[];service:PayrollService}){
 const [period,setPeriod]=useState(filingPeriod??seoulDate().slice(0,7)),[rows,setRows]=useState([blankFilingRow()]),[drafts,setDrafts]=useState<FilingDraft[]>([]),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);const fields=fieldsFor(kind);useEffect(()=>{void service.operations().then(o=>setDrafts(o.filingDrafts))},[service]);
 const autoLoad=async()=>{setBusy(true);try{
 if(kind==='SEPARATION'){
   const existing=rows.filter(r=>Object.values(r).some(v=>v!==null&&v!==''))
   const current=await currentDepartures(service,employees.filter(e=>e.terminationDate?.startsWith(period)))
   const added=await buildSeparations(service,current.filter(e=>e.terminationDate?.startsWith(period)&&!existing.some(r=>r.employeeId===e.employmentId&&r._calc)),await service.runs())
   const next=existing.map(r=>{
     const employee=current.find(e=>e.employmentId===r.employeeId&&e.terminationDate===r.terminationDate)
     if(r._calc&&employee&&(employee.departureReasonCode||employee.departureReason||r.reasonCode))return {...r,reason:employee.departureReason??'',reasonCode:employee.departureReasonCode??''}
     const source=added.find(a=>a.employeeId===r.employeeId&&a.name===r.name&&(!r.terminationDate||a.terminationDate===r.terminationDate))
     return source&&!r._calc?{...source,...Object.fromEntries(['residentNumber'].filter(k=>r[k]).map(k=>[k,r[k]]))}:r
   })
   next.push(...added.filter(a=>!existing.some(r=>r.employeeId===a.employeeId)))
   setRows(next.length?next:[blankFilingRow()])
   setMessage(period+' 퇴사자 '+added.length+'명 신규 연결 · 사유는 직원관리 기준으로 갱신')
   return
 }
 const info=await service.companyInfo(),selected=employees.filter(e=>kind==='ACQUISITION'?e.hireDate.startsWith(period):e.terminationDate?.startsWith(period)),matching=runs.filter(r=>r.period===period),entries=(await Promise.all(matching.map(r=>service.entries(r.id)))).flat();const added=selected.filter(e=>!rows.some(r=>r.employeeId===e.employmentId)).map(e=>{const entry=entries.find(r=>r.employmentId===e.employmentId);return {...blankFilingRow(),employeeId:e.employmentId,employeeNumber:e.employeeNumber,name:e.name,hireDate:e.hireDate,acquisitionDate:e.hireDate,terminationDate:e.terminationDate??'',lossDate:e.terminationDate?nextCalendarDay(e.terminationDate):'',reasonCode:e.departureReasonCode??'',reason:e.departureReason??'',occupationCode:e.occupationCode??info.occupationCode??'',monthlyPay:entry?.monthlyBasePay??null,pensionMonthly:entry?.pensionBaseMonthly??null,healthMonthly:entry?.healthBaseMonthly??null,employmentMonthly:entry?.employmentInsuranceBaseMonthly??null,companyName:info.name,managementNumber:info.managementNumber,companyTelephone:info.telephone}});setRows([...rows.filter(r=>Object.values(r).some(v=>v!==null&&v!=='')),...added].length?[...rows.filter(r=>Object.values(r).some(v=>v!==null&&v!=='')),...added]:[blankFilingRow()]);setMessage(`${period} ${kind==='ACQUISITION'?'신규 입사자':'퇴사자'} ${added.length}명 불러옴 · 기존 입력은 유지`)}catch(e){setMessage((e as Error).message)}finally{setBusy(false)}}
 const save=async()=>{setBusy(true);try{const filled=rows.filter(r=>r.name);if(!filled.length)throw new Error('저장할 성명을 입력하세요.');const validated=importFilingRows(filled.map(r=>Object.fromEntries(fields.map(([k,l])=>[l,r[k]]))),kind,employees),draft:FilingDraft={id:crypto.randomUUID(),kind,period,createdAt:new Date().toISOString(),ruleVersion:'INPUT-2026-v077',sourceEmployees:validated.map(r=>String(r.employeeId)).filter(Boolean),sourcePayroll:kind==='SEPARATION'?Array.from(new Set<string>(filled.flatMap(r=>r._calc?JSON.parse(String(r._calc)).sources:[]))):runs.filter(r=>r.period===period).map(r=>r.id),rows:validated.map((r,i)=>filled[i]._calc?{...r,_calc:filled[i]._calc,subcontract:filled[i].subcontract??'',acquisitionDate:filled[i].acquisitionDate}:r),status:'DRAFT',note:'직접 검토한 신고 입력자료'};await service.saveOperation('filingDrafts',draft);setDrafts((await service.operations()).filingDrafts);setMessage('입력자료를 저장했습니다.')}catch(e){setMessage((e as Error).message)}finally{setBusy(false)}}
 return <section><div className="dashboardHeading"><h3>{labels[kind]}</h3><div className="toolbar">{!filingPeriod&&<MonthPicker value={period} onChange={e=>{setPeriod(e.target.value);setRows([blankFilingRow()]);setMessage('')}}/>}<Button disabled={busy} onClick={()=>void autoLoad()}><UserRoundPlus size={15}/>자동으로 불러오기</Button><Button onClick={()=>setRows([...rows,blankFilingRow()])}><Plus size={15}/>행 추가</Button><Button disabled={busy} onClick={()=>void save()}><Save size={15}/>저장</Button></div></div><WorkbookActions name={labels[kind]+'_'+period} headers={fields.map(([,l])=>l)} rows={rows.map(r=>fields.map(([k])=>r[k]??''))} onImport={async input=>setRows(importFilingRows(input,kind,employees))}/>{message&&<p role="status">{message}</p>}{kind==='SEPARATION'&&<SeparationPreview service={service} key={period} rows={rows} change={setRows}/>}<details open={kind!=='SEPARATION'}><summary hidden={kind!=='SEPARATION'}>명세 표 · 일괄 입력</summary><ScrollTable><table className="filingWorksheet"><thead><tr>{fields.map(([k,l])=><th key={k}>{l}</th>)}<th>삭제</th></tr></thead><tbody>{rows.map((r,i)=><tr key={i}>{fields.map(([k,l])=><td key={k}><Input readOnly={!!r._calc&&['employeeId','employeeNumber','name','hireDate','acquisitionDate','terminationDate','lossDate','insuredDays','wageStart','wageEnd','wageDays','basePay','otherPay'].includes(k)} aria-label={`${i+1}행 ${l}`} value={r[k]??''} onChange={e=>setRows(rows.map((x,j)=>i===j?{...x,[k]:e.target.value}:x))} onBlur={e=>{try{const v=filingValue(k,e.target.value);setRows(vs=>vs.map((x,j)=>i===j?{...x,[k]:v}:x))}catch(e){setMessage((e as Error).message)}}}/></td>)}<td><Button variant="outline" aria-label={`${i+1}행 삭제`} onClick={()=>setRows(rows.length===1?[blankFilingRow()]:rows.filter((_,j)=>j!==i))}><Trash2 size={14}/></Button></td></tr>)}</tbody></table></ScrollTable></details>{kind==='SEPARATION'&&<a href="./forms/separation-original.hwp" download>이직확인서 원본 양식</a>}<details><summary>저장한 입력자료 ({drafts.filter(d=>d.kind===kind&&d.period===period).length})</summary>{drafts.filter(d=>d.kind===kind&&d.period===period).map(d=><Button key={d.id} onClick={()=>{setRows(d.rows);setMessage('저장 자료를 열었습니다.')}}>{d.createdAt.slice(0,16)} · {d.rows.length}명</Button>)}</details></section>
}
