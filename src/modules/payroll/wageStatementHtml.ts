import type {PayrollRow} from './payrollColumns'
import {linkedStatement,statementPresentation} from './statementPresentation'
const escape=(v:unknown)=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!))
const number=(v:unknown)=>typeof v==='number'?v.toLocaleString('ko-KR'):v??''
type Monthly=import('../../domain/types').AttendanceMonthlySummary

function workHours({entry,run}:PayrollRow,ledger?:Monthly|null){
 const b=entry.attendanceBasisSnapshot, c=entry.calculationInputs
 const m=ledger?.employmentId===entry.employmentId&&ledger?.period===run.period&&ledger?.confirmedAt&&
   entry.attendanceRevision!==undefined&&ledger.revision===entry.attendanceRevision?ledger:undefined
 const recorded=b&&!b.missingDates?.length
 const values:[string,number|undefined][]=[
  ['통상임금 산정 기준',c?.ordinaryMonthlyHours??entry.ordinaryMonthlyHoursSnapshot??b?.ordinaryMonthlyHours],
  ['예정근로',b?.plannedHours],
  ['실근로',recorded&&b.actualHoursKnown!==false?b.actualHours:!b?m?.workedHours:undefined],
  ['유급휴가',recorded&&b.paidLeaveHoursKnown!==false?b.paidLeaveHours:undefined],
  ['휴게',recorded&&b.breakSourceState==='COMPLETE'?b.recordedBreakHours:undefined],
  ['연장근로',c?.overtimeHours??m?.overtimeHours],['야간근로',c?.nightHours??m?.nightHours],
  ['휴일근로',c?.holidayHours??m?.holidayHours],['휴일 중 8시간 초과',c?.holidayOvertimeHours]
 ]
 return values.filter(([,n])=>Number.isFinite(n)).map(([k,n])=>'<div><dt>'+k+'</dt><dd>'+number(n)+'시간</dd></div>').join('')
}
/** Employee copy. Internal completeness/source diagnostics belong to payroll detail only. */
export function wageStatementHtml(row:PayrollRow,companyName:string,ledger?:Monthly|null){
 const hours=workHours(row,ledger)
 if(!linkedStatement(row))throw new Error('급여명세서와 일치하는 계산 결과가 없습니다.')
 const {run,entry,result}=row,{payments,deductions,issues}=statementPresentation(row),fixed=['CONFIRMED','CLOSED','PAID'].includes(run.status)
 const table=(values:[string,unknown][])=>'<table><tbody>'+values.map(([k,v])=>`<tr><th>${escape(k)}</th><td>${escape(number(v))}</td></tr>`).join('')+'</tbody></table>'
 const methods=payments.filter(p=>p.method).map(p=>[p.name+(p.hours===undefined?'':` · ${number(p.hours)}시간`),p.method] as [string,unknown])
 return `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(run.period)} 급여명세서</title><style>body{font:13px/1.6 -apple-system,BlinkMacSystemFont,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;color:#172533;margin:0;background:#f2f4f7}main{max-width:780px;margin:24px auto;padding:32px;background:white}header{border-bottom:2px solid #253c4e;padding-bottom:16px;margin-bottom:16px}h1{font-size:26px;margin:0}h2{font-size:16px;margin:24px 0 8px}p{margin:8px 0}.columns{display:grid;grid-template-columns:1fr 1fr;gap:20px}table{border-collapse:collapse;width:100%;table-layout:fixed}th,td{padding:7px 9px;border-bottom:1px solid #d9e0e5;overflow-wrap:anywhere;vertical-align:top;text-align:left}th{width:42%;font-weight:500;background:#f8fafb}td{text-align:right}.methods td{text-align:left}.methods th{width:28%}body{font-variant-numeric:tabular-nums}.totals{font-size:16px;font-weight:700;border-top:2px solid #253c4e;margin-top:16px}.hours{display:grid;grid-template-columns:repeat(3,1fr);margin:0;border-top:1px solid #becbd5}.hours div{padding:6px 8px;border-bottom:1px solid #d9e0e5;break-inside:avoid}.hours dt{color:#47596b;font-size:.92em}.hours dd{margin:0;font-weight:600}.methods td{word-break:keep-all}tr{break-inside:avoid}@page{size:A4;margin:14mm}@media print{body{background:white;font-size:11px;line-height:1.5}th,td{padding:5px 7px}h2{margin-top:18px}.totals{font-size:14px}main{margin:0;padding:0;max-width:none}h2{break-after:avoid}}@media screen and (max-width:600px){main{margin:0;padding:18px}.columns{grid-template-columns:1fr}.hours{grid-template-columns:1fr 1fr}}</style><main><header><h1>급여명세서</h1><p>${escape(companyName)} · ${escape(run.period)} 귀속${!fixed?' · 급여 미확정':issues.length?' · 미리보기':''}</p></header>${table([['성명 / 사번',entry.employeeNameSnapshot+' / '+entry.employeeNumberSnapshot],['소속 / 직급',entry.organizationNameSnapshot+' / '+entry.gradeSnapshot],['지급일',run.payDate]])}${hours?`<section><h2>근로시간 내역</h2><dl class="hours">${hours}</dl></section>`:''}<div class="columns"><section><h2>지급 내역 (원)</h2>${table(payments.map(p=>[p.name+(p.hours===undefined?'':` (${number(p.hours)}시간)`),p.amount]))}</section><section><h2>공제 내역 (원)</h2>${table(deductions)}</section></div><div class="totals">${table([['총지급액',result?.grossPay],['총공제액',result?.totalDeductions],['실지급액',result?.netPay]])}</div>${methods.length?`<section class="methods"><h2>항목별 계산 방법</h2>${table(methods)}</section>`:''}</main></html>`
}
