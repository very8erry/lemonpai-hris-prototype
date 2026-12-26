import {
  blank,
  check,
  full,
  scopes,
  uid,
  validDate,
  type Catalog,
  type Job,
  type Competency,
  type Goal,
  type Source,
  type Target,
  type Round,
  type Subject,
  type Policy,
  type Requirement,
  type Review,
  type ReviewerRule,
  type Window,
} from './model'

export function buildStageWindows(start: string, end: string): Window[] {
  const sMs = Date.parse(start + 'T00:00:00Z')
  const eMs = Date.parse(end + 'T00:00:00Z')
  if (!Number.isFinite(sMs) || !Number.isFinite(eMs) || eMs <= sMs) {
    return Array.from({ length: 8 }, (_, phase) => ({ phase, from: start, to: end }))
  }
  const dayMs = 86400000
  const totalDays = Math.round((eMs - sMs) / dayMs)
  const fmt = (offsetDays: number) => {
    const clamped = Math.max(0, Math.min(totalDays, Math.round(offsetDays)))
    return new Date(sMs + clamped * dayMs).toISOString().slice(0, 10)
  }
  const y = start.slice(0, 4)
  // Canonical HR schedules for standard full-year, H1, and H2 evaluation cycles
  if (start === `${y}-01-01` && end === `${y}-06-30`) {
    const fixed: [string, string][] = [
      [`${y}-01-02`, `${y}-01-14`], // 0. 평가 준비
      [`${y}-01-15`, `${y}-01-31`], // 1. 목표 확정
      [`${y}-02-01`, `${y}-06-05`], // 2. 평가 진행
      [`${y}-06-08`, `${y}-06-15`], // 3. 평가 제출
      [`${y}-06-16`, `${y}-06-18`], // 4. 점수 산출
      [`${y}-06-19`, `${y}-06-24`], // 5. 검증 및 조정
      [`${y}-06-25`, `${y}-06-26`], // 6. 최종 확정
      [`${y}-06-29`, `${y}-06-30`], // 7. 결과 공개
    ]
    return fixed.map(([from, to], phase) => ({ phase, from, to }))
  }
  if (start === `${y}-07-01` && end === `${y}-12-31`) {
    const fixed: [string, string][] = [
      [`${y}-07-01`, `${y}-07-14`], // 0. 평가 준비
      [`${y}-07-15`, `${y}-07-31`], // 1. 목표 확정
      [`${y}-08-01`, `${y}-12-18`], // 2. 평가 진행 (12/18 실무 기준일 정렬)
      [`${y}-12-19`, `${y}-12-23`], // 3. 평가 제출
      [`${y}-12-24`, `${y}-12-25`], // 4. 점수 산출
      [`${y}-12-26`, `${y}-12-28`], // 5. 검증 및 조정
      [`${y}-12-29`, `${y}-12-29`], // 6. 최종 확정
      [`${y}-12-30`, `${y}-12-31`], // 7. 결과 공개
    ]
    return fixed.map(([from, to], phase) => ({ phase, from, to }))
  }
  if (start === `${y}-01-01` && end === `${y}-12-31`) {
    const fixed: [string, string][] = [
      [`${y}-01-02`, `${y}-01-15`], // 0. 평가 준비
      [`${y}-01-16`, `${y}-01-31`], // 1. 목표 확정
      [`${y}-02-01`, `${y}-11-30`], // 2. 평가 진행
      [`${y}-12-01`, `${y}-12-10`], // 3. 평가 제출
      [`${y}-12-11`, `${y}-12-15`], // 4. 점수 산출
      [`${y}-12-16`, `${y}-12-22`], // 5. 검증 및 조정
      [`${y}-12-23`, `${y}-12-26`], // 6. 최종 확정
      [`${y}-12-27`, `${y}-12-31`], // 7. 결과 공개
    ]
    return fixed.map(([from, to], phase) => ({ phase, from, to }))
  }
  // Proportional sequential schedule for arbitrary custom ranges
  const ratios: [number, number][] = [
    [0.0, 0.07],
    [0.08, 0.16],
    [0.17, 0.80],
    [0.81, 0.87],
    [0.88, 0.90],
    [0.91, 0.94],
    [0.95, 0.97],
    [0.98, 1.0],
  ]
  let prevFrom = 0
  let prevTo = 0
  return ratios.map(([rFrom, rTo], phase) => {
    const rawFrom = Math.round(totalDays * rFrom)
    const rawTo = phase === 7 ? totalDays : Math.round(totalDays * rTo)
    const fromOff = Math.max(prevFrom, Math.min(totalDays, rawFrom))
    const toOff = Math.max(fromOff, prevTo, Math.min(totalDays, rawTo))
    prevFrom = fromOff
    prevTo = toOff
    return { phase, from: fmt(fromOff), to: fmt(toOff) }
  })
}
const gradeList = ['사원', '대리', '과장', '차장', '부장']
const groups = ['공통역량', '계층·리더십역량', '전문직무역량']
const domains: Record<string, [string, string, string, string]> = {
  '급여 운영': ['인사', '보상', '정확한 급여 지급', '근태 대사와 급여 마감'],
  '채용 운영': ['인사', '채용', '필요 인재 확보', '선발 절차 운영'],
  '인사 운영': ['인사', '인사관리', '인사 원장 신뢰성 확보', '발령과 원장 관리'],
  '재무 관리': ['경영지원', '재무', '유동성 확보', '자금 계획 수립'],
  회계: ['경영지원', '재무', '결산 품질 향상', '전표 검토 및 결산'],
  '서버 개발': ['기술', '개발', '서비스 안정성 향상', '서버 설계와 장애 대응'],
  '프론트엔드 개발': ['기술', '개발', '사용자 접근성 개선', '인터페이스 개발과 검증'],
  '소프트웨어 연구개발': ['기술', '연구', '기술 타당성 검증', '실험 설계와 성능 평가'],
  '데이터 분석': ['기술', '데이터', '의사결정 근거 확보', '지표 설계와 분석'],
  '제품 기획': ['제품', '기획', '고객 문제 해결', '요구사항 정의와 출시 검토'],
  영업: ['사업', '영업', '계약 매출 확대', '고객 발굴과 제안'],
  마케팅: ['사업', '마케팅', '신규 고객 확보', '캠페인 성과 분석'],
  '고객 성공': ['사업', '고객관리', '고객 유지율 향상', '고객 접점 개선'],
  '사업 운영': ['사업', '운영', '운영 효율 개선', '운영 지표 관리'],
}
export function createCatalog(jobs: string[]): Catalog {
  const skills: Competency[] = [],
    list: Job[] = []
  function add(
    code: string,
    name: string,
    kind: string,
    audience: string,
    definition: string,
    bars: string[],
  ) {
    skills.push({
      code,
      name,
      kind,
      audience,
      definition,
      bars,
      enabled: true,
      from: '2000-01-01',
      to: '2099-12-31',
    })
  }
  add('CORE', '협업과 소통', groups[0], '전 직원', '결정 근거와 진행 상황을 이해관계자와 공유한다.', [
    '질문을 받고 진행 상황을 설명한다.',
    '팀 약속에 따라 정기적으로 공유한다.',
    '쟁점을 정리해 합의를 이끈다.',
    '부서 간 갈등을 조정한다.',
    '협업 원칙과 피드백 체계를 설계한다.',
  ])
  add(
    'LEAD',
    '업무 주도와 육성',
    groups[1],
    '직급별',
    '역할에 맞게 목표를 세우고 동료의 성장을 돕는다.',
    [
      '담당 과제를 확인한다.',
      '우선순위를 정하고 기한을 지킨다.',
      '동료를 지도하고 실행을 점검한다.',
      '팀 목표와 자원을 조정한다.',
      '조직 간 인재 육성 체계를 구축한다.',
    ],
  )
  for (const job of [...new Set(jobs)].sort()) {
    const [family, series, purpose, tasks] = domains[job] ?? [
      '기타',
      job,
      job + ' 품질 향상',
      job + ' 업무 수행',
    ]
    const code = 'JOB-' + (list.length + 1).toString().padStart(2, '0')
    add(
      code,
      job === '급여 운영' ? '급여관리' : job + ' 실무',
      groups[2],
      job,
      '담당 영역에서 독립적으로 업무를 수행하고 절차를 개선한다.',
      job === '급여 운영'
        ? [
            '지시에 따라 급여 기초자료를 입력한다.',
            '정형화된 급여 업무를 수행한다.',
            '급여 산정부터 마감까지 독립적으로 수행한다.',
            '비정형 사례를 처리하고 오류 원인을 분석한다.',
            '급여제도와 업무 프로세스를 설계하고 개선한다.',
          ]
        : [
            job + ' 기초자료를 준비한다.',
            tasks + ' 절차를 따른다.',
            job + ' 과제를 독립 수행한다.',
            job + ' 예외 원인을 분석하고 해결한다.',
            job + ' 표준과 품질 지표를 설계한다.',
          ],
    )
    const requirements: Requirement[] = []
    for (const [i, grade] of ['공통', ...gradeList].entries())
      for (const c of ['CORE', 'LEAD', code])
        requirements.push({
          code: c,
          grade,
          weight: 100,
          level: Math.min(5, (i || 2) + (c === code ? 1 : 0)),
        })
    list.push({
      job,
      family,
      series,
      purpose,
      responsibilities: purpose + ' 지표 점검과 개선',
      tasks,
      knowledge: job + ' 표준과 관련 규정',
      skills: tasks,
      attitude: '책임감, 정보보호, 동료 존중',
      requirements,
    })
  }
  return { types: [...groups], jobs: list, skills }
}
// Extend the draft only. Saving creates a catalog revision without renumbering existing competencies.
export function withNewJobs(current: Catalog, src: Source) {
  const missing = src.assignments
    .map((a) => a.job)
    .filter((job) => job.trim() && !current.jobs.some((j) => j.job === job))
  if (!missing.length) return current
  const draft = structuredClone(current),
    extra = createCatalog(missing)
  let seq = draft.jobs.length
  extra.jobs.forEach((j, i) => {
    const skill = extra.skills[i + 2],
      old = skill.code
    do {
      skill.code = 'JOB-' + String(++seq).padStart(2, '0')
    } while (draft.skills.some((c) => c.code === skill.code))
    skill.kind = draft.types[2] ?? draft.types[0]
    j.requirements.forEach((q) => {
      if (q.code === old) q.code = skill.code
    })
    draft.jobs.push(j)
    draft.skills.push(skill)
  })
  return draft
}
export function validateCatalog(c: Catalog) {
  check(
    c.types.length && full(c.types) && new Set(c.types).size === c.types.length,
    '유형명 누락 또는 중복',
  )
  check(new Set(c.skills.map((x) => x.code)).size === c.skills.length, '역량코드 중복')
  for (const v of c.skills)
    check(
      /^[가-힣a-zA-Z0-9_-]+$/.test(v.code) &&
        !(v.code in Object.prototype) &&
        full([v.name, v.audience, v.definition, ...v.bars]) &&
        c.types.includes(v.kind) &&
        v.bars.length === 5 &&
        validDate(v.from) &&
        validDate(v.to) &&
        v.from <= v.to,
      '역량코드·정의·적용 기간과 행동지표 5개를 확인하세요.',
    )
  for (const j of c.jobs) {
    check(
      full([
        j.job,
        j.family,
        j.series,
        j.purpose,
        j.responsibilities,
        j.tasks,
        j.knowledge,
        j.skills,
        j.attitude,
      ]),
      j.job + ' 직무기술서 누락',
    )
    const keys = new Set<string>()
    for (const q of j.requirements) {
      const k = q.grade + '|' + q.code
      check(
        !keys.has(k) &&
          q.grade.trim() &&
          c.skills.some((x) => x.code === q.code) &&
          Number.isInteger(q.level) &&
          q.level >= 1 &&
          q.level <= 5 &&
          q.weight > 0 &&
          q.weight <= 100,
        j.job + ' 요구역량 중복·수준·가중치 오류',
      )
      keys.add(k)
    }
  }
}
export function match(c: Catalog, job: string, grade: string, day: string) {
  const all = c.jobs.find((x) => x.job === job)?.requirements ?? []
  const exact = all.filter((v) => v.grade === grade)
  return structuredClone(
    (exact.length ? exact : all.filter((v) => v.grade === '공통')).filter((q) =>
      c.skills.some((x) => x.code === q.code && x.enabled && x.from <= day && day <= x.to),
    ),
  )
}
export function targets(src: Source, c: Catalog, day: string): Target[] {
  const list: Target[] = []
  for (const e of src.people) {
    if (
      e.companyId !== src.company ||
      e.hireDate > day ||
      (e.terminationDate && e.terminationDate < day) ||
      e.employmentType === 'DAILY' ||
      e.status === 'PRE_HIRE'
    )
      continue
    const jobs = src.assignments
      .filter((a) => a.employmentId === e.id && a.effectiveFrom <= day)
      .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))
    const a = jobs.find((x) => !x.effectiveTo || x.effectiveTo >= day)
    if (!a) continue
    let since = a.effectiveFrom
    for (const h of jobs.slice(1)) {
      if (h.grade !== a.grade) break
      since = h.effectiveFrom
    }
    const sal = src.salaries.find(
      (x) =>
        x.employmentId === e.id && x.effectiveFrom <= day && (!x.effectiveTo || day <= x.effectiveTo),
    )
    const leave = src.leaves.some(
      (l) => l.employmentId === e.id && l.startDate <= day && (!l.endDate || l.endDate >= day),
    )
    const orgPath: string[] = []
    for (
      let org: string | null | undefined = a.organizationId;
      org && !orgPath.includes(org);
      org = src.parents?.[org]
    )
      orgPath.push(org)
    list.push({
      id: e.id,
      orgPath,
      name: e.name,
      number: e.employeeNumber,
      org: a.organizationId,
      orgName: src.organs[a.organizationId] ?? '',
      job: a.job,
      family: c.jobs.find((j) => j.job === a.job)?.family ?? '',
      status:
        leave || (e.status === 'LEAVE' && !src.leaves.some((l) => l.employmentId === e.id))
          ? '휴직'
          : '재직',
      title: a.title,
      grade: a.grade,
      hire: e.hireDate,
      since,
      salary: sal?.annualSalary ?? 0,
      assignmentId: a.id,
      experience: [...new Set(jobs.map((x) => x.job))],
    })
  }
  return list.sort((a, b) => a.number.localeCompare(b.number))
}
export function flags(src: Source, r: Round, p: Target) {
  const within = (x?: string | null) => !!x && r.start <= x && x <= r.end
  const e = src.people.find((x) => x.id === p.id)
  const flags = new Set<string>()
  if (!e || e.companyId !== src.company) flags.add('소속 확인')
  if (within(e?.hireDate) && e?.hireDate !== r.start) flags.add('중도입사')
  if (within(e?.terminationDate) || e?.status === 'TERMINATED') flags.add('퇴사')
  if (p.status === '휴직') flags.add('휴직')
  for (const l of src.leaves.filter(
    (l) => l.employmentId === p.id && l.startDate <= r.end && (!l.endDate || l.endDate >= r.start),
  )) {
    flags.add('휴직')
    if (l.endDate && l.endDate < r.end) flags.add('복직')
  }
  for (const a of src.assignments.filter(
    (a) =>
      a.employmentId === p.id &&
      a.effectiveFrom <= r.end &&
      (!a.effectiveTo || a.effectiveTo >= r.start),
  )) {
    if (a.job !== p.job) flags.add('직무 변경')
    if (a.grade !== p.grade) flags.add('직급 변경')
    if (a.organizationId !== p.org) flags.add('조직 이동')
  }
  for (const x of src.events.filter((x) => x.employmentId === p.id && within(x.effectiveDate)))
    flags.add(
      {
        ORG_TRANSFER: '조직 이동',
        PROMOTION: '직급 변경',
        JOB_CHANGE: '직무 변경',
        STATUS_CHANGE: '고용 상태',
        TITLE_CHANGE: '직책 변경',
        LOCATION_CHANGE: '근무지 변경',
      }[x.eventType] + (x.status === 'SCHEDULED' ? ' 예약' : ''),
    )
  return [...flags]
}
export function inScope(person: Target, p: Policy, company: string) {
  const list = (s: string) =>
    s
      .split(/[,\n]+/)
      .map((t) => t.trim())
      .filter(Boolean)
  const test = (value: string) =>
    list(value).some((x) =>
      [
        person.id,
        person.number,
        person.status,
        person.job,
        person.grade,
        person.org,
        person.orgName,
      ].includes(x),
    )
  const value = {
    회사: company,
    조직: person.org,
    직군: person.family,
    직무: person.job,
    직급: person.grade,
    직책: person.title,
    평가그룹: person.number,
  }[p.scope]
  return (
    scopes.includes(p.scope) &&
    (p.scope === '회사'
      ? p.value === company
      : p.scope === '평가그룹'
        ? list(p.value).includes(value)
        : p.scope === '조직'
          ? (person.orgPath ?? [value]).includes(p.value)
          : value === p.value) &&
    (!p.include.trim() || test(p.include)) &&
    !test(p.exclude)
  )
}
export function suggest(
  src: Source,
  p: Target,
  all: Target[],
  rules: ReviewerRule[],
  date: string,
): Review[] {
  const rel = (id: string) =>
    src.managers.find(
      (m) =>
        m.employmentId === id &&
        m.effectiveStartDate <= date &&
        (!m.effectiveEndDate || m.effectiveEndDate >= date),
    )
  const m = rel(p.id),
    first = m?.performanceReviewerId || m?.directManagerId
  const boss = rel(first ?? '')?.directManagerId
  const used = new Set<string>()
  return rules.map((rule) => {
    const options =
      rule.role === '자기'
        ? [p.id]
        : rule.role === '2차'
          ? [boss, m?.hrManagerId]
          : rule.role === '상향'
            ? all.filter((x) => rel(x.id)?.directManagerId === p.id).map((x) => x.id)
            : ['동료', '다면'].includes(rule.role)
              ? all.filter((x) => x.org === p.org && x.id !== first).map((x) => x.id)
              : [first, m?.directManagerId, m?.hrManagerId]
    const by =
      options.find(
        (id) =>
          id && !used.has(id) && (rule.role === '자기' || id !== p.id) && all.some((x) => x.id === id),
      ) || ''
    if (by) used.add(by)
    return { role: rule.role, by, goals: {}, skills: {}, submitted: false }
  })
}
export function newGoal(r: Round, org: string): Goal {
  return {
    id: uid(),
    method: 'KPI',
    name: '',
    basis: '',
    parent: r.objectives.find((x) => x.org === org)?.id ?? '',
    metric: '',
    unit: '%',
    direction: '상향',
    target: 100,
    actual: null,
    weight: 100,
    from: r.start,
    to: r.end,
    evidence: '',
    check: '',
    extra: '',
    approved: false,
  }
}
export function addSubjects(r: Round, src: Source, people: Target[], all: Target[]) {
  for (const p of people) {
    if (!inScope(p, r.policy, src.company) || r.subjects.some((s) => s.person.id === p.id)) continue
    if (!r.objectives.some((x) => x.org === p.org))
      r.objectives.push({ id: uid(), org: p.org, name: p.orgName + ' 업무 품질 개선' })
    const s: Subject = {
      person: p,
      excluded: '',
      flags: flags(src, r, p),
      checks: match(r.catalog, p.job, p.grade, r.asOf),
      goals: [newGoal(r, p.org)],
      reviews: suggest(src, p, all, r.policy.reviewers, r.asOf),
      changes: [],
      appeals: [],
    }
    r.subjects.push(s)
  }
}
export function emptyRound(company: string, catalog: Catalog, year: number): Round {
  const start = year + '-01-01',
    end = year + '-12-31'
  const ranks = ['S', 'A', 'B', 'C', 'D'].map((name, i) => ({
    name,
    min: [95, 85, 70, 55, 0][i],
    max: [100, 95, 85, 70, 55][i],
    quota: [10, 25, 40, 20, 5][i],
    raise: [7, 5, 3, 1, 0][i],
    bonus: [15, 10, 6, 2, 0][i],
  }))
  return {
    id: uid(),
    name: year + '년 정기평가',
    purpose: '승진 및 보상 심사',
    start,
    end,
    asOf: end,
    phase: 0,
    windows: buildStageWindows(start, end),
    policy: {
      version: '',
      scope: '회사',
      value: company,
      include: '',
      exclude: '퇴사',
      performance: 60,
      competency: 40,
      kindWeights: Object.fromEntries(catalog.types.map((k, i) => [k, [25, 25, 50][i] ?? 0])),
      reviewers: [
        { role: '자기', weight: 0, reference: true },
        { role: '1차', weight: 100, reference: false },
      ],
      ranks,
      mode: '절대',
      tie: '동점 동급',
      cap: 100,
      bands: [],
      zero: '수기 심사',
      missing: '재배분',
      scale: 5,
      threshold: 15,
      release: '상세',
      checkpoint: true,
    },
    catalog: structuredClone(catalog),
    objectives: [],
    subjects: [],
    promotion: {
      rounds: 2,
      min: 70,
      months: 12,
      experience: '',
      condition: '필수 교육 이수 확인',
      limit: 3,
      limits: {},
      grades: [...gradeList],
    },
    candidates: {},
    reward: {
      date: year + 1 + '-01-01',
      budget: 100000000,
      min: 0,
      max: 10,
      floor: 20000000,
      ceiling: 200000000,
      individual: 60,
      org: 25,
      company: 15,
      companyIndex: 100,
      orgIndex: {},
      ranks: structuredClone(ranks),
      bands: [],
    },
    overrides: {},
    scenarios: [],
  }
}
export function initializeMarks(s: Subject) {
  for (const v of s.reviews) {
    v.goals = Object.fromEntries(s.goals.map((g) => [g.id, blank()]))
    v.skills = Object.fromEntries(s.checks.map((x) => [x.code, blank()]))
  }
}
