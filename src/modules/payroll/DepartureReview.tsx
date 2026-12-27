import {useEffect,useState} from 'react'
import type {PayrollService} from './payrollService'
import {codes,profileAt,recommend} from './departure'
import {Button} from '../../components/ui/button'

export function DepartureReview({service,id,end,approved}:{service:PayrollService,id:string,end:string,approved?:(reason:string,code:string)=>void}){
  const [source,set]=useState<{fileId:string,reason:string,previous?:string,previousReason?:string,linked:boolean}>()
  const [reason,edit]=useState(''),[code,pick]=useState(''),[busy,wait]=useState(false),[error,fail]=useState('')
  useEffect(()=>{
    let active=true
    Promise.all([service.resignationFiles(),service.socialInsuranceProfiles()]).then(([files,profiles])=>{
      if(!active)return
      const f=files.find(x=>x.employmentId===id&&x.terminationDate===end)
      if(!f)return
      const p=profileAt(profiles,id,end)
      const linked=p?.departureFileId===f.file.id
      const text=(linked?p?.departureReason:f.reason)||''
      set({fileId:f.file.id,reason:f.reason||'',previous:p?.departureReasonCode,previousReason:p?.departureReason,linked})
      edit(text);pick(linked?p?.departureReasonCode||'':recommend(text))
    }).catch(e=>{if(active)fail(e.message)})
    return ()=>{active=false}
  },[service,id,end])
  if(!source)return error?<p role="alert">{error}</p>:null
  const suggestion=recommend(reason)
  const done=source.linked&&reason===source.previousReason&&code===source.previous
  async function approve(){
    if(!source||!code||!reason.trim()||busy)return
    wait(true);fail('')
    try{
      await service.approveDeparture({employmentId:id,terminationDate:end,fileId:source.fileId,reason,code,previous:source.previous,previousReason:source.previousReason})
      set({...source,previous:code,previousReason:reason.trim(),linked:true})
      edit(reason.trim());approved?.(reason.trim(),code)
    }catch(e){fail((e as Error).message)}finally{wait(false)}
  }
  return <section className="departureReview">
    <strong>사직서 원문 · {source.reason||'첨부파일 확인 후 사유 입력'}</strong>
    {!done&&(source.previous||source.previousReason)&&<p>직원관리 기존 값　{source.previous} {source.previousReason}</p>}
    <div>
      <label>신고할 이직사유<input disabled={busy} value={reason} onChange={e=>{edit(e.target.value);pick(recommend(e.target.value))}}/></label>
      <label>사유코드 검토<select disabled={busy} value={code} onChange={e=>pick(e.target.value)}>
        <option value="">직접 선택</option>{Object.entries(codes).map(([k,v])=><option value={k} key={k}>{k} · {v}</option>)}</select></label>
      <Button disabled={busy||!reason.trim()||!code||done} onClick={()=>void approve()}>{done?'직원관리 승인 완료':'검토 후 직원관리 승인'}</Button>
    </div>
    <small>{suggestion?'문구 기준 추천 '+suggestion+' · '+codes[suggestion]:'추천 보류 · 실제 퇴직 경위를 확인하세요.'}　{done?'두 신고서에서 불러올 수 있습니다.':'승인 전에는 추천 코드를 전송하지 않습니다.'}</small>
    {error&&<p role="alert">{error}</p>}
  </section>
}
