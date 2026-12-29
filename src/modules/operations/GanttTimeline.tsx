import { Fragment, useMemo } from 'react'
import { GanttChart } from 'lucide-react'
import type { CalendarEvent } from './operations'
import { officialHolidays } from './scheduleData'
import { seoulDate } from '../payroll/companyInfo'
import { isGanttWorkflow, payrollPhaseGroup, scheduleTopic } from './schedulePresentation'
import { DEMO_WORK_CUTOFF } from './demoWorkCompletion'

interface GanttRow {
  id: string
  eventId: string
  stageId?: string
  eventTitle: string
  stageTitle: string
  groupLabel: string
  tone: string
  startDate: string
  endDate: string
  startCol: number
  endCol: number
  continuesBefore: boolean
  continuesAfter: boolean
  status: string
  late: boolean
  owner: string
}

export function GanttTimeline({
  month,
  events,
  selectedDate,
  filterByDay = false,
  onSelectStage,
  onSelectDay,
  title,
}: {
  month: string
  events: CalendarEvent[]
  selectedDate: string | null
  filterByDay?: boolean
  onSelectStage: (eventId: string, stageId?: string) => void
  onSelectDay: (date: string) => void
  title?: string
}) {
  const today = seoulDate()
  const year = Number(month.slice(0, 4))
  const mon = Number(month.slice(5, 7))
  const daysInMonth = new Date(Date.UTC(year, mon, 0)).getUTCDate()
  const monthStart = `${month}-01`
  const monthEnd = `${month}-${String(daysInMonth).padStart(2, '0')}`
  const cutoffDay = month === DEMO_WORK_CUTOFF.slice(0, 7) ? Number(DEMO_WORK_CUTOFF.slice(8)) : null
  const referenceDate = cutoffDay ? DEMO_WORK_CUTOFF : today

  const days = useMemo(
    () =>
      Array.from({ length: daysInMonth }, (_, i) => {
        const day = i + 1
        const date = `${month}-${String(day).padStart(2, '0')}`
        const dow = new Date(`${date}T00:00:00Z`).getUTCDay()
        const holiday = officialHolidays[date]
        return {
          day,
          date,
          dow,
          weekend: dow === 0 || dow === 6,
          holiday,
          isToday: date === today,
          isSelected: date === selectedDate,
          isCutoff: day === cutoffDay,
        }
      }),
    [month, daysInMonth, today, selectedDate, cutoffDay],
  )

  const rows = useMemo<GanttRow[]>(() => {
    const out: GanttRow[] = []
    for (const e of events) {
      if (e.supersededBy || e.work?.deletedAt) continue
      const isPayroll = isGanttWorkflow(e)
      const stages = (e.work?.stages??[]).filter(s=>
        s.endDate>=monthStart && s.startDate<=monthEnd &&
        (!filterByDay || !selectedDate || (s.startDate<=selectedDate && selectedDate<=s.endDate)))
      if (!stages.length && isPayroll && filterByDay && selectedDate) continue
      // Keep non-work calendar events and reporting periods visible between individual steps.
      const items = stages.length ? stages : [{
        id:undefined,title:e.title,startDate:e.startDate,endDate:e.endDate,status:e.work?.status??'일정',owner:e.work?.owner
      }]
      for (const s of items) {
        if (s.endDate < monthStart || s.startDate > monthEnd) continue
        const clampedStart = s.startDate < monthStart ? monthStart : s.startDate
        const clampedEnd = s.endDate > monthEnd ? monthEnd : s.endDate
        const startCol = Number(clampedStart.slice(8, 10))
        const endCol = Number(clampedEnd.slice(8, 10))
        const grp = isPayroll
          ? payrollPhaseGroup(s.title)
          : { label: scheduleTopic(e), tone: 'payroll' as const }
        const late =
          !!e.work && e.work.applicability !== '적용 제외' &&
          !['완료', '취소'].includes(e.work.status) &&
          !['완료', '취소'].includes(s.status) &&
          s.endDate < referenceDate
        out.push({
          id: `${e.id}-${s.id}`,
          eventId: e.id,
          stageId: s.id,
          eventTitle: scheduleTopic(e)==='연말정산' && e.work?.templateId.startsWith('ANNUAL-')
            ? (Number(e.work.period.slice(0,4))-(e.work.period.endsWith('-12')?0:1))+'년 귀속 · '+e.title
            : e.title,
          stageTitle: s.title,
          groupLabel: grp.label,
          tone: grp.tone,
          startDate: s.startDate,
          endDate: s.endDate,
          startCol,
          endCol,
          continuesBefore: s.startDate < monthStart,
          continuesAfter: s.endDate > monthEnd,
          status: s.status,
          late,
          owner: s.owner || e.work?.owner || '',
        })
      }
    }
    return out
  }, [events, monthStart, monthEnd, referenceDate, filterByDay, selectedDate])

  const doneCount = rows.filter((r) => r.status === '완료').length
  const heading =
    title ??
    (events.length === 1
      ? `${events[0].title} 단계별 타임라인`
      : `${month} 주요 업무 단계별 타임라인`)
  const grouped = events.length > 1

  const payroll = events.find(isGanttWorkflow)
  const review = payroll?.work?.payrollReview
  const shortDate = (date:string)=>date.slice(5).replace('-', '/')
  if (!rows.length) return <p className="scheduleEmpty">조건에 맞는 업무 단계가 없습니다.</p>

  return (
    <section className="ganttPanel" aria-label={`${month} 간트차트`}>
      <div className="ganttHeader">
        <div className="ganttTitle">
          <GanttChart size={16} />
          <strong>{heading}</strong>
          <span className="ganttProgress">
            {grouped && <>업무 {events.length}건 · </>}완료 {doneCount} / {rows.length}단계
          </span>
          {cutoffDay && (
            <span className="ganttCutoffBadge">실습 기준일 {DEMO_WORK_CUTOFF}</span>
          )}
        </div>
        <div className="ganttLegend">
          <span>
            <i className="ganttDot done">✓</i>
            완료
          </span>
          <span>
            <i className="ganttDot working">▶</i>
            진행중
          </span>
          <span>
            <i className="ganttDot waiting">◷</i>
            대기
          </span>
          <span>
            <i className="ganttDot planned">○</i>
            예정
          </span>
          <span>
            <i className="ganttDot late">!</i>
            지연
          </span>
        </div>
      </div>
      {payroll && review && payroll.work?.payrollAnchor && (
        <div className="payrollScheduleNote">
          <span>산정기간 <strong>{review.basis}</strong></span>
          <span>지급일 포함 5일 기준 · 급여 처리 <strong>{1+Math.round((Date.parse(payroll.work.payrollAnchor)-Date.parse(payroll.startDate))/86400000)}일 · {payroll.work.stages.length}단계</strong></span>
          <span>검토 시작 <strong>{shortDate(payroll.startDate)}</strong></span>
          <span>지급·명세서 교부 <strong>{shortDate(payroll.work.payrollAnchor)}</strong></span>
          <span>월말 근태 마감 시 추가 변동분 대조</span>
          {review.warnings && <strong>{review.warnings}</strong>}
        </div>
      )}
      <div className="ganttGridWrap">
        <div className="ganttTable">
          <div className="ganttRow ganttHeadRow">
            <div className="ganttTaskCell ganttHeadLabel">단계 / 기간</div>
            <div
              className="ganttTrack"
              style={{ gridTemplateColumns: `repeat(${daysInMonth}, minmax(24px, 1fr))` }}
            >
              {days.map((d) => (
                <button
                  key={d.date}
                  type="button"
                  className={`ganttDayCell ${d.weekend || d.holiday ? 'off' : ''} ${d.dow === 0 || d.holiday ? 'sun' : d.dow === 6 ? 'sat' : ''} ${d.isToday ? 'today' : ''} ${d.isSelected ? 'selected' : ''} ${d.isCutoff ? 'cutoff' : ''}`}
                  title={d.holiday ? `${d.date} (${d.holiday})` : d.isCutoff ? `${d.date} (더미 완료 기준일)` : d.date}
                  onClick={() => onSelectDay(d.date)}
                  aria-label={`${d.date} 일정 보기`}
                >
                  {d.day}
                </button>
              ))}
            </div>
          </div>
          {rows.map((r,index) => {
            const barState =
              r.status === '완료'
                ? 'done'
                : r.status === '취소'
                  ? 'cancelled'
                  : r.status === '외부 회신 대기'
                    ? 'waiting'
                    : r.status === '진행중'
                      ? 'working'
                      : 'planned'
            const spanDays = r.endCol - r.startCol + 1
            const singleDaySymbol: Record<string, string> = {
              done: '✓',
              working: '▶',
              waiting: '◷',
              planned: '○',
              cancelled: '×',
            }
            const daySymbol = r.late ? '!' : singleDaySymbol[barState] ?? '○'
            return (
              <Fragment key={r.id}>
              {(grouped || !payroll) && rows[index-1]?.eventId!==r.eventId &&
                <div className="ganttEventHeading"><span>{r.eventTitle}</span></div>}
              <div className="ganttRow" data-payroll={r.eventId===payroll?.id||undefined}>
                <button
                  type="button"
                  className="ganttTaskCell ganttTaskButton"
                  onClick={() => onSelectStage(r.eventId, r.stageId)}
                  title={`${r.eventTitle} · ${r.stageTitle} (${r.startDate} ~ ${r.endDate})`}
                >
                  <span className={`ganttPhaseBadge tone-${r.tone}`}>{r.groupLabel}</span>
                  <span className="ganttTaskText">
                    <strong>
                      {r.stageTitle}
                    </strong>
                    <small>
                      {r.startDate.slice(5)}~{r.endDate.slice(5)} · {r.status}
                      {r.late ? ' · 지연' : ''}
                    </small>
                  </span>
                </button>
                <div
                  className="ganttTrack ganttTrackBody"
                  style={{ gridTemplateColumns: `repeat(${daysInMonth}, minmax(24px, 1fr))` }}
                >
                  {days.map((d) => (
                    <div
                      key={d.date}
                      className={`ganttBgCell ${d.weekend || d.holiday ? 'off' : ''} ${d.isToday ? 'today' : ''} ${d.isSelected ? 'selected' : ''} ${d.isCutoff ? 'cutoff' : ''}`}
                      style={{ gridColumn: `${d.day} / ${d.day + 1}`, gridRow: 1 }}
                      onClick={() => onSelectDay(d.date)}
                    />
                  ))}
                  <button
                    type="button"
                    className={`ganttBar ${barState} ${r.late ? 'late' : ''} ${spanDays < 2 ? 'singleDay' : ''} ${r.continuesBefore ? 'contBefore' : ''} ${r.continuesAfter ? 'contAfter' : ''}`}
                    style={{ gridColumn: `${r.startCol} / ${r.endCol + 1}`, gridRow: 1 }}
                    onClick={() => onSelectStage(r.eventId, r.stageId)}
                    title={`${r.eventTitle} · ${r.stageTitle}\n${r.startDate} ~ ${r.endDate}\n${r.status}${r.late ? ' · 지연' : ''}${r.owner ? ` · ${r.owner}` : ''}`}
                    aria-label={`${r.stageTitle} ${r.startDate} ~ ${r.endDate} ${r.status}`}
                  >
                    <span>
                      {spanDays >= 2 ? r.groupLabel : daySymbol}
                    </span>
                  </button>
                </div>
              </div>
              </Fragment>
            )
          })}
        </div>
      </div>
    </section>
  )
}
