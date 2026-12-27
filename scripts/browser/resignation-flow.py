"""Use only with a temporary demo profile. Pass site URL and optional output folder."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys


def check(context, url, output=None):
    context.route("**/*", lambda r: r.continue_() if r.request.url.startswith((url,'blob:','data:')) and r.request.method=='GET' else r.abort())
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(url)
    nav = page.get_by_role("navigation", name="주요 메뉴")
    nav.wait_for(timeout=620000)
    page.set_default_timeout(12000)
    def click(s):
        page.get_by_text(s, exact=True).first.click()
    def menu(s):
        nav.get_by_text(s, exact=True).click()
    def employee(code):
        menu('직원 관리')
        page.get_by_placeholder('이름 / 영문명 / 사번 검색').fill(code)
        click(code)
        click('첨부문서')
        return page.locator('.resignRecord')
    def download(label):
        with page.expect_download() as item:
            click(label)
        return item.value.path().read_bytes()
    def read(row):
        row.get_by_text('확인', exact=True).click()
        dialog=page.locator('.resignationDialog')
        assert dialog.locator('img').evaluate('async el=>{await el.decode(); return el.naturalWidth>0}')
        data=download('원본 다운로드')
        dialog.get_by_text('닫기',exact=True).click()
        return data

    files={}
    for code in ['E00341','E00343']:
        box=employee(code)
        box.get_by_text('확인',exact=True).wait_for()
        print(box.inner_text(),flush=True)
        files[code]=read(box)
        if output:
            Path(output).mkdir(parents=True,exist_ok=True)
            (Path(output)/(code+'.png')).write_bytes(files[code])
    assert files['E00341']!=files['E00343']
    # Attach a separate test image from the personnel record, independent of the writer.
    box=employee('E00345')
    box.get_by_text('첨부',exact=True).click()
    dialog=page.locator('.resignationDialog')
    files['E00345']=page.locator('.resignationDialog').screenshot()
    dialog.locator('input').set_input_files({'name':'manual.png','mimeType':'image/png','buffer':files['E00345']})
    dialog.get_by_text('사직서 저장',exact=True).click()
    box.get_by_text('확인',exact=True).wait_for()
    def ledgers():
        return page.evaluate("""async () => {
          const read = req => new Promise((ok,fail)=>{
            req.onsuccess=()=>ok(req.result)
            req.onerror=()=>fail(req.error)
          })
          const db=await read(indexedDB.open('hr-training-simulator'))
          const stores=['employments','attendanceMonthlySummaries','payrollResults','retirementSettlements']
          const tx=db.transaction(stores,'readonly')
          try {
            return await Promise.all(stores.map(async name=>{
              const rows=await read(tx.objectStore(name).getAll())
              if(!rows.length)throw Error(name)
              const bytes=new TextEncoder().encode(JSON.stringify(rows))
              return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)))
            }))
          } finally { db.close() }
        }""")
    before=ledgers()
    menu('업무일정')
    page.set_viewport_size({'width':1440,'height':900})
    group=page.locator('.workDateGroup')
    group.wait_for()
    gaps=page.locator('.workToolbar').evaluate('''el=>{
        const boxes=[...el.querySelectorAll('.workDateGroup select,input[aria-label="업무 검색"]')].map(x=>x.getBoundingClientRect())
        return boxes.slice(1).map((b,i)=>b.left-boxes[i].right)
    }''')
    print('date filter gaps',gaps,flush=True)
    assert len(gaps)==3 and 0<=gaps[1]<gaps[2] and abs(gaps[0]-gaps[1])<2,gaps
    page.set_viewport_size({'width':390,'height':890})
    assert group.evaluate("el=>new Set([...el.querySelectorAll('select')].map(x=>x.getBoundingClientRect().top)).size===1")
    page.set_viewport_size({'width':1440,'height':890})
    menu('서류작성')
    click('사직서')
    click('새 사직서')
    for width in (1440,1024,920,768,390,360):
        page.set_viewport_size({'width':width,'height':890})
        assert page.locator('.docStudio').evaluate('el=>el.scrollWidth<=el.clientWidth+1'),width
    page.set_viewport_size({'width':1440,'height':890})
    page.get_by_label('직원 검색').fill('E00001')
    page.locator('.exitRows button').filter(has_text='E00001').click()
    page.get_by_label('마지막 근무일',exact=True).fill('2026-12-31')
    assert page.get_by_label('사직일',exact=True).input_value()=='2027-01-01'
    assert page.get_by_label('주소',exact=True).input_value().strip()
    page.get_by_label('작성일',exact=True).fill('2026-12-01')
    click('검토하기')
    page.get_by_text('직원이 밝힌 사직 사유를 입력하세요.',exact=True).wait_for()
    page.get_by_label('사직 사유').fill('재직자 작성 테스트')
    click('검토하기')
    click('사직서 자동 작성')
    assert download('작성본 다운로드 (PNG)').startswith(b'\x89PNG')
    assert not page.locator('.resignRecord').count()
    page.once('dialog',lambda d:d.accept())
    click('사직서 목록')
    page.get_by_label('직원 검색').fill('E00339')
    page.locator('.exitRows button').filter(has_text='E00339').click()
    assert page.get_by_label('마지막 근무일',exact=True).input_value()=='2025-03-20'
    assert page.get_by_label('사직일',exact=True).input_value()=='2025-03-21'
    page.get_by_label('작성일',exact=True).fill('2025-03-03')
    page.get_by_label('사직 사유').fill('개인 사정 (문서 작성 테스트)')
    click('검토하기')
    click('사직서 자동 작성')
    files['E00339']=download('작성본 다운로드 (PNG)')
    for width in (390,1440):
        page.set_viewport_size({'width':width,'height':890})
        assert page.locator('.resignLayout').evaluate('el=>el.scrollWidth<=el.clientWidth+1')
    click('작성본을 직원관리에 첨부')
    page.locator('.resignRecord').get_by_text('확인',exact=True).wait_for()
    assert before==ledgers(), '원장 변경 발생'
    print('PASS employee, attendance, payroll and settlement stores unchanged',flush=True)
    page.reload()
    nav.wait_for(timeout=620000)
    assert read(employee('E00339'))==files['E00339']
    menu('급여')
    click('퇴직정산')
    for code,data in files.items():
        assert read(page.locator('.ledgerTable tbody tr').filter(has_text=code).first)==data
    assert not errors,errors
    print('PASS generated draft, attachment, reload, employee & settlement byte match, mobile/desktop',flush=True)


if __name__=='__main__':
    with sync_playwright() as p:
        browser=p.chromium.launch(channel='chrome', headless=True)
        check(browser.new_context(),*sys.argv[1:])
        browser.close()
