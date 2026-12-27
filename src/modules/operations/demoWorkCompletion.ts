import { demoFile } from '../../domain/attachments'
import type {
  EmployeeView,
  LeaveCase,
  PayrollResult,
  PayrollRun,
  RetirementSettlement,
  YearEndTaxCase,
} from '../../domain/types'
import { issueSteps, issuesFromLeaves, validateIssueProgress } from '../../app/issueProgress'
import { defaultYearEndRequirements } from '../payroll/yearEndDocuments'
import type { CalendarEvent, Issue } from './operations'
import { addDays, makeTask, smeTemplate, stage, validateWork } from './workSchedule'

export const DEMO_WORK_CUTOFF = '2026-12-18'
export const DEMO_WORK_META_KEY = 'demoOpsCompleted_20261218_v3'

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
  u3.note = '12/24 급여 지급 전 최종 계좌 검증 진행'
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
        if (
          !s.completedAt ||
          s.checks.some((c) => c.required && !c.done) ||
          (s.evidenceRequired && !s.files.length)
        ) {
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
    !/산재|요양|임신|출산|육아|중대|가족돌봄/.test(issue.category)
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

export function buildCompletedLeaveIssues(
  leaves: LeaveCase[],
  existingIssues: Issue[],
  cutoff = DEMO_WORK_CUTOFF,
): Issue[] {
  const updated: Issue[] = []

  // Materialize derived leave issues up to cutoff
  const derived = issuesFromLeaves(leaves, existingIssues, cutoff)
  const candidates: Issue[] = [...existingIssues, ...derived]

  for (const raw of candidates) {
    if (raw.id === 'CASE-LC-DEMO-V074-parental') {
      const normalized: Issue = {
        ...raw,
        category: '육아',
        title: '육아휴직·복귀 진행 관리',
      }
      const steps = issueSteps({ ...normalized, progress: undefined })
      const done = steps.map((s, idx) => {
        if (idx === 0) {
          return { ...s, status: '완료' as const, owner: '인사 담당', dueDate: '2026-06-10', completedAt: '2026-06-10', note: '육아휴직 사전 상담 및 신청 요건·일정 안내 완료' }
        }
        if (idx === 1) {
          return { ...s, status: '완료' as const, owner: '인사 담당', dueDate: '2026-06-18', completedAt: '2026-06-18', note: '육아휴직(2026-07-01~09-30, 3개월) 신청 접수 및 승인 완료' }
        }
        if (idx === 2) {
          return { ...s, status: '완료' as const, owner: '인사 담당', dueDate: '2026-06-25', completedAt: '2026-06-25', note: '국민연금 납부예외·건강보험 유예·고용보험 육아휴직급여 확인서 처리 완료' }
        }
        if (idx === 3) {
          return { ...s, status: '완료' as const, owner: '인사 담당', dueDate: '2026-08-14', completedAt: '2026-08-14', note: '휴직 중 경과 점검 및 복귀 의사·시기 확인 완료' }
        }
        if (idx === 4) {
          return { ...s, status: '완료' as const, owner: '인사 담당', dueDate: '2026-09-15', completedAt: '2026-09-15', note: '2026-10-01 정상 복귀 협의 및 부서 배치·업무 인수인계 확인 완료' }
        }
        if (idx === 5) {
          return { ...s, status: '완료' as const, owner: '인사 담당', dueDate: '2026-09-22', completedAt: '2026-09-22', note: '복귀 후 육아기 근로시간 단축·잔여 육아휴직 추후 사용 여부 검토 완료 — 당장 미사용·추후 필요 시 신청하기로 확인' }
        }
        return { ...s, status: '완료' as const, owner: '인사 담당', dueDate: '2026-10-05', completedAt: '2026-10-05', note: '2026-10-01 정상 복직·4대보험 납부 재개 및 급여 원상복구 확인 완료' }
      })
      validateIssueProgress(done)
      updated.push({ ...normalized, progress: done, status: 'CLOSED' })
      continue
    }

    if (raw.id === 'CASE-LC-DEMO-V074-maternity') {
      const steps = issueSteps({ ...raw, progress: undefined })
      const prog = steps.map((s, idx) => {
        if (idx === 0) {
          return { ...s, status: '완료' as const, owner: '인사 담당', dueDate: '2026-07-01', completedAt: '2026-07-01', note: '출산전후휴가 사전 상담·진단서 접수 완료' }
        }
        if (idx === 1) {
          return { ...s, status: '완료' as const, owner: '인사 담당', dueDate: '2026-07-18', completedAt: '2026-07-18', note: '임신기 근로시간 단축 기간(1일 2시간, 임금 보전) 정산 완료' }
        }
        if (idx === 2) {
          return { ...s, status: '완료' as const, owner: '인사 담당', dueDate: '2026-07-15', completedAt: '2026-07-15', note: '출산전후휴가(2026-07-19~10-16) 승인·근태 반영 완료' }
        }
        if (idx === 3) {
          return { ...s, status: '완료' as const, owner: '인사 담당', dueDate: '2026-09-20', completedAt: '2026-09-20', note: '최초 60일 통상임금 지급 및 30일 고용보험 급여 확인 완료' }
        }
        if (idx === 4) {
          return { ...s, status: '완료' as const, owner: '인사 담당', dueDate: '2026-10-08', completedAt: '2026-10-08', note: '출산휴가 종료 전 육아휴직 사용 의사 면담·검토 완료 — 즉시 육아휴직은 추후 분할사용으로 미루고 10/17부터 육아기 근로시간 단축 우선 적용 확정' }
        }
        if (idx === 5) {
          return { ...s, status: '진행' as const, owner: '인사 담당', dueDate: '2026-12-31', completedAt: '', note: '육아기 단축(주 30시간, 2026-10-17~12-31) 운영 및 단축급여 확인 중' }
        }
        return { ...s, status: '대기' as const, owner: '인사 담당', dueDate: '2027-01-04', completedAt: '', note: '단축 종료 후 정상 근무 복원 확인 예정' }
      })
      validateIssueProgress(prog)
      updated.push({ ...raw, progress: prog, status: 'OPEN' })
      continue
    }

    if (raw.id === 'CASE-LC-DEMO-V074-family') {
      const steps = issueSteps({ ...raw, progress: undefined })
      const done = steps.map((s, idx) => ({
        ...s,
        status: '완료' as const,
        owner: '인사 담당',
        dueDate: addDays('2026-10-01', idx),
        completedAt: addDays('2026-10-01', idx),
        note: '가족돌봄휴가(2026-10-02) 무급 반영·종결 완료',
      }))
      validateIssueProgress(done)
      updated.push({ ...raw, progress: done, status: 'CLOSED' })
      continue
    }

    if (raw.id === 'ISS-LEMON-PERSONAL-1') {
      const steps = issueSteps({ ...raw, category: '육아', progress: undefined })
      const done = steps.map((s, idx) => {
        const due = addDays(raw.occurredDate, (idx + 1) * 7)
        const note =
          idx === 5
            ? '복귀 후 육아기 근로시간 단축·잔여 육아휴직 사용 의사 검토 완료 — 당장 미사용·추후 필요 시 신청하기로 확인'
            : '육아휴직 복귀 지원 절차 검토 및 처리 완료'
        return {
          ...s,
          status: '완료' as const,
          owner: '인사 담당',
          dueDate: due,
          completedAt: due,
          note,
        }
      })
      validateIssueProgress(done)
      updated.push({ ...raw, progress: done, status: 'CLOSED' })
      continue
    }

    const synced = syncIssueProgressThroughCutoff(raw, cutoff)
    if (synced.changed) {
      updated.push(synced.issue)
    }
  }

  return updated
}

export function completeYearEndCasesThroughCutoff(
  existingCases: YearEndTaxCase[],
  employees: EmployeeView[],
  paidRuns2026: PayrollRun[],
  paidResults2026: PayrollResult[],
  cutoff = DEMO_WORK_CUTOFF,
): YearEndTaxCase[] {
  const out: YearEndTaxCase[] = []
  const now = `${cutoff}T18:00:00+09:00`

  // 1. Confirm all 2025 taxYear cases (already completed in Feb/Mar 2026)
  for (const raw of existingCases) {
    if (raw.taxYear !== 2025 || raw.status === 'CONFIRMED') continue
    const estimatedFinalTax =
      raw.estimatedFinalTax !== null
        ? raw.estimatedFinalTax
        : Math.round((raw.incomeTaxWithheld * 0.9) / 10) * 10
    const settlementAmount = estimatedFinalTax - raw.incomeTaxWithheld
    const documentReview = defaultYearEndRequirements.map((req) => ({
      requirementId: req.id,
      status: '검토완료' as const,
      reviewer: 'HR_ADMIN',
      reviewedAt: '2026-02-05',
      note: '2025년 귀속 간소화·증빙 검토 완료',
      files: [],
    }))
    out.push({
      ...raw,
      status: 'CONFIRMED',
      estimatedFinalTax,
      settlementAmount,
      collection: {
        requested: '2026-01-15',
        received: '2026-01-23',
        supplement: '',
        excluded: '',
        owner: '인사 담당',
      },
      documentReview,
      manualEdited: true,
      editReason: '2025년 귀속 연말정산 정상 확정 처리 (2026-02-20 완료)',
      updatedAt: now,
    })
  }

  // 2. Seed or annotate 2026 taxYear prep cases (12월 사전 안내 단계)
  const existing2026 = existingCases.filter((c) => c.taxYear === 2026)
  if (existing2026.length > 0) {
    for (const raw of existing2026) {
      if (raw.status === 'CONFIRMED' || raw.collection?.requested) continue
      out.push({
        ...raw,
        collection: {
          requested: '2026-12-15',
          received: '',
          supplement: '',
          excluded: '',
          owner: '인사 담당',
        },
        editReason: raw.editReason || '2026년 귀속 연말정산 사전 안내 완료 (2027-01-15 간소화 개통 예정)',
        updatedAt: now,
      })
    }
  } else {
    const paidRunIds2026 = new Set(
      paidRuns2026.filter((r) => r.period.startsWith('2026-') && r.status === 'PAID').map((r) => r.id),
    )
    const resultsByEmp = new Map<string, PayrollResult[]>()
    for (const res of paidResults2026) {
      if (!paidRunIds2026.has(res.runId)) continue
      const list = resultsByEmp.get(res.employmentId) ?? []
      list.push(res)
      resultsByEmp.set(res.employmentId, list)
    }

    for (const emp of employees) {
      if (emp.hireDate > '2026-12-31' || (emp.terminationDate && emp.terminationDate < '2026-01-01')) {
        continue
      }
      const empResults = resultsByEmp.get(emp.employmentId) ?? []
      const grossPay = empResults.reduce((s, r) => s + r.grossPay, 0)
      const incomeTaxWithheld = empResults.reduce((s, r) => s + r.incomeTax, 0)
      const localTaxWithheld = empResults.reduce((s, r) => s + r.localIncomeTax, 0)
      out.push({
        id: `YE-2026-${emp.employmentId}`,
        employmentId: emp.employmentId,
        taxYear: 2026,
        grossPay,
        incomeTaxWithheld,
        localTaxWithheld,
        basicDeductionCount: 1,
        childCount: 0,
        status: 'DRAFT',
        estimatedFinalTax: null,
        settlementAmount: null,
        ruleVersion: 'KR-YE-2026-PREP',
        collection: {
          requested: '2026-12-15',
          received: '',
          supplement: '',
          excluded: '',
          owner: '인사 담당',
        },
        editReason: '2026년 귀속 연말정산 사전 안내 완료 (2027-01-15 간소화 개통 예정)',
        updatedAt: now,
      })
    }
  }

  return out
}

export function completeRetirementsThroughCutoff(
  settlements: RetirementSettlement[],
  cutoff = DEMO_WORK_CUTOFF,
): RetirementSettlement[] {
  const maxTermDate = addDays(cutoff, -14)
  return settlements
    .filter((s) => s.status === 'DRAFT' && s.terminationDate <= maxTermDate)
    .map((s) => ({
      ...s,
      status: 'CONFIRMED' as const,
      manualEdited: true,
      confirmedAt: `${addDays(s.terminationDate, 10)}T17:00:00+09:00`,
      confirmedBy: 'HR_ADMIN',
      note: s.note ? `${s.note} · 지급기한 내 정산 확정` : '지급기한 내 정산 확정',
    }))
}

/** Only the original automatic plans may be re-templated. Never infer user completion from dates. */
// The earliest 12/18 demo was also distributed in backups without the seed marker.
// Identify the actual workflow and evidence rather than relying on the DB revision.
export function oldDecemberPayroll(event:CalendarEvent){
  const w=event.work
  const dates=['09-11','14-15','16-16','16-18','18-18','18-21','22-22','22-23','24-24','24-28','28-29']
  const titles=['근태·수당·공제·인사변동 취합','내부 검증·전달본 확정','급여 담당자에게 자료 전달','내부 급여 계산·질의·회신','내부 크로스체크','수정 요청·회신·재검증','회사 최종 승인','이체파일 검증·자금 준비','급여 지급 확인','명세서 교부·오류 후속 처리','세무사에게 최종 지급자료 전달']
  return w?.templateId==='PAYROLL' && w.period==='2026-12' && w.status==='진행중' &&
    !w.manual && !event.note && !event.supersededBy && !w.deletedAt && w.applicability==='적용' &&
    w.stages.length===11 && w.stages.every((s,i)=>!s.manual&&!s.files.length&&!s.receiptDate&&
      !s.externalHours&&!s.waitingHours&&!s.employeeHours&&s.title===titles[i]&&
      s.startDate==='2026-12-'+dates[i].slice(0,2)&&s.endDate==='2026-12-'+dates[i].slice(3)&&
      s.status===(i<5?'완료':i===5?'진행중':'예정')&&
      (!s.completedAt||i<5&&s.completedAt===s.endDate)&&
      (!s.note||i<5&&s.note===DEMO_WORK_CUTOFF+' 기준 정상 처리 완료')&&
      (!s.actualHours||i<5&&s.actualHours===Math.max(.5,s.estimateMin))&&
      s.checks.every(c=>!c.done||i<5))
}

export function refreshSettlementPlan(
  old: CalendarEvent,
  plan: CalendarEvent,
  demo: boolean,
  now: string,
): CalendarEvent | undefined {
  const prior = old.work, target = plan.work
  if (!prior || !target || old.id !== plan.id || !['MONTH-0','PAYROLL'].includes(prior.templateId) ||
      prior.templateId !== target.templateId || old.supersededBy || prior.deletedAt ||
      prior.approval?.proposalId !== 'INITIAL-'+old.id || old.note || prior.manual ||
      prior.applicability !== '적용' || prior.stages.length !== target.stages.length ||
      prior.stages.some((s,i)=>s.manual || s.files.length || s.receiptDate || s.externalHours ||
        s.waitingHours || s.employeeHours || s.checks.length !== target.stages[i].checks.length)) return

  // The previous 12/18 training snapshot marked early steps done. Only that exact, untouched
  // snapshot can be reprojected. Its previous record is archived in the same DB transaction.
  const payroll = prior.templateId === 'PAYROLL'
  const legacy = payroll ? prior.stages[0].title==='근태·수당·공제·인사변동 취합'
    : prior.stages[0].title==='근태 마감·승인 확인 준비'
  const priorWeek = payroll && old.startDate==='2026-12-18' && old.endDate==='2026-12-24' &&
    prior.stages.every((s,i)=>s.title===target.stages[i].title &&
      s.startDate===s.endDate && s.startDate==='2026-12-'+[18,18,21,21,22,22,23,23,24,24,24][i])
  const snapshot = demo && (legacy || priorWeek) && prior.period==='2026-12' && prior.status==='진행중' &&
    ((prior.revision===1 && prior.history.length===1) ||
      (priorWeek && prior.revision===2 && prior.history.length===2 &&
        prior.history[1].reason==='지급 주간 검토·월말 근태 대조 일정 갱신')) &&
    prior.history[0].reason===DEMO_WORK_CUTOFF+' 기준 더미 업무 정상 처리·완료' &&
    prior.stages.every(s=>{
      const done = s.endDate <= DEMO_WORK_CUTOFF
      return s.status === (done?'완료':s.startDate<=DEMO_WORK_CUTOFF?'진행중':'예정') &&
        s.completedAt === (done?s.endDate:'') && s.checks.every(c=>c.done===done) &&
        s.note === (done?DEMO_WORK_CUTOFF+' 기준 정상 처리 완료':'') &&
        s.actualHours === (done?Math.max(.5,s.estimateMin||1):0)
    })
  const unused = prior.status==='예정' &&
    prior.stages.every(s=>s.status==='예정' && !s.completedAt && !s.actualHours && !s.note && !s.checks.some(c=>c.done))
  if (!unused && !snapshot) return
  if (!payroll && target.stages[0].title!=='월말 실제 근태·승인 누락 확인') return

  const next = structuredClone(old)
  const w = next.work!
  next.startDate = plan.startDate
  next.endDate = plan.endDate
  w.stages = target.stages.map((s,i)=>({
    ...s, id:prior.stages[i].id,
    checks:s.checks.map((c,j)=>({...c,id:prior.stages[i].checks[j].id})),
  }))
  w.rule = target.rule
  w.condition = target.condition
  w.status = '예정'
  if (payroll) {
    w.anchorType = target.anchorType
    w.payrollAnchor = target.payrollAnchor
    w.payrollRunId = target.payrollRunId
    w.payrollReview = target.payrollReview
    w.delegation = target.delegation
    w.delegationScope = target.delegationScope
  }
  if (JSON.stringify(old)===JSON.stringify(next)) return
  const result = snapshot ? completeWorkEventThroughCutoff(next).event : next
  result.updatedAt = now
  result.work!.revision = prior.revision+1
  result.work!.history = [...prior.history, {at:now,reason:'지급 주간 검토·월말 근태 대조 일정 갱신'}]
  return result
}
