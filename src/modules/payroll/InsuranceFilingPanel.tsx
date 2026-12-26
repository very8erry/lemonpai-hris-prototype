import { EdiInsuranceWorksheet } from './EdiInsuranceWorksheet'
import { NhisWebFormsPanel } from './NhisWebFormsPanel'
import { RemunerationWorksheet } from './RemunerationWorksheet'
import { InsuranceWorksheet } from './InsuranceWorksheet'
import { InsuranceReductionRatesPanel } from './InsuranceReductionRatesPanel'
import { Card } from '../../components/ui/card'
import { Button } from '../../components/ui/button'
import { MonthPicker } from '../../components/MonthPicker'
import { useEffect, useRef, useState } from 'react'
import type { EmployeeView, PayrollRun } from '../../domain/types'
import type { PayrollService } from './payrollService'
import { FilingPanel } from './FilingPanel'
import { DownloadActions } from '../../components/DownloadActions'
import { ScrollTable } from '../../components/ScrollTable'
import { insuranceRules } from './insuranceRules'
import { occupationCode, type FilingDraft } from '../operations/operations'

export type InsurancePanelTab = FilingDraft['kind'] | 'PREMIUM' | 'REDUCTION_RATES'

export function WithholdingFilingPanel(props: { runs: PayrollRun[]; service: PayrollService }) {
  return (
    <section>
      <h3>원천세 신고 · 소득세 / 지방소득세</h3>
      <FilingPanel {...props} />
    </section>
  )
}

export function InsuranceFilingPanel({
  runs,
  service,
  employees,
  initialKind = 'PREMIUM',
}: {
  initialKind?: InsurancePanelTab
  runs: PayrollRun[]
  service: PayrollService
  employees: EmployeeView[]
}) {
  const [kind, setKind] = useState<InsurancePanelTab>(initialKind)
  const [period, setPeriod] = useState(runs[0]?.period ?? new Date().toISOString().slice(0, 7))
  const [drafts, setDrafts] = useState<FilingDraft[]>([])
  const [preview, setPreview] = useState<FilingDraft | null>(null)
  const [error, setError] = useState('')
  const seqRef = useRef(0)
  const [premiumFocus, setPremiumFocus] = useState<{
    employmentId: string
    period?: string
    seq: number
  } | null>(null)
  const [remunerationFocus, setRemunerationFocus] = useState<{
    employmentId: string
    year?: number
    seq: number
  } | null>(null)

  const load = () => service.operations().then((d) => setDrafts(d.filingDrafts))
  useEffect(() => {
    void load()
  }, [service])

  const openPremiumFor = (employmentId: string, targetPeriod?: string) => {
    setPremiumFocus({ employmentId, period: targetPeriod, seq: ++seqRef.current })
    setKind('PREMIUM')
    setPreview(null)
  }

  const openRemunerationFor = (employmentId: string, targetYear?: number) => {
    setRemunerationFocus({ employmentId, year: targetYear, seq: ++seqRef.current })
    setKind('REMUNERATION')
    setPreview(null)
  }

  const openReductionRates = () => {
    setKind('REDUCTION_RATES')
    setPreview(null)
  }

  const create = async () => {
    setError('')
    try {
      if (kind === 'PREMIUM' || kind === 'REDUCTION_RATES') return
      const company = await service.companyInfo()
      const operations = await service.operations()
      const sourceRuns = runs.filter((r) => r.period === period)
      const results = (await Promise.all(sourceRuns.map((r) => service.results(r.id)))).flat()
      const selected = employees.filter((e) =>
        kind === 'ACQUISITION'
          ? e.hireDate.startsWith(period)
          : kind === 'LOSS' || kind === 'SEPARATION'
            ? e.terminationDate?.startsWith(period)
            : e.hireDate <= period + '-31' && (!e.terminationDate || e.terminationDate >= period + '-01'),
      )
      const rows = selected.map((e) => {
        const result = results.find((r) => r.employmentId === e.employmentId)
        return {
          companyName: company.name,
          managementNumber: company.managementNumber,
          companyAddress: company.address,
          companyTelephone: company.telephone,
          employeeId: e.employmentId,
          employeeNumber: e.employeeNumber,
          name: e.name,
          organization: e.organizationName,
          hireDate: e.hireDate,
          terminationDate: e.terminationDate,
          occupationCode: occupationCode(
            operations.occupationCodeMappings,
            period + '-01',
            e.organizationId,
            e.job,
            company.occupationCode,
            e.occupationCodeManual ? e.occupationCode : undefined,
          ),
          grossPay: result?.grossPay ?? null,
          pension: result?.nationalPension ?? null,
          health: result?.healthInsurance ?? null,
          employment: result?.employmentInsurance ?? null,
          ...(kind === 'SEPARATION'
            ? {
                '①이직사유코드': null,
                '①구체적사유(10자이상)': null,
                '②피보험단위기간': null,
                '③보수지급기초일수': null,
                '④통산피보험단위기간': null,
                '⑤임금계산기간': null,
                '⑥총일수': null,
                '⑦기본급': result?.basePay ?? null,
                '⑦기타수당': result ? result.grossPay - result.basePay : null,
                '⑦상여금3/12': null,
                '⑦연차수당3/12': null,
                '⑧1일통상임금': null,
                '⑨기준보수': null,
                '⑩1일소정근로시간': null,
                '⑪주당소정근로일수': null,
                '⑫기간연장코드': null,
                주민등록번호: null,
              }
            : {}),
        }
      })
      setPreview({
        id: crypto.randomUUID(),
        kind,
        period,
        createdAt: new Date().toISOString(),
        ruleVersion: insuranceRules(period).version,
        sourceEmployees: selected.map((e) => e.employmentId),
        sourcePayroll: sourceRuns.map((r) => r.id),
        rows,
        status: 'DRAFT',
        note:
          kind === 'SEPARATION'
            ? '제공된 2025.7.1 개정 별지 제75호의4 원본 기준 입력자료. 주민등록번호·이직사유·피보험단위기간 등 미확인 항목은 null. 월별 급여는 참고값이며 퇴직 전 실제 임금계산기간에 맞춰 재검토 필요. HWP 자동 입력·전자신고 파일이 아닙니다.'
            : 'Master 및 선택 귀속월 급여 결과 스냅샷. 신고 전 자격취득·상실일, 직종코드, 보수와 사업장 정보를 검토하세요.',
      })
    } catch (e) {
      setError(String(e))
    }
  }

  const headers = preview?.rows.length ? Object.keys(preview.rows[0]) : []

  return (
    <section>
      <h3>4대보험 신고 · 자격 / 보수 / 개인보험료</h3>
      <div className="moduleTabs">
        {(
          [
            ['PREMIUM', '개인별 보험료'],
            ['ACQUISITION', '자격취득'],
            ['LOSS', '자격상실'],
            ['REMUNERATION', '보수총액'],
            ['SEPARATION', '이직확인서'],
            ['REDUCTION_RATES', '감면·면제 요율표'],
            ['NHIS_WEB_FORM', '건강보험 민원서식 (11종)'],
          ] as const
        ).map(([k, l]) => (
          <Button
            key={k}
            className={kind === k ? 'active' : ''}
            onClick={() => {
              setKind(k)
              setPreview(null)
            }}
          >
            {l}
          </Button>
        ))}
      </div>

      {kind === 'PREMIUM' ? (
        <FilingPanel
          runs={runs}
          service={service}
          employees={employees}
          insurance
          focusTarget={premiumFocus}
          onOpenRemuneration={openRemunerationFor}
          onOpenReductionRates={openReductionRates}
        />
      ) : kind === 'ACQUISITION' || kind === 'LOSS' ? (
        <EdiInsuranceWorksheet
          key={kind}
          kind={kind}
          employees={employees}
          runs={runs}
          service={service}
        />
      ) : kind === 'REMUNERATION' ? (
        <RemunerationWorksheet
          employees={employees}
          service={service}
          focusTarget={remunerationFocus}
          onOpenPremium={openPremiumFor}
          onOpenReductionRates={openReductionRates}
        />
      ) : kind === 'REDUCTION_RATES' ? (
        <InsuranceReductionRatesPanel
          employees={employees}
          runs={runs}
          service={service}
          onOpenPremium={openPremiumFor}
          onOpenRemuneration={openRemunerationFor}
        />
      ) : kind === 'NHIS_WEB_FORM' ? (
        <NhisWebFormsPanel
          employees={employees}
          runs={runs}
          service={service}
          onJumpEdi={(t) => setKind(t)}
        />
      ) : ['SEPARATION'].includes(kind) ? (
        <InsuranceWorksheet
          key={kind}
          kind={kind as 'ACQUISITION' | 'LOSS' | 'REMUNERATION' | 'SEPARATION'}
          employees={employees}
          runs={runs}
          service={service}
        />
      ) : (
        <>
          <label>
            귀속월
            <MonthPicker value={period} onChange={(e) => setPeriod(e.target.value)} />
          </label>
          <Button onClick={() => void create()}>Master·급여로 초안 생성</Button>
          {kind === 'SEPARATION' && (
            <p>
              <a href="./forms/separation-original.hwp" download="피보험자_이직확인서_원본.hwp">
                제공된 공식 HWP 원본 다운로드
              </a>{' '}
              · 미확인 법정 항목을 임의로 채우지 않습니다.
            </p>
          )}
          {error && <p role="alert">{error}</p>}
          {preview && (
            <Card className="panel">
              <p>{preview.note}</p>
              <p>
                규칙 {preview.ruleVersion} · 생성 {preview.createdAt} · 직원 {preview.sourceEmployees.length}명
              </p>
              <DownloadActions
                name={kind + '_' + period}
                headers={headers}
                rows={preview.rows.map((r) => headers.map((h) => r[h] ?? ''))}
              />
              <Button
                onClick={() =>
                  void service
                    .saveOperation('filingDrafts', preview)
                    .then(load)
                    .catch((e) => setError(String(e)))
                }
              >
                검토 초안 저장
              </Button>
              <ScrollTable>
                <table>
                  <thead>
                    <tr>
                      {headers.map((h) => (
                        <th key={h}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {preview.rows.map((r, i) => (
                      <tr key={i}>
                        {headers.map((h) => (
                          <td key={h}>{r[h] ?? '확인 필요'}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </ScrollTable>
            </Card>
          )}
          <h4>저장된 초안</h4>
          {drafts
            .filter((d) => d.kind === kind)
            .map((d) => (
              <p key={d.id}>
                <Button onClick={() => setPreview(d)}>
                  {d.period} · {d.createdAt} · {d.rows.length}명
                </Button>
              </p>
            ))}
        </>
      )}
    </section>
  )
}
