import type {CalendarEvent} from './operations'

// Normalize generated plans on read. Preserve user schedules, evidence and completion history.
function generated(e:CalendarEvent){
  const w=e.work
  return w && !w.manual && !w.urgent && !w.deletedAt && !e.supersededBy &&
    !['완료','취소'].includes(w.status) && !w.stages.some(s=>s.manual) &&
    (w.history??[]).every(h=>h.reason.endsWith('기준 더미 업무 정상 처리·완료')||
      ['지급 주간 검토·월말 근태 대조 일정 갱신','구형 12월 실습 급여를 지급일 포함 5일 이내로 재배치',
       '급여 지급일·회사휴무 기준 변경에 따른 미완료 자동 단계 갱신'].includes(h.reason))
}

export function schedulePurpose(e:CalendarEvent):CalendarEvent{
  const w=e.work
  if(!w || !generated(e))return e
  const id=w.templateId
  const pay=id==='PAYROLL'
  const exit=id==='EXIT'
  const jan=id==='ANNUAL-1-0' && w.period==='2027-01' && e.startDate==='2027-01-15' && e.endDate==='2027-01-31'
  const education=id==='DOC-NOTICE-STAFF-MATERIAL-202610-09'
  if(!pay&&!exit&&!jan&&!education)return e
  const i=pay?1:0
  const first=w.stages[i]
  if(!first)return e
  if(pay||exit){
    if(first.title!==(pay?'내부 검증·수당·공제·인사변동':'원천·적용조건 확인')||first.status!=='예정')return e
    const next=structuredClone(e)
    const s=next.work!.stages[i]
    s.title=pay?'내부 검증·증빙 및 미확정 항목 확인':'퇴직정산 전 증빙·미확정 항목 확인'
    s.materials=pay?'근태 승인 내역, 입퇴사·휴직 자료, 수당·공제 증빙':'퇴직사유 증빙, 마지막 근무일·사직일, 임금·연차·퇴직연금 내역'
    s.todo=s.materials+' 대조 후 적용 대상과 금액을 확인합니다. 누락 자료를 보완하고 미확정 항목을 정리합니다.'
    if(exit&&s.checks.length===1)s.checks[0].label='퇴직사유와 근무 종료일 대조'
    s.checks.push(...['개인별 첨부·적용 대상 대조','미확정 항목 보완 및 검토 완료'].map((label,n)=>({id:s.id+'-pre-'+n,label,required:true,done:false})))
    const after=next.work!.stages[pay?9:2]
    if(after&&after.status==='예정')after.todo=pay?'지급 결과와 개별 명세서를 대조한 뒤 교부하고 오류·누락을 안내합니다.':'정산 결과와 신고 내역을 대조한 뒤 당사자에게 결과와 후속 절차를 안내합니다.'
    return next
  }
  if(w.stages.length!==3)return e
  if(jan && first.title.startsWith('국세청 간소화 개통') && w.stages.every(s=>s.status==='예정')){
    const next=structuredClone(e)
    next.startDate='2027-01-12'
    next.work!.rule={...w.rule,basis:'국세청 2026년 귀속 일괄제공 서비스 · 명단 등록 1/14까지, 동의 1/19까지, 수령 1/20~22',url:'https://b.nts.go.kr/nts/na/ntt/selectNttInfo.do?bbsId=1028&mi=2201&nttSn=1356610',checkedAt:'2026-12-28'}
    const plan=[
      ['일괄제공 등록 명단 변동분 최종 확인','12','14'],
      ['근로자 동의 여부 확인·미동의자 개별 제출 안내','15','19'],
      ['일괄제공 자료 수령(20~22일)·전근무지 및 공제 증빙 보완','20','31'],
    ]
    next.work!.stages.forEach((s,n)=>{
      const [title,a,b]=plan[n]
      s.title=s.todo=title
      s.startDate=w.period+'-'+a
      s.endDate=w.period+'-'+b
      s.kind=n===1?'직원 통보':'내부 작업'
      s.evidenceRequired=n===1
      if(s.checks.length===1)s.checks[0].label=title
    })
    return next
  }
  if(education && first.title==='본문·첨부와 적용대상 확인' &&
    w.stages.every(s=>s.startDate===w.period+'-01'&&s.endDate===w.period+'-28')){
    const next=structuredClone(e)
    const labels=['퇴직연금 가입자·교육자료 대조','제도별 교육내용 검토','가입자 교육 안내·이수 확인']
    next.work!.stages.forEach((s,n)=>{
      s.title=s.todo=labels[n]
      s.startDate=s.endDate=s.completedAt?.slice(0,10)||w.period+'-'+[11,18,22][n]
      if(s.checks.length===1)s.checks[0].label=s.title
    })
    next.startDate=next.work!.stages[0].startDate
    next.endDate=next.work!.stages[2].endDate
    return next
  }
  return e
}

export function schedulePlans(events:CalendarEvent[]){
  const payroll=new Set(events.filter(e=>e.work?.templateId==='PAYROLL'&&!e.work.deletedAt&&!e.supersededBy&&
    e.work.status!=='취소'&&e.work.stages.some(s=>s.title==='급여명세서 교부')).map(e=>e.work!.period))
  return events.filter(e=>!(e.work?.templateId==='DOC-NOTICE-STAFF-MATERIAL-202610-03' &&
    generated(e)&&payroll.has(e.work.period)&&e.work.stages[0]?.title==='본문·첨부와 적용대상 확인')).map(schedulePurpose)
}
