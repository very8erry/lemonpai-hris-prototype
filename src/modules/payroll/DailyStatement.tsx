import {useState} from 'react'
import {Button} from '../../components/ui/button'
import {Modal} from '../../components/ui/modal'
import type {DailyWorker,DailyWorkRecord} from '../../domain/types'
import {downloadFile} from './workReport'

const allowanceFields=[
  ['overtimeAllowance','연장근로수당'],['nightAllowance','야간근로수당'],
  ['holidayAllowance','휴일근로수당'],['otherAllowance','기타수당'],
] as const
const won=(n:number)=>n.toLocaleString('ko-KR')
const esc=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
type Basis=Record<string,{hours?:string;method?:string}>

export function dailyStatement(w:DailyWorker,r:DailyWorkRecord,company:string,date:string,basis:Basis){
  const extras=allowanceFields.filter(([key])=>r[key])
  const base=r.grossPay-extras.reduce((a,[key])=>a+(r[key]??0),0)
  const deductions=r.incomeTax+r.localIncomeTax+r.employmentInsurance
  const rate=r.dailyRateSnapshot??w.dailyRate
  const warnings:string[]=[]
  if(!company||!w.workerNumber||!w.workerNameSnapshot||w.id!==r.dailyWorkerId)warnings.push('사업장과 일용직 식별정보를 확인하세요.')
  if(!date||!/^\d{4}-\d{2}-\d{2}$/.test(date))warnings.push('실제 지급일을 입력하세요.')
  if(![rate,r.hours,r.grossPay,r.netPay,r.incomeTax,r.localIncomeTax,r.employmentInsurance,...extras.map(([k])=>r[k]!)].every(n=>Number.isFinite(n)&&n>=0)||
    r.hours>24||Math.round(rate*(r.hours/8))!==base)warnings.push('근무시간과 일급 산출액을 확인하세요.')
  if(r.netPay!==r.grossPay-deductions||(r.totalDeductions!=null&&r.totalDeductions!==deductions))warnings.push('저장된 공제 합계와 실지급액이 일치하지 않습니다.')
  if(r.insuranceErrors?.length)warnings.push('고용보험 자격을 확인하세요.')
  const line=(name:string,n:number,method='')=>'<tr><th>'+name+'</th><td>'+esc(method)+'</td><td>'+won(n)+'</td></tr>'
  const additions=extras.map(([key,label])=>{
    const b=basis[key],hours=Number(b?.hours)
    if(!b?.method?.trim()||(key!=='otherAllowance'&&!(hours>0&&hours<=r.hours)))warnings.push(label+' 산출 근거를 입력하세요.')
    return line(label,r[key]!, (key!=='otherAllowance'&&hours?hours+'시간 · ':'')+(b?.method??''))
  }).join('')
  const html=`<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>일용직 급여명세서</title><style>
  *{box-sizing:border-box}body{font:14px/1.55 system-ui,sans-serif;color:#182331;margin:0 auto;background:white;padding:4%;max-width:800px;overflow-wrap:anywhere}
  h1{font-size:24px;letter-spacing:-1px;margin:0 0 6px}h2{font-size:16px;margin:24px 0 6px}
  table{border-collapse:collapse;width:100%;table-layout:fixed;border-top:2px solid #293743}td,th{padding:9px 6px;text-align:left;border-bottom:1px solid #d9dfe4}
  th{width:26%;background:#f4f6f8}td:last-child{text-align:right;width:25%;font-variant-numeric:tabular-nums}
  p{margin:8px 0}footer{margin-top:18px;padding:14px;border-block:2px solid #233240;text-align:right;font-size:19px;font-weight:bold}
  @media(max-width:490px){body{font-size:12px}td,th{padding:6px 3px}}@page{size:A4;margin:12mm}</style>
  <h1>일용직 급여명세서</h1>${esc(company)} · 금액 단위 원
  <p><b>${esc(w.workerNameSnapshot)}</b> · ${esc(w.workerNumber)}</p>
  <p>근무일 ${esc(r.workDate)} · 실근로 ${r.hours}시간 · 지급일 ${esc(date||'—')}</p>
  <h2>지급 내역</h2><table>${line('기본급',base,'일급 '+won(rate)+'원 × '+r.hours+'시간 ÷ 8시간')}${additions}${line('총지급액',r.grossPay)}</table>
  <h2>공제 내역</h2><table>${line('소득세',r.incomeTax)}${line('지방소득세',r.localIncomeTax)}${line('고용보험',r.employmentInsurance,r.employmentInsurance&&r.insuranceRate&&r.insuranceRemuneration?won(r.insuranceRemuneration)+'원 × '+Number((100*r.insuranceRate).toFixed(5))+'%':'')}${line('총공제액',deductions)}</table>
  <footer>실지급액　${won(r.netPay)}원</footer></html>`
  return {html,warnings,extras}
}

function Form({worker,row,company}:{worker:DailyWorker;row:DailyWorkRecord;company:string}){
  const [date,setDate]=useState(row.payDate??''),[basis,setBasis]=useState<Basis>({})
  const {html,warnings,extras}=dailyStatement(worker,row,company,date,basis)
  const set=(k:string,field:string,value:string)=>setBasis({...basis,[k]:{...basis[k],[field]:value}})
  return <>
    <div className="dailySlipFields">
      <label>지급일<input type="date" value={date} onChange={e=>setDate(e.target.value)}/></label>
      {extras.map(([key,label])=><div key={key} className="dailySlipFields">
        {key!=='otherAllowance'&&<label>{label} 시간<input type="number" min="0" max={row.hours} step="any" onChange={e=>set(key,'hours',e.target.value)}/></label>}
        <label>{label} 계산 방법<input placeholder="단가·가산율 등" maxLength={100} onChange={e=>set(key,'method',e.target.value)}/></label>
      </div>)}
      <Button disabled={!!warnings.length} onClick={()=>downloadFile(html,'일용직_급여명세서_'+worker.workerNumber+'_'+row.workDate+'.html','text/html;charset=utf-8')}>명세서 다운로드</Button>
    </div>
    <small>지급일과 추가 산출 근거는 이번 출력에만 적용됩니다. 다운로드한 파일에서 인쇄할 수 있습니다.</small>
    {warnings.length>0&&<p role="status">{warnings.join(' ')}</p>}
    <iframe title="일용직 급여명세서 미리보기" sandbox="" srcDoc={html} style={{width:'100%',height:'58vh',border:'1px solid #ddd'}}/>
  </>
}

export function DailyStatement({worker,rows,company,close}:{worker:DailyWorker;rows:DailyWorkRecord[];company:string;close:()=>void}){
  const list=rows.filter(r=>r.dailyWorkerId===worker.id).sort((a,b)=>b.workDate.localeCompare(a.workDate))
  const [id,select]=useState(list[0]?.id)
  const row=list.find(r=>r.id===id)
  return <Modal className="modalBackdrop" onClose={close}>
    <div className="modal wideModal" role="dialog" aria-label="일용직 급여명세서">
      <div className="modalHead"><h3>일용직 급여명세서</h3><Button variant="outline" onClick={close}>닫기</Button></div>
      <div className="dailySlipFields"><label>근무일 선택<select value={id} onChange={e=>select(e.target.value)}>
        {list.map(r=><option key={r.id} value={r.id}>{r.workDate} · {won(r.netPay)}원</option>)}
      </select></label></div>
      {row&&<Form key={row.id} row={row} company={company} worker={worker}/>}
    </div>
  </Modal>
}
