import type {
  Dependent,
  EmployeeView,
  LeaveCase,
  LongTermCareReductionBasis,
  PayrollEntry,
  PayrollResult,
  SocialInsuranceProfile,
} from '../../domain/types'
import { insuranceRules } from './insuranceRules'

export type ReductionCategory = '건강·장기요양' | '국민연금' | '고용보험' | '취득·휴직' | '지원사업'
export type IssueSeverity = 'INFO' | 'NOTICE' | 'WARNING'

export interface StatutoryBasicRateRow {
  insurance: string
  rate2025: string
  rate2026: string
  employeeShare2026: string
  employerShare2026: string
  bounds2026: string
  legalBasis: string
}

export interface InsuranceReductionRateRule {
  id: string
  category: ReductionCategory
  insurance: string
  name: string
  reductionRateLabel: string
  eligibility: string
  incomeDecileRelated: '무관' | '관련 (소득 기준)' | '사업장·보수 기준'
  formula: string
  agencyVsPayrollImpact: string
  legalBasis: string
  companyApplicability: string
}

export interface LtcComparisonRow {
  topic: string
  premiumReduction30: string
  copayReduction4060: string
}

export interface EmployeeInsuranceIssueItem {
  code:
    | 'LTC_REDUCTION_30'
    | 'PARENTAL_LEAVE_HEALTH_REDUCTION'
    | 'PARENTAL_LEAVE_PENSION_EXEMPT'
    | 'MATERNITY_OR_SHORT_WORK'
    | 'MID_MONTH_ACQUISITION_EXEMPT'
    | 'AGE_60_PENSION_EXEMPT'
    | 'AGE_65_NEW_HIRE_EI_EXEMPT'
    | 'BASIC_LIVELIHOOD_REVIEW'
  category: ReductionCategory
  severity: IssueSeverity
  title: string
  shortBadge: string
  reductionRateLabel: string
  incomeDecileNote: string
  legalBasis: string
  detail: string
  /** 급여 공제 대비 공단 고지 예상 차액 (음수 = 공단 고지가 급여공제보다 적음 / 환급·조정 필요) */
  expectedNoticeDiff: number
  affectedInsurance: '장기요양' | '건강보험' | '국민연금' | '고용보험' | '4대보험 공통'
}

export interface EmployeeInsuranceIssueSummary {
  employmentId: string
  employeeNumber: string
  employeeName: string
  period: string
  issues: EmployeeInsuranceIssueItem[]
  hasLtcReduction: boolean
  ltcReductionBasisLabel: string
  payrollDeductions: {
    nationalPension: number
    healthInsurance: number
    longTermCare: number
    employmentInsurance: number
    total: number
  }
  expectedAgencyNotice: {
    nationalPension: number
    healthInsurance: number
    longTermCare: number
    employmentInsurance: number
    total: number
  }
  noticeDiffTotal: number
  primarySummary: string
}

export const STATUTORY_BASIC_RATES_2025_2026: readonly StatutoryBasicRateRow[] = [
  {
    insurance: '국민연금',
    rate2025: '9.00% (근로자 4.50%)',
    rate2026: '9.50% (근로자 4.75%)',
    employeeShare2026: '4.75%',
    employerShare2026: '4.75%',
    bounds2026: '2026.01~06: 40만~637만 원 / 2026.07~2027.06: 41만~659만 원 (근로자 월 최대 313,025원)',
    legalBasis: '국민연금법 제88조 (2026.1.1 개정 9.5%)',
  },
  {
    insurance: '건강보험',
    rate2025: '7.09% (근로자 3.545%)',
    rate2026: '7.19% (근로자 3.595%)',
    employeeShare2026: '3.595%',
    employerShare2026: '3.595%',
    bounds2026: '보수월액보험료 하한 월 20,160원(근로자 10,080원) / 상한 월 9,183,480원(근로자 4,591,740원)',
    legalBasis: '국민건강보험법 시행령 제44조 (2026년 고시)',
  },
  {
    insurance: '장기요양보험',
    rate2025: '건보료의 12.95% (소득 0.9182%)',
    rate2026: '건보료의 13.14% (소득 0.9448%)',
    employeeShare2026: '건강보험료(근로자분) × 13.14%',
    employerShare2026: '건강보험료(사업주분) × 13.14%',
    bounds2026: '건강보험료 상·하한액에 자동 연동 (건보 경감 시 동일 비율 감소)',
    legalBasis: '노인장기요양보험법 제9조 (2026년 고시)',
  },
  {
    insurance: '고용보험 (실업급여)',
    rate2025: '1.80% (근로자 0.90%)',
    rate2026: '1.80% (근로자 0.90%)',
    employeeShare2026: '0.90%',
    employerShare2026: '0.90% (+ 고안·직능 사업주 0.25%~0.85%)',
    bounds2026: '상·하한 없음 (실보수 기준 부과, 300인 이상 고안·직능 0.65%~0.85%)',
    legalBasis: '고용보험 및 산업재해보상보험의 보험료징수 등에 관한 법률',
  },
  {
    insurance: '산재보험',
    rate2025: '업종별 요율 (전액 사업주)',
    rate2026: '업종별 요율 (전액 사업주)',
    employeeShare2026: '0% (근로자 부담 없음)',
    employerShare2026: '업종별 요율 + 출퇴근재해 0.06%',
    bounds2026: '연령·단시간 제한 없이 전 근로자 적용',
    legalBasis: '산재보험법 및 보험료징수법',
  },
] as const

export const LTC_REDUCTION_COMPARISON: readonly LtcComparisonRow[] = [
  {
    topic: '제도 명칭',
    premiumReduction30: '장기요양보험료 30% 경감 (급여 공제·공단 고지 대상)',
    copayReduction4060: '장기요양 급여 본인부담금 40% / 60% 감경 (요양 서비스 이용자)',
  },
  {
    topic: '소득분위 기준 여부',
    premiumReduction30: '소득분위와 무관 (고소득·연봉 수준과 무관하게 자격 요건만 충족 시 적용)',
    copayReduction4060: '소득·건강보험료 순위(하위 50% 이하, 기초생활·차상위 등) 기준 적용',
  },
  {
    topic: '법적 적용 대상',
    premiumReduction30:
      '직장가입자 본인 또는 건강보험 피부양자 중 ① 장애인복지법 등록 심한 장애인(구 1~3급) 또는 ② 보건복지부 고시 희귀난치성 질환자이면서 장기요양 비수급자',
    copayReduction4060: '장기요양 등급(1~5등급·인지지원등급)을 판정받아 실제 요양서비스를 이용 중인 수급자',
  },
  {
    topic: '급여대장·공단 고지 영향',
    premiumReduction30:
      '공단이 직권(또는 신청)으로 장기요양보험료만 30% 경감 고지 → 회사 급여 기본산식(미감면)과 월 차액 발생 (건강보험료는 미감면)',
    copayReduction4060: '직장가입자 매월 급여공제 보험료 및 공단 고지 보험료에는 영향 없음',
  },
  {
    topic: '법적 근거',
    premiumReduction30: '노인장기요양보험법 시행령 제5조 · 장기요양보험료 경감고시 별표1',
    copayReduction4060: '노인장기요양보험법 제40조 제3항 · 시행규칙 제36조',
  },
] as const

export const INSURANCE_REDUCTION_RATE_RULES: readonly InsuranceReductionRateRule[] = [
  {
    id: 'RED-LTC-30',
    category: '건강·장기요양',
    insurance: '장기요양보험',
    name: '장애인·희귀난치성 질환자 장기요양보험료 30% 경감',
    reductionRateLabel: '장기요양보험료 30% 감면',
    eligibility:
      '직장가입자 본인 또는 건강보험 피부양자가 등록 심한 장애인(구 1~3급) 또는 고시 희귀난치성 질환자이며 장기요양 수급자로 결정되지 않은 경우',
    incomeDecileRelated: '무관',
    formula: '감면 후 장기요양보험료 = (건강보험료 × 13.14% ÷ 2) × 0.70 (10원 미만 절사)',
    agencyVsPayrollImpact:
      '공단 직권/신청 경감 시 고지서가 급여 기본공제보다 30% 적게 고지됨 (건강보험료 자체는 변동 없음)',
    legalBasis: '노인장기요양보험법 시행령 제5조',
    companyApplicability: '적용 대상자 존재 (당사 등록 심한 장애인·희귀난치성 본인/피부양자 확인 가능)',
  },
  {
    id: 'RED-HI-PARENTAL',
    category: '취득·휴직',
    insurance: '건강보험·장기요양',
    name: '육아휴직자 건강보험료 하한액 경감 및 납입고지 유예',
    reductionRateLabel: '하한액(2026년 근로자 10,080원) 수준 경감',
    eligibility: '남녀고용평등법에 따른 육아휴직 기간(1개월 이상 휴직, 휴직 전 보수월액 대비 하한액 차액 경감)',
    incomeDecileRelated: '무관',
    formula:
      '2026년 건강보험 근로자분 월 10,080원 (2025년 9,890원) + 장기요양 13.14%(약 1,320원) · 납입유예 시 복직 후 최대 12회 분할정산',
    agencyVsPayrollImpact:
      '유예 기간 급여공제 0원 또는 하한액 공제, 복직월 정산고지 발생 (면제가 아닌 경감·유예)',
    legalBasis: '국민건강보험법 시행령 제44조·제45조',
    companyApplicability: '적용 대상자 존재 (육아휴직자 자동 연동)',
  },
  {
    id: 'RED-NP-PARENTAL',
    category: '취득·휴직',
    insurance: '국민연금',
    name: '육아휴직·무급휴직 국민연금 납부예외',
    reductionRateLabel: '납부예외 기간 100% 미부과',
    eligibility: '육아휴직 또는 보수가 지급되지 않는 휴직 기간 중 공단에 납부예외 신고 승인된 근로자',
    incomeDecileRelated: '무관',
    formula: '납부예외 기간 국민연금 근로자·사업주 부담분 각 0원 (추후납부 선택 가능)',
    agencyVsPayrollImpact: '납부예외 미신고 시 공단에서 기존 기준소득월액대로 정상 고지되어 차액 발생',
    legalBasis: '국민연금법 제91조',
    companyApplicability: '적용 대상자 존재 (육아휴직자 승인 연동)',
  },
  {
    id: 'RED-HI-UNPAID-LEAVE',
    category: '취득·휴직',
    insurance: '건강보험·장기요양',
    name: '일반 무급·질병휴직 건강보험료 경감 (최대 50%)',
    reductionRateLabel: '최대 50% 경감 (장기요양 연동)',
    eligibility: '육아휴직 외 휴직(질병·개인 무급휴직 등)으로 휴직 전 대비 보수가 감소한 경우 (1개월 이상)',
    incomeDecileRelated: '무관',
    formula: '휴직 중 지급보수에 따라 50% 한도 경감 (무급 시 50% 경감), 복직 후 일괄/분할 정산',
    agencyVsPayrollImpact: '납입유예 신청 시 휴직기간 고지 중단 후 복직 시 정산분 합산 고지',
    legalBasis: '국민건강보험법 시행령 제44조',
    companyApplicability: '해당 휴직 발생 시 적용',
  },
  {
    id: 'RED-MID-MONTH-ACQ',
    category: '취득·휴직',
    insurance: '건강·장기·연금',
    name: '월 중 입사(매월 2일~말일 취득) 취득월 보험료 미부과',
    reductionRateLabel: '취득월 100% 미부과 (익월 부과)',
    eligibility: '매월 1일이 아닌 2일~말일 중도입사 직장가입자 (단, 국민연금은 본인 희망 신청 시 취득월 부과 가능)',
    incomeDecileRelated: '무관',
    formula: '취득월 건강·장기요양 0원 / 국민연금 원칙 0원 · 고용보험은 입사일 기준 실보수(일할급여) × 0.9% 부과',
    agencyVsPayrollImpact:
      '입사월 급여에서 건강·장기·연금을 선공제하면 공단 고지서(0원)와 차액 발생 → 환급 또는 익월 정산 필요',
    legalBasis: '국민건강보험법 제69조 · 국민연금법 제89조',
    companyApplicability: '적용 대상자 존재 (중도입사자 자동 검출)',
  },
  {
    id: 'RED-HI-OVERSEAS',
    category: '건강·장기요양',
    insurance: '건강보험·장기요양',
    name: '국외근무자(3개월 이상) 건강보험료 면제·경감',
    reductionRateLabel: '피부양자 없음 100% 면제 / 있음 50% 경감',
    eligibility: '업무상 3개월 이상 국외에 체류·근무하는 직장가입자 (출국일 익월부터 귀국일 당월까지)',
    incomeDecileRelated: '무관',
    formula: '국내 피부양자 無: 건강·장기요양 0원 / 국내 피부양자 有: 건강·장기요양 각 50% 감면',
    agencyVsPayrollImpact: '출입국 사실 반영 시 공단 고지가 50% 또는 100% 감액되어 급여공제와 차액 발생',
    legalBasis: '국민건강보험법 제74조',
    companyApplicability: '당사 전원 국내(서울·판교·안양) 근무로 현재 해당자 없음',
  },
  {
    id: 'RED-HI-ISLAND',
    category: '건강·장기요양',
    insurance: '건강보험·장기요양',
    name: '섬·벽지 지역 근무자 건강보험료 50% 경감',
    reductionRateLabel: '건강·장기요양 50% 경감',
    eligibility: '보건복지부 고시 섬·벽지 지역에 거주·근무하는 직장가입자',
    incomeDecileRelated: '무관',
    formula: '건강보험료 × 0.50 · 장기요양보험료 = 경감된 건보료 × 13.14%',
    agencyVsPayrollImpact: '도서·벽지 주소지/사업장 등록 시 공단 고지 50% 감면 반영',
    legalBasis: '국민건강보험법 제75조',
    companyApplicability: '당사 사업장(서울·판교·안양) 기준 해당자 없음',
  },
  {
    id: 'RED-NP-AGE60',
    category: '국민연금',
    insurance: '국민연금',
    name: '만 60세 이상 국민연금 의무가입 제외 (면제)',
    reductionRateLabel: '국민연금 100% 면제',
    eligibility: '만 60세 도달 월의 다음 달부터 직장가입자 의무가입 제외 (임의계속가입 별도)',
    incomeDecileRelated: '무관',
    formula: '만 60세 도달 익월부터 국민연금 근로자·사업주 부담분 각 0원',
    agencyVsPayrollImpact: '연령 도래 시 공단 상실 처리되어 고지 0원 → 급여 공제 중단 필수',
    legalBasis: '국민연금법 제6조·제8조',
    companyApplicability: '생년월일 기준 자동 판별 (당사 최고령 1972년생, 만 54세로 현재 해당자 없음)',
  },
  {
    id: 'RED-EI-AGE65',
    category: '고용보험',
    insurance: '고용보험 (실업급여)',
    name: '만 65세 이후 신규취득자 고용보험 실업급여 면제',
    reductionRateLabel: '근로자 실업급여(0.9%) 100% 면제',
    eligibility: '만 65세 이후 새로 고용된 근로자 (만 65세 이전부터 계속 피보험자격 유지자는 제외)',
    incomeDecileRelated: '무관',
    formula: '실업급여 근로자 0% · 사업주 0% (단, 사업주 고용안정·직능개발 요율은 계속 부과)',
    agencyVsPayrollImpact: '고용보험 근로자 공제 0원으로 신고·고지 (65세 전 입사자는 계속 공제)',
    legalBasis: '고용보험법 제10조 제2항',
    companyApplicability: '생년월일·입사일 기준 자동 판별 (당사 현재 해당자 없음)',
  },
  {
    id: 'RED-BASIC-LIVELIHOOD',
    category: '건강·장기요양',
    insurance: '건강보험·장기요양',
    name: '기초생활수급자(의료급여 수급권자) 건강보험 적용 제외',
    reductionRateLabel: '건강·장기요양 적용 제외 (100%)',
    eligibility: '국민기초생활 보장법에 따른 의료급여 수급권자 (중위소득 40% 이하 등 소득인정액 요건)',
    incomeDecileRelated: '관련 (소득 기준)',
    formula: '의료급여 자격 유지 기간 건강·장기요양보험료 미부과 (근로소득 초과 시 수급자격 상실)',
    agencyVsPayrollImpact: '일반 상용직 보수 수준(월 300만 원 이상)에서는 수급요건과 양립 불가 — 오설정 주의',
    legalBasis: '국민건강보험법 제5조 제1항',
    companyApplicability: '당사 상용직(최저 연봉 3,600만 원 이상) 기준 소득 요건 미충족으로 해당자 없음',
  },
  {
    id: 'RED-DURUNURI',
    category: '지원사업',
    insurance: '국민연금·고용보험',
    name: '두루누리 사회보험료 지원 (소규모 사업장 신규가입자)',
    reductionRateLabel: '연금·고용 각 80% 지원 (최대 36개월)',
    eligibility:
      '상시근로자 10인 미만 사업장 · 월평균보수 270만 원 미만 신규가입자 (직전 1년 취득이력 없음, 재산세 과표 6억 미만·종합소득 4,300만 미만)',
    incomeDecileRelated: '사업장·보수 기준',
    formula: '국민연금·고용보험 근로자/사업주 부담분의 각 80% 국고 지원 (익월 고지서 차감)',
    agencyVsPayrollImpact: '지원 승인 시 공단 고지액이 20% 수준으로 감액 고지되어 급여 공제 정산 필요',
    legalBasis: '고용보험법 제21조 · 국민연금법 제100조의3 (2025~2026 기준)',
    companyApplicability: '당사는 상시근로자 300인 이상(374명) 사업장으로 10인 미만 요건 미충족 (해당 없음)',
  },
] as const

export function ltcBasisLabel(
  basis: LongTermCareReductionBasis | undefined,
  disabledDependents: Dependent[] = [],
): string {
  if (basis === 'SELF_SEVERE_DISABILITY') {
    return '본인 등록 심한 장애인 (장애인복지법 제32조 · 장기요양 비수급자 · 소득분위 무관)'
  }
  if (basis === 'DEPENDENT_SEVERE_DISABILITY') {
    const depText = disabledDependents.length
      ? disabledDependents.map((d) => `${d.relation}·${d.name}`).join(', ')
      : '등록 피부양자'
    return `피부양자(${depText}) 등록 심한 장애인 (장기요양 비수급자 · 소득분위 무관)`
  }
  if (basis === 'SELF_RARE_DISEASE') {
    return '본인 보건복지부 고시 희귀난치성 질환자 (장기요양 비수급자 · 소득분위 무관)'
  }
  if (basis === 'DEPENDENT_RARE_DISEASE') {
    return '피부양자 보건복지부 고시 희귀난치성 질환자 (장기요양 비수급자 · 소득분위 무관)'
  }
  if (disabledDependents.length > 0) {
    const depText = disabledDependents.map((d) => `${d.relation}·${d.name}`).join(', ')
    return `피부양자(${depText}) 등록 심한 장애인 (장기요양 비수급자 · 소득분위 무관)`
  }
  return '등록 심한 장애인·희귀난치성 질환 비수급자 (노인장기요양보험법 시행령 제5조 · 소득분위 무관)'
}

function floor10(n: number): number {
  return Math.max(0, Math.floor(n / 10) * 10)
}

function ageAtPeriodEnd(birthDate: string | undefined, period: string): number | null {
  if (!birthDate || !/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) return null
  const y = Number(period.slice(0, 4))
  const m = Number(period.slice(5, 7))
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const by = Number(birthDate.slice(0, 4))
  const bm = Number(birthDate.slice(5, 7))
  const bd = Number(birthDate.slice(8, 10))
  let age = y - by
  if (m < bm || (m === bm && lastDay < bd)) age -= 1
  return age
}

function ageAtDate(birthDate: string | undefined, date: string | undefined): number | null {
  if (!birthDate || !date || !/^\d{4}-\d{2}-\d{2}$/.test(birthDate) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return null
  }
  const by = Number(birthDate.slice(0, 4))
  const bm = Number(birthDate.slice(5, 7))
  const bd = Number(birthDate.slice(8, 10))
  const y = Number(date.slice(0, 4))
  const m = Number(date.slice(5, 7))
  const d = Number(date.slice(8, 10))
  let age = y - by
  if (m < bm || (m === bm && d < bd)) age -= 1
  return age
}

export function evaluateEmployeeInsuranceIssues(input: {
  employee?: EmployeeView
  employmentId: string
  employeeNumber: string
  employeeName: string
  period: string
  profile?: SocialInsuranceProfile | null
  dependents?: Dependent[]
  leaves?: LeaveCase[]
  entry?: PayrollEntry | null
  result?: PayrollResult | null
}): EmployeeInsuranceIssueSummary {
  const { employee, employmentId, employeeNumber, employeeName, period, profile, entry, result } = input
  const periodStart = `${period}-01`
  const daysInMonth = new Date(Date.UTC(Number(period.slice(0, 4)), Number(period.slice(5, 7)), 0)).getUTCDate()
  const periodEnd = `${period}-${String(daysInMonth).padStart(2, '0')}`
  const deps = (input.dependents ?? []).filter(
    (d) =>
      d.employmentId === employmentId &&
      d.effectiveStartDate <= periodEnd &&
      (!d.effectiveEndDate || d.effectiveEndDate >= periodStart),
  )
  const disabledDeps = deps.filter((d) => d.disabilityStatus)
  const activeLeaves = (input.leaves ?? []).filter(
    (l) =>
      l.employmentId === employmentId &&
      l.startDate <= periodEnd &&
      (!l.endDate || l.endDate >= periodStart),
  )

  const actualNp = Math.round(result?.nationalPension ?? 0)
  const actualHi = Math.round(result?.healthInsurance ?? 0)
  const actualLtc = Math.round(result?.longTermCareInsurance ?? 0)
  const actualEi = Math.round(result?.employmentInsurance ?? 0)

  let expectedNp = actualNp
  let expectedHi = actualHi
  let expectedLtc = actualLtc
  let expectedEi = actualEi

  const issues: EmployeeInsuranceIssueItem[] = []

  const hireDate = employee?.hireDate ?? entry?.hireDateSnapshot ?? ''
  const isMidMonthHire =
    hireDate.startsWith(period) && Number(hireDate.slice(8, 10)) > 1
  const safePeriod = period >= '2025-01' && period <= '2026-12' ? period : '2026-12'
  const rules = insuranceRules(safePeriod)
  const hiMinEmployee = safePeriod < '2026-01' ? 9_890 : 10_080

  // 1. Mid-month acquisition (2일~말일 입사) — 취득월 건강·장기요양 미부과, 연금 원칙 미부과
  if (isMidMonthHire) {
    const hiSnap = entry?.insuranceQualificationSnapshot?.qualifications?.healthInsurance
    const npSnap = entry?.insuranceQualificationSnapshot?.qualifications?.nationalPension
    const npOptedIn = npSnap?.acquisitionMonthPayment === 'CHARGE'
    const hiOver = actualHi > 0 || actualLtc > 0
    const npOver = actualNp > 0 && !npOptedIn
    if (hiOver) {
      expectedHi = 0
      expectedLtc = 0
    }
    if (npOver) {
      expectedNp = 0
    }
    const overTotal = (hiOver ? actualHi + actualLtc : 0) + (npOver ? actualNp : 0)
    issues.push({
      code: 'MID_MONTH_ACQUISITION_EXEMPT',
      category: '취득·휴직',
      severity: overTotal > 0 ? 'WARNING' : 'INFO',
      title: `월 중 입사(${hireDate}) 취득월 보험료 미부과 원칙`,
      shortBadge: overTotal > 0 ? '취득월 선공제 검토' : '취득월 미부과 적용',
      reductionRateLabel: '취득월 100% 미부과 (익월 부과)',
      incomeDecileNote: '소득분위 무관 · 입사일 기준 법정 부과원칙',
      legalBasis: '국민건강보험법 제69조 · 국민연금법 제89조',
      detail:
        overTotal > 0
          ? `${hireDate} 중도입사(매월 1일 외 취득)로 건강·장기요양은 취득월 미부과(익월 부과) 원칙이며 국민연금도 본인 희망 신청 시에만 부과됩니다. 급여에서 공제된 ${[
              actualNp > 0 && !npOptedIn ? `연금 ${actualNp.toLocaleString()}원` : '',
              actualHi > 0 ? `건강 ${actualHi.toLocaleString()}원` : '',
              actualLtc > 0 ? `장기요양 ${actualLtc.toLocaleString()}원` : '',
            ]
              .filter(Boolean)
              .join(' · ')}에 대해 공단 고지내역과 대조·환급 여부를 확인하세요.`
          : `${hireDate} 중도입사자 취득월 미부과 설정(${hiSnap?.acquisitionMonthPayment ?? 'NEXT_MONTH'})이 정상 반영되어 건강·장기요양·연금이 익월부터 부과됩니다.`,
      expectedNoticeDiff: -overTotal,
      affectedInsurance: '4대보험 공통',
    })
  }

  // 2. Parental leave (육아휴직 — full-month unpaid leave vs partial childcare reduction)
  const fullParental = activeLeaves.find(
    (l) => l.kind === 'PARENTAL' && l.companyPayRate === 0,
  )
  const childcareReduction = activeLeaves.find(
    (l) => l.kind === 'PARENTAL' && l.companyPayRate > 0 && l.companyPayRate < 1,
  )
  const maternityLeave = activeLeaves.find((l) => l.kind === 'MATERNITY')

  if (fullParental) {
    const hiDeferred = Boolean(fullParental.healthDeferred)
    const targetHi = hiDeferred ? 0 : hiMinEmployee
    const targetLtc = hiDeferred ? 0 : floor10(targetHi * rules.longTermCareHealthRatio)
    const hiDiff = targetHi - expectedHi + (targetLtc - expectedLtc)
    expectedHi = targetHi
    expectedLtc = targetLtc
    issues.push({
      code: 'PARENTAL_LEAVE_HEALTH_REDUCTION',
      category: '취득·휴직',
      severity: Math.abs(hiDiff) > 0 ? 'WARNING' : 'NOTICE',
      title: hiDeferred
        ? '육아휴직 건강보험 하한액 경감 + 납입고지 유예'
        : '육아휴직 건강보험 하한액 경감',
      shortBadge: hiDeferred ? '육아휴직 건보 경감·유예' : '육아휴직 건보 하한경감',
      reductionRateLabel: `근로자 하한 월 ${hiMinEmployee.toLocaleString()}원 수준 경감`,
      incomeDecileNote: '소득분위 무관 · 육아휴직 법정 하한 경감',
      legalBasis: '국민건강보험법 시행령 제44조·제45조',
      detail: `육아휴직(${fullParental.startDate}~${fullParental.endDate ?? '진행중'}) 기간 보수월액보험료를 직장가입자 하한액(근로자 월 ${hiMinEmployee.toLocaleString()}원, 장기요양 약 ${floor10(hiMinEmployee * rules.longTermCareHealthRatio).toLocaleString()}원) 수준으로 경감합니다.${hiDeferred ? ' 현재 납입고지 유예 적용 중이며 복직 후 최대 12회 분할 정산 고지됩니다.' : ''}`,
      expectedNoticeDiff: hiDiff,
      affectedInsurance: '건강보험',
    })

    if (fullParental.pensionExceptionApproved) {
      const npDiff = 0 - expectedNp
      expectedNp = 0
      issues.push({
        code: 'PARENTAL_LEAVE_PENSION_EXEMPT',
        category: '취득·휴직',
        severity: Math.abs(npDiff) > 0 ? 'WARNING' : 'NOTICE',
        title: '육아휴직 국민연금 납부예외 승인',
        shortBadge: '육아휴직 연금 납부예외',
        reductionRateLabel: '국민연금 100% 납부예외',
        incomeDecileNote: '소득분위 무관 · 육아휴직 납부예외',
        legalBasis: '국민연금법 제91조',
        detail: `육아휴직 기간 국민연금 납부예외 승인으로 공단 고지 0원 (추후납부 선택 가능).`,
        expectedNoticeDiff: npDiff,
        affectedInsurance: '국민연금',
      })
    }
  }

  if (childcareReduction) {
    issues.push({
      code: 'MATERNITY_OR_SHORT_WORK',
      category: '취득·휴직',
      severity: 'INFO',
      title: `육아기 근로시간 단축 (회사 지급비율 ${Math.round(childcareReduction.companyPayRate * 100)}%)`,
      shortBadge: `육아기 단축(${Math.round(childcareReduction.companyPayRate * 100)}%)`,
      reductionRateLabel: '보수월액 변동·고용지원금 별도',
      incomeDecileNote: '소득분위 무관 · 단축근무 보수 차감',
      legalBasis: '남녀고용평등법 제19조의2 · 건강보험 보수월액 변경신고',
      detail: `육아기 근로시간 단축(${childcareReduction.startDate}~${childcareReduction.endDate ?? '진행중'})으로 기본급이 ${Math.round(childcareReduction.companyPayRate * 100)}% 지급됩니다. 공단 보수월액 변경 미신고 시 연간 보수총액 정산(환급) 대상이 됩니다.`,
      expectedNoticeDiff: 0,
      affectedInsurance: '4대보험 공통',
    })
  } else if (maternityLeave) {
    issues.push({
      code: 'MATERNITY_OR_SHORT_WORK',
      category: '취득·휴직',
      severity: 'INFO',
      title: `출산전후휴가 (${maternityLeave.companyPayRate === 0 ? '고용보험 급여구간' : '회사 통상임금 지급구간'})`,
      shortBadge: '출산전후휴가',
      reductionRateLabel: maternityLeave.companyPayRate === 0 ? '무급구간 보수총액 대조' : '유급구간 정상 부과',
      incomeDecileNote: '소득분위 무관 · 출산전후휴가',
      legalBasis: '근로기준법 제74조 · 고용보험법 제75조',
      detail: `출산전후휴가(${maternityLeave.startDate}~${maternityLeave.endDate ?? '진행중'}) · 고용보험 출산전후휴가 급여는 회사 과세보수총액에 합산하지 않습니다.`,
      expectedNoticeDiff: 0,
      affectedInsurance: '4대보험 공통',
    })
  }

  // 3. Long-term care 30% reduction (노인장기요양보험법 시행령 제5조 — 소득분위 무관!)
  const hasLtcReduction = Boolean(profile?.longTermCareReduction)
  const basisLabel = hasLtcReduction
    ? ltcBasisLabel(profile?.longTermCareReductionBasis, disabledDeps)
    : ''

  if (hasLtcReduction) {
    const reducedLtc = floor10(expectedLtc * 0.7)
    const ltcDiff = reducedLtc - expectedLtc
    expectedLtc = reducedLtc
    const basisShort =
      profile?.longTermCareReductionBasis === 'DEPENDENT_SEVERE_DISABILITY' ||
      (!profile?.longTermCareReductionBasis && disabledDeps.length > 0)
        ? '장기요양 30% 감면(피부양자 심한장애)'
        : profile?.longTermCareReductionBasis === 'SELF_RARE_DISEASE'
          ? '장기요양 30% 감면(본인 희귀난치성)'
          : profile?.longTermCareReductionBasis === 'DEPENDENT_RARE_DISEASE'
            ? '장기요양 30% 감면(피부양자 희귀난치성)'
            : '장기요양 30% 감면(본인 심한장애)'

    issues.push({
      code: 'LTC_REDUCTION_30',
      category: '건강·장기요양',
      severity: ltcDiff !== 0 ? 'NOTICE' : 'INFO',
      title: '장기요양보험료 30% 경감 대상 (소득분위 무관)',
      shortBadge: basisShort,
      reductionRateLabel: '장기요양보험료 30% 경감 (건강보험 미감면)',
      incomeDecileNote: '소득분위 무관 (장애인·희귀난치성 비수급자 자격 경감 / 요양 본인부담금 소득분위 감경과 별개)',
      legalBasis: '노인장기요양보험법 시행령 제5조',
      detail:
        (profile?.longTermCareReductionNote || basisLabel) +
        (actualLtc > 0
          ? ` · 급여 기본산출 장기요양 ${actualLtc.toLocaleString()}원 → 공단 30% 경감 고지 예상 ${reducedLtc.toLocaleString()}원 (월 차액 ${ltcDiff.toLocaleString()}원).`
          : ' · 장기요양보험료 부과월 발생 시 30% 경감 적용.'),
      expectedNoticeDiff: ltcDiff,
      affectedInsurance: '장기요양',
    })
  }

  // 4. Age 60+ National Pension exclusion
  const ageNow = ageAtPeriodEnd(employee?.birthDate, period)
  if (ageNow !== null && ageNow >= 60) {
    const npDiff = 0 - expectedNp
    expectedNp = 0
    issues.push({
      code: 'AGE_60_PENSION_EXEMPT',
      category: '국민연금',
      severity: npDiff !== 0 ? 'WARNING' : 'INFO',
      title: `만 ${ageNow}세 · 국민연금 의무가입 제외`,
      shortBadge: '만 60세 연금 제외',
      reductionRateLabel: '국민연금 100% 면제',
      incomeDecileNote: '소득분위 무관 · 연령 기준',
      legalBasis: '국민연금법 제6조',
      detail: `만 60세 이상 근로자는 국민연금 당연가입 대상에서 제외됩니다.${npDiff !== 0 ? ` 급여 공제 ${actualNp.toLocaleString()}원 환급·정정 필요.` : ''}`,
      expectedNoticeDiff: npDiff,
      affectedInsurance: '국민연금',
    })
  }

  // 5. Age 65+ newly hired Employment Insurance unemployment benefit exemption
  const ageAtHire = ageAtDate(employee?.birthDate, hireDate)
  if (ageAtHire !== null && ageAtHire >= 65) {
    const eiDiff = 0 - expectedEi
    expectedEi = 0
    issues.push({
      code: 'AGE_65_NEW_HIRE_EI_EXEMPT',
      category: '고용보험',
      severity: eiDiff !== 0 ? 'WARNING' : 'INFO',
      title: `만 65세 이후 신규입사(입사 당시 만 ${ageAtHire}세) · 실업급여 면제`,
      shortBadge: '65세 신규 실업급여 면제',
      reductionRateLabel: '근로자 실업급여(0.9%) 면제',
      incomeDecileNote: '소득분위 무관 · 신규취득 연령 기준',
      legalBasis: '고용보험법 제10조 제2항',
      detail: `만 65세 이후 신규고용 근로자는 고용보험 실업급여(근로자 0.9%) 면제 대상입니다.`,
      expectedNoticeDiff: eiDiff,
      affectedInsurance: '고용보험',
    })
  }

  // 6. Basic livelihood medical aid contradiction check
  if (profile?.basicLivelihoodReduction) {
    const monthlySalary = Math.round((employee?.annualSalary ?? entry?.annualSalarySnapshot ?? 0) / 12)
    const contradictsSalary = monthlySalary >= 2_500_000
    issues.push({
      code: 'BASIC_LIVELIHOOD_REVIEW',
      category: '건강·장기요양',
      severity: 'WARNING',
      title: contradictsSalary
        ? '기초생활수급 감면 설정 모순 검토 필요'
        : '기초생활수급(의료급여) 건강보험 적용제외 확인',
      shortBadge: contradictsSalary ? '기초수급 설정 검토' : '기초수급 적용제외',
      reductionRateLabel: '의료급여 수급 시 건강·장기요양 제외',
      incomeDecileNote: '소득인정액 기준 (기준 중위소득 40% 이하 의료급여 수급권자)',
      legalBasis: '국민건강보험법 제5조 제1항',
      detail: contradictsSalary
        ? `현재 월 기준급여가 ${monthlySalary.toLocaleString()}원으로 의료급여 수급 소득기준과 모순될 가능성이 높습니다. 공단 자격내역 확인 후 체크 해제 여부를 검토하세요.`
        : '기초생활 의료급여 수급권자 여부 및 건강보험 적용제외 기간을 공단 통지서로 확인하세요.',
      expectedNoticeDiff: 0,
      affectedInsurance: '건강보험',
    })
  }

  const payrollTotal = actualNp + actualHi + actualLtc + actualEi
  const expectedTotal = expectedNp + expectedHi + expectedLtc + expectedEi
  const noticeDiffTotal = expectedTotal - payrollTotal

  const primarySummary =
    issues.length === 0
      ? '특이 감면·고지 이슈 없음'
      : issues.map((x) => x.shortBadge).join(' · ')

  return {
    employmentId,
    employeeNumber,
    employeeName,
    period,
    issues,
    hasLtcReduction,
    ltcReductionBasisLabel: basisLabel,
    payrollDeductions: {
      nationalPension: actualNp,
      healthInsurance: actualHi,
      longTermCare: actualLtc,
      employmentInsurance: actualEi,
      total: payrollTotal,
    },
    expectedAgencyNotice: {
      nationalPension: expectedNp,
      healthInsurance: expectedHi,
      longTermCare: expectedLtc,
      employmentInsurance: expectedEi,
      total: expectedTotal,
    },
    noticeDiffTotal,
    primarySummary,
  }
}
