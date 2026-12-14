import {recordedBreakHours} from './timeBreakdown'
import {calculateTimeRule,TIME_RULE_VERSION,timeRuleDefinitions} from '../payroll/workTimeRules'
import type {AttendanceSetting,WorkSchedule,EmployeeView,AttendanceDailyRecord,AttendanceMonthlySummary} from '../../domain/types'
import type {CalendarEvent} from '../operations/operations'
import {dayPolicy} from '../operations/operations'
import {resolveContract,contractHours,weekDays,type WorkContract} from './workContract'
export interface PremiumTimeBasis {regularAdditionalHours?:number;date:string;ordinaryMonthlyHours:number;contractKind:WorkContract['kind'];overtimeHours:number;nightHours:number;holidayHours:number;holidayOvertimeHours:number}
export interface AttendanceBasis {premiumReview?:string[];plannedBreakHours?:number;recordedBreakHours?:number;breakSourceState?:'COMPLETE'|'PARTIAL'|'MISSING'|'INCONSISTENT';actualHoursKnown?:boolean;paidLeaveHoursKnown?:boolean;weeklyHours?:number;timeRuleVersion?:string;timeFormulas?:Record<string,string>;premiumTimes?:PremiumTimeBasis[];contracts:WorkContract[];contractIds:string[];plannedDays:number;plannedHours:number;ordinaryMonthlyHours:number;actualHours:number;paidWeeklyRestHours:number;paidHolidayHours:number;paidLeaveHours:number;paidOtherHours:number;unpaidShortfallHours:number;missingDates:string[];weeklyRest:{date:string;hours:number;status:'ELIGIBLE'|'NOT_ELIGIBLE'|'REVIEW'}[];warnings:string[]}
export function monthDates(period:string){if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(period))throw new Error('귀속월을 확인하세요.');return Array.from({length:new Date(Date.UTC(Number(period.slice(0,4)),Number(period.slice(5)),0)).getUTCDate()},(_,i)=>`${period}-${String(i+1).padStart(2,'0')}`)}
export function attendanceBasis(period:string,employee:Pick<EmployeeView,'employmentId'|'organizationId'|'hireDate'|'terminationDate'>,setting:AttendanceSetting|undefined,schedule:WorkSchedule|undefined,records:AttendanceDailyRecord[],events:CalendarEvent[]):AttendanceBasis{
 let contractDays=0,excludedDays=0,standardHours=0,reducedHours=0
 const inEmployment=(d:string)=>d>=employee.hireDate&&(!employee.terminationDate||d<=employee.terminationDate),rows=new Map(records.filter(r=>r.employmentId===employee.employmentId).map(r=>[r.workDate,r])),warnings:string[]=[]
 let breakMismatch=false,recordCount=0
 const out:AttendanceBasis={premiumReview:[],plannedBreakHours:0,recordedBreakHours:0,premiumTimes:[],contracts:[],contractIds:[],plannedDays:0,plannedHours:0,ordinaryMonthlyHours:0,actualHours:0,paidWeeklyRestHours:0,paidHolidayHours:0,paidLeaveHours:0,paidOtherHours:0,unpaidShortfallHours:0,missingDates:[],weeklyRest:[],warnings}
 const daily=(date:string)=>{const c=resolveContract(setting,schedule,date);return {c,h:c?contractHours(c).dailyHours:0,p:dayPolicy(date,events,employee),day:weekDays[new Date(date+'T00:00:00Z').getUTCDay()]}}
 for(const date of monthDates(period).filter(inEmployment)){
  const {c,h,p,day}=daily(date),r=rows.get(date);if(!c){warnings.push('계약 근무일정 미연결');continue}
  if(!out.contractIds.includes(c.id)){out.contractIds.push(c.id);out.contracts.push(structuredClone(c))};out.ordinaryMonthlyHours=calculateTimeRule('ordinaryMonthlyHours',{계약월환산시간:c.ordinaryMonthlyHours});out.weeklyHours=calculateTimeRule('weeklyHours',{일소정근로시간:h,주근무일수:c.workDays.length})
  if(r&&(r.overtimeHours||r.nightHours||r.holidayHours||r.holidayOvertimeHours||r.regularAdditionalHours))out.premiumTimes!.push({regularAdditionalHours:r.regularAdditionalHours,date,ordinaryMonthlyHours:c.ordinaryMonthlyHours,contractKind:c.kind,overtimeHours:r.overtimeHours,nightHours:r.nightHours,holidayHours:r.holidayHours,holidayOvertimeHours:r.holidayOvertimeHours})
  if(r?.premiumReview?.length)out.premiumReview!.push(...r.premiumReview.map(x=>date+': '+x))
  const workday=c.workDays.includes(day),contractHoliday=r?.dayKind==='CONTRACTUAL',planned=workday&&!p.statutory&&!p.companyOff&&!contractHoliday
  if(workday){contractDays++;if(p.statutory||p.companyOff||contractHoliday)excludedDays++}
  if(planned){out.plannedBreakHours!+=c.breakMinutes/60;if(c.kind==='STANDARD')standardHours+=h;else reducedHours+=h}
  if(r){recordCount++;const rest=recordedBreakHours(r);if(rest===null)breakMismatch=true;else out.recordedBreakHours!+=rest}
  const isPaid=r&&r.payTreatment!=='UNPAID'&&r.payTreatment!=='BENEFIT',paidOther=isPaid?r.paidCreditHours??0:0
  const paidActivity=!!r?.timeOffId||r&&['ANNUAL_LEAVE','SICK','MATERNITY','PRENATAL','FAMILY_CARE','PARENTAL','SPOUSE_BIRTH','FERTILITY','TRAINING'].includes(r.activity??'')
  // A pregnancy reduction's paid 2 hours are not leave. Limit paid activity credit to contracted absence.
  const paidLeave=isPaid?Math.max(r.leaveHours??0,paidActivity?Math.min(paidOther,Math.max(0,h-Math.max(0,r.workedHours-r.overtimeHours-r.holidayHours))):0):0
  out.actualHours+=r?.workedHours??0;out.paidLeaveHours+=paidLeave;out.paidOtherHours+=Math.max(0,paidOther-paidLeave)
  if(planned){out.plannedDays++;out.plannedHours+=h;if(!r)out.missingDates.push(date);else out.unpaidShortfallHours+=Math.max(0,h-Math.min(h,Math.max(0,r.workedHours-r.overtimeHours-r.holidayHours)+Math.max(paidLeave,paidOther)))}
  if(workday&&(p.statutory||p.companyOff||contractHoliday))out.paidHolidayHours+=h
  if(day===c.weeklyRestDay){
   const week=Array.from({length:7},(_,i)=>{const d=new Date(date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-6+i);return d.toISOString().slice(0,10)}),scheduled=week.filter(d=>{const v=daily(d);return !!v.c&&v.c.workDays.includes(v.day)&&!v.p.statutory&&!v.p.companyOff&&rows.get(d)?.dayKind!=='CONTRACTUAL'})
   const allRecords=scheduled.every(d=>inEmployment(d)&&rows.has(d)),absence=scheduled.some(d=>(rows.get(d)?.absence||rows.get(d)?.payTreatment==='UNPAID'&&rows.get(d)?.workedHours===0)),benefit=scheduled.some(d=>rows.get(d)?.payTreatment==='BENEFIT')
   const status=contractHours(c).weeklyHours<15||absence?'NOT_ELIGIBLE':!allRecords||!scheduled.length||benefit?'REVIEW':'ELIGIBLE',hours=status==='ELIGIBLE'?c.weeklyPaidRestHours:0
   out.weeklyRest.push({date,hours,status});out.paidWeeklyRestHours+=hours
  }
 }
 out.breakSourceState=breakMismatch?'INCONSISTENT':!recordCount?'MISSING':out.missingDates.length?'PARTIAL':'COMPLETE'
 if(breakMismatch)warnings.push('휴게 집계: 출퇴근 시각과 저장 실근로시간이 다른 날짜는 대조 필요')
 if(out.contractIds.length>1)warnings.push('월 중 계약 변경: 날짜별 소정시간·기본 수당 단가 적용, 표시 환산시간은 마지막 유효 계약 기준')
 if(out.weeklyRest.some(w=>w.status==='REVIEW'))warnings.push('주휴: 경계 주·미입력·지원금 구간 확인 필요')
 out.plannedDays=calculateTimeRule('plannedDays',{재직중계약근무일수:contractDays,유급공휴일및회사휴무일수:excludedDays});out.plannedHours=calculateTimeRule('plannedHours',{통상계약예정시간:standardHours,단축계약예정시간:reducedHours});out.actualHours=calculateTimeRule('actualHours',{실근로시간합계:out.actualHours});out.paidLeaveHours=calculateTimeRule('paidLeaveHours',{유급휴가시간합계:out.paidLeaveHours});out.timeRuleVersion=TIME_RULE_VERSION;out.timeFormulas=Object.fromEntries(timeRuleDefinitions.map(r=>[r.key,r.formula]));out.warnings=[...new Set(warnings)];return out
}
export function summaryWithBasis(old:AttendanceMonthlySummary,records:AttendanceDailyRecord[],basis:AttendanceBasis):AttendanceMonthlySummary{
 const rows=records.filter(r=>r.employmentId===old.employmentId&&r.workDate.startsWith(old.period)),sum=(k:'workedHours'|'overtimeHours'|'nightHours'|'holidayHours'|'leaveHours'|'paidCreditHours')=>rows.reduce((s,r)=>s+(r[k]??0),0)
 return {...old,basis,scheduledHours:basis.plannedHours,workedHours:sum('workedHours'),overtimeHours:sum('overtimeHours'),nightHours:sum('nightHours'),holidayHours:sum('holidayHours'),leaveDays:rows.reduce((s,r)=>s+(r.leaveHours??0)/Math.max(1,r.scheduledHours??8),0),paidCreditHours:basis.paidLeaveHours+basis.paidOtherHours,unpaidHours:basis.unpaidShortfallHours,absenceHours:rows.filter(r=>r.absence).reduce((s,r)=>s+(r.scheduledHours??8),0),sickPaidHours:rows.filter(r=>r.activity==='SICK'&&r.payTreatment==='PAID').reduce((s,r)=>s+(r.paidCreditHours??0),0),sickUnpaidHours:rows.filter(r=>r.activity==='SICK'&&r.payTreatment==='UNPAID').reduce((s,r)=>s+(r.scheduledHours??8),0),revision:(old.revision??0)+1}
}
