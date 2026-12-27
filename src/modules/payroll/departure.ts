import type {EmployeeView,SocialInsuranceProfile} from '../../domain/types'
import type {Resignation} from './resignation'
import type {PayrollService} from './payrollService'

export const codes:Record<string,string>={
  11:'개인사정 자진퇴사',12:'근로조건 변동·임금체불 등 자진퇴사',
  22:'폐업·도산·공사 중단',23:'경영상 인원감축',26:'근로자 귀책 징계해고·권고사직',
  31:'정년',32:'계약기간 만료·공사 종료',41:'고용보험 비적용',42:'이중고용'
}
export function recommend(reason:string){
  const text=reason.replace(/\s/g,'')
  if(/아님|아니|없음|미확정|불명|취소|철회/.test(text))return ''
  const rules:Record<string,RegExp>={
    11:/개인사정|개인적인사정|일신상|자발적이직/,12:/사업장이전|근로조건변동|임금체불/,
    22:/폐업|도산|공사중단/,23:/인원감축|경영상.*(해고|권고사직)|구조조정/,
    26:/징계해고|귀책.*권고사직/,31:/정년/,32:/계약(기간)?만료|공사종료/,41:/고용보험비적용/,42:/이중고용/
  }
  const found=Object.keys(rules).filter(k=>rules[k].test(text))
  return found.length===1?found[0]:''
}
export type Approval={employmentId:string,terminationDate:string,fileId:string,reason:string,code:string,previous?:string,previousReason?:string}
export function profileAt(profiles:SocialInsuranceProfile[],id:string,end:string){
  const matches=profiles.filter(p=>p.employmentId===id&&p.effectiveStartDate<=end&&(!p.effectiveEndDate||p.effectiveEndDate>=end))
  return matches.length===1?matches[0]:undefined
}
export async function currentDepartures(service:PayrollService,employees:EmployeeView[]){
  const [profiles,files]=await Promise.all([service.socialInsuranceProfiles(),service.resignationFiles()])
  return employees.map(e=>{
    if(!e.terminationDate)return e
    const p=profileAt(profiles,e.employmentId,e.terminationDate)
    const record=files.find(x=>x.employmentId===e.employmentId&&x.terminationDate===e.terminationDate)
    return {...e,...departureFields(record,p)}
  })
}
export function departureFields(record?:Resignation,p?:SocialInsuranceProfile){
  const linked=record?.file.id===p?.departureFileId&&!!p?.departureFileId
  return {departureReason:linked?p?.departureReason:record?.reason||(!p?.departureFileId?p?.departureReason:''),
    departureReasonCode:linked||!record&&!p?.departureFileId?p?.departureReasonCode:''}
}
