# Today

Turn a spare tablet or phone into a large clock and daily planner. Today is for anyone who finds it hard to remember appointments or read a busy schedule, including people with dyslexia or dementia. Family members can edit shared calendars from their own devices. The person looking at Today can see what’s happening without touching the screen.

**[Open Today](https://today.marczewski.me.uk/)** · [About Today](https://today.marczewski.me.uk/about.html) · [Hosting guide](START-HERE.md)

| Digital clock | Analogue clock |
| --- | --- |
| ![Digital time with weather below the date and appointments on the right](docs/display.png) | ![Analogue dial with compact weather beside the plans heading](docs/analogue.png) |

*Both examples show the same fictional appointments.*

## Combining calendars

Each calendar gets a colour in selection order. All six themes have their own five colours. With more than one calendar, each appointment shows a name by default. Choose **Appointments → Calendar names on appointments → Hide names and colours** to remove the badges. Setup and sync warnings still identify each calendar. Under **Advanced settings → Calendar and app**, use short, familiar names such as Home, Work or School. These labels stay on this device. A single calendar keeps the simpler display without labels.

Timed appointments with the same start time appear two across where space allows. Narrow screens stack them. Appointments keep their individual end times and notes. Copies of the same invitation at the same time share one row with all their calendar labels. Unrelated appointments stay separate. If one calendar fails, its saved plans stay visible with a warning while the others refresh. Open settings to see when each calendar last updated.

## Set up a display

1. Choose up to five calendars from one or more Google accounts. Include only what you want visible. If a family member manages a calendar, ask them to share it with your display account, or let them sign in separately on the device.
2. Open [Today](https://today.marczewski.me.uk/) on a trusted device. For full screen, add it to the Home Screen and launch it there before signing in.
3. Select **Connect Google Calendar**, allow both read-only permissions, tick the calendars you want and press **Show plans**. To include another sign-in, choose **Save and add another account** first. Previously selected calendars remain ticked. The limit is five calendars in total.
4. Keep the device plugged in, leave Today open and [check the screen lock settings](START-HERE.md#4-prepare-the-tablet). Restart the device once to check whether you need to reopen Today.

**Hold the clock for a moment** or tap it five times to open settings. With a keyboard, focus the clock and press Enter or press **S** five times. You can also enable a visible Settings button. Press **Save** to keep changes. Settings close after three minutes of inactivity.

## Make the display easy to read

**Quick setup** offers three editable starting points. Simple shows current and next appointments in extra-large text with weather off. Everyday shows today and hides finished events. Family crosses them out and allows a tomorrow preview. Everyday and Family enable compact weather. Choose a place or switch weather off before saving. You can pinch to zoom and choose extra reading space in any preset.

| Setting | What it does |
| --- | --- |
| Clock style | Choose **Digital** (default) or **Analogue**. The 12/24-hour preference applies to digital time and appointment times. |
| Plans to show | **All of today** shows the day’s list. **Now and next only** keeps current appointments and the next start time, including simultaneous events. All-day plans appear when no timed appointments remain. |
| Finished appointments | Hide them when space is tight, always hide them, or show them crossed out. This applies to **All of today**. |
| When today’s appointments end | Stay on today by default. In **All of today**, you can opt into a separate tomorrow section once no timed appointments remain. |
| Mark the next one as Soon | Highlight the next appointment 15 minutes before it starts. Choose a different interval or turn this off. |
| Text, colours and night mode | Pick a maximum text size and one of six colour schemes. Night dimming runs from 9pm to 6am when enabled. |
| Scrolling | Off by default. If enabled, the list returns to the top after a minute. |

The current appointment has a solid background. Notes expand into available space. On busy days Today prioritises current and next appointments and indicates how many more are below. With three or more entries today, the clock gives a little space to the list. Timed appointments come first. Multiple all-day events share one heading and can take turns if space runs out. On crowded screens, all-day reminders move ahead of distant plans, after appointments starting within an hour of the next start time. This does not change when the Soon highlight appears.

**For whoever manages the calendar:** put the most important instruction first in the event description. Today displays the event title, location and notes, but long text may be shortened. Use the appointment time for the action the person needs to take. For example, if a taxi arrives at 10:40 for an 11:00 appointment, a 10:40 event titled *Taxi to physiotherapy* makes the pickup time clear.

[View the first sign-in screen](docs/welcome.png) · [Upright tablet with weather](docs/display-light.png) · [High-contrast phone display](docs/display-contrast.png)

## Advanced settings

- **Who to ask** can show a name, phone number, short note and optional photo. The photo stays in the browser. Replace or remove it manually if it changes.
- **Weather** is optional. Choose a town and temperature unit. A digital display uses your preferred weather position where space allows. An analogue display puts weather beside the dial on upright tablets when it fits, otherwise beside **Today’s plans**. Switching back to digital restores the saved position.
- **Clothing suggestions** appear from 7am until 7pm local time when enabled, relevant to the forecast and there is room. The compact weather beside **Today’s plans** never includes clothing advice. To see it in landscape, choose **Digital** and **Under the date**.
- **Google calendars** at the top of Settings lets you add an account or edit calendars. Sign in to the account you want to edit and untick unwanted calendars. **Advanced settings → Calendar and app** lets you replace all calendars or sign out. The old plans stay saved during sign-in. Select **Keep previous plans** to cancel a change. After a successful change, set up the monitoring link again. When handing the device to someone else, use Sign out and clear this display first. Adding an account to the same display keeps existing contact and display settings.

## Connection and offline use

Open settings to see the last successful sync, offline coverage and wake lock status. **Check calendar now** requests a fresh copy immediately.

Open **Settings → Calendar refresh**. Set normal and low-use intervals. Low-use hours default to 9 pm until 6 am. Choose a different local start and end on each display. For example, choose 19:00 to 06:00 on one tablet and 23:00 to 08:00 on another. Matching times turn low-use hours off. This affects calendar checks only. The clock, saved plans and night dimming keep working as before. A fixed interval for an individual calendar overrides both and skips faster checks. For example, use five minutes for care appointments and 24 hours for birthdays.

| Default | Normal | Low use | Faster checks before appointments |
| --- | --- | --- | --- |
| One calendar | 2 minutes | 15 minutes | On |
| Two to five calendars | 15 minutes | 60 minutes | Off |

During normal hours with faster checks enabled, only a calendar with a timed event in the next 15 minutes is checked every 30 seconds. Each display estimates its own baseline daily event requests. Five calendars at the multiple-calendar defaults use about 345 reads a day. The estimate excludes additional result pages, sign-in, manual checks, retries and faster checks. It is not a project quota or a hard cap.

The clock, highlights and the transition to a new day run locally. Each calendar keeps about two weeks of saved plans after a successful sync. Changes made in Google appear at the next successful check. Returning to Today checks only calendars that are due. Failed updates show a warning and retry. Use **Check calendar now** to refresh everything immediately.

### An email if the display stops

Healthchecks.io can email a family member if an individual display stops reporting.

1. Tap **Open Healthchecks.io** under **Advanced settings** and create a separate check for each display. Reusing a URL lets one healthy display mask another going offline. Set its period to 10 minutes and its grace time to how long to wait before emailing, such as 3 hours.
2. Add the email address to notify there.
3. Copy the check's ping link into Today's settings and choose **Save and test link**.

Automatic check-ins run about every five minutes while saved plans are current for the chosen schedule. They do not trigger extra Google requests. Changes to Google access can only be detected at the next calendar check. The page must be visible with settings closed, the independent clock must tick, and the displayed date, time and plans area must pass the browser checks. Automatic pings pause if a selected calendar fails or a current or next title or time does not fit. The manual test sends a real ping immediately and resets the alert timer. It tests delivery only. These checks cannot detect a faulty physical screen.

If the page closes, the device goes offline or Google Calendar stops syncing, check-ins stop. Healthchecks.io emails you once the check is overdue and the grace period has passed.

The link belongs to this browser and calendar session. Completing a new calendar selection or signing out clears it. Pause the check in Healthchecks.io if you no longer want alerts.

## Privacy

- Weather, if turned on, comes straight from [Open-Meteo](https://open-meteo.com/) to the browser. The chosen place never goes to the Today server. Open-Meteo's free service is for non-commercial use.
- Access is read-only. Today cannot change your calendar.
- The app keeps no server-side calendar database. Events pass through the server to the browser. The host may keep ordinary access logs.
- The connection cookie is encrypted and HttpOnly and lasts up to 180 days from renewal. Offline plans in browser local storage have no additional app encryption. Clear the display on each device to remove them.
- A check-in link, if added, is saved only in that browser, which contacts Healthchecks.io directly.
- Signing out removes the saved copy from that device. To revoke access everywhere, remove Today in your [Google Account connections](https://myaccount.google.com/connections).

The public [About page](https://today.marczewski.me.uk/about.html) explains the app and Google Calendar permissions without requiring sign-in. Read the [privacy policy](https://today.marczewski.me.uk/privacy.html) and [terms of use](https://today.marczewski.me.uk/terms.html).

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
  privacy.html            privacy policy and deletion steps
  terms.html              terms of use
today-private/            sits beside the web folder, never inside it
  google-client.json      your Google sign-in details, never committed
docs/                     screenshots for this page
```

It needs PHP, so it cannot run on a static host such as GitHub Pages.

## Hosting it

You need PHP 8.1 or later with cURL and Sodium, HTTPS, and a Google Cloud project with the Calendar API enabled and a **Web application** OAuth client.

[START-HERE.md](START-HERE.md) has the full steps: registering with Google, uploading, testing and publishing.

To run it on your own domain, change `HOME` at the top of `api.php`, the matching redirect URI in Google Cloud, and the domain, links and operator details in `index.html`, `about.html`, `privacy.html` and `terms.html`.

Put your `google-client.json` in `today-private/` on the server. **Never commit it.** `.gitignore` blocks it here.

### Local tests

For optional local regression tests, install Python Playwright and Chromium and run `python tests/display-checks.py`. Run `python tests/calendar-api.py` with PHP available for local OAuth and calendar checks using synthetic data. Run `python tests/check-deployment.py` for a read-only check of the hosted shell and PHP startup. Run `python tests/public-pages.py` to check unauthenticated access and privacy links. The browser suite uses a temporary site and intercepts Google Calendar, Healthchecks and Open-Meteo traffic.

## Author

[Andrzej Marczewski](https://github.com/daverage)
