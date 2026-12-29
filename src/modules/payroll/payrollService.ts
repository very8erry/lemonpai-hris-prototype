import {calculatePayrollEntry} from './payrollRules'
import {validateWorkSettings} from '../operations/workSchedule'
import {calculateDailyWorkRecord} from './dailyWorkerRules'
import type { FilingFormValues,RetirementSettlement,YearEndTaxCase,AnnualLeaveLedger, AttendanceDailyRecord, AttendanceMonthlySummary, LeaveCase, DailyWorkRecord, DailyWorker, DailyWorkerInput, PayrollEntryInput, PayrollItemMaster, PayrollRunInput, PayrollRunStatus } from '../../domain/types'
import type { PayrollRepository,ConfirmSection } from './payrollRepository'

export class PayrollService {
 office(){return this.repository.office()}
 async changeOffice(command:import('../../infrastructure/db/timeOffice').Command){await this.repository.changeOffice(command);this.workChanged()}
 filingTaxProfiles(){return this.repository.filingTaxProfiles()}
 socialInsuranceProfiles(){return this.repository.listSocialInsuranceProfiles()}
 dependents(){return this.repository.listDependents()}

 policyContext(){return this.repository.policyContext()}
 attendanceMonthBasis(employmentId:string,period:string){return this.repository.attendanceMonthBasis(employmentId,period)}
 saveWorkContract(employmentId:string,contract:import('../attendance/workContract').WorkContract,revision:number){return this.repository.saveWorkContract(employmentId,contract,revision)}

 reopenPayroll(input:import('./payrollCorrections').ReopenPayrollInput){return this.repository.reopenPayroll(input)}
 applyPaidCorrection(input:import('./payrollCorrections').PaidCorrectionInput){return this.repository.applyPaidCorrection(input)}
 payrollCorrections(runId:string){return this.repository.payrollCorrections(runId)}

  populateWorkYear(year:number){return this.repository.populateWorkYear(year)}
  async setScheduleImportance(id:string,important:boolean){await this.repository.setScheduleImportance(id,important);this.workChanged()}
  async saveWorkEvents(events:import('../operations/operations').CalendarEvent[]){await this.repository.saveWorkEvents(events);this.workChanged()}
  async applyWorkSettings(s:import('../operations/workSchedule').WorkSettings){validateWorkSettings(s);const c=await this.companyInfo();await this.saveCompanyInfo({...c,workPlanning:s})}
  planningReview(){return this.repository.planningReview()}
  async proposeWorkEvent(e:import('../operations/operations').CalendarEvent){const result=await this.repository.proposeWorkEvent(e);this.workChanged();return result}
  async proposeWorkSettings(s:import('../operations/workSchedule').WorkSettings){validateWorkSettings(s);await this.repository.proposeWorkSettings(s);this.workChanged()}
  async proposePayDate(id:string,date:string){await this.repository.proposePayDate(id,date);this.workChanged()}
  async reviewPlanningChange(id:string,action:'승인'|'보류',note:string){const result=await this.repository.reviewPlanningChange(id,action,note);this.workChanged();return result}
  async recordDocumentDelivery(row:import('../operations/planningReview').DeliveryRecord){await this.repository.recordDocumentDelivery(row);this.workChanged()}
  scheduleSources(){return this.repository.scheduleSources()}
  syncWorkYear(year:number){return this.repository.syncWorkYear(year)}
  async updatePayDate(id:string,date:string){await this.repository.updatePayrollPayDate(id,date);this.workChanged()}
  private workChanged(){if(typeof window!=='undefined'){window.dispatchEvent(new Event('work-schedule-changed'));try{localStorage.setItem('workScheduleRevision',String(Date.now()))}catch{}}}

  convertCandidate(input:import("../recruiting/evaluations").OnboardingInput){return this.repository.convertCandidate(input)}
  operations(){return this.repository.operations()}
  async saveOperation<K extends import('../operations/operations').OperationStore>(name:K,row:import('../operations/operations').OperationsData[K][number]){await this.repository.saveOperation(name,row);this.workChanged()}
  recruiting(){return this.repository.recruiting()}
  saveRecruiting(state:import("../recruiting/recruiting").RecruitingState){return this.repository.saveRecruiting(state)}
  withholdingDraft(id:string){return this.repository.withholdingDraft(id)}
  saveWithholdingDraft(id:string,draft:import('./withholdingForm').WithholdingDraft){return this.repository.saveWithholdingDraft(id,draft)}
  companyInfo(){return this.repository.companyInfo()}
  async saveCompanyInfo(info:import('./companyInfo').CompanyInfo){if(info.workPlanning)validateWorkSettings(info.workPlanning);await this.repository.saveCompanyInfo(info);this.workChanged()}
  settlements(){return this.repository.settlements()}
  saveSettlements(rows:import('./companyInfo').SettlementSetting[]){return this.repository.saveSettlements(rows)}
  isAttendanceClosed(period:string){return this.repository.isAttendanceClosed(period)}
  closeAttendance(period:string){return this.repository.closeAttendance(period)}
  closeDaily(period:string){return this.repository.closeDaily(period)}
  registerDailyPayment(rows:DailyWorkRecord[],date:string){return this.repository.registerDailyPayment(rows,date)}
  dailyClosedPeriods(){return this.repository.dailyClosedPeriods()}
  refreshIssues(){return this.repository.refreshIssues()}
  ensureRecentDemoReady(){return this.repository.ensureRecentDemoReady()}
  ensureDemoHistory(onProgress?:(progress:{completed:number;total:number;label:string})=>void){return this.repository.ensureDemoHistory(onProgress)}

  constructor(private readonly repository: PayrollRepository) {}

  confirmRecords(section:ConfirmSection,ids:string[]){return this.repository.confirmRecords(section,ids)}
  payrollTimeRecords(employmentId:string,period:string){return this.repository.payrollTimeRecords(employmentId,period)}
  dailyAttendance(){return this.repository.listAttendanceDailyRecords()}
  leaveCases(){return this.repository.listLeaveCases()}
  saveLeaveCase(row:LeaveCase){return this.repository.saveLeaveCase(row)}
  saveAttendanceBatch(rows:AttendanceMonthlySummary[],daily:AttendanceDailyRecord[],reason:string){return this.repository.saveAttendanceBatch(rows,daily,reason)}
  saveSettings(items:PayrollItemMaster[]){return this.repository.savePayrollSettings(items)}
  restoreSettings(){return this.repository.restorePayrollSettings()}
  saveFilingForm(runId:string,values:FilingFormValues,reason:string){return this.repository.saveFilingForm(runId,values,reason)}
  runs() { return this.repository.listPayrollRuns() }
  run(id: string) { return this.repository.getPayrollRun(id) }
  entries(runId: string) { return this.repository.listPayrollEntries(runId) }
  results(runId: string) { return this.repository.listPayrollResults(runId) }
  attendance() { return this.repository.listAttendanceMonthlySummaries() }
  saveAnnualLeave(rows:AnnualLeaveLedger[],reason:string){return this.repository.saveAnnualLeaveBatch(rows,reason)}
  annualLeave() { return this.repository.listAnnualLeaveLedgers() }
  dailyWorkers() { return this.repository.listDailyWorkers() }
  dailyWorkRecords() { return this.repository.listDailyWorkRecords() }
  resignationFiles(){return this.repository.resignationFiles()}
  approveDeparture(input:import('./departure').Approval){return this.repository.approveDeparture(input)}
  saveResignation(record:import('./resignation').Resignation,expectedId?:string){return this.repository.saveResignation(record,expectedId)}
  saveRetirement(rows:RetirementSettlement[],reason:string){return this.repository.saveRetirementBatch(rows,reason)}
  saveYearEnd(rows:YearEndTaxCase[],reason:string){return this.repository.saveYearEndBatch(rows,reason)}
  retirementSettlements() { return this.repository.listRetirementSettlements() }
  calculateRetirement(employmentId:string) { return this.repository.calculateRetirementSettlement(employmentId) }
  yearEndTaxCases() { return this.repository.listYearEndTaxCases() }
  itemMasters() { return this.repository.listPayrollItemMasters() }
  updateItemMaster(item:PayrollItemMaster) { return this.repository.updatePayrollItemMaster(item) }

  async createRun(input: PayrollRunInput) {
    if (!/^\d{4}-\d{2}$/.test(input.period)) throw new Error('급여 귀속월을 선택하세요.')
    if (!input.payDate) throw new Error('지급일을 입력하세요.')
    const run=await this.repository.createPayrollRun(input);this.workChanged();return run
  }

  deleteRun(id: string) { return this.repository.deletePayrollRun(id) }
  addEntry(runId:string, employmentId:string) { return this.repository.addPayrollEntry(runId,employmentId) }

  async saveEntries(inputs:PayrollEntryInput[]){return this.repository.savePayrollEntriesBatch(inputs)}
  async saveEntry(input: PayrollEntryInput) {
    if(input.calculationInputs&&(Object.values(input.calculationInputs).some(v=>!Number.isFinite(v)||v<0)||input.calculationInputs.ordinaryMonthlyHours<=0))throw new Error('근태 시간·월 소정시간을 확인하세요.');
    if(input.nonTaxEligibility?.childcareCount!==undefined&&(!Number.isInteger(input.nonTaxEligibility.childcareCount)||input.nonTaxEligibility.childcareCount<0))throw new Error('보육 대상 자녀 수를 확인하세요.');
    const numeric = [...Object.values(input.insuranceOverrides??{}),input.monthlyBasePay??0,input.prorationRate,input.taxableAllowance,input.nonTaxableAllowance,input.overtimePay,input.bonus,input.retroPay,input.otherEarnings,input.unpaidDeduction,input.otherDeductions,input.pensionBaseMonthly,input.healthBaseMonthly,input.employmentInsuranceBaseMonthly,input.incomeTaxManual]
    if (Object.values(input.itemAmounts??{}).some(v=>!Number.isFinite(v)||v<0)) throw new Error('수당은 0 이상의 숫자여야 합니다.')
    if (numeric.some((v)=>!Number.isFinite(v) || v < 0)) throw new Error('급여 입력값은 0 이상의 숫자여야 합니다.')
    if (input.prorationRate > 1) throw new Error('일할계산 비율은 1을 초과할 수 없습니다.')
    return this.repository.upsertPayrollEntry(input)
  }

  deleteEntry(runId:string, employmentId:string) { return this.repository.deletePayrollEntry(runId,employmentId) }
  async syncAttendance(runId:string){
    const run=await this.repository.getPayrollRun(runId);if(!run)throw new Error('급여월을 찾을 수 없습니다.')
    const [entries,summaries,daily,currentItems,leaves]=await Promise.all([this.entries(runId),this.attendance(),this.dailyAttendance(),this.itemMasters(),this.repository.listLeaveCases()])
    const items=run.itemSnapshot??currentItems
    for(const e of entries){
      const a=summaries.find(r=>r.employmentId===e.employmentId&&r.period===run.period);if(!a)continue
      const over8=daily.filter(r=>r.employmentId===e.employmentId&&r.workDate.startsWith(run.period)).reduce((sum,r)=>sum+r.holidayOvertimeHours,0)
      const next={...e,calculationInputs:{ordinaryMonthlyHours:e.calculationInputs?.ordinaryMonthlyHours??e.ordinaryMonthlyHoursSnapshot??209,overtimeHours:a.overtimeHours,nightHours:a.nightHours,holidayHours:a.holidayHours,holidayOvertimeHours:over8}}
      const calculated=calculatePayrollEntry(next,run.period,items,run.itemOverrides,leaves,run.payDate)
      await this.saveEntry({...next,overtimePay:calculated.appliedItemAmounts?.P120??0,itemAmounts:{...e.itemAmounts,P121:calculated.appliedItemAmounts?.P121??0,P122:calculated.appliedItemAmounts?.P122??0},memo:`${e.memo} / 근태 ${a.revision??0}차: 연장 ${a.overtimeHours}h, 야간 ${a.nightHours}h, 휴일 ${a.holidayHours}h, 휴일8h초과 ${over8}h`})
    }
  }
  calculate(runId:string, overrides?:Record<string,boolean>|null) { return this.repository.calculatePayrollRun(runId,overrides) }
  validate(runId:string) { return this.repository.validatePayrollRun(runId) }
  status(runId:string,status:PayrollRunStatus) { return this.repository.setPayrollRunStatus(runId,status) }
  saveDailyWorkers(workers:DailyWorker[]){return this.repository.saveDailyWorkersBatch(workers)}
  async saveDailyWorker(worker:DailyWorker) {
    if (!worker.job.trim()) throw new Error('직무를 입력하세요.')
    if (!Number.isFinite(worker.dailyRate) || worker.dailyRate < 0) throw new Error('일급은 0 이상의 숫자여야 합니다.')
    if (worker.endDate && worker.endDate < worker.startDate) throw new Error('근무 종료일은 시작일보다 빠를 수 없습니다.')
    return this.repository.upsertDailyWorker(worker)
  }
  async createDailyWorker(input:DailyWorkerInput) {
    if (!input.name.trim()) throw new Error('성명을 입력하세요.')
    if (!input.organizationId) throw new Error('조직을 선택하세요.')
    if (!Number.isFinite(input.dailyRate) || input.dailyRate < 0) throw new Error('일급은 0 이상의 숫자여야 합니다.')
    if (input.endDate && input.endDate < input.startDate) throw new Error('근무 종료일은 시작일보다 빠를 수 없습니다.')
    return this.repository.createDailyWorker(input)
  }
  deleteDailyWorker(id:string) { return this.repository.deleteDailyWorker(id) }
  async saveDailyWorkRecords(rows:DailyWorkRecord[]) {
    const workers=await this.repository.listDailyWorkers(),items=await this.itemMasters();const seen=new Set<string>()
    const records=rows.map(row=>{
      const worker=workers.find(v=>v.id===row.dailyWorkerId)
      if(!worker)throw new Error('일용직 정보를 찾을 수 없습니다.')
      if(!/^\d{4}-\d{2}-\d{2}$/.test(row.workDate)||!Number.isFinite(Date.parse(row.workDate))||new Date(row.workDate).toISOString().slice(0,10)!==row.workDate)throw new Error('근무일을 확인하세요.')
      if(row.workDate<worker.startDate||(worker.endDate&&row.workDate>worker.endDate))throw new Error('근무일이 일용직 근무기간 밖에 있습니다.')
      if(!Number.isFinite(row.hours)||row.hours<=0||row.hours>24)throw new Error('근무시간은 0시간 초과 24시간 이하여야 합니다.')
      const calculated=calculateDailyWorkRecord(worker,row.workDate,row.hours,row.note,row,items)
      if(seen.has(calculated.id))throw new Error('중복된 일용 근무일입니다.');seen.add(calculated.id)
      return {...row,...calculated}
    })
    await this.repository.saveDailyWorkRecordsBatch(records)
    return (await this.repository.listDailyWorkRecords()).filter(r=>records.some(n=>n.id===r.id))
  }
  async saveDailyWorkRecord(row:DailyWorkRecord) {return (await this.saveDailyWorkRecords([row]))[0]}
  deleteDailyWorkRecord(id:string) { return this.repository.deleteDailyWorkRecord(id) }
}
