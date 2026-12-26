import { useState } from 'react'
import { Button } from '../../components/ui/button'
import type { AttendanceDailyRecord, AttendanceMonthlySummary } from '../../domain/types'
import { reconcileAttendanceWithMemos } from './memoReconciliation'

function fmtHours(n: number): string {
  const r = Math.round(n * 10) / 10
  return Number.isInteger(r) ? `${r}시간` : `${r.toFixed(1)}시간`
}

export function MemoReconciliationCell({
  summary,
  daily,
  employeeName,
}: {
  summary: AttendanceMonthlySummary
  daily: AttendanceDailyRecord[]
  employeeName?: string
}) {
  const [popup, setPopup] = useState<{ x: number; y: number } | null>(null)
  const rec = reconcileAttendanceWithMemos(summary, daily)

  if (rec.verdict === 'NORMAL' && rec.adjustments.length === 0) {
    return <span className="memoReviewNormal">정상</span>
  }

  const tone =
    rec.verdict === 'SHORTFALL'
      ? 'warn'
      : rec.verdict === 'UNPAID_EXPLAINED'
        ? 'unpaid'
        : 'ok'

  const diff = Math.round((rec.fulfilledHours - rec.requiredWorkHours) * 10) / 10

  return (
    <>
      <button
        type="button"
        className={`memoReviewBtn ${tone}`}
        title={rec.formulaText}
        onClick={(e) => {
          e.stopPropagation()
          setPopup({
            x: Math.max(12, Math.min(e.clientX, window.innerWidth - 460)),
            y: Math.max(12, Math.min(e.clientY, window.innerHeight - 440)),
          })
        }}
      >
        {rec.badgeText}
      </button>

      {popup && (
        <div
          className="memoScrim"
          onClick={(e) => {
            e.stopPropagation()
            setPopup(null)
          }}
        >
          <div
            role="dialog"
            aria-label="메모 반영 근태 검토식"
            className="memoContext memoReviewDialog"
            style={{ left: popup.x, top: popup.y }}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setPopup(null)
            }}
            tabIndex={0}
          >
            <div className="memoHead">
              <strong>
                {summary.period}
                {employeeName ? ` · ${employeeName}` : ''} · 메모 반영 검토식
              </strong>
              <Button type="button" onClick={() => setPopup(null)}>
                닫기
              </Button>
            </div>

            <div className={`memoReviewBanner ${tone}`}>{rec.verdictHeadline}</div>

            <div className="memoFormulaTable">
              <div className="memoFormulaRow">
                <span>
                  기록 근무일 기준 소정시간
                  {rec.recordedWorkdays > 0 && (
                    <small>
                      {' '}
                      ({rec.recordedWorkdays}일 × 8시간
                      {rec.unrecordedWorkdays > 0
                        ? ` · 월 전체 ${fmtHours(rec.monthlyScheduledHours)} 중 미도래 ${rec.unrecordedWorkdays}일 제외`
                        : ''}
                      )
                    </small>
                  )}
                </span>
                <strong>{fmtHours(rec.baseScheduledHours)}</strong>
              </div>

              {rec.reductionHours > 0 && (
                <div className="memoFormulaRow accent">
                  <span>− 근로시간 단축 (기타메모 반영)</span>
                  <strong>−{fmtHours(rec.reductionHours)}</strong>
                </div>
              )}

              <div className="memoFormulaRow total">
                <span>= 총 근무해야 할 시간{rec.reductionHours > 0 ? ' (단축 반영)' : ''}</span>
                <strong>{fmtHours(rec.requiredWorkHours)}</strong>
              </div>

              <div className="memoFormulaRow">
                <span>
                  실제 근무 + 유급인정 시간
                  <small>
                    {' '}
                    (실근로 {fmtHours(rec.regularWorkedHours)} + 유급인정 {fmtHours(rec.paidCreditHours)})
                  </small>
                </span>
                <strong>{fmtHours(rec.fulfilledHours)}</strong>
              </div>

              {rec.unpaidExplainedHours > 0 && (
                <div className="memoFormulaRow unpaid">
                  <span>무급·휴직 소명 시간 (급여 공제 대상)</span>
                  <strong>{fmtHours(rec.unpaidExplainedHours)}</strong>
                </div>
              )}

              <div className={`memoFormulaRow result ${tone}`}>
                <span>최종 검토 차이 (실적 − 목표)</span>
                <strong>
                  {rec.remainingShortfallHours <= 0.05
                    ? `${diff > 0 ? '+' : ''}${fmtHours(diff)} · ${rec.unpaidExplainedHours > 0 ? '무급 사유 확인' : '정상 일치'}`
                    : `−${fmtHours(rec.remainingShortfallHours)} (미소명 미달)`}
                </strong>
              </div>
            </div>

            {rec.adjustments.length > 0 && (
              <div className="memoSection" style={{ marginTop: 10 }}>
                <strong>반영된 기타메모 근거</strong>
                <ul className="memoIssueList">
                  {rec.adjustments.map((adj, idx) => (
                    <li key={idx}>
                      <b>{adj.label}</b> ({adj.kind === 'REDUCTION' ? `−${fmtHours(adj.hours)}` : fmtHours(adj.hours)}) —{' '}
                      {adj.detail}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  )
}
