import {useEffect} from 'react'
import type {PayrollService} from './payrollService'
import {ResignationCell} from './ResignationCell'
import {resignationKey,type Resignation} from './resignation'
import { Input } from '../../components/ui/input'
import {Button} from '../../components/ui/button'
import {RetirementRules} from './RetirementRules'
import {useState} from 'react'
import type {EmployeeView,RetirementSettlement,YearEndTaxCase} from '../../domain/types'
import {ManualLedger,type LedgerColumn} from './ManualLedger'
const personColumns=<T extends {employmentId:string}>(employees:EmployeeView[]):LedgerColumn<T>[]=>[{label:'사번',identity:true,read:r=>employees.find(e=>e.employmentId===r.employmentId)?.employeeNumber??''},{label:'개인',read:r=>employees.find(e=>e.employmentId===r.employmentId)?.name??''}]
export function RetirementPanel({rows,employees,onSave,onCalculate,onConfirm,service}:{service?:PayrollService;onConfirm:(rows:RetirementSettlement[])=>Promise<void>;rows:RetirementSettlement[];employees:EmployeeView[];onSave:(rows:RetirementSettlement[],reason:string)=>Promise<void>;onCalculate:(id:string)=>Promise<void>}){
 const [error,setError]=useState('')
 const [files,setFiles]=useState<Resignation[]>()
 useEffect(()=>{
  let active=true
  service?.resignationFiles().then(data=>{if(active)setFiles(data)}).catch(e=>{if(active)setError(e.message)})
  return()=>{active=false}
 },[service])
 const extra={after:'퇴직일',label:'사직서',cell:(row:RetirementSettlement)=>{
  if(!files||!service)return '—'
  const employee=employees.find(e=>e.employmentId===row.employmentId)
  if(employee?.terminationDate!==row.terminationDate)return '퇴직일 확인'
  const current=files.find(r=>resignationKey(r)===resignationKey(row))
  return <ResignationCell key={resignationKey(row)} row={row} person={employee?.name+' · '+employee?.employeeNumber}
   file={current?.file} save={async record=>{
    await service.saveResignation(record,current?.file.id)
    setFiles(prev=>[...(prev??[]).filter(r=>resignationKey(r)!==resignationKey(record)),record])
   }}/>
 }}
 const records=employees.filter(e=>e.terminationDate).map(e=>({...{planType:'DB',weeklyContractHours:40,dcAdditionalWages:0,dcExcludedMonths:0,dcExcludedWages:0,excludedDays:0,excludedWages:0},...(rows.find(r=>r.employmentId===e.employmentId)??{id:`RET-${e.employmentId}`,employmentId:e.employmentId,calculationDate:new Date().toISOString().slice(0,10),terminationDate:e.terminationDate!,serviceDays:0,averageDailyWage:0,ordinaryDailyWage:0,appliedDailyWage:0,retirementPay:0,planType:'DB',status:'DRAFT',ruleVersion:'MANUAL-REVIEW',note:'수기 검토용',weeklyContractHours:40,dcAdditionalWages:0,dcExcludedMonths:0,dcExcludedWages:0} as RetirementSettlement)} as RetirementSettlement))
 const columns:LedgerColumn<RetirementSettlement>[]=[...personColumns<RetirementSettlement>(employees),{label:'퇴직연금 제도',key:'planType',options:[{value:'DB',label:'DB · 확정급여형'},{value:'DC',label:'DC · 확정기여형'}]},{label:'입사일',read:r=>employees.find(e=>e.employmentId===r.employmentId)?.hireDate??''},{label:'퇴직일',key:'terminationDate',readonly:true},{label:'계산일',key:'calculationDate',type:'date'},{label:'계속근로일',key:'serviceDays',type:'number'},{label:'연간상여(미확인 공란)',key:'annualBonus',type:'number',nullable:true},{label:'연간연차수당',key:'annualLeaveAllowance',type:'number',nullable:true},{label:'제외일수',key:'excludedDays',type:'number'},{label:'제외임금',key:'excludedWages',type:'number'},{label:'중간정산일',key:'interimSettlementDate',type:'date'},{label:'평균일임금',key:'averageDailyWage',type:'number',readonly:true},{label:'통상일임금',key:'ordinaryDailyWage',type:'number'},{label:'적용일임금',key:'appliedDailyWage',type:'number',readonly:true},{label:'DC 원천 연간임금',key:'dcSourceAnnualWages',type:'number',readonly:true},{label:'DC 임금총액 직접입력(공란시 원천)',key:'dcAnnualWages',type:'number',nullable:true},{label:'DC 별도 미반영임금',key:'dcAdditionalWages',type:'number'},{label:'DC 기납입 부담금',key:'dcPaidContribution',type:'number',nullable:true},{label:'DC 계좌평가액',key:'dcAccountBalance',type:'number',nullable:true},{label:'DC 제외개월',key:'dcExcludedMonths',type:'number'},{label:'DC 제외임금',key:'dcExcludedWages',type:'number'},{label:'DC 전년도부담금(연중 전기간 휴직)',key:'dcPriorAnnualContribution',type:'number',nullable:true},{label:'DC 법정부담금',key:'dcRequiredContribution',type:'number',readonly:true},{label:'DC 미납부담금',key:'dcUnpaidContribution',type:'number',readonly:true},{label:'주 소정근로시간',key:'weeklyContractHours',type:'number'},{label:'퇴직급여(DC 계좌+미납)',key:'retirementPay',type:'number',readonly:true},{label:'상태',key:'status',readonly:true},{label:'계산근거',key:'note',type:'text'}]
 return <><RetirementRules/><Button onClick={()=>{setError('');void (async()=>{for(const r of records.filter(r=>r.status!=='CONFIRMED'))await onCalculate(r.employmentId)})().catch(e=>setError(e.message))}}>미확정 전체 재계산</Button><p>퇴직정산 입력·수정값은 검토용 초안으로 저장합니다. 법정 최종액은 실제 임금·제외기간 증빙으로 확인하세요.</p>{error&&<p role="alert">{error}</p>}<ManualLedger extra={extra} title="퇴직정산" rows={records} columns={columns} onSave={onSave} onCalculate={r=>onCalculate(r.employmentId)} onConfirm={onConfirm}/></>
}
export function YearEndPanel({rows,employees,onSave,onConfirm}:{onConfirm:(rows:YearEndTaxCase[])=>Promise<void>;rows:YearEndTaxCase[];employees:EmployeeView[];onSave:(rows:YearEndTaxCase[],reason:string)=>Promise<void>}){
 const [year,setYear]=useState(new Date().getFullYear())
 const records=employees.map(e=>rows.find(r=>r.employmentId===e.employmentId&&r.taxYear===year)??{id:`YET-${e.employmentId}-${year}`,employmentId:e.employmentId,taxYear:year,grossPay:0,incomeTaxWithheld:0,localTaxWithheld:0,basicDeductionCount:1,childCount:0,status:'DRAFT',estimatedFinalTax:null,settlementAmount:null,ruleVersion:'MANUAL-REVIEW'} as YearEndTaxCase)
 const columns:LedgerColumn<YearEndTaxCase>[]=[{label:'귀속연도',key:'taxYear',identity:true},...personColumns<YearEndTaxCase>(employees),{label:'총급여',key:'grossPay',type:'number'},{label:'기납부 소득세',key:'incomeTaxWithheld',type:'number'},{label:'기납부 지방소득세',key:'localTaxWithheld',type:'number'},{label:'기본공제인원',key:'basicDeductionCount',type:'number'},{label:'자녀',key:'childCount',type:'number'},{label:'최종 소득세 입력',key:'estimatedFinalTax',type:'number',nullable:true},{label:'정산액',key:'settlementAmount',type:'number',readonly:true,nullable:true},{label:'상태',key:'status',readonly:true}]
 return <><label className="yearEndLedgerYear">연말정산 귀속연도<Input type="number" min="1900" max="2100" value={year} onChange={e=>setYear(Number(e.target.value))}/></label><p>최종 소득세를 수기 입력하면 기납부 소득세와의 차액으로 정산액을 계산합니다. 저장 후 확정 버튼으로 편집을 잠글 수 있습니다.</p><ManualLedger key={year} title="연말정산" rows={records} columns={columns} onSave={onSave} onConfirm={onConfirm}/></>
}
