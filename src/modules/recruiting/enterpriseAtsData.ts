export const atsStages = [
  '서류접수',
  '서류검토',
  '코딩/과제',
  '1차 실무면접',
  '2차 컬처핏',
  '처우협의',
  '입사확정',
  '불합격',
] as const
export type AtsStage = (typeof atsStages)[number]

export interface AtsFeatureEntry {
  kind: 'COMMON' | 'VENDOR'
  vendor?: string
  title: string
  description: string
  moduleTab: string
}

export const atsFeatureMatrix: AtsFeatureEntry[] = [
  { kind: 'COMMON', title: '1. 채용 홈페이지 & 멀티채널 공고 빌더', description: '원티드·사람인·잡코리아·리멤버·LinkedIn 동시 게시 및 지원서 통합 수집', moduleTab: '공고 · 멀티채널 배포' },
  { kind: 'COMMON', title: '2. 통합 파이프라인 (칸반 지원자 관리)', description: '채널별 유입 지원자를 단일 파이프라인에서 단계별 이동·이력 추적', moduleTab: '파이프라인 · 지원자' },
  { kind: 'COMMON', title: '3. 면접 일정 조율 (캘린더 연동)', description: 'Google/MS 캘린더 빈 시간 기반 후보자 자가 예약 슬롯 발급', moduleTab: '구조화 면접 · 스코어카드' },
  { kind: 'COMMON', title: '4. 사내 협업 & 다면 평가표', description: '채용담당·실무면접관·임원 평가표 작성 및 의견 공유', moduleTab: '구조화 면접 · 스코어카드' },
  { kind: 'COMMON', title: '5. 자동 커뮤니케이션 (메일·알림톡)', description: '전형 단계 이동 시 안내 메일·카카오 알림톡·Slack 알림 발송', moduleTab: '파이프라인 · 지원자' },
  { kind: 'COMMON', title: '6. 채용 퍼널·채널 데이터 리포트', description: '전형 전환율, 리드타임, 채널별 유입·합격 효율 측정', moduleTab: '애널리틱스 · 병목 분석' },
  { kind: 'VENDOR', vendor: '그리팅 (Greeting)', title: '채용절차법 개인정보 자동 파기 & 카카오 알림톡', description: '탈락·확정일 기준 180일 파기 D-day 타이머와 한국형 알림톡·평판조회(스펙터) 연동', moduleTab: '파이프라인 · 지원자' },
  { kind: 'VENDOR', vendor: '나인하이어 (Ninehire)', title: '노코드 Trigger-Condition-Action 자동화', description: '조건 충족 시 과제 발송·단계 자동 이동·담당자 Slack 멘션을 코딩 없이 구성', moduleTab: '노코드 자동화' },
  { kind: 'VENDOR', vendor: 'Greenhouse', title: '구조화 면접(Interview Kit) & 블라인드 피드백', description: '면접관별 필수 질문·채점 루브릭 강제 및 본인 제출 전 타 면접관 평가 잠금', moduleTab: '구조화 면접 · 스코어카드' },
  { kind: 'VENDOR', vendor: 'Lever', title: 'TRM 인재풀 CRM & 아웃바운드 시퀀스', description: '잠재 후보자(Passive)·은메달 후보자(Silver Medalist) 접점 이력 관리 및 커피챗 시퀀스', moduleTab: '인재풀 TRM · 소싱' },
  { kind: 'VENDOR', vendor: 'Ashby', title: '올인원 병목 분석 · 채널 ROI · 면접관 편차 지수', description: '단계별 체류일 병목 탐지, 지원당 비용(CPA), 면접관 엄격도 캘리브레이션 BI', moduleTab: '애널리틱스 · 병목 분석' },
]

export interface AtsChannel {
  id: string
  name: string
  category: '채용플랫폼' | '평가·평판' | '일정·커뮤니케이션' | '전자계약'
  connected: boolean
  lastSyncedAt: string
  costPerHireWon: number
}

export interface AtsJob {
  id: string
  title: string
  team: string
  headcount: number
  status: '모집중' | '일시중지' | '마감'
  publishedChannels: string[]
  careerSlug: string
  hiringManager: string
}

export interface AtsScorecard {
  interviewer: string
  role: string
  recommendation: 'Strong Yes' | 'Yes' | 'No' | 'Strong No'
  scores: { problemSolving: number; collaboration: number; roleFit: number }
  submitted: boolean
  note: string
}

export interface AtsCandidate {
  certificates?: import('./certificate').Certificate[]
  id: string
  name: string
  jobId: string
  source: string
  stage: AtsStage
  appliedAt: string
  daysInStage: number
  matchScore: number
  codingScore?: number
  referenceStatus?: '요청전' | '진행중' | '완료'
  retentionDaysLeft: number
  kakaoSentCount: number
  selfScheduledSlot?: string
  blindLocked: boolean
  scorecards: AtsScorecard[]
  tags: string[]
}

export interface AtsAutomationRule {
  id: string
  name: string
  trigger: string
  condition: string
  action: string
  enabled: boolean
  runCount: number
}

export interface AtsTalentProfile {
  id: string
  name: string
  currentCompany: string
  role: string
  experienceYears: number
  sourceTag: 'Silver Medalist' | 'Passive 소싱' | '사내 추천'
  sequenceStep: string
  lastContactAt: string
  replyStatus: '응답대기' | '관심있음' | '추후연락' | '파이프라인전환'
  notes: string
}

export interface EnterpriseAtsState {
  channels: AtsChannel[]
  jobs: AtsJob[]
  candidates: AtsCandidate[]
  automations: AtsAutomationRule[]
  talentPool: AtsTalentProfile[]
}

export const ATS_STORAGE_KEY = 'lemonpai_enterprise_ats_v1'

export function defaultEnterpriseAtsState(): EnterpriseAtsState {
  return {
    channels: [
      { id: 'wanted', name: '원티드', category: '채용플랫폼', connected: true, lastSyncedAt: '2026-12-25 18:10', costPerHireWon: 2100000 },
      { id: 'saramin', name: '사람인', category: '채용플랫폼', connected: true, lastSyncedAt: '2026-12-25 18:05', costPerHireWon: 850000 },
      { id: 'jobkorea', name: '잡코리아', category: '채용플랫폼', connected: true, lastSyncedAt: '2026-12-25 17:58', costPerHireWon: 920000 },
      { id: 'remember', name: '리멤버', category: '채용플랫폼', connected: true, lastSyncedAt: '2026-12-25 18:02', costPerHireWon: 1850000 },
      { id: 'linkedin', name: 'LinkedIn', category: '채용플랫폼', connected: false, lastSyncedAt: '미연결', costPerHireWon: 3400000 },
      { id: 'programmers', name: '프로그래머스', category: '평가·평판', connected: true, lastSyncedAt: '2026-12-25 17:40', costPerHireWon: 350000 },
      { id: 'specter', name: '스펙터 평판조회', category: '평가·평판', connected: true, lastSyncedAt: '2026-12-25 16:30', costPerHireWon: 120000 },
      { id: 'gcal', name: 'Google Calendar', category: '일정·커뮤니케이션', connected: true, lastSyncedAt: '실시간', costPerHireWon: 0 },
      { id: 'slack', name: 'Slack', category: '일정·커뮤니케이션', connected: true, lastSyncedAt: '실시간', costPerHireWon: 0 },
      { id: 'kakao', name: '카카오 알림톡', category: '일정·커뮤니케이션', connected: true, lastSyncedAt: '실시간', costPerHireWon: 12 },
      { id: 'modusign', name: '모두싸인 전자오퍼', category: '전자계약', connected: true, lastSyncedAt: '2026-12-25 15:20', costPerHireWon: 4500 },
    ],
    jobs: [
      { id: 'EJ-1', title: '시니어 백엔드 엔지니어 (Kotlin/Spring)', team: '플랫폼개발팀', headcount: 2, status: '모집중', publishedChannels: ['wanted', 'remember', 'jobkorea'], careerSlug: 'careers/backend-sr', hiringManager: '박도윤' },
      { id: 'EJ-2', title: 'HRBP / 급여·보상 매니저', team: '인사팀', headcount: 1, status: '모집중', publishedChannels: ['wanted', 'saramin', 'remember'], careerSlug: 'careers/hrbp-comp', hiringManager: '김가온' },
      { id: 'EJ-3', title: '프로덕트 디자이너 (Design System)', team: '제품팀', headcount: 1, status: '모집중', publishedChannels: ['wanted', 'saramin'], careerSlug: 'careers/product-design', hiringManager: '최지민' },
      { id: 'EJ-4', title: '데이터 분석가 (Growth)', team: '데이터팀', headcount: 1, status: '일시중지', publishedChannels: ['wanted'], careerSlug: 'careers/data-growth', hiringManager: '정현우' },
    ],
    candidates: [
      { id: 'EC-1', name: '김도하', jobId: 'EJ-1', source: '원티드', stage: '2차 컬처핏', appliedAt: '2026-12-03', daysInStage: 4, matchScore: 94, codingScore: 92, referenceStatus: '진행중', retentionDaysLeft: 158, kakaoSentCount: 3, selfScheduledSlot: '2026-12-29 14:00', blindLocked: true, tags: ['대규모트래픽', '리더경험'], scorecards: [{ interviewer: '박도윤', role: '기술 리드', recommendation: 'Strong Yes', scores: { problemSolving: 5, collaboration: 4, roleFit: 5 }, submitted: true, note: '분산 트랜잭션 설계 경험 우수' }, { interviewer: '이하은', role: '동료 개발자', recommendation: 'Yes', scores: { problemSolving: 4, collaboration: 5, roleFit: 4 }, submitted: false, note: '' }] },
      { id: 'EC-2', name: '이서진', jobId: 'EJ-1', source: '리멤버', stage: '1차 실무면접', appliedAt: '2026-12-09', daysInStage: 6, matchScore: 88, codingScore: 85, referenceStatus: '요청전', retentionDaysLeft: 164, kakaoSentCount: 2, selfScheduledSlot: '2026-12-28 11:00', blindLocked: true, tags: ['Kotlin', '핀테크'], scorecards: [{ interviewer: '박도윤', role: '기술 리드', recommendation: 'Yes', scores: { problemSolving: 4, collaboration: 4, roleFit: 4 }, submitted: true, note: '코드 가독성과 테스트 전략 준수' }] },
      { id: 'EC-3', name: '박민준', jobId: 'EJ-1', source: '잡코리아', stage: '코딩/과제', appliedAt: '2026-12-14', daysInStage: 7, matchScore: 79, codingScore: 74, referenceStatus: '요청전', retentionDaysLeft: 169, kakaoSentCount: 1, blindLocked: false, tags: ['Spring'], scorecards: [] },
      { id: 'EC-4', name: '정유나', jobId: 'EJ-2', source: '원티드', stage: '처우협의', appliedAt: '2026-11-28', daysInStage: 3, matchScore: 95, referenceStatus: '완료', retentionDaysLeft: 153, kakaoSentCount: 4, selfScheduledSlot: '오퍼 발송 대기', blindLocked: false, tags: ['4대보험', '연말정산', '즉시입사'], scorecards: [{ interviewer: '김가온', role: '인사총괄', recommendation: 'Strong Yes', scores: { problemSolving: 5, collaboration: 5, roleFit: 5 }, submitted: true, note: '보상·세무 실무 완성도 매우 높음' }] },
      { id: 'EC-5', name: '한지우', jobId: 'EJ-2', source: '사람인', stage: '서류검토', appliedAt: '2026-12-18', daysInStage: 5, matchScore: 82, referenceStatus: '요청전', retentionDaysLeft: 173, kakaoSentCount: 1, blindLocked: false, tags: ['급여아웃소싱'], scorecards: [] },
      { id: 'EC-6', name: '오승현', jobId: 'EJ-2', source: '리멤버', stage: '입사확정', appliedAt: '2026-11-20', daysInStage: 2, matchScore: 91, referenceStatus: '완료', retentionDaysLeft: 145, kakaoSentCount: 5, blindLocked: false, tags: ['전자계약완료'], scorecards: [{ interviewer: '김가온', role: '인사총괄', recommendation: 'Strong Yes', scores: { problemSolving: 4, collaboration: 5, roleFit: 5 }, submitted: true, note: '2027-01-04 입사 확정' }] },
      { id: 'EC-7', name: '윤채원', jobId: 'EJ-3', source: '원티드', stage: '1차 실무면접', appliedAt: '2026-12-10', daysInStage: 5, matchScore: 90, referenceStatus: '요청전', retentionDaysLeft: 165, kakaoSentCount: 2, selfScheduledSlot: '2026-12-30 15:00', blindLocked: true, tags: ['Figma', '토큰시스템'], scorecards: [{ interviewer: '최지민', role: '디자인리드', recommendation: 'Yes', scores: { problemSolving: 4, collaboration: 4, roleFit: 5 }, submitted: true, note: '컴포넌트 거버넌스 경험 풍부' }] },
      { id: 'EC-8', name: '서태양', jobId: 'EJ-3', source: '사람인', stage: '서류접수', appliedAt: '2026-12-23', daysInStage: 2, matchScore: 76, referenceStatus: '요청전', retentionDaysLeft: 178, kakaoSentCount: 0, blindLocked: false, tags: ['UI/UX'], scorecards: [] },
      { id: 'EC-9', name: '조은별', jobId: 'EJ-1', source: '원티드', stage: '서류접수', appliedAt: '2026-12-24', daysInStage: 1, matchScore: 84, referenceStatus: '요청전', retentionDaysLeft: 179, kakaoSentCount: 0, blindLocked: false, tags: ['MSA'], scorecards: [] },
      { id: 'EC-10', name: '강현석', jobId: 'EJ-4', source: '원티드', stage: '서류검토', appliedAt: '2026-12-11', daysInStage: 9, matchScore: 80, referenceStatus: '요청전', retentionDaysLeft: 166, kakaoSentCount: 1, blindLocked: false, tags: ['SQL', 'GA4'], scorecards: [] },
      { id: 'EC-11', name: '신다인', jobId: 'EJ-1', source: '잡코리아', stage: '불합격', appliedAt: '2026-12-01', daysInStage: 12, matchScore: 62, codingScore: 48, referenceStatus: '요청전', retentionDaysLeft: 15, kakaoSentCount: 2, blindLocked: false, tags: ['파기예정'], scorecards: [{ interviewer: '박도윤', role: '기술 리드', recommendation: 'No', scores: { problemSolving: 2, collaboration: 3, roleFit: 2 }, submitted: true, note: '요구 시니어리티 미달' }] },
      { id: 'EC-12', name: '배수호', jobId: 'EJ-2', source: '사람인', stage: '불합격', appliedAt: '2026-11-26', daysInStage: 14, matchScore: 65, referenceStatus: '요청전', retentionDaysLeft: 7, kakaoSentCount: 2, blindLocked: false, tags: ['파기임박'], scorecards: [{ interviewer: '김가온', role: '인사총괄', recommendation: 'Strong No', scores: { problemSolving: 2, collaboration: 2, roleFit: 2 }, submitted: true, note: '보상 실무 경험 부족' }] },
    ],
    automations: [
      { id: 'AR-1', name: '서류 접수 즉시 안내 알림톡 + Slack 공유', trigger: '지원자 단계 = 서류접수', condition: '모든 공고', action: '카카오 알림톡 접수 안내 + #recruiting Slack 알림', enabled: true, runCount: 128 },
      { id: 'AR-2', name: '코딩테스트 자동 발송 (개발 직군)', trigger: '단계 이동 → 코딩/과제', condition: '팀 = 플랫폼개발팀', action: '프로그래머스 응시 링크 메일 발송 (기한 5일)', enabled: true, runCount: 41 },
      { id: 'AR-3', name: '블라인드 평가 미제출 리마인더', trigger: '면접 종료 + 24시간', condition: '스코어카드 미제출', action: '면접관 Slack DM 리마인더 발송', enabled: true, runCount: 27 },
      { id: 'AR-4', name: '채용절차법 파기 예정 D-14 사전 알림', trigger: '파기 D-day <= 14일', condition: '불합격 & 미전환 인재', action: '채용담당 이메일 알림 및 파기 대기열 이동', enabled: true, runCount: 19 },
      { id: 'AR-5', name: '처우협의 진입 시 스펙터 평판조회 자동 제안', trigger: '단계 이동 → 처우협의', condition: '경력직 공고', action: '후보자 평판조회 동의서 알림톡 발송', enabled: false, runCount: 6 },
    ],
    talentPool: [
      { id: 'TP-1', name: '문정우', currentCompany: 'A커머스', role: '시니어 백엔드', experienceYears: 8, sourceTag: 'Silver Medalist', sequenceStep: '2차 커피챗 제안 완료', lastContactAt: '2026-12-18', replyStatus: '관심있음', notes: '2026 상반기 최종 면접 우수, 내년 Q1 이직 고려' },
      { id: 'TP-2', name: '송하린', currentCompany: 'B핀테크', role: 'Compensation Lead', experienceYears: 7, sourceTag: 'Passive 소싱', sequenceStep: '1차 스카우트 메시지 발송', lastContactAt: '2026-12-20', replyStatus: '응답대기', notes: '주식보상·연봉제도 설계 강점' },
      { id: 'TP-3', name: '노재민', currentCompany: 'C모빌리티', role: 'Staff Design Systems', experienceYears: 6, sourceTag: '사내 추천', sequenceStep: '3차 포지션 매칭 메일', lastContactAt: '2026-12-12', replyStatus: '관심있음', notes: '최지민 리드 추천, 디자인 토큰 아키텍처 경험' },
      { id: 'TP-4', name: '권예슬', currentCompany: 'D플랫폼', role: 'Data Scientist', experienceYears: 5, sourceTag: 'Silver Medalist', sequenceStep: '분기 뉴스레터 구독중', lastContactAt: '2026-11-30', replyStatus: '추후연락', notes: 'Growth 팀 채용 재개 시 1순위 연락' },
      { id: 'TP-5', name: '임동욱', currentCompany: 'E클라우드', role: 'Backend Tech Lead', experienceYears: 10, sourceTag: 'Passive 소싱', sequenceStep: '1차 스카우트 메시지 발송', lastContactAt: '2026-12-22', replyStatus: '응답대기', notes: '리멤버 인맥 발굴 · 대용량 결제 시스템' },
    ],
  }
}

export function loadEnterpriseAtsState(): EnterpriseAtsState {
  if (typeof window === 'undefined' || !window.localStorage) return defaultEnterpriseAtsState()
  try {
    const raw = window.localStorage.getItem(ATS_STORAGE_KEY)
    if (!raw) return defaultEnterpriseAtsState()
    const parsed = JSON.parse(raw) as EnterpriseAtsState
    if (!Array.isArray(parsed.candidates) || !Array.isArray(parsed.jobs)) return defaultEnterpriseAtsState()
    return parsed
  } catch {
    return defaultEnterpriseAtsState()
  }
}

export function saveEnterpriseAtsState(state: EnterpriseAtsState): boolean {
  if (typeof window === 'undefined') return false
  try {
    window.localStorage.setItem(ATS_STORAGE_KEY, JSON.stringify(state))
    return true
  } catch {
    return false
  }
}

export function computeAtsAnalytics(state: EnterpriseAtsState) {
  const active = state.candidates
  const stageCounts = atsStages.map((stage) => {
    const list = active.filter((c) => c.stage === stage)
    const avgDays = list.length ? Math.round((list.reduce((s, c) => s + c.daysInStage, 0) / list.length) * 10) / 10 : 0
    return { stage, count: list.length, avgDays }
  })

  const bottleneck = [...stageCounts]
    .filter((s) => s.stage !== '불합격' && s.stage !== '입사확정' && s.count > 0)
    .sort((a, b) => b.avgDays - a.avgDays)[0] ?? null

  const sourceMap = new Map<string, { source: string; total: number; advanced: number; hired: number }>()
  for (const c of active) {
    const prev = sourceMap.get(c.source) ?? { source: c.source, total: 0, advanced: 0, hired: 0 }
    prev.total += 1
    if (['1차 실무면접', '2차 컬처핏', '처우협의', '입사확정'].includes(c.stage)) prev.advanced += 1
    if (c.stage === '입사확정') prev.hired += 1
    sourceMap.set(c.source, prev)
  }

  const byInterviewer = new Map<string, { name: string; count: number; sum: number }>()
  for (const c of active) {
    for (const sc of c.scorecards) {
      if (!sc.submitted) continue
      const avg = (sc.scores.problemSolving + sc.scores.collaboration + sc.scores.roleFit) / 3
      const prev = byInterviewer.get(sc.interviewer) ?? { name: sc.interviewer, count: 0, sum: 0 }
      prev.count += 1
      prev.sum += avg
      byInterviewer.set(sc.interviewer, prev)
    }
  }
  const calibration = [...byInterviewer.values()].map((x) => {
    const mean = Math.round((x.sum / x.count) * 100) / 100
    return {
      ...x,
      mean,
      biasLabel: mean >= 4.2 ? '관대 경향' : mean <= 3.0 ? '엄격 경향' : '균형',
    }
  })

  const expiringCount = active.filter((c) => c.stage === '불합격' && c.retentionDaysLeft <= 30).length

  return {
    totalCandidates: active.length,
    stageCounts,
    bottleneck,
    sourceStats: [...sourceMap.values()],
    calibration,
    expiringCount,
    openJobs: state.jobs.filter((j) => j.status === '모집중').length,
  }
}
