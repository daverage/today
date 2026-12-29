<?php
declare(strict_types=1);
ini_set('display_errors','0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: private, no-store, max-age=0');
header('X-Content-Type-Options: nosniff');
header('Cross-Origin-Resource-Policy: same-origin');
function stop(int $status,string $message): void {
    http_response_code($status);
    echo json_encode(['error'=>$message]); exit;
}
function reconnect():void{
    stop(401,'Reconnect Google Calendar in settings.');
}
function google(string $url,array $options): array {
    global $sourceDeadline;
    $remaining=isset($sourceDeadline)?(int)(1000*($sourceDeadline-microtime(true))):12000;
    if($remaining<1)throw new RuntimeException('Calendar timeout');
    $curl=curl_init($url);
    curl_setopt_array($curl,$options+[CURLOPT_RETURNTRANSFER=>true,CURLOPT_CONNECTTIMEOUT=>5,CURLOPT_TIMEOUT_MS=>min(12000,$remaining)]);
    $raw=curl_exec($curl);
    $code=curl_getinfo($curl,CURLINFO_RESPONSE_CODE);
    if($code!==200)throw new RuntimeException('Google request failed', $code);
    return json_decode($raw,true,512,JSON_THROW_ON_ERROR);
}
function enc(string $s): string {return rtrim(strtr(base64_encode($s),'+/','-_'),'=');}
function declined(array $event): bool {
    foreach($event['attendees']??[] as $person){
        if(!empty($person['self']))return ($person['responseStatus']??'')==='declined';
    }
    return false;
}
// Where it is, then the description without links or video-call joining details.
function note(array $event): string {
    $text=preg_replace('~<br\s*/?>|</(?:div|li|p)>~i',"\n",$event['description']??'');
    $text=html_entity_decode(strip_tags($text),ENT_QUOTES|ENT_HTML5,'UTF-8');
    $text=preg_replace(['/-::~:~.*::~:~::-/s','/_{20,}.*_{20,}/s'],'',$text);
    $text=preg_replace('~<?\bhttps?://\S+~i','',($event['location']??'')."\n".$text);
    $text=trim(preg_replace('/\s*\n\s*/',"\n",$text));
    if(preg_match('/^.{300}/us',$text,$start)&&$start[0]!==$text)$text=preg_replace('/\s+\S*$/u','',$start[0]).'…';
    return $text;
}
// Keep the choice in the encrypted session. Sync never takes IDs from the browser.
function selection(array $input):array{
    $ids=$input['calendars']??[$input['calendar']??null];
    if(!is_array($ids)||!$ids||count($ids)>5||array_values($ids)!==$ids)return [];
    foreach($ids as $id)if(!is_string($id)||$id==='')return [];
    if(count(array_unique($ids))!==count($ids))return [];
    $available=array_column(calendars(),'name','id');
    $names=[];
    foreach($ids as $id){
        if(!isset($available[$id]))return [];
        $names[]=$available[$id];
    }
    return [$ids,$names];
}
function snapshot(array $selection,bool $partial=false): array {
    global $sourceDeadline;
    $start=new DateTimeImmutable('today',new DateTimeZone('UTC'));
    $from=$start->modify('-1 day'); $until=$start->modify('+16 days');
    $args=['singleEvents'=>'true','orderBy'=>'startTime','maxResults'=>2500,
        'timeMin'=>$from->format(DATE_ATOM),'timeMax'=>$until->format(DATE_ATOM),
        'fields'=>'nextPageToken,items(iCalUID,originalStartTime,status,summary,location,description,start,end,attendees(self,responseStatus))'];
    $rows=[];$failed=[];
    // Each source has its own time budget and commits only after its final page.
    foreach($selection as $slot=>$calendar){
        $batch=[];
        $sourceDeadline=microtime(true)+min(12,22/count($selection));
        try{
            $url='https://www.googleapis.com/calendar/v3/calendars/'.rawurlencode($calendar).'/events?';
            unset($args['pageToken']);
            do {
                $page=readGoogle($url.http_build_query($args));
                if(!is_array($page['items']??null)||microtime(true)>$sourceDeadline)throw new RuntimeException();
                foreach($page['items'] as $event){
                    if(($event['status']??'')==='cancelled'||declined($event))continue;
                    $all=isset($event['start']['date']);$field=$all?'date':'dateTime';
                    $times=[];
                    foreach(['start','end'] as $part){
                        if(empty($event[$part][$field]))throw new RuntimeException();
                        $times[]=(new DateTimeImmutable($event[$part][$field],new DateTimeZone('UTC')))->getTimestamp()*1000;
                    }
                    if($times[1]<$times[0]||!is_string($event['summary']??''))throw new RuntimeException();
                    $uid=$event['iCalUID']??'';
                    $origin=$event['originalStartTime']??[];
                    $occurrence=$origin['dateTime']??$origin['date']??'';
                    $identity=$uid===''?'':hash_hmac('sha256',json_encode([$uid,$occurrence],JSON_THROW_ON_ERROR),$GLOBALS['key']);
                    $batch[]=[$times[0],$times[1],$all,$event['summary']??'Appointment',note($event),$slot,$identity];
                }
                $args['pageToken']=$page['nextPageToken']??'';
            }while($args['pageToken']!=='');
            foreach($batch as $row)$rows[]=$row;
        }catch(Throwable $e){
            if(!$partial)throw $e;
            $failed[]=$slot;
        }finally{$sourceDeadline=null;}
    }
    if(count($failed)===count($selection))throw new RuntimeException('No calendars available');
    return ['failed'=>$failed,'rows'=>$rows,'from'=>$from->getTimestamp()*1000,'until'=>$until->getTimestamp()*1000,'read'=>time()*1000];
}
const HOME='https://today.marczewski.me.uk';
const CALLBACK=HOME.'/callback.php';
const PERMS='https://www.googleapis.com/auth/calendar.calendarlist.readonly https://www.googleapis.com/auth/calendar.events.readonly';
header("Content-Security-Policy: default-src 'none'; frame-ancestors 'none'");
header('Referrer-Policy: no-referrer');
function go(string $target):void {header('Location: '.$target,true,303);exit;}
function cookieName(string $k):string{return '__Host-today-'.$k;}
function drop(string $k):void{
    setcookie(cookieName($k),'',['path'=>'/','secure'=>true,'httponly'=>true,'samesite'=>'Lax','expires'=>1]);
    unset($_COOKIE[cookieName($k)]);
}
function clearLogin():void{foreach(['flow','pending','auth','access'] as $k)drop($k);}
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
            put($GLOBALS['sessionCookie'],$session,$GLOBALS['sessionCookie']==='pending'?900:180*86400);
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
function reply(array $value):void{echo json_encode($value,JSON_THROW_ON_ERROR);exit;}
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
        put('pending',$session,900);
        go('/#choose');
    }
    // Left over from the email alerts that earlier versions kept on the server.
    if(isset($_COOKIE[cookieName('alert')]))drop('alert');
    if($action==='start'){
        $verifier=enc(random_bytes(48));$state=enc(random_bytes(32));
        drop('pending');put('flow',compact('state','verifier'),600);
        reply(['url'=>'https://accounts.google.com/o/oauth2/v2/auth?'.http_build_query([
          'response_type'=>'code','client_id'=>$client['client_id'],'redirect_uri'=>CALLBACK,
          'scope'=>PERMS,'access_type'=>'offline','prompt'=>'select_account consent','state'=>$state,
          'code_challenge'=>enc(hash('sha256',$verifier,true)),'code_challenge_method'=>'S256'])]);
    }
    if($action==='logout'){clearLogin();reply(['ok'=>true]);}
    $display=$_SERVER['HTTP_X_DISPLAY']??'';
    $pending=get('pending');
    $active=get('auth');
    $sessionCookie='auth';
    if($action==='cancel'){
        if(isset($pending['id'])&&hash_equals($pending['id'],$display))drop('pending');
        reply(['ok'=>true]);
    }
    if($action==='list'||$action==='choose'){
        $sessionCookie='pending';
    }elseif($action==='sync'&&isset($pending['calendar'])&&hash_equals($pending['id'],$display)){
        // A matching sync acknowledges that the browser saved the replacement.
        put('auth',$pending,180*86400);
        drop('pending');
        $active=$pending;
    }
    $session=$sessionCookie==='pending'?$pending:$active;
    if(!$session){
        if($action==='sync')reconnect();
        stop(401,'Connect your Google Calendar again.');
    }
    if($action==='list' && !isset($session['calendar'])){
        $items=calendars();
        foreach($items as $item)if($item['primary']){
            $session['owner']=hash_hmac('sha256',$item['id'],$key);
            put('pending',$session,900);
            break;
        }
        reply(['id'=>$session['id'],'items'=>$items]);
    }
    if(!hash_equals($session['id'],$_SERVER['HTTP_X_DISPLAY']??''))stop(409,'This display has changed.');
    if($action==='choose'){
        $input=json_decode(file_get_contents('php://input'),true);
        if(isset($session['calendar'])&&($input['calendars']??[])!==$session['calendar'])
            stop(400,'Please sign in again to change the selection.');
        $choice=is_array($input)?selection($input):[];
        if(!$choice)stop(400,'Choose one to five different calendars from this account.');
        [$ids,$names]=$choice;
        $data=snapshot($ids);
        $unchanged=isset($active['calendar'])&&(array)$active['calendar']===$ids;
        $session['calendar']=$ids;
        $same=isset($active['owner'],$session['owner'])&&hash_equals($active['owner'],$session['owner']);
        $staged=!empty($input['stage']);
        put($staged?'pending':'auth',$session,$staged?900:180*86400);
        if(!$staged)drop('pending');
        reply($data+['sameOwner'=>$same,'sameSelection'=>$same&&$unchanged,'name'=>$names[0],'names'=>$names]);
    }
    if($action==='sync'&&isset($session['calendar']))reply(snapshot((array)$session['calendar'],($_SERVER['HTTP_X_PARTIAL']??'')==='1'));
    stop(400,'Please choose a calendar again.');
}catch(Throwable $e){
    if($callback)go('/#failed');
    stop(502,in_array($e->getCode(),[403,404])?'Check Calendar access and permissions.':'Calendar unavailable. Try again shortly.');
}
