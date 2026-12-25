import { useEffect, useMemo, useState } from 'react'
import { BellRing, ExternalLink, Plus, RefreshCw, Settings2, CheckCircle2, Eye, PauseCircle, RotateCcw, Search, Trash2 } from 'lucide-react'
import { Button } from '../../components/ui/button'
import { Input } from '../../components/ui/input'
import { Modal } from '../../components/ui/modal'
import { NativeSelect } from '../../components/ui/native-select'
import { Textarea } from '../../components/ui/textarea'
import {
  addManualNotice,
  addTrackerKeyword,
  checkLiveNotices,
  countKeywordMatches,
  hrWorkSites,
  loadTrackerState,
  removeTrackerKeyword,
  resetTrackerKeywords,
  saveTrackerState,
  toggleTrackerKeyword,
  unreadTrackerNotices,
  updateNoticeStatus,
  type NoticeCategory,
  type NoticeSeverity,
  type NoticeStatus,
  type TrackerState,
} from './regulatoryTracker'

const categories: Array<'ALL' | NoticeCategory> = [
  'ALL',
  '급여',
  '4대보험',
  '근태·근로기준',
  '원천세·연말정산',
  '보안·기타',
]

const statusLabels: Record<NoticeStatus, string> = {
  UNREAD: '미확인',
  REVIEWING: '검토중',
  APPLIED: '반영완료',
  DISMISSED: '보류',
}

const sevLabels: Record<NoticeSeverity, string> = {
  HIGH: '높음',
  MEDIUM: '보통',
  LOW: '낮음',
}

export function DashboardTrackerAlert({ onOpenTracker }: { onOpenTracker?: () => void }) {
  const [state, setState] = useState<TrackerState>(() => loadTrackerState())
  useEffect(() => {
    const sync = () => setState(loadTrackerState())
    window.addEventListener('regulatory-tracker-changed', sync)
    return () => window.removeEventListener('regulatory-tracker-changed', sync)
  }, [])
  const unread = unreadTrackerNotices(state)
  if (!unread.length) return null
  return (
    <div className="trackerBanner" role="region" aria-label="업무 변동 알림">
      <div className="trackerBannerLeft">
        <div className="trackerBannerTitle">
          <BellRing size={15} />
          <span>HR 업무 영향 공지 {unread.length}건 미확인</span>
        </div>
        <div className="trackerBannerPills">
          {unread.slice(0, 3).map((n) => (
            <span key={n.id} className="trackerBannerPill">
              [{n.siteName}] {n.title}
            </span>
          ))}
        </div>
      </div>
      {onOpenTracker && (
        <Button size="sm" variant="outline" onClick={onOpenTracker}>
          업무 변동 추적 열기
        </Button>
      )}
    </div>
  )
}

export function RegulatoryTrackerPage() {
  const [state, setState] = useState<TrackerState>(() => loadTrackerState())
  const [siteFilter, setSiteFilter] = useState('ALL')
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | NoticeCategory>('ALL')
  const [statusFilter, setStatusFilter] = useState<'ALL' | NoticeStatus>('ALL')
  const [search, setSearch] = useState('')
  const [checking, setChecking] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [showManual, setShowManual] = useState(false)
  const [showKeywords, setShowKeywords] = useState(true)
  const [activeOnlyFilter, setActiveOnlyFilter] = useState(false)
  const [kwInput, setKwInput] = useState('')
  const [kwCategory, setKwCategory] = useState<NoticeCategory>('급여')
  const [kwSiteId, setKwSiteId] = useState('ALL')
  const [kwNote, setKwNote] = useState('')
  const [kwError, setKwError] = useState('')
  const [error, setError] = useState('')
  const [draft, setDraft] = useState<{
    siteId: string
    title: string
    summary: string
    category: NoticeCategory
    severity: NoticeSeverity
    effectiveDate: string
    impactText: string
    sourceUrl: string
  }>({
    siteId: 'moel',
    title: '',
    summary: '',
    category: '근태·근로기준',
    severity: 'MEDIUM',
    effectiveDate: '2026-12-25',
    impactText: '근태, 급여',
    sourceUrl: '',
  })

  const commit = (next: TrackerState) => {
    setState(next)
    saveTrackerState(next)
  }

  const handleCheck = async () => {
    setChecking(true)
    try {
      const next = await checkLiveNotices(state)
      commit(next)
    } finally {
      setChecking(false)
    }
  }

  const unreadCount = state.notices.filter((n) => n.status === 'UNREAD').length
  const reviewingCount = state.notices.filter((n) => n.status === 'REVIEWING').length
  const appliedCount = state.notices.filter((n) => n.status === 'APPLIED').length
  const enabledKwCount = state.keywords.filter((k) => k.enabled).length
  const siteNameById = useMemo(() => new Map(hrWorkSites.map((s) => [s.id, s.name])), [])

  const applyKeywordFilter = (keyword: string, siteId: string) => {
    if (search === keyword && siteFilter === siteId) {
      setSearch('')
      setSiteFilter('ALL')
    } else {
      setSearch(keyword)
      setSiteFilter(siteId)
    }
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const enabledKeywords = state.keywords.filter((k) => k.enabled && k.keyword.trim())
    return state.notices.filter((n) => {
      if (siteFilter !== 'ALL' && n.siteId !== siteFilter) return false
      if (categoryFilter !== 'ALL' && n.category !== categoryFilter) return false
      if (statusFilter !== 'ALL' && n.status !== statusFilter) return false
      const haystack = [n.title, n.summary, n.siteName, n.category, ...n.impactModules, ...n.actionChecklist]
        .join(' ')
        .toLowerCase()
      if (activeOnlyFilter) {
        const matched = enabledKeywords.some(
          (kw) => (kw.siteId === 'ALL' || n.siteId === kw.siteId) && haystack.includes(kw.keyword.trim().toLowerCase()),
        )
        if (!matched) return false
      }
      if (!q) return true
      return haystack.includes(q)
    })
  }, [activeOnlyFilter, categoryFilter, search, siteFilter, state.keywords, state.notices, statusFilter])

  return (
    <section className="trackerPage">
      <div className="trackerHeader">
        <div className="trackerTitleGroup">
          <h2>업무 변동 추적</h2>
          <span className="trackerModePill">로컬 기반 예외 · 공공 RSS/법령API 비용 0원</span>
        </div>
        <div className="toolbar">
          <Button disabled={checking} onClick={() => void handleCheck()}>
            <RefreshCw size={14} />
            {checking ? '점검 중…' : '지금 변동 점검'}
          </Button>
          <Button onClick={() => setShowManual(true)}>
            <Plus size={14} />
            수기 공지 등록
          </Button>
          <Button variant={showSettings ? 'default' : 'outline'} onClick={() => setShowSettings((v) => !v)}>
            <Settings2 size={14} />
            로컬 브리지 설정
          </Button>
        </div>
      </div>

      <div className="trackerCostBox">
        <div>
          <strong>비용 안내:</strong> 고용노동부·국세청·국가법령정보센터(law.go.kr) 오픈API·RSS 수집 자체는 <strong>무료(0원)</strong>입니다.
          GitHub Actions 무료 스케줄로 정적 JSON을 생성하면 서버비 없이 운영 가능하며, 공지 원문을 AI API로 자동 요약·분류할 때만 소액 종량제 요금이 발생합니다.
          <div style={{ marginTop: 4, color: '#64748b' }}>
            {state.config.lastCheckMessage}
            {state.config.lastCheckedAt && ` (최근 점검: ${state.config.lastCheckedAt.slice(0, 16).replace('T', ' ')})`}
          </div>
        </div>
      </div>

      {showSettings && (
        <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <h3>로컬 브리지 / 정적 JSON 피드 연결 설정</h3>
          <div className="formGrid">
            <label>
              동작 모드
              <NativeSelect
                value={state.config.mode}
                onChange={(e) =>
                  commit({
                    ...state,
                    config: { ...state.config, mode: e.target.value as 'LOCAL_ONLY' | 'BRIDGE_JSON' },
                  })
                }
              >
                <option value="LOCAL_ONLY">로컬 기반 예외 (기본 피드 + 수기 등록)</option>
                <option value="BRIDGE_JSON">로컬 브리지 / GitHub 정적 JSON 피드 연동</option>
              </NativeSelect>
            </label>
            <label>
              피드 JSON URL (선택)
              <Input
                placeholder="https://.../notices.json"
                value={state.config.bridgeUrl}
                onChange={(e) =>
                  commit({ ...state, config: { ...state.config, bridgeUrl: e.target.value } })
                }
              />
            </label>
          </div>
        </div>
      )}

      <div className="trackerKpiGrid">
        <div className={`trackerKpiCard${unreadCount > 0 ? ' alert' : ''}`}>
          <span>미확인 공지</span>
          <strong>{unreadCount}건</strong>
        </div>
        <div className="trackerKpiCard">
          <span>검토 중</span>
          <strong>{reviewingCount}건</strong>
        </div>
        <div className="trackerKpiCard">
          <span>업무 반영 완료</span>
          <strong>{appliedCount}건</strong>
        </div>
        <div className="trackerKpiCard">
          <span>추적 대상 업무사이트</span>
          <strong>{hrWorkSites.length}곳</strong>
        </div>
      </div>

      <div className="trackerFilters">
        <NativeSelect
          aria-label="추적 업무사이트 필터"
          value={siteFilter}
          onChange={(e) => setSiteFilter(e.target.value)}
          style={{ width: 200 }}
        >
          <option value="ALL">전체 업무사이트 ({hrWorkSites.length}곳)</option>
          {hrWorkSites.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect
          aria-label="공지 분야 필터"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value as 'ALL' | NoticeCategory)}
          style={{ width: 150 }}
        >
          {categories.map((c) => (
            <option key={c} value={c}>
              {c === 'ALL' ? '전체 분야' : c}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect
          aria-label="공지 상태 필터"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'ALL' | NoticeStatus)}
          style={{ width: 130 }}
        >
          <option value="ALL">전체 상태</option>
          <option value="UNREAD">미확인</option>
          <option value="REVIEWING">검토중</option>
          <option value="APPLIED">반영완료</option>
          <option value="DISMISSED">보류</option>
        </NativeSelect>
        <Input
          aria-label="업무 변동 검색"
          placeholder="공지 제목·기관·영향 메뉴 검색"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ width: 240 }}
        />
      </div>

      <section className="trackerKeywordPanel" aria-label="추적 검색 키워드 관리">
        <div className="trackerKeywordHeader">
          <div className="trackerKeywordTitleRow">
            <Search size={15} />
            <h3>추적 검색 키워드</h3>
            <span className="trackerBadge">
              활성 {enabledKwCount} / 전체 {state.keywords.length}개
            </span>
          </div>
          <div className="trackerKeywordActions">
            <label className="trackerKeywordToggleLabel">
              <input
                type="checkbox"
                checked={activeOnlyFilter}
                onChange={(e) => setActiveOnlyFilter(e.target.checked)}
              />
              활성 키워드 일치 공지만 보기
            </label>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                commit(resetTrackerKeywords(state))
                setKwError('')
              }}
            >
              <RotateCcw size={13} />
              기본 키워드 복원
            </Button>
            <Button size="sm" variant="outline" onClick={() => setShowKeywords((v) => !v)}>
              {showKeywords ? '테이블 접기' : '테이블 펼치기'}
            </Button>
          </div>
        </div>

        {showKeywords && (
          <>
            <form
              className="trackerKeywordForm"
              onSubmit={(e) => {
                e.preventDefault()
                try {
                  const next = addTrackerKeyword(state, {
                    keyword: kwInput,
                    category: kwCategory,
                    siteId: kwSiteId,
                    note: kwNote,
                  })
                  commit(next)
                  setKwInput('')
                  setKwNote('')
                  setKwError('')
                } catch (err) {
                  setKwError((err as Error).message)
                }
              }}
            >
              <Input
                aria-label="추가할 검색 키워드"
                placeholder="수기 검색 키워드 입력 (예: 통상임금, 4대보험 요율)"
                value={kwInput}
                onChange={(e) => setKwInput(e.target.value)}
                style={{ minWidth: 220, flex: '1 1 220px' }}
              />
              <NativeSelect
                aria-label="키워드 분야"
                value={kwCategory}
                onChange={(e) => setKwCategory(e.target.value as NoticeCategory)}
                style={{ width: 140 }}
              >
                {categories
                  .filter((c) => c !== 'ALL')
                  .map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
              </NativeSelect>
              <NativeSelect
                aria-label="키워드 대상 사이트"
                value={kwSiteId}
                onChange={(e) => setKwSiteId(e.target.value)}
                style={{ width: 190 }}
              >
                <option value="ALL">전체 사이트</option>
                {hrWorkSites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </NativeSelect>
              <Input
                aria-label="키워드 메모"
                placeholder="추적 사유·비고 (선택)"
                value={kwNote}
                onChange={(e) => setKwNote(e.target.value)}
                style={{ minWidth: 180, flex: '1 1 180px' }}
              />
              <Button type="submit" size="sm">
                <Plus size={13} />
                키워드 추가
              </Button>
            </form>
            {kwError && (
              <p className="trackerKeywordErr" role="alert">
                {kwError}
              </p>
            )}

            <div className="trackerKeywordTableWrap">
              <table className="trackerKeywordTable">
                <thead>
                  <tr>
                    <th style={{ width: 52, textAlign: 'center' }}>사용</th>
                    <th style={{ width: 150 }}>검색 키워드</th>
                    <th style={{ width: 120 }}>분야</th>
                    <th style={{ width: 175 }}>대상 사이트</th>
                    <th>추적 사유·비고</th>
                    <th style={{ width: 86, textAlign: 'right' }}>매칭 공지</th>
                    <th style={{ width: 68, textAlign: 'center' }}>구분</th>
                    <th style={{ width: 78, textAlign: 'center' }}>관리</th>
                  </tr>
                </thead>
                <tbody>
                  {state.keywords.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="trackerKeywordEmpty">
                        등록된 추적 검색 키워드가 없습니다. 위 입력창에서 수기로 키워드를 추가하거나 &lsquo;기본 키워드 복원&rsquo;을 눌러주세요.
                      </td>
                    </tr>
                  ) : (
                    state.keywords.map((kw) => {
                      const matchCount = countKeywordMatches(state.notices, kw)
                      const isActive = search === kw.keyword && siteFilter === kw.siteId
                      return (
                        <tr key={kw.id} className={kw.enabled ? undefined : 'disabled'}>
                          <td style={{ textAlign: 'center' }}>
                            <input
                              type="checkbox"
                              aria-label={`${kw.keyword} 추적 사용`}
                              checked={kw.enabled}
                              onChange={() => commit(toggleTrackerKeyword(state, kw.id))}
                            />
                          </td>
                          <td>
                            <button
                              type="button"
                              className={`trackerKeywordChipBtn${isActive ? ' active' : ''}`}
                              onClick={() => applyKeywordFilter(kw.keyword, kw.siteId)}
                              title="클릭하면 아래 공지 목록을 이 키워드·사이트 기준으로 필터링합니다"
                            >
                              {kw.keyword}
                            </button>
                          </td>
                          <td>
                            <span className="trackerBadge">{kw.category}</span>
                          </td>
                          <td>{kw.siteId === 'ALL' ? '전체 사이트' : siteNameById.get(kw.siteId) ?? kw.siteId}</td>
                          <td className="trackerKeywordNote">{kw.note || '—'}</td>
                          <td style={{ textAlign: 'right' }}>
                            <button
                              type="button"
                              className="trackerKeywordCountBtn"
                              onClick={() => applyKeywordFilter(kw.keyword, kw.siteId)}
                            >
                              {matchCount}건
                            </button>
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <span className={`trackerKeywordSource ${kw.source === 'MANUAL' ? 'manual' : 'seed'}`}>
                              {kw.source === 'MANUAL' ? '수기' : '기본'}
                            </span>
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <Button
                              size="sm"
                              variant="outline"
                              aria-label={`${kw.keyword} 키워드 삭제`}
                              onClick={() => commit(removeTrackerKeyword(state, kw.id))}
                            >
                              <Trash2 size={13} />
                              삭제
                            </Button>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      <div className="trackerList">
        {filtered.map((n) => (
          <article
            key={n.id}
            className={`trackerCard ${n.status === 'UNREAD' ? 'unread' : ''} ${n.severity === 'HIGH' ? 'high' : ''}`}
          >
            <div className="trackerCardTop">
              <div className="trackerBadges">
                <span className="trackerBadge">{n.siteName}</span>
                <span className="trackerBadge">{n.category}</span>
                <span className={`trackerBadge sev-${n.severity}`}>중요도 {sevLabels[n.severity]}</span>
              </div>
              <span className={`trackerBadge st-${n.status}`}>{statusLabels[n.status]}</span>
            </div>
            <h4>{n.title}</h4>
            <p className="trackerSummary">{n.summary}</p>
            <div className="trackerMetaRow">
              <span>게시 {n.publishedAt}</span>
              <span>시행/마감 {n.effectiveDate}</span>
              <span>영향: {n.impactModules.join(' · ')}</span>
            </div>
            <ul className="trackerChecklist">
              {n.actionChecklist.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
            <div className="trackerCardFooter">
              <a
                href={n.sourceUrl}
                target="_blank"
                rel="noreferrer"
                style={{ fontSize: 12, color: '#2563eb', display: 'inline-flex', alignItems: 'center', gap: 4 }}
              >
                <ExternalLink size={13} />
                원문 사이트 열기
              </a>
              <div className="toolbar" style={{ gap: 5 }}>
                <Button
                  size="sm"
                  variant={n.status === 'REVIEWING' ? 'default' : 'outline'}
                  onClick={() => commit(updateNoticeStatus(state, n.id, 'REVIEWING'))}
                >
                  <Eye size={13} />
                  검토 시작
                </Button>
                <Button
                  size="sm"
                  variant={n.status === 'APPLIED' ? 'default' : 'outline'}
                  onClick={() => commit(updateNoticeStatus(state, n.id, 'APPLIED'))}
                >
                  <CheckCircle2 size={13} />
                  반영 완료
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => commit(updateNoticeStatus(state, n.id, 'DISMISSED'))}
                >
                  <PauseCircle size={13} />
                  보류
                </Button>
              </div>
            </div>
          </article>
        ))}
      </div>

      {showManual && (
        <Modal className="modalBackdrop" onClose={() => setShowManual(false)}>
          <form
            className="modal"
            role="dialog"
            aria-modal="true"
            onSubmit={(e) => {
              e.preventDefault()
              try {
                const next = addManualNotice(state, {
                  siteId: draft.siteId,
                  title: draft.title,
                  summary: draft.summary,
                  category: draft.category,
                  severity: draft.severity,
                  effectiveDate: draft.effectiveDate,
                  impactModules: draft.impactText
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean),
                  sourceUrl: draft.sourceUrl,
                })
                commit(next)
                setShowManual(false)
                setError('')
                setDraft({ ...draft, title: '', summary: '', sourceUrl: '' })
              } catch (err) {
                setError((err as Error).message)
              }
            }}
          >
            <h3>수기 업무 변동 공지 등록</h3>
            {error && <p role="alert">{error}</p>}
            <div className="formGrid">
              <label>
                기관 사이트
                <NativeSelect
                  value={draft.siteId}
                  onChange={(e) => setDraft({ ...draft, siteId: e.target.value })}
                >
                  {hrWorkSites.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </NativeSelect>
              </label>
              <label>
                분야
                <NativeSelect
                  value={draft.category}
                  onChange={(e) => setDraft({ ...draft, category: e.target.value as NoticeCategory })}
                >
                  {categories
                    .filter((c) => c !== 'ALL')
                    .map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                </NativeSelect>
              </label>
              <label>
                중요도
                <NativeSelect
                  value={draft.severity}
                  onChange={(e) => setDraft({ ...draft, severity: e.target.value as NoticeSeverity })}
                >
                  <option value="HIGH">높음</option>
                  <option value="MEDIUM">보통</option>
                  <option value="LOW">낮음</option>
                </NativeSelect>
              </label>
              <label>
                시행/마감일
                <Input
                  type="date"
                  value={draft.effectiveDate}
                  onChange={(e) => setDraft({ ...draft, effectiveDate: e.target.value })}
                />
              </label>
            </div>
            <label>
              공지 제목
              <Input
                required
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              />
            </label>
            <label>
              요약 내용
              <Textarea
                value={draft.summary}
                onChange={(e) => setDraft({ ...draft, summary: e.target.value })}
              />
            </label>
            <label>
              영향 HR 메뉴 (쉼표 구분)
              <Input
                value={draft.impactText}
                onChange={(e) => setDraft({ ...draft, impactText: e.target.value })}
              />
            </label>
            <label>
              원문 링크 (선택)
              <Input
                placeholder="https://..."
                value={draft.sourceUrl}
                onChange={(e) => setDraft({ ...draft, sourceUrl: e.target.value })}
              />
            </label>
            <div className="toolbar">
              <Button type="submit" variant="default">
                등록
              </Button>
              <Button type="button" variant="outline" onClick={() => setShowManual(false)}>
                닫기
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  )
}
