<?php
// Confirm or stop email alerts. A button is used so that mail scanners opening links change nothing.
declare(strict_types=1);
ini_set('display_errors','0');
header('Cache-Control: private, no-store');
header('Referrer-Policy: no-referrer');
header('X-Content-Type-Options: nosniff');
header("Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'");
$lib=dirname(__DIR__).'/today-private/alerts-lib.php';
$do=(string)($_GET['do']??'');$hash=(string)($_GET['d']??'');$key=(string)($_GET['k']??'');
$message='This link is no longer valid.';$button='';
if(is_file($lib)&&in_array($do,['confirm','stop'],true)&&preg_match('/^[a-f0-9]{64}$/',$hash)){
    require $lib;
    $record=alertReady()?alertRead($hash):null;
    if($record&&hash_equals($record['key'],$key)){
        if($_SERVER['REQUEST_METHOD']!=='POST'){
            $message=$do==='confirm'?'Email you if this display stops updating?':'Stop emails about this display?';
            $button=$do==='confirm'?'Turn alerts on':'Stop the emails';
        }else{
            alertLocked(function()use($do,$hash){
                if($do==='stop'){alertDelete($hash);return;}
                if($record=alertRead($hash)){$record['confirmed']=true;$record['seen']=time();alertWrite($hash,$record);}
            });
            $message=$do==='confirm'?'Alerts are on. You can close this page.':'Stopped. Your email address has been deleted.';
        }
    }
}
?><!doctype html><html lang="en-GB"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>Email alerts | Today</title>
<style>body{font:19px/1.55 system-ui;color:#102945;max-width:520px;padding:24px;margin:auto}button{font:bold 19px system-ui;background:#00665e;color:#fff;border:0;border-radius:10px;padding:14px 22px}</style>
<h1>Today</h1><p><?=htmlspecialchars($message)?></p>
<?php if($button): ?><form method="post"><button><?=htmlspecialchars($button)?></button></form><?php endif; ?>
</html>
