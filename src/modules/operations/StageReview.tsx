import {useState} from 'react'
import {Button} from '../../components/ui/button'
import {NativeSelect} from '../../components/ui/native-select'
import {Input} from '../../components/ui/input'
import {stage,type WorkStage} from './workSchedule'
import {choices,suggest,type Context,type Plan} from './stagePlan'

export function StageReview({plans,change,ctx}:{plans:Plan[];change:(plans:Plan[])=>void;ctx:Context}){
 const [search,filter]=useState('')
 const [index,select]=useState(0)
 const {task,lines}=plans[index]
 function update(next:Plan['lines']){
   change(plans.map((p,i)=>i===index?{task,lines:next}:p))
 }
 function edit(i:number,values:Partial<WorkStage>){
   const current=lines[i],s={...current.phase,...values}
   if(values.title!==undefined){
     if(s.todo===current.phase.title)s.todo=s.title
     if(s.checks.length===1&&s.checks[0].label===current.phase.title+' 확인')s.checks=[{...s.checks[0],label:s.title+' 확인'}]
   }
   const available=choices(task,s,ctx)
   const employeeId=available.some(p=>p.id===current.employeeId)?current.employeeId:''
   update(lines.map((l,j)=>i===j?{...l,phase:s,employeeId}:l))
 }
 return <>
   <strong>{task.title} · 총 {plans.length}건 / {plans.reduce((n,p)=>n+p.lines.length,0)}단계</strong>
   {plans.length>1&&<label>검토 회차<NativeSelect value={index} onChange={e=>select(Number(e.target.value))}>
     {plans.map((p,i)=><option key={p.task.id} value={i}>{i+1}회차 · {p.task.startDate} ~ {p.task.endDate} · {p.lines.length}단계</option>)}
   </NativeSelect></label>}
   <small>{task.startDate} ~ {task.endDate} · 첫 단계 담당자가 업무 대표 담당자입니다. 기간을 바꾸면 배정 가능 여부를 다시 확인합니다.</small>
   <Input type="search" aria-label="담당자 검색" placeholder="담당자 검색 · 이름, 사번, 조직, 직무 (선택된 담당자는 유지)" value={search} onChange={e=>filter(e.target.value)}/>
   <div className="planRows">
   {lines.map(({phase:s,recommended,reason,employeeId},i)=>{
     const list=choices(task,s,ctx).filter(p=>p.id===employeeId||[p.owner,p.team,p.job].join(' ').toLowerCase().includes(search.trim().toLowerCase()))
     return <div key={s.id} className="planRow">
       <label>{i+1}단계<Input value={s.title} onChange={e=>edit(i,{title:e.target.value})}/></label>
       <label>시작일<Input type="date" min={task.startDate} max={task.endDate} value={s.startDate} onChange={e=>edit(i,{startDate:e.target.value,endDate:e.target.value>s.endDate?e.target.value:s.endDate})}/></label>
       <label>종료일<Input type="date" min={s.startDate} max={task.endDate} value={s.endDate} onChange={e=>edit(i,{endDate:e.target.value})}/></label>
       <label>담당자<NativeSelect value={employeeId} onChange={e=>update(lines.map((l,j)=>j===i?{...l,employeeId:e.target.value}:l))}>
         <option value="">담당자 선택</option>
         {list.map(p=><option key={p.id} value={p.id}>{p.owner} · {p.team} · {p.job} · {p.load}건</option>)}
       </NativeSelect></label>
       <small>추천 {recommended} · {reason}</small>
       <div><Button type="button" variant="outline" onClick={()=>update(lines.map((l,j)=>i===j?suggest(task,s,ctx):l))}>다시 추천</Button>
       <Button type="button" variant="outline" disabled={lines.length===1} onClick={()=>update(lines.filter((_,j)=>i!==j))}>단계 제외</Button></div>
     </div>
   })}
   </div>
   <Button type="button" variant="outline" onClick={()=>update([...lines,suggest(task,stage('추가 작업',task.endDate,task.endDate),ctx)])}>단계 추가</Button>
 </>
}
