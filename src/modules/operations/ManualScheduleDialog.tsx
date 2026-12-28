import {createPlans,detect,finalize,types,type Plan} from './stagePlan'
import {StageReview} from './StageReview'
import {payrollScheduleSettings} from './workSchedule'
import type {ScheduleSources} from './workSchedule'
import {useState} from 'react'
import {AlertCircle,CalendarPlus,Trash2} from 'lucide-react'
import {Modal} from '../../components/ui/modal'
import {Button} from '../../components/ui/button'
import {Input} from '../../components/ui/input'
import {NativeSelect} from '../../components/ui/native-select'
import {Textarea} from '../../components/ui/textarea'
import type {PayrollService} from '../payroll/payrollService'
import type {CalendarEvent} from './operations'
import {manualScheduleRows,type ManualScheduleInput} from './manualSchedule'
export function ManualScheduleDialog({sources,date,events,service,initialUrgent=false,onClose,onSaved}:{sources:ScheduleSources|null;date:string;events:CalendarEvent[];service:PayrollService;initialUrgent?:boolean;onClose:()=>void;onSaved:()=>void}){
 const [v,setV]=useState<ManualScheduleInput>({title:'',start:date,end:date,repeat:'NONE',interval:1,until:date.slice(0,4)+'-12-31',note:'',urgent:initialUrgent}),[busy,setBusy]=useState(false),[error,setError]=useState('');const rows=events.filter(e=>e.work&&!e.work.deletedAt&&e.startDate<=date&&e.endDate>=date)
 const remove=async(e:CalendarEvent,series=false)=>{setBusy(true);try{await service.saveWorkEvents((series?events.filter(x=>x.work?.recurrence?.group===e.work?.recurrence?.group&&!x.work?.deletedAt):[e]).map(x=>({...x,note:series?'반복 일정 전체 삭제':'사용자 일정 삭제',work:{...x.work!,deletedAt:new Date().toISOString()}})));onSaved()}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 const [plans,setPlans]=useState<Plan[]>([])
 const [type,setType]=useState('')
 const mode=type||detect(v.title)
 const submit=async()=>{
   if(!sources||busy)return
   setBusy(true)
   setError('')
   try{
     const tasks=manualScheduleRows(v)
     const settings=payrollScheduleSettings(await service.companyInfo())
     setPlans(createPlans(tasks,mode,{sources,events},settings))
   }catch(e){setError((e as Error).message)}finally{setBusy(false)}
 }
 const approve=async()=>{
   if(busy||!sources)return
   setBusy(true)
   try{
     const current=await service.scheduleSources()
     const rows=finalize(plans,{sources:current,events})
     const expected=finalize(plans,{sources,events})
     if(rows.some((r,i)=>r.work!.stages.some((s,j)=>s.owner!==expected[i].work!.stages[j].owner)))throw Error('직원 정보가 변경되었습니다. 담당자를 다시 확인하세요.')
     await service.saveWorkEvents(rows)
     onSaved()
     onClose()
   }catch(e){setError((e as Error).message);onSaved()}finally{setBusy(false)}
 }
 return <Modal onClose={onClose} className="modalBackdrop"><form className="modal wideModal" role="dialog" aria-label={v.urgent?'긴급 추가':'수기입력'} onSubmit={e=>{e.preventDefault();if(!plans.length)void submit()}}>
 {plans.length&&sources?<section className="assignmentReview">
   <div className="modalHead"><h3>단계별 업무분장 검토</h3><Button type="button" disabled={busy} onClick={onClose}>닫기</Button></div>
   <fieldset disabled={busy} style={{minWidth:0,border:0,padding:0}}>
     <StageReview plans={plans} change={p=>{setPlans(p);setError('')}} ctx={{sources,events}}/>
   </fieldset>
   {error&&<p role="alert">{error}</p>}
   <div className="modalActions">
     <Button type="button" variant="outline" disabled={busy} onClick={()=>{setPlans([]);setError('')}}>입력 수정</Button>
     <Button type="button" disabled={busy} onClick={()=>void approve()}>전체 단계 일괄 승인 및 등록</Button>
   </div>
 </section>:<>
  <div className="modalHead"><h3>{v.urgent?<AlertCircle size={18}/>:<CalendarPlus size={18}/>} {v.urgent?'긴급 추가 (당일 수시 업무)':'일정 등록 (수기입력)'}</h3><Button type="button" onClick={onClose}>닫기</Button></div><div className="formGrid"><label>등록 구분<NativeSelect value={v.urgent?'URGENT':'NORMAL'} onChange={e=>{const isUrgent=e.target.value==='URGENT';setV({...v,urgent:isUrgent,repeat:isUrgent?'NONE':v.repeat})}}><option value="NORMAL">일반·정기 일정 (수기입력)</option><option value="URGENT">긴급 추가 (당일 수시 업무)</option></NativeSelect></label><label>일정명<Input required placeholder={v.urgent?'예: 급여 계좌 변경 건 확인':'예: 노사협의회 추가 미팅'} value={v.title} onChange={e=>setV({...v,title:e.target.value})}/></label></div>{v.urgent&&<p className="urgentGuide">수시로 발생하는 당일 할일을 캘린더에 '긴급 추가 N건'으로 표시합니다.</p>}<div className="formGrid"><label>시작일<Input type="date" required value={v.start} onChange={e=>setV({...v,start:e.target.value,end:e.target.value>v.end?e.target.value:v.end})}/></label><label>종료일<Input type="date" required min={v.start} value={v.end} onChange={e=>setV({...v,end:e.target.value})}/></label><label>반복<NativeSelect value={v.repeat} onChange={e=>setV({...v,repeat:e.target.value as ManualScheduleInput['repeat'],until:e.target.value==='YEAR'&&v.until<=v.start.slice(0,4)+'-12-31'?String(Number(v.start.slice(0,4))+5)+'-12-31':v.until})}><option value="NONE">반복 안 함</option><option value="WEEK">주 간격</option><option value="MONTH">매월 / N개월 간격</option><option value="YEAR">매년 / N년 간격</option></NativeSelect></label>{v.repeat!=='NONE'&&<><label>간격<Input type="number" min="1" max="120" value={v.interval} onChange={e=>setV({...v,interval:Number(e.target.value)})}/></label><label>반복 종료일<Input type="date" min={v.start} value={v.until} onChange={e=>setV({...v,until:e.target.value})}/></label></>}</div><label>업무 유형<NativeSelect value={type} onChange={e=>setType(e.target.value)}>
 <option value="">자동 분류 · {detect(v.title)}</option>
 {types.map(t=><option key={t}>{t}</option>)}</NativeSelect></label>
 {mode==='급여'&&<p className="sectionNote">입력 기간의 마지막 영업일을 지급 예정일로 잡고 5일 이내에 11단계를 배치합니다. 실제 급여 지급일은 변경되지 않습니다.</p>}
 <label>메모<Textarea value={v.note} onChange={e=>setV({...v,note:e.target.value})}/></label>{error&&<p role="alert">{error}</p>}<div className="modalActions"><Button type="submit" disabled={busy||!sources}>자동 분장안 검토</Button></div><h4>{date} 일정</h4>{rows.map(e=><div className="manualDayRow" key={e.id}><span>{e.work?.urgent&&<b className="urgentBadge">긴급</b>} {e.title} · {e.startDate} ~ {e.endDate}</span><Button type="button" variant="outline" disabled={busy} onClick={()=>void remove(e)}><Trash2 size={14}/>이 일정 삭제</Button>{e.work?.recurrence&&e.work.recurrence.frequency!=='NONE'&&<Button type="button" variant="outline" disabled={busy} onClick={()=>void remove(e,true)}>반복 전체 삭제</Button>}</div>)}</>}</form></Modal>
}
