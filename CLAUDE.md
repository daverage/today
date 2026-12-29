# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Today is a full-screen clock and daily plan display for up to five calendars from one or more Google accounts, left running unattended on a tablet, often for someone who needs large, simple text and never touches it. Plain HTML/CSS/JS plus PHP 8.1+ (cURL, Sodium). No framework, build step or dependencies.

Viewers include people with dyslexia, dementia or other difficulties reading or remembering plans. The display must be understood at a glance and never need a touch: show state by look (one solid block for now, or a tinted block for what comes next when nothing is on, a warm tinted, outlined block when it is about to start, faded and crossed out for finished), not by labels to read, and never make two things compete for attention.

## Commands

Run from the repository root.

```sh
# Syntax check
for f in today.marczewski.me.uk/*.php; do php -l "$f"; done
for f in today.marczewski.me.uk/*.js; do node --check "$f"; done

# Display and check-in tests (needs Python Playwright and Chromium)
python3 tests/display-checks.py  # or one part: checkins, layouts, view, weather, clock, reliability
python3 tests/public-pages.py

# Serve locally
php -S localhost:8000 -t today.marczewski.me.uk
```

Google sign-in and every `api.php` action fail locally, because `api.php` rejects any request whose `Origin` is not `HOME` (the live domain). To work on the display, seed a snapshot in the browser console and reload; the failed sync leaves it in place:

```js
const d=new Date().setHours(0,0,0,0),h=3600000
localStorage.setItem('today.display.2',JSON.stringify({id:'x',name:'Test',snapshot:{
 from:d-24*h,until:d+16*24*h,read:Date.now(),
 rows:[[d+10*h,d+11*h,false,'Dentist','Bring the letter'],[d+34*h,d+35*h,false,'Lunch','']]}}))
```

The service worker also runs on localhost and serves its cached copies first, so unregister it or use "Bypass for network" when editing.

Deployment is a manual upload, `sw.js` last (START-HERE.md).

## Architecture

`today.marczewski.me.uk/` is the web root. `today-private/` is its sibling on the server and must stay outside it; PHP finds it with `dirname(__DIR__).'/today-private/...'`. It holds only `google-client.json`; `.gitignore` ignores everything there except its README.

**Keep calendar contents and credentials out of server storage and logs.** This is a firm requirement and a promise made in the README, `index.html` and `privacy.html`. Events pass through `api.php` to the browser's localStorage. Session state lives in encrypted `__Host-today-*` cookies (`put`/`get` in `api.php`), with a key derived from the OAuth client secret, so rotating the secret signs out every display:

- `flow`: OAuth state and PKCE verifier, 10 minutes
- `auth`: session id, refresh token and chosen calendar IDs (older sessions hold one string); 180 days, renewed whenever the access token is refreshed
- `pending` holds the replacement credentials for 15 minutes. Promote only on activation or a sync matching the saved display ID.
- `access`: short-lived access token per grant, with numbered cookies for additional grants

**Request flow.** `app.js` `call()` POSTs to `api.php?action=start|list|choose|cancel|activate|sync|logout` with `X-Today: 2` and `X-Display: <session id>`. `callback.php` just defines `TODAY_RETURN` and includes `api.php`, which returns to the page with a hash (`#choose`, `#failed`, ...) handled at the end of `app.js`. A session's selection cannot be changed once chosen: switching means full Google consent again, so someone at the tablet cannot browse other calendars. A 409 preserves saved plans and prompts for reconnection. Partial refreshes require X-Partial and preserve the previous rows and timestamps for failed slots. Pause automatic pings on partial refreshes or missing priority titles.

**Snapshot format**, shared by `snapshot()` in `api.php` and `display.js`: `{rows:[[startMs,endMs,allDay,title,note,slot,occurrenceKey]],from,until,read,failed}`. The zero-based slot follows selection order and defaults to zero for older snapshots. Show short labels alongside colours unless the user hides calendar identities. Pair equal start times only when space allows. All-day events are UTC midnights and timed events are real instants; `eventsOn()` compares them differently.

**Front end.** `display.js` loads first and owns rendering; `app.js` uses its globals (`el`, `show`, ...). There are no modules. `tick()` runs every second, but `layout()` rebuilds the list only when the day's data changes, `nextChange` passes, or the viewport changes. Anything new that depends on time must feed into `nextChange`, or into the `key` in `render()` as the stale flag does. The chosen size is a maximum: `layout()` steps `--scale` down until what is on now and next fits whole. When the list overflows, `fitRows()` shortens `main` to end on a whole row and `#more` counts the rest. By default the list cannot be scrolled, so a touch never moves anything; the `scroll` setting allows it, and the list returns to the top after a minute. The viewer must be able to tell when plans are old: `showStale()` says so after five minutes during daytime, allowing extra time for overnight polling, or at once if sign-in is lost (`signInLost`).

Settings are saved as `<select>` **indexes** (`spacing`, `clockStyle`, `focusMode`, `previewDay`, `format`, `size`, `theme`, `past`, `night`, `soon`, `weather`, `unit`, `words`, `clothing`, `scroll`), so reordering options in `index.html` changes the meaning of settings on installed displays; append instead. Theme indexes match `[data-theme]` in `style.css`, which also colours the previews in settings, so every scheme must set every colour. Keep browser zoom available on every screen. At night the light schemes switch to Dark. Contact details have their own key (`today.contact.1`) and survive only a verified same-account reconnect. Signing out removes them.

**Clock.** Digital is index 0 and analogue is index 1. Each display shows one clock. The SVG dial is drawn once and its hands move on minute changes. Keep the five-tap settings target and `displayHealthy()` checks working for either style.

**Calendar polling.** Each slot has a local checkedAt and optional fixed interval. Normal and low-use intervals default by calendar count. The local lowHours window may cross midnight. Equal times disable it. Fixed intervals override the window, and boost only applies in normal hours. Boost is scoped to the approaching event’s slot. Poll only due slots and retain untouched rows, timestamps and failure states. Healthchecks runs separately. Manual refresh checks all. Grant routes in encrypted cookies select an OAuth credential per calendar. Never accept client-supplied calendar IDs during sync.

**Layout.** Sideways, `#side` (clock, weather, contact) is on the left and `#plans` on the right. Upright, `#side` is `display:contents` and everything stacks. All sizes come from the variables at the top of `style.css`, set once per orientation; do not add fixed or one-off viewport sizes. Two or more all-day events share a `.group` row, or take turns in `.turns` when that would overflow, because nobody can scroll to a hidden one.

**Offline cache.** `sw.js` is cache-first over a fixed file list. After changing any listed file, raise `version`, or installed displays never get the change. New app front-end files must be added to `files`. The public OAuth branding homepage `about.html` is intentionally not cached or part of the app shell; it has no scripts. The separate privacy and terms pages are network-first with offline cached fallbacks.

**Check-ins (email if a display stops).** The server must store nothing about users, so there are no server-side alerts. `app.js` `checkIn()` calls a user-supplied Healthchecks.io link (`today.checkin.2` in localStorage) roughly every five minutes, bound to the current display session after a successful sync and a fresh clock tick; Healthchecks.io emails when the calls stop. The link must never be sent to `api.php`. Its host is allowed in the CSP `connect-src` in `index.html`.

**Weather** (`weather.js`, off by default). The browser asks Open-Meteo directly; the place must never be sent to `api.php`. It has its own timer and swallows its own failures, so it cannot affect the clock, plans or check-ins. A reading over two hours old is hidden. Positions: 1 in the plans heading (drops words, then hides, to fit), 2 under the date, 3 beside the clock on upright tablets, otherwise 2. When there is no room, 2 drops the clothing line, then the outlook, and then becomes 1. For analogue clocks use position 3 on upright tablets where possible and position 1 elsewhere. Preserve the saved digital position. Clothing suggestions require 07:00–18:59 local time and enough space in position 2 or 3.

## Conventions

- The live domain is hard-coded in `HOME` (`api.php`), the metadata in `index.html`, `about.html`, `privacy.html` and `terms.html`.
- Insert calendar text with `textContent` (the `text()` helper), never as HTML. The CSP allows only same-origin scripts, so no inline scripts or CDNs.
- Interface text is plain British English; dates use `en-GB`.

