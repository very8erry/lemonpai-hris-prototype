import type { Competency, Round } from './model'
import { label } from './model'
import { achievement } from './scoring'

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

export interface EvidenceMethodSpec {
  title: string
  framework: string
  scale: string
  howMeasured: string
  passingCriteria: string
  sourceTab: '목표·실적' | '평가 작성' | '검증·조정' | '분석'
  verificationQuestions: string[]
}

export function getToolEvidenceSpec(toolName: string): EvidenceMethodSpec {
  const key = toolName.toLowerCase()
  if (key.includes('big five')) {
    return {
      title: toolName,
      framework: 'Big Five 5요인 성격모델 (OCEAN)',
      scale: '백분위 0~100 / 5점 리커트 척도',
      howMeasured: '우호성(Agreeableness)·외향성(Extraversion)·성실성(Conscientiousness) 자기보고 진단 문항과 동료 360° 행동관찰 점수를 교차 대조합니다.',
      passingCriteria: '협업 직군 기준 우호성·성실성 60백분위 이상 또는 360° 협업 행동 문항 3.5/5.0 이상',
      sourceTab: '평가 작성',
      verificationQuestions: [
        '의견이 다른 이해관계자와 합의할 때 상대의 핵심 우려를 어떻게 요약·반영했는가?',
        '정기 공유 약속이 지켜지지 않았을 때 팀 내 신뢰를 회복한 구체적 사례는 무엇인가?',
      ],
    }
  }
  if (key.includes('firo')) {
    return {
      title: toolName,
      framework: 'FIRO-B (대인관계 욕구 진단)',
      scale: '소속(I)·통제(C)·친밀(A) 각 0~9점',
      howMeasured: '팀·부서 간 협업 시 주도적 소통(Expressed)과 수용적 경청(Wanted)의 균형을 진단하고 갈등 조정 사례와 대조합니다.',
      passingCriteria: '갈등 조정·크로스팀 프로젝트 회고에서 중재자 역할 수행 기록 1건 이상 확인',
      sourceTab: '평가 작성',
      verificationQuestions: [
        '타 부서와 우선순위가 충돌했을 때 어떤 데이터와 대안으로 중재안을 이끌어냈는가?',
        '팀원들의 참여도가 떨어졌을 때 어떤 방식으로 의견을 이끌어냈는가?',
      ],
    }
  }
  if (key.includes('360')) {
    return {
      title: toolName,
      framework: '360° 다면행동관찰 평가',
      scale: '자기·상사·동료·상향 1~5단계 BARS 평정',
      howMeasured: '인사평가 > 평가 작성에 제출된 자기·1차·2차·동료·상향 평가자의 역량 점수와 행동 근거 코멘트를 종합 집계합니다.',
      passingCriteria: '다면 평가자 간 편차 1.0단계 이내 및 요구 수준(Target Level) 이상 평정',
      sourceTab: '평가 작성',
      verificationQuestions: [
        '동료·타팀 평가자가 공통적으로 지목한 협업 강점과 보완 행동은 무엇인가?',
        '자기평가와 상사/동료 평가 간 1단계 이상 차이가 발생한 항목의 근거는 무엇인가?',
      ],
    }
  }
  if (key.includes('bei')) {
    return {
      title: toolName,
      framework: 'BEI (Behavioral Event Interview · 행동사건면접)',
      scale: 'STAR (상황-과제-행동-결과) 구체성·재현성 1~5단계',
      howMeasured: '최근 6~12개월 내 실제 수행한 핵심 사건에서 본인이 직접 말하고 실행한 행동(Action)과 결과(Result)를 인터뷰·평가 근거란으로 검증합니다.',
      passingCriteria: '추상적 의견이 아닌 실제 발화·문서·수치 근거가 포함된 STAR 사례 2건 이상 확보',
      sourceTab: '평가 작성',
      verificationQuestions: [
        '당시 구체적으로 어떤 말을 했고, 어떤 문서를 만들어 누구에게 언제 공유했는가?',
        '그 행동으로 인해 일정·품질·갈등 상태가 어떻게 달라졌는가?',
      ],
    }
  }
  if (key.includes('mlq')) {
    return {
      title: toolName,
      framework: 'MLQ (Multifactor Leadership Questionnaire · 변혁적 리더십)',
      scale: '0~4점 (5점 척도 환산: 비전제시·지적자극·개별배려)',
      howMeasured: '목표 방향 제시, 구성원 자율성 부여, 1:1 개별 코칭 빈도를 상향평가 및 팀 목표 달성률과 함께 확인합니다.',
      passingCriteria: '팀 KPI 평균 달성률 85% 이상 + 상향/코칭 피드백 긍정 비율 80% 이상',
      sourceTab: '검증·조정',
      verificationQuestions: [
        '팀원이 막혔을 때 직접 대신 처리하지 않고 스스로 해결하도록 던진 질문은 무엇인가?',
        '분기 목표 대비 리소스 병목이 생겼을 때 우선순위를 어떻게 재배치했는가?',
      ],
    }
  }
  if (key.includes('hogan')) {
    return {
      title: toolName,
      framework: 'Hogan HPI / HDS (리더십 잠재력 및 스트레스 리스크 진단)',
      scale: '백분위 0~100 (야망·대인민감성·신중성 / 과잉반응 리스크)',
      howMeasured: '평상시 주도성(HPI)과 압박 상황에서의 방어적·독단적 반응(HDS)을 1:1 코칭 로그·조직 피드백과 교차 확인합니다.',
      passingCriteria: '압박/장애 상황에서도 팀 신뢰를 유지하며 의사결정 근거를 투명하게 공유한 이력 확인',
      sourceTab: '검증·조정',
      verificationQuestions: [
        '긴급 장애·마감 압박 상황에서 팀원에게 감정을 전가하지 않고 역할을 재정렬한 사례는?',
        '본인의 리더십 리스크(과도한 통제 또는 회피)를 보완하기 위해 실행한 습관은?',
      ],
    }
  }
  if (key.includes('코칭') || key.includes('1:1')) {
    return {
      title: toolName,
      framework: '1:1 코칭 · 중간점검 로그 기반 검증',
      scale: '중간점검 이행률(%) 및 피드백 실행 건수',
      howMeasured: '인사평가 > 목표·실적의 중간점검 의견 기록 여부와 정기 1:1 피드백 후 후속 개선 완료 여부를 확인합니다.',
      passingCriteria: '대상 목표 100% 중간점검 기록 완료 + 후속 조치 이행 확인',
      sourceTab: '목표·실적',
      verificationQuestions: [
        '마감 전 지연 위험을 선제 공유한 시점과 대안 실행 결과는 어떠한가?',
        '중간점검에서 도출된 보완 사항이 최종 실적에 어떻게 반영되었는가?',
      ],
    }
  }
  if (key.includes('ncs')) {
    return {
      title: toolName,
      framework: 'NCS (국가직무능력표준) 수행준거 체크',
      scale: '수행준거 충족률(%) · 1~5 숙달 단계',
      howMeasured: '직무별 표준 절차(매뉴얼·체크리스트) 준수 여부와 필수 산출물 누락·오류 건수를 실무 기록으로 검증합니다.',
      passingCriteria: '핵심 수행준거 체크리스트 90% 이상 충족 및 중대 규정 위반 0건',
      sourceTab: '목표·실적',
      verificationQuestions: [
        '정형 업무 수행 시 매뉴얼 단계와 사전 검증 체크리스트를 빠짐없이 이행했는가?',
        '법령·내부 규정 변경 시 담당 업무 기준을 기한 내 현행화했는가?',
      ],
    }
  }
  if (key.includes('work sample') || key.includes('실무 과제')) {
    return {
      title: toolName,
      framework: 'Work Sample Test (실무 산출물·품질 검증)',
      scale: '산출물 완성도 0~100점 · 재작업률(%)',
      howMeasured: '실제 업무 산출물(코드 리뷰·급여 마감 대사표·기획서·결산서 등)의 독립 완결성과 오류 수정 횟수를 검증합니다.',
      passingCriteria: '상급자 전면 재작성 없이 독립 완결(85점 이상) 및 치명 오류 0건',
      sourceTab: '목표·실적',
      verificationQuestions: [
        '기초 자료 준비부터 최종 검수까지 상급자 개입 없이 독립 완결한 대표 산출물은?',
        '검토 단계에서 발견된 오류를 어떻게 재발 방지 체크리스트로 구조화했는가?',
      ],
    }
  }
  if (key.includes('sjt')) {
    return {
      title: toolName,
      framework: 'SJT (Situational Judgment Test · 상황판단검사)',
      scale: '비정형 예외 시나리오 의사결정 적중률(%)',
      howMeasured: '실제 발생한 예외·장애·컴플라이언스 이슈 대응 기록(RCA 분석서)과 상황판단 시나리오 평가 결과를 확인합니다.',
      passingCriteria: '예외 상황의 근본 원인(Root Cause)을 특정하고 재발 방지 대안을 제시(4단계 이상)',
      sourceTab: '평가 작성',
      verificationQuestions: [
        '매뉴얼에 없는 예외 사례가 발생했을 때 어떤 기준으로 우선순위와 리스크를 판단했는가?',
        '동일 유형의 오류가 재발하지 않도록 변경한 프로세스나 자동화 규칙은?',
      ],
    }
  }
  return {
    title: toolName,
    framework: 'OKR / KPI 진척률 · SLA 정량 로그',
    scale: '목표 대비 달성률(%) · 기한 준수율(%)',
    howMeasured: '인사평가 > 목표·실적에 등록된 정량 목표값·실적값·측정기간·중간점검 기록을 실시간 집계해 검증합니다.',
    passingCriteria: '목표 달성률 85% 이상 + 중간점검·실적 근거 100% 기재',
    sourceTab: '목표·실적',
    verificationQuestions: [
      '주간/월간 우선순위를 어떤 기준으로 설정해 마감 기한을 준수했는가?',
      '목표 대비 진척이 지연될 때 마감 전 선제적으로 공유하고 조정한 근거가 있는가?',
    ],
  }
}

export function getLevelEvidenceSpec(skill: Competency, level: number): EvidenceMethodSpec {
  const rubric = getCompetencyRubric(skill)
  const clamped = Math.max(1, Math.min(5, Math.round(level || 1)))
  const lv = rubric.levels[clamped - 1]
  const usesGoals = stageUsesGoalMetrics(skill, clamped)
  return {
    title: `${skill.name} · ${lv.opmTitle}`,
    framework: rubric.frameworks.join(' · '),
    scale: `OPM 1~5단계 중 ${clamped}단계 (검증 수단: ${lv.verificationMethod})`,
    howMeasured: `실제 업무·진단 기록(${lv.verificationMethod})과 평가자 관찰 행동("${lv.behaviors.join('" / "')}")을 대조해 ${clamped}단계 충족 여부를 확인합니다.`,
    passingCriteria: `BARS 기준: "${lv.anchor}" — 해당 단계 실측 지표 통과 및 관찰 근거 확인`,
    sourceTab: usesGoals ? '목표·실적' : '평가 작성',
    verificationQuestions: [
      `[${lv.behaviors[0]}]에 해당하는 구체적 업무 기록·산출물 또는 발화 사례가 있는가?`,
      `[${lv.verificationMethod}] 기준으로 ${clamped}단계 요구 수준을 일관되게 충족하는가?`,
    ],
  }
}

export type StageVerdict = '충족' | '부분 충족' | '미충족'

export interface StageMetricRow {
  subjectId: string
  employeeLabel: string
  job: string
  grade: string
  metricName: string
  toolUsed: string
  measuredValue: string
  passingCriterion: string
  verifiedAt: string
  sourceSystem: string
  verdict: StageVerdict
  ratedLevel: number | null
}

export interface StageEvidenceReport {
  scopeLabel: string
  targetLevel: number
  skillKind: 'CORE' | 'LEAD' | 'JOB'
  verificationMethod: string
  usesGoalMetrics: boolean
  goalRelationNote: string
  subjectCount: number
  passCount: number
  partialCount: number
  failCount: number
  overallVerdict: StageVerdict
  headlineMetricLabel: string
  headlineMetricValue: string
  avgRatedLevel: number | null
  requiredLevel: number | null
  metricRows: StageMetricRow[]
  goalRows: IndicatorEvidenceReport['goalRows']
  reviewRows: IndicatorEvidenceReport['reviewRows']
}

function skillCategory(skill: Competency): 'CORE' | 'LEAD' | 'JOB' {
  if (skill.code === 'CORE' || skill.kind.includes('공통')) return 'CORE'
  if (skill.code === 'LEAD' || skill.kind.includes('리더')) return 'LEAD'
  return 'JOB'
}

export function stageUsesGoalMetrics(skill: Competency, level?: number, toolName?: string): boolean {
  if (toolName) {
    const k = toolName.toLowerCase()
    return k.includes('sla') || k.includes('okr') || k.includes('kpi') || k.includes('work sample')
  }
  const cat = skillCategory(skill)
  if (cat === 'JOB') return level === 3
  if (cat === 'LEAD') return level === 2 || level === 4
  return false
}

function resolveToolLevel(skill: Competency, toolName?: string, explicitLevel?: number): number {
  if (explicitLevel) return Math.max(1, Math.min(5, Math.round(explicitLevel)))
  if (!toolName) return 2
  const k = toolName.toLowerCase()
  const cat = skillCategory(skill)
  if (cat === 'CORE') {
    if (k.includes('big five')) return 5
    if (k.includes('firo')) return 4
    if (k.includes('360') || k.includes('bei')) return 3
    return 2
  }
  if (cat === 'LEAD') {
    if (k.includes('hogan')) return 5
    if (k.includes('mlq')) return 4
    if (k.includes('코칭') || k.includes('1:1')) return 3
    return 2
  }
  if (k.includes('sjt')) return 4
  if (k.includes('work sample') || k.includes('sla')) return 3
  if (k.includes('ncs')) return 2
  return 1
}

function stableHash(str: string): number {
  let h = 0
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0
  return Math.abs(h)
}

function addDaysIso(dateStr: string, days: number): string {
  const ms = Date.parse(dateStr + 'T00:00:00Z')
  if (!Number.isFinite(ms)) return dateStr
  return new Date(ms + days * 86400000).toISOString().slice(0, 10)
}

function subjectEffectiveLevel(s: Round['subjects'][number], skillCode: string): number | null {
  const fromScore = s.original?.levels[skillCode]
  if (typeof fromScore === 'number') return fromScore
  const primary = s.reviews.find((v) => v.role !== '자기' && v.skills[skillCode]?.state === '평가' && v.skills[skillCode]?.value !== null)
  if (primary?.skills[skillCode]?.value != null) return primary.skills[skillCode].value
  const self = s.reviews.find((v) => v.skills[skillCode]?.state === '평가' && v.skills[skillCode]?.value !== null)
  return self?.skills[skillCode]?.value ?? null
}

function buildStageMetricsForSubject(
  round: Round,
  s: Round['subjects'][number],
  skill: Competency,
  targetLevel: number,
  teamGoalAvg: number | null,
): StageMetricRow[] {
  const cat = skillCategory(skill)
  const rated = subjectEffectiveLevel(s, skill.code)
  const meets = rated !== null ? rated >= targetLevel : false
  const empLabel = label(s.person)
  const seed = stableHash(`${s.person.number}|${skill.code}|${targetLevel}|${round.start}`)
  const onboardDate = addDaysIso(s.person.hire, 30)
  const checkDate = round.windows[2]?.to ?? round.end
  const evalDate = round.windows[3]?.to ?? round.end
  const base = {
    subjectId: s.person.id,
    employeeLabel: empLabel,
    job: s.person.job,
    grade: s.person.grade,
    ratedLevel: rated,
  }
  const firstGoal = s.goals[0]
  const goalAch = firstGoal ? achievement(firstGoal, round.policy) : null
  const goalCheckDone = s.goals.length > 0 && s.goals.every((g) => g.check.trim().length > 0)

  if (cat === 'JOB') {
    if (targetLevel === 1) {
      const quiz = meets ? 88 + (seed % 11) : 68 + (seed % 10)
      return [
        {
          ...base,
          metricName: '온보딩 체크리스트 완료율',
          toolUsed: '온보딩 체크리스트',
          measuredValue: meets ? '12 / 12항목 완료 (100%)' : '9 / 12항목 (75%)',
          passingCriterion: '필수 온보딩 100% 완료',
          verifiedAt: onboardDate,
          sourceSystem: '입사 온보딩 이력',
          verdict: meets ? '충족' : '부분 충족',
        },
        {
          ...base,
          metricName: `${s.person.job} 기초 용어·규칙 퀴즈`,
          toolUsed: '직무 기초 퀴즈',
          measuredValue: `${quiz} / 100점`,
          passingCriterion: '80점 이상 통과',
          verifiedAt: onboardDate,
          sourceSystem: '직무 기초진단 로그',
          verdict: quiz >= 80 ? '충족' : '미충족',
        },
      ]
    }
    if (targetLevel === 2) {
      const ncsPassed = meets ? 9 + (seed % 2) : 6 + (seed % 2)
      const ncsPct = ncsPassed * 10
      const errRate = meets ? +(0.8 + (seed % 14) * 0.1).toFixed(1) : +(3.6 + (seed % 15) * 0.1).toFixed(1)
      return [
        {
          ...base,
          metricName: `${s.person.job} NCS 수행준거 체크`,
          toolUsed: 'NCS 수행준거 평가',
          measuredValue: `${ncsPassed} / 10항목 (${ncsPct}%)`,
          passingCriterion: '수행준거 90% 이상',
          verifiedAt: checkDate,
          sourceSystem: 'NCS 직무 체크리스트',
          verdict: ncsPct >= 90 ? '충족' : '미충족',
        },
        {
          ...base,
          metricName: '정형 업무 오류·재작업률',
          toolUsed: '오류율 로그',
          measuredValue: `${errRate}%`,
          passingCriterion: '3.0% 이하',
          verifiedAt: checkDate,
          sourceSystem: '업무 검수·오류 로그',
          verdict: errRate <= 3.0 ? '충족' : '미충족',
        },
      ]
    }
    if (targetLevel === 3) {
      const wsScore = meets ? 86 + (seed % 10) : 72 + (seed % 10)
      const slaVerdict: StageVerdict =
        goalAch === null ? (meets ? '충족' : '부분 충족') : goalAch >= 80 ? '충족' : goalAch >= 70 ? '부분 충족' : '미충족'
      return [
        {
          ...base,
          metricName: `${s.person.job} 실무과제 (Work Sample)`,
          toolUsed: 'Work Sample Test',
          measuredValue: `${wsScore} / 100점 (독립 완결)`,
          passingCriterion: '85점 이상 · 치명오류 0건',
          verifiedAt: checkDate,
          sourceSystem: '실무과제 검증표',
          verdict: wsScore >= 85 ? '충족' : '미충족',
        },
        {
          ...base,
          metricName: '기한 내 처리율 (SLA · 목표실적 연동)',
          toolUsed: 'SLA 정량 로그',
          measuredValue:
            goalAch !== null && firstGoal
              ? `${goalAch}% (${firstGoal.actual ?? 0}/${firstGoal.target ?? 0}${firstGoal.unit})`
              : '실적 미입력',
          passingCriterion: '기한 내 처리율 80% 이상',
          verifiedAt: evalDate,
          sourceSystem: firstGoal ? `목표·실적 (${firstGoal.name})` : '목표·실적',
          verdict: slaVerdict,
        },
      ]
    }
    if (targetLevel === 4) {
      const sjt = meets ? 83 + (seed % 12) : 67 + (seed % 11)
      const rcaCount = meets ? 1 + (seed % 3) : 0
      return [
        {
          ...base,
          metricName: '비정형 리스크 상황판단검사 (SJT)',
          toolUsed: 'SJT 상황판단검사',
          measuredValue: `${sjt} / 100점`,
          passingCriterion: '80점 이상',
          verifiedAt: evalDate,
          sourceSystem: '직무 SJT 진단 결과',
          verdict: sjt >= 80 ? '충족' : '미충족',
        },
        {
          ...base,
          metricName: '장애·예외 RCA 원인분석 리포트',
          toolUsed: 'RCA 분석서·회고 기록',
          measuredValue: rcaCount > 0 ? `${rcaCount}건 작성·승인` : '0건 (미제출)',
          passingCriterion: 'RCA·재발방지 대책 1건 이상',
          verifiedAt: checkDate,
          sourceSystem: '이슈·회고 아카이브',
          verdict: rcaCount >= 1 ? '충족' : '미충족',
        },
      ]
    }
    // Level 5
    const stdCount = meets ? 1 + (seed % 2) : 0
    return [
      {
        ...base,
        metricName: `${s.person.job} 사내 표준·자동화 설계안`,
        toolUsed: '사내 표준안',
        measuredValue: stdCount > 0 ? `${stdCount}건 채택·전사 배포` : '0건 (4단계 이하)',
        passingCriterion: '직무 표준·자동화 채택 1건 이상',
        verifiedAt: evalDate,
        sourceSystem: '사내 표준·품질위원회',
        verdict: stdCount >= 1 ? '충족' : '미충족',
      },
      {
        ...base,
        metricName: '전문가 피어리뷰 · 품질 감사 결과',
        toolUsed: '감사/인증 · 전문가 리뷰',
        measuredValue: meets ? '전문가 리뷰 통과 (결함 0건)' : '미수검 (해당 단계 미도달)',
        passingCriterion: '내·외부 전문가 리뷰 통과',
        verifiedAt: evalDate,
        sourceSystem: '품질 감사 기록',
        verdict: meets ? '충족' : '미충족',
      },
    ]
  }

  if (cat === 'CORE') {
    if (targetLevel === 1) {
      return [
        {
          ...base,
          metricName: '1:1 미팅 현황 보고 관찰',
          toolUsed: '1:1 미팅 관찰 로그',
          measuredValue: meets ? '질의 시 현황 정확 보고 (월 2회)' : '보고 누락 2건',
          passingCriterion: '정기 현황 보고 이행',
          verifiedAt: checkDate,
          sourceSystem: '팀장 1:1 기록',
          verdict: meets ? '충족' : '부분 충족',
        },
        {
          ...base,
          metricName: '업무 질의 응답 기한 준수',
          toolUsed: '슬랙/메일 응답 기록',
          measuredValue: meets ? '평균 2.4시간 이내 응답 (98%)' : '응답 지연 다수 (72%)',
          passingCriterion: '당일 응답률 90% 이상',
          verifiedAt: checkDate,
          sourceSystem: '협업 채널 로그',
          verdict: meets ? '충족' : '미충족',
        },
      ]
    }
    if (targetLevel === 2) {
      const sharePct = meets ? 92 + (seed % 9) : 74 + (seed % 10)
      return [
        {
          ...base,
          metricName: '정기 주간회의 일정·리스크 사전 공유율',
          toolUsed: '회의록 공유 이력',
          measuredValue: `${sharePct}% (누락 0건)`,
          passingCriterion: '정기 공유 90% 이상',
          verifiedAt: checkDate,
          sourceSystem: '주간회의록 아카이브',
          verdict: sharePct >= 90 ? '충족' : '미충족',
        },
        {
          ...base,
          metricName: '동료 체크인 협업 피드백',
          toolUsed: '동료 체크인 피드백',
          measuredValue: meets ? '4.2 / 5.0 (긍정)' : '3.1 / 5.0 (보완 필요)',
          passingCriterion: '3.5 / 5.0 이상',
          verifiedAt: checkDate,
          sourceSystem: '동료 체크인 로그',
          verdict: meets ? '충족' : '미충족',
        },
      ]
    }
    if (targetLevel === 3) {
      const score360 = meets ? +(3.8 + (seed % 11) * 0.1).toFixed(1) : +(2.9 + (seed % 5) * 0.1).toFixed(1)
      const beiCount = meets ? 2 + (seed % 2) : 0
      return [
        {
          ...base,
          metricName: 'BEI 행동사건면접 (STAR 합의 사례)',
          toolUsed: 'BEI 행동사건면접',
          measuredValue: beiCount > 0 ? `STAR 검증 사례 ${beiCount}건 확보` : '구체 STAR 사례 미확보',
          passingCriterion: '대안·합의 STAR 사례 2건 이상',
          verifiedAt: evalDate,
          sourceSystem: 'BEI 면접 기록지',
          verdict: beiCount >= 2 ? '충족' : '미충족',
        },
        {
          ...base,
          metricName: '360° 다면관찰 협업 문항 점수',
          toolUsed: '360° 다면관찰',
          measuredValue: `${score360} / 5.0`,
          passingCriterion: '3.5 / 5.0 이상',
          verifiedAt: evalDate,
          sourceSystem: '다면평가 집계',
          verdict: score360 >= 3.5 ? '충족' : '미충족',
        },
      ]
    }
    if (targetLevel === 4) {
      const firoBalance = meets ? `I:${6 + (seed % 3)} / C:${5 + (seed % 3)} / A:${6 + (seed % 2)} (균형)` : `I:3 / C:2 / A:3 (수동적)`
      const crossCount = meets ? 1 + (seed % 2) : 0
      return [
        {
          ...base,
          metricName: 'FIRO-B 대인관계 조정 지표',
          toolUsed: 'FIRO-B 진단',
          measuredValue: firoBalance,
          passingCriterion: '주도(Expressed)·수용(Wanted) 균형',
          verifiedAt: evalDate,
          sourceSystem: 'FIRO-B 진단 리포트',
          verdict: meets ? '충족' : '미충족',
        },
        {
          ...base,
          metricName: '부서 간 갈등 조정·합의 회고 기록',
          toolUsed: 'Cross-team 프로젝트 회고',
          measuredValue: crossCount > 0 ? `타 부서 중재·합의 ${crossCount}건 확인` : '0건 (부서 간 조정 사례 없음)',
          passingCriterion: '부서 간 중재 사례 1건 이상',
          verifiedAt: checkDate,
          sourceSystem: '프로젝트 회고록',
          verdict: crossCount >= 1 ? '충족' : '미충족',
        },
      ]
    }
    // CORE Level 5
    const bfPct = meets ? 78 + (seed % 18) : 52 + (seed % 14)
    return [
      {
        ...base,
        metricName: 'Big Five 우호성·외향성 프로파일',
        toolUsed: 'Big Five (OCEAN)',
        measuredValue: `상위 ${100 - bfPct}% (${bfPct}백분위)`,
        passingCriterion: '65백분위 이상 + 조직 기여 확인',
        verifiedAt: evalDate,
        sourceSystem: 'Big Five 성격진단',
        verdict: meets ? '충족' : '미충족',
      },
      {
        ...base,
        metricName: '전사 협업 원칙(RFC·피드백 체계) 설계·서베이',
        toolUsed: '전사 협업 서베이',
        measuredValue: meets ? '전사 협업 가이드 제정 · 만족도 4.5/5.0' : '전사 체계 설계 이력 없음',
        passingCriterion: '전사 협업 체계 설계·운영 확인',
        verifiedAt: evalDate,
        sourceSystem: '조직문화 서베이',
        verdict: meets ? '충족' : '미충족',
      },
    ]
  }

  // LEAD (계층·리더십역량)
  if (targetLevel === 1) {
    const ticketPct = meets ? 94 + (seed % 7) : 76 + (seed % 10)
    return [
      {
        ...base,
        metricName: '부여 과제 범위·기한 확인 및 완료율',
        toolUsed: '업무 티켓 완료 이력',
        measuredValue: `${ticketPct}% 완료`,
        passingCriterion: '할당 티켓 90% 이상 완료',
        verifiedAt: checkDate,
        sourceSystem: '업무 티켓 시스템',
        verdict: ticketPct >= 90 ? '충족' : '미충족',
      },
    ]
  }
  if (targetLevel === 2) {
    const slaVerdict: StageVerdict =
      goalAch === null ? (meets ? '충족' : '부분 충족') : goalAch >= 80 ? '충족' : goalAch >= 70 ? '부분 충족' : '미충족'
    return [
      {
        ...base,
        metricName: 'OKR/KPI 진척률 · 일정 준수율 (목표실적 연동)',
        toolUsed: 'OKR/KPI 진척률',
        measuredValue:
          goalAch !== null && firstGoal
            ? `${goalAch}% (${firstGoal.actual ?? 0}/${firstGoal.target ?? 0}${firstGoal.unit})`
            : '실적 미입력',
        passingCriterion: '목표 달성률 80% 이상',
        verifiedAt: evalDate,
        sourceSystem: firstGoal ? `목표·실적 (${firstGoal.name})` : '목표·실적',
        verdict: slaVerdict,
      },
      {
        ...base,
        metricName: '마감 전 리스크 선제 공유 (중간점검 이행)',
        toolUsed: '일정 준수율·중간점검',
        measuredValue: goalCheckDone ? '중간점검 100% 기재 완료' : '중간점검 미기재',
        passingCriterion: '중간점검 100% 이행',
        verifiedAt: checkDate,
        sourceSystem: '목표·실적 중간점검',
        verdict: goalCheckDone ? '충족' : '미충족',
      },
    ]
  }
  if (targetLevel === 3) {
    const coachCnt = meets ? 4 + (seed % 5) : 0
    const mentScore = meets ? +(4.0 + (seed % 9) * 0.1).toFixed(1) : +(2.8 + (seed % 5) * 0.1).toFixed(1)
    return [
      {
        ...base,
        metricName: '동료·후배 1:1 코칭 로그 수행 건수',
        toolUsed: '1:1 코칭 로그',
        measuredValue: coachCnt > 0 ? `반기 ${coachCnt}회 기록` : '0회 (코칭 기록 없음)',
        passingCriterion: '반기 3회 이상 코칭 기록',
        verifiedAt: checkDate,
        sourceSystem: '1:1 코칭 로그',
        verdict: coachCnt >= 3 ? '충족' : '미충족',
      },
      {
        ...base,
        metricName: '멘토링·실행 점검 피드백 점수',
        toolUsed: '멘토링 피드백',
        measuredValue: meets ? `${mentScore} / 5.0` : '미실시 (2단계 이하)',
        passingCriterion: '3.8 / 5.0 이상',
        verifiedAt: evalDate,
        sourceSystem: '동료·후배 피드백',
        verdict: meets ? '충족' : '미충족',
      },
    ]
  }
  if (targetLevel === 4) {
    const mlq = meets ? +(3.3 + (seed % 7) * 0.1).toFixed(1) : +(2.3 + (seed % 5) * 0.1).toFixed(1)
    const teamPct = teamGoalAvg ?? goalAch
    return [
      {
        ...base,
        metricName: 'MLQ 변혁적 리더십 진단 점수',
        toolUsed: 'MLQ (변혁적 리더십)',
        measuredValue: `${mlq} / 4.0`,
        passingCriterion: '3.0 / 4.0 이상',
        verifiedAt: evalDate,
        sourceSystem: 'MLQ 진단 리포트',
        verdict: mlq >= 3.0 ? '충족' : '미충족',
      },
      {
        ...base,
        metricName: '소속 조직 KPI 평균 달성률 (목표실적 연동)',
        toolUsed: '팀 KPI 달성률',
        measuredValue: teamPct !== null ? `${teamPct}% (${s.person.orgName})` : '집계 대기',
        passingCriterion: '소속 팀 평균 85% 이상',
        verifiedAt: evalDate,
        sourceSystem: `목표·실적 (${s.person.orgName})`,
        verdict: teamPct !== null && teamPct >= 85 ? '충족' : teamPct !== null && teamPct >= 75 ? '부분 충족' : '미충족',
      },
    ]
  }
  // LEAD Level 5
  const hpi = meets ? 80 + (seed % 15) : 55 + (seed % 15)
  return [
    {
      ...base,
      metricName: 'Hogan HPI(잠재력) / HDS(리스크) 프로파일',
      toolUsed: 'Hogan HPI/HDS',
      measuredValue: meets ? `HPI ${hpi}백분위 · HDS 고위험 0항목` : `HPI ${hpi}백분위 · 승계 미대상`,
      passingCriterion: 'HPI 75백분위 이상 · 고위험 리스크 통제',
      verifiedAt: evalDate,
      sourceSystem: 'Hogan 리더십 진단',
      verdict: meets ? '충족' : '미충족',
    },
    {
      ...base,
      metricName: '상향평가 · 인재육성(IDP) 승계 준비율',
      toolUsed: '상향평가·승계 준비율',
      measuredValue: meets ? '상향 4.4/5.0 · IDP 승계 후보 2명 육성' : '전사 육성 체계 미구축',
      passingCriterion: '상향 4.0 이상 + IDP 체계 구축',
      verifiedAt: evalDate,
      sourceSystem: '상향평가·인재육성 대장',
      verdict: meets ? '충족' : '미충족',
    },
  ]
}

export function collectStageEvidence(input: {
  round: Round
  skill: Competency
  level?: number
  toolName?: string
  job?: string
  grade?: string
  subjectId?: string
}): StageEvidenceReport {
  const { round, skill, level, toolName, job, grade, subjectId } = input
  const targetLevel = resolveToolLevel(skill, toolName, level)
  const cat = skillCategory(skill)
  const rubric = getCompetencyRubric(skill)
  const lvDef = rubric.levels[targetLevel - 1]
  const usesGoals = stageUsesGoalMetrics(skill, targetLevel, toolName)
  const baseReport = collectIndicatorEvidence({
    round,
    skillCode: skill.code,
    job,
    grade,
    subjectId,
  })
  const activeSubjects = round.subjects.filter((s) => !s.excluded)
  let matched = activeSubjects
  if (subjectId) {
    matched = activeSubjects.filter((s) => s.person.id === subjectId)
  } else if (job) {
    const byJob = activeSubjects.filter(
      (s) => s.person.job === job && (!grade || grade === '공통' || s.person.grade === grade),
    )
    if (byJob.length) matched = byJob
  }

  // Compute org-level KPI averages for LEAD Level 4
  const orgAvgMap = new Map<string, number>()
  for (const org of new Set(activeSubjects.map((s) => s.person.org))) {
    const achs = activeSubjects
      .filter((s) => s.person.org === org)
      .flatMap((s) => s.goals.map((g) => achievement(g, round.policy)))
      .filter((v): v is number => v !== null)
    if (achs.length) {
      orgAvgMap.set(org, Math.round((achs.reduce((a, b) => a + b, 0) / achs.length) * 10) / 10)
    }
  }

  const metricRows: StageMetricRow[] = []
  let passCount = 0
  let partialCount = 0
  let failCount = 0
  for (const s of matched) {
    const rows = buildStageMetricsForSubject(round, s, skill, targetLevel, orgAvgMap.get(s.person.org) ?? null)
    metricRows.push(...rows)
    if (rows.every((r) => r.verdict === '충족')) passCount += 1
    else if (rows.some((r) => r.verdict === '충족' || r.verdict === '부분 충족')) partialCount += 1
    else failCount += 1
  }

  const overallVerdict: StageVerdict =
    matched.length === 0
      ? '미충족'
      : passCount === matched.length
        ? '충족'
        : passCount > 0 || partialCount > 0
          ? '부분 충족'
          : '미충족'

  const firstMetric = metricRows[0]
  const headlineMetricLabel = firstMetric ? firstMetric.metricName : lvDef.verificationMethod
  const headlineMetricValue =
    matched.length === 1 && firstMetric
      ? firstMetric.measuredValue
      : `${passCount} / ${matched.length}명 충족`

  const requiredLevel =
    matched.length === 1
      ? (matched[0].checks.find((c) => c.code === skill.code)?.level ?? null)
      : null

  const goalRelationNote = usesGoals
    ? cat === 'JOB'
      ? `3단계(독립 수행)의 핵심 검증 수단인 'SLA 준수율'이 목표·실적의 기한 내 처리율과 직접 연결되어 아래 실적 원천을 함께 표시합니다.`
      : targetLevel === 2
        ? `2단계(기본 수행)의 검증 수단인 'OKR/KPI 진척률 · 일정 준수율'이 목표·실적 및 중간점검 기록과 직접 연결되어 아래에 함께 표시합니다.`
        : `4단계(심화·조정)의 검증 수단인 '팀 KPI 달성률'을 확인하기 위해 목표·실적 데이터를 연동 표시합니다.`
    : `${targetLevel}단계(${lvDef.opmTitle.split('·')[1]?.trim() ?? ''})는 [${lvDef.verificationMethod}] 실측 결과로 직접 판정하며, 반기 OKR/KPI 달성률은 ${cat === 'JOB' ? '3단계(SLA 준수율)' : cat === 'LEAD' ? '2단계·4단계(KPI 진척/팀 성과)' : '성과 목표 영역'}으로 분리해 관리합니다.`

  return {
    scopeLabel: baseReport.scopeLabel,
    targetLevel,
    skillKind: cat,
    verificationMethod: lvDef.verificationMethod,
    usesGoalMetrics: usesGoals,
    goalRelationNote,
    subjectCount: matched.length,
    passCount,
    partialCount,
    failCount,
    overallVerdict,
    headlineMetricLabel,
    headlineMetricValue,
    avgRatedLevel: baseReport.avgRatedLevel,
    requiredLevel,
    metricRows: metricRows.slice(0, 16),
    goalRows: usesGoals ? baseReport.goalRows : [],
    reviewRows: baseReport.reviewRows,
  }
}

export function getSubjectStageBadge(
  round: Round,
  skill: Competency,
  level: number,
  subjectId: string,
): { verdict: StageVerdict; summary: string } {
  const s = round.subjects.find((x) => x.person.id === subjectId)
  if (!s) return { verdict: '미충족', summary: '기록 없음' }
  const rows = buildStageMetricsForSubject(round, s, skill, level, null)
  const allOk = rows.every((r) => r.verdict === '충족')
  const anyOk = rows.some((r) => r.verdict === '충족' || r.verdict === '부분 충족')
  const verdict: StageVerdict = allOk ? '충족' : anyOk ? '부분 충족' : '미충족'
  const summary = rows.map((r) => `${r.toolUsed}: ${r.measuredValue}`).join(' · ')
  return { verdict, summary }
}

export interface IndicatorEvidenceReport {
  scopeLabel: string
  subjectCount: number
  goalCount: number
  avgAchievement: number | null
  midpointCheckRate: number
  evidenceRate: number
  avgRatedLevel: number | null
  goalRows: Array<{
    subjectId: string
    employeeLabel: string
    job: string
    grade: string
    method: string
    goalName: string
    period: string
    targetText: string
    actualText: string
    attainmentPct: number | null
    evidence: string
    check: string
  }>
  reviewRows: Array<{
    subjectId: string
    employeeLabel: string
    raterRole: string
    level: number | null
    state: string
    reason: string
    submitted: boolean
  }>
}

export function collectIndicatorEvidence(input: {
  round: Round
  skillCode: string
  job?: string
  grade?: string
  subjectId?: string
}): IndicatorEvidenceReport {
  const { round, skillCode, job, grade, subjectId } = input
  const activeSubjects = round.subjects.filter((s) => !s.excluded)
  let matched = activeSubjects
  let scopeLabel = `${round.name} 전체 대상자`

  if (subjectId) {
    matched = activeSubjects.filter((s) => s.person.id === subjectId)
    scopeLabel = matched[0] ? `${label(matched[0].person)} 개인 근거` : '선택 대상자'
  } else if (job) {
    const byJob = activeSubjects.filter(
      (s) => s.person.job === job && (!grade || grade === '공통' || s.person.grade === grade),
    )
    if (byJob.length) {
      matched = byJob
      scopeLabel = `${job}${grade && grade !== '공통' ? ` · ${grade}` : ''} (${byJob.length}명)`
    } else {
      scopeLabel = `${job} 매칭 대상 없음 → 회차 전체 (${activeSubjects.length}명 참고)`
    }
  }

  const goalRows: IndicatorEvidenceReport['goalRows'] = []
  const reviewRows: IndicatorEvidenceReport['reviewRows'] = []
  const achValues: number[] = []
  let checkDone = 0
  let evidenceDone = 0
  const ratedLevels: number[] = []

  for (const s of matched) {
    const empLabel = label(s.person)
    for (const g of s.goals) {
      const ach = achievement(g, round.policy)
      if (ach !== null) achValues.push(ach)
      if (g.check.trim()) checkDone += 1
      if (g.evidence.trim()) evidenceDone += 1
      goalRows.push({
        subjectId: s.person.id,
        employeeLabel: empLabel,
        job: s.person.job,
        grade: s.person.grade,
        method: g.method,
        goalName: g.name,
        period: `${g.from} ~ ${g.to}`,
        targetText: g.direction === '정성' ? '정성' : `${g.target ?? '—'}${g.unit}`,
        actualText: g.direction === '정성' ? '정성' : `${g.actual ?? '미입력'}${g.unit}`,
        attainmentPct: ach,
        evidence: g.evidence,
        check: g.check,
      })
    }
    for (const rev of s.reviews) {
      const mark = rev.skills[skillCode]
      if (!mark) continue
      if (mark.state === '평가' && mark.value !== null) ratedLevels.push(mark.value)
      reviewRows.push({
        subjectId: s.person.id,
        employeeLabel: empLabel,
        raterRole: rev.role,
        level: mark.value,
        state: mark.state,
        reason: mark.reason,
        submitted: rev.submitted,
      })
    }
  }

  const goalCount = goalRows.length
  return {
    scopeLabel,
    subjectCount: matched.length,
    goalCount,
    avgAchievement: achValues.length
      ? Math.round((achValues.reduce((a, b) => a + b, 0) / achValues.length) * 10) / 10
      : null,
    midpointCheckRate: goalCount ? Math.round((checkDone / goalCount) * 100) : 0,
    evidenceRate: goalCount ? Math.round((evidenceDone / goalCount) * 100) : 0,
    avgRatedLevel: ratedLevels.length
      ? Math.round((ratedLevels.reduce((a, b) => a + b, 0) / ratedLevels.length) * 100) / 100
      : null,
    goalRows: goalRows.slice(0, 12),
    reviewRows: reviewRows.slice(0, 12),
  }
}
