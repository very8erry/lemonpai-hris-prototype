"""Run on the sample site with an isolated Chrome profile. No edits or payment actions."""
from pathlib import Path
from decimal import Decimal, ROUND_HALF_UP
from playwright.sync_api import sync_playwright
import re, sys

expected = {'E00032':[2,0,0], 'E00039':[0,1,0], 'E00034':[0,0,8], 'E00035':[2,1,8]}
labels = ['연장','야간','휴일']
def verify(ctx,url,out):
    ctx.route('**/*',lambda r:r.continue_() if r.request.method=='GET' and r.request.url.startswith((url,'data:','blob:')) else r.abort())
    page=ctx.new_page()
    page.goto(url)
    nav=page.get_by_role('navigation',name='주요 메뉴')
    nav.wait_for(timeout=620000)
    evidence=page.evaluate("""async ids=>{
      const req=r=>new Promise((ok,fail)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)})
      const db=await req(indexedDB.open('hr-training-simulator'))
      const all=n=>req(db.transaction(n).objectStore(n).getAll())
      const run=(await all('payrollRuns')).find(r=>r.period==='2026-12')
      const entries=(await all('payrollEntries')).filter(e=>e.runId===run.id&&ids.includes(e.employeeNumberSnapshot))
      const results=await all('payrollResults'),months=await all('attendanceMonthlySummaries'),days=await all('attendanceDailyRecords')
      db.close()
      const keys=['overtimeHours','nightHours','holidayHours']
      return entries.map(e=>{
       const mine=r=>r.employmentId===e.employmentId
       const r=results.find(r=>mine(r)&&r.runId===run.id), m=months.find(m=>mine(m)&&m.period===run.period)
       const daily=days.filter(d=>mine(d)&&d.workDate.startsWith(run.period))
       return {id:e.employeeNumberSnapshot,name:e.employeeNameSnapshot,status:run.status,errors:r.errors,
        revisions:[m.revision,e.attendanceRevision],missing:e.attendanceBasisSnapshot.missingDates,
        times:[keys.map(k=>daily.reduce((sum,d)=>sum+d[k],0)),keys.map(k=>m[k]),keys.map(k=>e.calculationInputs[k])],
        clocks:daily.filter(d=>keys.some(k=>d[k])).map(d=>[d.workDate,d.startTime,d.endTime,d.breakMinutes,d.workedHours]),
        pay:['P120','P121','P122'].map(code=>r.appliedItemAmounts[code]||0),
        totals:[r.grossPay,r.totalDeductions,r.netPay]}
      })
    }""",list(expected))
    assert len(evidence)==4,evidence
    nav.get_by_text('급여',exact=True).click()
    page.locator('.payrollRunViewport tr').filter(has_text='2026-12').first.click()
    for case in evidence:
        emp=case['id']
        hours=expected[emp]
        print(case,flush=True)
        assert case['times']==[hours]*3 and not case['errors'] and case['status']=='CALCULATED'
        assert case['revisions'][0]==case['revisions'][1]
        clocks=[['2026-12-08','09:00','20:00',60,10],['2026-12-09','14:00','23:00',60,8],['2026-12-13','09:00','18:00',60,8]]
        assert sorted(case['clocks'])==[clock for clock,n in zip(clocks,hours) if n]
        page.get_by_placeholder('이름 / 사번 검색',exact=True).first.fill(emp)
        page.get_by_text(emp,exact=True).first.click()
        dialog=page.get_by_role('dialog').filter(has_text='급여 상세')
        with page.expect_popup() as popup:
            dialog.get_by_text('급여명세서 보기',exact=True).click()
        doc=popup.value
        main=doc.locator('main')
        text=main.inner_text()
        assert emp in text and '급여 미확정' in text
        with page.expect_download() as dl:
            dialog.get_by_text('미리보기 다운로드',exact=True).click()
        file=out/f'2026-12-{emp}.html'
        dl.value.save_as(file)
        assert main.evaluate('el=>el.outerHTML')==page.evaluate("html=>new DOMParser().parseFromString(html,'text/html').querySelector('main').outerHTML",file.read_text())
        doc.set_viewport_size({'width':920,'height':960})
        doc.screenshot(path=str(file.with_suffix('.png')),full_page=True)
        for i,(label,n,amount) in enumerate(zip(labels,hours,case['pay'])):
            if not n:
                assert amount==0 and label+'근로수당' not in text
                continue
            rate=[1.5,0.5,1.5][i]
            assert f'{label}근로수당 ({n}시간)' in text
            formula=re.search(fr'{label}근로수당 · {n}시간\s+통상시급 ([0-9,.]+)원 × {n}시간 × {rate} = ([0-9,]+)원',text)
            assert formula,text[-500:]
            hourly=Decimal(formula.group(1).replace(',',''))
            assert (hourly*n*Decimal(str(rate))).quantize(Decimal(1),ROUND_HALF_UP)==amount==int(formula.group(2).replace(',',''))
        gross,ded,net=case['totals']
        assert gross-ded==net and all(f'{v:,}' in text for v in (gross,ded,net))
        doc.close()
        page.keyboard.press('Escape')
        dialog.wait_for(state='hidden')
    print('PASS clocks, daily, monthly, payroll, employee statement and downloaded copies for four cases')

if __name__=='__main__':
    with sync_playwright() as p:
        browser=p.chromium.launch(channel='chrome',headless=True)
        verify(browser.new_context(),sys.argv[1],Path(sys.argv[2]))
        browser.close()
