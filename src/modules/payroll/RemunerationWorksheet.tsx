import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowUpRight,
  CalendarSearch,
  FileDown,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react'
import type { EmployeeView } from '../../domain/types'
import type { PayrollService } from './payrollService'
import type { FilingDraft } from '../operations/operations'
import { Button } from '../../components/ui/button'
import { CurrencyInput } from '../../components/ui/CurrencyInput'
import { Input } from '../../components/ui/input'
import { Modal } from '../../components/ui/modal'
import { NativeSelect } from '../../components/ui/native-select'
import { ScrollTable } from '../../components/ScrollTable'
import { WorkbookActions } from '../../components/WorkbookActions'
import { readTable } from '../attendance/attendanceFiles'
import { seoulDate } from './companyInfo'
import {
  availableRemunerationYears,
  buildRemunerationDataset,
  createBlankRemunerationRow,
  evaluateRemunerationRow,
  formatSignedWon,
  mergeAgencyRemunerationImport,
  parseAmount,
  remunerationFields,
  summarizeMonthlyDiffCauses,
  summarizeRemuneration,
  summaryFields,
  type AgencySource,
  type DiffVerificationStatus,
  type ReconciliationStatus,
  type RemunerationFieldKey,
  type RemunerationRow,
} from './remunerationReconciliation'

export { remunerationFields }

type RowFilterKey =
  | 'ALL'
  | ReconciliationStatus
  | '차액 사유 확인'
  | '상세 확인 요망'
  | '보험감면·이슈'

const statusFilterOptions: RowFilterKey[] = [
  'ALL',
  '차액 발생',
  '차액 사유 확인',
  '상세 확인 요망',
  '보험감면·이슈',
  '일치',
  '휴직 검토',
  '공단값 미입력',
]

function sourceLabel(source: AgencySource): string {
  if (source === 'FILE') return '공단파일'
  if (source === 'AUTO_BASE') return '기신고 기준'
  if (source === 'MANUAL') return '수기입력'
  return '미입력'
}

function verificationPillClass(status: DiffVerificationStatus | ReconciliationStatus): string {
  if (status === '일치') return 'match'
  if (status === '차액 사유 확인') return 'verified'
  if (status === '상세 확인 요망') return 'check'
  if (status === '차액 발생') return 'mismatch'
  if (status === '휴직 검토') return 'leave'
  return 'missing'
}

export function RemunerationWorksheet({
  service,
  employees,
  focusTarget,
  onOpenPremium,
  onOpenReductionRates,
}: {
  service: PayrollService
  employees: EmployeeView[]
  focusTarget?: { employmentId: string; year?: number; seq: number } | null
  onOpenPremium?: (employmentId: string, period?: string) => void
  onOpenReductionRates?: () => void
}) {
  const currentYear = Number(seoulDate().slice(0, 4))
  const [year, setYear] = useState(focusTarget?.year ?? currentYear - 1)
  const [years, setYears] = useState<number[]>(() => [currentYear, currentYear - 1, currentYear - 2])
  const [rows, setRows] = useState<RemunerationRow[]>([])
  const [summary, setSummary] = useState<Record<string, number>>(() =>
    Object.fromEntries(summaryFields.map((k) => [k, 0])),
  )
  const [meta, setMeta] = useState<{
    runMode: 'PAID' | 'FALLBACK' | 'NONE'
    usedRunCount: number
    paidRunCount: number
    totalYearRunCount: number
    usedRunIds: string[]
  }>({
    runMode: 'NONE',
    usedRunCount: 0,
    paidRunCount: 0,
    totalYearRunCount: 0,
    usedRunIds: [],
  })
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<RowFilterKey>('ALL')
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [savedDrafts, setSavedDrafts] = useState<FilingDraft[]>([])
  const [detailRowId, setDetailRowId] = useState<string | null>(null)
  const agencyFileRef = useRef<HTMLInputElement>(null)
  const loadSeqRef = useRef(0)
  const pendingFocusEmpIdRef = useRef<string | null>(focusTarget?.employmentId ?? null)
  const detailRow = useMemo(() => rows.find((r) => r.id === detailRowId) ?? null, [detailRowId, rows])

  useEffect(() => {
    if (!focusTarget) return
    pendingFocusEmpIdRef.current = focusTarget.employmentId
    if (focusTarget.year && focusTarget.year !== year) {
      setYear(focusTarget.year)
    } else {
      const matched = rows.find((r) => r.employmentId === focusTarget.employmentId)
      if (matched) {
        setDetailRowId(matched.id)
        pendingFocusEmpIdRef.current = null
      }
    }
  }, [focusTarget, rows, year])

  const loadFromPayroll = useCallback(
    async (targetYear: number) => {
      const seq = ++loadSeqRef.current
      setLoading(true)
      try {
        const [
          allRuns,
          leaves,
          dailyRecords,
          companyInfo,
          operations,
          attendanceMonthly,
          socialInsuranceProfiles,
          dependents,
        ] = await Promise.all([
          service.runs(),
          service.leaveCases(),
          service.dailyWorkRecords(),
          service.companyInfo(),
          service.operations(),
          service.attendance(),
          service.socialInsuranceProfiles(),
          service.dependents(),
        ])
        const yearRuns = allRuns.filter((r) => r.period.startsWith(`${targetYear}-`))
        const resultsByRun = new Map<string, Awaited<ReturnType<PayrollService['results']>>>()
        const entriesByRun = new Map<string, Awaited<ReturnType<PayrollService['entries']>>>()

        await Promise.all(
          yearRuns.map(async (run) => {
            const [res, ent] = await Promise.all([service.results(run.id), service.entries(run.id)])
            resultsByRun.set(run.id, res)
            entriesByRun.set(run.id, ent)
          }),
        )

        if (seq !== loadSeqRef.current) return

        const built = buildRemunerationDataset({
          year: targetYear,
          employees,
          runs: allRuns,
          resultsByRun,
          entriesByRun,
          leaves,
          dailyRecords,
          companyInfo,
          attendanceMonthly,
          socialInsuranceProfiles,
          dependents,
        })

        setYears(availableRemunerationYears(allRuns, currentYear))
        setRows(built.rows)
        setSummary(built.summary)
        setMeta({
          runMode: built.runMode,
          usedRunCount: built.usedRunCount,
          paidRunCount: built.paidRunCount,
          totalYearRunCount: built.totalYearRunCount,
          usedRunIds: built.usedRunIds,
        })
        setSavedDrafts(
          operations.filingDrafts.filter(
            (d) => d.kind === 'REMUNERATION' && d.period === `${targetYear}-12`,
          ),
        )

        if (pendingFocusEmpIdRef.current) {
          const hit = built.rows.find((r) => r.employmentId === pendingFocusEmpIdRef.current)
          if (hit) setDetailRowId(hit.id)
          pendingFocusEmpIdRef.current = null
        }

        if (built.rows.length === 0) {
          setMessage(`${targetYear}년에 생성된 지급 급여 자료가 없습니다. 행을 추가하거나 다른 연도를 선택하세요.`)
        } else if (built.runMode === 'PAID') {
          const stats = summarizeRemuneration(built.rows, built.summary)
          setMessage(
            `${targetYear}년 지급완료 급여 ${built.paidRunCount}개월 · ${built.rows.length}명 연동 완료 (차액 사유 확인 ${stats.verifiedDiffCount}명 · 상세 확인 요망 ${stats.needsDetailCheckCount}명 · 보험 감면/고지 이슈 ${stats.insuranceIssueRowCount}명).`,
          )
        } else {
          setMessage(
            `${targetYear}년 계산 급여 ${built.usedRunCount}개월(지급완료 전) · ${built.rows.length}명 연동 완료. 최종 신고 전 급여 지급완료 여부를 확인하세요.`,
          )
        }
      } catch (e) {
        if (seq === loadSeqRef.current) {
          setMessage((e as Error).message)
        }
      } finally {
        if (seq === loadSeqRef.current) {
          setLoading(false)
        }
      }
    },
    [currentYear, employees, service],
  )

  useEffect(() => {
    void loadFromPayroll(year)
  }, [loadFromPayroll, year])

  const totals = useMemo(() => summarizeRemuneration(rows, summary), [rows, summary])

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase()
    return rows.filter((row) => {
      const ev = evaluateRemunerationRow(row)
      if (statusFilter === '차액 사유 확인') {
        if (ev.verificationStatus !== '차액 사유 확인') return false
      } else if (statusFilter === '상세 확인 요망') {
        if (ev.verificationStatus !== '상세 확인 요망') return false
      } else if (statusFilter === '보험감면·이슈') {
        if (row.insuranceIssueCount === 0) return false
      } else if (statusFilter !== 'ALL' && ev.status !== statusFilter) {
        return false
      }
      if (!q) return true
      return [
        row['성명'],
        row.employeeNumber,
        row.organizationName,
        row['주민(외국인)등록번호'],
        row.insuranceIssueSummary,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q)
    })
  }, [rows, search, statusFilter])

  const filteredTotals = useMemo(
    () => summarizeRemuneration(filteredRows, summary),
    [filteredRows, summary],
  )

  const updateRowField = (id: string, key: RemunerationFieldKey, value: string) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, [key]: value } : r)))
  }

  const updateRowDates = (id: string, kind: 'ACQ' | 'LOSS', value: string) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r
        if (kind === 'ACQ') {
          return { ...r, '산재보험 취득일(전입일)': value, '고용보험 취득일(전입일)': value }
        }
        return { ...r, '산재보험 전보일(전출일)': value, '고용보험 전보일(전출일)': value }
      }),
    )
  }

  const updateAgencyAmount = (
    id: string,
    field: 'agencyIndustrialTotal' | 'agencyEmploymentTotal',
    raw: string | number | null,
  ) => {
    const parsed = typeof raw === 'number' || raw === null ? raw : parseAmount(raw)
    setRows((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r
        const nextInd = field === 'agencyIndustrialTotal' ? parsed : r.agencyIndustrialTotal
        const nextEmp = field === 'agencyEmploymentTotal' ? parsed : r.agencyEmploymentTotal
        return {
          ...r,
          [field]: parsed,
          agencySource: nextInd === null && nextEmp === null ? 'NONE' : 'MANUAL',
        }
      }),
    )
  }

  const applyLedgerToFiling = () => {
    setRows((prev) =>
      prev.map((r) => ({
        ...r,
        '② 산재보험 연간 보수총액(원)': r.ledgerTaxableTotal,
        '④ 고용보험 연간 보수총액(원)': r.ledgerTaxableTotal,
      })),
    )
    setMessage('급여대장 실질 보수총액을 ② 산재·④ 고용 신고 금액에 일괄 반영했습니다.')
  }

  const handleAgencyUpload = async (file: File) => {
    setLoading(true)
    setMessage('')
    try {
      const imported = await readTable(file)
      const merged = mergeAgencyRemunerationImport(rows, imported)
      setRows(merged.rows)
      setMessage(
        `공단 신고서 비교 반영 완료: 기존 급여대상 ${merged.matched}명 매칭${merged.added ? ` · 급여대장 미매칭 ${merged.added}명 추가` : ''}. 공단 기재액이 기신고 보수월액 누계와 다르면 '상세 확인 요망'으로 표시됩니다.`,
      )
    } catch (e) {
      setMessage((e as Error).message)
    } finally {
      setLoading(false)
    }
  }

  const handleOfficialImport = async (input: Record<string, unknown>[]) => {
    if (!input.length || input.some((r) => remunerationFields.some((k) => !(k in r)))) {
      throw new Error('샘플과 같은 한글 열을 사용하세요.')
    }
    setRows((prev) =>
      input.map((raw) => {
        const name = String(raw['성명'] ?? '').trim()
        const idNum = String(raw['주민(외국인)등록번호'] ?? '').trim()
        const existing = prev.find(
          (r) =>
            (idNum && String(r['주민(외국인)등록번호'] ?? '').trim() === idNum) ||
            (name && String(r['성명'] ?? '').trim() === name),
        )
        const base = existing ? { ...existing } : createBlankRemunerationRow()
        for (const k of remunerationFields) {
          base[k] = String(raw[k] ?? '')
        }
        return base
      }),
    )
    setMessage(`공식 서식 파일 ${input.length}건을 불러왔습니다.`)
  }

  const save = async () => {
    try {
      if (!rows.length) throw new Error('저장할 신고 대상자가 없습니다.')
      if (rows.some((r) => !String(r['성명'] ?? '').trim())) {
        throw new Error('성명을 입력하세요.')
      }
      const validIds = new Set(employees.map((e) => e.employmentId))
      const sourceEmployees = [...new Set(rows.map((r) => r.employmentId).filter((id) => validIds.has(id)))]
      const extras = Object.fromEntries(summaryFields.map((k) => [k, summary[k] ?? 0]))
      const draft: FilingDraft = {
        id: crypto.randomUUID(),
        kind: 'REMUNERATION',
        period: `${year}-12`,
        createdAt: new Date().toISOString(),
        ruleVersion: 'KR-22-4-20250701',
        sourceEmployees,
        sourcePayroll: meta.usedRunIds,
        rows: [
          ...rows.map((r) => {
            const ev = evaluateRemunerationRow(r)
            return {
              ...Object.fromEntries(remunerationFields.map((k) => [k, r[k] ?? ''])),
              사번: r.employeeNumber,
              급여대장_실질보수총액: r.ledgerTaxableTotal,
              공단기재_산재보수총액: r.agencyIndustrialTotal,
              공단기재_고용보수총액: r.agencyEmploymentTotal,
              대사상태: ev.status,
              차액검증: ev.verificationStatus,
              차액검증사유: ev.verificationReason,
              보험감면이슈: r.insuranceIssueSummary,
            }
          }),
          { 구분: '사업장 집계', ...extras },
        ],
        status: 'DRAFT',
        note: '2025.7.1 개정 별지 제22호의4 서식 입력 및 급여대장·공단 보수총액·감면이슈 대사 자료',
      }
      await service.saveOperation('filingDrafts', draft)
      const ops = await service.operations()
      setSavedDrafts(
        ops.filingDrafts.filter((d) => d.kind === 'REMUNERATION' && d.period === `${year}-12`),
      )
      setMessage(`${year}년 보수총액 신고·대사 자료를 저장했습니다.`)
    } catch (e) {
      setMessage((e as Error).message)
    }
  }

  const syncLabel =
    meta.runMode === 'PAID'
      ? `${year}년 지급완료 ${meta.paidRunCount}개월 연동`
      : meta.runMode === 'FALLBACK'
        ? `${year}년 급여 ${meta.usedRunCount}개월 연동`
        : `${year}년 급여 없음`

  const diffCardClass =
    totals.totalCount === 0
      ? 'remKpiCard'
      : totals.needsDetailCheckCount > 0 || totals.mismatchCount > 0
        ? 'remKpiCard hasDiff'
        : 'remKpiCard allMatched'

  const filterCount = (key: RowFilterKey) => {
    if (key === 'ALL') return totals.totalCount
    if (key === '일치') return totals.matchedCount
    if (key === '차액 발생') return totals.mismatchCount
    if (key === '차액 사유 확인') return totals.verifiedDiffCount
    if (key === '상세 확인 요망') return totals.needsDetailCheckCount
    if (key === '보험감면·이슈') return totals.insuranceIssueRowCount
    if (key === '휴직 검토') return totals.leaveReviewCount
    return totals.missingAgencyCount
  }

  return (
    <section className="remWorksheet">
      <div className="remHeaderBar">
        <div className="remTitleGroup">
          <h3>보수총액신고서 · 근로자·예술인</h3>
          <span className={`remSyncBadge${meta.runMode === 'NONE' ? ' empty' : ''}`}>
            {loading ? '연동 중…' : syncLabel}
          </span>
        </div>
        <div className="remHeaderControls">
          <NativeSelect
            aria-label="보수총액 신고연도"
            className="remYearSelect"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}년
              </option>
            ))}
          </NativeSelect>
          <Button disabled={loading} onClick={() => void loadFromPayroll(year)}>
            <RefreshCw size={14} />
            연간 급여 불러오기
          </Button>
          {onOpenReductionRates && (
            <Button onClick={onOpenReductionRates}>
              <ShieldCheck size={14} />
              감면·면제 요율표
            </Button>
          )}
          <Button onClick={() => setRows((prev) => [...prev, createBlankRemunerationRow()])}>
            <Plus size={14} />
            행 추가
          </Button>
          <Button variant="default" disabled={loading} onClick={() => void save()}>
            <Save size={14} />
            저장
          </Button>
        </div>
      </div>

      <div className="remKpiGrid">
        <div className="remKpiCard">
          <span className="remKpiLabel">신고 대상 인원</span>
          <strong className="remKpiValue">{totals.totalCount.toLocaleString()}명</strong>
          <span className="remKpiSub">
            일치 {totals.matchedCount} · 사유확인 {totals.verifiedDiffCount} · 상세확인요망{' '}
            {totals.needsDetailCheckCount}
          </span>
        </div>
        <div className="remKpiCard">
          <span className="remKpiLabel">급여대장 실질 보수총액</span>
          <strong className="remKpiValue">{totals.ledgerTaxableSum.toLocaleString()}원</strong>
          <span className="remKpiSub">
            총지급 {totals.ledgerGrossSum.toLocaleString()}원 · 비과세{' '}
            {totals.ledgerNonTaxSum.toLocaleString()}원
          </span>
        </div>
        <div className="remKpiCard">
          <span className="remKpiLabel">공단 신고서 기재 보수총액</span>
          <strong className="remKpiValue">{totals.agencyEmploymentSum.toLocaleString()}원</strong>
          <span className="remKpiSub">
            고용 기준 · 보험 감면·고지 이슈 {totals.insuranceIssueRowCount}명 연동
          </span>
        </div>
        <div className={diffCardClass}>
          <span className="remKpiLabel">급여대장 vs 공단 차액</span>
          <strong className="remKpiValue">{formatSignedWon(totals.totalEmploymentDiff)}</strong>
          <span className="remKpiSub">
            차액 {totals.mismatchCount}명 (사유확인 {totals.verifiedDiffCount} · 상세확인요망{' '}
            {totals.needsDetailCheckCount})
          </span>
        </div>
      </div>

      <div className="remUtilityBar">
        <div className="remFilterGroup">
          <Input
            aria-label="보수총액 대상자 검색"
            className="remSearchInput"
            placeholder="성명·사번·부서·감면이슈 검색"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <div className="remFilterPills" role="group" aria-label="대사 상태 필터">
            {statusFilterOptions.map((key) => (
              <Button
                key={key}
                className={`remFilterBtn${statusFilter === key ? ' active' : ''}`}
                onClick={() => setStatusFilter(key)}
              >
                {key === 'ALL' ? '전체' : key} {filterCount(key)}
              </Button>
            ))}
          </div>
        </div>
        <div className="remActionGroup">
          <Button
            disabled={loading}
            onClick={() => agencyFileRef.current?.click()}
            title="공단에서 받은 보수총액신고서 Excel/CSV/JSON을 올려 급여대장과 비교합니다."
          >
            <Upload size={14} />
            공단 신고서 비교 업로드
          </Button>
          <input
            hidden
            ref={agencyFileRef}
            type="file"
            accept=".xlsx,.csv,.json"
            aria-label="공단 보수총액신고서 비교 파일 업로드"
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.currentTarget.value = ''
              if (file) void handleAgencyUpload(file)
            }}
          />
          <Button disabled={!rows.length} onClick={applyLedgerToFiling}>
            <Wand2 size={14} />
            급여대장 금액 일괄 적용
          </Button>
          <WorkbookActions
            name={`보수총액신고서_${year}`}
            headers={[...remunerationFields]}
            rows={rows.map((r) => remunerationFields.map((k) => r[k] ?? ''))}
            onImport={handleOfficialImport}
            label="신고서 다운로드"
          />
          <a className="remPdfLink" href="./forms/remuneration-20250701.pdf" download>
            <FileDown size={14} />
            보수총액신고서 공식 원본 PDF
          </a>
        </div>
      </div>

      {message && (
        <p className="remStatusNote" role="status">
          {message}
        </p>
      )}

      <div className="remTableCard">
        <ScrollTable>
          <table className="remTable">
            <thead>
              <tr>
                <th>대상자 · 보험 이슈</th>
                <th className="num">급여대장 실질 보수총액</th>
                <th className="num">공단 기재 산재 보수총액</th>
                <th className="num">공단 기재 고용 보수총액</th>
                <th className="num">차액 · 검증 상태</th>
                <th className="num">② 산재 신고 보수총액</th>
                <th className="num">④ 고용 신고 보수총액</th>
                <th>주민(외국인)등록번호</th>
                <th className="center">① 부과구분</th>
                <th className="center">취득일</th>
                <th className="center">전보(퇴사)일</th>
                <th className="center">③ 종사지 코드</th>
                <th className="center">상세</th>
                <th className="center">삭제</th>
              </tr>
            </thead>
            <tbody>
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={14} style={{ textAlign: 'center', padding: '24px', color: '#64748b' }}>
                    표시할 보수총액 대상자가 없습니다.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => {
                  const ev = evaluateRemunerationRow(row)
                  const diffTone =
                    ev.primaryDiff === null
                      ? 'none'
                      : ev.primaryDiff === 0
                        ? 'zero'
                        : ev.primaryDiff > 0
                          ? 'pos'
                          : 'neg'
                  const rowTone =
                    ev.verificationStatus === '상세 확인 요망'
                      ? 'rowMismatch'
                      : ev.status === '휴직 검토'
                        ? 'rowLeave'
                        : ''
                  const displayBadge =
                    ev.status === '휴직 검토'
                      ? '휴직 검토'
                      : ev.verificationStatus
                  const agencyCellTone =
                    row.agencySource === 'MANUAL'
                      ? ' isEdited'
                      : row.agencySource === 'FILE'
                        ? ' isFile'
                        : ''
                  const issueTokens = row.insuranceIssueSummary
                    ? row.insuranceIssueSummary.split(' · ').filter(Boolean)
                    : []
                  return (
                    <tr key={row.id} className={rowTone}>
                      <td>
                        <div className="remEmployeeMeta">
                          {row.employmentId ? (
                            <strong className="remEmpName">{row['성명'] || '이름 없음'}</strong>
                          ) : (
                            <Input
                              aria-label={`${row.employeeNumber || '신규'} 성명`}
                              className="remCellInput remNameInput"
                              value={row['성명'] ?? ''}
                              placeholder="성명 입력"
                              onChange={(e) => updateRowField(row.id, '성명', e.target.value)}
                            />
                          )}
                          <span className="remEmployeeSub">
                            {[
                              row.employeeNumber || '수기행',
                              row.organizationName,
                              row.paidMonths > 0 ? `${row.paidMonths}개월` : '',
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </span>
                          {row.hasLeave && (
                            <span className="remLeaveTag" title={row.leaveNote}>
                              {row.leaveNote || '휴직 검토'}
                            </span>
                          )}
                          {issueTokens.length > 0 && (
                            <div
                              className="remIssueWrap"
                              title={row.ltcReductionBasisLabel || row.insuranceIssueSummary}
                            >
                              {issueTokens.map((token) => (
                                <span
                                  key={token}
                                  className={`insIssuePill ${
                                    token.includes('장기요양')
                                      ? 'notice'
                                      : token.includes('취득월') || token.includes('검토')
                                        ? 'warning'
                                        : 'info'
                                  }`}
                                >
                                  {token}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="remLedgerCell">
                        <div className="remLedgerMain">{row.ledgerTaxableTotal.toLocaleString()}원</div>
                        <div className="remLedgerSub">
                          총지급 {row.ledgerGrossTotal.toLocaleString()} · 비과세{' '}
                          {row.ledgerNonTaxTotal.toLocaleString()}
                        </div>
                      </td>
                      <td>
                        <div className="remAgencyInputWrap">
                          <CurrencyInput
                            variant="cell"
                            nullable
                            aria-label={`${row['성명'] || row.id} 공단 산재 보수총액`}
                            className={`remMoneyInput${agencyCellTone}`}
                            placeholder="공단 기재액"
                            value={row.agencyIndustrialTotal}
                            onValueChange={(v) =>
                              updateAgencyAmount(row.id, 'agencyIndustrialTotal', v)
                            }
                          />
                          <span
                            className={`remSourceTag${
                              row.agencySource === 'FILE'
                                ? ' file'
                                : row.agencySource === 'MANUAL'
                                  ? ' manual'
                                  : ''
                            }`}
                          >
                            {sourceLabel(row.agencySource)}
                          </span>
                        </div>
                      </td>
                      <td>
                        <div className="remAgencyInputWrap">
                          <CurrencyInput
                            variant="cell"
                            nullable
                            aria-label={`${row['성명'] || row.id} 공단 고용 보수총액`}
                            className={`remMoneyInput${agencyCellTone}`}
                            placeholder="공단 기재액"
                            value={row.agencyEmploymentTotal}
                            onValueChange={(v) =>
                              updateAgencyAmount(row.id, 'agencyEmploymentTotal', v)
                            }
                          />
                          <span
                            className={`remSourceTag${
                              row.agencySource === 'FILE'
                                ? ' file'
                                : row.agencySource === 'MANUAL'
                                  ? ' manual'
                                  : ''
                            }`}
                          >
                            {sourceLabel(row.agencySource)}
                          </span>
                        </div>
                      </td>
                      <td className="remDiffCell" title={ev.verificationReason}>
                        <div className={`remDiffValue ${diffTone}`}>{formatSignedWon(ev.primaryDiff)}</div>
                        <span className={`remStatusPill ${verificationPillClass(displayBadge)}`}>
                          {displayBadge}
                        </span>
                      </td>
                      <td>
                        <CurrencyInput
                          variant="cell"
                          nullable
                          aria-label={`${row['성명'] || row.id} ② 산재 신고 보수총액`}
                          className="remMoneyInput"
                          placeholder="0"
                          value={parseAmount(row['② 산재보험 연간 보수총액(원)'])}
                          onValueChange={(v) =>
                            updateRowField(
                              row.id,
                              '② 산재보험 연간 보수총액(원)',
                              v === null ? '' : String(v),
                            )
                          }
                        />
                      </td>
                      <td>
                        <CurrencyInput
                          variant="cell"
                          nullable
                          aria-label={`${row['성명'] || row.id} ④ 고용 신고 보수총액`}
                          className="remMoneyInput"
                          placeholder="0"
                          value={parseAmount(row['④ 고용보험 연간 보수총액(원)'])}
                          onValueChange={(v) =>
                            updateRowField(
                              row.id,
                              '④ 고용보험 연간 보수총액(원)',
                              v === null ? '' : String(v),
                            )
                          }
                        />
                      </td>
                      <td>
                        <Input
                          aria-label={`${row['성명'] || row.id} 주민등록번호`}
                          className="remCellInput remIdInput"
                          value={row['주민(외국인)등록번호'] ?? ''}
                          onChange={(e) =>
                            updateRowField(row.id, '주민(외국인)등록번호', e.target.value)
                          }
                        />
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <Input
                          aria-label={`${row['성명'] || row.id} 부과구분`}
                          className="remCellInput remCodeInput"
                          value={row['① 보험료 부과구분'] ?? ''}
                          onChange={(e) => updateRowField(row.id, '① 보험료 부과구분', e.target.value)}
                        />
                      </td>
                      <td>
                        <Input
                          aria-label={`${row['성명'] || row.id} 취득일`}
                          className="remCellInput remDateInput"
                          value={row['산재보험 취득일(전입일)'] ?? ''}
                          placeholder="YYYY-MM-DD"
                          onChange={(e) => updateRowDates(row.id, 'ACQ', e.target.value)}
                        />
                      </td>
                      <td>
                        <Input
                          aria-label={`${row['성명'] || row.id} 전보일`}
                          className="remCellInput remDateInput"
                          value={row['산재보험 전보일(전출일)'] ?? ''}
                          placeholder="YYYY-MM-DD"
                          onChange={(e) => updateRowDates(row.id, 'LOSS', e.target.value)}
                        />
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <Input
                          aria-label={`${row['성명'] || row.id} 종사지 코드`}
                          className="remCellInput remCodeInput"
                          value={row['③ 종사지 코드(우편번호)'] ?? ''}
                          onChange={(e) =>
                            updateRowField(row.id, '③ 종사지 코드(우편번호)', e.target.value)
                          }
                        />
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <Button
                          className={`remDetailBtn${
                            ev.verificationStatus === '상세 확인 요망' || ev.status === '차액 발생'
                              ? ' hasDiff'
                              : ''
                          }`}
                          aria-label={`${row['성명'] || '행'} 월별 비교 상세`}
                          onClick={() => setDetailRowId(row.id)}
                        >
                          <CalendarSearch size={13} />
                          월별 비교
                        </Button>
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <Button
                          aria-label={`${row['성명'] || '행'} 삭제`}
                          onClick={() =>
                            setRows((prev) =>
                              prev.length === 1
                                ? [createBlankRemunerationRow()]
                                : prev.filter((x) => x.id !== row.id),
                            )
                          }
                        >
                          <Trash2 size={14} />
                        </Button>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
            {filteredRows.length > 0 && (
              <tfoot>
                <tr>
                  <td>합계 ({filteredRows.length}명)</td>
                  <td className="num">{filteredTotals.ledgerTaxableSum.toLocaleString()}원</td>
                  <td className="num">{filteredTotals.agencyIndustrialSum.toLocaleString()}원</td>
                  <td className="num">{filteredTotals.agencyEmploymentSum.toLocaleString()}원</td>
                  <td className="num">{formatSignedWon(filteredTotals.totalEmploymentDiff)}</td>
                  <td className="num">{filteredTotals.filedIndustrialSum.toLocaleString()}원</td>
                  <td className="num">{filteredTotals.filedEmploymentSum.toLocaleString()}원</td>
                  <td colSpan={7} />
                </tr>
              </tfoot>
            )}
          </table>
        </ScrollTable>
      </div>

      <div className="remSummaryCard">
        <h4>사업장 집계</h4>
        <div className="remSummaryGrid">
          {summaryFields.map((k) => (
            <label key={k} className="remSummaryField">
              <span>{k}</span>
              <CurrencyInput
                variant="box"
                value={summary[k] ?? 0}
                onValueChange={(v) =>
                  setSummary((prev) => ({ ...prev, [k]: v ?? 0 }))
                }
              />
            </label>
          ))}
        </div>
        <div className="remTotalBar">
          <span className="remTotalItem">
            ⑨ 산재보험 합계<strong>{totals.grandIndustrialTotal.toLocaleString()}원</strong>
          </span>
          <span className="remTotalItem">
            고용보험 합계<strong>{totals.grandEmploymentTotal.toLocaleString()}원</strong>
          </span>
        </div>
      </div>

      {savedDrafts.length > 0 && (
        <details className="remDraftsBox">
          <summary>저장한 {year}년 보수총액 신고·대사 자료 ({savedDrafts.length}건)</summary>
          <div className="remDraftList">
            {savedDrafts.map((d) => (
              <span key={d.id} className="remSyncBadge empty">
                {d.createdAt.slice(0, 16).replace('T', ' ')} · {d.sourceEmployees.length}명
              </span>
            ))}
          </div>
        </details>
      )}

      {detailRow && (() => {
        const ev = evaluateRemunerationRow(detailRow)
        const causes = summarizeMonthlyDiffCauses(detailRow.monthlyBreakdown)
        const firstDiffPeriod =
          detailRow.monthlyBreakdown.find((m) => m.baseDiff !== 0 || m.insuranceIssues.issues.length > 0)
            ?.period ?? detailRow.monthlyBreakdown[detailRow.monthlyBreakdown.length - 1]?.period
        const mSum = detailRow.monthlyBreakdown.reduce(
          (acc, m) => ({
            gross: acc.gross + m.ledgerTaxable,
            base: acc.base + m.reportedBase,
            diff: acc.diff + m.baseDiff,
            np: acc.np + m.nationalPension,
            hi: acc.hi + m.healthInsurance,
            ltc: acc.ltc + m.longTermCare,
            ei: acc.ei + m.employmentInsurance,
            noticeDiff: acc.noticeDiff + m.insuranceIssues.noticeDiffTotal,
          }),
          { gross: 0, base: 0, diff: 0, np: 0, hi: 0, ltc: 0, ei: 0, noticeDiff: 0 },
        )
        return (
          <Modal className="modalBackdrop" onClose={() => setDetailRowId(null)}>
            <div
              className="modal remDetailModal"
              role="dialog"
              aria-modal="true"
              aria-label={`${detailRow['성명']} 월별 보수·보험료 비교`}
            >
              <div className="remDetailHeader">
                <div>
                  <h3>
                    {detailRow['성명']} ({detailRow.employeeNumber || '수기행'}) · {year}년 월별 보수·보험료 상세 비교
                  </h3>
                  <p>
                    {[
                      detailRow.organizationName,
                      `지급월수 ${detailRow.paidMonths}개월`,
                      detailRow['산재보험 취득일(전입일)']
                        ? `취득일 ${detailRow['산재보험 취득일(전입일)']}`
                        : '',
                      detailRow.leaveNote,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
                <div className="remModalActions">
                  {onOpenPremium && detailRow.employmentId && (
                    <Button
                      onClick={() => {
                        setDetailRowId(null)
                        onOpenPremium(detailRow.employmentId, firstDiffPeriod)
                      }}
                    >
                      개인별 보험료에서 보기
                      <ArrowUpRight size={14} />
                    </Button>
                  )}
                  {onOpenReductionRates && (
                    <Button
                      onClick={() => {
                        setDetailRowId(null)
                        onOpenReductionRates()
                      }}
                    >
                      감면·면제 요율표
                    </Button>
                  )}
                  <Button variant="outline" onClick={() => setDetailRowId(null)}>
                    닫기
                  </Button>
                </div>
              </div>

              <div className="remDetailKpis">
                <div className="remKpiCard">
                  <span className="remKpiLabel">연간 급여대장 실질 보수</span>
                  <strong className="remKpiValue">{detailRow.ledgerTaxableTotal.toLocaleString()}원</strong>
                  <span className="remKpiSub">
                    총지급 {detailRow.ledgerGrossTotal.toLocaleString()} · 비과세{' '}
                    {detailRow.ledgerNonTaxTotal.toLocaleString()}
                  </span>
                </div>
                <div className="remKpiCard">
                  <span className="remKpiLabel">공단 기재 보수총액 (산재/고용)</span>
                  <strong className="remKpiValue">
                    {(detailRow.agencyEmploymentTotal ?? 0).toLocaleString()}원
                  </strong>
                  <span className="remKpiSub">
                    산재 {(detailRow.agencyIndustrialTotal ?? 0).toLocaleString()}원 ·{' '}
                    {sourceLabel(detailRow.agencySource)}
                  </span>
                </div>
                <div
                  className={`remKpiCard${
                    ev.verificationStatus === '상세 확인 요망'
                      ? ' hasDiff'
                      : ev.verificationStatus === '일치' || ev.verificationStatus === '차액 사유 확인'
                        ? ' allMatched'
                        : ''
                  }`}
                >
                  <span className="remKpiLabel">연간 차액 · 자동 검증 판정</span>
                  <strong className="remKpiValue">{formatSignedWon(ev.primaryDiff)}</strong>
                  <span className="remKpiSub">
                    <strong>{ev.verificationStatus}</strong> ·{' '}
                    {Math.abs(ev.agencyVsReportedDiff) > 10 ? ev.verificationReason : causes.causeText}
                  </span>
                </div>
              </div>

              {(detailRow.hasLtcReduction || detailRow.insuranceIssueCount > 0) && (
                <div className="insIssueCard notice">
                  <div className="insIssueCardHead">
                    <strong>연동된 4대보험 감면·공단 고지 이슈</strong>
                    <span className="insIssuePill notice">
                      연간 공단 고지 예상 차액 {formatSignedWon(mSum.noticeDiff)}
                    </span>
                  </div>
                  <div className="insIssueCardBody">
                    {detailRow.hasLtcReduction && (
                      <div>
                        <strong>장기요양보험료 30% 경감 대상 (소득분위 무관):</strong>{' '}
                        {detailRow.ltcReductionBasisLabel}
                      </div>
                    )}
                    <div>이슈 요약: {detailRow.insuranceIssueSummary}</div>
                  </div>
                </div>
              )}

              {detailRow.monthlyBreakdown.length === 0 ? (
                <p className="remStatusNote">연동된 월별 급여 실행 내역이 없습니다. (수기 추가 또는 공단 단독 행)</p>
              ) : (() => {
                const hasAnyMonthlyIssue = detailRow.monthlyBreakdown.some(
                  (m) => m.insuranceIssues.issues.length > 0,
                )
                return (
                <ScrollTable>
                  <table className={`remTable remDetailTable${hasAnyMonthlyIssue ? '' : ' isCompactIssue'}`}>
                    <thead>
                      <tr>
                        <th className="remDetailCompactCol">귀속월</th>
                        <th className="center remDetailCompactCol">차액 검증</th>
                        <th className="num remDetailCompactCol">급여대장 과세보수</th>
                        <th className="num remDetailCompactCol">공단 기신고 보수월액</th>
                        <th className="num remDetailCompactCol">월 보수 차액</th>
                        <th className="remVerifyCol">차액 사유 검증 · 기타메모 대조</th>
                        <th className="num remDetailCompactCol">국민연금</th>
                        <th className="num remDetailCompactCol">건강·장기요양</th>
                        <th className="num remDetailCompactCol">고용보험(공제)</th>
                        <th className={`remIssueCol${hasAnyMonthlyIssue ? '' : ' center'}`}>
                          공단 고지·감면 이슈
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {detailRow.monthlyBreakdown.map((m) => (
                        <tr
                          key={m.period}
                          className={
                            m.verificationStatus === '상세 확인 요망'
                              ? 'rowMismatch'
                              : m.insuranceIssues.issues.some((i) => i.severity === 'WARNING')
                                ? 'rowLeave'
                                : ''
                          }
                        >
                          <td className="remDetailCompactCol">
                            <strong>{m.period}</strong>
                            <div className="remEmployeeSub">지급 {m.payDate}</div>
                          </td>
                          <td className="remDetailCompactCol" style={{ textAlign: 'center' }}>
                            <span
                              className={`remStatusPill ${verificationPillClass(m.verificationStatus)}`}
                            >
                              {m.verificationStatus}
                            </span>
                          </td>
                          <td className="num remDetailCompactCol" style={{ textAlign: 'right' }}>
                            <strong>{m.ledgerTaxable.toLocaleString()}원</strong>
                            <div className="remLedgerSub">비과세 {m.nonTaxable.toLocaleString()}원</div>
                          </td>
                          <td className="num remDetailCompactCol" style={{ textAlign: 'right' }}>
                            {m.reportedBase.toLocaleString()}원
                          </td>
                          <td className="num remDetailCompactCol" style={{ textAlign: 'right' }}>
                            <span
                              className={`remDiffValue ${
                                m.baseDiff === 0 ? 'zero' : m.baseDiff > 0 ? 'pos' : 'neg'
                              }`}
                            >
                              {formatSignedWon(m.baseDiff)}
                            </span>
                          </td>
                          <td className="remVerifyCell">
                            <div className="remVerifyMain">{m.verificationDetail}</div>
                            <div className="remMemoSub">근태 기타메모: {m.attendanceMemo}</div>
                            {m.entryMemo && (
                              <div className="remMemoSub">급여메모: {m.entryMemo}</div>
                            )}
                          </td>
                          <td className="num remDetailCompactCol" style={{ textAlign: 'right' }}>
                            {m.nationalPension.toLocaleString()}원
                          </td>
                          <td className="num remDetailCompactCol" style={{ textAlign: 'right' }}>
                            {m.healthInsurance.toLocaleString()}원
                            <div className="remLedgerSub">
                              장기 {m.longTermCare.toLocaleString()}원
                              {m.insuranceIssues.hasLtcReduction && m.longTermCare > 0
                                ? ` (공단30%감면 ${m.insuranceIssues.expectedAgencyNotice.longTermCare.toLocaleString()}원)`
                                : ''}
                            </div>
                          </td>
                          <td className="num remDetailCompactCol" style={{ textAlign: 'right' }}>
                            {m.employmentInsurance.toLocaleString()}원
                          </td>
                          <td className="remIssueCol">
                            {m.insuranceIssues.issues.length === 0 ? (
                              <span className="insIssuePill ok">정상</span>
                            ) : (
                              <div className="insRedBadgeList">
                                {m.insuranceIssues.issues.map((iss) => (
                                  <div key={iss.code}>
                                    <span className={`insIssuePill ${iss.severity.toLowerCase()}`}>
                                      {iss.shortBadge}
                                      {iss.expectedNoticeDiff !== 0
                                        ? ` (${formatSignedWon(iss.expectedNoticeDiff)})`
                                        : ''}
                                    </span>
                                    <div className="remMemoSub">{iss.detail}</div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr>
                        <td className="remDetailCompactCol">연간 합계</td>
                        <td className="remDetailCompactCol" />
                        <td className="num remDetailCompactCol">{mSum.gross.toLocaleString()}원</td>
                        <td className="num remDetailCompactCol">{mSum.base.toLocaleString()}원</td>
                        <td className="num remDetailCompactCol">{formatSignedWon(mSum.diff)}</td>
                        <td className="remVerifyCell" />
                        <td className="num remDetailCompactCol">{mSum.np.toLocaleString()}원</td>
                        <td className="num remDetailCompactCol">{(mSum.hi + mSum.ltc).toLocaleString()}원</td>
                        <td className="num remDetailCompactCol">{mSum.ei.toLocaleString()}원</td>
                        <td className="remIssueCol">고지차액 {formatSignedWon(mSum.noticeDiff)}</td>
                      </tr>
                    </tfoot>
                  </table>
                </ScrollTable>
                )
              })()}
            </div>
          </Modal>
        )
      })()}
    </section>
  )
}
