<?php
// Email alerts for the person who manages a display. Shared by api.php, alert.php and watch.php.
// One small JSON file per display in today-private/alerts/. Calendar events are never stored.
declare(strict_types=1);

const ALERT_HOURS=[1,3,12,24];
const ALERT_HEARTBEAT=300;          // seconds between writes of "last seen"
const ALERT_CRON_STALE=3600;        // alerts are not offered unless watch.php has run this recently
const ALERT_CRON_GAP=1800;          // after a gap this long, give displays a chance to check in first
const ALERT_UNCONFIRMED=172800;     // unconfirmed addresses are deleted after two days
const ALERT_UNUSED=180*86400;

function alertDir():string{return __DIR__.'/alerts';}
function alertSite():string{return defined('HOME')?HOME:'https://today.marczewski.me.uk';}
function alertReady():bool{
    $dir=alertDir();
    if(!is_dir($dir))@mkdir($dir,0700,true);
    return is_dir($dir)&&is_writable($dir);
}
function alertAvailable():bool{
    clearstatcache();
    $run=alertDir().'/last-run';
    return alertReady()&&is_file($run)&&time()-filemtime($run)<ALERT_CRON_STALE;
}
function alertLocked(callable $work){
    $lock=fopen(alertDir().'/lock','c');
    if(!$lock||!flock($lock,LOCK_EX))throw new RuntimeException('Alert lock');
    try{return $work();}finally{flock($lock,LOCK_UN);fclose($lock);}
}
function alertFile(string $hash):string{return alertDir().'/d-'.$hash.'.json';}
function alertRead(string $hash):?array{
    $raw=@file_get_contents(alertFile($hash));
    $record=$raw===false?null:json_decode($raw,true);
    return is_array($record)?$record:null;
}
function alertWrite(string $hash,array $record):void{
    $tmp=alertFile($hash).'.tmp';
    if(file_put_contents($tmp,json_encode($record,JSON_THROW_ON_ERROR))===false||!rename($tmp,alertFile($hash)))
        throw new RuntimeException('Alert write');
}
function alertDelete(string $hash):void{@unlink(alertFile($hash));}
function alertClean(string $text):string{
    return mb_substr(trim(preg_replace('/[\x00-\x1F\x7F]+/u',' ',$text)??''),0,80);
}
function alertMail(string $to,string $subject,string $body,string $hash='',string $key=''):bool{
    $config=json_decode((string)@file_get_contents(__DIR__.'/alerts-config.json'),true);
    $from=$config['from']??'today@marczewski.me.uk';
    if($hash!=='')$body.="\n\nTo stop these emails:\n".alertSite()."/alert.php?do=stop&d=$hash&k=$key";
    return mail($to,$subject,$body."\n",['From'=>"Today <$from>",'Content-Type'=>'text/plain; charset=UTF-8',
        'Content-Transfer-Encoding'=>'8bit','Auto-Submitted'=>'auto-generated']);
}
function alertName(array $record):string{
    return $record['name']!==''?'the Today display showing "'.$record['name'].'"':'your Today display';
}
// Limits confirmation emails so the form cannot be used to pester people.
function alertMayInvite(string $hash,string $email):bool{
    $path=alertDir().'/invites.json';
    $all=json_decode((string)@file_get_contents($path),true)?:[];
    $all=array_values(array_filter($all,fn($i)=>$i[0]>time()-86400));
    $who=hash('sha256',strtolower($email));
    $count=fn($n,$v)=>count(array_filter($all,fn($i)=>$i[$n]===$v));
    if(count($all)>=100||$count(1,$hash)>=3||$count(2,$who)>=3)return false;
    $all[]=[time(),$hash,$who];
    file_put_contents($path,json_encode($all));
    return true;
}
function alertView(string $hash):array{
    $record=alertRead($hash);
    return ['available'=>alertAvailable(),'email'=>$record['email']??'',
        'confirmed'=>$record['confirmed']??false,'hours'=>$record['hours']??3];
}
// Returns an error message, or null when saved.
function alertSave(string $hash,string $email,int $hours,string $name):?string{
    $email=trim($email);
    if($email===''){if(alertReady())alertLocked(fn()=>alertDelete($hash));return null;}
    if(!alertAvailable())return 'Email alerts are not available just now.';
    if(strlen($email)>254||!filter_var($email,FILTER_VALIDATE_EMAIL))return 'Check the email address.';
    if(!in_array($hours,ALERT_HOURS,true))$hours=3;
    return alertLocked(function()use($hash,$email,$hours,$name){
        $old=alertRead($hash);
        $same=$old&&strcasecmp($old['email'],$email)===0;
        $record=['email'=>$email,'hours'=>$hours,'name'=>alertClean($name),'seen'=>time(),'problem'=>null,
            'confirmed'=>$same&&$old['confirmed'],'key'=>$same?$old['key']:bin2hex(random_bytes(24)),'created'=>time()];
        if(!$record['confirmed']){
            if(!alertMayInvite($hash,$email))return 'Too many confirmation emails today. Try again tomorrow.';
            $link=alertSite()."/alert.php?do=confirm&d=$hash&k=".$record['key'];
            if(!alertMail($email,'Confirm your Today alerts',
                "Someone asked for this address to be told if a Today calendar display stops updating.\n\nTo turn the alerts on, open this link within two days:\n$link\n\nIf this was not you, do nothing. No more emails will be sent."))
                return 'The confirmation email could not be sent. Try again later.';
        }
        alertWrite($hash,$record);
        return null;
    });
}
// The display has just synced successfully. Returns true when the record was written.
function alertSeen(string $hash):bool{
    $record=alertRead($hash);
    if(!$record||($record['problem']===null&&time()-$record['seen']<ALERT_HEARTBEAT))return false;
    return alertLocked(function()use($hash){
        $record=alertRead($hash);
        if(!$record)return false;
        if($record['problem']!==null&&$record['confirmed'])
            alertMail($record['email'],'Today is updating again',
                'Good news: '.alertName($record).' is checking the calendar again. You do not need to do anything.',$hash,$record['key']);
        $record['problem']=null;$record['seen']=time();
        alertWrite($hash,$record);
        return true;
    });
}
// Google has refused this display, so only the manager can fix it.
function alertSignedOut(string $hash):void{
    if(!alertRead($hash))return;
    alertLocked(function()use($hash){
        $record=alertRead($hash);
        if(!$record||!$record['confirmed']||$record['problem']==='signin')return;
        if(alertMail($record['email'],'Today needs you to sign in again',
            'Google sign-in has ended for '.alertName($record).".\n\nThe screen still shows the last saved plans, so new or changed appointments will be missing.\n\nOn the display, tap the time five times, choose \"Change calendar or Google account\" and sign in again.",$hash,$record['key'])){
            $record['problem']='signin';
            alertWrite($hash,$record);
        }
    });
}
// Run by watch.php from cron.
function alertSweep():void{
    if(!alertReady())throw new RuntimeException('today-private/alerts is not writable');
    alertLocked(function(){
        clearstatcache();
        $run=alertDir().'/last-run';
        $gap=is_file($run)?time()-filemtime($run):PHP_INT_MAX;
        touch($run);
        foreach(glob(alertDir().'/d-*.json')?:[] as $path){
            $hash=substr(basename($path,'.json'),2);
            $record=alertRead($hash);
            if(!$record)continue;
            if(!$record['confirmed']){
                if(time()-$record['created']>ALERT_UNCONFIRMED)alertDelete($hash);
                continue;
            }
            if(time()-$record['seen']>ALERT_UNUSED){alertDelete($hash);continue;}
            if($gap>ALERT_CRON_GAP||$record['problem']!==null||time()-$record['seen']<$record['hours']*3600)continue;
            $hours=(int)floor((time()-$record['seen'])/3600);
            if(alertMail($record['email'],'Today has stopped updating',
                ucfirst(alertName($record))." has not checked in for about $hours ".($hours===1?'hour':'hours').".\n\nIts plans may be out of date. Please check that it is switched on, charging, connected to the internet and showing Today.",$hash,$record['key'])){
                $record['problem']='silent';
                alertWrite($hash,$record);
            }
        }
    });
}
