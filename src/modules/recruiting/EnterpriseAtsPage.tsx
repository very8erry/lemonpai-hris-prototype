import { useMemo, useState } from 'react'
import {
  BarChart3,
  BriefcaseBusiness,
  CalendarClock,
  GitBranch,
  Link2,
  MessageSquare,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react'
import { Button } from '../../components/ui/button'
import { Input } from '../../components/ui/input'
import { Modal } from '../../components/ui/modal'
import { NativeSelect } from '../../components/ui/native-select'
import { ScrollTable } from '../../components/ScrollTable'
import {
  atsFeatureMatrix,
  atsStages,
  computeAtsAnalytics,
  defaultEnterpriseAtsState,
  loadEnterpriseAtsState,
  saveEnterpriseAtsState,
  type AtsCandidate,
  type AtsStage,
  type EnterpriseAtsState,
} from './enterpriseAtsData'

const tabs = [
  '파이프라인 · 지원자',
  '공고 · 멀티채널 배포',
  '구조화 면접 · 스코어카드',
  '노코드 자동화',
  '인재풀 TRM · 소싱',
  '애널리틱스 · 병목 분석',
  '연동 · 기능 비교표',
] as const

export function EnterpriseAtsPage() {
  const [state, setState] = useState<EnterpriseAtsState>(() => loadEnterpriseAtsState())
  const [tab, setTab] = useState<(typeof tabs)[number]>('파이프라인 · 지원자')
  const [jobFilter, setJobFilter] = useState('ALL')
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [newRule, setNewRule] = useState({ name: '', trigger: '지원자 단계 = 서류검토', condition: '모든 공고', action: '담당자 Slack 알림 발송' })

  const commit = (next: EnterpriseAtsState, msg?: string) => {
    setState(next)
    saveEnterpriseAtsState(next)
    if (msg) setNotice(msg)
  }

  const analytics = useMemo(() => computeAtsAnalytics(state), [state])
  const filteredCandidates = useMemo(
    () => state.candidates.filter((c) => jobFilter === 'ALL' || c.jobId === jobFilter),
    [jobFilter, state.candidates],
  )
  const selectedCandidate = useMemo(
    () => state.candidates.find((c) => c.id === selectedCandidateId) ?? null,
    [selectedCandidateId, state.candidates],
  )

  const moveStage = (id: string, stage: AtsStage) => {
    const next = {
      ...state,
      candidates: state.candidates.map((c) =>
        c.id === id ? { ...c, stage, daysInStage: 0 } : c,
      ),
    }
    commit(next, `지원자 단계를 '${stage}'(으)로 이동했습니다.`)
  }

  const sendKakao = (c: AtsCandidate) => {
    const next = {
      ...state,
      candidates: state.candidates.map((x) =>
        x.id === c.id ? { ...x, kakaoSentCount: x.kakaoSentCount + 1 } : x,
      ),
    }
    commit(next, `[그리팅 강점] ${c.name}님에게 '${c.stage}' 단계 카카오 알림톡을 발송(시뮬레이션)했습니다.`)
  }

  const toggleBlind = (c: AtsCandidate) => {
    const next = {
      ...state,
      candidates: state.candidates.map((x) =>
        x.id === c.id ? { ...x, blindLocked: !x.blindLocked } : x,
      ),
    }
    commit(next, `[Greenhouse 강점] ${c.name}님의 블라인드 피드백 잠금을 ${!c.blindLocked ? '설정' : '해제'}했습니다.`)
  }

  const convertTalentToPipeline = (talentId: string) => {
    const talent = state.talentPool.find((t) => t.id === talentId)
    if (!talent) return
    const targetJob = state.jobs.find((j) => j.status === '모집중') ?? state.jobs[0]
    const created: AtsCandidate = {
      id: `EC-TRM-${Date.now()}`,
      name: talent.name,
      jobId: targetJob.id,
      source: `TRM(${talent.sourceTag})`,
      stage: '서류검토',
      appliedAt: '2026-12-25',
      daysInStage: 0,
      matchScore: 89,
      referenceStatus: '요청전',
      retentionDaysLeft: 180,
      kakaoSentCount: 0,
      blindLocked: false,
      tags: [talent.sourceTag, '인재풀전환'],
      scorecards: [],
    }
    const next: EnterpriseAtsState = {
      ...state,
      candidates: [created, ...state.candidates],
      talentPool: state.talentPool.map((t) =>
        t.id === talentId ? { ...t, replyStatus: '파이프라인전환' } : t,
      ),
    }
    commit(next, `[Lever 강점] ${talent.name}님을 '${targetJob.title}' 파이프라인으로 전환했습니다.`)
  }

  return (
    <section className="eatsPage">
      <div className="eatsHeader">
        <div className="eatsTitleRow">
          <h2>채용 (외부 연계형 ATS)</h2>
          <span className="eatsBadge">상용 ATS 공통 6종 + 5대 벤더 강점 모듈 통합</span>
          <span className="eatsBadge ok">로컬 분리됨 · 기존 로컬은 &apos;채용 (로컬)&apos;</span>
        </div>
        <div className="toolbar">
          <Button
            variant="outline"
            onClick={() => {
              const reset = defaultEnterpriseAtsState()
              commit(reset, '외부 연계형 ATS 실습 데이터를 초기화했습니다.')
            }}
          >
            <RotateCcw size={14} />
            데모 초기화
          </Button>
        </div>
      </div>

      <div className="eatsKpiGrid">
        <div className="eatsKpiCard">
          <span>모집 중 공고 (멀티채널)</span>
          <strong>{analytics.openJobs}건</strong>
        </div>
        <div className="eatsKpiCard">
          <span>통합 파이프라인 지원자</span>
          <strong>{analytics.totalCandidates}명</strong>
        </div>
        <div className="eatsKpiCard">
          <span>병목 단계 (Ashby 분석)</span>
          <strong style={{ fontSize: 16 }}>
            {analytics.bottleneck ? `${analytics.bottleneck.stage} (${analytics.bottleneck.avgDays}일)` : '없음'}
          </strong>
        </div>
        <div className="eatsKpiCard">
          <span>개인정보 파기 D-30 임박</span>
          <strong style={{ color: analytics.expiringCount > 0 ? '#b91c1c' : '#047857' }}>
            {analytics.expiringCount}명
          </strong>
        </div>
      </div>

      <div className="moduleTabs">
        {tabs.map((t) => (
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

      {notice && (
        <p className="remStatusNote" role="status">
          {notice}
        </p>
      )}

      {tab === '파이프라인 · 지원자' && (
        <>
          <div className="toolbar" style={{ flexWrap: 'wrap', gap: 8 }}>
            <NativeSelect
              aria-label="공고 필터"
              value={jobFilter}
              onChange={(e) => setJobFilter(e.target.value)}
              style={{ width: 260 }}
            >
              <option value="ALL">전체 채용공고 ({state.jobs.length}건)</option>
              {state.jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.title}
                </option>
              ))}
            </NativeSelect>
            <span className="eatsBadge vendor">그리팅 강점: 채용절차법 파기 타이머 · 카카오 알림톡</span>
            <span className="eatsBadge">카드를 눌러 상세·단계 이동·알림톡 발송</span>
          </div>

          <div className="eatsKanban">
            {atsStages.map((stage) => {
              const list = filteredCandidates.filter((c) => c.stage === stage)
              return (
                <div className="eatsCol" key={stage}>
                  <div className="eatsColHead">
                    <span>{stage}</span>
                    <span>{list.length}</span>
                  </div>
                  {list.map((c) => {
                    const job = state.jobs.find((j) => j.id === c.jobId)
                    return (
                      <div
                        key={c.id}
                        className="eatsCard"
                        role="button"
                        tabIndex={0}
                        onClick={() => setSelectedCandidateId(c.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') setSelectedCandidateId(c.id)
                        }}
                      >
                        <div className="eatsCardTop">
                          <strong>{c.name}</strong>
                          <span className="eatsBadge" style={{ fontSize: 10, padding: '1px 6px' }}>
                            적합 {c.matchScore}%
                          </span>
                        </div>
                        <div style={{ fontSize: 11.5, color: '#475569' }}>{job?.title}</div>
                        <div className="eatsCardMeta">
                          <span>{c.source}</span>
                          <span>체류 {c.daysInStage}일</span>
                        </div>
                        <div className="eatsTags">
                          {c.tags.map((tag) => (
                            <span className="eatsTag" key={tag}>
                              {tag}
                            </span>
                          ))}
                        </div>
                        {c.stage === '불합격' && (
                          <span className={`eatsRetention${c.retentionDaysLeft <= 30 ? ' urgent' : ''}`}>
                            <ShieldCheck size={11} style={{ verticalAlign: 'middle' }} /> 파기 D-{c.retentionDaysLeft}
                          </span>
                        )}
                      </div>
                    )
                  })}
                </div>
              )
            })}
          </div>
        </>
      )}

      {tab === '공고 · 멀티채널 배포' && (
        <div className="panel">
          <h3>멀티채널 공고 동시 게시 (원티드 · 사람인 · 잡코리아 · 리멤버 · LinkedIn)</h3>
          <ScrollTable>
            <table>
              <thead>
                <tr>
                  <th>공고명</th>
                  <th>조직 · 채용담당</th>
                  <th>인원</th>
                  <th>상태</th>
                  <th>채용 페이지 URL</th>
                  <th>외부 배포 채널 토글</th>
                </tr>
              </thead>
              <tbody>
                {state.jobs.map((j) => (
                  <tr key={j.id}>
                    <td>
                      <strong>{j.title}</strong>
                    </td>
                    <td>
                      {j.team} · {j.hiringManager}
                    </td>
                    <td>{j.headcount}명</td>
                    <td>
                      <span className={`status ${j.status === '모집중' ? 'active' : 'leave'}`}>
                        {j.status}
                      </span>
                    </td>
                    <td>
                      <code style={{ fontSize: 11.5 }}>/{j.careerSlug}</code>
                    </td>
                    <td>
                      <div className="eatsTags">
                        {state.channels
                          .filter((ch) => ch.category === '채용플랫폼')
                          .map((ch) => {
                            const active = j.publishedChannels.includes(ch.id)
                            return (
                              <Button
                                key={ch.id}
                                size="sm"
                                variant={active ? 'default' : 'outline'}
                                onClick={() => {
                                  const publishedChannels = active
                                    ? j.publishedChannels.filter((id) => id !== ch.id)
                                    : [...j.publishedChannels, ch.id]
                                  commit(
                                    {
                                      ...state,
                                      jobs: state.jobs.map((x) =>
                                        x.id === j.id ? { ...x, publishedChannels } : x,
                                      ),
                                    },
                                    `${j.title}의 ${ch.name} 게시를 ${active ? '중지' : '활성화'}했습니다.`,
                                  )
                                }}
                              >
                                {ch.name}
                              </Button>
                            )
                          })}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollTable>
        </div>
      )}

      {tab === '구조화 면접 · 스코어카드' && (
        <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="eatsTitleRow">
            <h3 style={{ margin: 0 }}>구조화 면접 키트 & 블라인드 스코어카드</h3>
            <span className="eatsBadge vendor">Greenhouse 강점</span>
          </div>
          <p style={{ margin: 0, fontSize: 12.5, color: '#64748b' }}>
            면접관별 필수 질문·채점 기준(문제해결/협업/직무적합)을 표준화하고, 본인 평가 제출 전까지 타 면접관 의견을 잠금(Blind) 처리해 확증편향을 방지합니다.
          </p>
          <ScrollTable>
            <table>
              <thead>
                <tr>
                  <th>지원자</th>
                  <th>단계</th>
                  <th>자가 예약 일정 (캘린더)</th>
                  <th>블라인드 잠금</th>
                  <th>제출된 스코어카드</th>
                  <th>조치</th>
                </tr>
              </thead>
              <tbody>
                {state.candidates
                  .filter((c) => ['1차 실무면접', '2차 컬처핏', '처우협의', '입사확정'].includes(c.stage))
                  .map((c) => (
                    <tr key={c.id}>
                      <td>
                        <strong>{c.name}</strong>
                      </td>
                      <td>{c.stage}</td>
                      <td>
                        <CalendarClock size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                        {c.selfScheduledSlot || '슬롯 미발송'}
                      </td>
                      <td>
                        <span className={`eatsBadge${c.blindLocked ? ' warn' : ' ok'}`}>
                          {c.blindLocked ? '잠금중' : '공개'}
                        </span>
                      </td>
                      <td>
                        {c.scorecards.length === 0
                          ? '미배정'
                          : c.scorecards.map((sc) => (
                              <div key={sc.interviewer} style={{ fontSize: 12 }}>
                                <strong>{sc.interviewer}</strong> ({sc.role}):{' '}
                                {c.blindLocked && !sc.submitted
                                  ? '제출 대기 (비공개)'
                                  : `${sc.recommendation} · 평균 ${((sc.scores.problemSolving + sc.scores.collaboration + sc.scores.roleFit) / 3).toFixed(1)}/5`}
                              </div>
                            ))}
                      </td>
                      <td>
                        <Button size="sm" variant="outline" onClick={() => toggleBlind(c)}>
                          {c.blindLocked ? '잠금 해제' : '블라인드 잠금'}
                        </Button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </ScrollTable>
        </div>
      )}

      {tab === '노코드 자동화' && (
        <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="eatsTitleRow">
            <h3 style={{ margin: 0 }}>Trigger → Condition → Action 노코드 워크플로우</h3>
            <span className="eatsBadge vendor">나인하이어 강점</span>
          </div>
          {state.automations.map((rule) => (
            <div className="eatsRuleCard" key={rule.id}>
              <div>
                <strong>{rule.name}</strong>
                <div className="eatsRuleFlow">
                  <span className="eatsFlowChip">트리거: {rule.trigger}</span>
                  <span>→</span>
                  <span className="eatsFlowChip">조건: {rule.condition}</span>
                  <span>→</span>
                  <span className="eatsFlowChip action">실행: {rule.action}</span>
                  <span style={{ color: '#64748b' }}>누적 {rule.runCount}회 실행</span>
                </div>
              </div>
              <Button
                size="sm"
                variant={rule.enabled ? 'default' : 'outline'}
                onClick={() =>
                  commit(
                    {
                      ...state,
                      automations: state.automations.map((r) =>
                        r.id === rule.id ? { ...r, enabled: !r.enabled } : r,
                      ),
                    },
                    `'${rule.name}' 자동화를 ${rule.enabled ? '중지' : '활성화'}했습니다.`,
                  )
                }
              >
                <GitBranch size={13} />
                {rule.enabled ? '사용중' : '중지됨'}
              </Button>
            </div>
          ))}
          <form
            className="eatsRuleCard"
            onSubmit={(e) => {
              e.preventDefault()
              if (!newRule.name.trim()) return
              commit(
                {
                  ...state,
                  automations: [
                    ...state.automations,
                    { id: `AR-${Date.now()}`, ...newRule, enabled: true, runCount: 0 },
                  ],
                },
                '새 노코드 자동화 규칙을 추가했습니다.',
              )
              setNewRule({ ...newRule, name: '' })
            }}
          >
            <div className="toolbar" style={{ flexWrap: 'wrap', gap: 6, width: '100%' }}>
              <Input
                placeholder="새 자동화 규칙명"
                value={newRule.name}
                onChange={(e) => setNewRule({ ...newRule, name: e.target.value })}
                style={{ width: 210 }}
              />
              <Input
                placeholder="트리거"
                value={newRule.trigger}
                onChange={(e) => setNewRule({ ...newRule, trigger: e.target.value })}
                style={{ width: 170 }}
              />
              <Input
                placeholder="실행 액션"
                value={newRule.action}
                onChange={(e) => setNewRule({ ...newRule, action: e.target.value })}
                style={{ width: 210 }}
              />
              <Button type="submit" variant="default">
                <Plus size={14} />
                규칙 추가
              </Button>
            </div>
          </form>
        </div>
      )}

      {tab === '인재풀 TRM · 소싱' && (
        <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="eatsTitleRow">
            <h3 style={{ margin: 0 }}>TRM 잠재 후보자 · Silver Medalist 관계 관리</h3>
            <span className="eatsBadge vendor">Lever 강점</span>
          </div>
          <ScrollTable>
            <table>
              <thead>
                <tr>
                  <th>성명</th>
                  <th>현 소속 · 직무</th>
                  <th>경력</th>
                  <th>유형</th>
                  <th>아웃바운드 시퀀스</th>
                  <th>최근 접점</th>
                  <th>상태</th>
                  <th>전환</th>
                </tr>
              </thead>
              <tbody>
                {state.talentPool.map((t) => (
                  <tr key={t.id}>
                    <td>
                      <strong>{t.name}</strong>
                    </td>
                    <td>
                      {t.currentCompany} · {t.role}
                    </td>
                    <td>{t.experienceYears}년</td>
                    <td>
                      <span className="eatsTag">{t.sourceTag}</span>
                    </td>
                    <td>
                      {t.sequenceStep}
                      <div style={{ fontSize: 11, color: '#64748b' }}>{t.notes}</div>
                    </td>
                    <td>{t.lastContactAt}</td>
                    <td>{t.replyStatus}</td>
                    <td>
                      <Button
                        size="sm"
                        disabled={t.replyStatus === '파이프라인전환'}
                        variant={t.replyStatus === '파이프라인전환' ? 'outline' : 'default'}
                        onClick={() => convertTalentToPipeline(t.id)}
                      >
                        <UserPlus size={13} />
                        {t.replyStatus === '파이프라인전환' ? '전환완료' : '파이프라인 이동'}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollTable>
        </div>
      )}

      {tab === '애널리틱스 · 병목 분석' && (
        <div className="eatsGrid2">
          <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="eatsTitleRow">
              <h3 style={{ margin: 0 }}>
                <BarChart3 size={15} style={{ verticalAlign: 'middle', marginRight: 5 }} />
                채용 퍼널 · 단계별 평균 체류일
              </h3>
              <span className="eatsBadge vendor">Ashby 강점</span>
            </div>
            {analytics.stageCounts.map((s) => (
              <div className="eatsFunnelRow" key={s.stage}>
                <strong>{s.stage}</strong>
                <div className="eatsFunnelTrack">
                  <div
                    className="eatsFunnelFill"
                    style={{
                      width: `${analytics.totalCandidates ? (s.count / analytics.totalCandidates) * 100 : 0}%`,
                    }}
                  />
                </div>
                <span>{s.count}명</span>
                <span style={{ color: s.avgDays >= 7 ? '#b45309' : '#64748b' }}>
                  평균 {s.avgDays}일
                </span>
              </div>
            ))}
          </div>

          <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h3 style={{ margin: 0 }}>채널별 전환 효율 · 면접관 편차 지수</h3>
            <ScrollTable>
              <table>
                <thead>
                  <tr>
                    <th>유입 채널</th>
                    <th>지원</th>
                    <th>면접진출</th>
                    <th>입사확정</th>
                  </tr>
                </thead>
                <tbody>
                  {analytics.sourceStats.map((s) => (
                    <tr key={s.source}>
                      <td>{s.source}</td>
                      <td>{s.total}명</td>
                      <td>{s.advanced}명</td>
                      <td>{s.hired}명</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ScrollTable>
            <ScrollTable>
              <table>
                <thead>
                  <tr>
                    <th>면접관</th>
                    <th>평가건수</th>
                    <th>평균 점수</th>
                    <th>편차 성향</th>
                  </tr>
                </thead>
                <tbody>
                  {analytics.calibration.map((c) => (
                    <tr key={c.name}>
                      <td>{c.name}</td>
                      <td>{c.count}건</td>
                      <td>{c.mean.toFixed(2)} / 5</td>
                      <td>
                        <span className={`eatsBadge${c.biasLabel === '균형' ? ' ok' : ' warn'}`}>
                          {c.biasLabel}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ScrollTable>
          </div>
        </div>
      )}

      {tab === '연동 · 기능 비교표' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="panel">
            <h3>
              <Link2 size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
              외부 플랫폼 연동 상태 (시뮬레이션)
            </h3>
            <div className="eatsChannelGrid">
              {state.channels.map((ch) => (
                <div className="eatsChannelCard" key={ch.id}>
                  <div className="eatsCardTop">
                    <strong>{ch.name}</strong>
                    <span className={`eatsBadge${ch.connected ? ' ok' : ''}`}>
                      {ch.connected ? '연결됨' : '미연결'}
                    </span>
                  </div>
                  <div style={{ fontSize: 11.5, color: '#64748b' }}>
                    {ch.category} · 최근 동기화 {ch.lastSyncedAt}
                  </div>
                  <div style={{ fontSize: 11.5, color: '#334155' }}>
                    단가 기준: {ch.costPerHireWon.toLocaleString()}원
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      commit(
                        {
                          ...state,
                          channels: state.channels.map((x) =>
                            x.id === ch.id
                              ? { ...x, connected: !x.connected, lastSyncedAt: !x.connected ? '방금 전' : '미연결' }
                              : x,
                          ),
                        },
                        `${ch.name} 연동을 ${ch.connected ? '해제' : '연결'}했습니다.`,
                      )
                    }
                  >
                    {ch.connected ? '연결 해제' : '연결하기'}
                  </Button>
                </div>
              ))}
            </div>
          </div>

          <div className="panel">
            <h3>
              <Sparkles size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
              ATS 공통 모듈 6종 & 글로벌·국내 5대 벤더 차별 강점 매핑
            </h3>
            <ScrollTable>
              <table>
                <thead>
                  <tr>
                    <th>구분</th>
                    <th>벤더 / 출처</th>
                    <th>모듈명</th>
                    <th>핵심 내용</th>
                    <th>탑재 탭</th>
                  </tr>
                </thead>
                <tbody>
                  {atsFeatureMatrix.map((f, i) => (
                    <tr key={i}>
                      <td>
                        <span className={`eatsBadge${f.kind === 'VENDOR' ? ' vendor' : ''}`}>
                          {f.kind === 'COMMON' ? '공통 표준' : '차별 강점'}
                        </span>
                      </td>
                      <td>
                        <strong>{f.vendor ?? '전 ATS 공통'}</strong>
                      </td>
                      <td>{f.title}</td>
                      <td>{f.description}</td>
                      <td>{f.moduleTab}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ScrollTable>
          </div>
        </div>
      )}

      {selectedCandidate && (
        <Modal className="modalBackdrop" onClose={() => setSelectedCandidateId(null)}>
          <div className="modal" role="dialog" aria-modal="true" style={{ width: 'min(640px, 94vw)' }}>
            <div className="remDetailHeader">
              <div>
                <h3>
                  <Users size={16} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                  {selectedCandidate.name} · {state.jobs.find((j) => j.id === selectedCandidate.jobId)?.title}
                </h3>
                <p>
                  유입: {selectedCandidate.source} · 적합도 {selectedCandidate.matchScore}% · 지원일{' '}
                  {selectedCandidate.appliedAt}
                </p>
              </div>
              <Button variant="outline" onClick={() => setSelectedCandidateId(null)}>
                닫기
              </Button>
            </div>
            <div className="formGrid">
              <label>
                전형 단계 이동
                <NativeSelect
                  value={selectedCandidate.stage}
                  onChange={(e) => moveStage(selectedCandidate.id, e.target.value as AtsStage)}
                >
                  {atsStages.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </NativeSelect>
              </label>
              <label>
                채용절차법 파기 잔여일 (그리팅)
                <Input readOnly value={`D-${selectedCandidate.retentionDaysLeft}`} />
              </label>
            </div>
            <div className="toolbar" style={{ flexWrap: 'wrap', gap: 8 }}>
              <Button onClick={() => sendKakao(selectedCandidate)}>
                <MessageSquare size={14} />
                카카오 알림톡 발송 ({selectedCandidate.kakaoSentCount}회)
              </Button>
              <Button variant="outline" onClick={() => toggleBlind(selectedCandidate)}>
                <BriefcaseBusiness size={14} />
                블라인드 잠금 {selectedCandidate.blindLocked ? '해제' : '설정'}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </section>
  )
}
