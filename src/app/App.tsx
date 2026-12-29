import {Simulation} from '../modules/simulation/Simulation'
import {HistorySyncContext, type HistoryProgress} from '../components/HistorySyncContext'
import {lazy,Suspense} from 'react'
import {ClipboardCheck, FileSignature, Radar} from 'lucide-react'
import {RegulatoryTrackerPage} from '../modules/operations/RegulatoryTrackerPage'
import {loadTrackerState,unreadTrackerNotices} from '../modules/operations/regulatoryTracker'
import {EnterpriseAtsPage} from '../modules/recruiting/EnterpriseAtsPage'
import {ResetScopeDialog} from './ResetScopeDialog'
import {EmployeeIssueBoard} from './EmployeeIssueBoard'
import {AnnualBoard} from '../modules/entitlements/AnnualBoard'
import {WorkSchedulePage} from '../modules/operations/WorkSchedulePage'
import {describeAudit} from './auditDescription'
import {NoticeBoard} from '../modules/operations/WorkRulesPanel'
import { LayoutDashboard, Users, CalendarDays, Wallet, HardHat, Building2, ScrollText, BriefcaseBusiness, HeartHandshake, PanelLeft, FlaskConical, CircleUserRound, ChevronRight, type LucideIcon } from 'lucide-react'
import { Card } from '../components/ui/card'
import { Input } from '../components/ui/input'
import { NativeSelect } from '../components/ui/native-select'
import { Button } from '../components/ui/button'
import {WelfarePanel} from '../modules/operations/OperationsPanels'
import {EmployeeRegistrationModal} from '../modules/core-hr/EmployeeRegistration'
import {RecruitingPage} from '../modules/recruiting/RecruitingPage'
import {TableControls} from '../components/TableControls'
import {ScrollTable} from '../components/ScrollTable'
import { useEffect, useMemo, useState } from 'react'
import type { AuditLog, Company, EmployeeView, Organization } from '../domain/types'
import { IndexedDbHrRepository } from '../infrastructure/db/indexedDb'
import { EmployeeDetail } from '../modules/core-hr/EmployeeDetail'
import { statusLabel } from '../modules/core-hr/labels'
import { HrService } from '../modules/core-hr/hrService'
import { DailyWorkerPage } from '../modules/payroll/DailyWorkerPage'
import { PayrollPage } from '../modules/payroll/PayrollPage'
import { PayrollService } from '../modules/payroll/payrollService'
import type { LeaveCase } from '../domain/types'
import { leaveLabels } from '../modules/attendance/AttendanceTools'
import { DataToolbar } from './DataToolbar'
import {SearchSelect} from '../components/SearchSelect'
import {seoulDate} from '../modules/payroll/companyInfo'
import {CompanyInfoPage} from '../modules/payroll/CompanyInfoPage'
import {OperationsDashboard} from './OperationsDashboard'
import { BUILD_VERSION } from './version'

const ContractsPage=lazy(()=>import('../modules/contracts/ContractsPage').then(m=>({default:m.ContractsPage})))
const PerformancePage=lazy(()=>import('../modules/performance/PerformancePage').then(m=>({default:m.PerformancePage})))
const repository = new IndexedDbHrRepository()
const service = new HrService(repository)
const payrollService = new PayrollService(repository)

type View = 'simulation' | 'contracts' | 'performance' | 'dashboard' | 'employees' | 'audit' | 'attendance' | 'payroll' | 'daily' | 'company' | 'regulatoryTracker' | 'recruiting' | 'recruitingLocal' | 'welfare' | 'notices' | 'workSchedule' | 'annualBoard' | 'issues'

export default function App() {
  const [leaveCases,setLeaveCases]=useState<LeaveCase[]>([])
  const [ready,setReady]=useState(false)
  const [readyService,setReadyService]=useState<PayrollService|null>(null)
  const [historyReady,setHistoryReady]=useState(false)
  const [currentPeriod,setCurrentPeriod]=useState(()=>seoulDate().slice(0,7))
  const [historyProgress,setHistoryProgress]=useState<HistoryProgress|null>(null)
  const [initStage,setInitStage]=useState('워크스페이스 연결 확인')
  const [initError,setInitError]=useState('')
  const [contractDoc, setContractDoc]=useState('')
  const [contractEmployee, setContractEmployee]=useState('')
  const [view,setView]=useState<View>('dashboard')
  const [sidebarOpen,setSidebarOpen]=useState(false)
  useEffect(()=>setSidebarOpen(false),[view])
  const [company,setCompany]=useState<Company|null>(null)
  const [showRegister,setShowRegister]=useState(false)
  const [employees,setEmployees]=useState<EmployeeView[]>([])
  const [organizations,setOrganizations]=useState<Organization[]>([])
  const [auditLogs,setAuditLogs]=useState<AuditLog[]>([])
  const [selectedId,setSelectedId]=useState<string|null>(null)
  const [notice,setNotice]=useState('')
  const [dataRevision,setDataRevision]=useState(0)
  const [resetOpen,setResetOpen]=useState(false)
  const [trackerUnread,setTrackerUnread]=useState(()=>unreadTrackerNotices(loadTrackerState()).length)
  useEffect(()=>{const sync=()=>setTrackerUnread(unreadTrackerNotices(loadTrackerState()).length);window.addEventListener('regulatory-tracker-changed',sync);return()=>window.removeEventListener('regulatory-tracker-changed',sync)},[])

  const refresh=async()=>{
    const [c,e,o,al]=await Promise.all([service.company(),service.employees(),service.organizations(),service.auditLogs()])
    setLeaveCases(await payrollService.leaveCases());setCompany(c); setEmployees(e); setOrganizations(o); setAuditLogs(al)
  }

  const startBackgroundHistory=async()=>{
    setHistoryReady(false)
    setHistoryProgress({completed:0,total:46,label:'과거 21개월 이력·전체 집계 준비'})
    try{
      await payrollService.ensureDemoHistory(progress=>setHistoryProgress(progress))
      await refresh()
      setHistoryReady(true)
      setHistoryProgress(null)
      setDataRevision(v=>v+1)
    }catch(err){
      setHistoryProgress(null)
      setNotice(err instanceof Error?`과거 이력 동기화 오류: ${err.message}`:'과거 이력 동기화 중 오류가 발생했습니다.')
    }
  }

  useEffect(()=>{
    let active=true
    setReady(false);setInitError('');setHistoryReady(false);setHistoryProgress(null)
    const timeout=new Promise<never>((_,reject)=>window.setTimeout(()=>reject(new Error('초기화가 600초 이상 완료되지 않았습니다. IndexedDB 연결 또는 마이그레이션 상태를 확인해야 합니다.')),600000))
    void Promise.race([(async()=>{
      setInitStage('데이터베이스 초기화 및 원장 연결')
      await service.initialize()
      setInitStage('최근 월 급여·근태 및 샘플 계약서 준비')
      const boot=await payrollService.ensureRecentDemoReady()
      setInitStage('화면 데이터 불러오는 중')
      await refresh()
      return boot
    })(),timeout]).then((boot)=>{
      if(!active)return
      setCurrentPeriod(boot.currentPeriod)
      setHistoryReady(boot.historyReady)
      setReadyService(payrollService)
      setReady(true)
      if(!boot.historyReady){
        void startBackgroundHistory()
      }
    }).catch(err=>{if(active)setInitError(err instanceof Error?err.message:'초기화 중 오류가 발생했습니다.')})
    return()=>{active=false}
  },[payrollService])

  useEffect(()=>{if(!ready)return;let lastDate=seoulDate();const timer=window.setInterval(()=>{const date=seoulDate();if(date===lastDate)return;lastDate=date;void payrollService.ensureDemoHistory().then(refresh).then(()=>setDataRevision(v=>v+1)).catch(e=>setNotice(e.message))},60000);return()=>clearInterval(timer)},[ready])
  const summary=useMemo(()=>HrService.summary(employees),[employees])
  const selected=employees.find(e=>e.employmentId===selectedId)??null
  const resetDemo=async()=>setResetOpen(true)

  const expectedBuild = new URLSearchParams(window.location.search).get('expectedBuild')
  if(expectedBuild && expectedBuild!==BUILD_VERSION) return <div className="loadingError"><h2>다른 버전 서버가 실행 중입니다</h2><p>브라우저가 Build {BUILD_VERSION}이 아닌 {expectedBuild} 실행을 기대하고 있습니다. 기존 Vite 서버를 종료하고 이 버전을 다시 실행하세요.</p></div>
  if(initError) return <div className="loadingError"><h2>초기화에 실패했습니다</h2><p>{initError}</p><Button onClick={()=>window.location.reload()}>다시 시도</Button></div>
  if(!ready||readyService!==payrollService) return <div className="loading bootLoading" role="status" aria-live="polite">
    <div className="bootCard">
      <div className="bootBrand"><span className="brandMark">HR</span><div><strong>lemonpAI</strong><small>인사 통합 운영 워크스페이스 · Build {BUILD_VERSION}</small></div></div>
      <h2>최근 월 워크스페이스를 준비하고 있습니다</h2>
      <p>{initStage}… 과거 21개월 이력과 전체 합계는 진입 후 백그라운드에서 정확히 계산해 표시합니다.</p>
      <div className="bootProgressTrack" aria-hidden="true"><div className="bootProgressBar"/></div>
      <div className="bootSteps"><span>1. 원장 연결</span><span>2. 최근 월 즉시 진입</span><span>3. 과거 집계 동기화</span></div>
    </div>
  </div>

  return <HistorySyncContext.Provider value={{historyReady,currentPeriod,historyProgress}}><div className="shell">{resetOpen&&<ResetScopeDialog service={service} onResetAll={async()=>{setHistoryReady(false);await service.resetDemo();await payrollService.ensureDemoHistory();await service.rebuildPolicyDemo("2025-01",seoulDate().slice(0,7),true);setHistoryReady(true)}} onClose={()=>setResetOpen(false)} onChanged={async m=>{await refresh();setDataRevision(v=>v+1);setSelectedId(null);setNotice(m)}}/>}
    <TableControls/>{sidebarOpen&&<button className="mobileSidebarScrim" aria-label="메뉴 닫기" onClick={()=>setSidebarOpen(false)}/>}<aside className={`sidebar ${sidebarOpen?'isOpen':''}`}>
      <div className="brand"><span className="brandMark">HR</span><div><strong>lemonpAI</strong><small>인사 실습･검토 시스템</small><em className="buildBadge">Build {BUILD_VERSION}</em></div></div>
      <nav aria-label="주요 메뉴"><div className="navGroup">워크스페이스</div>
        <Nav active={view==='dashboard'} onClick={()=>setView('dashboard')}>대시보드</Nav>
        <Nav active={view==='workSchedule'} onClick={()=>setView('workSchedule')}>업무일정</Nav>
        <Nav active={view==='annualBoard'} onClick={()=>setView('annualBoard')}>연간업무관리</Nav>
        <Nav active={view==='issues'} onClick={()=>setView('issues')}>수시업무관리</Nav>
        <Nav active={view==='employees'} onClick={()=>{setView('employees');setSelectedId(null)}}>직원 관리</Nav>
        <Nav active={view==='contracts'} onClick={()=>{setContractEmployee('');setContractDoc('');setView('contracts')}}>서류작성</Nav>
        <Nav active={view==='payroll'||view==='attendance'} onClick={()=>setView('payroll')}>급여</Nav>
        <Nav active={view==='daily'} onClick={()=>setView('daily')}>일용직</Nav>
        <Nav active={view==='company'} onClick={()=>setView('company')}>회사정보</Nav>
        <Nav active={view==='regulatoryTracker'} onClick={()=>setView('regulatoryTracker')} badge={trackerUnread>0?String(trackerUnread):undefined}>업무 변동 추적</Nav>
        <Nav active={view==='audit'} onClick={()=>{setView('audit');void refresh()}}>로그</Nav>
        <Nav active={view==='welfare'} onClick={()=>setView('welfare')}>복지</Nav>
        <div className="navGroup">확장 모듈</div>
        <Nav active={view==='recruiting'} onClick={()=>setView('recruiting')} badge="연계형">채용</Nav>
        <Nav active={view==='recruitingLocal'} onClick={()=>setView('recruitingLocal')} badge="로컬">채용 (로컬)</Nav>
        <Nav active={view==='performance'} onClick={()=>setView('performance')} badge="구조화중">인사평가</Nav>
        <Nav active={view==='simulation'} onClick={()=>setView('simulation')}>시뮬레이션</Nav>
        {['인공지능 실습','인재개발'].map(label=><Button key={label} className="nav disabled" disabled title="다음 개발 단계에서 연결됩니다."><FlaskConical aria-hidden="true"/><span className="navLabel">{label}<span>추후</span></span></Button>)}
      </nav><div className="sidebarFooter"><div><span className="adminAvatar"><CircleUserRound size={18} aria-hidden="true"/></span><div><strong>인사 관리자 모드</strong><small>가상 워크스페이스</small></div><ChevronRight size={14} aria-hidden="true"/></div></div>
    </aside>
    <main className="main">
      <header className="topbar"><div><div className="topbarTitleRow"><Button variant="outline" className="mobileMenuButton" aria-label="메뉴 열기" aria-expanded={sidebarOpen} onClick={()=>setSidebarOpen(true)}><PanelLeft aria-hidden="true"/></Button><h1>{company?.name}</h1>{!historyReady&&<span className="historySyncPill" role="status" aria-live="polite"><span className="historySyncDot" aria-hidden="true"/>과거 이력 집계 중 {historyProgress?`${Math.round((historyProgress.completed/Math.max(1,historyProgress.total))*100)}%`:''}</span>}</div><p>인사 통합 운영 워크스페이스 · 대한민국 · Build {BUILD_VERSION}{!historyReady&&historyProgress?` · ${historyProgress.label}`:''}</p><p className="demoNotice">{company?.demoNotice}</p></div><DataToolbar attendance={view==='attendance'} historyReady={historyReady} employees={employees} hr={service} payroll={payrollService} onImported={async()=>{await refresh();setSelectedId(null);setHistoryReady(true);setHistoryProgress(null);setDataRevision(v=>v+1)}} onNotice={setNotice} onReset={resetDemo}/></header>
      <Simulation view={view} service={payrollService}/>
      {notice&&<div className="toast" role="status">{notice}<Button onClick={()=>setNotice('')}>×</Button></div>}
      {view==='contracts'&&<Suspense fallback={<p>서류 불러오는 중…</p>}><ContractsPage payroll={payrollService} companyName={company?.name??""} key={dataRevision} initial={contractEmployee} companyId={company?.id??''} initialDocument={contractDoc} repo={repository.letters()} employees={employees} openEmployee={id=>{setSelectedId(id);setView('employees')}} onMasterSynced={async(msg)=>{await refresh();setDataRevision(v=>v+1);setNotice(msg)}}/></Suspense>}
      {view==='performance'&&<Suspense fallback={<p>평가 불러오는 중…</p>}><PerformancePage key={dataRevision} repo={repository.performance()} onChanged={refresh}/></Suspense>}
      {view==='dashboard'&&<OperationsDashboard key={dataRevision} employees={employees} service={payrollService} onOpenTracker={()=>setView('regulatoryTracker')}/>} 
      {view==='regulatoryTracker'&&<RegulatoryTrackerPage key={dataRevision}/>}
      {view==='annualBoard'&&<AnnualBoard service={payrollService}/>}
      {view==='issues'&&<EmployeeIssueBoard employees={employees} leaves={leaveCases} today={seoulDate()} service={payrollService}/>}
      {view==='workSchedule'&&<WorkSchedulePage key={dataRevision} service={payrollService}/>}
      {view==='employees'&&!selected&&<EmployeeList onRegister={()=>setShowRegister(true)} leaveCases={leaveCases} employees={employees} onSelect={setSelectedId}/>} 
      {showRegister&&<EmployeeRegistrationModal loadPolicies={async()=>(await payrollService.operations()).policyDocuments} organizations={organizations} onClose={()=>setShowRegister(false)} onSave={async data=>{await service.registerEmployee(data);setShowRegister(false);await refresh()}}/>}
      {view==='employees'&&selected&&<EmployeeDetail payroll={payrollService} letterRepo={repository.letters()} companyId={company?.id??''} openLetters={doc=>{setContractDoc(doc??'');setContractEmployee(selected.employmentId);setView('contracts')}} service={service} employee={selected} employees={employees} organizations={organizations} onBack={()=>setSelectedId(null)} onChanged={async(message)=>{await refresh();setDataRevision(v=>v+1);setNotice(message)}}/>}
      {(view==='payroll'||view==='attendance')&&<PayrollPage attendanceOpen={view==='attendance'} onAttendance={open=>setView(open?'attendance':'payroll')} key={dataRevision} service={payrollService} onNotice={setNotice} employees={employees} organizations={organizations}/>}
      {view==='daily'&&<DailyWorkerPage key={dataRevision} service={payrollService} organizations={organizations} onNotice={setNotice}/>} 
      {view==='company'&&<CompanyInfoPage employees={employees} service={payrollService} onNotice={m=>{void refresh();setNotice(m)}}/>}
      {view==='recruiting'&&<EnterpriseAtsPage key={dataRevision}/>}
      {view==='recruitingLocal'&&<RecruitingPage key={dataRevision} service={payrollService} organizations={organizations} onChanged={refresh} heading="채용 (로컬)"/>}
      {view==='notices'&&<NoticeBoard service={payrollService}/>} {view==='welfare'&&<WelfarePanel service={payrollService} employees={employees}/>} {view==='audit'&&<AuditList rows={auditLogs}/>} 
    </main>
  </div></HistorySyncContext.Provider>
}

const navIcons:Record<string,LucideIcon>={'시뮬레이션':FlaskConical,'서류작성':FileSignature,'인사평가':ClipboardCheck,'업무일정':CalendarDays,'대시보드':LayoutDashboard,'직원 관리':Users,'급여':Wallet,'일용직':HardHat,'회사정보':Building2,'업무 변동 추적':Radar,'공지게시판':ScrollText,'로그':ScrollText,'채용':BriefcaseBusiness,'채용 (로컬)':BriefcaseBusiness,'복지':HeartHandshake}
function Nav({active,onClick,children,badge}:{active:boolean;onClick:()=>void;children:string;badge?:string}) {
  const Icon=navIcons[children]??LayoutDashboard
  return <Button variant="ghost" className={`nav ${active?'active':''}`} aria-current={active?'page':undefined} onClick={onClick}>
    <Icon aria-hidden="true"/>
    <span className="navLabel">
      <span>{children}</span>
      {badge&&<span className="badge muted">{badge}</span>}
    </span>
  </Button>
}

function Dashboard({summary,employees}:{summary:ReturnType<typeof HrService.summary>;employees:EmployeeView[]}) {
  const year=new Date().getFullYear();const today=new Date().toISOString().slice(0,10)
  const [metric,setMetric]=useState<'HEADCOUNT'|'HIRES'|'TERMINATIONS'>('HEADCOUNT')
  const [from,setFrom]=useState(`${year}-01-01`);const [to,setTo]=useState(today)
  const asOf=(date:string)=>employees.filter(e=>e.hireDate<=date&&(!e.terminationDate||e.terminationDate>=date))
  const startHeadcount=asOf(from).length
  const rows=useMemo(()=>employees.filter(e=>metric==='HEADCOUNT'?e.hireDate<=to&&(!e.terminationDate||e.terminationDate>=to):metric==='HIRES'?e.hireDate>=from&&e.hireDate<=to:!!e.terminationDate&&e.terminationDate>=from&&e.terminationDate<=to),[employees,metric,from,to])
  const orgCounts=Object.entries(rows.reduce<Record<string,number>>((acc,e)=>{acc[e.organizationName]=(acc[e.organizationName]??0)+1;return acc},{})).sort((a,b)=>b[1]-a[1]).slice(0,8);const max=Math.max(1,...orgCounts.map(x=>x[1]))
  const metricName=metric==='HEADCOUNT'?'기준일 총인원':metric==='HIRES'?'기간 입사자':'기간 퇴사자'
  return <section><div className="pageTitle"><div><h2>HR 운영 대시보드</h2><p>총인원·입사자·퇴사자를 드롭다운과 기간 기준으로 조회합니다.</p></div></div><div className="dashboardQuery"><NativeSelect value={metric} onChange={e=>setMetric(e.target.value as typeof metric)}><option value="HEADCOUNT">총인원</option><option value="HIRES">입사자</option><option value="TERMINATIONS">퇴사자</option></NativeSelect><Input type="date" value={from} onChange={e=>setFrom(e.target.value)}/><Input type="date" value={to} onChange={e=>setTo(e.target.value)}/><div className="metricResult"><span>{metricName}</span><strong>{metric==='HEADCOUNT'?`${startHeadcount} → ${rows.length}명`:`${rows.length}명`}</strong></div></div><div className="stats"><Stat label="현재 재직" value={`${summary.active}명`} note="ACTIVE"/><Stat label="현재 휴직" value={`${summary.leave}명`} note="LEAVE"/><Stat label="누적 퇴직" value={`${summary.terminated}명`} note="이력 보존"/><Stat label="외국인" value={`${summary.foreign}명`} note="Visa/Tax 연결"/><Stat label="연간 보상 기준액" value={`${Math.round(summary.annualPayroll/100_000_000)}억`} note="퇴직자 제외"/></div><div className="grid2"><Card className="panel"><h3>{metricName} · 조직별</h3><div className="bars">{orgCounts.map(([name,count])=><div className="barRow" key={name}><span>{name}</span><div><i style={{width:`${count/max*100}%`}}/></div><strong>{count}</strong></div>)}</div></Card></div></section>
}
function Stat({label,value,note}:{label:string;value:string;note:string}) { return <Card className="stat"><span>{label}</span><strong>{value}</strong><small>{note}</small></Card> }
export function EmployeeList({employees,onSelect,leaveCases,onRegister}:{onRegister?:()=>void;employees:EmployeeView[];leaveCases:LeaveCase[];onSelect:(id:string)=>void}){
 const [query,setQuery]=useState(''),[category,setCategory]=useState<'status'|'organizationName'|'job'|'grade'>('status'),[filters,setFilters]=useState({status:'ALL',organizationName:'ALL',job:'ALL',grade:'ALL'})
 const labels={status:'재직상태',organizationName:'조직',job:'직무',grade:'직급'}
 const options=category==='status'?[{value:'ALL',label:'전체 재직상태'},{value:'ACTIVE',label:'재직자'},{value:'LEAVE',label:'휴직자'},{value:'TERMINATED',label:'퇴사자'}]:[{value:'ALL',label:`전체 ${labels[category]}`},...[...new Set(employees.map(e=>e[category]))].sort().map(v=>({value:v,label:v}))]
 const filtered=employees.filter(e=>Object.entries(filters).every(([k,v])=>v==='ALL'||e[k as keyof typeof filters]===v)&&`${e.name} ${e.englishName} ${e.employeeNumber}`.toLowerCase().includes(query.toLowerCase()))
 return <section><div className="pageTitle"><div><h2>직원 관리</h2></div><div className="toolbar">{onRegister&&<Button onClick={onRegister}>직원 등록</Button>}<span className="count">{filtered.length}명</span></div></div><div className="filters coreFilters"><Input value={query} onChange={e=>setQuery(e.target.value)} placeholder="이름 / 영문명 / 사번 검색"/><NativeSelect aria-label="검색 분류" value={category} onChange={e=>setCategory(e.target.value as typeof category)}>{Object.entries(labels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</NativeSelect><SearchSelect key={category} label={labels[category]} value={filters[category]} options={options} onChange={v=>setFilters({...filters,[category]:v})}/><Button onClick={()=>{setFilters({status:'ALL',organizationName:'ALL',job:'ALL',grade:'ALL'});setQuery('')}}>필터 초기화</Button></div><ScrollTable><table><thead><tr><th>사번</th><th>성명</th><th>구분</th><th>상태</th><th>조직</th><th>직급</th><th>직책</th><th>직무</th><th>입사일</th><th>퇴사일</th></tr></thead><tbody>{filtered.map(e=><tr key={e.employmentId} onClick={()=>onSelect(e.employmentId)}><td>{e.employeeNumber}</td><td><strong>{e.name}</strong><small className="cellSub">{e.englishName}</small></td><td>{e.domesticForeignType==='FOREIGN'?'외국인':'내국인'}</td><td><span className={`status ${e.status.toLowerCase()}`}>{statusLabel[e.status]}{e.status==='LEAVE'&&` · ${leaveLabels[leaveCases.find(r=>r.employmentId===e.employmentId&&r.startDate<=new Date().toISOString().slice(0,10)&&(!r.endDate||r.endDate>=new Date().toISOString().slice(0,10)))?.kind??'UNCLASSIFIED']}`}</span></td><td>{e.organizationName}</td><td>{e.grade}</td><td>{e.title}</td><td>{e.job}</td><td>{e.hireDate}</td><td>{e.terminationDate??'—'}</td></tr>)}</tbody></table></ScrollTable></section>
}
function AuditList({rows}:{rows:AuditLog[]}) {return <section><div className="pageTitle"><h2>로그</h2><span>{rows.length}건</span></div><ScrollTable><table className="compactLog"><thead><tr>{['언제','누가','어디서','무엇을','대상','어떻게','왜'].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{rows.map(r=>{const a=describeAudit(r);return <tr key={r.id}>{[a.when,a.who,a.where,a.what,a.target,a.how,a.why].map((v,i)=><td key={i} title={v}>{v}</td>)}</tr>})}</tbody></table></ScrollTable></section>}
