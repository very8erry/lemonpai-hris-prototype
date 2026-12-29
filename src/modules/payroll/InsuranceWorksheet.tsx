import {currentDepartures} from './departure'
import {blankDetail,buildSeparationAutoFill,buildSeparations,summarize} from './separation'
import {SeparationPreview} from './SeparationPreview'
import {useEffect,useMemo,useRef,useState} from 'react'
import {UserRoundPlus,Plus,Save,Trash2,RefreshCw} from 'lucide-react'
import {MonthPicker} from '../../components/MonthPicker'
import {Button} from '../../components/ui/button'
import {Input} from '../../components/ui/input'
import {NativeSelect} from '../../components/ui/native-select'
import {ScrollTable} from '../../components/ScrollTable'
import {WorkbookActions} from '../../components/WorkbookActions'
import type {EmployeeView,PayrollRun} from '../../domain/types'
import type {FilingDraft} from '../operations/operations'
import type {PayrollService} from './payrollService'
import {seoulDate} from './companyInfo'
import {blankFilingRow,fieldsFor,filingValue,importFilingRows,nextCalendarDay} from './filingWorksheet'
import {monthDates} from '../attendance/attendanceBasis'

const labels={ACQUISITION:'자격취득신고서',LOSS:'자격상실신고서',SEPARATION:'이직확인서',REMUNERATION:'보수총액'}

export function InsuranceWorksheet({kind,employees,runs,service,filingPeriod}:{filingPeriod?:string;kind:'ACQUISITION'|'LOSS'|'REMUNERATION'|'SEPARATION';employees:EmployeeView[];runs:PayrollRun[];service:PayrollService}){
 const [period,setPeriod]=useState(filingPeriod??seoulDate().slice(0,7)),[rows,setRows]=useState([blankFilingRow()]),[drafts,setDrafts]=useState<FilingDraft[]>([]),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 const [selectedEmpId,setSelectedEmpId]=useState('')
 const [activeSepIndex,setActiveSepIndex]=useState(0)
 const initRan=useRef(false)
 const fields=fieldsFor(kind);

 // Sort employees for SEPARATION auto-fill picker: period retirees -> all retirees -> active employees
 const separationCandidates=useMemo(()=>{
   if(kind!=='SEPARATION')return []
   const inPeriod=employees.filter(e=>e.terminationDate?.startsWith(period)).sort((a,b)=>(b.terminationDate??'').localeCompare(a.terminationDate??''))
   const otherRetired=employees.filter(e=>e.terminationDate&&!e.terminationDate.startsWith(period)).sort((a,b)=>(b.terminationDate??'').localeCompare(a.terminationDate??''))
   const active=employees.filter(e=>!e.terminationDate).sort((a,b)=>a.name.localeCompare(b.name,'ko'))
   return [...inPeriod,...otherRetired,...active]
 },[kind,employees,period])

 const periodRetireeCount=useMemo(
   ()=>employees.filter(e=>e.terminationDate?.startsWith(period)).length,
   [employees,period],
 )

 useEffect(()=>{void service.operations().then(o=>setDrafts(o.filingDrafts))},[service]);

 // Auto-fill one specific employee for SEPARATION (same UX as Forms 1~11)
 const autoFillEmployee=async(empId?:string)=>{
   const targetId=empId||selectedEmpId||separationCandidates[0]?.employmentId
   if(!targetId){setMessage('자동 채우기할 대상 직원이 없습니다.');return}
   const emp=employees.find(e=>e.employmentId===targetId)
   if(!emp){setMessage('선택한 직원 정보를 찾을 수 없습니다.');return}
   setBusy(true)
   try{
     const [resolvedEmp]=(emp.terminationDate?await currentDepartures(service,[emp]):[emp])
     const allRuns=await service.runs()
     const periodEnd=monthDates(period).at(-1)??seoulDate()
     const filled=await buildSeparationAutoFill(service,resolvedEmp??emp,allRuns,periodEnd)
     if(!filled){setMessage('이직확인서 데이터를 생성하지 못했습니다.');return}
     setSelectedEmpId(emp.employmentId)
     setRows(prev=>{
       const existingIdx=prev.findIndex(r=>r.employeeId===emp.employmentId)
       if(existingIdx>=0){
         setActiveSepIndex(existingIdx)
         return prev.map((r,idx)=>idx===existingIdx?filled:r)
       }
       const nonEmpty=prev.filter(r=>Object.values(r).some(v=>v!==null&&v!==''&&v!==undefined))
       const next=[...nonEmpty,filled]
       setActiveSepIndex(next.length-1)
       return next
     })
     setMessage(`${emp.name} (${emp.employeeNumber}) 기준으로 사업장·피보험자·180일 피보험단위기간·직전 3개월 임금내역을 자동 채웠습니다.${emp.terminationDate?'':` (재직자 사전 산정 · 가상 이직일 ${periodEnd})`}`)
   }catch(e){
     setMessage((e as Error).message)
   }finally{
     setBusy(false)
   }
 }

 const addBlankSeparationRow=async()=>{
   try{
     const info=await service.companyInfo()
     const blank=summarize({...blankFilingRow(),companyName:info.name,managementNumber:info.managementNumber,companyTelephone:info.telephone},blankDetail(info))
     setRows(prev=>{
       const next=[...prev,blank]
       setActiveSepIndex(next.length-1)
       return next
     })
   }catch{
     setRows(prev=>{const next=[...prev,blankFilingRow()];setActiveSepIndex(next.length-1);return next})
   }
 }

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
   if(next.length){
     setRows(next)
     setActiveSepIndex(0)
     if(next[0]?.employeeId)setSelectedEmpId(String(next[0].employeeId))
     setMessage(period+' 퇴사자 '+added.length+'명 신규 연결 · 사유는 직원관리 기준으로 갱신')
   }else{
     const info=await service.companyInfo()
     const blank=summarize({...blankFilingRow(),companyName:info.name,managementNumber:info.managementNumber,companyTelephone:info.telephone},blankDetail(info))
     setRows([blank])
     setActiveSepIndex(0)
     setMessage(period+' 당월 퇴사자가 없어 사업장 정보만 채웠습니다. 아래 대상 직원을 선택해 [자동 채우기]를 실행하거나 직접 입력하세요.')
   }
   return
 }
 const info=await service.companyInfo(),selected=employees.filter(e=>kind==='ACQUISITION'?e.hireDate.startsWith(period):e.terminationDate?.startsWith(period)),matching=runs.filter(r=>r.period===period),entries=(await Promise.all(matching.map(r=>service.entries(r.id)))).flat();const added=selected.filter(e=>!rows.some(r=>r.employeeId===e.employmentId)).map(e=>{const entry=entries.find(r=>r.employmentId===e.employmentId);return {...blankFilingRow(),employeeId:e.employmentId,employeeNumber:e.employeeNumber,name:e.name,hireDate:e.hireDate,acquisitionDate:e.hireDate,terminationDate:e.terminationDate??'',lossDate:e.terminationDate?nextCalendarDay(e.terminationDate):'',reasonCode:e.departureReasonCode??'',reason:e.departureReason??'',occupationCode:e.occupationCode??info.occupationCode??'',monthlyPay:entry?.monthlyBasePay??null,pensionMonthly:entry?.pensionBaseMonthly??null,healthMonthly:entry?.healthBaseMonthly??null,employmentMonthly:entry?.employmentInsuranceBaseMonthly??null,companyName:info.name,managementNumber:info.managementNumber,companyTelephone:info.telephone}});setRows([...rows.filter(r=>Object.values(r).some(v=>v!==null&&v!=='')),...added].length?[...rows.filter(r=>Object.values(r).some(v=>v!==null&&v!=='')),...added]:[blankFilingRow()]);setMessage(`${period} ${kind==='ACQUISITION'?'신규 입사자':'퇴사자'} ${added.length}명 불러옴 · 기존 입력은 유지`)}catch(e){setMessage((e as Error).message)}finally{setBusy(false)}}

 // Auto-initialize SEPARATION form on mount (same immediate auto-fill experience as Forms 1~11)
 useEffect(()=>{
   if(kind!=='SEPARATION'||initRan.current||!employees.length)return
   initRan.current=true
   const firstCandidate=separationCandidates[0]
   if(firstCandidate){
     setSelectedEmpId(firstCandidate.employmentId)
     void autoFillEmployee(firstCandidate.employmentId)
   }
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[kind,employees.length])

 const save=async()=>{setBusy(true);try{const filled=rows.filter(r=>r.name);if(!filled.length)throw new Error('저장할 성명을 입력하세요.');const validated=importFilingRows(filled.map(r=>Object.fromEntries(fields.map(([k,l])=>[l,r[k]]))),kind,employees),draft:FilingDraft={id:crypto.randomUUID(),kind,period,createdAt:new Date().toISOString(),ruleVersion:'INPUT-2026-v077',sourceEmployees:validated.map(r=>String(r.employeeId)).filter(Boolean),sourcePayroll:kind==='SEPARATION'?Array.from(new Set<string>(filled.flatMap(r=>r._calc?JSON.parse(String(r._calc)).sources:[]))):runs.filter(r=>r.period===period).map(r=>r.id),rows:validated.map((r,i)=>filled[i]._calc?{...r,_calc:filled[i]._calc,subcontract:filled[i].subcontract??'',acquisitionDate:filled[i].acquisitionDate}:r),status:'DRAFT',note:'직접 검토한 신고 입력자료'};await service.saveOperation('filingDrafts',draft);setDrafts((await service.operations()).filingDrafts);setMessage('입력자료를 저장했습니다.')}catch(e){setMessage((e as Error).message)}finally{setBusy(false)}}

 return <section>
   {kind==='SEPARATION'?(
     <>
       <div className="nhisEditorHead">
         <div className="nhisEditorTitleCol">
           <div className="nhisTitleLine">
             <h4>12. 피보험자 이직확인서</h4>
           </div>
           <div className="nhisFormCode">
             ■ 고용보험법 시행규칙 [별지 제75호의4서식] · 처리기간: 10일
           </div>
         </div>
         <div className="nhisActionCluster">
           {!filingPeriod&&<MonthPicker value={period} onChange={e=>{setPeriod(e.target.value);setRows([blankFilingRow()]);setMessage('')}}/>}
           <Button size="sm" variant="outline" disabled={busy} onClick={()=>void autoLoad()}>
             <UserRoundPlus size={14}/>
             당월 퇴사자 불러오기 ({periodRetireeCount})
           </Button>
           <Button size="sm" variant="outline" disabled={busy} onClick={()=>void autoFillEmployee()}>
             <RefreshCw size={14}/>
             자동 채우기
           </Button>
           <Button size="sm" variant="outline" disabled={busy} onClick={()=>void addBlankSeparationRow()}>
             <Plus size={14}/>
             빈 서식 추가
           </Button>
           <Button size="sm" variant="default" disabled={busy} onClick={()=>void save()}>
             <Save size={14}/>
             저장
           </Button>
         </div>
       </div>
       <div className="nhisRevBanner">
         <strong>공단 공식 양식 직접 작성 · 자동 채우기:</strong> 대상 직원을 선택하거나 <strong>자동 채우기</strong>를 누르면
         사업장·피보험자·180일 피보험단위기간·직전 3개월 임금내역이 자동 산출됩니다. 서식의 파란 칸(임금계산기간·기본급·기타수당 등)은 모두 직접 입력·수정할 수 있으며,
         <strong> ②산정대상기간 드롭박스</strong>를 선택하면 <strong>③보수지급기초일수</strong>가 자동 계산됩니다.
       </div>
       <div className="nhisSubBar">
         <div className="nhisSubLeft">
           <label style={{display:'inline-flex',alignItems:'center',gap:8,fontSize:12.5}}>
             <span>대상 직원 (자동 채우기)</span>
             <NativeSelect
               aria-label="이직확인서 대상 직원 선택"
               value={selectedEmpId}
               onChange={e=>{
                 const nextId=e.target.value
                 setSelectedEmpId(nextId)
                 if(nextId)void autoFillEmployee(nextId)
               }}
             >
               <option value="">직원을 선택하세요</option>
               {separationCandidates.map(emp=>(
                 <option key={emp.employmentId} value={emp.employmentId}>
                   {emp.name} ({emp.employeeNumber}) · {emp.organizationName} {emp.terminationDate?`[퇴사 ${emp.terminationDate}]`:'[재직 · 사전산정]'}
                 </option>
               ))}
             </NativeSelect>
           </label>
         </div>
       </div>
     </>
   ):(
     <div className="dashboardHeading"><h3>{labels[kind]}</h3><div className="toolbar">{!filingPeriod&&<MonthPicker value={period} onChange={e=>{setPeriod(e.target.value);setRows([blankFilingRow()]);setMessage('')}}/>}<Button disabled={busy} onClick={()=>void autoLoad()}><UserRoundPlus size={15}/>자동으로 불러오기</Button><Button onClick={()=>setRows([...rows,blankFilingRow()])}><Plus size={15}/>행 추가</Button><Button disabled={busy} onClick={()=>void save()}><Save size={15}/>저장</Button></div></div>
   )}
   <WorkbookActions name={labels[kind]+'_'+period} headers={fields.map(([,l])=>l)} rows={rows.map(r=>fields.map(([k])=>r[k]??''))} onImport={async input=>setRows(importFilingRows(input,kind,employees))}/>
   {message&&<p role="status">{message}</p>}
   {kind==='SEPARATION'&&<SeparationPreview service={service} employees={employees} key={period} filingPeriod={period} rows={rows} change={setRows} activeIndex={activeSepIndex} onSelectIndex={setActiveSepIndex}/>}
   <details open={kind!=='SEPARATION'}><summary hidden={kind!=='SEPARATION'}>명세 표 · 일괄 입력</summary><ScrollTable><table className="filingWorksheet"><thead><tr>{fields.map(([k,l])=><th key={k}>{l}</th>)}<th>삭제</th></tr></thead><tbody>{rows.map((r,i)=><tr key={i}>{fields.map(([k,l])=><td key={k}><Input readOnly={!!r._calc&&['employeeId','employeeNumber','name','hireDate','acquisitionDate','terminationDate','lossDate','insuredDays','wageStart','wageEnd','wageDays','basePay','otherPay'].includes(k)} aria-label={`${i+1}행 ${l}`} value={r[k]??''} onChange={e=>setRows(rows.map((x,j)=>i===j?{...x,[k]:e.target.value}:x))} onBlur={e=>{try{const v=filingValue(k,e.target.value);setRows(vs=>vs.map((x,j)=>i===j?{...x,[k]:v}:x))}catch(e){setMessage((e as Error).message)}}}/></td>)}<td><Button variant="outline" aria-label={`${i+1}행 삭제`} onClick={()=>setRows(rows.length===1?[blankFilingRow()]:rows.filter((_,j)=>j!==i))}><Trash2 size={14}/></Button></td></tr>)}</tbody></table></ScrollTable></details>
   {kind==='SEPARATION'&&<a href="./forms/separation-original.hwp" download>이직확인서 원본 양식</a>}
   <details><summary>저장한 입력자료 ({drafts.filter(d=>d.kind===kind&&d.period===period).length})</summary>{drafts.filter(d=>d.kind===kind&&d.period===period).map(d=><Button key={d.id} onClick={()=>{setRows(d.rows);setMessage('저장 자료를 열었습니다.')}}>{d.createdAt.slice(0,16)} · {d.rows.length}명</Button>)}</details>
 </section>
}
