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
function snapshot(array $selection,bool $partial=false,bool $subset=false): array {
    global $sourceDeadline,$session,$grantIndex;
    $start=new DateTimeImmutable('today',new DateTimeZone('UTC'));
    $from=$start->modify('-1 day'); $until=$start->modify('+16 days');
    $args=['singleEvents'=>'true','orderBy'=>'startTime','maxResults'=>2500,
        'timeMin'=>$from->format(DATE_ATOM),'timeMax'=>$until->format(DATE_ATOM),
        'fields'=>'nextPageToken,items(iCalUID,originalStartTime,status,summary,location,description,start,end,attendees(self,responseStatus))'];
    $rows=[];$failed=[];$expired=[];
    // Each source has its own time budget and commits only after its final page.
    foreach($selection as $slot=>$calendar){
        $batch=[];
        $grantIndex=$session['route'][$slot]??0;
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
            if($e->getCode()===401)$expired[]=$slot;
            if(!$partial)throw $e;
            $failed[]=$slot;
        }finally{$sourceDeadline=null;}
    }
    if(!$subset&&count($failed)===count($selection)&&$expired)reconnect();
    if(!$subset&&count($failed)===count($selection))throw new RuntimeException('No calendars available');
    return ['expired'=>$expired,'failed'=>$failed,'rows'=>$rows,'from'=>$from->getTimestamp()*1000,'until'=>$until->getTimestamp()*1000,'read'=>time()*1000];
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
function clearAccess():void{
    foreach(['access','access1','access2','access3','access4'] as $k)if(isset($_COOKIE[cookieName($k)]))drop($k);
}
function clearLogin():void{clearAccess();foreach(['flow','pending','auth'] as $k)drop($k);}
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
// Grant zero is the account just authorised. Older sessions have a single grant.
function grants(array $s):array{
    return $s['grants']??[['owner'=>$s['owner']??'', 'refresh'=>$s['refresh']]];
}
function access(array $tokens,string $id,int $index=0):void{
    put($index?'access'.$index:'access',['id'=>$id,'token'=>$tokens['access_token']],max(1,(int)$tokens['expires_in']-90));
}
function readGoogle(string $url):array{
    global $session,$grantIndex,$sessionCookie,$building,$renew;
    $i=$grantIndex??0;
    $cache=$i?'access'.$i:'access';
    $a=get($cache);
    for($attempt=0;$attempt<2;$attempt++){
        if(($a['id']??null)!==$session['id']){
            $grant=grants($session)[$i];
            try{$fresh=exchange(['grant_type'=>'refresh_token','refresh_token'=>$grant['refresh']]);}
            catch(RuntimeException $e){
                if($e->getCode()===400)throw new RuntimeException('Reconnect',401);
                throw $e;
            }
            if(isset($fresh['refresh_token'])){
                if(isset($session['grants']))$session['grants'][$i]['refresh']=$fresh['refresh_token'];
                else $session['refresh']=$fresh['refresh_token'];
            }
            if(!$building){
                if($sessionCookie==='pending')put('pending',$session,900);
                else $renew=true;
            }
            access($fresh,$session['id'],$i);$a=get($cache);
        }
        try{return google($url,[CURLOPT_HTTPHEADER=>['Authorization: Bearer '.$a['token']]]);}
        catch(RuntimeException $e){if($e->getCode()!==401)throw $e;$a=[];}
    }
    throw new RuntimeException('Reconnect',401);
}
function sameAccount(array $a,array $b):bool{
    return !empty($a['owner'])&&hash_equals($a['owner'],$b['owner']??'');
}
// Only allow prior calendars by slot in this display. New IDs must pass selection().
function combine(array $active,array $fresh,array $input,array $ids,array $names):array{
    $order=$input['order']??array_fill(0,count($ids),null);
    if(!is_array($order)||array_values($order)!==$order||count($order)>5)stop(400,'Choose up to five calendars.');
    $oldIds=(array)($active['calendar']??[]);
    $accounts=grants($fresh);$old=$active?grants($active):[];
    $routes=[];$final=[];$labels=[];$slots=[];$mapping=[];$n=0;
    $continuing=$active&&sameAccount($accounts[0],$old[0]);
    foreach($order as $slot){
        if($slot===null){
            if(!isset($ids[$n]))stop(400,'Invalid calendar selection.');
            $id=$ids[$n];$labels[]=$names[$n++];$routes[]=0;
            $prior=array_search($id,$oldIds,true);
            $slots[]=$prior!==false&&sameAccount($accounts[0],$old[$active['route'][$prior]??0])?$prior:null;
        }else{
            if(!is_int($slot)||!isset($oldIds[$slot])||!hash_equals($active['id'],$input['previous']??''))stop(409,'Reopen this display.');
            $id=$oldIds[$slot];$index=$active['route'][$slot]??0;
            if(!isset($mapping[$index])){
                if(sameAccount($accounts[0],$old[$index]))stop(400,'Choose this calendar from the signed-in account.');
                $mapping[$index]=count($accounts);$accounts[]=$old[$index];
            }
            $routes[]=$mapping[$index];$slots[]=$slot;$labels[]=null;
            if($index===0)$continuing=true;
        }
        if(in_array($id,$final,true))stop(400,'That calendar is already selected. Choose it only once.');
        $final[]=$id;
    }
    if(!$final)stop(400,'Keep at least one calendar.');
    if(!$ids){
        array_shift($accounts);
        foreach($routes as $i=>$route)$routes[$i]=$route-1;
        $continuing=true;
    }
    if($n!==count($ids))stop(400,'Check the selected calendars.');
    return [['id'=>$fresh['id'],'grants'=>$accounts,'route'=>$routes,'calendar'=>$final],$labels,$slots,$continuing];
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
$building=false;$renew=false;$grantIndex=0;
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
        clearAccess();access($tokens,$session['id']);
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
    }elseif(in_array($action,['activate','sync'],true)&&isset($pending['calendar'])&&hash_equals($pending['id'],$display)){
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
        $matches=[];
        if($active&&hash_equals($active['id'],$display)){
            foreach((array)$active['calendar'] as $slot=>$id){
                if(sameAccount($session,grants($active)[$active['route'][$slot]??0]))
                    $matches[]=['slot'=>$slot,'id'=>in_array($id,array_column($items,'id'),true)?$id:null];
            }
        }
        reply(['id'=>$session['id'],'items'=>$items,'matches'=>$matches]);
    }
    if(!hash_equals($session['id'],$_SERVER['HTTP_X_DISPLAY']??''))stop(409,'This display has changed.');
    if($action==='choose'){
        $input=json_decode(file_get_contents('php://input'),true);
        if(isset($session['calendar']))stop(400,'Please sign in again to change your selection.');
        $removeOnly=is_array($input)&&($input['calendars']??null)===[]&&!empty($input['stage'])&&!empty($input['order']);
        $choice=$removeOnly?[[],[]]:(is_array($input)?selection($input):[]);
        if(!$choice)stop(400,'Choose at least one calendar from the signed-in account.');
        [$ids,$names]=$choice;
        [$session,$names,$slots,$same]=combine($active,$session,$input,$ids,$names);
        // A retry may have a different grant order. Never reuse those access tokens.
        if($removeOnly)clearAccess();
        else for($i=1;$i<5;$i++)if(isset($_COOKIE[cookieName('access'.$i)]))drop('access'.$i);
        $building=true;
        $data=snapshot($session['calendar']);
        $staged=!empty($input['stage']);
        put($staged?'pending':'auth',$session,$staged?900:180*86400);
        if(!$staged)drop('pending');
        reply($data+['sameOwner'=>$same,'priorSlots'=>$slots,'name'=>$names[0],'names'=>$names]);
    }
    if($action==='activate'&&isset($session['calendar']))reply(['ok'=>true]);
    if($action==='sync'&&isset($session['calendar'])){
        $all=(array)$session['calendar'];
        $partial=($_SERVER['HTTP_X_PARTIAL']??'')==='1';
        $slots=json_decode(file_get_contents('php://input'),true)['slots']??array_keys($all);
        if(!is_array($slots)||!$slots||count($slots)>5)stop(400,'Invalid calendar list.');
        $requested=[];
        foreach($slots as $slot){
            if(!is_int($slot)||!isset($all[$slot])||isset($requested[$slot]))stop(400,'Unknown calendar.');
            $requested[$slot]=$all[$slot];
        }
        $subset=count($requested)<count($all);
        if($subset&&!$partial)stop(400,'Partial refresh not supported.');
        $result=snapshot($requested,$partial,$subset);
        if($renew)put('auth',$session,180*86400);
        reply($result+['checked'=>array_keys($requested)]);
    }
    stop(400,'Please choose a calendar again.');
}catch(Throwable $e){
    if($callback)go('/#failed');
    if($building)clearAccess();
    if($e->getCode()===401)reconnect();
    stop(502,in_array($e->getCode(),[403,404])?'Check Calendar access and permissions.':'Calendar unavailable. Try again shortly.');
}
