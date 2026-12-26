"""Optional integration test. Requires Playwright for Python with Chromium.
Uses a local copy, simulated calendar responses and intercepted check-ins.
Runs everything, or one independent part: checkins, layouts or view.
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
    assert part in ('all', 'checkins', 'layouts', 'view'), part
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
        assert page.evaluate('!localStorage.getItem(checkinKey) && !checkin')
        assert not errors, errors
        print('PASS check-ins, session reset, offline check, staged update and reload')
    if part != 'checkins':
        # What the viewer sees: a separate page with a controlled clock.
        H = 3600000
        view = browser.new_context(viewport={'width': 1024, 'height': 768}, service_workers='block')
        page = view.new_page()
        page.on('pageerror', lambda e: errors.append(str(e)))
        status = {'code': 503}
        page.route('**/api.php*', lambda r: r.fulfill(status=status['code'], json={'error': 'Test'}))
        page.clock.install(time=datetime.datetime(2026, 6, 10, 10, 30))
        page.goto(url)
        def display(rows, age=0, size=1, at=(10, 30), contact=''):
            page.clock.set_system_time(datetime.datetime(2026, 6, 10, *at))
            page.evaluate("""([rows,age,size,contact])=>{
              const d=new Date().setHours(0,0,0,0),h=3600000
              localStorage.setItem(contactKey,JSON.stringify({contactName:contact}))
              localStorage.setItem(storageKey,JSON.stringify({id:'v',name:'Demo',size,snapshot:{
                from:d-240*h,until:d+240*h,read:Date.now()-age*h,
                rows:rows.map(([a,b,all,t,n])=>all?[Date.UTC(2026,5,10),Date.UTC(2026,5,11),true,t,n]:[d+a*h,d+b*h,false,t,n])}}))
            }""", [rows, age, size, contact])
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
        for width, height in () if part == 'view' else ((1024, 768), (844, 390), (390, 844), (768, 1024)):
            page.set_viewport_size({'width': width, 'height': height})
            for size in range(4):
                display(busy, size=size)
                got = page.evaluate("""()=>{
                  const m=main.getBoundingClientRect(),rows=[...main.querySelectorAll('article')].filter(r=>!r.hidden)
                  const box=r=>r.getBoundingClientRect()
                  return {first:rows.filter(r=>r.querySelector('.when').textContent!=='All day').slice(0,2).map(r=>r.className.split(' ')[0]),
                    allDayFirst:rows[0].querySelector('.when').textContent==='All day',
                    cut:rows.filter(r=>box(r).top<m.bottom-2&&box(r).bottom>m.bottom+2).length,
                    shown:rows.filter(r=>box(r).bottom<=m.bottom+2).length,total:rows.length,
                    overflow:main.scrollHeight>main.clientHeight+1,more:el('more').hidden?'':el('more').textContent,
                    spare:el('more').getBoundingClientRect().height-parseFloat(getComputedStyle(el('more')).fontSize)*1.2-innerHeight*.024,
                    following:rows.map(r=>box(r)).find(b=>b.bottom>m.bottom+2)?.height||0,
                    bottom:Math.max(m.bottom,el('more').getBoundingClientRect().bottom)}}""")
                where = (width, height, size, got)
                assert got['bottom'] <= height + 1, where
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
        page.evaluate('main.scrollTop=9999')
        page.wait_for_timeout(200)
        page.clock.run_for(61000)
        assert page.evaluate('main.scrollTop') == 0
        display([[0, 24, True, 'Bin day', ''], [8, 9, False, 'Breakfast', ''], [10, 11, False, 'Carer', ''],
                 [12, 13, False, 'Dentist', ''], [14, 15, False, 'Lunch', '']])
        order = page.locator('article section div').all_text_contents()
        assert order == ['Bin day', 'Carer', 'Dentist', 'Lunch', 'Breakfast'], order
        display([[0, 24, True, 'Day %d' % n, ''] for n in range(5)] +
                [[10, 11, False, 'Carer', ''], [12, 13, False, 'Dentist', ''], [18, 19, False, 'Dinner', '']])
        order = page.locator('article section div').all_text_contents()
        assert page.locator('.group section div').count() == 5 and page.locator('#more').is_hidden()
        assert order[:4] == ['Carer', 'Dentist', 'Dinner', 'Day 0'], order
        crossed = '''()=>[...main.querySelectorAll('article')].filter(r=>!r.hidden&&
          getComputedStyle(r.querySelector('section div')).textDecorationLine==='line-through').map(r=>r.querySelector('section div').textContent)'''
        display([[8, 9, False, 'Breakfast', 'Toast'], [10, 11, False, 'Carer visit', ''], [12, 13, False, 'Dentist', '']])
        assert page.evaluate(crossed) == ['Breakfast'], page.evaluate(crossed)
        assert page.locator('.current .when').evaluate('n=>n.firstChild.textContent') == 'Now'
        assert page.locator('.current .until').text_content() == 'until 11:00 am'
        assert page.locator('.soon').count() == 0
        assert page.evaluate('''()=>[...document.querySelectorAll('.past .when,.past section div,.past p')]
          .map(n=>getComputedStyle(n).textDecorationLine)''') == ['line-through'] * 3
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
        display([], age=1)
        assert page.locator('#stale').is_hidden() and page.inner_text('#message') == 'No plans for today'
        page.clock.run_for(2 * H + 60000)
        assert 'Plans last updated today at 9:30 am.' == page.inner_text('#stale'), page.inner_text('#stale')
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
    browser.close()
    server.shutdown()
