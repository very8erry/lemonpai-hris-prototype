import type { DailyWorker, DailyWorkerInput, DailyWorkRecord, Organization } from '../../domain/types'
import { normalizeStayCode } from '../operations/comwelCodes'

export const dailyWorkerHeaders = [
  '번호',
  '성명',
  '국적코드',
  '체류자격코드',
  '조직',
  '직무',
  '직종코드',
  '일급',
  '근무시작',
  '근무종료',
  '은행',
  '계좌',
  '조회시작',
  '조회종료',
  '기간근무일',
  '총지급',
  '실지급',
]

export function dailyWorkerValues(
  w: DailyWorker,
  records: DailyWorkRecord[],
  organizations: Organization[],
  from: string,
  to: string,
) {
  const rows = records.filter(
    (r) => r.dailyWorkerId === w.id && r.workDate >= from && r.workDate <= to,
  )
  return [
    w.workerNumber,
    w.workerNameSnapshot,
    w.nationalityCode ?? '100',
    normalizeStayCode(w.stayQualificationCode),
    organizations.find((o) => o.id === w.organizationId)?.name ?? w.organizationId,
    w.job,
    w.occupationCode ?? '',
    w.dailyRate,
    w.startDate,
    w.endDate ?? '',
    w.bankName,
    w.accountNumberMasked,
    from,
    to,
    rows.length,
    rows.reduce((s, r) => s + r.grossPay, 0),
    rows.reduce((s, r) => s + r.netPay, 0),
  ]
}

export function parseDailyWorkerRoster(
  data: Record<string, unknown>[],
  existing: DailyWorker[],
  organizations: Organization[],
): { updated: DailyWorker[]; created: DailyWorkerInput[] } {
  if (!data.length) throw new Error('일용직 자료가 없습니다.')
  const seen = new Set<string>()
  const updated: DailyWorker[] = []
  const created: DailyWorkerInput[] = []
  const requiredHeaders = ['번호', '성명', '조직', '직무', '일급', '근무시작', '근무종료', '은행', '계좌']

  data.forEach((r, i) => {
    if (requiredHeaders.some((h) => !(h in r))) {
      throw new Error(`${i + 2}행: 화면과 동일한 일용직 목록 열 양식을 유지하세요.`)
    }
    const number = String(r['번호'] ?? '').trim()
    const name = String(r['성명'] ?? '').trim()
    if (!number || !name) throw new Error(`${i + 2}행: 번호·성명을 확인하세요.`)
    if (seen.has(number)) throw new Error('중복 일용직입니다.')
    seen.add(number)

    const org = organizations.find((o) => o.name === String(r['조직'] ?? '').trim())
    if (!org) throw new Error(`${i + 2}행: 조직명을 확인하세요.`)

    const rate = r['일급']
    if (
      rate === '' ||
      rate == null ||
      typeof rate === 'boolean' ||
      typeof rate === 'object' ||
      !Number.isFinite(Number(rate))
    ) {
      throw new Error('일급을 숫자로 입력하세요.')
    }

    const rawNat = String(r['국적코드'] ?? '').trim()
    if (rawNat && !/^\d{3}$/.test(rawNat)) {
      throw new Error(`${i + 2}행: 국적코드는 3자리 숫자로 입력하세요.`)
    }
    const rawStay = normalizeStayCode(String(r['체류자격코드'] ?? ''))
    const rawOcc = String(r['직종코드'] ?? '').trim()
    if (rawOcc && !/^\d{3}$/.test(rawOcc)) {
      throw new Error(`${i + 2}행: 직종코드는 3자리 숫자로 입력하세요.`)
    }

    const startDate = String(r['근무시작'] ?? '').trim()
    const endDate = String(r['근무종료'] ?? '').trim() || null
    const old = existing.find((w) => w.workerNumber === number)

    if (old) {
      if (old.workerNameSnapshot !== name) {
        throw new Error(`${i + 2}행: 번호·성명을 확인하세요.`)
      }
      const nextWorker: DailyWorker = {
        ...old,
        organizationId: org.id,
        job: String(r['직무'] ?? '').trim(),
        status: endDate ? 'ENDED' : 'ACTIVE',
        dailyRate: Number(rate),
        startDate,
        endDate,
        bankName: String(r['은행'] ?? '').trim(),
        accountNumberMasked: String(r['계좌'] ?? '').trim(),
      }
      if (rawNat && rawNat !== (old.nationalityCode ?? '100')) {
        nextWorker.nationalityCode = rawNat
      }
      if (rawStay !== normalizeStayCode(old.stayQualificationCode)) {
        nextWorker.stayQualificationCode = rawStay || undefined
      }
      if ('직종코드' in r && rawOcc !== (old.occupationCode ?? '')) {
        nextWorker.occupationCode = rawOcc || undefined
        nextWorker.occupationCodeManual = Boolean(rawOcc)
      }
      updated.push(nextWorker)
    } else {
      created.push({
        workerNumber: number,
        name,
        birthDate: '1995-01-01',
        mobile: '010-0000-0000',
        nationalityCode: rawNat || '100',
        stayQualificationCode: rawStay || undefined,
        occupationCode: rawOcc || undefined,
        occupationCodeManual: Boolean(rawOcc),
        organizationId: org.id,
        job: String(r['직무'] ?? '').trim(),
        status: endDate ? 'ENDED' : 'ACTIVE',
        startDate,
        endDate,
        dailyRate: Number(rate),
        bankName: String(r['은행'] ?? '').trim(),
        accountNumberMasked: String(r['계좌'] ?? '').trim(),
        employmentInsuranceQualification: {
          status: 'ELIGIBLE',
          from: startDate,
          to: endDate,
          reason: '일용직 목록 업로드 등록',
          payment: 'NORMAL',
        },
      })
    }
  })

  return { updated, created }
}

export function parseDailyWorkers(
  data: Record<string, unknown>[],
  existing: DailyWorker[],
  organizations: Organization[],
): DailyWorker[] {
  const { updated, created } = parseDailyWorkerRoster(data, existing, organizations)
  if (created.length) {
    throw new Error('번호·성명을 확인하세요.')
  }
  return updated
}
