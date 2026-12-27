import type {CalendarEvent} from './operations'
import {scheduleTopic} from './schedulePresentation'
import {overdue} from './workSchedule'

type Props = {
  events: CalendarEvent[]
  month: string
  onSelect: (id:string)=>void
  onMonth?: (month:string)=>void
}

const pad=(n:number)=>String(n).padStart(2,'0')
const order=['급여·신고','인사운영','채용']
const rank=(topic:string)=>order.includes(topic)?order.indexOf(topic):order.length
const day=(date:string)=>Date.parse(date)/86400000
const short=(date:string)=>date.slice(5).replace('-','/')

export function ScheduleOverview({events,month,onSelect,onMonth}:Props){
  const [year,m]=month.split('-').map(Number)
  const count=onMonth?12:new Date(year,m,0).getDate()
  const start=onMonth?year+'-01-01':month+'-01'
  const end=onMonth?year+'-12-31':month+'-'+pad(count)
  // Equal month columns, with actual day positions within each month.
  function position(date:string,exclusive=false){
    if(date<start)return 0
    if(date>end)return 100
    const [,mm,dd]=date.split('-').map(Number)
    const index=dd-1+Number(exclusive)
    return 100*(onMonth?mm-1+index/new Date(year,mm,0).getDate():index)/count
  }
  const groups=new Map<string,CalendarEvent[]>()
  const visible=events.filter(e=>e.startDate<=end&&e.endDate>=start)
    .sort((a,b)=>a.startDate.localeCompare(b.startDate)||a.title.localeCompare(b.title,'ko'))
  for(const e of visible){
    const topic=scheduleTopic(e)
    if(!groups.has(topic))groups.set(topic,[])
    groups.get(topic)!.push(e)
  }
  const columns=Array.from({length:count},(_,i)=>i+1)
  const done=(e:CalendarEvent)=>e.work?.status==='완료'
  const late=(e:CalendarEvent)=>!!e.work&&overdue(e.work)
  return <div className="scheduleOverview" role="region" aria-label={onMonth?'연간 업무 간트':'월간 업무 간트'}>
    <div className="soGrid" style={{minWidth:onMonth?1080:1040}}>
      <div className="soRow soHead">
        <div className="soLabel">업무 · 기간 ({visible.length}건)<small>완료 {visible.filter(done).length} · 지연 {visible.filter(late).length}</small></div>
        <div className="soScale">{columns.map(n=>{
          if(!onMonth)return <span key={n} className={[0,6].includes(new Date(year,m-1,n).getDay())?'weekend':''}>{n}</span>
          const key=year+'-'+pad(n)
          const items=visible.filter(e=>e.startDate<=key+'-31'&&e.endDate>=key+'-01')
          return <button type="button" key={n} aria-pressed={month===key} onClick={()=>onMonth(key)}
            title={'완료 '+items.filter(done).length+' · 지연 '+items.filter(late).length}>{n}월<small>{items.length}건</small></button>
        })}</div>
      </div>
      {[...groups.keys()].sort((a,b)=>rank(a)-rank(b)||a.localeCompare(b,'ko')).map(topic=>{
        const rows=groups.get(topic)!
        return <section key={topic} className="soGroup" aria-label={topic}>
          {groups.size>1&&<h4>{topic} · {rows.length}건</h4>}
          {rows.map(e=>{
            const status=late(e)?'지연':e.work?.status||'일정'
            const range=short(e.startDate)+(e.startDate===e.endDate?'':' – '+short(e.endDate))
            const l=position(e.startDate),r=position(e.endDate,true)
            return <button type="button" className="soRow soTask" key={e.id} onClick={()=>onSelect(e.id)}
              title={[e.title,e.startDate+' ~ '+e.endDate,e.work?.owner,status].filter(Boolean).join(' · ')}>
              <span className="soLabel"><b>{e.title}</b><small>{range} · {status}</small></span>
              <span className="soTrack" style={{backgroundSize:100/count+'% 100%'}}>
                <span className="soBar" data-status={status} style={{left:'min('+l+'%, 100% - 7px)',width:(r-l)+'%'}}>
                  {r-l>10?day(e.endDate)-day(e.startDate)+1+'일':''}
                </span>
              </span>
            </button>
          })}
        </section>
      })}
    </div>
    {!visible.length&&<p>조건에 맞는 업무가 없습니다.</p>}
  </div>
}
