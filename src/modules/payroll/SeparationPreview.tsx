import {SeparationSheet} from './SeparationSheet'
import {DepartureReview} from './DepartureReview'
import type {PayrollService} from './payrollService'
import type {EmployeeView} from '../../domain/types'
import {useState} from 'react'
import {Button} from '../../components/ui/button'
import {downloadBlob} from '../attendance/attendanceFiles'
import {average,blankDetail,summarize,type Detail,type Row} from './separation'
import {checks,calculation,fmt,pdf,printPages,renderSeparation} from './separationPrint'

export function SeparationPreview({rows,change,service,employees,filingPeriod,activeIndex,onSelectIndex}:{service:PayrollService,employees?:EmployeeView[],rows:Row[],change:(r:Row[])=>void,filingPeriod?:string,activeIndex?:number,onSelectIndex?:(idx:number)=>void}){
  const [localIndex,setLocalIndex]=useState(0)
  const index=activeIndex??localIndex
  const select=(next:number)=>{setLocalIndex(next);onSelectIndex?.(next)}
  const i=rows[index]?index:0,r=rows[i]
  if(!r)return null
  const edit=(next:Row)=>change(rows.map((x,j)=>i===j?next:x))
  const matchedEmp=employees?.find(e=>e.employmentId===r.employeeId)
  return <section className="separationReview" style={{marginBlock:16}}>
    {rows.length>1&&<div className="toolbar"><label>발급 대상 ({rows.length}건)<select aria-label="발급 대상" value={i} onChange={e=>select(+e.target.value)}>
      {rows.map((x,j)=><option key={j} value={j}>{x.name?x.name+(x.employeeNumber?' · '+x.employeeNumber:''):`신규 서식 ${j+1}`}</option>)}
    </select></label></div>}
    {r.employeeId&&r.terminationDate&&<DepartureReview key={String(r.employeeId)+r.terminationDate} service={service} id={String(r.employeeId)} end={String(r.terminationDate)} approved={(reason,code)=>edit({...r,reason,reasonCode:code})}/>}
    <Document key={String(r.employeeId||i)} r={r} service={service} employee={matchedEmp} filingPeriod={filingPeriod} update={edit}/>
  </section>
}
function Document({r,update,service,employee,filingPeriod}:{r:Row,update:(next:Row)=>void,service:PayrollService,employee?:EmployeeView,filingPeriod?:string}){
  const d:Detail=r._calc?JSON.parse(String(r._calc)):blankDetail({name:String(r.companyName??''),address:String(r.office??'')})
  const [view,setView]=useState<{source:Row,pages:HTMLCanvasElement[]}>(),[error,setError]=useState('')
  const pages=view?.source===r?view.pages:undefined
  const save=()=>update(summarize(r,d))
  async function run(action:'preview'|'print'|'pdf'){
    try{
      setError('')
      if(action==='preview')setView({source:r,pages:await renderSeparation(r,d)})
      if(action==='print'&&pages)await printPages(pages)
      if(action==='pdf'&&pages)downloadBlob(pdf(pages),'이직확인서_'+(r.employeeNumber||'manual')+'_'+(r.terminationDate||filingPeriod||'draft')+'.pdf')
    }catch(e){setError((e as Error).message)}
  }
  return <>
    <h4>공식 서식 직접 작성</h4><small>파란 칸은 모두 직접 입력·수정할 수 있으며, ②산정대상기간 드롭박스를 선택하면 ③보수지급기초일수가 자동 계산됩니다.</small>
    <SeparationSheet r={r} d={d} update={update} service={service} employee={employee} filingPeriod={filingPeriod}/>
    <div style={{background:'#f6f7f9',padding:16,borderRadius:8,marginBlock:12}}>
      <strong>피보험단위기간　{r.insuredDays==null?'산정 보류':r.insuredDays+'일'}　 ·　 1일 평균임금　{average(r)==null?'산정 보류':fmt(average(r))+'원'}</strong>
      <p>{r.wageStart||'-'} ~ {r.wageEnd||'-'}　 ·　 {calculation(r)}</p>
      {r._calc&&checks(r,d).map(n=><div key={n} style={{fontSize:13,color:'#87451d'}}>{n}</div>)}
    </div>
    <details><summary>월별 유급일·임금 및 서식 정보 검토</summary>
      <p>직원관리 및 원장은 유지됩니다. 아래 보정은 이 서식에만 저장됩니다.</p>
      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(300px,1fr))',gap:18}}>
        {d.insured.filter(p=>p.start||p.end).map((p,idx)=><label key={p.start+'_'+idx}>{p.start} ~ {p.end}
          <input aria-label={p.start+' 유급일'} style={{width:75}} type="number" min={0} max={31} placeholder="미확인" value={p.missing?'':p.days}
            onChange={e=>{const v=+e.target.value;if(!Number.isInteger(v)||v<0||v>1+(Date.parse(p.end)-Date.parse(p.start))/86400000)return
              p.days=v;p.missing=e.target.value?0:1;save()}}/>일</label>)}
      </div>
      {d.wages.filter(p=>p.start||p.end||p.base!=null||p.other!=null).map((p,idx)=><div className="toolbar" key={(p.start||idx)+'_w'}>{p.start||'-'} ~ {p.end||'-'}
        {(['days','base','other'] as const).map((k,j)=><label key={k}>{['일수','기본급','기타수당'][j]}
          <input style={{width:j?128:72}} type="number" value={p[k]??''} onChange={e=>{
            const v=Number(e.target.value)
            if(k==='days'){if(!Number.isInteger(v)||v<0||v>31)return;p.days=v}
            else p[k]=e.target.value?v:null
            save()
          }}/></label>)}
      </div>)}
      <div className="toolbar">
        {(['office','mobile','address','issuer','date','dailyBasis','shortDays'] as const).map((k,j)=>
          <label key={k}>{['사업장 소재지','휴대전화','이직자 주소','제출자','제출일','1일 기준보수','초단시간 일수'][j]}
            <input type={k==='date'?'date':j>4?'number':'text'} value={d[k]} onChange={e=>{d[k]=e.target.value;save()}}/></label>)}
        <label>기준기간 연장 사유코드와 기간 (한 줄에 한 건, 최대 4건)
          <textarea value={d.extension} placeholder="1 2025.03.01~2025.04.30" onChange={e=>{if(e.target.value.split('\n').length<=4){d.extension=e.target.value;save()}}}/></label>
      </div>
    </details>
    <div className="toolbar" style={{marginBlock:12}}>
      <Button onClick={()=>void run('preview')}>공식 양식 미리보기</Button>
      <Button disabled={!pages} onClick={()=>void run('print')}>인쇄</Button>
      <Button disabled={!pages} onClick={()=>void run('pdf')}>PDF 저장</Button>
      {pages&&<Button onClick={()=>setView(undefined)}>미리보기 닫기</Button>}
    </div>
    {error&&<p role="alert">{error}</p>}
    {pages&&<div style={{maxHeight:'78vh',overflow:'auto',background:'#edf0f4',padding:12}}>
      {pages.map((c,i)=><img key={i} alt={i?'이직확인서 산정 내역':'피보험자 이직확인서 앞면'} src={c.toDataURL()} style={{display:'block',width:'100%',maxWidth:900,margin:'0 auto 12px'}}/>)}
    </div>}
  </>
}
