import { ExternalLink } from 'lucide-react'
import { Table, type Context } from './ui'

export interface TheorySource {
  id: string
  category: string
  organization: string
  theory: string
  url: string
  urlLabel: string
  appliedIn: string
  summary: string
}

export const evaluationTheorySources: TheorySource[] = [
  {
    id: 'opm',
    category: '역량 척도·행동 기준',
    organization: 'U.S. OPM (미국 연방인사관리처)',
    theory: 'OPM 5단계 역량 숙달 척도 (Awareness → Basic → Intermediate → Advanced → Expert)',
    url: 'https://www.opm.gov/policy-data-oversight/assessment-and-selection/reference-materials/',
    urlLabel: 'opm.gov · Assessment Reference Materials',
    appliedIn: '직무·역량 > 요구역량 · 역량사전, 평가 작성 BARS 1~5단계',
    summary:
      '지시 의존(1단계)에서 전사 표준 설계(5단계)까지 자율성과 과제 난이도에 따라 5단계로 구분하는 공공·글로벌 표준 역량 척도입니다.',
  },
  {
    id: 'ncs',
    category: '직무기술서·수행준거',
    organization: '한국산업인력공단 NCS (국가직무능력표준)',
    theory: '직무기술서 KSA(지식·기술·태도) 및 직무별 능력단위·수행준거',
    url: 'https://www.ncs.go.kr/',
    urlLabel: 'ncs.go.kr · 국가직무능력표준',
    appliedIn: '직무·역량 > 직무기술서, 전문직무역량 2단계 검증(NCS 수행준거)',
    summary:
      '국내 산업 현장의 직무 목적·주요 책임·수행업무·KSA 구조와 정형 업무 수행준거 체크 기준을 반영했습니다.',
  },
  {
    id: 'rework',
    category: '목표 정렬·중간점검',
    organization: 'Google re:Work',
    theory: 'Set Goals with OKRs · 목표 정렬(Alignment) 및 주기적 체크인(Check-in)',
    url: 'https://rework.withgoogle.com/intl/en/guides/set-goals-with-okrs/',
    urlLabel: 'rework.withgoogle.com · OKR Guide',
    appliedIn: '목표·실적 > 상위 조직 목표 연계, 가중 달성률, 중간점검 필수 정책',
    summary:
      '상위 조직 목표와 개인 목표(KPI·OKR·MBO·BSC)를 연결하고, 마감 전 중간점검으로 진행 리스크를 관리하는 성과관리 구조입니다.',
  },
  {
    id: 'shrm',
    category: '프로세스·캘리브레이션',
    organization: 'SHRM (미국인적자원관리협회)',
    theory: '8단계 성과관리 사이클 · BARS · 360° 다면평가 · Calibration · 절차적 공정성',
    url: 'https://www.shrm.org/',
    urlLabel: 'shrm.org · Performance Management',
    appliedIn: '평가제도 8단계 일정, 검증·조정(편차·급변 탐지), 위원회 분리 승인, 이의신청',
    summary:
      '준비→목표→수행→제출→산출→캘리브레이션→확정→공개 및 이의신청으로 이어지는 표준 HR 평가 거버넌스입니다.',
  },
  {
    id: 'ipip',
    category: '공통역량 심리 진단',
    organization: 'IPIP (International Personality Item Pool)',
    theory: 'Big Five 5요인 성격모델 (OCEAN · 우호성·외향성·성실성) & BEI 행동사건면접',
    url: 'https://ipip.ori.org/',
    urlLabel: 'ipip.ori.org · Big Five IPIP',
    appliedIn: '공통역량(협업과 소통) 3~5단계 진단 근거 및 행동 체크리스트',
    summary:
      '학술 검증된 Big Five 지표와 Spencer & Spencer(1993) 빙산 모델·BEI(STAR 사례)로 협업 행동을 객관화합니다.',
  },
  {
    id: 'firob',
    category: '대인관계·갈등 조정',
    organization: 'The Myers-Briggs Company',
    theory: 'FIRO-B (Fundamental Interpersonal Relations Orientation-Behavior)',
    url: 'https://www.themyersbriggs.com/',
    urlLabel: 'themyersbriggs.com · FIRO-B',
    appliedIn: '공통역량(협업과 소통) 4단계(부서 간 갈등 조정) 검증 지표',
    summary:
      '소속(Inclusion)·통제(Control)·친밀(Affection)의 주도/수용 균형으로 크로스팀 갈등 중재 역량을 진단합니다.',
  },
  {
    id: 'mlq',
    category: '리더십 진단',
    organization: 'Mind Garden',
    theory: 'MLQ (Multifactor Leadership Questionnaire · Bass & Avolio 변혁적 리더십)',
    url: 'https://www.mindgarden.com/159-multifactor-leadership-questionnaire',
    urlLabel: 'mindgarden.com · MLQ Overview',
    appliedIn: '계층·리더십역량(업무 주도와 육성) 4단계(팀 목표·자원 조정) 검증 지표',
    summary:
      '비전 제시·지적 자극·개별 배려 기반의 변혁적 리더십 점수와 팀 KPI 달성률을 함께 교차 검증합니다.',
  },
  {
    id: 'hogan',
    category: '리더 리스크·승계',
    organization: 'Hogan Assessments',
    theory: 'Hogan HPI(잠재력) / HDS(압박 상황 리스크) 리더십 진단',
    url: 'https://www.hoganassessments.com/',
    urlLabel: 'hoganassessments.com · HPI/HDS',
    appliedIn: '계층·리더십역량 5단계(인재 육성·승계 체계 구축) 검증 지표',
    summary:
      '평상시 리더십 강점(HPI)과 스트레스 상황의 탈선 리스크(HDS)를 점검해 상위 리더·승계 의사결정에 활용합니다.',
  },
]

const logicFlowSteps = [
  {
    step: '1단계',
    title: '직무·역량 설계',
    theory: 'OPM 5단계 + NCS KSA',
    formula: '직무별 3유형(공통·리더십·전문직무) 요구수준 1~5단계',
  },
  {
    step: '2단계',
    title: '대상자·일정 확정',
    theory: 'SHRM 기준일 스냅샷',
    formula: '기준일 재직·적용범위·제외조건 → 8단계 순차 일정 잠금',
  },
  {
    step: '3단계',
    title: '목표 합의·중간점검',
    theory: 'Google re:Work OKR/KPI',
    formula: '조직목표 연계 · 개인 가중치 합계 100% · 중간점검 필수',
  },
  {
    step: '4단계',
    title: '다면·행동 평가',
    theory: 'BARS + BEI + 심리/직무진단',
    formula: '단계별 실측 지표 검증 → 행동수준 1~5단계 × 20점',
  },
  {
    step: '5단계',
    title: '가중 점수 산출',
    theory: '정량·정성 통합 산식',
    formula: '성과(60%) + 역량(40%) · 참고평가 0% / 반영평가 100%',
  },
  {
    step: '6단계',
    title: '검증·캘리브레이션',
    theory: 'SHRM 편차·급변 탐지',
    formula: '±15점 편차/급변 경고 → 요청자 ≠ 승인자(위원회) 분리',
  },
  {
    step: '7단계',
    title: '확정·공개·이의',
    theory: '절차적 공정성·원점수 불변',
    formula: 'original 동결 · 정정 이력 누적 · 이의신청 접수/답변',
  },
  {
    step: '8단계',
    title: '승진·보상·급여 연계',
    theory: '다회차 검증 + 예산 게이트',
    formula: '누적점수·체류·차상위역량 → 예산검증 → 미계산 급여 1회 전달',
  },
]

const logicMappingTable = [
  {
    stage: '1. 직무·역량 구조',
    theory: 'OPM 5단계 숙달 척도 · NCS KSA · Spencer & Spencer 빙산 모델',
    source: 'U.S. OPM / NCS',
    method: '직무기술서(K·S·A) + 직급별 요구수준(1~5) + 행동기준(BARS 5문항)',
    logic:
      '공통역량(25%) + 계층·리더십역량(25%) + 전문직무역량(50%) = 역량 유형 가중치 100% 검증. 직급별 요구역량이 없으면 공통 기준 자동 매칭.',
    guardrail: '유형 가중치 합계 100% 강제 · 역량코드 중복·행동지표 5개 누락 차단',
  },
  {
    stage: '2. 대상자·평가자 구성',
    theory: 'SHRM 기준일 인사 스냅샷 · 다면평가 역할 분리',
    source: 'SHRM',
    method: '기준일(asOf) 시점 소속·직무·직급·연봉·휴직 스냅샷 및 조직도 매핑',
    logic:
      '적용 단위(회사/조직/직군/직무/직급/평가그룹) + 포함/제외 조건 필터링. 자기평가(참고 0%) + 1차·2차·다면평가(반영 합계 100%) 자동 추천.',
    guardrail: '퇴사·일용·입사예정 제외 · 본인 1차평가 배정·중복 평가자 차단',
  },
  {
    stage: '3. 성과 목표·실적 (60%)',
    theory: 'Google re:Work OKR · KPI · MBO · BSC',
    source: 'Google re:Work',
    method: '상향(실적/목표×100), 하향(목표/실적×100), 정성(0~척도 환산), 구간환산표',
    logic:
      '목표별 환산점수 = min(상한 100점, 구간환산 또는 달성률). 개인 성과점수 = Σ(목표점수 × 목표가중치) / Σ가중치.',
    guardrail: '목표 가중치 합계 100% · 목표값 0 분모 예외 처리 · 중간점검·근거 필수',
  },
  {
    stage: '4. 역량 행동 평가 (40%)',
    theory: 'BARS(Smith & Kendall) · BEI · Big Five · FIRO-B · MLQ · Hogan · Work Sample · SJT',
    source: 'OPM / IPIP / Myers-Briggs / Mind Garden / Hogan / NCS',
    method: '1~5단계별 전용 실측 검증(온보딩·NCS·Work Sample·SLA·SJT·RCA·표준안·심리진단)',
    logic:
      '각 역량 수준(1~5단계) × 20점 = 20~100점 환산 → 유형별 가중평균 → 역량 총점. 해당 없음·평가 제외 시 정책에 따라 가중치 재배분 또는 보류.',
    guardrail: '미평가·근거 미입력 제출 차단 · 단계별 전용 지표 분리(무관한 KPI 혼입 방지)',
  },
  {
    stage: '5. 종합 점수·등급 산출',
    theory: '다중 평가자 가중 합산 · 절대/상대평가 등급 매핑',
    source: 'SHRM / OPM',
    method: '참고용 평가자(weight=0) 분리, 반영용 평가자(weight 합계 100%) 가중 평균',
    logic:
      '종합점수 = min(100, 성과점수 × 성과비율 + 역량점수 × 역량비율). 등급은 0~100점 연속 구간(S:95~100, A:85~95, B:70~85, C:55~70, D:0~55) 매핑.',
    guardrail: '등급 구간 누락·중첩 차단 · 상대평가 시 동점 처리(동점동급/성과우선/역량우선)',
  },
  {
    stage: '6. 검증·캘리브레이션·확정',
    theory: 'SHRM Calibration · 직무분리(SoD) 통제',
    source: 'SHRM',
    method: '전회 대비 급변(±15점↑), 평가자 간 편차(±15점↑) 자동 탐지 및 조정 워크플로',
    logic:
      '원점수(original)는 수정 불가로 영구 보존. 조정은 [HR 요청 → 위원회(타인) 승인]으로만 반영되며, 전원 검토 완료 시 최종 확정.',
    guardrail: '요청자 본인 승인 차단 · 원점수 재계산 대사 불일치 시 확정 불가',
  },
  {
    stage: '7. 결과 공개·이의·정정',
    theory: '절차적 공정성(Procedural Justice) · 감사 추적성',
    source: 'SHRM',
    method: '공개 범위(상세/종합만) 제어, 직원 이의신청 접수·답변, 확정 후 정정 승인',
    logic:
      '공개 단계(8단계)에서만 직원 열람 허용. 정정 승인 시 원점수 보존 + 정정 이력 누적 + 연계 승진 후보 자동 재심사 전환.',
    guardrail: '미처리 이의신청 존재 시 승진·보상 승인 차단 · 전후 스냅샷 감사로그 기록',
  },
  {
    stage: '8. 승진 심사·보상·급여 반영',
    theory: '역량기반 승진(Competency-based Promotion) · Pay-for-Performance 예산 통제',
    source: 'OPM / SHRM',
    method: '최근 N회 최소점·현 직급 체류개월·차상위 요구역량·조직 정원 심사 / 연봉·성과급 시뮬레이션',
    logic:
      '성과급 = 연봉 × 등급성과급률 × (개인점수×60% + 조직지수×25% + 전사지수×15%)/10000. [모의 → 위원회 승인 → HR 확정 → 미계산 급여월 1회 전달].',
    guardrail: '예산 초과·동일인 승인·기계산/지급 급여월 변경·중복 보너스 전달 전면 차단',
  },
]

const stageIndicatorMatrix = [
  {
    level: '1단계 · 기초 인지 (Awareness)',
    core: '1:1 미팅 관찰 로그 · 슬랙/메일 응답 기록',
    lead: '할당 업무 티켓 완료·기한 확인 이력',
    job: '온보딩 체크리스트 완료율 · 직무 기초 퀴즈',
    usesKpi: '분리 (미연동)',
  },
  {
    level: '2단계 · 기본 수행 (Basic)',
    core: '정기 주간회의 공유 이력 · 동료 체크인 피드백',
    lead: 'OKR/KPI 진척률 · 일정 준수율 · 중간점검 이행',
    job: 'NCS 수행준거 체크 충족률 · 정형 업무 오류율 로그',
    usesKpi: '리더십 2단계 연동',
  },
  {
    level: '3단계 · 독립 수행 (Intermediate)',
    core: 'BEI 행동사건면접(STAR) · 360° 다면관찰 협업 점수',
    lead: '1:1 코칭 로그 수행 건수 · 멘토링 피드백 점수',
    job: 'Work Sample Test(실무과제) · SLA 기한 내 처리율',
    usesKpi: '전문직무 3단계(SLA) 연동',
  },
  {
    level: '4단계 · 심화·조정 (Advanced)',
    core: 'FIRO-B 대인관계 조정 지표 · Cross-team 갈등 중재 회고',
    lead: 'MLQ 변혁적 리더십 점수 · 소속 팀 KPI 평균 달성률',
    job: 'SJT 상황판단검사 · 장애/예외 RCA 원인분석 리포트',
    usesKpi: '리더십 4단계(팀 KPI) 연동',
  },
  {
    level: '5단계 · 전문·설계 (Expert)',
    core: 'Big Five 외향성·우호성 프로파일 · 전사 협업 서베이',
    lead: 'Hogan HPI/HDS 잠재·리스크 · 상향평가·IDP 승계율',
    job: '사내 직무 표준·자동화 설계안 · 감사/전문가 리뷰',
    usesKpi: '분리 (표준·거버넌스 검증)',
  },
]

export function TheoryReference({ r }: Context) {
  const p = r.policy
  return (
    <>
      <div className="ev-inspector-card">
        <div className="ev-inspector-head">
          <div>
            <strong>LemonpAI 인사평가 이론 출처 및 평가 로직 설계 기준</strong>
            <small>
              현재 회차({r.name}) 적용 산식: 성과 {p.performance}% + 역량 {p.competency}% · {p.mode}평가 ({p.tie})
            </small>
          </div>
          <span className="ev-goal-pill ok">공식 HR·심리 표준 8개 기관 반영</span>
        </div>
        <p style={{ margin: 0, fontSize: 12.5, color: '#334155' }}>
          본 인사평가 모듈의 역량 5단계 척도, 직무기술서, 목표·중간점검, 행동기준(BARS), 심리·직무 진단 도구 및
          8단계 캘리브레이션 거버넌스는 아래 실제 국내·글로벌 공공기관 및 HR·심리진단 공식 표준 사이트를 참고해
          구현했습니다.
        </p>
      </div>

      <section>
        <h4>1. 실제 평가 이론·기준 참고 사이트 ({evaluationTheorySources.length}개)</h4>
        <div className="ev-theory-grid">
          {evaluationTheorySources.map((src) => (
            <article key={src.id} className="ev-theory-card">
              <div className="ev-theory-card-head">
                <span className="ev-goal-method">{src.category}</span>
                <a href={src.url} target="_blank" rel="noopener noreferrer">
                  {src.urlLabel}
                  <ExternalLink size={12} />
                </a>
              </div>
              <strong>
                {src.organization} — {src.theory}
              </strong>
              <p>{src.summary}</p>
              <small>시스템 적용 위치: {src.appliedIn}</small>
            </article>
          ))}
        </div>
      </section>

      <section>
        <h4>2. 참고 이론 기반 LemonpAI 인사평가 전체 로직 흐름</h4>
        <div className="ev-flow-pipeline">
          {logicFlowSteps.map((s) => (
            <div key={s.step} className="ev-flow-step">
              <span className="ev-flow-step-num">{s.step}</span>
              <strong>{s.title}</strong>
              <small>{s.theory}</small>
              <div className="ev-flow-formula">{s.formula}</div>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h4>3. 참고 사이트 기반 단계별 평가 로직 상세 매핑 테이블</h4>
        <Table heads={['단계 / 평가 모듈', '참고 이론·표준', '참고 출처', '실제 측정·진단 방식', 'LemonpAI 산출·판정 로직', '검증·통제 기준 (Guardrail)']}>
          {logicMappingTable.map((row) => (
            <tr key={row.stage}>
              <td>
                <strong>{row.stage}</strong>
              </td>
              <td style={{ whiteSpace: 'normal', minWidth: 165 }}>{row.theory}</td>
              <td style={{ whiteSpace: 'normal', minWidth: 120 }}>{row.source}</td>
              <td style={{ whiteSpace: 'normal', minWidth: 185 }}>{row.method}</td>
              <td style={{ whiteSpace: 'normal', minWidth: 230 }}>{row.logic}</td>
              <td style={{ whiteSpace: 'normal', minWidth: 180 }}>{row.guardrail}</td>
            </tr>
          ))}
        </Table>
      </section>

      <section>
        <h4>4. OPM 1~5단계 × 역량 유형별 전용 검증 지표 매핑 (OKR/KPI 연동 범위 구분)</h4>
        <Table heads={['OPM 숙달 단계', '공통역량 (협업과 소통)', '계층·리더십역량 (업무 주도와 육성)', '전문직무역량 (직무별 실무)', 'OKR/KPI 연동 여부']}>
          {stageIndicatorMatrix.map((row) => (
            <tr key={row.level}>
              <td>
                <strong>{row.level}</strong>
              </td>
              <td style={{ whiteSpace: 'normal', minWidth: 185 }}>{row.core}</td>
              <td style={{ whiteSpace: 'normal', minWidth: 195 }}>{row.lead}</td>
              <td style={{ whiteSpace: 'normal', minWidth: 195 }}>{row.job}</td>
              <td>
                <span className={`ev-goal-pill ${row.usesKpi.includes('연동') && !row.usesKpi.includes('미연동') ? 'ok' : ''}`}>
                  {row.usesKpi}
                </span>
              </td>
            </tr>
          ))}
        </Table>
      </section>
    </>
  )
}
