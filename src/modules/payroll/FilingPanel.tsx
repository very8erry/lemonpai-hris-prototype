import { ArrowUpRight, House, SearchCheck, ShieldCheck } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type {
  Dependent,
  EmployeeView,
  LeaveCase,
  PayrollRun,
  SocialInsuranceProfile,
} from '../../domain/types'
import type { PayrollService } from './payrollService'
import { WithholdingChecklist } from './WithholdingChecklist'
import { NativeSelect } from '../../components/ui/native-select'
import { Button } from '../../components/ui/button'
import { Input } from '../../components/ui/input'
import { Modal } from '../../components/ui/modal'
import { DownloadActions } from '../../components/DownloadActions'
import { ScrollTable } from '../../components/ScrollTable'
import { payrollColumns, type PayrollRow } from './payrollColumns'
import { WithholdingEditor } from './WithholdingEditor'
import { ManualLedger, type LedgerColumn } from './ManualLedger'
import {
  evaluateEmployeeInsuranceIssues,
  type EmployeeInsuranceIssueSummary,
} from './insuranceReductions'
import {
  buildRemunerationDataset,
  evaluateRemunerationRow,
  formatSignedWon,
  type EvaluatedRemunerationRow,
  type RemunerationRow,
} from './remunerationReconciliation'

type PremiumIssueFilter = 'ALL' | 'INSURANCE_ISSUE' | 'LTC_REDUCTION' | 'REMUNERATION_DIFF'

interface LinkedInsuranceRow {
  row: PayrollRow
  issueSummary: EmployeeInsuranceIssueSummary
  remunerationRow: RemunerationRow | null
  remunerationEval: EvaluatedRemunerationRow | null
}

function verificationClass(status: string): string {
  if (status === '일치') return 'match'
  if (status === '차액 사유 확인') return 'verified'
  if (status === '상세 확인 요망') return 'check'
  if (status === '휴직 검토') return 'leave'
  return 'missing'
}

export function FilingPanel({
  runs,
  service,
  insurance = false,
  employees = [],
  focusTarget,
  onOpenRemuneration,
  onOpenReductionRates,
}: {
  runs: PayrollRun[]
  service: PayrollService
  insurance?: boolean
  employees?: EmployeeView[]
  focusTarget?: { employmentId: string; period?: string; seq: number } | null
  onOpenRemuneration?: (employmentId: string, year?: number) => void
  onOpenReductionRates?: () => void
}) {
  const [destination, setDestination] = useState(insurance ? 'nhis' : 'hometax')
  const [id, setId] = useState(runs[0]?.id ?? '')
  const [rows, setRows] = useState<PayrollRow[]>([])
  const [error, setError] = useState('')
  const [form, setForm] = useState(false)
  const [reconcile, setReconcile] = useState(false)

  // Insurance-mode linkage state (개인별 보험료 ↔ 보수총액 ↔ 감면·면제)
  const [profiles, setProfiles] = useState<SocialInsuranceProfile[]>([])
  const [dependents, setDependents] = useState<Dependent[]>([])
  const [leaves, setLeaves] = useState<LeaveCase[]>([])
  const [remunerationByEmp, setRemunerationByEmp] = useState<Map<string, RemunerationRow>>(new Map())
  const [remYearLoaded, setRemYearLoaded] = useState<number | null>(null)
  const [search, setSearch] = useState('')
  const [issueFilter, setIssueFilter] = useState<PremiumIssueFilter>('ALL')
  const [detailEmpId, setDetailEmpId] = useState<string | null>(null)
  const pendingFocusEmpIdRef = useRef<string | null>(focusTarget?.employmentId ?? null)

  useEffect(() => {
    setDestination(insurance ? 'nhis' : 'hometax')
  }, [insurance])

  useEffect(() => {
    if (!id && runs[0]?.id) setId(runs[0].id)
  }, [id, runs])

  useEffect(() => {
    if (!insurance || !focusTarget) return
    pendingFocusEmpIdRef.current = focusTarget.employmentId
    if (focusTarget.period) {
      const targetRun = runs.find((r) => r.period === focusTarget.period)
      if (targetRun && targetRun.id !== id) {
        setId(targetRun.id)
        return
      }
    }
    setDetailEmpId(focusTarget.employmentId)
    pendingFocusEmpIdRef.current = null
  }, [focusTarget, id, insurance, runs])

  const selected = runs.find((r) => r.id === id)
  const selectedYear = selected ? Number(selected.period.slice(0, 4)) : null

  const refresh = async () => {
    const [run, entries, results] = await Promise.all([
      service.run(id),
      service.entries(id),
      service.results(id),
    ])
    setRows(
      run
        ? entries.map((entry) => ({
            run,
            entry,
            result: results.find((r) => r.employmentId === entry.employmentId) ?? null,
          }))
        : [],
    )
    if (pendingFocusEmpIdRef.current) {
      setDetailEmpId(pendingFocusEmpIdRef.current)
      pendingFocusEmpIdRef.current = null
    }
  }

  useEffect(() => {
    if (id) void refresh().catch((e) => setError((e as Error).message))
    else setRows([])
  }, [id, service])

  // Load insurance profiles + annual remuneration reconciliation when insurance=true
  useEffect(() => {
    if (!insurance) return
    let active = true
    void (async () => {
      const [siProfiles, deps, leaveList, attMonthly, companyInfo, dailyRecs] = await Promise.all([
        service.socialInsuranceProfiles(),
        service.dependents(),
        service.leaveCases(),
        service.attendance(),
        service.companyInfo(),
        service.dailyWorkRecords(),
      ])
      if (!active) return
      setProfiles(siProfiles)
      setDependents(deps)
      setLeaves(leaveList)

      const targetYear = selectedYear
      if (!targetYear) {
        setRemunerationByEmp(new Map())
        setRemYearLoaded(null)
        return
      }
      const yearRuns = runs.filter((r) => r.period.startsWith(`${targetYear}-`))
      const resultsByRun = new Map<string, Awaited<ReturnType<PayrollService['results']>>>()
      const entriesByRun = new Map<string, Awaited<ReturnType<PayrollService['entries']>>>()
      await Promise.all(
        yearRuns.map(async (run) => {
          const [res, ent] = await Promise.all([service.results(run.id), service.entries(run.id)])
          resultsByRun.set(run.id, res)
          entriesByRun.set(run.id, ent)
        }),
      )
      if (!active) return
      const ds = buildRemunerationDataset({
        year: targetYear,
        employees,
        runs,
        resultsByRun,
        entriesByRun,
        leaves: leaveList,
        dailyRecords: dailyRecs,
        companyInfo,
        attendanceMonthly: attMonthly,
        socialInsuranceProfiles: siProfiles,
        dependents: deps,
      })
      setRemunerationByEmp(new Map(ds.rows.map((r) => [r.employmentId, r])))
      setRemYearLoaded(targetYear)
    })().catch((e) => {
      if (active) setError((e as Error).message)
    })
    return () => {
      active = false
    }
  }, [employees, insurance, runs, selectedYear, service])

  const destinations = insurance
    ? [
        ['nps', '국민연금공단'],
        ['nhis', '건강보험공단'],
        ['comwel', '근로복지공단'],
      ]
    : [
        ['hometax', '원천세(홈택스)'],
        ['wetax', '지방소득세(위택스)'],
      ]

  const included: Record<string, string[]> = {
    hometax: ['총지급', '과세급여', '비과세급여', '소득세'],
    wetax: ['소득세', '지방소득세'],
    nps: ['연금기준소득', '국민연금'],
    nhis: ['건강보수월액', '건강보험', '장기요양'],
    comwel: ['고용보수월액', '고용보험'],
  }

  const columns = payrollColumns.filter((c, i) => i < 8 || included[destination]?.includes(c.label))
  const links: Record<string, string> = {
    hometax: 'https://www.hometax.go.kr/',
    wetax: 'https://www.wetax.go.kr/',
    nps: 'https://edi.nps.or.kr/',
    nhis: 'https://edi.nhis.or.kr/',
    comwel: 'https://total.comwel.or.kr/',
  }

  const empMap = useMemo(() => new Map(employees.map((e) => [e.employmentId, e])), [employees])
  const profileMap = useMemo(() => {
    const map = new Map<string, SocialInsuranceProfile>()
    for (const p of profiles) {
      const prev = map.get(p.employmentId)
      if (!prev || p.effectiveStartDate >= prev.effectiveStartDate) {
        map.set(p.employmentId, p)
      }
    }
    return map
  }, [profiles])

  const linkedRows = useMemo<LinkedInsuranceRow[]>(() => {
    if (!insurance) return []
    return rows.map((row) => {
      const emp = empMap.get(row.entry.employmentId)
      const issueSummary = evaluateEmployeeInsuranceIssues({
        employee: emp,
        employmentId: row.entry.employmentId,
        employeeNumber: row.entry.employeeNumberSnapshot,
        employeeName: row.entry.employeeNameSnapshot,
        period: row.run.period,
        profile: profileMap.get(row.entry.employmentId),
        dependents,
        leaves,
        entry: row.entry,
        result: row.result,
      })
      const remRow = remunerationByEmp.get(row.entry.employmentId) ?? null
      const remEval = remRow ? evaluateRemunerationRow(remRow) : null
      return {
        row,
        issueSummary,
        remunerationRow: remRow,
        remunerationEval: remEval,
      }
    })
  }, [dependents, empMap, insurance, leaves, profileMap, remunerationByEmp, rows])

  const filteredLinkedRows = useMemo(() => {
    if (!insurance) return []
    const q = search.trim().toLowerCase()
    return linkedRows.filter((item) => {
      if (issueFilter === 'INSURANCE_ISSUE' && item.issueSummary.issues.length === 0) return false
      if (issueFilter === 'LTC_REDUCTION' && !item.issueSummary.hasLtcReduction) return false
      if (
        issueFilter === 'REMUNERATION_DIFF' &&
        (!item.remunerationEval || item.remunerationEval.status === '일치')
      ) {
        return false
      }
      if (!q) return true
      return [
        item.row.entry.employeeNameSnapshot,
        item.row.entry.employeeNumberSnapshot,
        item.row.entry.organizationNameSnapshot,
        item.issueSummary.primarySummary,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q)
    })
  }, [insurance, issueFilter, linkedRows, search])

  const insuranceStats = useMemo(() => {
    let issueCount = 0
    let ltcCount = 0
    let ltcMonthlyDiff = 0
    let remDiffCount = 0
    let remNeedsCheckCount = 0
    for (const item of linkedRows) {
      if (item.issueSummary.issues.length > 0) issueCount += 1
      if (item.issueSummary.hasLtcReduction) {
        ltcCount += 1
        const ltcIssue = item.issueSummary.issues.find((i) => i.code === 'LTC_REDUCTION_30')
        ltcMonthlyDiff += ltcIssue?.expectedNoticeDiff ?? 0
      }
      if (item.remunerationEval && item.remunerationEval.status !== '일치') {
        remDiffCount += 1
        if (item.remunerationEval.verificationStatus === '상세 확인 요망') {
          remNeedsCheckCount += 1
        }
      }
    }
    return { issueCount, ltcCount, ltcMonthlyDiff, remDiffCount, remNeedsCheckCount }
  }, [linkedRows])

  const detailItem = useMemo(
    () => (detailEmpId ? linkedRows.find((x) => x.row.entry.employmentId === detailEmpId) ?? null : null),
    [detailEmpId, linkedRows],
  )

  // Non-insurance mode (원천세 신고) — preserved cleanly
  if (!insurance) {
    const values = rows.map((r) => columns.map((c) => c.read(r)))
    const results = rows.flatMap((r) => (r.result ? [r.result] : []))
    const existing = selected
      ? {
          id: selected.id,
          period: selected.period,
          payPeriod: selected.payDate.slice(0, 7),
          incomeName: '상용근로소득',
          incomeCode: 'A01',
          headcount: results.length,
          grossPay: results.reduce((s, r) => s + r.grossPay, 0),
          incomeTax: results.reduce((s, r) => s + r.incomeTax, 0),
          localIncomeTax: results.reduce((s, r) => s + r.localIncomeTax, 0),
          note: '',
          ...selected.filingFormOverrides,
        }
      : null
    type Reconciliation = NonNullable<typeof existing>
    const ledgerColumns: LedgerColumn<Reconciliation>[] = [
      { label: '귀속연월', key: 'period', identity: true },
      { label: '지급연월', key: 'payPeriod', identity: true },
      { label: '소득구분', key: 'incomeName', type: 'text' },
      { label: '코드', key: 'incomeCode', type: 'text' },
      { label: '인원', key: 'headcount', type: 'number' },
      { label: '총지급액 대사', key: 'grossPay', type: 'number' },
      { label: '소득세', key: 'incomeTax', type: 'number' },
      { label: '지방소득세', key: 'localIncomeTax', type: 'number' },
      { label: '검토사항', key: 'note', type: 'text' },
    ]

    return (
      <>
        <div className="moduleTabs">
          {destinations.map(([key, label]) => (
            <Button
              key={key}
              className={destination === key ? 'active' : ''}
              onClick={() => {
                setDestination(key)
                setReconcile(false)
              }}
            >
              {label}
            </Button>
          ))}
        </div>
        <div className="filingToolbar">
          <NativeSelect aria-label="신고 급여월" value={id} onChange={(e) => setId(e.target.value)}>
            {runs.map((r) => (
              <option key={r.id} value={r.id}>
                {r.period}
              </option>
            ))}
          </NativeSelect>
          <DownloadActions
            name={destinations.find(([k]) => k === destination)?.[1].replace(/ · /g, '_') + '_자료'}
            headers={columns.map((c) => c.label)}
            rows={values}
            label="자료다운로드"
          />
          {destination === 'hometax' && (
            <>
              <Button disabled={!selected} onClick={() => setForm(true)}>
                원천징수이행상황신고서 작성
              </Button>
              <Button onClick={() => setReconcile((v) => !v)}>원천징수이행상황신고자료 대사</Button>
            </>
          )}
          <a
            className="siteIcon"
            title="신고처 홈페이지"
            aria-label="신고처 홈페이지"
            href={links[destination]}
            target="_blank"
            rel="noreferrer"
          >
            <House size={18} />
          </a>
        </div>
        {selected && (
          <WithholdingChecklist
            key={destination + '-' + selected.period}
            period={selected.period}
            destination={destination}
            service={service}
          />
        )}
        {error && <p role="alert">{error}</p>}
        {reconcile && existing ? (
          <ManualLedger
            title="원천징수이행상황신고자료 대사"
            rows={[existing]}
            columns={ledgerColumns}
            onSave={async (data, reason) => {
              await service.saveFilingForm(id, data[0], reason)
              await refresh()
            }}
          />
        ) : (
          <ScrollTable>
            <table>
              <thead>
                <tr>
                  {columns.map((c) => (
                    <th key={c.label}>{c.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {values.map((r, i) => (
                  <tr key={rows[i].entry.id}>
                    {r.map((v, j) => (
                      <td key={j}>{typeof v === 'number' ? v.toLocaleString('ko-KR') : v || '—'}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollTable>
        )}
        {form && selected && (
          <WithholdingEditor
            key={selected.id}
            run={selected}
            service={service}
            onClose={() => setForm(false)}
          />
        )}
      </>
    )
  }

  // Insurance mode (개인별 보험료 · 보수총액·감면 연동)
  const agencyExpectedForDestination = (item: LinkedInsuranceRow) => {
    const exp = item.issueSummary.expectedAgencyNotice
    const act = item.issueSummary.payrollDeductions
    if (destination === 'nps') {
      return {
        label: `${exp.nationalPension.toLocaleString()}원`,
        diff: exp.nationalPension - act.nationalPension,
      }
    }
    if (destination === 'nhis') {
      const expTotal = exp.healthInsurance + exp.longTermCare
      const actTotal = act.healthInsurance + act.longTermCare
      return {
        label: `건보 ${exp.healthInsurance.toLocaleString()} / 요양 ${exp.longTermCare.toLocaleString()}`,
        diff: expTotal - actTotal,
      }
    }
    return {
      label: `${exp.employmentInsurance.toLocaleString()}원`,
      diff: exp.employmentInsurance - act.employmentInsurance,
    }
  }

  const exportHeaders = [
    ...columns.map((c) => c.label),
    '공단 예상 고지(감면반영)',
    '공단 고지 차액',
    '보험 감면·고지 이슈',
    '연간 보수총액 대사 상태',
    '연간 보수총액 차액',
  ]
  const exportRows = filteredLinkedRows.map((item) => {
    const exp = agencyExpectedForDestination(item)
    return [
      ...columns.map((c) => c.read(item.row)),
      exp.label,
      exp.diff,
      item.issueSummary.primarySummary,
      item.remunerationEval?.verificationStatus ?? '미집계',
      item.remunerationEval?.primaryDiff ?? 0,
    ]
  })

  return (
    <div className="insPremiumWrap">
      <div className="moduleTabs">
        {destinations.map(([key, label]) => (
          <Button
            key={key}
            className={destination === key ? 'active' : ''}
            onClick={() => setDestination(key)}
          >
            {label}
          </Button>
        ))}
      </div>

      <div className="insRedKpiGrid">
        <div className="insRedKpiCard">
          <span className="insRedKpiLabel">조회 대상 인원 ({selected?.period ?? '급여월'})</span>
          <strong className="insRedKpiValue">{linkedRows.length.toLocaleString()}명</strong>
          <span className="insRedKpiSub">
            {destinations.find(([k]) => k === destination)?.[1]} 기준 · 필터 {filteredLinkedRows.length}명
          </span>
        </div>
        <div className="insRedKpiCard">
          <span className="insRedKpiLabel">당월 보험 감면·고지 이슈</span>
          <strong className="insRedKpiValue">{insuranceStats.issueCount}명</strong>
          <span className="insRedKpiSub">장기요양감면·육아휴직·취득월 선공제 등</span>
        </div>
        <div className="insRedKpiCard">
          <span className="insRedKpiLabel">장기요양 30% 감면 (소득분위 무관)</span>
          <strong className="insRedKpiValue">{insuranceStats.ltcCount}명</strong>
          <span className="insRedKpiSub">
            공단 경감 월 고지차액 {formatSignedWon(insuranceStats.ltcMonthlyDiff)}
          </span>
        </div>
        <div className="insRedKpiCard">
          <span className="insRedKpiLabel">
            보수총액 연동 ({remYearLoaded ?? selectedYear ?? '-'}년)
          </span>
          <strong className="insRedKpiValue">차액·검토 {insuranceStats.remDiffCount}명</strong>
          <span className="insRedKpiSub">
            상세 확인 요망 {insuranceStats.remNeedsCheckCount}명 · 클릭 시 월별 상세 이동
          </span>
        </div>
      </div>

      <div className="insPremiumToolbar">
        <div className="insPremiumLeft">
          <NativeSelect
            aria-label="신고 급여월"
            className="insPremiumSelect"
            value={id}
            onChange={(e) => setId(e.target.value)}
          >
            {runs.map((r) => (
              <option key={r.id} value={r.id}>
                {r.period}
              </option>
            ))}
          </NativeSelect>
          <Input
            aria-label="개인별 보험료 대상자 검색"
            className="insPremiumSearch"
            placeholder="성명·사번·부서·이슈 검색"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <div className="remFilterPills" role="group" aria-label="개인별 보험료 이슈 필터">
            {(
              [
                ['ALL', `전체 ${linkedRows.length}`],
                ['INSURANCE_ISSUE', `감면·고지 이슈 ${insuranceStats.issueCount}`],
                ['LTC_REDUCTION', `장기요양 30% 감면 ${insuranceStats.ltcCount}`],
                ['REMUNERATION_DIFF', `보수총액 차액·검토 ${insuranceStats.remDiffCount}`],
              ] as const
            ).map(([k, label]) => (
              <Button
                key={k}
                className={`remFilterBtn${issueFilter === k ? ' active' : ''}`}
                onClick={() => setIssueFilter(k)}
              >
                {label}
              </Button>
            ))}
          </div>
        </div>
        <div className="insPremiumRight">
          {onOpenReductionRates && (
            <Button onClick={onOpenReductionRates}>
              <ShieldCheck size={14} />
              감면·면제 요율표
            </Button>
          )}
          <DownloadActions
            name={destinations.find(([k]) => k === destination)?.[1].replace(/ · /g, '_') + '_자료'}
            headers={exportHeaders}
            rows={exportRows}
            label="자료다운로드"
          />
          <a
            className="siteIcon"
            title="신고처 홈페이지"
            aria-label="신고처 홈페이지"
            href={links[destination]}
            target="_blank"
            rel="noreferrer"
          >
            <House size={18} />
          </a>
        </div>
      </div>

      {error && <p role="alert">{error}</p>}

      <ScrollTable>
        <table>
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c.label}>{c.label}</th>
              ))}
              <th>공단 예상 고지 (감면 반영)</th>
              <th>보험 감면·고지 이슈</th>
              <th>보수총액 연동 ({remYearLoaded ?? selectedYear ?? '-'}년)</th>
              <th>상세</th>
            </tr>
          </thead>
          <tbody>
            {filteredLinkedRows.length === 0 ? (
              <tr>
                <td colSpan={columns.length + 4} style={{ textAlign: 'center', padding: '22px', color: '#64748b' }}>
                  조회 조건에 해당하는 개인별 보험료 내역이 없습니다.
                </td>
              </tr>
            ) : (
              filteredLinkedRows.map((item) => {
                const exp = agencyExpectedForDestination(item)
                const remEv = item.remunerationEval
                const remBadge =
                  !remEv
                    ? '미집계'
                    : remEv.status === '휴직 검토'
                      ? '휴직 검토'
                      : remEv.verificationStatus
                return (
                  <tr
                    key={item.row.entry.id}
                    className={
                      item.issueSummary.issues.some((i) => i.severity === 'WARNING')
                        ? 'rowMismatch'
                        : item.issueSummary.hasLtcReduction
                          ? 'insRedRowFocus'
                          : ''
                    }
                  >
                    {columns.map((c) => {
                      const v = c.read(item.row)
                      return (
                        <td key={c.label}>
                          {typeof v === 'number' ? v.toLocaleString('ko-KR') : v || '—'}
                        </td>
                      )
                    })}
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <div>{exp.label}</div>
                      {exp.diff !== 0 && (
                        <div className={`remDiffValue ${exp.diff < 0 ? 'neg' : 'pos'}`}>
                          차액 {formatSignedWon(exp.diff)}
                        </div>
                      )}
                    </td>
                    <td>
                      {item.issueSummary.issues.length === 0 ? (
                        <span className="insIssuePill ok">정상</span>
                      ) : (
                        <div className="insRedBadgeList">
                          {item.issueSummary.issues.map((iss) => (
                            <span
                              key={iss.code}
                              className={`insIssuePill ${iss.severity.toLowerCase()}`}
                              title={`${iss.incomeDecileNote} · ${iss.detail}`}
                            >
                              {iss.shortBadge}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <span className={`remStatusPill ${verificationClass(remBadge)}`}>{remBadge}</span>
                      {remEv && remEv.primaryDiff !== null && remEv.primaryDiff !== 0 && (
                        <div className="remMemoSub">연간 {formatSignedWon(remEv.primaryDiff)}</div>
                      )}
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <Button
                        className="remDetailBtn"
                        aria-label={`${item.row.entry.employeeNameSnapshot} 보험·보수총액 이슈 상세`}
                        onClick={() => setDetailEmpId(item.row.entry.employmentId)}
                      >
                        <SearchCheck size={13} />
                        이슈·보수 상세
                      </Button>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </ScrollTable>

      {detailItem && (
        <Modal className="modalBackdrop" onClose={() => setDetailEmpId(null)}>
          <div
            className="modal insDetailModal"
            role="dialog"
            aria-modal="true"
            aria-label={`${detailItem.row.entry.employeeNameSnapshot} 개인별 보험료·보수총액 이슈 상세`}
          >
            <div className="remDetailHeader">
              <div>
                <h3>
                  {detailItem.row.entry.employeeNameSnapshot} ({detailItem.row.entry.employeeNumberSnapshot}) ·{' '}
                  {detailItem.row.run.period} 개인별 보험료·보수총액 연동 상세
                </h3>
                <p>
                  {detailItem.row.entry.organizationNameSnapshot} · 입사 {detailItem.row.entry.hireDateSnapshot}
                  {detailItem.row.entry.terminationDateSnapshot
                    ? ` · 퇴사 ${detailItem.row.entry.terminationDateSnapshot}`
                    : ''}
                </p>
              </div>
              <div className="remModalActions">
                {onOpenRemuneration && (
                  <Button
                    onClick={() => {
                      const empId = detailItem.row.entry.employmentId
                      const y = Number(detailItem.row.run.period.slice(0, 4))
                      setDetailEmpId(null)
                      onOpenRemuneration(empId, y)
                    }}
                  >
                    보수총액 월별 상세 보기
                    <ArrowUpRight size={14} />
                  </Button>
                )}
                {onOpenReductionRates && (
                  <Button
                    onClick={() => {
                      setDetailEmpId(null)
                      onOpenReductionRates()
                    }}
                  >
                    감면·면제 요율표
                  </Button>
                )}
                <Button variant="outline" onClick={() => setDetailEmpId(null)}>
                  닫기
                </Button>
              </div>
            </div>

            <div className="insRedSection">
              <div className="insRedSectionHead">
                <h4>1. 당월({detailItem.row.run.period}) 급여 공제 vs 공단 고지 예상액</h4>
                <span className="insRedSectionMeta">
                  총 고지 차액 {formatSignedWon(detailItem.issueSummary.noticeDiffTotal)}
                </span>
              </div>
              <ScrollTable>
                <table className="insRedTable compact">
                  <thead>
                    <tr>
                      <th>보험 구분</th>
                      <th>급여 공제액 (원장)</th>
                      <th>공단 예상 고지액 (감면·원칙 반영)</th>
                      <th>차액 (공단 − 급여)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(
                      [
                        [
                          '국민연금',
                          detailItem.issueSummary.payrollDeductions.nationalPension,
                          detailItem.issueSummary.expectedAgencyNotice.nationalPension,
                        ],
                        [
                          '건강보험',
                          detailItem.issueSummary.payrollDeductions.healthInsurance,
                          detailItem.issueSummary.expectedAgencyNotice.healthInsurance,
                        ],
                        [
                          '장기요양보험',
                          detailItem.issueSummary.payrollDeductions.longTermCare,
                          detailItem.issueSummary.expectedAgencyNotice.longTermCare,
                        ],
                        [
                          '고용보험',
                          detailItem.issueSummary.payrollDeductions.employmentInsurance,
                          detailItem.issueSummary.expectedAgencyNotice.employmentInsurance,
                        ],
                      ] as const
                    ).map(([label, pay, exp]) => {
                      const diff = exp - pay
                      return (
                        <tr key={label}>
                          <td><strong>{label}</strong></td>
                          <td>{pay.toLocaleString()}원</td>
                          <td>{exp.toLocaleString()}원</td>
                          <td>
                            <span className={`remDiffValue ${diff === 0 ? 'zero' : diff < 0 ? 'neg' : 'pos'}`}>
                              {formatSignedWon(diff)}
                            </span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </ScrollTable>
            </div>

            <div className="insRedSection">
              <div className="insRedSectionHead">
                <h4>2. 적용 보험 감면·면제·고지 이슈 ({detailItem.issueSummary.issues.length}건)</h4>
                {detailItem.issueSummary.hasLtcReduction && (
                  <span className="insRedDecilePill unrelated">장기요양감면: 소득분위 무관</span>
                )}
              </div>
              {detailItem.issueSummary.issues.length === 0 ? (
                <p className="remStatusNote">당월 적용된 감면·면제 또는 공단 고지 차이 이슈가 없습니다.</p>
              ) : (
                <div className="insIssueCardList">
                  {detailItem.issueSummary.issues.map((iss) => (
                    <div key={iss.code} className={`insIssueCard ${iss.severity.toLowerCase()}`}>
                      <div className="insIssueCardHead">
                        <strong>{iss.title}</strong>
                        <span className="insRedRatePill">{iss.reductionRateLabel}</span>
                      </div>
                      <div className="insIssueCardMeta">
                        법적 근거: {iss.legalBasis} · 소득분위 기준: {iss.incomeDecileNote}
                      </div>
                      <div className="insIssueCardBody">{iss.detail}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="insRedSection">
              <div className="insRedSectionHead">
                <h4>
                  3. {remYearLoaded ?? selectedYear}년 보수총액 대사 연동 결과
                </h4>
                {detailItem.remunerationEval && (
                  <span
                    className={`remStatusPill ${verificationClass(
                      detailItem.remunerationEval.verificationStatus,
                    )}`}
                  >
                    {detailItem.remunerationEval.verificationStatus}
                  </span>
                )}
              </div>
              {detailItem.remunerationRow && detailItem.remunerationEval ? (
                <div className="insIssueCard">
                  <div className="insIssueCardHead">
                    <span>
                      연간 급여대장 과세보수{' '}
                      <strong>{detailItem.remunerationRow.ledgerTaxableTotal.toLocaleString()}원</strong> vs
                      공단 기재{' '}
                      <strong>
                        {(detailItem.remunerationRow.agencyEmploymentTotal ?? 0).toLocaleString()}원
                      </strong>
                    </span>
                    <strong
                      className={`remDiffValue ${
                        (detailItem.remunerationEval.primaryDiff ?? 0) === 0
                          ? 'zero'
                          : (detailItem.remunerationEval.primaryDiff ?? 0) < 0
                            ? 'neg'
                            : 'pos'
                      }`}
                    >
                      연간 차액 {formatSignedWon(detailItem.remunerationEval.primaryDiff)}
                    </strong>
                  </div>
                  <div className="insIssueCardBody">
                    {detailItem.remunerationEval.verificationReason}
                  </div>
                </div>
              ) : (
                <p className="remStatusNote">해당 연도 보수총액 연동 데이터가 아직 집계되지 않았습니다.</p>
              )}
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
