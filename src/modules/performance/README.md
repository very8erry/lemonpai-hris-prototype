# 인사평가

기존 확장 모듈에서 진입한다. 평가회차와 정책은 회사의 기존 `meta` 저장소에서 `performance-v1` 한 건으로 관리한다. 평가는 고용관계 ID를 기준으로 운영한다.

- `structure.ts`에서 발령·휴직·상사·연봉 이력을 기준일로 조회하고 직무기술서와 요구역량을 매칭한다.
- `workflow.ts`가 역할과 허용 단계를 확인하고 `scoring.ts`로 점수를 계산한다. 승인된 변경은 최초 산출 결과와 별도로 보존한다.
- `repository.ts`가 저장 직전 버전을 확인하고 로그와 업무 변경을 한 트랜잭션으로 저장한다.
- `workbook.ts`가 담당자별 미제출 목록을 생성하고 업로드 전체를 대조한다.
- `../compensation/decisions.ts`에서 승진 자격을 검토하고 보상안을 만든다.

`node --import tsx scripts/test-performance.ts`로 저장·계산·엑셀 회귀 검증을 실행한다. 운영 순서와 검증 범위는 [개발·검증 기록](../../../docs/verification/performance-20261220.md)을 참조한다.
