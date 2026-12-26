"""Isolated Chrome only. Use a generated test PNG, never real personnel documents."""
import sys
from playwright.sync_api import sync_playwright

def verify(context, url):
    context.route("**/*", lambda r: r.continue_() if r.request.url.startswith((url,"data:","blob:")) else r.abort())
    page=context.new_page()
    page.goto(url)
    def retirement():
        nav=page.get_by_role("navigation",name="주요 메뉴")
        nav.wait_for(timeout=620000)
        nav.get_by_text("급여",exact=True).click()
        page.get_by_text("퇴직정산",exact=True).first.click()
        return page.locator(".ledgerTable tbody tr.confirmedRow").first
    row=retirement()
    headers=page.locator(".ledgerTable thead th").all_inner_texts()
    assert all(v in headers[i] for i,v in enumerate(["퇴직일","사직서","계산일"],4)),headers
    worker=row.locator("td").first.inner_text()
    other=page.locator(".ledgerTable tbody tr.confirmedRow").nth(1)
    png=page.locator(".ledgerTable thead th").first.screenshot()
    dialog=page.get_by_role("dialog",name="사직서",exact=True)
    row.get_by_text("첨부",exact=True).click()
    assert worker in dialog.inner_text()
    dialog.locator("input").set_input_files({"name":"sample.png","mimeType":"image/png","buffer":png})
    dialog.get_by_text("사직서 저장",exact=True).click()
    row.get_by_text("확인",exact=True).wait_for()
    other.get_by_text("첨부",exact=True).wait_for()
    page.reload()
    row=retirement()
    row.get_by_text("확인",exact=True).click()
    assert worker in dialog.inner_text()
    dialog.locator("img").wait_for()
    with page.expect_download() as file:
        dialog.get_by_text("원본 다운로드").click()
    assert file.value.path().read_bytes()==png
    page.set_viewport_size({"width":390,"height":810})
    assert dialog.evaluate("el=>el.scrollWidth<=el.clientWidth && el.getBoundingClientRect().width<=innerWidth")
    print("PASS retirement attachment, confirmed row, employee isolation, reload, image preview, download, mobile")

if __name__=="__main__":
    with sync_playwright() as p:
        browser=p.chromium.launch(channel="chrome",headless=True)
        verify(browser.new_context(),sys.argv[1])
        browser.close()
