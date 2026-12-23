from pathlib import Path
import json,re
root=Path(__file__).resolve().parent.parent;p=root/'docs/design-review'
base=(p/'base.html').read_text()
for name in ['render','links','erdDiagram','comparison','filterCompare','compareDetail']:base=base.replace('function '+name+'(', 'function legacy_'+name+'(')
s=base.replace('render();\n</script>','\n'+(p/'extension.js').read_text()+'\n</script>')
s=s.replace('</style>',(p/'extension.css').read_text()+'</style>')
for token,file in [('__DATA__','data.json'),('__SCHEMA__','schema.json'),('__PHYSICAL__','physical.json')]:s=s.replace(token,(p/file).read_text().replace('</','<\\/'))
s=s.replace('__VERIFICATION__','2026-12-23 직원 명단 정렬·다중 선택·변경 초안·교부 명단·서명본 보존과 여섯 가지 화면 너비는 scripts/test-contract-studio.ts와 scripts/browser/contracts.py로 확인했습니다. 2026-12-22 취업규칙 검토·선택 조항·신구대조표, 직원별 계약서·서명 및 교부 기록·백업 보존을 scripts/test-contract-studio.ts와 Chrome에서 확인했습니다. 2026-12-20 인사평가·승진·보상은 scripts/test-performance.ts와 scripts/browser/performance.py로 확인했습니다. 2026-12-16 회사정보 입력 간격, 규정 열람, 윤리강령 초안 보존, 공지 검색과 첨부는 scripts/test-policy-library.ts와 scripts/browser/company-documents.mjs에서 확인했습니다. 2026-12-15 대시보드의 오늘 알림과 첫 접속 동작은 scripts/test-office.ts, scripts/test-sme-schedule.ts, scripts/browser/time-office.mjs에서 검증했습니다. 2026-12-14 중소기업확인서 갱신은 scripts/test-sme-schedule.ts와 scripts/browser/time-office.mjs에서 확인했습니다. 회사별 자격 판정과 기관 접수는 검증 범위에서 제외했습니다. 2026-12-08 급여 A·G·H·I·J 검증은 docs/verification/payroll-controls-20261208.md에 기록합니다. 이전 근로시간·취업규칙 검증 기록도 보존하며 실행 범위를 구분합니다. <a href="./manuals/급여지급_사용설명서.pdf">최신 사용설명서</a> · <a href="./manuals/이슈직원_처리안내.pdf">이슈 처리 안내</a>')
s=s.replace('v2.0','v3.0').replace('수정 검증 1a8f0fa · GitHub 업로드 보류','수정 검증 브랜치 · workflow-integrity-review')
s=s.replace('HRIS / 설계 리뷰','HRIS / 기획·설계').replace('실제 서비스에서 출발한 기획과 설계','전체 구조 · 요구 · 화면 · 데이터')
# Inline handlers must not collide with HTMLElement.title, all generated data escaped.
(root/'public/hris-design.html').write_text(s)
(Path('/private/tmp')/'hris-design-check.js').write_text(s.split('<script>')[1].split('</script>')[0])
print('Built public/hris-design.html:',len(s),'characters')
