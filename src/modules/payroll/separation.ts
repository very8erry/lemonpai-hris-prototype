import type {AttendanceDailyRecord, EmployeeView, PayrollRun} from '../../domain/types'
import {attendanceBasis,monthDates} from '../attendance/attendanceBasis'
import {resolveContract,contractHours,weekDays} from '../attendance/workContract'
import {dayPolicy} from '../operations/operations'
import type {PayrollService} from './payrollService'
import {blankFilingRow,nextCalendarDay} from './filingWorksheet'
import {precedingThreeMonths} from './retirementCalculation'
import {seoulDate} from './companyInfo'

export type Row=ReturnType<typeof blankFilingRow>
type Period={start:string,end:string,days:number}
export type Detail={
  insured:(Period & {missing:number})[]
  wages:(Period & {base:number|null,other:number|null})[]
  address:string,mobile:string,office:string,issuer:string,date:string,
  notes:string[],sources:string[],shortDays:string,dailyBasis:string,extension:string
}
const dayCount=(a:string,b:string)=>1+(Date.parse(b)-Date.parse(a))/86400000
const later=(a:string,b:string)=>a>b?a:b
const earlier=(a:string,b:string)=>a<b?a:b
function periods(first:string,last:string){
  const list:Period[]=[]
  while(last>=first){
    const start=later(first,last.slice(0,7)+'-01')
    list.push({start,end:last,days:dayCount(start,last)})
    last=new Date(Date.parse(start)-86400000).toISOString().slice(0,10)
  }
  return list
}

export function paidDay(r:AttendanceDailyRecord|undefined,rest:number|undefined,holiday:boolean){
  if(!r)return null
  if(r.workedHours>0)return true
  if(r.absence||r.payTreatment==='UNPAID'||r.payTreatment==='BENEFIT')return false
  if(r.dayKind==='UNPAID_OFF')return false
  if(r.payTreatment==='PAID'&&(r.leaveHours||r.paidCreditHours)&&r.offKind!=='WEEKEND')return true
  if(rest!==undefined)return rest<0?null:rest>0
  if(r.offKind==='WEEKEND'&&!holiday)return false
  if(holiday||r.dayKind==='CONTRACTUAL'||r.payTreatment==='PAID'||r.paidCreditHours)return true
  return null
}

export function countInsured(first:string,last:string,paid:(date:string)=>boolean|null){
  const result:Detail['insured']=[]
  let total=0
  for(const p of periods(first,last)){
    const row={...p,days:0,missing:0}
    for(const date of monthDates(p.end.slice(0,7)).reverse()){
      if(date>p.end||date<p.start)continue
      const ok=paid(date)
      if(ok===null)row.missing++
      if(ok){row.days++;total++}
      if(total===180){row.start=date;break}
    }
    result.push(row)
    if(total===180)break
  }
  return result
}

export function summarize(r:Row,d:Detail):Row{
  const sum=(k:'base'|'other')=>d.wages.some(w=>w[k]==null)?null:d.wages.reduce((n,w)=>n+Number(w[k]),0)
  return {...r,_calc:JSON.stringify(d),insuredDays:d.insured.some(p=>p.missing)?null:d.insured.reduce((n,w)=>n+w.days,0),
    wageStart:d.wages.at(-1)?.start??'',wageEnd:d.wages[0]?.end??'',wageDays:d.wages.reduce((n,w)=>n+w.days,0),
    basePay:sum('base'),otherPay:sum('other')}
}
export function average(r:Row){
  const items=[r.basePay,r.otherPay,r.bonusQuarter,r.annualQuarter]
  if(!Number(r.wageDays)||items.some(v=>v==null||v===''||!Number.isFinite(Number(v))))return null
  return Math.round(items.map(Number).reduce((a,b)=>a+b,0)*100/Number(r.wageDays))/100
}

export async function buildSeparations(service:PayrollService,employees:EmployeeView[],runs:PayrollRun[]){
  if(!employees.length)return []
  const [{info,settings,schedules},ops,daily,settlements,profiles]=await Promise.all([
    service.policyContext(),service.operations(),service.dailyAttendance(),service.retirementSettlements(),service.socialInsuranceProfiles()])
  const priorYear=(date:string)=>String(+date.slice(0,4)-1)+date.slice(4)
  const starts=employees.map(e=>{
    const st=settlements.find(s=>s.employmentId===e.employmentId&&s.terminationDate===e.terminationDate)
    return (st?.annualBonus==null||st.annualLeaveAllowance==null?priorYear(e.terminationDate!):precedingThreeMonths(e.terminationDate!).start).slice(0,7)
  })
  const relevant=runs.filter(run=>employees.some((e,i)=>run.period>=starts[i]&&run.period<=e.terminationDate!.slice(0,7)))
  const pay=await Promise.all(relevant.map(async run=>{
    const [entries,results]=await Promise.all([service.entries(run.id),service.results(run.id)])
    return {run,entries,results}
  }))
  return employees.map(e=>{
    const id=e.employmentId,last=e.terminationDate!,window=precedingThreeMonths(last)
    const notes=new Set<string>(),sources:string[]=[]
    const profile=profiles.find(p=>p.employmentId===id&&p.effectiveStartDate<=last&&(!p.effectiveEndDate||p.effectiveEndDate>=last))
    const history=profile?.qualificationHistory?.employmentInsurance
    const q=history?.find(v=>v.from<=last&&(!v.to||v.to>=last))??profile?.qualifications?.employmentInsurance
    const acquisitionDate=q?.acquiredOn||e.hireDate
    if(!q?.acquiredOn)notes.add('취득일은 입사일 기준 · 고용보험 자격 이력 대조')
    if(history?.length||!profile?.employmentInsuranceEligible||q&&q.status!=='ELIGIBLE')notes.add('고용보험 적용 기간 및 자격 변동 확인')
    const setting=settings.find(s=>s.employmentId===id),schedule=schedules.find(s=>s.id===setting?.workScheduleId)
    const contract=resolveContract(setting,schedule,last),hours=contract&&contractHours(contract)
    const short=contract&&hours&&hours.weeklyHours<15&&contract.workDays.length<=2
    if(!contract)notes.add('근로계약의 소정근로시간 확인')
    if(short)notes.add('초단시간 근로일수 및 기준기간 확인')
    const limit=new Date(nextCalendarDay(last))
    const day=limit.getUTCDate()
    limit.setUTCDate(1);limit.setUTCMonth(limit.getUTCMonth()-(short?24:18))
    limit.setUTCDate(Math.min(day,monthDates(limit.toISOString().slice(0,7)).length))
    const records=daily.filter(v=>v.employmentId===id)
    const byDate=new Map(records.map(v=>[v.workDate,v]))
    const rest=new Map<string,number>(),seen=new Set<string>()
    const insured=countInsured(later(later(e.hireDate,acquisitionDate),limit.toISOString().slice(0,10)),last,date=>{
      const period=date.slice(0,7)
      if(!byDate.has(date))return null
      const qualification=history?.find(v=>v.from<=date&&(!v.to||v.to>=date))??q
      if(qualification?.status==='EXCLUDED'||qualification?.lostOn&&date>=qualification.lostOn)return false
      if(!qualification||qualification.status==='UNKNOWN'||date<qualification.from||qualification.to&&date>qualification.to)notes.add('근태와 고용보험 적용 기간 대조')
      if(!seen.has(period)){
        seen.add(period)
        for(const w of attendanceBasis(period,e,setting,schedule,records,ops.calendarEvents).weeklyRest)
          rest.set(w.date,w.status==='REVIEW'?-1:w.hours)
      }
      const policy=dayPolicy(date,ops.calendarEvents,e)
      const scheduled=resolveContract(setting,schedule,date)?.workDays.includes(weekDays[new Date(date).getUTCDay()])
      return paidDay(byDate.get(date),rest.get(date),!!scheduled&&(policy.statutory||policy.companyOff))
    })
    const settlement=settlements.find(s=>s.employmentId===id&&s.terminationDate===last)
    const excluded=!!(settlement?.excludedDays||settlement?.excludedWages)
    if(excluded)notes.add('평균임금 제외기간이 있어 해당 월의 일수와 임금을 별도 확인')
    const wages=periods(later(e.hireDate,window.start),last).map(p=>{
      const period=p.start.slice(0,7)
      const matches=pay.filter(x=>x.run.period===period).flatMap(({run,entries,results})=>
        results.filter(v=>v.runId===run.id&&v.employmentId===id).map(result=>({run,result,entry:entries.find(v=>v.runId===run.id&&v.employmentId===id)})))
      const m=matches[0]
      if(matches.length!==1||!m.entry||excluded||m.result.errors?.length){
        if(!excluded)notes.add(period+(matches.length!==1?' 급여 결과 '+matches.length+'건':!m.entry?' 급여 입력 누락':' 급여 계산 오류')+' · 원장 대조')
        return {...p,base:null,other:null}
      }
      sources.push(m.run.id)
      if(!['CONFIRMED','CLOSED','PAID'].includes(m.run.status))notes.add(period+' 미확정 급여')
      const active=dayCount(later(period+'-01',e.hireDate),earlier(last,monthDates(period).at(-1)!))
      if(active!==p.days)notes.add(period+' 월 급여를 재직 달력일로 일할 계산 · 변동수당 귀속 확인')
      const other=m.result.grossPay-m.result.basePay-(m.entry.bonus??0)-(m.result.appliedItemAmounts?.P134??0)
      return {...p,base:Math.round(m.result.basePay*p.days/active),other:Math.round(other*p.days/active)}
    })
    // With no annual settlement, use a complete, non-duplicated history of paid runs.
    const months=Math.min(12,periods(e.hireDate,last).length)
    let annualBonus=settlement?.annualBonus,annualLeave=settlement?.annualLeaveAllowance
    if(annualBonus==null||annualLeave==null){
      const paid=pay.filter(x=>x.run.status==='PAID'&&x.run.payDate>priorYear(last)&&x.run.payDate<=last)
        .map(x=>({run:x.run,entries:x.entries.filter(v=>v.employmentId===id&&v.runId===x.run.id),
          results:x.results.filter(v=>v.employmentId===id&&v.runId===x.run.id)}))
        .filter(x=>x.results.length||x.entries.length)
      if(paid.length===months&&new Set(paid.map(x=>x.run.period)).size===months&&paid.every(x=>x.entries.length===1&&x.results.length===1&&!x.results[0].errors?.length)){
        annualBonus??=paid.reduce((s,x)=>s+(x.entries[0].bonus??0),0)
        annualLeave??=paid.reduce((s,x)=>s+(x.results[0].timeLinks??[]).filter(l=>l.code==='P134'&&!l.retiring).reduce((a,l)=>a+l.amount,0),0)
        sources.push(...paid.map(x=>x.run.id))
        notes.add('지급일 기준 급여 이력 사용 · 별도 상여 및 연차 정산 확인')
      }
    }
    if(months<12)notes.add('단기 근속 · 상여 배분 개월 수 확인')
    if(settlement?.status!=='CONFIRMED')notes.add('퇴직정산의 연간 상여·연차수당 대조')
    const d:Detail={insured,wages,address:e.address??'',mobile:e.mobile??'',office:info.address,issuer:info.name,date:seoulDate(),
      notes:[...notes],sources,shortDays:'',dailyBasis:'',extension:''}
    return summarize({...blankFilingRow(),employeeId:id,employeeNumber:e.employeeNumber,name:e.name,residentNumber:e.syntheticIdentifier??'',
      hireDate:e.hireDate,acquisitionDate,terminationDate:last,lossDate:nextCalendarDay(last),occupationCode:e.occupationCode??info.occupationCode??'',
      reasonCode:e.departureReasonCode||profile?.departureReasonCode||'',reason:e.departureReason||profile?.departureReason||'',
      companyName:info.name,managementNumber:info.managementNumber,companyTelephone:info.telephone,
      weeklyHours:hours?.weeklyHours??null,dailyHours:hours?.dailyHours??null,dailyOrdinary:settlement?.ordinaryDailyWage||null,
      bonusQuarter:annualBonus==null?null:Math.round(annualBonus*3/months),
      annualQuarter:annualLeave==null?null:Math.round(annualLeave*3/12)},d)
  })
}
