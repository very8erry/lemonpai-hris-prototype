import type { AttendanceDailyRecord } from '../../domain/types'

export interface GroupedMemoDay {
  key: string
  dateLabel: string
  dayCount: number
  payTreatment: AttendanceDailyRecord['payTreatment']
  payLabel: '유급' | '무급' | '고용보험 급여'
  note: string
  attachments: NonNullable<AttendanceDailyRecord['attachments']>
  dates: string[]
}

function parseDateParts(token: string): { year: number | null; month: number; day: number; raw: string } | null {
  const m = /^(?:(\d{4})-)?(\d{2})-(\d{2})$/.exec(token.trim())
  if (!m) return null
  return {
    year: m[1] ? Number(m[1]) : null,
    month: Number(m[2]),
    day: Number(m[3]),
    raw: token.trim(),
  }
}

function toDayNumber(year: number | null, month: number, day: number): number {
  const y = year ?? 2026
  return Math.floor(Date.UTC(y, month - 1, day) / 86_400_000)
}

function shortDate(d: { month: number; day: number }): string {
  return `${d.month}/${d.day}`
}

function formatRunShort(
  start: { month: number; day: number },
  end: { month: number; day: number },
): string {
  if (start.month === end.month && start.day === end.day) return shortDate(start)
  if (start.month === end.month) return `${start.month}/${start.day}~${end.day}`
  return `${start.month}/${start.day}~${end.month}/${end.day}`
}

function splitRuns(dates: string[]) {
  const unique = [...new Set(dates.map((d) => d.trim()).filter(Boolean))].sort()
  const parsed = unique.map(parseDateParts).filter((x): x is NonNullable<typeof x> => x !== null)
  if (!parsed.length) return []
  const runs: Array<{ start: (typeof parsed)[number]; end: (typeof parsed)[number]; count: number }> = []
  for (const item of parsed) {
    const prev = runs[runs.length - 1]
    if (prev && toDayNumber(item.year, item.month, item.day) - toDayNumber(prev.end.year, prev.end.month, prev.end.day) === 1) {
      prev.end = item
      prev.count += 1
    } else {
      runs.push({ start: item, end: item, count: 1 })
    }
  }
  return runs
}

/**
 * Formats dates into readable ranges:
 * - Single YYYY-MM-DD: '2026-12-10'
 * - Single contiguous YYYY-MM-DD run: '2026-12-05 ~ 2026-12-06'
 * - Multiple runs or MM-DD: '12/5~6, 12/12~13'
 */
export function formatCompactDateRanges(dates: string[]): string {
  const runs = splitRuns(dates)
  if (!runs.length) return [...new Set(dates)].join(', ')
  if (runs.length === 1) {
    const { start, end } = runs[0]
    if (start.year !== null && end.year !== null) {
      return start.raw === end.raw ? start.raw : `${start.raw} ~ ${end.raw}`
    }
    return formatRunShort(start, end)
  }
  return runs.map((r) => formatRunShort(r.start, r.end)).join(', ')
}

/**
 * Compact label for repeated 상태·이슈 items:
 * - 1 date: '12/10'
 * - 2 consecutive dates: '12/5~6, 2일'
 * - 2 non-consecutive dates: '12/5, 12/19'
 * - 3+ dates: '12/1~24, 17일' (same month) / '10/17~12/24, 48일' (cross-month)
 */
export function formatIssueDateSpan(dates: string[]): string {
  const unique = [...new Set(dates.map((d) => d.trim()).filter(Boolean))].sort()
  const parsed = unique.map(parseDateParts).filter((x): x is NonNullable<typeof x> => x !== null)
  if (!parsed.length) return unique.join(', ')
  if (parsed.length === 1) return shortDate(parsed[0])
  if (parsed.length === 2) {
    const [a, b] = parsed
    const isConsecutive = toDayNumber(b.year, b.month, b.day) - toDayNumber(a.year, a.month, a.day) === 1
    if (isConsecutive) return `${formatRunShort(a, b)}, 2일`
    return `${shortDate(a)}, ${shortDate(b)}`
  }
  const first = parsed[0]
  const last = parsed[parsed.length - 1]
  return `${formatRunShort(first, last)}, ${parsed.length}일`
}

/**
 * Splits a raw issueNote into deduplicated, date-grouped human-readable items.
 * Only splits on ' / ' immediately preceding a date token so internal slashes
 * such as '1일 6시간 / 주 30시간' remain intact.
 */
export function compactIssueItems(rawIssueNote: string): string[] {
  const trimmed = rawIssueNote.trim()
  if (!trimmed) return []
  const parts = trimmed
    .split(/\s+\/\s+(?=(?:\d{4}-)?\d{2}-\d{2}\s+)/)
    .map((s) => s.trim())
    .filter(Boolean)

  const datedGroups = new Map<string, string[]>()
  const plainItems = new Set<string>()
  const order: Array<{ kind: 'dated' | 'plain'; key: string }> = []

  for (const part of parts) {
    const m = /^((?:\d{4}-)?\d{2}-\d{2})\s+(.+)$/.exec(part)
    if (m) {
      const dateToken = m[1]
      const text = m[2].trim()
      if (!datedGroups.has(text)) {
        datedGroups.set(text, [])
        order.push({ kind: 'dated', key: text })
      }
      datedGroups.get(text)!.push(dateToken)
    } else if (!plainItems.has(part)) {
      plainItems.add(part)
      order.push({ kind: 'plain', key: part })
    }
  }

  return order.map((entry) => {
    if (entry.kind === 'plain') return entry.key
    const dates = datedGroups.get(entry.key) ?? []
    return `${entry.key} (${formatIssueDateSpan(dates)})`
  })
}

export function compactIssueNote(rawIssueNote: string): string {
  return compactIssueItems(rawIssueNote).join(' · ')
}

/**
 * Groups daily attendance memo records ONLY when payTreatment, activity, offKind,
 * and note text are all identical. Different leave/education/rest reasons stay separate.
 */
export function groupMemoDailyRecords(records: AttendanceDailyRecord[]): GroupedMemoDay[] {
  const sorted = [...records].sort((a, b) => a.workDate.localeCompare(b.workDate))
  const groups = new Map<
    string,
    {
      payTreatment: AttendanceDailyRecord['payTreatment']
      payLabel: '유급' | '무급' | '고용보험 급여'
      note: string
      dates: string[]
      attachments: NonNullable<AttendanceDailyRecord['attachments']>
      attachmentIds: Set<string>
    }
  >()

  for (const r of sorted) {
    const payLabel: '유급' | '무급' | '고용보험 급여' =
      r.payTreatment === 'UNPAID'
        ? '무급'
        : r.payTreatment === 'BENEFIT'
          ? '고용보험 급여'
          : '유급'
    const note = (r.note || '첨부 증빙').trim()
    const key = `${payLabel}||${r.activity ?? 'WORK'}||${r.offKind ?? ''}||${note}`

    let bucket = groups.get(key)
    if (!bucket) {
      bucket = {
        payTreatment: r.payTreatment,
        payLabel,
        note,
        dates: [],
        attachments: [],
        attachmentIds: new Set<string>(),
      }
      groups.set(key, bucket)
    }
    if (!bucket.dates.includes(r.workDate)) {
      bucket.dates.push(r.workDate)
    }
    for (const att of r.attachments ?? []) {
      if (!bucket.attachmentIds.has(att.id)) {
        bucket.attachmentIds.add(att.id)
        bucket.attachments.push(att)
      }
    }
  }

  return [...groups.entries()].map(([key, bucket]) => ({
    key,
    dateLabel: formatCompactDateRanges(bucket.dates),
    dayCount: bucket.dates.length,
    payTreatment: bucket.payTreatment,
    payLabel: bucket.payLabel,
    note: bucket.note,
    attachments: bucket.attachments,
    dates: bucket.dates,
  }))
}
