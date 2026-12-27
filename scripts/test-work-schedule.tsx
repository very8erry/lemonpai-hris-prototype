import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {IndexedDbHrRepository} from '../src/infrastructure/db/indexedDb'
import {PayrollService} from '../src/modules/payroll/payrollService'
import {defaultCompanyInfo} from '../src/modules/payroll/companyInfo'
import {defaultWorkSettings,payrollTask,payrollChanges,applyPayrollChanges,generateWorkYear,monthlyHours,makeTask,stage,missingCompletion,validateWork,overdue,annualPromotion,updateReceipt,workforce,businessOffset} from '../src/modules/operations/workSchedule'
import {periodLayout,periodItems,PeriodCalendar} from '../src/modules/operations/PeriodCalendar'
import {visibleCalendar} from '../src/modules/operations/useWorkSchedule'
import {hrCalendarSeed,calendarSeed} from '../src/modules/operations/scheduleData'
import {demoFile} from '../src/domain/attachments'
Object.assign(globalThis,{React})
const repo=new IndexedDbHrRepository();await repo.initialize();const service=new PayrollService(repo);const before=await repo.exportDatabase();const sources=await service.scheduleSources();
const run={id:'RUN-TEST',period:'2026-11',payDate:'2026-11-25'} as typeof sources.runs[number];
const task=payrollTask('2026-11',run,defaultWorkSettings,[])
assert.equal(task.work!.stages.length,11)
assert.deepEqual(task.work!.stages.map(s=>[s.startDate,s.endDate]),
  [23,23,23,23,24,24,24,24,25,25,25].map(d=>Array(2).fill('2026-11-'+d)))
assert.equal(task.work!.anchorType,'급여월')
assert.equal(payrollTask('2026-12',undefined,defaultWorkSettings,[]).work!.anchorType,'계획')
assert.equal(businessOffset('2027-01-04',-1,[]),'2026-12-31')
const december=payrollTask('2026-12',undefined,{...defaultWorkSettings,holidayPayRule:'전영업일'},[])
assert.equal(december.work!.payrollAnchor,'2026-12-24')
assert.equal(december.startDate,'2026-12-21')
assert.equal(december.endDate,'2026-12-24')
assert.deepEqual(december.work!.stages.map(s=>s.startDate.slice(8)),['21','21','21','21','22','22','23','23','24','24','24'])
assert.match(december.work!.stages[9].title,/명세서 교부/)
assert.match(december.work!.stages[0].title,/자동/)
assert.match(december.work!.stages[7].todo,/추가/)
const closedDay={...makeTask('HOL','2026-12','회사 휴무','휴무', [stage('휴무','2026-12-21','2026-12-21')]),scope:'COMPANY' as const,affectsAttendance:true,eventType:'COMPANY_OFF' as const}
const compressed=payrollTask('2026-12',{...run,period:'2026-12',payDate:'2026-12-24'},{...defaultWorkSettings,calculator:'외부'},[closedDay])
assert.equal(compressed.startDate,'2026-12-22')
assert.equal(compressed.work!.stages[3].kind,'외부 작업')
assert(!compressed.work!.stages.some(s=>s.startDate==='2026-12-21'))
const lateClose=payrollTask(run.period,run,{...defaultWorkSettings,attendanceClose:'2026-11-30'},[])
assert.equal(lateClose.endDate,run.payDate)
assert.match(lateClose.work!.condition,/잠정/)
const earlyClose=payrollTask(run.period,run,{...defaultWorkSettings,attendanceClose:'2026-11-05'},[])
assert.equal(earlyClose.startDate,'2026-11-23')
assert.match(earlyClose.work!.condition,/2026-11-05/)
const lastDayPlan=payrollTask('2028-02',undefined,{...defaultWorkSettings,defaultPayrollDay:31},[])
assert.equal(lastDayPlan.endDate,'2028-02-29')
assert(!lastDayPlan.work!.condition.includes('25일 계획'))
for(const sample of [task,december,compressed,lateClose,earlyClose,lastDayPlan]){
  validateWork(sample,[])
  sample.work!.stages.forEach((row,i,stages)=>{
    if(i>0)assert(row.startDate>=stages[i-1].endDate)
  })
}
for(let i=1;i<=12;i++){
  const month='2026-'+String(i).padStart(2,'0')
  const schedule=payrollTask(month,undefined,{...defaultWorkSettings,holidayPayRule:'전영업일'},[])
  assert(Date.parse(schedule.endDate)-Date.parse(schedule.startDate)<=4*86400000)
  assert.equal(schedule.work!.stages.length,11)
}
const protectedTask=structuredClone(task);protectedTask.work!.stages[0].manual=true;protectedTask.work!.stages[1].status='완료';protectedTask.work!.stages[1].completedAt='2026-11-13';const changedRun={...run,payDate:'2026-11-30'},changes=payrollChanges(protectedTask,changedRun,defaultWorkSettings,[]);assert(!changes.some(c=>protectedTask.work!.stages.slice(0,2).some(s=>s.id===c.stageId)));assert(changes.length>0);const applied=applyPayrollChanges(protectedTask,changes,changedRun,defaultWorkSettings,[]);assert.deepEqual(applied.work!.stages.slice(0,2),protectedTask.work!.stages.slice(0,2));assert.equal(applied.work!.payrollAnchor,'2026-11-30');protectedTask.work!.manual=true;assert.equal(payrollChanges(protectedTask,changedRun,defaultWorkSettings,[]).length,0);
const waiting=structuredClone(task.work!);waiting.status='외부 회신 대기';assert(overdue(waiting,'2026-12-01'));waiting.status='완료';assert(!overdue(waiting,'2026-12-01'));waiting.status='외부 회신 대기';waiting.applicability='적용 제외';assert(!overdue(waiting,'2026-12-01'));
const done=structuredClone(task);done.work!.status='완료';assert(missingCompletion(done.work!).some(s=>s.includes('증빙')));assert.throws(()=>validateWork(done,sources.employees),/미완료/);for(const s of done.work!.stages){s.status='완료';s.completedAt=s.endDate;s.checks.forEach(c=>c.done=true);if(s.evidenceRequired)s.files=[demoFile(s.id+'.txt','실습 증빙')]}validateWork(done,sources.employees);done.work!.stages[9].files=[];assert.throws(()=>validateWork(done,sources.employees),/증빙/);done.work!.exceptionReason='명세서 전달 증빙 별도 보존 확인';validateWork(done,sources.employees);
const cross=makeTask('CROSS','2026-12','월 경계','검증',[stage('내부 작업','2026-12-30','2027-01-02')]);cross.work!.stages[0].estimateMin=4;cross.work!.stages[0].estimateMax=8;cross.work!.stages[0].actualHours=6;cross.work!.stages[0].externalHours=2;assert.deepEqual(monthlyHours([cross],'2026-12'),{min:2,max:4,actual:3,external:1,waiting:0,employee:0});cross.work!.applicability='적용 제외';assert.equal(monthlyHours([cross],'2026-12').max,0);assert.equal(monthlyHours([cross],'2026-12').actual,3);cross.work!.status='취소';assert.equal(monthlyHours([cross],'2026-12').actual,3);
const promo=annualPromotion(makeTask('PROMO','2026','연차','연차',[stage('원장','2026-07-01','2026-12-31')],sources.employees[0].employmentId),'2026-12-31','일반',sources.ledgers[0].id);assert.equal(promo.startDate,'2026-07-01');assert.equal(promo.work!.stages[2].endDate,'2026-10-31');const junior=annualPromotion(structuredClone(promo),'2026-12-31','1년 미만',sources.ledgers[0].id);assert.equal(junior.startDate,'2026-10-01');assert.equal(junior.work!.stages[2].endDate,'2026-11-30');const extra=annualPromotion(structuredClone(promo),'2026-12-31','추가 발생',sources.ledgers[0].id);assert.equal(extra.work!.stages[2].endDate,'2026-12-21');updateReceipt(promo.work!,promo.work!.stages[1].id,'2026-07-05');assert.equal(promo.work!.stages[1].endDate,'2026-07-15');promo.work!.annual!.kind='추가 발생';updateReceipt(promo.work!,promo.work!.stages[1].id,'2026-07-05');assert.equal(promo.work!.stages[1].endDate,'2026-07-15');
const item={id:'long',eventId:'long',title:'주·월 경계',start:'2026-10-29',end:'2026-11-12',status:'예정',kind:'내부 작업',late:false},layout=periodLayout('2026-11',[item,{...item,id:'overlap',start:'2026-11-02',end:'2026-11-06'}]);assert(layout.segments.filter(s=>s.some(s=>s.id==='long')).length===2);assert.notEqual(layout.rows[0].lane,layout.rows[1].lane);assert(layout.segments[0].find(s=>s.id==='long')!.continuesBefore);assert(layout.segments[0].find(s=>s.id==='long')!.continuesAfter);const html=renderToStaticMarkup(<PeriodCalendar month="2026-11" events={[task]} onSelect={()=>{}}/>);assert(html.includes('급여 지급 확인'));assert(html.includes('2026-11-25 ~ 2026-11-25'));
const legacyModified={...hrCalendarSeed(2026)[0],startDate:'2026-01-08',endDate:'2026-01-08',note:'사용자 합의 기한'};const converted=generateWorkYear(2026,sources,defaultCompanyInfo,[legacyModified]);assert.equal(converted.filter(e=>e.work?.templateId==='TAX'&&e.work.period==='2026-01').length,1);assert.equal(converted.find(e=>e.id===legacyModified.id)!.startDate,'2026-01-08');assert(converted.find(e=>e.id===legacyModified.id)!.work!.manual);const existing=(await service.operations()).calendarEvents;const gen=generateWorkYear(2026,sources,defaultCompanyInfo,existing);assert.equal(generateWorkYear(2026,sources,defaultCompanyInfo,gen).length,gen.length);const oldDefault=hrCalendarSeed(2026)[0],custom={...oldDefault,id:'USER-EVENT',title:'사용자 일반 일정'};assert(!visibleCalendar([oldDefault,custom,...gen],2026).some(e=>e.id===oldDefault.id));assert(visibleCalendar([oldDefault,custom,...gen],2026).some(e=>e.id==='USER-EVENT'));assert(gen.filter(e=>e.work).every(e=>e.work!.rule.verification==='확인 필요'||e.work!.rule.checkedAt));

console.log('PASS schedule domain: payroll stages/business offsets/manual protection, overlap/month-year bars, delay, independent completion/evidence, leave reply deadlines, split hours and baseline policies')
