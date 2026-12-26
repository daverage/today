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
- Optionally emails a carer if the display stops updating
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

**To open settings, tap the time five times quickly.** From there you can add the on-screen contact details and email alerts, or change the clock (12 or 24 hour), text size, what happens to past appointments, colours, the calendar or account, or sign out and clear the display.

> Use a trusted device. Anyone who can see or touch the display can read its saved events. A calendar shared to hold only what should be shown works best.

## Privacy

- Access is read-only. Today cannot change your calendar.
- No copy of your events is kept on the server. Events pass through the server to your device and are saved only in that browser.
- Google tokens and the chosen calendar are kept in encrypted, HttpOnly cookies, lasting up to 180 days from renewal.
- If email alerts are turned on, the server stores the email address, calendar name and last check-in time until they are turned off.
- Signing out removes the saved copy from that device. To revoke access everywhere, remove Today in your [Google Account connections](https://myaccount.google.com/connections).

The full policy is in [privacy.html](today.marczewski.me.uk/privacy.html).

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
  alert.php               confirm or stop email alerts
today-private/            sits beside the web folder, never inside it
  alerts-lib.php          email alerts
  watch.php               cron job that spots silent displays
docs/                     screenshots for this page
```

It needs PHP, so it cannot run on a static host such as GitHub Pages.

## Hosting it

You need PHP 8.1 or later with cURL and Sodium, HTTPS, and a Google Cloud project with the Calendar API enabled and a **Web application** OAuth client.

[START-HERE.md](START-HERE.md) has the full steps: registering with Google, uploading, testing and publishing.

To run it on your own domain, change `HOME` at the top of `api.php`, the matching redirect URI in Google Cloud, and the name, domain and details in `privacy.html`.

Put your `google-client.json` in `today-private/` on the server. **Never commit it.** `.gitignore` blocks it here.

### Email alerts

Upload `alerts-lib.php` and `watch.php` to `today-private/`, which PHP must be able to write to (it creates `alerts/` there). Add a cron job every 15 minutes:

```
*/15 * * * * php /full/path/to/today-private/watch.php
```

The email option stays hidden until the job has run within the last hour. Mail is sent with PHP `mail()` from `today@marczewski.me.uk`. To change that, add `today-private/alerts-config.json` containing `{"from":"you@example.com"}`.

When you change a cached file, raise `version` in `sw.js` so that installed displays pick up the new one.

## Author

[Andrzej Marczewski](https://github.com/daverage)
