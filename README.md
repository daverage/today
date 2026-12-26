# Today

A full-screen clock and today's plans, in large readable text, from one Google Calendar. Made to be left running on a tablet or spare phone, so anyone can see at a glance what day it is and what is happening.

**Live at [today.marczewski.me.uk](https://today.marczewski.me.uk/)**

![Today on a tablet: the time, the date and a list of the day's appointments](docs/display.png)

| Black on white | Yellow on black | First visit |
|---|---|---|
| ![Black on white colours on a phone](docs/display-light.png) | ![Yellow on black colours on a phone](docs/display-contrast.png) | ![The Connect Google Calendar screen](docs/welcome.png) |

*Screenshots use made-up appointments.*

## What it does

- Large digital clock, analogue clock or both, with weekday, date and time of day. In settings, choose **Clock style**. The 12/24-hour setting controls digital times and appointments. With an analogue clock, weather moves beside the dial on upright tablets if it fits, or beside the plans heading. Switching back to digital restores your weather position.
- Needs no reading of labels: what is on now is one solid block of colour, or if nothing is on, what comes next is highlighted. The next appointment gets a warm tint and an outline, with the word Soon, 15 minutes before (adjustable). What is finished is faded, crossed out and moved to the bottom. Notes expand into spare space. Tomorrow is hidden by default and can be shown under its own heading after today’s timed plans finish. Now and next only hides finished and later plans and shows all-day items when no timed plans remain.
- Optional weather, with what to expect for the rest of the day, such as "Rain from 1:00 pm". It can sit beside Today's plans, under the date, or beside the clock on an upright tablet, with optional clothing suggestions
- Text is as large as you choose, easing down only when what is on now and next would not fit
- Dims at night
- Keeps a name, message and phone number on screen, if added
- Can alert you by email through Healthchecks.io if the display stops checking in
- Today's appointments with their places and notes, shown for what is on now, next and all day. Declined invitations are left out, and long notes and links are trimmed
- One or two all-day events come first, then what is on now and next. Three or more share one block. If they cannot all fit, they take turns in one row, eight seconds each
- Nothing needs a touch, and touching moves nothing. Scrolling the plans can be turned on in settings; the list returns to the top after a minute. When the day is too full for the screen, a line says how many appointments are still to come
- Sideways, the clock, date, weather and contact details are on the left and the plans fill the right. Upright, they are stacked. Text sizes follow the screen
- Checks for changes on opening, returning to the display and reconnecting. While visible, checks every two minutes from 6am to 9pm and every 15 minutes overnight (five with check-ins). In the 15 minutes before a saved timed appointment it checks every 30 seconds, even at night.
- Keeps working from the last saved copy (about two weeks of events) if the connection drops, and shows when plans were last updated after five minutes without a successful daytime sync. Overnight the warning allows for the longer interval. Temporary failures retry with increasing delays up to 15 minutes. If Google revokes access, reconnect in settings.
- Keeps the screen awake where the browser allows it
- Installs to the Home Screen as an app

## Using it

1. Open the site on the device that will be the display. For full screen, add it to the Home Screen first and open it from there.
2. Choose **Connect Google Calendar** and allow both read-only permissions.
3. Pick a calendar and choose **Show this calendar**.

Keep the device plugged in and turn off its automatic lock. [START-HERE.md](START-HERE.md#4-prepare-the-tablet) has the steps.

The person looking at the screen never has to press anything.

**To open settings, tap the time five times quickly.** With a keyboard, press S five times quickly. The display summary shows calendar freshness, offline coverage, wake lock and check-in configuration. Use **Check calendar now** for a manual refresh. Choose the clock format, text size, colours and appointment options here.

**Advanced settings** contains weather, email alerts, calendar selection, sign-out, app controls and contact details. A contact photo is optional. It is cropped and stored in this browser only. Replace or remove it manually when it changes. Settings close after three minutes without a touch, and unsaved changes are lost.

> Use a trusted device. Anyone who can see or touch the display can read its saved events. A calendar shared to hold only what should be shown works best.

### An email if the display stops

A closed page cannot send an email, so an outside service watches for silence:

1. Tap **Open Healthchecks.io** under **Advanced settings** and create a separate check for each display. Reusing a URL lets one healthy display mask another going offline. Set its period to 10 minutes and its grace time to how long to wait before emailing, such as 3 hours.
2. Add the email address to notify there.
3. Copy the check's ping link into Today's settings and choose **Save and test link**.

Automatic check-ins run about every five minutes after a successful calendar sync. The page must be visible with settings closed, the independent clock must tick, and the displayed date, time and plans area must pass the browser checks. The manual test sends a real ping immediately. These checks cannot detect a faulty physical screen.

If the page closes, the device goes offline or Google Calendar stops syncing, check-ins stop. Healthchecks.io emails you once the check is overdue and the grace period has passed.

The link belongs to this browser and calendar session. Switching accounts or calendars, signing out or resetting a mismatched session clears it. Pause the check in Healthchecks.io if you no longer want alerts.

## Privacy

- Weather, if turned on, comes straight from [Open-Meteo](https://open-meteo.com/) to the browser. The chosen place never goes to the Today server. Open-Meteo's free service is for non-commercial use.
- Access is read-only. Today cannot change your calendar.
- The app saves nothing about you on the server. Events pass through the server to your device and are saved only in that browser.
- Google tokens and the chosen calendar are kept in encrypted, HttpOnly cookies, lasting up to 180 days from renewal.
- A check-in link, if added, is saved only in that browser, which contacts Healthchecks.io directly.
- Signing out removes the saved copy from that device. To revoke access everywhere, remove Today in your [Google Account connections](https://myaccount.google.com/connections).

The public [About page](https://today.marczewski.me.uk/about.html) explains the app and Google Calendar permissions without requiring sign-in. The full policy and terms of use are in [privacy.html](today.marczewski.me.uk/privacy.html).

## How it works

Plain HTML, CSS and JavaScript with a small PHP back end. No framework, no build step, no dependencies.

```
today.marczewski.me.uk/   the public web folder
  index.html, style.css   the page
  display.js              clock and appointment layout
  weather.js              optional weather
  app.js                  settings, sync, sign-in and wake lock
  sw.js                   offline cache
  api.php                 Google sign-in and calendar reading
  callback.php            where Google returns after sign-in
  about.html              public app information and Google permissions
  privacy.html            privacy policy and terms of use
today-private/            sits beside the web folder, never inside it
  google-client.json      your Google sign-in details, never committed
docs/                     screenshots for this page
```

It needs PHP, so it cannot run on a static host such as GitHub Pages.

## Hosting it

You need PHP 8.1 or later with cURL and Sodium, HTTPS, and a Google Cloud project with the Calendar API enabled and a **Web application** OAuth client.

[START-HERE.md](START-HERE.md) has the full steps: registering with Google, uploading, testing and publishing.

To run it on your own domain, change `HOME` at the top of `api.php`, the matching redirect URI in Google Cloud, and the name, domain and details in `about.html` and `privacy.html`.

Put your `google-client.json` in `today-private/` on the server. **Never commit it.** `.gitignore` blocks it here.

### Local tests

For optional local regression tests, install Python Playwright and Chromium and run `python tests/display-checks.py`. The test uses a temporary site and intercepts Google Calendar, Healthchecks and Open-Meteo traffic.

## Author

[Andrzej Marczewski](https://github.com/daverage)
