def check(context,url,*args):
    import json
    if args!=('isolated-demo',): raise ValueError('Only use a throwaway demo profile')
    context.route('**/*',lambda r:r.continue_() if r.request.method=='GET' and r.request.url.startswith((url,'blob:','data:')) else r.abort())
    p=context.new_page()
    p.set_viewport_size({'width':1500,'height':960})
    p.set_default_timeout(16000)
    p.goto(url)
    nav=p.get_by_role('navigation',name='주요 메뉴')
    nav.wait_for(timeout=480000)
    def go(t):
        nav.get_by_text(t,exact=True).first.click()
        p.wait_for_timeout(700)
    def tab(t):
        p.locator('main .moduleTabs').first.get_by_text(t,exact=True).click()
        p.wait_for_timeout(1100)
    def btn(t):
        return p.get_by_role('button',name=t,exact=True)
    assert not nav.get_by_text('근태',exact=True).count()
    go('급여')
    tab('근태')
    p.get_by_label('근태 이름 검색').wait_for()
    for action in ['근태 업로드','근태 일괄 수기 수정','근태 다운로드','근태 캘린더']:
        assert btn(action).is_visible(),action
    for name in ['연차','휴무','근태 조회']:
        sub=p.locator('main .moduleTabs').nth(1).get_by_text(name,exact=True)
        sub.click()
        assert 'active' in sub.get_attribute('class')
    tab('급여 입력')
    assert not btn('근태 업로드').count()
    print('PASS attendance',flush=True)
    tab('4대보험 신고')
    box=p.locator('.insPremiumWrap')
    box.wait_for()
    group=box.locator('td[data-issue]')
    group.first.wait_for()
    print('KPI',box.locator('.insRedKpiGrid').inner_text(),flush=True)
    assert '보수총액 차액·검토' not in box.inner_text()
    def values():
        return group.evaluate_all('rows=>rows.map(x=>x.dataset.issue)')
    original=values()
    print('counts',len(original),original.count('0'),original.count('1'),flush=True)
    assert len(original)==336 and len(set(original))==2
    toggle=box.locator('.issueOrder')
    for mark in ['O','X','O']:
        toggle.click()
        p.wait_for_timeout(300)
        assert toggle.inner_text()==mark
        assert values()==sorted(original,reverse=mark=='X')
    box.locator('th[data-issue-order] .columnSort').click()
    assert values()==sorted(original,reverse=True)
    viewport=box.locator('.dataTableViewport')
    viewport.evaluate('el=>{el.scrollLeft=el.scrollWidth;el.scrollTop=240}')
    p.wait_for_timeout(400)
    assert box.locator('th, .frozenColumn').evaluate_all('els=>els.every(el=>!getComputedStyle(el).backgroundColor.startsWith("rgba"))')
    viewport.screenshot(path='../issues.png')
    print('PASS O X full count, direction and opaque pinned cells',flush=True)
