import { useEffect, useState } from 'react'
import type { PayrollService } from '../payroll/payrollService'
import type { OccupationMapping } from './operations'
import type { EmployeeView } from '../../domain/types'
import { defaultCompanyInfo, type CompanyInfo } from '../payroll/companyInfo'
import {
  occupationDictionary,
  occupationName,
  occupationSource,
  occupationVersion,
} from './occupationDictionary'
import {
  comwelCodeLinks,
  comwelDepartureCodes,
  comwelImpositionCodes,
  comwelInsuranceCodes,
  comwelNationalityCodes,
  comwelStayQualificationCodes,
  normalizeStayCode,
  type CustomComwelCode,
} from './comwelCodes'
import { Button } from '../../components/ui/button'
import { Input } from '../../components/ui/input'
import { NativeSelect } from '../../components/ui/native-select'
import { Modal } from '../../components/ui/modal'
import { ScrollTable } from '../../components/ScrollTable'

type CodeTab = 'NATIONALITY' | 'STAY' | 'FILING'

export function OccupationPanel({
  service,
  employees,
  onNotice,
}: {
  service: PayrollService
  employees: EmployeeView[]
  onNotice?: (message: string) => void
}) {
  const [rows, setRows] = useState<OccupationMapping[]>([])
  const [info, setInfo] = useState<CompanyInfo>(defaultCompanyInfo)
  const [query, setQuery] = useState('')
  const [comwelQuery, setComwelQuery] = useState('')
  const [codeTab, setCodeTab] = useState<CodeTab>('NATIONALITY')
  const [edit, setEdit] = useState<OccupationMapping | null>(null)
  const [customOpen, setCustomOpen] = useState(false)
  const [customDraft, setCustomDraft] = useState<Omit<CustomComwelCode, 'id'>>({
    category: 'NATIONALITY',
    code: '',
    name: '',
    description: '',
  })
  const [error, setError] = useState('')
  const [savingInfo, setSavingInfo] = useState(false)

  const load = async () => {
    const [ops, company] = await Promise.all([service.operations(), service.companyInfo()])
    setRows(ops.occupationCodeMappings)
    setInfo(company)
  }

  useEffect(() => {
    void load()
  }, [service])

  const teams = [...new Map(employees.map((e) => [e.organizationId, e.organizationName])).entries()]
  const orgName = (id?: string) => teams.find(([key]) => key === id)?.[1] ?? id ?? '회사 전체'
  const found = occupationDictionary.filter((r) => (r.code + ' ' + r.name).includes(query))

  const customCodes = info.customComwelCodes ?? []
  const nationalityList = [
    ...customCodes.filter((c) => c.category === 'NATIONALITY'),
    ...comwelNationalityCodes.filter(
      (c) => !customCodes.some((u) => u.category === 'NATIONALITY' && u.code === c.code),
    ),
  ].filter((r) =>
    `${r.code} ${r.name} ${r.description ?? ''}`.toLowerCase().includes(comwelQuery.trim().toLowerCase()),
  )

  const stayList = [
    ...customCodes.filter((c) => c.category === 'STAY'),
    ...comwelStayQualificationCodes.filter(
      (c) => !customCodes.some((u) => u.category === 'STAY' && u.code === c.code),
    ),
  ].filter((r) =>
    `${r.code} ${r.name} ${r.description ?? ''}`.toLowerCase().includes(comwelQuery.trim().toLowerCase()),
  )

  const saveCompanyComwel = async (nextInfo: CompanyInfo, noticeText: string) => {
    setSavingInfo(true)
    setError('')
    try {
      await service.saveCompanyInfo(nextInfo)
      setInfo(nextInfo)
      onNotice?.(noticeText)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setSavingInfo(false)
    }
  }

  return (
    <div className="stack">
      <section className="panel">
        <div className="dashboardHeading">
          <div>
            <h3>공단코드 · 직종코드</h3>
            <p>
              한국고용직업분류 2018 · 고용보험 및 근로내용확인신고용 3자리 소분류 {occupationDictionary.length}개
            </p>
          </div>
          <Button
            onClick={() =>
              setEdit({
                id: crypto.randomUUID(),
                defaultOccupationCode: '133',
                effectiveFrom: '2026-01-01',
                effectiveTo: null,
                source: occupationSource,
                dictionaryVersion: occupationVersion,
                manualOverride: true,
              })
            }
          >
            직종 매핑 추가
          </Button>
        </div>
        <div className="toolbar">
          <a href={occupationSource} target="_blank" rel="noreferrer">
            공식 직종코드표(법령정보)
          </a>
          <a href={comwelCodeLinks.occupation} target="_blank" rel="noreferrer">
            4대보험 직종코드 조회(D108)
          </a>
        </div>
        <h4>팀·직무별 적용 직종코드</h4>
        <Input
          aria-label="팀·직무 매핑 검색"
          placeholder="팀, 직무 또는 코드 검색"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="occupationDictionary">
          <ScrollTable>
            <table>
              <thead>
                <tr>
                  <th>팀</th>
                  <th>직무</th>
                  <th>코드</th>
                  <th>직종명</th>
                  <th>적용 시작일</th>
                  <th>관리</th>
                </tr>
              </thead>
              <tbody>
                {rows
                  .filter((r) =>
                    (
                      orgName(r.organizationId) +
                      ' ' +
                      (r.job ?? '') +
                      ' ' +
                      r.defaultOccupationCode +
                      ' ' +
                      occupationName(r.defaultOccupationCode)
                    ).includes(query),
                  )
                  .map((r) => (
                    <tr key={r.id}>
                      <td>{orgName(r.organizationId)}</td>
                      <td>{r.job ?? '팀 기본'}</td>
                      <td>{r.defaultOccupationCode}</td>
                      <td>{occupationName(r.defaultOccupationCode)}</td>
                      <td>{r.effectiveFrom}</td>
                      <td>
                        <Button onClick={() => setEdit({ ...r })}>수정</Button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </ScrollTable>
        </div>
        <h4>공식 직종코드 검색</h4>
        <Input
          aria-label="직종코드 검색"
          placeholder="코드 또는 직종명 검색"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="occupationDictionary">
          <ScrollTable>
            <table>
              <thead>
                <tr>
                  <th>코드</th>
                  <th>직종명</th>
                </tr>
              </thead>
              <tbody>
                {found.map((r) => (
                  <tr key={r.code}>
                    <td>{r.code}</td>
                    <td>{r.name}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollTable>
        </div>
      </section>

      <section className="panel">
        <form
          className="companyForm"
          onSubmit={(e) => {
            e.preventDefault()
            void saveCompanyComwel(info, '회사 공단 신고 기본코드를 저장했습니다.')
          }}
        >
          <section className="companyGroup">
            <h3>근로복지공단 양식 작성용 회사 기본코드</h3>
            <p className="sectionNote">
              일용직 근로내용확인신고서 엑셀 내보내기 시 개별 일용직에 별도 코드가 지정되지 않은 경우 아래
              회사 기본코드가 자동 적용됩니다.
            </p>
            <div className="formGrid three">
              <label>
                신고 보험구분 기본코드
                <NativeSelect
                  value={String(info.insuranceCode ?? 5)}
                  onChange={(e) => setInfo({ ...info, insuranceCode: Number(e.target.value) })}
                >
                  {comwelInsuranceCodes.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} · {c.name}
                    </option>
                  ))}
                </NativeSelect>
              </label>
              <label>
                내국인 기본 국적코드 (3자리)
                <NativeSelect
                  value={info.nationalityCode ?? '100'}
                  onChange={(e) => setInfo({ ...info, nationalityCode: e.target.value })}
                >
                  {[
                    ...customCodes.filter((c) => c.category === 'NATIONALITY'),
                    ...comwelNationalityCodes.filter(
                      (c) => !customCodes.some((u) => u.category === 'NATIONALITY' && u.code === c.code),
                    ),
                  ].map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} · {c.name}
                    </option>
                  ))}
                </NativeSelect>
              </label>
              <label>
                회사 기본 직종코드 (3자리)
                <NativeSelect
                  value={info.occupationCode}
                  onChange={(e) => setInfo({ ...info, occupationCode: e.target.value })}
                >
                  {occupationDictionary.map((r) => (
                    <option key={r.code} value={r.code}>
                      {r.code} · {r.name}
                    </option>
                  ))}
                </NativeSelect>
              </label>
              <label>
                일용직 기본 이직사유코드
                <NativeSelect
                  value={String(info.departureCode ?? 1)}
                  onChange={(e) => setInfo({ ...info, departureCode: Number(e.target.value) })}
                >
                  {comwelDepartureCodes.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} · {c.name}
                    </option>
                  ))}
                </NativeSelect>
              </label>
              <label>
                국세청 일용근로소득 동시신고
                <NativeSelect
                  value={info.ntsDailyTaxReport ?? 'Y'}
                  onChange={(e) =>
                    setInfo({ ...info, ntsDailyTaxReport: e.target.value as 'Y' | '' })
                  }
                >
                  <option value="Y">Y · 토탈서비스 동시신고 (지급월·세액 자동기재)</option>
                  <option value="">공란 · 국세청 별도신고</option>
                </NativeSelect>
              </label>
              <label>
                보험료부과구분 기본 부호 (해당 시 2자리)
                <Input
                  placeholder="일반 사업장은 공란"
                  maxLength={2}
                  value={info.impositionCode ?? ''}
                  onChange={(e) => setInfo({ ...info, impositionCode: e.target.value.trim() })}
                />
              </label>
              <label>
                보험료부과구분 기본 사유 (해당 시 2자리)
                <Input
                  placeholder="일반 사업장은 공란"
                  maxLength={2}
                  value={info.impositionReasonCode ?? ''}
                  onChange={(e) => setInfo({ ...info, impositionReasonCode: e.target.value.trim() })}
                />
              </label>
            </div>
          </section>
          <div className="companySave">
            <Button className="primary" disabled={savingInfo}>
              회사 공단코드 저장
            </Button>
          </div>
        </form>
      </section>

      <section className="panel">
        <div className="dashboardHeading">
          <div>
            <h3>근로복지공단 국적코드 · 체류자격 · 신고구분 코드표</h3>
            <p>
              고용·산재보험 토탈서비스 근로내용확인신고 엑셀 양식 기준 (국적코드 3자리, 체류자격 하이픈 제외)
            </p>
          </div>
          <Button
            onClick={() => {
              setCustomDraft({
                category: codeTab === 'STAY' ? 'STAY' : codeTab === 'FILING' ? 'IMPOSITION' : 'NATIONALITY',
                code: '',
                name: '',
                description: '',
              })
              setCustomOpen(true)
            }}
          >
            + 회사 공단코드 추가
          </Button>
        </div>
        <div className="moduleTabs">
          <Button
            type="button"
            className={codeTab === 'NATIONALITY' ? 'active' : ''}
            onClick={() => setCodeTab('NATIONALITY')}
          >
            근로복지공단 국적코드 ({nationalityList.length})
          </Button>
          <Button
            type="button"
            className={codeTab === 'STAY' ? 'active' : ''}
            onClick={() => setCodeTab('STAY')}
          >
            외국인 체류자격코드 ({stayList.length})
          </Button>
          <Button
            type="button"
            className={codeTab === 'FILING' ? 'active' : ''}
            onClick={() => setCodeTab('FILING')}
          >
            보험구분 · 이직사유 · 부과구분
          </Button>
        </div>
        <div className="toolbar">
          <Input
            aria-label="공단코드 검색"
            placeholder="국가명, 체류자격 또는 코드 검색 (예: 100, 베트남, 185, H25)"
            value={comwelQuery}
            onChange={(e) => setComwelQuery(e.target.value)}
          />
          <a href={comwelCodeLinks.nationality} target="_blank" rel="noreferrer">
            공단 국적코드 원문 조회(A151)
          </a>
          <a href={comwelCodeLinks.imposition} target="_blank" rel="noreferrer">
            보험료부과구분 조회(C201)
          </a>
        </div>

        {codeTab === 'NATIONALITY' && (
          <div className="occupationDictionary">
            <ScrollTable>
              <table>
                <thead>
                  <tr>
                    <th>국적코드 (3자리)</th>
                    <th>국가명</th>
                    <th>비고 / 구분</th>
                    <th>구분</th>
                  </tr>
                </thead>
                <tbody>
                  {nationalityList.map((r) => {
                    const custom = customCodes.find(
                      (c) => c.category === 'NATIONALITY' && c.code === r.code,
                    )
                    return (
                      <tr key={r.code}>
                        <td>
                          <strong>{r.code}</strong>
                        </td>
                        <td>{r.name}</td>
                        <td>{r.description || '—'}</td>
                        <td>
                          {custom ? (
                            <Button
                              className="linkButton dangerText"
                              onClick={() =>
                                void saveCompanyComwel(
                                  {
                                    ...info,
                                    customComwelCodes: customCodes.filter((c) => c.id !== custom.id),
                                  },
                                  '사용자 추가 국적코드를 삭제했습니다.',
                                )
                              }
                            >
                              삭제
                            </Button>
                          ) : (
                            '공단 표준'
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </ScrollTable>
          </div>
        )}

        {codeTab === 'STAY' && (
          <div className="occupationDictionary">
            <ScrollTable>
              <table>
                <thead>
                  <tr>
                    <th>신고용 체류자격코드 (&apos;-&apos; 제외)</th>
                    <th>체류자격명</th>
                    <th>설명</th>
                    <th>구분</th>
                  </tr>
                </thead>
                <tbody>
                  {stayList.map((r) => {
                    const custom = customCodes.find((c) => c.category === 'STAY' && c.code === r.code)
                    return (
                      <tr key={r.code}>
                        <td>
                          <strong>{r.code}</strong>
                        </td>
                        <td>{r.name}</td>
                        <td>{r.description || '—'}</td>
                        <td>
                          {custom ? (
                            <Button
                              className="linkButton dangerText"
                              onClick={() =>
                                void saveCompanyComwel(
                                  {
                                    ...info,
                                    customComwelCodes: customCodes.filter((c) => c.id !== custom.id),
                                  },
                                  '사용자 추가 체류자격코드를 삭제했습니다.',
                                )
                              }
                            >
                              삭제
                            </Button>
                          ) : (
                            '공단 서식 기준'
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </ScrollTable>
          </div>
        )}

        {codeTab === 'FILING' && (
          <div className="stack">
            <ScrollTable>
              <table>
                <thead>
                  <tr>
                    <th>항목</th>
                    <th>코드</th>
                    <th>명칭</th>
                    <th>작성 기준</th>
                  </tr>
                </thead>
                <tbody>
                  {comwelInsuranceCodes.map((r) => (
                    <tr key={'INS-' + r.code}>
                      <td>보험구분</td>
                      <td>
                        <strong>{r.code}</strong>
                      </td>
                      <td>{r.name}</td>
                      <td>{r.description}</td>
                    </tr>
                  ))}
                  {comwelDepartureCodes.map((r) => (
                    <tr key={'DEP-' + r.code}>
                      <td>이직사유코드</td>
                      <td>
                        <strong>{r.code}</strong>
                      </td>
                      <td>{r.name}</td>
                      <td>{r.description}</td>
                    </tr>
                  ))}
                  {[
                    ...customCodes.filter((c) => c.category === 'IMPOSITION'),
                    ...comwelImpositionCodes,
                  ].map((r) => (
                    <tr key={'IMP-' + r.code}>
                      <td>보험료부과구분</td>
                      <td>
                        <strong>{r.code}</strong>
                      </td>
                      <td>{r.name}</td>
                      <td>{r.description}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ScrollTable>
          </div>
        )}
      </section>

      {error && <p role="alert">{error}</p>}

      {edit && (
        <Modal onClose={() => setEdit(null)}>
          <form
            className="modal"
            onSubmit={(e) => {
              e.preventDefault()
              void service
                .saveOperation('occupationCodeMappings', { ...edit, manualOverride: true })
                .then(() => {
                  setEdit(null)
                  return load()
                })
                .catch((e) => setError(e.message))
            }}
          >
            <h3>팀·직무 직종코드 설정</h3>
            <label>
              팀
              <NativeSelect
                value={edit.organizationId ?? ''}
                onChange={(e) => setEdit({ ...edit, organizationId: e.target.value || undefined })}
              >
                <option value="">회사 전체</option>
                {teams.map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </NativeSelect>
            </label>
            <label>
              직무
              <Input
                value={edit.job ?? ''}
                onChange={(e) => setEdit({ ...edit, job: e.target.value || undefined })}
              />
            </label>
            <label>
              공식 직종
              <NativeSelect
                value={edit.defaultOccupationCode}
                onChange={(e) => setEdit({ ...edit, defaultOccupationCode: e.target.value })}
              >
                {occupationDictionary.map((r) => (
                  <option key={r.code} value={r.code}>
                    {r.code} · {r.name}
                  </option>
                ))}
              </NativeSelect>
            </label>
            <label>
              적용 시작일
              <Input
                type="date"
                required
                value={edit.effectiveFrom}
                onChange={(e) => setEdit({ ...edit, effectiveFrom: e.target.value })}
              />
            </label>
            <label>
              적용 종료일
              <Input
                type="date"
                value={edit.effectiveTo ?? ''}
                onChange={(e) => setEdit({ ...edit, effectiveTo: e.target.value || null })}
              />
            </label>
            <div className="modalActions">
              <Button type="button" onClick={() => setEdit(null)}>
                닫기
              </Button>
              <Button className="primary">저장</Button>
            </div>
          </form>
        </Modal>
      )}

      {customOpen && (
        <Modal onClose={() => setCustomOpen(false)}>
          <form
            className="modal"
            onSubmit={(e) => {
              e.preventDefault()
              const normalizedCode =
                customDraft.category === 'STAY'
                  ? normalizeStayCode(customDraft.code)
                  : customDraft.code.trim()
              if (customDraft.category === 'NATIONALITY' && !/^\d{3}$/.test(normalizedCode)) {
                setError('국적코드는 3자리 숫자로 입력하세요.')
                return
              }
              if (!normalizedCode || !customDraft.name.trim()) {
                setError('코드와 명칭을 모두 입력하세요.')
                return
              }
              const nextItem: CustomComwelCode = {
                id: 'COMWEL-' + crypto.randomUUID(),
                category: customDraft.category,
                code: normalizedCode,
                name: customDraft.name.trim(),
                description: customDraft.description?.trim() ?? '',
              }
              const nextList = [
                ...customCodes.filter(
                  (c) => !(c.category === nextItem.category && c.code === nextItem.code),
                ),
                nextItem,
              ]
              void saveCompanyComwel(
                { ...info, customComwelCodes: nextList },
                '회사 공단코드를 추가했습니다.',
              ).then(() => setCustomOpen(false))
            }}
          >
            <h3>회사 공단코드 추가</h3>
            <label>
              코드 분류
              <NativeSelect
                value={customDraft.category}
                onChange={(e) =>
                  setCustomDraft({
                    ...customDraft,
                    category: e.target.value as CustomComwelCode['category'],
                  })
                }
              >
                <option value="NATIONALITY">근로복지공단 국적코드 (3자리)</option>
                <option value="STAY">외국인 체류자격코드 (&apos;-&apos; 제외)</option>
                <option value="IMPOSITION">보험료부과구분 코드</option>
              </NativeSelect>
            </label>
            <label>
              코드값
              <Input
                required
                placeholder={
                  customDraft.category === 'NATIONALITY'
                    ? '예: 185'
                    : customDraft.category === 'STAY'
                      ? '예: H25'
                      : '예: 51'
                }
                value={customDraft.code}
                onChange={(e) => setCustomDraft({ ...customDraft, code: e.target.value })}
              />
            </label>
            <label>
              명칭
              <Input
                required
                placeholder={
                  customDraft.category === 'NATIONALITY'
                    ? '예: 베트남'
                    : customDraft.category === 'STAY'
                      ? '예: 추첨 방문취업 (H-2-5)'
                      : '예: 부호 51 · 사유 09'
                }
                value={customDraft.name}
                onChange={(e) => setCustomDraft({ ...customDraft, name: e.target.value })}
              />
            </label>
            <label>
              설명 / 비고
              <Input
                value={customDraft.description ?? ''}
                onChange={(e) => setCustomDraft({ ...customDraft, description: e.target.value })}
              />
            </label>
            <div className="modalActions">
              <Button type="button" onClick={() => setCustomOpen(false)}>
                취소
              </Button>
              <Button className="primary">추가 저장</Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
