import type {
  Assignment,
  CompensationSnapshot,
  Employment,
  ManagerRelationship,
  PersonnelEvent,
  LeaveCase,
} from '../../domain/types'

export type Source = {
  company: string
  people: (Employment & { name: string })[]
  assignments: Assignment[]
  salaries: CompensationSnapshot[]
  managers: ManagerRelationship[]
  events: PersonnelEvent[]
  leaves: LeaveCase[]
  parents?: Record<string, string | null>
  organs: Record<string, string>
}
export const phases = [
  '평가 준비',
  '목표 확정',
  '평가 진행',
  '평가 제출',
  '점수 산출',
  '검증 및 조정',
  '최종 확정',
  '결과 공개',
] as const
export const scopes = ['회사', '조직', '직군', '직무', '직급', '직책', '평가그룹'] as const
export const roles = ['자기', '상사', '1차', '2차', '동료', '상향', '다면'] as const
export type Actor = { role: '인사담당자' | '평가자' | '위원회' | '직원'; id: string }
export type Competency = {
  code: string
  name: string
  definition: string
  audience: string
  kind: string
  bars: string[]
  enabled: boolean
  from: string
  to: string
}
export type Requirement = { code: string; grade: string; level: number; weight: number }
export type Job = {
  job: string
  family: string
  series: string
  purpose: string
  responsibilities: string
  tasks: string
  knowledge: string
  skills: string
  attitude: string
  requirements: Requirement[]
}
export type Catalog = { types: string[]; skills: Competency[]; jobs: Job[] }
export type Rank = {
  name: string
  min: number
  max: number
  quota: number
  raise: number
  bonus: number
}
export type ReviewerRule = { role: (typeof roles)[number]; weight: number; reference: boolean }
export type Policy = {
  version: string
  scope: (typeof scopes)[number]
  value: string
  include: string
  exclude: string
  performance: number
  competency: number
  kindWeights: Record<string, number>
  reviewers: ReviewerRule[]
  ranks: Rank[]
  mode: '절대' | '상대'
  tie: '동점 동급' | '성과 우선' | '역량 우선'
  cap: number
  bands: { from: number; points: number }[]
  zero: '수기 심사' | '일치 시 만점'
  missing: '재배분' | '산출 보류'
  scale: number
  threshold: number
  release: '종합만' | '상세'
  checkpoint: boolean
}
export type Target = {
  id: string
  name: string
  number: string
  org: string
  orgName: string
  orgPath?: string[]
  job: string
  family: string
  grade: string
  title: string
  hire: string
  since: string
  salary: number
  status: string
  assignmentId: string
  experience: string[]
}
export type Goal = {
  id: string
  method: 'KPI' | 'OKR' | 'MBO' | 'BSC'
  name: string
  basis: string
  parent: string
  metric: string
  unit: string
  direction: '상향' | '하향' | '정성'
  target: number | null
  actual: number | null
  weight: number
  from: string
  to: string
  evidence: string
  check: string
  extra: string
  approved: boolean
}
export type Mark = {
  state: '미평가' | '평가' | '해당 없음' | '평가 제외'
  value: number | null
  reason: string
}
export type Review = {
  role: string
  by: string
  goals: Record<string, Mark>
  skills: Record<string, Mark>
  submitted: boolean
}
export type Score = {
  performance: number
  competency: number
  total: number
  grade: string
  levels: Record<string, number>
}
export type Change = {
  score: number
  grade: string
  reason: string
  author: string
  at: string
  approvedBy?: string
  approvedAt?: string
  before: number
  oldGrade: string
  kind: '조정' | '정정'
  resolution?: string
}
export type Appeal = { request: string; date: string; reply?: string; by?: string; closed?: string }
export type Subject = {
  person: Target
  excluded: string
  flags: string[]
  checks: Requirement[]
  goals: Goal[]
  reviews: Review[]
  original?: Score
  changes: Change[]
  appeals: Appeal[]
  reviewed?: string
}
export type PromotionPolicy = {
  rounds: number
  min: number
  months: number
  experience: string
  condition: string
  limit: number
  limits: Record<string, number>
  grades: string[]
}
export type Promotion = {
  step: '추천' | '검토' | '승인' | '발령'
  next: string
  reason: string
  event?: string
  qualified: boolean
  date?: string
}
export type RewardPolicy = {
  budget: number
  date: string
  min: number
  max: number
  floor: number
  ceiling: number
  individual: number
  org: number
  company: number
  companyIndex: number
  orgIndex: Record<string, number>
  ranks: Rank[]
  bands: { job: string; grade: string; floor: number; ceiling: number; extra: number }[]
}
export type Override = { rate: number | null; bonus: number | null; reason: string }
export type Offer = {
  id: string
  old: number
  rate: number
  salary: number
  bonus: number
  cost: number
  reason: string
  grade: string
}
export type Scenario = {
  id: string
  title: string
  rule: RewardPolicy
  offers: Offer[]
  cost: number
  state: '모의' | '승인' | '확정' | '전달'
  by: string
  approver?: string
  run?: string
}
export type Window = { phase: number; from: string; to: string }
export type Round = {
  id: string
  name: string
  purpose: string
  start: string
  end: string
  asOf: string
  phase: number
  windows: Window[]
  policy: Policy
  catalog: Catalog
  subjects: Subject[]
  objectives: { id: string; org: string; name: string }[]
  promotion: PromotionPolicy
  candidates: Record<string, Promotion>
  reward: RewardPolicy
  overrides: Record<string, Override>
  scenarios: Scenario[]
  sample?: boolean
}
export type History = {
  time: string
  actor: string
  action: string
  round: string
  subject: string
  note: string
  before?: unknown
  after?: unknown
}
export type State = {
  version: 1
  rev: number
  company: string
  catalog: Catalog
  rounds: Round[]
  log: History[]
}
export const uid = () => crypto.randomUUID()
export function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw Error(message)
}
export const round = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100
export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
export const mean = (xs: number[]) => (xs.length ? round(sum(xs) / xs.length) : null)
export const validDate = (s: string) =>
  /^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s
export const full = (xs: string[]) => xs.every((x) => x.trim().length > 0)
export const blank = (): Mark => ({ state: '미평가', value: null, reason: '' })
export const active = (r: Round) => r.subjects.filter((s) => !s.excluded)
export const admin: Actor = { role: '인사담당자', id: 'HR_ADMIN' }
export const board: Actor = { role: '위원회', id: 'HR_COMMITTEE' }
export const label = (p: Target) => p.number + ' · ' + p.name
export const reviewerId = (v: Review) => v.by + '|' + v.role
export function finalScore(s: Subject) {
  const last = s.changes.filter((x) => x.approvedBy).at(-1)
  return last && s.original ? { ...s.original, total: last.score, grade: last.grade } : s.original
}
export function history(
  st: State,
  actor: Actor,
  action: string,
  r?: Round,
  s?: Subject,
  note = '',
  before?: unknown,
  after?: unknown,
) {
  st.log.unshift(
    structuredClone({
      time: new Date().toISOString(),
      actor: actor.id,
      action,
      round: r?.id ?? '',
      subject: s?.person.id ?? '',
      note,
      ...(before === undefined ? {} : { before }),
      ...(after === undefined ? {} : { after }),
    }),
  )
}
