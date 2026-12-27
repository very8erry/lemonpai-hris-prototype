export interface HrWorkSite {
  id: string
  name: string
  work: string
  example: string
  url: string
  rssHint?: string
}

export const hrWorkSites: HrWorkSite[] = [
  { id: 'moel', name: '고용노동부', work: '근로기준·노무관리', example: '취업규칙·근로시간', url: 'https://www.moel.go.kr/', rssHint: '고용노동부 정책뉴스·보도자료 RSS (무료)' },
  { id: 'work24', name: '고용24 기업서비스', work: '고용보험·기업지원', example: '이직확인서·고용지원', url: 'https://www.work24.go.kr/' },
  { id: 'law', name: '국가법령정보센터', work: '현행 법령', example: '근로기준·신고서 서식', url: 'https://www.law.go.kr/', rssHint: '국가법령정보센터 오픈API (무료)' },
  { id: '4insure', name: '4대사회보험 정보연계센터', work: '사회보험 통합신고', example: '자격취득·상실', url: 'https://www.4insure.or.kr/' },
  { id: 'nps', name: '국민연금공단 / EDI', work: '국민연금', example: '기준소득월액·자격변동', url: 'https://edi.nps.or.kr/' },
  { id: 'nhis', name: '국민건강보험공단 / EDI', work: '건강보험', example: '보수월액·보험료·자격', url: 'https://edi.nhis.or.kr/' },
  { id: 'comwel', name: '근로복지공단 고용·산재보험', work: '고용·산재', example: '월평균보수·보험관계', url: 'https://total.comwel.or.kr/' },
  { id: 'hometax', name: '국세청 홈택스', work: '원천세', example: '원천징수이행상황신고·지급명세', url: 'https://www.hometax.go.kr/', rssHint: '국세청 보도자료 RSS (무료)' },
  { id: 'wetax', name: '위택스', work: '지방소득세', example: '특별징수 지방소득세', url: 'https://www.wetax.go.kr/' },
  { id: 'kead', name: '한국장애인고용공단', work: '장애인고용', example: '고용계획·부담금', url: 'https://www.kead.or.kr/' },
  { id: 'kosha', name: '안전보건공단', work: '산업안전보건', example: '위험성평가·교육', url: 'https://www.kosha.or.kr/' },
  { id: 'gov24', name: '정부24', work: '민원·증명', example: '공공 민원 및 증명 발급', url: 'https://www.gov.kr/' },
  { id: 'ftc', name: '공정거래위원회', work: '계약·거래', example: '표준계약서·거래 안내', url: 'https://www.ftc.go.kr/' },
  { id: 'mss', name: '중소벤처기업부', work: '기업 지원', example: '정책·사업 공고', url: 'https://www.mss.go.kr/' },
  { id: 'boho', name: 'KISA 보호나라', work: '정보보안', example: '보안 공지·침해 대응', url: 'https://www.boho.or.kr/' },
]

export type NoticeSeverity = 'HIGH' | 'MEDIUM' | 'LOW'
export type NoticeStatus = 'UNREAD' | 'REVIEWING' | 'APPLIED' | 'DISMISSED'
export type NoticeCategory = '급여' | '4대보험' | '근태·근로기준' | '원천세·연말정산' | '보안·기타'

export interface SiteNoticeChange {
  id: string
  siteId: string
  siteName: string
  title: string
  summary: string
  category: NoticeCategory
  severity: NoticeSeverity
  status: NoticeStatus
  publishedAt: string
  effectiveDate: string
  impactModules: string[]
  actionChecklist: string[]
  sourceUrl: string
  sourceType: 'SEED' | 'MANUAL' | 'LIVE_BRIDGE'
  reviewNote?: string
}

export interface TrackerKeyword {
  id: string
  keyword: string
  category: NoticeCategory
  siteId: string
  enabled: boolean
  source: 'SEED' | 'MANUAL'
  note?: string
}

export interface TrackerConfig {
  mode: 'LOCAL_ONLY' | 'BRIDGE_JSON'
  bridgeUrl: string
  enabledSiteIds: string[]
  lastCheckedAt: string | null
  lastCheckMessage: string
}

export interface TrackerState {
  notices: SiteNoticeChange[]
  keywords: TrackerKeyword[]
  config: TrackerConfig
}

export const seedTrackerKeywords: TrackerKeyword[] = [
  { id: 'KW-001', keyword: '원천징수세율', category: '원천세·연말정산', siteId: 'hometax', enabled: true, source: 'SEED', note: '인적용역 3.3% → 2.2% 세율 변동' },
  { id: 'KW-002', keyword: '보수총액신고', category: '4대보험', siteId: 'comwel', enabled: true, source: 'SEED', note: '연 1회 보수총액신고 폐지 · 월별 보수신고 전환' },
  { id: 'KW-003', keyword: '최저임금', category: '급여', siteId: 'moel', enabled: true, source: 'SEED', note: '2026·2027 최저임금 고시 및 통상임금' },
  { id: 'KW-004', keyword: '국민연금', category: '4대보험', siteId: 'nps', enabled: true, source: 'SEED', note: '보험료율 10.0% 인상 · 기준소득월액 조정' },
  { id: 'KW-005', keyword: '장기요양보험', category: '4대보험', siteId: 'nhis', enabled: true, source: 'SEED', note: '건강보험료율 동결 · 장기요양 13.90% 인상' },
  { id: 'KW-006', keyword: '연말정산', category: '원천세·연말정산', siteId: 'hometax', enabled: true, source: 'SEED', note: '간소화 일정 · 부양가족 검증' },
  { id: 'KW-007', keyword: '월세 세액공제', category: '원천세·연말정산', siteId: 'hometax', enabled: true, source: 'SEED', note: '2027 세법개정 월세 공제 한도 확대' },
  { id: 'KW-008', keyword: '육아휴직', category: '근태·근로기준', siteId: 'moel', enabled: true, source: 'SEED', note: '육아지원 3법 · 배우자출산휴가 20일 · 육아기단축' },
  { id: 'KW-009', keyword: '기준소득월액', category: '4대보험', siteId: 'nps', enabled: true, source: 'SEED', note: '매년 7월 상·하한액 정기 조정' },
  { id: 'KW-010', keyword: '일용근로', category: '4대보험', siteId: 'work24', enabled: true, source: 'SEED', note: '일용근로내용확인신고 국적·체류자격·직종코드' },
  { id: 'KW-011', keyword: '취업규칙', category: '근태·근로기준', siteId: 'law', enabled: true, source: 'SEED', note: '근로기준법 시행령 · 표준 취업규칙 개정' },
  { id: 'KW-012', keyword: '자격취득', category: '4대보험', siteId: '4insure', enabled: true, source: 'SEED', note: '4대보험 자격취득·상실 및 서식 개정' },
]

export const TRACKER_STORAGE_KEY = 'lemonpai_site_tracker_v1'

export const seedTrackerNotices: SiteNoticeChange[] = [
  {
    id: 'TRK-2027-001',
    siteId: 'hometax',
    siteName: '국세청 홈택스',
    title: '인적용역 사업소득(프리랜서) 원천징수세율 3.3% → 2.2% 인하 시행',
    summary:
      "2027년 1월 1일 이후 지급분부터 일반 인적용역 사업소득 원천징수세율이 소득세 2% + 지방소득세 0.2%(합계 2.2%)로 인하됩니다. 용역 수행일이 아닌 '실제 지급일' 기준 적용이며, 보험모집인·방문판매원·음료품 계약배달 판매원·의료보건용역·기타소득은 기존 세율이 유지됩니다.",
    category: '원천세·연말정산',
    severity: 'HIGH',
    status: 'UNREAD',
    publishedAt: '2026-12-23',
    effectiveDate: '2027-01-01',
    impactModules: ['회사정보 > 프로젝트 외부 계약', '급여 > 원천세 신고'],
    actionChecklist: [
      '2027년 1월 지급분(2026년 12월 용역분 포함) 프리랜서 사업소득 원천징수율 2.2%(소득세 2%·지방소득세 0.2%) 설정 전환',
      '예외 직종(연말정산 대상 인적용역·의료보건용역·기타소득) 기존 세율 유지 여부 분리 점검',
      "프리랜서 대상 '총세금 인하가 아닌 기납부세액 감소(5월 종소세 정산 주의)' 안내",
    ],
    sourceUrl: 'https://www.hometax.go.kr/',
    sourceType: 'SEED',
  },
  {
    id: 'TRK-2027-002',
    siteId: 'comwel',
    siteName: '근로복지공단 고용·산재보험',
    title: '고용·산재보험 연 1회 보수총액신고 폐지 및 월별 보수신고(국세청 연계) 전환',
    summary:
      '고용산재보험료징수법 개정에 따라 2027년 1월 지급분부터 연 1회 보수총액신고가 폐지되고 매월 국세청 소득자료(간이지급명세서) 연계 기반 실보수 산정·신고 체계로 전환됩니다. 단, 2026년 귀속분(2027년 3월 15일 마감)이 마지막 연 1회 보수총액신고이며, 구직급여 산정 기준도 이직 전 1년 보수로 개편됩니다.',
    category: '4대보험',
    severity: 'HIGH',
    status: 'UNREAD',
    publishedAt: '2026-12-22',
    effectiveDate: '2027-01-01',
    impactModules: ['급여 > 4대보험 신고 > 보수총액', '급여 > 원천세 신고', '연간업무관리'],
    actionChecklist: [
      '2026년 귀속 마지막 보수총액신고(2027-03-15 마감) 일정·급여대장 대사 준비',
      '2027년 1월부터 매월 급여 과세·비과세 구분 및 국세청 월별 소득자료 정합성 즉시 검증 체계 적용',
      '퇴사자 구직급여 산정 기준(이직 전 1년 보수) 변경사항 이직확인서 업무에 반영',
    ],
    sourceUrl: 'https://total.comwel.or.kr/',
    sourceType: 'SEED',
  },
  {
    id: 'TRK-2027-003',
    siteId: 'moel',
    siteName: '고용노동부',
    title: '2027년 최저임금 시간급 10,700원(월 2,236,300원) 적용 시행',
    summary:
      '2027년 1월 1일부터 시간급 10,700원(전년 10,320원 대비 3.7% 인상, 209시간 기준 월 2,236,300원)이 전 업종 동일 적용됩니다.',
    category: '급여',
    severity: 'HIGH',
    status: 'UNREAD',
    publishedAt: '2026-12-20',
    effectiveDate: '2027-01-01',
    impactModules: ['급여 > 급여 입력', '서류작성', '일용직'],
    actionChecklist: [
      '2027년 1월 급여 및 단시간·수습·일용직 시급 최저임금(10,700원) 준수 여부 점검',
      '연봉·근로계약서 갱신 및 통상시급 산정식 업데이트',
    ],
    sourceUrl: 'https://www.moel.go.kr/',
    sourceType: 'SEED',
  },
  {
    id: 'TRK-2027-004',
    siteId: 'nps',
    siteName: '국민연금공단 / EDI',
    title: '2027년 국민연금 보험료율 9.5% → 10.0%(근로자·사업주 각 5.0%) 인상',
    summary:
      '연금개혁 단계적 인상에 따라 2027년 1월부터 국민연금 보험료율이 10.0%(직장가입자 본인 5.0%·사업주 5.0%)로 상향됩니다.',
    category: '4대보험',
    severity: 'HIGH',
    status: 'UNREAD',
    publishedAt: '2026-12-19',
    effectiveDate: '2027-01-01',
    impactModules: ['급여 > 급여 입력', '급여 > 4대보험 신고'],
    actionChecklist: [
      '2027년 1월 급여 계산 전 국민연금 요율 5.0% 반영 여부 확인',
      '임직원 대상 1월 실수령액 변동 사전 공지',
    ],
    sourceUrl: 'https://edi.nps.or.kr/',
    sourceType: 'SEED',
  },
  {
    id: 'TRK-2027-005',
    siteId: 'nhis',
    siteName: '국민건강보험공단 / EDI',
    title: '2027년 건강보험료율 7.19% 동결 · 장기요양보험료율 0.9994%(건보료 대비 13.90%) 인상',
    summary:
      '2027년 직장가입자 건강보험료율은 7.19%로 동결되나, 장기요양보험료율이 소득 대비 0.9994%(건강보험료 대비 13.14% → 13.90%)로 인상됩니다.',
    category: '4대보험',
    severity: 'MEDIUM',
    status: 'UNREAD',
    publishedAt: '2026-12-18',
    effectiveDate: '2027-01-01',
    impactModules: ['급여 > 급여 입력', '급여 > 4대보험 신고'],
    actionChecklist: ['2027년 1월 급여 장기요양보험 요율(13.90%) 반영 점검'],
    sourceUrl: 'https://edi.nhis.or.kr/',
    sourceType: 'SEED',
  },
  {
    id: 'TRK-2027-006',
    siteId: 'hometax',
    siteName: '국세청 홈택스',
    title: '2027년 세법개정 · 월세 세액공제 한도 확대(연 1,000만 → 1,400만 원)',
    summary:
      '무주택 근로자의 월세 세액공제 한도가 연 1,400만 원으로 확대(총급여 5,500만 원 이하 최대 공제 238만 원)됩니다.',
    category: '원천세·연말정산',
    severity: 'MEDIUM',
    status: 'UNREAD',
    publishedAt: '2026-12-17',
    effectiveDate: '2027-01-01',
    impactModules: ['급여 > 연말정산', '연간업무관리'],
    actionChecklist: ['임직원 연말정산 안내문에 월세 세액공제 확대 기준 반영'],
    sourceUrl: 'https://www.hometax.go.kr/',
    sourceType: 'SEED',
  },
  {
    id: 'TRK-2026-001',
    siteId: 'hometax',
    siteName: '국세청 홈택스',
    title: '2026년 귀속 연말정산 간소화 자료 제공 일정 및 부양가족 소득요건 검증 강화',
    summary: '연말정산 간소화 서비스 오픈(1/15) 및 부양가족 소득금액 초과자 사전 차단·검증 절차가 강화되었습니다.',
    category: '원천세·연말정산',
    severity: 'HIGH',
    status: 'UNREAD',
    publishedAt: '2026-12-16',
    effectiveDate: '2027-01-15',
    impactModules: ['급여 > 연말정산', '연간업무관리', '원천세 신고'],
    actionChecklist: [
      '임직원 간소화 자료 제출 안내 및 부양가족 소득요건 재확인 요청',
      '2026년 귀속 연말정산 대상자·중도퇴사자 누락 점검',
    ],
    sourceUrl: 'https://www.hometax.go.kr/',
    sourceType: 'SEED',
  },
  {
    id: 'TRK-2026-002',
    siteId: 'comwel',
    siteName: '근로복지공단 고용·산재보험',
    title: '보수총액신고(2025년 귀속) 2025.7.1 개정 별지 제22호의4 서식 적용 안내',
    summary: '상용근로자·예술인 보수총액신고 시 개정 서식 항목 및 휴직자 산재보험 제외보수 검토가 필수입니다.',
    category: '4대보험',
    severity: 'HIGH',
    status: 'UNREAD',
    publishedAt: '2026-12-12',
    effectiveDate: '2026-03-16',
    impactModules: ['급여 > 4대보험 신고 > 보수총액'],
    actionChecklist: [
      '급여대장 실질 보수총액과 공단 기재 보수총액 월별 차액 대사',
      '육아휴직·산재휴직 대상자 산재 제외보수 분리 확인',
    ],
    sourceUrl: 'https://total.comwel.or.kr/',
    sourceType: 'SEED',
  },
  {
    id: 'TRK-2026-003',
    siteId: 'moel',
    siteName: '고용노동부',
    title: '2026년 적용 최저임금 시간급 10,320원 고시 및 통상임금·급여명세서 점검 안내',
    summary: '최저임금 인상 및 통상임금 산입범위 대법원 판례 취지에 맞춘 급여항목·명세서 산정식 점검이 필요합니다.',
    category: '급여',
    severity: 'HIGH',
    status: 'UNREAD',
    publishedAt: '2026-12-08',
    effectiveDate: '2026-01-01',
    impactModules: ['급여 > 급여 입력', '서류작성', '일용직'],
    actionChecklist: [
      '단시간·수습·일용직 최저임금 미달 여부 확인',
      '고정성 수당 통상임금 포함 여부 및 명세서 산출근거 점검',
    ],
    sourceUrl: 'https://www.moel.go.kr/',
    sourceType: 'SEED',
  },
  {
    id: 'TRK-2026-004',
    siteId: 'moel',
    siteName: '고용노동부',
    title: '육아지원 3법(육아휴직 기간 확대·배우자출산휴가 20일·육아기단축) 시행 지침',
    summary: '배우자 출산전후휴가 유급 20일, 난임치료휴가 연 6일(유급 2일), 육아기 근로시간 단축 대상 확대가 적용됩니다.',
    category: '근태·근로기준',
    severity: 'MEDIUM',
    status: 'UNREAD',
    publishedAt: '2026-12-02',
    effectiveDate: '2025-02-23',
    impactModules: ['근태', '수시업무관리', '회사정보 > 취업규칙'],
    actionChecklist: [
      '취업규칙·복리후생 규정 모성보호 조항 개정 반영 확인',
      '육아기 단축근무자 계약서·급여 일할 산정 기준 점검',
    ],
    sourceUrl: 'https://www.moel.go.kr/',
    sourceType: 'SEED',
  },
  {
    id: 'TRK-2026-005',
    siteId: 'nps',
    siteName: '국민연금공단 / EDI',
    title: '2026년 7월 적용 기준소득월액 상·하한액 정기 조정 예고',
    summary: '매년 7월 전체 가입자 평균소득 변동률에 따라 국민연금 기준소득월액 상·하한액이 정기 갱신됩니다.',
    category: '4대보험',
    severity: 'MEDIUM',
    status: 'REVIEWING',
    publishedAt: '2026-11-28',
    effectiveDate: '2026-07-01',
    impactModules: ['급여 > 급여 입력', '4대보험 신고'],
    actionChecklist: ['7월 급여 계산 전 고시된 상·하한액 반영 확인'],
    sourceUrl: 'https://edi.nps.or.kr/',
    sourceType: 'SEED',
  },
  {
    id: 'TRK-2026-006',
    siteId: 'nhis',
    siteName: '국민건강보험공단 / EDI',
    title: '2026년도 건강보험료율 및 장기요양보험료율 적용 안내',
    summary: '연초 급여 산정부터 변경된 건강·장기요양보험료율과 4월 연말정산 분납 기준을 점검하세요.',
    category: '4대보험',
    severity: 'MEDIUM',
    status: 'APPLIED',
    publishedAt: '2026-11-18',
    effectiveDate: '2026-01-01',
    impactModules: ['급여 > 급여 입력', '4대보험 신고'],
    actionChecklist: ['급여 기준표 보험요율 및 4월 건보 정산 설정 확인 완료'],
    sourceUrl: 'https://edi.nhis.or.kr/',
    sourceType: 'SEED',
  },
  {
    id: 'TRK-2026-007',
    siteId: 'work24',
    siteName: '고용24 기업서비스',
    title: '일용근로내용확인신고(국적·체류자격·직종코드) 전자신고 검증 항목 안내',
    summary: '외국인 일용근로자 국적코드(3자리)·체류자격코드 누락 및 직종코드 불일치 시 접수가 반려될 수 있습니다.',
    category: '4대보험',
    severity: 'MEDIUM',
    status: 'REVIEWING',
    publishedAt: '2026-11-10',
    effectiveDate: '2026-01-01',
    impactModules: ['일용직', '회사정보 > 공단코드'],
    actionChecklist: ['회사정보 > 공단코드 기본값 및 외국인 일용직 코드 누락 점검'],
    sourceUrl: 'https://www.work24.go.kr/',
    sourceType: 'SEED',
  },
  {
    id: 'TRK-2026-008',
    siteId: 'law',
    siteName: '국가법령정보센터',
    title: '근로기준법 시행령 및 표준 취업규칙 개정 공포 현황 확인',
    summary: '상시 10인 이상 사업장 취업규칙 변경 신고 의무 및 전자근로계약 교부 규정을 상시 점검하세요.',
    category: '근태·근로기준',
    severity: 'LOW',
    status: 'APPLIED',
    publishedAt: '2026-10-25',
    effectiveDate: '2026-01-01',
    impactModules: ['회사정보 > 취업규칙', '서류작성'],
    actionChecklist: ['표준 취업규칙 조항 및 변경 이력 정기 점검 완료'],
    sourceUrl: 'https://www.law.go.kr/',
    sourceType: 'SEED',
  },
]

export function defaultTrackerState(): TrackerState {
  return {
    notices: seedTrackerNotices.map((n) => ({ ...n, impactModules: [...n.impactModules], actionChecklist: [...n.actionChecklist] })),
    keywords: seedTrackerKeywords.map((k) => ({ ...k })),
    config: {
      mode: 'LOCAL_ONLY',
      bridgeUrl: '',
      enabledSiteIds: hrWorkSites.map((s) => s.id),
      lastCheckedAt: null,
      lastCheckMessage: '로컬 기반 예외 모드 · 공공 RSS·법령API는 무료(0원)이며 AI 요약 API 연결 시에만 요금이 발생합니다.',
    },
  }
}

export function mergeSeedNotices(state: TrackerState): TrackerState {
  const existingIds = new Set(state.notices.map((n) => n.id))
  const missing = seedTrackerNotices
    .filter((n) => !existingIds.has(n.id))
    .map((n) => ({
      ...n,
      impactModules: [...n.impactModules],
      actionChecklist: [...n.actionChecklist],
    }))
  const needsKeywords = !Array.isArray(state.keywords)
  if (!missing.length && !needsKeywords) return state
  return {
    ...state,
    notices: missing.length ? [...missing, ...state.notices] : state.notices,
    keywords: needsKeywords ? seedTrackerKeywords.map((k) => ({ ...k })) : state.keywords,
  }
}

export function addTrackerKeyword(
  state: TrackerState,
  input: {
    keyword: string
    category: NoticeCategory
    siteId?: string
    note?: string
  },
): TrackerState {
  const keyword = input.keyword.trim()
  if (!keyword) throw new Error('검색 키워드를 입력하세요.')
  const lower = keyword.toLowerCase()
  if (state.keywords.some((k) => k.keyword.trim().toLowerCase() === lower)) {
    throw new Error('이미 등록된 검색 키워드입니다.')
  }
  const next: TrackerKeyword = {
    id: `KW-MAN-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    keyword,
    category: input.category,
    siteId: input.siteId || 'ALL',
    enabled: true,
    source: 'MANUAL',
    note: input.note?.trim() || '',
  }
  return { ...state, keywords: [next, ...state.keywords] }
}

export function removeTrackerKeyword(state: TrackerState, id: string): TrackerState {
  return {
    ...state,
    keywords: state.keywords.filter((k) => k.id !== id),
  }
}

export function toggleTrackerKeyword(state: TrackerState, id: string): TrackerState {
  return {
    ...state,
    keywords: state.keywords.map((k) => (k.id === id ? { ...k, enabled: !k.enabled } : k)),
  }
}

export function resetTrackerKeywords(state: TrackerState): TrackerState {
  const existingIds = new Set(state.keywords.map((k) => k.id))
  const existingTexts = new Set(state.keywords.map((k) => k.keyword.trim().toLowerCase()))
  const restored = seedTrackerKeywords
    .filter((k) => !existingIds.has(k.id) && !existingTexts.has(k.keyword.trim().toLowerCase()))
    .map((k) => ({ ...k }))
  if (!restored.length) return state
  return {
    ...state,
    keywords: [...state.keywords, ...restored],
  }
}

export function countKeywordMatches(notices: SiteNoticeChange[], kw: TrackerKeyword): number {
  const q = kw.keyword.trim().toLowerCase()
  if (!q) return 0
  return notices.filter((n) => {
    if (kw.siteId !== 'ALL' && n.siteId !== kw.siteId) return false
    return [n.title, n.summary, n.siteName, n.category, ...n.impactModules, ...n.actionChecklist]
      .join(' ')
      .toLowerCase()
      .includes(q)
  }).length
}

export function loadTrackerState(): TrackerState {
  if (typeof window === 'undefined' || !window.localStorage) return defaultTrackerState()
  try {
    const raw = window.localStorage.getItem(TRACKER_STORAGE_KEY)
    if (!raw) return defaultTrackerState()
    const parsed = JSON.parse(raw) as TrackerState
    if (!Array.isArray(parsed.notices) || !parsed.config) return defaultTrackerState()
    return mergeSeedNotices(parsed)
  } catch {
    return defaultTrackerState()
  }
}

export function saveTrackerState(state: TrackerState): void {
  if (typeof window === 'undefined' || !window.localStorage) return
  try {
    window.localStorage.setItem(TRACKER_STORAGE_KEY, JSON.stringify(state))
    window.dispatchEvent(new Event('regulatory-tracker-changed'))
  } catch {
    // Ignore storage quota errors in prototype mode
  }
}

export function unreadTrackerNotices(state: TrackerState): SiteNoticeChange[] {
  return state.notices.filter((n) => n.status === 'UNREAD')
}

export function updateNoticeStatus(
  state: TrackerState,
  id: string,
  status: NoticeStatus,
  reviewNote?: string,
): TrackerState {
  return {
    ...state,
    notices: state.notices.map((n) =>
      n.id === id ? { ...n, status, ...(reviewNote !== undefined ? { reviewNote } : {}) } : n,
    ),
  }
}

export function addManualNotice(
  state: TrackerState,
  input: {
    siteId: string
    title: string
    summary: string
    category: NoticeCategory
    severity: NoticeSeverity
    effectiveDate: string
    impactModules: string[]
    sourceUrl?: string
  },
): TrackerState {
  if (!input.title.trim()) throw new Error('공지 제목을 입력하세요.')
  const site = hrWorkSites.find((s) => s.id === input.siteId) ?? hrWorkSites[0]
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date())
  const notice: SiteNoticeChange = {
    id: `TRK-MAN-${Date.now()}`,
    siteId: site.id,
    siteName: site.name,
    title: input.title.trim(),
    summary: input.summary.trim() || `${site.name} 등록 공지 사항`,
    category: input.category,
    severity: input.severity,
    status: 'UNREAD',
    publishedAt: today,
    effectiveDate: input.effectiveDate || today,
    impactModules: input.impactModules.length ? input.impactModules : [input.category],
    actionChecklist: ['원문 공지사항 확인 후 관련 HR 규정·시스템 반영 여부 검토'],
    sourceUrl: input.sourceUrl?.trim() || site.url,
    sourceType: 'MANUAL',
  }
  return { ...state, notices: [notice, ...state.notices] }
}

export async function checkLiveNotices(state: TrackerState): Promise<TrackerState> {
  const syncedState = mergeSeedNotices(state)
  const checkedAt = new Date().toISOString()
  const activeKwCount = syncedState.keywords.filter((k) => k.enabled).length
  if (syncedState.config.mode === 'BRIDGE_JSON' && /^https?:\/\//.test(syncedState.config.bridgeUrl.trim())) {
    try {
      const res = await fetch(syncedState.config.bridgeUrl.trim())
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const payload = (await res.json()) as { notices?: SiteNoticeChange[] }
      const incoming = Array.isArray(payload.notices) ? payload.notices : []
      const existingIds = new Set(syncedState.notices.map((n) => n.id))
      const added = incoming.filter((n) => n.id && n.title && !existingIds.has(n.id))
      return {
        ...syncedState,
        notices: [...added.map((n) => ({ ...n, sourceType: 'LIVE_BRIDGE' as const })), ...syncedState.notices],
        config: {
          ...syncedState.config,
          lastCheckedAt: checkedAt,
          lastCheckMessage: `로컬 브리지 점검 완료 · 신규 공지 ${added.length}건 반영`,
        },
      }
    } catch (e) {
      return {
        ...syncedState,
        config: {
          ...syncedState.config,
          lastCheckedAt: checkedAt,
          lastCheckMessage: `브리지 연결 실패 (${(e as Error).message}) · 기존 로컬 피드 유지`,
        },
      }
    }
  }

  return {
    ...syncedState,
    config: {
      ...syncedState.config,
      lastCheckedAt: checkedAt,
      lastCheckMessage: `로컬 기반 예외 점검 완료 (${syncedState.config.enabledSiteIds.length}개 사이트 · 활성 키워드 ${activeKwCount}개 기준) · 브라우저 CORS 정책상 공공기관 원문 자동 수집은 GitHub Actions/로컬 RSS 브리지 URL 연결 시 실시간 반영됩니다.`,
    },
  }
}
