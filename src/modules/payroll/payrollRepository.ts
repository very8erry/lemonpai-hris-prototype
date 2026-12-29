import type {
  FilingFormValues,
  AttendanceDailyRecord,
  LeaveCase,
  AnnualLeaveLedger,
  AttendanceMonthlySummary,
  DailyWorkRecord,
  DailyWorker,
  DailyWorkerInput,
  PayrollEntry,
  PayrollEntryInput,
  PayrollItemMaster,
  PayrollResult,
  PayrollRun,
  PayrollRunInput,
  PayrollRunStatus,
  RetirementSettlement,
  YearEndTaxCase,
} from '../../domain/types'

export type ConfirmSection='attendance'|'annual'|'daily'|'retirement'|'yearend'
export interface PayrollRepository {
 office():Promise<import('../entitlements/model').Office>
 changeOffice(command:import('../../infrastructure/db/timeOffice').Command):Promise<void>
 filingTaxProfiles():Promise<import("../../domain/types").TaxProfile[]>
 listSocialInsuranceProfiles():Promise<import("../../domain/types").SocialInsuranceProfile[]>
 listDependents():Promise<import("../../domain/types").Dependent[]>

 policyContext():Promise<{settings:import('../../domain/types').AttendanceSetting[];schedules:import('../../domain/types').WorkSchedule[];documents:import('../operations/operations').PolicyDocument[];items:import('../../domain/types').PayrollItemMaster[];info:import('./companyInfo').CompanyInfo}>
 attendanceMonthBasis(employmentId:string,period:string):Promise<import('../attendance/attendanceBasis').AttendanceBasis>
 saveWorkContract(employmentId:string,contract:import('../attendance/workContract').WorkContract,revision:number):Promise<void>

 reopenPayroll(input:import('./payrollCorrections').ReopenPayrollInput):Promise<void>
 applyPaidCorrection(input:import('./payrollCorrections').PaidCorrectionInput):Promise<void>
 payrollCorrections(runId:string):Promise<import('../../domain/types').AuditLog[]>

  refreshIssues():Promise<void>
  convertCandidate(input:import("../recruiting/evaluations").OnboardingInput):Promise<{personId:string;employmentId:string}>
  planningReview():Promise<import('../operations/planningReview').PlanningReview>
  populateWorkYear(year:number):Promise<void>
  setScheduleImportance(id:string,important:boolean):Promise<void>
  saveWorkEvents(events:import('../operations/operations').CalendarEvent[]):Promise<void>
  proposeWorkEvent(row:import('../operations/operations').CalendarEvent):Promise<string>
  proposeWorkSettings(settings:import('../operations/workSchedule').WorkSettings):Promise<void>
  proposePayDate(id:string,date:string):Promise<void>
  reviewPlanningChange(id:string,action:'승인'|'보류',note:string):Promise<string>
  recordDocumentDelivery(row:import('../operations/planningReview').DeliveryRecord):Promise<void>
  scheduleSources():Promise<import('../operations/workSchedule').ScheduleSources>
  syncWorkYear(year:number):Promise<void>
  updatePayrollPayDate(id:string,payDate:string):Promise<void>
  operations():Promise<import('../operations/operations').OperationsData>
  saveOperation<K extends import('../operations/operations').OperationStore>(name:K,row:import('../operations/operations').OperationsData[K][number]):Promise<void>
  recruiting():Promise<import("../recruiting/recruiting").RecruitingState>
  saveRecruiting(state:import("../recruiting/recruiting").RecruitingState):Promise<void>
  withholdingDraft(id:string):Promise<import('./withholdingForm').WithholdingDraft|undefined>
  saveWithholdingDraft(id:string,draft:import('./withholdingForm').WithholdingDraft):Promise<void>
  companyInfo():Promise<import('./companyInfo').CompanyInfo>
  saveCompanyInfo(info:import('./companyInfo').CompanyInfo):Promise<void>
  settlements():Promise<import('./companyInfo').SettlementSetting[]>
  saveSettlements(rows:import('./companyInfo').SettlementSetting[]):Promise<void>
  isAttendanceClosed(period:string):Promise<boolean>
  closeAttendance(period:string):Promise<void>
  closeDaily(period:string):Promise<void>
  registerDailyPayment(rows:DailyWorkRecord[],date:string):Promise<void>
  dailyClosedPeriods():Promise<Record<string,string>>
  ensureRecentDemoReady():Promise<{historyReady:boolean;currentPeriod:string}>
  ensureDemoHistory(onProgress?:(progress:{completed:number;total:number;label:string})=>void):Promise<void>

  confirmRecords(section:ConfirmSection,ids:string[]):Promise<void>
  payrollTimeRecords(employmentId:string,period:string):Promise<{monthly:AttendanceMonthlySummary|null;days:AttendanceDailyRecord[]}>
  listAttendanceDailyRecords():Promise<AttendanceDailyRecord[]>
  listLeaveCases():Promise<LeaveCase[]>
  saveLeaveCase(row:LeaveCase):Promise<void>
  saveAttendanceBatch(summaries:AttendanceMonthlySummary[],daily:AttendanceDailyRecord[],reason:string):Promise<void>
  savePayrollSettings(items:PayrollItemMaster[]):Promise<void>
  restorePayrollSettings():Promise<void>
  savePayrollEntriesBatch(inputs:PayrollEntryInput[]):Promise<void>
  saveFilingForm(runId:string,values:FilingFormValues,reason:string):Promise<void>
  listPayrollRuns(): Promise<PayrollRun[]>
  getPayrollRun(runId: string): Promise<PayrollRun | null>
  createPayrollRun(input: PayrollRunInput): Promise<PayrollRun>
  deletePayrollRun(runId: string): Promise<void>
  listPayrollEntries(runId: string): Promise<PayrollEntry[]>
  getPayrollEntry(runId: string, employmentId: string): Promise<PayrollEntry | null>
  addPayrollEntry(runId: string, employmentId: string): Promise<PayrollEntry>
  upsertPayrollEntry(input: PayrollEntryInput): Promise<PayrollEntry>
  deletePayrollEntry(runId: string, employmentId: string): Promise<void>
  listPayrollResults(runId: string): Promise<PayrollResult[]>
  calculatePayrollRun(runId: string, overrides?:Record<string,boolean>|null): Promise<PayrollResult[]>
  validatePayrollRun(runId: string): Promise<{ warnings: number; errors: number }>
  setPayrollRunStatus(runId: string, status: PayrollRunStatus): Promise<PayrollRun>
  listAttendanceMonthlySummaries(): Promise<AttendanceMonthlySummary[]>
  saveAnnualLeaveBatch(rows:AnnualLeaveLedger[],reason:string):Promise<void>
  listAnnualLeaveLedgers(): Promise<AnnualLeaveLedger[]>
  listDailyWorkers(): Promise<DailyWorker[]>
  listDailyWorkRecords(): Promise<DailyWorkRecord[]>
  saveDailyWorkersBatch(workers:DailyWorker[]):Promise<void>
  upsertDailyWorker(worker: DailyWorker): Promise<DailyWorker>
  createDailyWorker(input: DailyWorkerInput): Promise<DailyWorker>
  deleteDailyWorker(workerId: string): Promise<void>
  saveDailyWorkRecordsBatch(records:DailyWorkRecord[]):Promise<void>
  upsertDailyWorkRecord(record: DailyWorkRecord): Promise<DailyWorkRecord>
  deleteDailyWorkRecord(recordId: string): Promise<void>
  resignationFiles():Promise<import('./resignation').Resignation[]>
  approveDeparture(input:import('./departure').Approval):Promise<void>
  saveResignation(record:import('./resignation').Resignation,expectedId?:string):Promise<void>
  saveRetirementBatch(rows:RetirementSettlement[],reason:string):Promise<void>
  saveYearEndBatch(rows:YearEndTaxCase[],reason:string):Promise<void>
  listRetirementSettlements(): Promise<RetirementSettlement[]>
  calculateRetirementSettlement(employmentId: string): Promise<RetirementSettlement>
  listYearEndTaxCases(): Promise<YearEndTaxCase[]>
  listPayrollItemMasters(): Promise<PayrollItemMaster[]>
  updatePayrollItemMaster(item: PayrollItemMaster): Promise<PayrollItemMaster>
}
