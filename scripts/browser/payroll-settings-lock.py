"""Run after npm run build. Optionally pass the Pages URL for a read-only smoke test."""
import http.server
import os
import sys
import threading
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import sync_playwright, expect


class LocalSite(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory="dist", **kwargs)

    def log_message(self, *args):
        pass


def check(page, profile, live):
    def button(name):
        return page.get_by_role("button", name=name, exact=True).first

    def enter():
        nav = page.get_by_role("navigation", name="주요 메뉴")
        nav.wait_for(timeout=320000)
        nav.get_by_text("급여", exact=True).click()
        button("급여 설정").click()
        button("급여 산출기준").click()
        unlock.wait_for()

    def capture(name):
        if os.getenv("HRIS_CAPTURE_DIR"):
            page.screenshot(path=str(Path(os.environ["HRIS_CAPTURE_DIR"]) / (name + ".png")))

    def revision_count():
        # Only the isolated browser profile is opened, and the transaction is read-only.
        return page.evaluate("""() => new Promise((resolve, reject) => {
          const req = indexedDB.open('hr-training-simulator')
          req.onerror = () => reject(req.error)
          req.onsuccess = () => {
            const db = req.result
            const count = db.transaction('payrollSettingsHistory', 'readonly').objectStore('payrollSettingsHistory').count()
            count.onsuccess = () => resolve(count.result)
            count.onerror = () => reject(count.error)
            db.close()
          }
        })""")

    unlock = button("잠금 해제")
    lock = button("다시 잠그기")
    upload = page.get_by_label("급여설정 파일 업로드", exact=True)
    taxable = page.get_by_role("checkbox", name="기본급 과세", exact=True)
    approval = button("원문 검토·승인")
    edit = button("확인·수기 수정")
    save = button("수정 저장")
    restore = button("이전양식으로 초기화")
    tools = page.locator(".payrollSettingsTools")
    table = page.locator(".tableWrap").filter(has=taxable).first
    enter()
    before = revision_count()
    expect(taxable).to_be_checked()
    for control in (taxable, edit, save, restore, upload, approval):
        expect(control).to_be_disabled()
    assert table.locator('input[type=checkbox]:enabled').count() == 0
    taxable.evaluate("el => el.click()")
    expect(taxable).to_be_checked()
    expect(button("샘플 다운로드")).to_be_enabled()
    expect(button("급여설정 다운로드")).to_be_enabled()
    print("PASS default lock, native click blocked, read actions available", flush=True)

    for width in [1440, 390]:
        page.set_viewport_size({"width": width, "height": 920})
        if width < 900:
            page.wait_for_function("document.querySelector('.sidebar').getBoundingClientRect().right <= 0")
        tools.evaluate("el=>el.scrollIntoView({block:'start'})")
        taxable.evaluate("el=>el.scrollIntoView({block:'nearest', inline:'center'})")
        unlock.click(trial=True)
        rect = unlock.bounding_box()
        assert rect["x"] >= 0 and rect["x"] + rect["width"] <= width, rect
        assert tools.evaluate("el => el.scrollWidth <= el.clientWidth + 1")
        capture("lock-" + str(width))
    page.set_viewport_size({"width": 1440, "height": 920})
    page.wait_for_function("document.querySelector('.sidebar').getBoundingClientRect().left >= 0")
    print("PASS desktop and mobile toolbar", flush=True)

    table.locator("xpath=preceding-sibling::*[1]").get_by_role("button", name="필터").click()
    chooser = page.locator(".columnFilterModal")
    expect(chooser.get_by_text("과세", exact=True)).to_be_visible()
    chooser.get_by_role("button", name="닫기").click()
    with page.expect_download() as event:
        button("급여설정 다운로드").click()
        button("다운로드").click()
    path = Path(profile) / "export.xlsx"
    event.value.save_as(path)
    assert path.stat().st_size > 0
    unlock.click()
    for control in (taxable, edit, save, restore, upload, approval):
        expect(control).to_be_enabled()
    taxable.uncheck()
    expect(upload).to_be_disabled()
    expect(approval).to_be_disabled()
    page.once("dialog", lambda dialog: dialog.dismiss())
    lock.click()
    expect(taxable).not_to_be_checked()
    expect(taxable).to_be_enabled()
    page.once("dialog", lambda dialog: dialog.accept())
    lock.click()
    expect(taxable).to_be_checked()
    expect(taxable).to_be_disabled()
    print("PASS locked export, explicit unlock, discard cancelled and accepted", flush=True)
    tabs = page.locator(".moduleTabs").filter(has=page.get_by_role("button", name="4대보험", exact=True))
    for name in ("4대보험", "원천세", "퇴직정산", "급여"):
        unlock.click()
        tabs.get_by_role("button", name=name, exact=True).click()
        expect(unlock).to_be_visible()
        expect(upload).to_be_disabled()
        if name != "퇴직정산":
            expect(edit).to_be_disabled()
    unlock.click()
    button("근로시간 산출기준").click()
    button("급여 산출기준").click()
    expect(taxable).to_be_disabled()
    assert revision_count() == before
    print("PASS category change and panel re-entry relock, filter and no unintended writes", flush=True)
    if live:
        return

    unlock.click()
    taxable.uncheck()
    save.click()
    expect(unlock).to_be_visible(timeout=60000)
    expect(taxable).not_to_be_checked()
    expect(taxable).to_be_disabled()
    page.reload()
    enter()
    expect(taxable).not_to_be_checked()
    expect(taxable).to_be_disabled()
    assert revision_count() > before
    print("PASS saved change persists; reload locked", flush=True)
    unlock.click()
    upload.set_input_files({"name": "invalid.csv", "mimeType": "text/csv", "buffer": b"unknown\nbad"})
    expect(tools.locator('p[role=status]')).to_be_visible()
    expect(lock).to_be_enabled()
    expect(taxable).not_to_be_checked()
    upload.set_input_files(path)
    expect(tools.locator('p[role=status]')).to_have_text("파일을 반영했습니다.", timeout=60000)
    expect(taxable).to_be_checked()
    expect(taxable).to_be_disabled()
    print("PASS invalid import leaves data editable, successful import relocks", flush=True)
    unlock.click()
    edit.click()
    button("저장·적용").click()
    expect(unlock).to_be_visible(timeout=60000)
    expect(edit).to_be_disabled()
    print("PASS editor save immediately after upload uses refreshed revision", flush=True)
    unlock.click()
    approval.click()
    dialog = page.get_by_role("dialog", name="요율 원문 검토·승인")
    dialog.get_by_role("checkbox").check()
    dialog.get_by_role("button", name="승인·저장").click()
    expect(unlock).to_be_visible(timeout=60000)
    expect(approval).to_be_disabled()
    print("PASS approval after modal save", flush=True)
    unlock.click()
    restore.click()
    expect(unlock).to_be_visible(timeout=60000)
    expect(restore).to_be_disabled()
    print("PASS editor save, rate approval and restore relock", flush=True)


with http.server.ThreadingHTTPServer(("127.0.0.1", 0), LocalSite) as server, TemporaryDirectory() as profile, sync_playwright() as p:
    threading.Thread(target=server.serve_forever, daemon=True).start()
    live = len(sys.argv) > 1
    url = sys.argv[1] if live else f"http://127.0.0.1:{server.server_port}/"
    context = p.chromium.launch_persistent_context(profile, channel="chrome", headless=True, viewport={"width":1440,"height":920})
    failures = []

    def local_only(route):
        if route.request.url.startswith((url.split("?")[0], "blob:", "data:")) and route.request.method == "GET":
            route.continue_()
        else:
            failures.append("Unexpected network request")
            route.abort()

    context.route("**/*", local_only)
    h = context.pages[0]
    h.on("pageerror", lambda e: failures.append(str(e)))
    h.set_default_timeout(25000)
    try:
        h.goto(url)
        check(h, profile, live)
        assert not failures, failures
        print("PASS isolated Chrome, no third-party requests or page errors", flush=True)
    except Exception:
        if os.getenv("HRIS_CAPTURE_DIR"):
            h.screenshot(path=str(Path(os.environ["HRIS_CAPTURE_DIR"]) / "failure.png"))
        raise
    finally:
        context.close()
        server.shutdown()
