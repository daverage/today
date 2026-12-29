# Setting up Today

**Setting up a family tablet?** [Connect a calendar](README.md#set-up-a-display) and [prepare the tablet](#4-prepare-the-tablet). You can use the hosted app without setting up a server.

**Hosting your own copy?** Use HTTPS and a supported PHP release with cURL and Sodium (minimum PHP 8.1). The examples below use today.marczewski.me.uk. For another domain, change `HOME` in `api.php`, the Google redirect URI, and the links and operator details in `index.html`, `about.html`, `privacy.html` and `terms.html`.

## 1. Register the site once

1. Go to [Google Cloud](https://console.cloud.google.com/). Select a dedicated project for Today and enable the [Google Calendar API](https://console.cloud.google.com/apis/library/calendar-json.googleapis.com).
2. Open [Google Auth Platform](https://console.cloud.google.com/auth/overview). Configure the app name Today, a monitored support email and developer contact. Choose External as the audience. Add your own Google account under Test users first.
3. Use the public app homepage https://today.marczewski.me.uk/about.html, privacy policy https://today.marczewski.me.uk/privacy.html and terms of service https://today.marczewski.me.uk/terms.html. Add the authorised domain marczewski.me.uk and verify the root domain in Search Console using a DNS TXT record and the project owner account. Review the supplied public privacy text before launch, including the named operator, your contact details and actual hosting and logging practices.
4. Under Data Access request just these two scopes.

       https://www.googleapis.com/auth/calendar.calendarlist.readonly
       https://www.googleapis.com/auth/calendar.events.readonly

   The first lists subscribed calendars so visitors can choose. The second reads titles, dates, times, places, descriptions, event identifiers, original recurrence times and invitation replies (to leave out declined events) to display today and cache upcoming days. The API permission covers calendars the visitor can read. The app only requests event lists for the selected calendars (up to five from one account). Shared calendars must be in their list and grant access to event details.
5. In [Clients](https://console.cloud.google.com/auth/clients), create a Web application OAuth client. Use the following exact authorised redirect URI with no trailing slash.

       https://today.marczewski.me.uk/callback.php

   This is a server flow. No JavaScript origin is needed. Download the client JSON at creation, rename it google-client.json and keep it private. A service account key or a Desktop client will not work. Do not send credentials in chat.

## 2. Upload

Keep the two folders side by side. Only the web folder is public.

```text
today-private/
  google-client.json
today.marczewski.me.uk/
  index.html
  api.php
  callback.php
  ...other public files
```

The repository includes both folders. A deployment ZIP with `index.html` at its root contains just the public files. Leave an existing private client file in place.

- Back up the current release privately. Extract locally. Use SFTP, FTPS or your host's secure file manager. Do not put the ZIP in public_html.
- Place google-client.json inside the existing today-private folder. Ensure PHP can read it and other hosting users cannot. The app needs no database.
- Upload the contents of today.marczewski.me.uk into the matching existing public folder. Include .htaccess on Apache or LiteSpeed if permitted, or set equivalent headers via the host. Upload api.php before the other public files and sw.js last. Turn off public PHP error display in the subdomain settings. Run `python tests/check-deployment.py` after upload. This checks the app version and the expected JSON refusal for an unauthenticated GET. It cannot confirm Google access. Do not nest the folders. Ensure index.html is the default and PHP runs on the server. The About page is static and does not require sign-in or JavaScript. Verify about.html, privacy.html and terms.html open directly in a fresh browser before resubmitting branding verification.
- Serve over HTTPS only. Disable CDN caching of PHP, query-string logging for callback.php where possible, analytics, third-party scripts and script rewriting on this subdomain. Never log request cookies or token payloads. Preserve POST Origin, X-Today and X-Display headers. Apply reasonable traffic limits at the hosting layer. Purge stale site files from the CDN. Reload existing displays online.

## 3. Test, then publish

1. Open the homepage in a normal browser. Choose Connect Google Calendar, select a test account, approve both permissions, choose one to five calendars and press Show plans. No visitor needs a Cloud project or an access code.
2. Try another account in a separate browser profile. Test simultaneous events on two shared calendars, cancelled consent, editing an event, a reload after an hour, and a reload without Wi-Fi. Wait for Offline app ready before going offline. While visible, Today checks every two minutes by day, every 15 minutes overnight (five with check-ins), and every 30 seconds in the 15 minutes before a timed event. Choose Check calendar now to test immediately. A failed calendar retains its own last copy. Confirm a second calendar can still refresh. The clock uses the device time zone.
3. Tap the time five times quickly to open settings. Open Advanced settings to change calendars or sign out. Changing calendars requires fresh consent. Cancel sign-in or choose Keep previous plans to check that the original display and monitoring survive. A replacement picker returns to the old display after three idle minutes. Completing the change clears the monitoring link. Contact details and preferences are cleared unless the primary account matches. Sign out and clear this display removes this browser's copy. Google itself may still be signed in. Use a dedicated tablet account with only the intended shared calendar where possible. Anyone with physical access can read saved events.
4. On iOS and Android, test from the installed Home Screen app separately. Browser and installed app storage can differ. If Google opens another browser and the callback reports an expired session, use the same normal browser tab to connect and run the display there. Do not assume installed iPad sign-in or wake lock works until tested on that device.
5. Before a general release switch the External audience to In production and complete Google's sensitive scope verification. Prepare a video showing the consent flow, calendar picker, event display and deletion. Explain the two scopes as above. Testing-mode calendar refresh tokens expire after seven days. Reconnect test devices after production approval. Google or a Workspace administrator may still limit or revoke access.
6. Monitor Calendar API quota as the audience grows. An always-on display with no appointments or monitoring checks roughly 486 times per day. Each check makes at least one event request per selected calendar. Approaching events, monitored nights, manual checks and reconnects increase that number. For larger deployments consider notification-driven updates and throttling. This version does not run a background sync service.

## 4. Prepare the tablet

- Keep it plugged in and connected to Wi-Fi.
- Try both orientations from the seat where the display will be read. Turn the tablet sideways for a separate plans panel or upright for a longer list.
- Tap the clock five times quickly. In **Clock and colours**, choose **Digital** or **Analogue** and press **Save**. Check the next appointment is easy to read.
- For a quieter display choose **Now and next only**. To keep a full list without crossed-out rows, choose **All of today** and **Always hide** under **Finished appointments**.
- Turn off automatic locking. On an iPad use Settings, Display & Brightness, Auto-Lock, Never. On Android set the longest screen timeout, or use Stay awake in Developer options. Do this even if Today reports an active wake lock: Home Screen apps on older iPadOS versions, reportedly before 18.4, could still go to sleep.
- To stop someone leaving Today by accident, use Guided Access on an iPad (Settings, Accessibility) or app pinning on Android. In Guided Access, check that its own Display Auto-Lock is also set to Never.
- Add your name in Advanced settings, so the screen can say who to ask if it stops updating.

## Troubleshooting

- **No clothing suggestion?** Check **Advanced settings → Weather**. Suggestions appear only from 7am until 7pm, when conditions warrant one and room allows. The compact forecast in the plans heading has no clothing line. For the fuller landscape view use a digital clock with weather under the date.
- **An edit is missing?** Check the calendar name, last successful sync and device time zone. Choose **Check calendar now**. An offline display can show only previously saved plans.
- **Display asleep after a restart?** Reopen Today from the Home Screen and check the device’s automatic lock settings. Today cannot guarantee automatic launch after a restart.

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

