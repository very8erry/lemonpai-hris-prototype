import {useState} from 'react'
import {AlertCircle,CalendarDays,CalendarPlus,Settings2,Download,GanttChart} from 'lucide-react'
import type {PayrollService} from '../payroll/payrollService'
import {seoulDate} from '../payroll/companyInfo'
import {Button} from '../../components/ui/button'
import {Input} from '../../components/ui/input'
import {NativeSelect} from '../../components/ui/native-select'
import {ScrollTable} from '../../components/ScrollTable'
import {MonthPicker} from '../../components/MonthPicker'
import {PeriodCalendar} from './PeriodCalendar'
import {GanttTimeline} from './GanttTimeline'
import {ManualScheduleDialog} from './ManualScheduleDialog'
import {WorkDetail} from './WorkDetail'
import {useWorkSchedule} from './useWorkSchedule'
import {WorkSettingsPanel} from './WorkSettings'
import {activeSchedules,isGanttWorkflow,isUrgentSchedule,schedulesForDay,scheduleTopic} from './schedulePresentation'
import {overdue} from './workSchedule'
import {exportSchedules} from './ScheduleExports'
import type {CalendarEvent} from './operations'
export function WorkSchedulePage({service}:{service:PayrollService}){
 const today=seoulDate()
 const [month,setMonth]=useState(today.slice(0,7))
 const [selected,setSelected]=useState(today)
 const [scopeMode,setScopeMode]=useState<'MONTH'|'DAY'>('MONTH')
 const [manual,setManual]=useState<{date:string;urgent:boolean}|null>(null)
 const [query,setQuery]=useState('')
 const [category,setCategory]=useState('')
 const [state,setState]=useState('')
 const [showGantt,setShowGantt]=useState(true)
 const [settings,setSettings]=useState(false)
 const [annual,setAnnual]=useState(false)
 const [edit,setEdit]=useState<{event:CalendarEvent;stageId?:string}|null>(null)
 const data=useWorkSchedule(service,Number(month.slice(0,4))),{events,info,sources,error,setError}=data
 const all=activeSchedules(events)
 const topics=[...new Set(all.filter(e=>e.work).map(scheduleTopic))].sort()
 const rows=all.filter(e=>e.startDate<=month+'-31'&&e.endDate>=month+'-01'&&(!category||scheduleTopic(e)===category)&&(!state||e.work?.status===state)&&(!query||(e.title+' '+e.work?.owner+' '+e.work?.stages.map(s=>s.title+' '+s.owner).join(' ')).includes(query)))
 const ganttTargets=(!category||category==='급여·신고')?rows.filter(isGanttWorkflow):rows.filter(e=>(e.work?.stages.length??0)>1)
 const tableRows=(scopeMode==='MONTH'?rows:schedulesForDay(rows,selected)).slice().sort((a,b)=>Number(isUrgentSchedule(b))-Number(isUrgentSchedule(a))||Number(isGanttWorkflow(b))-Number(isGanttWorkflow(a))||a.startDate.localeCompare(b.startDate)||a.title.localeCompare(b.title))
 const select=(id:string,stageId?:string)=>{const event=events.find(e=>e.id===id);if(event?.work)setEdit({event,stageId});else if(event){setSelected(event.startDate);setScopeMode('DAY')}}
 const pickDay=(date:string)=>{if(date.slice(0,7)!==month)setMonth(date.slice(0,7));setSelected(date);setScopeMode('DAY')}
 const statusClass=(e:CalendarEvent)=>{if(!e.work)return '';if(overdue(e.work))return 'late';if(e.work.status==='완료')return 'done';if(e.work.status==='진행중')return 'working';if(e.work.status==='외부 회신 대기')return 'waiting';return 'planned'}
 const stageSummary=(e:CalendarEvent)=>{
  if(!e.work)return '일정'
  if(scopeMode==='DAY'){
   const steps=e.work.stages.filter(s=>s.startDate<=selected&&s.endDate>=selected)
   return [...new Set(steps.map(s=>s.title))].join(' · ')||'일정'
  }
  const total=e.work.stages.length
  const done=e.work.stages.filter(s=>s.status==='완료').length
  const next=e.work.stages.find(s=>s.status!=='완료'&&s.status!=='취소')
  return next?`${done}/${total} 완료 · 다음: ${next.title}`:`${done}/${total} 완료`
 }
 return <section className="workSchedulePage">
  <div className="pageTitle">
   <h2><CalendarDays size={22}/> 업무일정</h2>
   <div className="toolbar">
    <Button onClick={()=>setSettings(true)}><Settings2/>설정·템플릿</Button>
    <Button variant="outline" onClick={()=>setManual({date:scopeMode==='DAY'?selected:today,urgent:true})}><AlertCircle/>긴급 추가</Button>
    <Button onClick={()=>setManual({date:scopeMode==='DAY'?selected:today,urgent:false})}><CalendarPlus/>일정 등록 (수기입력)</Button>
   </div>
  </div>
  {error&&<p role="alert">{error}</p>}
  <div className="workToolbar">
   <MonthPicker max="2040-12" value={month} onChange={e=>{setMonth(e.target.value);setSelected(e.target.value+'-01');setScopeMode('MONTH')}}/>
   <div className="workScopeToggle" role="group" aria-label="조회 범위">
    <Button type="button" variant={scopeMode==='MONTH'?'default':'outline'} aria-pressed={scopeMode==='MONTH'} onClick={()=>setScopeMode('MONTH')}>월 전체</Button>
    <Button type="button" variant={scopeMode==='DAY'?'default':'outline'} aria-pressed={scopeMode==='DAY'} onClick={()=>setScopeMode('DAY')}>특정일</Button>
   </div>
   <Input type="date" aria-label="특정일 검색" className="workDateSearch" value={selected} onChange={e=>{if(e.target.value)pickDay(e.target.value)}}/>
   <Input placeholder="업무·단계·담당자 검색" value={query} onChange={e=>setQuery(e.target.value)}/>
   <NativeSelect aria-label="업무 분야" value={category} onChange={e=>setCategory(e.target.value)}><option value="">모든 분야</option>{topics.map(c=><option key={c}>{c}</option>)}</NativeSelect>
   <NativeSelect aria-label="업무 상태" value={state} onChange={e=>setState(e.target.value)}><option value="">모든 상태</option>{['예정','진행중','외부 회신 대기','완료','취소'].map(s=><option key={s}>{s}</option>)}</NativeSelect>
   <Button type="button" variant={showGantt?'default':'outline'} aria-pressed={showGantt} onClick={()=>setShowGantt(v=>!v)}><GanttChart size={15}/>PM 간트차트</Button>
   <Button type="button" onClick={()=>setAnnual(!annual)}>12개월 현황</Button>
  </div>
  {showGantt&&ganttTargets.length>0&&<GanttTimeline month={month} events={ganttTargets} selectedDate={scopeMode==='DAY'?selected:null} onSelectStage={select} onSelectDay={pickDay}/>}
  <PeriodCalendar month={month} events={rows} summaryMode ganttEvents={ganttTargets} regularLabel={category?'일정':'급여 외'} selectedDate={scopeMode==='DAY'?selected:null} onSelect={select} onDay={pickDay}/>
  <div className="workTableHead">
   <div className="workTableTitleRow">
    <h3>{scopeMode==='MONTH'?`${month} 전체 적용업무표`:`${selected} 적용업무표`} <small>({tableRows.length}건)</small></h3>
    {scopeMode==='DAY'&&<div className="toolbar">
     <Button type="button" variant="outline" onClick={()=>setScopeMode('MONTH')}>{Number(month.slice(5))}월 전체 보기</Button>
     <Button type="button" variant="outline" onClick={()=>setManual({date:selected,urgent:true})}><AlertCircle size={14}/>+ 이 날 긴급 추가</Button>
    </div>}
   </div>
   <div className="toolbar">
    <Button onClick={()=>void exportSchedules(month,rows,'calendar').catch(e=>setError(e.message))}><Download/>월별업무표 · 달력형</Button>
    <Button onClick={()=>void exportSchedules(month,rows,'list').catch(e=>setError(e.message))}><Download/>월별업무표 · 리스트형</Button>
   </div>
  </div>
  <ScrollTable><table><thead><tr>{['중요','분야','업무','세부 업무','기간','유관부서 담당자','상태','상세'].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{tableRows.map(e=>{const steps=e.work?.stages.filter(s=>scopeMode==='MONTH'||(s.startDate<=selected&&s.endDate>=selected))??[];const late=e.work?overdue(e.work):false;return <tr key={e.id}><td><input type="checkbox" aria-label={e.title+" 중요"} checked={!!e.important} onChange={x=>void service.setScheduleImportance(e.id,x.target.checked).then(()=>data.reload()).catch(x=>setError(x.message))}/></td><td>{isUrgentSchedule(e)&&<span className="urgentBadge">긴급</span>}{scheduleTopic(e)}</td><td>{e.title}</td><td style={{whiteSpace:'normal',minWidth:220}}>{stageSummary(e)}</td><td>{e.startDate} ~ {e.endDate}</td><td>{[...new Set([e.work?.externalOwner,...steps.map(s=>s.externalOwner)].filter(Boolean))].join(', ')}</td><td>{e.work?<span className={`statusPill ${statusClass(e)}`}>{e.work.status}{late?' · 지연':''}</span>:'일정'}</td><td>{e.work&&<Button onClick={()=>select(e.id)}>상세</Button>}</td></tr>})}{!tableRows.length&&<tr><td colSpan={8}>등록된 업무가 없습니다.</td></tr>}</tbody></table></ScrollTable>
  {annual&&<div className="workAnnual">{Array.from({length:12},(_,i)=>{const m=month.slice(0,4)+'-'+String(i+1).padStart(2,'0');return <button key={m} onClick={()=>{setMonth(m);setSelected(m+'-01');setScopeMode('MONTH')}}>{i+1}월 · {all.filter(e=>e.startDate<=m+'-31'&&e.endDate>=m+'-01').length}건</button>})}</div>}
  {manual&&<ManualScheduleDialog date={manual.date} initialUrgent={manual.urgent} events={events} service={service} onClose={()=>setManual(null)} onSaved={()=>void data.reload()}/>}
  {settings&&info&&<WorkSettingsPanel info={info} service={service} onClose={()=>setSettings(false)} onSaved={()=>void data.reload()}/>}
  {edit&&info&&sources&&<WorkDetail key={edit.event.id} {...edit} service={service} employees={sources.employees} info={info} runs={sources.runs} events={events} onClose={()=>setEdit(null)} onSaved={()=>void data.reload()}/>}
 </section>
}
