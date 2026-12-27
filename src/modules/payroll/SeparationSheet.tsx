import {summarize,type Row,type Detail} from './separation'
import {fmt} from './separationPrint'
import {average} from './separation'

export function SeparationSheet({r,d,update}:{r:Row,d?:Detail,update:(next:Row)=>void}){
  const save=()=>d&&update(summarize(r,d))
  function field(label:string,x:number,y:number,w:number,value:unknown,change?:(s:string)=>void,num=false){
    return <input className="paperCell" key={label} aria-label={label} title={label+' '+String(value??'')}
      style={{left:x/7.24+'%',top:(y-8)/10.24+'%',width:w/7.24+'%',fontSize:(w<48?1.04:w<86?1.25:1.48)+'cqw'}}
      readOnly={!change} value={num&&!change?fmt(value):String(value??'')} inputMode={num?'numeric':'text'}
      onChange={e=>{if(!num||/^\d*$/.test(e.target.value))change?.(e.target.value)}}/>
  }
  function row(key:string,label:string,x:number,y:number,w:number,fixed=false,num=false){
    return field(label,x,y,w,r[key],fixed&&d?undefined:s=>update({...r,[key]:num?(s?Number(s):null):s}),num)
  }
  function detail(key:'office'|'mobile'|'address'|'issuer'|'shortDays'|'dailyBasis',label:string,x:number,y:number,w:number){
    return field(label,x,y,w,d?.[key]??r[key],s=>{if(d){d[key]=s;save()}else update({...r,[key]:s})},key==='shortDays'||key==='dailyBasis')
  }
  return <div className="paperScroll"><div className="separationPaper">
    <img src="./forms/separation-front.png" alt="별지 제75호의4서식 직접 작성"/>
    {row('managementNumber','사업장관리번호',266,177,386)}
    {row('companyName','명칭',266,199,127)}{row('companyTelephone','전화번호',503,199,148)}
    {detail('office','소재지',266,222,385)}
    {row('subcontract','하수급인관리번호',503,248,148)}
    {row('name','이직자 성명',244,285,151,true)}{detail('mobile','휴대전화번호',503,285,147)}
    {row('residentNumber','이직자 식별번호',245,313,404)}
    {detail('address','이직자 주소',244,335,405)}
    {row('acquisitionDate','자격취득일',323,362,76,true)}{row('terminationDate','이직일',565,362,86,true)}
    {row('reasonCode','이직코드',242,410,76)}
    {row('reason','구체적 이직사유',324,408,326)}
    {d?.insured.slice(0,12).map((p,i)=>{
      const y=461+i*19.65
      return [field('산정 시작 '+i,72,y,68,p.start),field('산정 종료 '+i,149,y,68,p.end),
        field('유급일 '+p.start,223,y,69,p.missing?'':p.days,s=>{
          if(Number(s)>1+(Date.parse(p.end)-Date.parse(p.start))/86400000)return
          p.days=Number(s);p.missing=s?0:1;save()
        },true)]
    })}
    {row('insuredDays','통산 피보험단위기간',223,696,53,true,true)}
    {d?.wages.map((p,i)=>{
      const x=[397,441,493,545][i]
      return [field('임금 시작 '+i,x,461,i?28:19,p.start.slice(5)),field('임금 종료 '+i,x,479,i?28:19,p.end.slice(5)),
        ...(['days','base','other'] as const).map((k,j)=>field(p.start+[' 일수',' 기본급',' 기타수당'][j],x,[509,542,571][j],i?39:30,p[k],s=>{
          if(k==='days'){if(Number(s)>1+(Date.parse(p.end)-Date.parse(p.start))/86400000)return;p.days=Number(s)}
          else p[k]=s?Number(s):null
          save()
        },true))]
    })}
    {row('wageDays','임금계산 총일수',597,509,43,true,true)}
    {row('basePay','기본급 합계',597,542,43,true,true)}
    {row('otherPay','기타수당 합계',597,571,43,true,true)}
    {row('bonusQuarter','배분 상여금',597,602,43,false,true)}
    {row('annualQuarter','배분 연차수당',597,632,43,false,true)}
    {row('dailyOrdinary','1일 통상임금',506,663,134,false,true)}
    {detail('dailyBasis','기준보수',506,692,134)}
    {[310,402,462,523,310,371,432,492].map((x,i)=><input key={i} type="checkbox" aria-label={'소정 '+(i+1)+'시간'}
      style={{position:'absolute',left:(x-5)/7.24+'%',top:((i<4?719:738)-5)/10.24+'%',width:'1.4%',height:'1%',margin:0}}
      checked={Math.min(8,Math.ceil(Number(r.dailyHours)))===i+1} onChange={()=>update({...r,dailyHours:i+1})}/>)}
    {detail('shortDays','초단시간 일수',571,771,46)}
    {d&&Array.from({length:4},(_,i)=>{
      const lines=d.extension.split('\n'),[code,...range]=(lines[i]||'').split(' ')
      function put(a:string,b:string){while(lines.length<=i)lines.push('');lines[i]=a+' '+b;d!.extension=lines.join('\n');save()}
      return [field('연장 사유 '+i,353+i*73,797,68,code,s=>put(s,range.join(' '))),field('연장 기간 '+i,353+i*73,821,68,range.join(' '),s=>put(code,s))]
    })}
    {d&&field('서식 제출일',520,885,132,d.date,s=>{d.date=s;save()})}
    <span style={{position:'absolute',left:'48.3%',top:'87.65%',fontSize:'1.4cqw'}}>✓</span>
    {detail('issuer','발급자',450,906,125)}
  </div>{d&&<p>1일 평균임금　{average(r)==null?'산정 보류':fmt(average(r))+'원'}　·　산정 근거는 출력물 두 번째 장에 표시됩니다.</p>}</div>
}
