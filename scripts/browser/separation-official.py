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
        page.get_by_label('신고 현황 기준 연월 연도').select_option('2026')
        page.get_by_label('신고 현황 기준 연월 월').select_option('09')
    nav.get_by_text('서류작성',exact=True).click()
    page.get_by_text('사직서',exact=True).first.click()
    click('새 사직서')
    page.get_by_label('직원 검색').fill('E00339')
    page.locator('.exitRows button').filter(has_text='E00339').click()
    page.get_by_label('작성일',exact=True).fill('2025-03-03')
    other='계약기간 만료로 근로계약 종료 (실습)'
    page.get_by_label('사직 사유').fill(other)
    click('검토하기')
    click('사직서 자동 작성')
    click('작성본을 직원관리에 첨부')
    page.locator('.resignRecord .departureReview').wait_for()
    assert page.get_by_label('사유코드 검토').input_value()=='32'
    click('검토 후 직원관리 승인')
    page.get_by_text('직원관리 승인 완료',exact=True).wait_for()
    print('PASS new resignation approval 32',flush=True)
    enter()
    page.get_by_text('12. 이직확인서',exact=True).click()
    click('자동으로 불러오기')
    sheet=page.locator('.filingWorksheet')
    page.get_by_text('2026-09 퇴사자',exact=False).last.wait_for()
    page.wait_for_function("()=>document.querySelector('.filingWorksheet tbody input')?.value")
    names=sheet.locator('input[aria-label$="행 성명"]').all()
    expected=[n.input_value() for n in names]
    assert expected and all(expected)
    assert all(x.input_value().startswith('2026-09') for x in sheet.locator('input[aria-label$="행 퇴사일"]').all())
    panel=page.locator('.separationReview')
    print(panel.inner_text()[:480],flush=True)
    assert '180일' in panel.inner_text() and '210,543.48원' in panel.inner_text()
    assert '(18,000,000 + 470,000 + 900,000 + 0) ÷ 92일' in panel.inner_text()
    reason='개인 사정으로 인한 자진 퇴사 (실습용 예시)'
    assert panel.get_by_label('구체적 이직사유',exact=True).input_value()==reason
    assert panel.get_by_label('이직코드',exact=True).input_value()==''
    assert panel.get_by_label('사유코드 검토').input_value()=='11'
    panel.get_by_label('사유코드 검토').select_option('32')
    assert panel.get_by_label('이직코드',exact=True).input_value()==''
    panel.get_by_label('사유코드 검토').select_option('11')
    click('검토 후 직원관리 승인')
    panel.get_by_text('직원관리 승인 완료').wait_for()
    assert panel.get_by_label('이직코드',exact=True).input_value()=='11'
    assert panel.locator('.separationPaper input').count()>40
    panel.locator('.separationPaper').screenshot(path='../direct.png')
    print('PASS resignation linked, review and approval, official inputs',flush=True)
    panel.get_by_label('전화번호',exact=True).fill('02-0000-1111')
    assert sheet.locator('input[aria-label="1행 회사전화번호"]').input_value()=='02-0000-1111'
    click('공식 양식 미리보기')
    pic=panel.locator('img:not(.separationPaper img)')
    pic.first.wait_for()
    assert pic.count()==2
    import base64
    for i in range(2):
        Path('../demo'+str(i)+'.png').write_bytes(base64.b64decode(pic.nth(i).get_attribute('src').split(',')[1]))
    with page.expect_download() as doc:
        click('PDF 저장')
    data=doc.value.path().read_bytes()
    assert data.startswith(b'%PDF') and b'/Count 2' in data
    Path('../demo.pdf').write_bytes(data)
    page.evaluate('''()=>{const open=window.open.bind(window);window.open=(...args)=>{const w=open(...args);w.print=()=>w.printChecked=true;return w}}''')
    with page.expect_popup() as popup:
        click('인쇄')
    popup.value.wait_for_function('()=>window.printChecked && document.images.length===2 && Array.from(document.images).every(i=>i.naturalWidth>0)')
    popup.value.close()
    print('PASS preview, PDF and print',len(data),flush=True)
    before=panel.locator('strong').last.inner_text()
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
    import re
    page.get_by_role('button',name=re.compile(r'^상실예정자 불러오기 \(')).first.click()
    page.get_by_role('button',name=re.compile(r'^선택 [0-9]+명 불러오기')).click()
    frame=page.frame_locator('iframe[title*="자격상실신고서"]')
    from playwright.sync_api import expect
    expect(frame.locator('input.put14').first).to_have_value(reason,timeout=15000)
    assert frame.locator('select.put15').first.input_value()=='11'
    print('PASS approved reason and code in official loss form',flush=True)
    page.get_by_label('민원서식 빠른 선택').select_option('SEPARATION')
    assert [n.input_value() for n in sheet.locator('input[aria-label$="행 성명"]').all()]==expected
    assert before==panel.locator('strong').last.inner_text()
    assert panel.get_by_label('이직코드').input_value()=='11'
    page.get_by_label('신고 현황 기준 연월 연도').select_option('2025')
    page.get_by_label('신고 현황 기준 연월 월').select_option('03')
    click('자동으로 불러오기')
    page.get_by_text('2025-03 퇴사자',exact=False).last.wait_for()
    panel.get_by_text('피보험단위기간　산정 보류',exact=False).first.wait_for()
    assert '피보험단위기간　산정 보류' in panel.inner_text(),panel.inner_text()[:250]
    panel.get_by_label('발급 대상').select_option(label='이준서 · E00339')
    assert panel.get_by_label('이직코드',exact=True).input_value()=='32'
    assert panel.get_by_label('구체적 이직사유').input_value()==other
    print('PASS missing daily records not counted as zero',flush=True)
    nav.get_by_text('직원 관리',exact=True).click()
    page.get_by_placeholder('이름 / 영문명 / 사번 검색').fill('E00356')
    page.get_by_text('E00356',exact=True).first.click()
    page.get_by_text('첨부문서',exact=True).first.click()
    page.locator('.resignRecord').get_by_text('직원관리 승인 완료').wait_for()
    print('PASS employee attachment and approval persisted',flush=True)
    assert not errors,errors
    print('PASS collapsed selector, reload, restore and switching',flush=True)
