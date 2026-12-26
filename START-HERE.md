# Today 2.0 • Public Google Calendar edition

Built for https://today.marczewski.me.uk/ on PHP 8.1+ with cURL and Sodium. Use a currently supported PHP version. The public folder and the private folder are siblings, as in your FTP view. This release replaces the v1 access-code system. It does not automatically transfer pairings or cached events. Keep the Android app available until the new display is working.

## 1. Register the site once

1. Go to [Google Cloud](https://console.cloud.google.com/). Select a dedicated project for Today and enable the [Google Calendar API](https://console.cloud.google.com/apis/library/calendar-json.googleapis.com).
2. Open [Google Auth Platform](https://console.cloud.google.com/auth/overview). Configure the app name Today, a monitored support email and developer contact. Choose External as the audience. Add your own Google account under Test users first.
3. Use the homepage https://today.marczewski.me.uk/ and privacy policy https://today.marczewski.me.uk/privacy.html. Add the authorised domain marczewski.me.uk and verify ownership in Search Console. Review the supplied public privacy text before launch, including the named operator, your contact details and actual hosting and logging practices.
4. Under Data Access request just these two scopes.

       https://www.googleapis.com/auth/calendar.calendarlist.readonly
       https://www.googleapis.com/auth/calendar.events.readonly

   The first lists subscribed calendars so visitors can choose. The second reads titles, dates, times and descriptions to display today and cache upcoming days. The API permission covers calendars the visitor can read. The app only requests event lists for the selected calendar. Shared calendars must be in their list and grant access to event details.
5. In [Clients](https://console.cloud.google.com/auth/clients), create a Web application OAuth client. Use the following exact authorised redirect URI with no trailing slash.

       https://today.marczewski.me.uk/callback.php

   This is a server flow. No JavaScript origin is needed. Download the client JSON at creation, rename it google-client.json and keep it private. A service account key or a Desktop client will not work. Do not send credentials in chat.

## 2. Upload

- Back up the current release privately. Extract locally. Use SFTP, FTPS or your host's secure file manager. Do not put the ZIP in public_html.
- Place google-client.json inside the existing today-private folder. Ensure PHP can read it and other hosting users cannot. The app needs no database. Email alerts need today-private to be writable by PHP.
- For email alerts, also upload alerts-lib.php and watch.php into today-private, and run `php /full/path/to/today-private/watch.php` from cron every 15 minutes. Check that PHP mail() delivers, and set up SPF and DKIM for the sending domain.
- Upload the contents of today.marczewski.me.uk into the matching existing public folder. Include .htaccess on Apache or LiteSpeed if permitted, or set equivalent headers via the host. Upload sw.js last. Do not nest the folders. Ensure index.html is the default and PHP runs on the server.
- Serve over HTTPS only. Disable CDN caching of PHP, query-string logging for callback.php where possible, analytics, third-party scripts and script rewriting on this subdomain. Never log request cookies or token payloads. Preserve POST Origin, X-Today and X-Display headers. Apply reasonable traffic limits at the hosting layer. Purge stale site files from the CDN. Reload existing displays online.
- The old private files are ignored. Retire the old service account grant and keys once no other installation uses them. Do not replace the new api.php with the v1 path fix.

## 3. Test, then publish

1. Open the homepage in a normal browser. Choose Connect Google Calendar, select a test account, approve both permissions, choose the calendar and press Show this calendar. No visitor needs a Cloud project or an access code.
2. Try another account in a separate browser profile. Test shared calendars, cancelled consent, editing an event, a reload after an hour, and a reload without Wi-Fi. Wait for Offline app ready before going offline. Changes are checked every 30 seconds while visible. A failed refresh retains the last snapshot. The clock uses the device time zone.
3. Tap the time five times quickly to open settings. Changing account or calendar clears the display and starts fresh consent so a visitor cannot simply browse other calendars from a previously configured tablet. A cancelled switch requires reconnecting. Sign out and clear this display removes this browser's copy. Google itself may still be signed in. Use a dedicated tablet account with only the intended shared calendar where possible. Anyone with physical access can read saved events.
4. On iOS and Android, test from the installed Home Screen app separately. Browser and installed app storage can differ. If Google opens another browser and the callback reports an expired session, use the same normal browser tab to connect and run the display there. Do not assume installed iPad sign-in or wake lock works until tested on that device.
5. Before a general release switch the External audience to In production and complete Google's sensitive scope verification. Prepare a video showing the consent flow, calendar picker, event display and deletion. Explain the two scopes as above. Testing-mode calendar refresh tokens expire after seven days. Reconnect test devices after production approval. Google or a Workspace administrator may still limit or revoke access.
6. Monitor Calendar API quota as the audience grows. An always-on display checks about 2,880 times per day. For larger deployments consider notification-driven updates and throttling. This version does not run a background sync service.

## Troubleshooting

- redirect_uri_mismatch means the authorised redirect URI or client is wrong. Check the exact host and callback.php path.
- Session expired usually means a missing secure cookie, a browser change or waiting longer than ten minutes. Complete calendar selection within 15 minutes of consent.
- Google sign-in needs configuration means check the private file path, PHP extensions and open_basedir restrictions.
- On a connection error check API enablement, both permissions, outbound HTTPS, cookies, server time and the site's PHP error log. Private files must stay outside the document root.
- Sign-out requires connectivity. Offline, clear this site's data on the device. Revoking the grant in Google Account connections stops future refreshes but does not delete saved offline copies.
- Rotating your OAuth client secret invalidates Today cookies. Existing displays will need to reconnect. Google credentials are stored as encrypted HttpOnly cookies. The displayed calendar snapshot stays in browser storage. The app does not store a central user database.

## Google documentation

- https://developers.google.com/identity/protocols/oauth2/web-server
- https://developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification
- https://developers.google.com/workspace/calendar/api/auth
