import {ScheduleOverview} from './ScheduleOverview'
import {useState} from 'react'
import {AlertCircle,CalendarDays,CalendarPlus,Settings2} from 'lucide-react'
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
import {DEMO_WORK_CUTOFF} from './demoWorkCompletion'
import {exportSchedules} from './ScheduleExports'
import type {CalendarEvent} from './operations'
const views={steps:'업무 단계',calendar:'달력',list:'목록'} as const
type View=keyof typeof views
export function WorkSchedulePage({service}:{service:PayrollService}){
 const today=seoulDate()
 const [month,setMonth]=useState(today.slice(0,7))
 const referenceDate=month===DEMO_WORK_CUTOFF.slice(0,7)?DEMO_WORK_CUTOFF:today
 const [selectedDay,setSelectedDay]=useState('')
 const [manual,setManual]=useState<{date:string;urgent:boolean}|null>(null)
 const [query,setQuery]=useState('')
 const [category,setCategory]=useState('')
 const [state,setState]=useState('')
 const [view,setView]=useState<View>('steps')
 const [settings,setSettings]=useState(false)
 const [edit,setEdit]=useState<{event:CalendarEvent;stageId?:string}|null>(null)
 const [yearNum,monthNum]=month.split('-').map(Number)
 const daysInMonth=new Date(yearNum,monthNum,0).getDate()
 const scopeMode:'MONTH'|'DAY'=selectedDay?'DAY':'MONTH'
 const selected=selectedDay?`${month}-${selectedDay}`:today
 const data=useWorkSchedule(service,yearNum),{events,info,sources,error,setError}=data
 const all=activeSchedules(events)
 const topics=[...new Set(['급여·신고','연말정산','신년 준비','인사운영','채용',...all.map(scheduleTopic)])]
 const filtered=all.filter(e=>(!state||e.work?.status===state)&&(!query||(e.title+' '+e.work?.owner+' '+e.work?.stages.map(s=>s.title+' '+s.owner).join(' ')).includes(query)))
 const matching=filtered.filter(e=>!category||scheduleTopic(e)===category)
 const inMonth=(e:CalendarEvent)=>e.startDate<=month+'-31'&&e.endDate>=month+'-01'
 const rows=matching.filter(inMonth)
 const ganttTargets=(!category||category==='급여·신고')?rows.filter(isGanttWorkflow):rows.filter(e=>(e.work?.stages.length??0)>0)
 const scope=selectedDay?schedulesForDay(filtered.filter(inMonth),selected):filtered.filter(inMonth)
 const counts=new Map<string,number>()
 for(const event of scope){
  const key=scheduleTopic(event)
  counts.set(key,(counts.get(key)??0)+1)
 }
 const tableRows=(scopeMode==='MONTH'?rows:schedulesForDay(rows,selected)).slice().sort((a,b)=>Number(isUrgentSchedule(b))-Number(isUrgentSchedule(a))||Number(isGanttWorkflow(b))-Number(isGanttWorkflow(a))||a.startDate.localeCompare(b.startDate)||a.title.localeCompare(b.title))
 const pickDay=(date:string)=>{if(date.slice(0,7)!==month)setMonth(date.slice(0,7));setSelectedDay(date.slice(8,10))}
 const select=(id:string,stageId?:string)=>{const event=events.find(e=>e.id===id);if(event?.work)setEdit({event,stageId});else if(event){pickDay(event.startDate)}}
 const statusClass=(e:CalendarEvent)=>{if(!e.work)return '';if(overdue(e.work,referenceDate))return 'late';if(e.work.status==='완료')return 'done';if(e.work.status==='진행중')return 'working';if(e.work.status==='외부 회신 대기')return 'waiting';return 'planned'}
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
 const calendar=<PeriodCalendar month={month} events={rows} summaryMode ganttEvents={ganttTargets.filter(e=>isGanttWorkflow(e)||(e.work?.stages.length??0)>1)} regularLabel={category?'일정':'급여 외'} selectedDate={scopeMode==='DAY'?selected:null} onSelect={select} onDay={pickDay}/>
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
  <div className="scheduleViews" role="group" aria-label="업무일정 보기">
   {(Object.keys(views) as View[]).map(key=>
    <button type="button" key={key} aria-pressed={view===key} onClick={()=>setView(key)}>
     {views[key]}
    </button>)}
  </div>
  <div className="workToolbar">
   <div className="workDateGroup" role="group" aria-label="조회 기간">
   <MonthPicker max="2040-12" value={month} onChange={e=>{setMonth(e.target.value);setSelectedDay('')}}/>
   <NativeSelect aria-label="조회 일자" className="workDaySelect" value={selectedDay} onChange={e=>setSelectedDay(e.target.value)}>
    <option value="">월 전체</option>
    {Array.from({length:daysInMonth},(_,i)=>{const d=String(i+1).padStart(2,'0');return <option key={d} value={d}>{i+1}일</option>})}
   </NativeSelect>
   </div>
   <Input aria-label="업무 검색" placeholder="업무·단계·담당자 검색" value={query} onChange={e=>setQuery(e.target.value)}/>
   <NativeSelect aria-label="업무 상태" value={state} onChange={e=>setState(e.target.value)}><option value="">모든 상태</option>{['예정','진행중','외부 회신 대기','완료','취소'].map(s=><option key={s}>{s}</option>)}</NativeSelect>
   <NativeSelect aria-label="월별업무표 다운로드" value="" onChange={e=>{
    const layout=e.target.value
    if(layout==='calendar'||layout==='list')void exportSchedules(month,rows,layout).catch(err=>setError(err.message))
   }}>
    <option value="" disabled>월별 다운로드</option>
    <option value="calendar">달력형 Excel</option>
    <option value="list">목록형 Excel</option>
   </NativeSelect>
  </div>
  <div className="scheduleTopics" role="group" aria-label="업무별 보기">
   {['',...topics].map(t=><button key={t} type="button" aria-pressed={category===t} onClick={()=>setCategory(t)}>
    {t||'전체'} <span>{t?(counts.get(t)??0):scope.length}</span>
   </button>)}
  </div>
  <div className="scheduleBody" role="region" aria-label="업무 현황">
    {selectedDay&&<div className="scheduleDay">
      <strong>{selected} · {tableRows.length}건</strong>
      <Button variant="outline" onClick={()=>setSelectedDay('')}>{monthNum}월 전체 보기</Button>
    </div>}
    {view==='steps'?(
      category && !tableRows.length ? <p className="scheduleEmpty">선택한 조건에 해당하는 업무가 없습니다.</p> : category && tableRows.some(e=>e.work?.stages.length)
       ? <GanttTimeline key={category+month+selectedDay} month={month} events={tableRows} title={month+' '+category+' · 업무 단계'}
           selectedDate={selectedDay?selected:null} filterByDay onSelectStage={select} onSelectDay={pickDay}/>
       : <ScheduleOverview events={tableRows} month={month} onSelect={select}/>
    ):view==='calendar'?<>
     {selectedDay&&<div className="scheduleAgenda" aria-label="선택일 업무">
      {tableRows.length?tableRows.map(e=>e.work
       ? <Button variant="outline" key={e.id} onClick={()=>select(e.id)}>{e.title}</Button>
       : <span key={e.id}>{e.title}</span>):'해당 일자에 업무가 없습니다.'}
     </div>}
     {calendar}
    </>:
    <ScrollTable><table><thead><tr>{['중요','업무','진행 단계','기간','담당자','상태'].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{tableRows.map(e=>{const steps=e.work?.stages.filter(s=>scopeMode==='MONTH'||(s.startDate<=selected&&s.endDate>=selected))??[];const late=e.work?overdue(e.work,referenceDate):false;return <tr key={e.id}><td><input type="checkbox" aria-label={e.title+" 중요"} checked={!!e.important} onChange={x=>void service.setScheduleImportance(e.id,x.target.checked).then(()=>data.reload()).catch(x=>setError(x.message))}/></td><td>
       {isUrgentSchedule(e)&&<span className="urgentBadge">긴급</span>}
       {e.work?<button className="scheduleLink" type="button" onClick={()=>select(e.id)}>{e.title}</button>:e.title}
       {!category&&<small>{scheduleTopic(e)}</small>}
      </td><td style={{whiteSpace:'normal',minWidth:220}}>{stageSummary(e)}</td><td>{e.startDate===e.endDate?e.startDate:e.startDate+' ~ '+e.endDate}</td><td>{[...new Set([e.work?.owner,e.work?.externalOwner,...steps.flatMap(s=>[s.owner,s.externalOwner])].filter(Boolean))].join(', ')}</td><td>{e.work?<span className={`statusPill ${statusClass(e)}`}>{e.work.status}{late?' · 지연':''}</span>:'일정'}</td></tr>})}{!tableRows.length&&<tr><td colSpan={6}>등록된 업무가 없습니다.</td></tr>}</tbody></table></ScrollTable>}
  </div>
  {manual&&<ManualScheduleDialog sources={sources} date={manual.date} initialUrgent={manual.urgent} events={events} service={service} onClose={()=>setManual(null)} onSaved={()=>void data.reload()}/>}
  {settings&&info&&<WorkSettingsPanel info={info} service={service} onClose={()=>setSettings(false)} onSaved={()=>void data.reload()}/>}
  {edit&&info&&sources&&<WorkDetail key={edit.event.id} {...edit} service={service} employees={sources.employees} info={info} runs={sources.runs} events={events} onClose={()=>setEdit(null)} onSaved={()=>void data.reload()}/>}
 </section>
}
