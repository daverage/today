"""Optional integration test. Requires Playwright for Python with Chromium.
Uses a local copy, simulated calendar responses and intercepted check-ins.
"""
import functools
import http.server
import os
from pathlib import Path
import shutil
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
    ctx = browser.new_context(viewport={'width': 844, 'height': 390})
    page = ctx.new_page()
    page.set_default_timeout(7000)
    errors, hits = [], []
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
    browser.close()
    server.shutdown()
