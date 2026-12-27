"""Read-only smoke test using Chrome's isolated test profile and sample data."""
import sys
from playwright.sync_api import sync_playwright

url = sys.argv[1]
with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome", headless=True)
    page = browser.new_page(viewport={"width": 1440, "height": 1020})
    page.route("**/*", lambda r: r.continue_() if r.request.method == "GET" and
               r.request.url.startswith((url, "blob:", "data:")) else r.abort())
    page.goto(url)
    nav = page.get_by_role("navigation", name="주요 메뉴")
    nav.wait_for(timeout=620000)
    nav.get_by_text("업무일정", exact=True).click()
    page.get_by_label("기간 연도", exact=True).select_option("2026")
    page.get_by_label("기간 월", exact=True).select_option("12")
    page.locator(".scheduleTopics").get_by_text("급여·신고").first.click()
    panel = page.locator('.ganttPanel[aria-label="2026-12 간트차트"]')
    note = panel.locator(".payrollScheduleNote")
    note.wait_for(timeout=90000)
    assert all(x in note.inner_text() for x in ["1일부터 말일까지", "12/21", "4일 · 11단계", "12/24", "추가 변동분"])
    bars = panel.locator("[data-payroll=true] .ganttBar")
    labels = bars.evaluate_all("els=>els.map(e=>e.getAttribute('aria-label'))")
    assert len(labels) == 11
    for label, day in zip(labels, [21, 21, 21, 21, 22, 22, 23, 23, 24, 24, 24]):
        assert label.count(f"2026-12-{day}") == 2, label
    assert "명세서 교부" in labels[9]
    for width in (1440, 390):
        page.set_viewport_size({"width": width, "height": 1020})
        assert note.evaluate("el => el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().width <= innerWidth")
    page.set_viewport_size({"width": 1440, "height": 1020})
    bars.nth(5).click()
    page.get_by_role("dialog", name="업무 상세").get_by_text("추가 근태 반영·재검증", exact=False).first.wait_for()
    print("PASS", url, note.inner_text(), "11 stages, desktop/mobile, stage detail")
    browser.close()
