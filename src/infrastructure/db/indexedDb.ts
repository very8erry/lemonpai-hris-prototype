import {decemberClocks,decemberCases,premiumDemoKey} from '../../fixtures/decemberPremium'
import {codes,profileAt,departureFields,type Approval} from '../../modules/payroll/departure'
import {resignationPrefix,resignationKey,validateResignation,type Resignation} from '../../modules/payroll/resignation'
import {demoPayrollAmounts} from '../../fixtures/demoPayrollAmounts'
import { LetterRepository, checkBook, restoreBook } from '../../modules/contracts/repository'
import { seedDemoContractsIfEmpty } from '../../modules/contracts/demoSeed'
import {ReviewRepository,applyDelivered,verifyRecord,key as reviewKeyId,type RecordRow} from '../../modules/performance/repository'
import {terminationReview} from '../../modules/entitlements/model'
import {saveOffice,type Command} from './timeOffice'
import {empty} from '../../modules/entitlements/model'
import {guardPayments,payments,postUsage,withPayments,workKey} from '../../modules/entitlements/ledger'
import {wageStatementAudit} from '../../modules/payroll/wageStatementAudit'
import {editInsurance} from './insuranceRepository'
import {derivePremiumTime,weekOf,premiumSourceSignature,premiumRecordWindow} from '../../modules/attendance/premiumTime'
import {applyInsurance,resolveInsurance,qualificationWindow,beforeQualification} from '../../modules/payroll/insuranceQualification'
import {rebuildPolicyDemo} from './rebuildPolicyDemo'
import {resetScope} from './scopedReset'
import {saveWorkContract} from './contractRepository'
import {attendanceBasis,summaryWithBasis} from '../../modules/attendance/attendanceBasis'
import {resolveContract,contractHours} from '../../modules/attendance/workContract'
import {reopenPayroll,applyPaidCorrection} from './payrollCorrectionsRepository'
import {reviewRegistrationPolicy,validateWorkTerms} from '../../modules/core-hr/registrationPolicy'
import {companyRepairs,inspectIntegrity} from '../../domain/dataIntegrity'
import {issueSteps,validateIssueProgress} from '../../app/issueProgress'
import {seedIssueProgressDemo} from './issueProgressSeed'
import {validateDocumentReview} from '../../modules/payroll/yearEndDocuments'
import {documentTasks,projectWork,stripWorkflowState} from '../../modules/operations/planningReview'
import {proposeYear,proposeEvent,proposeSettings,proposePayDate,reviewChange,recordDelivery} from './planningRepository'
import {archivePolicy} from '../../modules/operations/policyReading'
import {adjacentCycles,generateWorkYear,payrollScheduleSettings,payrollChanges,applyPayrollChanges,defaultWorkSettings,validateWork,validDate,templateTask,workTemplates,type ScheduleSources} from '../../modules/operations/workSchedule'
import {oldDecemberPayroll,refreshSettlementPlan,DEMO_WORK_CUTOFF,DEMO_WORK_META_KEY,buildDemoUrgentEvents,buildCompletedLeaveIssues,completeWorkEventThroughCutoff,completeYearEndCasesThroughCutoff,completeRetirementsThroughCutoff} from '../../modules/operations/demoWorkCompletion'
import {initialWithholding} from '../../modules/payroll/withholdingForm'
import {nextBusinessDay} from '../../modules/operations/scheduleData'
import {seedStaffNotices} from './staffNoticesSeed'
import {seedEthicsCode} from './ethicsSeed'
import {seedWorkRules} from './workRulesSeed'
import {upgradeLemonOperations,seedLemonRetirement,repairLemonOccupationMapping} from './lemonUpgrade'
import {validateConnection} from '../../modules/recruiting/integrationValidation'
import {retirementByPlan} from '../../modules/payroll/retirementCalculation'
import {correctedDemoDay,repairDemoOperations,summaryFromDaily} from './operationsUpgrade'
import {operationStores,calendarSeed,validateOperation,exceptionEmployeeIds,issueForAttendance,dayPolicy,occupationCode,type OperationsData,type OperationStore,type CalendarEvent,type OccupationMapping} from '../../modules/operations/operations'
import {upgradeRecruiting,saveEvaluation,saveTemplate,saveOffer,decideCandidate,type OnboardingInput} from '../../modules/recruiting/evaluations'
import {selectionAuditChanges} from '../../modules/recruiting/selectionAudit'
import {reviewNames,demoNames,type EmployeeRegistration} from '../../modules/core-hr/nameValidation'
import {demoDay,scenarioIds,holidays2026} from '../../fixtures/scenarios'
import {simplifiedTax} from '../../modules/payroll/ntsTax'
import {recruitingSeed,type RecruitingState} from '../../modules/recruiting/recruiting'
import {standardFormula,validateItemCalculation} from '../../modules/payroll/itemCalculation'
import type {
  FilingFormValues,
  AttendanceDailyRecord,
  LeaveCase,
  Address,
  Assignment,
  AttendanceSetting,
  AttendanceMonthlySummary,
  AnnualLeaveLedger,
  AuditLog,
  BankAccount,
  CareerHistory,
  Certification,
  Company,
  CompensationSnapshot,
  DatabaseExport,
  Dependent,
  DependentInput,
  Education,
  EmployeeMasterDetail,
  EmployeeSkill,
  EmployeeView,
  Employment,
  ManagerRelationship,
  MilitaryServiceProfile,
  ManagerRelationshipInput,
  Organization,
  PayrollDependentInfo,
  PayrollEntry,
  PayrollEntryInput,
  PayrollResult,
  PayrollRun,
  PayrollRunInput,
  PayrollRunStatus,
  PayrollItemMaster,
  Person,
  DailyWorker,
  DailyWorkerInput,
  DailyWorkRecord,
  RetirementSettlement,
  YearEndTaxCase,
  PersonnelActionInput,
  PersonnelEvent,
  ResumeDocument,
  SeedBundle,
  SocialInsuranceProfile,
  TaxProfile,
  Visa,
  WorkSchedule,
} from '../../domain/types'
import {defaultCompanyInfo,defaultSettlements,seoulDate,type CompanyInfo,type SettlementSetting} from '../../modules/payroll/companyInfo'
import {comwelNationalityName,normalizeStayCode} from '../../modules/operations/comwelCodes'
import {calculateDailyWorkRecord,dailyPayment} from '../../modules/payroll/dailyWorkerRules'
import { extraItems } from '../../modules/payroll/itemDefaults'
import { calculateAttendanceDay } from '../../modules/attendance/timeRules'
import { createSeedBundle } from '../../fixtures/seed'
import type { HrRepository } from '../repositories/hrRepository'
import type { PayrollRepository } from '../../modules/payroll/payrollRepository'
import { calculatePayrollEntry, PAYROLL_RULE_VERSION } from '../../modules/payroll/payrollRules'
import { DB_NAME, DB_VERSION, SCHEMA_VERSION, SEED_VERSION, STORES, type StoreName } from './config'
import { requestToPromise, transactionDone as txDone } from './idbUtils'
import { isDatabaseSeeded, markCurrentDbVersion, readTransientV032Bundle, runDataMigrations, runSeedMigrations, upgradeDatabaseStructure } from './migrations'

let sharedOpenPromise: Promise<IDBDatabase> | null = null

function openSharedDatabase(): Promise<IDBDatabase> {
  if (sharedOpenPromise) return sharedOpenPromise

  sharedOpenPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    let blocked = false

    request.onupgradeneeded = (event) => {
      upgradeDatabaseStructure(request.result, request.transaction!, event.oldVersion)
    }

    request.onblocked = () => {
      blocked = true
      reject(new Error('데이터베이스 업그레이드가 다른 탭의 이전 연결에 의해 차단되었습니다. 이 앱의 다른 localhost 탭을 닫은 뒤 새로고침하세요. 데이터 삭제는 필요하지 않습니다.'))
    }

    request.onerror = () => reject(request.error ?? new Error('IndexedDB를 열 수 없습니다.'))

    request.onsuccess = () => {
      const db = request.result
      if (blocked) {
        db.close()
        return
      }
      db.onversionchange = () => {
        db.close()
        sharedOpenPromise = null
      }
      db.onclose = () => {
        sharedOpenPromise = null
      }
      resolve(db)
    }
  }).catch((error) => {
    sharedOpenPromise = null
    throw error
  })

  return sharedOpenPromise
}

function dayBefore(date: string): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - 1)
  return d.toISOString().slice(0, 10)
}

function today(): string {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function inEffect(start: string, end: string | null, date: string): boolean {
  return start <= date && (end === null || end >= date)
}

function monthStart(period: string): string { return `${period}-01` }
function monthEnd(period: string): string {
  const [year,month] = period.split('-').map(Number)
  return new Date(Date.UTC(year,month,0)).toISOString().slice(0,10)
}
export function calendarProration(hireDate: string, terminationDate: string | null, period: string): number {
  const start = monthStart(period); const end = monthEnd(period)
  const activeStart = hireDate > start ? hireDate : start
  const activeEnd = terminationDate && terminationDate < end ? terminationDate : end
  if (activeStart > activeEnd) return 0
  const daysInMonth = Number(end.slice(8,10))
  const startDay = Number(activeStart.slice(8,10)); const endDay = Number(activeEnd.slice(8,10))
  return Math.max(0, Math.min(1, (endDay - startDay + 1) / daysInMonth))
}

export class IndexedDbHrRepository implements HrRepository, PayrollRepository {
  private db: IDBDatabase | null = null
  private initializePromise: Promise<void> | null = null

  initialize(): Promise<void> {
    if (!this.initializePromise) {
      this.initializePromise = this.initializeOnce().catch((error) => {
        this.db = null
        this.initializePromise = null
        throw error
      })
    }
    return this.initializePromise
  }

  private async initializeOnce(): Promise<void> {
    this.db = await openSharedDatabase()

    if (!(await isDatabaseSeeded(this.db))) {
      const transientV032 = await readTransientV032Bundle()
      await this.seed(transientV032 ?? createSeedBundle())
      if (transientV032) {
        await this.put(STORES.auditLogs, {
          id: `AUD-RECOVER-${crypto.randomUUID()}`,
          occurredAt: new Date().toISOString(),
          actor: 'SYSTEM',
          action: 'RECOVER_TRANSIENT_DATABASE',
          entityType: 'DATABASE',
          entityId: transientV032.company.id,
          detail: 'V0.3.2 임시 데이터베이스의 데이터를 canonical IndexedDB로 복구했습니다.',
        } satisfies AuditLog)
      }
    } else {
      await runDataMigrations(this.db)
      await runSeedMigrations(this.db)
      await markCurrentDbVersion(this.db)
    }


    await this.repairEmploymentCompanies()
    await this.persistSelectionUpgrade()
    await this.initializeOperations()
    await seedEthicsCode(this.requireDb())
    await upgradeLemonOperations(this.requireDb(),await this.listEmployees());await repairLemonOccupationMapping(this.requireDb(),await this.listEmployees());await seedWorkRules(this.requireDb());await seedStaffNotices(this.requireDb());await seedIssueProgressDemo(this.requireDb())
    await this.initializeRequestedV078()
    await this.ensureComwelDailyDemo()
    await this.applyDueEvents()
  }

  async integrityFindings(){return inspectIntegrity((await this.exportDatabase()).data)}
  private async repairEmploymentCompanies(){
    const names=[STORES.company,STORES.persons,STORES.employments,STORES.organizations,STORES.assignments,STORES.auditLogs];
    const tx=this.requireDb().transaction(names,'readwrite'),done=txDone(tx);
    try{
      const [companies,persons,employments,organizations,assignments]=await Promise.all(names.slice(0,5).map(n=>requestToPromise(tx.objectStore(n).getAll())));
      const data={company:companies[0],persons,employments,organizations,assignments};
      const repairs=companies.length===1?companyRepairs(data):[];
      for(const row of repairs){tx.objectStore(STORES.employments).put(row);tx.objectStore(STORES.auditLogs).put({id:crypto.randomUUID(),occurredAt:new Date().toISOString(),actor:'SYSTEM',action:'REPAIR_EMPLOYMENT_COMPANY',entityType:'EMPLOYMENT',entityId:row.id,detail:'전체 조직 이력의 회사 소속 일치 확인 후 누락 회사 ID 보완'})}
      for(const row of employments.filter(e=>!e.companyId&&!repairs.some(r=>r.id===e.id))){
        const id='COMPANY-REVIEW-'+row.id;
        if(!await requestToPromise(tx.objectStore(STORES.auditLogs).get(id)))tx.objectStore(STORES.auditLogs).add({id,occurredAt:new Date().toISOString(),actor:'SYSTEM',action:'REVIEW_EMPLOYMENT_COMPANY',entityType:'EMPLOYMENT',entityId:row.id,detail:'회사 소속 근거 부족 또는 충돌: 원본 보존, 수동 검토 필요'});
      }
      await done
    }catch(error){try{tx.abort()}catch{}await done.catch(()=>{});throw error}
  }
  private async initializeRequestedV078(){
    if(await this.getOne(STORES.meta,'requestedV078'))return;
    const company=await this.getCompany(),info=await this.companyInfo(),persons=await this.getAll<Person>(STORES.persons),tx=this.requireDb().transaction([STORES.company,STORES.persons,STORES.calendarEvents,STORES.meta],'readwrite'),done=txDone(tx);
    tx.objectStore(STORES.company).put({...company,reportingInfo:{...info,email:'lemonpai314@lemonpai314.com',industrialAccidentEmployerRate:info.industrialAccidentEmployerRate??0.66,employmentInsuranceEmployerAdditionalRate:info.employmentInsuranceEmployerAdditionalRate??0.65}});
    for(const person of persons)if(person.email)tx.objectStore(STORES.persons).put({...person,email:person.email.split('@')[0]+'@lemonpai314.com'});
    for(const event of calendarSeed().filter(e=>e.id.startsWith('CAL-FOUNDING-')))tx.objectStore(STORES.calendarEvents).put(event);
    tx.objectStore(STORES.meta).put({id:'requestedV078',value:'1'});await done;
  }
  private async ensureDailySlipSample(multi=false){
    const suffix=multi?'0028':'0027'
    const key=multi?'dailyBatchSample202612':'dailyStatementSample202612'
    if(await this.getOne(STORES.meta,key))return
    const tx=this.requireDb().transaction([STORES.company,STORES.meta,STORES.persons,STORES.dailyWorkers,STORES.dailyWorkRecords,STORES.payrollItemMasters],'readwrite')
    const done=txDone(tx),meta=tx.objectStore(STORES.meta),workers=tx.objectStore(STORES.dailyWorkers)
    const people=tx.objectStore(STORES.persons),records=tx.objectStore(STORES.dailyWorkRecords)
    const company=(await requestToPromise<Company[]>(tx.objectStore(STORES.company).getAll()))[0]
    const id='DW-'+suffix,personId='PER-'+id,day=multi?'2026-12-07':'2026-12-17'
    if(company?.id!=='DEMO-CO-001'||company.dailyClosed?.['2026-12']||await requestToPromise(meta.get('importedData'))||
      await requestToPromise(meta.get(key))||await requestToPromise(people.get(personId))||
      (await requestToPromise<DailyWorker[]>(workers.getAll())).some(w=>w.id===id||w.workerNumber==='D'+suffix||w.personId===personId)||
      (await requestToPromise<DailyWorkRecord[]>(records.getAll())).some(r=>r.dailyWorkerId===id||r.id.startsWith('DWR-'+id+'-')))return done
    const seed=createSeedBundle(),name=multi?'김다온':'윤하람'
    const worker:DailyWorker={...seed.dailyWorkers.find(w=>w.id==='DW-0025')!,id,personId,workerNameSnapshot:name,workerNumber:'D'+suffix,
      dailyRate:multi?170000:250000,startDate:day,accountNumberMasked:'DW-****-0'+suffix,
      employmentInsuranceQualification:{status:'ELIGIBLE',from:day,to:null,reason:'일용직 공제 실습',payment:'NORMAL'}}
    const items=await requestToPromise<PayrollItemMaster[]>(tx.objectStore(STORES.payrollItemMasters).getAll())
    const rows=(multi?[day,'2026-12-10','2026-12-15']:[day]).map(d=>calculateDailyWorkRecord(worker,d,8,'일용직 공제 실습',{},items))
    if(rows.some(r=>r.insuranceErrors?.length))return done
    people.add({...seed.persons.find(p=>p.id==='PER-DW-0025')!,id:personId,fullName:name,englishName:multi?'Kim Da-on':'Yun Ha-ram',
      syntheticIdentifier:'SYN-DW-0'+suffix,mobile:'010-7777-'+suffix,email:'daily'+suffix+'@example.invalid'})
    workers.add(worker)
    for(const row of dailyPayment(rows,multi?'2026-12-24':day))records.add({...row,startTime:'09:00',endTime:'18:00',breakStart:'12:00',breakMinutes:60})
    meta.add({id:key,value:true})
    await done
  }

  private async ensureComwelDailyDemo(){
    if(await this.getOne(STORES.meta,'comwelDailyDemo202612')||await this.getOne(STORES.meta,'importedData'))return;
    const company=await this.getCompany();
    if(!company.id.startsWith('DEMO'))return;
    const seed=createSeedBundle();
    const demoWorkers=seed.dailyWorkers.filter(w=>w.id==='DW-0025'||w.id==='DW-0026');
    const demoPersons=seed.persons.filter(p=>p.id==='PER-DW-0025'||p.id==='PER-DW-0026');
    const demoRecords=seed.dailyWorkRecords.filter(r=>r.dailyWorkerId==='DW-0025'||r.dailyWorkerId==='DW-0026');
    const tx=this.requireDb().transaction([STORES.persons,STORES.dailyWorkers,STORES.dailyWorkRecords,STORES.meta],'readwrite'),done=txDone(tx);
    for(const p of demoPersons){if(!await requestToPromise(tx.objectStore(STORES.persons).get(p.id)))tx.objectStore(STORES.persons).put(p)}
    for(const w of demoWorkers){if(!await requestToPromise(tx.objectStore(STORES.dailyWorkers).get(w.id)))tx.objectStore(STORES.dailyWorkers).put(w)}
    for(const r of demoRecords){if(!await requestToPromise(tx.objectStore(STORES.dailyWorkRecords).get(r.id)))tx.objectStore(STORES.dailyWorkRecords).put(r)}
    tx.objectStore(STORES.meta).put({id:'comwelDailyDemo202612',value:'1'});
    await done;
  }
  async saveResume(employmentId:string,file:import('../../domain/attachments').StoredFile):Promise<void>{if(!await this.getEmployee(employmentId))throw new Error('직원을 찾을 수 없습니다.');if(file.size>10*1024*1024||!file.dataUrl.startsWith('data:'))throw new Error('첨부파일을 확인하세요.');const resumes=(await this.getAll<ResumeDocument>(STORES.resumes)).filter(r=>r.employmentId===employmentId),row:ResumeDocument={id:crypto.randomUUID(),employmentId,fileName:file.name,version:Math.max(0,...resumes.map(r=>r.version))+1,uploadedAt:new Date().toISOString(),uploadedBy:'HR_ADMIN',status:'CURRENT',storedFile:file};const tx=this.requireDb().transaction([STORES.resumes,STORES.auditLogs],'readwrite'),done=txDone(tx);resumes.filter(r=>r.status==='CURRENT').forEach(r=>tx.objectStore(STORES.resumes).put({...r,status:'ARCHIVED'}));tx.objectStore(STORES.resumes).put(row);tx.objectStore(STORES.auditLogs).put({id:crypto.randomUUID(),occurredAt:row.uploadedAt,actor:'HR_ADMIN',action:'UPLOAD_RESUME',entityType:'RESUME',entityId:row.id,detail:JSON.stringify({employmentId,fileName:file.name,size:file.size,version:row.version})});await done}
  async editMaster(input:import('../../domain/masterEdit').MasterEdit):Promise<void>{
    if(!input.reason.trim())throw new Error('수정 사유가 필요합니다.');const detail=await this.getEmployeeMaster(input.employmentId);if(!detail)throw new Error('직원을 찾을 수 없습니다.');const {masterFields}=await import('../../domain/masterEdit');const fields:readonly string[]=masterFields[input.section];if(!fields||Object.keys(input.values).some(k=>!fields.includes(k)))throw new Error('수정할 수 없는 필드입니다.');if(input.section==='insurance')return editInsurance(this.requireDb(),input);const old=input.section==='occupation'?detail.assignmentHistory.find(a=>!a.effectiveTo):input.section==='person'?detail.person:input.section==='employment'?await this.getOne<Employment>(STORES.employments,input.employmentId):input.section==='address'?detail.address:input.section==='bank'?detail.bankAccounts.find(r=>!r.effectiveEndDate&&r.isPayrollAccount):input.section==='tax'?detail.taxProfile:detail.socialInsuranceProfile;if(!old)throw new Error('현재 원천정보가 없습니다. 해당 등록 기능을 먼저 사용하세요.');const next={...old,...input.values} as Record<string,unknown>;for(const [key,value]of Object.entries(input.values)){if((typeof (old as unknown as Record<string,unknown>)[key]==='boolean'||['longTermCareReduction','healthDependentRegistered','basicLivelihoodReduction'].includes(key))&&typeof value!=='boolean')throw new Error('참/거짓 값을 확인하세요.')}if(input.section==='person'&&(!String(next.fullName).trim()||!['M','F'].includes(String(next.gender))))throw new Error('이름·성별 값을 확인하세요.');if(input.section==='employment'&&(!/^\d{4}-\d{2}-\d{2}$/.test(String(next.hireDate))||next.terminationDate&&String(next.terminationDate)<String(next.hireDate)))throw new Error('입사·퇴사일을 확인하세요.');if(input.section==='occupation'&&'occupationCode' in input.values){const code=String(next.occupationCode??'').trim();if(code&&!/^\d{3}$/.test(code))throw new Error('신고 직종코드는 3자리입니다.');next.occupationCode=code;next.occupationCodeManual=!!code;next.occupationCodeSource=code?'직원 원천정보':'직종 매핑';}const store=input.section==='occupation'?STORES.assignments:input.section==='person'?STORES.persons:input.section==='employment'?STORES.employments:input.section==='address'?STORES.addresses:input.section==='bank'?STORES.bankAccounts:input.section==='tax'?STORES.taxProfiles:STORES.socialInsuranceProfiles;const tx=this.requireDb().transaction([store,STORES.auditLogs],'readwrite'),done=txDone(tx);tx.objectStore(store).put(next);tx.objectStore(STORES.auditLogs).put({id:crypto.randomUUID(),occurredAt:new Date().toISOString(),actor:'HR_ADMIN',action:'EDIT_EMPLOYEE_MASTER',entityType:input.section,entityId:old.id,detail:JSON.stringify({reason:input.reason,before:old,after:next})});await done
  }
  async savePersonNames(id:string,names:{fullName:string;englishName:string;hanjaName:string},reviewed:boolean){
    const check=reviewNames(names.fullName,names.englishName,names.hanjaName);if(check.errors.length||check.warnings.length&&!reviewed)throw new Error([...check.errors,...check.warnings].join(' '));
    const person=await this.getOne<Person>(STORES.persons,id);if(!person)throw new Error('직원을 찾을 수 없습니다.');
    const tx=this.requireDb().transaction([STORES.persons,STORES.auditLogs],'readwrite');const done=txDone(tx);tx.objectStore(STORES.persons).put({...person,...names,fullName:names.fullName.trim()});tx.objectStore(STORES.auditLogs).put({id:crypto.randomUUID(),occurredAt:new Date().toISOString(),actor:'HR_ADMIN',action:'UPDATE_PERSON_NAMES',entityType:'PERSON',entityId:id,detail:'성명·영문명·한자명 검토 및 저장'});await done;
  }
  async registerEmployee(input:EmployeeRegistration){
    const workTerms=validateWorkTerms(input);
    const check=reviewNames(input.fullName,input.englishName,input.hanjaName);if(check.errors.length||check.warnings.length&&!input.nameReviewed)throw new Error([...check.errors,...check.warnings].join(' '));
    if(!input.employeeNumber.trim()||!input.birthDate||!input.hireDate||input.birthDate>=input.hireDate||!Number.isFinite(input.annualSalary)||input.annualSalary<=0)throw new Error('사번·생년월일·입사일·연봉을 확인하세요.');
    if(!!input.bankName!==!!input.accountNumberMasked)throw new Error('은행과 실습용 계좌를 함께 입력하세요.');
    const id='EMPLOY-'+crypto.randomUUID(),personId='PER-'+crypto.randomUUID(),stamp=new Date().toISOString();
    const person:Person={id:personId,fullName:input.fullName.trim(),englishName:input.englishName.trim(),hanjaName:input.hanjaName.trim(),birthDate:input.birthDate,gender:input.gender,domesticForeignType:'DOMESTIC',nationality:'대한민국',reportingNationality:'대한민국',syntheticIdentifier:'SYN-'+crypto.randomUUID(),profileImageUrl:null,mobile:input.mobile,phone:'',email:'',emergencyContactName:'',emergencyContactPhone:'',emergencyContactRelation:''};
    const tx=this.requireDb().transaction([STORES.company,STORES.organizations,STORES.persons,STORES.employments,STORES.assignments,STORES.compensations,STORES.bankAccounts,STORES.auditLogs,STORES.workSchedules,STORES.attendanceSettings,STORES.policyDocuments],'readwrite'),done=txDone(tx);
    try {
    const companies=await requestToPromise(tx.objectStore(STORES.company).getAll()) as Company[];
    const organization=await requestToPromise(tx.objectStore(STORES.organizations).get(input.organizationId)) as Organization|undefined;
    const company=companies.find(c=>c.id===organization?.companyId);
    if(!organization||!company)throw new Error('조직의 회사 소속을 확인하세요.');
    const employments=await requestToPromise(tx.objectStore(STORES.employments).getAll()) as Employment[];
    if(employments.some(e=>e.employeeNumber.trim()===input.employeeNumber.trim()))throw new Error('이미 등록된 사번입니다.');
    const documents=await requestToPromise<import('../../modules/operations/operations').PolicyDocument[]>(tx.objectStore(STORES.policyDocuments).getAll());
    const policy=reviewRegistrationPolicy(input,documents);
    if(policy.warnings.length&&(!input.policyReviewReason?.trim()||input.policyReviewSignature!==policy.signature))throw new Error(policy.warnings.join(' / ')+' · 공지 원문과 예외 사유를 확인하세요.');
    const scheduleId='WS-'+id;
    tx.objectStore(STORES.workSchedules).add({id:scheduleId,name:'등록 근로계약',timezone:'Asia/Seoul',workDays:['MON','TUE','WED','THU','FRI'],startTime:workTerms.startTime,endTime:workTerms.endTime,breakMinutes:workTerms.breakMinutes} satisfies WorkSchedule);
    tx.objectStore(STORES.attendanceSettings).add({id:'ATTSET-'+id,employmentId:id,workScheduleId:scheduleId,timezone:'Asia/Seoul',attendancePin:'',badgeId:'',rfidId:'',ordinaryMonthlyHours:workTerms.ordinaryMonthlyHours,policyReview:{sources:policy.sources,signature:policy.signature,reason:input.policyReviewReason??'',reviewedAt:stamp}} satisfies AttendanceSetting);
    tx.objectStore(STORES.persons).add(person);tx.objectStore(STORES.employments).add({id,personId,companyId:company.id,employeeNumber:input.employeeNumber.trim(),hireDate:input.hireDate,terminationDate:null,employmentType:'REGULAR',status:input.hireDate>stamp.slice(0,10)?'PRE_HIRE':'ACTIVE'} satisfies Employment);
    tx.objectStore(STORES.assignments).add({id:crypto.randomUUID(),employmentId:id,organizationId:input.organizationId,grade:input.grade,title:'팀원',job:input.job,workLocation:'본사',effectiveFrom:input.hireDate,effectiveTo:null} satisfies Assignment);tx.objectStore(STORES.compensations).add({id:crypto.randomUUID(),employmentId:id,annualSalary:input.annualSalary,effectiveFrom:input.hireDate,effectiveTo:null} satisfies CompensationSnapshot);
    if(input.bankName)tx.objectStore(STORES.bankAccounts).put({id:crypto.randomUUID(),employmentId:id,bankName:input.bankName,accountNumberMasked:input.accountNumberMasked,accountHolder:input.fullName.trim(),isPayrollAccount:true,effectiveStartDate:input.hireDate,effectiveEndDate:null});
    tx.objectStore(STORES.auditLogs).put({id:crypto.randomUUID(),occurredAt:stamp,actor:'HR_ADMIN',action:'REGISTER_EMPLOYEE',entityType:'EMPLOYMENT',entityId:id,detail:'직원 기본정보·조직·연봉 등록'});await done;return id;
    }catch(error){try{tx.abort()}catch{}await done.catch(()=>{});throw error}
  }

  private requireDb(): IDBDatabase {
    if (!this.db) throw new Error('Repository is not initialized')
    return this.db
  }

  private async indexedRows<T>(storeName:StoreName,indexName:string,key:IDBValidKey):Promise<T[]>{
    const tx=this.requireDb().transaction(storeName,'readonly')
    return requestToPromise(tx.objectStore(storeName).index(indexName).getAll(key)) as Promise<T[]>
  }
  private async getAll<T>(storeName: StoreName): Promise<T[]> {
    const db = this.requireDb()
    const tx = db.transaction(storeName, 'readonly')
    const done = txDone(tx)
    const data = await requestToPromise(tx.objectStore(storeName).getAll())
    await done
    return data as T[]
  }

  private async getOne<T>(storeName: StoreName, id: string): Promise<T | undefined> {
    const db = this.requireDb()
    const tx = db.transaction(storeName, 'readonly')
    const done = txDone(tx)
    const data = await requestToPromise(tx.objectStore(storeName).get(id))
    await done
    return data as T | undefined
  }

  private async put(storeName: StoreName, value: unknown): Promise<void> {
    const db = this.requireDb()
    const tx = db.transaction(storeName, 'readwrite')
    const done = txDone(tx)
    tx.objectStore(storeName).put(value)
    await done
  }

  private async deleteOne(storeName: StoreName, id: string): Promise<void> {
    const db = this.requireDb()
    const tx = db.transaction(storeName, 'readwrite')
    const done = txDone(tx)
    tx.objectStore(storeName).delete(id)
    await done
  }

  private async seed(bundle: SeedBundle): Promise<void> {
    const db = this.requireDb()
    const names = Object.values(STORES)
    const tx = db.transaction(names, 'readwrite')
    const done = txDone(tx)
    try {
    const files=bundle.resignations??[]
    if(!Array.isArray(files)||new Set(files.map(resignationKey)).size!==files.length)throw new Error('사직서 백업 형식 또는 중복을 확인하세요.')
    // Preserve archived evidence when HR has corrected the exit date. Only the exact dated key is displayed.
    for(const file of files)validateResignation(file,bundle.employments.find(e=>e.id===file.employmentId),true)
    if(bundle.employmentLetters!==undefined)checkBook(bundle.employmentLetters,bundle)
    if(bundle.performance?.length)verifyRecord(bundle.performance,bundle.company.id)
    names.forEach((name) => tx.objectStore(name).clear())
    for(const file of files)tx.objectStore(STORES.meta).put({id:resignationKey(file),value:file})
    if(bundle.employmentLetters)restoreBook(tx.objectStore(STORES.meta),bundle.employmentLetters)
    if(bundle.performance?.length)tx.objectStore(STORES.meta).put(bundle.performance[0])

    tx.objectStore(STORES.company).put(bundle.company)
    bundle.organizations.forEach((v) => tx.objectStore(STORES.organizations).put(v))
    bundle.persons.forEach((v) => tx.objectStore(STORES.persons).put(v))
    bundle.addresses.forEach((v) => tx.objectStore(STORES.addresses).put(v))
    bundle.dependents.forEach((v) => tx.objectStore(STORES.dependents).put(v))
    bundle.visas.forEach((v) => tx.objectStore(STORES.visas).put(v))
    bundle.bankAccounts.forEach((v) => tx.objectStore(STORES.bankAccounts).put(v))
    bundle.employments.forEach((v) => tx.objectStore(STORES.employments).put(v))
    bundle.assignments.forEach((v) => tx.objectStore(STORES.assignments).put(v))
    bundle.compensations.forEach((v) => tx.objectStore(STORES.compensations).put(v))
    bundle.taxProfiles.forEach((v) => tx.objectStore(STORES.taxProfiles).put(v))
    bundle.socialInsuranceProfiles.forEach((v) => tx.objectStore(STORES.socialInsuranceProfiles).put(v))
    bundle.militaryServiceProfiles.forEach((v) => tx.objectStore(STORES.militaryServiceProfiles).put(v))
    bundle.educations.forEach((v) => tx.objectStore(STORES.educations).put(v))
    bundle.careers.forEach((v) => tx.objectStore(STORES.careers).put(v))
    bundle.certifications.forEach((v) => tx.objectStore(STORES.certifications).put(v))
    bundle.skills.forEach((v) => tx.objectStore(STORES.skills).put(v))
    bundle.resumes.forEach((v) => tx.objectStore(STORES.resumes).put(v))
    bundle.workSchedules.forEach((v) => tx.objectStore(STORES.workSchedules).put(v))
    bundle.attendanceSettings.forEach((v) => tx.objectStore(STORES.attendanceSettings).put(v))
    bundle.managerRelationships.forEach((v) => tx.objectStore(STORES.managerRelationships).put(v))
    bundle.personnelEvents.forEach((v) => tx.objectStore(STORES.personnelEvents).put(v))
    bundle.auditLogs.forEach((v) => tx.objectStore(STORES.auditLogs).put(v))
    bundle.payrollRuns.forEach((v) => tx.objectStore(STORES.payrollRuns).put(v))
    bundle.payrollEntries.forEach((v) => tx.objectStore(STORES.payrollEntries).put(v))
    bundle.payrollResults.forEach((v) => tx.objectStore(STORES.payrollResults).put(v))
    bundle.attendanceMonthlySummaries.forEach((v) => tx.objectStore(STORES.attendanceMonthlySummaries).put(v))
    bundle.annualLeaveLedgers.forEach((v) => tx.objectStore(STORES.annualLeaveLedgers).put(v))
    bundle.dailyWorkers.forEach((v) => tx.objectStore(STORES.dailyWorkers).put(v))
    bundle.dailyWorkRecords.forEach((v) => tx.objectStore(STORES.dailyWorkRecords).put(v))
    bundle.retirementSettlements.forEach((v) => tx.objectStore(STORES.retirementSettlements).put(v))
    bundle.yearEndTaxCases.forEach((v) => tx.objectStore(STORES.yearEndTaxCases).put(v))
    bundle.payrollItemMasters.forEach((v) => tx.objectStore(STORES.payrollItemMasters).put(v))
    ;(bundle.attendanceDailyRecords??[]).forEach(v=>tx.objectStore(STORES.attendanceDailyRecords).put(v))
    ;(bundle.leaveCases??[]).forEach(v=>tx.objectStore(STORES.leaveCases).put(v))
    ;(bundle.payrollSettingsHistory??[]).forEach(v=>tx.objectStore(STORES.payrollSettingsHistory).put(v))
    for(const name of operationStores)(bundle[name]??[]).forEach(v=>tx.objectStore(STORES[name]).put(v))
    tx.objectStore(STORES.meta).put({ id: 'dbVersion' , value: String(DB_VERSION) })
    tx.objectStore(STORES.meta).put({ id: 'seedVersion', value: String(SEED_VERSION) })
    tx.objectStore(STORES.meta).put({ id: 'schemaVersion', value: String(SCHEMA_VERSION) })
    await done
    } catch (error) {
      try { tx.abort() } catch {}
      await done.catch(() => {})
      throw error
    }
  }

  letters(){return new LetterRepository(this.requireDb())}
  performance(){return new ReviewRepository(this.requireDb(),(input,link)=>this.createPersonnelAction(input,link))}
  async office(){return (await this.getCompany()).timeOffice??empty()}
  changeOffice(cmd:Command){return saveOffice(this.requireDb(),cmd)}
  async getCompany(): Promise<Company> {
    const all = await this.getAll<Company>(STORES.company)
    if (!all[0]) throw new Error('Company data is missing')
    return all[0]
  }

  private async employeeViews(): Promise<EmployeeView[]> {
    const [persons, addresses, bankAccounts, employments, assignments, compensations, orgs] = await Promise.all([
      this.getAll<Person>(STORES.persons), this.getAll<Address>(STORES.addresses), this.getAll<BankAccount>(STORES.bankAccounts),
      this.getAll<Employment>(STORES.employments), this.getAll<Assignment>(STORES.assignments),
      this.getAll<CompensationSnapshot>(STORES.compensations), this.getAll<Organization>(STORES.organizations),
    ])
    const departures=new Map((await this.resignationFiles()).map(r=>[resignationKey(r),r]))
    const insuranceProfiles=await this.getAll<SocialInsuranceProfile>(STORES.socialInsuranceProfiles);const reporting=await this.companyInfo(),mappings=await this.getAll<OccupationMapping>(STORES.occupationCodeMappings);
    const pMap = new Map(persons.map((p) => [p.id, p]))
    const oMap = new Map(orgs.map((o) => [o.id, o]))
    const currentAddress = new Map<string, Address>()
    addresses.filter((a) => a.effectiveEndDate === null).forEach((a) => currentAddress.set(a.personId, a))
    const currentBank = new Map<string, BankAccount>()
    bankAccounts.filter((b) => b.effectiveEndDate === null && b.isPayrollAccount).forEach((b) => currentBank.set(b.employmentId, b))
    const asOfToday = seoulDate()
    const currentAssignment = new Map<string, Assignment>()
    const currentComp = new Map<string, CompensationSnapshot>()
    for (const emp of employments) {
      const empAssigns = assignments.filter((a) => a.employmentId === emp.id)
      const activeAssign =
        empAssigns
          .filter((a) => a.effectiveFrom <= asOfToday && (a.effectiveTo === null || a.effectiveTo >= asOfToday))
          .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))[0] ??
        empAssigns.find((a) => a.effectiveTo === null)
      if (activeAssign) currentAssignment.set(emp.id, activeAssign)

      const empComps = compensations.filter((c) => c.employmentId === emp.id)
      const activeComp =
        empComps
          .filter((c) => c.effectiveFrom <= asOfToday && (c.effectiveTo === null || c.effectiveTo >= asOfToday))
          .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))[0] ??
        empComps.find((c) => c.effectiveTo === null)
      if (activeComp) currentComp.set(emp.id, activeComp)
    }

    return employments.flatMap((employment) => {
      const person = pMap.get(employment.personId)
      const assignment = currentAssignment.get(employment.id)
      const comp = currentComp.get(employment.id)
      if (!person || !assignment || !comp) return []
      const address = currentAddress.get(person.id)
      const bank = currentBank.get(employment.id)
      return [{
        employmentId:employment.id, personId:person.id, employeeNumber:employment.employeeNumber, name:person.fullName,
        englishName:person.englishName, birthDate:person.birthDate, gender:person.gender,
        domesticForeignType:person.domesticForeignType, nationality:person.nationality, mobile:person.mobile, email:person.email,
        address:address ? `${address.addressLine1} ${address.addressLine2}` : '-', syntheticIdentifier:person.syntheticIdentifier,
        bankName:bank?.bankName ?? '-', bankAccount:bank?.accountNumberMasked ?? '-', hireDate:employment.hireDate,
        ...departureFields(employment.terminationDate?departures.get(resignationKey({employmentId:employment.id,terminationDate:employment.terminationDate})):undefined,profileAt(insuranceProfiles,employment.id,employment.terminationDate||seoulDate())),terminationDate:employment.terminationDate, employmentType:employment.employmentType, status:employment.status,
        organizationId:assignment.organizationId, organizationName:oMap.get(assignment.organizationId)?.name ?? '미지정',
        occupationCode:occupationCode(mappings,seoulDate(),assignment.organizationId,assignment.job,reporting.occupationCode,assignment.occupationCodeManual?assignment.occupationCode:undefined),occupationCodeManual:assignment.occupationCodeManual,grade:assignment.grade, title:assignment.title, job:assignment.job, workLocation:assignment.workLocation,
        annualSalary:comp.annualSalary,
      }]
    })
  }

  async listEmployees(): Promise<EmployeeView[]> {
    await this.initializeRequestedV078()
    await this.applyDueEvents()
    return (await this.employeeViews()).sort((a,b) => a.employeeNumber.localeCompare(b.employeeNumber))
  }

  async getEmployee(employmentId: string): Promise<EmployeeView | null> {
    await this.initializeRequestedV078()
    await this.applyDueEvents()
    return (await this.employeeViews()).find((row) => row.employmentId === employmentId) ?? null
  }

  async getEmployeeMaster(employmentId: string): Promise<EmployeeMasterDetail | null> {
    await this.initializeRequestedV078()
    await this.applyDueEvents()
    const employee = await this.getEmployee(employmentId)
    if (!employee) return null
    const person = await this.getOne<Person>(STORES.persons, employee.personId)
    if (!person) return null
    const [addresses, dependents, visas, bankAccounts, taxProfiles, insuranceProfiles, militaryProfiles, educations, careers, certifications, skills, resumes, attendanceSettings, schedules, relationships, assignments, compensations, personnelEvents] = await Promise.all([
      this.getAll<Address>(STORES.addresses), this.getAll<Dependent>(STORES.dependents), this.getAll<Visa>(STORES.visas),
      this.getAll<BankAccount>(STORES.bankAccounts), this.getAll<TaxProfile>(STORES.taxProfiles), this.getAll<SocialInsuranceProfile>(STORES.socialInsuranceProfiles), this.getAll<MilitaryServiceProfile>(STORES.militaryServiceProfiles),
      this.getAll<Education>(STORES.educations), this.getAll<CareerHistory>(STORES.careers), this.getAll<Certification>(STORES.certifications),
      this.getAll<EmployeeSkill>(STORES.skills), this.getAll<ResumeDocument>(STORES.resumes), this.getAll<AttendanceSetting>(STORES.attendanceSettings),
      this.getAll<WorkSchedule>(STORES.workSchedules), this.getAll<ManagerRelationship>(STORES.managerRelationships), this.getAll<Assignment>(STORES.assignments),
      this.getAll<CompensationSnapshot>(STORES.compensations), this.getAll<PersonnelEvent>(STORES.personnelEvents),
    ])
    const address = addresses.find((v) => v.personId === person.id && v.effectiveEndDate === null) ?? null
    const attendanceSetting = attendanceSettings.find((v) => v.employmentId === employmentId) ?? null
    return {
      employee, person, address,
      dependents:dependents.filter((v) => v.employmentId===employmentId).sort((a,b)=>a.relation.localeCompare(b.relation,'ko')),
      visas:visas.filter((v)=>v.employmentId===employmentId).sort((a,b)=>b.effectiveStartDate.localeCompare(a.effectiveStartDate)),
      bankAccounts:bankAccounts.filter((v)=>v.employmentId===employmentId).sort((a,b)=>b.effectiveStartDate.localeCompare(a.effectiveStartDate)),
      taxProfile:taxProfiles.find((v)=>v.employmentId===employmentId && v.effectiveEndDate===null) ?? null,
      socialInsuranceProfile:insuranceProfiles.find((v)=>v.employmentId===employmentId && v.effectiveEndDate===null) ?? null,
      militaryServiceProfile:militaryProfiles.find((v)=>v.employmentId===employmentId) ?? null,
      educations:educations.filter((v)=>v.employmentId===employmentId).sort((a,b)=>(b.graduationDate??'').localeCompare(a.graduationDate??'')),
      careers:careers.filter((v)=>v.employmentId===employmentId).sort((a,b)=>b.endDate.localeCompare(a.endDate)),
      certifications:certifications.filter((v)=>v.employmentId===employmentId).sort((a,b)=>b.acquiredDate.localeCompare(a.acquiredDate)),
      skills:skills.filter((v)=>v.employmentId===employmentId).sort((a,b)=>a.category.localeCompare(b.category)),
      resumes:resumes.filter((v)=>v.employmentId===employmentId).sort((a,b)=>b.version-a.version),
      attendanceSetting,
      workSchedule:attendanceSetting ? schedules.find((v)=>v.id===attendanceSetting.workScheduleId) ?? null : null,
      managerRelationship:relationships.find((v)=>v.employmentId===employmentId && v.effectiveEndDate===null) ?? null,
      assignmentHistory:assignments.filter((v)=>v.employmentId===employmentId).sort((a,b)=>b.effectiveFrom.localeCompare(a.effectiveFrom)),
      compensationHistory:compensations.filter((v)=>v.employmentId===employmentId).sort((a,b)=>b.effectiveFrom.localeCompare(a.effectiveFrom)),
      personnelEvents:personnelEvents.filter((v)=>v.employmentId===employmentId).sort((a,b)=>b.effectiveDate.localeCompare(a.effectiveDate)),
    }
  }

  async getDependentsAtDate(employmentId: string, date: string): Promise<Dependent[]> {
    return (await this.getAll<Dependent>(STORES.dependents))
      .filter((v)=>v.employmentId===employmentId && inEffect(v.effectiveStartDate,v.effectiveEndDate,date))
      .sort((a,b)=>a.relation.localeCompare(b.relation,'ko'))
  }

  async getPayrollDependentInfo(employmentId: string, date: string): Promise<PayrollDependentInfo> {
    const dependents = await this.getDependentsAtDate(employmentId,date)
    return {
      employmentId, asOfDate:date, dependents,
      basicDeductionCount:dependents.filter((v)=>v.basicDeductionEligible).length,
      childDeductionCount:dependents.filter((v)=>v.childDeductionEligible).length,
    }
  }

  async upsertDependent(input: DependentInput): Promise<Dependent> {
    const now = new Date().toISOString()
    const existing = input.id ? await this.getOne<Dependent>(STORES.dependents,input.id) : undefined
    const dependent: Dependent = {
      id:input.id ?? `DEP-${crypto.randomUUID()}`, employmentId:input.employmentId, relation:input.relation,
      name:input.name.trim(), birthDate:input.birthDate, cohabitation:input.cohabitation,
      disabilityStatus:input.disabilityStatus, basicDeductionEligible:input.basicDeductionEligible,
      childDeductionEligible:input.childDeductionEligible, effectiveStartDate:input.effectiveStartDate,
      effectiveEndDate:input.effectiveEndDate, createdAt:existing?.createdAt ?? now, updatedAt:now,
    }
    await this.put(STORES.dependents,dependent)
    await this.put(STORES.auditLogs,{
      id:`AUD-${crypto.randomUUID()}`,occurredAt:now,actor:'HR_ADMIN',action:existing?'UPDATE_DEPENDENT':'CREATE_DEPENDENT',
      entityType:'DEPENDENT',entityId:dependent.id,detail:`${dependent.relation} ${dependent.name} 가족정보를 ${existing?'수정':'등록'}했습니다.`,
    } satisfies AuditLog)
    return dependent
  }

  async updateManagerRelationship(input: ManagerRelationshipInput): Promise<ManagerRelationship> {
    const all = await this.getAll<ManagerRelationship>(STORES.managerRelationships)
    const existing = all.find((v)=>v.employmentId===input.employmentId && v.effectiveEndDate===null)
    const relationship: ManagerRelationship = {
      id:existing?.id ?? `MGR-${crypto.randomUUID()}`, employmentId:input.employmentId,
      directManagerId:input.directManagerId, hrManagerId:input.hrManagerId, leaveApproverId:input.leaveApproverId,
      attendanceApproverId:input.attendanceApproverId, performanceReviewerId:input.performanceReviewerId,
      effectiveStartDate:existing?.effectiveStartDate ?? today(), effectiveEndDate:null,
    }
    await this.put(STORES.managerRelationships,relationship)
    await this.put(STORES.auditLogs,{
      id:`AUD-${crypto.randomUUID()}`,occurredAt:new Date().toISOString(),actor:'HR_ADMIN',action:'UPDATE_APPROVER_RELATIONSHIP',
      entityType:'EMPLOYMENT',entityId:input.employmentId,detail:'Manager/Approver 관계를 변경했습니다.',
    } satisfies AuditLog)
    return relationship
  }

  async updateMilitaryServiceProfile(profile: MilitaryServiceProfile): Promise<MilitaryServiceProfile> {
    const row: MilitaryServiceProfile = { ...profile, id: profile.id || `MIL-${profile.employmentId}` }
    await this.put(STORES.militaryServiceProfiles, row)
    await this.put(STORES.auditLogs,{id:`AUD-${crypto.randomUUID()}`,occurredAt:new Date().toISOString(),actor:'HR_ADMIN',action:'UPDATE_MILITARY_SERVICE',entityType:'MILITARY_SERVICE_PROFILE',entityId:row.id,detail:`${profile.employmentId} 병역정보를 저장했습니다.`} satisfies AuditLog)
    return row
  }

  async listOrganizations(): Promise<Organization[]> {
    return (await this.getAll<Organization>(STORES.organizations)).sort((a,b)=>a.name.localeCompare(b.name,'ko'))
  }

  async listPersonnelEvents(employmentId?: string): Promise<PersonnelEvent[]> {
    return (await this.getAll<PersonnelEvent>(STORES.personnelEvents))
      .filter((e)=>!employmentId || e.employmentId===employmentId)
      .sort((a,b)=>b.effectiveDate.localeCompare(a.effectiveDate))
  }

  private async currentAssignment(employmentId: string): Promise<Assignment> {
    const current = (await this.getAll<Assignment>(STORES.assignments)).find((a)=>a.employmentId===employmentId && a.effectiveTo===null)
    if (!current) throw new Error('Current assignment not found')
    return current
  }

  private async applyEvent(event: PersonnelEvent): Promise<void> {
    const mappings=(await this.operations()).occupationCodeMappings
    const tx=this.requireDb().transaction([STORES.assignments,STORES.employments,STORES.organizations,STORES.personnelEvents,STORES.auditLogs],'readwrite'),done=txDone(tx)
    try {
      const stored=await requestToPromise(tx.objectStore(STORES.personnelEvents).get(event.id)) as PersonnelEvent|undefined
      if(!stored||stored.status!=='SCHEDULED'||stored.reviewReason){await done;return}
      event=stored
      const employment=await requestToPromise(tx.objectStore(STORES.employments).get(event.employmentId)) as Employment|undefined
      const history=(await requestToPromise(tx.objectStore(STORES.assignments).getAll()) as Assignment[]).filter(a=>a.employmentId===event.employmentId)
      const current=history.filter(a=>a.effectiveTo===null)
      const events=await requestToPromise(tx.objectStore(STORES.personnelEvents).getAll()) as PersonnelEvent[]
      const assignment=current[0]
      const targetId=event.eventType==='ORG_TRANSFER'?String(event.after.organizationId):assignment?.organizationId
      const org=targetId?await requestToPromise(tx.objectStore(STORES.organizations).get(targetId)) as Organization|undefined:undefined
      const fields:Record<string,string>={ORG_TRANSFER:'organizationId',PROMOTION:'grade',TITLE_CHANGE:'title',JOB_CHANGE:'job',LOCATION_CHANGE:'workLocation',STATUS_CHANGE:'status'}
      const key=fields[event.eventType]
      const actual=event.eventType==='STATUS_CHANGE'?employment?.status:assignment?.[key as keyof Assignment]
      let reason=''
      if(events.some(e=>e.id!==event.id&&e.employmentId===event.employmentId&&e.effectiveDate===event.effectiveDate&&['SCHEDULED','APPLIED'].includes(e.status)))reason='같은 날 여러 발령 충돌'
      else if(!employment||!['ACTIVE','PRE_HIRE','LEAVE'].includes(employment.status)||event.sourceEmploymentStatus&&employment.status!==event.sourceEmploymentStatus)reason='고용상태 변경 또는 고용관계 누락'
      else if(current.length!==1||!assignment||event.sourceAssignmentId&&assignment.id!==event.sourceAssignmentId)reason='현재 조직 이력 변경 또는 중복'
      else if(event.sourceAssignmentSnapshot&&(['organizationId','grade','title','job','workLocation','effectiveFrom','effectiveTo'] as const).some(k=>event.sourceAssignmentSnapshot![k]!==assignment[k]))reason='예약 당시 조직 이력의 내용 변경'
      else if(!org||!employment.companyId||org.companyId!==employment.companyId)reason='조직 누락 또는 회사 소속 변경'
      else if(!key||event.before[key]!==actual)reason='예약 당시 원천정보와 현재 값 불일치'
      else if(event.effectiveDate<employment.hireDate||event.eventType!=='STATUS_CHANGE'&&(event.effectiveDate<=assignment.effectiveFrom||history.some(a=>a.id!==assignment.id&&(!a.effectiveTo||a.effectiveTo>=event.effectiveDate))))reason='발령일과 이력 유효기간 충돌'
      else if(event.eventType==='STATUS_CHANGE'&&!['ACTIVE','LEAVE','TERMINATED'].includes(String(event.after.status)))reason='허용되지 않은 고용상태'
      if(reason){
        tx.objectStore(STORES.personnelEvents).put({...event,reviewReason:reason})
        tx.objectStore(STORES.auditLogs).add({id:'REVIEW-'+event.id,occurredAt:new Date().toISOString(),actor:'SYSTEM',action:'REVIEW_PERSONNEL_EVENT',entityType:'PERSONNEL_EVENT',entityId:event.id,detail:reason} satisfies AuditLog)
        await done;return
      }
      if(event.eventType==='STATUS_CHANGE'){
        const status=String(event.after.status) as Employment['status']
        tx.objectStore(STORES.employments).put({...employment!,status,terminationDate:status==='TERMINATED'?event.effectiveDate:null})
      }else{
        tx.objectStore(STORES.assignments).put({...assignment,effectiveTo:dayBefore(event.effectiveDate)})
        const next:Assignment={...assignment,id:'ASN-'+crypto.randomUUID(),effectiveFrom:event.effectiveDate,effectiveTo:null,[key]:String(event.after[key])}
        if(!next.occupationCodeManual){next.occupationCode=occupationCode(mappings,event.effectiveDate,next.organizationId,next.job,'');next.occupationCodeSource='직종 매핑 · '+event.effectiveDate}
        tx.objectStore(STORES.assignments).add(next)
      }
      tx.objectStore(STORES.personnelEvents).put({...event,status:'APPLIED'})
      tx.objectStore(STORES.auditLogs).add({id:'AUD-'+crypto.randomUUID(),occurredAt:new Date().toISOString(),actor:'HR_ADMIN',action:'APPLY_PERSONNEL_EVENT',entityType:'EMPLOYMENT',entityId:event.employmentId,detail:`${event.eventType} 발령을 ${event.effectiveDate} 기준으로 적용`} satisfies AuditLog)
      await done
    }catch(error){try{tx.abort()}catch{}await done.catch(()=>{});throw error}
  }

  private async applyDueEvents(): Promise<void> {
    const due=(await this.getAll<PersonnelEvent>(STORES.personnelEvents))
      .filter((e)=>e.status==='SCHEDULED' && !e.reviewReason && e.effectiveDate<=today()).sort((a,b)=>a.effectiveDate.localeCompare(b.effectiveDate))
    for (const event of due) await this.applyEvent(event)
  }

  async createPersonnelAction(input: PersonnelActionInput,link?:(tx:IDBTransaction,event:PersonnelEvent)=>Promise<void>): Promise<PersonnelEvent> {
    if((await this.getAll<PersonnelEvent>(STORES.personnelEvents)).some(e=>e.employmentId===input.employmentId&&e.effectiveDate===input.effectiveDate&&['SCHEDULED','APPLIED'].includes(e.status)))throw new Error('같은 날의 기존 발령을 먼저 검토하세요.')
    const employee=await this.getEmployee(input.employmentId)
    if (!employee) throw new Error('Employee not found')
    if (input.effectiveDate<employee.hireDate) throw new Error('효력일은 입사일보다 빠를 수 없습니다.')
    if(input.eventType==='ORG_TRANSFER'){
      const organization=await this.getOne<Organization>(STORES.organizations,input.value);
      const employment=await this.getOne<Employment>(STORES.employments,input.employmentId);
      if(!organization||!employment?.companyId||organization.companyId!==employment.companyId)throw new Error('발령 조직의 회사 소속을 확인하세요.');
    }
    if (input.eventType!=='STATUS_CHANGE') {
      const assignment=await this.currentAssignment(input.employmentId)
      if (input.effectiveDate<=assignment.effectiveFrom) throw new Error('현재 조직 이력의 시작일과 같거나 이전인 발령은 이력 검토가 필요합니다.')
    }
    let before: Record<string,string|number|null>={}
    let after: Record<string,string|number|null>={}
    if (input.eventType==='ORG_TRANSFER') { before={organizationId:employee.organizationId,organizationName:employee.organizationName}; after={organizationId:input.value} }
    else if (input.eventType==='PROMOTION') { before={grade:employee.grade}; after={grade:input.value} }
    else if(input.eventType==='JOB_CHANGE'){before={job:employee.job};after={job:input.value}}
    else if(input.eventType==='LOCATION_CHANGE'){before={workLocation:employee.workLocation};after={workLocation:input.value}}
    else if (input.eventType==='TITLE_CHANGE') { before={title:employee.title}; after={title:input.value} }
    else { before={status:employee.status}; after={status:input.value} }
    const event: PersonnelEvent={
      id:`PE-${crypto.randomUUID()}`,employmentId:input.employmentId,eventType:input.eventType,effectiveDate:input.effectiveDate,
      sourceAssignmentSnapshot:await this.currentAssignment(input.employmentId),sourceAssignmentId:(await this.currentAssignment(input.employmentId)).id,sourceEmploymentStatus:employee.status,before,after,reason:input.reason,createdAt:new Date().toISOString(),status:input.effectiveDate<=today()?'APPLIED':'SCHEDULED',
    }
    const tx=this.requireDb().transaction([STORES.personnelEvents,STORES.auditLogs,STORES.meta,STORES.employments,STORES.assignments],'readwrite'),done=txDone(tx)
    try{
      const existing=await requestToPromise(tx.objectStore(STORES.personnelEvents).getAll()) as PersonnelEvent[]
      if(existing.some(e=>e.employmentId===event.employmentId&&e.effectiveDate===event.effectiveDate&&['SCHEDULED','APPLIED'].includes(e.status)))throw new Error('같은 날의 기존 발령을 먼저 검토하세요.')
      if(link)await link(tx,event)
      tx.objectStore(STORES.personnelEvents).add({...event,status:'SCHEDULED'})
      tx.objectStore(STORES.auditLogs).add({id:'AUD-'+crypto.randomUUID(),occurredAt:new Date().toISOString(),actor:'HR_ADMIN',action:'SCHEDULE_PERSONNEL_EVENT',entityType:'EMPLOYMENT',entityId:event.employmentId,detail:`${event.eventType} 발령을 ${event.effectiveDate}로 예약`} satisfies AuditLog)
      await done
    }catch(error){try{tx.abort()}catch{}await done.catch(()=>{});throw error}
    if(event.status==='APPLIED'){
      await this.applyEvent({...event,status:'SCHEDULED'})
      return (await this.getOne<PersonnelEvent>(STORES.personnelEvents,event.id))!
    }
    return event
  }

  async listPayrollRuns(): Promise<PayrollRun[]> {
    return (await this.getAll<PayrollRun>(STORES.payrollRuns)).sort((a,b)=>b.period.localeCompare(a.period))
  }

  async getPayrollRun(runId: string): Promise<PayrollRun | null> {
    return (await this.getOne<PayrollRun>(STORES.payrollRuns,runId)) ?? null
  }

  async createPayrollRun(input: PayrollRunInput, demo=false): Promise<PayrollRun> {
    const existing=(await this.getAll<PayrollRun>(STORES.payrollRuns)).find((run)=>run.period===input.period)
    if (existing) throw new Error(`${input.period} 급여 Run이 이미 존재합니다.`)
    const company=await this.getCompany()
    const periodEnd=monthEnd(input.period)
    const periodStart=monthStart(input.period)
    const [persons,employments,assignments,compensations,orgs,socialProfiles,dependents]=await Promise.all([
      this.getAll<Person>(STORES.persons), this.getAll<Employment>(STORES.employments), this.getAll<Assignment>(STORES.assignments),
      this.getAll<CompensationSnapshot>(STORES.compensations), this.getAll<Organization>(STORES.organizations),
      this.getAll<SocialInsuranceProfile>(STORES.socialInsuranceProfiles), this.getAll<Dependent>(STORES.dependents),
    ])
    const pMap=new Map(persons.map((v)=>[v.id,v])); const oMap=new Map(orgs.map((v)=>[v.id,v]))
    const now=new Date().toISOString()
    const run:PayrollRun={id:`PAYRUN-${input.period}`,companyId:company.id,period:input.period,payDate:input.payDate,status:'DRAFT',ruleVersion:PAYROLL_RULE_VERSION,note:input.note.trim(),createdAt:now,calculatedAt:null,validatedAt:null,confirmedAt:null,closedAt:null}
    const entries:PayrollEntry[]=[]
    for (const employment of employments) {
      if (employment.status==='PRE_HIRE') continue
      if (employment.hireDate>periodEnd) continue
      if (employment.terminationDate && employment.terminationDate<periodStart) continue
      const person=pMap.get(employment.personId); if(!person) continue
      const assignment=assignments.filter((v)=>v.employmentId===employment.id && v.effectiveFrom<=periodEnd && (v.effectiveTo===null || v.effectiveTo>=periodEnd)).sort((a,b)=>b.effectiveFrom.localeCompare(a.effectiveFrom))[0]
        ?? assignments.filter((v)=>v.employmentId===employment.id && v.effectiveFrom<=periodEnd).sort((a,b)=>b.effectiveFrom.localeCompare(a.effectiveFrom))[0]
      const compensation=compensations.filter((v)=>v.employmentId===employment.id && v.effectiveFrom<=periodEnd && (v.effectiveTo===null || v.effectiveTo>=periodEnd)).sort((a,b)=>b.effectiveFrom.localeCompare(a.effectiveFrom))[0]
        ?? compensations.filter((v)=>v.employmentId===employment.id && v.effectiveFrom<=periodEnd).sort((a,b)=>b.effectiveFrom.localeCompare(a.effectiveFrom))[0]
      if(!assignment || !compensation) continue
      const social=socialProfiles.find((v)=>v.employmentId===employment.id && inEffect(v.effectiveStartDate,v.effectiveEndDate,periodEnd))
      const activeDeps=dependents.filter((v)=>v.employmentId===employment.id && inEffect(v.effectiveStartDate,v.effectiveEndDate,periodEnd))
      const monthlyBase=Math.round(compensation.annualSalary/12)
      entries.push({
        id:`PAYENT-${run.id}-${employment.id}`,runId:run.id,employmentId:employment.id,employeeNumberSnapshot:employment.employeeNumber,
        employeeNameSnapshot:person.fullName,organizationNameSnapshot:oMap.get(assignment.organizationId)?.name ?? assignment.organizationId,
        gradeSnapshot:assignment.grade,titleSnapshot:assignment.title,jobSnapshot:assignment.job,hireDateSnapshot:employment.hireDate,terminationDateSnapshot:employment.terminationDate,
        annualSalarySnapshot:compensation.annualSalary,monthlyBasePay:monthlyBase,prorationRate:calendarProration(employment.hireDate,employment.terminationDate,input.period),
        taxableAllowance:0,nonTaxableAllowance:0,overtimePay:0,bonus:0,retroPay:0,otherEarnings:0,unpaidDeduction:0,otherDeductions:0,
        pensionBaseMonthly:monthlyBase,healthBaseMonthly:monthlyBase,employmentInsuranceBaseMonthly:monthlyBase,
        nationalPensionEligible:social?.nationalPensionEligible ?? false,healthInsuranceEligible:social?.healthInsuranceEligible ?? false,
        employmentInsuranceEligible:social?.employmentInsuranceEligible ?? false,industrialAccidentInsuranceEligible:social?.industrialAccidentInsuranceEligible ?? false,
        basicDeductionCount:activeDeps.filter((v)=>v.basicDeductionEligible).length,childDeductionCount:activeDeps.filter((v)=>v.childDeductionEligible).length,
        incomeTaxManual:0,memo:'',status:'DRAFT',updatedAt:now,
      })
    }
    const contracts=await this.getAll<AttendanceSetting>(STORES.attendanceSettings),contractAttendance=await this.listAttendanceMonthlySummaries();
    for(const entry of entries){const contract=contracts.find(c=>c.employmentId===entry.employmentId);entry.ordinaryMonthlyHoursSnapshot=contract?.ordinaryMonthlyHours??209;if(contract?.policyReview&&contract.ordinaryMonthlyHours&&contractAttendance.some(a=>a.employmentId===entry.employmentId&&a.period===run.period))entry.calculationInputs={ordinaryMonthlyHours:contract.ordinaryMonthlyHours,overtimeHours:0,nightHours:0,holidayHours:0,holidayOvertimeHours:0}}
    if(demo||company.demoScenarioVersion){const items=await this.listPayrollItemMasters(),leaves=await this.listLeaveCases(),attendance=await this.listAttendanceMonthlySummaries();for(let i=0;i<entries.length;i++){const a=attendance.find(a=>a.employmentId===entries[i].employmentId&&a.period===run.period);if(a)entries[i].calculationInputs={ordinaryMonthlyHours:contracts.find(c=>c.employmentId===entries[i].employmentId)?.ordinaryMonthlyHours??209,overtimeHours:a.overtimeHours,nightHours:a.nightHours,holidayHours:a.holidayHours,holidayOvertimeHours:0};else entries[i].calculationInputs=null;entries[i]=this.demoEntry(entries[i],run,items,leaves,dependents).entry}}
    const db=this.requireDb(); const tx=db.transaction([STORES.payrollRuns,STORES.payrollEntries,STORES.auditLogs,STORES.meta,STORES.compensations],'readwrite'); const done=txDone(tx)
    try {await applyDelivered(tx,entries,run.period)}catch(error){try{tx.abort()}catch{}await done.catch(()=>{});throw error}
    tx.objectStore(STORES.payrollRuns).put(run); entries.forEach((entry)=>tx.objectStore(STORES.payrollEntries).put(applyInsurance(entry,socialProfiles,input.period)))
    tx.objectStore(STORES.auditLogs).put({id:`AUD-${crypto.randomUUID()}`,occurredAt:now,actor:'HR_ADMIN',action:'CREATE_PAYROLL_RUN',entityType:'PAYROLL_RUN',entityId:run.id,detail:`${input.period} 급여 Run을 ${entries.length}명 대상으로 생성했습니다.`} satisfies AuditLog)
    await done; return run
  }

  async deletePayrollRun(runId:string):Promise<void>{
    const run=await this.getPayrollRun(runId); if(!run) return
    if(['CONFIRMED','CLOSED','PAID'].includes(run.status)) throw new Error('확정 또는 마감된 급여 Run은 삭제할 수 없습니다.')
    if((await this.getCompany()).timeOffice?.grants.some(g=>g.close?.period===run.period||g.conversion?.date.startsWith(run.period)))throw Error('연차·휴무 정산 또는 보상휴가 전환을 먼저 확인하세요.')
    const entries=await this.listPayrollEntries(runId); const results=await this.listPayrollResults(runId)
    const db=this.requireDb(); const tx=db.transaction([STORES.payrollRuns,STORES.payrollEntries,STORES.payrollResults,STORES.auditLogs],'readwrite'); const done=txDone(tx)
    entries.forEach((v)=>tx.objectStore(STORES.payrollEntries).delete(v.id)); results.forEach((v)=>tx.objectStore(STORES.payrollResults).delete(v.id)); tx.objectStore(STORES.payrollRuns).delete(runId)
    tx.objectStore(STORES.auditLogs).put({id:`AUD-${crypto.randomUUID()}`,occurredAt:new Date().toISOString(),actor:'HR_ADMIN',action:'DELETE_PAYROLL_RUN',entityType:'PAYROLL_RUN',entityId:runId,detail:`${run.period} 급여 Run을 삭제했습니다.`} satisfies AuditLog)
    await done
  }

  async listPayrollEntries(runId:string):Promise<PayrollEntry[]>{
    return (await this.indexedRows<PayrollEntry>(STORES.payrollEntries,'byRunId',runId)).sort((a,b)=>a.employeeNumberSnapshot.localeCompare(b.employeeNumberSnapshot))
  }

  async getPayrollEntry(runId:string,employmentId:string):Promise<PayrollEntry|null>{
    return (await this.getAll<PayrollEntry>(STORES.payrollEntries)).find((v)=>v.runId===runId && v.employmentId===employmentId) ?? null
  }

  async addPayrollEntry(runId:string,employmentId:string):Promise<PayrollEntry>{
    const run=await this.getPayrollRun(runId); if(!run) throw new Error('급여 Run을 찾을 수 없습니다.')
    if(['CONFIRMED','CLOSED','PAID'].includes(run.status)) throw new Error('확정 또는 마감된 급여 Run에는 대상자를 추가할 수 없습니다.')
    if(await this.getPayrollEntry(runId,employmentId)) throw new Error('이미 급여 대상에 포함된 직원입니다.')
    const periodEnd=monthEnd(run.period); const periodStart=monthStart(run.period)
    const employment=await this.getOne<Employment>(STORES.employments,employmentId); if(!employment) throw new Error('Employment를 찾을 수 없습니다.')
    if(employment.hireDate>periodEnd || (employment.terminationDate && employment.terminationDate<periodStart)) throw new Error('해당 귀속월의 급여 대상 기간에 포함되지 않는 직원입니다.')
    const [person,assignments,compensations,orgs,socialProfiles,dependents]=await Promise.all([
      this.getOne<Person>(STORES.persons,employment.personId),this.getAll<Assignment>(STORES.assignments),this.getAll<CompensationSnapshot>(STORES.compensations),
      this.getAll<Organization>(STORES.organizations),this.getAll<SocialInsuranceProfile>(STORES.socialInsuranceProfiles),this.getAll<Dependent>(STORES.dependents),
    ])
    if(!person) throw new Error('Person 정보를 찾을 수 없습니다.')
    const assignment=assignments.filter((v)=>v.employmentId===employment.id && v.effectiveFrom<=periodEnd).sort((a,b)=>b.effectiveFrom.localeCompare(a.effectiveFrom))[0]
    const compensation=compensations.filter((v)=>v.employmentId===employment.id && v.effectiveFrom<=periodEnd).sort((a,b)=>b.effectiveFrom.localeCompare(a.effectiveFrom))[0]
    if(!assignment || !compensation) throw new Error('해당 월의 Assignment 또는 Compensation Snapshot이 없습니다.')
    const social=socialProfiles.find((v)=>v.employmentId===employment.id && inEffect(v.effectiveStartDate,v.effectiveEndDate,periodEnd))
    const activeDeps=dependents.filter((v)=>v.employmentId===employment.id && inEffect(v.effectiveStartDate,v.effectiveEndDate,periodEnd))
    const monthlyBase=Math.round(compensation.annualSalary/12); const now=new Date().toISOString()
    const entry:PayrollEntry={
      id:`PAYENT-${run.id}-${employment.id}`,runId:run.id,employmentId:employment.id,employeeNumberSnapshot:employment.employeeNumber,
      employeeNameSnapshot:person.fullName,organizationNameSnapshot:orgs.find((v)=>v.id===assignment.organizationId)?.name ?? assignment.organizationId,
      gradeSnapshot:assignment.grade,titleSnapshot:assignment.title,jobSnapshot:assignment.job,hireDateSnapshot:employment.hireDate,terminationDateSnapshot:employment.terminationDate,
      annualSalarySnapshot:compensation.annualSalary,monthlyBasePay:monthlyBase,prorationRate:calendarProration(employment.hireDate,employment.terminationDate,run.period),
      taxableAllowance:0,nonTaxableAllowance:0,overtimePay:0,bonus:0,retroPay:0,otherEarnings:0,unpaidDeduction:0,otherDeductions:0,
      pensionBaseMonthly:monthlyBase,healthBaseMonthly:monthlyBase,employmentInsuranceBaseMonthly:monthlyBase,
      nationalPensionEligible:social?.nationalPensionEligible ?? false,healthInsuranceEligible:social?.healthInsuranceEligible ?? false,
      employmentInsuranceEligible:social?.employmentInsuranceEligible ?? false,industrialAccidentInsuranceEligible:social?.industrialAccidentInsuranceEligible ?? false,
      basicDeductionCount:activeDeps.filter((v)=>v.basicDeductionEligible).length,childDeductionCount:activeDeps.filter((v)=>v.childDeductionEligible).length,
      incomeTaxManual:0,memo:'수동 추가',status:'DRAFT',updatedAt:now,
    }
    const db=this.requireDb(); const tx=db.transaction([STORES.payrollEntries,STORES.payrollRuns,STORES.auditLogs,STORES.meta,STORES.compensations],'readwrite'); const done=txDone(tx)
    try {await applyDelivered(tx,[entry],run.period)}catch(error){try{tx.abort()}catch{}await done.catch(()=>{});throw error}
    tx.objectStore(STORES.payrollEntries).put(applyInsurance(entry,socialProfiles,run.period)); tx.objectStore(STORES.payrollRuns).put({...run,status:'DRAFT',calculatedAt:null,validatedAt:null,confirmedAt:null})
    tx.objectStore(STORES.auditLogs).put({id:`AUD-${crypto.randomUUID()}`,occurredAt:now,actor:'HR_ADMIN',action:'ADD_PAYROLL_ENTRY',entityType:'PAYROLL_ENTRY',entityId:entry.id,detail:`${entry.employeeNameSnapshot}을(를) ${run.period} 급여 대상에 추가했습니다.`} satisfies AuditLog)
    await done; return entry
  }

  async saveFilingForm(runId:string,values:FilingFormValues,reason:string):Promise<void>{
    const run=await this.getPayrollRun(runId);if(!run||['CONFIRMED','CLOSED','PAID'].includes(run.status))throw new Error('확정·마감월 신고 대사는 수정할 수 없습니다.');if(!reason.trim()||!values.incomeName.trim()||!values.incomeCode.trim())throw new Error('소득명·코드·수정 사유를 입력하세요.');if([values.headcount,values.grossPay,values.incomeTax,values.localIncomeTax].some(v=>!Number.isFinite(v)||v<0)||!Number.isInteger(values.headcount))throw new Error('신고 대사 인원·금액을 확인하세요.')
    const next={incomeName:values.incomeName,incomeCode:values.incomeCode,headcount:values.headcount,grossPay:values.grossPay,incomeTax:values.incomeTax,localIncomeTax:values.localIncomeTax,note:values.note,updatedAt:new Date().toISOString(),editReason:reason};const tx=this.requireDb().transaction([STORES.payrollRuns,STORES.auditLogs],'readwrite'),done=txDone(tx);tx.objectStore(STORES.payrollRuns).put({...run,filingFormOverrides:next});tx.objectStore(STORES.auditLogs).put({id:`AUD-${crypto.randomUUID()}`,occurredAt:new Date().toISOString(),actor:'HR_ADMIN',action:'EDIT_FILING_FORM',entityType:'PAYROLL_RUN',entityId:runId,detail:JSON.stringify({reason,before:run.filingFormOverrides,after:next})});await done
  }
  async savePayrollEntriesBatch(inputs:PayrollEntryInput[]):Promise<void>{
    if(!inputs.length)return
    const allRuns=await this.listPayrollRuns(),runIds=new Set(inputs.map(i=>i.runId)),runs=allRuns.filter(r=>runIds.has(r.id))
    if(runs.length!==runIds.size||runs.some(r=>['CONFIRMED','CLOSED','PAID'].includes(r.status)))throw new Error('수정 가능한 급여월이 아닙니다.')
    const entries=(await Promise.all(runs.map(r=>this.listPayrollEntries(r.id)))).flat(),seen=new Set<string>()
    const next=inputs.map(input=>{
      const old=entries.find(e=>e.runId===input.runId&&e.employmentId===input.employmentId),key=`${input.runId}-${input.employmentId}`
      if(!old||seen.has(key))throw new Error('중복·잘못된 급여 대상입니다.');seen.add(key)
      const numbers=[...Object.values(input.insuranceOverrides??{}),input.monthlyBasePay??0,input.prorationRate,input.taxableAllowance,input.nonTaxableAllowance,input.overtimePay,input.bonus,input.retroPay,input.otherEarnings,input.unpaidDeduction,input.otherDeductions,input.pensionBaseMonthly,input.healthBaseMonthly,input.employmentInsuranceBaseMonthly,input.incomeTaxManual,...Object.values(input.itemAmounts??{})]
      if(numbers.some(v=>!Number.isFinite(v)||v<0)||input.prorationRate>1)throw new Error('급여 숫자·일할비율을 확인하세요.')
      return {...old,...input,id:old.id,status:'DRAFT',updatedAt:new Date().toISOString()}
    })
    const tx=this.requireDb().transaction([STORES.payrollEntries,STORES.payrollResults,STORES.payrollRuns,STORES.auditLogs],'readwrite'),done=txDone(tx)
    next.forEach(e=>tx.objectStore(STORES.payrollEntries).put(e));runs.forEach(run=>tx.objectStore(STORES.payrollRuns).put({...run,status:'DRAFT',calculatedAt:null,validatedAt:null}))
    const req=tx.objectStore(STORES.payrollResults).openCursor();req.onsuccess=()=>{const c=req.result;if(c){if(runIds.has(c.value.runId))c.delete();c.continue()}}
    tx.objectStore(STORES.auditLogs).put({id:`AUD-${crypto.randomUUID()}`,occurredAt:new Date().toISOString(),actor:'HR_ADMIN',action:'IMPORT_PAYROLL_INPUT',entityType:'PAYROLL_RUN',entityId:[...runIds].join(','),detail:JSON.stringify({before:entries.filter(e=>seen.has(`${e.runId}-${e.employmentId}`)),after:next})});await done
  }
  async upsertPayrollEntry(input:PayrollEntryInput):Promise<PayrollEntry>{
    const run=await this.getPayrollRun(input.runId); if(!run) throw new Error('급여 Run을 찾을 수 없습니다.')
    if(['CONFIRMED','CLOSED','PAID'].includes(run.status)) throw new Error('확정 또는 마감된 급여 Run은 수정할 수 없습니다.')
    const existing=await this.getPayrollEntry(input.runId,input.employmentId); if(!existing) throw new Error('급여 대상자를 찾을 수 없습니다.')
    const next:PayrollEntry={...existing,settlementInput:"settlementInput" in input?input.settlementInput:existing.settlementInput,classificationAdjustment:input.classificationAdjustment??existing.classificationAdjustment,calculationInputs:input.calculationInputs===undefined?existing.calculationInputs:input.calculationInputs,deriveEmploymentBase:input.deriveEmploymentBase??existing.deriveEmploymentBase,nonTaxEligibility:input.nonTaxEligibility??existing.nonTaxEligibility,monthlyBasePay:input.monthlyBasePay??existing.monthlyBasePay,insuranceOverrides:input.insuranceOverrides??existing.insuranceOverrides,prorationRate:input.prorationRate,taxableAllowance:input.taxableAllowance,nonTaxableAllowance:input.nonTaxableAllowance,overtimePay:input.overtimePay,bonus:input.bonus,retroPay:input.retroPay,otherEarnings:input.otherEarnings,unpaidDeduction:input.unpaidDeduction,otherDeductions:input.otherDeductions,pensionBaseMonthly:input.pensionBaseMonthly,healthBaseMonthly:input.healthBaseMonthly,employmentInsuranceBaseMonthly:input.employmentInsuranceBaseMonthly,incomeTaxManual:input.incomeTaxManual,itemAmounts:input.itemAmounts??existing.itemAmounts,memo:input.memo.trim(),status:'DRAFT',updatedAt:new Date().toISOString()}
    const db=this.requireDb(); const tx=db.transaction([STORES.payrollEntries,STORES.payrollResults,STORES.payrollRuns,STORES.auditLogs],'readwrite'); const done=txDone(tx)
    tx.objectStore(STORES.payrollEntries).put(next); tx.objectStore(STORES.payrollResults).delete(`PAYRES-${input.runId}-${input.employmentId}`)
    tx.objectStore(STORES.payrollRuns).put({...run,status:'DRAFT',calculatedAt:null,validatedAt:null,confirmedAt:null})
    tx.objectStore(STORES.auditLogs).put({id:`AUD-${crypto.randomUUID()}`,occurredAt:new Date().toISOString(),actor:'HR_ADMIN',action:'UPDATE_PAYROLL_ENTRY',entityType:'PAYROLL_ENTRY',entityId:next.id,detail:`${next.employeeNameSnapshot} 급여 입력값을 수정했습니다.`} satisfies AuditLog)
    await done; return next
  }

  async deletePayrollEntry(runId:string,employmentId:string):Promise<void>{
    const run=await this.getPayrollRun(runId); if(!run) return
    if(['CONFIRMED','CLOSED','PAID'].includes(run.status)) throw new Error('확정 또는 마감된 급여 Run은 대상자를 삭제할 수 없습니다.')
    const entry=await this.getPayrollEntry(runId,employmentId); if(!entry) return
    const db=this.requireDb(); const tx=db.transaction([STORES.payrollEntries,STORES.payrollResults,STORES.payrollRuns,STORES.auditLogs],'readwrite'); const done=txDone(tx)
    tx.objectStore(STORES.payrollEntries).delete(entry.id); tx.objectStore(STORES.payrollResults).delete(`PAYRES-${runId}-${employmentId}`); tx.objectStore(STORES.payrollRuns).put({...run,status:'DRAFT',calculatedAt:null,validatedAt:null,confirmedAt:null})
    tx.objectStore(STORES.auditLogs).put({id:`AUD-${crypto.randomUUID()}`,occurredAt:new Date().toISOString(),actor:'HR_ADMIN',action:'DELETE_PAYROLL_ENTRY',entityType:'PAYROLL_ENTRY',entityId:entry.id,detail:`${entry.employeeNameSnapshot}을(를) 급여 대상에서 제외했습니다.`} satisfies AuditLog)
    await done
  }

  async listPayrollResults(runId:string):Promise<PayrollResult[]>{
    return await this.indexedRows<PayrollResult>(STORES.payrollResults,'byRunId',runId)
  }

  reopenPayroll(input:import('../../modules/payroll/payrollCorrections').ReopenPayrollInput){return reopenPayroll(this.requireDb(),input)}
  applyPaidCorrection(input:import('../../modules/payroll/payrollCorrections').PaidCorrectionInput){return applyPaidCorrection(this.requireDb(),input)}
  async payrollCorrections(runId:string){return (await this.getAll<AuditLog>(STORES.auditLogs)).filter(l=>l.entityId===runId&&['PAID_PAYROLL_CORRECTION','REOPEN_PAYROLL_ARCHIVE'].includes(l.action)).sort((a,b)=>a.occurredAt.localeCompare(b.occurredAt)||a.id.localeCompare(b.id))}
  filingTaxProfiles(){return this.getAll<TaxProfile>(STORES.taxProfiles)}
  listSocialInsuranceProfiles(){return this.getAll<SocialInsuranceProfile>(STORES.socialInsuranceProfiles)}
  listDependents(){return this.getAll<Dependent>(STORES.dependents)}
  async policyContext(){const [settings,schedules,documents,items,info]=await Promise.all([this.getAll<AttendanceSetting>(STORES.attendanceSettings),this.getAll<WorkSchedule>(STORES.workSchedules),this.operations().then(o=>o.policyDocuments),this.listPayrollItemMasters(),this.companyInfo()]);return {settings,schedules,documents,items,info}}
  async saveWorkContract(employmentId:string,contract:import('../../modules/attendance/workContract').WorkContract,revision:number){const employee=await this.getEmployee(employmentId);if(!employee)throw new Error('직원을 찾을 수 없습니다.');return saveWorkContract(this.requireDb(),employee,contract,revision)}
  async attendanceMonthBasis(employmentId:string,period:string){const employee=await this.getEmployee(employmentId);if(!employee)throw new Error('직원을 찾을 수 없습니다.');const ctx=await this.policyContext(),setting=ctx.settings.find(s=>s.employmentId===employmentId),schedule=ctx.schedules.find(s=>s.id===setting?.workScheduleId);return attendanceBasis(period,employee,setting,schedule,await this.listAttendanceDailyRecords(),(await this.operations()).calendarEvents)}
  async calculatePayrollRun(runId:string, overrides?:Record<string,boolean>|null, validate=true):Promise<PayrollResult[]>{
    return this.calculateRun(runId,overrides,validate)
  }
  private async calculateRun(runId:string,overrides:Record<string,boolean>|null|undefined,validate:boolean,seedPremiums?:EmployeeView[]):Promise<PayrollResult[]>{
    // Read source hours, calculate and persist the consumed revision under one lock.
    const tx=this.requireDb().transaction([STORES.payrollEntries,STORES.payrollResults,STORES.payrollRuns,STORES.payrollItemMasters,STORES.attendanceMonthlySummaries,STORES.attendanceDailyRecords,STORES.leaveCases,STORES.auditLogs,STORES.company,STORES.socialInsuranceProfiles,STORES.attendanceSettings,STORES.workSchedules,STORES.calendarEvents,STORES.policyDocuments,STORES.employments,STORES.assignments,...(seedPremiums?[STORES.meta,STORES.issues]:[])],'readwrite')
    const done=txDone(tx)
    try {
    const all=<T>(store:string)=>requestToPromise<T[]>(tx.objectStore(store).getAll())
    const run=await requestToPromise<PayrollRun|undefined>(tx.objectStore(STORES.payrollRuns).get(runId)); if(!run) throw new Error('급여 Run을 찾을 수 없습니다.')
    if(seedPremiums){
      const meta=tx.objectStore(STORES.meta)
      const company=(await all<Company>(STORES.company))[0]
      if(!company?.id.startsWith('DEMO')||company.attendanceClosed?.['2026-12']||
        company.demoRebuiltPeriods?.includes('2026-12')||run.period!=='2026-12'||run.status!=='CALCULATED'||run.attendanceStale||
        run.note!=='가상 월별 실습 급여'||run.paidAt||run.confirmedAt||run.closedAt||
        await requestToPromise(meta.get('importedData'))||await requestToPromise(meta.get(premiumDemoKey)))return []
    }
    if(['CONFIRMED','CLOSED','PAID'].includes(run.status)) throw new Error('확정 또는 마감된 급여 Run은 재계산할 수 없습니다.')
    let entries=(await all<PayrollEntry>(STORES.payrollEntries)).filter(e=>e.runId===runId); if(entries.length===0) throw new Error('급여 대상자가 없습니다.')
    const storedItems=(await all<PayrollItemMaster>(STORES.payrollItemMasters)).map(i=>i.code==='P101'?{ordinaryWage:true,minimumWage:true,pensionIncluded:true,healthIncluded:true,employmentIncluded:true,...i}:i)
    const currentItems=[...storedItems,...extraItems.filter(i=>!storedItems.some(r=>r.code===i.code))].sort((a,b)=>a.sortOrder-b.sortOrder)
    const snapshotItems=overrides===undefined&&run.itemSnapshot?run.itemSnapshot:currentItems
    // Old editable runs predate the non-premium additional-work item. Preserve every existing setting.
    const items=[...snapshotItems,...extraItems.filter(i=>['P123','P142','P143'].includes(i.code)&&!snapshotItems.some(x=>x.code===i.code))]
    const effectiveOverrides=Object.fromEntries(items.map(i=>[i.code,overrides===undefined&&run.itemOverrides?run.itemOverrides[i.code]??i.active:overrides?.[i.code]??i.active]))
    const attendance=(await all<AttendanceMonthlySummary>(STORES.attendanceMonthlySummaries)).filter(a=>a.period===run.period)
    const daily=premiumRecordWindow(await all<AttendanceDailyRecord>(STORES.attendanceDailyRecords),run.period)
    const insuranceProfiles=await all<SocialInsuranceProfile>(STORES.socialInsuranceProfiles),settings=await all<AttendanceSetting>(STORES.attendanceSettings),schedules=await all<WorkSchedule>(STORES.workSchedules),events=await all<CalendarEvent>(STORES.calendarEvents),documents=await all<import('../../modules/operations/operations').PolicyDocument>(STORES.policyDocuments),employments=await all<Employment>(STORES.employments),assignments=await all<Assignment>(STORES.assignments)
    const originalEntries=entries
    const updatedEmployees=new Set<string>()
    const changed=new Set<string>()
    if(seedPremiums){
      const exceptions=new Set([...(await all<{employmentId?:string}>(STORES.issues)),...(await all<LeaveCase>(STORES.leaveCases))].map(x=>x.employmentId))
      const now=new Date().toISOString()
      if(entries.some(e=>e.timeLinks?.length))return []
      entries=entries.filter(e=>{
        if(exceptions.has(e.employmentId))return false
        const clocks=decemberClocks(run,e,attendance.find(m=>m.employmentId===e.employmentId),daily,now)
        if(!clocks)return false
        for(const clock of clocks){
          daily[daily.findIndex(r=>r.id===clock.id)]=clock
          changed.add(clock.id)
        }
        return true
      })
      if(!entries.length)return []
    }
    entries=entries.map(raw=>{
      const entry=applyInsurance(raw,insuranceProfiles,run.period)
      if(!entry.calculationInputs)return entry // Explicit manual amount mode stays manual.
      let source=attendance.find(a=>a.employmentId===entry.employmentId)
      if(!source)throw new Error(`${entry.employeeNumberSnapshot}: 근태 연동 원본이 없습니다. 근태를 등록하거나 수기 금액 방식을 선택하세요.`)
      const employment=employments.find(e=>e.id===entry.employmentId)!,setting=settings.find(s=>s.employmentId===entry.employmentId),schedule=schedules.find(s=>s.id===setting?.workScheduleId),assignment=assignments.filter(a=>a.employmentId===entry.employmentId&&a.effectiveFrom<=run.period+'-31').sort((a,b)=>b.effectiveFrom.localeCompare(a.effectiveFrom))[0],employee={employmentId:entry.employmentId,organizationId:assignment?.organizationId??'',hireDate:employment.hireDate,terminationDate:employment.terminationDate}
      const derived=derivePremiumTime(daily,employee,setting,schedule,events,documents),basis=attendanceBasis(run.period,employee,setting,schedule,derived,events)
      if(seedPremiums){
        const rows=derived.filter(r=>r.workDate.startsWith(run.period))
        const indices=decemberCases[entry.employmentId]
        const updated=summaryWithBasis({...summaryFromDaily(source,rows),revision:(source.revision??0)+1,
          updatedAt:new Date().toISOString(),editReason:'12월 수당 실습 · 일별 근태 재집계'},derived,basis)
        if(updated.overtimeHours!==(indices.includes(0)?2:0)||updated.nightHours!==(indices.includes(1)?1:0)||
           updated.holidayHours!==(indices.includes(2)?8:0)||basis.premiumReview?.length)return raw
        for(const r of rows.filter(r=>changed.has(r.id))){
          tx.objectStore(STORES.attendanceDailyRecords).put(r)
          const issue=issueForAttendance(r,seedPremiums.find(e=>e.employmentId===r.employmentId),events)
          if(issue)tx.objectStore(STORES.issues).put(issue)
          daily[daily.findIndex(d=>d.id===r.id)]=r
        }
        tx.objectStore(STORES.attendanceMonthlySummaries).put(updated)
        source=updated
        updatedEmployees.add(entry.employmentId)
      }
      if(derived.some(r=>r.workDate.startsWith(run.period))){
        const recomputed=summaryWithBasis(source,derived,basis)
        if(['overtimeHours','nightHours','holidayHours'].some(k=>source![k as keyof AttendanceMonthlySummary]!==recomputed[k as keyof AttendanceMonthlySummary]))basis.premiumReview=[...(basis.premiumReview??[]),'근태 원장과 계약·주간 재산정 수당시간이 다릅니다. 근태를 검토·저장 후 재검증하세요.']
        source={...recomputed,revision:source.revision}
      }else if(entry.calculationInputs.overtimeHours||entry.calculationInputs.holidayHours){source={...source,basis:{...basis,premiumReview:['일별 근태 미입력: 주간·휴일·계약시간을 확인하세요.']}}}
      entry.premiumSourceSignature=premiumSourceSignature(daily,employee,setting,schedule,events,documents,run.period)
      return {...entry,attendanceBasisSnapshot:source.basis,calculationInputs:{...entry.calculationInputs,ordinaryMonthlyHours:source.basis?.ordinaryMonthlyHours??entry.calculationInputs.ordinaryMonthlyHours,overtimeHours:source.overtimeHours,nightHours:source.nightHours,holidayHours:source.holidayHours,holidayOvertimeHours:derived.filter(d=>d.employmentId===entry.employmentId&&d.workDate.startsWith(run.period)).reduce((sum,d)=>sum+(d.holidayOvertimeHours??0),0)},attendanceRevision:source.revision??0}
    })
    if(seedPremiums){
      entries=entries.filter(e=>updatedEmployees.has(e.employmentId))
      if(!entries.length)return []
    }
    const timeCompany=(await all<Company>(STORES.company))[0]
    entries=entries.map(e=>({...e,timeLinks:payments(timeCompany,run,e.employmentId)}))
    if(seedPremiums&&timeCompany.timeOffice?.grants?.some(g=>payments(timeCompany,run,g.employee).length)){
      tx.abort()
      await done.catch(()=>{})
      return []
    }
    guardPayments(timeCompany,run,seedPremiums?originalEntries:entries)
    const settlementSettings=run.settlementSnapshot??(await all<Company>(STORES.company))[0]?.settlements??defaultSettlements
    const leaves=await all<LeaveCase>(STORES.leaveCases)
    const previousRun=(await all<PayrollRun>(STORES.payrollRuns)).sort((a,b)=>b.period.localeCompare(a.period)).find((candidate)=>candidate.period<run.period && ['CLOSED','PAID'].includes(candidate.status))
    const previousResults=previousRun?(await all<PayrollResult>(STORES.payrollResults)).filter(r=>r.runId===previousRun.id):[]
    const previousMap=new Map(previousResults.map((result)=>[result.employmentId,result]))
    const results=entries.map((entry)=>{
      const links=entry.timeLinks??[]
      const result=calculatePayrollEntry(links.length?withPayments(entry,links):entry,run.period,items,effectiveOverrides,leaves,run.payDate,settlementSettings)
      result.timeLinks=links
      for(const code of new Set(links.map(p=>p.code))){
        const expected=links.filter(p=>p.code===code).reduce((n,p)=>n+p.amount,0)
        if(expected>0&&result.appliedItemAmounts?.[code]!==expected)throw Error(code+' 설정·정산액 불일치')
        if(expected<0&&!result.calculationEvidence?.some(e=>e.code===code&&e.source.includes('보상휴가')))throw Error('보상휴가 전환 시 근태 연동 기본 산출식을 적용하세요.')
      }
      // Check employee-copy completeness at calculation time; legacy paid rows are never recalculated here.
      const audit=wageStatementAudit({run:{...run,attendanceStale:false,itemSnapshot:items},entry,result})
      result.warnings.push(...audit.filter(check=>!check.ok).map(check=>'명세서: '+check.label))
      const previous=previousMap.get(entry.employmentId)
      if(previous && previous.grossPay>0){
        const change=(result.grossPay-previous.grossPay)/previous.grossPay
        if(Math.abs(change)>=0.2) result.warnings.push(`직전 마감월 대비 총지급액이 ${change>=0?'+':''}${Math.round(change*100)}% 변동했습니다.`)
      }
      return result
    }); const now=new Date().toISOString()
    if(seedPremiums){
      const invalid=results.some(r=>r.errors.length||['P120','P121','P122'].some((code,i)=>
        decemberCases[r.employmentId].includes(i)!==((r.appliedItemAmounts?.[code]??0)>0)))
      if(invalid){
        tx.abort()
        await done.catch(()=>{})
        return []
      }
      tx.objectStore(STORES.meta).put({id:premiumDemoKey,value:entries.map(e=>e.employmentId)})
      tx.objectStore(STORES.auditLogs).put({id:crypto.randomUUID(),occurredAt:now,actor:'SYSTEM',action:'SEED_DECEMBER_PREMIUMS',
        entityType:'PAYROLL_RUN',entityId:runId,detail:JSON.stringify(entries.map(e=>[e.employmentId,e.attendanceRevision]))})
    }
    const entryStore=tx.objectStore(STORES.payrollEntries); const resultStore=tx.objectStore(STORES.payrollResults)
    results.forEach((result)=>resultStore.put(result)); entries.forEach((entry)=>entryStore.put({...entry,status:results.find((r)=>r.employmentId===entry.employmentId)?.errors.length?'ERROR':'CALCULATED',updatedAt:now}))
    if(!seedPremiums)tx.objectStore(STORES.payrollRuns).put({...run,settlementSnapshot:settlementSettings,itemSnapshot:items.map(i=>({...i,formula:i.calculationMode==='FORMULA'?i.formula:standardFormula(i.code)})),itemOverrides:effectiveOverrides,attendanceStale:false,status:validate&&results.every(r=>r.errors.length===0)?'VALIDATED':'CALCULATED',calculatedAt:now,validatedAt:validate&&results.every(r=>r.errors.length===0)?now:null,confirmedAt:null})
    if(!seedPremiums)tx.objectStore(STORES.auditLogs).put({id:`AUD-${crypto.randomUUID()}`,occurredAt:now,actor:'HR_ADMIN',action:'CALCULATE_PAYROLL_RUN',entityType:'PAYROLL_RUN',entityId:runId,detail:`${run.period} 급여를 ${entries.length}명 대상으로 계산했습니다.`} satisfies AuditLog)
    if(validate)tx.objectStore(STORES.auditLogs).put({id:`AUD-${crypto.randomUUID()}`,occurredAt:now,actor:'HR_ADMIN',action:'VALIDATE_PAYROLL_RUN',entityType:'PAYROLL_RUN',entityId:runId,detail:`검증 결과 경고 ${results.reduce((n,r)=>n+r.warnings.length,0)}건, 오류 ${results.reduce((n,r)=>n+r.errors.length,0)}건`} satisfies AuditLog)
    await done; return results
    } catch(error) {try{tx.abort()}catch{} await done.catch(()=>{});throw error}
  }

  async validatePayrollRun(runId:string):Promise<{warnings:number;errors:number}>{
    const results=await this.calculatePayrollRun(runId,undefined,true)
    return {warnings:results.reduce((n,r)=>n+r.warnings.length,0),errors:results.reduce((n,r)=>n+r.errors.length,0)}
  }

  private async assertPayrollConfirmationSources(tx:IDBTransaction,run:PayrollRun){
      const entries=await requestToPromise<PayrollEntry[]>(tx.objectStore(STORES.payrollEntries).getAll())
      guardPayments((await requestToPromise<Company[]>(tx.objectStore(STORES.company).getAll()))[0],run,entries)
      const summaries=await requestToPromise<AttendanceMonthlySummary[]>(tx.objectStore(STORES.attendanceMonthlySummaries).getAll())
      const profiles=await requestToPromise<SocialInsuranceProfile[]>(tx.objectStore(STORES.socialInsuranceProfiles).getAll()),results=await requestToPromise<PayrollResult[]>(tx.objectStore(STORES.payrollResults).getAll())
      for(const e of entries.filter(e=>e.runId===run.id)){
        const {from,to}=qualificationWindow(e,run.period),current=resolveInsurance(profiles,e.employmentId,from,to),result=results.find(r=>r.runId===run.id&&r.employmentId===e.employmentId)
        if(current.errors.length)throw new Error(e.employeeNumberSnapshot+': '+current.errors.join(' / '))
        if(current.source!==e.insuranceQualificationSnapshot?.source||!result||result.errors.length)throw new Error('보험자격·급여 결과가 변경되었거나 미검증입니다. 다시 계산·검증하세요.')
      }
      const all=<T>(s:string)=>requestToPromise<T[]>(tx.objectStore(s).getAll()),settings=await all<AttendanceSetting>(STORES.attendanceSettings),schedules=await all<WorkSchedule>(STORES.workSchedules),daily=await all<AttendanceDailyRecord>(STORES.attendanceDailyRecords),events=await all<CalendarEvent>(STORES.calendarEvents),documents=await all<import('../../modules/operations/operations').PolicyDocument>(STORES.policyDocuments),employments=await all<Employment>(STORES.employments),assignments=await all<Assignment>(STORES.assignments)
      for(const e of entries.filter(e=>e.runId===run.id&&e.calculationInputs)){
        const employment=employments.find(v=>v.id===e.employmentId)!,setting=settings.find(s=>s.employmentId===e.employmentId),schedule=schedules.find(s=>s.id===setting?.workScheduleId),assignment=assignments.filter(a=>a.employmentId===e.employmentId&&a.effectiveFrom<=run.period+'-31').sort((a,b)=>b.effectiveFrom.localeCompare(a.effectiveFrom))[0],employee={employmentId:e.employmentId,organizationId:assignment?.organizationId??'',hireDate:employment.hireDate,terminationDate:employment.terminationDate}
        if(e.premiumSourceSignature!==premiumSourceSignature(daily,employee,setting,schedule,events,documents,run.period))throw new Error('계약·휴일·주간 근태 원본 변경: 다시 계산·검증하세요.')
        const a=summaries.find(a=>a.employmentId===e.employmentId&&a.period===run.period),i=e.calculationInputs!
        if(!a||e.attendanceRevision!==(a.revision??0)||i.overtimeHours!==a.overtimeHours||i.nightHours!==a.nightHours||i.holidayHours!==a.holidayHours)throw new Error('계산에 사용한 근태와 원본이 다릅니다. 다시 검증하세요.')
      }
  }

  async setPayrollRunStatus(runId:string,status:PayrollRunStatus):Promise<PayrollRun>{
    const tx=this.requireDb().transaction([STORES.payrollRuns,STORES.payrollEntries,STORES.attendanceMonthlySummaries,STORES.company,STORES.auditLogs,STORES.socialInsuranceProfiles,STORES.payrollResults,STORES.attendanceSettings,STORES.workSchedules,STORES.calendarEvents,STORES.policyDocuments,STORES.employments,STORES.assignments,STORES.attendanceDailyRecords],'readwrite'),done=txDone(tx)
    try {
    const run=await requestToPromise<PayrollRun|undefined>(tx.objectStore(STORES.payrollRuns).get(runId)); if(!run) throw new Error('급여 Run을 찾을 수 없습니다.')
    if(!['CONFIRMED','CLOSED','PAID'].includes(status)) throw new Error('확정 또는 마감 전환만 허용됩니다.')
    if(run.attendanceStale) throw new Error('근태 또는 휴직이 변경되었습니다. 다시 계산·검증하세요.')
    if(run.status==='PAID'||run.status==='CLOSED'&&status!=='PAID') throw new Error('마감된 급여 Run은 상태를 변경할 수 없습니다.')
    if(status==='CONFIRMED' && run.status!=='VALIDATED') throw new Error('검증 완료 후에만 급여를 확정할 수 있습니다.')
    if(status==='CLOSED' && !(await requestToPromise<Company[]>(tx.objectStore(STORES.company).getAll()))[0]?.attendanceClosed?.[run.period])throw new Error('먼저 해당 월의 근태 마감을 완료하세요.')
    if(status==='CLOSED' && run.status!=='CONFIRMED') throw new Error('확정된 급여만 마감할 수 있습니다.')
    if(status==='PAID'&&run.status!=='CLOSED')throw new Error('급여 마감 후에만 지급 완료할 수 있습니다.')
    if(status==='CONFIRMED')await this.assertPayrollConfirmationSources(tx,run)
    const now=new Date().toISOString(); const next:PayrollRun={...run,status,paidAt:status==='PAID'?now:run.paidAt,confirmedAt:status==='CONFIRMED'?now:run.confirmedAt,closedAt:status==='CLOSED'?now:run.closedAt}
    if(status==='PAID'){
      const company=(await requestToPromise<Company[]>(tx.objectStore(STORES.company).getAll()))[0],book=company.timeOffice
      if(book){
        guardPayments(company,run,await requestToPromise<PayrollEntry[]>(tx.objectStore(STORES.payrollEntries).getAll()))
        const events=await requestToPromise<CalendarEvent[]>(tx.objectStore(STORES.calendarEvents).getAll())
        for(const g of book.grants)if(g.close?.status==='확정'&&g.close.period===run.period&&g.close.amount){
          g.close.paidAt=now;g.close.runId=run.id;g.history.push({by:'HR_ADMIN',at:now,action:run.period+' 지급 완료'});book.rev++
          const e=events.find(e=>e.work?.grantId===g.id&&e.work.templateId==='TIME-CLOSE')
          if(e?.work){e.work.status='완료';e.work.revision++;e.work.history.push({at:now,reason:run.period+' 지급 완료'});e.work.stages.forEach(s=>{s.status='완료';s.completedAt||=run.payDate});tx.objectStore(STORES.calendarEvents).put(e)}
        }
        tx.objectStore(STORES.company).put(company)
      }
    }
    tx.objectStore(STORES.payrollRuns).put(next); tx.objectStore(STORES.auditLogs).put({id:`AUD-${crypto.randomUUID()}`,occurredAt:now,actor:'HR_ADMIN',action:`PAYROLL_${status}`,entityType:'PAYROLL_RUN',entityId:runId,detail:`${run.period} 급여 Run 상태를 ${status}로 변경했습니다.`} satisfies AuditLog)
    await done; return next
    }catch(error){try{tx.abort()}catch{}await done.catch(()=>{});throw error}
  }

  async confirmRecords(section:import('../../modules/payroll/payrollRepository').ConfirmSection,ids:string[]):Promise<void>{
    const stores={attendance:STORES.attendanceMonthlySummaries,annual:STORES.annualLeaveLedgers,daily:STORES.dailyWorkRecords,retirement:STORES.retirementSettlements,yearend:STORES.yearEndTaxCases}
    if(!ids.length||new Set(ids).size!==ids.length)throw new Error('확정할 자료를 선택하세요.')
    const store=stores[section],now=new Date().toISOString()
    const tx=this.requireDb().transaction([store,STORES.auditLogs,...(section==='daily'?[STORES.dailyWorkers,STORES.payrollItemMasters,STORES.company]:[])],'readwrite'),done=txDone(tx)
    const requests=ids.map(id=>requestToPromise(tx.objectStore(store).get(id)))
    try{
      const rows=await Promise.all(requests)
      if(rows.some(r=>!r))throw new Error('먼저 입력값을 저장한 뒤 확정하세요.')
      if(section==='daily'){
        const workers=await requestToPromise<DailyWorker[]>(tx.objectStore(STORES.dailyWorkers).getAll()),items=await requestToPromise<PayrollItemMaster[]>(tx.objectStore(STORES.payrollItemMasters).getAll())
        const paidDays=await requestToPromise<DailyWorkRecord[]>(tx.objectStore(STORES.dailyWorkRecords).getAll())
        for(const row of rows as DailyWorkRecord[]){const w=workers.find(w=>w.id===row.dailyWorkerId);if(!w)throw new Error('일용직 원장이 없습니다.');const current=calculateDailyWorkRecord(row.payDate&&row.dailyRateSnapshot?{...w,dailyRate:row.dailyRateSnapshot}:w,row.workDate,row.hours,row.note,row,items);
        if(row.payDate){
          const batch=paidDays.filter(r=>r.dailyWorkerId===row.dailyWorkerId&&r.payDate===row.payDate)
          const paid=dailyPayment(batch,row.payDate).find(r=>r.id===row.id)!
          current.incomeTax=paid.incomeTax;current.localIncomeTax=paid.localIncomeTax;current.netPay=current.grossPay-paid.totalDeductions
        }
        if(current.insuranceErrors?.length)throw new Error(current.insuranceErrors.join(' / '));if(['grossPay','incomeTax','localIncomeTax','employmentInsurance','netPay'].some(k=>current[k as keyof DailyWorkRecord]!==row[k as keyof DailyWorkRecord])||JSON.stringify(current.insuranceQualificationSnapshot)!==JSON.stringify(row.insuranceQualificationSnapshot))throw new Error('일용직 자격·공제액 변경: 근무내역을 다시 저장하세요.')}
      }
      if(section==='yearend'&&rows.some(r=>r.estimatedFinalTax===null))throw new Error('최종 소득세를 입력한 뒤 확정하세요.')
      if(rows.some(r=>r.confirmedAt||r.status==='CONFIRMED'))throw new Error('이미 확정된 자료입니다.')
      for(const r of rows)tx.objectStore(store).put({...r,confirmedAt:now,confirmedBy:'HR_ADMIN',...(['retirement','yearend'].includes(section)?{status:'CONFIRMED',manualEdited:true}:{})})
      tx.objectStore(STORES.auditLogs).put({id:`AUD-${crypto.randomUUID()}`,occurredAt:now,actor:'HR_ADMIN',action:'CONFIRM_'+section.toUpperCase(),entityType:section,entityId:ids.join(','),detail:JSON.stringify({before:rows,confirmedAt:now})})
      await done
    }catch(e){try{tx.abort()}catch{}await done.catch(()=>{});throw e}
  }

  private async persistSelectionUpgrade(){const c=await this.getCompany();if(c.recruiting?.selectionVersion)return;const next=upgradeRecruiting(c.recruiting??recruitingSeed()),tx=this.requireDb().transaction([STORES.company,STORES.auditLogs],'readwrite'),done=txDone(tx);tx.objectStore(STORES.company).put({...c,recruiting:next});tx.objectStore(STORES.auditLogs).put({id:`AUD-${crypto.randomUUID()}`,occurredAt:new Date().toISOString(),actor:'SYSTEM',action:'UPGRADE_SELECTION_EVALUATION',entityType:'RECRUITING',entityId:c.id,detail:'기존 평가 사본과 원점수를 보존하며 역량·질문·Calibration 저장구조와 Payroll 평가 실습자료를 보강했습니다.'} satisfies AuditLog);await done}
  async refreshIssues():Promise<void>{const [ops,employees,attendance,leaves,daily,runs,results,recruiting]=await Promise.all([this.operations(),this.listEmployees(),this.listAttendanceDailyRecords(),this.listLeaveCases(),this.listDailyWorkRecords(),this.listPayrollRuns(),this.getAll<PayrollResult>(STORES.payrollResults),this.recruiting()]);const generated:import('../../modules/operations/operations').Issue[]=[],now=new Date().toISOString();const add=(sourceType:string,sourceId:string,date:string,title:string,description:string,employmentId?:string,category=sourceType)=>generated.push({id:'ISS-'+sourceType+'-'+sourceId,occurredDate:date,title,description,sourceType,sourceId,employmentId,organizationId:employees.find(e=>e.employmentId===employmentId)?.organizationId,category,severity:'MEDIUM',status:'OPEN',manual:false,createdAt:now});const em=new Map(employees.map(e=>[e.employmentId,e]));for(const r of attendance){const issue=issueForAttendance(r,em.get(r.employmentId),ops.calendarEvents);if(issue)generated.push(issue);else if(r.absence||r.activity==='SICK')add('AttendanceDailyRecord',r.id,r.workDate,r.absence?'결근 확인':'병가 처리 확인',r.note||r.editReason||'근태·급여 지급 구분 확인',r.employmentId,'근태')}for(const l of leaves)add('LeaveCase',l.id,l.startDate,'휴직 및 보험 처리 검토',l.note,l.employmentId,'휴직');for(const r of daily)if(r.hours>0&&dayPolicy(r.workDate,ops.calendarEvents).off)add('DailyWorkRecord',r.id,r.workDate,'일용직 휴무일 근로',r.note||'실제 근로·휴일수당 근거 확인',undefined,'일용직');for(const r of results)if(r.errors.length||r.warnings.length){const run=runs.find(v=>v.id===r.runId);add('PayrollResult',r.id,(run?.period??now.slice(0,7))+'-01',r.errors.length?'급여 오류':'급여 검토사항',[...r.errors,...r.warnings].join(' / '),r.employmentId,'급여')}for(const e of ops.calendarEvents.filter(e=>e.scope==='HR'&&e.startDate===seoulDate()))add('CalendarEvent',e.id,e.startDate,'오늘 HR 일정 · '+e.title,e.note||'HR 일정 확인',undefined,'HR스케줄');for(const e of recruiting.events.filter(e=>e.status==='실패'))add('RecruitingEvent',e.id,now.slice(0,10),'채용 자동화 전달 실패',e.error||'연결 설정 확인',undefined,'채용');for(const e of employees)if(e.terminationDate&&e.terminationDate<e.hireDate)add('Employment',e.employmentId,seoulDate(),'고용기간 오류','입사·퇴사일 원천정보 확인',e.employmentId,'직원');const known=new Set(ops.issues.map(i=>i.id)),fresh=generated.filter(i=>!known.has(i.id));if(!fresh.length)return;const tx=this.requireDb().transaction([STORES.issues,STORES.auditLogs],'readwrite'),done=txDone(tx);fresh.forEach(i=>tx.objectStore(STORES.issues).put(i));tx.objectStore(STORES.auditLogs).put({id:crypto.randomUUID(),occurredAt:now,actor:'SYSTEM',action:'DERIVE_ISSUES',entityType:'ISSUE',entityId:'BATCH',detail:JSON.stringify({added:fresh.length,sourceIds:fresh.map(i=>i.sourceId)})});await done}
  async scheduleSources():Promise<ScheduleSources>{return {issues:(await this.operations()).issues,employees:await this.listEmployees(),runs:await this.listPayrollRuns(),leaves:await this.listLeaveCases(),ledgers:await this.listAnnualLeaveLedgers(),visas:await this.getAll<Visa>(STORES.visas)}}
  async populateWorkYear(year:number):Promise<void>{
    if(!Number.isInteger(year)||year<2020||year>2100)throw new Error('연도를 확인하세요.');const [sources,info,ops]=await Promise.all([this.scheduleSources(),this.companyInfo(),this.operations()]);
    const settings=payrollScheduleSettings(info)
    const candidates=[...adjacentCycles(year,settings),
      ...generateWorkYear(year,sources,info,ops.calendarEvents.filter(e=>e.scope==='COMPANY'),ops.calendarEvents),
      ...documentTasks(year,ops.policyDocuments)]
    const tx=this.requireDb().transaction([STORES.calendarEvents,STORES.auditLogs,STORES.meta,STORES.company,STORES.payrollRuns],'readwrite')
    const done=txDone(tx),store=tx.objectStore(STORES.calendarEvents),now=new Date().toISOString()
    const imported=!!await requestToPromise(tx.objectStore(STORES.meta).get('importedData'))
    const demoCompany=(await requestToPromise<Company[]>(tx.objectStore(STORES.company).getAll()))[0]?.id.startsWith('DEMO')
    const demo=!imported && demoCompany && !!await requestToPromise(tx.objectStore(STORES.meta).get(DEMO_WORK_META_KEY))
    const liveRuns=await requestToPromise<PayrollRun[]>(tx.objectStore(STORES.payrollRuns).getAll())
    let added=0,updated=0
    for(const c of candidates.filter(e=>e.work)){
      const old=await requestToPromise(store.get(c.id)) as CalendarEvent|undefined
      if(old?.work?.deletedAt)continue
      if(old?.work && oldDecemberPayroll(old)){
        const w=old.work,run=liveRuns.find(r=>r.period===w.period)
        if((!run||!['CONFIRMED','CLOSED','PAID'].includes(run.status))&&
          (!run||run.payDate===c.work!.payrollAnchor)){
          const next=structuredClone(c)
          next.work!.approval=w.approval??{approvedAt:now,approvedBy:'USER_REQUEST_V077',proposalId:'INITIAL-'+c.id}
          next.work!.revision=(w.revision??0)+1
          next.work!.history=[...w.history,{at:now,reason:'구형 12월 실습 급여를 지급일 포함 5일 이내로 재배치'}]
          next.updatedAt=now
          tx.objectStore(STORES.auditLogs).add({id:crypto.randomUUID(),occurredAt:now,actor:'SYSTEM',
            action:'UPGRADE_DEMO_SETTLEMENT_WEEK',entityType:'calendarEvents',entityId:old.id,detail:JSON.stringify({before:old,afterRevision:next.work!.revision})})
          store.put(next)
          updated++
        }
        continue
      }
      if(old?.work?.approval){
        const w=old.work
        // Refresh untouched legacy auto-generated wide windows (DOC-*, MONTH-4, COVERAGE-*) and 5-stage RULES.
        const untouched=!w.manual&&!old.note&&!w.stages.some(s=>s.manual||s.files.length||s.receiptDate||s.externalHours||s.waitingHours||s.employeeHours)
        const legacyDocNotice=untouched&&w.templateId.startsWith('DOC-')&&!w.workflowDocumentId&&w.stages.length===3&&w.stages.every(s=>s.startDate.endsWith('-01')&&s.endDate.endsWith('-28'))
        const legacyWorkRulesDoc=untouched&&!!w.workflowDocumentId&&w.stages.length===c.work!.stages.length&&old.startDate.endsWith('-01')&&old.endDate.endsWith('-28')
        const legacyWideReview=untouched&&(w.templateId==='MONTH-4'||w.templateId.startsWith('COVERAGE-'))&&old.startDate.endsWith('-05')&&old.endDate.endsWith('-20')
        const legacyFiveStageRules=untouched&&w.templateId==='RULES'&&w.stages.length===5&&c.work!.stages.length===7&&w.status==='예정'&&w.stages.every(s=>s.status==='예정')
        if(legacyDocNotice||legacyWorkRulesDoc||legacyWideReview||legacyFiveStageRules){
          const next=structuredClone(c)
          next.work!.approval=w.approval
          next.work!.revision=(w.revision??0)+1
          next.work!.history=[...w.history,{at:now,reason:legacyFiveStageRules?'취업규칙 7단계 절차 표준화':'자동 생성 업무 기간 현실화'}]
          next.updatedAt=now
          const finalEvent=(demo&&!w.workflowDocumentId&&next.startDate<=DEMO_WORK_CUTOFF)?completeWorkEventThroughCutoff(next,DEMO_WORK_CUTOFF).event:next
          store.put(stripWorkflowState(finalEvent))
          updated++
          continue
        }
        if(w.templateId!=='PAYROLL' && w.templateId!=='MONTH-0')continue
        const currentRun=liveRuns.find(r=>r.period===w.period)
        const sourceRun=sources.runs.find(r=>r.period===w.period)
        if(currentRun?.payDate!==sourceRun?.payDate || currentRun?.id!==sourceRun?.id ||
          (currentRun&&['CONFIRMED','CLOSED','PAID'].includes(currentRun.status)))continue
        // Restored payroll templates follow the same policy. Only recognized sample progress may be replaced.
        const refreshed=(!imported || w.templateId==='PAYROLL') &&
          refreshSettlementPlan(old,c,demo || (w.templateId==='PAYROLL' && !!demoCompany),now)
        if(refreshed){
          if(w.status==='진행중'){
            tx.objectStore(STORES.auditLogs).put({id:crypto.randomUUID(),occurredAt:now,actor:'SYSTEM',
              action:'UPGRADE_DEMO_SETTLEMENT_WEEK',entityType:'calendarEvents',entityId:old.id,
              detail:JSON.stringify({before:old,afterRevision:refreshed.work!.revision})})
          }
          store.put(refreshed)
          updated++
          continue
        }
        if(w.templateId!=='PAYROLL'||w.manual||['완료','취소'].includes(w.status))continue
        // Keep manually processed legacy plans intact. A changed payday can still move pending stages.
        if(!w.payrollReview && c.work!.payrollAnchor===w.payrollAnchor)continue
        const changes=payrollChanges(old,currentRun,settings,ops.calendarEvents)
        if(changes.length){
          const next=applyPayrollChanges(old,changes,currentRun,settings,ops.calendarEvents)
          next.work!.revision=(w.revision??0)+1
          next.work!.history.push({at:now,reason:'급여 지급일·회사휴무 기준 변경에 따른 미완료 자동 단계 갱신'})
          store.put(stripWorkflowState(next))
          updated++
        }else if(currentRun&&currentRun.payDate===w.payrollAnchor&&w.payrollRunId!==currentRun.id){
          store.put({...old,work:{...w,payrollRunId:currentRun.id,anchorType:'급여월',revision:(w.revision??0)+1}})
          updated++
        }
        continue
      }
      const next=old?.work?old:c
      next.work!.approval={approvedAt:now,approvedBy:'USER_REQUEST_V077',proposalId:'INITIAL-'+c.id}
      store.put(stripWorkflowState(next))
      added++
    }
    if(added||updated)tx.objectStore(STORES.auditLogs).put({id:crypto.randomUUID(),occurredAt:now,actor:'SYSTEM',action:'POPULATE_WORK_SCHEDULE',entityType:'calendarEvents',entityId:String(year),detail:JSON.stringify({added,updated,basis:'사용자 요청: 원장·급여 지급일·공지 기준 운영계획 기본 입력'})});await done
  }
  async setScheduleImportance(id:string,important:boolean){const tx=this.requireDb().transaction(STORES.calendarEvents,"readwrite"),done=txDone(tx),store=tx.objectStore(STORES.calendarEvents);const row=await requestToPromise(store.get(id)) as CalendarEvent|undefined;if(row&&!row.work?.deletedAt)store.put({...row,important});await done;if(!row||row.work?.deletedAt)throw new Error("일정을 찾을 수 없습니다.")}
  async saveWorkEvents(events:CalendarEvent[]):Promise<void>{
    const employees=await this.listEmployees();for(const e of events){validateOperation('calendarEvents',e,employees);validateWork(e,employees)}
    const tx=this.requireDb().transaction([STORES.calendarEvents,STORES.policyDocuments,STORES.issues,STORES.auditLogs],'readwrite'),done=txDone(tx);try{for(const input of events){const e=structuredClone(input),old=await requestToPromise(tx.objectStore(STORES.calendarEvents).get(e.id)) as CalendarEvent|undefined;
    if(old?.swap||e.swap)throw Error('휴일대체는 휴무 원장에서만 등록하세요.')
    if(old?.work?.grantId||e.work?.grantId){
      const w=old?.work,n=e.work
      if(!n||!w||w.grantId!==n.grantId||n.deletedAt||w.templateId!==n.templateId||JSON.stringify(n.annual)!==JSON.stringify(w.annual)||JSON.stringify(n.notice)!==JSON.stringify(w.notice)||n.stages.length!==w.stages.length||n.stages.some((s,i)=>s.startDate!==w.stages[i].startDate||s.endDate!==w.stages[i].endDate||s.id!==w.stages[i].id))
        throw Error('발생분·법정 기한·통보·지급은 원장 및 촉진 메뉴에서 변경하세요.')
      if(n.status==='완료'&&w.status!=='완료'&&(!w.annual||!w.notice?.receipt||!n.stages.some(s=>s.files.length)))throw Error('원장 처리내역과 서면 증빙을 확인하세요.')
    }
    if(old?.work&&(old.work.revision??0)!==(e.work?.revision??0))throw new Error('다른 화면에서 수정되었습니다. 새로고침하세요.');if(old?.work?.deletedAt)throw new Error('삭제된 일정은 수정할 수 없습니다.');const now=new Date().toISOString();if(e.work){e.work.revision=(old?.work?.revision??0)+1;e.work.approval={approvedAt:now,approvedBy:'HR_ADMIN',proposalId:'DIRECT-'+crypto.randomUUID()};e.work.history.push({at:now,reason:e.note||'사용자 직접 저장'});if(e.work.issueId&&!e.work.deletedAt){const issue=await requestToPromise(tx.objectStore(STORES.issues).get(e.work.issueId)) as import('../../modules/operations/operations').Issue;if(!issue)throw new Error('이슈 원본을 확인하세요.');const progress=issueSteps(issue).map((p,i)=>{const s=e.work!.stages[i];return s?{...p,owner:s.owner,dueDate:s.endDate,status:s.status==='완료'?'완료' as const:s.status==='취소'?'해당없음' as const:s.status==='진행중'?'진행' as const:'대기' as const,completedAt:s.completedAt,note:s.note}:p});validateIssueProgress(progress);tx.objectStore(STORES.issues).put({...issue,progress,status:e.work.status==='완료'?'CLOSED':'OPEN'})}if(e.work.workflowDocumentId){const doc=await requestToPromise(tx.objectStore(STORES.policyDocuments).get(e.work.workflowDocumentId)) as import('../../modules/operations/operations').PolicyDocument;if(!doc)throw new Error('취업규칙 원본이 없습니다.');const steps=doc.workflow?.map(p=>{const s=e.work!.stages.find(s=>s.policyStepId===p.id);return s?{...p,owner:s.owner,startDate:s.startDate,dueDate:s.endDate,status:s.status==='완료'?'완료' as const:s.status==='진행중'?'진행중' as const:s.status==='외부 회신 대기'?'보류' as const:'대기' as const,completedAt:s.completedAt,note:s.note,checks:s.checks}:p});if(e.work.status==='완료')e.work.completionWorkflow=structuredClone(steps);tx.objectStore(STORES.policyDocuments).put(archivePolicy(doc,{...doc,workflow:steps}))}}
    e.updatedAt=now;tx.objectStore(STORES.calendarEvents).put(stripWorkflowState(e));tx.objectStore(STORES.auditLogs).put({id:crypto.randomUUID(),occurredAt:now,actor:'HR_ADMIN',action:old?'UPDATE':'CREATE',entityType:'calendarEvents',entityId:e.id,detail:JSON.stringify({before:old,after:e})})}await done}catch(e){try{tx.abort()}catch{}await done.catch(()=>{});throw e}
  }
  async syncWorkYear(year:number):Promise<void>{if(!Number.isInteger(year)||year<2020||year>2100)throw new Error('연도를 확인하세요.');await proposeYear(this.requireDb(),year,await this.scheduleSources(),await this.companyInfo())}
  async planningReview(){return (await this.getCompany()).scheduleReview??{changes:[],records:[]}}
  async proposeWorkEvent(event:CalendarEvent){validateOperation('calendarEvents',event,await this.listEmployees());if(event.work)validateWork(event,await this.listEmployees());return proposeEvent(this.requireDb(),event)}
  proposeWorkSettings(settings:import('../../modules/operations/workSchedule').WorkSettings){return proposeSettings(this.requireDb(),settings)}
  proposePayDate(id:string,date:string){return proposePayDate(this.requireDb(),id,date)}
  reviewPlanningChange(id:string,action:'승인'|'보류',note:string){return reviewChange(this.requireDb(),id,action,note)}
  recordDocumentDelivery(row:import('../../modules/operations/planningReview').DeliveryRecord){return recordDelivery(this.requireDb(),row)}
  async updatePayrollPayDate(id:string,payDate:string){
    if(!validDate(payDate))throw new Error('지급일을 확인하세요.');const run=await this.getPayrollRun(id);if(!run||['CONFIRMED','CLOSED','PAID'].includes(run.status))throw new Error('확정 이전 급여월만 지급일을 변경할 수 있습니다.');
    const tx=this.requireDb().transaction([STORES.payrollRuns,STORES.payrollEntries,STORES.payrollResults,STORES.auditLogs],'readwrite'),done=txDone(tx);
    const current=tx.objectStore(STORES.payrollRuns).get(id);current.onsuccess=()=>{const actual=current.result as PayrollRun|undefined;if(!actual||['CONFIRMED','CLOSED','PAID'].includes(actual.status)){tx.abort();return}tx.objectStore(STORES.payrollRuns).put({...actual,payDate,status:'DRAFT',updatedAt:new Date().toISOString()});const entries=tx.objectStore(STORES.payrollEntries).index('byRunId').getAll(id);entries.onsuccess=()=>entries.result.forEach(e=>tx.objectStore(STORES.payrollEntries).put({...e,status:'DRAFT'}));const results=tx.objectStore(STORES.payrollResults).index('byRunId').getAllKeys(id);results.onsuccess=()=>results.result.forEach(key=>tx.objectStore(STORES.payrollResults).delete(key))};
    tx.objectStore(STORES.auditLogs).put({id:crypto.randomUUID(),occurredAt:new Date().toISOString(),actor:'HR_ADMIN',action:'PAY_DATE_UPDATE',entityType:'PayrollRun',entityId:id,detail:JSON.stringify({before:run.payDate,after:payDate,requiresRecalculation:true})});await done
  }

  async operations():Promise<OperationsData>{const entries=await Promise.all(operationStores.map(async name=>[name,await this.getAll(STORES[name])] as const));return Object.fromEntries(entries) as unknown as OperationsData}
  async saveOperation<K extends OperationStore>(name:K,row:OperationsData[K][number]){validateOperation(name,row,await this.listEmployees());if(name==='calendarEvents'&&((row as CalendarEvent).swap||(await this.getOne<CalendarEvent>(STORES.calendarEvents,row.id))?.swap))throw Error('휴일대체 원본은 일반 일정에서 변경할 수 없습니다.');if(name==='calendarEvents'&&(row as CalendarEvent).work)throw new Error('업무 일정은 변경안 검토·승인 후 반영하세요.');if(name==='policyDocuments'){const old=await this.getOne<import('../../modules/operations/operations').PolicyDocument>(STORES.policyDocuments,row.id);row=archivePolicy(old,row as import('../../modules/operations/operations').PolicyDocument) as OperationsData[K][number]}if(name==='calendarEvents')validateWork(row as CalendarEvent,await this.listEmployees());const before=await this.getOne<CalendarEvent>(STORES[name],row.id);if(name==='calendarEvents'&&(row as CalendarEvent).work){const e=row as CalendarEvent,w=e.work!;if(before?.work&&w.revision!==before.work.revision)throw new Error('다른 화면에서 수정되었습니다. 새로고침 후 다시 저장하세요.');w.revision=(before?.work?.revision??0)+1;w.history=[...(before?.work?.history??[]),{at:new Date().toISOString(),reason:e.note||'업무·단계·상태·증빙 수정'}]}if(name==='filingDrafts'&&before&&JSON.stringify(before)!==JSON.stringify(row))throw new Error('신고 초안 원천 스냅샷은 변경할 수 없습니다. 새 초안을 생성하세요.');const tx=this.requireDb().transaction([STORES[name],STORES.auditLogs],'readwrite'),done=txDone(tx);if(name==='calendarEvents'&&(row as CalendarEvent).work){const check=tx.objectStore(STORES[name]).get(row.id);check.onsuccess=()=>{if((check.result?.work?.revision??0)!==(before?.work?.revision??0)){tx.abort();return}tx.objectStore(STORES[name]).put(structuredClone(row))}}else tx.objectStore(STORES[name]).put(structuredClone(row));tx.objectStore(STORES.auditLogs).put({id:crypto.randomUUID(),occurredAt:new Date().toISOString(),actor:'HR_ADMIN',action:before?'UPDATE':'CREATE',entityType:name,entityId:row.id,detail:JSON.stringify({before,after:row})});await done}
  private async initializeOperations(){const marker=await this.getOne(STORES.meta,'operationsV7');if(marker)return;const existing=await this.operations(),now=new Date().toISOString(),tx=this.requireDb().transaction([STORES.calendarEvents,STORES.policyDocuments,STORES.meta,STORES.auditLogs],'readwrite'),done=txDone(tx);for(const event of calendarSeed())if(!existing.calendarEvents.some(x=>x.id===event.id))tx.objectStore(STORES.calendarEvents).put(event);for(const doc of [{id:'POL-MOEL-2026',category:'MOEL_STANDARD',title:'2026년 표준취업규칙 · 고용노동부 원문 기준',source:'https://www.moel.go.kr/policy/policydata/view.do?bbs_seq=20260200740',contents:'고용노동부 2026년 표준취업규칙 (2026.2.13 게시). 위 출처의 원본 첨부파일을 기준으로 회사 적용안과 비교·검토하세요. 이 레코드는 정부 문서를 대체하는 원문 복제본이 아닌 원본 연결 정보입니다.'},{id:'POL-COMPANY',category:'COMPANY_OPERATION',title:'회사 운영 정책 초안',source:'회사 HR 검토 초안',contents:'근로조건: 근로계약서와 적용 법령을 따른다. 연장·야간·휴일근로는 실제 근로시간을 기록하고 법정 가산수당을 검토한다. 법정 휴가·휴직을 회사 승인 여부로 축소하지 않는다. 변경 시 근로자 의견청취 및 불이익 변경 동의 요건을 검토한다.'},{id:'POL-TECH',category:'TECH_OPERATION',title:'기술기업 운영 정책 초안',source:'회사 운영 초안 · 정부 표준과 별도',contents:'장애대응·온콜: 대기와 실제 근로를 구분하여 기록한다. 야간·휴일 실제 대응시간과 휴게를 기록하고 수당·대체휴일을 법령과 합의에 따라 검토한다. 유연근무는 해당 제도 요건과 근로자 동의를 확인한다. 보안·원격근무 규정은 법정 근로조건을 축소하지 않는다.'},{id:'POL-BYLAW',category:'BYLAW',title:'사규 초안',source:'회사 사규 · HR 검토 필요',contents:'규정 관리: 담당자·시행일·버전·변경 사유를 기록한다. 보안·복무·복리후생 세부 규칙은 근로계약·취업규칙·법령과 충돌하지 않도록 검토한다.'}])if(!existing.policyDocuments.some(d=>d.id===doc.id))tx.objectStore(STORES.policyDocuments).put({...doc,version:1,effectiveDate:'2026-02-13',status:'Draft',reviewRequired:true,history:[]});tx.objectStore(STORES.meta).put({id:'operationsV7' ,value:'1'});tx.objectStore(STORES.auditLogs).put({id:crypto.randomUUID(),occurredAt:now,actor:'SYSTEM',action:'MIGRATE_V7_ADDITIVE',entityType:'DATABASE',entityId:'v7',detail:'v0.7.5 기반 7개 신규 저장소와 법정 캘린더를 추가. 직원·급여·확정·수기·가져오기 데이터는 보존.'});await done}
  async recruiting(){return upgradeRecruiting((await this.getCompany()).recruiting??recruitingSeed())}
  async saveRecruiting(state:RecruitingState){
    const c=await this.getCompany(),before=upgradeRecruiting(c.recruiting??recruitingSeed()),next=upgradeRecruiting(state),logs:AuditLog[]=[],now=new Date().toISOString()
    const audit=(action:string,id:string,detail:unknown,actor='HR_ADMIN')=>logs.push({id:`AUD-${crypto.randomUUID()}`,occurredAt:now,actor,action,entityType:'RECRUITING',entityId:id,detail:JSON.stringify(detail)})
    for(const connection of next.integrationConnections??[])validateConnection(connection)
    logs.push(...selectionAuditChanges(before,next))
    for(const t of next.templates??[]){saveTemplate(next,t);const old=before.templates?.find(x=>x.id===t.id);if(old&&JSON.stringify(old)!==JSON.stringify(t)&&t.version!==old.version+1)throw new Error('평가표 수정 시 새 버전이 필요합니다.')}
    for(const e of next.evaluations??[]){const old=before.evaluations?.find(x=>x.id===e.id);if(JSON.stringify(old)===JSON.stringify(e)||old&&old.status!=='DRAFT')continue;saveEvaluation({...before,candidates:next.candidates,interviews:next.interviews},e,e.status==='SUBMITTED');if(e.status==='SUBMITTED'){const checked=saveEvaluation({...before,candidates:next.candidates,interviews:next.interviews},e,true).evaluations!.find(x=>x.id===e.id)!;if(e.overallScore!==checked.overallScore)throw new Error('평가 총점을 확인하세요.')}if(e.status==='SUBMITTED')audit('SUBMIT_EVALUATION',e.id,e,e.evaluator)}
    for(const d of next.decisions??[])if(JSON.stringify(before.decisions?.find(x=>x.candidateId===d.candidateId))!==JSON.stringify(d)){decideCandidate(before,d);audit('HIRING_DECISION',d.candidateId,d,d.decidedBy)}
    for(const o of next.offers??[])if(JSON.stringify(before.offers?.find(x=>x.id===o.id))!==JSON.stringify(o)){saveOffer({...before,decisions:next.decisions},o);audit(before.offers?.some(x=>x.id===o.id)?'OFFER_STATUS_CHANGED':'CREATE_OFFER',o.id,o)}
    for(const candidate of before.candidates){const updated=next.candidates.find(x=>x.id===candidate.id);if(candidate.employmentId&&(!updated||updated.employmentId!==candidate.employmentId||updated.personId!==candidate.personId||updated.stage!=='채용완료'))throw new Error('입사전환 연결을 변경할 수 없습니다.');if(!candidate.employmentId&&updated?.employmentId)throw new Error('입사전환 기능을 사용하세요.')}
    const tx=this.requireDb().transaction([STORES.company,STORES.auditLogs],'readwrite'),done=txDone(tx);tx.objectStore(STORES.company).put({...c,recruiting:next});logs.forEach(l=>tx.objectStore(STORES.auditLogs).put(l));await done
  }
  async convertCandidate(input:OnboardingInput):Promise<{personId:string;employmentId:string}>{
    const stores=[STORES.company,STORES.persons,STORES.employments,STORES.assignments,STORES.compensations,STORES.organizations,STORES.auditLogs]
    const tx=this.requireDb().transaction(stores,'readwrite'),done=txDone(tx)
    try{
      const company=(await requestToPromise(tx.objectStore(STORES.company).getAll()))[0] as Company,state=upgradeRecruiting(company.recruiting??recruitingSeed()),candidate=state.candidates.find(c=>c.id===input.candidateId),offer=state.offers?.find(o=>o.id===input.offerId&&o.candidateId===input.candidateId)
      if(!candidate||candidate.employmentId)throw new Error('이미 입사전환되었거나 지원자가 없습니다.')
      if(!offer||offer.status!=='ACCEPTED')throw new Error('수락된 오퍼만 입사전환할 수 있습니다.')
      if(!state.decisions?.some(d=>d.candidateId===candidate.id&&d.decision==='PASS'))throw new Error('최종 합격을 확인하세요.')
      if(!/^\d{4}-\d{2}-\d{2}$/.test(input.birthDate)||Number.isNaN(Date.parse(input.birthDate))||new Date(input.birthDate).toISOString().slice(0,10)!==input.birthDate||input.birthDate>=offer.startDate)throw new Error('생년월일을 확인하세요.')
      if(!input.employeeNumber.trim()||!input.birthDate||!input.nationality.trim()||!input.workLocation.trim())throw new Error('사번·생년월일·국적·근무지를 입력하세요.')
      const org=await requestToPromise(tx.objectStore(STORES.organizations).get(offer.organizationId));if(!org||org.companyId!==company.id)throw new Error('오퍼 조직의 회사 소속을 확인하세요.')
      const existing=await requestToPromise(tx.objectStore(STORES.employments).getAll()) as Employment[];if(existing.some(e=>e.employeeNumber===input.employeeNumber.trim()))throw new Error('이미 사용 중인 사번입니다.')
      const personId=`PERSON-${crypto.randomUUID()}`,employmentId=`EMPLOY-${crypto.randomUUID()}`,now=new Date().toISOString()
      const person:Person={id:personId,fullName:candidate.name,englishName:'',hanjaName:'',birthDate:input.birthDate,gender:input.gender,domesticForeignType:input.nationality==='대한민국'?'DOMESTIC':'FOREIGN',nationality:input.nationality,reportingNationality:input.nationality,syntheticIdentifier:'',profileImageUrl:null,mobile:candidate.phone,phone:'',email:candidate.email,emergencyContactName:'',emergencyContactPhone:'',emergencyContactRelation:''}
      tx.objectStore(STORES.persons).add(person)
      tx.objectStore(STORES.employments).add({id:employmentId,personId,companyId:company.id,employeeNumber:input.employeeNumber.trim(),hireDate:offer.startDate,terminationDate:null,employmentType:'REGULAR',status:offer.startDate>seoulDate()?'PRE_HIRE':'ACTIVE'} satisfies Employment)
      tx.objectStore(STORES.assignments).add({id:`ASN-${crypto.randomUUID()}`,employmentId,organizationId:offer.organizationId,job:offer.job,grade:offer.grade,title:offer.title,workLocation:input.workLocation,effectiveFrom:offer.startDate,effectiveTo:null} satisfies Assignment)
      tx.objectStore(STORES.compensations).add({id:`COMP-${crypto.randomUUID()}`,employmentId,annualSalary:offer.annualSalary,effectiveFrom:offer.startDate,effectiveTo:null} satisfies CompensationSnapshot)
      tx.objectStore(STORES.company).put({...company,recruiting:{...state,candidates:state.candidates.map(c=>c.id===candidate.id?{...c,personId,employmentId,stage:'채용완료',history:[...(c.history??[]),{date:now,stage:'채용완료'}]}:c)}})
      tx.objectStore(STORES.auditLogs).add({id:`AUD-${crypto.randomUUID()}`,occurredAt:now,actor:'HR_ADMIN',action:'CONVERT_CANDIDATE_TO_EMPLOYEE',entityType:'CANDIDATE',entityId:candidate.id,detail:JSON.stringify({personId,employmentId,offerId:offer.id})} satisfies AuditLog)
      await done;return {personId,employmentId}
    }catch(e){try{tx.abort()}catch{}await done.catch(()=>{});throw e}
  }
  async withholdingDraft(id:string){return (await this.getCompany()).withholdingDrafts?.[id]}
  async saveWithholdingDraft(id:string,draft:import('../../modules/payroll/withholdingForm').WithholdingDraft){
    const tx=this.requireDb().transaction([STORES.company,STORES.auditLogs],'readwrite'),done=txDone(tx)
    try {
      const company=(await requestToPromise<Company[]>(tx.objectStore(STORES.company).getAll()))[0]
      if(!company)throw new Error('회사정보를 찾을 수 없습니다.')
      tx.objectStore(STORES.company).put({...company,withholdingDrafts:{...company.withholdingDrafts,[id]:structuredClone(draft)}})
      tx.objectStore(STORES.auditLogs).put({id:crypto.randomUUID(),occurredAt:new Date().toISOString(),actor:'HR_ADMIN',action:'SAVE_WITHHOLDING_FORM',entityType:'PAYROLL_RUN',entityId:id,detail:'별지 제21호 신고서 작성값 저장'})
      await done
    }catch(error){try{tx.abort()}catch{}await done.catch(()=>{});throw error}
  }
  async companyInfo():Promise<CompanyInfo>{const c=await this.getCompany();return {...defaultCompanyInfo,name:c.name,...c.reportingInfo}}
  async saveCompanyInfo(info:CompanyInfo){
    if(!info.name.trim()||!info.address.trim()||!info.representative.trim()||!/^\d{3}-?\d{2}-?\d{5}$/.test(info.businessNumber)||!/^\d{11}$/.test(info.managementNumber)||!/^\d{2,3}-\d{3,4}-\d{4}$/.test(info.telephone)||!/^\d{3}$/.test(info.occupationCode)||![1,3,5].includes(info.insuranceCode)||![1,2,3].includes(info.departureCode))throw new Error('회사정보의 필수값·번호 형식을 확인하세요. 회사 전화번호는 02-0000-0000 형태로 입력하세요.')
    if(info.nationalityCode!==undefined&&!/^\d{3}$/.test(info.nationalityCode))throw new Error('기본 국적코드는 3자리 숫자로 입력하세요.')
    if(info.ntsDailyTaxReport!==undefined&&!['Y',''].includes(info.ntsDailyTaxReport))throw new Error('국세청 일용근로소득 신고여부 값을 확인하세요.')
    if((info.impositionCode&&!/^\d{2}$/.test(info.impositionCode))||(info.impositionReasonCode&&!/^\d{2}$/.test(info.impositionReasonCode)))throw new Error('보험료부과구분 부호·사유는 공란 또는 2자리 숫자 코드를 입력하세요.')
    if(info.foundedOn&&!validDate(info.foundedOn))throw new Error('회사설립일을 확인하세요.');if(info.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(info.email))throw new Error('회사 이메일 형식을 확인하세요.');for(const rate of [info.industrialAccidentEmployerRate,info.employmentInsuranceEmployerAdditionalRate])if(rate!=null&&(!Number.isFinite(rate)||rate<0||rate>100))throw new Error('보험요율 범위는 0~100%입니다.');
    await this.updateCompanyWithAudit('UPDATE_COMPANY_INFO',c=>({...c,name:info.name,reportingInfo:info}))
  }
  private async updateCompanyWithAudit(action:string,update:(company:Company)=>Company){
    const tx=this.requireDb().transaction([STORES.company,STORES.auditLogs],'readwrite'),done=txDone(tx)
    try {
      const before=(await requestToPromise<Company[]>(tx.objectStore(STORES.company).getAll()))[0]
      if(!before)throw new Error('회사정보를 찾을 수 없습니다.')
      const after=update(before)
      tx.objectStore(STORES.company).put(after)
      const snapshot=(c:Company)=>action==='UPDATE_COMPANY_INFO'?c.reportingInfo:c.settlements
      tx.objectStore(STORES.auditLogs).add({id:crypto.randomUUID(),occurredAt:new Date().toISOString(),actor:'HR_ADMIN',action,entityType:'COMPANY',entityId:before.id,detail:JSON.stringify({before:snapshot(before),after:snapshot(after)})})
      await done
    }catch(error){try{tx.abort()}catch{}await done.catch(()=>{});throw error}
  }
  async settlements():Promise<SettlementSetting[]>{return (await this.getCompany()).settlements??defaultSettlements}
  async saveSettlements(rows:SettlementSetting[]){
    if(rows.length!==defaultSettlements.length||new Set(rows.map(r=>r.name)).size!==rows.length||rows.some(r=>!defaultSettlements.some(d=>d.name===r.name)||!['안함','완납·1차분','2차분','3차분'].includes(r.yearEnd)))throw new Error('정산항목과 차수를 확인하세요.')
    const tx=this.requireDb().transaction([STORES.company,STORES.payrollRuns,STORES.payrollResults,STORES.auditLogs],'readwrite'),done=txDone(tx)
    try{const c=(await requestToPromise<Company[]>(tx.objectStore(STORES.company).getAll()))[0]
      const runs=(await requestToPromise<PayrollRun[]>(tx.objectStore(STORES.payrollRuns).getAll())).filter(r=>!['CONFIRMED','CLOSED','PAID'].includes(r.status)),ids=new Set(runs.map(r=>r.id))
      tx.objectStore(STORES.company).put({...c,settlements:rows});runs.forEach(r=>tx.objectStore(STORES.payrollRuns).put({...r,settlementSnapshot:undefined,status:'DRAFT',validatedAt:null,calculatedAt:null}))
      const results=await requestToPromise<PayrollResult[]>(tx.objectStore(STORES.payrollResults).getAll());results.filter(r=>ids.has(r.runId)).forEach(r=>tx.objectStore(STORES.payrollResults).delete(r.id))
      tx.objectStore(STORES.auditLogs).put({id:'AUD-'+crypto.randomUUID(),occurredAt:new Date().toISOString(),actor:'HR_ADMIN',action:'UPDATE_SETTLEMENT_SETTINGS',entityType:'COMPANY',entityId:c.id,detail:JSON.stringify({before:c.settlements,after:rows})});await done
    }catch(e){try{tx.abort()}catch{}await done.catch(()=>{});throw e}
  }
  async isAttendanceClosed(period:string){return !!(await this.getCompany()).attendanceClosed?.[period]}
  async closeAttendance(period:string){
    if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(period))throw new Error('마감월을 선택하세요.')
    const rows=await this.indexedRows<AttendanceMonthlySummary>(STORES.attendanceMonthlySummaries,'byPeriod',period)
    if(!rows.length)throw new Error('마감할 근태가 없습니다.')
    const periodRuns=(await this.listPayrollRuns()).filter(r=>r.period===period);const entries=(await Promise.all(periodRuns.map(r=>this.listPayrollEntries(r.id)))).flat()
    if(entries.some(e=>!rows.some(r=>r.employmentId===e.employmentId)))throw new Error('급여 대상자의 근태가 누락되었습니다.')
    const pending=rows.filter(r=>!r.confirmedAt);if(pending.length)await this.confirmRecords('attendance',pending.map(r=>r.id))
    const c=await this.getCompany();await this.put(STORES.company,{...c,attendanceClosed:{...c.attendanceClosed,[period]:new Date().toISOString()}})
  }
  async dailyClosedPeriods(){return (await this.getCompany()).dailyClosed??{}}
  async closeDaily(period:string){
    if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(period))throw new Error('마감월을 확인하세요.')
    const tx=this.requireDb().transaction([STORES.dailyWorkRecords,STORES.company,STORES.auditLogs],'readwrite'),done=txDone(tx)
    try{
      const rows=(await requestToPromise<DailyWorkRecord[]>(tx.objectStore(STORES.dailyWorkRecords).getAll())).filter(r=>r.workDate.startsWith(period)),c=(await requestToPromise<Company[]>(tx.objectStore(STORES.company).getAll()))[0]
      if(!rows.length||rows.some(r=>!r.confirmedAt))throw new Error('해당 월 전체 신고자료를 먼저 확정하세요.')
      if(rows.some(r=>r.insuranceErrors?.length||!r.insuranceQualificationSnapshot))throw new Error('보험자격 미확인 자료가 있습니다. 정정·재검증이 필요합니다.')
      tx.objectStore(STORES.company).put({...c,dailyClosed:{...c.dailyClosed,[period]:new Date().toISOString()}})
      tx.objectStore(STORES.auditLogs).put({id:'AUD-'+crypto.randomUUID(),occurredAt:new Date().toISOString(),actor:'HR_ADMIN',action:'CLOSE_DAILY',entityType:'DAILY',entityId:period,detail:'월 전체 확정·보험자격 검증 후 마감'})
      await done
    }catch(e){try{tx.abort()}catch{}await done.catch(()=>{});throw e}
  }
  private demoEntry(entry:PayrollEntry,run:PayrollRun,items:PayrollItemMaster[],leaves:LeaveCase[],dependents:Dependent[]){
    const {taxableAllowance,bonus}=demoPayrollAmounts(run.period,entry.employeeNumberSnapshot,entry.monthlyBasePay)
    const next={...entry,taxableAllowance,bonus,memo:'가상 계절수당 · 국세청 간이세액표'}
    if(entry.employeeNumberSnapshot==='E00001'&&run.period>='2026-10'&&!run.itemSnapshot&&!['PAID','CLOSED','CONFIRMED'].includes(run.status)){next.itemAmounts={...next.itemAmounts,P141:240000};next.nonTaxEligibility={...next.nonTaxEligibility,researchCategory:'GENERAL'};next.memo+=' · 가상 기술 연구 프로젝트 연구활동비(과세)';}
    const ds=dependents.filter(d=>d.employmentId===entry.employmentId&&d.basicDeductionEligible&&inEffect(d.effectiveStartDate,d.effectiveEndDate,run.payDate)),children=ds.filter(d=>d.relation==='자녀'&&Number(run.payDate.slice(0,4))-Number(d.birthDate.slice(0,4))>=8&&Number(run.payDate.slice(0,4))-Number(d.birthDate.slice(0,4))<=20).length
    next.basicDeductionCount=ds.length+1;next.childDeductionCount=children;const full=leaves.find(l=>l.employmentId===entry.employmentId&&l.companyPayRate===0&&l.startDate<=monthStart(run.period)&&(!l.endDate||l.endDate>=monthEnd(run.period)));if(full)next.employmentInsuranceBaseMonthly=next.taxableAllowance+next.bonus+next.otherEarnings
    const estimate=calculatePayrollEntry(next,run.period,run.itemSnapshot??items,run.itemOverrides,leaves,run.payDate)
    next.incomeTaxManual=simplifiedTax(estimate.taxableEarnings,ds.length+1,children,run.payDate)
    const result=calculatePayrollEntry(next,run.period,run.itemSnapshot??items,run.itemOverrides,leaves,run.payDate)
    if(result.errors.length)throw new Error(run.period+': '+entry.employeeNameSnapshot+' 더미 급여 변경 검증 실패: '+result.errors.join(' / '))
    return {entry:next,result}
  }
  private async isDemoHistoryComplete():Promise<boolean>{
    if(await this.getOne(STORES.meta,'importedData'))return true
    const [c,doneMeta]=await Promise.all([
      this.getCompany(),
      this.getOne(STORES.meta,DEMO_WORK_META_KEY),
    ])
    return Boolean(c.demoHistoryVersion && c.demoPayrollVersion && doneMeta)
  }

  async ensureRecentDemoReady():Promise<{historyReady:boolean;currentPeriod:string}>{
    const date=seoulDate()
    const currentPeriod=date.slice(0,7)
    const company=await this.getCompany()
    const allEmployees=await this.listEmployees()
    await seedDemoContractsIfEmpty(this.requireDb(),allEmployees,company.id)

    if(await this.isDemoHistoryComplete()){
      return {historyReady:true,currentPeriod}
    }

    const demoEmployees=allEmployees.filter(e=>/^EMPLOY-\d{5}$/.test(e.employmentId))
    const [existingSummaries,existingDaily,calendar,existingRuns,items,leaves,dependents]=await Promise.all([
      this.listAttendanceMonthlySummaries(),
      this.listAttendanceDailyRecords(),
      this.operations().then(o=>o.calendarEvents),
      this.listPayrollRuns(),
      this.listPayrollItemMasters(),
      this.listLeaveCases(),
      this.getAll<Dependent>(STORES.dependents),
    ])
    const summaryKeys=new Set(existingSummaries.map(r=>r.employmentId+'|'+r.period))
    const dailyKeys=new Set(existingDaily.map(r=>r.employmentId+'|'+r.workDate))
    const dailyByEmp=new Map<string,AttendanceDailyRecord[]>()
    for(const r of existingDaily){
      if(!r.workDate.startsWith(currentPeriod))continue
      const list=dailyByEmp.get(r.employmentId)??[]
      list.push(r)
      dailyByEmp.set(r.employmentId,list)
    }

    const pEnd=monthEnd(currentPeriod)
    const pStart=monthStart(currentPeriod)
    const lastDay=Math.min(Number(pEnd.slice(8,10)), date.startsWith(currentPeriod)?Number(date.slice(8,10)):Number(pEnd.slice(8,10)))
    const newDaily:AttendanceDailyRecord[]=[]
    const newSummaries:AttendanceMonthlySummary[]=[]

    if(!company.attendanceClosed?.[currentPeriod]){
      for(const e of demoEmployees){
        if(e.hireDate>pEnd||(e.terminationDate&&e.terminationDate<pStart))continue
        const empDays=dailyByEmp.get(e.employmentId)??[]
        for(let day=1;day<=lastDay;day++){
          const workDate=`${currentPeriod}-${String(day).padStart(2,'0')}`
          if(workDate<e.hireDate||(e.terminationDate&&workDate>e.terminationDate))continue
          const key=e.employmentId+'|'+workDate
          if(dailyKeys.has(key))continue
          const row=correctedDemoDay(e,workDate,demoEmployees,calendar)
          dailyKeys.add(key)
          empDays.push(row)
          newDaily.push(row)
        }
        const sumKey=e.employmentId+'|'+currentPeriod
        if(!summaryKeys.has(sumKey)&&empDays.length){
          const base:AttendanceMonthlySummary={
            id:`ATT-DEMO-${e.employmentId}-${currentPeriod}`,
            employmentId:e.employmentId,
            period:currentPeriod,
            organizationNameSnapshot:e.organizationName,
            gradeSnapshot:e.grade,
            jobSnapshot:e.job,
            scheduledHours:0,workedHours:0,overtimeHours:0,nightHours:0,holidayHours:0,leaveDays:0,absenceHours:0,lateMinutes:0,earlyLeaveMinutes:0,
          }
          newSummaries.push(summaryFromDaily(base,empDays))
          summaryKeys.add(sumKey)
        }
      }
      if(newDaily.length||newSummaries.length){
        const tx=this.requireDb().transaction([STORES.attendanceDailyRecords,STORES.attendanceMonthlySummaries],'readwrite'),done=txDone(tx)
        newDaily.forEach(r=>tx.objectStore(STORES.attendanceDailyRecords).put(r))
        newSummaries.forEach(r=>tx.objectStore(STORES.attendanceMonthlySummaries).put(r))
        await done
      }
    }

    const existingCurrentRun=existingRuns.find(r=>r.period===currentPeriod)
    if(!existingCurrentRun){
      const payDate=currentPeriod==='2026-12'?'2026-12-24':`${currentPeriod}-25`
      const run=await this.createPayrollRun({period:currentPeriod,payDate,note:'가상 월별 실습 급여'},true)
      const entries=await this.listPayrollEntries(run.id)
      const enriched:PayrollEntry[]=[]
      for(const entry of entries){
        if(entry.memo||entry.incomeTaxManual!==0||entry.taxableAllowance||entry.bonus||entry.overtimePay||entry.otherEarnings)continue
        enriched.push(this.demoEntry(entry,run,items,leaves,dependents).entry)
      }
      if(enriched.length){
        const txE=this.requireDb().transaction(STORES.payrollEntries,'readwrite'),doneE=txDone(txE)
        enriched.forEach(e=>txE.objectStore(STORES.payrollEntries).put(e))
        await doneE
      }
      await this.calculatePayrollRun(run.id,undefined,false)
    }

    return {historyReady:false,currentPeriod}
  }

  async ensureDemoHistory(onProgress?:(progress:{completed:number;total:number;label:string})=>void){
    if(await this.getOne(STORES.meta,'importedData'))return
    const yieldToMain=onProgress?()=>new Promise<void>(resolve=>setTimeout(resolve,0)):async()=>{}
    const totalSteps=21+21+4
    let completedSteps=0
    const report=(label:string)=>{
      completedSteps=Math.min(totalSteps,completedSteps+1)
      onProgress?.({completed:completedSteps,total:totalSteps,label})
    }
    const c=await this.getCompany(),date=seoulDate(),allEmpList=await this.listEmployees(),employees=allEmpList.filter(e=>/^EMPLOY-\d{5}$/.test(e.employmentId)),existing=await this.listAttendanceMonthlySummaries(),daily=await this.listAttendanceDailyRecords(),workers=await this.listDailyWorkers(),records=await this.listDailyWorkRecords()
    await seedDemoContractsIfEmpty(this.requireDb(),allEmpList,c.id)
    const calendar=(await this.operations()).calendarEvents,existingRuns=await this.listPayrollRuns()
    const dailyKeys=new Set(daily.map(r=>r.employmentId+'|'+r.workDate))
    const existingSummaryKeys=new Set(existing.map(r=>r.employmentId+'|'+r.period))
    const existingRecordKeys=new Set(records.map(r=>r.dailyWorkerId+'|'+r.workDate))
    const additions:AttendanceMonthlySummary[]=[],newDaily:AttendanceDailyRecord[]=[],newRecords:DailyWorkRecord[]=[]
    const issueDays:AttendanceDailyRecord[]=[]
    // Only add absent demo rows. Imported/manual/confirmed records remain authoritative.
    if(!c.demoHistoryVersion){
      for(let n=0;n<21;n++){const period=`${2025+Math.floor(n/12)}-${String(n%12+1).padStart(2,'0')}`
        const pStart=monthStart(period),pEnd=monthEnd(period),daysInMonth=Number(pEnd.slice(8))
        for(const e of employees){if(e.hireDate>pEnd||(e.terminationDate&&e.terminationDate<pStart)||existingSummaryKeys.has(e.employmentId+'|'+period))continue
          const base:AttendanceMonthlySummary={id:`ATT-DEMO-${e.employmentId}-${period}`,employmentId:e.employmentId,period,organizationNameSnapshot:e.organizationName,gradeSnapshot:e.grade,jobSnapshot:e.job,scheduledHours:0,workedHours:0,overtimeHours:0,nightHours:0,holidayHours:0,leaveDays:0,absenceHours:0,lateMinutes:0,earlyLeaveMinutes:0};
          const rows=Array.from({length:daysInMonth},(_,i)=>`${period}-${String(i+1).padStart(2,'0')}`).filter(d=>d>=e.hireDate&&(!e.terminationDate||d<=e.terminationDate)).map(d=>correctedDemoDay(e,d,employees,calendar));additions.push(summaryFromDaily(base,rows));existingSummaryKeys.add(e.employmentId+'|'+period)}
        for(const w of workers){if(w.startDate>pEnd||w.endDate&&w.endDate<pStart)continue
          for(const day of Array.from({length:28},(_,i)=>i+1).filter(day=>!dayPolicy(`${period}-${String(day).padStart(2,'0')}`,calendar).off).filter((_,i)=>i%5===0).slice(0,2+(n+workers.indexOf(w))%3)){const workDate=`${period}-${String(day).padStart(2,'0')}`;if(workDate>=w.startDate&&(!w.endDate||workDate<=w.endDate)&&!existingRecordKeys.has(w.id+'|'+workDate)){newRecords.push(calculateDailyWorkRecord(w,workDate,8,'가상 IT 이벤트 운영지원',{otherAllowance:20000,holidayAllowance:holidays2026[workDate]?Math.round(w.dailyRate*.5):0}));existingRecordKeys.add(w.id+'|'+workDate)}}}
        report(`${period} 근태 이력 생성`)
        if(onProgress)await yieldToMain()
      }
    }
    const cutoff=date<'2026-10-31'?date:'2026-10-31'
    if(date>='2026-10-01')for(const e of employees){if(c.attendanceClosed?.['2026-10']||existingRuns.some(r=>r.period==='2026-10'&&['CONFIRMED','CLOSED','PAID'].includes(r.status)))continue;const old=existing.find(r=>r.period==='2026-10'&&r.employmentId===e.employmentId);if(old?.confirmedAt||old?.manualEdited)continue
      for(let day=1;day<=Number(cutoff.slice(8));day++){const workDate=`2026-10-${String(day).padStart(2,'0')}`;if(e.hireDate>workDate||e.terminationDate&&e.terminationDate<workDate||dailyKeys.has(e.employmentId+'|'+workDate))continue
        if(c.demoScenarioVersion){newDaily.push(correctedDemoDay(e,workDate,employees,calendar));continue}const sick=workDate==='2026-10-02'&&employees.indexOf(e)%19===0;const off=[0,6].includes(new Date(workDate+'T00:00:00Z').getUTCDay());newDaily.push({id:`ATTD-DEMO-${e.employmentId}-${workDate}`,employmentId:e.employmentId,workDate,startTime:'09:00',endTime:'18:00',endNextDay:false,breakStart:'12:00',breakMinutes:60,holiday:false,absence:false,activity:off?'OFF':sick?'SICK':'WORK',workedHours:off||sick?0:8,overtimeHours:0,nightHours:0,holidayHours:0,holidayOvertimeHours:0,updatedAt:new Date().toISOString(),updatedBy:'DEMO',editReason:'서울 날짜까지 일별 누적'})}
      const days=[...daily,...newDaily].filter(r=>r.employmentId===e.employmentId&&r.workDate.startsWith('2026-10'));
      if(days.length&&(!old||newDaily.some(r=>r.employmentId===e.employmentId)))additions.push(summaryFromDaily(old??{id:`ATT-DEMO-${e.employmentId}-2026-10`,employmentId:e.employmentId,period:'2026-10',organizationNameSnapshot:e.organizationName,gradeSnapshot:e.grade,jobSnapshot:e.job,scheduledHours:0,workedHours:0,overtimeHours:0,nightHours:0,holidayHours:0,leaveDays:0,absenceHours:0,lateMinutes:0,earlyLeaveMinutes:0},days))
    }
    if(date>='2026-10-01'&&!c.dailyClosed?.['2026-10'])for(const w of workers)for(let day=1;day<=Number(cutoff.slice(8));day++){
      const workDate=`2026-10-${String(day).padStart(2,'0')}`
      if(dayPolicy(workDate,calendar).off||w.startDate>workDate||w.endDate&&w.endDate<workDate||existingRecordKeys.has(w.id+'|'+workDate))continue
      newRecords.push(calculateDailyWorkRecord(w,workDate,8,'가상 IT 이벤트 운영지원',{otherAllowance:20000,holidayAllowance:holidays2026[workDate]?Math.round(w.dailyRate*.5):0}))
      existingRecordKeys.add(w.id+'|'+workDate)
    }
    const tx=this.requireDb().transaction([STORES.attendanceMonthlySummaries,STORES.attendanceDailyRecords,STORES.dailyWorkRecords],'readwrite'),done=txDone(tx)
    additions.forEach(r=>tx.objectStore(STORES.attendanceMonthlySummaries).put(r));[...newDaily,...issueDays].forEach(r=>tx.objectStore(STORES.attendanceDailyRecords).put(r));newRecords.forEach(r=>tx.objectStore(STORES.dailyWorkRecords).put(r));await done
    report('시나리오 근태 보정')
    await this.upgradeDemoScenarios()
    if(!c.demoHistoryVersion){const runs=await this.listPayrollRuns();for(let n=0;n<21;n++){const period=`${2025+Math.floor(n/12)}-${String(n%12+1).padStart(2,'0')}`;if(!runs.some(r=>r.period===period)){const run=await this.createPayrollRun({period,payDate:`${period}-25`,note:'가상 월별 실습 급여'},true);await this.calculatePayrollRun(run.id)}report(`${period} 급여 계산·검증`);if(onProgress)await yieldToMain()}await this.put(STORES.company,{...(await this.getCompany()),demoHistoryVersion:1,demoPayrollVersion:1})}
    if(!(await this.getCompany()).demoPayrollVersion){
      const runs=(await this.listPayrollRuns()).filter(r=>r.note==='가상 월별 실습 급여'),items=await this.listPayrollItemMasters(),leaves=await this.listLeaveCases(),dependents=await this.getAll<Dependent>(STORES.dependents)
      const edits:PayrollEntry[]=[],results:PayrollResult[]=[]
      for(const run of runs)for(const entry of await this.listPayrollEntries(run.id)){
        if(['CONFIRMED','CLOSED','PAID'].includes(run.status)||entry.memo||entry.incomeTaxManual!==0||entry.taxableAllowance||entry.bonus||entry.overtimePay||entry.otherEarnings||entry.nonTaxableAllowance||entry.unpaidDeduction||entry.otherDeductions||Object.keys(entry.itemAmounts??{}).length)continue
        const {entry:next,result}=this.demoEntry(entry,run,items,leaves,dependents)
        edits.push(next);results.push(result)
      }
      const company=await this.getCompany(),tx=this.requireDb().transaction([STORES.payrollEntries,STORES.payrollResults,STORES.company,STORES.auditLogs],'readwrite'),done=txDone(tx)
      edits.forEach(e=>tx.objectStore(STORES.payrollEntries).put(e));results.forEach(r=>tx.objectStore(STORES.payrollResults).put(r));tx.objectStore(STORES.company).put({...company,demoPayrollVersion:1});tx.objectStore(STORES.auditLogs).put({id:'AUD-DEMO-TAX-V073',occurredAt:new Date().toISOString(),actor:'HR_ADMIN',action:'UPGRADE_GENERATED_DEMO_PAYROLL',entityType:'PAYROLL_ENTRY',entityId:'DEMO',detail:JSON.stringify({count:edits.length,scope:'untouched generated entries only',taxSource:'소득세법 시행령 별표2 2026.2.27'})});await done
    }
    const historical=(await this.listPayrollRuns()).filter(r=>r.note==='가상 월별 실습 급여'&&!c.demoRebuiltPeriods?.includes(r.period)&&r.period>='2025-01'&&r.period<='2026-09'&&!['CONFIRMED','CLOSED','PAID'].includes(r.status))
    if(historical.length){
      // Validate snapshots once and atomically install the historical demo baseline.
      const allEntries=await this.getAll<PayrollEntry>(STORES.payrollEntries),allResults=await this.getAll<PayrollResult>(STORES.payrollResults)
      const attendance=await this.listAttendanceMonthlySummaries(),nextRuns:PayrollRun[]=[],now=new Date().toISOString()
      for(const run of historical){
        const entries=allEntries.filter(e=>e.runId===run.id),results=allResults.filter(r=>r.runId===run.id),rows=attendance.filter(r=>r.period===run.period)
        if(!entries.length||entries.some(e=>!rows.some(r=>r.employmentId===e.employmentId)))throw new Error(`${run.period}: 급여 대상자의 근태가 누락되었습니다.`)
        let latest=run
        const reusable=run.status==='VALIDATED'&&!run.attendanceStale&&results.length===entries.length&&results.every(r=>!r.errors.length&&r.ruleVersion===PAYROLL_RULE_VERSION)&&entries.every(e=>e.status==='CALCULATED'&&e.insuranceQualificationSnapshot&&!e.insuranceQualificationSnapshot.errors.length)
        // An incomplete demo is reviewable data, not a reason to fail application startup or mark it paid.
        if(run.status==='CALCULATED'&&!run.attendanceStale&&results.length===entries.length&&results.some(r=>r.errors.length))continue
        if(!reusable){const validation=await this.validatePayrollRun(run.id);if(validation.errors)continue;latest=(await this.getPayrollRun(run.id))!}
        nextRuns.push({...latest,status:'PAID',validatedAt:latest.validatedAt??now,confirmedAt:latest.confirmedAt??now,closedAt:latest.closedAt??now,paidAt:`${latest.payDate}T09:00:00+09:00`})
      }
      if(nextRuns.length){
      const company=await this.getCompany(),attendanceClosed={...company.attendanceClosed};nextRuns.forEach(r=>attendanceClosed[r.period]=now)
      const tx=this.requireDb().transaction([STORES.payrollRuns,STORES.payrollEntries,STORES.payrollResults,STORES.socialInsuranceProfiles,STORES.attendanceMonthlySummaries,STORES.attendanceDailyRecords,STORES.attendanceSettings,STORES.workSchedules,STORES.calendarEvents,STORES.policyDocuments,STORES.employments,STORES.assignments,STORES.company,STORES.leaveCases,STORES.auditLogs],'readwrite'),done=txDone(tx)
      try{
      for(const candidate of nextRuns){
        const live=await requestToPromise<PayrollRun>(tx.objectStore(STORES.payrollRuns).get(candidate.id))
        if(live.status!=='VALIDATED'||live.attendanceStale||live.calculatedAt!==candidate.calculatedAt||live.validatedAt!==candidate.validatedAt)throw new Error('더미 이력 생성 중 급여가 변경되었습니다. 다시 조회하세요.')
        await this.assertPayrollConfirmationSources(tx,live)
      }
      nextRuns.forEach(r=>tx.objectStore(STORES.payrollRuns).put(r))
      attendance.filter(r=>nextRuns.some(run=>run.period===r.period)&&!r.confirmedAt).forEach(r=>tx.objectStore(STORES.attendanceMonthlySummaries).put({...r,confirmedAt:now,confirmedBy:'HR_ADMIN'}))
      tx.objectStore(STORES.company).put({...company,attendanceClosed})
      tx.objectStore(STORES.auditLogs).put({id:`AUD-${crypto.randomUUID()}`,occurredAt:now,actor:'HR_ADMIN',action:'INITIALIZE_PAID_DEMO_HISTORY',entityType:'PAYROLL_RUN',entityId:nextRuns.map(r=>r.id).join(','),detail:JSON.stringify({periods:nextRuns.map(r=>r.period),validation:'complete results without errors',status:'PAID'})})
      await done
      }catch(error){try{tx.abort()}catch{}await done.catch(()=>{});throw error}
      }
    }
    report('과거 급여 검증·마감 완료')
    if(onProgress)await yieldToMain()
    await this.upgradeDemoScenarios()
    await repairDemoOperations(this.requireDb(),await this.listEmployees())
    await seedLemonRetirement(this.requireDb(),await this.listEmployees())
    report('퇴직·4대보험 경감 정합성 동기화')
    if(onProgress)await yieldToMain()
    await this.ensureDemoInsuranceReductions()
    await this.ensureDemoWorkCompleted()
    await this.ensureDailySlipSample()
    await this.ensureDailySlipSample(true)
    if(c.id==='DEMO-CO-001'&&typeof document!=='undefined'&&typeof CanvasRenderingContext2D!=='undefined'&&!await this.getOne(STORES.meta,'demoResignationV2')){
      const {resignationForm}=await import('../../modules/contracts/resignationForm')
      const samples:Resignation[]=[]
      for(const [number,end] of [['00341','2025-06-20'],['00343','2025-08-20'],['00356','2026-09-20']]){
        const e=employees.find(v=>v.employmentId==='EMPLOY-'+number&&v.employeeNumber==='E'+number)
        if(!e||e.status!=='TERMINATED'||e.terminationDate!==end||e.departureReason||e.departureReasonCode)continue
        samples.push({employmentId:e.employmentId,terminationDate:end,reason:'개인 사정으로 인한 자진 퇴사 (실습용 예시)',
          file:resignationForm(e,c.name,end,end.slice(0,8)+'02','개인 사정으로 인한 자진 퇴사 (실습용 예시)',true)})
      }
      const tx=this.requireDb().transaction([STORES.meta,STORES.employments],'readwrite')
      const done=txDone(tx),meta=tx.objectStore(STORES.meta)
      if(!await requestToPromise(meta.get('importedData'))){
        for(const sample of samples){
          const id=resignationKey(sample)
          const worker=await requestToPromise<Employment|undefined>(tx.objectStore(STORES.employments).get(sample.employmentId))
          const prior=await requestToPromise<{value:Resignation}|undefined>(meta.get(id))
          if(worker?.terminationDate===sample.terminationDate&&prior&&!prior.value.reason&&prior.value.file.name===sample.file.name&&prior.value.file.dataUrl===sample.file.dataUrl){
            meta.put({id,value:{...prior.value,reason:sample.reason}})
          }
          if(worker?.terminationDate===sample.terminationDate&&!prior){
            validateResignation(sample,worker)
            meta.add({id,value:sample})
          }
        }
        meta.put({id:'demoResignationV2',value:true})
      }
      await done
    }
    if(!await this.getOne(STORES.meta,premiumDemoKey)){
      const dec=(await this.listPayrollRuns()).find(r=>r.period==='2026-12')
      if(dec?.status==='CALCULATED'&&dec.note==='가상 월별 실습 급여')await this.calculateRun(dec.id,undefined,false,employees)
    }
    report('전체 이력 동기화 완료')
  }
  private async ensureDemoInsuranceReductions(){
    if(await this.getOne(STORES.meta,'demoInsuranceReductionsV1')||await this.getOne(STORES.meta,'importedData'))return
    const company0=await this.getCompany()
    if(!company0.id.startsWith('DEMO')){
      await this.put(STORES.meta,{id:'demoInsuranceReductionsV1',value:'skip'})
      return
    }
    const [profiles,deps]=await Promise.all([
      this.getAll<SocialInsuranceProfile>(STORES.socialInsuranceProfiles),
      this.getAll<Dependent>(STORES.dependents),
    ])
    const disabledEmpIds=new Set(deps.filter(d=>d.disabilityStatus).map(d=>d.employmentId))
    const updates:SocialInsuranceProfile[]=[]
    for(const p of profiles){
      if(!/^SI-\d{5}-001$/.test(p.id))continue
      // Preserve any profile already explicitly configured by user or newer seed
      if(p.longTermCareReduction!==undefined&&p.longTermCareReductionBasis!==undefined)continue
      if(p.longTermCareReduction===true&&!p.longTermCareReductionBasis){
        const hasDisDep=disabledEmpIds.has(p.employmentId)
        updates.push({
          ...p,
          longTermCareReductionBasis:hasDisDep?'DEPENDENT_SEVERE_DISABILITY':'SELF_SEVERE_DISABILITY',
          longTermCareReductionNote:hasDisDep
            ?'건강보험 피부양자(등록 심한 장애인·장기요양 비수급자) · 노인장기요양보험법 시행령 제5조 30% 경감 (소득분위 무관)'
            :'근로자 본인 등록 심한 장애인(장애인복지법 제32조·장기요양 비수급자) · 노인장기요양보험법 시행령 제5조 30% 경감 (소득분위 무관)',
          basicLivelihoodReduction:p.basicLivelihoodReduction??false,
        })
        continue
      }
      if(p.longTermCareReduction===undefined){
        const isDisDep=disabledEmpIds.has(p.employmentId)
        const isE3=p.employmentId==='EMPLOY-00003'
        const isE6=p.employmentId==='EMPLOY-00006'
        if(isDisDep||isE3||isE6){
          updates.push({
            ...p,
            longTermCareReduction:true,
            longTermCareReductionBasis:isDisDep?'DEPENDENT_SEVERE_DISABILITY':isE3?'SELF_SEVERE_DISABILITY':'SELF_RARE_DISEASE',
            longTermCareReductionNote:isDisDep
              ?'건강보험 피부양자(등록 심한 장애인·장기요양 비수급자) · 노인장기요양보험법 시행령 제5조 30% 경감 (소득분위 무관)'
              :isE3
                ?'근로자 본인 등록 심한 장애인(장애인복지법 제32조·장기요양 비수급자) · 노인장기요양보험법 시행령 제5조 30% 경감 (소득분위 무관)'
                :'근로자 본인 보건복지부 고시 희귀난치성 질환자(장기요양 비수급자) · 노인장기요양보험법 시행령 제5조 30% 경감 (고소득·소득분위 무관)',
            healthDependentRegistered:isDisDep?true:p.healthDependentRegistered,
            basicLivelihoodReduction:false,
          })
        }
      }
    }
    const tx=this.requireDb().transaction([STORES.socialInsuranceProfiles,STORES.meta],'readwrite'),done=txDone(tx)
    updates.forEach(u=>tx.objectStore(STORES.socialInsuranceProfiles).put(u))
    tx.objectStore(STORES.meta).put({id:'demoInsuranceReductionsV1',value:String(updates.length)})
    await done
  }
  private async ensureDemoWorkCompleted(){
    if(await this.getOne(STORES.meta,DEMO_WORK_META_KEY)||await this.getOne(STORES.meta,'importedData'))return
    const company0=await this.getCompany()
    if(!company0.id.startsWith('DEMO')){
      await this.put(STORES.meta,{id:DEMO_WORK_META_KEY,value:DEMO_WORK_CUTOFF})
      return
    }
    const now=new Date().toISOString()

    // 1. 일용직 2026-11 근무내역 생성 + 2025-01~2026-11 확정·마감 (12월분은 익년 1/15 기한으로 미확정 유지)
    const [workers,rawDailyRecords,calendar0]=await Promise.all([
      this.listDailyWorkers(),
      this.listDailyWorkRecords(),
      this.getAll<CalendarEvent>(STORES.calendarEvents),
    ])
    const generatedDailyRecords:DailyWorkRecord[]=[]
    if(company0.demoHistoryVersion&&!company0.dailyClosed?.['2026-11']){
      const demoWorkers=workers.filter(w=>/^DW-\d{4}$/.test(w.id)&&w.startDate<='2026-11-30'&&(!w.endDate||w.endDate>='2026-11-01'))
      const bizDays=Array.from({length:30},(_,i)=>`2026-11-${String(i+1).padStart(2,'0')}`).filter(d=>!dayPolicy(d,calendar0).off)
      for(let wi=0;wi<demoWorkers.length;wi++){
        const w=demoWorkers[wi]
        if(rawDailyRecords.some(r=>r.dailyWorkerId===w.id&&r.workDate.startsWith('2026-11')))continue
        const picks=bizDays.filter((_,i)=>i%5===wi%5).slice(0,2+(wi%3))
        for(const workDate of picks){
          if(workDate<w.startDate||(w.endDate&&workDate>w.endDate))continue
          generatedDailyRecords.push(calculateDailyWorkRecord(w,workDate,8,'가상 IT 이벤트 운영지원',{otherAllowance:20000}))
        }
      }
    }
    const allDailyRecords=[...rawDailyRecords,...generatedDailyRecords]
    const dailyToConfirm=allDailyRecords.filter(r=>r.workDate<='2026-11-30'&&!r.confirmedAt&&!r.insuranceErrors?.length&&!!r.insuranceQualificationSnapshot).map(r=>({
      ...r,
      confirmedAt:`${nextBusinessDay(r.workDate.slice(0,7)==='2026-11'?'2026-12-15':`${Number(r.workDate.slice(0,4))+Math.floor(Number(r.workDate.slice(5,7))/12)}-${String(Number(r.workDate.slice(5,7))%12+1).padStart(2,'0')}-15`)}T15:00:00+09:00`,
      confirmedBy:'HR_ADMIN',
    }))
    const dailyClosedUpdate={...company0.dailyClosed}
    const dailyPeriodsToClose=new Set(allDailyRecords.filter(r=>r.workDate<='2026-11-30').map(r=>r.workDate.slice(0,7)))
    for(const period of dailyPeriodsToClose){
      if(dailyClosedUpdate[period])continue
      const rows=allDailyRecords.filter(r=>r.workDate.startsWith(period))
      if(rows.length&&rows.every(r=>!r.insuranceErrors?.length&&!!r.insuranceQualificationSnapshot)){
        const y=Number(period.slice(0,4)),m=Number(period.slice(5,7))
        const nextPeriod=`${y+Math.floor(m/12)}-${String(m%12+1).padStart(2,'0')}`
        dailyClosedUpdate[period]=`${nextBusinessDay(nextPeriod+'-15')}T17:00:00+09:00`
      }
    }
    if(generatedDailyRecords.length||dailyToConfirm.length||JSON.stringify(dailyClosedUpdate)!==JSON.stringify(company0.dailyClosed)){
      const txD=this.requireDb().transaction([STORES.dailyWorkRecords,STORES.company],'readwrite'),doneD=txDone(txD)
      generatedDailyRecords.forEach(r=>txD.objectStore(STORES.dailyWorkRecords).put(r))
      dailyToConfirm.forEach(r=>txD.objectStore(STORES.dailyWorkRecords).put(r))
      txD.objectStore(STORES.company).put({...company0,dailyClosed:dailyClosedUpdate})
      await doneD
    }

    // 2. 기존 브라우저 포함 2026-09 말 주간 경계·10~12월 근태 보강 + 10·11월 급여 지급완료(PAID) + 12월 급여 계산(CALCULATED) + 원천세 신고서(withholdingDrafts)
    const [employments,runs0,items0,leaves0,dependents0]=await Promise.all([
      this.getAll<Employment>(STORES.employments),
      this.listPayrollRuns(),
      this.listPayrollItemMasters(),
      this.listLeaveCases(),
      this.getAll<Dependent>(STORES.dependents),
    ])
    const demoEmps=employments.filter(e=>/^EMPLOY-\d{5}$/.test(e.id))
    const hasDemoBaseline=runs0.some(r=>r.period==='2026-09'&&r.status==='PAID')
    const backfilledDays:AttendanceDailyRecord[]=[]
    const backfilledMonths:AttendanceMonthlySummary[]=[]
    if(hasDemoBaseline){
      const [allEmpViews,calEvents,polDocs,attSettings,workScheds,allDailyAtt,allMonthlyAtt,cLive]=await Promise.all([
        this.listEmployees(),
        this.getAll<CalendarEvent>(STORES.calendarEvents),
        this.getAll<import('../../modules/operations/operations').PolicyDocument>(STORES.policyDocuments),
        this.getAll<AttendanceSetting>(STORES.attendanceSettings),
        this.getAll<WorkSchedule>(STORES.workSchedules),
        this.listAttendanceDailyRecords(),
        this.listAttendanceMonthlySummaries(),
        this.getCompany(),
      ])
      const demoEmpViews=allEmpViews.filter(e=>/^EMPLOY-\d{5}$/.test(e.employmentId))
      const dailyByKey=new Map(allDailyAtt.map(r=>[r.employmentId+'|'+r.workDate,r]))
      const monthlyByKey=new Map(allMonthlyAtt.map(m=>[m.employmentId+'|'+m.period,m]))
      const settingByEmp=new Map(attSettings.map(s=>[s.employmentId,s]))
      const schedById=new Map(workScheds.map(s=>[s.id,s]))
      const todayCap=seoulDate()<'2026-12-31'?seoulDate():'2026-12-31'

      // 2a-1. 경계 주간(2026-09-28~09-30) 누락 일별 근태만 보강 (2026-09 월 근태 및 PAID 급여는 건드리지 않음)
      for(const e of demoEmpViews){
        for(const date of ['2026-09-28','2026-09-29','2026-09-30']){
          if(date<e.hireDate||(e.terminationDate&&date>e.terminationDate))continue
          const key=e.employmentId+'|'+date
          if(dailyByKey.has(key))continue
          const gen=correctedDemoDay(e,date,demoEmpViews,calEvents)
          dailyByKey.set(key,gen)
          backfilledDays.push(gen)
        }
      }

      // 2a-2. 미지급·미마감 2026-10 / 2026-11 / 2026-12 일별·월별 근태 보강 및 재집계
      const unpaidTargets:Array<[string,number]>=[
        ['2026-10',31],
        ['2026-11',30],
        ['2026-12',todayCap>='2026-12-01'?Number(todayCap.slice(8,10)):0],
      ]
      for(const [period,lastDay] of unpaidTargets){
        if(lastDay<=0)continue
        if(cLive.attendanceClosed?.[period]||runs0.some(r=>r.period===period&&r.status==='PAID'))continue
        for(const e of demoEmpViews){
          if(e.hireDate>monthEnd(period)||(e.terminationDate&&e.terminationDate<monthStart(period)))continue
          const oldMonth=monthlyByKey.get(e.employmentId+'|'+period)
          if(oldMonth?.confirmedAt||oldMonth?.manualEdited)continue
          let monthDayChanged=false
          for(let day=1;day<=lastDay;day++){
            const date=`${period}-${String(day).padStart(2,'0')}`
            if(date<e.hireDate||(e.terminationDate&&date>e.terminationDate))continue
            const key=e.employmentId+'|'+date
            const old=dailyByKey.get(key)
            if(old&&(old.updatedBy!=='DEMO'||old.manualEdited||old.confirmedAt))continue
            const gen=correctedDemoDay(e,date,demoEmpViews,calEvents)
            const candidate={...gen,id:old?.id??gen.id}
            if(!old||old.activity!==candidate.activity||old.offKind!==candidate.offKind||old.workedHours!==candidate.workedHours||old.payTreatment!==candidate.payTreatment||old.paidCreditHours!==candidate.paidCreditHours||old.leaveHours!==candidate.leaveHours||old.note!==candidate.note){
              dailyByKey.set(key,candidate)
              backfilledDays.push(candidate)
              monthDayChanged=true
            }
          }
          if(!monthDayChanged&&oldMonth?.basis)continue
          const empDays=[...dailyByKey.values()].filter(r=>r.employmentId===e.employmentId&&(r.workDate.startsWith(period)||r.workDate>='2026-09-28'))
          const setting=settingByEmp.get(e.employmentId)
          const sched=setting?schedById.get(setting.workScheduleId):undefined
          const derived=derivePremiumTime(empDays,e,setting,sched,calEvents,polDocs)
          for(const d of derived){
            if(!d.workDate.startsWith(period))continue
            const prev=dailyByKey.get(d.employmentId+'|'+d.workDate)
            if(prev&&(prev.updatedBy!=='DEMO'||prev.manualEdited||prev.confirmedAt))continue
            if(prev&&(prev.overtimeHours!==d.overtimeHours||prev.nightHours!==d.nightHours||prev.holidayHours!==d.holidayHours||prev.holidayOvertimeHours!==d.holidayOvertimeHours)){
              dailyByKey.set(d.employmentId+'|'+d.workDate,d)
              const idx=backfilledDays.findIndex(x=>x.employmentId===d.employmentId&&x.workDate===d.workDate)
              if(idx>=0)backfilledDays[idx]=d;else backfilledDays.push(d)
            }
          }
          const basis=attendanceBasis(period,e,setting,sched,derived,calEvents)
          const baseMonth:AttendanceMonthlySummary=oldMonth??{
            id:`ATT-DEMO-${e.employmentId}-${period}`,
            employmentId:e.employmentId,
            period,
            organizationNameSnapshot:e.organizationName,
            gradeSnapshot:e.grade,
            jobSnapshot:e.job,
            scheduledHours:0,
            workedHours:0,
            overtimeHours:0,
            nightHours:0,
            holidayHours:0,
            leaveDays:0,
            absenceHours:0,
            lateMinutes:0,
            earlyLeaveMinutes:0,
          }
          const periodRows=derived.filter(r=>r.employmentId===e.employmentId&&r.workDate.startsWith(period))
          const updatedMonth=summaryWithBasis({...summaryFromDaily(baseMonth,periodRows),revision:(oldMonth?.revision??0)+1,updatedAt:now,updatedBy:'DEMO',editReason:'2026-12-18 기준 더미 근태 보강·재집계'},derived,basis)
          monthlyByKey.set(e.employmentId+'|'+period,updatedMonth)
          backfilledMonths.push(updatedMonth)
        }
      }
      if(backfilledDays.length||backfilledMonths.length){
        const txA=this.requireDb().transaction([STORES.attendanceDailyRecords,STORES.attendanceMonthlySummaries],'readwrite'),doneA=txDone(txA)
        backfilledDays.forEach(r=>txA.objectStore(STORES.attendanceDailyRecords).put(r))
        backfilledMonths.forEach(m=>txA.objectStore(STORES.attendanceMonthlySummaries).put(m))
        await doneA
      }
    }

    const summaries0=await this.listAttendanceMonthlySummaries()
    const runsAfterBackfill=await this.listPayrollRuns()
    const canCreateDemoRun=(period:string)=>{
      if(runsAfterBackfill.some(r=>r.period===period))return false
      const active=demoEmps.filter(e=>e.hireDate<=monthEnd(period)&&(!e.terminationDate||e.terminationDate>=monthStart(period)))
      if(!active.length)return false
      const summarySet=new Set(summaries0.filter(s=>s.period===period).map(s=>s.employmentId))
      return active.every(e=>summarySet.has(e.id))
    }
    const createdPaidPeriods:string[]=[]
    for(const [period,payDate] of [['2026-10','2026-10-23'],['2026-11','2026-11-25']] as const){
      const existingRun=runsAfterBackfill.find(r=>r.period===period)
      if(existingRun?.status==='PAID')continue
      let run:PayrollRun|undefined=existingRun
      if(!run){
        if(!canCreateDemoRun(period))continue
        run=await this.createPayrollRun({period,payDate,note:'가상 월별 실습 급여'},true)
      }else if(!hasDemoBaseline){
        continue
      }
      if(run.status!=='CLOSED'&&run.status!=='CONFIRMED'){
        const entries=await this.listPayrollEntries(run.id)
        const enriched:PayrollEntry[]=[]
        for(const entry of entries){
          if(entry.memo||entry.incomeTaxManual!==0||entry.taxableAllowance||entry.bonus||entry.overtimePay||entry.otherEarnings)continue
          enriched.push(this.demoEntry(entry,run,items0,leaves0,dependents0).entry)
        }
        if(enriched.length){
          const txE=this.requireDb().transaction(STORES.payrollEntries,'readwrite'),doneE=txDone(txE)
          enriched.forEach(e=>txE.objectStore(STORES.payrollEntries).put(e))
          await doneE
        }
        const validation=await this.validatePayrollRun(run.id)
        if(validation.errors>0)continue
      }
      const liveRun=(await this.getPayrollRun(run.id))!
      const cNow=await this.getCompany()
      const periodSummaries=(await this.listAttendanceMonthlySummaries()).filter(s=>s.period===period)
      const txP=this.requireDb().transaction([STORES.payrollRuns,STORES.payrollEntries,STORES.payrollResults,STORES.socialInsuranceProfiles,STORES.attendanceMonthlySummaries,STORES.attendanceDailyRecords,STORES.attendanceSettings,STORES.workSchedules,STORES.calendarEvents,STORES.policyDocuments,STORES.employments,STORES.assignments,STORES.company,STORES.leaveCases,STORES.auditLogs],'readwrite'),doneP=txDone(txP)
      try{
        await this.assertPayrollConfirmationSources(txP,liveRun)
        const paidAt=`${payDate}T09:00:00+09:00`
        txP.objectStore(STORES.payrollRuns).put({...liveRun,status:'PAID',validatedAt:liveRun.validatedAt??now,confirmedAt:liveRun.confirmedAt??now,closedAt:liveRun.closedAt??now,paidAt})
        periodSummaries.filter(s=>!s.confirmedAt).forEach(s=>txP.objectStore(STORES.attendanceMonthlySummaries).put({...s,confirmedAt:now,confirmedBy:'HR_ADMIN'}))
        txP.objectStore(STORES.company).put({...cNow,attendanceClosed:{...cNow.attendanceClosed,[period]:cNow.attendanceClosed?.[period]??now}})
        txP.objectStore(STORES.auditLogs).put({id:`AUD-DEMO-PAID-${period}-${Date.now()}`,occurredAt:now,actor:'HR_ADMIN',action:'COMPLETE_DEMO_PAYROLL_PAID',entityType:'PAYROLL_RUN',entityId:run.id,detail:JSON.stringify({period,payDate,status:'PAID'})})
        await doneP
        createdPaidPeriods.push(period)
      }catch(error){try{txP.abort()}catch{}await doneP.catch(()=>{});throw error}
    }
    const existingDecRun=runsAfterBackfill.find(r=>r.period==='2026-12')
    if(existingDecRun&&existingDecRun.status!=='PAID'&&hasDemoBaseline&&!['CONFIRMED','CLOSED'].includes(existingDecRun.status)){
      await this.calculatePayrollRun(existingDecRun.id,undefined,false)
    }else if(!existingDecRun&&canCreateDemoRun('2026-12')){
      const run=await this.createPayrollRun({period:'2026-12',payDate:'2026-12-24',note:'가상 월별 실습 급여'},true)
      const entries=await this.listPayrollEntries(run.id)
      const enriched:PayrollEntry[]=[]
      for(const entry of entries){
        if(entry.memo||entry.incomeTaxManual!==0||entry.taxableAllowance||entry.bonus||entry.overtimePay||entry.otherEarnings)continue
        enriched.push(this.demoEntry(entry,run,items0,leaves0,dependents0).entry)
      }
      if(enriched.length){
        const txE=this.requireDb().transaction(STORES.payrollEntries,'readwrite'),doneE=txDone(txE)
        enriched.forEach(e=>txE.objectStore(STORES.payrollEntries).put(e))
        await doneE
      }
      await this.calculatePayrollRun(run.id,undefined,false)
    }

    // 2b. 원천징수이행상황신고서 검토완료 draft 저장 (PAID 급여월 <= 2026-11)
    const [allRunsNow,allResultsNow,allEntriesNow,allDailyNow,company1]=await Promise.all([
      this.listPayrollRuns(),
      this.getAll<PayrollResult>(STORES.payrollResults),
      this.getAll<PayrollEntry>(STORES.payrollEntries),
      this.listDailyWorkRecords(),
      this.getCompany(),
    ])
    const paidRunsThroughNov=allRunsNow.filter(r=>r.status==='PAID'&&r.period<='2026-11'&&!!r.payDate)
    const infoNow={...defaultCompanyInfo,name:company1.name,...company1.reportingInfo}
    const nextWithholdingDrafts={...company1.withholdingDrafts}
    let withholdingAdded=0
    for(const run of paidRunsThroughNov){
      if(nextWithholdingDrafts[run.id])continue
      const runResults=allResultsNow.filter(r=>r.runId===run.id)
      const runEntries=allEntriesNow.filter(e=>e.runId===run.id)
      const draft=initialWithholding(run,runResults,runEntries,allDailyNow)
      nextWithholdingDrafts[run.id]={...draft,taxOffice:'강남세무서',email:infoNow.email??'',reviewed:true,note:`${run.period} 귀속 원천세·지방소득세 신고 완료 (기준일 ${DEMO_WORK_CUTOFF})`}
      withholdingAdded++
    }

    // 3. 수시업무 (7월·10월 장기 이슈 생성 및 12/18 기준 정상 처리)
    const [issues0,employeesNow,yeCases0,retirements0]=await Promise.all([
      this.getAll<import('../../modules/operations/operations').Issue>(STORES.issues),
      this.listEmployees(),
      this.listYearEndTaxCases(),
      this.listRetirementSettlements(),
    ])
    const updatedIssues=buildCompletedLeaveIssues(leaves0,issues0,DEMO_WORK_CUTOFF)

    // 4. 연말정산 (2025년 귀속 확정 + 2026년 귀속 12월 사전준비) & 퇴직정산 (지급기한 경과분 확정)
    const paidRuns2026=allRunsNow.filter(r=>r.period.startsWith('2026-')&&r.status==='PAID')
    const paidResults2026=allResultsNow.filter(r=>paidRuns2026.some(run=>run.id===r.runId))
    const updatedYearEnd=completeYearEndCasesThroughCutoff(yeCases0,employeesNow,paidRuns2026,paidResults2026,DEMO_WORK_CUTOFF)
    const updatedRetirements=completeRetirementsThroughCutoff(retirements0,DEMO_WORK_CUTOFF)

    // 5. 업무일정 2026 국세청·공단 일정 재동기화 (ANNUAL-11-3 제거 → ANNUAL-12-4, 1/15·3/10·3/16 반영)
    const eventsBefore=await this.getAll<CalendarEvent>(STORES.calendarEvents)
    const settingsNow={...defaultWorkSettings,...infoNow.workPlanning}
    const refreshTargets=new Map([
      ['ANNUAL-1-0','2026-01'],
      ['ANNUAL-2-0','2026-02'],
      ['ANNUAL-3-0','2026-03'],
      ['ANNUAL-3-1','2026-03'],
    ])
    const eventMigrations:CalendarEvent[]=[]
    for(const ev of eventsBefore){
      if(!ev.work||ev.work.manual||ev.work.deletedAt)continue
      if(ev.work.templateId==='ANNUAL-11-3'&&(ev.work.period==='2025-11'||ev.work.period==='2026-11')&&ev.work.status!=='완료'){
        eventMigrations.push({...ev,note:'12월 연말정산 사전 준비(ANNUAL-12-4)로 일정 개편',work:{...ev.work,deletedAt:now}})
        continue
      }
      const targetPeriod=refreshTargets.get(ev.work.templateId)
      if(targetPeriod&&ev.work.period===targetPeriod&&ev.work.status!=='완료'){
        const tpl=workTemplates.find(t=>t.id===ev.work!.templateId)
        const refreshed=tpl?templateTask(tpl,targetPeriod,settingsNow):null
        if(refreshed){
          refreshed.work!.approval=ev.work.approval??{approvedAt:now,approvedBy:'SYSTEM',proposalId:'MIGRATE-2026-NTS'}
          eventMigrations.push(stripWorkflowState(refreshed))
        }
      }
    }
    if(eventMigrations.length){
      const txM=this.requireDb().transaction(STORES.calendarEvents,'readwrite'),doneM=txDone(txM)
      eventMigrations.forEach(ev=>txM.objectStore(STORES.calendarEvents).put(ev))
      await doneM
    }
    await this.populateWorkYear(2026)
    const eventsNow=await this.getAll<CalendarEvent>(STORES.calendarEvents)
    const empRefs=employments.map(e=>({employmentId:e.id}))
    const updatedEvents:CalendarEvent[]=[]
    for(const ev of eventsNow){
      if(!ev.work)continue
      if(!ev.startDate.startsWith('2026-')&&!ev.work.period.startsWith('2026')&&!ev.work.period.startsWith('2025-12'))continue
      const {event:next,changed}=completeWorkEventThroughCutoff(ev,DEMO_WORK_CUTOFF,empRefs)
      if(changed)updatedEvents.push(stripWorkflowState(next))
    }
    const existingIds=new Set(eventsNow.map(e=>e.id))
    const urgentToAdd=buildDemoUrgentEvents().filter(u=>!existingIds.has(u.id))

    const tx=this.requireDb().transaction([STORES.calendarEvents,STORES.issues,STORES.yearEndTaxCases,STORES.retirementSettlements,STORES.company,STORES.meta,STORES.auditLogs],'readwrite'),done=txDone(tx)
    updatedEvents.forEach(ev=>tx.objectStore(STORES.calendarEvents).put(ev))
    urgentToAdd.forEach(ev=>tx.objectStore(STORES.calendarEvents).put(ev))
    updatedIssues.forEach(iss=>tx.objectStore(STORES.issues).put(iss))
    updatedYearEnd.forEach(y=>tx.objectStore(STORES.yearEndTaxCases).put(y))
    updatedRetirements.forEach(r=>tx.objectStore(STORES.retirementSettlements).put(r))
    if(withholdingAdded>0){
      const liveCompany=await requestToPromise<Company>(tx.objectStore(STORES.company).get(company1.id))
      tx.objectStore(STORES.company).put({...liveCompany,withholdingDrafts:nextWithholdingDrafts})
    }
    tx.objectStore(STORES.meta).put({id:DEMO_WORK_META_KEY,value:DEMO_WORK_CUTOFF})
    tx.objectStore(STORES.auditLogs).put({
      id:`AUD-DEMO-OPS-${DEMO_WORK_CUTOFF}-V3`,
      occurredAt:now,
      actor:'SYSTEM',
      action:'COMPLETE_DEMO_OPERATIONS_THROUGH_CUTOFF',
      entityType:'COMPANY',
      entityId:company1.id,
      detail:JSON.stringify({cutoff:DEMO_WORK_CUTOFF,paidPeriods:createdPaidPeriods,withholdingAdded,dailyGenerated:generatedDailyRecords.length,dailyConfirmed:dailyToConfirm.length,eventsUpdated:updatedEvents.length,urgentAdded:urgentToAdd.length,issuesUpdated:updatedIssues.length,yearEndUpdated:updatedYearEnd.length,retirementsConfirmed:updatedRetirements.length}),
    })
    await done
  }
  private async upgradeDemoScenarios(){
    const company=await this.getCompany();if((company.demoScenarioVersion??0)>=4||await this.getOne(STORES.meta,'importedData'))return
    const employees=(await this.listEmployees()).filter(e=>/^EMPLOY-\d{5}$/.test(e.employmentId)),calendar=(await this.operations()).calendarEvents,daily=await this.listAttendanceDailyRecords(),summaries=await this.listAttendanceMonthlySummaries(),runs=await this.listPayrollRuns(),now=new Date().toISOString(),days:AttendanceDailyRecord[]=[],months:AttendanceMonthlySummary[]=[]
    const summaryMap=new Map(summaries.map(r=>[r.employmentId+'|'+r.period,r]));const existing=new Map(daily.map(r=>[r.employmentId+'|'+r.workDate,r])),closed=(period:string)=>company.attendanceClosed?.[period]||runs.some(r=>r.period===period&&['CONFIRMED','CLOSED','PAID'].includes(r.status))
    for(const e of employees){const byMonth=new Map<string,AttendanceDailyRecord[]>();for(let time=new Date('2026-01-01T00:00:00Z');time.toISOString().slice(0,10)<=seoulDate();time.setUTCDate(time.getUTCDate()+1)){const date=time.toISOString().slice(0,10),period=date.slice(0,7),summary=summaryMap.get(e.employmentId+'|'+period);if(e.hireDate>date||e.terminationDate&&e.terminationDate<date||closed(period)||summary?.confirmedAt||summary?.manualEdited)continue;const old=existing.get(e.employmentId+'|'+date);const row=old&&(old.updatedBy!=='DEMO'||old.manualEdited||old.confirmedAt)?old:correctedDemoDay(e,date,employees,calendar);if(row!==old)days.push({...row,id:old?.id??row.id});byMonth.set(period,[...(byMonth.get(period)??[]),row])}for(const [period,rows] of byMonth){const old=summaryMap.get(e.employmentId+'|'+period);months.push(summaryFromDaily(old??{id:`ATT-DEMO-${e.employmentId}-${period}`,employmentId:e.employmentId,period,organizationNameSnapshot:e.organizationName,gradeSnapshot:e.grade,jobSnapshot:e.job,scheduledHours:0,workedHours:0,overtimeHours:0,nightHours:0,holidayHours:0,leaveDays:0,absenceHours:0,lateMinutes:0,earlyLeaveMinutes:0},rows))}}
    const leaves=await this.listLeaveCases(),added:LeaveCase[]=[],ids=scenarioIds(employees)
    const add=(key:string,kind:LeaveCase['kind'],startDate:string,endDate:string,companyPayRate:number,note:string)=>added.push({id:'LC-DEMO-V074-'+key,employmentId:ids[key],kind,startDate,endDate,companyPayRate,pensionExceptionApproved:false,healthDeferred:false,healthPremiumOverride:null,employmentBaseOverride:null,benefitAmount:0,averageWageExcluded:kind==='MATERNITY',yearEndNote:'회사 고정수당 계속 지급',note,updatedAt:new Date().toISOString()})
    add('maternity','MATERNITY','2026-07-19','2026-09-16',1,'출산전후휴가 최초 60일 · 회사 통상임금 지급')
    added.push({...added[0],id:'LC-DEMO-V074-maternity-benefit',startDate:'2026-09-17',endDate:'2026-10-16',companyPayRate:0,benefitAmount:2200000,note:'출산전후휴가 나머지 30일 · 고용보험 급여 예상 상한 · 회사 고정수당 별도 지급'})
    add('maternity','PARENTAL','2026-10-17','2026-12-31',0.75,'육아기 단축 · 주 30시간 · 기본급 75%, 회사 고정수당 계속 지급');added[added.length-1].id='LC-DEMO-POLICY-childcare';
    add('parental','PARENTAL','2026-07-01','2026-09-30',0,'육아휴직 3개월 · 회사 고정수당 지급 · 고용보험 급여 별도 신청')
    added[added.length-1].benefitAmount=2500000;added[added.length-1].pensionExceptionApproved=true;added[added.length-1].healthDeferred=true
    add('unpaid','SICK','2026-10-02','2026-10-02',0,'감기 · 무급병가 · 고정수당 지급')
    add('absent','PERSONAL','2026-10-02','2026-10-02',0,'무단 결근 · 고정수당 지급')
    add('family','FAMILY_CARE','2026-10-02','2026-10-02',0,'부모 병원 동행 · 무급 가족돌봄휴가 · 고정수당 지급')
    add('fertility','PERSONAL','2026-09-09','2026-09-14',0,'난임치료휴가 무급 4근무일 · 주말은 차감 제외')
    added[added.length-1].endDate='2026-09-11';added.push({...added[added.length-1],id:'LC-DEMO-V074-fertility-last',startDate:'2026-09-14',endDate:'2026-09-14'})
    const safeAdded=added.filter(l=>!leaves.some(old=>old.id===l.id||old.employmentId===l.employmentId&&old.startDate<=(l.endDate??'9999-12-31')&&(old.endDate??'9999-12-31')>=l.startDate)&&!runs.some(r=>r.period>=l.startDate.slice(0,7)&&r.period<=(l.endDate??'9999-12-31').slice(0,7)&&['CONFIRMED','CLOSED','PAID'].includes(r.status)))
    const tx=this.requireDb().transaction([STORES.attendanceDailyRecords,STORES.attendanceMonthlySummaries,STORES.company,STORES.leaveCases,STORES.auditLogs,STORES.payrollRuns,STORES.payrollResults],'readwrite'),done=txDone(tx);
    const changedPeriods=new Set(months.map(m=>m.period));
    const liveRuns=await requestToPromise<PayrollRun[]>(tx.objectStore(STORES.payrollRuns).getAll());
    if(liveRuns.some(r=>changedPeriods.has(r.period)&&['CONFIRMED','CLOSED','PAID'].includes(r.status))){tx.abort();await done.catch(()=>{});throw new Error('더미 근태 갱신 중 급여가 잠겼습니다. 새로고침 후 재검토하세요.')}
    const liveCompany=(await requestToPromise<Company[]>(tx.objectStore(STORES.company).getAll()))[0];
    const liveMonths=await requestToPromise<AttendanceMonthlySummary[]>(tx.objectStore(STORES.attendanceMonthlySummaries).getAll());
    if(months.some(m=>liveCompany.attendanceClosed?.[m.period]||JSON.stringify(liveMonths.find(r=>r.id===m.id))!==JSON.stringify(summaries.find(r=>r.id===m.id)))){tx.abort();await done.catch(()=>{});throw new Error('더미 갱신 중 근태 원본이 변경되었습니다. 새로고침 후 재검토하세요.')}
    const liveDaily=await requestToPromise<AttendanceDailyRecord[]>(tx.objectStore(STORES.attendanceDailyRecords).getAll()),liveDailyMap=new Map(liveDaily.map(r=>[r.id,r])),oldDailyMap=new Map(daily.map(r=>[r.id,r]));
    const liveLeaves=await requestToPromise<LeaveCase[]>(tx.objectStore(STORES.leaveCases).getAll());
    if(days.some(r=>JSON.stringify(liveDailyMap.get(r.id))!==JSON.stringify(oldDailyMap.get(r.id)))||safeAdded.some(l=>liveLeaves.some(old=>old.id===l.id||old.employmentId===l.employmentId&&old.startDate<=(l.endDate??'9999-12-31')&&(old.endDate??'9999-12-31')>=l.startDate)||liveRuns.some(r=>r.period>=l.startDate.slice(0,7)&&r.period<=(l.endDate??'9999-12-31').slice(0,7)&&['CONFIRMED','CLOSED','PAID'].includes(r.status)))){tx.abort();await done.catch(()=>{});throw new Error('더미 갱신 중 일별 근태·휴직·급여가 변경되었습니다. 새로고침 후 재검토하세요.')}
    const stale=liveRuns.filter(r=>changedPeriods.has(r.period));
    const results=await requestToPromise<PayrollResult[]>(tx.objectStore(STORES.payrollResults).getAll());
    stale.forEach(r=>tx.objectStore(STORES.payrollRuns).put({...r,status:'DRAFT',attendanceStale:true,validatedAt:null,calculatedAt:null}));
    results.filter(r=>stale.some(run=>run.id===r.runId)).forEach(r=>tx.objectStore(STORES.payrollResults).delete(r.id));
    safeAdded.forEach(r=>tx.objectStore(STORES.leaveCases).put(r));days.forEach(r=>tx.objectStore(STORES.attendanceDailyRecords).put(r));months.forEach(r=>tx.objectStore(STORES.attendanceMonthlySummaries).put(r));tx.objectStore(STORES.company).put({...liveCompany,demoScenarioVersion:4});tx.objectStore(STORES.auditLogs).put({id:crypto.randomUUID(),occurredAt:now,actor:'SYSTEM',action:'ADD_UNCONFIRMED_DEMO_SCENARIOS_V7',entityType:'ATTENDANCE',entityId:'DEMO',detail:JSON.stringify({daily:days.length,months:months.length,protected:'master / confirmed / closed / manual / imported'})});await done
  }
  // Paid entries predating time snapshots can refer to their own month without
  // applying today's contract, regenerating demo data or writing to the ledger.
  async payrollTimeRecords(employmentId:string,period:string){
    const tx=this.requireDb().transaction([STORES.attendanceMonthlySummaries,STORES.attendanceDailyRecords],'readonly')
    const dates=IDBKeyRange.bound([employmentId,monthStart(period)],[employmentId,monthEnd(period)])
    const [months,days]=await Promise.all([
      requestToPromise<AttendanceMonthlySummary[]>(tx.objectStore(STORES.attendanceMonthlySummaries).index('byEmploymentPeriod').getAll([employmentId,period])),
      requestToPromise<AttendanceDailyRecord[]>(tx.objectStore(STORES.attendanceDailyRecords).index('byEmployeeDate').getAll(dates)),
      txDone(tx)
    ])
    if(months.length>1)throw new Error('같은 직원의 월 근태가 중복되어 시간을 표시하지 않았습니다.')
    return {monthly:months[0]??null,days}
  }

  async listAttendanceDailyRecords():Promise<AttendanceDailyRecord[]> { return this.getAll(STORES.attendanceDailyRecords) }
  async listLeaveCases():Promise<LeaveCase[]> { return this.getAll(STORES.leaveCases) }

  async saveAttendanceBatch(summaries:AttendanceMonthlySummary[], daily:AttendanceDailyRecord[], reason:string):Promise<void> {
    if(!reason.trim()) throw new Error('수정 사유를 입력하세요.')
    const employees=await this.listEmployees()
    const employeeMap=new Map(employees.map(e=>[e.employmentId,e]))
    const runs=await this.listPayrollRuns()
    const existing=await this.listAttendanceMonthlySummaries()
    const now=new Date().toISOString()
    const company=await this.getCompany();if([...summaries.map(r=>r.period),...daily.map(r=>r.workDate.slice(0,7))].some(p=>company.attendanceClosed?.[p]))throw new Error('근태 마감월은 수정할 수 없습니다.')
    const periods=new Set([...summaries.map(r=>r.period),...daily.map(r=>r.workDate.slice(0,7))])
    if(runs.some(r=>periods.has(r.period)&&['CONFIRMED','CLOSED','PAID'].includes(r.status))) throw new Error('확정·마감 급여월 근태는 수정할 수 없습니다. 정정 급여 절차가 필요합니다.')
    for(const d of daily)if(existing.some(r=>r.employmentId===d.employmentId&&r.period===d.workDate.slice(0,7)&&r.confirmedAt))throw new Error('확정된 월의 일별 근태는 수정할 수 없습니다.')
    const seen=new Set<string>()
    const next:AttendanceMonthlySummary[]=summaries.map(r=>{
      const e=employeeMap.get(r.employmentId);if(!e)throw new Error('사번에 해당하는 직원을 찾을 수 없습니다.')
      if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(r.period))throw new Error('귀속월 형식을 확인하세요.')
      const key=`${r.employmentId}-${r.period}`;if(seen.has(key))throw new Error('직원·귀속월이 중복되었습니다.');seen.add(key)
      const old=existing.find(x=>x.employmentId===r.employmentId&&x.period===r.period)
      if(old?.confirmedAt)throw new Error('확정된 근태는 수정할 수 없습니다.')
      if(old&&r.revision!==undefined&&r.revision!==(old.revision??0))throw new Error('다른 화면에서 근태가 변경되었습니다. 새로 조회한 뒤 수정하세요.')
      const values=[r.scheduledHours,r.workedHours,r.overtimeHours,r.nightHours,r.holidayHours,r.leaveDays,r.absenceHours,r.lateMinutes,r.earlyLeaveMinutes]
      if(values.some(v=>!Number.isFinite(v)||v<0)||r.workedHours>744||r.nightHours>r.workedHours||r.holidayHours>r.workedHours||r.overtimeHours>r.workedHours)throw new Error('근태 합계·수당시간 범위를 확인하세요.')
      return {...r,basis:old&&['scheduledHours','workedHours','overtimeHours','nightHours','holidayHours','leaveDays','absenceHours'].every(k=>r[k as keyof AttendanceMonthlySummary]===old[k as keyof AttendanceMonthlySummary])?old.basis:undefined,confirmedAt:old?.confirmedAt,confirmedBy:old?.confirmedBy,id:old?.id??`ATT-${key}`,organizationNameSnapshot:old?.organizationNameSnapshot??e.organizationName,gradeSnapshot:old?.gradeSnapshot??e.grade,jobSnapshot:old?.jobSnapshot??e.job,manualEdited:true,revision:(old?.revision??0)+1,updatedAt:now,updatedBy:'HR_ADMIN',editReason:reason}
    })
    const dailySeen=new Set<string>()
    const calendar=(await this.operations()).calendarEvents
    const contractSettings=await this.getAll<AttendanceSetting>(STORES.attendanceSettings),schedules=await this.getAll<WorkSchedule>(STORES.workSchedules)
    const existingDaily=await this.listAttendanceDailyRecords()
    let nextDaily:AttendanceDailyRecord[]=daily.map(r=>{
      const e=employeeMap.get(r.employmentId)
      if(!e||!/^\d{4}-\d{2}-\d{2}$/.test(r.workDate)||new Date(r.workDate+'T00:00:00Z').toISOString().slice(0,10)!==r.workDate||r.workDate<e.hireDate||(e.terminationDate&&r.workDate>e.terminationDate))throw new Error('근무일과 재직기간을 확인하세요.')
      const key=`${r.employmentId}-${r.workDate}`;if(dailySeen.has(key))throw new Error('직원·근무일이 중복되었습니다.');dailySeen.add(key)
      const setting=contractSettings.find(s=>s.employmentId===r.employmentId),contract=resolveContract(setting,schedules.find(s=>s.id===setting?.workScheduleId),r.workDate),policy=dayPolicy(r.workDate,calendar,e),effective={...r,scheduledHours:contract?contractHours(contract).dailyHours:undefined,holiday:r.holiday};return {...effective,...calculateAttendanceDay(effective),manualEdited:true,source:'MANUAL',exceptionWork:policy.off&&r.workedHours>0,id:existingDaily.find(d=>d.employmentId===r.employmentId&&d.workDate===r.workDate)?.id??`ATTD-${key}`,updatedAt:now,updatedBy:'HR_ADMIN',editReason:reason}
    })
    const mergedDaily=new Map(existingDaily.map(r=>[r.employmentId+'|'+r.workDate,r]))
    nextDaily.forEach(r=>mergedDaily.set(r.employmentId+'|'+r.workDate,r))
    // A changed weekday can alter premiums in the adjacent month of the same work week.
    const documents=(await this.operations()).policyDocuments,weekDependencies=new Set<string>()
    for(const employmentId of new Set(nextDaily.map(r=>r.employmentId))){
      const e=employeeMap.get(employmentId)!,setting=contractSettings.find(s=>s.employmentId===employmentId),schedule=schedules.find(s=>s.id===setting?.workScheduleId)
      const dates=new Set(nextDaily.filter(r=>r.employmentId===employmentId).flatMap(r=>weekOf(r.workDate,resolveContract(setting,schedule,r.workDate)?.weekStartDay??'MON')))
      dates.forEach(d=>weekDependencies.add(employmentId+'|'+d))
      for(const derived of derivePremiumTime([...mergedDaily.values()],e,setting,schedule,calendar,documents).filter(r=>dates.has(r.workDate))){
        const old=mergedDaily.get(derived.employmentId+'|'+derived.workDate)
        if(JSON.stringify(old)===JSON.stringify(derived))continue
        const period=derived.workDate.slice(0,7)
        if(company.attendanceClosed?.[period]||runs.some(r=>r.period===period&&['CONFIRMED','CLOSED','PAID'].includes(r.status))||existing.some(r=>r.employmentId===employmentId&&r.period===period&&r.confirmedAt))throw new Error('경계 주의 확정·마감 근태에 영향을 줍니다. 정정 절차를 먼저 진행하세요.')
        periods.add(period);mergedDaily.set(derived.employmentId+'|'+derived.workDate,derived)
        const i=nextDaily.findIndex(r=>r.employmentId===derived.employmentId&&r.workDate===derived.workDate)
        if(i>=0)nextDaily[i]=derived;else nextDaily.push(derived)
      }
    }
    const changedMonths=new Map(nextDaily.map(r=>[r.employmentId+'|'+r.workDate.slice(0,7),r]))
    for(const r of changedMonths.values()){
      const period=r.workDate.slice(0,7),index=next.findIndex(n=>n.employmentId===r.employmentId&&n.period===period),e=employeeMap.get(r.employmentId)!
      const original=existing.find(n=>n.employmentId===r.employmentId&&n.period===period)
      const old=(index>=0?next[index]:original)??{id:`ATT-${r.employmentId}-${period}`,employmentId:r.employmentId,period,organizationNameSnapshot:e.organizationName,gradeSnapshot:e.grade,jobSnapshot:e.job,scheduledHours:0,workedHours:0,overtimeHours:0,nightHours:0,holidayHours:0,leaveDays:0,absenceHours:0,lateMinutes:0,earlyLeaveMinutes:0}
      const setting=contractSettings.find(s=>s.employmentId===e.employmentId),allDays=[...mergedDaily.values()]
      const combined={...summaryWithBasis(old,allDays,attendanceBasis(period,e,setting,schedules.find(s=>s.id===setting?.workScheduleId),allDays,calendar)),revision:(original?.revision??0)+1,manualEdited:true,updatedBy:'HR_ADMIN',updatedAt:now,editReason:reason}
      if(index>=0)next[index]=combined;else next.push(combined)
    }
    const tx=this.requireDb().transaction([STORES.company,STORES.annualLeaveLedgers,STORES.attendanceMonthlySummaries,STORES.attendanceDailyRecords,STORES.payrollRuns,STORES.payrollResults,STORES.attendanceSettings,STORES.workSchedules,STORES.calendarEvents,STORES.policyDocuments,STORES.auditLogs],'readwrite');const done=txDone(tx)
    try{
    for(const [store,expected] of [[STORES.attendanceSettings,contractSettings],[STORES.workSchedules,schedules],[STORES.calendarEvents,calendar],[STORES.policyDocuments,documents]] as const){
      const live=await requestToPromise(tx.objectStore(store).getAll())
      if(JSON.stringify(live)!==JSON.stringify(expected))throw new Error('계약·근무일정·휴일 규정이 변경되었습니다. 새로 조회하세요.')
    }
    const latestCompany=await requestToPromise(tx.objectStore(STORES.company).get(company.id)) as Company
    if([...periods].some(p=>latestCompany.attendanceClosed?.[p]))throw new Error('근태 마감월은 수정할 수 없습니다.')
    const latestRuns=await requestToPromise(tx.objectStore(STORES.payrollRuns).getAll()) as PayrollRun[]
    if(JSON.stringify(latestRuns.filter(r=>periods.has(r.period)).sort((a,b)=>a.id.localeCompare(b.id)))!==JSON.stringify(runs.filter(r=>periods.has(r.period)).sort((a,b)=>a.id.localeCompare(b.id))))throw new Error('급여 상태가 변경되었습니다. 새로 조회하세요.')
    for(const row of next){
      const current=await requestToPromise(tx.objectStore(STORES.attendanceMonthlySummaries).get(row.id))
      const original=existing.find(r=>r.id===row.id)
      if(JSON.stringify(current)!==JSON.stringify(original))throw new Error('다른 화면에서 근태가 변경되었습니다. 새로 조회한 뒤 수정하세요.')
    }
    const currentDaily=await requestToPromise<AttendanceDailyRecord[]>(tx.objectStore(STORES.attendanceDailyRecords).getAll()),dependencies=(rows:AttendanceDailyRecord[])=>rows.filter(r=>weekDependencies.has(r.employmentId+'|'+r.workDate)).sort((a,b)=>a.id.localeCompare(b.id))
    if(JSON.stringify(dependencies(currentDaily))!==JSON.stringify(dependencies(existingDaily)))throw new Error('주간 근태가 다른 화면에서 변경되었습니다. 새로 조회하세요.')
    for(const row of nextDaily){
      const current=await requestToPromise(tx.objectStore(STORES.attendanceDailyRecords).get(row.id))
      const original=existingDaily.find(r=>r.id===row.id)
      const input=daily.find(r=>r.employmentId===row.employmentId&&r.workDate===row.workDate)
      if(JSON.stringify(current)!==JSON.stringify(original)||original&&input?.updatedAt&&input.updatedAt!==original.updatedAt)throw new Error('일별 근태가 변경되었습니다. 새로 조회하세요.')
    }
    if(latestCompany.timeOffice&&daily.length){
      const book=latestCompany.timeOffice,ledgers=await requestToPromise<AnnualLeaveLedger[]>(tx.objectStore(STORES.annualLeaveLedgers).getAll())
      for(const day of nextDaily)if(book.grants.some(g=>g.employee===day.employmentId&&g.conversion?.date===day.workDate&&g.conversion.signature!==workKey(day)))throw Error('같은 주의 보상휴가 전환 근거가 변경됩니다. 전환을 먼저 정정하세요.')
      const changed=postUsage(book,nextDaily.filter(r=>dailySeen.has(r.employmentId+'-'+r.workDate)),currentDaily,ledgers,contractSettings,schedules,calendar,employeeMap,now)
      changed.forEach(l=>tx.objectStore(STORES.annualLeaveLedgers).put(l))
      book.rev++;tx.objectStore(STORES.company).put(latestCompany)
    }
    next.forEach(r=>tx.objectStore(STORES.attendanceMonthlySummaries).put(r));nextDaily.forEach(r=>tx.objectStore(STORES.attendanceDailyRecords).put(r))
    runs.filter(r=>periods.has(r.period)).forEach(r=>{tx.objectStore(STORES.payrollRuns).put({...r,status:'DRAFT',attendanceStale:true,validatedAt:null,calculatedAt:null});})
    const affected=new Set(runs.filter(r=>periods.has(r.period)).map(r=>r.id))
    const resultReq=tx.objectStore(STORES.payrollResults).openCursor();resultReq.onsuccess=()=>{const c=resultReq.result;if(c){if(affected.has(c.value.runId))c.delete();c.continue()}}
    tx.objectStore(STORES.auditLogs).put({id:`AUD-${crypto.randomUUID()}`,occurredAt:now,actor:'HR_ADMIN',action:'EDIT_ATTENDANCE',entityType:'ATTENDANCE',entityId:[...periods].join(','),detail:JSON.stringify({reason,before:existing.filter(r=>next.some(n=>n.id===r.id)),after:next,daily:nextDaily})})
    await done
    }catch(error){try{tx.abort()}catch{}await done.catch(()=>{});throw error}
  }

  async saveLeaveCase(row:LeaveCase):Promise<void> {
    if(!row.note.trim())throw new Error('휴직 처리 근거를 입력하세요.')
    if(!Number.isFinite(row.companyPayRate)||row.companyPayRate<0||row.companyPayRate>1||!Number.isFinite(row.benefitAmount)||row.benefitAmount<0)throw new Error('휴직 지급비율·지원액을 확인하세요.')
    if(!/^\d{4}-\d{2}-\d{2}$/.test(row.startDate)||new Date(row.startDate+'T00:00:00Z').toISOString().slice(0,10)!==row.startDate||(row.endDate&&(!/^\d{4}-\d{2}-\d{2}$/.test(row.endDate)||new Date(row.endDate+'T00:00:00Z').toISOString().slice(0,10)!==row.endDate)))throw new Error('휴직 날짜 형식을 확인하세요.')
    for(const n of [row.healthPremiumOverride,row.employmentBaseOverride])if(n!==null&&(!Number.isFinite(n)||n<0))throw new Error('보험 고지값은 0 이상의 숫자여야 합니다.')
    if(row.endDate&&row.endDate<row.startDate)throw new Error('휴직 종료일을 확인하세요.')
    const tx=this.requireDb().transaction([STORES.employments,STORES.leaveCases,STORES.payrollRuns,STORES.payrollResults,STORES.auditLogs],'readwrite');const done=txDone(tx)
    try {
    if(!await requestToPromise(tx.objectStore(STORES.employments).get(row.employmentId)))throw new Error('직원을 찾을 수 없습니다.')
    const existing=await requestToPromise<LeaveCase[]>(tx.objectStore(STORES.leaveCases).getAll())
    const end=row.endDate??'9999-12-31',old=existing.find(r=>r.id===row.id)
    if(old&&old.updatedAt!==row.updatedAt)throw new Error('휴직정보가 변경되었습니다. 새로 조회하세요.')
    if(existing.some(x=>x.id!==row.id&&x.employmentId===row.employmentId&&x.startDate<=end&&(x.endDate??'9999-12-31')>=row.startDate))throw new Error('동일 직원의 휴직기간이 중복됩니다.')
    const runs=(await requestToPromise<PayrollRun[]>(tx.objectStore(STORES.payrollRuns).getAll())).filter(r=>(r.period>=row.startDate.slice(0,7)&&r.period<=end.slice(0,7))||(old&&r.period>=old.startDate.slice(0,7)&&r.period<=(old.endDate??'9999-12-31').slice(0,7)))
    if(runs.some(r=>['CONFIRMED','CLOSED','PAID'].includes(r.status)))throw new Error('확정·마감월 휴직정보는 변경할 수 없습니다.')
    const now=new Date(Math.max(Date.now(),Date.parse(old?.updatedAt??'')+1||0)).toISOString()
    tx.objectStore(STORES.leaveCases).put({...row,updatedAt:now})
    runs.forEach(r=>tx.objectStore(STORES.payrollRuns).put({...r,status:'DRAFT',attendanceStale:true,validatedAt:null,calculatedAt:null}))
    const ids=new Set(runs.map(r=>r.id));const req=tx.objectStore(STORES.payrollResults).openCursor();req.onsuccess=()=>{const c=req.result;if(c){if(ids.has(c.value.runId))c.delete();c.continue()}}
    tx.objectStore(STORES.auditLogs).put({id:`AUD-${crypto.randomUUID()}`,occurredAt:now,actor:'HR_ADMIN',action:'EDIT_LEAVE_CASE',entityType:'LEAVE_CASE',entityId:row.id,detail:JSON.stringify({before:old,after:row})})
    await done
    }catch(error){try{tx.abort()}catch{}await done.catch(()=>{});throw error}
  }

  async restorePayrollSettings():Promise<void> {
    const history=await this.getOne<{id:string;items:PayrollItemMaster[]}>(STORES.payrollSettingsHistory,'previous')
    if(!history)throw new Error('복원할 이전 양식이 없습니다.')
    const current=await this.listPayrollItemMasters();await this.savePayrollSettings(history.items.map(i=>({...i,updatedAt:current.find(c=>c.id===i.id)?.updatedAt})))
  }
  async savePayrollSettings(items:PayrollItemMaster[]):Promise<void> {
    items.forEach(validateItemCalculation)
    const tx=this.requireDb().transaction([STORES.payrollItemMasters,STORES.payrollSettingsHistory,STORES.payrollRuns,STORES.payrollResults,STORES.auditLogs],'readwrite');const done=txDone(tx)
    try {
      const stored=await requestToPromise<PayrollItemMaster[]>(tx.objectStore(STORES.payrollItemMasters).getAll())
      const before=[...stored,...extraItems.filter(i=>!stored.some(r=>r.code===i.code))]
      const runs=(await requestToPromise<PayrollRun[]>(tx.objectStore(STORES.payrollRuns).getAll())).filter(r=>!['CONFIRMED','CLOSED','PAID'].includes(r.status)),now=new Date(Math.max(Date.now(),...before.map(i=>(Date.parse(i.updatedAt??'')||0)+1))).toISOString()
      const affected=new Set(runs.map(r=>r.id)),seen=new Set<string>()
      const next=items.map(i=>{
        if(seen.has(i.code))throw new Error('중복된 급여항목 코드입니다.');seen.add(i.code)
        const old=before.find(x=>x.id===i.id)
        if(old?.updatedAt&&i.updatedAt!==old.updatedAt)throw new Error('급여설정이 다른 화면에서 변경되었습니다. 다시 조회하세요.')
        if(i.calculationMode==='MANUAL'&&JSON.stringify(i)!==JSON.stringify(old)&&(!i.fixedEligibility?.employmentIds.length||!i.fixedEligibility.condition.trim()||i.category!=='EARNING'||['P120','P121','P122','P140'].includes(i.code)))throw new Error('공통 고정금액의 지급항목·대상·요건을 지정하세요.')
        let previousRules=i.previousRules
        if(old&&i.effectiveFrom&&i.effectiveFrom!==(old.effectiveFrom??'1900-01-01')){
          if(i.effectiveFrom<(old.effectiveFrom??'1900-01-01'))throw new Error('기존 적용기간보다 이전 날짜로 소급 덮어쓸 수 없습니다.')
          const end=new Date(i.effectiveFrom+'T00:00:00Z');end.setUTCDate(end.getUTCDate()-1)
          const {previousRules:history,...prior}=old
          previousRules=[...(history??[]),{from:old.effectiveFrom??'1900-01-01',to:end.toISOString().slice(0,10),item:prior}]
        }
        return {...i,previousRules,updatedAt:now}
      })
      tx.objectStore(STORES.payrollSettingsHistory).put({id:'previous',items:before})
      tx.objectStore(STORES.payrollSettingsHistory).put({id:'REV-'+crypto.randomUUID(),items:before,at:now})
      next.forEach(i=>tx.objectStore(STORES.payrollItemMasters).put(i))
      runs.forEach(r=>tx.objectStore(STORES.payrollRuns).put({...r,itemSnapshot:undefined,itemOverrides:undefined,status:'DRAFT',calculatedAt:null,validatedAt:null}))
      const results=await requestToPromise<PayrollResult[]>(tx.objectStore(STORES.payrollResults).getAll())
      results.filter(r=>affected.has(r.runId)).forEach(r=>tx.objectStore(STORES.payrollResults).delete(r.id))
      tx.objectStore(STORES.auditLogs).put({id:`AUD-${crypto.randomUUID()}`,occurredAt:now,actor:'HR_ADMIN',action:'UPDATE_PAYROLL_SETTINGS',entityType:'PAYROLL_SETTINGS',entityId:'master',detail:JSON.stringify({before,after:next})})
      await done
    }catch(error){try{tx.abort()}catch{}await done.catch(()=>{});throw error}
  }
  async listAttendanceMonthlySummaries(): Promise<AttendanceMonthlySummary[]> {
    return (await this.getAll<AttendanceMonthlySummary>(STORES.attendanceMonthlySummaries)).sort((a,b)=>b.period.localeCompare(a.period))
  }

  async saveAnnualLeaveBatch(rows:AnnualLeaveLedger[],reason:string):Promise<void>{
    if(!reason.trim())throw new Error('연차 수정 사유를 입력하세요.')
    const employees=await this.listEmployees(),existing=await this.listAnnualLeaveLedgers();const seen=new Set<string>(),now=new Date().toISOString()
    const next=rows.map(r=>{if(!employees.some(e=>e.employmentId===r.employmentId)||!Number.isInteger(r.year)||r.year<1900||r.year>2100)throw new Error('연차 개인·연도를 확인하세요.');const key=`${r.employmentId}-${r.year}`;if(seen.has(key))throw new Error('중복된 연차 개인·연도입니다.');seen.add(key);if([r.grantedDays,r.carriedDays,r.adjustedDays,r.usedDays].some(v=>!Number.isFinite(v))||r.grantedDays<0||r.carriedDays<0||r.usedDays<0)throw new Error('연차 발생·이월·사용은 0 이상, 조정은 유한한 숫자여야 합니다.');const remainingDays=r.grantedDays+r.carriedDays+r.adjustedDays-r.usedDays;if(remainingDays<0)throw new Error('사용일수가 총 보유 연차를 초과합니다.');const old=existing.find(e=>e.employmentId===r.employmentId&&e.year===r.year);if(old?.confirmedAt)throw new Error('확정된 연차는 수정할 수 없습니다.');return {...r,confirmedAt:old?.confirmedAt,confirmedBy:old?.confirmedBy,id:old?.id??`AL-${key}`,remainingDays,manualEdited:true,updatedAt:now,updatedBy:'HR_ADMIN',editReason:reason}})
    const tx=this.requireDb().transaction([STORES.company,STORES.annualLeaveLedgers,STORES.auditLogs],'readwrite'),done=txDone(tx)
    const book=(await requestToPromise<Company[]>(tx.objectStore(STORES.company).getAll()))[0]?.timeOffice
    if(next.some(l=>book?.grants.some(g=>g.ledger===l.id)))throw Error('발생분 연결 원장은 발생분별 내역에서 정정하세요.')
    next.forEach(r=>tx.objectStore(STORES.annualLeaveLedgers).put(r));tx.objectStore(STORES.auditLogs).put({id:`AUD-${crypto.randomUUID()}`,occurredAt:now,actor:'HR_ADMIN',action:'EDIT_ANNUAL_LEAVE',entityType:'ANNUAL_LEAVE',entityId:[...seen].join(','),detail:JSON.stringify({reason,before:existing.filter(r=>next.some(n=>n.id===r.id)),after:next})});await done
  }
  async listAnnualLeaveLedgers(): Promise<AnnualLeaveLedger[]> {
    return (await this.getAll<AnnualLeaveLedger>(STORES.annualLeaveLedgers)).sort((a,b)=>b.year-a.year)
  }

  async listDailyWorkers(): Promise<DailyWorker[]> {
    return (await this.getAll<DailyWorker>(STORES.dailyWorkers)).sort((a,b)=>a.workerNumber.localeCompare(b.workerNumber))
  }

  async listDailyWorkRecords(): Promise<DailyWorkRecord[]> {
    return (await this.getAll<DailyWorkRecord>(STORES.dailyWorkRecords)).sort((a,b)=>b.workDate.localeCompare(a.workDate))
  }

  async saveDailyWorkersBatch(workers:DailyWorker[]):Promise<void>{
    const mappings=(await this.operations()).occupationCodeMappings,company=await this.getCompany();const existing=await this.listDailyWorkers(),records=await this.listDailyWorkRecords(),orgs=await this.listOrganizations(),seen=new Set<string>()
    const validDate=(d:string)=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d
    const next=workers.map(w=>{const old=existing.find(e=>e.id===w.id);if(!old||seen.has(w.id))throw new Error('중복·잘못된 일용직입니다.');seen.add(w.id);if(w.nationalityCode!==undefined&&!/^\d{3}$/.test(w.nationalityCode))throw new Error('공단 국적코드는 3자리 숫자로 입력하세요.');if(w.occupationCodeManual&&w.occupationCode&&!/^\d{3}$/.test(w.occupationCode))throw new Error('신고 직종코드는 3자리 숫자로 입력하세요.');const protectedRows=records.filter(r=>r.dailyWorkerId===w.id&&(r.confirmedAt||company.dailyClosed?.[r.workDate.slice(0,7)]));if(protectedRows.length){const without=(v:DailyWorker)=>{const {employmentInsuranceQualification:q,employmentInsuranceQualificationHistory:h,...rest}=v;return rest};if(!w.employmentInsuranceQualification||protectedRows.some(r=>r.workDate>=w.employmentInsuranceQualification!.from)||JSON.stringify(without(w))!==JSON.stringify(without(old)))throw new Error('확정된 근무기록이 있는 일용직 정보는 수정할 수 없습니다.');}if(old.employmentInsuranceQualification&&w.employmentInsuranceQualification&&w.employmentInsuranceQualification.from>old.employmentInsuranceQualification.from)w={...w,employmentInsuranceQualificationHistory:[...(old.employmentInsuranceQualificationHistory??[]),beforeQualification(old.employmentInsuranceQualification,w.employmentInsuranceQualification.from)]};if(!orgs.some(o=>o.id===w.organizationId)||!w.job.trim()||!['ACTIVE','ENDED'].includes(w.status))throw new Error('일용직 조직·직무·상태를 확인하세요.');if(!Number.isFinite(w.dailyRate)||w.dailyRate<0||!validDate(w.startDate)||(w.endDate&&(!validDate(w.endDate)||w.endDate<w.startDate)))throw new Error('일용직 일급·기간을 확인하세요.');if(records.some(r=>r.dailyWorkerId===w.id&&(r.workDate<w.startDate||(w.endDate&&r.workDate>w.endDate))))throw new Error('기존 근무기록을 포함하는 근무기간으로 입력하세요.');return {...w,stayQualificationCode:w.stayQualificationCode?normalizeStayCode(w.stayQualificationCode):undefined,occupationCode:w.occupationCodeManual?w.occupationCode:occupationCode(mappings,w.startDate,w.organizationId,w.job,company.reportingInfo?.occupationCode??defaultCompanyInfo.occupationCode),personId:old.personId,workerNumber:old.workerNumber,workerNameSnapshot:old.workerNameSnapshot}})
    const tx=this.requireDb().transaction([STORES.dailyWorkers,STORES.dailyWorkRecords,STORES.payrollItemMasters,STORES.company,STORES.auditLogs],'readwrite'),done=txDone(tx);
    try{
    const currentWorkers=await requestToPromise<DailyWorker[]>(tx.objectStore(STORES.dailyWorkers).getAll()),currentRecords=await requestToPromise<DailyWorkRecord[]>(tx.objectStore(STORES.dailyWorkRecords).getAll()),latestCompany=await requestToPromise<Company>(tx.objectStore(STORES.company).get(company.id)),items=await requestToPromise<PayrollItemMaster[]>(tx.objectStore(STORES.payrollItemMasters).getAll());
    if(JSON.stringify(currentWorkers.filter(w=>seen.has(w.id)).sort((a,b)=>a.id.localeCompare(b.id)))!==JSON.stringify(existing.filter(w=>seen.has(w.id)).sort((a,b)=>a.id.localeCompare(b.id)))||JSON.stringify(currentRecords.filter(r=>seen.has(r.dailyWorkerId)).sort((a,b)=>a.id.localeCompare(b.id)))!==JSON.stringify(records.filter(r=>seen.has(r.dailyWorkerId)).sort((a,b)=>a.id.localeCompare(b.id))))throw new Error('일용직 자격·근무내역이 변경되었습니다. 새로 조회하세요.')
    for(const w of next){
      const changed=records.filter(r=>r.dailyWorkerId===w.id&&!r.confirmedAt&&!r.payDate&&!latestCompany.dailyClosed?.[r.workDate.slice(0,7)])
      if(JSON.stringify(latestCompany.dailyClosed)!==JSON.stringify(company.dailyClosed))throw new Error('일용직 마감 상태가 변경되었습니다. 새로 조회하세요.')
      tx.objectStore(STORES.dailyWorkers).put(w)
      changed.forEach(r=>tx.objectStore(STORES.dailyWorkRecords).put({...r,...calculateDailyWorkRecord(w,r.workDate,r.hours,r.note,r,items),id:r.id}))
    }
    tx.objectStore(STORES.auditLogs).put({id:`AUD-${crypto.randomUUID()}`,occurredAt:new Date().toISOString(),actor:'HR_ADMIN',action:'EDIT_DAILY_WORKERS',entityType:'DAILY_WORKER',entityId:[...seen].join(','),detail:JSON.stringify({before:existing.filter(w=>seen.has(w.id)),after:next})});await done
    }catch(e){try{tx.abort()}catch{}await done.catch(()=>{});throw e}
  }
  async upsertDailyWorker(worker:DailyWorker):Promise<DailyWorker>{await this.saveDailyWorkersBatch([worker]);return worker}

  async createDailyWorker(input: DailyWorkerInput): Promise<DailyWorker> {
    if (!input.name.trim()) throw new Error('일용직 성명을 입력하세요.')
    const personId=input.personId ?? `PER-DW-${crypto.randomUUID()}`
    const id=input.id ?? `DW-${crypto.randomUUID()}`
    const existingNumbers=new Set((await this.listDailyWorkers()).map(v=>v.workerNumber))
    const workerNumber=input.workerNumber?.trim() || `D${String(existingNumbers.size+1).padStart(4,'0')}`
    if(existingNumbers.has(workerNumber)) throw new Error('이미 사용 중인 일용직 번호입니다.')
    const natCode=input.nationalityCode?.trim()||'100'
    if(!/^\d{3}$/.test(natCode))throw new Error('공단 국적코드는 3자리 숫자로 입력하세요.')
    const isForeign=natCode!=='100'
    const natName=comwelNationalityName(natCode)
    const stayCode=isForeign?normalizeStayCode(input.stayQualificationCode):undefined
    const person:Person={id:personId,fullName:input.name.trim(),englishName:'',hanjaName:'',birthDate:input.birthDate||'1990-01-01',gender:'F',domesticForeignType:isForeign?'FOREIGN':'DOMESTIC',nationality:natName==='코드 확인 필요'?'외국':natName,reportingNationality:natName==='코드 확인 필요'?'외국':natName,syntheticIdentifier:`SYN-DW-${crypto.randomUUID().slice(0,8)}`,profileImageUrl:null,mobile:input.mobile,phone:'',email:'',emergencyContactName:'',emergencyContactPhone:'',emergencyContactRelation:''}
    const company=await this.getCompany(),mappings=(await this.operations()).occupationCodeMappings
    const manualOcc=Boolean(input.occupationCodeManual&&input.occupationCode&&/^\d{3}$/.test(input.occupationCode))
    const worker:DailyWorker={employmentInsuranceQualification:input.employmentInsuranceQualification,nationalityCode:natCode,stayQualificationCode:stayCode||undefined,departureReasonCode:input.departureReasonCode,impositionCode:input.impositionCode,impositionReasonCode:input.impositionReasonCode,reportPhone:input.reportPhone,occupationCode:manualOcc?input.occupationCode:occupationCode(mappings,input.startDate,input.organizationId,input.job,company.reportingInfo?.occupationCode??defaultCompanyInfo.occupationCode),occupationCodeManual:manualOcc,id,personId,workerNumber,workerNameSnapshot:person.fullName,organizationId:input.organizationId,job:input.job,status:input.status,startDate:input.startDate,endDate:input.endDate,dailyRate:input.dailyRate,bankName:input.bankName,accountNumberMasked:input.accountNumberMasked}
    const db=this.requireDb(); const tx=db.transaction([STORES.persons,STORES.dailyWorkers,STORES.auditLogs],'readwrite'); const done=txDone(tx)
    try {
    tx.objectStore(STORES.persons).add(person); tx.objectStore(STORES.dailyWorkers).add(worker)
    tx.objectStore(STORES.auditLogs).put({id:`AUD-${crypto.randomUUID()}`,occurredAt:new Date().toISOString(),actor:'HR_ADMIN',action:'CREATE_DAILY_WORKER',entityType:'DAILY_WORKER',entityId:id,detail:`일용직 ${workerNumber} ${person.fullName}을 등록했습니다.`} satisfies AuditLog)
    await done; return worker
    }catch(error){try{tx.abort()}catch{}await done.catch(()=>{});throw error}
  }

  async deleteDailyWorker(workerId:string): Promise<void> {
    const worker=await this.getOne<DailyWorker>(STORES.dailyWorkers,workerId)
    const [records,employments,otherWorkers]=await Promise.all([this.listDailyWorkRecords(),this.getAll<Employment>(STORES.employments),this.listDailyWorkers()])
    const workerRecords=records.filter(r=>r.dailyWorkerId===workerId)
    if(workerRecords.some(r=>r.confirmedAt||r.payDate))throw new Error('확정된 기록이 있는 일용직은 삭제할 수 없습니다.')
    const canDeletePerson=!!worker && !employments.some(e=>e.personId===worker.personId) && !otherWorkers.some(w=>w.id!==workerId&&w.personId===worker.personId)
    const db=this.requireDb(); const tx=db.transaction([STORES.persons,STORES.dailyWorkers,STORES.dailyWorkRecords,STORES.auditLogs],'readwrite'); const done=txDone(tx)
    const latest=(await requestToPromise<DailyWorkRecord[]>(tx.objectStore(STORES.dailyWorkRecords).getAll())).filter(r=>r.dailyWorkerId===workerId)
    if(latest.length!==workerRecords.length||latest.some(r=>r.payDate||r.confirmedAt||!workerRecords.some(o=>o.id===r.id)))throw Error('근무내역이 변경되었습니다. 다시 조회하세요.')
    tx.objectStore(STORES.dailyWorkers).delete(workerId); workerRecords.forEach(r=>tx.objectStore(STORES.dailyWorkRecords).delete(r.id)); if(worker&&canDeletePerson) tx.objectStore(STORES.persons).delete(worker.personId)
    tx.objectStore(STORES.auditLogs).put({id:`AUD-${crypto.randomUUID()}`,occurredAt:new Date().toISOString(),actor:'HR_ADMIN',action:'DELETE_DAILY_WORKER',entityType:'DAILY_WORKER',entityId:workerId,detail:'일용직과 근무기록 및 전용 Person 데이터를 삭제했습니다.'} satisfies AuditLog)
    await done
  }

  async registerDailyPayment(rows:DailyWorkRecord[],date:string){
    const tx=this.requireDb().transaction([STORES.dailyWorkRecords,STORES.company,STORES.auditLogs],'readwrite')
    const done=txDone(tx),store=tx.objectStore(STORES.dailyWorkRecords)
    try{
      const all=await requestToPromise<DailyWorkRecord[]>(store.getAll())
      const company=(await requestToPromise<Company[]>(tx.objectStore(STORES.company).getAll()))[0]
      const current=rows.map(r=>{
        const saved=all.find(x=>x.id===r.id)
        if(!saved||saved.payDate||JSON.stringify(saved)!==JSON.stringify(r)||company.dailyClosed?.[r.workDate.slice(0,7)])
          throw Error('이미 지급일이 있거나 마감·변경된 근무입니다. 다시 조회하세요.')
        return saved
      })
      const next=dailyPayment(current,date)
      if(all.some(r=>r.dailyWorkerId===next[0].dailyWorkerId&&r.payDate===date))throw Error('이 직원의 해당 지급일이 이미 등록되어 있습니다.')
      for(const r of next){
        const old=current.find(x=>x.id===r.id)!
        if(old.confirmedAt&&(old.incomeTax!==r.incomeTax||old.localIncomeTax!==r.localIncomeTax))throw Error('확정된 세액이 달라집니다. 신고자료 정정이 필요합니다.')
        store.put(r)
      }
      tx.objectStore(STORES.auditLogs).add({id:crypto.randomUUID(),occurredAt:new Date().toISOString(),actor:'HR_ADMIN',
        action:'DAILY_PAYMENT',entityType:'DAILY_WORKER',entityId:next[0].dailyWorkerId,detail:JSON.stringify({date,ids:next.map(r=>r.id)})})
      await done
    }catch(e){tx.abort();await done.catch(()=>{});throw e}
  }

  async saveDailyWorkRecordsBatch(records:DailyWorkRecord[]):Promise<void>{
    const tx=this.requireDb().transaction([STORES.company,STORES.dailyWorkers,STORES.dailyWorkRecords,STORES.payrollItemMasters,STORES.auditLogs],'readwrite'),done=txDone(tx)
    try{
      const all=<T>(store:string)=>requestToPromise<T[]>(tx.objectStore(store).getAll()),company=(await all<Company>(STORES.company))[0],workers=await all<DailyWorker>(STORES.dailyWorkers),items=await all<PayrollItemMaster>(STORES.payrollItemMasters),existing=await all<DailyWorkRecord>(STORES.dailyWorkRecords),seen=new Set<string>()
      const next=records.map(r=>{
        const worker=workers.find(w=>w.id===r.dailyWorkerId),key=r.dailyWorkerId+'|'+r.workDate,old=existing.find(o=>o.dailyWorkerId===r.dailyWorkerId&&o.workDate===r.workDate)
        if(!worker||!validDate(r.workDate)||r.workDate<worker.startDate||worker.endDate&&r.workDate>worker.endDate||seen.has(key))throw new Error('일용직·근무기간·중복 근무일을 확인하세요.');seen.add(key)
        if(old?.payDate||r.payDate)throw Error('지급일 등록 내역은 수정할 수 없습니다.')
        if(old?.confirmedAt)throw new Error('확정된 일용직 근무·수당은 수정할 수 없습니다.');if(company.dailyClosed?.[r.workDate.slice(0,7)])throw new Error('마감된 일용직 귀속월은 수정할 수 없습니다.')
        if(old&&old.id!==r.id||existing.some(o=>o.id===r.id&&(o.dailyWorkerId!==r.dailyWorkerId||o.workDate!==r.workDate)))throw new Error('일용직 근무기록 식별자 충돌입니다.')
        return {...r,...calculateDailyWorkRecord(worker,r.workDate,r.hours,r.note,r,items),id:old?.id??r.id,confirmedAt:undefined,confirmedBy:undefined}
      })
      next.forEach(r=>tx.objectStore(STORES.dailyWorkRecords).put(r))
      tx.objectStore(STORES.auditLogs).put({id:'AUD-'+crypto.randomUUID(),occurredAt:new Date().toISOString(),actor:'HR_ADMIN',action:'UPDATE_DAILY_WORK_RECORDS',entityType:'DAILY_WORK_RECORD',entityId:next.map(r=>r.id).join(','),detail:JSON.stringify({before:existing.filter(r=>next.some(n=>n.id===r.id)),after:next})})
      await done
    }catch(e){try{tx.abort()}catch{}await done.catch(()=>{});throw e}
  }
  async upsertDailyWorkRecord(record:DailyWorkRecord): Promise<DailyWorkRecord> { await this.saveDailyWorkRecordsBatch([record]); return record }
  async deleteDailyWorkRecord(recordId:string): Promise<void> {
    const tx=this.requireDb().transaction(STORES.dailyWorkRecords,'readwrite'),done=txDone(tx)
    const store=tx.objectStore(STORES.dailyWorkRecords)
    const saved=await requestToPromise<DailyWorkRecord|undefined>(store.get(recordId))
    if(saved?.payDate||saved?.confirmedAt)throw new Error('지급일 등록 또는 확정된 기록은 삭제할 수 없습니다.')
    store.delete(recordId)
    await done
  }

  private async saveManualLedger(store:string,rows:unknown[],before:unknown[],reason:string):Promise<void>{
    const tx=this.requireDb().transaction([store,STORES.auditLogs],'readwrite'),done=txDone(tx);rows.forEach(r=>tx.objectStore(store).put(r));tx.objectStore(STORES.auditLogs).put({id:`AUD-${crypto.randomUUID()}`,occurredAt:new Date().toISOString(),actor:'HR_ADMIN',action:'EDIT_MANUAL_LEDGER',entityType:store,entityId:store,detail:JSON.stringify({reason,before,after:rows})});await done
  }
  async resignationFiles():Promise<Resignation[]>{
    const tx=this.requireDb().transaction(STORES.meta,'readonly')
    const range=IDBKeyRange.bound(resignationPrefix,resignationPrefix+'\uffff')
    const rows=await requestToPromise<{value:Resignation}[]>(tx.objectStore(STORES.meta).getAll(range))
    return rows.map(r=>r.value)
  }
  async approveDeparture(input:Approval){
    const tx=this.requireDb().transaction([STORES.meta,STORES.employments,STORES.socialInsuranceProfiles,STORES.auditLogs],'readwrite')
    const done=txDone(tx)
    try{
      const row=await requestToPromise<{value:Resignation}|undefined>(tx.objectStore(STORES.meta).get(resignationKey(input)))
      const worker=await requestToPromise<Employment|undefined>(tx.objectStore(STORES.employments).get(input.employmentId))
      if(!row||row.value.file.id!==input.fileId||worker?.terminationDate!==input.terminationDate)throw new Error('사직서 또는 퇴직일 변경 · 다시 조회하세요.')
      const store=tx.objectStore(STORES.socialInsuranceProfiles)
      const p=profileAt(await requestToPromise<SocialInsuranceProfile[]>(store.getAll()),input.employmentId,input.terminationDate)
      if(!p||p.departureReasonCode!==input.previous||p.departureReason!==input.previousReason)throw new Error('직원 보험 정보가 없거나 변경되었습니다. 다시 조회하세요.')
      if(!Object.hasOwn(codes,input.code)||!input.reason.trim())throw new Error('사유와 구분코드를 확인하세요.')
      store.put({...p,departureReason:input.reason.trim(),departureReasonCode:input.code,departureFileId:input.fileId})
      tx.objectStore(STORES.auditLogs).put({id:crypto.randomUUID(),occurredAt:new Date().toISOString(),actor:'HR_ADMIN',
        action:'APPROVE_DEPARTURE',entityType:'employment',entityId:input.employmentId,detail:JSON.stringify({fileId:input.fileId,code:input.code,priorCode:input.previous})})
    }catch(err){tx.abort();await done.catch(()=>{});throw err}
    await done
  }
  async saveResignation(record:Resignation,expectedId?:string){
    const tx=this.requireDb().transaction([STORES.meta,STORES.employments,STORES.auditLogs],'readwrite')
    const done=txDone(tx),store=tx.objectStore(STORES.meta),id=resignationKey(record)
    try{
      const worker=await requestToPromise<Employment|undefined>(tx.objectStore(STORES.employments).get(record.employmentId))
      validateResignation(record,worker)
      const old=await requestToPromise<{value:Resignation}|undefined>(store.get(id))
      if(old?.value.file.id!==expectedId)throw new Error('사직서가 변경되었습니다. 퇴직정산을 다시 열어 주세요.')
      store.put({id,value:record})
      tx.objectStore(STORES.auditLogs).put({id:crypto.randomUUID(),occurredAt:new Date().toISOString(),actor:'HR_ADMIN',
        action:old?'REPLACE_RESIGNATION':'ADD_RESIGNATION',entityType:'employment',entityId:record.employmentId,
        detail:JSON.stringify({terminationDate:record.terminationDate,fileId:record.file.id,priorFileId:expectedId})})
    }catch(error){tx.abort();await done.catch(()=>{});throw error}
    await done
  }
  async saveRetirementBatch(rows:RetirementSettlement[],reason:string):Promise<void>{
    if(!reason.trim())throw new Error('퇴직정산 수정 사유를 입력하세요.');const employees=await this.listEmployees(),existing=await this.listRetirementSettlements(),seen=new Set<string>()
    const next=rows.map(r=>{const e=employees.find(e=>e.employmentId===r.employmentId);if(!e?.terminationDate||r.terminationDate!==e.terminationDate)throw new Error('직원 퇴사일을 확인하세요.');if(existing.some(x=>x.employmentId===r.employmentId&&x.status==='CONFIRMED'))throw new Error('확정된 퇴직정산은 수정할 수 없습니다.');if(seen.has(r.employmentId))throw new Error('중복 퇴직정산입니다.');seen.add(r.employmentId);if(r.planType&&!['DB','DC'].includes(r.planType))throw new Error('DB 또는 DC 제도를 선택하세요.');if([r.dcAnnualWages,r.dcAdditionalWages,r.dcPaidContribution,r.dcAccountBalance,r.dcExcludedMonths,r.dcExcludedWages,r.dcPriorAnnualContribution,r.weeklyContractHours].some(v=>v!=null&&(!Number.isFinite(v)||v<0))||(r.dcExcludedMonths??0)>12)throw new Error('DC 부담금 기초자료를 확인하세요.');if([r.serviceDays,r.averageDailyWage,r.ordinaryDailyWage,r.appliedDailyWage,r.retirementPay].some(v=>!Number.isFinite(v)||v<0)||!Number.isInteger(r.serviceDays))throw new Error('퇴직정산 숫자를 확인하세요.');if(!/^\d{4}-\d{2}-\d{2}$/.test(r.calculationDate)||!Number.isFinite(Date.parse(r.calculationDate))||new Date(r.calculationDate).toISOString().slice(0,10)!==r.calculationDate)throw new Error('계산일을 확인하세요.');return {...r,id:existing.find(x=>x.employmentId===r.employmentId)?.id??`RET-${r.employmentId}`,status:'DRAFT' as const,manualEdited:true,updatedAt:new Date().toISOString(),editReason:reason}})
    await this.saveManualLedger(STORES.retirementSettlements,next,existing.filter(r=>seen.has(r.employmentId)),reason)
  }
  async saveYearEndBatch(rows:YearEndTaxCase[],reason:string):Promise<void>{
    if(!reason.trim())throw new Error('연말정산 수정 사유를 입력하세요.');const employees=await this.listEmployees(),existing=await this.getAll<YearEndTaxCase>(STORES.yearEndTaxCases),seen=new Set<string>()
    const next=rows.map(r=>{if(r.documentReview)validateDocumentReview(r.documentReview);if(!employees.some(e=>e.employmentId===r.employmentId)||!Number.isInteger(r.taxYear)||r.taxYear<1900||r.taxYear>2100)throw new Error('연말정산 개인·연도를 확인하세요.');const key=`${r.employmentId}-${r.taxYear}`,old=existing.find(x=>x.employmentId===r.employmentId&&x.taxYear===r.taxYear);if(old?.status==='CONFIRMED')throw new Error('확정된 연말정산은 수정할 수 없습니다.');if(seen.has(key))throw new Error('중복된 연말정산입니다.');seen.add(key);if([r.grossPay,r.incomeTaxWithheld,r.localTaxWithheld,r.basicDeductionCount,r.childCount,...(r.estimatedFinalTax===null?[]:[r.estimatedFinalTax])].some(v=>!Number.isFinite(v)||v<0)||!Number.isInteger(r.basicDeductionCount)||!Number.isInteger(r.childCount))throw new Error('연말정산 숫자를 확인하세요.');return {...r,id:old?.id??`YET-${key}`,settlementAmount:r.estimatedFinalTax===null?null:r.estimatedFinalTax-r.incomeTaxWithheld,status:'REVIEW' as const,manualEdited:r.collection&&reason.startsWith('자료수집 · ')?old?.manualEdited??false:true,updatedAt:new Date().toISOString(),editReason:reason}})
    await this.saveManualLedger(STORES.yearEndTaxCases,next,existing.filter(r=>seen.has(`${r.employmentId}-${r.taxYear}`)),reason)
  }
  async listRetirementSettlements(): Promise<RetirementSettlement[]> { return this.getAll<RetirementSettlement>(STORES.retirementSettlements) }
  async calculateRetirementSettlement(employmentId:string): Promise<RetirementSettlement> {
    const employee=await this.getEmployee(employmentId); if(!employee) throw new Error('직원을 찾을 수 없습니다.')
    if(!employee.terminationDate) throw new Error('퇴직일이 등록된 직원만 퇴직정산할 수 있습니다.')
    if((await this.listRetirementSettlements()).some(r=>r.employmentId===employmentId&&r.status==='CONFIRMED'))throw new Error('확정된 퇴직정산은 재계산할 수 없습니다.')
    const terminationDate=employee.terminationDate
    const [results,runs,entries,settlements]=await Promise.all([this.getAll<PayrollResult>(STORES.payrollResults),this.listPayrollRuns(),this.getAll<PayrollEntry>(STORES.payrollEntries),this.listRetirementSettlements()]);const basis=settlements.find(r=>r.employmentId===employmentId),retirement=retirementByPlan(employee.hireDate,terminationDate,runs,results.filter(r=>r.employmentId===employmentId),entries.filter(e=>e.employmentId===employmentId),basis)
    const office=await this.office()
    if(office.grants.some(g=>g.employee===employmentId)||office.policies.some(p=>p.approved&&p.from<=terminationDate)){
      const review=terminationReview(employmentId,employee.hireDate,terminationDate,office,await this.listAnnualLeaveLedgers())
      retirement.reviewRequired ||= review.review
      retirement.note+=' '+review.note
    }
    const row:RetirementSettlement={...basis,id:basis?.id??`RET-${employmentId}`,employmentId,calculationDate:today(),terminationDate,...retirement,status:'DRAFT',ruleVersion:'KR-RBA-2026-DB-DC-1'}
    await this.put(STORES.retirementSettlements,row); return row
  }

  async listYearEndTaxCases():Promise<YearEndTaxCase[]> {
    const saved=await this.getAll<YearEndTaxCase>(STORES.yearEndTaxCases)
    const runs=await this.listPayrollRuns();const results=await this.getAll<PayrollResult>(STORES.payrollResults);const entries=await this.getAll<PayrollEntry>(STORES.payrollEntries)
    const cases=new Map<string,YearEndTaxCase>()
    for(const r of results){const run=runs.find(v=>v.id===r.runId);if(!run||run.status==='DRAFT')continue;const year=Number(run.period.slice(0,4));const key=`${r.employmentId}-${year}`;const e=entries.find(e=>e.runId===run.id&&e.employmentId===r.employmentId);const prior=saved.find(v=>v.employmentId===r.employmentId&&v.taxYear===year)
      const row=cases.get(key)??{id:prior?.id??`YET-${key}`,employmentId:r.employmentId,taxYear:year,grossPay:0,incomeTaxWithheld:0,localTaxWithheld:0,basicDeductionCount:e?.basicDeductionCount??1,childCount:e?.childDeductionCount??0,status:'REVIEW',estimatedFinalTax:null,settlementAmount:null,ruleVersion:PAYROLL_RULE_VERSION}
      if(prior?.collection)Object.assign(row,{documentReview:prior.documentReview,collection:prior.collection,updatedAt:prior.updatedAt})
      row.grossPay+=r.taxableEarnings;row.incomeTaxWithheld+=r.incomeTax;row.localTaxWithheld+=r.localIncomeTax;cases.set(key,row)
    }
    return [...saved.filter(v=>v.manualEdited||v.status==="CONFIRMED"||!cases.has(`${v.employmentId}-${v.taxYear}`)),...[...cases.values()].filter(v=>!saved.some(s=>(s.manualEdited||s.status==="CONFIRMED")&&s.employmentId===v.employmentId&&s.taxYear===v.taxYear))].sort((a,b)=>b.taxYear-a.taxYear)
  }
  async listPayrollItemMasters():Promise<PayrollItemMaster[]> {
    const rows=(await this.getAll<PayrollItemMaster>(STORES.payrollItemMasters)).map(i=>i.code==='P101'?{ordinaryWage:true,minimumWage:true,pensionIncluded:true,healthIncluded:true,employmentIncluded:true,...i}:i)
    return [...rows,...extraItems.filter(i=>!rows.some(r=>r.code===i.code))].sort((a,b)=>a.sortOrder-b.sortOrder)
  }
  async updatePayrollItemMaster(item:PayrollItemMaster):Promise<PayrollItemMaster>{
    const items=await this.listPayrollItemMasters();await this.savePayrollSettings(items.map(i=>i.id===item.id?item:i));return item
  }

  async listAuditLogs():Promise<AuditLog[]>{return (await this.getAll<AuditLog>(STORES.auditLogs)).sort((a,b)=>b.occurredAt.localeCompare(a.occurredAt))}
  async rebuildPolicyDemo(from:string,to:string,backupConfirmed:boolean){return rebuildPolicyDemo(this.requireDb(),await this.listEmployees(),from,to,seoulDate(),backupConfirmed)}
  resetScope(scope:import('./scopedReset').ResetScope,period:string,backupConfirmed:boolean){return resetScope(this.requireDb(),scope,period,backupConfirmed)}
  async resetDemo(): Promise<void> {
    await this.seed(createSeedBundle())
    await this.persistSelectionUpgrade()
    await this.initializeOperations()
    await seedEthicsCode(this.requireDb())
    await upgradeLemonOperations(this.requireDb(),await this.listEmployees())
    await repairLemonOccupationMapping(this.requireDb(),await this.listEmployees())
    await seedWorkRules(this.requireDb())
    await seedStaffNotices(this.requireDb())
    await seedIssueProgressDemo(this.requireDb())
    await this.ensureComwelDailyDemo()
  }
  private async bundle(): Promise<SeedBundle> {
    const company=await this.getCompany()
    const [organizations,persons,addresses,dependents,visas,bankAccounts,employments,assignments,compensations,taxProfiles,socialInsuranceProfiles,militaryServiceProfiles,educations,careers,certifications,skills,resumes,workSchedules,attendanceSettings,managerRelationships,personnelEvents,auditLogs,payrollRuns,payrollEntries,payrollResults,attendanceMonthlySummaries,annualLeaveLedgers,dailyWorkers,dailyWorkRecords,retirementSettlements,yearEndTaxCases,payrollItemMasters]=await Promise.all([
      this.getAll<Organization>(STORES.organizations),this.getAll<Person>(STORES.persons),this.getAll<Address>(STORES.addresses),
      this.getAll<Dependent>(STORES.dependents),this.getAll<Visa>(STORES.visas),this.getAll<BankAccount>(STORES.bankAccounts),
      this.getAll<Employment>(STORES.employments),this.getAll<Assignment>(STORES.assignments),this.getAll<CompensationSnapshot>(STORES.compensations),
      this.getAll<TaxProfile>(STORES.taxProfiles),this.getAll<SocialInsuranceProfile>(STORES.socialInsuranceProfiles),this.getAll<MilitaryServiceProfile>(STORES.militaryServiceProfiles),this.getAll<Education>(STORES.educations),
      this.getAll<CareerHistory>(STORES.careers),this.getAll<Certification>(STORES.certifications),this.getAll<EmployeeSkill>(STORES.skills),
      this.getAll<ResumeDocument>(STORES.resumes),this.getAll<WorkSchedule>(STORES.workSchedules),this.getAll<AttendanceSetting>(STORES.attendanceSettings),
      this.getAll<ManagerRelationship>(STORES.managerRelationships),this.getAll<PersonnelEvent>(STORES.personnelEvents),this.getAll<AuditLog>(STORES.auditLogs),
      this.getAll<PayrollRun>(STORES.payrollRuns),this.getAll<PayrollEntry>(STORES.payrollEntries),this.getAll<PayrollResult>(STORES.payrollResults),
      this.getAll<AttendanceMonthlySummary>(STORES.attendanceMonthlySummaries),this.getAll<AnnualLeaveLedger>(STORES.annualLeaveLedgers),
      this.getAll<DailyWorker>(STORES.dailyWorkers),this.getAll<DailyWorkRecord>(STORES.dailyWorkRecords),this.getAll<RetirementSettlement>(STORES.retirementSettlements),
      this.getAll<YearEndTaxCase>(STORES.yearEndTaxCases),this.getAll<PayrollItemMaster>(STORES.payrollItemMasters),
    ])
    const reviews=await this.getOne<RecordRow>(STORES.meta,reviewKeyId)
    const letters=await this.letters().backup()
    const resignations=await this.resignationFiles()
    return {...(resignations.length?{resignations}:{}),...(letters?{employmentLetters:letters}:{}),...(reviews?{performance:[reviews]}:{}),...await this.operations(),attendanceDailyRecords:await this.listAttendanceDailyRecords(),leaveCases:await this.listLeaveCases(),payrollSettingsHistory:await this.getAll(STORES.payrollSettingsHistory),company,organizations,persons,addresses,dependents,visas,bankAccounts,employments,assignments,compensations,taxProfiles,socialInsuranceProfiles,militaryServiceProfiles,educations,careers,certifications,skills,resumes,workSchedules,attendanceSettings,managerRelationships,personnelEvents,auditLogs,payrollRuns,payrollEntries,payrollResults,attendanceMonthlySummaries,annualLeaveLedgers,dailyWorkers,dailyWorkRecords,retirementSettlements,yearEndTaxCases,payrollItemMasters}
  }

  async exportDatabase(): Promise<DatabaseExport> {
    return {exportedAt:new Date().toISOString(),schemaVersion:SCHEMA_VERSION,data:await this.bundle()}
  }

  async importDatabase(payload: DatabaseExport): Promise<void> {
    const raw=payload as unknown as {schemaVersion:number;exportedAt:string;data:Record<string,unknown>}
    if (raw.schemaVersion===1) {
      const legacy=raw.data as unknown as {
        company:Company;organizations:Organization[];persons:Array<Record<string,unknown>>;employments:Employment[];
        assignments:Assignment[];compensations:CompensationSnapshot[];personnelEvents:PersonnelEvent[];auditLogs:AuditLog[]
      }
      const fresh=createSeedBundle()
      const freshPersonMap=new Map(fresh.persons.map((v)=>[v.id,v]))
      const upgradedPersons=legacy.persons.map((old)=>{
        const id=String(old.id)
        const base=freshPersonMap.get(id)
        if (!base) throw new Error('v1 백업의 사용자 등록 Person은 수동 검토 후 변환해야 합니다. 기존 데이터는 변경하지 않았습니다.')
        return {...base,fullName:String(old.fullName??base.fullName),birthDate:String(old.birthDate??base.birthDate),nationality:String(old.nationality??base.nationality),mobile:String(old.mobile??base.mobile),email:String(old.email??base.email),syntheticIdentifier:String(old.syntheticIdentifier??base.syntheticIdentifier)}
      }).filter((v):v is Person=>v!==null)
      const employmentIds=new Set(legacy.employments.map((v)=>v.id)); const personIds=new Set(legacy.employments.map((v)=>v.personId))
      const upgraded: SeedBundle={
        ...fresh, company:legacy.company, organizations:legacy.organizations, persons:upgradedPersons,
        employments:legacy.employments, assignments:legacy.assignments, compensations:legacy.compensations,
        personnelEvents:legacy.personnelEvents, auditLogs:legacy.auditLogs,
        addresses:fresh.addresses.filter((v)=>personIds.has(v.personId)), dependents:fresh.dependents.filter((v)=>employmentIds.has(v.employmentId)),
        visas:fresh.visas.filter((v)=>employmentIds.has(v.employmentId)), bankAccounts:fresh.bankAccounts.filter((v)=>employmentIds.has(v.employmentId)),
        taxProfiles:fresh.taxProfiles.filter((v)=>employmentIds.has(v.employmentId)), socialInsuranceProfiles:fresh.socialInsuranceProfiles.filter((v)=>employmentIds.has(v.employmentId)),
        educations:fresh.educations.filter((v)=>employmentIds.has(v.employmentId)), careers:fresh.careers.filter((v)=>employmentIds.has(v.employmentId)),
        certifications:fresh.certifications.filter((v)=>employmentIds.has(v.employmentId)), skills:fresh.skills.filter((v)=>employmentIds.has(v.employmentId)),
        resumes:fresh.resumes.filter((v)=>employmentIds.has(v.employmentId)), attendanceSettings:fresh.attendanceSettings.filter((v)=>employmentIds.has(v.employmentId)),
        managerRelationships:fresh.managerRelationships.filter((v)=>employmentIds.has(v.employmentId)),
      }
      await this.seed(upgraded)
    } else {
      if (![2,3,4,5,6,SCHEMA_VERSION].includes(raw.schemaVersion)) throw new Error(`지원하지 않는 스키마 버전입니다: ${raw.schemaVersion}`)
      if (!payload.data?.company || !Array.isArray(payload.data.persons)) throw new Error('올바른 HR Simulator 백업 파일이 아닙니다.')
      if (raw.schemaVersion < SCHEMA_VERSION) {
        const legacy = payload.data as unknown as Partial<SeedBundle>
        const fresh=createSeedBundle()
        const freshAttendance=new Map(fresh.attendanceMonthlySummaries.map(row=>[row.id,row]))
        const legacyAttendance=(legacy.attendanceMonthlySummaries??fresh.attendanceMonthlySummaries).map(row=>({...(freshAttendance.get(row.id)??{}),...row})) as AttendanceMonthlySummary[]
        await this.seed({...fresh,...legacy,
          payrollRuns:legacy.payrollRuns??[],payrollEntries:legacy.payrollEntries??[],payrollResults:legacy.payrollResults??[],
          attendanceMonthlySummaries:legacyAttendance,
          annualLeaveLedgers:legacy.annualLeaveLedgers??fresh.annualLeaveLedgers,dailyWorkers:legacy.dailyWorkers??fresh.dailyWorkers,
          dailyWorkRecords:legacy.dailyWorkRecords??fresh.dailyWorkRecords,retirementSettlements:legacy.retirementSettlements??[],
          yearEndTaxCases:legacy.yearEndTaxCases??fresh.yearEndTaxCases,payrollItemMasters:legacy.payrollItemMasters??fresh.payrollItemMasters,
          militaryServiceProfiles:legacy.militaryServiceProfiles??fresh.militaryServiceProfiles,
        } as SeedBundle)
      } else {
        await this.seed(payload.data)
      }
    }
    await this.repairEmploymentCompanies()
    await this.put(STORES.meta,{id:'importedData',value:'1'})
    await this.persistSelectionUpgrade();await this.initializeOperations()
    await seedEthicsCode(this.requireDb())
    await this.put(STORES.auditLogs,{
      id:`AUD-${crypto.randomUUID()}`,occurredAt:new Date().toISOString(),actor:'HR_ADMIN',action:'IMPORT_DATABASE',
      entityType:'DATABASE',entityId:(await this.getCompany()).id,detail:`${raw.exportedAt} 백업을 가져왔습니다.`,
    } satisfies AuditLog)
  }
}
