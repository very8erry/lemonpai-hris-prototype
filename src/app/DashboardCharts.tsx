import type {LeaveCase} from '../domain/types'
import type {CalendarEvent,Issue} from '../modules/operations/operations'
import {seoulDate} from '../modules/payroll/companyInfo'
import {monthlyStatus} from './monthlyStatus'
import {useState} from 'react'
import type {AttendanceDailyRecord} from '../domain/types'
import {dayCounts} from './OperationsDashboard'
type HeadcountRow={period:string;active:number;hired:number;terminated:number}
export function HeadcountChart({rows}:{rows:HeadcountRow[]}){
 const [hover,setHover]=useState<number|null>(null),max=Math.max(50,Math.ceil(Math.max(0,...rows.flatMap(r=>[r.active,r.hired,r.terminated]))/50)*50),x=(i:number)=>65+i*730/Math.max(1,rows.length-1),y=(n:number)=>260-n/max*230,r=hover===null?null:rows[hover],diff=hover!==null&&hover>0?rows[hover].active-rows[hover-1].active:null
 return <div className="interactiveChart" onMouseLeave={()=>setHover(null)}><svg className="dashboardChart annualHeadcount" viewBox="0 0 840 306" role="img" aria-label="월말 재직자 선과 신규입사·퇴사 막대 복합 그래프 · 인원축 50명 단위">{Array.from({length:max/50+1},(_,i)=>i*50).map(n=><g key={n}><line x1="50" x2="820" y1={y(n)} y2={y(n)} stroke="#e2e8f0"/><text x="40" y={y(n)+5} textAnchor="end">{n}</text></g>)}{rows.map((r,i)=><g key={r.period}><rect x={x(i)-17} y={y(r.hired)} width="14" height={260-y(r.hired)} fill="#10b99b"/><rect x={x(i)+2} y={y(r.terminated)} width="14" height={260-y(r.terminated)} fill="#d4dae5"/><text x={x(i)} y="288" textAnchor="middle">{Number(r.period.slice(5))}월</text></g>)}<polyline points={rows.map((r,i)=>`${x(i)},${y(r.active)}`).join(' ')} fill="none" stroke="#3267ff" strokeWidth="3"/>{hover!==null&&<line className="chartGuide" x1={x(hover)} x2={x(hover)} y1="30" y2="260" stroke="#3267ff" strokeDasharray="4 4"/>}{rows.map((r,i)=><g key={r.period}><circle cx={x(i)} cy={y(r.active)} r={hover===i?6:4} fill="#3267ff"/><rect data-chart-period={r.period} role="button" tabIndex={0} aria-label={`${r.period} · 재직 ${r.active}명 · 입사 ${r.hired}명 · 퇴사 ${r.terminated}명`} x={x(i)-365/Math.max(1,rows.length-1)} y="25" width={730/Math.max(1,rows.length-1)} height="275" fill="transparent" onMouseEnter={()=>setHover(i)} onFocus={()=>setHover(i)} onBlur={()=>setHover(null)} onKeyDown={e=>{if(e.key==='Escape')setHover(null)}}/></g>)}</svg>{r&&<div role="tooltip" className="chartTooltip" style={{left:`${Math.min(64,Math.max(10,x(hover!)/840*100))}%`}}><strong>전체: {r.active.toLocaleString()}명 <span className={diff!==null&&diff<0?'down':'up'}>{diff===null?'—':`${diff<0?'▼':'▲'} ${Math.abs(diff)}명`}</span></strong><p>입사: {r.hired}명 / 퇴사: {r.terminated}명</p><small>{r.period.slice(0,4)}년 {Number(r.period.slice(5))}월 기준</small></div>}<div className="chartLegend"><span style={{color:'#3267ff'}}>● 월말 재직자</span><span style={{color:'#10b99b'}}>■ 신규입사</span><span style={{color:'#9ca3af'}}>■ 퇴사</span></div></div>
}
export function ChangeChart({rows,records,leaves=[],issues=[],calendar}:{rows:ReturnType<typeof dayCounts>[];records:AttendanceDailyRecord[];leaves?:LeaveCase[];issues?:Issue[];calendar?:CalendarEvent[]}){
 const [hover,setHover]=useState<number|null>(null),keys=['sick','annual','off','other'] as const,names=['병가','연차','휴무','기타'],colors=['#f59e0b','#3b82f6','#94a3b8','#a78bfa'],data=rows.map(r=>monthlyStatus(records,r.date,leaves,issues,seoulDate(),calendar)),max=Math.max(5,Math.ceil(Math.max(0,...data.map(r=>r.total))/5)*5),step=max>50?50:5,axisMax=Math.ceil(max/step)*step,x=(i:number)=>60+i*740/Math.max(1,data.length-1),y=(n:number)=>260-n/axisMax*230,selected=hover===null?null:data[hover];
 return <div><p className="chartNote">날짜별 인원 누적 막대 · 출근자 제외 · 기타는 임신·출산·육아·산재 등 인사 상태를 포함합니다. 휴무는 개인휴무만 집계하며 주말·법정휴무·회사 전사휴무는 제외합니다. 진행 중 수기 이슈는 오늘 기준으로 반영합니다.</p><div className="interactiveChart" onMouseLeave={()=>setHover(null)}><div className="stackedChartViewport"><svg className="dashboardChart stackedStatusChart" viewBox="0 0 840 306" role="img" aria-label="병가 연차 휴무 기타 일별 누적 세로막대 그래프">{Array.from({length:axisMax/step+1},(_,i)=>i*step).map(n=><g key={n}><line x1="45" x2="820" y1={y(n)} y2={y(n)} stroke="#e2e8f0"/><text x="36" y={y(n)+5} textAnchor="end">{n}</text></g>)}{data.map((r,i)=>{let bottom=0;return <g key={r.date}>{keys.map((k,j)=>{const start=bottom;bottom+=r[k];return <rect key={k} x={x(i)-8} y={y(bottom)} width="16" height={y(start)-y(bottom)} fill={colors[j]}/>})}{!r.recorded&&<text x={x(i)} y="252" textAnchor="middle">—</text>}<text x={x(i)} y="287" textAnchor="middle">{Number(r.date.slice(8))}</text></g>})}{hover!==null&&<line x1={x(hover)} x2={x(hover)} y1="30" y2="260" stroke="#3267ff" strokeDasharray="4 4"/>}{data.map((r,i)=><rect key={r.date} role="button" tabIndex={0} data-status-date={r.date} aria-label={`${r.date} 병가 ${r.sick}명 연차 ${r.annual}명 휴무 ${r.off}명 기타 ${r.other}명`} x={x(i)-12} y="25" width="24" height="270" fill="transparent" onMouseEnter={()=>setHover(i)} onFocus={()=>setHover(i)} onBlur={()=>setHover(null)} onKeyDown={e=>{if(e.key==='Escape')setHover(null)}}/>)}</svg></div>{selected&&<div className="chartTooltip" role="tooltip" style={{left:`${Math.min(66,Math.max(5,x(hover!)/840*100))}%`}}><strong>{selected.date} · {selected.recorded?`합계 ${selected.total}명`:'근태 기록 없음'}</strong>{selected.recorded>0&&<><p>{names.map((n,i)=>`${n} ${selected[keys[i]]}명`).join(' · ')}</p><small>기타: {Object.entries(selected.details).map(([n,v])=>`${n} ${v}명`).join(' · ')}</small></>}</div>}</div><div className="chartLegend">{names.map((n,i)=><span key={n} style={{color:colors[i]}}>■ {n}</span>)}</div></div>
}

export type DailyPayrollPoint = {
  date: string
  label: string
  pay: number
  allowance: number
  off: boolean
  offLabel: string
  observed: boolean
}

function formatAxisWon(value: number): string {
  if (value <= 0) return '0'
  if (value >= 100_000_000) return `${(value / 100_000_000).toFixed(1)}억`
  if (value >= 10_000) return `${Math.round(value / 10_000).toLocaleString()}만`
  return `${Math.round(value).toLocaleString()}`
}

export function DailyPayrollChart({ rows }: { rows: DailyPayrollPoint[] }) {
  const [mode, setMode] = useState<'TOTAL' | 'ALLOWANCE'>('TOTAL')
  const [hover, setHover] = useState<number | null>(null)

  const observed = rows.filter((r) => r.observed)
  const totalPay = Math.round(observed.reduce((s, r) => s + r.pay, 0))
  const totalAllowance = Math.round(observed.reduce((s, r) => s + r.allowance, 0))
  const allowanceShare = totalPay > 0 ? Math.round((totalAllowance / totalPay) * 1000) / 10 : 0
  const workdays = observed.filter((r) => !r.off && r.pay > 0)
  const avgWorkdayPay = workdays.length
    ? Math.round(workdays.reduce((s, r) => s + r.pay, 0) / workdays.length)
    : 0

  const rawMax = Math.max(
    mode === 'TOTAL' ? avgWorkdayPay * 1.15 : 0,
    ...observed.map((r) => (mode === 'TOTAL' ? r.pay : r.allowance)),
  )
  const magnitude = rawMax <= 0 ? 10_000 : Math.pow(10, Math.floor(Math.log10(rawMax)))
  const stepUnit = magnitude >= 10_000 ? Math.ceil(rawMax / 4 / (magnitude / 2)) * (magnitude / 2) : Math.max(10_000, Math.ceil(rawMax / 4 / 10_000) * 10_000)
  const axisMax = Math.max(stepUnit * 4, 40_000)
  const ticks = [0, 1, 2, 3, 4].map((i) => stepUnit * i)

  const slotW = 752 / Math.max(1, rows.length)
  const barW = Math.max(8, Math.min(20, slotW * 0.68))
  const x = (i: number) => 62 + slotW * i + slotW / 2
  const y = (n: number) => 256 - Math.min(1, Math.max(0, n / axisMax)) * 216
  const selected = hover === null ? null : rows[hover]
  const selFixed = selected ? Math.max(0, Math.round(selected.pay - selected.allowance)) : 0
  const selDeltaPct =
    selected && selected.observed && !selected.off && avgWorkdayPay > 0
      ? Math.round(((selected.pay - avgWorkdayPay) / avgWorkdayPay) * 100)
      : null

  return (
    <div className="dailyPayrollWrap">
      <div className="dailyPayrollHeader">
        <div className="dailyPayrollSummary">
          <div className="dailyPayrollStat">
            <span>월 누적 발생 급여</span>
            <strong>{totalPay.toLocaleString()}원</strong>
          </div>
          <div className="dailyPayrollStat">
            <span>평일 일평균 급여</span>
            <strong>{avgWorkdayPay.toLocaleString()}원</strong>
          </div>
          <div className="dailyPayrollStat">
            <span>월 누적 변동·일용 수당</span>
            <strong>
              {totalAllowance.toLocaleString()}원 <small>({allowanceShare}%)</small>
            </strong>
          </div>
        </div>
        <div className="dailyPayrollToggle" role="group" aria-label="일별 급여 차트 보기 방식">
          <button
            type="button"
            className={mode === 'TOTAL' ? 'active' : ''}
            onClick={() => setMode('TOTAL')}
          >
            전체 발생 급여 (고정+수당)
          </button>
          <button
            type="button"
            className={mode === 'ALLOWANCE' ? 'active' : ''}
            onClick={() => setMode('ALLOWANCE')}
          >
            변동·일용 수당만 확대
          </button>
        </div>
      </div>

      <p className="chartNote">
        {mode === 'TOTAL'
          ? '회색 배경 열은 주말·공휴일이며, 파란 막대는 고정급 배분액·주황 상단은 변동·일용 수당입니다. 점선은 평일 평균 발생 급여입니다.'
          : '연장·야간·휴일 수당 및 일용직 급여만 확대해 표시합니다. 평일 고정급에 묻혔던 수당 집중일을 바로 확인할 수 있습니다.'}
      </p>

      <div className="interactiveChart" onMouseLeave={() => setHover(null)}>
        <div className="stackedChartViewport">
          <svg
            className="dashboardChart dailyPayrollSvg"
            viewBox="0 0 840 306"
            role="img"
            aria-label={mode === 'TOTAL' ? '일별 발생 급여 고정·수당 누적 막대 그래프' : '일별 변동·일용 수당 확대 막대 그래프'}
          >
            {rows.map((r, i) =>
              r.off ? (
                <rect
                  key={`bg-${r.date}`}
                  x={x(i) - slotW / 2}
                  y="32"
                  width={slotW}
                  height="224"
                  fill="#f1f5f9"
                />
              ) : null,
            )}
            {ticks.map((n) => (
              <g key={n}>
                <line x1="56" x2="824" y1={y(n)} y2={y(n)} stroke="#e2e8f0" />
                <text x="50" y={y(n) + 4} textAnchor="end" fontSize="11" fill="#64748b">
                  {formatAxisWon(n)}
                </text>
              </g>
            ))}
            {mode === 'TOTAL' && avgWorkdayPay > 0 && (
              <g>
                <line
                  x1="56"
                  x2="824"
                  y1={y(avgWorkdayPay)}
                  y2={y(avgWorkdayPay)}
                  stroke="#0f766e"
                  strokeWidth="1.5"
                  strokeDasharray="5 4"
                />
                <text
                  x="822"
                  y={Math.max(24, y(avgWorkdayPay) - 5)}
                  textAnchor="end"
                  fontSize="10.5"
                  fontWeight="600"
                  fill="#0f766e"
                >
                  평일 평균 {formatAxisWon(avgWorkdayPay)}
                </text>
              </g>
            )}
            {rows.map((r, i) => {
              const cx = x(i)
              if (!r.observed) {
                return (
                  <text key={r.date} x={cx} y="284" textAnchor="middle" fontSize="11" fill="#94a3b8">
                    {Number(r.label)}
                  </text>
                )
              }
              const fixed = Math.max(0, r.pay - r.allowance)
              const allow = Math.max(0, r.allowance)
              if (mode === 'TOTAL') {
                const totalH = 256 - y(r.pay)
                const rawAllowH = allow > 0 ? 256 - y(allow) : 0
                const allowH = allow > 0 ? Math.max(3, Math.min(totalH, rawAllowH)) : 0
                const fixedH = Math.max(0, totalH - allowH)
                return (
                  <g key={r.date}>
                    {fixedH > 0 && (
                      <rect
                        x={cx - barW / 2}
                        y={256 - fixedH}
                        width={barW}
                        height={fixedH}
                        rx={allowH > 0 ? 0 : 3}
                        fill={hover === i ? '#2563eb' : '#3b82f6'}
                      />
                    )}
                    {allowH > 0 && (
                      <rect
                        x={cx - barW / 2}
                        y={256 - fixedH - allowH}
                        width={barW}
                        height={allowH}
                        rx={3}
                        fill={hover === i ? '#d97706' : '#f59e0b'}
                      />
                    )}
                    <text
                      x={cx}
                      y="284"
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight={r.off ? 500 : 600}
                      fill={r.off ? '#94a3b8' : '#334155'}
                    >
                      {Number(r.label)}
                    </text>
                  </g>
                )
              }
              const allowH = allow > 0 ? Math.max(3, 256 - y(allow)) : 0
              return (
                <g key={r.date}>
                  {allowH > 0 && (
                    <rect
                      x={cx - barW / 2}
                      y={256 - allowH}
                      width={barW}
                      height={allowH}
                      rx={3}
                      fill={hover === i ? '#d97706' : '#f59e0b'}
                    />
                  )}
                  <text
                    x={cx}
                    y="284"
                    textAnchor="middle"
                    fontSize="11"
                    fill={r.off ? '#94a3b8' : '#334155'}
                  >
                    {Number(r.label)}
                  </text>
                </g>
              )
            })}
            {hover !== null && (
              <line
                x1={x(hover)}
                x2={x(hover)}
                y1="32"
                y2="256"
                stroke="#1d4ed8"
                strokeWidth="1"
                strokeDasharray="3 3"
              />
            )}
            {rows.map((r, i) => (
              <rect
                key={`hit-${r.date}`}
                role="button"
                tabIndex={0}
                aria-label={`${r.date} 발생 급여 ${Math.round(r.pay).toLocaleString()}원 수당 ${Math.round(r.allowance).toLocaleString()}원`}
                x={x(i) - slotW / 2}
                y="28"
                width={slotW}
                height="268"
                fill="transparent"
                onMouseEnter={() => setHover(i)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setHover(null)
                }}
              />
            ))}
          </svg>
        </div>

        {selected && (
          <div
            className="chartTooltip"
            role="tooltip"
            style={{ left: `${Math.min(64, Math.max(6, (x(hover!) / 840) * 100))}%` }}
          >
            <strong>
              {selected.date}
              {selected.off ? ` · ${selected.offLabel || '휴무일'}` : ''}
            </strong>
            {selected.observed ? (
              <>
                <p>총 발생 급여: {Math.round(selected.pay).toLocaleString()}원</p>
                <p>고정 배분: {selFixed.toLocaleString()}원 · 수당: {Math.round(selected.allowance).toLocaleString()}원</p>
                {selDeltaPct !== null && (
                  <small>
                    평일 평균 대비 {selDeltaPct >= 0 ? `+${selDeltaPct}%` : `${selDeltaPct}%`}
                  </small>
                )}
              </>
            ) : (
              <p>미래 날짜 (미발생)</p>
            )}
          </div>
        )}
      </div>

      <div className="chartLegend">
        {mode === 'TOTAL' ? (
          <>
            <span style={{ color: '#3b82f6' }}>■ 고정급 배분</span>
            <span style={{ color: '#f59e0b' }}>■ 변동·일용 수당</span>
            <span style={{ color: '#0f766e' }}>┄ 평일 일평균</span>
            <span style={{ color: '#94a3b8' }}>▮ 주말·공휴일</span>
          </>
        ) : (
          <>
            <span style={{ color: '#f59e0b' }}>■ 변동·일용 수당 (확대)</span>
            <span style={{ color: '#94a3b8' }}>▮ 주말·공휴일</span>
          </>
        )}
      </div>
    </div>
  )
}
