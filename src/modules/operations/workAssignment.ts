import type {EmployeeView,LeaveCase} from '../../domain/types'
import type {CalendarEvent} from './operations'

export interface AssignmentReview {
  employeeId:string
  owner:string
  recommended:string
  reason:string
  reviewedBy:string
  reviewedAt:string
}

type Staff=Pick<EmployeeView,'employmentId'|'employeeNumber'|'name'|'organizationName'|'job'|'status'|'hireDate'|'terminationDate'>
type Absence=Pick<LeaveCase,'employmentId'|'startDate'|'endDate'>
type Period=Pick<CalendarEvent,'startDate'|'endDate'>
const label=(p:Staff)=>p.name+' ('+p.employeeNumber+')'
const overlaps=(a:Period,b:Period)=>a.startDate<=b.endDate&&b.startDate<=a.endDate

export function candidates(tasks:CalendarEvent[],staff:Staff[],leaves:Absence[],events:CalendarEvent[],specialty?:string){
  if(!tasks.length)return []
  const topic=tasks[0].title
  const field=specialty??(/채용|면접|지원자|공고/.test(topic)?'채용':
    /급여|임금|수당|원천세|보험|정산|보수총액/.test(topic)?'급여':'인사')
  const unavailable=new Set(leaves.filter(l=>tasks.some(t=>l.startDate<=t.endDate&&(!l.endDate||l.endDate>=t.startDate))).map(l=>l.employmentId))
  const loads=new Map<string,number>()
  for(const e of events){
    const w=e.work
    if(!w||e.supersededBy||w.deletedAt||w.applicability==='적용 제외'||['완료','취소'].includes(w.status)||!tasks.some(t=>overlaps(t,e)))continue
    const owners=new Set([w.owner,...w.stages.filter(s=>!['완료','취소'].includes(s.status)&&tasks.some(t=>overlaps(t,s))).map(s=>s.owner)])
    for(const owner of owners)if(owner)loads.set(owner,(loads.get(owner)??0)+1)
  }
  return staff.filter(p=>p.status==='ACTIVE'&&!unavailable.has(p.employmentId)&&
    tasks.every(t=>p.hireDate<=t.startDate&&(!p.terminationDate||p.terminationDate>=t.endDate)))
    .map(p=>{
      const owner=label(p)
      const load=[owner,p.employmentId,p.employeeNumber].reduce((n,k)=>n+(loads.get(k)??0),0)
      const team=p.organizationName.includes(field)||(field!=='재무'&&p.organizationName.includes('인사'))
      const rank=p.job.includes(field)?(team?4:3):p.organizationName.includes(field)?2:
        /인사/.test(p.job+p.organizationName)?1:0
      const reason=[ '직접 지정','인사 업무 담당',field+' 조직 일치',field+' 직무 일치',field+' 직무·담당 조직 일치'][rank]+' · 기간 내 미완료 업무 '+load+'건'
      return {id:p.employmentId,owner,job:p.job,team:p.organizationName,rank,load,reason}
    }).sort((a,b)=>b.rank-a.rank||a.load-b.load||a.owner.localeCompare(b.owner,'ko'))
}

export function approveAssignment(tasks:CalendarEvent[],options:ReturnType<typeof candidates>,id:string){
  const selected=options.find(p=>p.id===id)
  if(!selected)throw Error('배정할 수 있는 담당자를 선택하세요.')
  const best=options.find(p=>p.rank>0)
  const assignment:AssignmentReview={employeeId:id,owner:selected.owner,recommended:best?.owner??'추천 없음',
    reason:best?.reason??'일치하는 직무·조직 없음',reviewedBy:'HR_ADMIN',reviewedAt:new Date().toISOString()}
  return tasks.map(e=>({...e,work:{...e.work!,assignment,owner:selected.owner,
    stages:e.work!.stages.map(s=>({...s,owner:selected.owner}))}}))
}
