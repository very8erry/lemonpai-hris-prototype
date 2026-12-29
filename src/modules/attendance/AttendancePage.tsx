import {TimeBreakdown} from './TimeBreakdownPanel'
import {attendanceView} from './attendanceView'
import type {PolicyContext} from '../payroll/policyRegistry'
import type {CalendarEvent} from '../operations/operations'
import { NativeSelect } from '../../components/ui/native-select'
import { Input } from '../../components/ui/input'
import { Button } from '../../components/ui/button'
import {MonthPicker} from '../../components/MonthPicker'
import {MemoProvider,MemoReference} from '../../components/MemoReference'
import {MemoReconciliationCell} from './MemoReconciliationCell'
import {attendanceDayLabel} from './timeRules'
import {DownloadActions} from '../../components/DownloadActions'
import {HistorySkeleton} from '../../components/HistorySkeleton'
import {useHistorySync} from '../../components/HistorySyncContext'
import { useEffect, useMemo, useState } from 'react'
import type { AnnualLeaveLedger, AttendanceDailyRecord, AttendanceMonthlySummary, EmployeeView, LeaveCase } from '../../domain/types'
import type { PayrollService } from '../payroll/payrollService'

import { attendanceFields, AttendanceBatchEditor, AttendanceEditor, AttendanceCalendar, LeaveCaseEditor } from './AttendanceTools'

import {columns,attendanceIssue,attendanceRows,exportTable} from './attendanceFiles'
import {PersonalDetail} from '../payroll/PayrollTools'
import {OfficePanel} from '../entitlements/OfficePanel'
import {AnnualLeavePanel} from './AnnualLeavePanel'
import {ScrollTable} from '../../components/ScrollTable'

type AttendanceView = 'summary' | 'leave' | 'rest'

type Filters = {
  query: string
  org: string
  grade: string
  employeeId: string
  from: string
  to: string
}

function moneyHours(v:number){return Number.isInteger(v)?String(v):v.toFixed(1)}

const COMPACT_ATTENDANCE_HEADERS = new Set([
  '귀속월','사번','성명','팀','직급',
  '소정시간','실근로시간','연장시간','야간시간','휴일시간','휴가일수','결근시간','지각분','조퇴분',
])
const ATTENDANCE_FIELD_BY_HEADER: Record<string, keyof typeof attendanceFields> = {
  소정시간: 'scheduledHours',
  실근로시간: 'workedHours',
  연장시간: 'overtimeHours',
  야간시간: 'nightHours',
  휴일시간: 'holidayHours',
  휴가일수: 'leaveDays',
  결근시간: 'absenceHours',
  지각분: 'lateMinutes',
  조퇴분: 'earlyLeaveMinutes',
}

export function AttendancePage({service,employees,readOnly=false}:{service:PayrollService;employees:EmployeeView[];readOnly?:boolean}){
  const {historyReady,currentPeriod}=useHistorySync()
  const today=new Date(); const currentMonth=`${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}`
  const activePeriod=currentPeriod||currentMonth
  const [compactView,setCompactView]=useState(true)
  const [calculationContext,setCalculationContext]=useState<{ctx:PolicyContext;events:CalendarEvent[]}|null>(null)
  useEffect(()=>{let active=true;void Promise.all([service.policyContext(),service.operations()]).then(([ctx,ops])=>{if(active)setCalculationContext({ctx,events:ops.calendarEvents})}).catch(e=>setError(e.message));return()=>{active=false}},[service])
  const [payDates,setPayDates]=useState<Record<string,string>>({})
  const [closed,setClosed]=useState(false),[cases,setCases]=useState<LeaveCase[]>([]),[leaveEditing,setLeaveEditing]=useState<LeaveCase|null>(null)
  const [fileError,setFileError]=useState('')
  const [detail,setDetail]=useState<AttendanceMonthlySummary|null>(null)
  const [editing,setEditing]=useState<AttendanceMonthlySummary|null>(null)
  const [batch,setBatch]=useState(false)
  const [calendar,setCalendar]=useState(false)
  const refresh=async()=>{setDaily(await service.dailyAttendance());setRows(await service.attendance());setLeave(await service.annualLeave());setCases(await service.leaveCases());setPayDates(Object.fromEntries((await service.runs()).map(r=>[r.period,r.payDate])))}
  const [view,setView]=useState<AttendanceView>('summary')
  const [rows,setRows]=useState<AttendanceMonthlySummary[]>([]),[daily,setDaily]=useState<AttendanceDailyRecord[]>([])
  const [leave,setLeave]=useState<AnnualLeaveLedger[]>([])
  const [loading,setLoading]=useState(true)
  const [error,setError]=useState('')
  const [filters,setFilters]=useState<Filters>({query:'',org:'ALL',grade:'ALL',employeeId:'ALL',from:currentMonth,to:currentMonth})

  const [applied,setApplied]=useState(filters)
  const closeMonth=applied.to
  useEffect(()=>{let active=true;setClosed(false);void service.isAttendanceClosed(closeMonth).then(v=>{if(active)setClosed(v)});return()=>{active=false}},[service,closeMonth])
  const editLeave=(employeeId:string,period:string)=>{
    const row=cases.find(l=>l.employmentId===employeeId&&l.startDate<=`${period}-31`&&(!l.endDate||l.endDate>=`${period}-01`))
    setLeaveEditing(row??{id:`LC-${crypto.randomUUID()}`,employmentId:employeeId,kind:'UNCLASSIFIED',startDate:`${period}-01`,endDate:null,companyPayRate:0,pensionExceptionApproved:false,healthDeferred:false,healthPremiumOverride:null,employmentBaseOverride:null,benefitAmount:0,averageWageExcluded:false,yearEndNote:'',note:'',updatedAt:''})
  }
  useEffect(()=>{let active=true; void Promise.all([service.attendance(),service.annualLeave(),service.leaveCases(),service.runs(),service.dailyAttendance()]).then(([a,l,c,runs,daily])=>{if(!active)return;setDaily(daily);setRows(a);setLeave(l);setCases(c);setPayDates(Object.fromEntries(runs.map(r=>[r.period,r.payDate])));setLoading(false)}).catch(err=>{if(!active)return;setError(err instanceof Error?err.message:'근태 데이터를 불러오지 못했습니다.');setLoading(false)});return()=>{active=false}},[service])

  const orgs=useMemo(()=>[...new Set(employees.map(e=>e.organizationName))].sort(),[employees])
  const grades=useMemo(()=>[...new Set(employees.map(e=>e.grade))].sort(),[employees])
  const employeeMap=useMemo(()=>new Map(employees.map(e=>[e.employmentId,e])),[employees])
  const filtered=useMemo(()=>rows.filter(r=>{
    const e=employeeMap.get(r.employmentId)
    if(!e) return false
    if(applied.query&&!`${e.name} ${e.employeeNumber}`.toLowerCase().includes(applied.query.trim().toLowerCase()))return false
    if(applied.org!=='ALL' && r.organizationNameSnapshot!==applied.org) return false
    if(applied.grade!=='ALL' && r.gradeSnapshot!==applied.grade) return false
    if(applied.employeeId!=='ALL' && r.employmentId!==applied.employeeId) return false
    if(r.period<applied.from || r.period>applied.to) return false
    return true
  }),[rows,employeeMap,applied])
  const leaveYear=Number(applied.to.slice(0,4))
  const filteredLeave=useMemo(()=>leave.filter(r=>{
    const e=employeeMap.get(r.employmentId)
    if(!e || r.year!==leaveYear || applied.query&&!(e.name+' '+e.employeeNumber).toLowerCase().includes(applied.query.trim().toLowerCase())) return false
    if(applied.org!=='ALL' && e.organizationName!==applied.org) return false
    if(applied.grade!=='ALL' && e.grade!==applied.grade) return false
    if(applied.employeeId!=='ALL' && r.employmentId!==applied.employeeId) return false
    return true
  }),[leave,leaveYear,employeeMap,applied])

  const displayMap=useMemo(()=>{if(!calculationContext)return new Map<string,AttendanceMonthlySummary>();const {ctx,events}=calculationContext;const dailyByEmployee=new Map<string,AttendanceDailyRecord[]>();for(const d of daily){const list=dailyByEmployee.get(d.employmentId)??[];list.push(d);dailyByEmployee.set(d.employmentId,list)}return new Map(filtered.map(r=>{const e=employeeMap.get(r.employmentId)!,setting=ctx.settings.find(s=>s.employmentId===r.employmentId);return [r.id,attendanceView(r,e,setting,ctx.schedules.find(s=>s.id===setting?.workScheduleId),dailyByEmployee.get(r.employmentId)??[],events)]}))},[filtered,calculationContext,daily,employeeMap])
  const displayColumns=!readOnly?columns:[...columns,'회사 지급비율','연금 처리','건보 처리','건보 고지액','고용보험 신고보수','연말정산']
  const displayRows=(data:AttendanceMonthlySummary[])=>attendanceRows(data.map(r=>displayMap.get(r.id)??r),employees,cases,payDates).map((values,index)=>{
    if(!readOnly)return values
    const r=data[index],l=cases.find(l=>l.employmentId===r.employmentId&&l.startDate<=`${r.period}-31`&&(!l.endDate||l.endDate>=`${r.period}-01`))
    return [...values,l?`${l.companyPayRate*100}%`:'—',l?.pensionExceptionApproved?'납부예외 승인':l?'일반 부과':'—',l?.healthDeferred?'고지 유예':l?'일반 부과':'—',l?.healthPremiumOverride??'—',l?.employmentBaseOverride??'—',l?.yearEndNote??'—']
  })
  const visibleColIndices=useMemo(()=>displayColumns.map((h,i)=>({h,i})).filter(({h})=>!compactView||COMPACT_ATTENDANCE_HEADERS.has(h)),[displayColumns,compactView])
  const needsHistory=!historyReady&&applied.from<activePeriod
  const firstTotalIdx=visibleColIndices.findIndex(({h})=>h in ATTENDANCE_FIELD_BY_HEADER)
  if(loading) return <section><div className="pageTitle"><div><h2>근태</h2><p>근태 데이터를 불러오는 중입니다.</p></div></div></section>
  if(error) return <section><div className="pageTitle"><div><h2>근태</h2><p>{error}</p></div></div></section>

  return <MemoProvider attendance={rows} service={service}><section>
    <div className="pageTitle"><div><h2>{readOnly?'급여 대조용 근태 조회':'근태'}</h2></div>{readOnly
      ? <small>조회 전용 · 등록, 수정, 확정 및 마감은 근태 메뉴에서 진행하세요.</small>
      : <div className="pageActions"><Button onClick={()=>setBatch(true)}>근태 일괄 수기 수정</Button><Button onClick={()=>setCalendar(true)}>근태 캘린더</Button></div>}</div>
    <div className="moduleTabs"><Button className={view==='summary'?'active':''} onClick={()=>setView('summary')}>근태 조회</Button><Button className={view==='leave'?'active':''} onClick={()=>setView('leave')}>연차</Button><Button className={view==='rest'?'active':''} onClick={()=>setView('rest')}>휴무</Button></div>
    <div className="filters attendanceFilters"><Input aria-label="근태 이름 검색" placeholder="이름 / 사번 검색" value={filters.query} onChange={e=>{setFilters(v=>({...v,query:e.target.value}));setApplied(v=>({...v,query:e.target.value}))}}/>
      <NativeSelect value={filters.org} onChange={e=>setFilters(v=>({...v,org:e.target.value}))}><option value="ALL">전체 팀</option>{orgs.map(v=><option key={v}>{v}</option>)}</NativeSelect>
      <NativeSelect value={filters.grade} onChange={e=>setFilters(v=>({...v,grade:e.target.value}))}><option value="ALL">전체 직급</option>{grades.map(v=><option key={v}>{v}</option>)}</NativeSelect>
      <NativeSelect value={filters.employeeId} onChange={e=>setFilters(v=>({...v,employeeId:e.target.value}))}><option value="ALL">전체 개인</option>{employees.map(e=><option key={e.employmentId} value={e.employmentId}>{e.name} ({e.employeeNumber})</option>)}</NativeSelect>
      <span className="dateRangeGroup" role="group" aria-label="조회 기간">
      <MonthPicker value={filters.from} onChange={e=>setFilters(v=>({...v,from:e.target.value}))}/>
      <span className="rangeMark">~</span>
      <MonthPicker value={filters.to} onChange={e=>setFilters(v=>({...v,to:e.target.value}))}/>
      </span><Button onClick={()=>{if(!filters.from||!filters.to||filters.from>filters.to){setFileError('조회 기간을 확인하세요.');return}setApplied({...filters});setFileError('')}}>조회</Button>
    </div>
    {view==='summary'&&<><div className="payrollActions"><DownloadActions name={'근태_조회목록'} headers={displayColumns} rows={displayRows(filtered)} label="근태 다운로드"/>{!readOnly&&<Button disabled={closed||needsHistory} title={`${closeMonth} 근태 마감`} onClick={()=>void service.closeAttendance(closeMonth).then(async()=>{setClosed(true);await refresh()}).catch(e=>setFileError(e.message))}>{closeMonth} {closed?'근태 마감 완료':'근태 마감'}</Button>}<Button aria-pressed={!compactView} onClick={()=>setCompactView(v=>!v)}>{compactView?`전체 ${displayColumns.length}컬럼 보기`:`간편 보기 (${COMPACT_ATTENDANCE_HEADERS.size}컬럼)`}</Button><span>{needsHistory?'과거 이력 동기화 중':<>전체 {filtered.length}건</>}</span></div>{fileError&&<p role="alert">{fileError}</p>}{needsHistory?<HistorySkeleton variant="panel" label={`${applied.from} ~ ${applied.to} 과거 근태 이력을 동기화하고 있습니다…`}/>:<div className="attendanceTable"><ScrollTable><table key={compactView?'compact':'full'}><thead><tr>{visibleColIndices.map(({h})=><th key={h}>{h}</th>)}<th className={readOnly?undefined:'attendanceManage'}>{readOnly?'확정 상태':'관리'}</th>{!readOnly&&<th className="attendanceLeave">휴직 등록·수정</th>}<th>상태(이슈포함)</th><th>메모 반영 검토</th></tr></thead><tbody>{filtered.map(r=>{const viewRow=displayMap.get(r.id)??r;const values=displayRows([r])[0];return <tr className={r.confirmedAt?'confirmedRow':''} key={r.id} tabIndex={0} onClick={()=>setDetail(r)} onKeyDown={e=>{if(e.key==='Enter')setDetail(r)}}>{visibleColIndices.map(({h,i})=><td key={h}>{values[i]}</td>)}<td className={readOnly?undefined:'attendanceManage'}>{r.confirmedAt?<span className="confirmedMark">확정</span>:readOnly?'미확정':<><Button onClick={e=>{e.stopPropagation();setEditing(r)}}>수정</Button><Button onClick={e=>{e.stopPropagation();if(window.confirm('확정 후 해당 월의 근태와 일별 기록을 수정할 수 없습니다. 확정하시겠습니까?'))void service.confirmRecords('attendance',[r.id]).then(refresh).catch(e=>setFileError(e.message))}}>확정</Button></>}</td>{!readOnly&&<td className="attendanceLeave"><Button disabled={!!r.confirmedAt} onClick={e=>{e.stopPropagation();editLeave(r.employmentId,r.period)}}>휴직 등록·수정</Button></td>}<td className={attendanceIssue(r)==='정상'?'issueNormal':'issueWarning'}>{<MemoReference employmentId={r.employmentId} period={r.period} state/>}</td><td onClick={e=>e.stopPropagation()}><MemoReconciliationCell summary={viewRow} daily={daily} employeeName={employeeMap.get(r.employmentId)?.name}/></td></tr>})}</tbody><tfoot><tr><td colSpan={Math.max(1,firstTotalIdx)}>총 {new Set(filtered.map(r=>r.employmentId)).size}명</td>{visibleColIndices.slice(Math.max(0,firstTotalIdx)).map(({h})=>{const fk=ATTENDANCE_FIELD_BY_HEADER[h];return <td key={h}>{fk?moneyHours(filtered.reduce((sum,r)=>sum+r[fk],0)):''}</td>})}<td colSpan={!readOnly?4:3}/></tr></tfoot></table></ScrollTable></div>}</>}
    {view!=='summary'&&<OfficePanel readOnly={readOnly} key={view} service={service} year={leaveYear} rows={view==='leave'?filteredLeave:undefined} employees={employees.filter(e=>(applied.org==='ALL'||e.organizationName===applied.org)&&(applied.grade==='ALL'||e.grade===applied.grade)&&(applied.employeeId==='ALL'||applied.employeeId===e.employmentId)&&(!applied.query||(e.name+' '+e.employeeNumber).toLowerCase().includes(applied.query.trim().toLowerCase())))} onChanged={refresh}/>}
    {view==='leave'&&<AnnualLeavePanel readOnly={readOnly} rows={filteredLeave} employees={employees} service={service} onChanged={refresh}/>}
    {!readOnly&&leaveEditing&&<LeaveCaseEditor employees={employees} service={service} initial={leaveEditing} onClose={()=>setLeaveEditing(null)} onChanged={refresh}/>}
    {detail&&<PersonalDetail summary={<TimeBreakdown basis={displayMap.get(detail.id)?.basis}/>} title={`${employeeMap.get(detail.employmentId)?.name} · ${detail.period} 근태 상세`} values={Object.fromEntries(columns.map((h,i)=>[h,displayRows([detail])[0][i]]))} onClose={()=>setDetail(null)} onEdit={readOnly||detail.confirmedAt?undefined:()=>{setEditing(detail);setDetail(null)}}>{(displayMap.get(detail.id)?.basis?.warnings??[]).map((w,i)=><p key={i} className="attendanceWarning">{w}</p>)}<h4>일별 근태 상세</h4><p className="sectionNote">{daily.some(r=>r.employmentId===detail.employmentId&&r.workDate.startsWith(detail.period))?'일별 원천 기록이 있는 월입니다. 일별 수정 시 월 집계와 급여 검증 상태를 함께 갱신합니다.':'과거 월 요약 원천 · 일별 기록이 없는 기존 월 집계 자료입니다. 일별 이력을 임의 생성하지 않습니다.'}</p><ScrollTable><table><thead><tr><th>날짜</th><th>근태 / 유급·무급</th><th>기타메모</th><th>파일첨부</th></tr></thead><tbody>{daily.filter(r=>r.employmentId===detail.employmentId&&r.workDate.startsWith(detail.period)).map(r=><tr key={r.id}><td>{r.workDate}</td><td>{attendanceDayLabel({...r,note:undefined})}</td><td>{r.note??''}</td><td>{r.attachments?.map(f=><a key={f.id} href={f.dataUrl} download={f.name}>{f.name}</a>)}</td></tr>)}</tbody></table></ScrollTable></PersonalDetail>}
    {!readOnly&&editing&&<AttendanceEditor employees={employees} service={service} onChanged={refresh} row={editing} onClose={()=>setEditing(null)} onSave={async(r)=>{await service.saveAttendanceBatch([r],[],r.editReason??'');await refresh();setEditing(null)}}/>}
    {!readOnly&&batch&&<AttendanceBatchEditor service={service} rows={filtered.filter(r=>!r.confirmedAt)} employees={employees} onClose={()=>setBatch(false)} onSave={async(next,reason)=>{await service.saveAttendanceBatch(next,[],reason);await refresh();setBatch(false)}}/>}
    {!readOnly&&calendar&&<AttendanceCalendar employees={employees} service={service} onClose={()=>setCalendar(false)} onSaved={refresh}/>}
  </section></MemoProvider>
}

