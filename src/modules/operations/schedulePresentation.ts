import type {CalendarEvent} from './operations'
/** One shared projection for calendar, day agenda and both Excel views. */
export function scheduleTopic(e:CalendarEvent){if(!e.work)return e.scope==='COMPANY'?'회사일정':'일반';if(e.work.urgent)return '긴급·수시';const text=e.title+' '+e.work.category;if(e.work.issueId||/직원 이슈|산재|임신|출산|육아/.test(e.title))return '직원이슈';if(/안전|보건|MSDS|경영방침|위험성/.test(e.title))return '안전보건';if(/채용/.test(text))return '채용';if(/급여|보험|세무|일용|외주|연말정산|퇴직연금|명세서/.test(text))return '급여·신고';if(/근태|연차/.test(text))return '근태·휴가';if(/게시 위치/.test(text))return '공지·게시';if(/규정|취업규칙|괴롭힘|성희롱|개인정보|법령|노사|고충/.test(text))return '규정·노무';if(/교육|복지/.test(text))return '교육·복지';return '인사운영'}

export function isGanttWorkflow(e:CalendarEvent){return e.work?.templateId==='PAYROLL'}
export function isUrgentSchedule(e:CalendarEvent){return !!e.work?.urgent}

export function activeSchedules(events:CalendarEvent[]){const keys=new Set<string>();return events.filter(e=>!e.supersededBy&&!e.work?.deletedAt).filter(e=>{const key=[e.title.trim(),e.startDate,e.endDate,e.employmentIds?.join(','),e.work?.workflowDocumentId??''].join('|');if(keys.has(key))return false;keys.add(key);return true})}
export function schedulesForDay(events:CalendarEvent[],date:string){
 return activeSchedules(events).filter(e=>e.startDate<=date&&e.endDate>=date&&
  (!e.work?.payrollReview||e.work.stages.some(s=>s.startDate<=date&&date<=s.endDate)))
}
export function schedulesForMonth(events:CalendarEvent[],month:string){return activeSchedules(events).filter(e=>e.startDate<=month+'-31'&&e.endDate>=month+'-01')}

function isEventPendingOnDate(e:CalendarEvent,date:string){
 if(!e.work)return false
 if(e.work.applicability==='적용 제외'||['완료','취소'].includes(e.work.status))return false
 const active=e.work.stages.filter(s=>s.startDate<=date&&s.endDate>=date)
 if(active.length)return active.some(s=>s.status!=='완료'&&s.status!=='취소')
 return true
}

export function dayTodoSummary(events:CalendarEvent[],date:string,ganttIds?:Set<string>){
 const day=schedulesForDay(events,date)
 const holidays:CalendarEvent[]=[]
 const gantt:CalendarEvent[]=[]
 const urgent:CalendarEvent[]=[]
 const regular:CalendarEvent[]=[]
 let regularPending=0
 let urgentPending=0
 for(const e of day){
  if(!e.work&&['STATUTORY','COMPANY_OFF'].includes(e.eventType)){
   holidays.push(e)
   continue
  }
  if(ganttIds?ganttIds.has(e.id):isGanttWorkflow(e)){
   gantt.push(e)
   continue
  }
  if(isUrgentSchedule(e)){
   urgent.push(e)
   if(isEventPendingOnDate(e,date))urgentPending++
   continue
  }
  regular.push(e)
  if(isEventPendingOnDate(e,date))regularPending++
 }
 return {gantt,regular,regularPending,urgent,urgentPending,holidays}
}

export type PayrollPhaseTone='attendance'|'verify'|'payroll'|'approve'|'payout'|'followup'
export function payrollPhaseGroup(stageTitle:string):{label:string;tone:PayrollPhaseTone}{
 if(/세무사|명세서|최종 지급자료/.test(stageTitle))return {label:'명세·신고',tone:'followup'}
 if(/재검증/.test(stageTitle))return {label:'급여',tone:'payroll'}
 if(/근태|취합/.test(stageTitle))return {label:'근태',tone:'attendance'}
 if(/내부 검증|전달본|자료 전달/.test(stageTitle))return {label:'검증',tone:'verify'}
 if(/계산|크로스체크|수정 요청/.test(stageTitle))return {label:'급여',tone:'payroll'}
 if(/최종 승인|이체파일|자금/.test(stageTitle))return {label:'승인·이체',tone:'approve'}
 if(/지급 확인/.test(stageTitle))return {label:'지급',tone:'payout'}
 return {label:'명세·신고',tone:'followup'}
}
