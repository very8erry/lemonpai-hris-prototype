"""Isolated demo only. Usage python3 scripts/browser/daily-statement.py URL [directory]"""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys


def check(context,url,output=None):
    context.route('**/*',lambda r:r.continue_() if r.request.method=='GET' and r.request.url.startswith((url,'blob:','data:')) else r.abort())
    page=context.new_page()
    page.set_default_timeout(15000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(url)
    nav=page.get_by_role('navigation',name='주요 메뉴')
    nav.wait_for(timeout=620000)
    # Reproduce the pre-week snapshot only inside the isolated training profile.
    page.evaluate("""async()=>{
      const req=r=>new Promise(ok=>r.onsuccess=()=>ok(r.result))
      const db=await req(indexedDB.open("hr-training-simulator"))
      const tx=db.transaction('calendarEvents','readwrite'),store=tx.objectStore('calendarEvents')
      const event=(await req(store.getAll())).find(x=>x.work?.templateId==='PAYROLL'&&x.work.period==='2026-12')
      const names='근태·수당·공제·인사변동 취합|내부 검증·전달본 확정|급여 담당자에게 자료 전달|내부 급여 계산·질의·회신|내부 크로스체크|수정 요청·회신·재검증|회사 최종 승인|이체파일 검증·자금 준비|급여 지급 확인|명세서 교부·오류 후속 처리|세무사에게 최종 지급자료 전달'.split('|')
      event.startDate='2026-12-09'; event.endDate='2026-12-29'
      const w=event.work
      delete w.payrollReview
      w.revision=3; w.status='진행중'; w.history=[{at:'2026-12-18',reason:'2026-12-18 기준 더미 업무 정상 처리·완료'}]
      w.stages.forEach((s,i)=>{
        s.title=names[i]
        s.startDate='2026-12-'+['09',14,16,16,18,18,22,22,24,24,28][i]
        s.endDate='2026-12-'+[11,15,16,18,18,21,22,23,24,28,29][i]
        s.status=i<5?'완료':i===5?'진행중':'예정'
        s.completedAt=i<5?s.endDate:''
        s.note=i<5?'2026-12-18 기준 정상 처리 완료':''
        s.actualHours=i<5?Math.max(.5,s.estimateMin):0
        s.checks.forEach(c=>c.done=i<5)
      })
      await req(store.put(event));db.close()
    }""")
    if output:
        # Exercise the fallback when a restored schedule has no automatic sample notes.
        page.evaluate("""async()=>{
          const req=r=>new Promise(ok=>r.onsuccess=()=>ok(r.result))
          const db=await req(indexedDB.open("hr-training-simulator"))
          const store=db.transaction("calendarEvents","readwrite").objectStore("calendarEvents")
          const e=(await req(store.getAll())).find(x=>x.work?.templateId==="PAYROLL"&&x.work.period==="2026-12")
          e.work.stages.forEach(s=>s.note="")
          await req(store.put(e));db.close()
        }""")
    nav.get_by_text('업무일정',exact=True).click()
    page.get_by_label('기간 연도',exact=True).select_option('2026')
    page.get_by_label('기간 월',exact=True).select_option('12')
    def switch(label):
        page.locator('.scheduleViews').get_by_text(label,exact=True).click()
    def only(selector):
        body=page.locator('.scheduleBody')
        body.locator(selector).first.wait_for()
        assert body.locator('.scheduleOverview,.ganttPanel,.summaryCalendar,table').count()==1
    only('.scheduleOverview')
    page.locator('.scheduleOverview .soTask').filter(has_text='2026-12 급여 운영').first.wait_for(timeout=90000)
    assert not page.get_by_label('업무 분야',exact=True).count()
    if output:
        page.set_viewport_size({'width':1440,'height':1020})
        Path(output).mkdir(parents=True,exist_ok=True)
        page.locator('.workSchedulePage').screenshot(path=str(Path(output)/'default.png'))
    topics=page.locator('.scheduleTopics')
    active=page.locator('.scheduleViews [aria-pressed=true]')
    assert page.locator('.scheduleViews button').all_text_contents()==['업무 단계','달력','목록']
    topics.get_by_text('급여·신고').first.click()
    assert active.inner_text()=='업무 단계'
    panel=page.locator('.ganttPanel[aria-label="2026-12 간트차트"]')
    note=panel.locator('.payrollScheduleNote')
    note.wait_for(timeout=90000)
    assert page.get_by_text('5일 일정 적용',exact=True).count()==0
    only('.ganttPanel')
    print(note.inner_text(),flush=True)
    assert all(x in note.inner_text() for x in ['12/21','12/24','4일 · 11단계'])
    paybars=panel.locator('[data-payroll=true] .ganttBar')
    assert paybars.count()==11 and panel.locator('.ganttBar').count()>11
    if output:
        Path(output).mkdir(parents=True,exist_ok=True)
        page.set_viewport_size({'width':1750,'height':1300})
        panel.screenshot(path=str(Path(output)/'schedule.png'))
    saved=page.evaluate("""async()=>{
      const req=r=>new Promise(ok=>r.onsuccess=()=>ok(r.result))
      const db=await req(indexedDB.open("hr-training-simulator"))
      const rows=await req(db.transaction("calendarEvents").objectStore("calendarEvents").getAll())
      db.close()
      return rows.filter(x=>x.work?.templateId==="PAYROLL"&&x.work.period==="2026-12").map(x=>[x.startDate,x.endDate,x.work.revision])
    }""")
    assert saved==[['2026-12-21','2026-12-24',4]],saved
    day=page.get_by_label('조회 일자',exact=True)
    day.select_option('24')
    assert paybars.count()==3 and active.inner_text()=='업무 단계'
    assert all('2026-12-24' in label for label in paybars.evaluate_all('els=>els.map(e=>e.ariaLabel)'))
    if output:
        page.locator('.workSchedulePage').screenshot(path=str(Path(output)/'day.png'))
    panel.get_by_role('button',name='2026-12-21 일정 보기').click()
    assert day.input_value()=='21' and paybars.count()==4
    for topic in ['채용','인사운영','급여·신고']:
        topics.get_by_text(topic).first.click()
        assert active.inner_text()=='업무 단계' and day.input_value()=='21'
    day.select_option('')
    assert paybars.count()==11
    page.set_viewport_size({'width':390,'height':844})
    assert panel.locator('.ganttGridWrap').evaluate('e=>e.scrollWidth>e.clientWidth && e.clientWidth<=390')
    page.set_viewport_size({'width':1440,'height':1000})
    topics.get_by_text('채용').first.click()
    only('.ganttPanel')
    if output:
        page.locator('.workSchedulePage').screenshot(path=str(Path(output)/'hiring.png'))
    switch('목록')
    only('table')
    assert page.locator('.scheduleBody tbody .scheduleLink').count()>0
    assert page.locator('.scheduleBody tbody input[type=checkbox]').count()>0
    page.locator('.scheduleBody tbody .scheduleLink').first.click()
    dialog=page.get_by_role('dialog',name='업무 상세')
    dialog.wait_for()
    dialog.get_by_role('button',name='닫기',exact=True).first.click()
    dialog.wait_for(state='hidden')

    topics.get_by_text('전체').first.click()
    assert active.inner_text()=='목록'
    switch('달력')
    only('.summaryCalendar')
    page.get_by_role('button',name='2026-12-24',exact=True).click()
    only('.summaryCalendar')
    assert active.inner_text()=='달력'
    assert page.locator('.scheduleAgenda').get_by_text('2026-12 급여 운영',exact=True).count()==1
    switch('목록')
    only('table')
    assert page.get_by_label('조회 일자',exact=True).input_value()=='24'
    assert page.locator('.scheduleBody table').get_by_text('2026-12 급여 운영',exact=True).count()==1
    page.get_by_text('12월 전체 보기',exact=True).click()
    page.get_by_label('업무 검색').fill('급여 운영')
    for layout in ['list','calendar']:
        with page.expect_download() as d:
            page.get_by_label('월별업무표 다운로드').select_option(layout)
        assert d.value.path().stat().st_size>1000
    switch('업무 단계')
    only('.scheduleOverview')
    assert active.inner_text()=='업무 단계'
    print('PASS single schedule view, topics, day list and both Excel downloads',flush=True)
    def click(t):
        page.get_by_text(t,exact=True).first.click()
    nav.get_by_text('급여',exact=True).click()
    click('일용직 급여')
    page.get_by_label('조회 시작일').fill('2026-12-01')
    page.get_by_label('조회 종료일').fill('2026-12-31')
    click('조회')
    search=page.get_by_placeholder('성명, 번호, 직무, 국적코드 검색')
    def show(code):
        search.fill(code)
        if code=='D0026':
            page.locator('tr').filter(has_text=code).first.get_by_text('해당 지급일 보기').click()
            return
        click('명세서 보기')
        lookup=page.get_by_role('dialog',name='일용직 급여명세서')
        lookup.get_by_placeholder('성명 또는 일용직 번호').fill(code)
        lookup.get_by_role('button',name='조회',exact=True).click()
    show('D0027')
    dialog=page.get_by_role('dialog',name='일용직 급여명세서')
    frame=dialog.frame_locator('iframe')
    body=frame.locator('body')
    frame.get_by_text('윤하람').wait_for()
    print(body.inner_text(),flush=True)
    for value in ['2026-12-17','D0027','8시간','250,000','2,700','270','2,250','5,220','244,780']:
        assert value in body.inner_text(),value
    with page.expect_download() as dl:
        click('명세서 다운로드')
    data=dl.value.path().read_bytes()
    assert data.decode()==dialog.locator('iframe').get_attribute('srcdoc')
    if output:
        folder=Path(output)
        folder.mkdir(parents=True,exist_ok=True)
        (folder/'D0027.html').write_bytes(data)
        preview=context.new_page()
        preview.set_viewport_size({'width':820,'height':780})
        preview.set_content(data.decode())
        preview.locator('body').screenshot(path=str(folder/'D0027.png'))
    page.set_viewport_size({'width':390,'height':850})
    assert dialog.evaluate("el=>el.scrollWidth<=el.clientWidth+1")
    page.set_viewport_size({'width':1440,'height':990})
    dialog.get_by_text('닫기').click()
    show('D0028')
    frame.get_by_text('김다온').wait_for()
    assert not dialog.locator('input[type=date]').count()
    for v in ['2026-12-07','2026-12-10','2026-12-15','2026-12-24','510,000','1,620','160','4,590','6,370','503,630']:
        assert v in body.inner_text(),v
    with page.expect_download() as dl:
        click('명세서 다운로드')
    data=dl.value.path().read_bytes()
    assert data.decode()==dialog.locator('iframe').get_attribute('srcdoc')
    if output:
        (folder/'D0028.html').write_bytes(data)
        preview.set_content(data.decode())
        preview.locator('body').screenshot(path=str(folder/'D0028.png'))
    dialog.get_by_text('닫기').click()
    search.fill('D0026')
    page.locator('tr').filter(has_text='D0026').first.get_by_text('지급일 등록').click()
    payment=page.get_by_role('dialog',name='지급일 등록')
    payment.get_by_label('지급일',exact=True).first.fill('2026-12-24')
    payment.get_by_text('지급일 저장').click()
    payment.wait_for(state='hidden')
    page.reload()
    nav.wait_for(timeout=620000)
    nav.get_by_text('일용직',exact=True).click()
    page.get_by_label('조회 시작일').fill('2026-12-16')
    page.get_by_label('조회 종료일').fill('2026-12-16')
    click('조회')
    click('근무·수당 목록')
    show('D0026')
    frame.get_by_text('응우옌민').wait_for()
    print(body.inner_text()[:210],flush=True)
    for v in ['2026-12-24','4일 근무','800,000','5,400','540','7,200','786,860']:
        assert v in body.inner_text(),v
    assert 'D0027' not in body.inner_text()
    assert not errors,errors
    print('PASS Gantt 4 days, worker & workday statements, personal separation, deductions, pay date, mobile and raw download')


if __name__=='__main__':
    with sync_playwright() as p:
        browser=p.chromium.launch(channel='chrome',headless=True)
        check(browser.new_context(),*sys.argv[1:])
        browser.close()
