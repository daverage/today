# Today

A full-screen clock and today's plans, in large readable text, from one Google Calendar. Made to be left running on a tablet or spare phone, so anyone can see at a glance what day it is and what is happening.

**Live at [today.marczewski.me.uk](https://today.marczewski.me.uk/)**

![Today on a tablet: the time, the date and a list of the day's appointments](docs/display.png)

| Black on white | Yellow on black | First visit |
|---|---|---|
| ![Black on white colours on a phone](docs/display-light.png) | ![Yellow on black colours on a phone](docs/display-contrast.png) | ![The Connect Google Calendar screen](docs/welcome.png) |

*Screenshots use made-up appointments.*

## What it does

- Large clock, weekday and date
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

**To open settings, tap the time five times quickly.** From there you can change the clock (12 or 24 hour), text size, what happens to past appointments, colours, the calendar or account, or sign out and clear the display.

> Use a trusted device. Anyone who can see or touch the display can read its saved events. A calendar shared to hold only what should be shown works best.

## Privacy

- Access is read-only. Today cannot change your calendar.
- There is no database. Events pass through the server to your device and are saved only in that browser.
- Google tokens and the chosen calendar are kept in encrypted, HttpOnly cookies, lasting up to 180 days from renewal.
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
today-private/            sits beside the web folder, never inside it
docs/                     screenshots for this page
```

It needs PHP, so it cannot run on a static host such as GitHub Pages.

## Hosting it

You need PHP 8.1 or later with cURL and Sodium, HTTPS, and a Google Cloud project with the Calendar API enabled and a **Web application** OAuth client.

[START-HERE.md](START-HERE.md) has the full steps: registering with Google, uploading, testing and publishing.

To run it on your own domain, change `HOME` at the top of `api.php`, the matching redirect URI in Google Cloud, and the name, domain and details in `privacy.html`.

Put your `google-client.json` in `today-private/` on the server. **Never commit it.** `.gitignore` blocks it here.

When you change a cached file, raise `version` in `sw.js` so that installed displays pick up the new one.

## Author

[Andrzej Marczewski](https://github.com/daverage)
