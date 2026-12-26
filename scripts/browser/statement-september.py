"""Check the demo September statement in an isolated Chrome context."""
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright

def verify(context, url, out):
    context.route("**/*", lambda r: r.continue_() if r.request.url.startswith((url, "data:", "blob:")) else r.abort())
    page = context.new_page()
    page.goto(url)
    nav = page.get_by_role("navigation", name="주요 메뉴")
    nav.wait_for(timeout=620000)
    nav.get_by_text("급여", exact=True).click()
    page.locator(".payrollRunViewport tr").filter(has_text="2026-09").first.click()
    page.get_by_text("E00020", exact=True).first.click()
    dialog = page.get_by_role("dialog").filter(has_text="급여 상세")
    with page.expect_popup() as popup:
        dialog.get_by_text("급여명세서 보기", exact=True).click()
    doc = popup.value
    main = doc.locator("main")
    text = main.inner_text()
    for value in ("E00020", "2026-09-25", "실근로", "160시간", "20시간", "209시간",
                  "항목별 계산 방법", "50,000원", "72,000원", "20% = 616,667원",
                  "3,822,000", "488,700", "3,333,300"):
        assert value in text, (value, text)
    assert not any(s in text for s in ["원천 확인", "미리보기", "필수 확인"])
    with page.expect_download() as download:
        dialog.get_by_text("명세서 다운로드", exact=True).click()
    html = download.value.path().read_text()
    assert main.evaluate("el=>el.outerHTML") == page.evaluate(
        "html=>new DOMParser().parseFromString(html,'text/html').querySelector('main').outerHTML", html)
    for width in (960, 390):
        doc.set_viewport_size({"width": width, "height": 900})
        assert doc.evaluate("document.documentElement.scrollWidth<=innerWidth")
    if out:
        doc.set_viewport_size({"width": 920, "height": 900})
        doc.screenshot(path=str(out / "statement.png"), full_page=True)
        (out / "statement.html").write_text(html)
    print("PASS E00020 paid statement, time, item methods, net, download equality and mobile")

if __name__ == "__main__":
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome", headless=True)
        verify(browser.new_context(), sys.argv[1], Path(sys.argv[2]) if len(sys.argv)>2 else None)
        browser.close()
