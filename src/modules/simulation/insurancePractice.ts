import { INSURANCE_REDUCTION_RATE_RULES } from '../payroll/insuranceReductions'

// Approved amounts on fictional notices. These aren't eligibility or premium calculations.
export type PracticeNotice = {
  code: string
  insurance: string
  category: string
  basis: string
  before: number
  adjustment: number
  billed: number
  deducted: number
  cause: string
}

const templates = [
  [
    'RED-HI-PARENTAL',
    '건강',
    '경감·유예',
    '육아휴직 고지 유예 종료 · 복직 정산서 경감 확정',
    72000,
    -62000,
    72000,
    '육아휴직 경감 누락',
  ],
  [
    'RED-NP-PARENTAL',
    '국민연금',
    '납부예외',
    '육아휴직 납부예외 승인 · 해당 월 부과 없음',
    90000,
    -90000,
    90000,
    '납부예외 중 공제',
  ],
  [
    'RED-HI-UNPAID-LEAVE',
    '건강',
    '경감',
    '무급 질병휴직 종료 · 복직 정산서 50% 경감',
    64000,
    -32000,
    64000,
    '휴직 경감 누락',
  ],
  [
    'RED-MID-MONTH-ACQ',
    '국민연금',
    '취득월 미부과',
    '15일 자격 취득 · 취득월 납부 미희망 · 미부과 통지',
    99000,
    -99000,
    99000,
    '취득월 잘못 공제',
  ],
  [
    'RED-HI-OVERSEAS',
    '건강',
    '면제',
    '국외 파견 6개월 · 국내 피부양자 없음 · 면제 승인',
    81000,
    -81000,
    81000,
    '파견 면제 누락',
  ],
  [
    'RED-HI-ISLAND',
    '건강',
    '경감',
    '지정 섬·벽지 사업장 근무 · 50% 경감 승인',
    76000,
    -38000,
    76000,
    '벽지 경감 누락',
  ],
  [
    'RED-NP-AGE60',
    '국민연금',
    '가입 제외',
    '만 61세 · 임의계속가입 없음 · 자격상실 확인',
    108000,
    -108000,
    108000,
    '연금 자격상실 후 공제',
  ],
  [
    'RED-EI-AGE65',
    '고용 · 실업급여',
    '적용 제외',
    '만 67세 신규 취득 · 계속고용 아님 · 근로자분 제외 통지',
    19800,
    -19800,
    19800,
    '실업급여 제외 미반영',
  ],
  [
    'RED-BASIC-LIVELIHOOD',
    '건강',
    '적용 제외',
    '의료급여 자격 취득 · 건강보험 자격상실 확인',
    62000,
    -62000,
    62000,
    '의료급여 적용 제외 누락',
  ],
  [
    'RED-DURUNURI',
    '국민연금',
    '보험료 지원',
    '별도 6인 사업장 · 신규 가입 · 전월 완납 후 80% 지원 반영 통지',
    90000,
    -72000,
    90000,
    '두루누리 지원 누락',
  ],
  [
    'BILL-DOUBLE',
    '고용 · 실업급여',
    '일반 공제',
    '공제 지시 1건 · 동일 월 1회 공제 대상',
    21600,
    0,
    43200,
    '보험료 중복 공제',
  ],
  [
    'BILL-REFUND',
    '건강',
    '정산 환급',
    '정산 통지 · 당월 공제에서 환급액 24,000원 차감',
    84000,
    -24000,
    84000,
    '정산 환급 누락',
  ],
  [
    'BILL-CHANGE',
    '국민연금',
    '고지 변경',
    '기준소득 변경 통지 · 당월부터 9,000원 증액',
    99000,
    9000,
    99000,
    '변경 고지 미반영',
  ],
] as const

export const categoryFor = (code: string) => (code.startsWith('RED-') ? '감면·면제·지원' : '일반 공제·정산')
export const noticeRules = templates.map(
  ([code, , , , , , , cause]) =>
    [cause, '감면·고지', code === 'BILL-REFUND' ? '정산 환급 반영 검토' : '보험료 공제 정정 검토'] as const,
)
export const reference = INSURANCE_REDUCTION_RATE_RULES.map((rule) => [rule.id, rule.name, rule.insurance])
export function practiceNotices(day: number) {
  const count = templates.length * 2
  return Array.from({ length: count }, (_, i) => {
    const n = (i * 7 + day * 5) % count
    const [code, insurance, category, basis, before, adjustment, wrong, cause] =
      templates[n % templates.length]
    const billed = before + adjustment
    const notice: PracticeNotice = {
      code,
      insurance,
      category,
      basis,
      before,
      adjustment,
      billed,
      deducted: n < templates.length ? wrong : billed,
      cause,
    }
    const month = 2 + ((i * 3 + day * 7) % 10)
    const period = '2025-' + String(month).padStart(2, '0')
    const hire =
      code === 'RED-MID-MONTH-ACQ' ? period + '-15' : code === 'RED-EI-AGE65' ? period + '-01' : '2024-11-01'
    const pay =
      code === 'RED-NP-PARENTAL' || code === 'RED-HI-OVERSEAS'
        ? 0
        : code === 'RED-MID-MONTH-ACQ'
          ? 1100000
          : code === 'RED-DURUNURI'
            ? 2000000
            : 2400000
    return { id: 'SIM-' + (day + 1) + String(i + 1).padStart(3, '0'), month, notice, hire, pay }
  })
}
