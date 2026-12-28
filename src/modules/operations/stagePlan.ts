import type {CalendarEvent} from './operations'
import {candidates} from './workAssignment'
import {addDays,businessDay,defaultWorkSettings,payrollTask,stage,validDate,workTemplates,type WorkSettings,type ScheduleSources,type WorkStage} from './workSchedule'

const patterns=[
 ['급여',/급여|월급|임금 지급/,[]],
 ['퇴직정산',/퇴직|퇴사|사직/,['퇴직일·사유 및 증빙 확인','근태·미사용 연차 대조','퇴직급여 산정','정산 결과 검증·승인','지급 및 서류 교부']],
 ['연말정산',/연말정산/,['대상자 및 일정 확인','제출 안내·자료 수집','공제 증빙 검증','정산 결과 승인','급여 반영·결과 교부']],
 ['채용',/채용|면접|지원자/,['채용 요건 확인','공고·접수','서류 심사','면접 진행','최종 승인','결과 안내']],
 ['원천세',/원천세|지방소득세/,[]],
 ['교육',/교육|연수/,['대상자·교육 내용 확정','교육 안내','교육 진행','이수 확인·보완']],
 ['근태',/근태|휴가|연차/,['대상 기간과 신청 확인','근태 원장 대조','변동분 승인','결과 반영·안내']],
 ['입사',/입사|온보딩/,['입사 증빙 검토','계약서 작성·교부','직원 등록 및 보험 확인','입사 안내']],
 ['일반',/.*/,['요건·자료 확인','업무 수행','결과 검토·공유']],
] as const
export const types=patterns.map(p=>p[0])
export function detect(title:string){
 return patterns.slice(1,-1).find(p=>p[1].test(title))?.[0]??(patterns[0][1].test(title)?'급여':'일반')
}
export type Context={sources:ScheduleSources;events:CalendarEvent[]}
export type Line={phase:WorkStage;recommended:string;reason:string;employeeId:string}
export type Plan={task:CalendarEvent;lines:Line[]}

export function choices(task:CalendarEvent,s:WorkStage,ctx:Context){
 const role=/이체|자금|지급 확인|납부/.test(s.title)?'재무':
   /근태|인사변동|출퇴근|입사|퇴직일|서류 교부|회사 최종 승인/.test(s.title)?'인사':
   /급여|세무사|명세서|정산|세액|원천세|지방소득세|공제/.test(s.title)?'급여':
   /면접|채용|공고/.test(s.title)?'채용':undefined
 return candidates([{...task,title:s.title+' '+task.title,startDate:s.startDate,endDate:s.endDate}],ctx.sources.employees,ctx.sources.leaves,ctx.events,role)
}

export function suggest(task:CalendarEvent,phase:WorkStage,ctx:Context,used=new Map<string,number>()):Line{
 const list=choices(task,phase,ctx)
 const weight=(id:string)=>used.get(id)??0
 const cost=(p:typeof list[number])=>p.load+weight(p.id)+(4-p.rank)*2
 const pick=list.filter(p=>p.rank>=Math.min(3,list[0]?.rank??0)&&p.rank>0)
   .sort((a,b)=>cost(a)-cost(b)||b.rank-a.rank)[0]
 if(pick)used.set(pick.id,weight(pick.id)+1)
 return {phase,recommended:pick?.owner??'직접 선택',reason:pick?pick.reason+' · 앞서 배정 '+(weight(pick.id)-1)+'단계':'일치하는 직무가 없습니다.',employeeId:pick?.id??''}
}

export function createPlans(tasks:CalendarEvent[],type:string,ctx:Context,settings:WorkSettings=defaultWorkSettings):Plan[]{
 const used=new Map<string,number>()
 return tasks.map(task=>{
   const {startDate:start,endDate:end}=task
   const days:string[]=[]
   for(let day=start;day<=end;day=addDays(day,1)){
     if(businessDay(day,ctx.events))days.push(day)
     if(day===end)break
   }
   const last=days.at(-1)??end
   const phases:WorkStage[]=[]
   if(type==='급여'){
     const pay=payrollTask(last.slice(0,7),undefined,{...settings,defaultPayrollDay:Number(last.slice(8)),holidayPayRule:'확인 필요'},ctx.events)
     for(const s of pay.work!.stages){
       const date=s.startDate<start?(days[0]??start):s.startDate
       phases.push({...s,startDate:date,endDate:date,offset:undefined})
     }
   }else{
     const steps=type==='원천세'?workTemplates.find(t=>t.id==='TAX')!.stages!:
       (patterns.find(p=>p[0]===type)??patterns[patterns.length-1])[2].map(title=>[title,'내부 작업'] as const)
     steps.forEach(([title,kind],i)=>{
       const date=days[Math.round(i*(days.length-1)/(steps.length-1))]??start
       phases.push(stage(title,date,date,kind))
     })
   }
   const local={...ctx,events:ctx.events.filter(e=>e.startDate<=end&&e.endDate>=start)}
   return {task,lines:phases.map(s=>suggest(task,s,local,used))}
 })
}

export function finalize(plans:Plan[],ctx:Context){
 const reviewedAt=new Date().toISOString()
 if(!plans.length)throw Error('등록할 업무가 없습니다.')
 return plans.map(({task,lines},index)=>{
   if(!lines.length)throw Error('단계를 한 개 이상 등록하세요.')
   const stages=lines.map(({phase:s,recommended,reason,employeeId},i)=>{
     const prefix=(index+1)+'회차 '+(i+1)+'단계 · '
     if(!s.title.trim())throw Error(prefix+'단계명을 입력하세요.')
     if(!validDate(s.startDate)||!validDate(s.endDate)||s.startDate<task.startDate||s.endDate>task.endDate||s.startDate>s.endDate||
       (i>0&&s.startDate<lines[i-1].phase.startDate))throw Error(prefix+'업무 기간과 단계 순서를 확인하세요.')
     const pick=choices(task,s,ctx).find(p=>p.id===employeeId)
     if(!pick)throw Error(prefix+'재직·휴직 정보를 확인하고 담당자를 선택하세요.')
     const owner=pick.owner
     return {...s,owner,manual:true,assignment:{employeeId,owner,recommended,reason,reviewedBy:'HR_ADMIN',reviewedAt}}
   })
   return {...task,work:{...task.work!,owner:stages[0].owner,stages}}
 })
}
