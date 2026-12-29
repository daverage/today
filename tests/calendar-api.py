"""Run the real PHP routes with a local fake Google transport and synthetic credentials."""
import http.client, json, os, pathlib, shlex, socket, subprocess, tempfile, time
from http.cookies import SimpleCookie
from urllib.parse import parse_qs, urlsplit

source = (pathlib.Path(__file__).resolve().parents[1]/'today.marczewski.me.uk/api.php').read_text()
mock = r"""
const CURLOPT_POST=1, CURLOPT_POSTFIELDS=2, CURLOPT_HTTPHEADER=3;
function google(string $url,array $options):array{
 if(strpos($url,'oauth2.googleapis.com')!==false)
    return ['refresh_token'=>'fake','access_token'=>'fake','expires_in'=>3600,'scope'=>PERMS];
 if(strpos($url,'calendarList')!==false)
    return ['items'=>[['id'=>'A','primary'=>true],['id'=>'B'],['id'=>'C']]];
 if(!isset($GLOBALS['sourceDeadline']))throw new RuntimeException('Missing timeout');
 if(file_exists(__DIR__.'/fail')&&strpos($url,'/B/')!==false&&strpos($url,'pageToken=second')!==false)
    throw new RuntimeException('Revoked share',403);
 $event=['start'=>['date'=>'2026-12-30'],'end'=>['date'=>'2026-12-31'],'iCalUID'=>'shared'];
 if(strpos($url,'pageToken=second')!==false)return ['items'=>[$event+['status'=>'cancelled']]];
 return ['items'=>[$event,$event+['attendees'=>[['self'=>true,'responseStatus'=>'declined']]]],'nextPageToken'=>'second'];
}
"""
source=source[:source.index('function google(')]+mock+source[source.index('function enc('):]
source=source.replace("||!extension_loaded('curl')",'')
cookies={}
def request(action,display='',body=None,code=200,partial=True):
    conn=http.client.HTTPConnection('127.0.0.1',port,timeout=5)
    headers={'Origin':'https://today.marczewski.me.uk','X-Today':'2','X-Display':display,
             'Cookie':'; '.join(k+'='+v for k,v in cookies.items())}
    if partial: headers['X-Partial']='1'
    callback=action.startswith('?')
    conn.request('GET' if callback else 'POST','/callback.php'+action if callback else '/api.php?action='+action,
                 json.dumps(body or {}),headers)
    res=conn.getresponse()
    data=res.read()
    assert res.status==code,(action,res.status,data)
    for k,v in res.getheaders():
        if k.lower()=='set-cookie':
            for key,item in SimpleCookie(v).items():
                if item.value=='deleted':cookies.pop(key,None)
                else:cookies[key]=item.value
    conn.close()
    return res.getheader('Location') if callback else json.loads(data)
def sign_in(cancel=False):
    state=parse_qs(urlsplit(request('start')['url']).query)['state'][0]
    path=request('?state='+state+('' if cancel else '&code=fake'),code=303)
    assert path==('/#cancelled' if cancel else '/#choose')
    if not cancel:return request('list')['id']

with tempfile.TemporaryDirectory() as folder:
    root=pathlib.Path(folder)
    private=root/'today-private'
    private.mkdir()
    (private/'google-client.json').write_text(json.dumps({'web':{'client_id':'test','client_secret':'example'}}))
    site=root/'web'
    site.mkdir()
    (site/'api.php').write_text(source)
    (site/'callback.php').write_text("<?php define('TODAY_RETURN',true);require 'api.php';")
    with socket.socket() as sock:
        sock.bind(('127.0.0.1',0))
        port=sock.getsockname()[1]
    php=shlex.split(os.getenv('PHP','php'))
    with subprocess.Popen(php+['-S','127.0.0.1:'+str(port)],cwd=site,stderr=subprocess.DEVNULL) as server:
        try:
            for _ in range(50):
                try:request('sync',code=401);break
                except ConnectionRefusedError:time.sleep(.04)
            old=sign_in()
            for ids in [[],['A','A'],['Z'],[1],list('ABCDEF')]:
                request('choose',old,{'calendars':ids},400)
            plans=request('choose',old,{'calendars':['A','B','C'],'stage':True})
            assert len(plans['rows'])==3 and plans['rows'][0][6]==plans['rows'][1][6]!='shared'
            assert len(request('sync',old)['rows'])==3
            sign_in(True)
            assert len(request('sync',old)['rows'])==3
            new=sign_in()
            (site/'fail').touch()
            request('choose',new,{'calendars':['B'],'stage':True},502)
            partial=request('sync',old)
            assert partial['failed']==[1] and [r[5] for r in partial['rows']]==[0,2]
            request('sync',old,code=502,partial=False)
            assert request('choose',new,{'calendars':['A'],'stage':True})['sameOwner']
            assert request('sync',old)['failed']==[1]
            assert len(request('sync',new)['rows'])==1
            request('sync',old,code=409)
            request('logout')
            request('sync',new,code=401)
            print('PASS OAuth staging, cancellation, invalid selections, pagination, isolated failure, handover and logout')
        finally:server.terminate()
