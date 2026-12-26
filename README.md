# Today

A full-screen clock and today's plans, in large readable text, from one Google Calendar. Made to be left running on a tablet or spare phone, so anyone can see at a glance what day it is and what is happening.

**Live at [today.marczewski.me.uk](https://today.marczewski.me.uk/)**

![Today on a tablet: the time, the date and a list of the day's appointments](docs/display.png)

| Black on white | Yellow on black | First visit |
|---|---|---|
| ![Black on white colours on a phone](docs/display-light.png) | ![Yellow on black colours on a phone](docs/display-contrast.png) | ![The Connect Google Calendar screen](docs/welcome.png) |

*Screenshots use made-up appointments.*

## What it does

- Large clock, weekday, date and time of day
- Marks what is on now and next, and shows tomorrow once today is finished
- Dims at night
- Keeps a name, message and phone number on screen, if added
- Can trigger an email if the display stops updating, through a free Healthchecks.io account
- Today's appointments with their notes, all-day events first
- When the list is too long for the screen, the next appointment is pinned to the top and finished ones can be hidden
- Checks for calendar changes every 30 seconds while on screen
- Keeps working from the last saved copy (about two weeks of events) if the connection drops
- Keeps the screen awake where the browser allows it
- Installs to the Home Screen as an app

## Using it

1. Open the site on the device that will be the display. For full screen, add it to the Home Screen first and open it from there.
2. Choose **Connect Google Calendar** and allow both read-only permissions.
3. Pick a calendar and choose **Show this calendar**.

The person looking at the screen never has to press anything.

**To open settings, tap the time five times quickly.** From there you can add the on-screen contact details and a check-in link, or change the clock (12 or 24 hour), text size, what happens to past appointments, colours, the calendar or account, or sign out and clear the display.

> Use a trusted device. Anyone who can see or touch the display can read its saved events. A calendar shared to hold only what should be shown works best.

### An email if the display stops

A closed page cannot send an email, so an outside service watches for silence:

1. Tap **Open Healthchecks.io** in settings and create a separate check for each display. Reusing a URL lets one healthy display mask another going offline. Set its period to 10 minutes and its grace time to how long to wait before emailing, such as 3 hours.
2. Add the email address to notify there.
3. Copy the check's ping link into Today's settings and choose **Save and test link**.

Automatic check-ins run about every five minutes after a successful calendar sync. The page must be visible with settings closed, the independent clock must tick, and the displayed date, time and plans area must pass the browser checks. The manual test sends a real ping immediately. These checks cannot detect a faulty physical screen.

The link belongs to this browser and calendar session. Switching accounts or calendars, signing out or resetting a mismatched session clears it. Pause the old check in Healthchecks.io if you no longer want alerts. **Upgrading from v5 requires adding the link again** because the old link had no session identifier. If it is closed, hidden, offline, switched off or signed out of Google, the calls stop and Healthchecks.io sends the email.

## Privacy

- Access is read-only. Today cannot change your calendar.
- The app saves nothing about you on the server. Events pass through the server to your device and are saved only in that browser.
- Google tokens and the chosen calendar are kept in encrypted, HttpOnly cookies, lasting up to 180 days from renewal.
- A check-in link, if added, is saved only in that browser, which contacts Healthchecks.io directly.
- Signing out removes the saved copy from that device. To revoke access everywhere, remove Today in your [Google Account connections](https://myaccount.google.com/connections).

The full policy and terms of use are in [privacy.html](today.marczewski.me.uk/privacy.html).

## How it works

Plain HTML, CSS and JavaScript with a small PHP back end. No framework, no build step, no dependencies.

```
today.marczewski.me.uk/   the public web folder
  index.html, style.css   the page
  display.js              clock and appointment layout
  app.js                  settings, sync, sign-in and wake lock
  sw.js                   offline cache
  api.php                 Google sign-in and calendar reading
  callback.php            where Google returns after sign-in
  privacy.html            privacy policy and terms of use
today-private/            sits beside the web folder, never inside it
  google-client.json      your Google sign-in details, never committed
docs/                     screenshots for this page
```

It needs PHP, so it cannot run on a static host such as GitHub Pages.

## Hosting it

You need PHP 8.1 or later with cURL and Sodium, HTTPS, and a Google Cloud project with the Calendar API enabled and a **Web application** OAuth client.

[START-HERE.md](START-HERE.md) has the full steps: registering with Google, uploading, testing and publishing.

To run it on your own domain, change `HOME` at the top of `api.php`, the matching redirect URI in Google Cloud, and the name, domain and details in `privacy.html`.

Put your `google-client.json` in `today-private/` on the server. **Never commit it.** `.gitignore` blocks it here.

### Moving from server email alerts

Earlier versions kept alert records on the server. After uploading this one, remove the `watch.php` cron job, then delete `alert.php` from the web folder and `alerts-lib.php`, `watch.php`, `alerts-config.json` and the `alerts/` folder from `today-private/`. Anyone who used those alerts needs to set up a check-in link.

### Updating

Tap the clock five times. Under **App updates**, choose **Check for updates** to check the deployed site now. Today also checks hourly when visible. Updates download before the display reloads. Save or close settings to allow automatic reload, or choose **Reload now** to discard unsaved changes. Turn off **Reload automatically after updates** and save if you prefer reloading manually. A fresh launch uses the latest installed version either way.

These updates come from the web host. Upload the updated web files first and `sw.js` last. When changing a cached file, raise the cache version in `sw.js` and match the label in `index.html`. An existing v5 display needs its normal automatic update or a reopen online to receive the new controls.

For optional local regression tests, install Python Playwright and Chromium and run `python tests/display-checks.py`. The test uses a temporary site and intercepts Google Calendar and Healthchecks traffic.

## Author

[Andrzej Marczewski](https://github.com/daverage)
