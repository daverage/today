"""Optional integration test. Requires Playwright for Python with Chromium.
Uses a local copy, simulated calendar responses and intercepted check-ins.
Runs everything, or one independent part: busy, checkins, layouts, view, weather, clock, accounts, multi or reliability.
"""
import datetime
import functools
import http.server
import os
from pathlib import Path
import shutil
import sys
import tempfile
import threading
from playwright.sync_api import sync_playwright

class Server(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

with tempfile.TemporaryDirectory() as folder, sync_playwright() as p:
    root = Path(folder)
    src = Path(__file__).resolve().parents[1] / 'today.marczewski.me.uk'
    for f in src.iterdir():
        if f.suffix in ('.html', '.js', '.css', '.png', '.webmanifest'):
            shutil.copy(f, root)
    server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Server, directory=folder))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = 'http://127.0.0.1:%s/' % server.server_port
    browser = p.chromium.launch(executable_path=os.getenv('CHROME'), args=['--disable-gpu'])
    errors = []
    part = sys.argv[1] if len(sys.argv) > 1 else 'all'
    assert part in ('all', 'busy', 'checkins', 'layouts', 'view', 'weather', 'clock', 'accounts', 'multi', 'reliability'), part
    if part in ('all','busy'):
        page=browser.new_page(service_workers='block',timezone_id='UTC')
        page.set_default_timeout(4000)
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.route('**/api.php*',lambda r:r.fulfill(status=503,json={'error':'Unavailable'}))
        page.clock.install(time=datetime.datetime(2026,12,29,13,50,tzinfo=datetime.timezone.utc))
        page.goto(url)
        page.evaluate("""()=>{
          const d=Date.UTC(2026,11,29),h=36e5,names=['Calendar 1','Family calendar']
          const rows=[[0,24,true,'Alex on leave','',1],[0,24,true,'School holiday','',1],
            [11.5,12,false,'Dentist','',1],[14.75,15.25,false,'Hospital visit','Sam is picking you up at 2:15',0],
            [14.75,15.5,false,'Check-up at hospital','Lee will pick you up at 2:20pm',1],
            [15.5,16,false,'Hair appointment','',1]].map(([a,b,...rest])=>[d+a*h,d+b*h,...rest])
          storeConfig({id:'demo',format:1,theme:4,size:1,past:2,names,labels:names,snapshot:{read:Date.now(),from:d-h,until:d+240*h,rows}})
        }""")
        for hidden in [0,1,0]:
            page.evaluate('settings()')
            page.select_option('#identity',index=hidden)
            page.click('#save')
            if hidden:page.reload()
            for w,l in [(360,730),(760,325),(1024,768),(768,1024)]:
                page.set_viewport_size(dict(width=w,height=l))
                page.wait_for_timeout(250)
                if os.getenv('SHOTS'):page.screenshot(path='%s/busy%d-%d.png'%(os.environ['SHOTS'],w,hidden))
                assert page.locator('main .source').count()==(0 if hidden else 6)
                assert page.locator('main .pair').count()==(0 if w==360 else 1)
                assert page.evaluate("""()=>{
                  const rows=[...main.querySelectorAll('article')],limit=main.getBoundingClientRect().bottom
                  return priorityVisible()&&rows[0].matches('.next')&&rows[1].matches('.next')&&
                    rows[2].matches('.later')&&rows[2].querySelector('.when').textContent==='15:30'&&
                    rows[2].getBoundingClientRect().bottom<=limit+1&&rows[3].matches('.group')&&
                    rows[3].dataset.count==='2'&&main.scrollWidth<=main.clientWidth+1&&
                    rows.slice(0,2).every(r=>{
                      const note=r.querySelector('p')
                      return note.clientHeight>0&&note.scrollHeight<=note.clientHeight+1
                    })
                }"""),(w,l,hidden)
        page.evaluate("""()=>{
          const d=Date.UTC(2026,11,29),h=36e5
          storeConfig({...config,past:0,snapshot:{...config.snapshot,
            rows:config.snapshot.rows.concat(Array.from({length:9},(_,i)=>[d+(17+i/2)*h,d+(17.5+i/2)*h,false,'Later '+i,'',1]))}})
        }""")
        assert page.locator('article.past').is_hidden()
        assert page.evaluate("main.querySelector('.later').compareDocumentPosition(main.querySelector('[data-id=all]'))&4")
        assert page.evaluate("main.querySelector('[data-id=all]').compareDocumentPosition(main.querySelectorAll('.later')[1])&4")
        assert not errors,errors
        print('PASS calendar names, paired notes, nearby starts and all-day reminders')
        page.close()
    if part in ('all','accounts'):
        ctx=browser.new_context(viewport={'width':375,'height':750},service_workers='block')
        page=ctx.new_page()
        page.set_default_timeout(5000)
        page.on('pageerror', lambda e: errors.append(str(e)))
        chosen=[]
        def simulate(r):
            action=r.request.url.split('action=')[1]
            n=len(chosen)
            base={'read':1700000000000,'from':1,'until':4000000000000,'rows':[]}
            if action=='list':
                who='home' if not n or n==2 else 'office'
                return r.fulfill(json=dict(id='s'+str(n),items=[dict(id=who+'@example.org',name=who.title(),primary=True),
                    dict(id=who+'2',name='Shared diary')],matches=[dict(slot=0,id='home@example.org')] if n==2 else []))
            if action=='choose':
                body=r.request.post_data_json
                chosen.append(body)
                return r.fulfill(json=dict(base,names=['Home'] if not n else [None,'Office','Shared diary'],sameOwner=n>0,priorSlots=[0,None,None] if n else [None]))
            if action=='start':
                return r.fulfill(json={'url':url+'?round='+str(n)+'#choose'})
            return r.fulfill(json=base)
        page.route('**/api.php*',simulate)
        page.goto(url+'#choose')
        page.locator('#calendars input').first.check()
        page.click('#addAnother')
        page.wait_for_selector('#priorCalendars input')
        assert page.locator('#priorCalendars input').first.is_checked()
        assert page.is_disabled('#selectCalendar')
        page.locator('#calendars input').first.check()
        page.locator('#calendars input').last.check()
        assert page.inner_text('#chosenCount')=='3 of 5 selected'
        assert page.evaluate("el('landing').scrollWidth<=innerWidth")
        page.click('#selectCalendar')
        page.wait_for_selector('#clock')
        assert chosen[-1]['order']==[0,None,None] and chosen[-1]['previous']=='s0'
        assert page.evaluate('config.names')==['Home','Office','Shared diary']
        page.evaluate('settings()')
        assert 'office@example.org' in page.inner_text('#selectedList')
        page.click('#manage')
        page.wait_for_selector('#calendars input')
        assert page.locator('#calendars input').first.is_checked()
        assert page.locator('#priorCalendars input:checked').count()==2
        page.click('#backToPlans')
        assert page.evaluate("config.id==='s1'&&!choosing")
        assert not errors,errors
        ctx.close()
        print('PASS adding an account, combined selection, editing and cancelling')
    if part in ('all','multi'):
        ctx = browser.new_context(viewport={'width':1024,'height':768},service_workers='block',timezone_id='UTC')
        page = ctx.new_page()
        page.set_default_timeout(5000)
        page.on('pageerror', lambda e: errors.append(str(e)))
        now = datetime.datetime(2026,6,10,10,30,tzinfo=datetime.timezone.utc)
        page.clock.install(time=now)
        ms = int(now.timestamp()*1000)
        names = ['Family','Care','Work','Friends','Travel','Other']
        order = [2,1,0,3,4]
        data = dict(read=ms, **{'from':ms-86400000}, until=ms+10*86400000,
                    rows=[[ms+offset*60000,ms+(offset+60)*60000,False,title,'Bring your coat' if not i else '',i]
                          for i,(offset,title) in enumerate(zip([-30,-30,60,60,180],['Call Jo','Visit','Lunch','Walk','Train']))])
        selected = []
        def respond(r):
            if 'action=activate' in r.request.url:return r.fulfill(json={'ok':True})
            if 'action=list' in r.request.url:
                return r.fulfill(json=dict(id='many',items=[dict(id=str(i),name=n) for i,n in enumerate(names)]))
            if 'action=choose' in r.request.url:
                selected.extend(r.request.post_data_json['calendars'])
                return r.fulfill(json=dict(data,name='Work',names=[names[i] for i in order]))
            return r.fulfill(status=503,json={'error':'Unavailable'})
        page.route('**/api.php*',respond)
        page.goto(url+'#choose')
        page.wait_for_selector('#calendars input')
        assert page.is_disabled('#selectCalendar')
        for i in order:
            page.locator('#calendars input').nth(i).check()
        assert page.locator('#calendars input').last.is_disabled()
        page.click('#selectCalendar')
        page.wait_for_selector('main .pair')
        assert selected==list(map(str,order))
        assert page.locator('main .source').all_text_contents()==[names[i] for i in order]
        page.evaluate('settings()')
        page.click('#refreshOptions summary')
        assert '345' in page.inner_text('#estimate')
        page.fill('#lowStart','19:00')
        assert '315' in page.inner_text('#estimate')
        page.fill('#lowStart','23:00')
        assert '375' in page.inner_text('#estimate')
        page.fill('#lowStart','21:00')
        page.locator('#rates select').first.select_option('1440')
        assert '277' in page.inner_text('#estimate')
        page.click('#save')
        page.evaluate('''async()=>{
          const original=call,calls=[]
          call=async(action,id,payload)=>{
            calls.push(payload.slots)
            return {checked:payload.slots,from:1,until:4e12,read:Date.now(),rows:config.snapshot.rows.filter(r=>payload.slots.includes(r[5]))}
          }
          resume();resume()
          if(calls.length)throw Error('redundant refresh')
          config.snapshot.sources.forEach(s=>s.checkedAt-=16*minute)
          await poll()
          if(JSON.stringify(calls)!=='[[1,2,3,4]]'||config.snapshot.rows.length!==5)throw Error('due only')
          call=original
        }''')
        for theme in range(6):
            page.evaluate('i=>storeConfig({...config,theme:i})',theme)
            colours=page.locator('main .source').evaluate_all('a=>a.map(n=>getComputedStyle(n).backgroundColor)')
            assert len(set(colours))==5, colours
        for kind in ['current','next']:
            a,b=page.locator('.pair article.'+kind).evaluate_all('a=>a.map(n=>n.getBoundingClientRect())')
            assert a['top']==b['top'] and a['right']<b['left']
        page.evaluate('settings()')
        page.click('#advanced summary')
        page.locator('#current input').first.fill('Office')
        page.click('#save')
        page.set_viewport_size({'width':375,'height':740})
        page.wait_for_selector('.pair',state='detached')
        assert page.locator('main .source').first.inner_text()=='Office'
        page.reload()
        page.wait_for_selector('main .source')
        assert page.locator('main .source').first.inner_text()=='Office'
        assert page.locator('main article').count()==5
        page.unroute('**/api.php*')
        page.route('**/api.php*',lambda r:r.fulfill(status=200,content_type='text/html',body='<b>Parse error</b> private server path'))
        page.evaluate('sync()')
        assert 'unexpected response (HTTP 200)' in page.evaluate('error'), page.evaluate('error')
        assert 'private server path' not in page.evaluate('error')
        assert page.locator('main article').count()==5
        page.unroute('**/api.php*')
        page.route('**/api.php*',lambda r:r.fulfill(json=data))
        page.evaluate('sync()')
        assert not page.evaluate('error') and page.locator('main article').count()==5
        # A failed source keeps only its own old rows. Confirmed copies share one title.
        page.evaluate("""()=>{
          const n=Date.now(),h=3600000,assert=(ok,hint)=>{if(!ok)throw Error(hint)}
          const event=(i,key,title)=>[n-5000,n+h,false,title,'',i,key]
          const base={read:n,from:n-86400000,until:n+14*86400000}
          saveSnapshot('many',{...base,rows:[event(0,'same','Visit'),event(1,'same','Visit'),event(2,'other','Visit')]})
          assert(main.querySelectorAll('article').length===2&&main.querySelectorAll('.source').length===3,'occurrence identity')
          saveSnapshot('many',{...base,read:n+1,failed:[1],rows:[event(0,'new','Changed')]})
          assert(main.innerText.includes('Changed')&&main.innerText.includes('Visit')&&config.snapshot.rows.length===2,'partial sync')
          assert(config.snapshot.sources[1].read===n&&config.snapshot.sources[0].read===n+1,'separate ages')
          assert(!displayHealthy(data)&&!el('stale').hidden,'partial must not ping')
          const old=config.snapshot
          try{saveSnapshot('many',{...base,rows:[[1,2,false,{},'bad',0]]})}catch{}
          assert(config.snapshot===old,'malformed update')
          localStorage.setItem(contactKey,'{"contactName":"Old"}')
          const real=Storage.prototype.setItem
          Storage.prototype.setItem=()=>{throw new DOMException('Full','QuotaExceededError')}
          try{saveSnapshot('new',{...base,rows:[],names:['New']},true)}catch{}finally{Storage.prototype.setItem=real}
          assert(config.snapshot===old&&localStorage.getItem(contactKey),'rollback')
          saveSnapshot('new',{...base,rows:[],names:['New']},true)
          assert(!localStorage.getItem(contactKey)&&!localStorage.getItem(checkinKey),'reassignment')
          saveSnapshot('new',{...base,until:n-1,read:n-1000,rows:[]})
          assert(main.textContent.includes('Calendar unavailable'),'expired cache')
        }""")
        for width,height in [(360,640),(844,390),(1024,768),(1280,800),(768,1024)]:
            page.set_viewport_size(dict(width=width,height=height))
            page.evaluate("""()=>{
              const n=Date.now(),names=['Home','Work','Care','School','Family']
              const rows=names.map((name,i)=>[n-10000,n+3600000,false,'Appointment '+(i+1),'Please bring your letter and ask for Jo at the desk',i])
              rows[4]=[n+600000,n+1000000,false,'Taxi','',4]
              storeConfig({id:'new',names,labels:names,snapshot:{from:n-86400000,until:n+14*86400000,read:n,rows}})
              remeasure();clockStep()
            }""")
            assert page.evaluate('priorityVisible()&&displayHealthy(data)'), (width,height,page.inner_text('main'))
            assert page.evaluate("""()=>{main.querySelector('.next section').style.visibility='hidden';return !displayHealthy(data)}""")
        page.focus('#clock')
        page.keyboard.press('Enter')
        page.select_option('#preset',index=1)
        page.check('#settingsButton')
        page.click('#refreshOptions summary')
        page.fill('#lowStart','19:00')
        page.fill('#lowEnd','07:30')
        page.select_option('#spacing',index=1)
        page.click('#save')
        assert page.evaluate("config.focusMode===1&&config.spacing===1&&config.past===1&&config.weather===0")
        page.click('#openSettings')
        assert page.input_value('#lowStart')=='19:00' and page.input_value('#lowEnd')=='07:30'
        assert page.evaluate("JSON.parse(localStorage.getItem(storageKey)).lowHours.start==='19:00'")
        page.click('#cancel')
        assert not errors,errors
        ctx.close()
        print('PASS five calendars, paired times, six themes, short names and saved plans')
    if part in ('all', 'checkins'):
        ctx = browser.new_context(viewport={'width': 844, 'height': 390})
        page = ctx.new_page()
        page.set_default_timeout(7000)
        hits = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.route('https://hc-ping.com/**', lambda r: (
            hits.append(r.request.url), r.fulfill(body='OK', headers={'Access-Control-Allow-Origin': '*'})))
        page.route('**/api.php*', lambda r: r.fulfill(json={'rows': [], 'read': 10, 'from': 1, 'until': 4e12}))
        page.goto(url)
        page.evaluate('navigator.serviceWorker.ready.then(()=>true)')
        page.evaluate("""()=>{
          localStorage.setItem(storageKey,JSON.stringify({id:'one',name:'Demo'}))
          localStorage.setItem('today.checkin.1','https://hc-ping.com/00000000-0000-0000-0000-000000000001')
        }""")
        page.reload()
        page.wait_for_selector('#message')
        assert not page.evaluate('checkin')
        page.evaluate('settings()')
        assert page.locator('.hc').get_attribute('href') == 'https://healthchecks.io/'
        assert not page.locator('#advanced').evaluate('e=>e.open')
        page.click('#advanced summary')
        page.fill('#checkin','https://hc-ping.com/00000000-0000-0000-0000-000000000002')
        page.click('#save')
        page.evaluate('sync()')
        page.wait_for_timeout(2200)
        assert len(hits) == 1, (hits, errors)
        page.evaluate('sync()')
        page.wait_for_timeout(1900)
        assert len(hits) == 1
        page.evaluate('lastCheckin=0; main.style.display="none"; sync()')
        page.wait_for_timeout(1900)
        assert len(hits) == 1
        page.evaluate('main.style.display=""; window.originalTick=tick; tick=()=>{}; sync()')
        page.wait_for_timeout(2000)
        assert len(hits) == 1
        page.evaluate("tick=window.originalTick; call=async()=>{throw Error('offline')};sync()")
        page.wait_for_timeout(1900)
        assert len(hits) == 1
        page.evaluate('settings()')
        page.click('#advanced summary')
        ctx.set_offline(True)
        page.click('#updateNow')
        assert 'online' in page.inner_text('#updateStatus')
        ctx.set_offline(False)
        page.click('#updateNow')
        page.get_by_text('Up to date.', exact=False).wait_for()
        worker = root / 'sw.js'
        worker.write_text(worker.read_text().replace('today-display-v', 'today-display-test-v'))
        page.click('#updateNow')
        page.get_by_text('Reload now', exact=True).wait_for()
        assert page.locator('#prefs').is_visible()
        with page.expect_navigation():
            page.click('#cancel')
        page.wait_for_selector('#message')
        assert page.evaluate("config.id==='one' && !!checkin")
        page.evaluate('settings()')
        page.click('#advanced summary')
        page.uncheck('#autoReload')
        page.click('#save')
        worker.write_text(worker.read_text().replace('test-v', 'manual-v'))
        page.evaluate('checkUpdates()')
        page.wait_for_timeout(1200)
        assert page.evaluate('reloadPending && !config.autoReload')
        page.evaluate("""()=>{
          window.confirm=()=>true
          call=async()=>({url:'#changed'})
          return start()
        }""")
        assert page.evaluate('localStorage.getItem(checkinKey) && checkin && config.id==="one"')
        assert not errors, errors
        print('PASS check-ins, session reset, offline check, staged update and reload')
    if part in ('all', 'layouts', 'view'):
        # What the viewer sees: a separate page with a controlled clock.
        H = 3600000
        view = browser.new_context(viewport={'width': 1024, 'height': 768}, service_workers='block')
        page = view.new_page()
        page.on('pageerror', lambda e: errors.append(str(e)))
        status = {'code': 503}
        page.route('**/api.php*', lambda r: r.fulfill(status=status['code'], json={'error': 'Test'}))
        page.clock.install(time=datetime.datetime(2026, 6, 10, 10, 30))
        page.goto(url)
        def display(rows, age=0, size=1, at=(10, 30), contact='', preview=0):
            page.clock.set_system_time(datetime.datetime(2026, 6, 10, *at))
            page.evaluate("""([rows,age,size,contact,preview])=>{
              const d=new Date().setHours(0,0,0,0),h=3600000
              localStorage.setItem(contactKey,JSON.stringify({contactName:contact}))
              localStorage.setItem(storageKey,JSON.stringify({id:'v',name:'Demo',size,previewDay:preview,snapshot:{
                from:d-240*h,until:d+240*h,read:Date.now()-age*h,
                rows:rows.map(([a,b,all,t,n])=>all?[Date.UTC(2026,5,10),Date.UTC(2026,5,11),true,t,n]:[d+a*h,d+b*h,false,t,n])}}))
            }""", [rows, age, size, contact, preview])
            page.reload()
            page.clock.run_for(3000)
            page.wait_for_timeout(300)
            if os.getenv('SHOTS'):
                shots.append(1)
                page.screenshot(path='%s/%02d.png' % (os.environ['SHOTS'], len(shots)))
        shots = []
        busy = [[0, 24, True, 'Bin day', ''], [8, 9, False, 'Breakfast', ''], [10, 11, False, 'Carer visit', 'Sarah'],
                [12, 13, False, 'Dentist', 'High Street\nBring the letter'], [14, 15, False, 'Lunch', ''],
                [16, 17, False, 'Physio', 'Exercise sheet'], [18, 19, False, 'Phone call', ''], [20, 21, False, 'Film', '']]
        for width, height in () if part == 'view' else ((1024, 768), (844, 390), (390, 844), (768, 1024), (744, 1133), (1133, 744)):
            page.set_viewport_size({'width': width, 'height': height})
            for size in range(4):
                display(busy, size=size, contact='Andrzej')
                got = page.evaluate("""()=>{
                  const m=main.getBoundingClientRect(),rows=[...main.querySelectorAll('article')].filter(r=>!r.hidden)
                  const box=r=>r.getBoundingClientRect()
                  return {inFull:rows.filter(r=>r.matches('.current,.next')).map(r=>box(r).bottom<=m.bottom+2),short:!!document.querySelector('.short'),
                    first:rows.filter(r=>r.querySelector('.when').textContent!=='All day').slice(0,2).map(r=>r.className.split(' ')[0]),
                    allDayFirst:rows[0].querySelector('.when').textContent==='All day',
                    cut:rows.filter(r=>box(r).top<m.bottom-2&&box(r).bottom>m.bottom+2).length,
                    shown:rows.filter(r=>box(r).bottom<=m.bottom+2).length,total:rows.length,
                    overflow:main.scrollHeight>main.clientHeight+1,more:el('more').hidden?'':el('more').textContent,
                    spare:el('more').getBoundingClientRect().height-parseFloat(getComputedStyle(el('more')).fontSize)*2.2,
                    following:rows.map(r=>box(r)).find(b=>b.bottom>m.bottom+2)?.height||0,
                    bottom:Math.max(m.bottom,el('more').getBoundingClientRect().bottom)}}""")
                where = (width, height, size, got)
                assert got['bottom'] <= height + 1, where
                assert got['inFull'][0] and not got['short'], where
                assert min(width, height) < 600 or all(got['inFull']), where  # tablets show now and next whole
                if got['overflow']:
                    assert got['first'] == ['current', 'next'], where
                    assert not got['allDayFirst'] or got['shown'] >= 3, where  # now and next stay in view
                    assert got['more'] == '%d more today' % (got['total'] - got['shown']), where
                    assert got['spare'] < got['following'] + 2, where  # another row would have fitted
                    assert not got['cut'] or got['shown'] == 0, where
        if part == 'layouts':
            assert not errors, errors
            print('PASS whole rows, now before next, all-day events do not crowd them out')
            sys.exit()
        page.set_viewport_size({'width': 1024, 'height': 768})
        display(busy, size=3)
        # Touching or scrolling the plans must change nothing.
        look = "[main.scrollTop,el('more').textContent,main.getBoundingClientRect().height,main.innerHTML].join()"
        before = page.evaluate(look)
        assert ' more today' in before
        page.mouse.move(500, 500)
        page.mouse.wheel(0, 600)
        page.mouse.down()
        page.mouse.move(500, 300, steps=4)
        page.mouse.up()
        touch = view.new_cdp_session(page)
        touch.send('Input.synthesizeScrollGesture', {'x': 500, 'y': 500, 'yDistance': -300, 'gestureSourceType': 'touch'})
        page.wait_for_timeout(200)
        assert page.evaluate(look) == before
        display([[0, 24, True, 'Bin day', ''], [8, 9, False, 'Breakfast', ''], [10, 11, False, 'Carer', ''],
                 [12, 13, False, 'Dentist', ''], [14, 15, False, 'Lunch', '']])
        order = page.locator('article section div').all_text_contents()
        assert order == ['Carer', 'Dentist', 'Lunch', 'Bin day', 'Breakfast'], order
        display([[0, 24, True, 'Day %d' % n, ''] for n in range(5)] +
                [[10, 11, False, 'Carer', ''], [12, 13, False, 'Dentist', ''], [18, 19, False, 'Dinner', '']])
        order = page.locator('article section div').all_text_contents()
        assert page.locator('.group section div').count() == 5 and page.locator('#more').is_hidden()
        assert order[:4] == ['Carer', 'Dentist', 'Dinner', 'Day 0'], order
        # Default to today. Use extra space for instructions, and preserve the saved view.
        display([[34, 35, False, 'Dentist', '']])
        assert 'Dentist' not in page.inner_text('main')
        display([[11, 12, False, 'Lunch', 'Laura is coming to take you out for lunch at the café near the park. She will bring the car round to the side entrance. Please wait inside.']])
        assert page.eval_on_selector('article p','p=>p.scrollHeight<=p.clientHeight+1')
        display(busy)
        page.evaluate('settings()')
        page.select_option('#focusMode', index=1)
        assert page.locator('#previewLabel').is_hidden()
        page.click('#save')
        page.reload()
        assert page.locator('article section div').all_text_contents()==['Carer visit','Dentist']
        page.evaluate('settings()')
        page.click('#advanced summary')
        page.set_input_files('#photoFile', src / '192.png')
        page.wait_for_selector('#photoPreview')
        page.fill('#contactName', 'Anna')
        page.click('#save')
        page.reload()
        page.wait_for_selector('#face')
        assert page.evaluate("el('face').naturalWidth===256 && contact.photo.startsWith('data:image/jpeg;')")
        page.evaluate('settings()')
        page.click('#advanced summary')
        page.click('#removePhoto')
        page.click('#save')
        assert page.locator('#face').is_hidden() and page.evaluate('!JSON.parse(localStorage.getItem(contactKey)).photo')
        # Tomorrow is opt-in.
        for today_rows, said in (([], 'No plans for today'), ([[7, 8, False, 'Early', '']], ''), ([[0, 24, True, 'Bin day', '']], '')):
            for size in (1, 3):
                display(today_rows + [[34, 35, False, 'Dentist', ''], [38, 39, False, 'Film', '']], size=size, at=(9, 0), preview=1)
                assert page.locator('h3.tomorrow').text_content() == 'Tomorrow, Thursday'
                assert said in page.inner_text('main') and page.locator('.current,.soon,.near').count() == 0
                assert page.evaluate('''()=>{const h=document.querySelector('h3.tomorrow'),px=n=>parseFloat(getComputedStyle(n).fontSize)
                  const rows=[...main.querySelectorAll('article')].filter(r=>r.dataset.id[0]==='t')
                  return rows.length===2&&rows.every(r=>r.getBoundingClientRect().top>=h.getBoundingClientRect().bottom-1&&px(r.querySelector('section div'))<px(h))}''')
        display([[14, 15, False, 'Lunch', ''], [34, 35, False, 'Dentist', '']], at=(9, 0), preview=1)
        assert page.locator('h3.tomorrow').count() == 0
        # Two at once are two blocks, on now or about to start.
        for start, kind in ((10, 'current'), (10.6, 'near')):
            for size in (1, 3):
                display([[start, 11, False, 'Carer', 'Note'], [start, 11.5, False, 'Dentist', '']], size=size)
                gap = page.evaluate("k=>{const [a,b]=[...document.querySelectorAll('.'+k)].map(n=>n.getBoundingClientRect());return Math.max(b.top-a.bottom,b.left-a.right)}", kind)
                assert gap >= 8, (kind, size, gap)
        # Scrolling is off unless chosen, reaches the last appointment, and goes back to the top by itself.
        display([[n, n + .5, False, 'Item %d' % n, ''] for n in range(11, 23)], size=2)
        assert page.evaluate("getComputedStyle(main).overflowY") == 'hidden'
        page.evaluate('storeConfig({...config,scroll:1})')
        before = page.inner_text('#more')
        page.mouse.move(700, 500)
        page.mouse.wheel(0, 5000)
        page.wait_for_timeout(300)
        assert page.evaluate("main.scrollTop>0&&main.lastElementChild.getBoundingClientRect().bottom<=main.getBoundingClientRect().bottom+2")
        assert 'more' in before and not page.inner_text('#more').strip()
        page.clock.run_for(61000)
        page.wait_for_timeout(300)
        assert page.evaluate('main.scrollTop') == 0 and page.inner_text('#more') == before
        page.evaluate('settings()')
        assert page.evaluate("el('scroll').selectedIndex") == 1
        assert page.locator('#swatches button').count() == page.evaluate("el('theme').length") == 6
        assert page.evaluate("new Set([...document.querySelectorAll('.mini')].map(m=>getComputedStyle(m).backgroundColor+getComputedStyle(m.querySelector('.mini-now')).backgroundColor)).size") == 6
        # Settings and the display both support zoom. Save is always in view, and weather asks for nothing until wanted.
        assert 'user-scalable' not in page.get_attribute('meta[name=viewport]', 'content')
        for width, height in ((1024, 768), (390, 844), (844, 390), (320, 568)):
            page.set_viewport_size({'width': width, 'height': height})
            assert page.evaluate("(()=>{const r=el('save').getBoundingClientRect(),d=dialog;return r.top>0&&r.bottom<=innerHeight&&d.scrollWidth<=d.clientWidth})()"), (width, height)
        page.set_viewport_size({'width': 1024, 'height': 768})
        assert page.locator('#place').is_hidden()
        page.click('#cancel')
        page.wait_for_timeout(100)
        assert 'user-scalable=no' not in page.get_attribute('meta[name=viewport]', 'content')
        for _ in range(5):
            page.keyboard.press('s')
        assert page.locator('#prefs').is_visible()
        page.keyboard.type('sssss')
        assert page.locator('#prefs').is_visible()
        # A preview must not borrow any colour from the scheme in use.
        looks = [page.evaluate("t=>{document.body.dataset.theme=t;return [...document.querySelectorAll('.mini,.mini *')].map(n=>{const s=getComputedStyle(n);return s.color+s.backgroundColor+s.boxShadow}).join()}", t) for t in range(6)]
        assert len(set(looks)) == 1
        page.locator('#swatches button').nth(4).click()
        page.click('#save')
        assert page.evaluate("config.theme===4&&document.body.dataset.theme==='4'")
        page.evaluate("storeConfig({...config,scroll:0,theme:0})")
        # When now, next and the all-day row cannot all fit, text eases down before the next appointment is hidden.
        original, hidden = page.viewport_size, []
        page.set_viewport_size({'width': 744, 'height': 1133})
        display([[0, 0, True, 'Birthday', ''], [0, 0, True, 'Bin day', ''], [0, 0, True, 'Anna away', ''],
                 [10, 11, False, 'Another appointment', 'Hospital\nAnna gets you at 11'], [10.6, 12, False, 'Dentist', 'Bring the letter']], size=2)
        for height in range(450, 700, 10):  # weather and contact details leave this much for plans
            if not page.evaluate("""h=>{el('plans').style.cssText='flex:none;height:'+h+'px';layout(Date.now())
              const m=main.getBoundingClientRect().bottom+2,a=[...document.querySelectorAll('.current,.next')]
              return a.length===2&&a.every(r=>r.getBoundingClientRect().bottom<=m)}""", height):
                hidden.append(height)
        assert not hidden, hidden
        page.set_viewport_size(original)
        # Too many to fit: one row shows each in turn and none is left behind 'more today'.
        display([[0, 24, True, 'Day %d' % n, 'Note %d' % n] for n in range(6)] + busy[2:], size=3)
        shown = "[...document.querySelectorAll('.turn.on')].map(n=>n.firstElementChild.textContent).join()"
        seen, height = set(), page.evaluate("document.querySelector('.turns').offsetHeight")
        for _ in range(6):
            seen.add(page.evaluate(shown))
            assert page.evaluate("document.querySelector('.turns').getBoundingClientRect().bottom<=main.getBoundingClientRect().bottom+1") and page.evaluate("document.querySelector('.turns').offsetHeight") == height
            page.clock.run_for(8000)
        assert seen == {'Day %d' % n for n in range(6)}, seen
        crossed = '''()=>[...main.querySelectorAll('article')].filter(r=>!r.hidden&&
          getComputedStyle(r.querySelector('section div')).textDecorationLine==='line-through').map(r=>r.querySelector('section div').textContent)'''
        display([[8, 9, False, 'Breakfast', 'Toast'], [10, 11, False, 'Carer visit', ''], [12, 13, False, 'Dentist', '']])
        assert page.evaluate(crossed) == ['Breakfast'], page.evaluate(crossed)
        assert page.locator('.current .when').evaluate('n=>n.firstChild.textContent') == 'Now'
        assert page.locator('.current .until').text_content() == 'until 11:00 am'
        assert page.locator('.soon').count() == 0
        assert page.evaluate('''()=>[...document.querySelectorAll('.past .when,.past section div')]
          .map(n=>getComputedStyle(n).textDecorationLine)''') == ['line-through'] * 2
        assert page.locator('.past p').is_hidden()  # finished notes only add clutter
        page.clock.run_for(H)
        assert page.evaluate(crossed) == ['Breakfast', 'Carer visit'], page.evaluate(crossed)
        assert page.locator('.soon section div').all_text_contents() == ['Dentist']
        assert page.locator('.near').count() == 0
        page.clock.run_for(H // 4 + 2000)
        assert page.locator('.near .until').text_content() == 'Soon'
        page.evaluate('storeConfig({...config,soon:1})')
        assert page.locator('.near').count() == 0 and page.locator('.soon').count() == 1
        page.evaluate('storeConfig({...config,soon:0})')
        page.evaluate('settings()')
        assert page.evaluate("el('soon').selectedIndex") == 0
        page.click('#cancel')
        page.evaluate('storeConfig({...config,past:1})')
        assert page.evaluate(crossed) == [] and page.locator('article:visible').count() == 1
        ends = page.evaluate('''()=>{const d=(...a)=>+new Date(2026,5,...a),n=d(10,10)
          return [d(11),d(11,9),d(13,9),d(20)].map(e=>until(e,n))}''')
        assert ends == ['until midnight', 'until tomorrow', 'until Saturday', 'until 20 Jun'], ends
        display([], age=0)
        assert page.locator('#stale').is_hidden() and page.inner_text('#message') == 'No plans for today'
        page.clock.run_for(5 * 60000)
        assert 'Plans last updated today at 10:30 am.' == page.inner_text('#stale'), page.inner_text('#stale')
        assert page.inner_text('#message') == 'No saved plans for today'
        display([], age=48, contact='Anna')
        assert page.inner_text('#stale').startswith('Please ask Anna to check this screen. Plans last updated Monday')
        status['code'] = 401
        display([], contact='Anna')
        page.evaluate('sync()')
        page.wait_for_function("!el('stale').hidden")
        assert page.inner_text('#stale') == 'Please ask Anna to check this screen.'
        page.evaluate('settings()')
        page.clock.run_for(170000)
        page.press('#cancel', 'Shift')
        page.clock.run_for(170000)
        assert page.locator('#prefs').is_visible()
        page.clock.run_for(15000)
        assert page.locator('#prefs').is_hidden()
        display(busy, at=(3, 0))
        assert page.inner_text('#part') == 'early morning' and page.evaluate("document.body.classList.contains('night')")
        assert not errors, errors
        print('PASS whole rows, now before next, old plans, sign-in lost, settings timeout')
    if part in ('all', 'weather'):
        view = browser.new_context(viewport={'width': 1024, 'height': 768}, service_workers='block', timezone_id='Europe/London')
        page = view.new_page()
        page.on('pageerror', lambda e: errors.append(str(e)))
        asked, sent, down = [], [], []
        start = datetime.datetime(2026, 1, 10, tzinfo=datetime.timezone.utc).timestamp()
        def forecast(route):
            asked.append(route.request.url)
            if down:
                return route.abort()
            n = 72
            route.fulfill(headers={'Access-Control-Allow-Origin': '*'}, json={
                'current': {'temperature_2m': 8.2, 'weather_code': 3, 'apparent_temperature': 4, 'is_day': 1},
                'hourly': {'time': [start - 86400 + i * 3600 for i in range(n)], 'temperature_2m': [11 if i == 38 else 7 for i in range(n)],
                           'weather_code': [63 if i % 24 >= 13 else 3 for i in range(n)], 'apparent_temperature': [4] * n}})
        def search(route):
            asked.append(route.request.url)
            route.fulfill(headers={'Access-Control-Allow-Origin': '*'}, json={'results': [
                {'name': 'Westminster', 'admin1': 'England', 'country': 'United Kingdom', 'latitude': 51.49905, 'longitude': -0.12885}]})
        def server_call(route):
            sent.append(route.request.post_data or '')
            route.fulfill(status=503, json={'error': 'Test'})
        page.route('https://api.open-meteo.com/**', forecast)
        page.route('https://geocoding-api.open-meteo.com/**', search)
        page.route('**/api.php*', server_call)
        page.clock.install(time=datetime.datetime(2026, 1, 10, 10, 30, tzinfo=datetime.timezone.utc))
        page.goto(url)
        page.evaluate('''()=>{const d=new Date().setHours(0,0,0,0),h=3600000
          contact={contactName:'Andrzej',contactPhone:'01234567890'};showContact()
          storeConfig({id:'w',snapshot:{from:d-48*h,until:d+240*h,read:Date.now(),
            rows:[[d+10*h,d+11*h,false,'Carer visit','Sarah'],[d+12*h,d+13*h,false,'Dentist','Bring the letter'],[d+15*h,d+16*h,false,'Lunch','']]}})}''')
        assert not asked and page.locator('#weatherView').count() == 0
        page.evaluate('settings()')
        page.click('#advanced summary')
        page.select_option('select#weather', index=1)
        page.click('#save')
        assert page.locator('#prefs').is_visible() and 'needs a town' in page.inner_text('#placeStatus')
        page.fill('#place', 'sw1a 1aa')
        page.click('#save')
        assert 'Press Find' in page.inner_text('#placeStatus')
        page.press('#place', 'Enter')
        page.get_by_text('Choose the right place').wait_for()
        assert 'name=SW1A&' in asked[0] and '1AA' not in asked[0].upper() and 'countryCode=GB' in asked[0], asked
        page.click('#save')
        page.wait_for_selector('#weatherView')
        assert 'latitude=51.5&' in asked[1] and len(asked) == 2, asked
        box = '#weatherView'
        assert page.inner_text('h1 ' + box) == 'Cloudy · 8°C', page.inner_text('h1 ' + box)
        page.evaluate('settings()')
        assert page.evaluate("el('weather').selectedIndex") == 1 and page.input_value('#place') == 'Westminster, England, United Kingdom'
        page.click('#save')
        assert page.evaluate('config.weather===1 && config.place.lat===51.5')
        for width, height in ((1024, 768), (1280, 800), (924, 412), (844, 390), (667, 375), (390, 844), (768, 1024), (744, 1133), (1133, 744), (320, 568)):
            page.set_viewport_size({'width': width, 'height': height})
            for mode in (1, 2, 3):
                for size, clothing in ((1, 0), (3, 1)):
                    page.evaluate('([weather,size,clothing])=>storeConfig({...config,weather,size,clothing})', [mode, size, clothing])
                    page.wait_for_timeout(40)
                    got = page.evaluate('''()=>{
                      const b=n=>n.getBoundingClientRect(),w=document.querySelector('#weatherView'),parts=['#clock','#date','h1','main'].map(s=>document.querySelector(s))
                      const inside=n=>{const r=document.createRange();r.selectNodeContents(n);return r.getBoundingClientRect()}
                      const hits=(p,q)=>p.right>q.left+1&&q.right>p.left+1&&p.bottom>q.top+1&&q.bottom>p.top+1
                      const text=w&&inside(w)
                      return {mode:document.body.dataset.weather,text:w?.innerText,icon:b(document.querySelector('h1>svg')).width,side:innerWidth>innerHeight&&el('side').scrollHeight>el('side').clientHeight+1,plans:(main.clientHeight+el('more').offsetHeight)/innerHeight,
                        out:w?text.right>innerWidth+1||text.left<0||(w.closest('header')&&text.bottom>b(w.closest('header')).bottom+1):false,
                        over:w?parts.filter(p=>!p.contains(w)&&hits(inside(p),text)).map(p=>p.id||p.tagName):[],
                        clock:hits(b(el('clock')),b(el('date'))),wide:document.body.scrollWidth>innerWidth}}''')
                    where = (width, height, mode, size, got)
                    if os.getenv('SHOTS'):
                        page.screenshot(path='%s/w%d-%d-%d.png' % (os.environ['SHOTS'], width, mode, size))
                    assert not got['out'] and not got['over'] and not got['clock'] and not got['wide'], where
                    assert got['text'] and '8°C' in got['text'], where
                    assert got['icon'] > 10, where
                    assert width > height or mode == 1 or got['mode'] == '1' or got['plans'] > .27, where
                    # Tablets always put it where it was asked for. An upright phone has no room beside the clock.
                    assert min(width, height) < 600 or got['mode'] == ('2' if mode == 3 and width > height else str(mode)), where
                    assert min(width, height) < 600 or mode == 1 or not clothing or 'raincoat' in got['text'], where
                    assert not got['side'], where
                    assert mode == 1 or width < height or got['mode'] == '2', where
        assert len(asked) == 2, asked  # changing the look asks for nothing new
        page.set_viewport_size({'width': 1024, 'height': 768})
        page.evaluate('storeConfig({...config,weather:3,size:1,unit:1,clothing:1})')
        assert '47°F' in page.inner_text(box) and 'Going out? Wear a warm raincoat' in page.inner_text(box)
        page.evaluate('storeConfig({...config,words:1,clothing:0})')
        assert page.inner_text(box).strip() == '47°F'
        cases = page.evaluate('''()=>{const now=Date.now(),h=3600000,at=new Date().setMinutes(0,0,0)
          const go=(code,codes,t=now)=>outlook({code,temp:9,feels:20,hours:codes.map((c,i)=>[at+(i+1)*h,9,c,20])},t).later
          return [go(63,[63,3,63,3,3]),go(63,Array(12).fill(63)),go(3,Array(12).fill(3)),go(3,[3,73]),go(3,[63],now+12*h)]}''')
        assert cases == ['Dry from 2:00 pm', 'Rain all day', 'Staying dry', 'Snow from 12:00 pm', ''], cases
        down.append(1)
        page.clock.run_for(35 * 60000)
        assert len(asked) >= 3 and page.locator(box).count() == 1
        page.clock.run_for(90 * 60000)
        assert page.locator(box).count() == 0 and page.evaluate('!document.body.dataset.weather')
        assert page.locator('.current, .soon').count() and page.inner_text('#time') == '12:35', page.inner_text('#time')
        down.clear()
        page.clock.run_for(6 * 60000)
        page.wait_for_selector('#weatherView')
        assert not any('51.5' in s or 'Westminster' in s for s in sent)
        page.evaluate('reset()')
        assert page.evaluate('!localStorage.getItem(weatherKey)') and page.locator(box).count() == 0
        assert not errors, errors
        print('PASS weather places, positions, outlook, failures and privacy')
    if part in ('all','clock'):
        ctx=browser.new_context(viewport={'width':1024,'height':768},timezone_id='UTC')
        page=ctx.new_page()
        page.set_default_timeout(7000)
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.route('**/api.php*',lambda r:r.abort())
        page.route('https://api.open-meteo.com/**',lambda r:r.abort())
        page.clock.install(time=datetime.datetime(2026,12,26,15,30,tzinfo=datetime.timezone.utc))
        page.goto(url)
        page.evaluate('navigator.serviceWorker.ready.then(()=>true)')
        page.evaluate("""()=>{
          const now=Date.now(),h=3600000
          reading={place:'1,1',at:now,day:true,temp:8,feels:4,code:3,hours:Array.from({length:24},(_,i)=>[now+i*h,8,i>2?63:3,4])}
          contact={contactName:'Laura',contactPhone:'01234 567890'};showContact()
          storeConfig({id:'dial',weather:2,clothing:1,place:{name:'Test',lat:1,lon:1},snapshot:{from:now-h,until:now+14*24*h,read:now,
            rows:[[now+600000,now+h,false,'Lunch with Laura','Please wait inside.'],[now+4*h,now+5*h,false,'Walk','Meet Sam.']]}})
        }""")
        assert page.locator('#dial').is_hidden() and page.locator('#time').is_visible()
        page.evaluate('settings()')
        page.select_option('#clockStyle',index=1)
        page.click('#save')
        assert page.locator('#time').is_hidden() and page.locator('#dial').is_visible()
        assert page.locator('#markers text').count()==12 and page.locator('#markers line').count()==60
        assert page.get_attribute('#hourHand','transform')=='rotate(105)'
        assert page.get_attribute('#minuteHand','transform')=='rotate(180)'
        assert page.get_attribute('#dial','aria-label')=='3:30 pm'
        page.clock.run_for(1500)
        assert page.evaluate('displayHealthy(config.snapshot)')
        page.locator('#dial').click(click_count=5)
        assert page.locator('#clockStyle option').all_text_contents()==['Digital','Analogue']
        page.select_option('#clockStyle',index=0)
        page.select_option('#format',index=1)
        page.click('#save')
        assert page.inner_text('#time')=='15:30' and page.locator('#dial').is_hidden()
        page.evaluate('storeConfig({...config,clockStyle:1})')
        for width,height in [(1024,768),(844,390),(768,1024),(600,960),(390,844),(320,568)]:
            page.set_viewport_size({'width':width,'height':height})
            for size in [1,3]:
                page.evaluate('size=>storeConfig({...config,size})',size)
                page.clock.run_for(100)
                result=page.evaluate("""()=>{
                  const box=s=>document.querySelector(s).getBoundingClientRect()
                  const d=box('#dial'),w=box('#weatherView'),row=box('.next'),view=box('main')
                  return {mode:document.body.dataset.weather,diameter:Math.min(d.width,d.height),
                    fit:row.top>=view.top-1&&row.bottom<=view.bottom+1&&view.bottom<=innerHeight+1,
                    separate:w.left>=d.right-1||w.top>=d.bottom-1,
                    side:el('side').scrollHeight<=el('side').clientHeight+1,
                    date:box('#date').top>=d.bottom-1,wide:document.body.scrollWidth>innerWidth}
                }""")
                case=(width,height,size,result)
                assert result['diameter']>=140 and result['fit'] and result['side'] and result['date'], case
                assert result['separate'] and not result['wide'],case
                assert result['mode']==('3' if width>=600 and height>width else '1'),case
        page.set_viewport_size({'width':1024,'height':768})
        page.evaluate('storeConfig({...config,clockStyle:0,size:1})')
        assert page.evaluate("config.weather===2 && document.body.dataset.weather==='2'")
        page.evaluate('storeConfig({...config,weather:0});localStorage.setItem(storageKey,JSON.stringify({...config,clockStyle:2}))')
        assert not page.locator('#weatherView').count()
        ctx.set_offline(True)
        page.reload()
        page.clock.set_system_time(datetime.datetime(2026,12,26,23,59,58,tzinfo=datetime.timezone.utc))
        page.clock.run_for(4000)
        assert page.locator('#time').is_hidden() and page.locator('#dial').is_visible()
        assert page.get_attribute('#dial','aria-label')=='00:00' and page.inner_text('#weekday')=='Sunday'
        page.evaluate('settings()')
        assert page.evaluate("el('clockStyle').selectedIndex===1")
        page.click('#save')
        assert page.evaluate('JSON.parse(localStorage.getItem(storageKey)).clockStyle===1')
        assert page.evaluate("document.body.classList.contains('night') && displayHealthy(config.snapshot)")
        for hand in ['#hourHand','#minuteHand']:
            assert page.get_attribute(hand,'transform')=='rotate(0)'
        assert not errors,errors
        print('PASS digital, analogue, legacy preference, responsive weather, offline midnight and health')
        ctx.close()
    if part in ('all','reliability'):
        test = browser.new_context(viewport={'width': 1024, 'height': 600}, service_workers='block', timezone_id='UTC')
        tab = test.new_page()
        tab.on('pageerror', lambda e: errors.append(str(e)))
        tab.set_default_timeout(6000)
        tab.add_init_script("""delete Element.prototype.replaceChildren
        delete Array.prototype.at
        delete HTMLDialogElement.prototype.showModal
        delete HTMLDialogElement.prototype.close
        delete window.ResizeObserver
        delete Navigator.prototype.wakeLock
        """)
        tab.route('**/api.php*', lambda r: r.fulfill(status=503,json={'error':'offline'}))
        tab.goto(url)
        tab.evaluate("""()=>{
          const now=Date.now()
          storeConfig({id:'long',snapshot:{from:now-86400000,until:now+14*86400000,read:now,rows:[]}})
          settings()
        }""")
        assert tab.locator('#prefs').is_visible() and tab.locator('#photoFile').is_hidden()
        tab.click('#cancel')
        tab.evaluate("""async()=>{
          const t=Date.UTC(2026,0,1,10)
          const assert=(ok,hint)=>{if(!ok)throw Error(hint)}
          const realNow=Date.now
          let now=t,calls=0
          Date.now=()=>now
          call=async()=>{
            calls++
            return {from:t-86400000,until:t+14*86400000,read:now,rows:[[t+3600000,t+7200000,false,'Lunch','Wait inside']]}
          }
          await sync()
          const evening=Date.UTC(2026,0,1,19),morning=Date.UTC(2026,0,2,6)
          config.lowHours={start:'19:00',end:'06:00'}
          assert(cadence(evening-1)===120000&&cadence(evening)===900000,'start boundary')
          assert(cadence(morning-1)===900000&&cadence(morning)===120000,'end boundary')
          config.lowHours={start:'23:00',end:'08:00'}
          assert(cadence(evening)===120000,'later schedule')
          config.lowHours={start:'10:00',end:'13:00'}
          assert(cadence(t+2700000)===900000&&cadence(evening)===120000,'same-day low use beats boost')
          config.lowHours={start:'08:00',end:'08:00'}
          assert(cadence(morning)===120000&&!lowUseAt(evening),'disabled')
          delete config.lowHours
          assert(cadence(t)===120000&&cadence(t+2700000)===30000,'day/near')
          assert(cadence(t+43200000)===900000,'night')
          checkin='test'
          assert(cadence(t+43200000)===900000,'check-ins do not force calendar reads')
          checkin=''
          now+=119999;await poll();assert(calls===1,'too early')
          now++;await poll();assert(calls===2,'due')
          const saved=config.snapshot,good=call
          call=async()=>{throw Error('offline')}
          for(const delay of [30,60,120,240,480,900,900]){
            await sync()
            assert(retryAt-now===delay*1000&&config.snapshot===saved,'retry '+delay)
            now=retryAt
          }
          call=good
          window.dispatchEvent(new Event('online'))
          await Promise.resolve()
          assert(!failures&&config.snapshot.read===now,'online recovery')
          call=async()=>{throw Object.assign(Error('expired'),{status:401})}
          await sync()
          assert(signInLost&&!el('reconnect').hidden&&config.snapshot.read===now,'revoked')
          call=good
          now=t+43200000
          await sync()
          assert(!signInLost&&!staleSince(now+899999),'quiet night')
          clearTimeout(pollTimer)
          Date.now=realNow
        }""")
        # Accelerate the local clock by stepping over idle periods. Sample retained
        # JS heap and DOM after GC, with a fresh 14-day snapshot at each sync.
        session = test.new_cdp_session(tab)
        session.send('Performance.enable')
        tab.evaluate("""()=>{
          const NativeDate=window.Date
          let now=Date.UTC(2026,0,1),requests=0
          window.Date=class extends NativeDate{
            constructor(...args){super(...(args.length?args:[now]))}
            static now(){return now}
          }
          const day=86400000,h=3600000
          call=async()=>{
            requests++
            const d=Math.floor(now/day)*day
            return {from:d-day,until:d+14*day,read:now,rows:Array.from({length:14},(_,i)=>
              [d+i*day+11*h,d+i*day+12*h,false,'Lunch','Please wait inside.'])}
          }
          lastAttempt=0
          window.simDay=async()=>{
            requests=0
            for(let i=0;i<2880;i++){
              await poll()
              tick(new Date(),true)
              if(!el('stale').hidden)throw Error('false warning at '+new Date().toISOString())
              if(i===1320&&!main.querySelector('.current'))throw Error('missed appointment')
              now+=30000
            }
            clearTimeout(pollTimer)
            return requests
          }
        }""")
        samples=[]
        for day in range(int(os.getenv('TODAY_TEST_DAYS', '7'))):
            calls=tab.evaluate('simDay()')
            tab.evaluate('new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))')
            assert 480 <= calls <= 525, calls
            session.send('HeapProfiler.collectGarbage')
            metrics={m['name']:int(m['value']) for m in session.send('Performance.getMetrics')['metrics']}
            samples.append((calls,metrics['Nodes'],metrics['JSHeapUsedSize']))
        assert len(samples)>=2
        assert samples[-1][1]<samples[1][1]+100 and samples[-1][2]<samples[1][2]+2000000, samples
        totals=tab.evaluate('''async()=>{
          clearTimeout(pollTimer)
          const real=Date.now,initial=Date.UTC(2026,0,1)
          let now=initial,counts=[0,0,0,0,0]
          Date.now=()=>now
          config={id:'long',names:['A','B','C','D','E']}
          call=async(action,id,payload)=>{
            const checked=payload.slots||[0,1,2,3,4]
            for(const i of checked)counts[i]++
            return {checked,read:now,from:initial-86400000,until:initial+14*86400000,rows:[]}
          }
          failures=0
          for(let i=0;i<1440;i++){await poll();now+=60000}
          const defaults=counts.slice()
          config.refresh={day:15,night:60,boost:false,rates:[1440,0,0,0,0]}
          counts.fill(0)
          for(let i=0;i<1440;i++){await poll();now+=60000}
          clearTimeout(pollTimer);Date.now=real
          return [defaults,counts]
        }''')
        assert totals==[[69]*5,[1,69,69,69,69]],totals
        assert not errors,errors
        print('PASS fallback, retry, recovery, simulated days (calls, nodes, heap bytes)',samples)
        test.close()
    browser.close()
    server.shutdown()
