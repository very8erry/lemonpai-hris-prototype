from openpyxl import load_workbook


def check(context, url, *args):
    assert args == ('isolated-demo',)
    page = context.new_page()
    page.set_default_timeout(30000)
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
    for button in ['Day 1 Excel 시작 · XLSX 받기', '자료 다시 받기']:
        with page.expect_download() as event:
            page.get_by_role('button', name=button, exact=True).click()
        book = load_workbook(event.value.path().open('rb'))
        assert book.sheetnames == ['공단비교', '급여대장', '신고이력']
        assert [s.max_row for s in book] == [3, 19, 19]
        wages = list(book['급여대장'].values)[1:]
        reports = list(book['신고이력'].values)[1:]
        assert {r[:2] for r in wages} == {r[:2] for r in reports}
        assert {r[0] for r in wages} == {'E00181', 'E00006'}
        assert all(r[2] - r[3] == sum(r[5:]) for r in wages)
        print('PASS', button, book.sheetnames, len(wages))
    if url.startswith('http://127.0.0.1:'):
        assert page.evaluate('window.legacyReads > 0')
    return event.value
