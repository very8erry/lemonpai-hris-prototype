import assert from 'node:assert/strict'
import {calendarProration} from '../src/infrastructure/db/indexedDb'
import {nextCalendarDay} from '../src/modules/payroll/filingWorksheet'
import {attendanceBasis} from '../src/modules/attendance/attendanceBasis'
import {retirementByPlan} from '../src/modules/payroll/retirementCalculation'
import {resignationKey} from '../src/modules/payroll/resignation'

for(const [last,next,days] of [
  ['2026-09-30','2026-10-01',273],['2026-12-31','2027-01-01',365],
  ['2024-02-29','2024-03-01',60],['2026-09-15','2026-09-16',258],
] as const){
  const employee={employmentId:'A',organizationId:'B',hireDate:last.slice(0,4)+'-01-01',terminationDate:last}
  assert.equal(nextCalendarDay(last),next)
  const records=[last,next].map(workDate=>({employmentId:'A',workDate,workedHours:8}))
  const hours=(period:string)=>attendanceBasis(period,employee,undefined,{id:'S',workDays:['MON','TUE','WED','THU','FRI'],startTime:'09:00',endTime:'18:00',breakMinutes:60} as any,records as any,[]).actualHours
  assert.equal(hours(last.slice(0,7)),8)
  assert.equal(calendarProration(employee.hireDate,last,last.slice(0,7)),last.endsWith('-15')?0.5:1)
  if(last.slice(0,7)!==next.slice(0,7)){
    assert.equal(hours(next.slice(0,7)),0)
    assert.equal(calendarProration(employee.hireDate,last,next.slice(0,7)),0)
  }
  const settlement=retirementByPlan(employee.hireDate,last,[],[],[])
  assert.equal(settlement.serviceDays,days)
  assert.equal(settlement.calculationWindowEnd,next)
  assert.equal(resignationKey(employee),'resignation/A/'+last)
}
console.log('PASS resignation date vs last work, attendance, payroll, settlement and attachment key')
