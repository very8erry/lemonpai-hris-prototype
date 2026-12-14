import type {AttendanceSetting,AttendanceMonthlySummary,AttendanceDailyRecord,WorkSchedule,Company,PayrollRun,PayrollResult,AuditLog,EmployeeView} from '../../domain/types'
import type {CalendarEvent,PolicyDocument} from '../../modules/operations/operations'
import {validateContract,type WorkContract} from '../../modules/attendance/workContract'
import {derivePremiumTime,weekOf} from '../../modules/attendance/premiumTime'
import {attendanceBasis,summaryWithBasis} from '../../modules/attendance/attendanceBasis'
import {STORES} from './config'
import {requestToPromise,transactionDone} from './idbUtils'
export async function saveWorkContract(db:IDBDatabase,employee:EmployeeView,contract:WorkContract,expectedRevision:number){
 validateContract(contract)
 const tx=db.transaction([STORES.attendanceSettings,STORES.workSchedules,STORES.attendanceMonthlySummaries,STORES.attendanceDailyRecords,STORES.calendarEvents,STORES.policyDocuments,STORES.company,STORES.payrollRuns,STORES.payrollResults,STORES.auditLogs],'readwrite'),done=transactionDone(tx)
 try{
  const all=<T>(s:string)=>requestToPromise<T[]>(tx.objectStore(s).getAll()),setting=(await all<AttendanceSetting>(STORES.attendanceSettings)).find(s=>s.employmentId===employee.employmentId)
  if(!setting||(setting.contractRevision??0)!==expectedRevision)throw new Error('근태설정이 변경되었거나 없습니다. 새로 조회하세요.')
  const runs=(await all<PayrollRun>(STORES.payrollRuns)).filter(r=>r.period>=contract.from.slice(0,7)&&r.period<=contract.to.slice(0,7)),company=(await all<Company>(STORES.company))[0]
  if(runs.some(r=>['CONFIRMED','CLOSED','PAID'].includes(r.status))||Object.keys(company.attendanceClosed??{}).some(p=>p>=contract.from.slice(0,7)&&p<=contract.to.slice(0,7)))throw new Error('확정·마감·지급된 기간의 계약은 정정 절차를 먼저 진행하세요.')
  const overlaps=(date:string)=>date>=contract.from&&date<=contract.to
  if(company.timeOffice?.grants.some(g=>g.employee===employee.employmentId&&(g.uses.some(u=>overlaps(u.date))||g.conversion&&overlaps(g.date)||g.close&&overlaps(g.expiry))))throw Error('연결된 사용·전환·정산 내역이 있습니다. 원장 정정 후 계약을 반영하세요.')
  const histories=setting.contracts??[]
  if(histories.some(c=>c.from>=contract.from&&c.from<=contract.to||c.id===contract.id))throw new Error('동일·후속 계약과 적용기간이 겹칩니다. 기존 이력을 보존하세요.')
  const until=new Date(contract.from+'T00:00:00Z');until.setUTCDate(until.getUTCDate()-1)
  const resume=new Date(contract.to+'T00:00:00Z');resume.setUTCDate(resume.getUTCDate()+1)
  const next={...setting,contractRevision:expectedRevision+1,contracts:[...histories.flatMap(c=>c.from<contract.from&&c.to>=contract.from?[{...c,to:until.toISOString().slice(0,10)},...(c.to>contract.to?[{...c,id:c.id+'-RESUME-'+resume.toISOString().slice(0,10),from:resume.toISOString().slice(0,10)}]:[])]:[c]),{...contract,recordedAt:new Date().toISOString()}]}
  const allMonths=(await all<AttendanceMonthlySummary>(STORES.attendanceMonthlySummaries)).filter(m=>m.employmentId===employee.employmentId)
  const schedule=(await all<WorkSchedule>(STORES.workSchedules)).find(s=>s.id===setting.workScheduleId),daily=(await all<AttendanceDailyRecord>(STORES.attendanceDailyRecords)).filter(r=>r.employmentId===employee.employmentId),events=await all<CalendarEvent>(STORES.calendarEvents),documents=await all<PolicyDocument>(STORES.policyDocuments)
  const start=weekOf(contract.from,contract.weekStartDay??'MON')[0],end=weekOf(contract.to,contract.weekStartDay??'MON')[6]
  const derived=derivePremiumTime(daily,employee,next,schedule,events,documents)
  const changed=derived.filter(r=>r.workDate>=start&&r.workDate<=end&&JSON.stringify(r)!==JSON.stringify(daily.find(d=>d.id===r.id)))
  const periods=new Set([...allMonths.filter(m=>m.period>=contract.from.slice(0,7)&&m.period<=contract.to.slice(0,7)).map(m=>m.period),...changed.map(r=>r.workDate.slice(0,7))])
  const monthly=allMonths.filter(m=>periods.has(m.period)),affectedRuns=(await all<PayrollRun>(STORES.payrollRuns)).filter(r=>periods.has(r.period)||runs.some(x=>x.id===r.id))
  if(monthly.some(m=>m.confirmedAt)||[...periods].some(p=>company.attendanceClosed?.[p])||affectedRuns.some(r=>['CONFIRMED','CLOSED','PAID'].includes(r.status)))throw new Error('경계 주의 확정·마감 근태에 영향을 줍니다. 정정 절차를 먼저 진행하세요.')
  const reconciled=daily.map(r=>changed.find(d=>d.id===r.id)??r)
  tx.objectStore(STORES.attendanceSettings).put(next)
  changed.forEach(r=>tx.objectStore(STORES.attendanceDailyRecords).put(r))
  monthly.forEach(m=>tx.objectStore(STORES.attendanceMonthlySummaries).put(summaryWithBasis(m,reconciled,attendanceBasis(m.period,employee,next,schedule,reconciled,events))))
  const ids=new Set(affectedRuns.map(r=>r.id));affectedRuns.forEach(r=>tx.objectStore(STORES.payrollRuns).put({...r,status:'DRAFT',attendanceStale:true,calculatedAt:null,validatedAt:null}));(await all<PayrollResult>(STORES.payrollResults)).filter(r=>ids.has(r.runId)).forEach(r=>tx.objectStore(STORES.payrollResults).delete(r.id))
  tx.objectStore(STORES.auditLogs).put({id:'AUD-'+crypto.randomUUID(),occurredAt:new Date().toISOString(),actor:'HR_ADMIN',action:'UPDATE_WORK_CONTRACT',entityType:'ATTENDANCE_SETTING',entityId:setting.id,detail:JSON.stringify({before:setting,after:next})} satisfies AuditLog)
  await done
 }catch(e){try{tx.abort()}catch{}await done.catch(()=>{});throw e}
}
