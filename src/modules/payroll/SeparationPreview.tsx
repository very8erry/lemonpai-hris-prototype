import {useState} from 'react'
import {Button} from '../../components/ui/button'
import {downloadBlob} from '../attendance/attendanceFiles'
import {average,summarize,type Detail,type Row} from './separation'
import {checks,calculation,fmt,pdf,printPages,renderSeparation} from './separationPrint'

export function SeparationPreview({rows,change}:{rows:Row[],change:(r:Row[])=>void}){
  const [index,select]=useState(0)
  const i=rows[index]?index:0,r=rows[i]
  if(!r?.name)return null
  return <section className="separationReview" style={{marginBlock:24}}>
    <div className="toolbar"><label>발급 대상<select aria-label="발급 대상" value={i} onChange={e=>select(+e.target.value)}>
      {rows.map((x,j)=><option key={j} value={j}>{x.name} · {x.employeeNumber}</option>)}
    </select></label></div>
    {r._calc?<Document key={String(r.employeeId)} r={r} update={next=>change(rows.map((x,j)=>i===j?next:x))}/>:
      <p>직원ID를 확인하고 자동으로 불러오기를 눌러 산정 내역을 연결하세요.</p>}
  </section>
}
function Document({r,update}:{r:Row,update:(next:Row)=>void}){
  const d:Detail=JSON.parse(String(r._calc))
  const [view,setView]=useState<{source:Row,pages:HTMLCanvasElement[]}>(),[error,setError]=useState('')
  const pages=view?.source===r?view.pages:undefined
  const save=()=>update(summarize(r,d))
  async function run(action:'preview'|'print'|'pdf'){
    try{
      setError('')
      if(action==='preview')setView({source:r,pages:await renderSeparation(r,d)})
      if(action==='print'&&pages)await printPages(pages)
      if(action==='pdf'&&pages)downloadBlob(pdf(pages),'이직확인서_'+r.employeeNumber+'_'+r.terminationDate+'.pdf')
    }catch(e){setError((e as Error).message)}
  }
  return <>
    <div style={{background:'#f6f7f9',padding:16,borderRadius:8,marginBlock:12}}>
      <strong>피보험단위기간　{r.insuredDays==null?'산정 보류':r.insuredDays+'일'}　 ·　 1일 평균임금　{average(r)==null?'산정 보류':fmt(average(r))+'원'}</strong>
      <p>{r.wageStart} ~ {r.wageEnd}　 ·　 {calculation(r)}</p>
      {checks(r,d).map(n=><div key={n} style={{fontSize:13,color:'#87451d'}}>{n}</div>)}
    </div>
    <div className="toolbar">
      <label>이직코드<input value={r.reasonCode??''} style={{width:90}} onChange={e=>update({...r,reasonCode:e.target.value})}/></label>
      <label style={{flex:1}}>구체적 이직사유<input placeholder="직원관리에 없는 경우 10자 이상 입력" value={r.reason??''} onChange={e=>update({...r,reason:e.target.value})}/></label>
    </div>
    <details><summary>월별 유급일·임금 및 서식 정보 검토</summary>
      <p>직원관리 및 원장은 유지됩니다. 아래 보정은 이 서식에만 저장됩니다.</p>
      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(300px,1fr))',gap:18}}>
        {d.insured.map(p=><label key={p.start}>{p.start} ~ {p.end}
          <input aria-label={p.start+' 유급일'} style={{width:75}} type="number" min={0} max={31} placeholder="미확인" value={p.missing?'':p.days}
            onChange={e=>{const v=+e.target.value;if(!Number.isInteger(v)||v<0||v>1+(Date.parse(p.end)-Date.parse(p.start))/86400000)return
              p.days=v;p.missing=e.target.value?0:1;save()}}/>일</label>)}
      </div>
      {d.wages.map(p=><div className="toolbar" key={p.start}>{p.start} ~ {p.end}
        {(['days','base','other'] as const).map((k,j)=><label key={k}>{['일수','기본급','기타수당'][j]}
          <input style={{width:j?128:72}} type="number" value={p[k]??''} onChange={e=>{
            const v=Number(e.target.value)
            if(k==='days'){if(!Number.isInteger(v)||v<0||v>1+(Date.parse(p.end)-Date.parse(p.start))/86400000)return;p.days=v}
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
