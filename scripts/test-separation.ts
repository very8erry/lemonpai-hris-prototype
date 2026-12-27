import assert from 'node:assert/strict'
import {average,countInsured,paidDay,summarize,type Detail} from '../src/modules/payroll/separation'
import {blankFilingRow} from '../src/modules/payroll/filingWorksheet'
import type {AttendanceDailyRecord} from '../src/domain/types'
const checkDay=(record:Partial<AttendanceDailyRecord>,rest?:number)=>paidDay(record as AttendanceDailyRecord,rest,false)
assert.equal(checkDay({workedHours:2,payTreatment:'UNPAID'}),true)
assert.equal(checkDay({absence:true}),false)
assert.equal(checkDay({payTreatment:'PAID',leaveHours:8}),true)
assert.equal(checkDay({payTreatment:'PAID',offKind:'WEEKEND'}),false)
assert.equal(checkDay({offKind:'WEEKEND'},8),true)
assert.equal(checkDay({offKind:'WEEKEND'},-1),null)
assert.equal(paidDay(undefined,undefined,false),null)
const insured=countInsured('2026-01-01','2026-09-20',date=>new Date(date).getUTCDay()!==6)
assert.deepEqual(insured.map(x=>x.days),[17,26,27,26,26,26,27,5])
assert.equal(insured.at(-1)?.start,'2026-02-23')
assert.equal(countInsured('2024-02-28','2024-03-01',()=>true)[1].days,2)
const d={insured,wages:[{start:'2026-06-21',end:'2026-09-20',days:92,base:18000000,other:470000}]} as Detail
const row=summarize({...blankFilingRow(),bonusQuarter:900000,annualQuarter:0},d)
assert.equal(row.insuredDays,180)
assert.equal(average(row),210543.48)
assert.equal(average({...row,basePay:null}),null)
assert.equal(summarize(row,{...d,insured:countInsured('2025-03-01','2025-03-20',()=>null)}).insuredDays,null)
console.log('PASS separation paid days, leap year, partial oldest month, 180-day cutoff, missing records and wage average')

import {recommend} from '../src/modules/payroll/departure'
assert.equal(recommend('개인 사정으로 인한 자진 퇴사'),'11')
assert.equal(recommend('계약기간 만료'),'32')
assert.equal(recommend('권고사직'),'')
assert.equal(recommend('정년 또는 계약기간 만료'),'')
assert.equal(recommend('개인 사정 아님'),'')
console.log('PASS departure suggestion and ambiguous reason safeguards')
