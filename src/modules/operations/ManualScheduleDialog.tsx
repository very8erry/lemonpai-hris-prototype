import {approveAssignment,candidates} from './workAssignment'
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
 const [plan,setPlan]=useState<CalendarEvent[]>([])
 const [search,setSearch]=useState('')
 const [chosen,choose]=useState('')
 const options=plan.length&&sources?candidates(plan,sources.employees,sources.leaves,events):[]
 const best=options.find(p=>p.rank>0)
 const selected=options.find(p=>p.id===chosen)
 const submit=async()=>{
   setError('')
   try{
     if(!sources)throw Error('직원 정보를 불러오는 중입니다.')
     const tasks=manualScheduleRows(v)
     const list=candidates(tasks,sources.employees,sources.leaves,events)
     setSearch('')
     choose(list.find(p=>p.rank>0)?.id??'')
     setPlan(tasks)
   }catch(e){setError((e as Error).message)}
 }
 const approve=async()=>{
   if(busy||!selected)return
   setBusy(true)
   try{
     const [current,ops]=await Promise.all([service.scheduleSources(),service.operations()])
     const fresh=candidates(plan,current.employees,current.leaves,ops.calendarEvents)
     const pick=fresh.find(p=>p.id===chosen)
     if(!pick||JSON.stringify(pick)!==JSON.stringify(selected)||JSON.stringify(fresh.find(p=>p.rank>0))!==JSON.stringify(best)){
       onSaved()
       setPlan([])
       throw Error('담당자 정보 또는 업무량이 변경되었습니다. 분장안을 다시 확인하세요.')
     }
     await service.saveWorkEvents(approveAssignment(plan,options,chosen))
     onSaved()
     onClose()
   }catch(e){setError((e as Error).message)}finally{setBusy(false)}
 }
 return <Modal onClose={onClose} className="modalBackdrop"><form className="modal wideModal" role="dialog" aria-label={v.urgent?'긴급 추가':'수기입력'} onSubmit={e=>{e.preventDefault();if(!plan.length)void submit()}}>
 {plan.length?<section className="assignmentReview">
   <div className="modalHead"><h3>업무분장 검토</h3><Button type="button" disabled={busy} onClick={onClose}>닫기</Button></div>
   <strong>{v.title}</strong>
   <p>{v.start} ~ {plan[plan.length-1].endDate} · {plan.length}건 {plan.length>1?' · 모든 회차에 같은 담당자를 배정합니다.':''}</p>
   <div className="assignmentProposal">
     <small>자동 추천</small>
     <strong>{best?best.owner+' · '+best.team+' · '+best.job:'일치하는 직무나 조직이 없습니다.'}</strong>
     <span>{best?.reason??'담당자를 직접 선택하세요.'}</span>
   </div>
   <label>담당자 검색
     <Input type="search" placeholder="이름, 사번, 조직 또는 직무" value={search} disabled={busy} onChange={e=>{setSearch(e.target.value);choose('')}}/>
   </label>
   <label>최종 담당자
     <NativeSelect disabled={busy} value={chosen} onChange={e=>choose(e.target.value)}>
       <option value="">담당자 선택</option>
       {options.filter(p=>[p.owner,p.team,p.job].join(' ').toLowerCase().includes(search.trim().toLowerCase())).map(p=><option key={p.id} value={p.id}>{p.owner} · {p.team} · {p.job} · 미완료 {p.load}건</option>)}
     </NativeSelect>
   </label>
   {selected&&selected.id!==best?.id&&<p>{selected.owner} · {selected.team} · {selected.job} · 기간 내 미완료 업무 {selected.load}건</p>}
   {!options.length&&<p role="alert">전체 기간에 배정 가능한 재직자가 없습니다. 기간과 휴직 내역을 확인하세요.</p>}
   <p className="sectionNote">등록자 검토 후 승인하면 일정과 담당자가 함께 저장됩니다.</p>
   {error&&<p role="alert">{error}</p>}
   <div className="modalActions">
     <Button type="button" variant="outline" disabled={busy} onClick={()=>{setPlan([]);setError('')}}>입력 수정</Button>
     <Button type="button" disabled={busy||!selected} onClick={()=>void approve()}>분장 승인 및 등록</Button>
   </div>
 </section>:<>
 <div className="modalHead"><h3>{v.urgent?<AlertCircle size={18}/>:<CalendarPlus size={18}/>} {v.urgent?'긴급 추가 (당일 수시 업무)':'일정 등록 (수기입력)'}</h3><Button type="button" onClick={onClose}>닫기</Button></div><div className="formGrid"><label>등록 구분<NativeSelect value={v.urgent?'URGENT':'NORMAL'} onChange={e=>{const isUrgent=e.target.value==='URGENT';setV({...v,urgent:isUrgent,repeat:isUrgent?'NONE':v.repeat})}}><option value="NORMAL">일반·정기 일정 (수기입력)</option><option value="URGENT">긴급 추가 (당일 수시 업무)</option></NativeSelect></label><label>일정명<Input required placeholder={v.urgent?'예: 급여 계좌 변경 건 확인':'예: 노사협의회 추가 미팅'} value={v.title} onChange={e=>setV({...v,title:e.target.value})}/></label></div>{v.urgent&&<p className="urgentGuide">수시로 발생하는 당일 할일을 캘린더에 '긴급 추가 N건'으로 표시합니다.</p>}<div className="formGrid"><label>시작일<Input type="date" required value={v.start} onChange={e=>setV({...v,start:e.target.value,end:e.target.value>v.end?e.target.value:v.end})}/></label><label>종료일<Input type="date" required min={v.start} value={v.end} onChange={e=>setV({...v,end:e.target.value})}/></label><label>반복<NativeSelect value={v.repeat} onChange={e=>setV({...v,repeat:e.target.value as ManualScheduleInput['repeat'],until:e.target.value==='YEAR'&&v.until<=v.start.slice(0,4)+'-12-31'?String(Number(v.start.slice(0,4))+5)+'-12-31':v.until})}><option value="NONE">반복 안 함</option><option value="WEEK">주 간격</option><option value="MONTH">매월 / N개월 간격</option><option value="YEAR">매년 / N년 간격</option></NativeSelect></label>{v.repeat!=='NONE'&&<><label>간격<Input type="number" min="1" max="120" value={v.interval} onChange={e=>setV({...v,interval:Number(e.target.value)})}/></label><label>반복 종료일<Input type="date" min={v.start} value={v.until} onChange={e=>setV({...v,until:e.target.value})}/></label></>}</div><label>메모<Textarea value={v.note} onChange={e=>setV({...v,note:e.target.value})}/></label>{error&&<p role="alert">{error}</p>}<div className="modalActions"><Button type="submit" disabled={busy||!sources}>자동 분장안 검토</Button></div><h4>{date} 일정</h4>{rows.map(e=><div className="manualDayRow" key={e.id}><span>{e.work?.urgent&&<b className="urgentBadge">긴급</b>} {e.title} · {e.startDate} ~ {e.endDate}</span><Button type="button" variant="outline" disabled={busy} onClick={()=>void remove(e)}><Trash2 size={14}/>이 일정 삭제</Button>{e.work?.recurrence&&e.work.recurrence.frequency!=='NONE'&&<Button type="button" variant="outline" disabled={busy} onClick={()=>void remove(e,true)}>반복 전체 삭제</Button>}</div>)}</>}</form></Modal>
}
