import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import {IndexedDbHrRepository} from '../src/infrastructure/db/indexedDb'
import {PayrollService} from '../src/modules/payroll/payrollService'
import {calculatePayrollEntry} from '../src/modules/payroll/payrollRules'
import {wageStatementHtml} from '../src/modules/payroll/wageStatementHtml'
import {payrollDetail} from '../src/modules/payroll/payrollColumns'
const repo=new IndexedDbHrRepository();await repo.initialize();const svc=new PayrollService(repo)
const run=await svc.createRun({period:'2026-09',payDate:'2026-09-25',note:'delivery regression'}),items=await svc.itemMasters()
const entry={...(await svc.entries(run.id))[0],calculationInputs:null,overtimePay:0,itemAmounts:{},taxableAllowance:0,nonTaxableAllowance:0,bonus:0,retroPay:0,otherEarnings:0,unpaidDeduction:0}
const result=calculatePayrollEntry(entry,run.period,items),row={run:{...run,status:'PAID' as const,itemSnapshot:items},entry,result}
const html=wageStatementHtml(row,'테스트 회사')
assert(!html.includes('기재항목 대조'),'employee statement must not contain the internal audit checklist')
assert(!html.includes('원천 확인 필요'),'employee statement must not contain unknown-source diagnostic rows')
assert(!html.includes('월 통상임금 기준시간 구성'),'internal 209 derivation is not an employee statement section')
assert(!Object.keys(payrollDetail(row)).some(k=>k.startsWith('명세서 필수 확인')))
console.log('PASS employee statement and admin detail separate internal checks')
import {statementPresentation,payrollConclusion} from '../src/modules/payroll/statementPresentation'
import {renderToStaticMarkup} from 'react-dom/server'
import React,{createElement} from 'react'
Object.assign(globalThis,{React})
import {WageStatementActions} from '../src/modules/payroll/WageStatementActions'
import {YearEndDocumentReview} from '../src/modules/payroll/YearEndDocumentReview'
import {PayrollTimeSummary} from '../src/modules/payroll/PayrollTimeSummary'
const legacy={...row,result:{...result,appliedItemAmounts:undefined,calculationEvidence:undefined}}
const batchTime=new Date(Date.parse(result.calculatedAt)+1000).toISOString()
assert.deepEqual(statementPresentation({...legacy,run:{...legacy.run,calculatedAt:batchTime},entry:{...entry,updatedAt:batchTime}}).issues,[])
assert.throws(()=>wageStatementHtml({...legacy,entry:{...entry,employmentId:'another'}},'회사'),/일치/)
const sampleEntry={...entry,employeeNumberSnapshot:'E00020',monthlyBasePay:3083333,prorationRate:1,taxableAllowance:122000,bonus:616667,memo:'가상 계절수당 · 국세청 간이세액표',attendanceBasisSnapshot:undefined,attendanceRevision:1}
const sample={...row,run:{...row.run,note:'가상 월별 실습 급여'},entry:sampleEntry,result:calculatePayrollEntry(sampleEntry,run.period,items)}
const month={period:run.period,employmentId:entry.employmentId,confirmedAt:batchTime,revision:1,workedHours:160} as import('../src/domain/types').AttendanceMonthlySummary
const copy=wageStatementHtml(sample,'회사',month)
for(const value of ['160시간','항목별 계산 방법','50,000원 + 개인별 가산액 72,000원','20% = 616,667원','3,822,000'])assert(copy.includes(value),value)
for(const mismatch of [{revision:2},{employmentId:'different'},{period:'2026-08'},{confirmedAt:undefined}]){
 assert(!wageStatementHtml(sample,'회사',{...month,...mismatch}).includes('160시간'))
}
assert(!wageStatementHtml({...sample,run:row.run},'회사').includes('개인별 가산액'))
const saved=JSON.stringify(legacy),p=statementPresentation(legacy)
assert.equal(p.legacy,true);assert.deepEqual(p.issues,[]);assert.equal(p.payments[0].amount,result.basePay)
assert(wageStatementHtml(legacy,'회사').includes(result.basePay.toLocaleString('ko-KR')))
assert(!wageStatementHtml(legacy,'회사').includes('원천'))
assert(payrollConclusion(legacy).includes('지급 완료'));assert(payrollConclusion(legacy).includes('발급 가능'))
assert(statementPresentation({...legacy,entry:{...entry,taxableAllowance:100}}).issues.includes('지급항목별 과거 산출내역 미보관'))
assert(statementPresentation({...legacy,entry:{...entry,updatedAt:'9999-12-31'}}).issues.length)
assert(statementPresentation({...legacy,result:{...legacy.result,grossPay:result.grossPay+1}}).issues.length)
assert(statementPresentation({...row,result:{...result,netPay:result.netPay-1}}).issues.includes('지급·공제 산술 불일치'))
assert(statementPresentation({...row,entry:{...entry,employeeNumberSnapshot:''}}).issues.includes('직원 식별정보 누락'))
assert(statementPresentation({...row,run:{...row.run,payDate:'2026-02-30'}}).issues.includes('지급일 오류'))
const missingTimes={...entry,overtimePay:60000},legacyOvertime={...row,entry:missingTimes,result:{...calculatePayrollEntry(missingTimes,run.period,items),appliedItemAmounts:undefined,calculationEvidence:undefined}}
assert(statementPresentation(legacyOvertime).issues.some(s=>s.includes('연장수당 계산방법·시간 미보관')))
assert(payrollConclusion(legacyOvertime).includes('발급 보류'))
const actions=renderToStaticMarkup(createElement(WageStatementActions,{row:legacyOvertime,service:svc}))
assert(!actions.includes('명세서 필수'));assert(!actions.includes('항목 검토 필요'))
const escaped=wageStatementHtml({...row,entry:{...entry,employeeNameSnapshot:'<script>alert(1)</script>'}},'<img src=x onerror=alert(2)>');assert(!escaped.includes('<script'));assert(!escaped.includes('<img'));assert(escaped.includes('&lt;script'))
assert.equal(JSON.stringify(legacy),saved,'read-only recovery must not change paid input/result')
assert(!renderToStaticMarkup(createElement(PayrollTimeSummary,{row:legacy,service:svc})).includes('—시간'))
const employees=await repo.listEmployees(),yearEnd=renderToStaticMarkup(createElement(YearEndDocumentReview,{service:svc,employees,rows:[],onSaved:async()=>{}}))
assert(yearEnd.includes('검토서류 직원 검색'));assert(yearEnd.includes('전체 조직'));assert(!yearEnd.includes('노무사 요구사항'));assert(!yearEnd.includes('aria-label="검토서류 직원"'))
await svc.saveEntry(missingTimes)
await svc.calculate(run.id)
const results=await svc.results(run.id)
const calculated=results.find(r=>r.employmentId===missingTimes.employmentId)!
assert(results.some(r=>r.employmentId!==calculated.employmentId&&!r.warnings.some(w=>w.startsWith('명세서:'))))
assert(calculated.warnings.some(w=>w.startsWith('명세서:')&&w.includes('시간')),'calculation must run source and statement checks internally')
const savedAmountsOnly={...row,result:{...result,calculationEvidence:undefined}}
assert.equal(statementPresentation(savedAmountsOnly).issues.length,0,'fixed stored components can reconcile without replay')
assert(statementPresentation({...savedAmountsOnly,entry:{...entry,taxableAllowance:1}}).issues.length)
const changedTrace={...row,result:{...result,calculationEvidence:result.calculationEvidence!.map(t=>t.code==='P101'?{...t,formula:'1'}:t)}}
assert.match(wageStatementHtml(changedTrace,'회사'),/미리보기/)
assert.match(wageStatementHtml(legacyOvertime,'회사'),/미리보기/)
const settlement={...row,result:{...result,appliedSettlements:{incomeTax:-5000,healthInsurance:1200}}}
const split=statementPresentation(settlement).deductions
assert.equal(split.reduce((sum,[,v])=>sum+v,0),result.totalDeductions)
assert.equal(split.find(([name])=>name==='소득세 정산')?.[1],-5000)
assert.equal(split.find(([name])=>name==='건강보험 정산')?.[1],1200)
const before=await repo.exportDatabase()
await repo.importDatabase(before);assert.deepEqual((await repo.exportDatabase()).data.payrollResults,before.data.payrollResults)
console.log('PASS legacy paid amounts recovered only when stored ledger reconciles; missing variable evidence blocks issuance, no mutation; search/organization markup; calculation-time validation and backup preservation')
