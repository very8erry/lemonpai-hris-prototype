import type {AttendanceDailyRecord,EmployeeView} from '../domain/types'
import {demoFile} from '../domain/attachments'
export const holidays2026:Record<string,string>={'2026-01-01':'신정','2026-02-16':'설날 연휴','2026-02-17':'설날','2026-02-18':'설날 연휴','2026-03-01':'삼일절','2026-03-02':'삼일절 대체공휴일','2026-05-01':'노동절','2026-05-05':'어린이날','2026-05-24':'부처님오신날','2026-05-25':'부처님오신날 대체공휴일','2026-06-03':'전국동시지방선거','2026-06-06':'현충일','2026-07-17':'제헌절','2026-08-15':'광복절','2026-08-17':'광복절 대체공휴일','2026-09-24':'추석 연휴','2026-09-25':'추석','2026-09-26':'추석 연휴','2026-10-03':'개천절','2026-10-05':'개천절 대체공휴일','2026-10-09':'한글날','2026-12-25':'성탄절'}
export function demoDay(e:EmployeeView,date:string,caseIds:Record<string,string>):AttendanceDailyRecord{
 const weekend=[0,6].includes(new Date(date+'T00:00:00Z').getUTCDay()),holiday=holidays2026[date]
 const r:AttendanceDailyRecord={id:`ATTD-DEMO-${e.employmentId}-${date}`,employmentId:e.employmentId,workDate:date,startTime:'09:00',endTime:'18:00',endNextDay:false,breakStart:'12:00',breakMinutes:60,holiday:false,absence:false,activity:holiday||weekend?'OFF':'WORK',offKind:holiday?'STATUTORY':weekend?'WEEKEND':undefined,payTreatment:'PAID',note:holiday??(weekend?'정기 주말 휴무':''),workedHours:holiday||weekend?0:8,overtimeHours:0,nightHours:0,holidayHours:0,holidayOvertimeHours:0,updatedAt:'2026-10-01T00:00:00Z',updatedBy:'DEMO',editReason:'IT 기업 실습 근태'}
 if(e.employmentId===caseIds.maternity&&date>='2026-07-19'&&date<='2026-10-16'){r.activity='MATERNITY';r.workedHours=0;r.payTreatment=date<='2026-09-16'?'PAID':'BENEFIT';r.note='9월 1일 출산 · 출산전후휴가 90일 · 산후 45일 이상';r.paidCreditHours=holiday||weekend?0:8}
 if(e.employmentId===caseIds.parental&&date>='2026-07-01'&&date<='2026-09-30'){r.activity='PARENTAL';r.workedHours=0;r.payTreatment='BENEFIT';r.paidCreditHours=holiday||weekend?0:8;r.note='육아휴직 3개월 · 회사 고정수당 지급 · 고용보험 급여 별도'}
 if(r.activity==='OFF'||r.activity==='MATERNITY'||r.activity==='PARENTAL')return r
 if(e.employmentId===caseIds.maternity){if(date>='2026-01-01'&&date<='2026-02-16'||date>='2026-07-07'&&date<='2026-07-18'){r.workedHours=6;r.endTime='16:00';r.paidCreditHours=2;r.note='임신 12주 이내 또는 32주 이후 · 임금 감소 없는 2시간 단축'}if(['2026-03-10','2026-04-07','2026-05-05','2026-06-02','2026-06-30','2026-07-14'].includes(date)){const reduced=r.paidCreditHours===2;r.activity='PRENATAL';r.workedHours=reduced?2:4;r.endTime=reduced?'11:00':'14:00';r.breakMinutes=reduced?0:60;r.paidCreditHours=reduced?6:4;r.note=(reduced?'임금 감소 없는 2시간 단축 · ':'')+'유급 태아검진 4시간'}}
 if(e.employmentId===caseIds.maternity&&date>='2026-10-17'&&date<='2026-12-31'){r.workedHours=6;r.endTime='16:00';r.paidCreditHours=0;r.note='육아기 근로시간 단축 · 1일 6시간 / 주 30시간 · 단축계약 적용';}
 if(date==='2026-10-02'&&e.employmentId===caseIds.sick){r.activity='SICK';r.workedHours=0;r.paidCreditHours=8;r.note='코로나 · 회사 규정에 따른 유급병가';r.attachments=[demoFile('가상_코로나_진료확인서.txt','HR 실습용 가상 진료확인서\n2026-10-02 코로나 증상으로 유급병가 1일. 실제 의료서류가 아닙니다.')]}
 if(date==='2026-10-02'&&e.employmentId===caseIds.unpaid){r.activity='SICK';r.workedHours=0;r.payTreatment='UNPAID';r.note='감기 · 회사 유급병가 한도 소진 후 무급병가'}
 if(date==='2026-10-01'&&e.employmentId===caseIds.training){r.activity='TRAINING';r.workedHours=0;r.paidCreditHours=8;r.note='예비군훈련 · 유급 공가';r.attachments=[demoFile('가상_예비군훈련필증.txt','HR 실습용 가상 훈련필증\n2026-10-01 예비군훈련 09:00~18:00\n실제 제출·증빙용 서류가 아닙니다.')]}
 if(date==='2026-10-02'&&e.employmentId===caseIds.annual){r.activity='ANNUAL_LEAVE';r.workedHours=0;r.leaveHours=8;r.paidCreditHours=8;r.note='개인 연차 · 유급'}
 if(date==='2026-10-02'&&e.employmentId===caseIds.absent){r.activity='ABSENT';r.absence=true;r.workedHours=0;r.payTreatment='UNPAID';r.note='사전 승인 없는 결근'}
 if(date==='2026-10-01'&&e.employmentId===caseIds.personal){r.activity='OFF';r.offKind='PERSONAL';r.workedHours=0;r.paidCreditHours=8;r.note='회사 규정 유급 개인휴무'}
 if(date==='2026-10-02'&&e.employmentId===caseIds.family){r.activity='FAMILY_CARE';r.workedHours=0;r.payTreatment='UNPAID';r.note='부모 병원 동행 · 가족돌봄휴가'}
 if(e.employmentId===caseIds.spouse&&date>='2026-09-01'&&date<='2026-09-30'&&!holiday&&!weekend){r.activity='SPOUSE_BIRTH';r.workedHours=0;r.paidCreditHours=8;r.note='9월 1일 배우자 출산 · 근무일 기준 유급휴가 20일'}
 if(e.employmentId===caseIds.fertility&&['2026-09-07','2026-09-08','2026-09-09','2026-09-10','2026-09-11','2026-09-14'].includes(date)){r.activity='FERTILITY';r.workedHours=0;r.payTreatment=date<='2026-09-08'?'PAID':'UNPAID';r.paidCreditHours=r.payTreatment==='PAID'?8:0;r.note='난임치료휴가 · 연 6일 중 최초 2일 유급'}
 if(date>='2026-12-01'&&date<='2026-12-18'&&e.employmentId!==caseIds.maternity&&r.activity==='WORK'){
  const seq=Number(e.employmentId.replace(/\D/g,''))||0,dayNum=Number(date.slice(8,10))
  if(seq>0){
   if((seq+dayNum*7)%43===0){r.activity='ANNUAL_LEAVE';r.workedHours=0;r.leaveHours=8;r.paidCreditHours=8;r.note='연말 잔여 연차 사용 · 유급'}
   else if((seq+dayNum*11)%137===0){r.activity='SICK';r.workedHours=0;r.payTreatment='PAID';r.paidCreditHours=8;r.note='겨울철 독감·진료 · 유급병가'}
   else if((seq+dayNum*13)%163===0){r.activity='OFF';r.offKind='PERSONAL';r.workedHours=0;r.paidCreditHours=8;r.note='회사 규정 리프레시 유급휴무'}
   else if((seq+dayNum*17)%179===0){r.activity='TRAINING';r.workedHours=0;r.paidCreditHours=8;r.note='직무·법정의무 오프라인 교육 · 유급 공가'}
  }
 }
 return r
}
export function scenarioIds(employees:EmployeeView[]){const eligible=[...employees].sort((a,b)=>a.employmentId.localeCompare(b.employmentId)).filter(e=>!e.terminationDate&&e.hireDate<'2026-01-01'),maternity=eligible.find(e=>e.gender==='F')??eligible[0],sick=eligible.find(e=>e.name==='강준서')??eligible.find(e=>e!==maternity)!;const picked=new Set([maternity.employmentId,sick.employmentId]),ids:Record<string,string>={maternity:maternity.employmentId,sick:sick.employmentId};for(const key of ['unpaid','training','annual','absent','personal','family','spouse','fertility','parental']){const e=eligible.find(e=>!picked.has(e.employmentId)&&(!['training','spouse'].includes(key)||e.gender==='M')&&(key!=='fertility'||e.gender==='F'))??eligible.find(e=>!picked.has(e.employmentId))!;ids[key]=e.employmentId;picked.add(e.employmentId)}return ids}
