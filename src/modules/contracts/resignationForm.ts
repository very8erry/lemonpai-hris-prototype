import {nextCalendarDay} from '../payroll/filingWorksheet'
import type {EmployeeView} from '../../domain/types'
import type {StoredFile} from '../../domain/attachments'

// A4 at 150 dpi. Rasterize locally so the saved document needs no font or network.
export function resignationForm(e:EmployeeView, company:string, end:string, date:string, reason:string, demo=false):StoredFile {
  const canvas=document.createElement('canvas')
  canvas.width=1240
  canvas.height=1754
  const ctx=canvas.getContext('2d')
  if(!ctx)throw new Error('이 브라우저에서 문서를 생성할 수 없습니다.')
  ctx.fillStyle='white'
  ctx.fillRect(0,0,1240,1754)
  function text(value:string,x:number,y:number,size=32,width=990,align:CanvasTextAlign='left',bold=false){
    ctx!.font=(bold?'bold ':'')+size+'px system-ui, sans-serif'
    ctx!.textAlign=align
    ctx!.fillStyle='#182334'
    ctx!.fillText(value,x,y,width)
  }
  function rule(y:number,h=1){
    ctx!.fillStyle=h>1?'#182334':'#c6cbd2'
    ctx!.fillRect(120,y,1000,h)
  }
  text(company,120,130,27,620,'left',true)
  text(demo?'가상 직원 · 실습용':'서명 전 작성본',1120,130,24,350,'right')
  rule(161,3)
  text('사 직 원',620,300,66,900,'center',true)
  rule(390,3)
  const fields=[['성명',e.name],['부서명',e.organizationName],['직위(직급)',e.grade]]
  fields.forEach(([label,value],i)=>{
    const x=130+i*330
    text(label,x,440,25,300,'left',true)
    text(value,x,495,32,300)
  })
  rule(530)
  text('주소',135,585,27,160,'left',true)
  text(e.address||'—',315,585,28,790)
  rule(620)
  text('마지막 근무일',135,680,26,180,'left',true)
  text(end,335,680,30,230)
  text('사직 일자',640,680,26,155,'left',true)
  text(nextCalendarDay(end),825,680,32,250,'left',true)
  text('사직일은 마지막 근무일의 다음 날입니다.',135,742,24)
  rule(775)
  text('사직 사유',135,825,30,800,'left',true)
  let line='',y=895
  ctx.font='32px system-ui, sans-serif'
  for(const char of reason.trim().replace(/\s+/g,' ')){
    if(ctx.measureText(line+char).width>960){
      text(line,135,y)
      line=''
      y+=48
    }
    line+=char
  }
  text(line,135,y)
  rule(1135)
  text('위 사유로 사직하고자 사직원을 제출합니다.',620,1250,33,990,'center')
  text(date,620,1370,32,800,'center')
  text('신청인   '+e.name,832,1480,32,620,'right',true)
  text('(서명 또는 인)',1100,1480,27,200,'right')
  text(company+' 귀하',620,1620,40,990,'center',true)
  const dataUrl=canvas.toDataURL('image/png')
  return {id:crypto.randomUUID(),name:(demo?'실습용_':'작성본_')+'사직서_'+e.employeeNumber+'_'+end+'.png',
    type:'image/png',dataUrl,size:atob(dataUrl.split(',')[1]).length,uploadedAt:new Date().toISOString()}
}
