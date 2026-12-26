import { LockKeyhole, LockKeyholeOpen } from 'lucide-react'
import {WorkbookActions} from '../../components/WorkbookActions'
import {settingsFields,settingsValues,importSettings,formulaExplanation} from './payrollSettingsFiles'
import {nonTaxDescriptions} from './nonTaxRules'
import {RetirementRules} from './RetirementRules'
import { Input } from '../../components/ui/input'
import { NativeSelect } from '../../components/ui/native-select'
import { Button } from '../../components/ui/button'
import { Modal } from '../../components/ui/modal'
import {effectiveInsuranceRules} from './payrollParameters'
import {ParameterReview} from './ParameterReview'
import {formulaVariables,standardFormula,validateItemCalculation,allowsCommonFixed,workMultipliers,workMultiplierDefaults,holidayExtraDefault} from './itemCalculation'
import {ScrollTable} from '../../components/ScrollTable'
import {DownloadActions} from '../../components/DownloadActions'
import { useEffect, useState,type ReactNode } from 'react'
import {exportTable} from '../attendance/attendanceFiles'
import type { PayrollItemMaster } from '../../domain/types'
export function PersonalDetail({title,values,onClose,onEdit,children,summary}:{title:string;values:Record<string,string|number>;onClose:()=>void;onEdit?:()=>void;children?:ReactNode;summary?:ReactNode}){const [error,setError]=useState('');return <Modal onClose={onClose} className="modalBackdrop"><div className="modal wideModal" role="dialog" aria-modal="true" aria-label={title}><div className="modalHead"><h3>{title}</h3><Button onClick={onClose}>×</Button></div>{summary}<dl className="detailGrid">{Object.entries(values).map(([key,v])=><div key={key}><dt>{key}</dt><dd>{typeof v==='number'?v.toLocaleString('ko-KR'):v||'—'}</dd></div>)}</dl>{children}{error&&<p className="formError">{error}</p>}<div className="modalActions"><DownloadActions name={title} headers={Object.keys(values)} rows={[Object.values(values)]} label="개인 내역 다운로드"/>{onEdit&&<Button onClick={onEdit}>개인 수기 수정</Button>}<Button onClick={onClose}>닫기</Button></div></div></Modal>}
import {Policies} from '../entitlements/OfficePanel'
export function AnnualPolicySettings({service}:{service:import('./payrollService').PayrollService}){
 const [policy,setPolicy]=useState<'FAVORABLE'|'HIRE'>('FAVORABLE'),[ready,setReady]=useState(false),[message,setMessage]=useState('');
 useEffect(()=>{void service.companyInfo().then(info=>{setPolicy(info.leavePolicy);setReady(true)}).catch(e=>setMessage(e.message))},[service]);
 return <><Policies service={service}/><form className="panel" onSubmit={e=>{e.preventDefault();void service.companyInfo().then(info=>service.saveCompanyInfo({...info,leavePolicy:policy})).then(()=>setMessage('저장했습니다.')).catch(e=>setMessage(e.message))}}><label>법정 연차 비교 표시<NativeSelect value={policy} disabled={!ready} onChange={e=>setPolicy(e.target.value as typeof policy)}><option value="FAVORABLE">두 기준 비교 · 근로자 유리 기준</option><option value="HIRE">입사일 기준 (법정 최소기준)</option></NativeSelect></label><Button disabled={!ready}>저장</Button><p role="status">{message}</p></form></>
}
export function PayrollSettingsPanel({items,onSave,onRestore,employees=[]}:{items:PayrollItemMaster[];employees?:import('../../domain/types').EmployeeView[];onSave:(items:PayrollItemMaster[])=>Promise<void>;onRestore:()=>Promise<void>}){
 const [section,setSection]=useState<'급여'|'4대보험'|'원천세'|'퇴직정산'>('급여'),[error,setError]=useState(''),[busy,setBusy]=useState(false)
 const [editing,setEditing]=useState<PayrollItemMaster|null>(null)
 // 저장 후에는 부모가 다시 읽어 온 updatedAt을 사용하고, 저장 전 행을 되살리지 않는다.
 const [draft,setDraft]=useState<PayrollItemMaster[]|null>(null)
 const locked=draft===null
 const rows=draft??items
 const [importing,setImporting]=useState(false)
 const pending=busy||importing
 const readOnly=locked||pending
 const dirty=rows.some((row,index)=>row!==items[index]&&
   (['active','taxable','ordinaryWage','minimumWage','pensionIncluded','healthIncluded','employmentIncluded'] as const)
     .some(key=>row[key]!==items[index]?.[key]))

 function lock(){
   setDraft(null)
   setEditing(null)
   setError('')
 }
 useEffect(lock,[items])

 function finishEditing(){
   if(pending||(!locked&&dirty&&!window.confirm('저장하지 않은 변경을 버리고 다시 잠글까요?')))return false
   lock()
   return true
 }
 function change(id:string,key:keyof PayrollItemMaster,value:boolean){
   if(readOnly)return
   setDraft(v=>v?.map(i=>i.id===id?{...i,[key]:value}:i)??null)
 }
 async function persist(next?:PayrollItemMaster[]){
   if(readOnly)throw new Error('산출기준 잠금을 해제한 후 다시 시도해 주세요.')
   setBusy(true)
   setError('')
   try{
     if(next)await onSave(next)
     else await onRestore()
     lock()
   }finally{setBusy(false)}
 }
 async function save(next:PayrollItemMaster[]){
   if(readOnly)return
   try{
     next.forEach(i=>{
       validateItemCalculation(i)
       if(i.calculationMode==='MANUAL'&&(!allowsCommonFixed(i)||!i.fixedEligibility?.employmentIds.length||!i.fixedEligibility.condition.trim()))
         throw new Error('공통 고정금액은 지급 대상과 지급 요건을 지정한 지급항목에만 적용합니다.')
     })
     await persist(next)
   }catch(e){setError((e as Error).message)}
 }
 const multipliers=workMultipliers(rows,'2026-11'),rates=effectiveInsuranceRules(rows,'2026-11');
 const visible=section==='퇴직정산'?[]:rows.filter(i=>section==='급여'?i.category==='EARNING'||i.code==='T107':section==='4대보험'?/연금|건강|요양|고용보험/.test(i.name):/소득세|지방|주민세/.test(i.name))
 return <>
   <ParameterReview items={items} locked={locked} disabled={readOnly||dirty} onSave={persist}/>
   <div className="moduleTabs">
     {(['급여','4대보험','원천세','퇴직정산'] as const).map(s=>
       <Button key={s} disabled={pending} className={s===section?'active':''}
         onClick={()=>{if(s!==section&&finishEditing())setSection(s)}}>{s}</Button>)}
   </div>
   <div className="payrollSettingsTools">
     <WorkbookActions name="급여설정" headers={settingsFields.map(([,l])=>l)} rows={rows.map(settingsValues)}
       label="급여설정 다운로드" uploadDisabled={locked||busy||dirty} onImportBusy={setImporting}
       onImport={async input=>persist(importSettings(input,rows))}>
       <div className="payrollLock">
         <span role="status">{locked?'편집 잠김':pending?'처리 중':dirty?'저장 전 변경 있음':'편집 가능'}</span>
         <Button type="button" disabled={pending} onClick={()=>locked?setDraft(items):finishEditing()}>
           {locked?<><LockKeyhole aria-hidden="true"/>잠금 해제</>:<><LockKeyholeOpen aria-hidden="true"/>다시 잠그기</>}
         </Button>
       </div>
     </WorkbookActions>
     <p>{locked?'산출기준과 요율을 변경하려면 잠금을 해제하세요.':dirty?'파일 업로드·요율 승인 전에 수정 내용을 저장하거나 다시 잠가 취소하세요.':'저장하거나 탭을 이동하면 다시 잠깁니다.'} 설정된 산출식은 새 계산에 적용됩니다. 확정된 결과에는 저장 당시 규칙을 유지합니다.</p>
   </div>
   {section==='퇴직정산'&&<RetirementRules calculator/>}{section!=='퇴직정산'&&<><ScrollTable><table><thead><tr><th>사용</th><th>코드</th><th>급여항목</th><th>적용 방식</th><th>산출식 / 공통 고정금액</th><th>적용 값 · 지급 요건</th><th>산출기준 수정</th><th>과세</th><th>통상임금</th><th>최저임금</th><th>연금 보수</th><th>건보 보수</th><th>고용 보수</th></tr></thead>
   <tbody>{visible.map(i=><tr key={i.id}><td><input aria-label={`${i.name} 사용`} type="checkbox" disabled={readOnly} checked={i.active} onChange={e=>change(i.id,'active',e.target.checked)}/></td><td>{i.code}</td><td>{i.name}</td><td>{i.calculationMode==='MANUAL'?'공통 고정금액':i.calculationMode==='FORMULA'?'사용자 지정 산출식':'기본 산출식'}</td><td className="formulaText">{i.calculationMode==='MANUAL'?`${(i.manualAmount??0).toLocaleString('ko-KR')}원`:i.calculationMode==='FORMULA'?i.formula:(i.code==='T101'?'국세청 간이세액표(과세급여·공제대상가족·자녀·지급일)':standardFormula(i.code))}</td><td>{formulaExplanation(i.code)}<br/>{nonTaxDescriptions[i.code]&&<small>{nonTaxDescriptions[i.code]}</small>}{i.code==='P120'&&<>연장가산율 = {multipliers.연장가산율}</>}{i.code==='P121'&&<>야간가산율 = {multipliers.야간가산율}</>}{i.code==='P122'&&<>휴일가산율 = {multipliers.휴일가산율} · 휴일초과가산율 = {multipliers.휴일초과가산율}</>}{i.code==='T103'&&<>연금요율 = {rates.nationalPensionEmployeeRate} · 기준소득 40만~637만원(1~6월), 41만~659만원(7~12월)</>}{i.code==='T104'&&<>건보전체요율 = {rates.healthInsuranceTotalRate}</>}{i.code==='T105'&&<>요양비율 = {rates.longTermCareHealthRatio.toFixed(6)}</>}{i.code==='T106'&&<>고용요율 = {rates.employmentInsuranceEmployeeRate}</>}{i.code==='T102'&&<>지방세율 = {rates.localIncomeTaxRate}</>}</td>
   <td><Button disabled={readOnly} onClick={()=>{setError('');setEditing({...i,formula:i.formula??standardFormula(i.code),manualAmount:i.manualAmount??0})}}>확인·수기 수정</Button></td>{(['taxable','ordinaryWage','minimumWage','pensionIncluded','healthIncluded','employmentIncluded'] as const).map(k=><td key={k}><input aria-label={`${i.name} ${{taxable:'과세',ordinaryWage:'통상임금',minimumWage:'최저임금',pensionIncluded:'연금 보수',healthIncluded:'건보 보수',employmentIncluded:'고용 보수'}[k]}`} type="checkbox" disabled={readOnly} checked={!!i[k]} onChange={e=>change(i.id,k,e.target.checked)}/></td>)}</tr>)}</tbody></table></ScrollTable>{error&&!editing&&<p role="alert" className="formError">{error}</p>}
   <div className="modalActions"><Button disabled={readOnly} className="primary" onClick={()=>void save(rows)}>수정 저장</Button><Button disabled={readOnly} onClick={()=>{if(!dirty||window.confirm('저장하지 않은 변경을 버리고 이전 양식으로 초기화할까요?'))void persist().catch(e=>setError(e.message))}}>이전양식으로 초기화</Button></div></>}
   {!locked&&editing&&<Modal onClose={()=>setEditing(null)} className="modalBackdrop"><form className="modal wideModal" role="dialog" aria-modal="true" aria-label="산출기준 수정" onSubmit={e=>{e.preventDefault();void save(rows.map(i=>i.id===editing.id?editing:i))}}><div className="modalHead"><h3>{editing.name} · 산출기준</h3><Button type="button" onClick={()=>setEditing(null)}>×</Button></div><label>적용 방식<NativeSelect value={editing.calculationMode??'DEFAULT'} onChange={e=>setEditing({...editing,calculationMode:e.target.value as PayrollItemMaster['calculationMode']})}><option value="DEFAULT">기본 산출식</option><option value="FORMULA">사용자 지정 산출식</option><option value="MANUAL" disabled={!allowsCommonFixed(editing)}>공통 고정금액</option></NativeSelect></label><p>{formulaExplanation(editing.code)}</p>{editing.code in workMultiplierDefaults&&<p>산출식의 {{P120:'연장가산율',P121:'야간가산율',P122:'휴일가산율'}[editing.code]}은 해당 귀속월 승인값을 우선 사용하고 승인 전에는 아래 저장값을 사용합니다. 미설정 기본값: {workMultiplierDefaults[editing.code as keyof typeof workMultiplierDefaults]}배{editing.code==='P122'?' · 휴일초과가산율 기본값: 0.5배':''}. 통상시급에 해당 시간과 이 배율을 곱합니다.</p>}<p>통상시급 = (적용기간의 월 기준 기본급 + 통상임금 포함 수당) ÷ 계약상 월 환산시간. 계약 변경월의 기본 수당 산출식은 일별 계약 단가별로 나누어 합산합니다.</p>{editing.code in workMultiplierDefaults&&<label>산출식 가산율 · 승인 전 기본값<Input disabled={!!editing.parameters?.length} type="number" step="0.01" min={workMultiplierDefaults[editing.code as keyof typeof workMultiplierDefaults]} value={editing.workMultiplier??workMultiplierDefaults[editing.code as keyof typeof workMultiplierDefaults]} onChange={e=>setEditing({...editing,workMultiplier:e.target.value===''?undefined:Number(e.target.value)})}/></label>}{editing.code==='P122'&&<label>휴일 8시간 초과분 추가배율<Input disabled={!!editing.parameters?.length} type="number" step="0.01" min={holidayExtraDefault} value={editing.holidayExtraMultiplier??holidayExtraDefault} onChange={e=>setEditing({...editing,holidayExtraMultiplier:e.target.value===''?undefined:Number(e.target.value)})}/></label>}<label>기본 산출식<Input readOnly value={standardFormula(editing.code)}/></label><label>적용 산출식<Input disabled={editing.calculationMode!=='FORMULA'} value={editing.formula??''} onChange={e=>setEditing({...editing,formula:e.target.value})}/></label><label>공통 고정금액 (원)<Input disabled={editing.calculationMode!=='MANUAL'} type="number" min="0" step="1" value={editing.manualAmount??0} onChange={e=>setEditing({...editing,manualAmount:Number(e.target.value)})}/></label><label>적용 시작일<Input type="date" value={editing.effectiveFrom??''} onChange={e=>setEditing({...editing,effectiveFrom:e.target.value})}/></label>{editing.calculationMode==='MANUAL'&&<section><h4>공통 고정금액 지급 대상·요건</h4><label>지급 요건<Input required value={editing.fixedEligibility?.condition??''} onChange={e=>setEditing({...editing,fixedEligibility:{employmentIds:editing.fixedEligibility?.employmentIds??[],condition:e.target.value}})}/></label><div className="candidateList">{employees.map(e=><label key={e.employmentId}><input type="checkbox" checked={editing.fixedEligibility?.employmentIds.includes(e.employmentId)??false} onChange={ev=>{const ids=new Set(editing.fixedEligibility?.employmentIds??[]);ev.target.checked?ids.add(e.employmentId):ids.delete(e.employmentId);setEditing({...editing,fixedEligibility:{condition:editing.fixedEligibility?.condition??'',employmentIds:[...ids]}})}}/>{e.name} · {e.employeeNumber}</label>)}</div><p>직원별로 저장한 항목금액은 공통 고정금액보다 우선합니다. 두 금액은 합산하지 않습니다.</p></section>}<details><summary>산출식 변수·함수</summary><div className="candidateList">{formulaVariables.map(v=><Button type="button" key={v} onClick={()=>setEditing({...editing,calculationMode:'FORMULA',formula:(editing.formula??'')+v})}>{v}</Button>)}</div><p>근로시간: 근태 월 합계 → 급여 입력 스냅샷 · 가산율/요율: 위 기준표의 해당 귀속월 승인값(승인 전 기존 설정값) · 통상시급: 통상임금 포함항목 / 직원 계약 환산시간 · 항목금액: 직원별 급여 입력</p><p>+ − ×(*) ÷(/) · min · max · round · floor · ceil · floor10</p></details>{error&&<p role="alert" className="formError">{error}</p>}
   <div className="modalActions"><Button type="button" onClick={()=>setEditing(null)}>취소</Button><Button className="primary" disabled={readOnly}>저장·적용</Button></div></form></Modal>}</>
}
export function CalculationOptions({items,overrides,onClose,onApply}:{items:PayrollItemMaster[];overrides?:Record<string,boolean>;onClose:()=>void;onApply:(settings:Record<string,boolean>)=>Promise<void>}){
  const defaults=()=>Object.fromEntries(items.map(i=>[i.code,i.active]));const [state,setState]=useState<Record<string,boolean>>(overrides??defaults());const [error,setError]=useState('');const [busy,setBusy]=useState(false)
  return <Modal onClose={onClose} className="modalBackdrop"><div className="modal wideModal"><div className="modalHead"><h3>급여계산 · 일시 적용</h3><Button onClick={onClose}>×</Button></div><p>이번 급여월에만 적용하며 매월 사용하는 급여 설정은 보존합니다. 검증도 이번 월의 적용항목으로 재계산합니다.</p><div className="candidateList">{items.map(i=><label key={i.id}><input type="checkbox" checked={state[i.code]??i.active} onChange={e=>setState({...state,[i.code]:e.target.checked})}/>{i.name} · {i.category==='EARNING'?'지급':'공제'}</label>)}</div>{error&&<p role="alert">{error}</p>}<div className="modalActions"><Button onClick={()=>setState(defaults())}>초기화</Button><Button disabled={busy} className="primary" onClick={()=>{setBusy(true);void onApply(state).catch(e=>setError(e.message)).finally(()=>setBusy(false))}}>일시 적용 후 계산</Button></div></div></Modal>
}
