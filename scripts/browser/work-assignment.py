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
        dialog.get_by_label('시작일').fill('2026-12-21')
        dialog.get_by_label('종료일').fill('2026-12-24')
        click('자동 분장안 검토')
        dialog.locator('.planRow').first.wait_for()
    start()
    assert dialog.locator('.planRow').count()==11
    dialog.get_by_text('닫기',exact=True).click()
    page.get_by_text('목록',exact=True).first.click()
    assert not page.get_by_text(title,exact=True).count()
    start()
    click('입력 수정')
    assert dialog.get_by_label('일정명').input_value()==title
    click('자동 분장안 검토')
    rows=dialog.locator('.planRow')
    rows.first.wait_for()
    assert rows.count()==11
    assert rows.first.get_by_label('시작일').input_value()=='2026-12-21'
    assert rows.last.get_by_label('종료일').input_value()=='2026-12-24'
    owners=set(rows.locator('select').evaluate_all('els=>els.map(e=>e.value)'))
    assert len(owners)>1 and '' not in owners
    print('owners',len(owners),flush=True)
    dialog.screenshot(path='../stage-plan.png')
    click('단계 추가')
    assert rows.count()==12
    rows.last.get_by_text('단계 제외').click()
    assert rows.count()==11
    sel=rows.first.locator('select')
    first=sel.input_value()
    assert first
    rows.first.locator('input').first.fill('출퇴근 원장 확인')
    rows.first.get_by_label('종료일').fill('2026-12-22')
    sel.select_option(index=0)
    click('전체 단계 일괄 승인 및 등록')
    dialog.get_by_role('alert').wait_for()
    sel.select_option(index=2 if sel.locator('option').nth(2).get_attribute('value')!=first else 3)
    name=sel.locator('option:checked').inner_text().split(' · ')[0]
    p.set_viewport_size({'width':390,'height':850})
    assert dialog.evaluate('el=>el.scrollWidth<=el.clientWidth+1')
    p.set_viewport_size({'width':1440,'height':980})
    click('전체 단계 일괄 승인 및 등록')
    page.get_by_text(title,exact=True).wait_for()
    p.reload()
    schedule()
    page.get_by_text('목록',exact=True).first.click()
    page.get_by_text(title,exact=True).click()
    detail=p.get_by_role('dialog',name='업무 상세')
    detail.get_by_text('등록 시 단계 배정',exact=False).first.click()
    assert name in detail.inner_text() and 'HR_ADMIN 일괄 승인' in detail.inner_text() and '출퇴근 원장 확인' in detail.inner_text()
    print('PASS cancel, return, recommendation, change, mobile, approval and reload')
