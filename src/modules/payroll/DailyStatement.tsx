import {useState} from 'react'
import {Button} from '../../components/ui/button'
import {Modal} from '../../components/ui/modal'
import type {DailyWorker,DailyWorkRecord,Organization} from '../../domain/types'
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
  const head=`<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>일용직 급여명세서</title><style>
  *{box-sizing:border-box}body{font:14px/1.55 system-ui,sans-serif;color:#182331;margin:0 auto;background:white;padding:4%;max-width:800px;overflow-wrap:anywhere}
  h1{font-size:24px;letter-spacing:-1px;margin:0 0 6px}h2{font-size:16px;margin:24px 0 6px}
  table{border-collapse:collapse;width:100%;table-layout:fixed;border-top:2px solid #293743}td,th{padding:9px 6px;text-align:left;border-bottom:1px solid #d9dfe4}
  th{width:26%;background:#f4f6f8}td:last-child{text-align:right;width:25%;font-variant-numeric:tabular-nums}
  p{margin:8px 0}footer{margin-top:18px;padding:14px;border-block:2px solid #233240;text-align:right;font-size:19px;font-weight:bold}
  section{margin:16px 0;break-inside:avoid}section td,section th{padding:5px 6px}
  section p:last-child{display:flex;flex-wrap:wrap;justify-content:space-between;background:#f4f6f8;padding:7px;gap:6px;margin:0}
  @media print{body{padding:0;font-size:11px}td,th{padding:4px}section{margin:12px 0}h2{break-after:avoid;margin-top:14px}}
  @media(max-width:490px){body{font-size:12px}td,th{padding:6px 3px}}@page{size:A4;margin:12mm}</style>
  <h1>일용직 급여명세서</h1>${esc(company)} · 금액 단위 원
  <p><b>${esc(w.workerNameSnapshot)}</b> · ${esc(w.workerNumber)}</p>
  `
  const html=head+`<p>근무일 ${esc(r.workDate)} · 실근로 ${r.hours}시간 · 지급일 ${esc(date||'—')}</p>
  <h2>지급 내역</h2><table>${line('기본급',base,'일급 '+won(rate)+'원 × '+r.hours+'시간 ÷ 8시간')}${additions}${line('총지급액',r.grossPay)}</table>
  <h2>공제 내역</h2><table>${line('소득세',r.incomeTax)}${line('지방소득세',r.localIncomeTax)}${line('고용보험',r.employmentInsurance,r.employmentInsurance&&r.insuranceRate&&r.insuranceRemuneration?won(r.insuranceRemuneration)+'원 × '+Number((100*r.insuranceRate).toFixed(5))+'%':'')}${line('총공제액',deductions)}</table>
  <footer>실지급액　${won(r.netPay)}원</footer></html>`
  return {head,html,warnings,extras,pay:line('기본급',base,'일급 '+won(rate)+'원 × '+r.hours+'시간 ÷ 8시간')+additions,
    insurance:line('고용보험',r.employmentInsurance,r.employmentInsurance&&r.insuranceRate&&r.insuranceRemuneration?won(r.insuranceRemuneration)+'원 × '+Number((100*r.insuranceRate).toFixed(5))+'%':'')}
}

export function paymentStatement(w:DailyWorker,rows:DailyWorkRecord[],company:string,basis:Record<string,Basis>={}){
  const date=rows[0]?.payDate
  if(!date||rows.some(r=>r.payDate!==date||r.dailyWorkerId!==w.id))throw Error('직원과 지급일이 일치하지 않습니다.')
  const parts=rows.map(r=>dailyStatement(w,r,company,date,basis[r.id]??{}))
  const sum=(fn:(r:DailyWorkRecord)=>number)=>rows.reduce((s,r)=>s+fn(r),0)
  const gross=sum(r=>r.grossPay),net=sum(r=>r.netPay)
  const line=(name:string,n:number)=>'<tr><th>'+name+'</th><td></td><td>'+won(n)+'</td></tr>'
  const head=parts[0].head
  const html=rows.length===1?parts[0].html:head+
    '<p>지급일 '+esc(date)+' · '+rows.length+'일 근무 · 실근로 '+Number(sum(r=>r.hours).toFixed(3))+'시간</p>'+
    '<h2>지급·공제 합계</h2><table>'+line('총지급액',gross)+line('소득세',sum(r=>r.incomeTax))+
    line('지방소득세',sum(r=>r.localIncomeTax))+line('고용보험',sum(r=>r.employmentInsurance))+
    line('총공제액',gross-net)+'</table><footer>실지급액　'+won(net)+'원</footer>'+
    '<h2>근무일별 내역</h2>'+rows.map((r,i)=>
      '<section style="break-inside:avoid"><p><b>'+esc(r.workDate)+'</b> · 실근로 '+r.hours+'시간</p><table>'+
      parts[i].pay+parts[i].insurance+'</table><p><span>소득세 '+won(r.incomeTax)+'</span><span>지방소득세 '+won(r.localIncomeTax)+
      '</span><span>공제 합계 '+won(r.grossPay-r.netPay)+'</span><b>실지급액 '+won(r.netPay)+'</b></p></section>').join('')+'</html>'
  return {html,parts,warnings:parts.flatMap((part,i)=>part.warnings.map(v=>rows[i].workDate+' '+v))}
}

function Form({worker,rows,company}:{worker:DailyWorker;rows:DailyWorkRecord[];company:string}){
  const [basis,setBasis]=useState<Record<string,Basis>>({})
  const {html,warnings,parts}=paymentStatement(worker,rows,company,basis)
  const set=(id:string,k:string,field:string,value:string)=>setBasis({...basis,[id]:{...basis[id],[k]:{...basis[id]?.[k],[field]:value}}})
  return <>
    <div className="dailySlipFields">
      {rows.map((row,i)=>parts[i].extras.map(([key,label])=><div key={row.id+key} className="dailySlipFields">
        <strong>{row.workDate}</strong>
        {key!=='otherAllowance'&&<label>{label} 시간<input type="number" min="0" max={row.hours} step="any" onChange={e=>set(row.id,key,'hours',e.target.value)}/></label>}
        <label>{label} 계산 방법<input placeholder="단가·가산율 등" maxLength={100} onChange={e=>set(row.id,key,'method',e.target.value)}/></label>
      </div>))}
      <Button disabled={!!warnings.length} onClick={()=>downloadFile(html,'일용직_급여명세서_'+worker.workerNumber+'_'+rows[0].payDate+'.html','text/html;charset=utf-8')}>명세서 다운로드</Button>
    </div>
    {warnings.length>0&&<p role="status">{warnings.join(' ')}</p>}
    <iframe title="일용직 급여명세서 미리보기" sandbox="" srcDoc={html} style={{width:'100%',height:'58vh',border:'1px solid #ddd'}}/>
  </>
}

type StatementProps={
  workers:DailyWorker[]
  organizations:Organization[]
  rows:DailyWorkRecord[]
  record?:DailyWorkRecord
  company:string
  close:()=>void
}

export function DailyStatement({workers,organizations,rows,record,company,close}:StatementProps){
  const [name,setName]=useState('')
  const [org,setOrg]=useState('')
  const [job,setJob]=useState('')
  const [selected,select]=useState<string|null>(record?.dailyWorkerId??null)
  const [date,setDate]=useState(record?.payDate??'')
  const paid=new Set(rows.filter(r=>r.payDate).map(r=>r.dailyWorkerId))
  const available=workers.filter(w=>paid.has(w.id))
  const teams=new Map(organizations.map(o=>[o.id,o.name]))
  const inOrg=available.filter(w=>!org||w.organizationId===org)
  const jobs=[...new Set(inOrg.map(w=>w.job).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ko'))
  const query=name.trim().toLowerCase()
  const matches=inOrg.filter(w=>(!job||w.job===job)&&
    [w.workerNameSnapshot,w.workerNumber].some(s=>s.toLowerCase().includes(query)))
    .sort((a,b)=>a.workerNameSnapshot.localeCompare(b.workerNameSnapshot,'ko')||a.workerNumber.localeCompare(b.workerNumber))
  const worker=matches.find(w=>w.id===selected)
  const personal=worker?rows.filter(r=>r.dailyWorkerId===worker.id&&r.payDate):[]
  const dates=[...new Set(personal.flatMap(r=>r.payDate?[r.payDate]:[]))].sort().reverse()
  const current=dates.includes(date)?date:dates[0]
  const batch=personal.filter(r=>r.payDate===current).sort((a,b)=>a.workDate.localeCompare(b.workDate))
  function choose(id:string|null){select(id);setDate('')}
  return <Modal className="modalBackdrop" onClose={close}>
    <div className="modal wideModal" role="dialog" aria-label="일용직 급여명세서">
      <div className="modalHead"><h3>일용직 급여명세서</h3><Button variant="outline" onClick={close}>닫기</Button></div>
      <form className="dailySlipFields slipSearch" onSubmit={e=>{
        e.preventDefault()
        choose(matches.length===1?matches[0].id:'')
      }}>
        <label>성명<input type="search" placeholder="성명 또는 일용직 번호" value={name}
          onChange={e=>{setName(e.target.value);choose(null)}}/></label>
        <label>조직<select value={org} onChange={e=>{setOrg(e.target.value);setJob('');choose(null)}}>
          <option value="">전체 조직</option>
          {[...new Set(available.map(w=>w.organizationId))].sort((a,b)=>(teams.get(a)??a).localeCompare(teams.get(b)??b,'ko'))
            .map(id=><option key={id} value={id}>{teams.get(id)??id}</option>)}
        </select></label>
        <label>직무<select value={job} onChange={e=>{setJob(e.target.value);choose(null)}}>
          <option value="">전체 직무</option>
          {jobs.map(j=><option key={j}>{j}</option>)}
        </select></label>
        <Button type="submit">조회</Button>
      </form>
      {selected===null?<p className="sectionNote">지급일이 등록된 전체 기간에서 검색합니다. 조건을 비우고 조회하면 전체 대상자를 볼 수 있습니다.</p>:
        !matches.length?<p role="status">조건에 맞는 명세서가 없습니다. 검색 조건과 지급일 등록 여부를 확인하세요.</p>:
        <div className="dailySlipFields slipResult">
          <label>조회 결과 {matches.length}명<select aria-label="명세서 대상자" value={selected} onChange={e=>choose(e.target.value)}>
            <option value="">대상자를 선택하세요</option>
            {matches.map(w=><option key={w.id} value={w.id}>{w.workerNameSnapshot} · {w.workerNumber} · {teams.get(w.organizationId)??w.organizationId} · {w.job}</option>)}
          </select></label>
          {worker&&<><label>등록된 지급일<select value={current} onChange={e=>setDate(e.target.value)}>
            {dates.map(d=><option key={d}>{d}</option>)}
          </select></label><span>해당 지급일 전체 · {batch.length}일분</span></>}
        </div>}
      {worker&&current&&<Form key={worker.id+':'+current} rows={batch} company={company} worker={worker}/>}
    </div>
  </Modal>
}
