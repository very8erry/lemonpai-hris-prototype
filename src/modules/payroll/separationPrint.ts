import {average,type Detail,type Row} from './separation'
import {jpegPagesPdf} from './multiPagePdf'

export const fmt=(v:unknown)=>v==null||v===''?'':Number(v).toLocaleString('ko-KR',{maximumFractionDigits:2})
export function calculation(r:Row){
  return average(r)==null?'평균임금 산정 보류 · 임금과 일수를 확인하세요':
    '('+[r.basePay,r.otherPay,r.bonusQuarter,r.annualQuarter].map(fmt).join(' + ')+') ÷ '+r.wageDays+'일 = '+fmt(average(r))+'원'
}
export function checks(r:Row,d:Detail){
  const notes=[...d.notes]
  const missing=d.insured.reduce((n,p)=>n+p.missing,0)
  if(missing)notes.push('일별 근태·주휴 미확인 '+missing+'일 · 통산 일수 산정 보류')
  if(!/^(11|12|22|23|26|31|32|41|42)$/.test(String(r.reasonCode))||String(r.reason||'').trim().length<10)notes.push('이직코드 및 구체적 사유 10자 이상 확인')
  if(!r.acquisitionDate||!r.residentNumber||!r.managementNumber||!r.dailyHours)notes.push('자격취득일·식별번호·사업장관리번호·소정근로시간 확인')
  if(!r.dailyOrdinary&&Number(r.wageDays)<89)notes.push('단기 근속 시 1일 통상임금 확인')
  if(Number(r.insuredDays)>180)notes.push('180일 초과 · 마지막 산정기간 확인')
  if(average(r)==null)notes.push('임금 산정자료 보완 필요')
  return notes
}
function page(){
  const canvas=document.createElement('canvas')
  canvas.width=2172;canvas.height=3072
  const g=canvas.getContext('2d')!
  g.scale(3,3);g.fillStyle='white';g.fillRect(0,0,724,1024)
  g.fillStyle='#102538';g.textBaseline='middle'
  function put(value:unknown,x:number,y:number,width=320,size=11,align:CanvasTextAlign='left'){
    g.font='500 '+size+'px system-ui, sans-serif';g.textAlign=align
    g.fillText(String(value??''),x,y,width)
  }
  return {canvas,g,put}
}
export async function renderSeparation(r:Row,d:Detail){
  const image=new Image()
  image.src='./forms/separation-front.png'
  await image.decode()
  const {canvas,g,put}=page()
  g.drawImage(image,0,0,724,1024)
  put('검토용 · 실습 자료',651,78,155,11,'right')
  put(r.managementNumber,275,177);put(r.companyName,269,199,122);put(r.companyTelephone,504,199,145)
  put(d.office,270,222,376);put(r.subcontract,505,248,140);put(r.name,248,285,145);put(d.mobile,505,285,141)
  const id=String(r.residentNumber??'').replaceAll('-','')
  put(id.slice(0,6),436,313,120,11,'right');put(id.slice(6),461,313,180)
  put(d.address,246,335,401);put(r.acquisitionDate,325,362,72);put(r.terminationDate,566,362,84)
  put(r.reasonCode,280,410,68,11,'center');put(r.reason,326,405,319)
  d.insured.slice(0,12).forEach((p,i)=>{
    const y=461+i*19.65
    put(p.start,107,y,66,10,'center');put(p.end,182,y,66,10,'center')
    put(p.missing?'':p.days,256,y,53,11,'center')
  })
  put(r.insuredDays,258,697,40,12,'center')
  if(d.insured.length>12)put('기간 계속 · 별첨 참조',73,54,180,10)
  const money=(v:unknown,x:number,y:number,w=34)=>put(fmt(v),x,y,w,10,'right')
  d.wages.forEach((p,i)=>{
    const x=[427,480,532,584][i]
    put(p.start.slice(5),x-11,461,i===0?19:28,9,'right');put(p.end.slice(5),x-11,480,i===0?19:28,9,'right')
    money(p.days,x,509);money(p.base,x,542);money(p.other,x,571)
  })
  ;[r.wageDays,r.basePay,r.otherPay,r.bonusQuarter,r.annualQuarter,r.dailyOrdinary,d.dailyBasis].forEach((v,i)=>money(v,641,[509,542,571,602,632,664,692][i],i<5?43:120))
  const h=Math.min(8,Math.ceil(Number(r.dailyHours)))
  if(h>0)put('✓',[310,402,462,523,310,371,432,492][h-1],h<=4?719:738,12,12,'center')
  put(d.shortDays,590,772,42)
  d.extension.split('\n').slice(0,4).forEach((line,i)=>{
    const [code,...range]=line.split(' ')
    put(code,386+74*i,798,50,10,'center');put(range.join(' '),386+74*i,821,69,10,'center')
  })
  d.date.split('-').forEach((v,i)=>put(v,[546,593,630][i],884,31,10,'center'))
  put('✓',355,905,12,12,'center');put(d.issuer,453,906,117)
  const annex=page()
  let y=75
  const line=(s:string,size=12)=>{annex.put(s,58,y,610,size);y+=size+10}
  line('이직확인서   /   산정 내역',21)
  line([r.name,r.employeeNumber,r.terminationDate].join('   ·   '));y+=12
  line('1일 평균임금',16)
  line('기본급 + 기타수당 + 배분 상여 + 배분 연차수당을 산정 일수로 나눈 금액')
  line(calculation(r),15)
  for(const p of d.wages)line(p.start+' ~ '+p.end+'     '+p.days+'일     기본급 '+(fmt(p.base)||'미확인')+'   기타수당 '+(fmt(p.other)||'미확인'),11)
  y+=12
  line('피보험단위기간   '+(r.insuredDays==null?'산정 보류':r.insuredDays+'일'),16)
  d.insured.forEach((p,i)=>{
    annex.put(p.start+' ~ '+p.end+'   '+(p.missing?'미확인 '+p.missing+'일 포함':p.days+'일'),58+310*(i%2),y,295,11)
    if(i%2)y+=20
  })
  y+=36;line('검토 사항',15)
  checks(r,d).forEach(note=>line('· '+note,11))
  return [canvas,annex.canvas]
}
export function pdf(pages:HTMLCanvasElement[]){
  return jpegPagesPdf(pages.map(c=>({width:c.width,height:c.height,
    jpeg:Uint8Array.from(atob(c.toDataURL('image/jpeg',.97).split(',')[1]),v=>v.charCodeAt(0))})))
}
export function printPages(pages:HTMLCanvasElement[]){
  const win=window.open('','_blank')
  if(!win)throw new Error('인쇄 창을 열 수 있도록 팝업을 허용하세요.')
  win.document.title='피보험자 이직확인서'
  const style=win.document.createElement('style')
  style.textContent='@page{size:A4;margin:0}body{margin:0}img{display:block;width:210mm;height:296.9mm}img+img{break-before:page}'
  win.document.head.append(style)
  return Promise.all(pages.map(c=>{
    const img=win.document.createElement('img')
    img.src=c.toDataURL();win.document.body.append(img)
    return img.decode()
  })).then(()=>win.print())
}
