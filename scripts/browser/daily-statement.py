"""Isolated demo only. Usage python3 scripts/browser/daily-statement.py URL [directory]"""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys


def check(context,url,output=None):
    context.route('**/*',lambda r:r.continue_() if r.request.method=='GET' and r.request.url.startswith((url,'blob:','data:')) else r.abort())
    page=context.new_page()
    page.set_default_timeout(15000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(url)
    nav=page.get_by_role('navigation',name='주요 메뉴')
    nav.wait_for(timeout=620000)
    nav.get_by_text('업무일정',exact=True).click()
    page.get_by_label('기간 연도',exact=True).select_option('2026')
    page.get_by_label('기간 월',exact=True).select_option('12')
    panel=page.locator('.ganttPanel[aria-label="2026-12 간트차트"]')
    note=panel.locator('.payrollScheduleNote')
    note.wait_for(timeout=90000)
    print(note.inner_text(),flush=True)
    assert all(x in note.inner_text() for x in ['12/21','12/24','4일 · 11단계'])
    assert len(panel.locator('.ganttBar').all())==11
    def click(t):
        page.get_by_text(t,exact=True).first.click()
    nav.get_by_text('급여',exact=True).click()
    click('일용직 급여')
    page.get_by_label('조회 시작일').fill('2026-12-01')
    page.get_by_label('조회 종료일').fill('2026-12-31')
    click('조회')
    search=page.get_by_placeholder('성명, 번호, 직무, 국적코드 검색')
    def show(code):
        search.fill(code)
        page.locator('tr').filter(has_text=code).first.get_by_text('명세서 보기').click()
    show('D0027')
    dialog=page.get_by_role('dialog',name='일용직 급여명세서')
    frame=dialog.frame_locator('iframe')
    body=frame.locator('body')
    frame.get_by_text('윤하람').wait_for()
    print(body.inner_text(),flush=True)
    for value in ['2026-12-17','D0027','8시간','250,000','2,700','270','2,250','5,220','244,780']:
        assert value in body.inner_text(),value
    with page.expect_download() as dl:
        click('명세서 다운로드')
    data=dl.value.path().read_bytes()
    assert data.decode()==dialog.locator('iframe').get_attribute('srcdoc')
    if output:
        folder=Path(output)
        folder.mkdir(parents=True,exist_ok=True)
        (folder/'D0027.html').write_bytes(data)
        preview=context.new_page()
        preview.set_viewport_size({'width':820,'height':780})
        preview.set_content(data.decode())
        preview.locator('body').screenshot(path=str(folder/'D0027.png'))
    page.set_viewport_size({'width':390,'height':850})
    assert dialog.evaluate("el=>el.scrollWidth<=el.clientWidth+1")
    page.set_viewport_size({'width':1440,'height':990})
    dialog.get_by_text('닫기').click()
    click('근무·수당 목록')
    show('D0026')
    assert dialog.get_by_text('명세서 다운로드').is_disabled()
    dialog.get_by_label('지급일').fill('2026-12-24')
    frame.get_by_text('응우옌민').wait_for()
    frame.get_by_text('지급일 2026-12-24',exact=False).wait_for()
    assert 'D0027' not in body.inner_text() and '1,350' in body.inner_text()
    assert not errors,errors
    print('PASS Gantt 4 days, worker & workday statements, personal separation, deductions, pay date, mobile and raw download')


if __name__=='__main__':
    with sync_playwright() as p:
        browser=p.chromium.launch(channel='chrome',headless=True)
        check(browser.new_context(),*sys.argv[1:])
        browser.close()
