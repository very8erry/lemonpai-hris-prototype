import {truncateProduct} from '../../domain/decimal'
import {effectiveInsuranceRules} from './payrollParameters'
import {qualificationErrors,dailyQualification} from './insuranceQualification'
import type { PayrollItemMaster, DailyWorkRecord, DailyWorker } from '../../domain/types'

export const DAILY_WORKER_TAX_RULE_VERSION = 'KR-NTS-DAILY-2026-01'

/**
 * 교육용 일용근로 원천징수 계산.
 * 일급 비과세/기타 공제 및 사회보험 예외는 별도 Rule 확장 지점으로 둔다.
 */
export function calculateDailyWorkRecord(
  worker: DailyWorker,
  workDate: string,
  hours: number,
  note = '',
  allowances: Partial<Pick<DailyWorkRecord,'overtimeAllowance'|'nightAllowance'|'holidayAllowance'|'otherAllowance'>> = {},
  items:PayrollItemMaster[] = [],
): DailyWorkRecord {
  if(!Number.isFinite(hours)||hours<0||hours>24)throw new Error('실근로시간은 0~24시간입니다.')
  const safeHours = hours
  const amounts={overtimeAllowance:allowances.overtimeAllowance??0,nightAllowance:allowances.nightAllowance??0,holidayAllowance:allowances.holidayAllowance??0,otherAllowance:allowances.otherAllowance??0}
  if(Object.values(amounts).some(v=>!Number.isFinite(v)||v<0))throw new Error('일용직 수당은 0 이상의 숫자여야 합니다.')
  const grossPay = Math.round(worker.dailyRate * (safeHours / 8)+Object.values(amounts).reduce((a,v)=>a+v,0))
  const nonTaxablePay = 0
  const dailyIncomeDeduction = 150_000
  const taxable = Math.max(0, grossPay - nonTaxablePay - dailyIncomeDeduction)
  // 산출세액 6%에서 근로소득 세액공제 55%를 반영한 교육용 Rule.
  const calculatedTax = truncateProduct([taxable,0.06,0.45])
  const incomeTax = calculatedTax < 1000 ? 0 : calculatedTax
  const localIncomeTax = truncateProduct([incomeTax,0.1])
  const qualification=dailyQualification(worker,workDate),insuranceErrors=qualificationErrors(qualification,'employmentInsurance',workDate),insuranceRate=effectiveInsuranceRules(items,workDate.slice(0,7)).employmentInsuranceEmployeeRate
  const insuranceRemuneration=grossPay // 150,000원 일용근로소득공제는 보험 보수 공제가 아님.
  const employmentInsurance = qualification?.status==='ELIGIBLE'&&insuranceErrors.length===0?truncateProduct([insuranceRemuneration,insuranceRate]):0
  const totalDeductions=incomeTax+localIncomeTax+employmentInsurance
  const netPay = grossPay - incomeTax - localIncomeTax - employmentInsurance

  return {
    id: `DWR-${worker.id}-${workDate}`,
    dailyWorkerId: worker.id,
    dailyRateSnapshot: worker.dailyRate,
    occupationCodeSnapshot:worker.occupationCode,
    workDate,
    hours: safeHours,
    ...amounts,
    grossPay,
    nonTaxablePay,
    incomeTax,
    localIncomeTax,
    employmentInsurance,insuranceErrors,insuranceRate,insuranceRemuneration,totalDeductions,insuranceQualificationSnapshot:qualification?structuredClone(qualification):undefined,
    netPay,
    note,
  }
}
