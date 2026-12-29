"""Read-only check of the deployed app shell and PHP entry point. No login or cookies."""
from urllib.request import urlopen
from urllib.error import HTTPError
import json, re, sys

site = (sys.argv[1] if len(sys.argv) > 1 else 'https://today.marczewski.me.uk').rstrip('/')
with urlopen(site+'/',timeout=15) as home:
    version = re.search(r'App updates · (v\d+)',home.read().decode()).group(1)
with urlopen(site+'/sw.js',timeout=15) as sw:
    assert 'today-display-'+version+"'" in sw.read().decode(), 'Mismatched service worker version'
try:
    result=urlopen(site+'/api.php?action=sync',timeout=15)
except HTTPError as error:
    result=error
with result:
    assert result.status==403 and result.headers.get_content_type()=='application/json', (
        'Expected a JSON refusal. Check PHP configuration and logs.',result.status,result.headers.get_content_type())
    assert json.load(result).get('error')=='Open Today on its own site.'
print('PASS',version,'shell and PHP startup. Verify a signed-in calendar separately.')
