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
  const usesGoals =
    lv.verificationMethod.includes('OKR') ||
    lv.verificationMethod.includes('KPI') ||
    lv.verificationMethod.includes('SLA') ||
    lv.verificationMethod.includes('오류율') ||
    lv.verificationMethod.includes('티켓')
  return {
    title: `${skill.name} · ${lv.opmTitle}`,
    framework: rubric.frameworks.join(' · '),
    scale: `OPM 1~5단계 중 ${clamped}단계 (검증 수단: ${lv.verificationMethod})`,
    howMeasured: `실제 업무 기록(${lv.verificationMethod})과 평가자 관찰 행동("${lv.behaviors.join('" / "')}")을 대조해 ${clamped}단계 충족 여부를 확인합니다.`,
    passingCriteria: `BARS 기준: "${lv.anchor}" — 관련 실적·중간점검·다면평가 근거 1건 이상 확인`,
    sourceTab: usesGoals ? '목표·실적' : '평가 작성',
    verificationQuestions: [
      `[${lv.behaviors[0]}]에 해당하는 구체적 업무 기록·산출물 또는 발화 사례가 있는가?`,
      `[${lv.verificationMethod}] 기준으로 ${clamped}단계 요구 수준을 일관되게 충족하는가?`,
    ],
  }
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
