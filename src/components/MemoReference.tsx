import { Button } from './ui/button'
import {createContext,useContext,useState,type ReactNode} from 'react'
import type {AttendanceMonthlySummary,AttendanceDailyRecord} from '../domain/types'
import type {PayrollService} from '../modules/payroll/payrollService'
import {attendanceIssue} from '../modules/attendance/attendanceFiles'
import {compactIssueItems,groupMemoDailyRecords} from '../modules/attendance/memoGrouping'
const MemoContext=createContext<{attendance:AttendanceMonthlySummary[];service:PayrollService}|null>(null)
export function MemoProvider({attendance,service,children}:{attendance:AttendanceMonthlySummary[];service:PayrollService;children:ReactNode}){return <MemoContext.Provider value={{attendance,service}}>{children}</MemoContext.Provider>}
function buildIssueLines(summary:AttendanceMonthlySummary|undefined):string[]{
 if(!summary)return []
 const gap=summary.basis?.unpaidShortfallHours??Math.max(0,summary.scheduledHours-(Math.max(0,summary.workedHours-(summary.overtimeHours??0)-(summary.holidayHours??0))+Math.max(summary.paidCreditHours??0,summary.leaveDays*8)))
 return [
  gap>0?`소정시간 ${gap.toFixed(1)}시간 미달`:'',
  summary.absenceHours?`결근 ${summary.absenceHours}시간`:'',
  summary.lateMinutes?`지각 ${summary.lateMinutes}분`:'',
  summary.earlyLeaveMinutes?`조퇴 ${summary.earlyLeaveMinutes}분`:'',
  ...compactIssueItems(summary.issueNote??''),
 ].filter(Boolean)
}
export function MemoReference({employmentId,period,payrollMemo='',state=false}:{employmentId:string;period:string;payrollMemo?:string;state?:boolean}){
 const context=useContext(MemoContext),summary=context?.attendance.find(r=>r.employmentId===employmentId&&r.period===period),issue=summary?attendanceIssue(summary):'정상';const present=issue!=='정상'||!!payrollMemo.trim();
 const issueLines=buildIssueLines(summary);
 const [popup,setPopup]=useState<{x:number;y:number}|null>(null),[daily,setDaily]=useState<AttendanceDailyRecord[]>([]),[loading,setLoading]=useState(false),[error,setError]=useState('');
 if(!present)return <>{state?'정상':'—'}</>;
 const groupedDaily=groupMemoDailyRecords(daily);
 return <><Button type="button" className="memoReference" onClick={e=>{e.stopPropagation();setPopup({x:Math.max(12,Math.min(e.clientX,window.innerWidth-440)),y:Math.max(12,Math.min(e.clientY,window.innerHeight-420))});setLoading(true);setError('');void context?.service.dailyAttendance().then(rows=>setDaily(rows.filter(r=>r.employmentId===employmentId&&r.workDate.startsWith(period)&&(r.note||r.attachments?.length)))).catch(e=>setError(e.message)).finally(()=>setLoading(false))}}>기타메모참조</Button>{popup&&<div className="memoScrim" onClick={e=>{e.stopPropagation();setPopup(null)}}><div role="dialog" aria-label="기타메모 원본" className="memoContext" style={{left:popup.x,top:popup.y}} onClick={e=>e.stopPropagation()} onKeyDown={e=>{if(e.key==='Escape')setPopup(null)}} tabIndex={0}><div className="memoHead"><strong>{period} · 기타메모 원본</strong><Button type="button" onClick={()=>setPopup(null)}>닫기</Button></div>{issueLines.length>0&&<div className="memoSection"><strong>상태·이슈</strong><ul className="memoIssueList">{issueLines.map((line,i)=><li key={i}>{line}</li>)}</ul></div>}{payrollMemo&&<div className="memoSection"><strong>급여 메모</strong><p>{payrollMemo}</p></div>}{loading?<p>원본 불러오는 중</p>:groupedDaily.map(g=><div className="memoDay" key={g.key}><div className="memoDayHead"><strong>{g.dateLabel}</strong><span className="memoDayMeta">{g.dayCount>1&&<span className="memoDayCount">{g.dayCount}일</span>}<span className={`memoPayTag ${g.payTreatment==='UNPAID'?'unpaid':g.payTreatment==='BENEFIT'?'benefit':'paid'}`}>{g.payLabel}</span></span></div><p>{g.note}</p>{g.attachments.map(a=><a key={a.id} href={a.dataUrl} download={a.name}>{a.name}</a>)}</div>)}{error&&<p role="alert">{error}</p>}</div></div>}</>
}
