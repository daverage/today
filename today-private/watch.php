<?php
// Run every 15 minutes from cron:  php /full/path/to/today-private/watch.php
declare(strict_types=1);
if(PHP_SAPI!=='cli'){http_response_code(404);exit;}
require __DIR__.'/alerts-lib.php';
alertSweep();
