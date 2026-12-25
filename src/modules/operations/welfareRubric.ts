import type { EmployeeView } from '../../domain/types'
import type { WelfareCase } from './operations'

export interface WelfareRubricItem {
  id: string
  label: string
  points: number
  evidenceHint: string
  exclusiveGroup?: string
}

export interface WelfareCriterionDef {
  key: 'DUAL_CARE' | 'CHILD_AGE' | 'TENURE_PRIORITY'
  name: string
  weight: number
  description: string
  items: WelfareRubricItem[]
}

export const defaultWelfareRubric: WelfareCriterionDef[] = [
  {
    key: 'DUAL_CARE',
    name: '맞벌이·보육 필요도',
    weight: 40,
    description: '가족 내 양육 공백과 근무 형태를 기준으로 실제 보육 필요도를 객관적으로 평가합니다. (최대 5.0점)',
    items: [
      { id: 'dc-dual', label: '맞벌이 부부 재직 확인', points: 2.5, evidenceHint: '배우자 재직증명서·4대보험 가입확인서' },
      { id: 'dc-single', label: '한부모·조손가정 단독 양육', points: 4.5, evidenceHint: '가족관계증명서·한부모가족 확인서', exclusiveGroup: 'family' },
      { id: 'dc-shift', label: '교대근무·장거리 통근(편도 90분 이상)', points: 1.0, evidenceHint: '근무 스케줄표 또는 주민등록초본' },
      { id: 'dc-disabled', label: '장애아동·다자녀(2자녀 이상) 양육 가구', points: 1.5, evidenceHint: '주민등록등본 또는 장애인증명서' },
    ],
  },
  {
    key: 'CHILD_AGE',
    name: '자녀 연령·보육 긴급도',
    weight: 40,
    description: '영유아 연령대별 긴급 보육 수요와 복직 일정을 기준으로 산정합니다. (최대 5.0점)',
    items: [
      { id: 'ca-01', label: '만 0~1세 영아 (긴급 돌봄 우선)', points: 3.5, evidenceHint: '출생증명서·가족관계증명서', exclusiveGroup: 'age' },
      { id: 'ca-23', label: '만 2~3세 유아', points: 2.8, evidenceHint: '가족관계증명서', exclusiveGroup: 'age' },
      { id: 'ca-45', label: '만 4~5세 취학 전 유아', points: 2.0, evidenceHint: '가족관계증명서', exclusiveGroup: 'age' },
      { id: 'ca-return', label: '육아휴직 복직 예정 3개월 이내', points: 1.0, evidenceHint: '복직예정서·인사발령 통지서' },
      { id: 'ca-sibling', label: '재원 중인 형제·자매 동반 입소', points: 0.5, evidenceHint: '재원증명서' },
    ],
  },
  {
    key: 'TENURE_PRIORITY',
    name: '기존 이용·근속 및 사내 기여',
    weight: 20,
    description: '신규 대기 가구의 형평성과 근속 기간, 이전 이용 이력을 함께 반영합니다. (최대 5.0점)',
    items: [
      { id: 'tp-new', label: '최초 신청(기존 직장어린이집 미이용)', points: 2.0, evidenceHint: '사내 이용 이력 자동 확인', exclusiveGroup: 'history' },
      { id: 'tp-wait', label: '전 회차 대기 이력 보유(연속 대기)', points: 1.5, evidenceHint: '전 회차 선정명부 확인' },
      { id: 'tp-tenure3', label: '근속 3년 이상', points: 1.5, evidenceHint: '인사원장 입사일 기준 자동 확인', exclusiveGroup: 'tenure' },
      { id: 'tp-tenure1', label: '근속 1~3년 미만', points: 0.8, evidenceHint: '인사원장 입사일 기준 자동 확인', exclusiveGroup: 'tenure' },
      { id: 'tp-reloc', label: '원거리 발령·육아기 단축근무 병행', points: 1.0, evidenceHint: '인사발령 이력·단축근무 계약서' },
    ],
  },
]

export function findRubricDef(criterionName: string): WelfareCriterionDef | undefined {
  return defaultWelfareRubric.find((r) => r.name === criterionName)
}

export function toggleRubricItem(
  def: WelfareCriterionDef,
  currentIds: string[],
  targetId: string,
): string[] {
  const item = def.items.find((x) => x.id === targetId)
  if (!item) return currentIds
  if (currentIds.includes(targetId)) {
    return currentIds.filter((id) => id !== targetId)
  }
  let next = [...currentIds]
  if (item.exclusiveGroup) {
    const groupIds = new Set(
      def.items.filter((x) => x.exclusiveGroup === item.exclusiveGroup).map((x) => x.id),
    )
    next = next.filter((id) => !groupIds.has(id))
  }
  next.push(targetId)
  return next
}

export function calculateCriterionScore(def: WelfareCriterionDef, checkedIds: string[]): number {
  const sum = def.items
    .filter((item) => checkedIds.includes(item.id))
    .reduce((acc, item) => acc + item.points, 0)
  return Math.min(5, Math.round(sum * 10) / 10)
}

export function calculateWelfareTotal(
  criteria: Array<{ name: string; weight: number; score: number }>,
): number {
  return Math.round(criteria.reduce((s, c) => s + (c.score / 5) * c.weight, 0) * 100) / 100
}

export function rubricItemLabels(criterionName: string, checkedIds?: string[]): string[] {
  if (!checkedIds?.length) return []
  const def = findRubricDef(criterionName)
  if (!def) return []
  return def.items.filter((i) => checkedIds.includes(i.id)).map((i) => i.label)
}

export function buildDemoWelfareCases(employees: EmployeeView[]): WelfareCase[] {
  const pool = [...employees]
    .filter((e) => e.status !== 'TERMINATED')
    .sort((a, b) => a.employeeNumber.localeCompare(b.employeeNumber, 'ko'))
  if (!pool.length) return []

  const specs: Array<{
    id: string
    idx: number
    status: WelfareCase['status']
    checked: [string[], string[], string[]]
    reviewer: string
    reason: string
    at: string
  }> = [
    {
      id: 'WEL-DEMO-1',
      idx: 0,
      status: 'USING',
      checked: [
        ['dc-dual', 'dc-disabled'],
        ['ca-01', 'ca-return'],
        ['tp-new', 'tp-tenure3'],
      ],
      reviewer: '인사팀장',
      reason: '맞벌이·다자녀·만 0~1세 영아 및 복직 3개월 이내 해당(서류 증빙 확인 완료) · 2026 하반기 입소 이용중',
      at: '2026-09-10T09:00:00+09:00',
    },
    {
      id: 'WEL-DEMO-2',
      idx: 1,
      status: 'SELECTED',
      checked: [
        ['dc-dual', 'dc-shift'],
        ['ca-01', 'ca-sibling'],
        ['tp-wait', 'tp-tenure3'],
      ],
      reviewer: '인사팀장',
      reason: '맞벌이 및 장거리 통근 확인, 형제 동반 입소 가점 반영 · 2027년 1월 입소 확정',
      at: '2026-12-08T10:30:00+09:00',
    },
    {
      id: 'WEL-DEMO-3',
      idx: 2,
      status: 'WAITLIST',
      checked: [
        ['dc-dual'],
        ['ca-23', 'ca-return'],
        ['tp-new', 'tp-tenure1'],
      ],
      reviewer: '복지담당',
      reason: '맞벌이 재직확인서·가족관계증명서 검토 완료 · 정원 마감으로 예비 대기 1순위 등록',
      at: '2026-12-12T14:00:00+09:00',
    },
    {
      id: 'WEL-DEMO-4',
      idx: 3,
      status: 'EVALUATING',
      checked: [
        ['dc-dual'],
        ['ca-45'],
        ['tp-new', 'tp-reloc'],
      ],
      reviewer: '복지담당',
      reason: '배우자 재직증명서 제출 완료 · 단축근무 병행 여부 추가 대조 중',
      at: '2026-12-16T15:20:00+09:00',
    },
  ]

  const cases: WelfareCase[] = []
  for (const spec of specs) {
    const emp = pool[spec.idx % pool.length]
    if (!emp) continue
    const evaluationCriteria = defaultWelfareRubric.map((def, i) => {
      const checkedIds = spec.checked[i]
      return {
        name: def.name,
        weight: def.weight,
        score: calculateCriterionScore(def, checkedIds),
        checkedIds,
      }
    })
    const score = calculateWelfareTotal(evaluationCriteria)
    cases.push({
      id: spec.id,
      employeeId: emp.employmentId,
      status: spec.status,
      evaluationCriteria,
      score,
      result: spec.status === 'SELECTED' || spec.status === 'USING' ? '선정' : spec.status === 'WAITLIST' ? '대기 1순위' : '검토중',
      reviewer: spec.reviewer,
      reason: spec.reason,
      history: [{ at: spec.at, status: spec.status, reviewer: spec.reviewer, reason: spec.reason }],
    })
  }
  return cases
}
