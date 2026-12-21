"""Run in an isolated local Chrome profile against the built site served on port 5729."""
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright
import time
from pathlib import Path
with TemporaryDirectory() as root, sync_playwright() as p:
    temp = Path(root)
    b = p.chromium.launch_persistent_context(str(temp / 'profile'), channel='chrome', headless=True, viewport={'width': 1440, 'height': 960}, device_scale_factor=0.8, accept_downloads=True)
    h = b.pages[0]
    errors = []
    bad = []
    h.set_default_timeout(20000)
    h.on('pageerror', lambda e: errors.append(str(e)))
    h.on('dialog', lambda d: d.accept())

    def onroute(r):
        if r.request.url.startswith(('http://127.0.0.1:5729/', 'blob:', 'data:')):
            r.continue_()
        else:
            bad.append(r.request.url.split('/')[2])
            r.abort()
    b.route('**/*', onroute)

    def load():
        h.goto('http://127.0.0.1:5729/')
        nav = h.locator('nav').get_by_text('인사평가', exact=True)
        nav.wait_for(timeout=320000)
        menu = h.get_by_role('navigation', name='주요 메뉴')
        items = menu.locator('.navGroup, .navLabel > span:first-child').all_text_contents()
        start = items.index('확장 모듈')
        assert items[start - 1:start + 3] == ['복지', '확장 모듈', '채용', '인사평가']
        for label in ('채용', '인사평가'):
            entry = menu.get_by_role('button', name=label + ' 구조화중', exact=True)
            assert entry.is_enabled() and entry.locator('.badge.muted').is_visible()
        menu.get_by_text('채용', exact=True).click()
        h.locator('.recruitingPage .atsTabs').wait_for()
        nav.click()
        h.locator('.ev-tabs').wait_for(timeout=25000)

    def click(t):
        h.get_by_role('button', name=t, exact=True).first.click()
        h.wait_for_timeout(240)

    def snap(k):
        h.wait_for_timeout(320)
        h.screenshot(path=temp / (k + '.png'))
        print(k, h.locator('.ev').first.evaluate('(e)=>[e.offsetWidth,e.scrollWidth,document.body.scrollWidth]'), flush=True)

    def field(t):
        return h.get_by_label(t, exact=True).first

    def sel(t, v):
        field(t).select_option(label=v)
        h.wait_for_timeout(320)

    def good():
        h.wait_for_timeout(550)
        assert not h.locator('.ev-notice.err').count(), h.locator('.ev-notice.err').first.inner_text()
    name = '인사평가 QA ' + str(int(time.time()))
    try:
        load()
        snap('full')
        sel('평가회차', '2026년 하반기 · 실습')
        assert '31 / 36' in h.locator('.ev-progress').inner_text()
        click('보상 시뮬레이션')
        for width in (1440, 1024, 390):
            h.set_viewport_size({'width': width, 'height': 960})
            bars = h.locator('.ev-content .tableColumnToolbar')
            assert bars.count() == 2
            for bar in bars.all():
                button = bar.get_by_role('button', name='필터', exact=True)
                button.evaluate("el => el.scrollIntoView({block: 'center'})")
                assert button.evaluate("""el => {
                    const b = el.getBoundingClientRect()
                    const t = el.parentElement.nextElementSibling.getBoundingClientRect()
                    return b.height >= 30 && t.top >= b.bottom + 6 && b.right <= t.right + 1 &&
                        [3, b.height / 2, b.height - 3].every(y =>
                            document.elementFromPoint(b.left + b.width / 2, b.top + y) === el)
                }"""), f'{width}px filter clipped by table'
                button.click()
                dialog = h.locator('.columnFilterModal')
                dialog.get_by_role('button', name='닫기', exact=True).click()
                dialog.wait_for(state='hidden')
        h.set_viewport_size({'width': 1440, 'height': 960})
        print('PASS both compensation filters, full hit area and dialog at 1440/1024/390px', flush=True)
        click('평가 작성')
        index = 1
        while index < 6:
            field('평가자별 양식').select_option(index=index)
            h.wait_for_timeout(300)
            if h.get_by_role('button', name='양식 다운로드', exact=True).is_enabled():
                break
            index += 1
        with h.expect_download() as d:
            click('양식 다운로드')
        d.value.save_as(temp / 'ratings.xlsx')
        assert Path(temp / 'ratings.xlsx').stat().st_size > 3000
        h.locator('.ev-content input[type=file]').set_input_files(temp / 'ratings.xlsx')
        good()
        click('평가 현황')
        print('uploaded', h.locator('.ev-progress').inner_text(), flush=True)
        assert '35 / 36' in h.locator('.ev-progress').inner_text()
        click('새 회차')
        field('회차명').fill(name)
        click('저장')
        good()
        assert field('평가회차').locator('option:checked').inner_text() == name
        click('+ 대상 추가')
        field('성명·사번').fill('E00001')
        field('E00001').check()
        click('1명 추가')
        good()
        click('평가 시작')
        good()
        click('목표·실적')
        h.locator('.ev-content button').filter(has_text='목표·실적').first.click()
        field('목표명').fill('처리 정확도')
        field('설정 근거').fill('운영계획')
        field('지표').fill('검수율')
        click('목표 저장')
        good()
        field('목표 전체 선택').check()
        click('선택 승인')
        good()
        click('평가 현황')
        click('목표 확정')
        good()
        click('목표·실적')
        h.locator('.ev-content button').filter(has_text='목표·실적').first.click()
        field('실적값').fill('90')
        field('실적 근거').fill('검수 기록')
        field('중간점검 의견').fill('계획대로 진행')
        click('실적 등록')
        good()
        click('평가 작성')
        for _ in range(2):
            click('작성')
            h.get_by_label('구분', exact=True).first.select_option(label='평가')
            for bar in h.locator('.ev-bars').all():
                bar.locator('button').nth(3).click()
            for m in h.get_by_label('평가 근거', exact=True).all():
                m.fill('산출물 3건 검토')
            click('평가 제출')
            good()
        click('평가 현황')
        click('제출 마감')
        good()
        click('점수 산출')
        good()
        click('검증 시작')
        good()
        click('검증·조정')
        snap('scored')
        assert '86' in h.locator('.ev-content tbody').first.inner_text()
        field('검토 전체 선택').check()
        field('선택 대상 검토 의견').fill('검수 완료')
        click('검토 완료')
        good()
        click('평가 현황')
        click('최종 확정')
        good()
        click('결과 공개')
        good()
        load()
        sel('평가회차', name)
        click('검증·조정')
        assert '86' in h.locator('.ev-content tbody').first.inner_text()
        with h.expect_download() as d:
            click('회차 결과 다운로드')
        d.value.save_as(temp / 'result.xlsx')
        print('PASS new cycle 90 x 60% + 80 x 40%, published, reload, workbook', flush=True)
        assert (temp / 'result.xlsx').stat().st_size > 3000
        sel('평가회차', '2026년 하반기 · 실습')
        click('평가 현황')
        h.set_viewport_size({'width': 390, 'height': 850})
        snap('mobile')
        assert h.locator('.ev').first.evaluate('(e)=>e.scrollWidth<=e.offsetWidth+1')
        h.set_viewport_size({'width': 1440, 'height': 925})
        sel('평가회차', '2026년 상반기 · 실습')
        for t in ['직무·역량', '평가제도', '목표·실적', '검증·조정', '승진 심사', '보상 시뮬레이션', '분석', '이력']:
            click(t)
            h.wait_for_timeout(350)
            assert h.locator('.ev-content').count() == 1
            print(t, 'OK', flush=True)
            if t == '보상 시뮬레이션':
                snap('rewards')
        sel('역할 실습', '위원회')
        assert h.locator('.ev-tabs').get_by_text('직무·역량').count() == 0
        sel('역할 실습', '평가자')
        field('평가자').select_option(index=1)
        snap('reviewer')
        sel('역할 실습', '직원')
        assert len(field('직원').locator('option').all()) > 1
        assert '하반기' not in field('평가회차').inner_text()
        field('직원').select_option(index=1)
        click('내 결과 및 이의신청')
        assert h.get_by_role('dialog').get_by_text('승진 심사').count() == 0
        snap('employee')
        click('닫기')
        sel('역할 실습', '인사담당자')
        def nav(t):
            h.locator('nav').get_by_text(t, exact=True).click()
            h.wait_for_timeout(800)
        nav('급여')
        h.wait_for_timeout(1600)
        if not h.get_by_text('2026-10', exact=True).count():
            click('+ 급여월 생성')
            h.locator('form .monthPicker select').nth(0).select_option(label='2026')
            h.locator('form .monthPicker select').nth(1).select_option(label='10월')
            click('생성')
            h.wait_for_timeout(2200)
            if h.locator('.formError').count():
                print(h.locator('.formError').first.inner_text(), flush=True)
                click('취소')
        nav('인사평가')
        sel('평가회차', '2026년 상반기 · 실습')
        click('보상 시뮬레이션')
        h.locator('.ev summary').filter(has_text='보상 기준').first.click()
        field('적용월').fill('2026-10')
        click('보상 기준 저장')
        good()
        click('개별 조정')
        field('인상률 (%)').fill('5')
        field('지급액 (원)').fill('112200')
        field('예외 사유').fill('실습용 성과급 검토')
        click('예외 저장')
        good()
        name = 'QA ' + str(int(time.time()))
        field('시나리오명').fill(name)
        field('E00001').check()
        click('선택 대상 모의 산출')
        good()
        sel('역할 실습', '위원회')
        click('보상 시뮬레이션')
        click(name)
        click('보상 승인')
        good()
        sel('역할 실습', '인사담당자')
        click('보상 시뮬레이션')
        click(name)
        click('보상 확정')
        good()
        click(name)
        click('급여 전달')
        good()
        assert '전달' in h.get_by_role('row').filter(has_text=name).first.inner_text()
        print('PASS UI compensation', flush=True)
        click('승진 심사')

        def person():
            h.locator('.ev-link').filter(has_text='E00001').first.click()
            h.wait_for_timeout(250)
        person()
        field('판단 근거').fill('실습 검토 근거')
        click('검토')
        good()
        sel('역할 실습', '위원회')
        click('승진 심사')
        person()
        field('판단 근거').fill('실습 위원회 승인 근거')
        click('승인')
        good()
        sel('역할 실습', '인사담당자')
        click('승진 심사')
        person()
        field('발령 효력일').fill('2027-03-01')
        click('인사발령 등록')
        good()
        assert '발령 예약' in h.get_by_role('row').filter(has_text='E00001').first.inner_text()
        print('PASS UI promotion', flush=True)
        nav('로그')
        assert '인사평가' in h.locator('body').inner_text()
        print('PASS UI audit, external requests', bad, flush=True)
        print('External:', bad, flush=True)
        print('PASS role visibility and mobile layout')
        assert not errors and (not bad)
    except Exception as e:
        print(str(e)[:430], flush=True)
        print(errors[:2], bad, flush=True)
        print(h.locator('body').inner_text()[-520:], flush=True)
        h.screenshot(path=temp / 'journey_fail.png')
        raise
    finally:
        b.close()
