import {schedulePurpose} from './schedulePurpose'
import {issueSteps} from '../../app/issueProgress'
import type {AnnualLeaveLedger,EmployeeView,LeaveCase,PayrollRun} from '../../domain/types'
import type {StoredFile} from '../../domain/attachments'
import type {CalendarEvent} from './operations'
import type {CompanyInfo} from '../payroll/companyInfo'
import {defaultCompanyInfo,seoulDate} from '../payroll/companyInfo'
import {officialHolidays,hrCalendarSeed,nextBusinessDay} from './scheduleData'
export type WorkStatus='예정'|'진행중'|'외부 회신 대기'|'완료'|'취소'
export type PhaseKind='내부 작업'|'외부 작업'|'회신 대기'|'승인'|'지급'|'신고 접수'|'납부'|'직원 통보'|'수령'|'교육'|'이행'
export interface WorkRule {kind:'내부 마감'|'외부 합의'|'법정 기한';basis:string;url:string;checkedAt:string;effectiveFrom:string;effectiveTo:string;condition:string;verification:'확인 필요'|'자료 확인';holidayRule:'조정 없음'|'확인 필요'|'국세기본법 제5조'}
export interface WorkStage {assignment?:import('./workAssignment').AssignmentReview;policyStepId?:number;id:string;title:string;startDate:string;endDate:string;completedAt:string;status:WorkStatus;kind:PhaseKind;owner:string;externalOwner:string;approver:string;todo:string;materials:string;checks:{id:string;label:string;required:boolean;done:boolean}[];files:StoredFile[];evidenceRequired:boolean;estimateMin:number;estimateMax:number;actualHours:number;externalHours:number;waitingHours:number;employeeHours:number;manual:boolean;required:boolean;receiptDate:string;note:string;offset?:[number,number]}
export interface WorkTask {
 assignment?:import('./workAssignment').AssignmentReview

  payrollReview?: {basis:string; warnings:string}
  notice?: import('../entitlements/model').Notice
  grantId?: string
  certificate?: {expiresOn:string; basis:string; issuedFrom?:string; issuedTo?:string}
  alert?: {enabled:boolean;lead:number}
  acknowledgements?: {key:string;at:string;by:string}[]
  urgent?: boolean
issueId?:string;recurrence?:{group:string;frequency:string;interval:number;until:string};approval?:{approvedAt:string;approvedBy:string;proposalId:string};documentLinks?:{documentId:string;version:number}[];workflowDocumentId?:string;completionWorkflow?:import('./operations').PolicyStep[];templateId:string;period:string;target:string;category:string;purpose:string;condition:string;workplace:string;applicability:'적용'|'확인 필요'|'적용 제외';exclusionReason:string;status:WorkStatus;owner:string;externalOwner:string;approver:string;delegation:'미확인'|'내부'|'외부';delegationScope:string;stages:WorkStage[];rule:WorkRule;manual:boolean;payrollAnchor?:string;payrollRunId?:string;anchorType?:'계획'|'급여월';history:{at:string;reason:string}[];revision:number;deletedAt?:string;exceptionReason:string;annual?:{ledgerId:string;kind:'일반'|'1년 미만'|'추가 발생';expiryDate:string;confirmed:boolean}}
export interface WorkSettings {calculator:'미확인'|'내부'|'외부';externalOwner:string;approver:string;delegationScope:string;holidayPayRule:'확인 필요'|'당일'|'전영업일'|'익영업일';attendanceClose:string;payPeriodDescription:string;union:'미확인'|'있음'|'없음';council:'미확인'|'대상'|'비대상';retirementPlan:'미확인'|'DB'|'DC'|'기타';taxCycle:'미확인'|'매월'|'반기';officeScope:string;templateOverrides:Record<string,{enabled:boolean;title?:string;condition?:string;closingMonth?:number|null;expiresOn?:string;startDay?:number;endDay?:number;estimateMin?:number;estimateMax?:number}>}
export const defaultWorkSettings:WorkSettings={calculator:'미확인',externalOwner:'',approver:'',delegationScope:'',holidayPayRule:'확인 필요',attendanceClose:'',payPeriodDescription:'',union:'미확인',council:'미확인',retirementPlan:'미확인',taxCycle:'미확인',officeScope:'',templateOverrides:{}}
export const validDate=(d:string)=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&!Number.isNaN(new Date(d+'T00:00:00Z').getTime())&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d
export const addDays=(date:string,n:number)=>new Date(new Date(date+'T00:00:00Z').getTime()+n*86400000).toISOString().slice(0,10)
export function addMonths(date:string,n:number){const d=new Date(date+'T00:00:00Z'),day=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+n);return new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),Math.min(day,new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate()))).toISOString().slice(0,10)}
export function businessDay(date:string,events:CalendarEvent[]){return ![0,6].includes(new Date(date+'T00:00:00Z').getUTCDay())&&!officialHolidays[date]&&!events.some(e=>e.scope==='COMPANY'&&e.appliesTo==='ALL'&&e.affectsAttendance&&e.startDate<=date&&e.endDate>=date&&['STATUTORY','COMPANY_OFF'].includes(e.eventType))}
export function businessOffset(date:string,n:number,events:CalendarEvent[]=[]){let d=date;for(let i=0;i<Math.abs(n);){d=addDays(d,n<0?-1:1);if(businessDay(d,events))i++}return d}
const baseRule=(condition='회사 적용조건 확인'):WorkRule=>({kind:'내부 마감',basis:'수정 가능한 회사 운영 계획',url:'',checkedAt:'',effectiveFrom:'',effectiveTo:'',condition,verification:'확인 필요',holidayRule:'조정 없음'})
export function stage(title:string,startDate:string,endDate:string,kind:PhaseKind='내부 작업',min=1,max=2):WorkStage{return {id:crypto.randomUUID(),title,startDate,endDate,completedAt:'',status:'예정',kind,owner:'',externalOwner:'',approver:'',todo:title,materials:'',checks:[{id:crypto.randomUUID(),label:title+' 확인',required:true,done:false}],files:[],evidenceRequired:['지급','신고 접수','납부','직원 통보','수령','승인'].includes(kind),estimateMin:min,estimateMax:max,actualHours:0,externalHours:0,waitingHours:0,employeeHours:0,manual:false,required:true,receiptDate:'',note:''}}
export function makeTask(templateId:string,period:string,title:string,category:string,stages:WorkStage[],target='전체',workplace='전 사업장',condition='회사 운영 계획 · 적용조건 확인'):CalendarEvent {const now=new Date().toISOString(),id='WORK-'+encodeURIComponent([templateId,period,target,workplace].join('|'));return {id,scope:'HR',title,eventType:'EVENT',startDate:stages.reduce((m,s)=>m<s.startDate?m:s.startDate,stages[0]?.startDate??period+'-01'),endDate:stages.reduce((m,s)=>m>s.endDate?m:s.endDate,stages[0]?.endDate??period+'-01'),appliesTo:target==='전체'?'ALL':'EMPLOYEE',employmentIds:target==='전체'?undefined:[target],affectsAttendance:false,affectsPayroll:false,note:'',source:'업무일정 템플릿 · 수정 가능한 계획 추정',createdAt:now,updatedAt:now,work:{templateId,period,target,category,purpose:title,condition,workplace,applicability:'적용',exclusionReason:'',status:'예정',owner:'인사 담당',externalOwner:'',approver:'',delegation:'미확인',delegationScope:'',stages,rule:baseRule(condition),manual:false,history:[],revision:0,exceptionReason:''}}}
export const payrollChecklist=['서울·판교·안양 부서별 근태 누락·승인','09~18·08~17·10~19 근로시간·수당','중도입퇴사 일할','휴직·복직·출산·육아·단축 지급·공제','연봉·수당 변경·소급','보험료·비과세·세금','개인·부서별 전월 대비 증감','급여대장·명세서·이체파일 총액','내부·급여 담당·세무사 최종본 일치']
// 산정기간, 근태 기준일과 지급일은 별개다. 급여월에 저장된 지급일이 계획보다 우선한다.
export function scheduleDefaults(info: CompanyInfo): WorkSettings {
  const demo = info.businessNumber === defaultCompanyInfo.businessNumber
  return {
    ...defaultWorkSettings,
    ...(demo ? {holidayPayRule:'전영업일' as const, payPeriodDescription:'매월 1일부터 말일까지'} : {}),
    ...info.workPlanning,
  }
}

export function payrollScheduleSettings(info: CompanyInfo) {
  return {...scheduleDefaults(info), defaultPayrollDay:info.defaultPayrollDay ?? 25}
}

function lastOfMonth(period: string) {
  return addDays(addMonths(period+'-01', 1), -1)
}

export function payrollTask(period:string, run:PayrollRun|undefined, settings:WorkSettings & {defaultPayrollDay?:number}, events:CalendarEvent[]) {
  const last = lastOfMonth(period)
  const day = Math.min(settings.defaultPayrollDay ?? 25, Number(last.slice(8)))
  const raw = run?.payDate ?? period+'-'+String(day).padStart(2,'0')
  let pay = raw
  if (!run && !businessDay(raw,events)) {
    if (settings.holidayPayRule==='전영업일') pay=businessOffset(raw,-1,events)
    if (settings.holidayPayRule==='익영업일') pay=businessOffset(raw,1,events)
  }

  // 지급일 포함 달력 5일 안에서 최대 4영업일을 사용한다. 연휴가 끼면 단계 순서를 유지한 채 같은 날 처리한다.
  const days = Array.from({length:4}, (_,i)=>addDays(pay,i-4)).filter(d=>businessDay(d,events)).slice(-4)
  const close = validDate(settings.attendanceClose) && settings.attendanceClose.startsWith(period)
    ? settings.attendanceClose : ''
  const eligible = days.filter(d=>!close || d>=close)
  const available = eligible.length ? eligible : days
  const reviewDay = (index:number) => available[Math.floor(index*available.length/4)] ?? pay
  const external = settings.calculator==='외부'
  const basis = settings.payPeriodDescription?.trim() || '산정기간 설정 확인'
  const warnings = [
    !days.length && '지급 전 영업일 없음 · 사전 승인 일정 확인',
    !businessDay(pay,events) && '휴일 지급일 확인',
    close && !eligible.length && '근태 마감 전 잠정 집계 · 마감 후 차액 대조',
    external && '수임자 회신 가능일 확인',
  ].filter(Boolean).join(' · ')

  const specs:[string,number,PhaseKind,number,number,string][] = [
    ['근태 자동집계·누락 검토',0,'내부 작업',.5,1,'귀속월에 기록된 근태만 잠정 집계하고 누락·미승인을 확인합니다. 남은 예정 근무를 실적으로 확정하지 않습니다.'],
    ['내부 검증·수당·공제·인사변동',0,'내부 작업',.5,1,'입퇴사·휴직·연봉 변경과 변동수당·공제 예외를 확인합니다.'],
    [external?'수임자에게 급여자료 전달':'급여 검토자료 전달',1,'내부 작업',.25,.5,'처리할 예외와 근태 집계 기준일을 함께 전달합니다.'],
    [external?'외부 급여 계산·회신 검토':'급여 자동계산 결과 검토',1,external?'외부 작업':'내부 작업',.5,1,'기본급 일할·변동수당의 시간과 계산 결과를 확인합니다.'],
    ['전월 증감·급여대장 크로스체크',2,'내부 작업',.5,1,'전월 대비 증감 사유, 개인별 지급·공제와 총액을 대조합니다.'],
    ['추가 근태 반영·재검증',2,'내부 작업',.5,1,'잠정 집계 이후의 추가 근태와 수정분을 반영하고 변경된 급여를 다시 검증합니다.'],
    ['회사 최종 승인',3,'승인',.25,.5,'최신 검증 결과와 예외 처리 내역을 확인하고 승인을 받습니다.'],
    ['이체파일 검증·자금 준비',3,'내부 작업',.5,1,'추가 변동이 없는지 마지막으로 확인합니다. 변경 시 재검증·재승인 후 이체 합계와 계좌를 대조합니다.'],
    ['급여 지급 확인',4,'지급',.25,.5,'실지급액과 이체 결과, 반송 내역을 확인합니다.'],
    ['급여명세서 교부',4,'직원 통보',.25,.5,'지급 시 개인별 명세서를 교부하고 누락·오류를 확인합니다.'],
    ['세무사에게 최종 지급자료 전달',4,'내부 작업',.25,.5,'지급 결과와 신고 기초자료를 전달하고 월말 변동분은 별도 대조합니다.'],
  ]
  const phases = specs.map(([title,index,kind,min,max,todo])=>{
    const date = index===4 ? pay : reviewDay(index)
    const offset = date===pay ? 0 : days.indexOf(date)-days.length
    return {...stage(title,date,date,kind,min,max),todo,offset:[offset,offset] as [number,number],
      owner:'인사 담당',externalOwner:settings.externalOwner,approver:settings.approver}
  })
  phases[4].checks=payrollChecklist.map(label=>({id:crypto.randomUUID(),label,required:true,done:false}))
  phases[2].materials='근태 집계본·수당 공제·인사변동·지급조건'
  const condition = [
    '산정기간 '+basis,
    (run?'급여월 지급일 ':'계획 지급일 ')+raw+(pay===raw?'':' → '+pay),
    '잠정 집계 후 지급 전 추가분 재검증',
    '근태 마감 '+(close || (!validDate(settings.attendanceClose)&&settings.attendanceClose) || '월말 실적 대조'),
    '지급 후 차이는 정정 절차로 검토',
    warnings,
  ].filter(Boolean).join(' · ')
  const event=makeTask('PAYROLL',period,period+' 급여 운영','급여',phases,'전체','전 사업장',condition)
  event.work={...event.work!,payrollAnchor:pay,payrollRunId:run?.id,anchorType:run?'급여월':'계획',
    payrollReview:{basis,warnings},delegation:settings.calculator,delegationScope:settings.delegationScope}
  return event
}

export interface WorkTemplate {id:string;title:string;category:string;months:number[];repeat:'월별'|'분기별'|'연간'|'사건';condition:string;stages?:[string,PhaseKind][]}
const annualTitles=[['전년도 귀속 연말정산 취합 (간소화 개통)','연봉 변경','연차 부여·전년도 수당 검증','새해 법령·급여 설정','연간 보고 대상 확인'],['전년도 귀속 연말정산 정산·2월 급여 반영','승진·보상 후속'],['근로소득 지급명세서·연말정산 원천세 제출','고용·산재 보수총액 신고·건강보험 정산 확인'],['건강보험 정산 반영','근로시간·휴게·휴일 점검'],['교육 운영','모성보호·휴직자 점검','국민연금 별도 신고 대상 확인'],['상반기 인원·인건비 분석','중간평가·하반기 채용계획','연차 촉진 준비'],['연차 1차 촉진·회신 추적','국민연금 변경 반영'],['휴가철 인력 운영','계약·차별 점검'],['차년도 인력·인건비 초안','교육·검진 미완료 점검'],['연차 2차 촉진','평가·보상 변경안 검토'],['연말 평가·연봉·승진안','차년도 예산','퇴직연금 점검'],['평가·보상 확정','연차·퇴직연금 마감','교육 보완','다음 해 급여 설정','연말정산 사전 준비 (당해 귀속)']]
export const coverageCategories=['근로조건 서면명시·근로자명부·서류 보존','임금·명세서·공제·금품청산·휴업수당·도급 임금책임','근로시간·연장 한도·휴게·유급휴일','연차유급휴가','연소자·모성보호·출산·육아·단축','취업규칙·법령·단체협약','퇴직금·퇴직연금','괴롭힘·성희롱 예방·대응','최저임금·주지','성차별·비정규직 차별','노사협의회·고충처리','채용·온보딩·평가·승진·연봉·예산·복리후생','적용 대상 고용 보고·교육·건강검진']
// The annual key stays stable even when the company corrects a certificate date.
// Older manual registrations used the expiry date as their period and keep their own IDs.
export const smeTemplate: WorkTemplate = {
  id: 'SME-RENEW',
  title: '중소기업확인서 발급·갱신',
  category: '기업 증명',
  repeat: '연간',
  months: [3, 4],
  condition: '중소기업 해당 여부·기존 확인서 만료일·결산 자료 확인',
  stages: [
    ['기업 규모·만료일 확인', '내부 작업'],
    ['결산자료 준비·신청', '신고 접수'],
    ['기관 심사·보완 확인', '외부 작업'],
    ['발급 확인·유효기간 등록', '수령'],
  ],
}
type CertificateAnchor = { expiresOn: string; basis: string }
export function smeClosingMonth(info: CompanyInfo) {
  const configured = info.workPlanning?.templateOverrides[smeTemplate.id]?.closingMonth
  if (configured !== undefined) return configured ?? undefined
  // Only the built-in training company has a sample December fiscal close.
  return info.businessNumber === defaultCompanyInfo.businessNumber ? 12 : undefined
}
function certificateAnchor(
  year: number,
  info: CompanyInfo,
  saved: CalendarEvent[],
): CertificateAnchor | undefined {
  const option = info.workPlanning?.templateOverrides[smeTemplate.id]
  if (option?.enabled === false) return
  const records = saved.filter((e) => e.work?.templateId === smeTemplate.id)
  // Keep historical, cancelled, excluded and soft-deleted rows, even with custom dates.
  if (records.some((e) => e.work!.period.slice(0, 4) === String(year))) return
  if (option?.expiresOn?.startsWith(year + '-') && validDate(option.expiresOn))
    return { expiresOn: option.expiresOn, basis: '회사 등록 만료일' }
  const prior = records.filter((e) => {
    const w = e.work!
    return (
      !w.deletedAt &&
      w.status === '완료' &&
      w.applicability === '적용' &&
      w.certificate?.issuedTo?.startsWith(year + '-') &&
      validDate(w.certificate.issuedTo) &&
      !w.exceptionReason.trim() &&
      missingCompletion(w).length === 0
    )
  })
  if (prior.length > 1) return
  if (prior.length === 1)
    return { expiresOn: prior[0].work!.certificate!.issuedTo!, basis: '직전 발급 확인서' }
  const closing = smeClosingMonth(info)
  if (!closing) return
  const month = ((closing + 2) % 12) + 1
  const expiresOn = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10)
  return {
    expiresOn,
    basis: (option?.closingMonth ? '회사' : '가상회사') + ' ' + closing + '월 결산 기준 예상',
  }
}
function certificateWindows(expiry: string, settings: WorkSettings) {
  const opt = settings.templateOverrides[smeTemplate.id]
  const first = expiry.slice(0, 7) + '-01'
  const last = Number(expiry.slice(8))
  const start = Math.min(opt?.startDay ?? 5, last)
  const end = Math.min(opt?.endDay ?? 20, Number(addDays(addMonths(first, 2), -1).slice(8)))
  const prepEnd = addDays(first, start - 1 + Math.floor((last - start) / 3))
  const target = addDays(addMonths(first, 1), end - 1)
  const reviewEnd = addDays(addMonths(first, 1), Math.floor((end - 1) / 2))
  return [
    [addDays(first, start - 1), prepEnd],
    [prepEnd === expiry ? expiry : addDays(prepEnd, 1), expiry],
    [addDays(expiry, 1), reviewEnd],
    [reviewEnd === target ? target : addDays(reviewEnd, 1), target],
  ]
}
function certificateTask(anchor: CertificateAnchor, settings: WorkSettings) {
  const { expiresOn, basis } = anchor
  const option = settings.templateOverrides[smeTemplate.id]
  const dates = certificateWindows(expiresOn, settings)
  const steps = smeTemplate.stages!.map(([label, kind], i) =>
    stage(label, dates[i][0], dates[i][1], kind, option?.estimateMin ?? 0.5, option?.estimateMax ?? 2),
  )
  const row = makeTask(
    smeTemplate.id,
    expiresOn.slice(0, 4),
    option?.title ?? smeTemplate.title,
    smeTemplate.category,
    steps,
    '전체',
    '전 사업장',
    option?.condition ?? smeTemplate.condition,
  )
  const w = row.work!
  w.applicability = '확인 필요'
  w.certificate = { expiresOn, basis }
  w.rule = {
    ...baseRule(w.condition),
    basis: '중소기업기본법 시행령 제3조의3 · 회사 내부 갱신 계획',
    url: 'https://sminfo.mss.go.kr/cm/sv/CSV001R0.do',
    checkedAt: '2026-12-14',
  }
  return row
}
export function rescheduleCertificate(row: CalendarEvent, expiry: string, settings: WorkSettings) {
  const w = row.work
  if (
    w?.templateId !== smeTemplate.id ||
    !validDate(expiry) ||
    !expiry.startsWith(w.period.slice(0, 4) + '-')
  )
    throw new Error('해당 연도의 확인서 만료일을 입력하세요.')
  if (
    w.status !== '예정' ||
    w.stages.length !== 4 ||
    w.stages.some(
      (s) =>
        s.status !== '예정' ||
        s.completedAt ||
        s.receiptDate ||
        s.files.length ||
        s.actualHours ||
        s.externalHours ||
        s.waitingHours ||
        s.employeeHours ||
        s.checks.some((c) => c.done),
    )
  )
    throw new Error('처리 이력이 있으면 전체 기간과 단계별 일정을 직접 조정하세요.')
  const dates = certificateWindows(expiry, settings)
  const stages = w.stages.map((s, i) => ({
    ...s,
    startDate: dates[i][0],
    endDate: dates[i][1],
    manual: true,
  }))
  return {
    ...row,
    startDate: dates[0][0],
    endDate: dates[3][1],
    work: {
      ...w,
      manual: true,
      stages,
      certificate: {
        ...w.certificate,
        expiresOn: expiry,
        basis: w.certificate?.expiresOn === expiry ? w.certificate.basis : '직접 확인한 만료일',
      },
    },
  }
}
function validateCertificate(w: WorkTask) {
  const c = w.certificate
  if (!c) return // Original manual records without a certificate snapshot remain editable.
  if (!validDate(c.expiresOn) || !c.expiresOn.startsWith(w.period.slice(0, 4) + '-'))
    throw new Error('해당 연도의 확인서 만료일을 입력하세요.')
  if (
    (c.issuedFrom || c.issuedTo) &&
    (!validDate(c.issuedFrom ?? '') ||
      !validDate(c.issuedTo ?? '') ||
      c.issuedTo! < c.issuedFrom! ||
      c.issuedTo! <= c.expiresOn)
  )
    throw new Error('새 확인서의 유효기간을 확인하세요.')
  if (
    w.status === '완료' &&
    !w.exceptionReason.trim() &&
    w.applicability !== '적용 제외' &&
    (w.applicability !== '적용' || !c.issuedTo)
  )
    throw new Error('적용 대상과 새 확인서의 유효기간을 확인하세요.')
}

export const workTemplates:WorkTemplate[]=[smeTemplate,...['근태 마감·승인 확인','보험 자격·보수 처리','직원 문의 후속','인사 보고','법령 확인','교육·복리후생 운영','채용 운영','일용직 지급·근로내용 신고','외주 지급·소득 구분 확인'].map((title,i)=>({id:'MONTH-'+i,title,category:['근태','보험','직원 지원','인사 보고','법령','교육·복지','채용','일용직','외주'][i],months:[],repeat:'월별' as const,condition:'해당 월 대상·회사 운영조건 확인'})),{id:'TAX',title:'원천세·지방소득세 신고·납부',category:'세무',months:[],repeat:'월별',condition:'월별/반기 승인 여부·실제 지급월·세무사 수임 확인',stages:[['최종 지급자료 대사','내부 작업'],['홈택스 신고 접수 확인','신고 접수'],['국세 실제 납부 확인','납부'],['위택스 신고 접수 확인','신고 접수'],['지방소득세 실제 납부 확인','납부']]},{id:'COUNCIL',title:'노사협의회',category:'노사관계',months:[3,6,9,12],repeat:'분기별',condition:'법령상 사업장 단위·상시근로자 산정·설치 대상 확인',stages:[['안건 수집','내부 작업'],['안건 검토','내부 작업'],['개최 통보','직원 통보'],['회의 개최','내부 작업'],['회의록 확정','내부 작업'],['의결사항 이행','이행']]},{id:'RULES',title:'취업규칙 검토·변경',category:'취업규칙',months:[8],repeat:'연간',condition:'검토 후 변경 필요 여부·불이익 변경 판단',stages:[['현행 취업규칙 확인','내부 작업'],['법령/회사제도 변경사항 체크','내부 작업'],['개정안 작성','내부 작업'],['노무사나 법무 검토','외부 작업'],['의견청취·동의 등 필요한 절차','수령'],['신고/게시·공지','신고 접수'],['HR시스템·사내규정 반영','이행']]},{id:'BARGAINING',title:'단체교섭',category:'노사관계',months:[8],repeat:'연간',condition:'노조 유무·실제 교섭 필요·범위 확인',stages:[['교섭 요구·권한 확인','내부 작업'],['교섭·합의 검토','내부 작업'],['직원 통보·이행','이행']]},...coverageCategories.map((title,i)=>({id:'COVERAGE-'+i,title,category:'누락 방지 검토',months:[i%12+1],repeat:'연간' as const,condition:'검토 대상 · 사업장 단위·업종·법령상 인원 산정·적용 시점 확인'})),...annualTitles.flatMap((titles,m)=>titles.map((title,i)=>({id:`ANNUAL-${m+1}-${i}`,title,category:'연간 집중 업무',months:[m+1],repeat:'연간' as const,condition:'수정 가능한 집중 운영 시기 · 법정 기한과 구분'})))]

const annualSteps:Record<string,string>={
 'ANNUAL-12-4':'연말정산 대상자 확정·일괄제공 신청|임직원 사전 안내·비과세·급여대장 점검|12/31 지출·납입 마감 안내·취합 일정 확정',
 'ANNUAL-1-0':'국세청 간소화 개통(1/15)·공제자료 접수|미제출·중도입사자 전근무지 영수증 재안내|부양가족·공제증빙 보완·제외 사유 검증',
 'ANNUAL-2-0':'공제 증빙·결정세액 최종 대조|환급·분납(10만원 초과) 2월 급여 반영|근로소득 원천징수영수증 개별 교부',
 'ANNUAL-6-2':'발생분·휴직자 대조|개별 만료일 검토|서면 안내 준비',
 'ANNUAL-7-0':'대상자별 잔여 확인|1차 서면·도달 확인|미회신분 집계',
 'ANNUAL-10-0':'미회신·일부회신 검토|시기 지정·서면 통보|실제 사용·귀책 대조',
 'ANNUAL-12-3':'신년도 캘린더|급여항목·보험요율 근거 검토|적용일·변경안 승인',
 'ANNUAL-1-3':'시행일·계약 변경 확인|신년도 요율·산출식 반영|급여 모의계산 대조',
 'ANNUAL-1-2':'개근·출근율 및 입사일 대조|이월·미사용 정산 검토|원장 및 첫 지급일 대사',
 'ANNUAL-12-1':'사용기한·퇴사자 구분|정산 증빙 확인|퇴직연금 납입액 대사',
 'ANNUAL-3-0':'연간 지급액·연말정산 세액 대사|지급명세서·원천세 오류 수정·최종 검증|국세청 지급명세서·원천세·지방소득세 신고·납부(3/10)',
 'ANNUAL-3-1':'전년도 연간 보수총액·간이지급명세서 대사|대상자·휴직자 예외 검토 및 건강보험 생략 확인|근로복지공단 고용·산재 보수총액 신고 접수(3/15)',
 'ANNUAL-9-1':'미이수·미검진 대상 확인|개인 재안내|교육·검진 증빙 확인'
}
function specificSteps(t:WorkTemplate):[string,PhaseKind][]|undefined{
 if(t.repeat!=='연간')return
 const names=annualSteps[t.id]?.split('|')??[t.title+' 대상·적용 근거',t.title+' 자료 대조',t.title+' 결과·후속 조치']
 return names.map(n=>[n,/서면|통보|안내|교부|개통/.test(n)?'직원 통보':/승인/.test(n)?'승인':/접수증|신고·납부|신고 접수/.test(n)?'신고 접수':'내부 작업'])
}
export function adjacentCycles(year:number,settings:WorkSettings){
 return workTemplates.flatMap(t=>{
  const month=({'ANNUAL-12-4':'12','ANNUAL-12-3':'12','ANNUAL-1-3':'01','ANNUAL-1-0':'01','ANNUAL-2-0':'02','ANNUAL-3-0':'03'} as Record<string,string>)[t.id]
  if(!month)return []
  const row=templateTask(t,(year+(month>='11'?-1:1))+'-'+month,settings)
  return row?[row]:[]
 })
}
export function templateTask(t:WorkTemplate,period:string,settings:WorkSettings,anchor?:CertificateAnchor,events:CalendarEvent[]=[]){
 if(t.id===smeTemplate.id)return anchor?.expiresOn.slice(0,7)===period?certificateTask(anchor,settings):null
 const o=settings.templateOverrides[t.id];if(o?.enabled===false)return null
 // 기존 근태 마감 업무 한 건을 계속 사용한다. 월중 급여 검토에서 미래의 실적을 확정하지 않는다.
 if(t.id==='MONTH-0'&&!o?.startDay&&!o?.endDay){
   const last=lastOfMonth(period)
   const date=businessDay(last,events)?last:businessOffset(last,1,events)
   const titles=['월말 실제 근태·승인 누락 확인','급여 반영분과 추가 근태 차이 대조','차액 정정·명세서 후속 확인']
   const phases=titles.map((title,i)=>stage(title,date,date,i===2?'이행':'내부 작업',o?.estimateMin??.5,o?.estimateMax??2))
   phases[1].todo='마지막 집계 이후의 연장·야간·휴일, 결근·휴가, 입퇴사 변동을 지급 내역과 대조합니다.'
   phases[2].todo='차이가 있으면 지급기준과 기한을 확인해 정정 절차를 진행합니다. 지급 결과를 덮어쓰거나 자동 이월하지 않습니다.'
   return makeTask(t.id,period,o?.title??t.title,t.category,phases,'전체','전 사업장',
     o?.condition??(period+' 귀속 · '+last+'까지 발생한 근태를 대조합니다. 휴무일은 다음 영업일에 검토합니다.'))
 }
 const yr=period.slice(0,4),last=new Date(Date.UTC(Number(yr),Number(period.slice(5)),0)).getUTCDate(),lastStr=String(last).padStart(2,'0')
 const focusedReview=!o?.startDay&&!o?.endDay&&(t.id==='MONTH-4'||t.id.startsWith('COVERAGE-'))
 const start=period+'-'+String(o?.startDay??(focusedReview?10:5)).padStart(2,'0'),end=period+'-'+String(Math.min(last,o?.endDay??(t.id==='TAX'?10:t.id==='MONTH-0'?31:focusedReview?14:20))).padStart(2,'0')
 const specs=t.stages??specificSteps(t)??[[t.title+' 준비','내부 작업'],[t.title.includes('교육')?'실시 확인':'검토·실행','내부 작업'],[t.title.includes('교육')?'미이수자 보완':'결과·후속 확인','이행']] as [string,PhaseKind][]
 const customDates:Record<string,[string,string][]>={
  'ANNUAL-12-4':[[`${yr}-12-01`,`${yr}-12-10`],[`${yr}-12-11`,`${yr}-12-18`],[`${yr}-12-21`,`${yr}-12-31`]],
  'ANNUAL-1-0':[[`${yr}-01-15`,`${yr}-01-22`],[`${yr}-01-23`,`${yr}-01-27`],[`${yr}-01-28`,`${yr}-01-31`]],
  'ANNUAL-2-0':[[`${yr}-02-01`,`${yr}-02-10`],[`${yr}-02-11`,`${yr}-02-25`],[`${yr}-02-26`,`${yr}-02-${lastStr}`]],
  'ANNUAL-3-0':[[`${yr}-03-02`,`${yr}-03-05`],[`${yr}-03-06`,`${yr}-03-09`],[`${yr}-03-10`,nextBusinessDay(`${yr}-03-10`)]],
  'ANNUAL-3-1':[[`${yr}-03-02`,`${yr}-03-06`],[`${yr}-03-07`,`${yr}-03-12`],[`${yr}-03-13`,nextBusinessDay(`${yr}-03-15`)]],
 }
 const useAgencyWindow=!o?.startDay&&!o?.endDay&&!!customDates[t.id]
 const stages=specs.map(([title,kind],i)=>{
  if(useAgencyWindow){
   const [a,b]=customDates[t.id][i]
   return stage(title,a,b,kind,o?.estimateMin??.5,o?.estimateMax??2)
  }
  return stage(title,addDays(start,Math.floor(i*(Number(end.slice(8))-Number(start.slice(8)))/specs.length)),i===specs.length-1?end:addDays(start,Math.floor((i+1)*(Number(end.slice(8))-Number(start.slice(8)))/specs.length)),kind,o?.estimateMin??.5,o?.estimateMax??2)
 })
 const row=makeTask(t.id,period,o?.title??t.title,t.category,stages,'전체','전 사업장',o?.condition??t.condition)
 if(t.id==='ANNUAL-12-4'||t.id==='ANNUAL-1-0'||t.id==='ANNUAL-2-0'||t.id==='ANNUAL-3-0'){
  const taxYear=t.id==='ANNUAL-12-4'?Number(yr):Number(yr)-1
  row.work!.rule={...baseRule(`${taxYear}년 귀속 연말정산 · 국세청 간소화 1/15 개통, 2월 급여 반영, 3/10 지급명세서·원천세 마감`),kind:t.id==='ANNUAL-3-0'?'법정 기한':'내부 마감',basis:'국세청 2026 연말정산 일정 (12월 일괄제공·사전안내 / 1.15 간소화 개통 / 2월 정산·교부 / 3.10 지급명세서)',url:'https://nts.go.kr/nts/ad/taxSchdul/selectList.do?mi=135747',checkedAt:'2026-12-18',effectiveFrom:`${taxYear}-12-01`,effectiveTo:nextBusinessDay(`${taxYear+1}-03-10`),verification:'확인 필요',holidayRule:'국세기본법 제5조'}
 }
 if(t.id==='ANNUAL-3-1'){
  row.work!.rule={...baseRule(`${Number(yr)-1}년 귀속 고용·산재 보수총액 신고 · 건강보험 간이지급명세서 제출 시 생략 확인`),kind:'법정 기한',basis:'근로복지공단·고용노동부 2026 보수총액 신고 일정 (매년 3/15, 휴일 시 익영업일 → 2026-03-16)',url:'https://www.moel.go.kr',checkedAt:'2026-12-18',effectiveFrom:`${yr}-03-01`,effectiveTo:nextBusinessDay(`${yr}-03-15`),verification:'확인 필요',holidayRule:'국세기본법 제5조'}
 }
 if(t.id.startsWith('COVERAGE-')||['COUNCIL','BARGAINING'].includes(t.id)||t.title.includes('연금')||t.category==='세무')row.work!.applicability='확인 필요';if(t.id==='COUNCIL'&&settings.council==='비대상'||t.id==='BARGAINING'&&settings.union==='없음'){row.work!.applicability='적용 제외';row.work!.exclusionReason='저장된 회사 적용 설정'}
 if(t.id==='TAX'){row.work!.rule={...baseRule(t.condition),kind:'법정 기한',basis:'국세청 2026.12 세무일정 · 월납 원천세 12/10 확인. 다른 월·지방세·반기 개별 확인',url:'https://nts.go.kr/nts/ad/taxSchdul/selectList.do?mi=135747&taxMonth=12&taxYear=2026',checkedAt:'2026-11-03',effectiveFrom:'2026-12-01',effectiveTo:'2026-12-31',verification:'확인 필요',holidayRule:'국세기본법 제5조'};if(period==='2026-12'&&settings.taxCycle==='매월'){row.endDate='2026-12-10';row.work!.stages=row.work!.stages.map(s=>({...s,endDate:'2026-12-10',startDate:s.startDate>'2026-12-10'?'2026-12-10':s.startDate}));row.work!.applicability='적용'}}return useAgencyWindow?schedulePurpose(row):row}
export function reconcileGenerated(existing:CalendarEvent[],candidates:CalendarEvent[]){const map=new Map(existing.map(e=>[e.id,e]));for(const c of candidates){const old=map.get(c.id);if(!old){map.set(c.id,c);continue}if(!old.work||old.work.deletedAt)continue;if(old.work.templateId==='PAYROLL'&&!old.work.manual&&!['완료','취소'].includes(old.work.status)&&c.work?.payrollRunId&&!old.work.payrollRunId&&c.work.payrollAnchor===old.work.payrollAnchor){map.set(old.id,{...old,work:{...old.work,payrollRunId:c.work.payrollRunId,anchorType:'급여월',condition:old.work.condition===payrollTask(old.work.period,undefined,defaultWorkSettings,[]).work!.condition?c.work.condition:old.work.condition}})}/* existing task edits and completions are never silently regenerated */}return [...map.values()]}
export interface ScheduleSources {issues?:import('./operations').Issue[];employees:EmployeeView[];runs:PayrollRun[];leaves:LeaveCase[];ledgers:AnnualLeaveLedger[];visas:{id:string;employmentId:string;expiryDate:string}[]}
export function generateWorkYear(year:number,sources:ScheduleSources,info:CompanyInfo,existing:CalendarEvent[],saved:CalendarEvent[]=existing){
 const renewal=certificateAnchor(year,info,saved)
 const settings=payrollScheduleSettings(info),events=[...existing],out:CalendarEvent[]=[]
 // A December expiry continues into January even if January is the first month opened.
 const previous=certificateAnchor(year-1,info,saved)
 if(previous?.expiresOn.slice(5,7)==='12')out.push(certificateTask(previous,settings))
 for(let m=1;m<=12;m++){const period=`${year}-${String(m).padStart(2,'0')}`;out.push(payrollTask(period,sources.runs.find(r=>r.period===period),settings,events));for(const t of workTemplates){
   if(t.id!==smeTemplate.id && t.months.length && !t.months.includes(m))continue
   const row=templateTask(t,period,settings,renewal,events)
   if(row)out.push(row)
 }}

 const event=(id:string,date:string,title:string,target:string,category='인사 변동')=>{if(date?.startsWith(String(year)))out.push(schedulePurpose(makeTask(id,date,title,category,[stage('원천·적용조건 확인',addDays(date,-3),date),stage('처리·접수 확인',date,date,'신고 접수'),stage('직원 통보·후속 확인',date,addDays(date,2),'직원 통보')],target)))};for(const e of sources.employees){event('HIRE',e.hireDate,'입사·근로조건·명부 확인',e.employmentId);if(e.terminationDate)event('EXIT',e.terminationDate,'퇴사·금품청산·보험·서류 확인',e.employmentId)}for(const l of sources.leaves){event('LEAVE-'+l.id,l.startDate,'휴직·지급·보험 조건 확인',l.employmentId);if(l.endDate)event('RETURN-'+l.id,addDays(l.endDate,1),'복직·보험·지급조건 복원 확인',l.employmentId)}for(const v of sources.visas)if(validDate(v.expiryDate))event('VISA-'+v.id,v.expiryDate,'체류기간 만료·체류자격 확인',v.employmentId);for(const c of info.externalContracts??[])event('CONTRACT-'+c.id,c.endDate,'외주 계약 만료·정산 확인', '전체','외주');
 for(const issue of sources.issues??[]){if(!issue.occurredDate.startsWith(String(year))||!issue.employmentId||!/산재|요양|임신|출산|육아|중대/.test(issue.category))continue;const stages=issueSteps(issue).map((p,i)=>{const date=p.dueDate||addDays(issue.occurredDate,i*14),begin=i===0?issue.occurredDate:issueSteps(issue)[i-1]?.dueDate||addDays(issue.occurredDate,(i-1)*14),s=stage(p.title,begin>date?date:begin,date);s.status=p.status==='완료'?'완료':p.status==='진행'?'진행중':'예정';s.completedAt=p.completedAt;s.owner=p.owner;s.note=p.note;return s});const e=makeTask('ISSUE-'+issue.id,issue.occurredDate.slice(0,7),'직원 이슈 · '+issue.category,'직원 이슈',stages,issue.employmentId);e.work!.issueId=issue.id;out.push(e)}
 const defaults=new Map(hrCalendarSeed(year).map(e=>[e.id,e]));for(const old of existing){const base=defaults.get(old.id);if(!base||old.work||base.title===old.title&&base.startDate===old.startDate&&base.endDate===old.endDate&&base.note===old.note)continue;const match=old.id.match(/-(TAX|REVIEW|LABOR)-(\d+)$/);const key=match?{TAX:'TAX',REVIEW:'MONTH-3',LABOR:'MONTH-1'}[match[1] as 'TAX'|'REVIEW'|'LABOR']:undefined;const candidate=out.find(e=>e.work!.templateId===key&&e.work!.period===`${year}-${String(match?.[2]).padStart(2,'0')}`);if(candidate){const migrated={...old,work:{...candidate.work!,manual:true,purpose:old.note||old.title,stages:candidate.work!.stages.map(s=>({...s,startDate:old.startDate,endDate:old.endDate,manual:true})),history:[{at:new Date().toISOString(),reason:'기존 사용자 수정 HR 일정을 업무 원본으로 전환'}]}};out.splice(out.indexOf(candidate),1);const index=existing.findIndex(e=>e.id===old.id);existing=[...existing];existing[index]=migrated}}return reconcileGenerated(existing,out)}
export function currentStage(task:WorkTask){return task.stages.find(s=>s.required&&s.status!=='완료'&&s.status!=='취소')??task.stages.find(s=>s.status!=='완료'&&s.status!=='취소')}
export function overdue(task:WorkTask,today=seoulDate()){return task.applicability!=='적용 제외'&&!['완료','취소'].includes(task.status)&&task.stages.some(s=>s.status!=='완료'&&s.status!=='취소'&&s.endDate<today)}
export function missingCompletion(task:WorkTask){return task.stages.flatMap(s=>s.required?[...(s.status!=='완료'?[s.title+' 단계 미완료']:[]),...s.checks.filter(c=>c.required&&!c.done).map(c=>s.title+': '+c.label),...(s.evidenceRequired&&!s.files.length?[s.title+': 증빙 없음']:[])]:[])}
export function completionErrors(task:WorkTask){return task.status==='완료'&&!task.exceptionReason.trim()?missingCompletion(task):[]}
export function validateWorkSettings(s:WorkSettings){for(const [key,o] of Object.entries(s.templateOverrides)){const a=o.startDay??5,b=o.endDay??(key==='TAX'?10:key==='MONTH-0'?31:20),min=o.estimateMin??.5,max=o.estimateMax??2;
  if(key===smeTemplate.id){
    if(o.closingMonth!=null && (!Number.isInteger(o.closingMonth)||o.closingMonth<1||o.closingMonth>12))
      throw new Error('결산월을 확인하세요.')
    if(o.expiresOn && !validDate(o.expiresOn))throw new Error('확인서 만료일을 확인하세요.')
  }
  if(!Number.isInteger(a)||!Number.isInteger(b)||a<1||a>28||b<1||(key!==smeTemplate.id&&b<a)||b>31||![min,max].every(v=>Number.isFinite(v)&&v>=0)||max<min)throw new Error('템플릿'+' 시작·종료일과 예상시간 범위를 확인하세요.')}}
export function validateWork(e:CalendarEvent,employees:Pick<EmployeeView,'employmentId'>[]){const w=e.work;if(!w)return;if(w.templateId===smeTemplate.id)validateCertificate(w);if(!['예정','진행중','외부 회신 대기','완료','취소'].includes(w.status)||new Set(w.stages.map(s=>s.id)).size!==w.stages.length)throw new Error('업무 상태와 단계 ID를 확인하세요.');if(w.rule.verification==='자료 확인'&&(!w.rule.url.startsWith('https://')||!validDate(w.rule.checkedAt)||!validDate(w.rule.effectiveFrom)||!validDate(w.rule.effectiveTo)))throw new Error('자료 확인은 공식 URL·확인일·적용기간을 함께 입력하세요.');if(!w.stages.length)throw new Error('단계를 하나 이상 등록하세요.');if(e.employmentIds?.some(id=>!employees.some(x=>x.employmentId===id)))throw new Error('연결 직원 ID를 확인하세요.');if(!validDate(e.startDate)||!validDate(e.endDate)||e.endDate<e.startDate)throw new Error('전체 기간을 확인하세요.');if(w.applicability==='적용 제외'&&!w.exclusionReason.trim())throw new Error('적용 제외 사유를 입력하세요.');for(const s of w.stages){if(!s.title.trim()||!validDate(s.startDate)||!validDate(s.endDate)||s.endDate<s.startDate||s.startDate<e.startDate||s.endDate>e.endDate)throw new Error('단계 기간은 전체 업무 기간 안에 있어야 합니다.');if([s.estimateMin,s.estimateMax,s.actualHours,s.externalHours,s.waitingHours,s.employeeHours].some(v=>!Number.isFinite(v)||v<0)||s.estimateMax<s.estimateMin)throw new Error('작업시간 최소·최대·실제 값을 확인하세요.');if(s.status==='완료'&&!validDate(s.completedAt))throw new Error('단계 완료일을 입력하세요.');if(s.receiptDate&&!validDate(s.receiptDate))throw new Error('수령일을 확인하세요.');if(s.files.some(f=>f.size>10*1024*1024||!f.dataUrl.startsWith('data:')))throw new Error('증빙 파일을 확인하세요.')}const errors=completionErrors(w);if(errors.length)throw new Error(errors.join(' / '));}
export interface DateProposal {stageId:string;title:string;from:[string,string];to:[string,string]}
export function payrollChanges(row:CalendarEvent,run:PayrollRun|undefined,settings:WorkSettings,events:CalendarEvent[]){if(row.work?.templateId!=='PAYROLL'||row.work.deletedAt||row.work.manual||['완료','취소'].includes(row.work.status))return [];const generated=payrollTask(row.work.period,run,settings,events);return row.work.stages.flatMap((s,i)=>{const g=generated.work!.stages[i];return !s.manual&&s.status!=='완료'&&s.status!=='취소'&&g&&(s.startDate!==g.startDate||s.endDate!==g.endDate)?[{stageId:s.id,title:s.title,from:[s.startDate,s.endDate] as [string,string],to:[g.startDate,g.endDate] as [string,string]}]:[]})}
export function applyPayrollChanges(row:CalendarEvent,changes:DateProposal[],run:PayrollRun|undefined,settings:WorkSettings,events:CalendarEvent[]){const next=structuredClone(row),w=next.work!,anchor=payrollTask(w.period,run,settings,events).work!;w.stages=w.stages.map(s=>{const c=changes.find(c=>c.stageId===s.id);return c&&!s.manual&&!['완료','취소'].includes(s.status)?{...s,startDate:c.to[0],endDate:c.to[1]}:s});next.startDate=w.stages.reduce((a,s)=>a<s.startDate?a:s.startDate,w.stages[0].startDate);next.endDate=w.stages.reduce((a,s)=>a>s.endDate?a:s.endDate,w.stages[0].endDate);w.payrollAnchor=anchor.payrollAnchor;w.payrollRunId=run?.id;w.anchorType=anchor.anchorType;if(w.payrollReview){w.payrollReview=anchor.payrollReview;w.condition=anchor.condition}return next}
export function monthlyHours(events:CalendarEvent[],month:string){let min=0,max=0,actual=0,external=0,waiting=0,employee=0;for(const e of events){if(!e.work||e.work.deletedAt)continue;for(const s of e.work.stages){const length=Math.round((new Date(s.endDate).getTime()-new Date(s.startDate).getTime())/86400000)+1;let included=0;for(let d=s.startDate;d<=s.endDate;d=addDays(d,1))if(d.startsWith(month))included++;const weight=included/length;if(e.work.applicability==='적용'&&!['취소'].includes(e.work.status)&&s.status!=='취소'&&s.kind!=='외부 작업'){min+=s.estimateMin*weight;max+=s.estimateMax*weight}actual+=s.actualHours*weight;external+=s.externalHours*weight;waiting+=s.waitingHours*weight;employee+=s.employeeHours*weight}}return {min,max,actual,external,waiting,employee}}
export function annualPromotion(row:CalendarEvent,expiry:string,kind:'일반'|'1년 미만'|'추가 발생',ledgerId:string){const start=kind==='일반'?addMonths(addDays(expiry,1),-6):kind==='1년 미만'?addMonths(addDays(expiry,1),-3):addMonths(addDays(expiry,1),-1);const employerDue=kind==='일반'?addDays(addMonths(addDays(expiry,1),-2),-1):kind==='1년 미만'?addDays(addMonths(addDays(expiry,1),-1),-1):addDays(expiry,-10);const steps=[stage('미사용일수 확인·서면 촉구',start,addDays(start,kind==='추가 발생'?4:9),'직원 통보'),stage('직원 수령일·사용시기 회신',start,addDays(start,kind==='추가 발생'?14:19),'수령'),stage('미회신자 사용자 시기 지정·통보',addDays(employerDue,-5),employerDue,'직원 통보'),stage('사용·잔여·예외 및 수당 검토',expiry,expiry)];if(steps[2].startDate>expiry)steps[2].startDate=addDays(expiry,-10);row.startDate=start;row.endDate=expiry;row.work!.stages=steps;row.work!.annual={ledgerId,kind,expiryDate:expiry,confirmed:false};row.work!.condition='개별 발생·소멸일과 적용 법령 확인. 수령일 저장 후 회신기한은 10일(추가 발생분의 최초 촉구 기간만 5일)로 계산. 촉진만으로 수당 면제 자동 판단하지 않음';row.work!.rule={...baseRule(row.work!.condition),kind:'법정 기한',basis:'근로기준법 제61조 · 개별 적용 검토',url:'https://www.korea.kr/news/policyNewsView.do?newsId=148935246',verification:'확인 필요'};return row}
export function updateReceipt(task:WorkTask,stageId:string,receipt:string){const s=task.stages.find(s=>s.id===stageId);if(!s)return;s.receiptDate=receipt;if(validDate(receipt)){s.endDate=addDays(receipt,10);s.manual=true}}
export function workforce(employees:EmployeeView[],leaves:LeaveCase[],date:string){const active=employees.filter(e=>e.hireDate<=date&&(!e.terminationDate||e.terminationDate>date)&&e.employmentType!=='DISPATCH'&&e.employmentType!=='DAILY');return {active:active.filter(e=>!leaves.some(l=>l.employmentId===e.employmentId&&l.startDate<=date&&(!l.endDate||l.endDate>=date))).length,leave:active.filter(e=>leaves.some(l=>l.employmentId===e.employmentId&&l.startDate<=date&&(!l.endDate||l.endDate>=date))).length,terminated:employees.filter(e=>e.terminationDate&&e.terminationDate<=date).length,dispatch:employees.filter(e=>e.employmentType==='DISPATCH'&&e.hireDate<=date&&(!e.terminationDate||e.terminationDate>date)).length}}
