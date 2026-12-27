import React from 'react'
import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import { renderToStaticMarkup } from 'react-dom/server'
import { IndexedDbHrRepository } from '../src/infrastructure/db/indexedDb'
import { PayrollService } from '../src/modules/payroll/payrollService'
import { FilingPanel } from '../src/modules/payroll/FilingPanel'
import { DailyRecordModal } from '../src/modules/payroll/DailyWorkerPage'
import { AttendanceCalendar, LeaveCaseEditor } from '../src/modules/attendance/AttendanceTools'
import { WorkContractEditor } from '../src/modules/core-hr/WorkContractEditor'
import { EdiInsuranceWorksheet } from '../src/modules/payroll/EdiInsuranceWorksheet'
import { RemunerationWorksheet } from '../src/modules/payroll/RemunerationWorksheet'
import { buildRemunerationDataset, summarizeMonthlyDiffCauses } from '../src/modules/payroll/remunerationReconciliation'
import { WorkSchedulePage } from '../src/modules/operations/WorkSchedulePage'
import { GanttTimeline } from '../src/modules/operations/GanttTimeline'
import { DailyPayrollChart } from '../src/app/DashboardCharts'
import {
  addManualNotice,
  addTrackerKeyword,
  countKeywordMatches,
  defaultTrackerState,
  hrWorkSites,
  mergeSeedNotices,
  removeTrackerKeyword,
  resetTrackerKeywords,
  toggleTrackerKeyword,
  unreadTrackerNotices,
  updateNoticeStatus,
} from '../src/modules/operations/regulatoryTracker'
import { DashboardTrackerAlert, RegulatoryTrackerPage } from '../src/modules/operations/RegulatoryTrackerPage'
import {
  buildDemoWelfareCases,
  calculateCriterionScore,
  calculateWelfareTotal,
  defaultWelfareRubric,
  toggleRubricItem,
} from '../src/modules/operations/welfareRubric'
import { WelfarePanel } from '../src/modules/operations/WelfarePanel'
import {
  atsFeatureMatrix,
  computeAtsAnalytics,
  defaultEnterpriseAtsState,
} from '../src/modules/recruiting/enterpriseAtsData'
import { EnterpriseAtsPage } from '../src/modules/recruiting/EnterpriseAtsPage'
import {
  collectIndicatorEvidence,
  collectStageEvidence,
  getCompetencyRubric,
  getLevelEvidenceSpec,
  getToolEvidenceSpec,
  opmLevels,
  recommendLevelFromChecklist,
} from '../src/modules/performance/rubrics'
import type { Round } from '../src/modules/performance/model'
import { buildStageWindows, createCatalog } from '../src/modules/performance/structure'
import { TheoryReference, evaluationTheorySources } from '../src/modules/performance/TheoryReference'
import { compactIssueItems, compactIssueNote, groupMemoDailyRecords } from '../src/modules/attendance/memoGrouping'
import { reconcileAttendanceWithMemos } from '../src/modules/attendance/memoReconciliation'
import { MemoReconciliationCell } from '../src/modules/attendance/MemoReconciliationCell'
import { attendanceIssue } from '../src/modules/attendance/attendanceFiles'
import type { AttendanceDailyRecord, PayrollEntry, PayrollResult, PayrollRun } from '../src/domain/types'

Object.assign(globalThis, { React })

const repo = new IndexedDbHrRepository()
await repo.initialize()
const service = new PayrollService(repo)
const employees = await repo.listEmployees()
const companyInfo = await service.companyInfo()

// 1. Withholding HomeTax icon appears right of 원천징수이행상황신고자료 대사
const filingMarkup = renderToStaticMarkup(<FilingPanel runs={[]} service={service} />)
const reconcileIdx = filingMarkup.indexOf('원천징수이행상황신고자료 대사')
const siteIconIdx = filingMarkup.indexOf('aria-label="신고처 홈페이지"')
assert(reconcileIdx > -1 && siteIconIdx > -1, '대사 버튼과 홈택스 아이콘이 모두 렌더링되어야 함')
assert(reconcileIdx < siteIconIdx, '홈택스 아이콘이 원천징수이행상황신고자료 대사 오른쪽에 위치해야 함')

// 2. Gantt label changed from PM 간트차트 -> 간트차트 & unified day dropdown (월 전체 + 1일..31일)
const workScheduleMarkup = renderToStaticMarkup(<WorkSchedulePage service={service} />)
assert(workScheduleMarkup.includes('월간 간트'), '업무일정에 간트차트 버튼이 있어야 함')
assert(!workScheduleMarkup.includes('PM 간트차트'), 'PM 간트차트 문구가 제거되어야 함')
assert(workScheduleMarkup.includes('aria-label="조회 일자"'), '조회 일자 드롭박스가 렌더링되어야 함')
assert(workScheduleMarkup.includes('>월 전체</option>'), '조회 일자 드롭박스에 월 전체 옵션이 있어야 함')
assert(workScheduleMarkup.includes('>1일</option>') && workScheduleMarkup.includes('>31일</option>'), '조회 일자 드롭박스에 1일~말일 옵션이 있어야 함')
assert(!workScheduleMarkup.includes('aria-label="특정일 검색"'), '중복 특정일 date 입력이 제거되어야 함')
assert(!workScheduleMarkup.includes('>특정일<'), '중복 특정일 토글 버튼이 제거되어야 함')
assert(workScheduleMarkup.includes('aria-pressed="false"') && workScheduleMarkup.includes('12개월 현황'), '12개월 현황 토글 버튼에 aria-pressed가 있어야 함')
const ganttMarkup = renderToStaticMarkup(
  <GanttTimeline
    month="2026-12"
    events={[
      {
        id: 'EVT-GANTT-1',
        scope: 'HR',
        title: '2026-12 급여 운영',
        eventType: 'PAYDAY',
        startDate: '2026-12-01',
        endDate: '2026-12-25',
        appliesTo: 'ALL',
        affectsAttendance: false,
        affectsPayroll: false,
        note: '',
        source: 'TEST',
        createdAt: '2026-12-01T00:00:00Z',
        updatedAt: '2026-12-01T00:00:00Z',
        work: {
          templateId: 'PAY-1',
          topic: '급여',
          cycle: '2026-12',
          description: '',
          stages: [
            {
              id: 'S1',
              title: '근태 마감',
              startDate: '2026-12-01',
              endDate: '2026-12-05',
              owner: '인사',
              kind: '내부 작업',
              status: '완료',
              note: '',
              checks: [],
              hours: 2,
              leadDays: 0,
            },
          ],
        },
      } as unknown as import('../src/modules/operations/operations').CalendarEvent,
    ]}
    selectedDate={null}
    onSelectStage={() => {}}
    onSelectDay={() => {}}
  />,
)
assert(ganttMarkup.includes('aria-label="2026-12 간트차트"'))
assert(!ganttMarkup.includes('PM 간트차트'))

// 3. EDI acquisition / loss worksheet includes 신고예정자, 월별 신고자 조회, 신고예정자 불러오기 & removes redundant 샘플 다운로드
for (const kind of ['ACQUISITION', 'LOSS'] as const) {
  const ediMarkup = renderToStaticMarkup(
    <EdiInsuranceWorksheet kind={kind} employees={employees} runs={[]} service={service} />,
  )
  assert(
    ediMarkup.includes('신고서 작성') &&
      ediMarkup.includes('신고예정자') &&
      ediMarkup.includes('월별 신고자 조회') &&
      ediMarkup.includes('신고예정자 불러오기'),
    `${kind} 신고예정자 및 월별 신고자 조회 버튼 필요`,
  )
  assert(!ediMarkup.includes('샘플 다운로드'), `${kind} 중복 샘플 다운로드 버튼이 제거되어야 함`)
  assert(!ediMarkup.includes('자동으로 불러오기'), `${kind} 자동으로 불러오기는 신고예정자 불러오기로 변경되어야 함`)
}

// 4. Remuneration monthly breakdown & diff causes
const emp = employees[0]
const runs: PayrollRun[] = [1, 2].map((m) => ({
  id: `R-${m}`,
  companyId: 'COMP-1',
  period: `2025-0${m}`,
  payDate: `2025-0${m}-25`,
  status: 'PAID',
  ruleVersion: 'KR-2026',
  note: '',
  createdAt: '2025-01-01T00:00:00Z',
  calculatedAt: null,
  validatedAt: null,
  confirmedAt: null,
  paidAt: `2025-0${m}-25T09:00:00Z`,
  closedAt: null,
}))
const entriesByRun = new Map<string, PayrollEntry[]>()
const resultsByRun = new Map<string, PayrollResult[]>()
for (const r of runs) {
  const isFeb = r.period.endsWith('-02')
  entriesByRun.set(r.id, [
    {
      id: `E-${r.id}`,
      runId: r.id,
      employmentId: emp.employmentId,
      employeeNumberSnapshot: emp.employeeNumber,
      employeeNameSnapshot: emp.name,
      organizationNameSnapshot: emp.organizationName,
      gradeSnapshot: emp.grade,
      titleSnapshot: emp.title,
      jobSnapshot: emp.job,
      hireDateSnapshot: emp.hireDate,
      terminationDateSnapshot: emp.terminationDate,
      annualSalarySnapshot: emp.annualSalary,
      monthlyBasePay: 4000000,
      prorationRate: 1,
      taxableAllowance: 0,
      nonTaxableAllowance: 200000,
      overtimePay: isFeb ? 300000 : 0,
      bonus: isFeb ? 500000 : 0,
      retroPay: 0,
      otherEarnings: 0,
      unpaidDeduction: 0,
      otherDeductions: 0,
      pensionBaseMonthly: 4000000,
      healthBaseMonthly: 4000000,
      employmentInsuranceBaseMonthly: 4000000,
      nationalPensionEligible: true,
      healthInsuranceEligible: true,
      employmentInsuranceEligible: true,
      industrialAccidentInsuranceEligible: true,
      basicDeductionCount: 1,
      childDeductionCount: 0,
      incomeTaxManual: 0,
      memo: '',
      status: 'CALCULATED',
      updatedAt: '2025-01-01T00:00:00Z',
    },
  ])
  resultsByRun.set(r.id, [
    {
      id: `RES-${r.id}`,
      runId: r.id,
      employmentId: emp.employmentId,
      basePay: 4000000,
      taxableEarnings: isFeb ? 4800000 : 4000000,
      nonTaxableEarnings: 200000,
      grossPay: isFeb ? 5000000 : 4200000,
      nationalPension: 180000,
      healthInsurance: 141800,
      longTermCareInsurance: 18360,
      employmentInsurance: 36000,
      incomeTax: 100000,
      localIncomeTax: 10000,
      otherDeductions: 0,
      totalDeductions: 486160,
      netPay: 3713840,
      calculatedAt: '2025-01-25T00:00:00Z',
      ruleVersion: 'KR-2026',
      warnings: [],
      errors: [],
    },
  ])
}
const ds = buildRemunerationDataset({
  year: 2025,
  employees,
  runs,
  resultsByRun,
  entriesByRun,
  leaves: [],
  dailyRecords: [],
  companyInfo,
})
assert.equal(ds.rows[0].monthlyBreakdown.length, 2)
assert.equal(ds.rows[0].monthlyBreakdown[1].baseDiff, 800000)
const causes = summarizeMonthlyDiffCauses(ds.rows[0].monthlyBreakdown)
assert(causes.causeText.includes('상여금 500,000원'))
assert(causes.causeText.includes('연장·야간·휴일수당 300,000원'))
const remMarkup = renderToStaticMarkup(<RemunerationWorksheet service={service} employees={employees} />)
assert(remMarkup.includes('상세'))

// 5. DailyPayrollChart renders KPI summary + mode toggles
const chartMarkup = renderToStaticMarkup(
  <DailyPayrollChart
    rows={[
      { date: '2026-12-01', label: '01', pay: 15000000, allowance: 500000, off: false, offLabel: '', observed: true },
      { date: '2026-12-05', label: '05', pay: 200000, allowance: 200000, off: true, offLabel: '주말', observed: true },
    ]}
  />,
)
assert(chartMarkup.includes('월 누적 발생 급여'))
assert(chartMarkup.includes('평일 일평균 급여'))
assert(chartMarkup.includes('변동·일용 수당만 확대'))

// 6. Regulatory tracker state, alerts, 2027 statutory notices, auto-merge, and 15 official sites
assert.equal(hrWorkSites.length, 15)
let tState = defaultTrackerState()
assert(unreadTrackerNotices(tState).length >= 3)
for (const [id, keyword] of [
  ['TRK-2027-001', '3.3% → 2.2%'],
  ['TRK-2027-002', '보수총액신고 폐지'],
  ['TRK-2027-003', '10,700원'],
  ['TRK-2027-004', '10.0%'],
  ['TRK-2027-005', '13.90%'],
  ['TRK-2027-006', '1,400만 원'],
] as const) {
  const found = tState.notices.find((n) => n.id === id)
  assert(found && found.effectiveDate === '2027-01-01' && found.title.includes(keyword), `${id} (${keyword}) 누락`)
}
// Existing browser cached state containing only TRK-2026-* and missing keywords auto-merges both
const legacyCache = {
  ...tState,
  keywords: undefined as unknown as typeof tState.keywords,
  notices: tState.notices
    .filter((n) => n.id.startsWith('TRK-2026-'))
    .map((n) => (n.id === 'TRK-2026-001' ? { ...n, status: 'APPLIED' as const } : n)),
}
const mergedCache = mergeSeedNotices(legacyCache)
assert(mergedCache.notices.some((n) => n.id === 'TRK-2027-001'), '기존 캐시에 TRK-2027-001 자동 병합되어야 함')
assert(mergedCache.notices.some((n) => n.id === 'TRK-2027-002'), '기존 캐시에 TRK-2027-002 자동 병합되어야 함')
assert(mergedCache.keywords.length >= 10, '기존 캐시에 기본 추적 키워드가 자동 보충되어야 함')
assert.equal(
  mergedCache.notices.find((n) => n.id === 'TRK-2026-001')?.status,
  'APPLIED',
  '기존 사용자의 공지 처리 상태는 보존되어야 함',
)
// Tracked search keyword CRUD + match count + restore
assert(tState.keywords.length >= 10, '기본 추적 검색 키워드 10개 이상 필요')
assert.throws(() => addTrackerKeyword(tState, { keyword: '   ', category: '급여' }))
assert.throws(() => addTrackerKeyword(tState, { keyword: '최저임금', category: '급여' }))
tState = addTrackerKeyword(tState, {
  keyword: '통상임금 판례',
  category: '급여',
  siteId: 'moel',
  note: '대법원 판례 모니터링',
})
const addedKw = tState.keywords[0]
assert.equal(addedKw.keyword, '통상임금 판례')
assert.equal(addedKw.source, 'MANUAL')
tState = toggleTrackerKeyword(tState, addedKw.id)
assert.equal(tState.keywords.find((k) => k.id === addedKw.id)?.enabled, false)
const seedKw = tState.keywords.find((k) => k.keyword === '보수총액신고')!
const taxKw = tState.keywords.find((k) => k.keyword === '원천징수세율')!
assert(countKeywordMatches(tState.notices, seedKw) >= 1, '보수총액신고 매칭 공지가 1건 이상이어야 함')
assert(countKeywordMatches(tState.notices, taxKw) >= 1, '원천징수세율 매칭 공지가 1건 이상이어야 함')
tState = removeTrackerKeyword(tState, seedKw.id)
assert(!tState.keywords.some((k) => k.id === seedKw.id), '기본 키워드도 수기 삭제 가능해야 함')
tState = resetTrackerKeywords(tState)
assert(tState.keywords.some((k) => k.id === seedKw.id), '기본 키워드 복원으로 삭제된 기본 키워드가 복구되어야 함')
assert(tState.keywords.some((k) => k.id === addedKw.id), '복원 시 수기 추가 키워드는 유지되어야 함')
tState = removeTrackerKeyword(tState, addedKw.id)
assert(!tState.keywords.some((k) => k.id === addedKw.id), '수기 키워드 삭제 가능해야 함')

tState = addManualNotice(tState, {
  siteId: 'moel',
  title: '테스트 개정 공지',
  summary: '요약',
  category: '급여',
  severity: 'HIGH',
  effectiveDate: '2027-01-01',
  impactModules: ['급여'],
})
const addedId = tState.notices[0].id
tState = updateNoticeStatus(tState, addedId, 'APPLIED')
assert.equal(tState.notices.find((n) => n.id === addedId)?.status, 'APPLIED')
const alertMarkup = renderToStaticMarkup(<DashboardTrackerAlert />)
assert(alertMarkup.includes('HR 업무 영향 공지'))
const trackerMarkup = renderToStaticMarkup(<RegulatoryTrackerPage />)
assert(trackerMarkup.includes('업무 변동 추적') && trackerMarkup.includes('비용 0원'))
const searchInputIdx = trackerMarkup.indexOf('aria-label="업무 변동 검색"')
const kwTableIdx = trackerMarkup.indexOf('<table class="trackerKeywordTable"')
assert(searchInputIdx > -1 && kwTableIdx > searchInputIdx, '추적 검색 키워드 테이블이 검색창 아래에 위치해야 함')
assert(
  trackerMarkup.includes('추적 검색 키워드') &&
    trackerMarkup.includes('보수총액신고') &&
    trackerMarkup.includes('원천징수세율') &&
    trackerMarkup.includes('키워드 추가'),
  '추적 검색 키워드 UI 및 기본 키워드가 렌더링되어야 함',
)

// 7. Welfare scoring rubric & deterministic dummy cases
const dualDef = defaultWelfareRubric[0]
const toggled = toggleRubricItem(dualDef, [], 'dc-dual')
assert.equal(calculateCriterionScore(dualDef, toggled), 2.5)
const ageDef = defaultWelfareRubric[1]
const ageSwitched = toggleRubricItem(ageDef, ['ca-01', 'ca-return'], 'ca-23')
assert(ageSwitched.includes('ca-23') && !ageSwitched.includes('ca-01') && ageSwitched.includes('ca-return'))
const demoWelfare = buildDemoWelfareCases(employees)
assert.equal(demoWelfare.length, 4)
assert.equal(demoWelfare[0].score, calculateWelfareTotal(demoWelfare[0].evaluationCriteria))
const welfareMarkup = renderToStaticMarkup(<WelfarePanel service={service} employees={employees} />)
assert(welfareMarkup.includes('직장어린이집 평가 기준 메뉴판'))

// 8. Enterprise ATS split & vendor feature matrix
const atsState = defaultEnterpriseAtsState()
const atsAnalytics = computeAtsAnalytics(atsState)
assert(atsAnalytics.totalCandidates >= 10)
assert.equal(atsFeatureMatrix.filter((f) => f.kind === 'COMMON').length, 6)
assert.equal(atsFeatureMatrix.filter((f) => f.kind === 'VENDOR').length, 5)
const atsMarkup = renderToStaticMarkup(<EnterpriseAtsPage />)
assert(atsMarkup.includes('채용 (외부 연계형 ATS)'))
assert(atsMarkup.includes('외부 연동'))
assert(!atsMarkup.includes('상용 ATS 공통 6종 + 5대 벤더 강점 모듈 통합'), '헤더 안내 배지가 제거되어야 함')
assert(!atsMarkup.includes('로컬 분리됨'), '로컬 분리 배지가 제거되어야 함')
assert(!atsMarkup.includes('ATS 공통 모듈 6종 &amp; 글로벌·국내 5대 벤더 차별 강점 매핑'), '기능 비교표 패널이 제거되어야 함')
const atsSrc = await fs.readFile('src/modules/recruiting/EnterpriseAtsPage.tsx', 'utf8')
for (const banned of [
  '그리팅 강점',
  'Greenhouse 강점',
  '나인하이어 강점',
  'Lever 강점',
  'Ashby 강점',
  '(Ashby 분석)',
  '(그리팅)',
]) {
  assert(!atsMarkup.includes(banned) && !atsSrc.includes(banned), `ATS 벤더 강점 문구 '${banned}'가 제거되어야 함`)
}
const appSrc = await fs.readFile('src/app/App.tsx', 'utf8')
assert(appSrc.includes('채용 (로컬)') && appSrc.includes('업무 변동 추적'))

// 9. Performance HR/psychometric competency rubrics
assert.equal(opmLevels.length, 5)
const catalog = createCatalog(['급여 운영'])
const coreRubric = getCompetencyRubric(catalog.skills.find((s) => s.code === 'CORE')!)
const leadRubric = getCompetencyRubric(catalog.skills.find((s) => s.code === 'LEAD')!)
const jobRubric = getCompetencyRubric(catalog.skills.find((s) => s.code.startsWith('JOB-'))!)
assert(coreRubric.psychometricTools.some((t) => t.includes('Big Five')))
assert(leadRubric.psychometricTools.some((t) => t.includes('MLQ')))
assert(jobRubric.psychometricTools.some((t) => t.includes('NCS')))
const rec = recommendLevelFromChecklist(['c3', 'c4'], coreRubric.checklist, coreRubric.psychometricTools)
assert(rec && rec.level === 4 && rec.summaryReason.includes('OPM 4단계'))

// 9-2. Clickable competency indicator evidence spec & live HRIS evidence collector
const leadSkill = catalog.skills.find((s) => s.code === 'LEAD')!
const mlqSpec = getToolEvidenceSpec('MLQ (변혁적 리더십 진단)')
assert(mlqSpec.howMeasured.length > 10 && mlqSpec.passingCriteria.length > 10 && mlqSpec.verificationQuestions.length >= 2)
const lv2Spec = getLevelEvidenceSpec(leadSkill, 2)
assert(lv2Spec.title.includes('2단계') && lv2Spec.howMeasured.length > 10 && lv2Spec.verificationQuestions.length >= 2)
const mockRound = {
  policy: {
    cap: 120,
    scale: 100,
    zero: '일치 시 만점',
    bands: [],
  },
  subjects: [
    {
      excluded: '',
      person: {
        id: 'EMP-TEST-1',
        number: 'E00002',
        name: '오지훈',
        org: 'ORG-1',
        orgName: '피플팀',
        job: '고객 경험',
        grade: '대리',
      },
      goals: [
        {
          id: 'G-1',
          method: 'KPI',
          name: '채용 기한 내 처리',
          metric: '기한 내 완료 건수',
          unit: '건',
          direction: '상향',
          target: 100,
          actual: 93,
          weight: 100,
          approved: true,
          evidence: '반기 업무대장 93건',
          check: '중간 실적과 지연 사유 검토',
        },
      ],
      reviews: [
        {
          role: '1차',
          by: 'EMP-MGR',
          submitted: true,
          goals: {},
          skills: {
            LEAD: { state: '평가', value: 3, reason: '주간 우선순위 자발 수립 및 마감 준수 확인' },
          },
        },
      ],
    },
  ],
} as unknown as Round
const evReport = collectIndicatorEvidence({
  round: mockRound,
  skillCode: 'LEAD',
  job: '고객 경험',
  grade: '공통',
})
assert.equal(evReport.subjectCount, 1)
assert.equal(evReport.avgAchievement, 93)
assert.equal(evReport.midpointCheckRate, 100)
assert.equal(evReport.avgRatedLevel, 3)
assert.equal(evReport.goalRows.length, 1)
assert.equal(evReport.reviewRows.length, 1)

const reviewSrc = await fs.readFile('src/modules/performance/ReviewForms.tsx', 'utf8')
assert(reviewSrc.includes('ev-goal-hero') && reviewSrc.includes('ev-goal-card') && reviewSrc.includes('ev-goal-progress'))
assert(reviewSrc.includes('EvidenceInspectorModal') && reviewSrc.includes('ev-rubric-tag-btn') && reviewSrc.includes('ev-evidence-link-btn'))
const setupSrc = await fs.readFile('src/modules/performance/Setup.tsx', 'utf8')
assert(setupSrc.includes('1~5단계 지표 기준 메뉴판') && setupSrc.includes('ev-req-rubric-card'))
assert(setupSrc.includes('EvidenceInspectorModal') && setupSrc.includes('ev-rubric-tag-btn') && setupSrc.includes('ev-evidence-link-btn'))

// 10. Confirm December attendance scenario file was NOT touched by checking key formula stays intact
const scenarioSrc = await fs.readFile('src/fixtures/scenarios.ts', 'utf8')
assert(scenarioSrc.includes('%43===0') && scenarioSrc.includes('%137===0'))

// 11. Attendance issue grouping & daily memo grouping (merge identical, separate different reasons)
const rawRepeated = [
  '12-01', '12-02', '12-03', '12-04', '12-07', '12-08', '12-09', '12-10',
  '12-11', '12-14', '12-15', '12-16', '12-17', '12-18', '12-21', '12-22', '12-23', '12-24',
].map((d) => `${d} 육아기 근로시간 단축 · 1일 6시간 / 주 30시간 · 단축계약 적용`).join(' / ')
const groupedItems = compactIssueItems(rawRepeated)
assert.equal(groupedItems.length, 1, '동일한 육아기 근로시간 단축 이슈는 1건으로 묶여야 함')
assert(groupedItems[0].includes('육아기 근로시간 단축 · 1일 6시간 / 주 30시간 · 단축계약 적용 (12/1~24, 18일)'))
assert.equal(compactIssueNote(rawRepeated), groupedItems[0])
assert.equal(
  attendanceIssue({
    scheduledHours: 108,
    workedHours: 108,
    leaveDays: 0,
    absenceHours: 0,
    lateMinutes: 0,
    earlyLeaveMinutes: 0,
    issueNote: rawRepeated,
  } as import('../src/domain/types').AttendanceMonthlySummary),
  groupedItems[0],
)

const dailyMemoSamples = [
  { id: 'D1', workDate: '2026-12-05', payTreatment: 'PAID', activity: 'OFF', offKind: 'WEEKEND', note: '정기 주말 휴무' },
  { id: 'D2', workDate: '2026-12-06', payTreatment: 'PAID', activity: 'OFF', offKind: 'WEEKEND', note: '정기 주말 휴무' },
  { id: 'D3', workDate: '2026-12-10', payTreatment: 'PAID', activity: 'TRAINING', note: '직무·법정의무 오프라인 교육 · 유급 공가' },
  { id: 'D4', workDate: '2026-12-11', payTreatment: 'PAID', activity: 'ANNUAL_LEAVE', note: '연말 잔여 연차 사용 · 유급' },
] as unknown as AttendanceDailyRecord[]
const groupedMemo = groupMemoDailyRecords(dailyMemoSamples)
assert.equal(groupedMemo.length, 3, '정기 주말 휴무 2건만 묶이고 교육·연차는 분리되어야 함')
assert.equal(groupedMemo[0].note, '정기 주말 휴무')
assert.equal(groupedMemo[0].dayCount, 2)
assert.equal(groupedMemo[0].dateLabel, '2026-12-05 ~ 2026-12-06')
assert.equal(groupedMemo[1].note, '직무·법정의무 오프라인 교육 · 유급 공가')
assert.equal(groupedMemo[1].dayCount, 1)
assert.equal(groupedMemo[1].dateLabel, '2026-12-10')
assert.equal(groupedMemo[2].note, '연말 잔여 연차 사용 · 유급')
assert.equal(groupedMemo[2].dayCount, 1)
assert.equal(groupedMemo[2].dateLabel, '2026-12-11')

// 12. Daily dashboard issue bars use flat themed bars instead of native green <meter>
const issueBoardSrc = await fs.readFile('src/app/EmployeeIssueBoard.tsx', 'utf8')
assert(issueBoardSrc.includes('issueBarTrack') && issueBoardSrc.includes('issueBarFill'))
assert(!issueBoardSrc.includes('<meter'), '네이티브 <meter> 대신 테마 통일 막대 그래프를 사용해야 함')

// 13. Memo-aware attendance reconciliation formula (e.g. childcare 2h reduction × 18 days = 36h -> 144 - 36 = 108 = worked 108 -> MATCHED)
const childcareDays = [
  '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04',
  '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11',
  '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18',
  '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24',
].map((d) => ({
  id: `CC-${d}`,
  employmentId: 'EMP-CC',
  workDate: d,
  activity: 'WORK',
  payTreatment: 'PAID',
  workedHours: 6,
  overtimeHours: 0,
  nightHours: 0,
  holidayHours: 0,
  paidCreditHours: 0,
  note: '육아기 근로시간 단축 · 1일 6시간 / 주 30시간 · 단축계약 적용',
})) as unknown as AttendanceDailyRecord[]
const childcareSummary = {
  id: 'ATT-CC',
  employmentId: 'EMP-CC',
  period: '2026-12',
  scheduledHours: 176,
  workedHours: 108,
  overtimeHours: 0,
  nightHours: 0,
  holidayHours: 0,
  leaveDays: 0,
  paidCreditHours: 0,
  absenceHours: 0,
  lateMinutes: 0,
  earlyLeaveMinutes: 0,
  basis: { plannedDays: 22, plannedHours: 176, unpaidShortfallHours: 36, missingDates: ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31'] },
  issueNote: rawRepeated,
} as unknown as import('../src/domain/types').AttendanceMonthlySummary
const ccRec = reconcileAttendanceWithMemos(childcareSummary, childcareDays)
assert.equal(ccRec.baseScheduledHours, 144)
assert.equal(ccRec.reductionHours, 36)
assert.equal(ccRec.requiredWorkHours, 108)
assert.equal(ccRec.fulfilledHours, 108)
assert.equal(ccRec.remainingShortfallHours, 0)
assert.equal(ccRec.verdict, 'MATCHED')
assert(ccRec.badgeText.includes('검토 일치') && ccRec.badgeText.includes('36시간'))
const cellMarkup = renderToStaticMarkup(
  <MemoReconciliationCell summary={childcareSummary} daily={childcareDays} employeeName="서서준" />,
)
assert(cellMarkup.includes('검토 일치 (단축 36시간 반영)'))

// 14. Performance 8-stage sequential schedule, stage-specific evidence correlation, unified BARS card, eligibility & theory tab
const h1Wins = buildStageWindows('2026-01-01', '2026-06-30')
assert.equal(h1Wins.length, 8)
assert(h1Wins[0].to < h1Wins[7].from, '8단계 일정은 상반기 전체가 아닌 순차 기간으로 분리되어야 함')
for (let i = 0; i < 8; i++) {
  assert(h1Wins[i].from <= h1Wins[i].to)
  if (i > 0) assert(h1Wins[i].from >= h1Wins[i - 1].from && h1Wins[i].to >= h1Wins[i - 1].to)
}
const jobCatalog = createCatalog(['프론트엔드 개발'])
const feSkill = jobCatalog.skills.find((s) => s.code.startsWith('JOB-'))!
const mockFeRound = {
  ...mockRound,
  start: '2026-01-01',
  end: '2026-06-30',
  windows: h1Wins,
  subjects: [
    {
      ...mockRound.subjects[0],
      person: {
        ...mockRound.subjects[0].person,
        job: '프론트엔드 개발',
        hire: '2024-03-01',
      },
      checks: [{ code: feSkill.code, grade: '대리', level: 3, weight: 100 }],
      reviews: [
        {
          role: '1차',
          by: 'EMP-MGR',
          submitted: true,
          goals: {},
          skills: { [feSkill.code]: { state: '평가', value: 3, reason: '독립 수행 확인' } },
        },
      ],
    },
  ],
} as unknown as Round
const stage1Ev = collectStageEvidence({ round: mockFeRound, skill: feSkill, level: 1, subjectId: 'EMP-TEST-1' })
assert.equal(stage1Ev.usesGoalMetrics, false, '전문직무 1단계(기초 인지)는 OKR/KPI를 무관하게 연동하지 않아야 함')
assert.equal(stage1Ev.goalRows.length, 0)
assert.equal(stage1Ev.overallVerdict, '충족')
assert(stage1Ev.metricRows.some((m) => m.toolUsed.includes('온보딩')) && stage1Ev.metricRows.some((m) => m.toolUsed.includes('퀴즈')))
const stage3Ev = collectStageEvidence({ round: mockFeRound, skill: feSkill, level: 3, subjectId: 'EMP-TEST-1' })
assert.equal(stage3Ev.usesGoalMetrics, true, '전문직무 3단계(독립 수행·SLA)는 OKR/KPI 실적과 연동되어야 함')
assert.equal(stage3Ev.goalRows.length, 1)
assert.equal(stage3Ev.overallVerdict, '충족')
const stage5Ev = collectStageEvidence({ round: mockFeRound, skill: feSkill, level: 5, subjectId: 'EMP-TEST-1' })
assert.equal(stage5Ev.usesGoalMetrics, false)
assert.equal(stage5Ev.overallVerdict, '미충족', '3단계 평정 직원은 5단계 검증이 미충족으로 정합 판정되어야 함')

const perfPageSrc = await fs.readFile('src/modules/performance/PerformancePage.tsx', 'utf8')
assert(perfPageSrc.includes('TargetCountChip') && perfPageSrc.includes('EligibilityModal') && perfPageSrc.includes('StageDetailPanel'))
assert(perfPageSrc.indexOf('이력:') < perfPageSrc.indexOf("'평가 이론·로직':"), '평가 이론·로직 탭은 이력 메뉴 바로 옆에 위치해야 함')
assert(reviewSrc.includes('ev-bar-card') && reviewSrc.includes('ev-bar-footer'), 'BARS 단계와 지표 근거 확인 버튼이 하나의 카드 영역으로 묶여야 함')

const theoryHtml = renderToStaticMarkup(
  <TheoryReference
    {...({
      r: {
        ...mockFeRound,
        policy: { performance: 60, competency: 40, mode: '절대', tie: '동점 동급' },
      },
    } as unknown as import('../src/modules/performance/ui').Context)}
  />,
)
assert(evaluationTheorySources.length >= 8)
assert(theoryHtml.includes('https://www.opm.gov/') && theoryHtml.includes('https://www.ncs.go.kr/') && theoryHtml.includes('https://rework.withgoogle.com/') && theoryHtml.includes('https://www.shrm.org/'))
assert(theoryHtml.includes('참고 사이트 기반 단계별 평가 로직 상세 매핑 테이블'))
const attPageSrc = await fs.readFile('src/modules/attendance/AttendancePage.tsx', 'utf8')
assert(attPageSrc.includes('메모 반영 검토') && attPageSrc.includes('MemoReconciliationCell'))

// 13. DailyRecordModal & site-wide proportional form grid UX checks (zero wasted orphan checkbox rows)
const sampleWorker = (await service.dailyWorkers())[0]
const dailyRecordHtml = renderToStaticMarkup(
  <DailyRecordModal
    items={await service.itemMasters()}
    worker={sampleWorker}
    rows={[]}
    onClose={() => {}}
    onSave={async () => {}}
    onDelete={async () => {}}
    onImport={async () => {}}
  />,
)
assert(dailyRecordHtml.includes('class="proTimeGrid"'), '일용직 근무기록은 6열 비율 시간 그리드를 사용해야 함')
assert(dailyRecordHtml.includes('class="inlineCheckToggle"') && dailyRecordHtml.includes('익일 퇴근'), '익일 퇴근은 퇴근 라벨 행에 인라인으로 배치되어야 함')
assert(dailyRecordHtml.includes('class="proAllowGrid"'), '수당 4종(연장·야간·휴일·기타)은 4열 한 줄 그리드를 사용해야 함')
assert(dailyRecordHtml.includes('class="dailySummaryDock"'), '급여 요약과 저장 버튼은 하나의 통합 도크로 정렬되어야 함')
assert(dailyRecordHtml.includes('currencyBoxInput') && dailyRecordHtml.includes('inputMode="numeric"'), '일용직 수당 입력은 천단위 쉼표 CurrencyInput을 사용해야 함')
assert(!dailyRecordHtml.includes('formGrid three'), '일용직 근무기록 모달에 3열 여백 낭비 formGrid가 남아있지 않아야 함')

const attCalHtml = renderToStaticMarkup(
  <AttendanceCalendar
    initialEmployee={employees[0].employmentId}
    initialMonth="2026-12"
    employees={employees.slice(0, 3)}
    service={service}
    onClose={() => {}}
    onSaved={async () => {}}
  />,
)
assert(attCalHtml.includes('class="proTimeGrid5"') && attCalHtml.includes('class="inlineCheckToggle"'), '근태 캘린더 시간 입력은 5열 비율 그리드 + 인라인 체크박스를 사용해야 함')

const leaveEditHtml = renderToStaticMarkup(
  <LeaveCaseEditor
    employees={employees.slice(0, 3)}
    service={service}
    initial={{
      id: 'LC-UX-TEST',
      employmentId: employees[0].employmentId,
      kind: 'PARENTAL',
      startDate: '2026-07-01',
      endDate: '2026-09-30',
      companyPayRate: 0,
      pensionExceptionApproved: true,
      healthDeferred: true,
      healthPremiumOverride: null,
      employmentBaseOverride: null,
      benefitAmount: 0,
      averageWageExcluded: true,
      yearEndNote: '',
      note: '테스트',
      updatedAt: '2026-07-01T00:00:00Z',
    }}
    onClose={() => {}}
  />,
)
assert(leaveEditHtml.includes('class="proLeaveTopGrid"') && leaveEditHtml.includes('class="compactCheckBar"'), '휴직 처리 모달은 4열 균형 그리드와 체크박스 바를 사용해야 함')

const contractEditorHtml = renderToStaticMarkup(
  <WorkContractEditor
    setting={undefined}
    schedule={{
      id: 'WS-1',
      name: '표준 주40시간',
      timezone: 'Asia/Seoul',
      workDays: ['MON', 'TUE', 'WED', 'THU', 'FRI'],
      startTime: '09:00',
      endTime: '18:00',
      breakMinutes: 60,
    }}
    onSave={async () => {}}
  />,
)
assert(contractEditorHtml.includes('class="proTimeGrid5"'), '계약 근로시간 편집기는 5열 비율 시간 그리드를 사용해야 함')

console.log('✅ All v8 HR enhancements & invariants verified')
