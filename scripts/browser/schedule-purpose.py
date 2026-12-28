def check(context,url,*args):
    assert args==('isolated-demo',)
    context.route('**/*',lambda r:r.continue_() if r.request.method=='GET' and r.request.url.startswith((url,'blob:','data:')) else r.abort())
    p=context.new_page()
    p.set_viewport_size({'width':1580,'height':1200})
    p.set_default_timeout(15000)
    p.goto(url)
    nav=p.get_by_role('navigation',name='주요 메뉴')
    nav.wait_for(timeout=480000)
    nav.get_by_text('업무일정',exact=True).click()
    p.locator('.scheduleOverview').wait_for()
    year,month,day=[p.locator('.workSchedulePage select').nth(i) for i in range(3)]
    year.select_option('2026')
    month.select_option('12')
    panel=p.locator('.ganttPanel')
    def topic(name,term):
        p.locator('.scheduleTopics').get_by_text(name).first.click()
        panel.get_by_text(term,exact=False).first.wait_for()
        text=panel.inner_text()
        print(name, text.splitlines()[1],flush=True)
        return text
    pay=topic('급여·신고','근태 자동집계')
    assert panel.locator('.ganttRow:not(.ganttHeadRow)').count()==11
    assert panel.locator('.ganttRow[data-payroll]').count()==11
    assert '미확정' in pay and '연말정산' not in pay and '다음 해' not in pay and '본문·첨부' not in pay
    p.locator('.workSchedulePage').screenshot(path='../pay-plan.png')
    day.select_option('21')
    assert panel.locator('.ganttRow[data-payroll]').count()==4
    for name in ['채용','인사운영','급여·신고']:
        p.locator('.scheduleTopics').get_by_text(name).first.click()
        assert day.input_value()=='21'
    day.select_option('')
    assert '일괄제공' not in topic('신년 준비','다음 해 급여 설정')
    assert '12-01~12-10' in topic('연말정산','일괄제공 신청')
    p.locator('.workSchedulePage').screenshot(path='../tax-plan.png')
    year.select_option('2027')
    month.select_option('01')
    panel.get_by_text('일괄제공 등록 명단 변동분',exact=False).first.wait_for()
    text=panel.inner_text()
    assert all(x in text for x in ['01-12~01-14','01-15~01-19','01-20~01-31','2026년 귀속']) and '일괄제공 신청' not in text
    print('PASS scheduling, navigation, year boundary',flush=True)
