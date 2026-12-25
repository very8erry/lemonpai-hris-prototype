import JSZip from 'jszip'
import type { DailyWorker, DailyWorkRecord } from '../../domain/types'
import type { CompanyInfo } from './companyInfo'
import {
  normalizeStayCode,
  resolveComwelNationalityCode,
} from '../operations/comwelCodes'

const escape = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const column = (n: number) => {
  let s = ''
  for (; n; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s
  return s
}

export interface WorkReportOptions {
  confirmedOnly?: boolean
}

export const comwelWorkReportHeaders = [
  '보험구분',
  '성명',
  '주민(외국인)등록번호',
  '국적코드',
  '체류자격코드',
  '전화(지역번호)',
  '전화(국번)',
  '전화(뒷번호)',
  '직종코드',
  ...Array.from({ length: 31 }, (_, i) => `${i + 1}일`),
  '근로일수',
  '일평균근로시간',
  '보수지급기초일수',
  '보수총액(과세소득)',
  '임금총액',
  '이직사유코드',
  '보험료부과구분부호',
  '보험료부과구분사유',
  '국세청일용근로소득신고여부',
  '지급월',
  '총지급액(과세소득)',
  '비과세소득',
  '소득세',
  '지방소득세',
] as const

export function reportRows(
  workers: DailyWorker[],
  records: DailyWorkRecord[],
  period: string,
  company: CompanyInfo,
  options?: WorkReportOptions,
) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) throw new Error('신고 귀속월을 선택하세요.')
  const companyPhone = company.telephone.split('-')
  if (companyPhone.length !== 3) throw new Error('회사 전화번호를 확인하세요.')
  const confirmedOnly = options?.confirmedOnly ?? false
  const ntsReport = company.ntsDailyTaxReport ?? 'Y'

  return workers.flatMap((w, index) => {
    const rows = records.filter(
      (r) =>
        r.dailyWorkerId === w.id &&
        r.workDate.startsWith(period) &&
        (!confirmedOnly || Boolean(r.confirmedAt)),
    )
    if (!rows.length) return []

    const days = [...new Set(rows.map((r) => Number(r.workDate.slice(8))))].sort((a, b) => a - b)
    const sum = (key: keyof DailyWorkRecord) =>
      rows.reduce((s, r) => s + Number(r[key] ?? 0), 0)

    const workerPhone =
      w.reportPhone && /^\d{2,3}-\d{3,4}-\d{4}$/.test(w.reportPhone)
        ? w.reportPhone.split('-')
        : companyPhone

    const resolvedInsurance =
      w.insuranceCode ??
      (w.employmentInsuranceQualification?.status === 'EXCLUDED' &&
      (company.insuranceCode ?? 5) === 5
        ? 1
        : (company.insuranceCode ?? 5))

    const nationalityCode = resolveComwelNationalityCode(
      w.nationalityCode,
      company.customComwelCodes,
      company.nationalityCode ?? '100',
    )
    const stayCode =
      nationalityCode === '100' && !w.stayQualificationCode
        ? ''
        : normalizeStayCode(w.stayQualificationCode)

    const occSnapshot = rows
      .map((r) => r.occupationCodeSnapshot)
      .find((code) => code && /^\d{3}$/.test(code))
    const occCode = occSnapshot ?? w.occupationCode ?? company.occupationCode

    const values: (string | number)[] = Array(54).fill('')
    values[0] = resolvedInsurance
    values[1] = w.workerNameSnapshot
    // Deliberately invalid identifiers: test data cannot be mistaken for real registration numbers.
    values[2] = `0000000${String(index + 1).padStart(6, '0')}`
    values[3] = nationalityCode
    values[4] = stayCode
    values[5] = workerPhone[0]
    values[6] = workerPhone[1]
    values[7] = workerPhone[2]
    values[8] = occCode
    days.forEach((d) => {
      values[8 + d] = 1
    })
    values[40] = days.length
    values[41] = Math.round((sum('hours') / days.length) * 100) / 100
    values[42] = days.length
    values[43] = sum('grossPay') - sum('nonTaxablePay')
    values[44] = sum('grossPay')
    values[45] =
      resolvedInsurance === 1 ? '' : (w.departureReasonCode ?? company.departureCode ?? 1)
    values[46] = w.impositionCode ?? company.impositionCode ?? ''
    values[47] = w.impositionReasonCode ?? company.impositionReasonCode ?? ''
    values[48] = ntsReport
    if (ntsReport === 'Y') {
      values[49] = period.replace('-', '')
      values[50] = sum('grossPay') - sum('nonTaxablePay')
      values[51] = sum('nonTaxablePay')
      values[52] = sum('incomeTax')
      values[53] = sum('localIncomeTax')
    }
    return [values]
  })
}

export async function buildWorkReport(
  template: ArrayBuffer | Uint8Array,
  workers: DailyWorker[],
  records: DailyWorkRecord[],
  period: string,
  company: CompanyInfo,
  options?: WorkReportOptions,
) {
  const rows = reportRows(workers, records, period, company, options)
  if (!rows.length) {
    throw new Error(
      options?.confirmedOnly
        ? `${period} 귀속월에 확정된 신고자료가 없습니다. 먼저 [신고자료 확정] 후 내보내세요.`
        : '해당 귀속월에 신고할 근무기록이 없습니다.',
    )
  }
  const zip = await JSZip.loadAsync(template)
  const entry = zip.file('xl/worksheets/sheet1.xml')
  if (!entry) throw new Error('원본 신고양식의 서식 시트를 찾을 수 없습니다.')
  let xml = await entry.async('string')
  if (!xml.includes('r="BB1"')) throw new Error('신고양식의 열 구조가 변경되었습니다.')
  const data = rows
    .map(
      (values, i) =>
        `<row r="${i + 2}">${values
          .map((v, j) =>
            v === ''
              ? ''
              : typeof v === 'number'
                ? `<c r="${column(j + 1)}${i + 2}"><v>${v}</v></c>`
                : `<c r="${column(j + 1)}${i + 2}" t="inlineStr"><is><t>${escape(v)}</t></is></c>`,
          )
          .join('')}</row>`,
    )
    .join('')
  // Patch only the data rows. Every other XML part (examples, validation, styles, merges) is untouched.
  xml = xml
    .replace(
      /<sheetData>([\s\S]*?)<\/sheetData>/,
      (_all, body: string) =>
        `<sheetData>${body.replace(/<row\b[^>]*\br="(?:[2-9]|\d{2,})"[\s\S]*?<\/row>/g, '')}${data}</sheetData>`,
    )
    .replace(/<dimension ref="[^"]*"\/>/, `<dimension ref="A1:BB${rows.length + 1}"/>`)
  zip.file('xl/worksheets/sheet1.xml', xml, { createFolders: false })
  return zip.generateAsync({ type: 'uint8array' })
}

/**
 * 근로내용확인신고서 내보내기와 100% 동일한 공단 배부 엑셀 양식이되,
 * 하단 입력 행(2행 이하)만 빈칸으로 비운 수기 작성용 샘플 엑셀 생성.
 */
export async function buildBlankWorkReport(template: ArrayBuffer | Uint8Array) {
  const zip = await JSZip.loadAsync(template)
  const entry = zip.file('xl/worksheets/sheet1.xml')
  if (!entry) throw new Error('원본 신고양식의 서식 시트를 찾을 수 없습니다.')
  let xml = await entry.async('string')
  if (!xml.includes('r="BB1"')) throw new Error('신고양식의 열 구조가 변경되었습니다.')
  xml = xml
    .replace(
      /<sheetData>([\s\S]*?)<\/sheetData>/,
      (_all, body: string) =>
        `<sheetData>${body.replace(/<row\b[^>]*\br="(?:[2-9]|\d{2,})"[\s\S]*?<\/row>/g, '')}</sheetData>`,
    )
    .replace(/<dimension ref="[^"]*"\/>/, '<dimension ref="A1:BB1"/>')
  zip.file('xl/worksheets/sheet1.xml', xml, { createFolders: false })
  return zip.generateAsync({ type: 'uint8array' })
}

export function downloadFile(data: BlobPart, name: string, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
