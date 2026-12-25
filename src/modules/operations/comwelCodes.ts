export interface ComwelCodeEntry {
  code: string
  name: string
  description?: string
}

export interface CustomComwelCode extends ComwelCodeEntry {
  id: string
  category: 'NATIONALITY' | 'STAY' | 'IMPOSITION'
}

export const comwelCodeLinks = {
  occupation: 'https://www.4insure.or.kr/pbiz/cmmn/selectComCdList.do?comCdClsfId=D108',
  imposition: 'https://www.4insure.or.kr/pbiz/cmmn/selectComCdList.do?comCdClsfId=C201',
  nationality: 'https://www.4insure.or.kr/pbiz/cmmn/selectComCdList.do?comCdClsfId=A151',
  totalService: 'https://total.comwel.or.kr/',
} as const

export const comwelInsuranceCodes: { code: 1 | 3 | 5; name: string; description: string }[] = [
  { code: 5, name: '산재·고용보험', description: '산재보험 및 고용보험 동시 신고 (일반 일용근로자 기본)' },
  { code: 3, name: '고용보험', description: '고용보험만 신고' },
  { code: 1, name: '산재보험', description: '산재보험만 신고 (고용보험 적용 제외·65세 이후 신규고용 등)' },
]

export const comwelDepartureCodes: { code: 1 | 2 | 3; name: string; description: string }[] = [
  {
    code: 1,
    name: '회사의 사정에 의한 이직',
    description: '폐업, 공사중단, 공사종료, 계약기간 만료 등 (일용직 기본)',
  },
  {
    code: 2,
    name: '부득이한 개인 사정에 의한 이직',
    description: '질병·부상, 출산 등',
  },
  {
    code: 3,
    name: '기타 개인사정에 의한 이직',
    description: '전직, 자영업을 위한 이직 등 (자발적 이직)',
  },
]

// 근로복지공단 / 4대사회보험 정보연계센터(A151) 3자리 국적코드
export const comwelNationalityCodes: ComwelCodeEntry[] = [
  { code: '100', name: '대한민국', description: '내국인 기본 (KOR)' },
  { code: '105', name: '방글라데시', description: '아시아 (BGD)' },
  { code: '108', name: '미얀마', description: '아시아 (MMR)' },
  { code: '110', name: '캄보디아', description: '아시아 (KHM)' },
  { code: '111', name: '스리랑카', description: '아시아 (LKA)' },
  { code: '112', name: '중국', description: '아시아 · 한국계 중국인 포함 (CHN)' },
  { code: '113', name: '대만', description: '아시아 (TWN)' },
  { code: '124', name: '인도', description: '아시아 (IND)' },
  { code: '125', name: '인도네시아', description: '아시아 (IDN)' },
  { code: '130', name: '일본', description: '아시아 (JPN)' },
  { code: '133', name: '카자흐스탄', description: '중앙아시아 (KAZ)' },
  { code: '136', name: '키르기스스탄', description: '중앙아시아 (KGZ)' },
  { code: '141', name: '말레이시아', description: '아시아 (MYS)' },
  { code: '145', name: '몽골', description: '아시아 (MNG)' },
  { code: '148', name: '네팔', description: '아시아 (NPL)' },
  { code: '153', name: '파키스탄', description: '아시아 (PAK)' },
  { code: '155', name: '필리핀', description: '아시아 (PHL)' },
  { code: '163', name: '싱가포르', description: '아시아 (SGP)' },
  { code: '170', name: '태국', description: '아시아 (THA)' },
  { code: '172', name: '동티모르', description: '아시아 (TLS)' },
  { code: '181', name: '우즈베키스탄', description: '중앙아시아 (UZB)' },
  { code: '185', name: '베트남', description: '아시아 (VNM)' },
  { code: '213', name: '캐나다', description: '북아메리카 (CAN)' },
  { code: '275', name: '미국', description: '북아메리카 (USA)' },
  { code: '316', name: '영국', description: '유럽 (GBR)' },
  { code: '321', name: '프랑스', description: '유럽 (FRA)' },
  { code: '324', name: '독일', description: '유럽 (DEU)' },
  { code: '366', name: '러시아', description: '유럽·유라시아 (RUS)' },
  { code: '404', name: '호주', description: '오세아니아 (AUS)' },
  { code: '425', name: '뉴질랜드', description: '오세아니아 (NZL)' },
]

// 근로복지공단 근로내용확인신고서 엑셀 서식 '체류자격' 시트 기준 (신고 시 '-' 제외 입력)
export const comwelStayQualificationCodes: ComwelCodeEntry[] = [
  { code: 'C4', name: '단기취업 (C-4)', description: '단기취업' },
  { code: 'D2', name: '유학 (D-2)', description: '유학 · 시간제취업 허가 확인' },
  { code: 'D2S', name: '시간취업 (D-2-S)', description: '유학생 시간제 아르바이트' },
  { code: 'D7', name: '상사주재 (D-7)', description: '외국기업·해외진출기업 국내 주재' },
  { code: 'D8', name: '기업투자 (D-8)', description: '법인·벤처·기술창업 투자' },
  { code: 'D9', name: '무역경영 (D-9)', description: '무역고유거래·수출설비' },
  { code: 'E71', name: '특정활동 (E-7-1)', description: '전문·특정활동 취업' },
  { code: 'E91', name: '비전문취업 제조업 (E-9-1)', description: '고용허가제 제조업' },
  { code: 'E92', name: '비전문취업 건설업 (E-9-2)', description: '고용허가제 건설업' },
  { code: 'E93', name: '비전문취업 농업 (E-9-3)', description: '고용허가제 농축산업' },
  { code: 'E94', name: '비전문취업 어업 (E-9-4)', description: '고용허가제 어업' },
  { code: 'E95', name: '비전문취업 서비스업 (E-9-5)', description: '냉장·냉동창고 및 지정 서비스업' },
  { code: 'F2', name: '거주 (F-2)', description: '거주 자격 (임의가입·상호주의 확인)' },
  { code: 'F21', name: '국민배우자 거주 (F-2-1)', description: '국민의 배우자' },
  { code: 'F27', name: '점수우수인력 (F-2-7)', description: '점수제 우수전문인력' },
  { code: 'F41', name: '기여동포 (F-4-1)', description: '재외동포' },
  { code: 'F42', name: '일반동포 (F-4-2)', description: '일반 재외동포' },
  { code: 'F411', name: '재외동포 본인 (F-4-11)', description: '재외동포 본인' },
  { code: 'F414', name: '대학졸업 재외동포 (F-4-14)', description: '재외동포 대학졸업자' },
  { code: 'F5', name: '영주 (F-5)', description: '영주권자 (고용보험 당연적용 대상)' },
  { code: 'F51', name: '장기체류 영주 (F-5-1)', description: '5년 이상 장기체류 영주' },
  { code: 'F61', name: '결혼이민 국민배우자 (F-6-1)', description: '결혼이민 (고용보험 당연적용 대상)' },
  { code: 'F62', name: '결혼이민 자녀양육 (F-6-2)', description: '자녀양육 결혼이민' },
  { code: 'H1', name: '관광취업 (H-1)', description: '워킹홀리데이 관광취업' },
  { code: 'H21', name: '연고 방문취업 (H-2-1)', description: '방문취업(연고자) · 일용근로 다빈도' },
  { code: 'H25', name: '추첨 방문취업 (H-2-5)', description: '방문취업(추첨·한국어시험) · 일용근로 다빈도' },
  { code: 'H27', name: '만기 방문취업 (H-2-7)', description: '만기출국 후 재입국 방문취업' },
]

// 보험료부과구분 부호·사유 (해당자만 기재, 일반 근로자는 공란)
export const comwelImpositionCodes: ComwelCodeEntry[] = [
  { code: '51', name: '부호 51 · 사유 09', description: '산재보험만 부과 (외국인 고용보험 적용 제외 등 · 공단 작성예시)' },
  { code: '56', name: '부호 56 · 사유 01', description: '고용보험 특례 부과구분 (공단 작성예시)' },
  { code: '57', name: '부호 57 · 사유 14', description: '산재·고용 부과구분 예외 사유 해당자 (공단 작성예시)' },
]

export function normalizeStayCode(raw: string | undefined | null): string {
  return String(raw ?? '')
    .trim()
    .toUpperCase()
    .replaceAll('-', '')
    .replace(/\s+/g, '')
}

export function resolveComwelNationalityCode(
  nationalityOrCode: string | undefined | null,
  customCodes: CustomComwelCode[] = [],
  fallback = '100',
): string {
  const value = String(nationalityOrCode ?? '').trim()
  if (!value) return fallback
  if (/^\d{3}$/.test(value)) return value
  const all = [
    ...customCodes.filter((c) => c.category === 'NATIONALITY'),
    ...comwelNationalityCodes,
  ]
  const matched = all.find(
    (c) =>
      c.name === value ||
      c.name.includes(value) ||
      value.includes(c.name) ||
      (c.description && c.description.toUpperCase().includes(value.toUpperCase())),
  )
  return matched?.code ?? fallback
}

export function comwelNationalityName(code: string | undefined | null, customCodes: CustomComwelCode[] = []): string {
  const c = String(code ?? '').trim()
  if (!c) return '미지정'
  const found =
    customCodes.find((x) => x.category === 'NATIONALITY' && x.code === c) ??
    comwelNationalityCodes.find((x) => x.code === c)
  return found ? found.name : '코드 확인 필요'
}
