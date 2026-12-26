import {demoPayrollAmounts} from '../../fixtures/demoPayrollAmounts'
import type {PayrollRow} from './payrollColumns'
import {standardFormula} from './itemCalculation'
import {verifiedTraces,wageStatementAudit} from './wageStatementAudit'
import type {PayrollResult} from '../../domain/types'
export const paymentNames:Record<string,string>={P101:'기본급',P104:'식대',P105:'자가운전보조비',P108:'직책수당',P109:'자격수당',P110:'직무수당',P111:'해외근무수당',P120:'연장수당',P121:'야간수당',P122:'휴일수당',P123:'가산 없는 추가근로수당',P130:'정기상여',P131:'성과상여',P132:'소급지급',P133:'기타지급',P134:'연차수당',P142:'미사용 보상휴가 정산',P143:'기타 휴무 정산',P135:'보육수당',P136:'출산지원금',P137:'실비정산',P138:'과세수당',P139:'비과세수당',P140:'무급차감',P141:'연구활동비'}
const num=(n:number)=>n.toLocaleString('ko-KR',{maximumFractionDigits:4})
const same=(a:number,b:number)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<.01
type Trace=NonNullable<PayrollResult['calculationEvidence']>[number]
export interface StatementPayment {code:string;name:string;amount:number;method:string;hours?:number}

function deductionsFor(r:PayrollResult){
 const lines:[string,number][]=[]
 function add(key:'incomeTax'|'localIncomeTax'|'healthInsurance'|'longTermCareInsurance',label:string){
  const adjustment=r.appliedSettlements?.[key]??0
  lines.push([label,r[key]-adjustment])
  if(adjustment)lines.push([label+' 정산',adjustment])
 }
 add('incomeTax','소득세')
 add('localIncomeTax','지방소득세')
 lines.push(['국민연금',r.nationalPension])
 add('healthInsurance','건강보험')
 add('longTermCareInsurance','장기요양보험')
 lines.push(['고용보험',r.employmentInsurance],['기타공제',r.otherDeductions])
 return lines
}

export function linkedStatement({entry,run,result}:PayrollRow){
 return !!result&&entry.runId===run.id&&result.runId===run.id&&result.employmentId===entry.employmentId
}

// Historic batches stamped entries at the end of the run, after per-person results.
// Only read a complete set of contemporaneous, reconcilable manual amounts.
function historicalPayments(row:PayrollRow){
 const {entry,run,result}=row
 if(!result||!linkedStatement(row)||result.calculationEvidence!==undefined)return
 const inputs=entry.calculationInputs
 if(inputs&&[inputs.overtimeHours,inputs.nightHours,inputs.holidayHours,inputs.holidayOvertimeHours].some(v=>v!==0))return
 const updated=Date.parse(entry.updatedAt),calculated=Date.parse(result.calculatedAt)
 if(!Number.isFinite(updated)||!Number.isFinite(calculated))return
 if(updated>calculated&&entry.updatedAt!==run.calculatedAt)return
 const fields:Record<string,number>={
  P101:result.basePay,P138:entry.taxableAllowance,P139:entry.nonTaxableAllowance,
  P120:entry.overtimePay,P130:entry.bonus,P132:entry.retroPay,P133:entry.otherEarnings,P140:entry.unpaidDeduction
 }
 for(const [code,n] of Object.entries(entry.itemAmounts??{})){
  if(!code.startsWith('P')||n===0)continue
  if(Object.hasOwn(fields,code)&&fields[code]!==n)return
  fields[code]=n
 }
 for(const [code,n] of Object.entries(fields)){
  if(!Number.isFinite(n)||n<0)return
  const master=run.itemSnapshot?.find(i=>i.code===code)
  if(n&&((run.itemOverrides?.[code]??master?.active)===false||master?.calculationMode==='FORMULA'||master?.calculationMode==='MANUAL'))return
 }
 const sum=Object.entries(fields).reduce((s,[code,n])=>s+(code==='P140'?-n:n),0)
 if(!same(sum,result.grossPay))return
 const stored=result.appliedItemAmounts
 if(stored){
  const codes=new Set([...Object.keys(fields),...Object.keys(stored)])
  for(const code of codes)if(code.startsWith('P')&&!same(fields[code]??0,stored[code]??0))return
 }
 return fields
}

const hourKeys:Record<string,string>={P120:'연장시간',P121:'야간시간',P122:'휴일시간',P123:'휴무추가시간'}
function methodFor({code,variables:v,formula,amount}:Trace){
 const total=' = '+num(amount)+'원'
 if(formula===standardFormula(code)){
  if(code==='P101'){
   if(v.일할비율===1&&!v.휴직차감비율)return '월 기본급 '+num(v.월기준급여)+'원 × 100%'+total
   const ratio=v.휴직차감비율?`(일할 ${num(v.일할비율)} − 휴직 차감 ${num(v.휴직차감비율)})`:num(v.일할비율)
   return `월 기본급 ${num(v.월기준급여)}원 × ${ratio}${total}`
  }
  if(hourKeys[code]){
   if(v.근태연동!==1)return ''
   const hourly=`통상시급 ${num(v.통상시급)}원`
   const hours=num(v[hourKeys[code]])+'시간'
   if(code==='P122'&&v.휴일초과시간>0)return `${hourly} × (${hours} × ${num(v.휴일가산율)} + 8시간 초과 ${num(v.휴일초과시간)}시간 × ${num(v.휴일초과가산율)})${total}`
   const rate=({P120:v.연장가산율,P121:v.야간가산율,P122:v.휴일가산율} as Record<string,number>)[code]
   return hourly+' × '+hours+(rate===undefined?'':' × '+num(rate))+total
  }
 }
 if(Object.hasOwn(v,formula))return hourKeys[code]?'':formula+' 적용액 '+num(amount)+'원'
 const labels:Record<string,string>={round:'반올림',floor:'버림',ceil:'올림',floor10:'10원 미만 버림',max:'최댓값',min:'최솟값'}
 return formula.replace(/[A-Za-z_가-힣][A-Za-z_가-힣0-9]*/g,t=>Object.hasOwn(v,t)?num(v[t]):labels[t]??t)
  .replaceAll('*','×').replaceAll('/','÷')+total
}

const problems:Record<string,string>={
 '직원 식별':'직원 식별정보 누락','임금 지급일':'지급일 오류','계산 결과 연결':'급여 결과 연결·검증 오류',
 '총지급·총공제·실지급':'지급·공제 산술 불일치','지급항목별 금액':'지급항목 합계 불일치','공제항목별 금액':'공제항목 합계 불일치',
 '근태 원천·계산 시간 대조':'근태와 계산 시간 대조 불가','연장·야간·휴일 시간':'수당시간 누락 또는 불일치'
}
export function statementPresentation(row:PayrollRow){
 const {entry,run,result}=row
 const payments:StatementPayment[]=[],issues:string[]=[]
 if(!result||!linkedStatement(row))return {payments,deductions:[] as [string,number][],issues:[result?'급여 결과 연결 오류':'급여 계산 결과 없음'],legacy:false}
 const historical=historicalPayments(row)
 const legacy=!!historical||!result.appliedItemAmounts
 const amounts=result.appliedItemAmounts??historical
 const checks=wageStatementAudit({...row,result:{...result,appliedItemAmounts:amounts}})
 if(!amounts)issues.push('지급항목별 과거 산출내역 미보관')
 for(const check of checks){
  if(check.ok||check.label==='항목별 계산 방법'||(!amounts&&check.label==='지급항목별 금액'))continue
  // A missing attendance snapshot with no variable time pay is an internal
  // review item. Never waive a conflicting snapshot or a time-based payment.
  if(check.label==='근태 원천·계산 시간 대조'&&!entry.attendanceBasisSnapshot&&
    !Object.keys(hourKeys).some(c=>amounts?.[c])&&entry.calculationInputs&&
    [entry.calculationInputs.overtimeHours,entry.calculationInputs.nightHours,entry.calculationInputs.holidayHours,entry.calculationInputs.holidayOvertimeHours].every(h=>h===0))continue
  issues.push(problems[check.label]??check.label)
 }
 const inputs=entry.calculationInputs
 const times:Record<string,number|undefined>={
  P120:inputs?.overtimeHours,P121:inputs?.nightHours,P122:inputs?.holidayHours,
  P123:entry.attendanceBasisSnapshot?.premiumTimes?.reduce((s,d)=>s+(d.regularAdditionalHours??0),0)
 }
 for(const [code,value] of Object.entries(amounts??{})){
  if(!code.startsWith('P')||(!value&&code!=='P101'))continue
  const traces=verifiedTraces(result.calculationEvidence??[],code,value)
  const name=run.itemSnapshot?.find(i=>i.code===code)?.name??traces[0]?.name??paymentNames[code]??code
  const hours=times[code]
  let method=traces.filter(t=>t.amount).map(methodFor).filter(Boolean).join(' / ')
  const links=result.timeLinks?.filter(p=>p.code===code)??[]
  if(links.length&&['P134','P142','P143'].includes(code)&&links.reduce((sum,p)=>sum+p.amount,0)===value)
   method=links.map(p=>num(p.hours)+'시간 × '+num(p.hourly)+'원 = '+num(p.amount)+'원').join(' + ')
  if(links.some(p=>p.conversion))method+=' · 보상휴가 전환 '+num(links.reduce((sum,p)=>sum+p.hours,0))+'시간 제외'
  if(value&&hourKeys[code]&&(!hours||!method))issues.push((paymentNames[code]??name)+' 계산방법·시간 미보관')
  if(value&&!traces.length&&!hourKeys[code]){
   if(!historical||code==='P140')issues.push(name+' 산출근거 미보관 또는 불일치')
   else if(code==='P101'){
    if(!same(Math.round(entry.monthlyBasePay*entry.prorationRate),value))issues.push('기본급 일할·휴직 산출근거 미보관')
    else if(entry.prorationRate!==1)method=`월 기본급 ${num(entry.monthlyBasePay)}원 × ${num(entry.prorationRate)} = ${num(value)}원`
   }
  }
  if(historical&&!method&&!hourKeys[code]&&code!=='P140'){
   method=code==='P101'&&entry.prorationRate===1?'월 기본급 '+num(value)+'원 전액 지급':'개별 지급액 '+num(value)+'원'
  }
  // Only explain the sample components if their saved direct amounts reconcile exactly.
  if(run.note==='가상 월별 실습 급여'&&entry.memo?.startsWith('가상 계절수당 ·')&&
     (historical||(traces.length===1&&traces[0].formula===(code==='P130'?'상여':'과세수당')))){
   const demo=demoPayrollAmounts(run.period,entry.employeeNumberSnapshot,entry.monthlyBasePay)
   if(code==='P138'&&value===demo.taxableAllowance&&entry.taxableAllowance===value)
    method='계절수당 '+num(demo.seasonal)+'원 + 개인별 가산액 '+num(demo.individual)+'원 = '+num(value)+'원'
   if(code==='P130'&&value===demo.bonus&&entry.bonus===value)
    method='월 기본급 '+num(entry.monthlyBasePay)+'원 × '+num(demo.rate*100)+'% = '+num(value)+'원 (원 단위 반올림)'
  }
  payments.push({code,name,amount:code==='P140'?-value:value,method,hours})
 }
 const deductions=deductionsFor(result)
 if(!deductions.every(([,v])=>Number.isFinite(v)))issues.push('공제 정산액 오류')
 return {payments,deductions,issues:[...new Set(issues)],legacy}
}

export function payrollConclusion(row:PayrollRow,p=statementPresentation(row)){
 const status=({DRAFT:'입력',CALCULATED:'계산',VALIDATED:'검증 완료',CONFIRMED:'확정',CLOSED:'마감',PAID:'지급 완료'})[row.run.status]
 const fixed=['CONFIRMED','CLOSED','PAID'].includes(row.run.status)
 const conclusion=!row.result?'급여 계산 전':p.issues.length?'명세서 발급 보류 · '+p.issues.join(' · '):
  '지급·공제 합계 일치 · '+(fixed?'명세서 발급 가능':'확정 전 미리보기')
 return `${status} · ${conclusion}${p.legacy?' · 과거 저장 원장 기준':''}`
}
