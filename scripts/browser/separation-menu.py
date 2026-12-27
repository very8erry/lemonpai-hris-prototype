"""Run in a disposable training profile only."""
from pathlib import Path

def check(context,url,*args):
    if args!=('isolated-demo',): raise ValueError('Use a temporary demo profile')
    context.route('**/*', lambda r:r.continue_() if r.request.method=='GET' and r.request.url.startswith((url,'blob:','data:')) else r.abort())
    page=context.new_page()
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.set_default_timeout(20000)
    page.goto(url)
    nav=page.get_by_role('navigation',name='주요 메뉴')
    nav.wait_for(timeout=480000)
    def click(name):
        page.get_by_role('button',name=name,exact=True).click()
    def enter():
        nav.get_by_text('급여',exact=True).click()
        click('퇴직정산')
        page.get_by_text('퇴직정산 산출식',exact=True).wait_for()
        assert not page.get_by_text('이직확인서 작성',exact=True).count()
        assert not page.locator('.nhisContainer').count()
        click('4대보험 신고')
        assert not page.get_by_role('button',name='이직확인서',exact=True).count()
        click('4대보험 민원서식 (12종)')
        page.get_by_label('신고 현황 기준 연월 연도').select_option('2025')
        page.get_by_label('신고 현황 기준 연월 월').select_option('03')
    enter()
    page.get_by_text('12. 이직확인서',exact=True).click()
    click('자동으로 불러오기')
    sheet=page.locator('.filingWorksheet')
    page.get_by_text('2025-03 퇴사자',exact=False).last.wait_for()
    page.wait_for_function("()=>document.querySelector('.filingWorksheet tbody input')?.value")
    names=sheet.locator('input[aria-label$="행 성명"]').all()
    expected=[n.input_value() for n in names]
    assert expected and all(expected)
    assert all(x.input_value().startswith('2025-03') for x in sheet.locator('input[aria-label$="행 퇴사일"]').all())
    click('저장')
    page.get_by_text('입력자료를 저장했습니다.',exact=True).wait_for()
    with page.expect_download() as d:
        page.get_by_text('이직확인서 원본 양식',exact=True).click()
    assert d.value.path().read_bytes()==Path('public/forms/separation-original.hwp').read_bytes()
    print('PASS retirement, automatic import, saved draft and HWP',len(expected),flush=True)
    page.reload()
    nav.wait_for(timeout=480000)
    enter()
    click('민원서식 목록 접기')
    page.get_by_label('민원서식 빠른 선택').select_option('SEPARATION')
    box=page.locator('details').filter(has_text='저장한 입력자료')
    box.locator('summary').click()
    box.locator('button').first.click()
    assert [n.input_value() for n in sheet.locator('input[aria-label$="행 성명"]').all()]==expected
    page.get_by_label('민원서식 빠른 선택').select_option('LOSS')
    assert not sheet.is_visible()
    page.get_by_label('민원서식 빠른 선택').select_option('SEPARATION')
    assert [n.input_value() for n in sheet.locator('input[aria-label$="행 성명"]').all()]==expected
    assert not errors,errors
    print('PASS collapsed selector, reload, restore and switching',flush=True)
