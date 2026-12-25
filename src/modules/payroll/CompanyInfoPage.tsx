import { PoliciesPanel } from '../operations/PoliciesPanel'
import { NoticeBoard } from '../operations/WorkRulesPanel'
import { Card } from '../../components/ui/card'
import { Input } from '../../components/ui/input'
import { Button } from '../../components/ui/button'
import { ScrollTable } from '../../components/ScrollTable'
import { CalendarPanel, HrSitesPanel, OccupationPanel } from '../operations/OperationsPanels'
import { useEffect, useState } from 'react'
import type { PayrollService } from './payrollService'
import { defaultCompanyInfo } from './companyInfo'
export function CompanyInfoPage({
  service,
  onNotice,
  employees,
}: {
  service: PayrollService
  employees: import('../../domain/types').EmployeeView[]
  onNotice: (s: string) => void
}) {
  const [tab, setTab] = useState('회사정보')
  const [info, setInfo] = useState(defaultCompanyInfo),
    [error, setError] = useState('')
  useEffect(() => {
    void service.companyInfo().then(setInfo)
  }, [service])
  const labels = {
    name: '회사명',
    industry: '업종',
    industryCode: '한국표준산업분류 코드',
    businessNumber: '사업자등록번호',
    corporateNumber: '법인등록번호 (확인된 값)',
    managementNumber: '사업장관리번호',
    address: '소재지',
    representative: '대표자',
    email: '회사 공용 이메일',
    telephone: '회사 대표 / 사업장 전화번호',
    occupationCode: '신고 기본 직종코드 (고용보험 신고용 3자리)',
  }
  return (
    <section className="companyPage">
      <h2>회사정보</h2>
      <div className="moduleTabs">
        {[
          '회사정보',
          '회사 캘린더',
          '취업규칙',
          '세칙',
          '윤리강령',
          '공단코드',
          '업무 사이트',
          '공지게시판',
        ].map((t) => (
          <Button
            key={t}
            className={tab === t ? 'active' : ''}
            aria-pressed={tab === t}
            onClick={() => setTab(t)}
          >
            {t}
          </Button>
        ))}
      </div>
      {tab === '회사 캘린더' && <CalendarPanel service={service} scope="COMPANY" />}
      {(tab === '취업규칙' || tab === '윤리강령' || tab === '세칙') && (
        <PoliciesPanel key={tab} service={service} kind={tab} />
      )}
      {tab === '공단코드' && <OccupationPanel service={service} employees={employees} onNotice={onNotice} />}{' '}
      {tab === '업무 사이트' && <HrSitesPanel />}
      {tab === '공지게시판' && <NoticeBoard service={service} />}
      {tab === '회사정보' && (
        <>
          <form
            className="panel companyForm"
            onSubmit={(e) => {
              e.preventDefault()
              void service
                .saveCompanyInfo(info)
                .then(() => onNotice('회사정보를 저장했습니다.'))
                .catch((e) => setError(e.message))
            }}
          >
            <section className="companyGroup">
              <h3>사업장 기본정보</h3>
              <div className="formGrid three">
                {Object.entries(labels).map(([k, label]) => (
                  <label key={k}>
                    {label}
                    <Input
                      name={k}
                      required
                      value={info[k as keyof typeof labels] ?? ''}
                      onChange={(e) => setInfo({ ...info, [k]: e.target.value })}
                    />
                    {k === 'telephone' && <small>신고 파일에 사용할 회사 번호</small>}
                  </label>
                ))}
                <label>
                  회사설립일
                  <Input
                    name="foundedOn"
                    type="date"
                    value={info.foundedOn ?? ''}
                    onChange={(e) => setInfo({ ...info, foundedOn: e.target.value })}
                  />
                </label>
              </div>
            </section>
            <section className="companyGroup">
              <h3>사업주 부담 요율</h3>
              <div className="formGrid three">
                <label>
                  사업장 산재보험 요율 (사업주 %)
                  <Input
                    name="industrialAccidentEmployerRate"
                    type="number"
                    step="0.001"
                    min="0"
                    max="100"
                    value={info.industrialAccidentEmployerRate ?? ''}
                    onChange={(e) =>
                      setInfo({
                        ...info,
                        industrialAccidentEmployerRate: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                  />
                </label>
                <label>
                  사업주 추가 고용보험 요율 (%)
                  <Input
                    name="employmentInsuranceEmployerAdditionalRate"
                    type="number"
                    step="0.001"
                    min="0"
                    max="100"
                    value={info.employmentInsuranceEmployerAdditionalRate ?? ''}
                    onChange={(e) =>
                      setInfo({
                        ...info,
                        employmentInsuranceEmployerAdditionalRate: e.target.value
                          ? Number(e.target.value)
                          : null,
                      })
                    }
                  />
                </label>
                <label>
                  요율 적용 시작일
                  <Input
                    name="insuranceRateEffectiveFrom"
                    type="date"
                    value={info.insuranceRateEffectiveFrom ?? ''}
                    onChange={(e) => setInfo({ ...info, insuranceRateEffectiveFrom: e.target.value })}
                  />
                </label>
              </div>
            </section>
            <div className="companySave">
              {error && <p role="alert">{error}</p>}
              <Button className="primary">회사정보 저장</Button>
            </div>
          </form>
          <Card className="panel">
            <h3>프로젝트 외부 계약</h3>
            <ScrollTable>
              <table>
                <thead>
                  <tr>
                    <th>성명</th>
                    <th>구분</th>
                    <th>프로젝트</th>
                    <th>계약기간</th>
                    <th>월 계약보수</th>
                    <th>소득구분</th>
                  </tr>
                </thead>
                <tbody>
                  {info.externalContracts?.map((c) => (
                    <tr key={c.id}>
                      <td>{c.name}</td>
                      <td>프리랜서</td>
                      <td>{c.project}</td>
                      <td>
                        {c.startDate} ~ {c.endDate}
                      </td>
                      <td>{c.monthlyFee.toLocaleString()}원</td>
                      <td>사업소득 · 근로자 급여 대상 제외</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ScrollTable>
          </Card>
        </>
      )}
    </section>
  )
}
