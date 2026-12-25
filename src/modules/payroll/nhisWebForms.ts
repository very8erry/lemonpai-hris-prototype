import type {
  EmployeeView,
  LeaveCase,
  LeaveKind,
  PayrollEntry,
  PayrollResult,
  PayrollRun,
} from '../../domain/types'
import type { CompanyInfo } from './companyInfo'

export type NhisFormId =
  | 'DEPENDENT'
  | 'ACQUISITION_WITH_DEP'
  | 'WORKPLACE_CHANGE'
  | 'INFO_CHANGE'
  | 'REMUNERATION_NOTICE'
  | 'SALARY_CHANGE'
  | 'WORKPLACE_APPLY'
  | 'WORKPLACE_MODIFY'
  | 'WORKPLACE_WITHDRAW'
  | 'UNPAID_CEO'

export interface NhisFormCatalogItem {
  menuNo: string
  id: NhisFormId | 'LINK_ACQUISITION' | 'LINK_LOSS'
  title: string
  shortTitle: string
  formCode: string
  revisionBadge: string
  post2024Note: string
  processingPeriod: string
  nhisUrl: string
  shared4Insure: boolean
  category: '가입자·자격' | '보수·정산' | '사업장·대표자'
}

export const nhisFormCatalog: NhisFormCatalogItem[] = [
  {
    menuNo: '1',
    id: 'DEPENDENT',
    title: '피부양자 자격(취득·상실)신고서',
    shortTitle: '피부양자 자격신고',
    formCode: '국민건강보험법 시행규칙 [별지 제1호서식]',
    revisionBadge: '2025 개정 반영 · 처리기간 최대 7일',
    post2024Note: '2024.8.1 이후 시행규칙 개정으로 요건 심사 처리기간 최대 7일 안내 및 [별표 1·1의2] 소득(연 2,000만 원)·재산 기준 연동이 반영되었습니다.',
    processingPeriod: '3일 (요건 심사 시 최대 7일)',
    nhisUrl: 'https://www.nhis.or.kr/static/html/wbdb/f/wbdbf0301.html',
    shared4Insure: false,
    category: '가입자·자격',
  },
  {
    menuNo: '2-1',
    id: 'LINK_ACQUISITION',
    title: '직장가입자 자격취득신고서 (4대보험 통합)',
    shortTitle: '자격취득신고 (EDI 연동)',
    formCode: '국민건강보험법 시행규칙 [별지 제6호서식]',
    revisionBadge: '자격취득 탭 통합 업그레이드',
    post2024Note: '기존 4대보험 신고 > 자격취득 탭과 통합되어 EDI 엑셀·기신고자 조회·별지 제6호 공식 서식 인쇄를 한 번에 제공합니다.',
    processingPeriod: '3일 (고용·산재 5일)',
    nhisUrl: 'https://www.nhis.or.kr/static/html/wbdb/f/wbdbf0101.html',
    shared4Insure: true,
    category: '가입자·자격',
  },
  {
    menuNo: '2-2',
    id: 'ACQUISITION_WITH_DEP',
    title: '직장가입자 자격취득신고서 (피부양자 있는 경우)',
    shortTitle: '자격취득 (피부양자 동시)',
    formCode: '국민건강보험법 시행규칙 [별지 제6호 부속]',
    revisionBadge: '2025 피부양자 요건·외국인 체류기간 반영',
    post2024Note: '신규 입사자 자격취득 시 피부양자를 동시에 등재하기 위한 부속 서식입니다.',
    processingPeriod: '3일 (요건 심사 시 최대 7일)',
    nhisUrl: 'https://www.nhis.or.kr/static/html/wbdb/f/wbdbf0102.html',
    shared4Insure: false,
    category: '가입자·자격',
  },
  {
    menuNo: '3',
    id: 'LINK_LOSS',
    title: '직장가입자 자격상실신고서 (4대보험 통합)',
    shortTitle: '자격상실신고 (EDI 연동)',
    formCode: '국민건강보험법 시행규칙 [별지 제8호서식]',
    revisionBadge: '자격상실 탭 통합 · 보수총액 자동집계',
    post2024Note: '기존 4대보험 신고 > 자격상실 탭과 통합되어 퇴사자의 당해/전년도 보수총액·근무개월수를 급여대장에서 자동 산출하고 별지 제8호 인쇄를 지원합니다.',
    processingPeriod: '3일 (고용·산재 7일)',
    nhisUrl: 'https://www.nhis.or.kr/static/html/wbdb/f/wbdbf0201.html',
    shared4Insure: true,
    category: '가입자·자격',
  },
  {
    menuNo: '4',
    id: 'WORKPLACE_CHANGE',
    title: '직장가입자(근무처·근무내역) 변동신고서',
    shortTitle: '근무처·휴직 변동신고',
    formCode: '국민건강보험법 시행규칙 [별지 제21호 연계]',
    revisionBadge: '2025~2026 휴직 정산 12회 분할납부 반영',
    post2024Note: '휴직·복직·감면·전근 신고에 사용하며, 2025~2026 개정으로 휴직 납입고지 유예 해지 시 정산보험료 분할납부가 최대 10회에서 12회로 확대되었습니다.',
    processingPeriod: '3일',
    nhisUrl: 'https://www.nhis.or.kr/static/html/wbdb/f/wbdbf0401.html',
    shared4Insure: false,
    category: '가입자·자격',
  },
  {
    menuNo: '5',
    id: 'INFO_CHANGE',
    title: '직장가입자 내용변경신고서 (4대보험 공통)',
    shortTitle: '가입자 내용변경신고',
    formCode: '국민건강보험법 시행규칙 [별지 제9호서식]',
    revisionBadge: '변경일 14일 이내 · 4대보험 공통',
    post2024Note: '성명·주민(외국인)등록번호·국적·체류자격 등 가입자 인적사항 변경 시 변경일로부터 14일 이내 신고합니다.',
    processingPeriod: '3일',
    nhisUrl: 'https://www.nhis.or.kr/static/html/wbdb/f/wbdbf0701.html',
    shared4Insure: true,
    category: '가입자·자격',
  },
  {
    menuNo: '6',
    id: 'REMUNERATION_NOTICE',
    title: '직장가입자 보수총액통보서 (건강보험)',
    shortTitle: '건강보험 보수총액통보',
    formCode: '국민건강보험법 시행규칙 [별지 제26호서식]',
    revisionBadge: '간이지급명세서 면제 · 기한 3/31 연장 반영',
    post2024Note: '시행령 제35조 개정으로 국세청 근로소득 간이지급명세서 정상 제출 사업장은 건강보험 보수총액통보가 면제되며, 예외 대상 사업장의 통보 기한도 3월 31일로 연장되었습니다.',
    processingPeriod: '정산 반영 (매년 4월)',
    nhisUrl: 'https://www.nhis.or.kr/static/html/wbdb/f/wbdbf1001.html',
    shared4Insure: false,
    category: '보수·정산',
  },
  {
    menuNo: '7',
    id: 'SALARY_CHANGE',
    title: '직장가입자 보수월액변경신청서 (4대보험 공통)',
    shortTitle: '보수월액 변경신청',
    formCode: '국민건강보험법 시행규칙 [별지 제27호서식]',
    revisionBadge: '4대보험 공통 · 보수변동 자동감지',
    post2024Note: '보수 인상·인하·단축근무 시 국민연금(기준소득월액)·건강보험(보수월액)·고용/산재(월평균보수) 변경을 일괄 신청합니다.',
    processingPeriod: '3일',
    nhisUrl: 'https://www.nhis.or.kr/static/html/wbdb/f/wbdbf0501.html',
    shared4Insure: true,
    category: '보수·정산',
  },
  {
    menuNo: '8',
    id: 'WORKPLACE_APPLY',
    title: '사업장(기관) 적용신고서 (+공동대표자·현황)',
    shortTitle: '사업장 적용신고',
    formCode: '국민건강보험법 시행규칙 [별지 제2호서식] <개정 2024. 8. 1.>',
    revisionBadge: '2024.8.1 개정 최신 (보건복지부령 제1045호)',
    post2024Note: '2024.8.1 개정(행정정보 공동이용 사업자등록증명·법인등기사항증명서 정비)이 현행 최신 별지입니다.',
    processingPeriod: '건강·연금 3일 / 고용·산재 5일',
    nhisUrl: 'https://www.nhis.or.kr/static/html/wbdb/f/wbdbf0601.html',
    shared4Insure: true,
    category: '사업장·대표자',
  },
  {
    menuNo: '9',
    id: 'WORKPLACE_MODIFY',
    title: '사업장(기관) 변경신고서 (4대보험 공통)',
    shortTitle: '사업장 기관변경신고',
    formCode: '국민건강보험법 시행규칙 [별지 제3호서식] <개정 2024. 8. 1.>',
    revisionBadge: '2024.8.1 개정 최신 · 변경일 14일 이내',
    post2024Note: '2024.8.1 개정(보건복지부령 제1045호, 행정정보 공동이용 동의서 정비)이 현행 최신 별지이며, 변경일로부터 14일 이내 신고합니다.',
    processingPeriod: '3일',
    nhisUrl: 'https://www.nhis.or.kr/static/html/wbdb/f/wbdbf0801.html',
    shared4Insure: true,
    category: '사업장·대표자',
  },
  {
    menuNo: '10',
    id: 'WORKPLACE_WITHDRAW',
    title: '사업장 탈퇴신고서 (4대보험 공통)',
    shortTitle: '사업장 탈퇴신고',
    formCode: '국민건강보험법 시행규칙 [별지 제4호서식]',
    revisionBadge: '4대보험 공통 · 환급계좌 사전신고 포함',
    post2024Note: '폐업·통폐합·근로자 없음(고용·산재 1년 경과) 시 4대보험 사업장 탈퇴·소멸을 일괄 신고합니다.',
    processingPeriod: '3일 (고용·산재 5일)',
    nhisUrl: 'https://www.nhis.or.kr/static/html/wbdb/f/wbdbf0901.html',
    shared4Insure: true,
    category: '사업장·대표자',
  },
  {
    menuNo: '11',
    id: 'UNPAID_CEO',
    title: '법인대표자 무보수 확인서',
    shortTitle: '법인대표자 무보수 확인',
    formCode: '국민건강보험공단 실무 확인서식',
    revisionBadge: '이사회 회의록·정관 증빙 첨부 필수',
    post2024Note: '등기 대표이사가 무보수인 경우 직장가입자 제외(또는 지역전환) 증빙용으로 제출하며 이사회 회의록·정관 사본을 첨부합니다.',
    processingPeriod: '3일',
    nhisUrl: 'https://www.nhis.or.kr/static/html/wbdb/f/wbdbf1101.html',
    shared4Insure: false,
    category: '사업장·대표자',
  },
]

export interface NhisFormFieldDef {
  key: string
  label: string
  section: string
  placeholder?: string
  type?: 'text' | 'date' | 'number' | 'select' | 'checkbox'
  options?: string[]
  wide?: boolean
}

export interface NhisFormDraftState {
  formId: NhisFormId
  agencies: { nps: boolean; nhis: boolean; ei: boolean; iai: boolean }
  consentSharedAdminInfo: boolean
  filingDate: string
  declarant: string
  fields: Record<string, string>
  tableHeaders: string[]
  rows: Record<string, string>[]
  sourceEmployeeIds: string[]
  autoNote: string
}

export function formMeta(id: NhisFormId): NhisFormCatalogItem {
  return nhisFormCatalog.find((f) => f.id === id)!
}

const leaveCodeMap: Record<LeaveKind, { code: string; reason: string }> = {
  PARENTAL: { code: '휴직(납입고지유예)', reason: '육아휴직(건강보험료 경감 50% · 납입고지 유예)' },
  MATERNITY: { code: '휴가(출산전후)', reason: '출산전후휴가(복직 후 보수 정산)' },
  FAMILY_CARE: { code: '휴직(가족돌봄)', reason: '가족돌봄휴직(무급 휴직 납입고지 유예)' },
  SICK: { code: '휴직(질병)', reason: '질병휴직(납입고지 유예 검토)' },
  OCCUPATIONAL: { code: '휴직(산재)', reason: '업무상 재해 요양휴직' },
  PERSONAL: { code: '휴직(일반)', reason: '개인사유 무급휴직(납입고지 유예)' },
  UNCLASSIFIED: { code: '휴직(기타)', reason: '기타 휴직·근무내역 변동' },
}

export function getFormFieldDefs(formId: NhisFormId): NhisFormFieldDef[] {
  const baseCompany: NhisFormFieldDef[] = [
    { key: 'managementNumber', label: '사업장관리번호', section: '사업장 기본정보' },
    { key: 'companyName', label: '사업장 명칭', section: '사업장 기본정보' },
    { key: 'telephone', label: '전화번호(유선/휴대전화)', section: '사업장 기본정보' },
    { key: 'address', label: '소재지', section: '사업장 기본정보', wide: true },
  ]

  switch (formId) {
    case 'DEPENDENT':
      return [
        ...baseCompany.slice(0, 3),
        { key: 'subscriberName', label: '가입자 성명', section: '직장가입자 정보' },
        { key: 'subscriberId', label: '가입자 주민(외국인)등록번호', section: '직장가입자 정보' },
        { key: 'subscriberPhone', label: '가입자 전화번호', section: '직장가입자 정보' },
      ]
    case 'ACQUISITION_WITH_DEP':
      return [
        ...baseCompany.slice(0, 3),
        { key: 'subscriberName', label: '가입자 성명', section: '신규 취득 가입자 정보' },
        { key: 'subscriberId', label: '가입자 주민(외국인)등록번호', section: '신규 취득 가입자 정보' },
        { key: 'hireDate', label: '자격취득일(입사일)', section: '신규 취득 가입자 정보', type: 'date' },
      ]
    case 'WORKPLACE_CHANGE':
      return [
        ...baseCompany.slice(0, 3),
        { key: 'unitSymbol', label: '단위사업장기호', section: '사업장 기본정보', placeholder: '000' },
      ]
    case 'INFO_CHANGE':
      return [
        ...baseCompany,
        { key: 'fax', label: 'FAX번호', section: '사업장 기본정보' },
        { key: 'postalCode', label: '우편번호', section: '사업장 기본정보' },
      ]
    case 'REMUNERATION_NOTICE':
      return [
        ...baseCompany.slice(0, 3),
        { key: 'unitName', label: '단위사업장명', section: '사업장 기본정보' },
        { key: 'accountingCode', label: '회계', section: '사업장 기본정보', placeholder: '00' },
        { key: 'writerName', label: '작성자 성명', section: '사업장 기본정보' },
        { key: 'targetYear', label: '정산 대상 귀속연도', section: '사업장 기본정보' },
      ]
    case 'SALARY_CHANGE':
      return [
        ...baseCompany,
        { key: 'email', label: '전자우편주소', section: '사업장 기본정보' },
        { key: 'mobile', label: '휴대폰번호', section: '사업장 기본정보' },
        { key: 'fax', label: '팩스번호', section: '사업장 기본정보' },
      ]
    case 'WORKPLACE_APPLY':
      return [
        ...baseCompany,
        { key: 'businessType', label: '사업장 형태', section: '사업장 기본정보', type: 'select', options: ['법인', '개인'] },
        { key: 'businessNumber', label: '사업자등록번호', section: '사업장 기본정보' },
        { key: 'corporateNumber', label: '법인등록번호', section: '사업장 기본정보' },
        { key: 'email', label: '전자우편주소', section: '사업장 기본정보' },
        { key: 'industry', label: '업태·종목(업종)', section: '사업장 기본정보' },
        { key: 'industryCode', label: '업종코드', section: '사업장 기본정보' },
        { key: 'representative', label: '대표자 성명', section: '대표자·성립 정보' },
        { key: 'repId', label: '대표자 주민등록번호', section: '대표자·성립 정보', placeholder: '직접 확인 입력' },
        { key: 'foundedOn', label: '적용·성립 연월일', section: '대표자·성립 정보', type: 'date' },
        { key: 'employeeCount', label: '상시근로자수', section: '대표자·성립 정보', type: 'number' },
        { key: 'insuredCount', label: '가입대상자수', section: '대표자·성립 정보', type: 'number' },
        { key: 'prioritySme', label: '우선지원대상기업 여부', section: '대표자·성립 정보', type: 'select', options: ['해당', '비해당'] },
        { key: 'refundBank', label: '환급계좌 은행명', section: '환급·전자고지' },
        { key: 'refundAccount', label: '환급계좌번호', section: '환급·전자고지' },
        { key: 'eNoticeChannel', label: '전자고지 수신방법', section: '환급·전자고지', type: 'select', options: ['전자문서교환시스템(EDI)', '전자우편', '사회보험통합징수포털'] },
      ]
    case 'WORKPLACE_MODIFY':
      return [
        ...baseCompany,
        { key: 'eiStartNo', label: '사업개시번호 (고용보험)', section: '사업개시·대행기관' },
        { key: 'iaiStartNo', label: '사업개시번호 (산재보험)', section: '사업개시·대행기관' },
        { key: 'agencyName', label: '보험사무대행기관 명칭', section: '사업개시·대행기관' },
        { key: 'agencyNo', label: '보험사무대행기관 번호', section: '사업개시·대행기관' },
        { key: 'representative', label: '사용자(대표자) 성명', section: '사용자(대표자) 정보' },
        { key: 'repId', label: '사용자(대표자) 주민(외국인)등록번호', section: '사용자(대표자) 정보', placeholder: '직접 확인 입력' },
        { key: 'repChangeDate', label: '대표자 변경일', section: '대표자 변경 내역 (해당 시)', type: 'date' },
        { key: 'repBefore', label: '대표자 변경 전', section: '대표자 변경 내역 (해당 시)' },
        { key: 'repAfter', label: '대표자 변경 후', section: '대표자 변경 내역 (해당 시)' },
      ]
    case 'WORKPLACE_WITHDRAW':
      return [
        ...baseCompany,
        { key: 'businessNumber', label: '사업자등록번호', section: '사업장 기본정보' },
        { key: 'corporateNumber', label: '법인등록번호', section: '사업장 기본정보' },
        { key: 'representative', label: '사용자(대표자) 성명', section: '대표자·탈퇴 사유' },
        { key: 'repId', label: '대표자 주민등록번호', section: '대표자·탈퇴 사유', placeholder: '직접 확인 입력' },
        { key: 'withdrawReason', label: '탈퇴·소멸 사유', section: '대표자·탈퇴 사유', type: 'select', options: ['폐업', '통폐합', '사업 종료', '휴업', '근로자 없음', '근로자 없이 1년 경과', '기타'] },
        { key: 'withdrawDate', label: '사유발생일 (탈퇴·소멸일)', section: '대표자·탈퇴 사유', type: 'date' },
        { key: 'employeeCount', label: '탈퇴 시점 근로자 수', section: '대표자·탈퇴 사유', type: 'number' },
        { key: 'postAddress', label: '탈퇴 후 우편물 수령지', section: '환급·우편 수령지', wide: true },
        { key: 'refundBank', label: '환급계좌 은행명', section: '환급·우편 수령지' },
        { key: 'refundAccount', label: '환급계좌번호', section: '환급·우편 수령지' },
        { key: 'refundHolder', label: '환급계좌 예금주명', section: '환급·우편 수령지' },
      ]
    case 'UNPAID_CEO':
      return [
        { key: 'companyName', label: '사업장명', section: '사업장 정보' },
        { key: 'businessNumber', label: '사업자등록번호(고유번호)', section: '사업장 정보' },
        { key: 'managementNumber', label: '사업장관리번호', section: '사업장 정보' },
        { key: 'telephone', label: '전화번호', section: '사업장 정보' },
        { key: 'fax', label: '팩스번호', section: '사업장 정보' },
        { key: 'email', label: '사업장 E-mail', section: '사업장 정보' },
        { key: 'representative', label: '대표자 성명', section: '대표자 및 무보수 기간' },
        { key: 'repBirth', label: '대표자 생년월일 (YYMMDD)', section: '대표자 및 무보수 기간', placeholder: '예: 800101' },
        { key: 'repGenderDigit', label: '주민번호 뒷자리 첫 번호', section: '대표자 및 무보수 기간', placeholder: '1~4' },
        { key: 'repMobile', label: '대표자 휴대전화번호', section: '대표자 및 무보수 기간' },
        { key: 'repEmail', label: '대표자 E-mail', section: '대표자 및 무보수 기간' },
        { key: 'unpaidStart', label: '보수 미지급 시작일', section: '대표자 및 무보수 기간', type: 'date' },
        { key: 'unpaidEnd', label: '보수 미지급 종료일', section: '대표자 및 무보수 기간', type: 'date' },
        { key: 'evidenceDoc', label: '첨부 증빙서류', section: '대표자 및 무보수 기간', type: 'select', options: ['이사회 회의록 (보수 미지급 결의)', '정관 사본', '주주총회 의사록'] },
      ]
  }
}

export function autoBuildNhisForm(input: {
  formId: NhisFormId
  companyInfo: CompanyInfo
  employees: EmployeeView[]
  runs: PayrollRun[]
  entriesByRun: Map<string, PayrollEntry[]>
  resultsByRun: Map<string, PayrollResult[]>
  leaves: LeaveCase[]
  today: string
  selectedEmployeeId?: string
}): NhisFormDraftState {
  const { formId, companyInfo, employees, runs, entriesByRun, resultsByRun, leaves, today, selectedEmployeeId } = input
  const activeEmps = employees.filter((e) => e.status !== 'TERMINATED')
  const sortedByHireDesc = [...activeEmps].sort((a, b) => b.hireDate.localeCompare(a.hireDate))
  const pickedEmp =
    employees.find((e) => e.employmentId === selectedEmployeeId) ??
    sortedByHireDesc[0] ??
    employees[0]

  const baseFields: Record<string, string> = {
    managementNumber: companyInfo.managementNumber ?? '',
    companyName: companyInfo.name ?? '',
    telephone: companyInfo.telephone ?? '',
    address: companyInfo.address ?? '',
    email: companyInfo.email ?? '',
    businessNumber: companyInfo.businessNumber ?? '',
    corporateNumber: companyInfo.corporateNumber ?? '',
    industry: companyInfo.industry ?? '',
    industryCode: companyInfo.industryCode ?? '',
    representative: companyInfo.representative ?? '',
    foundedOn: companyInfo.foundedOn ?? '',
    fax: '',
    postalCode: companyInfo.address?.match(/\b(\d{5})\b/)?.[1] ?? '',
    mobile: companyInfo.telephone ?? '',
  }

  const baseState: NhisFormDraftState = {
    formId,
    agencies: { nps: true, nhis: true, ei: true, iai: true },
    consentSharedAdminInfo: true,
    filingDate: today,
    declarant: companyInfo.representative ?? '',
    fields: baseFields,
    tableHeaders: [],
    rows: [],
    sourceEmployeeIds: [],
    autoNote: '',
  }

  if (formId === 'DEPENDENT') {
    return {
      ...baseState,
      agencies: { nps: false, nhis: true, ei: false, iai: false },
      fields: {
        ...baseFields,
        subscriberName: pickedEmp?.name ?? '',
        subscriberId: pickedEmp?.syntheticIdentifier ?? '',
        subscriberPhone: pickedEmp?.mobile ?? '',
      },
      tableHeaders: ['⑦ 관계', '⑧ 성명', '⑨ 주민(외국인)등록번호', '⑩ 취득(상실)일', '⑪ 취득(상실)부호', '⑫ 장애인·유공자', '⑬ 외국인(국적·체류자격)'],
      rows: [
        {
          '⑦ 관계': '배우자',
          '⑧ 성명': '',
          '⑨ 주민(외국인)등록번호': '',
          '⑩ 취득(상실)일': today,
          '⑪ 취득(상실)부호': '05 (직장가입자 취득)',
          '⑫ 장애인·유공자': '',
          '⑬ 외국인(국적·체류자격)': '',
        },
      ],
      sourceEmployeeIds: pickedEmp ? [pickedEmp.employmentId] : [],
      autoNote: `${pickedEmp?.name ?? '선택 직원'} 기준 사업장·가입자 정보 자동 채움 · 피부양자 성명·식별번호·소득/재산 요건(연 2,000만 원 이하) 확인 후 제출하세요. (처리기간 최대 7일)`,
    }
  }

  if (formId === 'ACQUISITION_WITH_DEP') {
    return {
      ...baseState,
      agencies: { nps: false, nhis: true, ei: false, iai: false },
      fields: {
        ...baseFields,
        subscriberName: pickedEmp?.name ?? '',
        subscriberId: pickedEmp?.syntheticIdentifier ?? '',
        hireDate: pickedEmp?.hireDate ?? today,
      },
      tableHeaders: ['관계', '성명', '주민(외국인)등록번호', '장애인·유공자 종별부호', '등록일', '외국인 국적', '체류자격·체류기간'],
      rows: [
        {
          관계: '자녀',
          성명: '',
          '주민(외국인)등록번호': '',
          '장애인·유공자 종별부호': '',
          등록일: '',
          '외국인 국적': '',
          '체류자격·체류기간': '',
        },
      ],
      sourceEmployeeIds: pickedEmp ? [pickedEmp.employmentId] : [],
      autoNote: `신규 입사자(${pickedEmp?.name ?? ''}, 입사일 ${pickedEmp?.hireDate ?? ''}) 기준 자동 작성 · 자격취득신고서(별지 제6호)와 함께 제출하세요.`,
    }
  }

  if (formId === 'WORKPLACE_CHANGE') {
    const leaveRows = [...leaves]
      .sort((a, b) => b.startDate.localeCompare(a.startDate))
      .map((l) => {
        const emp = employees.find((e) => e.employmentId === l.employmentId)
        const mapped = leaveCodeMap[l.kind] ?? leaveCodeMap.UNCLASSIFIED
        return {
          _empId: l.employmentId,
          '④ 성명': emp?.name ?? l.employmentId,
          '⑤ 주민(외국인)등록번호': emp?.syntheticIdentifier ?? '',
          '⑥ 변동부호': mapped.code,
          '⑦ 변동일자': l.startDate,
          '⑧ 변동사유종료일': l.endDate ?? '',
          '⑩ 단위사업장기호': '000',
          '⑭ 감면(해제)사유': l.healthDeferred ? mapped.reason : `${mapped.reason} (유예 미신청)`,
        }
      })
    const sourceIds = [...new Set(leaveRows.map((r) => r._empId).filter(Boolean))]
    return {
      ...baseState,
      agencies: { nps: false, nhis: true, ei: false, iai: false },
      fields: { ...baseFields, unitSymbol: '000' },
      tableHeaders: ['④ 성명', '⑤ 주민(외국인)등록번호', '⑥ 변동부호', '⑦ 변동일자', '⑧ 변동사유종료일', '⑩ 단위사업장기호', '⑭ 감면(해제)사유'],
      rows: leaveRows.length
        ? leaveRows.map(({ _empId: _, ...rest }) => rest)
        : [{ '④ 성명': '', '⑤ 주민(외국인)등록번호': '', '⑥ 변동부호': '', '⑦ 변동일자': today, '⑧ 변동사유종료일': '', '⑩ 단위사업장기호': '000', '⑭ 감면(해제)사유': '' }],
      sourceEmployeeIds: sourceIds,
      autoNote: `휴직·휴가 이력 ${leaveRows.length}건을 자동 연동했습니다. (2025~2026 개정: 복직 시 정산보험료 최대 12회 분할납부 가능)`,
    }
  }

  if (formId === 'INFO_CHANGE') {
    return {
      ...baseState,
      tableHeaders: ['성명', '주민(외국인)등록번호', '변경연월일', '변경부호', '변경 전', '변경 후'],
      rows: [
        {
          성명: pickedEmp?.name ?? '',
          '주민(외국인)등록번호': pickedEmp?.syntheticIdentifier ?? '',
          변경연월일: today,
          변경부호: '01 (성명/인적사항 변경)',
          '변경 전': pickedEmp?.name ?? '',
          '변경 후': '',
        },
      ],
      sourceEmployeeIds: pickedEmp ? [pickedEmp.employmentId] : [],
      autoNote: '4대보험 공통 별지 제9호서식 · 인적사항 변경일로부터 14일 이내 신고하세요.',
    }
  }

  if (formId === 'REMUNERATION_NOTICE') {
    const targetYear = String(Number(today.slice(0, 4)) - 1)
    const yearRuns = runs.filter((r) => r.period.startsWith(`${targetYear}-`) && r.status === 'PAID')
    const agg = new Map<string, { emp: EmployeeView; hiTotal: number; payTotal: number; months: number }>()
    for (const run of yearRuns) {
      for (const res of resultsByRun.get(run.id) ?? []) {
        const emp = employees.find((e) => e.employmentId === res.employmentId)
        if (!emp) continue
        const prev = agg.get(res.employmentId) ?? { emp, hiTotal: 0, payTotal: 0, months: 0 }
        prev.hiTotal += Math.round(res.healthInsurance + res.longTermCareInsurance)
        prev.payTotal += Math.max(0, Math.round(res.grossPay - res.nonTaxableEarnings))
        prev.months += 1
        agg.set(res.employmentId, prev)
      }
    }
    const noticeRows = [...agg.values()]
      .sort((a, b) => a.emp.employeeNumber.localeCompare(b.emp.employeeNumber, 'ko'))
      .map((item, idx) => ({
        '① 일련번호': String(idx + 1),
        '③ 성명': item.emp.name,
        '④ 주민(외국인)등록번호': item.emp.syntheticIdentifier,
        '⑤ 자격취득일': item.emp.hireDate,
        '⑥ 전년도 보험료 부과총액(원)': String(item.hiTotal),
        '⑦ 전년도 보수총액(원)': String(item.payTotal),
        '⑧ 근무개월수': String(item.months),
      }))
    return {
      ...baseState,
      agencies: { nps: false, nhis: true, ei: false, iai: false },
      fields: {
        ...baseFields,
        unitName: companyInfo.name ?? '',
        accountingCode: '00',
        writerName: companyInfo.representative ?? '',
        targetYear,
      },
      tableHeaders: ['① 일련번호', '③ 성명', '④ 주민(외국인)등록번호', '⑤ 자격취득일', '⑥ 전년도 보험료 부과총액(원)', '⑦ 전년도 보수총액(원)', '⑧ 근무개월수'],
      rows: noticeRows,
      sourceEmployeeIds: [...agg.keys()],
      autoNote: `${targetYear}년 지급완료 급여 ${yearRuns.length}개월 · ${noticeRows.length}명 자동 집계 완료. (※ 국세청 간이지급명세서 정상 제출 사업장은 건강보험 보수총액통보 면제, 예외 사업장은 3월 31일까지 제출)`,
    }
  }

  if (formId === 'SALARY_CHANGE') {
    const sortedRuns = [...runs].sort((a, b) => b.period.localeCompare(a.period))
    const latest = sortedRuns[0]
    const prev = sortedRuns[1]
    const latestEntries = latest ? (entriesByRun.get(latest.id) ?? []) : []
    const prevMap = new Map((prev ? (entriesByRun.get(prev.id) ?? []) : []).map((e) => [e.employmentId, e]))

    const changed: Array<{ empId: string; row: Record<string, string> }> = []
    for (const cur of latestEntries) {
      const old = prevMap.get(cur.employmentId)
      const emp = employees.find((e) => e.employmentId === cur.employmentId)
      if (!emp) continue
      const oldBase = old?.healthBaseMonthly ?? cur.healthBaseMonthly
      const newBase = cur.healthBaseMonthly
      if (old && oldBase !== newBase) {
        changed.push({
          empId: emp.employmentId,
          row: {
            성명: emp.name,
            '주민(외국인)등록번호': emp.syntheticIdentifier,
            '현재 기준소득월액(연금)': String(old.pensionBaseMonthly),
            '변경 기준소득월액(연금)': String(cur.pensionBaseMonthly),
            '변경 후 보수월액(건강)': String(newBase),
            '보수 변경 월': latest.period,
            '변경 후 월평균보수(고용·산재)': String(cur.employmentInsuranceBaseMonthly),
            변경사유: newBase > oldBase ? '보수 인상' : '보수 인하·단축근무',
          },
        })
      }
    }

    if (!changed.length && pickedEmp) {
      const cur = latestEntries.find((e) => e.employmentId === pickedEmp.employmentId)
      const base = cur?.healthBaseMonthly ?? Math.round((pickedEmp.annualSalary || 48000000) / 12)
      changed.push({
        empId: pickedEmp.employmentId,
        row: {
          성명: pickedEmp.name,
          '주민(외국인)등록번호': pickedEmp.syntheticIdentifier,
          '현재 기준소득월액(연금)': String(cur?.pensionBaseMonthly ?? base),
          '변경 기준소득월액(연금)': String(cur?.pensionBaseMonthly ?? base),
          '변경 후 보수월액(건강)': String(base),
          '보수 변경 월': latest?.period ?? today.slice(0, 7),
          '변경 후 월평균보수(고용·산재)': String(cur?.employmentInsuranceBaseMonthly ?? base),
          변경사유: '보수 변동 (직접 입력)',
        },
      })
    }

    return {
      ...baseState,
      tableHeaders: [
        '성명',
        '주민(외국인)등록번호',
        '현재 기준소득월액(연금)',
        '변경 기준소득월액(연금)',
        '변경 후 보수월액(건강)',
        '보수 변경 월',
        '변경 후 월평균보수(고용·산재)',
        '변경사유',
      ],
      rows: changed.map((c) => c.row),
      sourceEmployeeIds: changed.map((c) => c.empId),
      autoNote:
        latest && prev
          ? `${prev.period} → ${latest.period} 급여 대조 결과 보수월액 변동 대상 ${changed.length}건 자동 작성 (별지 제27호서식)`
          : '선택 직원 기준 보수월액 변경신청서 초안을 작성했습니다.',
    }
  }

  if (formId === 'WORKPLACE_APPLY') {
    return {
      ...baseState,
      fields: {
        ...baseFields,
        businessType: '법인',
        repId: '',
        employeeCount: String(activeEmps.length),
        insuredCount: String(activeEmps.length),
        prioritySme: activeEmps.length < 500 ? '해당' : '비해당',
        refundBank: '',
        refundAccount: '',
        eNoticeChannel: '전자문서교환시스템(EDI)',
      },
      tableHeaders: ['구분', '성명 / 단위명칭', '식별번호 / 기호', '취임일 / 소재지', '전화번호'],
      rows: [
        {
          구분: '공동대표자(대표이사)',
          '성명 / 단위명칭': companyInfo.representative ?? '',
          '식별번호 / 기호': '',
          '취임일 / 소재지': companyInfo.foundedOn ?? '',
          전화번호: companyInfo.telephone ?? '',
        },
        {
          구분: '단위사업장(본점)',
          '성명 / 단위명칭': companyInfo.name ?? '',
          '식별번호 / 기호': '000',
          '취임일 / 소재지': companyInfo.address ?? '',
          전화번호: companyInfo.telephone ?? '',
        },
      ],
      autoNote: `회사정보·재직 인원(${activeEmps.length}명) 기준으로 별지 제2호서식(2024.8.1 개정) 및 공동대표자/단위사업장 현황을 자동 입력했습니다.`,
    }
  }

  if (formId === 'WORKPLACE_MODIFY') {
    return {
      ...baseState,
      fields: {
        ...baseFields,
        eiStartNo: '',
        iaiStartNo: '',
        agencyName: '',
        agencyNo: '',
        repId: '',
        repChangeDate: '',
        repBefore: companyInfo.representative ?? '',
        repAfter: '',
      },
      tableHeaders: ['변경 항목', '변경일(YYYY-MM-DD)', '현재 등록 정보', '변경 후 내용 (변경 시 입력)'],
      rows: [
        { '변경 항목': '명칭', '변경일(YYYY-MM-DD)': '', '현재 등록 정보': companyInfo.name ?? '', '변경 후 내용 (변경 시 입력)': '' },
        { '변경 항목': '전화번호', '변경일(YYYY-MM-DD)': '', '현재 등록 정보': companyInfo.telephone ?? '', '변경 후 내용 (변경 시 입력)': '' },
        { '변경 항목': '휴대전화번호', '변경일(YYYY-MM-DD)': '', '현재 등록 정보': '', '변경 후 내용 (변경 시 입력)': '' },
        { '변경 항목': 'FAX번호', '변경일(YYYY-MM-DD)': '', '현재 등록 정보': '', '변경 후 내용 (변경 시 입력)': '' },
        { '변경 항목': '전자우편주소', '변경일(YYYY-MM-DD)': '', '현재 등록 정보': companyInfo.email ?? '', '변경 후 내용 (변경 시 입력)': '' },
        { '변경 항목': '소재지', '변경일(YYYY-MM-DD)': '', '현재 등록 정보': companyInfo.address ?? '', '변경 후 내용 (변경 시 입력)': '' },
        { '변경 항목': '우편물 수령지', '변경일(YYYY-MM-DD)': '', '현재 등록 정보': companyInfo.address ?? '', '변경 후 내용 (변경 시 입력)': '' },
        { '변경 항목': '사업자등록번호', '변경일(YYYY-MM-DD)': '', '현재 등록 정보': companyInfo.businessNumber ?? '', '변경 후 내용 (변경 시 입력)': '' },
        { '변경 항목': '법인등록번호', '변경일(YYYY-MM-DD)': '', '현재 등록 정보': companyInfo.corporateNumber ?? '', '변경 후 내용 (변경 시 입력)': '' },
        { '변경 항목': '종류(업종)', '변경일(YYYY-MM-DD)': '', '현재 등록 정보': `${companyInfo.industry ?? ''} (${companyInfo.industryCode ?? ''})`, '변경 후 내용 (변경 시 입력)': '' },
        { '변경 항목': '사업의 기간', '변경일(YYYY-MM-DD)': '', '현재 등록 정보': `${companyInfo.foundedOn ?? ''} ~ 계속`, '변경 후 내용 (변경 시 입력)': '' },
        { '변경 항목': '기타', '변경일(YYYY-MM-DD)': '', '현재 등록 정보': '', '변경 후 내용 (변경 시 입력)': '' },
      ],
      autoNote: '국민건강보험법 시행규칙 [별지 제3호서식] <개정 2024. 8. 1.> 최신 양식 · 변경된 항목의 변경일과 변경 후 내용만 입력하면 바로 출력·저장할 수 있습니다.',
    }
  }

  if (formId === 'WORKPLACE_WITHDRAW') {
    return {
      ...baseState,
      fields: {
        ...baseFields,
        repId: '',
        withdrawReason: '폐업',
        withdrawDate: today,
        employeeCount: String(activeEmps.length),
        postAddress: companyInfo.address ?? '',
        refundBank: '',
        refundAccount: '',
        refundHolder: companyInfo.name ?? '',
      },
      tableHeaders: ['보험 구분', '적용 근로자 수', '탈퇴·소멸일', '비고'],
      rows: [
        { '보험 구분': '국민연금', '적용 근로자 수': String(activeEmps.length), '탈퇴·소멸일': today, 비고: '사업장 탈퇴' },
        { '보험 구분': '건강보험', '적용 근로자 수': String(activeEmps.length), '탈퇴·소멸일': today, 비고: '사업장 탈퇴' },
        { '보험 구분': '고용보험', '적용 근로자 수': String(activeEmps.length), '탈퇴·소멸일': today, 비고: '보험관계 소멸' },
        { '보험 구분': '산재보험', '적용 근로자 수': String(activeEmps.length), '탈퇴·소멸일': today, 비고: '보험관계 소멸' },
      ],
      autoNote: '회사정보 기준 별지 제4호서식(4대보험 사업장 탈퇴·소멸)을 자동 입력했습니다.',
    }
  }

  return {
    ...baseState,
    agencies: { nps: false, nhis: true, ei: false, iai: false },
    fields: {
      ...baseFields,
      repBirth: '',
      repGenderDigit: '',
      repMobile: companyInfo.telephone ?? '',
      repEmail: companyInfo.email ?? '',
      unpaidStart: `${today.slice(0, 4)}-01-01`,
      unpaidEnd: `${today.slice(0, 4)}-12-31`,
      evidenceDoc: '이사회 회의록 (보수 미지급 결의)',
    },
    tableHeaders: [],
    rows: [],
    autoNote: '회사정보 및 대표자 성명을 자동 입력했습니다. 제출 시 이사회 회의록 또는 정관 사본을 반드시 첨부하세요.',
  }
}

function esc(v: unknown): string {
  return String(v ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

export function buildNhisPrintableHtml(state: NhisFormDraftState): string {
  const meta = formMeta(state.formId)
  const defs = getFormFieldDefs(state.formId)
  const sections = [...new Set(defs.map((d) => d.section))]
  const agencyBadges = meta.shared4Insure
    ? `<div class="checks">
        <span>[${state.agencies.nps ? '✓' : ' '}] 국민연금</span>
        <span>[${state.agencies.nhis ? '✓' : ' '}] 건강보험</span>
        <span>[${state.agencies.ei ? '✓' : ' '}] 고용보험</span>
        <span>[${state.agencies.iai ? '✓' : ' '}] 산재보험</span>
      </div>`
    : ''

  const sectionHtml = sections
    .map((sec) => {
      const items = defs.filter((d) => d.section === sec)
      return `<h3>${esc(sec)}</h3>
      <table><tbody>${items
        .map((d) => `<tr><th style="width:28%">${esc(d.label)}</th><td>${esc(state.fields[d.key] || '')}</td></tr>`)
        .join('')}</tbody></table>`
    })
    .join('')

  const tableHtml =
    state.tableHeaders.length > 0
      ? `<h3>신고·변경 상세 명세</h3>
      <table>
        <thead><tr>${state.tableHeaders.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead>
        <tbody>${state.rows
          .map(
            (r) =>
              `<tr>${state.tableHeaders.map((h) => `<td>${esc(r[h] || '')}</td>`).join('')}</tr>`,
          )
          .join('')}</tbody>
      </table>`
      : ''

  const [y, m, d] = (state.filingDate || '').split('-')

  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8" />
<title>${esc(meta.title)}</title>
<style>
  body { font-family: "Malgun Gothic", "Apple SD Gothic Neo", sans-serif; color: #111; margin: 24px auto; max-width: 900px; font-size: 12.5px; line-height: 1.5; }
  .head-meta { font-size: 11px; color: #444; margin-bottom: 4px; }
  h1 { font-size: 20px; text-align: center; margin: 6px 0 10px; border-bottom: 2px solid #111; padding-bottom: 8px; }
  .checks { display: flex; gap: 18px; justify-content: center; margin-bottom: 12px; font-weight: 600; }
  .note { font-size: 11px; color: #555; margin-bottom: 12px; }
  h3 { font-size: 13px; margin: 14px 0 6px; padding-left: 6px; border-left: 3px solid #1e3a8a; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
  th, td { border: 1px solid #888; padding: 6px 8px; text-align: left; }
  th { background: #f3f4f6; font-weight: 600; }
  .consent { border: 1px solid #888; padding: 10px 12px; margin-top: 14px; background: #fafafa; font-size: 11.5px; }
  .sign { text-align: right; margin-top: 18px; }
  .addressee { font-size: 14px; font-weight: 700; margin-top: 14px; }
  @media print { .no-print { display: none; } body { margin: 0; } }
</style>
</head>
<body>
  <div class="no-print" style="text-align:right;margin-bottom:10px;"><button onclick="window.print()">인쇄 / PDF 저장</button></div>
  <div class="head-meta">■ ${esc(meta.formCode)} · 처리기간: ${esc(meta.processingPeriod)}</div>
  <h1>${esc(meta.title)}</h1>
  ${agencyBadges}
  <div class="note">※ 본 문서는 HR 시스템 데이터로 자동 작성된 제출·검토용 서식입니다. 공단 EDI 또는 4대사회보험 포털 최종 접수 전 주민등록번호 등 법정 필수 항목을 확인하세요.</div>
  ${sectionHtml}
  ${tableHtml}
  ${
    state.formId !== 'UNPAID_CEO'
      ? `<div class="consent"><strong>행정정보 공동이용 동의서</strong><br/>본인은 이 건 업무처리와 관련하여 담당 직원이 「전자정부법」 제36조제2항에 따른 행정정보의 공동이용을 통하여 담당 직원 확인사항란의 행정정보를 확인하는 것에 ${state.consentSharedAdminInfo ? '<strong>동의합니다 [✓]</strong>' : '동의하지 않습니다 [ ]'}.</div>`
      : ''
  }
  <div class="sign">
    <p>위와 같이 ${state.formId === 'UNPAID_CEO' ? '확인합니다.' : '신고(신청)합니다.'}</p>
    <p>${esc(y || '2026')}년 ${esc(m || '12')}월 ${esc(d || '25')}일</p>
    <p>신고인(사용자·대표자): <strong>${esc(state.declarant)}</strong> (서명 또는 인)</p>
  </div>
  <div class="addressee">${
    meta.shared4Insure
      ? '국민연금공단 이사장 · 국민건강보험공단 이사장 · 근로복지공단 지역본부(지사)장 귀하'
      : '국민건강보험공단 이사장 귀하'
  }</div>
</body>
</html>`
}

export function buildEdiPrintableHtml(input: {
  kind: 'ACQUISITION' | 'LOSS'
  companyInfo: CompanyInfo
  headers: string[]
  rows: string[][]
  today: string
}): string {
  const { kind, companyInfo, headers, rows, today } = input
  const title =
    kind === 'ACQUISITION'
      ? '직장가입자 자격취득신고서 (4대보험 통합)'
      : '직장가입자 자격상실신고서 (4대보험 통합)'
  const formCode =
    kind === 'ACQUISITION'
      ? '국민건강보험법 시행규칙 [별지 제6호서식]'
      : '국민건강보험법 시행규칙 [별지 제8호서식]'
  const [y, m, d] = today.split('-')
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8" />
<title>${esc(title)}</title>
<style>
  body { font-family: "Malgun Gothic", sans-serif; margin: 20px; font-size: 11px; color: #111; }
  h1 { font-size: 18px; text-align: center; border-bottom: 2px solid #111; padding-bottom: 6px; }
  table { width: 100%; border-collapse: collapse; margin: 10px 0; }
  th, td { border: 1px solid #888; padding: 4px 6px; text-align: left; }
  th { background: #f3f4f6; }
  .sign { text-align: right; margin-top: 16px; }
  @media print { .no-print { display: none; } }
</style>
</head>
<body>
  <div class="no-print" style="text-align:right;margin-bottom:8px;"><button onclick="window.print()">인쇄 / PDF 저장</button></div>
  <div>■ ${esc(formCode)}</div>
  <h1>${esc(title)}</h1>
  <table><tbody>
    <tr><th>사업장관리번호</th><td>${esc(companyInfo.managementNumber)}</td><th>사업장 명칭</th><td>${esc(companyInfo.name)}</td><th>전화번호</th><td>${esc(companyInfo.telephone)}</td></tr>
    <tr><th>소재지</th><td colspan="3">${esc(companyInfo.address)}</td><th>대표자</th><td>${esc(companyInfo.representative)}</td></tr>
  </tbody></table>
  <table>
    <thead><tr>${headers.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead>
    <tbody>${rows.map((r) => `<tr>${r.map((v) => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody>
  </table>
  <div class="sign">
    <p>위와 같이 신고합니다. (${esc(y)}년 ${esc(m)}월 ${esc(d)}일)</p>
    <p>신고인(사용자·대표자): <strong>${esc(companyInfo.representative)}</strong> (서명 또는 인)</p>
    <p><strong>국민연금공단 이사장 · 국민건강보험공단 이사장 · 근로복지공단 지역본부(지사)장 귀하</strong></p>
  </div>
</body>
</html>`
}
