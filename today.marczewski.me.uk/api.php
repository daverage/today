<?php
declare(strict_types=1);
ini_set('display_errors','0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: private, no-store, max-age=0');
header('X-Content-Type-Options: nosniff');
header('Cross-Origin-Resource-Policy: same-origin');
function stop(int $status,string $message): never {
    http_response_code($status);
    echo json_encode(['error'=>$message]); exit;
}
$alerts=dirname(__DIR__).'/today-private/alerts-lib.php';
if(is_file($alerts))require $alerts;else $alerts=null;
function deviceHash():string{
    $id=get('alert')['id']??null;
    return $id?hash('sha256',$id):'';
}
// An alert problem must never stop the display itself from working.
function alerting(callable $work):void{
    global $alerts;
    if(!$alerts)return;
    try{$work();}catch(Throwable $e){error_log('Today alerts: '.$e->getMessage());}
}
function reconnect():never{
    global $action;
    if($action==='sync')alerting(function(){if($hash=deviceHash())alertSignedOut($hash);});
    stop(401,'Reconnect Google Calendar in settings.');
}
function google(string $url,array $options): array {
    $curl=curl_init($url);
    curl_setopt_array($curl,$options+[CURLOPT_RETURNTRANSFER=>true,CURLOPT_CONNECTTIMEOUT=>5,CURLOPT_TIMEOUT=>12]);
    $raw=curl_exec($curl);
    $code=curl_getinfo($curl,CURLINFO_RESPONSE_CODE);
    if($code!==200)throw new RuntimeException('Google request failed', $code);
    return json_decode($raw,true,512,JSON_THROW_ON_ERROR);
}
function enc(string $s): string {return rtrim(strtr(base64_encode($s),'+/','-_'),'=');}
function snapshot(string $calendar): array {
    $start=new DateTimeImmutable('today',new DateTimeZone('UTC'));
    $from=$start->modify('-1 day'); $until=$start->modify('+16 days');
    $args=['singleEvents'=>'true','orderBy'=>'startTime','maxResults'=>2500,
        'timeMin'=>$from->format(DATE_ATOM),'timeMax'=>$until->format(DATE_ATOM),
        'fields'=>'nextPageToken,items(status,summary,description,start,end)'];
    $url='https://www.googleapis.com/calendar/v3/calendars/'.rawurlencode($calendar).'/events?';
    $rows=[];
    do {
        $page=readGoogle($url.http_build_query($args));
        if(!is_array($page['items']??null))throw new RuntimeException();
        foreach($page['items'] as $event){
            if(($event['status']??'')==='cancelled')continue;
            $all=isset($event['start']['date']);$field=$all?'date':'dateTime';
            $times=[];
            foreach(['start','end'] as $part){
                if(empty($event[$part][$field]))throw new RuntimeException();
                $times[]=(new DateTimeImmutable($event[$part][$field],new DateTimeZone('UTC')))->getTimestamp()*1000;
            }
            $note=preg_replace('~<br\s*/?>|</(?:div|li|p)>~i',"\n",$event['description']??'');
            $note=trim(html_entity_decode(strip_tags($note),ENT_QUOTES|ENT_HTML5,'UTF-8'));
            $rows[]=[$times[0],$times[1],$all,$event['summary']??'Appointment',$note];
        }
        $args['pageToken']=$page['nextPageToken']??'';
    }while($args['pageToken']!=='');
    return ['rows'=>$rows,'from'=>$from->getTimestamp()*1000,'until'=>$until->getTimestamp()*1000,'read'=>time()*1000];
}
const HOME='https://today.marczewski.me.uk';
const CALLBACK=HOME.'/callback.php';
const PERMS='https://www.googleapis.com/auth/calendar.calendarlist.readonly https://www.googleapis.com/auth/calendar.events.readonly';
header("Content-Security-Policy: default-src 'none'; frame-ancestors 'none'");
header('Referrer-Policy: no-referrer');
function go(string $target):never {header('Location: '.$target,true,303);exit;}
function cookieName(string $k):string{return '__Host-today-'.$k;}
function drop(string $k):void{
    setcookie(cookieName($k),'',['path'=>'/','secure'=>true,'httponly'=>true,'samesite'=>'Lax','expires'=>1]);
    unset($_COOKIE[cookieName($k)]);
}
function clearLogin():void{foreach(['flow','auth','access'] as $k)drop($k);}
function put(string $k,array $v,int $life):void{
    global $key;
    $expires=time()+$life;
    $nonce=random_bytes(24);
    $value=base64_encode($nonce.sodium_crypto_secretbox(json_encode([$k,$expires,$v],JSON_THROW_ON_ERROR),$nonce,$key));
    if(strlen($value)>3940)throw new RuntimeException('Cookie size');
    setcookie(cookieName($k),$value,['expires'=>$expires,'path'=>'/','secure'=>true,'httponly'=>true,'samesite'=>'Lax']);
    $_COOKIE[cookieName($k)]=$value;
}
function get(string $k):array{
    global $key;
    $raw=base64_decode($_COOKIE[cookieName($k)]??'',true);
    if(!$raw||strlen($raw)<41)return [];
    $plain=sodium_crypto_secretbox_open(substr($raw,24),substr($raw,0,24),$key);
    if(!$plain)return [];
    [$tag,$until,$value]=json_decode($plain,true,512,JSON_THROW_ON_ERROR);
    return $tag===$k && $until>time()?$value:[];
}
function exchange(array $fields):array{
    global $client;
    return google('https://oauth2.googleapis.com/token',[CURLOPT_POST=>true,CURLOPT_POSTFIELDS=>http_build_query($fields+[
        'client_id'=>$client['client_id'],'client_secret'=>$client['client_secret']])]);
}
function access(array $tokens,string $id):void{
    put('access',['id'=>$id,'token'=>$tokens['access_token']],max(1,(int)$tokens['expires_in']-90));
}
function readGoogle(string $url):array{
    global $session;
    $a=get('access');
    for($attempt=0;$attempt<2;$attempt++){
        if(($a['id']??null)!==$session['id']){
            try{$fresh=exchange(['grant_type'=>'refresh_token','refresh_token'=>$session['refresh']]);}
            catch(RuntimeException $e){
                if($e->getCode()===400)reconnect();
                throw $e;
            }
            if(isset($fresh['refresh_token']))$session['refresh']=$fresh['refresh_token'];
            put('auth',$session,180*86400);
            access($fresh,$session['id']);$a=get('access');
        }
        try{return google($url,[CURLOPT_HTTPHEADER=>['Authorization: Bearer '.$a['token']]]);}
        catch(RuntimeException $e){if($e->getCode()!==401)throw $e;$a=[];}
    }
    reconnect();
}
function calendars():array{
    $params=['minAccessRole'=>'reader','showHidden'=>'true','maxResults'=>250,'fields'=>'nextPageToken,items(id,summary,summaryOverride,primary)'];
    $list=[];
    do{
        $page=readGoogle('https://www.googleapis.com/calendar/v3/users/me/calendarList?'.http_build_query($params));
        foreach($page['items']??[] as $c){
            $list[]=['id'=>$c['id'],'name'=>$c['summaryOverride']??$c['summary']??$c['id'],'primary'=>!empty($c['primary'])];
        }
        $params['pageToken']=$page['nextPageToken']??'';
    }while($params['pageToken']!=='');
    return $list;
}
function reply(array $value):never{echo json_encode($value,JSON_THROW_ON_ERROR);exit;}
$callback=defined('TODAY_RETURN');
try{
    if(!$callback){
        if($_SERVER['REQUEST_METHOD']!=='POST'||($_SERVER['HTTP_ORIGIN']??'')!==HOME||($_SERVER['HTTP_X_TODAY']??'')!=='2')stop(403,'Open Today on its own site.');
        $action=$_GET['action']??'';
    }
    $path=dirname(__DIR__).'/today-private/google-client.json';
    if(!$callback&&$action==='logout'&&!is_readable($path)){clearLogin();reply(['ok'=>true]);}
    if(!is_readable($path)||!extension_loaded('sodium')||!extension_loaded('curl'))stop(503,'Google sign-in needs to be configured by the site owner.');
    $client=json_decode(file_get_contents($path),true,512,JSON_THROW_ON_ERROR)['web']??[];
    if(empty($client['client_id'])||empty($client['client_secret']))stop(503,'A Google web client is required.');
    $key=hash_hkdf('sha256',$client['client_secret'],32,'Today cookie v2');
    if($callback){
        $flow=get('flow');drop('flow');
        if(!$flow||!hash_equals($flow['state'],(string)($_GET['state']??'')))go('/#session');
        if(empty($_GET['code']))go('/#cancelled');
        $tokens=exchange(['grant_type'=>'authorization_code','code'=>$_GET['code'],'redirect_uri'=>CALLBACK,'code_verifier'=>$flow['verifier']]);
        if(empty($tokens['refresh_token'])||array_diff(explode(' ',PERMS),explode(' ',$tokens['scope']??'')))go('/#permissions');
        $session=['id'=>enc(random_bytes(20)),'refresh'=>$tokens['refresh_token']];
        access($tokens,$session['id']);
        put('auth',$session,900);
        go('/#choose');
    }
    if($action==='start'){
        $verifier=enc(random_bytes(48));$state=enc(random_bytes(32));
        clearLogin();put('flow',compact('state','verifier'),600);
        reply(['url'=>'https://accounts.google.com/o/oauth2/v2/auth?'.http_build_query([
          'response_type'=>'code','client_id'=>$client['client_id'],'redirect_uri'=>CALLBACK,
          'scope'=>PERMS,'access_type'=>'offline','prompt'=>'select_account consent','state'=>$state,
          'code_challenge'=>enc(hash('sha256',$verifier,true)),'code_challenge_method'=>'S256'])]);
    }
    if($action==='logout'){
        alerting(function(){if(($hash=deviceHash())&&alertReady())alertLocked(fn()=>alertDelete($hash));});
        drop('alert');clearLogin();reply(['ok'=>true]);
    }
    $session=get('auth');
    if(!$session){
        if($action==='sync')reconnect();
        stop(401,'Connect your Google Calendar again.');
    }
    if($action==='list' && !isset($session['calendar'])){
        $view=$alerts?alertView(deviceHash()?:str_repeat('0',64)):['available'=>false,'email'=>''];
        reply(['id'=>$session['id'],'items'=>calendars(),'alerts'=>$view['available'],'email'=>$view['email']]);
    }
    if(!hash_equals($session['id'],$_SERVER['HTTP_X_DISPLAY']??''))stop(409,'This display has changed.');
    if($action==='choose'&&!isset($session['calendar'])){
        $wanted=json_decode(file_get_contents('php://input'),true)['calendar']??null;
        foreach(calendars() as $cal){
            if($cal['id']!==$wanted)continue;
            $data=snapshot($wanted);
            $session['calendar']=$wanted;
            put('auth',$session,180*86400);
            reply($data+['name'=>$cal['name']]);
        }
        stop(400,'Choose a calendar from this account.');
    }
    if($action==='sync'&&isset($session['calendar'])){
        $data=snapshot($session['calendar']);
        alerting(function(){
            if(($hash=deviceHash())&&alertSeen($hash))put('alert',get('alert'),180*86400);
        });
        reply($data);
    }
    if($action==='alerts'&&isset($session['calendar'])){
        if(!$alerts)reply(['available'=>false,'email'=>'','confirmed'=>false,'hours'=>3]);
        reply(alertView(deviceHash()?:str_repeat('0',64)));
    }
    if($action==='alert-save'&&isset($session['calendar'])){
        if(!$alerts)stop(400,'Email alerts are not available just now.');
        $in=json_decode(file_get_contents('php://input'),true);
        if(!get('alert'))put('alert',['id'=>enc(random_bytes(20))],180*86400);
        $problem=alertSave(deviceHash(),(string)($in['email']??''),(int)($in['hours']??3),(string)($in['name']??''));
        if($problem!==null)stop(400,$problem);
        reply(alertView(deviceHash()));
    }
    stop(400,'Please choose a calendar again.');
}catch(Throwable $e){
    if($callback)go('/#failed');
    stop(502,in_array($e->getCode(),[403,404])?'Check Calendar access and permissions.':'Calendar unavailable. Try again shortly.');
}
