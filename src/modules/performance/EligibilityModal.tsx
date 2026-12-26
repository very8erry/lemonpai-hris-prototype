import { Info, Users } from 'lucide-react'
import { Btn, Panel, Stat, Table, type Context } from './ui'
import { active } from './model'
import { inScope } from './structure'

export interface EligibilityBreakdown {
  totalCompanyPeople: number
  eligibleAtAsOf: number
  enrolledActive: number
  enrolledExcluded: number
  notEnrolledTotal: number
  categories: Array<{
    key: string
    label: string
    count: number
    reason: string
    samples: string
  }>
}

export function analyzeEligibility(ctx: Context): EligibilityBreakdown {
  const { r, src, all } = ctx
  const enrolledIds = new Set(r.subjects.map((s) => s.person.id))
  const activeSubjects = active(r)
  const excludedSubjects = r.subjects.filter((s) => !!s.excluded)

  const allIds = new Set(all.map((t) => t.id))
  const notEnrolledTargets = all.filter((t) => !enrolledIds.has(t.id))
  const nonTargets = src.people.filter((e) => e.companyId === src.company && !allIds.has(e.id))

  const terminated = nonTargets.filter(
    (e) => (e.terminationDate && e.terminationDate < r.asOf) || e.status === 'TERMINATED',
  )
  const daily = nonTargets.filter((e) => e.employmentType === 'DAILY')
  const postAsOfOrPreHire = nonTargets.filter(
    (e) =>
      !terminated.includes(e) &&
      !daily.includes(e) &&
      (e.hireDate > r.asOf || e.status === 'PRE_HIRE'),
  )
  const noAssignment = nonTargets.filter(
    (e) => !terminated.includes(e) && !daily.includes(e) && !postAsOfOrPreHire.includes(e),
  )

  const outOfPolicyScope = notEnrolledTargets.filter((t) => !inScope(t, r.policy, src.company))
  const inPolicyNotEnrolled = notEnrolledTargets.filter((t) => inScope(t, r.policy, src.company))
  const newHires = inPolicyNotEnrolled.filter((t) => t.hire > '2025-12-31' && r.sample)
  const onLeaveNotEnrolled = inPolicyNotEnrolled.filter(
    (t) => !newHires.includes(t) && t.status === '휴직',
  )
  const sampleOverflow = inPolicyNotEnrolled.filter(
    (t) => !newHires.includes(t) && !onLeaveNotEnrolled.includes(t),
  )

  const sampleList = (arr: { number?: string; employeeNumber?: string; name: string }[]) =>
    arr
      .slice(0, 4)
      .map((x) => `${x.number ?? x.employeeNumber ?? ''} ${x.name}`.trim())
      .join(', ') + (arr.length > 4 ? ` 외 ${arr.length - 4}명` : '')

  const categories: EligibilityBreakdown['categories'] = [
    {
      key: 'enrolled',
      label: '이번 회차 평가 대상 (편성 완료)',
      count: activeSubjects.length,
      reason: r.sample
        ? '정규직(2025-12-31 이전 입사 · 재직) 중 승진·보상 우선심사 및 평가자·역량 3종 매핑 완료 표본'
        : `적용 범위(${r.policy.scope}: ${r.policy.value}) 및 포함·제외 조건 충족 대상`,
      samples: sampleList(activeSubjects.map((s) => s.person)),
    },
  ]

  if (excludedSubjects.length > 0) {
    categories.push({
      key: 'excluded',
      label: '회차 편성 후 제외 처리',
      count: excludedSubjects.length,
      reason: excludedSubjects.map((s) => `${s.person.number}(${s.excluded})`).join(', '),
      samples: sampleList(excludedSubjects.map((s) => s.person)),
    })
  }

  if (newHires.length > 0) {
    categories.push({
      key: 'newHires',
      label: '미편성 · 2026년 신규·수습 입사자',
      count: newHires.length,
      reason: '평가 기준 근속(전년도 말 이전 입사) 미충족으로 정기 승진·보상 평가 표본에서 제외',
      samples: sampleList(newHires),
    })
  }

  if (onLeaveNotEnrolled.length > 0) {
    categories.push({
      key: 'leave',
      label: '미편성 · 기준일 휴직자',
      count: onLeaveNotEnrolled.length,
      reason: '평가 기준일 현재 휴직 중으로 실근무·목표 수행 기간 산정 불가',
      samples: sampleList(onLeaveNotEnrolled),
    })
  }

  if (outOfPolicyScope.length > 0) {
    categories.push({
      key: 'outOfScope',
      label: '미편성 · 적용 범위/제외 조건 해당',
      count: outOfPolicyScope.length,
      reason: `정책 적용 범위(${r.policy.scope}·${r.policy.value}) 또는 제외 조건(${r.policy.exclude || '없음'})에 해당`,
      samples: sampleList(outOfPolicyScope),
    })
  }

  if (sampleOverflow.length > 0) {
    categories.push({
      key: 'sampleOverflow',
      label: r.sample ? '미편성 · 일반 재직자 (실습 표본 외)' : '미편성 · 회차 미추가 재직자',
      count: sampleOverflow.length,
      reason: r.sample
        ? '전사 재직자 중 승진·보상 우선심사 실습 표본(18명) 외 일반 인원 (준비 단계에서 [+ 대상 추가]로 전사 확대 가능)'
        : '기준일 재직 중이나 이번 회차 대상자 명단에 아직 추가되지 않은 인원',
      samples: sampleList(sampleOverflow),
    })
  }

  if (terminated.length > 0) {
    categories.push({
      key: 'terminated',
      label: '비대상 · 기준일 이전 퇴사자',
      count: terminated.length,
      reason: `기준일(${r.asOf}) 이전 퇴사 완료 (제외 조건: ${r.policy.exclude || '퇴사'})`,
      samples: sampleList(terminated),
    })
  }

  if (daily.length > 0) {
    categories.push({
      key: 'daily',
      label: '비대상 · 일용직 근로자',
      count: daily.length,
      reason: '정기 인사평가 비대상 고용형태(일용직)',
      samples: sampleList(daily),
    })
  }

  if (postAsOfOrPreHire.length > 0) {
    categories.push({
      key: 'preHire',
      label: '비대상 · 기준일 이후 입사·입사예정',
      count: postAsOfOrPreHire.length,
      reason: `평가 기준일(${r.asOf}) 이후 입사 또는 입사예정 인원`,
      samples: sampleList(postAsOfOrPreHire),
    })
  }

  if (noAssignment.length > 0) {
    categories.push({
      key: 'noAssignment',
      label: '비대상 · 기준일 유효 발령 없음',
      count: noAssignment.length,
      reason: '기준일 시점 유효 조직·직무 발령 이력 없음',
      samples: sampleList(noAssignment),
    })
  }

  return {
    totalCompanyPeople: src.people.filter((e) => e.companyId === src.company).length,
    eligibleAtAsOf: all.length,
    enrolledActive: activeSubjects.length,
    enrolledExcluded: excludedSubjects.length,
    notEnrolledTotal: notEnrolledTargets.length,
    categories,
  }
}

export function EligibilityModal({ ctx, close }: { ctx: Context; close: () => void }) {
  const { r } = ctx
  const breakdown = analyzeEligibility(ctx)
  const orgCounts = Array.from(
    active(r).reduce((map, s) => {
      map.set(s.person.orgName, (map.get(s.person.orgName) ?? 0) + 1)
      return map
    }, new Map<string, number>()),
  ).sort((a, b) => b[1] - a[1])

  const gradeCounts = Array.from(
    active(r).reduce((map, s) => {
      map.set(s.person.grade, (map.get(s.person.grade) ?? 0) + 1)
      return map
    }, new Map<string, number>()),
  )

  return (
    <Panel
      title={`${r.name} · 평가 대상 선정 기준 및 인원 구성`}
      close={close}
      footer={
        <Btn primary onClick={close}>
          닫기
        </Btn>
      }
    >
      <div className="ev-inspector-card">
        <div className="ev-inspector-head">
          <div>
            <strong>왜 전체 조직 중 {breakdown.enrolledActive}명만 이번 회차 대상인가요?</strong>
            <small>
              회차 목적: {r.purpose} · 적용 단위: {r.policy.scope} ({r.policy.value}) · 기준일 {r.asOf}
            </small>
          </div>
          <span className="ev-goal-pill ok">
            대상 {breakdown.enrolledActive}명 / 기준일 재직 {breakdown.eligibleAtAsOf}명
          </span>
        </div>
        <p style={{ margin: 0, fontSize: 12.5, color: '#334155' }}>
          {r.sample
            ? `상단 필터의 '모든 조직'은 이번 회차에 편성된 ${breakdown.enrolledActive}명 전체를 조회한다는 의미입니다. 실제 회차 편성 시에는 전사 정규직(${breakdown.eligibleAtAsOf}명) 중 2025년 말 이전 입사하여 평가자·3대 역량(공통·리더십·전문직무)이 모두 매핑된 승진·보상 우선심사 표본 ${breakdown.enrolledActive}명을 선정했습니다. 신규 회차의 '평가 준비' 단계에서는 [+ 대상 추가] 버튼으로 원하는 조직·직급·전사 인원을 자유롭게 편성할 수 있습니다.`
            : `적용 범위(${r.policy.scope} · ${r.policy.value}), 포함 조건(${r.policy.include || '전체'}), 제외 조건(${r.policy.exclude || '없음'})에 따라 기준일(${r.asOf}) 재직자 ${breakdown.eligibleAtAsOf}명 중 ${breakdown.enrolledActive}명이 이번 회차에 편성되었습니다.`}
        </p>
      </div>

      <Stat
        entries={[
          ['이번 회차 평가 대상', `${breakdown.enrolledActive}명`],
          ['회차 내 제외', `${breakdown.enrolledExcluded}명`],
          ['기준일 재직 미편성', `${breakdown.notEnrolledTotal}명`],
          ['회사 원장 전체 (퇴사·일용 포함)', `${breakdown.totalCompanyPeople}명`],
        ]}
      />

      <section>
        <h4>전체 인원 분류 및 미포함 사유</h4>
        <Table heads={['구분', '인원', '선정 / 미포함 사유', '대표 인원']}>
          {breakdown.categories.map((c) => (
            <tr key={c.key}>
              <td>
                <strong>{c.label}</strong>
              </td>
              <td>
                <strong>{c.count}명</strong>
              </td>
              <td style={{ whiteSpace: 'normal', minWidth: 260 }}>{c.reason}</td>
              <td style={{ whiteSpace: 'normal', minWidth: 160 }}>{c.samples || '—'}</td>
            </tr>
          ))}
        </Table>
      </section>

      <section>
        <h4>편성 대상 {breakdown.enrolledActive}명 분포 (조직 · 직급)</h4>
        <div className="ev-eligibility-chips">
          <div>
            <small>소속 조직 ({orgCounts.length}개 팀)</small>
            <div className="ev-rubric-tags">
              {orgCounts.map(([orgName, cnt]) => (
                <span key={orgName} className="ev-goal-pill">
                  {orgName} {cnt}명
                </span>
              ))}
            </div>
          </div>
          <div>
            <small>직급 분포</small>
            <div className="ev-rubric-tags">
              {gradeCounts.map(([gradeName, cnt]) => (
                <span key={gradeName} className="ev-goal-pill ok">
                  {gradeName} {cnt}명
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>
    </Panel>
  )
}

export function TargetCountChip({
  filteredCount,
  totalEnrolled,
  totalEligible,
  isFiltered,
  onOpenReason,
}: {
  filteredCount: number
  totalEnrolled: number
  totalEligible: number
  isFiltered: boolean
  onOpenReason: () => void
}) {
  return (
    <div className="ev-target-summary" aria-label="평가 대상 인원 요약">
      <span className="ev-target-count">
        <Users size={14} />
        {isFiltered ? (
          <>
            조회 <strong>{filteredCount}명</strong> / 평가 대상 <strong>{totalEnrolled}명</strong>
          </>
        ) : (
          <>
            평가 대상 <strong>{totalEnrolled}명</strong>
          </>
        )}
        <small>(재직 {totalEligible}명 중)</small>
      </span>
      <button type="button" className="ev-evidence-link-btn" onClick={onOpenReason}>
        <Info size={12} />
        대상 선정 사유
      </button>
    </div>
  )
}
