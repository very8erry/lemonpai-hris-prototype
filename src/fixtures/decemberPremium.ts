import type {AttendanceDailyRecord, AttendanceMonthlySummary, PayrollEntry, PayrollRun} from '../domain/types'
import {calculateAttendanceDay} from '../modules/attendance/timeRules'

export const premiumDemoKey='demo-2026-12-premium-shifts-v1'
const shifts=[
 {date:'2026-12-08',start:'09:00',end:'20:00',rest:'12:00',label:'연장'},
 {date:'2026-12-09',start:'14:00',end:'23:00',rest:'18:00',label:'야간 교대'},
 {date:'2026-12-13',start:'09:00',end:'18:00',rest:'12:00',label:'주휴일 근무'},
]
export const decemberCases:Record<string,number[]>={
 'EMPLOY-00032':[0], 'EMPLOY-00039':[1], 'EMPLOY-00034':[2], 'EMPLOY-00035':[0,1,2],
}

/** Change only unedited training clocks. Contract and calendar classification runs afterwards. */
export function decemberClocks(run:PayrollRun,entry:PayrollEntry,month:AttendanceMonthlySummary|undefined,
 daily:AttendanceDailyRecord[],now:string){
 const indices=decemberCases[entry.employmentId]
 if(!indices||entry.runId!==run.id||!entry.attendanceBasisSnapshot?.contracts?.every(c=>c.kind==='STANDARD')||
    entry.employeeNumberSnapshot!=='E'+entry.employmentId.slice(-5)||
    run.period!=='2026-12'||run.status!=='CALCULATED'||run.attendanceStale||
    entry.updatedAt!==run.calculatedAt||entry.status!=='CALCULATED'||entry.terminationDateSnapshot||
    entry.memo!=='가상 계절수당 · 국세청 간이세액표'||entry.timeLinks?.length||
    entry.calculationInputs?.ordinaryMonthlyHours!==209||!month||month.updatedBy!=='DEMO'||
    month.period!==run.period||month.employmentId!==entry.employmentId||month.manualEdited||month.confirmedAt||month.revision!==entry.attendanceRevision||
    month.overtimeHours||month.nightHours||month.holidayHours||month.issueNote)return
 const rows=daily.filter(r=>r.employmentId===entry.employmentId&&r.workDate.startsWith(run.period))
 if(rows.some(r=>r.source!=='DEMO'||r.updatedBy!=='DEMO'||r.manualEdited||r.confirmedAt||
   r.absence||r.nonWorkKind||!['WORK','OFF'].includes(r.activity??'')))return
 const changed:AttendanceDailyRecord[]=[]
 for(const index of indices){
  const shift=shifts[index], old=rows.find(r=>r.workDate===shift.date)
  if(!old||old.timeOffId||old.startTime!=='09:00'||old.endTime!=='18:00'||old.breakMinutes!==60||
   (index===2?old.activity!=='OFF'||old.offKind!=='WEEKEND':old.activity!=='WORK'||old.workedHours!==8))return
  const clock={...old,startTime:shift.start,endTime:shift.end,breakStart:shift.rest,
   activity:'WORK' as const,offKind:undefined,holiday:index===2,note:'12월 수당 실습 · '+shift.label,
   // The default attendance repair only regenerates generic DEMO rows.
   updatedBy:'DEMO_PREMIUM',editReason:'근무시각 기준 수당 실습',updatedAt:now}
  changed.push({...clock,...calculateAttendanceDay(clock)})
 }
 return changed
}
