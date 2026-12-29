import {
  average,
  blankDetail,
  buildInsuredPeriodOptions,
  computePeriodPaidDays,
  estimateStandardPaidDays,
  summarize,
  type Detail,
  type Row,
} from './separation'
import {fmt} from './separationPrint'
import type {PayrollService} from './payrollService'
import type {EmployeeView} from '../../domain/types'

function cloneDetail(d?:Detail):Detail{
  const base=d??blankDetail()
  return {
    ...base,
    insured:base.insured.map(p=>({...p})),
    wages:base.wages.map(w=>({...w})),
    notes:[...base.notes],
    sources:[...base.sources],
  }
}

function normalizeWageDate(raw:string,fallbackYear:string):string{
  const v=raw.trim()
  if(!v)return ''
  if(/^\d{4}-\d{2}-\d{2}$/.test(v))return v
  const md=v.match(/^(\d{1,2})[-./](\d{1,2})$/)
  if(md)return `${fallbackYear}-${md[1].padStart(2,'0')}-${md[2].padStart(2,'0')}`
  return v
}

function calcSpanDays(start:string,end:string):number|null{
  if(!/^\d{4}-\d{2}-\d{2}$/.test(start)||!/^\d{4}-\d{2}-\d{2}$/.test(end)||start>end)return null
  return Math.round((Date.parse(end)-Date.parse(start))/86400000)+1
}

export function SeparationSheet({r,d,update,service,employee,filingPeriod}:{r:Row,d?:Detail,update:(next:Row)=>void,service?:PayrollService,employee?:EmployeeView,filingPeriod?:string}){
  const detailState=cloneDetail(d)
  const anchorDate=String(r.terminationDate||'')||(filingPeriod?`${filingPeriod}-28`:undefined)
  const fallbackYear=(anchorDate?.slice(0,4))||String(new Date().getFullYear())
  const periodOptions=buildInsuredPeriodOptions(anchorDate,detailState.insured)

  const commitDetail=(nextDetail:Detail,baseRow:Row=r)=>update(summarize(baseRow,nextDetail))

  function field(label:string,x:number,y:number,w:number,value:unknown,change?:(s:string)=>void,num=false,placeholder=''){
    return <input className="paperCell" key={label} aria-label={label} title={label+' '+String(value??'')}
      placeholder={placeholder}
      style={{left:x/7.24+'%',top:(y-8)/10.24+'%',width:w/7.24+'%',fontSize:(w<48?1.02:w<86?1.22:1.44)+'cqw'}}
      readOnly={!change} value={num&&!change?fmt(value):String(value??'')} inputMode={num?'numeric':'text'}
      onChange={e=>{if(!num||/^\d*$/.test(e.target.value))change?.(e.target.value)}}/>
  }
  function row(key:string,label:string,x:number,y:number,w:number,fixed=false,num=false){
    return field(label,x,y,w,r[key],fixed?undefined:s=>update({...r,[key]:num?(s?Number(s):null):s}),num)
  }
  function detailField(key:'office'|'mobile'|'address'|'issuer'|'shortDays'|'dailyBasis',label:string,x:number,y:number,w:number){
    return field(label,x,y,w,detailState[key]??r[key],s=>{
      const next=cloneDetail(detailState)
      next[key]=s
      commitDetail(next,{...r,[key]:s})
    },key==='shortDays'||key==='dailyBasis')
  }

  function setInsuredPeriod(i:number,val:string){
    const next=cloneDetail(detailState)
    while(next.insured.length<=i)next.insured.push({start:'',end:'',days:0,missing:0})
    if(!val){
      next.insured[i]={start:'',end:'',days:0,missing:0}
      commitDetail(next)
      return
    }
    const [start,end]=val.split('~')
    const quickDays=estimateStandardPaidDays(start,end)
    next.insured[i]={start,end,days:quickDays,missing:0}
    commitDetail(next)
    if(service&&employee){
      void computePeriodPaidDays(service,employee,start,end).then(exactDays=>{
        if(exactDays===quickDays)return
        const refined=cloneDetail(next)
        if(refined.insured[i]?.start===start&&refined.insured[i]?.end===end){
          refined.insured[i]={...refined.insured[i],days:exactDays,missing:0}
          commitDetail(refined)
        }
      })
    }
  }

  function setInsuredDays(i:number,raw:string){
    const next=cloneDetail(detailState)
    while(next.insured.length<=i)next.insured.push({start:'',end:'',days:0,missing:0})
    const cur=next.insured[i]
    const maxDays=cur.start&&cur.end?calcSpanDays(cur.start,cur.end)??31:31
    if(raw&&Number(raw)>maxDays)return
    next.insured[i]={...cur,days:raw?Number(raw):0,missing:raw?0:(cur.start&&cur.end?1:0)}
    commitDetail(next)
  }

  function setWageDate(i:number,bound:'start'|'end',raw:string){
    const next=cloneDetail(detailState)
    while(next.wages.length<=i)next.wages.push({start:'',end:'',days:0,base:null,other:null})
    const cur={...next.wages[i]}
    const normalized=normalizeWageDate(raw,cur[bound]?.slice(0,4)||fallbackYear)
    cur[bound]=normalized
    const span=calcSpanDays(cur.start,cur.end)
    if(span!=null)cur.days=span
    next.wages[i]=cur
    commitDetail(next)
  }

  function setWageNum(i:number,k:'days'|'base'|'other',raw:string){
    const next=cloneDetail(detailState)
    while(next.wages.length<=i)next.wages.push({start:'',end:'',days:0,base:null,other:null})
    const cur={...next.wages[i]}
    if(k==='days'){
      const maxDays=cur.start&&cur.end?calcSpanDays(cur.start,cur.end)??31:31
      if(raw&&Number(raw)>maxDays)return
      cur.days=raw?Number(raw):0
    }else{
      cur[k]=raw!==''?Number(raw):null
      const sibling=k==='base'?'other':'base'
      if(raw!==''&&cur[sibling]==null&&!cur.start&&!cur.end)cur[sibling]=0
    }
    next.wages[i]=cur
    commitDetail(next)
  }

  const hasWageBreakdown=detailState.wages.some(w=>w.start||w.end||w.days>0||w.base!=null||w.other!=null)
  const hasInsuredRows=detailState.insured.some(p=>p.start||p.end||p.days>0)

  return <div className="paperScroll"><div className="separationPaper">
    <img src="./forms/separation-front.png" alt="별지 제75호의4서식 직접 작성"/>
    {row('managementNumber','사업장관리번호',266,177,386)}
    {row('companyName','명칭',266,199,127)}{row('companyTelephone','전화번호',503,199,148)}
    {detailField('office','소재지',266,222,385)}
    {row('subcontract','하수급인관리번호',503,248,148)}
    {row('name','이직자 성명',244,285,151)}{detailField('mobile','휴대전화번호',503,285,147)}
    {row('residentNumber','이직자 식별번호',245,313,404)}
    {detailField('address','이직자 주소',244,335,405)}
    {row('acquisitionDate','자격취득일',323,362,76)}{row('terminationDate','이직일',565,362,86)}
    {row('reasonCode','이직코드',242,410,76)}
    {row('reason','구체적 이직사유',324,408,326)}
    {Array.from({length:12},(_,i)=>{
      const p=detailState.insured[i]
      const y=461+i*19.65
      const currentVal=p?.start&&p?.end?`${p.start}~${p.end}`:''
      return [
        <select
          key={'산정 대상기간 '+i}
          className="paperCell paperSelect"
          aria-label={`피보험단위기간 산정대상기간 ${i+1}행`}
          title={currentVal?`산정대상기간 ${currentVal}`:'대상기간 선택 시 보수지급기초일수 자동 계산'}
          style={{left:70/7.24+'%',top:(y-8)/10.24+'%',width:149/7.24+'%',fontSize:'1.05cqw'}}
          value={currentVal}
          onChange={e=>setInsuredPeriod(i,e.target.value)}
        >
          <option value="">기간 선택</option>
          {periodOptions.map(opt=><option key={opt.value} value={opt.value}>{opt.label}</option>)}
        </select>,
        field(`유급일 ${i+1}행`,223,y,69,p&&!p.missing&&(p.days>0||p.start)?p.days:'',s=>setInsuredDays(i,s),true),
      ]
    })}
    {row('insuredDays','통산 피보험단위기간',223,696,53,hasInsuredRows,true)}
    {Array.from({length:4},(_,i)=>{
      const p=detailState.wages[i]
      const x=[397,441,493,545][i]
      const startText=p?.start?(/^\d{4}-\d{2}-\d{2}$/.test(p.start)?p.start.slice(5):p.start):''
      const endText=p?.end?(/^\d{4}-\d{2}-\d{2}$/.test(p.end)?p.end.slice(5):p.end):''
      return [
        field(`임금계산 시작 ${i+1}열`,x,461,i?32:24,startText,s=>setWageDate(i,'start',s),false,'MM-DD'),
        field(`임금계산 종료 ${i+1}열`,x,479,i?32:24,endText,s=>setWageDate(i,'end',s),false,'MM-DD'),
        field(`임금계산 일수 ${i+1}열`,x,509,i?39:30,p&&p.days>0?p.days:'',s=>setWageNum(i,'days',s),true),
        field(`기본급 ${i+1}열`,x,542,i?39:30,p?.base??'',s=>setWageNum(i,'base',s),true),
        field(`기타수당 ${i+1}열`,x,571,i?39:30,p?.other??'',s=>setWageNum(i,'other',s),true),
      ]
    })}
    {row('wageDays','임금계산 총일수',597,509,43,hasWageBreakdown,true)}
    {row('basePay','기본급 합계',597,542,43,hasWageBreakdown,true)}
    {row('otherPay','기타수당 합계',597,571,43,hasWageBreakdown,true)}
    {row('bonusQuarter','배분 상여금',597,602,43,false,true)}
    {row('annualQuarter','배분 연차수당',597,632,43,false,true)}
    {row('dailyOrdinary','1일 통상임금',506,663,134,false,true)}
    {detailField('dailyBasis','기준보수',506,692,134)}
    {[310,402,462,523,310,371,432,492].map((x,i)=><input key={i} type="checkbox" aria-label={'소정 '+(i+1)+'시간'}
      style={{position:'absolute',left:(x-5)/7.24+'%',top:((i<4?719:738)-5)/10.24+'%',width:'1.4%',height:'1%',margin:0}}
      checked={Math.min(8,Math.ceil(Number(r.dailyHours)))===i+1} onChange={()=>update({...r,dailyHours:i+1})}/>)}
    {detailField('shortDays','초단시간 일수',571,771,46)}
    {Array.from({length:4},(_,i)=>{
      const lines=detailState.extension.split('\n'),[code,...range]=(lines[i]||'').split(' ')
      function put(a:string,b:string){
        const next=cloneDetail(detailState)
        const nextLines=next.extension.split('\n')
        while(nextLines.length<=i)nextLines.push('')
        nextLines[i]=(a+' '+b).trim()
        next.extension=nextLines.join('\n')
        commitDetail(next)
      }
      return [
        field('연장 사유 '+i,353+i*73,797,68,code,s=>put(s,range.join(' '))),
        field('연장 기간 '+i,353+i*73,821,68,range.join(' '),s=>put(code,s)),
      ]
    })}
    {field('서식 제출일',520,885,132,detailState.date,s=>{const next=cloneDetail(detailState);next.date=s;commitDetail(next)})}
    <span style={{position:'absolute',left:'48.3%',top:'87.65%',fontSize:'1.4cqw'}}>✓</span>
    {detailField('issuer','발급자',450,906,125)}
  </div><p>1일 평균임금　{average(r)==null?'산정 보류 (임금계산기간·일수·임금내역을 입력하세요)':fmt(average(r))+'원'}　·　산정 근거는 출력물 두 번째 장에 표시됩니다.</p></div>
}
