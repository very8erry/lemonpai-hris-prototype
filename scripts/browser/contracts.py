"""Run from the repository root after npm run build. Uses only a temporary Chrome profile."""
import http.server
import threading
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import sync_playwright


class LocalSite(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory="dist", **kwargs)

    def log_message(self, *args):
        pass


def check(page, browser):
    def button(name):
        page.get_by_role('button', name=name, exact=True).first.click()

    def menu(name):
        page.get_by_role('navigation', name='주요 메뉴').get_by_text(name, exact=True).click()

    def field(name):
        return page.get_by_label(name, exact=True).first

    def text(name):
        return page.get_by_text(name, exact=True).first

    menu('회사정보')
    button('취업규칙')
    text('제1판').wait_for()
    button('취업규칙 생성')
    button('교대근로')
    button('가족수당')
    sample = page.screenshot()
    button('검토결과 확인')
    assert '지급 대상·금액' in page.locator('.studioChecks').inner_text()
    field('생성형 AI 사용').uncheck()
    field('추가 항목명').fill('재택 비용')
    field('조항 내용').fill('테스트 회사 장비의 유지비를 지원한다.')
    button('선택 조항 추가')
    button('보완 문구 추가')
    button('신구대조표 확인')
    field('시행 예정일').fill('2027-01-01')
    field('변경 사유').fill('사업장 정보 검토')
    assert '근로자 특성에 따른 환경 개선' not in page.locator('.studioWarn').inner_text()
    assert '재택 비용' in page.locator('.studioDiff').inner_text()
    button('새 초안 저장')
    text('새 취업규칙 초안을 저장했습니다.').wait_for()
    print('PASS rules review, options, supplement and comparison', flush=True)

    menu('계약서 작성')
    button('새 근로계약서')
    field('근로 시작일').fill('2026-09-01')
    text('참고 계약서 불러오기').click()
    page.locator('.studioDrop+input').set_input_files({
        'name':'comparison.txt', 'mimeType':'text/plain', 'buffer':'근로계약 참고 문안'.encode()
    })
    page.get_by_text('comparison.txt · 본문', exact=False).first.wait_for()
    page.locator('input[type=file][multiple]').set_input_files({
        'name':'comparison.png', 'mimeType':'image/png', 'buffer':sample
    })
    page.locator('.studioRoster label').filter(has_text='E00001').first.click()
    button('계약 내용 확인')
    if not field('휴게 시작').input_value():
        field('휴게 시작').fill('12:00')
    page.locator('.studioSection summary').last.click()
    field('생성형 AI 사용').check()
    button('초안 저장')
    text('개인별 초안을 저장했습니다.').wait_for()
    button('검토결과 확인')
    page.locator('.studioPhotos img').wait_for()
    assert '참고 문서 대조' in page.locator('.docStudio').inner_text()
    page.locator('.studioTick input').first.check()
    button('계약서 미리보기')
    button('작성 완료')
    with page.expect_download() as box:
        button('계약서 다운로드')
    with browser.new_page() as view:
        view.set_content(Path(box.value.path()).read_text(encoding='utf-8'))
        assert '생성형 AI 사용' in view.locator('body').inner_text()
        assert '근로계약 참고 문안' not in view.locator('body').inner_text()
        assert view.locator('meta[charset=utf-8]').count() == 1
        assert view.locator('script').count() == 0
    page.emulate_media(media='print')
    assert page.locator('.contractPrint').is_visible() and not page.locator('.shell').is_visible()
    page.emulate_media(media='screen')
    button('서명 확인 기록')
    page.locator('.studioStack select').first.select_option(label='직접')
    button('교부 확인 기록')
    page.get_by_text('직접 교부', exact=False).first.wait_for()
    page.reload()
    menu('계약서 작성')
    button('열기')
    assert '직접 교부' in page.locator('.docStudio').inner_text()
    button('직원 정보 보기')
    text('첨부문서').click()
    button('근로계약서 작성·이력')
    assert 'E00001' in page.locator('.studioShelf').inner_text()
    button('열기')
    text('변경 계약 작성').click()
    field('새 적용일').fill('2026-12-01')
    button('변경 계약 시작')
    text('원천 다시 불러오기').wait_for()
    page.set_viewport_size({'width':390, 'height':840})
    assert page.locator('.docStudio').evaluate('x=>x.scrollWidth<=x.clientWidth+1')
    print('PASS contracts, download, print layout, delivery, reload, employee link and mobile')


with http.server.ThreadingHTTPServer(('127.0.0.1', 0), LocalSite) as server, TemporaryDirectory() as profile, sync_playwright() as p:
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = f'http://127.0.0.1:{server.server_port}/'
    context = p.chromium.launch_persistent_context(profile, channel='chrome', headless=True, viewport={'width':1440,'height':960})
    failures = []

    def local_only(route):
        if route.request.url.startswith((url, 'blob:', 'data:')):
            route.continue_()
        else:
            failures.append('외부 요청 발생')
            route.abort()

    context.route('**/*', local_only)
    h = context.pages[0]
    h.on('pageerror', lambda e: failures.append(str(e)))
    h.set_default_timeout(15000)
    try:
        h.goto(url)
        h.get_by_role('navigation', name='주요 메뉴').wait_for(timeout=320000)
        check(h, context)
        assert not failures, failures
        print('PASS isolated Chrome without external requests')
    finally:
        context.close()
        server.shutdown()
