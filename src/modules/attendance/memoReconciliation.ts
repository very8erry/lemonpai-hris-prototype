import type { AttendanceDailyRecord, AttendanceMonthlySummary } from '../../domain/types'
import { attendanceIssue } from './attendanceFiles'
import { compactIssueItems, groupMemoDailyRecords } from './memoGrouping'

export type MemoReviewVerdict = 'MATCHED' | 'UNPAID_EXPLAINED' | 'SHORTFALL' | 'NORMAL'

export interface MemoAdjustmentLine {
  label: string
  hours: number
  kind: 'REDUCTION' | 'PAID_CREDIT' | 'UNPAID_REASON'
  detail: string
}

export interface AttendanceMemoReconciliation {
  verdict: MemoReviewVerdict
  badgeText: string
  verdictHeadline: string
  formulaText: string
  /** Original scheduled hours for the recorded workdays (or full month if no daily records) */
  baseScheduledHours: number
  /** Full monthly scheduled hours (e.g., 176h including upcoming workdays) */
  monthlyScheduledHours: number
  recordedWorkdays: number
  unrecordedWorkdays: number
  /** Hours reduced by childcare / reduced-hour memos (e.g., 18 days * 2h = 36h) */
  reductionHours: number
  /** Target hours employee actually had to work after memo reductions */
  requiredWorkHours: number
  /** Regular worked hours (excluding overtime & holiday) */
  regularWorkedHours: number
  /** Paid leave / paid training / paid sick credit hours */
  paidCreditHours: number
  /** Total fulfilled hours = regularWorkedHours + paidCreditHours */
  fulfilledHours: number
  /** Documented unpaid leave / absence hours */
  unpaidExplainedHours: number
  /** Raw gap before memo-aware reduction check */
  rawGapHours: number
  /** Remaining unexplained shortfall after memo adjustments */
  remainingShortfallHours: number
  adjustments: MemoAdjustmentLine[]
}

function round1(n: number): number {
  return Math.round(n * 10) / 10
}

function fmtH(n: number): string {
  const r = round1(n)
  return Number.isInteger(r) ? `${r}시간` : `${r.toFixed(1)}시간`
}

function detectDailyReductionHours(record: AttendanceDailyRecord, standardDayHours: number): number {
  const note = record.note ?? ''
  if (!note) return 0
  const isChildcareReduction =
    note.includes('육아기 근로시간 단축') || note.includes('단축계약 적용')
  const isPregnancyReduction =
    note.includes('임신기') && note.includes('단축')

  if (!isChildcareReduction && !isPregnancyReduction) return 0

  // Parse explicit "1일 Nh" if present (e.g., "1일 6시간")
  const dailyMatch = /1일\s*(\d+(?:\.\d+)?)\s*시간/.exec(note)
  if (dailyMatch) {
    const contractedDaily = Number(dailyMatch[1])
    if (Number.isFinite(contractedDaily) && contractedDaily >= 0 && contractedDaily < standardDayHours) {
      return round1(standardDayHours - contractedDaily)
    }
  }
  // Parse explicit "N시간 단축" (e.g., "2시간 단축")
  const reduceMatch = /(\d+(?:\.\d+)?)\s*시간\s*단축/.exec(note)
  if (reduceMatch) {
    const reduced = Number(reduceMatch[1])
    if (Number.isFinite(reduced) && reduced > 0 && reduced < standardDayHours) {
      return round1(reduced)
    }
  }
  return Math.max(0, round1(standardDayHours - (record.workedHours ?? 0)))
}

/**
 * Reconciles monthly attendance scheduled vs actual hours by taking daily memos
 * (childcare/pregnancy reduced hours, paid leave/training, documented unpaid leave)
 * into account so HR can visually verify the exact math.
 */
export function reconcileAttendanceWithMemos(
  summary: AttendanceMonthlySummary,
  dailyRecords: AttendanceDailyRecord[],
): AttendanceMemoReconciliation {
  const periodDaily = dailyRecords
    .filter((r) => r.employmentId === summary.employmentId && r.workDate.startsWith(summary.period))
    .sort((a, b) => a.workDate.localeCompare(b.workDate))

  const standardDayHours = 8
  const monthlyScheduledHours = round1(summary.basis?.plannedHours ?? summary.scheduledHours)
  const regularWorkedHours = round1(
    Math.max(0, summary.workedHours - (summary.overtimeHours ?? 0) - (summary.holidayHours ?? 0)),
  )
  const paidCreditHours = round1(Math.max(summary.paidCreditHours ?? 0, summary.leaveDays * standardDayHours))
  const rawGapHours = round1(
    summary.basis?.unpaidShortfallHours ??
      Math.max(0, monthlyScheduledHours - (regularWorkedHours + paidCreditHours)),
  )

  const adjustments: MemoAdjustmentLine[] = []
  let reductionHours = 0
  let unpaidExplainedHours = 0
  let recordedWorkdays = 0
  let unrecordedWorkdays = 0
  let baseScheduledHours = monthlyScheduledHours

  if (periodDaily.length > 0) {
    // Workdays are non-weekend/non-statutory/non-company-off recorded days
    const recordedPlannedDays = periodDaily.filter(
      (r) => !['WEEKEND', 'STATUTORY', 'COMPANY'].includes(r.offKind ?? ''),
    )
    recordedWorkdays = recordedPlannedDays.length
    const missingFromBasis = summary.basis?.missingDates?.length ?? 0
    const totalPlannedDays = summary.basis?.plannedDays ?? Math.round(monthlyScheduledHours / standardDayHours)
    unrecordedWorkdays = missingFromBasis || Math.max(0, totalPlannedDays - recordedWorkdays)
    baseScheduledHours = round1(recordedWorkdays * standardDayHours)

    // Group reduction memos
    const reductionRecords: Array<{ record: AttendanceDailyRecord; reduced: number }> = []
    const paidMemoRecords: AttendanceDailyRecord[] = []
    const unpaidMemoRecords: AttendanceDailyRecord[] = []

    for (const r of recordedPlannedDays) {
      const reduced = detectDailyReductionHours(r, standardDayHours)
      // Avoid double counting if pregnancy 2h reduction is already counted inside paidCreditHours
      const alreadyPaidCredit =
        r.payTreatment !== 'UNPAID' && (r.paidCreditHours ?? 0) >= reduced && reduced > 0
      if (reduced > 0 && !alreadyPaidCredit) {
        reductionRecords.push({ record: r, reduced })
        reductionHours += reduced
      }
      if (
        r.payTreatment !== 'UNPAID' &&
        r.payTreatment !== 'BENEFIT' &&
        ((r.paidCreditHours ?? 0) > 0 || (r.leaveHours ?? 0) > 0)
      ) {
        paidMemoRecords.push(r)
      }
      if (r.payTreatment === 'UNPAID' || r.absence || r.payTreatment === 'BENEFIT') {
        const missed = Math.max(0, standardDayHours - (r.workedHours ?? 0))
        if (missed > 0) {
          unpaidExplainedHours += missed
          unpaidMemoRecords.push(r)
        }
      }
    }

    reductionHours = round1(reductionHours)
    unpaidExplainedHours = round1(unpaidExplainedHours)

    // Summarize reduction groups
    if (reductionRecords.length > 0) {
      const grouped = groupMemoDailyRecords(reductionRecords.map((x) => x.record))
      for (const g of grouped) {
        const h = round1(
          reductionRecords
            .filter((x) => g.dates.includes(x.record.workDate))
            .reduce((sum, x) => sum + x.reduced, 0),
        )
        const perDay = g.dayCount > 0 ? round1(h / g.dayCount) : 0
        adjustments.push({
          label: g.note.split('·')[0].trim() || '근로시간 단축',
          hours: h,
          kind: 'REDUCTION',
          detail: `${g.dateLabel} (${g.dayCount}일 × ${perDay}시간 단축)`,
        })
      }
    }

    // Summarize paid credit memos (annual leave, paid training, paid sick, etc.)
    if (paidMemoRecords.length > 0) {
      const grouped = groupMemoDailyRecords(paidMemoRecords)
      for (const g of grouped) {
        const h = round1(
          paidMemoRecords
            .filter((r) => g.dates.includes(r.workDate))
            .reduce((sum, r) => sum + Math.max(r.paidCreditHours ?? 0, r.leaveHours ?? 0), 0),
        )
        if (h > 0) {
          adjustments.push({
            label: g.note.split('·')[0].trim() || '유급 인정',
            hours: h,
            kind: 'PAID_CREDIT',
            detail: `${g.dateLabel} (${g.dayCount}일 · ${g.payLabel})`,
          })
        }
      }
    }

    // Summarize unpaid / benefit documented memos
    if (unpaidMemoRecords.length > 0) {
      const grouped = groupMemoDailyRecords(unpaidMemoRecords)
      for (const g of grouped) {
        const h = round1(
          unpaidMemoRecords
            .filter((r) => g.dates.includes(r.workDate))
            .reduce((sum, r) => sum + Math.max(0, standardDayHours - (r.workedHours ?? 0)), 0),
        )
        if (h > 0) {
          adjustments.push({
            label: g.note.split('·')[0].trim() || '무급·휴직 사유',
            hours: h,
            kind: 'UNPAID_REASON',
            detail: `${g.dateLabel} (${g.dayCount}일 · ${g.payLabel})`,
          })
        }
      }
    }
  } else {
    // Fallback when only monthly summary exists without daily rows
    const issueItems = compactIssueItems(summary.issueNote ?? '')
    for (const item of issueItems) {
      if (item.includes('육아기 근로시간 단축') || item.includes('단축계약 적용')) {
        const daysMatch = /(\d+)\s*일/.exec(item)
        const dailyMatch = /1일\s*(\d+(?:\.\d+)?)\s*시간/.exec(item)
        const dCount = daysMatch ? Number(daysMatch[1]) : 0
        const perDay = dailyMatch ? Math.max(0, standardDayHours - Number(dailyMatch[1])) : 2
        const h = dCount > 0 ? round1(dCount * perDay) : rawGapHours
        if (h > 0) {
          reductionHours = round1(reductionHours + h)
          adjustments.push({
            label: '육아기 근로시간 단축',
            hours: h,
            kind: 'REDUCTION',
            detail: item,
          })
        }
      }
    }
    if (summary.absenceHours > 0) {
      unpaidExplainedHours = round1(summary.absenceHours)
      adjustments.push({
        label: '결근',
        hours: unpaidExplainedHours,
        kind: 'UNPAID_REASON',
        detail: `월 집계 결근 ${fmtH(unpaidExplainedHours)}`,
      })
    }
  }

  const requiredWorkHours = round1(Math.max(0, baseScheduledHours - reductionHours))
  const fulfilledHours = round1(regularWorkedHours + paidCreditHours)
  // Effective shortfall after applying memo-based reduction & documented unpaid reasons
  const gapAfterReduction = round1(Math.max(0, requiredWorkHours - fulfilledHours))
  const remainingShortfallHours = round1(Math.max(0, gapAfterReduction - unpaidExplainedHours))

  const hasIssue = attendanceIssue(summary) !== '정상'
  let verdict: MemoReviewVerdict = 'NORMAL'
  let badgeText = '정상'
  let verdictHeadline = '소정근로시간 기준 정상 충족'

  if (remainingShortfallHours > 0.05) {
    verdict = 'SHORTFALL'
    badgeText = `미달 확인 (${fmtH(remainingShortfallHours)})`
    verdictHeadline = `기타메모 반영 후에도 ${fmtH(remainingShortfallHours)} 미달 — 사유 확인 필요`
  } else if (unpaidExplainedHours > 0) {
    verdict = 'UNPAID_EXPLAINED'
    badgeText = `무급 사유 확인 (${fmtH(unpaidExplainedHours)})`
    verdictHeadline = `무급·휴직 사유 ${fmtH(unpaidExplainedHours)} 확인됨 (급여 공제·처리 대상)`
  } else if (reductionHours > 0) {
    verdict = 'MATCHED'
    badgeText = `검토 일치 (단축 ${fmtH(reductionHours)} 반영)`
    verdictHeadline = `기타메모 단축(${fmtH(reductionHours)}) 반영 시 근무시간 정확히 일치`
  } else if (paidCreditHours > 0 && hasIssue) {
    verdict = 'MATCHED'
    badgeText = `검토 일치 (유급 ${fmtH(paidCreditHours)} 반영)`
    verdictHeadline = `유급 휴가·공가(${fmtH(paidCreditHours)}) 반영 시 소정시간 정상 충족`
  } else if (hasIssue) {
    verdict = 'MATCHED'
    badgeText = '검토 일치'
    verdictHeadline = '기타메모 및 근무시간 기준 정상 일치'
  }

  const parts: string[] = [`기준 ${fmtH(baseScheduledHours)}`]
  if (reductionHours > 0) parts.push(`− 단축 ${fmtH(reductionHours)} = 필요 ${fmtH(requiredWorkHours)}`)
  const fulfilledFormula =
    paidCreditHours > 0
      ? `실근로 ${fmtH(regularWorkedHours)} + 유급 ${fmtH(paidCreditHours)} = ${fmtH(fulfilledHours)}`
      : `실근로 ${fmtH(regularWorkedHours)}`
  const formulaText = `${parts.join(' ')} · ${fulfilledFormula}`

  return {
    verdict,
    badgeText,
    verdictHeadline,
    formulaText,
    baseScheduledHours,
    monthlyScheduledHours,
    recordedWorkdays,
    unrecordedWorkdays,
    reductionHours,
    requiredWorkHours,
    regularWorkedHours,
    paidCreditHours,
    fulfilledHours,
    unpaidExplainedHours,
    rawGapHours,
    remainingShortfallHours,
    adjustments,
  }
}
