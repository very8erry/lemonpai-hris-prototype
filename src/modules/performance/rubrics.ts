import type { Competency } from './model'

export interface OpmLevelDef {
  level: 1 | 2 | 3 | 4 | 5
  code: 'Awareness' | 'Basic' | 'Intermediate' | 'Advanced' | 'Expert'
  title: string
  autonomy: string
}

export const opmLevels: OpmLevelDef[] = [
  { level: 1, code: 'Awareness', title: '1단계 · 기초 인지 (Awareness)', autonomy: '상급자 지시·가이드 하에 개념 이해 및 보조 수행' },
  { level: 2, code: 'Basic', title: '2단계 · 기본 수행 (Basic)', autonomy: '정형화된 절차·매뉴얼에 따라 기본 과제 수행' },
  { level: 3, code: 'Intermediate', title: '3단계 · 독립 수행 (Intermediate)', autonomy: '일상·변형 과제를 독립적으로 해결하고 근거 제시' },
  { level: 4, code: 'Advanced', title: '4단계 · 심화·조정 (Advanced)', autonomy: '복잡·예외 이슈 해결, 부서 간 조정 및 후배 코칭' },
  { level: 5, code: 'Expert', title: '5단계 · 전문·설계 (Expert)', autonomy: '전사 표준·제도 설계 및 전략적 의사결정 자문' },
]

export interface RubricLevelDetail {
  level: 1 | 2 | 3 | 4 | 5
  opmTitle: string
  anchor: string
  behaviors: string[]
  verificationMethod: string
}

export interface RubricChecklistItem {
  id: string
  category: '행동 관찰' | '발화·협업' | '심리·직무 진단'
  label: string
  indicatorLevel: 1 | 2 | 3 | 4 | 5
  evidenceHint: string
}

export interface CompetencyRubric {
  frameworks: string[]
  psychometricTools: string[]
  levels: RubricLevelDetail[]
  checklist: RubricChecklistItem[]
}

export function getCompetencyRubric(skill: Competency): CompetencyRubric {
  const code = skill.code
  const isCore = code === 'CORE' || skill.kind.includes('공통')
  const isLead = code === 'LEAD' || skill.kind.includes('리더')

  if (isCore) {
    return {
      frameworks: ['Spencer & Spencer 빙산 모델', 'OPM 5단계 숙달 척도', 'BARS 행동기준평정척도'],
      psychometricTools: ['Big Five (우호성·외향성)', 'FIRO-B (대인관계 욕구)', '360° 다면관찰', 'BEI 행동사건면접'],
      levels: [
        {
          level: 1,
          opmTitle: opmLevels[0].title,
          anchor: skill.bars[0],
          behaviors: ['"진행 중입니다" 수준의 단답 공유', '질문을 받았을 때만 현황 보고'],
          verificationMethod: '1:1 미팅 관찰 로그 · 슬랙/메일 응답 기록',
        },
        {
          level: 2,
          opmTitle: opmLevels[1].title,
          anchor: skill.bars[1],
          behaviors: ['정기 주간회의에서 일정·리스크를 누락 없이 공유', '요청한 양식에 맞춰 자료 회신'],
          verificationMethod: '회의록 공유 이력 · 동료 체크인 피드백',
        },
        {
          level: 3,
          opmTitle: opmLevels[2].title,
          anchor: skill.bars[2],
          behaviors: ['"선택지 A/B와 근거·트레이드오프는 다음과 같습니다" 식으로 쟁점 정리', '이해관계자 간 합의를 이끌어 일정 확정'],
          verificationMethod: 'BEI 행동사건면접 · 360° 협업 문항 점수',
        },
        {
          level: 4,
          opmTitle: opmLevels[3].title,
          anchor: skill.bars[3],
          behaviors: ['부서 간 목표 충돌 시 데이터 기반으로 중재안 도출', '감정 대립 없이 재발 방지 프로세스 합의'],
          verificationMethod: 'FIRO-B 관계 조정 지표 · Cross-team 프로젝트 회고',
        },
        {
          level: 5,
          opmTitle: opmLevels[4].title,
          anchor: skill.bars[4],
          behaviors: ['전사 의사결정·피드백 프로토콜(RFC·포스트모템)을 설계·정착', '조직 내 소통 문화를 구조적으로 개선'],
          verificationMethod: 'Big Five 외향성·우호성 프로파일 · 전사 협업 서베이',
        },
      ],
      checklist: [
        { id: 'c1', category: '발화·협업', label: '질문 시 현황을 정확히 설명함 (기초 공유)', indicatorLevel: 1, evidenceHint: '데일리/주간 보고 기록' },
        { id: 'c2', category: '행동 관찰', label: '팀 약속 주기(주간/스프린트)에 맞춰 리스크를 사전 공유함', indicatorLevel: 2, evidenceHint: 'Slack/노션 공유 이력' },
        { id: 'c3', category: '발화·협업', label: '의사결정 근거·대안을 정리해 합의를 도출함', indicatorLevel: 3, evidenceHint: '의사결정 문서·회의록' },
        { id: 'c4', category: '행동 관찰', label: '타 부서와의 의견 충돌을 중재하고 실행 계획을 확정함', indicatorLevel: 4, evidenceHint: '타 팀 협업 피드백' },
        { id: 'c5', category: '심리·직무 진단', label: '360° 다면평가·BEI에서 일관된 경청·공감 행동이 확인됨', indicatorLevel: 4, evidenceHint: '360° 리포트 · Big Five 우호성' },
        { id: 'c6', category: '심리·직무 진단', label: '전사 협업 원칙·피드백 체계를 설계하고 운영함', indicatorLevel: 5, evidenceHint: '가이드라인 문서 · 조직 서베이' },
      ],
    }
  }

  if (isLead) {
    return {
      frameworks: ['Spencer & Spencer 빙산 모델', 'OPM 5단계 숙달 척도', 'SLII 상황적 리더십'],
      psychometricTools: ['MLQ (변혁적 리더십 진단)', 'Hogan HPI/HDS (리더 잠재·리스크)', '1:1 코칭 로그', 'BEI'],
      levels: [
        {
          level: 1,
          opmTitle: opmLevels[0].title,
          anchor: skill.bars[0],
          behaviors: ['부여받은 과제의 범위·기한을 확인하고 수행', '우선순위 변경 시 상급자 확인 요청'],
          verificationMethod: '업무 티켓 완료 이력',
        },
        {
          level: 2,
          opmTitle: opmLevels[1].title,
          anchor: skill.bars[1],
          behaviors: ['주간 우선순위를 스스로 정해 기한 내 마감', '막히는 지점을 마감 전 선제 공유'],
          verificationMethod: 'OKR/KPI 진척률 · 일정 준수율',
        },
        {
          level: 3,
          opmTitle: opmLevels[2].title,
          anchor: skill.bars[2],
          behaviors: ['"이 부분은 이렇게 접근해 볼까요?" 질문 기반 코칭 수행', '후배의 실행 결과를 주기적으로 피드백'],
          verificationMethod: '1:1 코칭 로그 · 멘토링 피드백',
        },
        {
          level: 4,
          opmTitle: opmLevels[3].title,
          anchor: skill.bars[3],
          behaviors: ['팀 목표·인력·예산 우선순위를 능동적으로 재배분', '성과 저하 원인을 분석해 역량 개발 계획 수립'],
          verificationMethod: 'MLQ 변혁적 리더십 점수 · 팀 KPI 달성률',
        },
        {
          level: 5,
          opmTitle: opmLevels[4].title,
          anchor: skill.bars[4],
          behaviors: ['직무 승계·인재 육성 체계(IDP/리더십 파이프라인)를 전사 구축', '조직 간 전략 실행력을 지속 개선'],
          verificationMethod: 'Hogan HPI/HDS 진단 · 상향평가·승계 준비율',
        },
      ],
      checklist: [
        { id: 'l1', category: '행동 관찰', label: '할당된 과제의 완료 기준과 기한을 명확히 확인함', indicatorLevel: 1, evidenceHint: '태스크 체크리스트' },
        { id: 'l2', category: '행동 관찰', label: '우선순위를 스스로 조정해 마감 기한을 준수함', indicatorLevel: 2, evidenceHint: '기한 준수율 데이터' },
        { id: 'l3', category: '발화·협업', label: '동료·후배에게 구체적 행동 피드백과 코칭을 제공함', indicatorLevel: 3, evidenceHint: '1:1 코칭 기록·멘토링 사례' },
        { id: 'l4', category: '행동 관찰', label: '팀 목표 달성을 위해 리소스·일정을 재배치함', indicatorLevel: 4, evidenceHint: '팀 운영·리소스 조정 이력' },
        { id: 'l5', category: '심리·직무 진단', label: 'MLQ/상향평가에서 동기부여·신뢰도 지표가 기준 이상임', indicatorLevel: 4, evidenceHint: 'MLQ · 상향 다면진단' },
        { id: 'l6', category: '심리·직무 진단', label: 'Hogan 기반 리스크 관리 및 조직 육성 체계를 구축함', indicatorLevel: 5, evidenceHint: 'Hogan HDS · IDP 체계 문서' },
      ],
    }
  }

  return {
    frameworks: ['Spencer & Spencer 빙산 모델', 'OPM 5단계 숙달 척도', 'NCS 국가직무능력표준'],
    psychometricTools: ['Work Sample Test (실무 과제)', 'SJT (상황판단검사)', 'NCS 수행준거 평가', 'SLA·품질 정량 로그'],
    levels: [
      {
        level: 1,
        opmTitle: opmLevels[0].title,
        anchor: skill.bars[0],
        behaviors: ['기초 자료를 수집·입력하고 검토 요청', '표준 용어와 기본 규칙 숙지'],
        verificationMethod: '온보딩 체크리스트 · 기초 퀴즈',
      },
      {
        level: 2,
        opmTitle: opmLevels[1].title,
        anchor: skill.bars[1],
        behaviors: ['매뉴얼·체크리스트를 준수해 정형 업무를 오차 없이 완료', '예외 발생 시 상급자에게 정확히 에스컬레이션'],
        verificationMethod: 'NCS 수행준거 체크 · 오류율 로그',
      },
      {
        level: 3,
        opmTitle: opmLevels[2].title,
        anchor: skill.bars[2],
        behaviors: ['기획·실행·검증 전 과정을 독립적으로 완결', '실무 산출물 품질 기준을 일관되게 충족'],
        verificationMethod: 'Work Sample Test · SLA 준수율',
      },
      {
        level: 4,
        opmTitle: opmLevels[3].title,
        anchor: skill.bars[3],
        behaviors: ['비정형·예외 이슈의 근본 원인을 진단하고 재발 방지책 수립', '복잡한 규제·기술 변경을 선제 반영'],
        verificationMethod: 'SJT 상황판단검사 · 장애/이슈 RCA 리포트',
      },
      {
        level: 5,
        opmTitle: opmLevels[4].title,
        anchor: skill.bars[4],
        behaviors: ['직무 표준·자동화 프로세스·품질 지표를 새로 설계', '조직 내 전문성 기준을 선도하고 자문 제공'],
        verificationMethod: '사내 표준안 · 감사/인증 결과 · 전문가 리뷰',
      },
    ],
    checklist: [
      { id: 'j1', category: '행동 관찰', label: '기초 자료 입력·정리 시 누락 없이 규칙을 준수함', indicatorLevel: 1, evidenceHint: '온보딩 실무 기록' },
      { id: 'j2', category: '행동 관찰', label: '표준 매뉴얼에 따라 정형 과제를 독립 수행함', indicatorLevel: 2, evidenceHint: 'NCS 수행준거 체크' },
      { id: 'j3', category: '심리·직무 진단', label: 'Work Sample Test(실무과제) 또는 독립 산출물 검증을 통과함', indicatorLevel: 3, evidenceHint: '실무 과제 점수 · SLA 로그' },
      { id: 'j4', category: '발화·협업', label: '예외·오류 사례의 원인과 대안을 논리적으로 설명함', indicatorLevel: 4, evidenceHint: 'RCA 분석서 · 회고 기록' },
      { id: 'j5', category: '심리·직무 진단', label: 'SJT(상황판단검사)에서 비정형 리스크 대응력이 우수함', indicatorLevel: 4, evidenceHint: 'SJT 진단 결과' },
      { id: 'j6', category: '행동 관찰', label: '직무 표준·품질 지표·자동화 체계를 설계해 확산함', indicatorLevel: 5, evidenceHint: '표준화 문서 · 오류 감소 수치' },
    ],
  }
}

export function recommendLevelFromChecklist(
  checkedIds: string[],
  checklist: RubricChecklistItem[],
  tools: string[],
): { level: number; summaryReason: string } | null {
  const matched = checklist.filter((item) => checkedIds.includes(item.id))
  if (!matched.length) return null
  const maxLevel = Math.max(...matched.map((m) => m.indicatorLevel))
  const labels = matched.map((m) => m.label).join(' / ')
  return {
    level: maxLevel,
    summaryReason: `[OPM ${maxLevel}단계 · ${tools.slice(0, 2).join(', ')} 기준] ${labels}`,
  }
}

export const qualitativeGoalChecklist: RubricChecklistItem[] = [
  { id: 'q1', category: '행동 관찰', label: '목표 완료 조건의 핵심 산출물을 모두 제출함', indicatorLevel: 3, evidenceHint: '산출물 링크·문서' },
  { id: 'q2', category: '발화·협업', label: 'STAR(상황·과제·행동·결과) 근거가 명확히 기록됨', indicatorLevel: 3, evidenceHint: '실적 근거 메모' },
  { id: 'q3', category: '행동 관찰', label: '기한·품질 기준을 초과 달성하거나 비용/시간을 절감함', indicatorLevel: 4, evidenceHint: '전후 비교 수치' },
  { id: 'q4', category: '심리·직무 진단', label: '이해관계자 만족도·동료 검증으로 재현 가능한 성과임을 확인함', indicatorLevel: 5, evidenceHint: '동료·고객 피드백' },
]
