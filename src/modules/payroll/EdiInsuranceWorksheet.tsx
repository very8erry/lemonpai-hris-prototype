import { useEffect, useMemo, useRef, useState } from 'react'
import { Download, Upload, FileDown, UserRoundPlus, Plus, Save, Trash2, House, Search, History, FileEdit } from 'lucide-react'
import type { EmployeeView, PayrollEntry, PayrollRun } from '../../domain/types'
import type { PayrollService } from './payrollService'
import type { FilingDraft } from '../operations/operations'
import { Button } from '../../components/ui/button'
import { Input } from '../../components/ui/input'
import { NativeSelect } from '../../components/ui/native-select'
import { MonthPicker } from '../../components/MonthPicker'
import { ScrollTable } from '../../components/ScrollTable'
import { seoulDate } from './companyInfo'
import { ediFields, emptyEdi, exportEdi, readEdi, type EdiKind, type EdiRow } from './ediFiling'
import { nextCalendarDay } from './filingWorksheet'

interface ReportedRecord {
  key: string
  employmentId: string
  employeeNumber: string
  name: string
  organizationName: string
  eventDate: string
  statusKind: 'SAVED' | 'EXISTING' | 'PERIOD_TARGET'
  statusLabel: string
  reportedPeriod: string
  employmentBase: number | string
  healthBase: number | string
  occupationCode: string
  sourceRow?: EdiRow
}

export function EdiInsuranceWorksheet({
  kind,
  employees,
  runs,
  service,
}: {
  kind: EdiKind
  employees: EmployeeView[]
  runs: PayrollRun[]
  service: PayrollService
}) {
  const [period, setPeriod] = useState(seoulDate().slice(0, 7))
  const [rows, setRows] = useState<EdiRow[]>([emptyEdi(kind)])
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [drafts, setDrafts] = useState<FilingDraft[]>([])
  const [viewMode, setViewMode] = useState<'EDIT' | 'REPORTED'>('EDIT')
  const [scopeFilter, setScopeFilter] = useState<'ALL' | 'PERIOD'>('ALL')
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'SAVED' | 'EXISTING' | 'PERIOD_TARGET'>('ALL')
  const [query, setQuery] = useState('')
  const [allEntries, setAllEntries] = useState<PayrollEntry[]>([])
  const [companyMeta, setCompanyMeta] = useState<{ name: string; telephone: string; occupationCode: string }>({
    name: '',
    telephone: '',
    occupationCode: '',
  })
  const upload = useRef<HTMLInputElement>(null)
  const fields = ediFields(kind)
  const title = kind === 'ACQUISITION' ? '자격취득신고서' : '자격상실신고서'
  const dateLabel = kind === 'ACQUISITION' ? '취득일(입사일)' : '상실일(퇴사익일)'

  useEffect(() => {
    void service.operations().then((o) =>
      setDrafts(o.filingDrafts.filter((d) => d.kind === kind && d.ruleVersion === 'NHIS-EDI-v078')),
    )
    void service.companyInfo().then((c) =>
      setCompanyMeta({ name: c.name, telephone: c.telephone, occupationCode: c.occupationCode }),
    )
  }, [kind, service])

  useEffect(() => {
    let alive = true
    const latestRun = [...runs].sort((a, b) => b.period.localeCompare(a.period))[0]
    if (!latestRun) {
      setAllEntries([])
      return
    }
    void service
      .entries(latestRun.id)
      .then((list) => {
        if (alive) setAllEntries(list)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [runs, service])

  const entryByEmp = useMemo(() => new Map(allEntries.map((e) => [e.employmentId, e])), [allEntries])

  const reportedRecords = useMemo<ReportedRecord[]>(() => {
    const map = new Map<string, ReportedRecord>()
    const empById = new Map(employees.map((e) => [e.employmentId, e]))
    const empByName = new Map(employees.map((e) => [e.name, e]))

    // 1. Saved EDI drafts (actual filed history in this workspace)
    for (const draft of [...drafts].sort((a, b) => b.createdAt.localeCompare(a.createdAt))) {
      for (const raw of draft.rows) {
        const empId = String(raw.employeeId ?? '')
        const name = String(raw.c1 ?? '').trim()
        if (!name && !empId) continue
        const emp = (empId ? empById.get(empId) : undefined) ?? empByName.get(name)
        const key = emp?.employmentId ?? `${draft.period}-${name}`
        if (map.has(key)) continue
        const rawDate = kind === 'ACQUISITION' ? String(raw.c9 ?? '') : String(raw.c4 ?? '')
        const formattedDate =
          rawDate.length === 8
            ? `${rawDate.slice(0, 4)}-${rawDate.slice(4, 6)}-${rawDate.slice(6, 8)}`
            : kind === 'ACQUISITION'
              ? (emp?.hireDate ?? '')
              : emp?.terminationDate
                ? nextCalendarDay(emp.terminationDate)
                : ''
        map.set(key, {
          key,
          employmentId: emp?.employmentId ?? '',
          employeeNumber: emp?.employeeNumber ?? '신고이력',
          name: name || emp?.name || '',
          organizationName: emp?.organizationName ?? '',
          eventDate: formattedDate,
          statusKind: 'SAVED',
          statusLabel: `기신고 저장 (${draft.period})`,
          reportedPeriod: draft.period,
          employmentBase: kind === 'ACQUISITION' ? (raw.c26 ?? '') : '',
          healthBase: kind === 'ACQUISITION' ? (raw.c14 ?? '') : '',
          occupationCode: kind === 'ACQUISITION' ? String(raw.c22 ?? emp?.occupationCode ?? '') : '',
          sourceRow: { ...raw },
        })
      }
    }

    // 2. Existing employees in HR Master who already acquired or lost eligibility
    const periodEnd = `${period}-31`
    for (const e of employees) {
      if (map.has(e.employmentId)) continue
      const isPeriodTarget =
        kind === 'ACQUISITION' ? e.hireDate.startsWith(period) : !!e.terminationDate?.startsWith(period)
      const isExisting =
        kind === 'ACQUISITION' ? e.hireDate <= periodEnd : !!e.terminationDate
      if (!isPeriodTarget && !isExisting) continue
      const entry = entryByEmp.get(e.employmentId)
      const eventDate =
        kind === 'ACQUISITION'
          ? e.hireDate
          : e.terminationDate
            ? nextCalendarDay(e.terminationDate)
            : ''
      map.set(e.employmentId, {
        key: e.employmentId,
        employmentId: e.employmentId,
        employeeNumber: e.employeeNumber,
        name: e.name,
        organizationName: e.organizationName,
        eventDate,
        statusKind: isPeriodTarget ? 'PERIOD_TARGET' : 'EXISTING',
        statusLabel: isPeriodTarget
          ? kind === 'ACQUISITION'
            ? '당월 취득 대상'
            : '당월 상실 대상'
          : kind === 'ACQUISITION'
            ? '기취득(재직·기존)'
            : '기상실(퇴사 이력)',
        reportedPeriod: eventDate.slice(0, 7),
        employmentBase: entry?.employmentInsuranceBaseMonthly ?? '',
        healthBase: entry?.healthBaseMonthly ?? '',
        occupationCode: e.occupationCode ?? companyMeta.occupationCode ?? '',
      })
    }

    return [...map.values()].sort((a, b) => b.eventDate.localeCompare(a.eventDate) || a.employeeNumber.localeCompare(b.employeeNumber))
  }, [companyMeta.occupationCode, drafts, employees, entryByEmp, kind, period])

  const filteredReported = useMemo(() => {
    const q = query.trim().toLowerCase()
    return reportedRecords.filter((rec) => {
      if (scopeFilter === 'PERIOD' && rec.reportedPeriod !== period) return false
      if (statusFilter !== 'ALL' && rec.statusKind !== statusFilter) return false
      if (!q) return true
      return [rec.name, rec.employeeNumber, rec.organizationName, rec.occupationCode, rec.statusLabel]
        .join(' ')
        .toLowerCase()
        .includes(q)
    })
  }, [period, query, reportedRecords, scopeFilter, statusFilter])

  const act = async (fn: () => Promise<void>) => {
    setBusy(true)
    setMessage('')
    try {
      await fn()
    } catch (e) {
      setMessage((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const buildRowFromEmployee = (e: EmployeeView, entry?: PayrollEntry): EdiRow => {
    const r = emptyEdi(kind)
    const date = (kind === 'ACQUISITION' ? e.hireDate : nextCalendarDay(e.terminationDate!)).replaceAll('-', '')
    r.employeeId = e.employmentId
    r.c0 = 'YYYY'
    r.c1 = e.name
    if (kind === 'ACQUISITION') {
      r.c5 = '2'
      r.c6 = entry?.pensionBaseMonthly ?? ''
      r.c7 = '2'
      r.c8 = ''
      r.c9 = date
      r.c10 = '0'
      r.c11 = '0'
      r.c12 = '000'
      r.c13 = companyMeta.name
      r.c14 = entry?.healthBaseMonthly ?? ''
      r.c16 = date
      r.c18 = '2'
      for (const k of [21, 30]) r['c' + k] = date
      for (const k of [22, 31]) r['c' + k] = e.occupationCode ?? companyMeta.occupationCode
      for (const k of [26, 35]) r['c' + k] = entry?.employmentInsuranceBaseMonthly ?? ''
      for (const k of [24, 33]) r['c' + k] = e.employmentType === 'CONTRACT' ? '1' : '2'
    } else {
      r.c3 = companyMeta.telephone
      for (const k of [4, 7, 16, 19]) r['c' + k] = date
      r.c6 = '2'
      r.c11 = '0'
      r.c14 = e.departureReasonCode ?? ''
      r.c15 = e.departureReason ?? ''
    }
    return r
  }

  const autoLoad = async () => {
    const company = await service.companyInfo()
    const selected = employees.filter((e) =>
      kind === 'ACQUISITION' ? e.hireDate.startsWith(period) : e.terminationDate?.startsWith(period),
    )
    const entries = (await Promise.all(runs.filter((r) => r.period === period).map((r) => service.entries(r.id)))).flat()
    const existing = rows.filter((r) => r.c1)
    const additions = selected
      .filter((e) => !existing.some((r) => r.employeeId === e.employmentId))
      .map((e) => {
        const entry = entries.find((x) => x.employmentId === e.employmentId)
        const r = buildRowFromEmployee(e, entry)
        if (kind === 'ACQUISITION') r.c13 = company.name
        else r.c3 = company.telephone
        return r
      })
    setRows([...existing, ...additions].length ? [...existing, ...additions] : [emptyEdi(kind)])
    setMessage(`${period} ${additions.length}명 불러옴 · 미확인 식별번호·신고부호·보수총액은 직접 입력`)
  }

  const loadReportedToEditor = (rec: ReportedRecord) => {
    const emp = employees.find((e) => e.employmentId === rec.employmentId)
    const nextRow = rec.sourceRow
      ? { ...rec.sourceRow }
      : emp
        ? buildRowFromEmployee(emp, entryByEmp.get(emp.employmentId))
        : null
    if (!nextRow) return
    setRows((prev) => {
      const filled = prev.filter((r) => r.c1)
      if (rec.employmentId && filled.some((r) => r.employeeId === rec.employmentId)) {
        return filled
      }
      return [...filled, nextRow]
    })
    setViewMode('EDIT')
    setMessage(`${rec.name} (${rec.statusLabel}) 정보를 신고서 작성 표에 불러왔습니다.`)
  }

  return (
    <section>
      <div className="dashboardHeading">
        <h3>{title}</h3>
        <div className="toolbar">
          <Button
            variant={viewMode === 'EDIT' ? 'default' : 'outline'}
            aria-pressed={viewMode === 'EDIT'}
            onClick={() => setViewMode('EDIT')}
          >
            <FileEdit size={14} />
            신고서 작성
          </Button>
          <Button
            variant={viewMode === 'REPORTED' ? 'default' : 'outline'}
            aria-pressed={viewMode === 'REPORTED'}
            onClick={() => setViewMode('REPORTED')}
          >
            <History size={14} />
            기신고자 조회 ({reportedRecords.length}명)
          </Button>
          <MonthPicker
            value={period}
            onChange={(e) => {
              if (
                viewMode === 'EDIT' &&
                rows.some((r) => r.c1) &&
                !window.confirm('입력 중인 목록을 비우고 조회월을 변경하시겠습니까?')
              )
                return
              setPeriod(e.target.value)
              if (viewMode === 'EDIT') setRows([emptyEdi(kind)])
            }}
          />
          {viewMode === 'EDIT' && (
            <>
              <Button disabled={busy} onClick={() => void act(autoLoad)}>
                <UserRoundPlus />
                자동으로 불러오기
              </Button>
              <Button onClick={() => setRows([...rows, emptyEdi(kind)])}>
                <Plus />
                행 추가
              </Button>
            </>
          )}
        </div>
      </div>

      {viewMode === 'EDIT' ? (
        <>
          <div className="toolbar">
            <Button disabled={busy} onClick={() => void act(() => exportEdi(kind, rows.filter((r) => r.c1)))}>
              <Download />
              목록 다운로드
            </Button>
            <Button disabled={busy} onClick={() => upload.current?.click()}>
              <Upload />
              목록 업로드
            </Button>
            <Button disabled={busy} onClick={() => void act(() => exportEdi(kind, [], true))}>
              <FileDown />
              샘플 다운로드
            </Button>
            <Button
              disabled={busy}
              onClick={() =>
                void act(async () => {
                  const filled = rows.filter((r) => r.c1)
                  if (!filled.length) throw new Error('성명을 입력하세요.')
                  const draft: FilingDraft = {
                    id: crypto.randomUUID(),
                    kind,
                    period,
                    createdAt: new Date().toISOString(),
                    ruleVersion: 'NHIS-EDI-v078',
                    sourceEmployees: filled.map((r) => String(r.employeeId ?? '')).filter(Boolean),
                    sourcePayroll: [],
                    rows: filled,
                    status: 'DRAFT',
                    note: '건강보험 EDI 통합 자격 신고 입력자료',
                  }
                  await service.saveOperation('filingDrafts', draft)
                  setDrafts(
                    (await service.operations()).filingDrafts.filter(
                      (d) => d.kind === kind && d.ruleVersion === 'NHIS-EDI-v078',
                    ),
                  )
                  setMessage('저장했습니다.')
                })
              }
            >
              <Save />
              저장
            </Button>
            <a
              className="siteIcon"
              href="https://edi.nhis.or.kr/"
              target="_blank"
              rel="noreferrer"
              aria-label="건강보험 EDI 홈페이지"
              title="건강보험 EDI 홈페이지 열기 (인터넷 연결 필요)"
            >
              <House />
            </a>
            <input
              hidden
              type="file"
              ref={upload}
              accept=".xlsx"
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.currentTarget.value = ''
                if (file)
                  void act(async () => {
                    setRows(await readEdi(file, kind))
                    setMessage('목록을 불러왔습니다.')
                  })
              }}
            />
          </div>
          {message && <p role="status">{message}</p>}
          <ScrollTable>
            <table>
              <thead>
                <tr>
                  {fields.map((c) => (
                    <th key={c.key}>{c.label}</th>
                  ))}
                  <th>삭제</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i}>
                    {fields.map((c) => (
                      <td key={c.key}>
                        <Input
                          aria-label={`${i + 1}행 ${c.label}`}
                          value={r[c.key] ?? ''}
                          onChange={(e) =>
                            setRows((v) =>
                              v.map((x, j) => (i === j ? { ...x, [c.key]: e.target.value } : x)),
                            )
                          }
                        />
                      </td>
                    ))}
                    <td>
                      <Button
                        aria-label={`${r.c1 || i + 1} 신고행 삭제`}
                        onClick={() =>
                          setRows((v) => (v.length === 1 ? [emptyEdi(kind)] : v.filter((_, j) => j !== i)))
                        }
                      >
                        <Trash2 />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollTable>
          <details>
            <summary>저장한 입력자료</summary>
            {drafts
              .filter((d) => d.period === period)
              .map((d) => (
                <Button key={d.id} onClick={() => setRows(d.rows)}>
                  {d.createdAt.slice(0, 16)} · {d.rows.length}명
                </Button>
              ))}
          </details>
        </>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div className="toolbar" style={{ flexWrap: 'wrap', gap: '8px' }}>
            <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
              <Search size={14} style={{ position: 'absolute', left: 10, color: '#64748b' }} />
              <Input
                aria-label="기신고자 검색"
                placeholder="성명·사번·부서·직종코드"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                style={{ paddingLeft: 30, width: 220 }}
              />
            </div>
            <NativeSelect
              aria-label="조회 기간 범위"
              value={scopeFilter}
              onChange={(e) => setScopeFilter(e.target.value as 'ALL' | 'PERIOD')}
              style={{ width: 150 }}
            >
              <option value="ALL">전체 기간</option>
              <option value="PERIOD">선택월 ({period})</option>
            </NativeSelect>
            <NativeSelect
              aria-label="신고 상태 필터"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'ALL' | 'SAVED' | 'EXISTING' | 'PERIOD_TARGET')
              }
              style={{ width: 165 }}
            >
              <option value="ALL">모든 상태</option>
              <option value="SAVED">저장된 기신고</option>
              <option value="EXISTING">기존 {kind === 'ACQUISITION' ? '취득자' : '상실자'}</option>
              <option value="PERIOD_TARGET">당월 대상</option>
            </NativeSelect>
            <span style={{ fontSize: 12.5, color: '#64748b' }}>
              조회 결과 <strong>{filteredReported.length}명</strong> (저장된 기신고 이력 및 인사원장 기준)
            </span>
          </div>
          {message && <p role="status">{message}</p>}
          <ScrollTable>
            <table>
              <thead>
                <tr>
                  <th>신고 구분</th>
                  <th>사번</th>
                  <th>성명</th>
                  <th>소속</th>
                  <th>{dateLabel}</th>
                  <th>신고 상태</th>
                  <th>보수월액(고용/건강)</th>
                  <th>직종코드</th>
                  <th>작업</th>
                </tr>
              </thead>
              <tbody>
                {filteredReported.length === 0 ? (
                  <tr>
                    <td colSpan={9} style={{ textAlign: 'center', padding: 20, color: '#64748b' }}>
                      조건에 맞는 기신고 대상자가 없습니다.
                    </td>
                  </tr>
                ) : (
                  filteredReported.map((rec) => (
                    <tr key={rec.key}>
                      <td>{kind === 'ACQUISITION' ? '자격취득' : '자격상실'}</td>
                      <td>{rec.employeeNumber}</td>
                      <td>
                        <strong>{rec.name}</strong>
                      </td>
                      <td>{rec.organizationName || '—'}</td>
                      <td>{rec.eventDate || '—'}</td>
                      <td>
                        <span
                          className={`status ${
                            rec.statusKind === 'SAVED'
                              ? 'active'
                              : rec.statusKind === 'PERIOD_TARGET'
                                ? 'leave'
                                : 'terminated'
                          }`}
                        >
                          {rec.statusLabel}
                        </span>
                      </td>
                      <td>
                        {rec.employmentBase || rec.healthBase
                          ? `${Number(rec.employmentBase || 0).toLocaleString()} / ${Number(rec.healthBase || 0).toLocaleString()}원`
                          : '—'}
                      </td>
                      <td>{rec.occupationCode || '—'}</td>
                      <td>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => loadReportedToEditor(rec)}
                        >
                          신고서에 불러오기
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </ScrollTable>
        </div>
      )}
    </section>
  )
}
