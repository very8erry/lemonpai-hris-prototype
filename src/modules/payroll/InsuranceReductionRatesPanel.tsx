import { useEffect, useMemo, useState } from 'react'
import { ArrowUpRight, Info, ShieldCheck } from 'lucide-react'
import type {
  Dependent,
  EmployeeView,
  LeaveCase,
  PayrollRun,
  SocialInsuranceProfile,
} from '../../domain/types'
import type { PayrollService } from './payrollService'
import { Button } from '../../components/ui/button'
import { ScrollTable } from '../../components/ScrollTable'
import {
  evaluateEmployeeInsuranceIssues,
  INSURANCE_REDUCTION_RATE_RULES,
  LTC_REDUCTION_COMPARISON,
  STATUTORY_BASIC_RATES_2025_2026,
  type ReductionCategory,
} from './insuranceReductions'

const CATEGORIES: Array<'전체' | ReductionCategory> = [
  '전체',
  '건강·장기요양',
  '취득·휴직',
  '국민연금',
  '고용보험',
  '지원사업',
]

export function InsuranceReductionRatesPanel({
  employees,
  runs,
  service,
  onOpenPremium,
  onOpenRemuneration,
}: {
  employees: EmployeeView[]
  runs: PayrollRun[]
  service: PayrollService
  onOpenPremium?: (employmentId: string, period?: string) => void
  onOpenRemuneration?: (employmentId: string, year?: number) => void
}) {
  const [category, setCategory] = useState<'전체' | ReductionCategory>('전체')
  const [profiles, setProfiles] = useState<SocialInsuranceProfile[]>([])
  const [dependents, setDependents] = useState<Dependent[]>([])
  const [leaves, setLeaves] = useState<LeaveCase[]>([])
  const [loading, setLoading] = useState(true)

  const latestPeriod = useMemo(() => {
    const sorted = [...runs].sort((a, b) => b.period.localeCompare(a.period))
    return sorted[0]?.period ?? '2026-12'
  }, [runs])

  useEffect(() => {
    let active = true
    setLoading(true)
    void Promise.all([
      service.socialInsuranceProfiles(),
      service.dependents(),
      service.leaveCases(),
    ])
      .then(([p, d, l]) => {
        if (!active) return
        setProfiles(p)
        setDependents(d)
        setLeaves(l)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [service])

  const filteredRules = useMemo(
    () =>
      category === '전체'
        ? INSURANCE_REDUCTION_RATE_RULES
        : INSURANCE_REDUCTION_RATE_RULES.filter((r) => r.category === category),
    [category],
  )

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

  const affectedEmployees = useMemo(() => {
    const list: Array<{
      employee: EmployeeView
      period: string
      summary: ReturnType<typeof evaluateEmployeeInsuranceIssues>
      isHistoricalLeave?: boolean
    }> = []

    for (const emp of employees) {
      const profile = profileMap.get(emp.employmentId)
      const empLeaves = leaves.filter((l) => l.employmentId === emp.employmentId)
      // Check latest period OR the employee's parental/maternity/mid-month period
      const latestEval = evaluateEmployeeInsuranceIssues({
        employee: emp,
        employmentId: emp.employmentId,
        employeeNumber: emp.employeeNumber,
        employeeName: emp.name,
        period: latestPeriod,
        profile,
        dependents,
        leaves: empLeaves,
      })

      if (latestEval.issues.length > 0) {
        list.push({ employee: emp, period: latestPeriod, summary: latestEval })
        continue
      }

      // Also surface active employees who had a parental/maternity leave in 2026
      const leave2026 = empLeaves.find(
        (l) =>
          (l.kind === 'PARENTAL' || l.kind === 'MATERNITY') &&
          l.startDate.startsWith('2026-'),
      )
      if (leave2026) {
        const leavePeriod = leave2026.startDate.slice(0, 7)
        const leaveEval = evaluateEmployeeInsuranceIssues({
          employee: emp,
          employmentId: emp.employmentId,
          employeeNumber: emp.employeeNumber,
          employeeName: emp.name,
          period: leavePeriod,
          profile,
          dependents,
          leaves: empLeaves,
        })
        if (leaveEval.issues.length > 0) {
          list.push({
            employee: emp,
            period: leavePeriod,
            summary: leaveEval,
            isHistoricalLeave: true,
          })
        }
      }
    }

    return list.sort((a, b) => {
      const aLtc = a.summary.hasLtcReduction ? 0 : 1
      const bLtc = b.summary.hasLtcReduction ? 0 : 1
      if (aLtc !== bLtc) return aLtc - bLtc
      return a.employee.employeeNumber.localeCompare(b.employee.employeeNumber, 'ko')
    })
  }, [dependents, employees, latestPeriod, leaves, profileMap])

  const ltcCount = affectedEmployees.filter((x) => x.summary.hasLtcReduction).length
  const leaveReductionCount = affectedEmployees.filter((x) =>
    x.summary.issues.some((i) => i.code.startsWith('PARENTAL_') || i.code === 'MATERNITY_OR_SHORT_WORK'),
  ).length
  const midMonthHire2025_2026Count = useMemo(
    () =>
      employees.filter(
        (e) =>
          (e.hireDate.startsWith('2025-') || e.hireDate.startsWith('2026-')) &&
          Number(e.hireDate.slice(8, 10)) > 1,
      ).length,
    [employees],
  )

  return (
    <section className="insRedPanel" aria-label="4대보험 감면·면제 요율표">
      <div className="insRedHeader">
        <div>
          <h3>2025~2026 4대보험 감면·면제·경감 요율표</h3>
          <p>
            공단 고지서와 급여 공제·보수총액 간 차액이 발생하는 법정 감면·면제 기준과 당사 해당 인원을 한눈에 확인합니다.
          </p>
        </div>
        <span className="insRedUpdatedBadge">
          <ShieldCheck size={14} />
          2026년 최신 법정 요율 반영 (연금 9.5% · 건보 7.19% · 요양 13.14%)
        </span>
      </div>

      <div className="insRedKpiGrid">
        <div className="insRedKpiCard">
          <span className="insRedKpiLabel">장기요양 30% 감면 대상</span>
          <strong className="insRedKpiValue">{ltcCount}명</strong>
          <span className="insRedKpiSub">등록 심한 장애인·희귀난치성 (소득분위 무관)</span>
        </div>
        <div className="insRedKpiCard">
          <span className="insRedKpiLabel">육아휴직·출산·단축 경감/검토</span>
          <strong className="insRedKpiValue">{leaveReductionCount}명</strong>
          <span className="insRedKpiSub">건보 하한경감(10,080원)·연금 납부예외·단축보수</span>
        </div>
        <div className="insRedKpiCard">
          <span className="insRedKpiLabel">2025~2026 월 중 입사자</span>
          <strong className="insRedKpiValue">{midMonthHire2025_2026Count}명</strong>
          <span className="insRedKpiSub">취득월 건강·장기요양 미부과 원칙 대조 대상</span>
        </div>
        <div className="insRedKpiCard">
          <span className="insRedKpiLabel">두루누리·기초수급 해당 여부</span>
          <strong className="insRedKpiValue">0명 (미해당)</strong>
          <span className="insRedKpiSub">당사 300인 이상·상용직 최저 3,600만 원 기준 모순 없음</span>
        </div>
      </div>

      <div className="insRedCallout">
        <div className="insRedCalloutTitle">
          <Info size={16} />
          <strong>핵심 실무 구분: 장기요양보험료 30% 감면은 「소득분위」 때문인가요?</strong>
        </div>
        <p className="insRedCalloutLead">
          <strong>아닙니다.</strong> 직장가입자 급여·공단 고지서에서 발생하는 <strong>장기요양보험료 30% 경감</strong>(노인장기요양보험법 시행령 제5조)은{' '}
          <strong>소득분위와 무관</strong>하며, 본인 또는 건강보험 피부양자가 <strong>등록 심한 장애인(구 1~3급)</strong> 또는{' '}
          <strong>고시 희귀난치성 질환자(장기요양 비수급자)</strong>일 때 적용됩니다. 소득분위(건보료 하위 50% 이하) 기준은 요양서비스 이용 시 내는{' '}
          <strong>본인부담금 40%/60% 감경</strong> 제도입니다.
        </p>
        <ScrollTable>
          <table className="insRedTable compact">
            <thead>
              <tr>
                <th style={{ width: '160px' }}>구분 항목</th>
                <th>장기요양보험료 30% 경감 (급여·공단 고지 차액 원인)</th>
                <th>장기요양 본인부담금 40%/60% 감경 (혼동 주의)</th>
              </tr>
            </thead>
            <tbody>
              {LTC_REDUCTION_COMPARISON.map((row) => (
                <tr key={row.topic}>
                  <td><strong>{row.topic}</strong></td>
                  <td className="insRedHighlightCell">{row.premiumReduction30}</td>
                  <td>{row.copayReduction4060}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollTable>
      </div>

      <div className="insRedSection">
        <div className="insRedSectionHead">
          <h4>1. 2025 vs 2026 4대보험 기본 요율 및 상·하한액</h4>
          <span className="insRedSectionMeta">급여 계산 엔진(`insuranceRules.ts`)과 동일 기준</span>
        </div>
        <ScrollTable>
          <table className="insRedTable">
            <thead>
              <tr>
                <th>보험 구분</th>
                <th>2025년 요율</th>
                <th>2026년 최신 요율</th>
                <th>근로자 부담(2026)</th>
                <th>사업주 부담(2026)</th>
                <th>상·하한 및 기준</th>
                <th>법적 근거</th>
              </tr>
            </thead>
            <tbody>
              {STATUTORY_BASIC_RATES_2025_2026.map((r) => (
                <tr key={r.insurance}>
                  <td><strong>{r.insurance}</strong></td>
                  <td>{r.rate2025}</td>
                  <td><strong>{r.rate2026}</strong></td>
                  <td>{r.employeeShare2026}</td>
                  <td>{r.employerShare2026}</td>
                  <td>{r.bounds2026}</td>
                  <td className="insRedMuted">{r.legalBasis}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollTable>
      </div>

      <div className="insRedSection">
        <div className="insRedSectionHead">
          <h4>2. 2025~2026 4대보험 감면·면제·경감 요율표 ({filteredRules.length}종)</h4>
          <div className="insRedFilterPills" role="group" aria-label="감면 요율표 분류">
            {CATEGORIES.map((cat) => (
              <Button
                key={cat}
                className={`remFilterBtn${category === cat ? ' active' : ''}`}
                onClick={() => setCategory(cat)}
              >
                {cat}
              </Button>
            ))}
          </div>
        </div>
        <ScrollTable>
          <table className="insRedTable">
            <thead>
              <tr>
                <th>분류</th>
                <th>제도명</th>
                <th>감면·면제율</th>
                <th>소득분위 기준</th>
                <th>법정 적용 요건</th>
                <th>산식 · 공단 고지 차액 영향</th>
                <th>당사 해당 여부 · 법적 근거</th>
              </tr>
            </thead>
            <tbody>
              {filteredRules.map((rule) => (
                <tr key={rule.id} className={rule.id === 'RED-LTC-30' ? 'insRedRowFocus' : ''}>
                  <td>
                    <span className="insRedCatTag">{rule.insurance}</span>
                  </td>
                  <td><strong>{rule.name}</strong></td>
                  <td>
                    <span className="insRedRatePill">{rule.reductionRateLabel}</span>
                  </td>
                  <td>
                    <span
                      className={`insRedDecilePill ${
                        rule.incomeDecileRelated === '무관' ? 'unrelated' : 'related'
                      }`}
                    >
                      {rule.incomeDecileRelated}
                    </span>
                  </td>
                  <td>{rule.eligibility}</td>
                  <td>
                    <div>{rule.formula}</div>
                    <div className="insRedMuted">{rule.agencyVsPayrollImpact}</div>
                  </td>
                  <td>
                    <div>{rule.companyApplicability}</div>
                    <div className="insRedMuted">{rule.legalBasis}</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollTable>
      </div>

      <div className="insRedSection">
        <div className="insRedSectionHead">
          <h4>3. 당사 감면·면제·고지 이슈 대상자 실시간 현황 ({affectedEmployees.length}명)</h4>
          <span className="insRedSectionMeta">
            {loading ? '사회보험 기준정보 조회 중…' : '직원 원천정보 · 피부양자 · 휴직 이력 실시간 연동'}
          </span>
        </div>
        <ScrollTable>
          <table className="insRedTable">
            <thead>
              <tr>
                <th>사번 · 성명</th>
                <th>소속 · 연봉</th>
                <th>기준월</th>
                <th>적용 감면·면제 사유</th>
                <th>소득분위 무관 여부 · 상세 근거</th>
                <th className="center">바로 이동</th>
              </tr>
            </thead>
            <tbody>
              {affectedEmployees.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '20px', color: '#64748b' }}>
                    조회된 감면·면제 대상자가 없습니다.
                  </td>
                </tr>
              ) : (
                affectedEmployees.map(({ employee, period, summary }) => (
                  <tr key={`${employee.employmentId}-${period}`}>
                    <td>
                      <strong>{employee.name}</strong>
                      <div className="insRedMuted">{employee.employeeNumber} · 입사 {employee.hireDate}</div>
                    </td>
                    <td>
                      <div>{employee.organizationName}</div>
                      <div className="insRedMuted">연봉 {employee.annualSalary.toLocaleString()}원</div>
                    </td>
                    <td>{period}</td>
                    <td>
                      <div className="insRedBadgeList">
                        {summary.issues.map((iss) => (
                          <span
                            key={iss.code}
                            className={`insIssuePill ${iss.severity.toLowerCase()}`}
                          >
                            {iss.shortBadge}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td>
                      {summary.issues.map((iss) => (
                        <div key={iss.code} className="insRedDetailLine">
                          <strong>[{iss.incomeDecileNote}]</strong> {iss.detail}
                        </div>
                      ))}
                    </td>
                    <td style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
                      <div className="insRedActionBtns">
                        {onOpenPremium && (
                          <Button
                            className="remDetailBtn"
                            onClick={() => onOpenPremium(employee.employmentId, period)}
                          >
                            개인별 보험료
                            <ArrowUpRight size={13} />
                          </Button>
                        )}
                        {onOpenRemuneration && (
                          <Button
                            className="remDetailBtn"
                            onClick={() => onOpenRemuneration(employee.employmentId, Number(period.slice(0, 4)))}
                          >
                            보수총액
                            <ArrowUpRight size={13} />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </ScrollTable>
      </div>
    </section>
  )
}
