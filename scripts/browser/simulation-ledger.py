from openpyxl import load_workbook


def check(context, url, *args):
    assert args == ('isolated-demo',)
    page = context.new_page()
    page.set_default_timeout(90000)
    if url.startswith('http://127.0.0.1:'):
        # Simulate historical records on read without changing the stored ledger.
        page.add_init_script("""{
          const get = Object.getOwnPropertyDescriptor(IDBRequest.prototype, 'result').get;
          Object.defineProperty(IDBRequest.prototype, 'result', {get() {
            const value = get.call(this);
            const legacy = row => {
              if (!row?.appliedItemAmounts || row.grossPay == null) return row;
              window.legacyReads = (window.legacyReads || 0) + 1;
              return {...row, appliedItemAmounts: undefined};
            };
            return Array.isArray(value) ? value.map(legacy) : legacy(value);
          }});
        }""")
    page.goto(url)
    nav = page.get_by_role('navigation', name='주요 메뉴')
    nav.wait_for(timeout=480000)
    nav.get_by_text('시뮬레이션', exact=True).click()
    page.get_by_role('button', name='Day 1 Excel 시작 · XLSX 받기').wait_for(timeout=480000)
    for button in ['Day 1 Excel 시작 · XLSX 받기', '자료 다시 받기']:
        with page.expect_download() as event:
            page.get_by_role('button', name=button, exact=True).click()
        book = load_workbook(event.value.path().open('rb'))
        assert book.sheetnames == ['공단비교', '급여대장', '신고이력', '인사·휴직', '근태·수당', '비과세 승인', '보수 변경', '감면·고지', '검토 기준', '감면·면제 참고']
        assert book['공단비교'].max_row > 12
        wages = list(book['급여대장'].values)[1:]
        reports = list(book['신고이력'].values)[1:]
        assert {r[:2] for r in wages} == {r[:2] for r in reports}
        keys = {r[:2] for r in wages}
        assert len(keys)==len(wages)
        for sheet in book.worksheets[2:-2]:
            assert {r[:2] for r in list(sheet.values)[1:]} == keys
        lines=list(book['감면·고지'].values)[1:]
        by_key={r[:2]:r for r in wages}
        assert all(r[-1]==by_key[r[:2]][-2] and r[-4]+r[-3]==r[-2] for r in lines)
        codes={r[4] for r in lines if r[4]}
        assert len(codes)==14
        assert {r[0] for r in list(book['감면·면제 참고'].values)[1:]}=={code for code in codes if code.startswith('RED-')}
        for code in codes:
            pair=[r for r in lines if r[4]==code]
            assert len(pair)==2 and sum(r[-1]!=r[-2] for r in pair)==1
        reductions = [r for r in lines if r[4]=='RED-LTC-30']
        assert len(reductions)==2 and sum(r[-1]!=r[-2] for r in reductions)==1
        print('PASS', button, len(wages), book['공단비교'].max_row-1, reductions)
    if url.startswith('http://127.0.0.1:'):
        assert page.evaluate('window.legacyReads > 0')
    first_file=event.value
    def button(label):
        page.get_by_role('button', name=label, exact=True).click()
    button('결과표 작성')
    sample=next(r for r in reductions if r[-1]!=r[-2])
    page.get_by_label('사번 검색').fill(sample[0])
    page.get_by_label('최초 발생월').select_option(str(int(sample[1][-2:])))
    button('대조표 제출 · 시간 종료')
    page.get_by_role('alert').filter(has_text='미입력').wait_for()
    page.get_by_role('combobox',name='원인',exact=True).select_option('감면 적용 누락')
    page.get_by_role('combobox',name='근거 자료').select_option('감면·고지')
    page.get_by_label('최초 월 차이(원)').fill(str(sample[-1]-sample[-2]))
    page.get_by_role('combobox',name='후속 조치').select_option('보험료 공제 정정 검토')
    page.get_by_label('전체 대상을 검토했고').check()
    button('대조표 제출 · 시간 종료')
    with page.expect_download() as submitted:
        button('제출 대조표 XLSX')
    answers=load_workbook(submitted.value.path().open('rb'))
    assert next(r for r in answers.active.values if r[0]==sample[0])[4]==sample[-1]-sample[-2]
    button('수행 기록 보기')
    with page.expect_download() as second:
        button('Day 2 LemonpAI 시작 · XLSX 받기')
    button('결과표 작성')
    page.get_by_label('검토 범위').select_option('변동·불일치')
    assert page.locator('.simQueue tbody tr').count()==37
    second_book=load_workbook(second.value.path().open('rb'))
    data=list(second_book['감면·고지'].values)[1:]
    for group,count in [('감면·면제·지원',22),('일반 공제·정산',6)]:
        page.get_by_label('검토 범위').select_option(group)
        assert page.locator('.simQueue tbody tr').count()==count
        for row in data:
            if row[3]!=group:continue
            page.locator('.simQueue').get_by_role('button',name=row[0],exact=True).click()
            details=page.locator('.simGuide[open]').filter(has_text=row[4]).first.inner_text()
            assert row[6] in details and f'{row[-1]:,}' in details and f'{row[-2]:,}' in details
    print('PASS Excel and HRIS 28 matched insurance notices across 14 types')
    for code,cause in [('BILL-REFUND','정산 환급 누락'),('RED-NP-PARENTAL','납부예외 중 공제')]:
        sample=next(r for r in data if r[4]==code and r[-1]!=r[-2])
        page.get_by_label('검토 범위').select_option(sample[3])
        page.locator('.simQueue').get_by_role('button',name=sample[0],exact=True).click()
        page.get_by_label('최초 발생월').select_option(str(int(sample[1][-2:])))
        page.get_by_role('combobox',name='원인',exact=True).select_option(cause)
        page.get_by_role('combobox',name='근거 자료').select_option('감면·고지')
        page.get_by_label('최초 월 차이(원)').fill(str(sample[-1]-sample[-2]))
        page.get_by_role('combobox',name='후속 조치').select_option('정산 환급 반영 검토' if code=='BILL-REFUND' else '보험료 공제 정정 검토')
    page.get_by_label('검토 범위').select_option('등록 건')
    assert page.locator('.simQueue tbody tr').count()==2
    page.locator('.simQueue tbody button').last.click()
    page.locator('.simGuide[open]').get_by_text('감면·고지',exact=True).first.wait_for()
    print('PASS partial answer guard, submitted workbook, Day 2 filtering and evidence')
    # Deliberately leave the remaining findings unreported to verify missed cases.
    for next_day in ['Day 3 LemonpAI', 'Day 4 Excel', None]:
        page.get_by_label('전체 대상을 검토했고').check()
        button('대조표 제출 · 시간 종료')
        button('수행 기록 보기')
        if next_day:
            with page.expect_download():
                button(next_day+' 시작 · XLSX 받기')
            button('결과표 작성')
    report=page.locator('.simReport')
    report.locator('th').filter(has_text='발견율').wait_for()
    assert report.locator('tbody tr').count()==4
    assert '5.0%' in report.inner_text()
    assert report.locator('tbody tr').nth(1).inner_text().count('10.0%')==2
    assert not page.get_by_text('저장 공간이 부족합니다.',exact=False).count()
    print('PASS four sessions, omissions and detection rate')
    return first_file
