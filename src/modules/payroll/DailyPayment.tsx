import {useState} from 'react'
import {Button} from '../../components/ui/button'
import {Modal} from '../../components/ui/modal'
import type {DailyWorker,DailyWorkRecord} from '../../domain/types'
import {dailyPayment} from './dailyWorkerRules'

export function DailyPayment({worker,rows,save,close}:{worker:DailyWorker;rows:DailyWorkRecord[];save:(selected:DailyWorkRecord[],date:string)=>Promise<void>;close:()=>void}){
  const [date,setDate]=useState(''),[ids,choose]=useState(rows.map(r=>r.id))
  const [busy,setBusy]=useState(false),[error,fail]=useState('')
  const selected=rows.filter(r=>ids.includes(r.id))
  let preview:DailyWorkRecord[]=[],warning=''
  try{if(date&&selected.length)preview=dailyPayment(selected,date)}catch(e){warning=(e as Error).message}
  const amount=(key:'grossPay'|'incomeTax'|'localIncomeTax'|'employmentInsurance'|'netPay')=>preview.reduce((n,r)=>n+r[key],0).toLocaleString('ko-KR')
  async function submit(){
    setBusy(true)
    try{await save(selected,date);close()}catch(e){fail((e as Error).message)}finally{setBusy(false)}
  }
  return <Modal className="modalBackdrop" onClose={()=>{if(!busy)close()}}>
    <div className="modal" role="dialog" aria-label="지급일 등록">
      <h3>{worker.workerNameSnapshot} · {worker.workerNumber} 지급일 등록</h3>
      <div className="dailySlipFields"><label>지급일<input type="date" value={date} onChange={e=>setDate(e.target.value)}/></label>
        <Button variant="outline" onClick={()=>choose(ids.length===rows.length?[]:rows.map(r=>r.id))}>{ids.length===rows.length?'전체 해제':'전체 선택'}</Button></div>
      <p>조회 기간 내 미등록 근무 중 한 번에 지급할 날짜를 모두 선택하세요.</p>
      <div style={{maxHeight:'30vh',overflowY:'auto'}}>{rows.map(r=><label key={r.id} style={{display:'flex',gap:12,alignItems:'center',padding:'8px 0'}}>
        <input type="checkbox" checked={ids.includes(r.id)} onChange={e=>choose(e.target.checked?[...ids,r.id]:ids.filter(id=>id!==r.id))}/>
        {r.workDate} · {r.hours}시간 · {r.grossPay.toLocaleString()}원
      </label>)}</div>
      {!!preview.length&&<div><p>{preview.length}일분 · 총지급 {amount('grossPay')}원</p>
      <p>소득세 {amount('incomeTax')}원 · 지방소득세 {amount('localIncomeTax')}원 · 고용보험 {amount('employmentInsurance')}원</p>
      <strong>실지급액 {amount('netPay')}원</strong></div>}
      <p>등록 후 해당 지급일에 근무를 추가하거나 지급 내역을 수정할 수 없습니다.</p>
      {(warning||error)&&<p role="alert">{warning||error}</p>}
      <div className="modalActions"><Button variant="outline" disabled={busy} onClick={close}>취소</Button>
      <Button disabled={busy||!preview.length} onClick={()=>void submit()}>지급일 저장</Button></div>
    </div>
  </Modal>
}
