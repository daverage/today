"""Checks for the public OAuth branding pages, without credentials or browser dependencies."""
from html.parser import HTMLParser
from pathlib import Path
from urllib.request import urlopen
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
from threading import Thread
import json

ROOT = Path(__file__).resolve().parents[1] / 'today.marczewski.me.uk'
LIVE = 'https://today.marczewski.me.uk'

class Page(HTMLParser):
    def __init__(self, source):
        super().__init__()
        self.tags = []
        self.links = []
        self.ids = set()
        self.feed(source)
    def handle_starttag(self, tag, attrs):
        args = dict(attrs)
        self.tags.append((tag, args))
        if tag == 'a':
            self.links.append(args.get('href'))
        if 'id' in args:
            self.ids.add(args['id'])

class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass

with ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory=str(ROOT))) as server:
    Thread(target=server.serve_forever, daemon=True).start()
    local = f'http://127.0.0.1:{server.server_port}'
    def read(path):
        with urlopen(local + path) as response:
            assert response.status == 200 and response.url == local + path
            assert response.headers.get_content_type() == 'text/html'
            return response.read().decode('utf-8')
    about = read('/about.html')
    policy = read('/privacy.html')
    terms = read('/terms.html')
    welcome = read('/')
    for source in (about, policy, terms):
        page = Page(source)
        assert not any(tag in ('script', 'form', 'iframe') for tag, _ in page.tags)
        assert not any(attrs.get('http-equiv', '').lower() == 'refresh' for _, attrs in page.tags)
        assert 'Andrzej Marczewski' in source
    assert LIVE + '/privacy.html' in Page(about).links
    assert './' in Page(about).links
    assert 'about.html' in Page(welcome).links
    assert LIVE + '/privacy.html' in Page(welcome).links
    for source in (about, welcome, policy):
        assert LIVE + '/terms.html' in Page(source).links
    assert LIVE + '/privacy.html' in Page(terms).links
    assert {'privacy', 'remove'} <= Page(policy).ids
    assert '<h1 id="privacy">Privacy policy</h1>' in policy
    assert '<h1 id="terms">Terms of use</h1>' in terms
    assert 'By using Today you agree' not in policy
    for path, source in (('privacy.html',policy), ('terms.html',terms)):
        assert ('link', {'rel':'canonical','href':LIVE+'/'+path}) in Page(source).tags
        assert './'+path in (ROOT / 'sw.js').read_text().splitlines()[1]
    for scope in ('calendar.calendarlist.readonly', 'calendar.events.readonly'):
        assert scope in policy and scope in (ROOT / 'api.php').read_text()
    for disclosure in ('encrypts', 'HttpOnly', 'does not separately encrypt', 'hosting provider', 'AI providers', 'Limited Use', 'Healthchecks.io', 'Open-Meteo', 'Google Account connections'):
        assert disclosure in policy
    assert json.loads((ROOT / 'manifest.webmanifest').read_text())['start_url'] == './'
    print('PASS unauthenticated HTTP pages, no scripts or redirects, links, scope disclosure and unchanged app entry point')
