import {DailyPayment} from './DailyPayment'
import {DailyStatement} from './DailyStatement'
import { FileDown } from 'lucide-react'
import { InsuranceQualificationFields } from '../core-hr/InsuranceQualificationFields'
import { Modal } from '../../components/ui/modal'
import { NativeSelect } from '../../components/ui/native-select'
import { CurrencyInput } from '../../components/ui/CurrencyInput'
import { Input } from '../../components/ui/input'
import { Button } from '../../components/ui/button'
import { ScrollTable } from '../../components/ScrollTable'
import { seoulDate } from './companyInfo'
import { buildBlankWorkReport, buildWorkReport, downloadFile } from './workReport'
import { DownloadActions } from '../../components/DownloadActions'
import { useEffect, useState, useRef } from 'react'
import type {
  DailyWorkRecord,
  DailyWorker,
  DailyWorkerInput,
  Organization,
  PayrollItemMaster,
} from '../../domain/types'
import { PayrollService } from './payrollService'
import { clockHours } from '../attendance/timeRules'
import { calculateDailyWorkRecord } from './dailyWorkerRules'
import { readTable } from '../attendance/attendanceFiles'
import {
  dailyWorkerHeaders,
  dailyWorkerValues,
  parseDailyWorkerRoster,
} from './dailyWorkerFiles'
import { dailyHeaders, dailyValues, dailyAllowanceLabels, parseDailyRows } from './dailyFiles'
import {
  comwelDepartureCodes,
  comwelNationalityCodes,
  comwelStayQualificationCodes,
  normalizeStayCode,
} from '../operations/comwelCodes'
import { occupationDictionary } from '../operations/occupationDictionary'

const won = new Intl.NumberFormat('ko-KR')
const money = (v: number) => `${won.format(Math.round(v))}원`
const today = () => seoulDate()

export function DailyWorkerPage({
  service,
  organizations,
  onNotice,
}: {
  service: PayrollService
  organizations: Organization[]
  onNotice: (m: string) => void
}) {
  const [fileError, setFileError] = useState('')
  const [fileBusy, setFileBusy] = useState(false)
  const [payment,setPayment]=useState<DailyWorker>()
  const [statement,setStatement]=useState<{worker:DailyWorker;rows:DailyWorkRecord[];company:string}>()
  async function showStatement(worker:DailyWorker,rows:DailyWorkRecord[]){
    try{
      const dates=new Set(rows.filter(r=>r.dailyWorkerId===worker.id&&r.payDate).map(r=>r.payDate))
      const group=records.filter(r=>r.dailyWorkerId===worker.id&&dates.has(r.payDate))
      setStatement({worker,rows:group,company:(await service.companyInfo()).name})
    }
    catch(err){setFileError((err as Error).message)}
  }
  const [recordsView, setRecordsView] = useState(false)
  const masterUpload = useRef<HTMLInputElement>(null)
  const recordsUpload = useRef<HTMLInputElement>(null)
  const [items, setItems] = useState<PayrollItemMaster[]>([])
  const [workers, setWorkers] = useState<DailyWorker[]>([])
  const [records, setRecords] = useState<DailyWorkRecord[]>([])
  const [page, setPage] = useState(0)
  const [query,setQuery]=useState('')
  const [orgId,setOrgId]=useState('ALL')
  const [from,setFrom]=useState(seoulDate().slice(0,7)+'-01')
  const [to,setTo]=useState(()=>{const month=seoulDate().slice(0,7);return `${month}-${new Date(Number(month.slice(0,4)),Number(month.slice(5)),0).getDate()}`})
  const [applied,setApplied]=useState<{from:string;to:string}|null>(()=>({from:seoulDate().slice(0,7)+'-01',to:(()=>{const month=seoulDate().slice(0,7);return `${month}-${new Date(Number(month.slice(0,4)),Number(month.slice(5)),0).getDate()}`})()}))
  const [closed, setClosed] = useState<Record<string, string>>({})
  const reportMonth = applied?.to.slice(0, 7) ?? to.slice(0, 7)
  const [workerOpen, setWorkerOpen] = useState(false)
  const [editWorker, setEditWorker] = useState<DailyWorker | null>(null)
  const [recordWorker, setRecordWorker] = useState<DailyWorker | null>(null)

  const refresh = async () => {
    setItems(await service.itemMasters())
    setWorkers(await service.dailyWorkers())
    setRecords(await service.dailyWorkRecords())
    setClosed(await service.dailyClosedPeriods())
  }

  useEffect(() => {
    void refresh()
  }, [])

  const filtered = workers.filter(
    (w) =>
      (orgId === 'ALL' || w.organizationId === orgId) &&
      `${w.workerNameSnapshot} ${w.workerNumber} ${w.job} ${w.nationalityCode ?? '100'}`
        .toLowerCase()
        .includes(query.toLowerCase()),
  )
  const visibleWorkers = applied
    ? filtered.filter(
        (w) => w.startDate <= applied.to && (!w.endDate || w.endDate >= applied.from),
      )
    : []
  const filteredRecords = records.filter(
    (r) =>
      filtered.some((w) => w.id === r.dailyWorkerId) &&
      applied &&
      r.workDate >= applied.from &&
      r.workDate <= applied.to,
  )
  const monthRecords = records.filter((r) => r.workDate.startsWith(reportMonth))
  const confirmedMonthCount = monthRecords.filter((r) => Boolean(r.confirmedAt)).length

  useEffect(() => setPage(0), [applied, query, orgId])

  const fileAct = async (fn: () => Promise<unknown>) => {
    setFileBusy(true)
    setFileError('')
    try {
      await fn()
    } catch (e) {
      setFileError((e as Error).message)
    } finally {
      setFileBusy(false)
    }
  }

  const loadReportTemplate = async () => {
    const response = await fetch(new URL('work-report-template.xlsx', document.baseURI))
    if (!response.ok) throw new Error('근로복지공단 신고 원본 양식을 불러올 수 없습니다.')
    return response.arrayBuffer()
  }

  return (
    <section>
      {payment&&<DailyPayment worker={payment} rows={filteredRecords.filter(r=>r.dailyWorkerId===payment.id&&!r.payDate&&!closed[r.workDate.slice(0,7)])}
        close={()=>setPayment(undefined)} save={async(rows,date)=>{await service.registerDailyPayment(rows,date);await refresh()}}/>}
      {statement&&<DailyStatement {...statement} close={()=>setStatement(undefined)}/>}
      <div className="pageTitle">
        <div>
          <h2>일용직</h2>
        </div>
        <Button className="primary" onClick={() => setWorkerOpen(true)}>
          + 일용직 등록
        </Button>
      </div>
      <div className="filters dailyFilters">
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="성명, 번호, 직무, 국적코드 검색"
        />
        <NativeSelect value={orgId} onChange={(e) => setOrgId(e.target.value)}>
          <option value="ALL">전체 조직</option>
          {organizations
            .filter((o) => o.type === 'TEAM')
            .map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
        </NativeSelect>
        <Input
          aria-label="조회 시작일"
          type="date"
          value={from}
          onChange={(e) => setFrom(e.target.value)}
        />
        <Input
          aria-label="조회 종료일"
          type="date"
          value={to}
          onChange={(e) => setTo(e.target.value)}
        />
        <Button
          onClick={() => {
            if (!from || !to || from > to) {
              setFileError('조회 기간을 확인하세요.')
              return
            }
            setApplied({ from, to })
            setFileError('')
          }}
        >
          조회
        </Button>
      </div>
      <div className="moduleTabs">
        <Button className={!recordsView ? 'active' : ''} onClick={() => setRecordsView(false)}>
          일용직 목록
        </Button>
        <Button className={recordsView ? 'active' : ''} onClick={() => setRecordsView(true)}>
          근무·수당 목록
        </Button>
      </div>
      <div className="payrollActions dailyActions">
        <Button
          disabled={fileBusy || !applied || !filteredRecords.some((r) => !r.confirmedAt)}
          onClick={() =>
            void fileAct(async () => {
              const pendingIds = filteredRecords.filter((r) => !r.confirmedAt).map((r) => r.id)
              await service.confirmRecords('daily', pendingIds)
              await refresh()
              onNotice(`신고자료 ${pendingIds.length}건을 확정했습니다.`)
            })
          }
        >
          신고자료 확정
        </Button>
        <Button
          disabled={
            fileBusy ||
            !!closed[reportMonth] ||
            !monthRecords.length ||
            monthRecords.some((r) => !r.confirmedAt)
          }
          onClick={() =>
            void fileAct(async () => {
              await service.closeDaily(reportMonth)
              await refresh()
              onNotice(`${reportMonth} 일용직 신고자료를 마감했습니다.`)
            })
          }
        >
          {closed[reportMonth] ? '마감 완료' : '마감'}
        </Button>
        <Button
          className="primary"
          disabled={fileBusy || !applied}
          title={`${reportMonth} 확정 신고자료 ${confirmedMonthCount}건 공단 양식 자동 작성`}
          onClick={() =>
            void fileAct(async () => {
              const [template, company] = await Promise.all([
                loadReportTemplate(),
                service.companyInfo(),
              ])
              const data = await buildWorkReport(
                template,
                workers,
                records,
                reportMonth,
                company,
                { confirmedOnly: true },
              )
              downloadFile(
                data as unknown as BlobPart,
                `근로내용확인신고서_${reportMonth}.xlsx`,
                'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
              )
              onNotice(
                `${reportMonth} 확정 신고자료(${confirmedMonthCount}건) 기준 공단 업로드용 근로내용확인신고서를 내려받았습니다.`,
              )
            })
          }
        >
          근로내용확인신고 내보내기
        </Button>
        <Button
          type="button"
          disabled={fileBusy}
          title="근로내용확인신고서와 동일한 공단 배부 엑셀 양식(하단 작성란 빈칸)"
          onClick={() =>
            void fileAct(async () => {
              const template = await loadReportTemplate()
              const blank = await buildBlankWorkReport(template)
              downloadFile(
                blank as unknown as BlobPart,
                '근로내용확인신고서_샘플.xlsx',
                'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
              )
              onNotice('수기 작성용 근로내용확인신고서 빈칸 샘플(공단 양식)을 내려받았습니다.')
            })
          }
        >
          <FileDown size={15} />
          샘플 다운로드
        </Button>
        <DownloadActions
          hideSample
          name={recordsView ? '일용직_근무수당' : '일용직_목록'}
          headers={recordsView ? dailyHeaders : dailyWorkerHeaders}
          rows={
            recordsView
              ? filteredRecords.map((r) =>
                  dailyValues(workers.find((w) => w.id === r.dailyWorkerId)!, r),
                )
              : visibleWorkers.map((w) =>
                  dailyWorkerValues(
                    w,
                    records,
                    organizations,
                    applied?.from ?? '9999-12-31',
                    applied?.to ?? '0000-01-01',
                  ),
                )
          }
          label={recordsView ? '근무·수당 목록 다운로드' : '일용직 목록 다운로드'}
        />
        <Button
          disabled={fileBusy}
          onClick={() =>
            recordsView ? recordsUpload.current?.click() : masterUpload.current?.click()
          }
        >
          {recordsView ? '근무·수당 목록 업로드' : '일용직 목록 업로드'}
        </Button>
      </div>
      <input
        ref={masterUpload}
        hidden
        type="file"
        accept=".xlsx,.json,.csv"
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.currentTarget.value = ''
          if (f)
            void fileAct(async () => {
              const { updated, created } = parseDailyWorkerRoster(
                await readTable(f),
                workers,
                organizations,
              )
              if (updated.length) await service.saveDailyWorkers(updated)
              for (const item of created) await service.createDailyWorker(item)
              await refresh()
              onNotice(
                `일용직 목록 파일(수정 ${updated.length}명, 신규 ${created.length}명)을 반영했습니다.`,
              )
            })
        }}
      />
      <input
        ref={recordsUpload}
        hidden
        type="file"
        accept=".xlsx,.json,.csv"
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.currentTarget.value = ''
          if (f)
            void fileAct(async () => {
              const data = await readTable(f)
              if (!data.length) throw new Error('일용직 근무·수당 자료가 없습니다.')
              if (data.some((r) => !workers.some((w) => w.workerNumber === String(r['번호']))))
                throw new Error('등록된 일용직 번호를 확인하세요.')
              const parsed = workers.flatMap((w) => {
                const group = data.filter((r) => String(r['번호']) === w.workerNumber)
                return group.length
                  ? parseDailyRows(
                      group,
                      w,
                      records.filter((r) => r.dailyWorkerId === w.id),
                    )
                  : []
              })
              await service.saveDailyWorkRecords(parsed)
              await refresh()
              onNotice('일용직 근무·수당 변경값을 반영했습니다.')
            })
        }}
      />
      <p className="sectionNote">
        {reportMonth} 귀속 근무기록 {monthRecords.length}건 중 확정 {confirmedMonthCount}건 ·{' '}
        <strong>근로내용확인신고 내보내기</strong>는 확정된 신고자료를 근로복지공단 전자신고용 엑셀
        양식으로 자동 작성하며, <strong>샘플 다운로드</strong>는 동일한 공단 양식의 빈칸 서식을
        내려받습니다. <strong>일용직 목록 다운로드·업로드</strong>는 현재 화면 명단과 동일한 양식을
        사용합니다.
      </p>
      {fileError && <p role="alert">{fileError}</p>}
      {recordsView && (
        <div className="payrollActions">
          <Button disabled={page === 0} onClick={() => setPage(page - 1)}>
            이전
          </Button>
          <span>
            {page + 1} / {Math.max(1, Math.ceil(filteredRecords.length / 100))} 페이지 ·{' '}
            {filteredRecords.length}건
          </span>
          <Button
            disabled={(page + 1) * 100 >= filteredRecords.length}
            onClick={() => setPage(page + 1)}
          >
            다음
          </Button>
        </div>
      )}
      {recordsView ? (
        <ScrollTable>
          <table>
            <thead>
              <tr>
                <th>급여명세서</th>
                {dailyHeaders.map((h) => (
                  <th key={h}>{h}</th>
                ))}
                <th>관리</th>
              </tr>
            </thead>
            <tbody>
              {filteredRecords.slice(page * 100, (page + 1) * 100).map((r) => (
                <tr
                  className={r.confirmedAt ? 'confirmedRow' : ''}
                  key={r.id}
                  onClick={() =>
                    setRecordWorker(workers.find((w) => w.id === r.dailyWorkerId)!)
                  }
                >
                  <td onClick={e=>e.stopPropagation()}><div className="inlineActions">{r.payDate?<><span>{r.payDate}</span><Button variant="outline" onClick={()=>void showStatement(workers.find(w=>w.id===r.dailyWorkerId)!,[r])}>명세서 보기</Button></>:<Button variant="outline" disabled={!!closed[r.workDate.slice(0,7)]} onClick={()=>setPayment(workers.find(w=>w.id===r.dailyWorkerId))}>지급일 등록</Button>}</div></td>
                  {dailyValues(workers.find((w) => w.id === r.dailyWorkerId)!, r).map((v, i) => (
                    <td key={dailyHeaders[i]}>
                      {typeof v === 'number' ? v.toLocaleString('ko-KR') : v || '—'}
                    </td>
                  ))}
                  <td>
                    {r.confirmedAt ? (
                      <span className="confirmedMark">확정</span>
                    ) : (
                      <>
                        {!r.payDate&&<Button>근무·수당 수기 입력</Button>}
                        <Button
                          onClick={(e) => {
                            e.stopPropagation()
                            if (
                              window.confirm(
                                '확정 후 근무·수당을 수정할 수 없습니다. 확정하시겠습니까?',
                              )
                            )
                              void fileAct(async () => {
                                await service.confirmRecords('daily', [r.id])
                                await refresh()
                              })
                          }}
                        >
                          신고자료 확정
                        </Button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollTable>
      ) : (
        <ScrollTable>
          <table>
            <thead>
              <tr>
                <th>급여명세서</th>
                {dailyWorkerHeaders.map((h) => (
                  <th key={h}>{h}</th>
                ))}
                <th>관리</th>
              </tr>
            </thead>
            <tbody>
              {visibleWorkers.map((w) => (
                <tr key={w.id} onClick={() => setRecordWorker(w)}>
                  <td onClick={e=>e.stopPropagation()}><div className="inlineActions">
                    <Button variant="outline" disabled={!filteredRecords.some(r=>r.dailyWorkerId===w.id&&!r.payDate&&!closed[r.workDate.slice(0,7)])} onClick={()=>setPayment(w)}>지급일 등록</Button>
                    <Button variant="outline" disabled={!filteredRecords.some(r=>r.dailyWorkerId===w.id&&r.payDate)} onClick={()=>void showStatement(w,filteredRecords)}>명세서 보기</Button>
                  </div></td>
                  {dailyWorkerValues(
                    w,
                    records,
                    organizations,
                    applied?.from ?? '9999-12-31',
                    applied?.to ?? '0000-01-01',
                  ).map((v, i) => (
                    <td key={dailyWorkerHeaders[i]}>
                      {typeof v === 'number' ? v.toLocaleString('ko-KR') : v || '—'}
                    </td>
                  ))}
                  <td onClick={(e) => e.stopPropagation()}>
                    <div className="inlineActions">
                      <Button className="linkButton" onClick={() => setEditWorker(w)}>
                        정보 수기 수정
                      </Button>
                      <Button
                        className="linkButton dangerText"
                        onClick={() => {
                          if (
                            window.confirm(
                              `${w.workerNameSnapshot} 정보를 삭제할까요? 근무기록도 삭제됩니다.`,
                            )
                          )
                            void service
                              .deleteDailyWorker(w.id)
                              .then(refresh)
                              .then(() => onNotice('일용직을 삭제했습니다.'))
                        }}
                      >
                        삭제
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollTable>
      )}
      {workerOpen && (
        <DailyWorkerModal
          organizations={organizations}
          onClose={() => setWorkerOpen(false)}
          onSave={async (input) => {
            await service.createDailyWorker(input)
            await refresh()
            setWorkerOpen(false)
            onNotice('일용직을 등록했습니다.')
          }}
        />
      )}
      {editWorker && (
        <DailyWorkerEditModal
          worker={editWorker}
          organizations={organizations}
          onClose={() => setEditWorker(null)}
          onSave={async (worker) => {
            await service.saveDailyWorker(worker)
            await refresh()
            setEditWorker(null)
            onNotice('일용직 정보를 수정했습니다.')
          }}
        />
      )}
      {recordWorker && (
        <DailyRecordModal
          items={items}
          worker={recordWorker}
          rows={records.filter((r) => r.dailyWorkerId === recordWorker.id)}
          onClose={() => setRecordWorker(null)}
          onSave={async (row) => {
            await service.saveDailyWorkRecord(row)
            await refresh()
            onNotice('일용 근무기록을 저장했습니다.')
          }}
          onImport={async (data) => {
            await service.saveDailyWorkRecords(
              parseDailyRows(
                data,
                recordWorker,
                records.filter((r) => r.dailyWorkerId === recordWorker.id),
              ),
            )
            await refresh()
            onNotice('개인 근무기록 파일을 반영했습니다.')
          }}
          onDelete={async (id) => {
            await service.deleteDailyWorkRecord(id)
            await refresh()
            onNotice('근무기록을 삭제했습니다.')
          }}
        />
      )}
    </section>
  )
}

function DailyWorkerModal({
  organizations,
  onClose,
  onSave,
}: {
  organizations: Organization[]
  onClose: () => void
  onSave: (i: DailyWorkerInput) => Promise<void>
}) {
  const [form, setForm] = useState<DailyWorkerInput>({
    name: '',
    birthDate: '1995-01-01',
    mobile: '010-0000-0000',
    nationalityCode: '100',
    stayQualificationCode: '',
    occupationCode: '',
    organizationId: organizations.find((o) => o.type === 'TEAM')?.id ?? '',
    job: '사무보조',
    status: 'ACTIVE',
    startDate: today(),
    endDate: null,
    dailyRate: 120000,
    bankName: '가상은행 A',
    accountNumberMasked: 'DEMO-****-0000',
  })
  const [error, setError] = useState('')
  return (
    <Modal onClose={onClose} className="modalBackdrop">
      <form
        className="modal wideModal"
        onSubmit={(e) => {
          e.preventDefault()
          setError('')
          void onSave({
            ...form,
            stayQualificationCode:
              form.nationalityCode === '100'
                ? undefined
                : normalizeStayCode(form.stayQualificationCode),
          }).catch((err) => setError(err instanceof Error ? err.message : '저장 실패'))
        }}
      >
        <div className="modalHead">
          <div>
            <h3>일용직 등록</h3>
          </div>
          <Button type="button" onClick={onClose}>
            ×
          </Button>
        </div>
        <div className="formGrid three">
          <label>
            성명
            <Input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
            />
          </label>
          <label>
            생년월일
            <Input
              type="date"
              value={form.birthDate}
              onChange={(e) => setForm({ ...form, birthDate: e.target.value })}
            />
          </label>
          <label>
            휴대전화
            <Input
              value={form.mobile}
              onChange={(e) => setForm({ ...form, mobile: e.target.value })}
            />
          </label>
          <label>
            공단 국적코드 (3자리)
            <NativeSelect
              value={form.nationalityCode ?? '100'}
              onChange={(e) =>
                setForm({
                  ...form,
                  nationalityCode: e.target.value,
                  stayQualificationCode:
                    e.target.value === '100' ? '' : form.stayQualificationCode,
                })
              }
            >
              {comwelNationalityCodes.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} · {c.name}
                </option>
              ))}
            </NativeSelect>
          </label>
          <label>
            외국인 체류자격코드 (&apos;-&apos; 제외)
            <NativeSelect
              disabled={(form.nationalityCode ?? '100') === '100'}
              value={form.stayQualificationCode ?? ''}
              onChange={(e) => setForm({ ...form, stayQualificationCode: e.target.value })}
            >
              <option value="">
                {(form.nationalityCode ?? '100') === '100' ? '내국인 (해당없음)' : '체류자격 선택'}
              </option>
              {comwelStayQualificationCodes.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} · {c.name}
                </option>
              ))}
            </NativeSelect>
          </label>
          <label>
            조직
            <NativeSelect
              value={form.organizationId}
              onChange={(e) => setForm({ ...form, organizationId: e.target.value })}
            >
              {organizations
                .filter((o) => o.type === 'TEAM')
                .map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
            </NativeSelect>
          </label>
          <label>
            직무
            <Input
              value={form.job}
              onChange={(e) => setForm({ ...form, job: e.target.value })}
            />
          </label>
          <label>
            공단 직종코드 (선택 시 수동지정)
            <NativeSelect
              value={form.occupationCode ?? ''}
              onChange={(e) =>
                setForm({
                  ...form,
                  occupationCode: e.target.value || undefined,
                  occupationCodeManual: Boolean(e.target.value),
                })
              }
            >
              <option value="">팀·직무 자동 매핑</option>
              {occupationDictionary.map((r) => (
                <option key={r.code} value={r.code}>
                  {r.code} · {r.name}
                </option>
              ))}
            </NativeSelect>
          </label>
          <label>
            일급
            <CurrencyInput
              variant="box"
              value={form.dailyRate}
              onValueChange={(v) => setForm({ ...form, dailyRate: v ?? 0 })}
            />
          </label>
          <label>
            근무시작
            <Input
              type="date"
              value={form.startDate}
              onChange={(e) => setForm({ ...form, startDate: e.target.value })}
            />
          </label>
          <label>
            은행
            <Input
              value={form.bankName}
              onChange={(e) => setForm({ ...form, bankName: e.target.value })}
            />
          </label>
          <label>
            가상계좌
            <Input
              value={form.accountNumberMasked}
              onChange={(e) => setForm({ ...form, accountNumberMasked: e.target.value })}
            />
          </label>
        </div>
        <InsuranceQualificationFields
          from={form.startDate}
          kinds={['employmentInsurance']}
          values={{ employmentInsurance: form.employmentInsuranceQualification }}
          onChange={(q) =>
            setForm({ ...form, employmentInsuranceQualification: q.employmentInsurance })
          }
        />
        {error && <p className="formError">{error}</p>}
        <div className="modalActions">
          <Button type="button" onClick={onClose}>
            취소
          </Button>
          <Button className="primary">저장</Button>
        </div>
      </form>
    </Modal>
  )
}

function DailyWorkerEditModal({
  worker,
  organizations,
  onClose,
  onSave,
}: {
  worker: DailyWorker
  organizations: Organization[]
  onClose: () => void
  onSave: (w: DailyWorker) => Promise<void>
}) {
  const [form, setForm] = useState(worker)
  const [error, setError] = useState('')
  return (
    <Modal onClose={onClose} className="modalBackdrop">
      <form
        className="modal wideModal"
        onSubmit={(e) => {
          e.preventDefault()
          setError('')
          void onSave({
            ...form,
            stayQualificationCode:
              (form.nationalityCode ?? '100') === '100'
                ? undefined
                : normalizeStayCode(form.stayQualificationCode) || undefined,
          }).catch((err) => setError(err instanceof Error ? err.message : '저장 실패'))
        }}
      >
        <div className="modalHead">
          <div>
            <h3>일용직 수정</h3>
            <p>{worker.workerNumber}</p>
          </div>
          <Button type="button" onClick={onClose}>
            ×
          </Button>
        </div>
        <div className="formGrid three">
          <label>
            성명
            <Input value={form.workerNameSnapshot} disabled />
          </label>
          <label>
            공단 국적코드 (3자리)
            <NativeSelect
              value={form.nationalityCode ?? '100'}
              onChange={(e) =>
                setForm({
                  ...form,
                  nationalityCode: e.target.value,
                  stayQualificationCode:
                    e.target.value === '100' ? undefined : form.stayQualificationCode,
                })
              }
            >
              {comwelNationalityCodes.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} · {c.name}
                </option>
              ))}
            </NativeSelect>
          </label>
          <label>
            외국인 체류자격코드 (&apos;-&apos; 제외)
            <NativeSelect
              disabled={(form.nationalityCode ?? '100') === '100'}
              value={normalizeStayCode(form.stayQualificationCode)}
              onChange={(e) =>
                setForm({ ...form, stayQualificationCode: e.target.value || undefined })
              }
            >
              <option value="">
                {(form.nationalityCode ?? '100') === '100' ? '내국인 (해당없음)' : '체류자격 선택'}
              </option>
              {comwelStayQualificationCodes.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} · {c.name}
                </option>
              ))}
            </NativeSelect>
          </label>
          <label>
            조직
            <NativeSelect
              value={form.organizationId}
              onChange={(e) => setForm({ ...form, organizationId: e.target.value })}
            >
              {organizations
                .filter((o) => o.type === 'TEAM')
                .map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
            </NativeSelect>
          </label>
          <label>
            직무
            <Input
              value={form.job}
              onChange={(e) => setForm({ ...form, job: e.target.value })}
            />
          </label>
          <div className="fieldGroup">
            <div className="fieldLabelRow">
              <span>신고 직종코드</span>
              <label className="inlineCheckToggle">
                <input
                  type="checkbox"
                  checked={form.occupationCodeManual ?? false}
                  onChange={(e) => setForm({ ...form, occupationCodeManual: e.target.checked })}
                />
                수동 지정
              </label>
            </div>
            <Input
              aria-label="신고 직종코드"
              pattern="[0-9]{3}"
              value={form.occupationCode ?? ''}
              onChange={(e) =>
                setForm({ ...form, occupationCode: e.target.value, occupationCodeManual: true })
              }
            />
          </div>
          <label>
            신고 이직사유코드
            <NativeSelect
              value={form.departureReasonCode ? String(form.departureReasonCode) : ''}
              onChange={(e) =>
                setForm({
                  ...form,
                  departureReasonCode: e.target.value
                    ? (Number(e.target.value) as 1 | 2 | 3)
                    : undefined,
                })
              }
            >
              <option value="">회사 기본값 적용</option>
              {comwelDepartureCodes.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} · {c.name}
                </option>
              ))}
            </NativeSelect>
          </label>
          <label>
            근무시작
            <Input
              type="date"
              value={form.startDate}
              onChange={(e) => setForm({ ...form, startDate: e.target.value })}
            />
          </label>
          <label>
            근무종료
            <Input
              type="date"
              value={form.endDate ?? ''}
              onChange={(e) =>
                setForm({
                  ...form,
                  endDate: e.target.value || null,
                  status: e.target.value ? 'ENDED' : 'ACTIVE',
                })
              }
            />
          </label>
          <label>
            일급
            <CurrencyInput
              variant="box"
              value={form.dailyRate}
              onValueChange={(v) => setForm({ ...form, dailyRate: v ?? 0 })}
            />
          </label>
          <label>
            은행
            <Input
              value={form.bankName}
              onChange={(e) => setForm({ ...form, bankName: e.target.value })}
            />
          </label>
          <label>
            가상계좌
            <Input
              value={form.accountNumberMasked}
              onChange={(e) => setForm({ ...form, accountNumberMasked: e.target.value })}
            />
          </label>
        </div>
        <InsuranceQualificationFields
          from={form.startDate}
          kinds={['employmentInsurance']}
          values={{ employmentInsurance: form.employmentInsuranceQualification }}
          onChange={(q) =>
            setForm({ ...form, employmentInsuranceQualification: q.employmentInsurance })
          }
        />
        {error && <p className="formError">{error}</p>}
        <div className="modalActions">
          <Button type="button" onClick={onClose}>
            취소
          </Button>
          <Button className="primary">저장</Button>
        </div>
      </form>
    </Modal>
  )
}

export function DailyRecordModal({
  items,
  worker,
  rows,
  onClose,
  onSave,
  onDelete,
  onImport,
}: {
  items: PayrollItemMaster[]
  worker: DailyWorker
  rows: DailyWorkRecord[]
  onClose: () => void
  onSave: (r: DailyWorkRecord) => Promise<void>
  onDelete: (id: string) => Promise<void>
  onImport: (data: Record<string, unknown>[]) => Promise<void>
}) {
  const [workDate, setWorkDate] = useState(today())
  const [start, setStart] = useState('09:00')
  const [end, setEnd] = useState('18:00')
  const [next, setNext] = useState(false)
  const [pause, setPause] = useState('12:00')
  const [rest, setRest] = useState(60)
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [allowances, setAllowances] = useState({
    overtimeAllowance: 0,
    nightAllowance: 0,
    holidayAllowance: 0,
    otherAllowance: 0,
  })
  const [editing, setEditing] = useState<DailyWorkRecord | null>(null)
  const [legacyHours, setLegacyHours] = useState(8)
  const upload = useRef<HTMLInputElement>(null)
  const legacy = editing && !editing.startTime
  const calc = () => ({
    ...calculateDailyWorkRecord(
      worker,
      workDate,
      legacy ? legacyHours : clockHours(start, end, next, pause, rest, false).workedHours,
      note,
      allowances,
      items,
    ),
    ...(!legacy
      ? { startTime: start, endTime: end, endNextDay: next, breakStart: pause, breakMinutes: rest }
      : {}),
  })
  let c: DailyWorkRecord
  try {
    c = calc()
  } catch {
    c = calculateDailyWorkRecord(worker, workDate, 0, note, {}, items)
  }
  const sorted = rows.slice().sort((a, b) => b.workDate.localeCompare(a.workDate))
  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true)
    setError('')
    try {
      await fn()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const load = (r: DailyWorkRecord) => {
    setEditing(r)
    setWorkDate(r.workDate)
    setStart(r.startTime ?? '09:00')
    setEnd(r.endTime ?? '18:00')
    setNext(r.endNextDay ?? false)
    setPause(r.breakStart ?? '12:00')
    setRest(r.breakMinutes ?? 60)
    setLegacyHours(r.hours)
    setNote(r.note)
    setAllowances({
      overtimeAllowance: r.overtimeAllowance ?? 0,
      nightAllowance: r.nightAllowance ?? 0,
      holidayAllowance: r.holidayAllowance ?? 0,
      otherAllowance: r.otherAllowance ?? 0,
    })
  }
  return (
    <Modal onClose={onClose} className="modalBackdrop">
      <div
        className="modal wideModal dailyRecordModal"
        role="dialog"
        aria-modal="true"
        aria-label={`${worker.workerNameSnapshot} 근무기록`}
      >
        <div className="modalHead">
          <div>
            <h3>{worker.workerNameSnapshot} 근무기록</h3>
            <div className="dailyRecordMeta">
              <span>{worker.workerNumber}</span>
              <span>
                국적코드 {worker.nationalityCode ?? '100'}
                {worker.stayQualificationCode ? ` (${worker.stayQualificationCode})` : ''}
              </span>
              <span className="rateTag">일급 {money(worker.dailyRate)}</span>
            </div>
          </div>
          <Button type="button" onClick={onClose} aria-label="닫기">
            ×
          </Button>
        </div>

        <div className="dailyRecordToolbar">
          <div className="dailyRecordToolbarActions">
            <DownloadActions
              name={`${worker.workerNameSnapshot}_근무기록`}
              headers={dailyHeaders}
              rows={sorted.map((r) => dailyValues(worker, r))}
              label="개인 내역 다운로드"
            />
            <Button type="button" disabled={busy} onClick={() => upload.current?.click()}>
              수정 파일 업로드
            </Button>
            <input
              ref={upload}
              type="file"
              hidden
              accept=".csv,.xlsx,.json"
              onChange={(e) => {
                const f = e.target.files?.[0]
                e.currentTarget.value = ''
                if (f) void act(async () => onImport(await readTable(f)))
              }}
            />
          </div>
          <span className="dailyRecordCount">등록 근무일 {sorted.length}건</span>
        </div>

        <form
          className="dailyRecordForm"
          onSubmit={(e) => {
            e.preventDefault()
            void act(async () => {
              await onSave(calc())
              setEditing(null)
              setWorkDate(today())
              setStart('09:00')
              setEnd('18:00')
              setNext(false)
              setPause('12:00')
              setRest(60)
              setNote('')
              setAllowances({
                overtimeAllowance: 0,
                nightAllowance: 0,
                holidayAllowance: 0,
                otherAllowance: 0,
              })
            })
          }}
        >
          <div className="dailyRecordCard">
            <div className="dailySectionHead">
              <h4>{editing ? '기존 근무기록 수기 수정' : '근무기록 입력'}</h4>
              <span className="dailySectionHint">출퇴근·휴게 시각 입력 시 실근로시간이 자동 산정됩니다.</span>
            </div>

            {legacy ? (
              <div className="proGrid2">
                <div className="fieldGroup">
                  <label htmlFor="daily-work-date">근무일</label>
                  <Input
                    id="daily-work-date"
                    type="date"
                    value={workDate}
                    disabled={!!editing}
                    onChange={(e) => setWorkDate(e.target.value)}
                    required
                  />
                </div>
                <div className="fieldGroup">
                  <label htmlFor="daily-legacy-hours">실근로시간 (기존 시각 미등록)</label>
                  <Input
                    id="daily-legacy-hours"
                    type="number"
                    min="0.01"
                    max="24"
                    step="0.01"
                    value={legacyHours}
                    onChange={(e) => setLegacyHours(Number(e.target.value))}
                  />
                </div>
              </div>
            ) : (
              <div className="proTimeGrid">
                <div className="fieldGroup">
                  <label htmlFor="daily-work-date">근무일</label>
                  <Input
                    id="daily-work-date"
                    type="date"
                    value={workDate}
                    disabled={!!editing}
                    onChange={(e) => setWorkDate(e.target.value)}
                    required
                  />
                </div>
                <div className="fieldGroup">
                  <label htmlFor="daily-start-time">출근</label>
                  <Input
                    id="daily-start-time"
                    type="time"
                    value={start}
                    onChange={(e) => setStart(e.target.value)}
                  />
                </div>
                <div className="fieldGroup">
                  <div className="fieldLabelRow">
                    <label htmlFor="daily-end-time">퇴근</label>
                    <label className="inlineCheckToggle">
                      <input
                        type="checkbox"
                        checked={next}
                        onChange={(e) => setNext(e.target.checked)}
                      />
                      익일 퇴근
                    </label>
                  </div>
                  <Input
                    id="daily-end-time"
                    type="time"
                    value={end}
                    onChange={(e) => setEnd(e.target.value)}
                  />
                </div>
                <div className="fieldGroup">
                  <label htmlFor="daily-break-start">휴게 시작</label>
                  <Input
                    id="daily-break-start"
                    type="time"
                    value={pause}
                    onChange={(e) => setPause(e.target.value)}
                  />
                </div>
                <div className="fieldGroup">
                  <label htmlFor="daily-break-min">휴게(분)</label>
                  <Input
                    id="daily-break-min"
                    type="number"
                    min="0"
                    value={rest}
                    onChange={(e) => setRest(Number(e.target.value))}
                  />
                </div>
                <div className="fieldGroup">
                  <label htmlFor="daily-worked-hours">실근로시간</label>
                  <Input
                    id="daily-worked-hours"
                    className="hoursMetricInput"
                    value={`${c.hours.toFixed(2)}h`}
                    readOnly
                  />
                </div>
              </div>
            )}

            <div className="dailyDivider" />

            <div className="dailySectionHead">
              <h4>수당 별도 입력</h4>
              <span className="dailySectionHint">
                과세 지급액에 합산 · 근로시간 가산수당은 별도 산정 후 입력
              </span>
            </div>

            <div className="proAllowGrid">
              {Object.entries(dailyAllowanceLabels).map(([k, label]) => (
                <div className="fieldGroup" key={k}>
                  <label htmlFor={`daily-allow-${k}`}>{label}</label>
                  <div className="moneyInputWrap">
                    <CurrencyInput
                      variant="box"
                      id={`daily-allow-${k}`}
                      value={allowances[k as keyof typeof allowances]}
                      onValueChange={(v) =>
                        setAllowances({ ...allowances, [k]: v ?? 0 })
                      }
                    />
                    <span className="moneyUnit">원</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="fieldGroup">
              <label htmlFor="daily-record-note">메모</label>
              <Input
                id="daily-record-note"
                placeholder="추가 수당 산정 근거 또는 현장 특이사항 입력"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>
          </div>

          <div className="dailySummaryDock">
            <div className="dailySummaryItems">
              <div className="dailySummaryMetric">
                <span>지급</span>
                <strong>{money(c.grossPay)}</strong>
              </div>
              <div className="dailySummaryMetric">
                <span>소득세</span>
                <strong>{money(c.incomeTax)}</strong>
              </div>
              <div className="dailySummaryMetric">
                <span>지방세</span>
                <strong>{money(c.localIncomeTax)}</strong>
              </div>
              <div className="dailySummaryMetric">
                <span>고용보험</span>
                <strong>{money(c.employmentInsurance)}</strong>
              </div>
              <div className="dailySummaryMetric">
                <span>총공제</span>
                <strong>{money(c.totalDeductions ?? 0)}</strong>
              </div>
            </div>
            <div className="dailySummaryCta">
              <div className="dailyNetPay">
                <span>실지급</span>
                <strong>{money(c.netPay)}</strong>
              </div>
              {editing && (
                <Button type="button" onClick={() => setEditing(null)}>
                  취소
                </Button>
              )}
              <Button className="primary" disabled={busy}>
                근무기록 저장
              </Button>
            </div>
          </div>
          {c.insuranceErrors?.length ? (
            <p className="formError" role="alert">
              {c.insuranceErrors.join(' / ')}
            </p>
          ) : null}
        </form>
        {error && (
          <p className="formError" role="alert">
            {error}
          </p>
        )}
        <ScrollTable>
          <table>
            <thead>
              <tr>
                {dailyHeaders.map((h) => (
                  <th key={h}>{h}</th>
                ))}
                <th>관리</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((r) => (
                <tr className={r.confirmedAt ? 'confirmedRow' : ''} key={r.id}>
                  {dailyValues(worker, r).map((v, i) => (
                    <td key={dailyHeaders[i]}>
                      {typeof v === 'number' ? v.toLocaleString('ko-KR') : v || '—'}
                    </td>
                  ))}
                  <td>
                    <Button
                      disabled={busy || !!r.confirmedAt || !!r.payDate}
                      className="linkButton"
                      onClick={() => load(r)}
                    >
                      수기 수정
                    </Button>
                    <Button
                      disabled={busy || !!r.confirmedAt || !!r.payDate}
                      className="linkButton"
                      onClick={() => void act(() => onDelete(r.id))}
                    >
                      삭제
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollTable>
      </div>
    </Modal>
  )
}
