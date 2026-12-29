"""Run the real PHP routes with a local fake Google transport and synthetic credentials."""
import http.client, json, os, pathlib, shlex, socket, subprocess, tempfile, time
from http.cookies import SimpleCookie
from urllib.parse import parse_qs, urlsplit

source = (pathlib.Path(__file__).resolve().parents[1]/'today.marczewski.me.uk/api.php').read_text()
mock = r"""
const CURLOPT_POST=1, CURLOPT_POSTFIELDS=2, CURLOPT_HTTPHEADER=3;
function google(string $url,array $options):array{
 if(strpos($url,'oauth2.googleapis.com')!==false){
    parse_str($options[CURLOPT_POSTFIELDS],$fields);
    $who=$fields['refresh_token']??$fields['code'];
    if($who==='fake'&&file_exists(__DIR__.'/expired'))throw new RuntimeException('Expired',400);
    return ['refresh_token'=>$who,'access_token'=>$who,'expires_in'=>3600,'scope'=>PERMS];
 }
 $who=substr($options[CURLOPT_HTTPHEADER][0],strlen('Authorization: Bearer '));
 if(strpos($url,'calendarList')!==false)
    return ['items'=>$who==='fake'?[['id'=>'A','primary'=>true],['id'=>'B'],['id'=>'C']]:[['id'=>$who,'primary'=>true]]];
 if(($who!=='fake'&&!strpos($url,'/'.$who.'/'))||($who==='fake'&&!preg_match('~/[ABC]/events~',$url)))throw new RuntimeException('Wrong grant');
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
def sign_in(cancel=False,who='fake'):
    state=parse_qs(urlsplit(request('start')['url']).query)['state'][0]
    path=request('?state='+state+('' if cancel else '&code='+who),code=303)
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
            assert request('activate',old)['ok']
            assert len(request('sync',old)['rows'])==3
            sign_in(True)
            assert request('activate',old)['ok']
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
            for count,who in enumerate(['D','E','F','G'],start=1):
                prior=new
                new=sign_in(who=who)
                assert not request('list',prior)['matches']
                add={'calendars':[who],'previous':prior,'order':list(range(count))+[None],'stage':True}
                request('choose',new,dict(add,previous='wrong'),409)
                result=request('choose',new,add)
                assert result['names']==[None]*count+[who]
                assert len(request('sync',new)['rows'])==count+1
            subset=request('sync',new,{'slots':[1,4]})
            assert subset['checked']==[1,4] and [row[5] for row in subset['rows']]==[1,4]
            request('sync',new,{'slots':[0,0]},400)
            request('sync',new,{'slots':[5]},400)
            extra=sign_in(who='H')
            request('choose',extra,{'previous':new,'calendars':['H'],'order':[0,1,2,3,4,None]},400)
            request('cancel',extra)
            assert len(request('sync',new)['rows'])==5
            (site/'expired').touch()
            for k in list(cookies):
                if 'access' in k:del cookies[k]
            result=request('sync',new)
            assert result['expired']==[0] and len(result['rows'])==4
            (site/'expired').unlink()
            edit=sign_in()
            assert request('list',new)['matches']==[{'slot':0,'id':'A'}]
            request('choose',edit,{'previous':new,'order':[None,2],'calendars':['A'],'stage':True})
            assert len(request('sync',edit)['rows'])==2
            remove=sign_in()
            request('choose',remove,{'previous':edit,'order':[1],'calendars':[],'stage':True})
            assert len(request('sync',remove)['rows'])==1
            request('logout')
            request('sync',new,code=401)
            print('PASS OAuth staging, cancellation, invalid selections, pagination, isolated failure, handover and logout')
        finally:server.terminate()
