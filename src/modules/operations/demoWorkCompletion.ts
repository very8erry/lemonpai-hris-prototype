import { demoFile } from '../../domain/attachments'
import type { EmployeeView } from '../../domain/types'
import { issueSteps, validateIssueProgress } from '../../app/issueProgress'
import type { CalendarEvent, Issue } from './operations'
import { addDays, makeTask, smeTemplate, stage, validateWork } from './workSchedule'

export const DEMO_WORK_CUTOFF = '2026-12-18'
export const DEMO_WORK_META_KEY = 'demoWorkCompleted_20261218'

export function buildDemoUrgentEvents(): CalendarEvent[] {
  const at = `${DEMO_WORK_CUTOFF}T18:00:00+09:00`

  const doneStage = stage('취득신고 보완·재접수 확인', '2026-12-15', '2026-12-15', '신고 접수', 0.5, 1.5)
  doneStage.status = '완료'
  doneStage.completedAt = '2026-12-15'
  doneStage.owner = '인사 담당'
  doneStage.actualHours = 1
  doneStage.checks = doneStage.checks.map((c) => ({ ...c, done: true }))
  doneStage.files = [
    demoFile(
      'URGENT-20261215-증빙.txt',
      '긴급 · 중도입사자 4대보험 취득신고 보완 접수 완료 (2026-12-15 기준)',
    ),
  ]
  doneStage.note = '2026-12-15 당일 보완 접수 및 공단 확인 완료'

  const u1 = makeTask(
    'URGENT-DEMO-1',
    '2026-12',
    '긴급 · 중도입사자 4대보험 취득신고 보완',
    '긴급·수시',
    [doneStage],
  )
  u1.id = 'URGENT-DEMO-20261215'
  u1.important = true
  u1.note = '수시 긴급 처리 건 · 12/15 완료'
  u1.createdAt = '2026-12-15T09:00:00+09:00'
  u1.updatedAt = at
  u1.work!.urgent = true
  u1.work!.manual = true
  u1.work!.status = '완료'
  u1.work!.purpose = '중도입사자 4대보험 취득신고 누락분 당일 보완 접수'
  u1.work!.approval = { approvedAt: at, approvedBy: 'SYSTEM', proposalId: 'DEMO-URGENT-1' }
  u1.work!.history = [{ at, reason: '12/18 기준 더미 긴급 업무 정상 완료' }]

  const u2Stage = stage('부양가족 공제 요건 확인·회신', '2026-12-22', '2026-12-22', '직원 통보', 0.5, 1)
  u2Stage.owner = '인사 담당'
  const u2 = makeTask(
    'URGENT-DEMO-2',
    '2026-12',
    '긴급 · 연말정산 부양가족 공제 질의 회신',
    '긴급·수시',
    [u2Stage],
  )
  u2.id = 'URGENT-DEMO-20261222'
  u2.important = true
  u2.note = '수시 긴급 질의 회신 예정 건'
  u2.createdAt = '2026-12-18T14:00:00+09:00'
  u2.updatedAt = at
  u2.work!.urgent = true
  u2.work!.manual = true
  u2.work!.status = '예정'
  u2.work!.purpose = '직원 개별 연말정산 부양가족 기본공제 대상 여부 확인 및 회신'
  u2.work!.approval = { approvedAt: at, approvedBy: 'SYSTEM', proposalId: 'DEMO-URGENT-2' }
  u2.work!.history = [{ at, reason: '더미 긴급·수시 일정 등록' }]

  const u3Stage = stage('급여 계좌 변경 증빙 대조·반영', '2026-12-24', '2026-12-24', '내부 작업', 0.5, 1)
  u3Stage.status = '진행중'
  u3Stage.owner = '인사 담당'
  const u3 = makeTask(
    'URGENT-DEMO-3',
    '2026-12',
    '긴급 · 12월 급여 이체 계좌 변경 건 확인',
    '긴급·수시',
    [u3Stage],
  )
  u3.id = 'URGENT-DEMO-20261224'
  u3.important = true
  u3.note = '12/25 급여 지급 전 최종 계좌 검증 진행'
  u3.createdAt = '2026-12-18T16:30:00+09:00'
  u3.updatedAt = at
  u3.work!.urgent = true
  u3.work!.manual = true
  u3.work!.status = '진행중'
  u3.work!.purpose = '12월 급여 지급 전 통장사본 대조 및 이체파일 계좌 반영'
  u3.work!.approval = { approvedAt: at, approvedBy: 'SYSTEM', proposalId: 'DEMO-URGENT-3' }
  u3.work!.history = [{ at, reason: '더미 긴급·수시 일정 등록' }]

  return [u1, u2, u3]
}

export function completeWorkEventThroughCutoff(
  event: CalendarEvent,
  cutoff = DEMO_WORK_CUTOFF,
  employees: Pick<EmployeeView, 'employmentId'>[] = [],
): { event: CalendarEvent; changed: boolean } {
  const orig = event.work
  if (
    !orig ||
    orig.deletedAt ||
    orig.manual ||
    orig.grantId ||
    orig.workflowDocumentId ||
    orig.applicability === '적용 제외' ||
    ['완료', '취소'].includes(orig.status) ||
    event.startDate > cutoff
  ) {
    return { event, changed: false }
  }

  const next = structuredClone(event)
  const w = next.work!
  const at = `${cutoff}T18:00:00+09:00`

  const uniformDocAcrossCutoff =
    w.templateId.startsWith('DOC-') &&
    w.stages.length === 3 &&
    w.stages.every(
      (s) =>
        s.startDate <= cutoff &&
        s.endDate > cutoff &&
        s.startDate === w.stages[0].startDate &&
        s.endDate === w.stages[0].endDate,
    )

  const completeStage = (idx: number, completedAt: string) => {
    const s = w.stages[idx]
    s.status = '완료'
    s.completedAt = completedAt
    s.owner = s.owner || w.owner || '인사 담당'
    s.actualHours = s.actualHours || Math.max(0.5, s.estimateMin || 1)
    s.checks = s.checks.map((c) => ({ ...c, done: true }))
    s.note = s.note || `${cutoff} 기준 정상 처리 완료`
    if (s.evidenceRequired && !s.files.length) {
      const safeId = w.templateId.replace(/[^A-Za-z0-9_-]/g, '_')
      s.files = [
        demoFile(
          `${safeId}-${idx + 1}.txt`,
          `${event.title} · ${s.title} 완료 증빙 (${cutoff} 기준 정상 처리)`,
        ),
      ]
    }
  }

  if (uniformDocAcrossCutoff) {
    const firstCompleted = w.stages[0].startDate <= '2026-12-11' ? '2026-12-11' : cutoff
    completeStage(0, firstCompleted)
    completeStage(1, cutoff)
    w.stages[2].status = '진행중'
    w.stages[2].owner = w.stages[2].owner || w.owner || '인사 담당'
    w.status = '진행중'
  } else {
    let anyChanged = false
    for (let idx = 0; idx < w.stages.length; idx++) {
      const s = w.stages[idx]
      if (s.status === '취소') continue
      if (s.status === '완료') {
        if (!s.completedAt || s.checks.some((c) => c.required && !c.done) || (s.evidenceRequired && !s.files.length)) {
          completeStage(idx, s.completedAt || s.endDate)
          anyChanged = true
        }
        continue
      }
      if (s.endDate <= cutoff) {
        completeStage(idx, s.endDate)
        anyChanged = true
      } else if (s.startDate <= cutoff && s.endDate > cutoff) {
        if (s.status !== '진행중') {
          s.status = '진행중'
          s.owner = s.owner || w.owner || '인사 담당'
          anyChanged = true
        }
      }
    }
    if (!anyChanged) return { event, changed: false }

    if (w.stages.every((s) => s.status === '완료')) {
      w.status = '완료'
      if (w.templateId === smeTemplate.id) {
        w.applicability = '적용'
        if (w.certificate) {
          const yr = Number(w.period.slice(0, 4))
          if (Number.isInteger(yr)) {
            w.certificate.issuedFrom = `${yr}-04-01`
            w.certificate.issuedTo = `${yr + 1}-03-31`
          }
        }
      }
    } else if (w.stages.some((s) => s.status === '완료' || s.status === '진행중')) {
      w.status = '진행중'
    }
  }

  w.revision = (orig.revision ?? 0) + 1
  w.history = [...(orig.history ?? []), { at, reason: `${cutoff} 기준 더미 업무 정상 처리·완료` }]
  next.updatedAt = at

  const validationEmployees =
    employees.length > 0
      ? employees
      : (next.employmentIds ?? []).map((employmentId) => ({ employmentId }))
  validateWork(next, validationEmployees)

  return { event: next, changed: true }
}

export function syncIssueProgressThroughCutoff(
  issue: Issue,
  cutoff = DEMO_WORK_CUTOFF,
): { issue: Issue; changed: boolean } {
  if (
    issue.status === 'CLOSED' ||
    issue.occurredDate > cutoff ||
    !/산재|요양|임신|출산|육아|중대/.test(issue.category)
  ) {
    return { issue, changed: false }
  }

  const steps = issueSteps(issue)
  let changed = false
  let startedNext = false
  const nextSteps = steps.map((p, idx) => {
    if (p.status === '완료' || p.status === '해당없음') return p
    const due = p.dueDate || addDays(issue.occurredDate, idx * 14)
    if (due && due <= cutoff) {
      changed = true
      return {
        ...p,
        dueDate: due,
        status: '완료' as const,
        completedAt: p.completedAt || due,
        owner: p.owner || '인사 담당',
        note: p.note || `${cutoff} 기준 처리 완료`,
      }
    }
    if (!startedNext && due > cutoff) {
      startedNext = true
      if (p.status !== '진행' || !p.dueDate) {
        changed = true
        return {
          ...p,
          dueDate: due,
          status: '진행' as const,
          owner: p.owner || '인사 담당',
        }
      }
    }
    return p
  })

  if (!changed) return { issue, changed: false }
  validateIssueProgress(nextSteps)
  const allDone = nextSteps.every((s) => s.status === '완료' || s.status === '해당없음')
  return {
    issue: {
      ...issue,
      progress: nextSteps,
      status: allDone ? 'CLOSED' : issue.status,
    },
    changed: true,
  }
}
