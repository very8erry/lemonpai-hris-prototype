def check(context,url,*args):
    assert args==('isolated-demo',)
    from uuid import uuid4
    context.route('**/*',lambda r:r.continue_() if r.request.method=='GET' and r.request.url.startswith((url,'blob:','data:')) else r.abort())
    p=context.new_page()
    p.set_viewport_size({'width':1440,'height':980})
    p.set_default_timeout(18000)
    p.goto(url)
    def schedule():
        nav=p.get_by_role('navigation',name='주요 메뉴')
        nav.wait_for(timeout=480000)
        nav.get_by_text('업무일정',exact=True).click()
        p.locator('.scheduleOverview').wait_for()
    schedule()
    page=p.locator('.workSchedulePage')
    title='급여 변동 검토 '+uuid4().hex[:5]
    def click(text):
        p.get_by_text(text,exact=True).first.click()
    dialog=p.get_by_role('dialog',name='수기입력')
    def start():
        page.get_by_text('일정 등록 (수기입력)',exact=True).click()
        dialog.get_by_label('일정명').fill(title)
        click('자동 분장안 검토')
        dialog.locator('.assignmentProposal').wait_for()
    start()
    assert '급여' in dialog.locator('.assignmentProposal').inner_text()
    dialog.get_by_text('닫기',exact=True).click()
    page.get_by_text('목록',exact=True).first.click()
    assert not page.get_by_text(title,exact=True).count()
    start()
    click('입력 수정')
    assert dialog.get_by_label('일정명').input_value()==title
    click('자동 분장안 검토')
    dialog.screenshot(path='../work-assignment.png')
    sel=dialog.locator('select')
    first=sel.input_value()
    assert first
    second=sel.locator('option').nth(2).inner_text().split(' (')[0]
    dialog.get_by_placeholder('이름, 사번, 조직 또는 직무').fill(second)
    assert dialog.get_by_text('분장 승인 및 등록').is_disabled()
    sel.select_option(index=1)
    assert sel.input_value()!=first
    name=sel.locator('option:checked').inner_text().split(' · ')[0]
    p.set_viewport_size({'width':390,'height':850})
    assert dialog.evaluate('el=>el.scrollWidth<=el.clientWidth+1')
    p.set_viewport_size({'width':1440,'height':980})
    click('분장 승인 및 등록')
    page.get_by_text(title,exact=True).wait_for()
    p.reload()
    schedule()
    page.get_by_text('목록',exact=True).first.click()
    page.get_by_text(title,exact=True).click()
    detail=p.get_by_role('dialog',name='업무 상세')
    detail.get_by_text('등록 시 업무분장',exact=False).first.click()
    assert name in detail.inner_text() and 'HR_ADMIN 검토 승인' in detail.inner_text()
    print('PASS cancel, return, recommendation, change, mobile, approval and reload')
