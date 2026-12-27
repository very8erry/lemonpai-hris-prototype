def check(context,url,*args):
    import json
    if args!=('isolated-demo',): raise ValueError('Only use a throwaway demo profile')
    context.route('**/*',lambda r:r.continue_() if r.request.method=='GET' and r.request.url.startswith((url,'blob:','data:')) else r.abort())
    p=context.new_page()
    p.set_viewport_size({'width':1500,'height':960})
    p.set_default_timeout(16000)
    p.goto(url)
    nav=p.get_by_role('navigation',name='주요 메뉴')
    nav.wait_for(timeout=90000)
    def go(t):
        nav.get_by_text(t,exact=True).first.click()
        p.wait_for_timeout(700)
    def tab(t):
        p.locator('main .moduleTabs').first.get_by_text(t,exact=True).click()
        p.wait_for_timeout(1100)
    def btn(t):
        return p.get_by_role('button',name=t,exact=True)
    go('근태')
    p.get_by_label('근태 이름 검색').wait_for()
    assert btn('근태 업로드').count()==1 and btn('근태 일괄 수기 수정').count()
    go('급여')
    tab('근태 조회')
    p.get_by_label('근태 이름 검색').wait_for()
    assert btn('근태 다운로드').count()
    def readonly():
        for name in ['근태 일괄 수기 수정','근태 업로드','근태 마감','근태 캘린더','수정','확정','개별 등록','사용','수정 파일 업로드']:
            assert not btn(name).count(),name
    readonly()
    p.locator('.attendanceTable tbody tr').first.click()
    p.locator('.modal').first.wait_for()
    readonly()
    p.reload()
    nav.wait_for(timeout=90000)
    for name in ['연차','휴무']:
        go('근태')
        go('급여')
        tab('근태 조회')
        p.locator('main .moduleTabs').nth(1).get_by_text(name,exact=True).click()
        p.wait_for_timeout(750)
        readonly()
    print('PASS attendance',flush=True)
    asyncCount="""async reset=>{
      const req=r=>new Promise(ok=>r.onsuccess=()=>ok(r.result))
      const db=await req(indexedDB.open("hr-training-simulator"))
      const store=db.transaction("welfareCases","readwrite").objectStore("welfareCases")
      if(reset) await req(store.clear())
      const n=await req(store.count())
      db.close()
      return n
    }"""
    p.wait_for_timeout(1300)
    assert p.evaluate(asyncCount,True)==0
    for _ in range(2):
        go('급여')
        go('복지')
        btn('실습 신청 추가').wait_for()
        assert p.evaluate(asyncCount,False)==0
    p.once('dialog',lambda d:d.accept())
    btn('실습 신청 추가').click()
    p.wait_for_timeout(1200)
    assert p.evaluate(asyncCount,False)==4
    btn('실습 신청 추가').click()
    p.get_by_text('추가할 실습 신청이 없습니다.',exact=True).wait_for()
    assert p.evaluate(asyncCount,False)==4
    print('PASS welfare',flush=True)
    p.evaluate("""async ()=>{
      const req=r=>new Promise(ok=>r.onsuccess=()=>ok(r.result))
      const db=await req(indexedDB.open("hr-training-simulator"))
      const s=db.transaction('dailyWorkRecords','readwrite').objectStore('dailyWorkRecords')
      const base=(await req(s.getAll()))[0]
      await req(s.add({...base,id:'priority-test',dailyWorkerId:'test-only',workDate:'2028-01-02',grossPay:250000,netPay:244780,incomeTax:2700,localIncomeTax:270,employmentInsurance:2250}))
      db.close()
    }""")
    go('급여')
    tab('급여요약')
    cells=p.get_by_text('2028-01',exact=True).first.locator('..').locator('td')
    cells.first.wait_for()
    values=cells.all_inner_texts()
    assert [values[i] for i in [4,11,13,14]]==['250,000','2,250','5,220','244,780'],values
    print('PASS daily month and insurance',flush=True)
    import subprocess,tempfile
    snapshot=json.loads(subprocess.check_output(['node','--import','tsx','--input-type=module','-e',
        "import {captureBrowserBackup} from './src/modules/core-hr/browserBackup.ts';console.log(JSON.stringify(captureBrowserBackup({getItem:()=>null})))"]))
    snapshot['enterpriseAts']['candidates'][0]['name']='test-ats'
    snapshot['tracker']['notices'][0]['reviewNote']='test-track'
    keys=['lemonpai_enterprise_ats_v1','lemonpai_site_tracker_v1']
    p.evaluate('([keys,values])=>keys.forEach((k,i)=>localStorage.setItem(k,JSON.stringify(values[i])))',[keys,[snapshot['enterpriseAts'],snapshot['tracker']]])
    btn('전체 백업 내보내기').click()
    p.locator('.modal select').select_option('json')
    with p.expect_download(timeout=90000) as d:
        p.locator('.modalActions').get_by_text('다운로드',exact=True).click()
    with tempfile.TemporaryDirectory() as folder:
        path=folder+'/test.json'
        d.value.save_as(path)
        p.evaluate('keys=>keys.forEach(k=>localStorage.removeItem(k))',keys)
        p.once('dialog',lambda d:d.accept())
        p.locator('.toolbar input[type=file]').first.set_input_files(path,timeout=90000)
        p.get_by_text('데이터 가져오기를 완료했습니다.',exact=False).first.wait_for(timeout=120000)
        assert p.evaluate('keys=>keys.map(k=>localStorage.getItem(k))',keys)[0].find('test-ats')>=0
        assert 'test-track' in p.evaluate('k=>localStorage.getItem(k)',keys[1])
        assert p.evaluate(asyncCount,False)==4
    print('PASS JSON restore',flush=True)
