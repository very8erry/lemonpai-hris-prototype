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
import {exportSchedules} from './ScheduleExports'
import type {CalendarEvent} from './operations'
const views={month:'월간 간트',calendar:'달력',list:'목록',annual:'12개월 현황',steps:'단계별 보기'} as const
type View=keyof typeof views
export function WorkSchedulePage({service}:{service:PayrollService}){
 const today=seoulDate()
 const [month,setMonth]=useState(today.slice(0,7))
 const [selectedDay,setSelectedDay]=useState('')
 const [manual,setManual]=useState<{date:string;urgent:boolean}|null>(null)
 const [query,setQuery]=useState('')
 const [category,setCategory]=useState('')
 const [state,setState]=useState('')
 const [view,setView]=useState<View>('month')
 const annual=view==='annual'
 const changeView=(next:View)=>{
  if(next==='annual'||next==='calendar'||next==='steps')setSelectedDay('')
  setView(next)
 }
 const [settings,setSettings]=useState(false)
 const [edit,setEdit]=useState<{event:CalendarEvent;stageId?:string}|null>(null)
 const [yearNum,monthNum]=month.split('-').map(Number)
 const daysInMonth=new Date(yearNum,monthNum,0).getDate()
 const scopeMode:'MONTH'|'DAY'=selectedDay?'DAY':'MONTH'
 const selected=selectedDay?`${month}-${selectedDay}`:today
 const data=useWorkSchedule(service,yearNum),{events,info,sources,error,setError}=data
 const all=activeSchedules(events)
 const topics=[...new Set(['급여·신고','인사운영','채용',...all.map(scheduleTopic)])]
 const filtered=all.filter(e=>(!state||e.work?.status===state)&&(!query||(e.title+' '+e.work?.owner+' '+e.work?.stages.map(s=>s.title+' '+s.owner).join(' ')).includes(query)))
 const matching=filtered.filter(e=>!category||scheduleTopic(e)===category)
 const inMonth=(e:CalendarEvent)=>e.startDate<=month+'-31'&&e.endDate>=month+'-01'
 const rows=matching.filter(inMonth)
 const ganttTargets=(!category||category==='급여·신고')?rows.filter(isGanttWorkflow):rows.filter(e=>(e.work?.stages.length??0)>0)
 const scope=annual?filtered.filter(e=>e.startDate<=yearNum+'-12-31'&&e.endDate>=yearNum+'-01-01'):
   selectedDay?schedulesForDay(filtered.filter(inMonth),selected):filtered.filter(inMonth)
 const counts=new Map<string,number>()
 for(const event of scope){
  const key=scheduleTopic(event)
  counts.set(key,(counts.get(key)??0)+1)
 }
 const tableRows=(scopeMode==='MONTH'?rows:schedulesForDay(rows,selected)).slice().sort((a,b)=>Number(isUrgentSchedule(b))-Number(isUrgentSchedule(a))||Number(isGanttWorkflow(b))-Number(isGanttWorkflow(a))||a.startDate.localeCompare(b.startDate)||a.title.localeCompare(b.title))
 const pickDay=(date:string)=>{if(date.slice(0,7)!==month)setMonth(date.slice(0,7));setSelectedDay(date.slice(8,10));setView('list')}
 const select=(id:string,stageId?:string)=>{const event=events.find(e=>e.id===id);if(event?.work)setEdit({event,stageId});else if(event){pickDay(event.startDate)}}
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
    <button type="button" key={key} aria-pressed={view===key} onClick={()=>changeView(key)}>
     {key==='steps'&&(!category||category==='급여·신고')?'급여 단계':views[key]}
    </button>)}
  </div>
  <div className="workToolbar">
   {annual?<NativeSelect aria-label="기간 연도" value={yearNum} onChange={e=>setMonth(e.target.value+month.slice(4))}>
    {Array.from({length:21},(_,i)=><option key={i} value={2020+i}>{2020+i}년</option>)}
   </NativeSelect>:<MonthPicker max="2040-12" value={month} onChange={e=>{setMonth(e.target.value);setSelectedDay('')}}/>}
   {(view==='month'||view==='list')&&<NativeSelect aria-label="조회 일자" className="workDaySelect" value={selectedDay} onChange={e=>setSelectedDay(e.target.value)}>
    <option value="">월 전체</option>
    {Array.from({length:daysInMonth},(_,i)=>{const d=String(i+1).padStart(2,'0');return <option key={d} value={d}>{i+1}일</option>})}
   </NativeSelect>}
   <Input aria-label="업무 검색" placeholder="업무·단계·담당자 검색" value={query} onChange={e=>setQuery(e.target.value)}/>
   <NativeSelect aria-label="업무 상태" value={state} onChange={e=>setState(e.target.value)}><option value="">모든 상태</option>{['예정','진행중','외부 회신 대기','완료','취소'].map(s=><option key={s}>{s}</option>)}</NativeSelect>
   {!annual&&<NativeSelect aria-label="월별업무표 다운로드" value="" onChange={e=>{
    const layout=e.target.value
    if(layout==='calendar'||layout==='list')void exportSchedules(month,rows,layout).catch(err=>setError(err.message))
   }}>
    <option value="" disabled>월별 다운로드</option>
    <option value="calendar">달력형 Excel</option>
    <option value="list">목록형 Excel</option>
   </NativeSelect>}
  </div>
  <div className="scheduleTopics" role="group" aria-label="업무별 보기">
   {['',...topics].map(t=><button key={t} type="button" aria-pressed={category===t} onClick={()=>{setCategory(t);if(view==='steps')changeView('month')}}>
    {t||'전체'} <span>{t?(counts.get(t)??0):scope.length}</span>
   </button>)}
  </div>
  <div className="scheduleBody" role="region" aria-label="업무 현황">
   {annual?<div className="workAnnualPanel">
    <div className="workAnnualHead"><strong>{yearNum}년 업무 현황</strong><small>월을 선택하면 해당 월의 간트차트로 이동합니다.</small></div>
    <ScheduleOverview events={matching} month={month} onSelect={select} onMonth={m=>{setMonth(m);changeView('month')}}/>
   </div>:view==='steps'?(
    ganttTargets.length
      ? <GanttTimeline month={month} events={ganttTargets} selectedDate={null} onSelectStage={select} onSelectDay={pickDay}/>
      : <p className="scheduleEmpty">조건에 맞는 단계별 업무가 없습니다. <Button variant="outline" onClick={()=>changeView('month')}>월간 간트 보기</Button></p>
   ):view==='calendar'?calendar:<>
    {selectedDay&&<div className="scheduleDay">
      <strong>{selected} · {tableRows.length}건</strong>
      <Button variant="outline" onClick={()=>setSelectedDay('')}>{monthNum}월 전체 보기</Button>
    </div>}
    {view==='month'?<ScheduleOverview events={tableRows} month={month} onSelect={select}/>:
    <ScrollTable><table><thead><tr>{['중요','업무','진행 단계','기간','담당자','상태'].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{tableRows.map(e=>{const steps=e.work?.stages.filter(s=>scopeMode==='MONTH'||(s.startDate<=selected&&s.endDate>=selected))??[];const late=e.work?overdue(e.work):false;return <tr key={e.id}><td><input type="checkbox" aria-label={e.title+" 중요"} checked={!!e.important} onChange={x=>void service.setScheduleImportance(e.id,x.target.checked).then(()=>data.reload()).catch(x=>setError(x.message))}/></td><td>
       {isUrgentSchedule(e)&&<span className="urgentBadge">긴급</span>}
       {e.work?<button className="scheduleLink" type="button" onClick={()=>select(e.id)}>{e.title}</button>:e.title}
       {!category&&<small>{scheduleTopic(e)}</small>}
      </td><td style={{whiteSpace:'normal',minWidth:220}}>{stageSummary(e)}</td><td>{e.startDate===e.endDate?e.startDate:e.startDate+' ~ '+e.endDate}</td><td>{[...new Set([e.work?.owner,e.work?.externalOwner,...steps.flatMap(s=>[s.owner,s.externalOwner])].filter(Boolean))].join(', ')}</td><td>{e.work?<span className={`statusPill ${statusClass(e)}`}>{e.work.status}{late?' · 지연':''}</span>:'일정'}</td></tr>})}{!tableRows.length&&<tr><td colSpan={6}>등록된 업무가 없습니다.</td></tr>}</tbody></table></ScrollTable>}
   </>}
  </div>
  {manual&&<ManualScheduleDialog date={manual.date} initialUrgent={manual.urgent} events={events} service={service} onClose={()=>setManual(null)} onSaved={()=>void data.reload()}/>}
  {settings&&info&&<WorkSettingsPanel info={info} service={service} onClose={()=>setSettings(false)} onSaved={()=>void data.reload()}/>}
  {edit&&info&&sources&&<WorkDetail key={edit.event.id} {...edit} service={service} employees={sources.employees} info={info} runs={sources.runs} events={events} onClose={()=>setEdit(null)} onSaved={()=>void data.reload()}/>}
 </section>
}
