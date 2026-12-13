<p align="center">
  <img src="docs/icon.png" alt="Exam Mode icon" width="96" />
</p>

<h1 align="center">Exam Mode</h1>

<p align="center">
  🎯 Free, open-source focus extension for students: Pomodoro timer + site blocker for Chrome, Edge &amp; Firefox.<br/>
  No tracking, no subscriptions, everything runs locally.
</p>

<p align="center">
  <a href="https://github.com/senaditya539-cmyk/Exam-Mode/actions/workflows/ci.yml"><img src="https://github.com/senaditya539-cmyk/Exam-Mode/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <img src="https://img.shields.io/badge/manifest-v3-4f46e5" alt="Manifest V3" />
  <img src="https://img.shields.io/badge/license-MIT-green" alt="MIT License" />
</p>

---

## Why

Most focus tools are locked to one browser, hide basic blocking behind a paywall, or collect your browsing data. Exam Mode does one job well: start a timer, and distracting sites stay closed until the session ends.

## Features

- ⏱️ **Pomodoro timer**: focus, short break, and a long break every few sessions (all adjustable)
- 🚫 **Site blocker**: blocked sites (and their subdomains) redirect to a calm "back to studying" page during focus sessions
- 📅 **Exam countdown**: add your exam dates and see "DBMS in 3 days" in the popup and on the blocked page
- 🗓️ **Study schedule**: block sites automatically at set times (for example, weekdays 6–9 PM), even if you forget to start a session. Overnight windows work too
- 🔥 **Streaks and weekly stats**: a daily streak in the popup and a 7-day focus chart in settings
- 🔒 **Strict mode**: no stopping a session early and no unblocking sites or removing schedules until it ends
- ➕ **One-click block**: block the site you're on straight from the popup
- 🔔 **Notifications** when a session or break ends
- 🌙 **Light and dark mode** that follows your system
- 🛡️ **Private by design**: no accounts, no analytics, no network requests. Data lives in your browser's local storage

## Screenshots

| Popup | Blocked page |
| --- | --- |
| ![Popup](docs/popup.png) | ![Blocked page](docs/blocked-page.png) |

<details>
<summary>Settings page</summary>

![Settings](docs/settings.png)

</details>

## Install

Store listings are coming soon. Until then you can load it from source.

**Chrome / Edge / Brave**

1. Download or clone this repo.
2. Open `chrome://extensions` (or `edge://extensions`) and turn on **Developer mode**.
3. Click **Load unpacked** and select the `src` folder.

**Firefox (121+)**

1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on…** and pick `src/manifest.json`.
3. Open the Exam Mode popup and click **Allow access** so it can block sites (Firefox asks for site access separately).

## How to use

1. Click the Exam Mode icon and hit **Start focus**.
2. Try opening a blocked site: you'll land on the blocked page with a countdown.
3. When the session ends you get a notification and a break. Skip it or let it run.
4. Change durations, toggles, and your block list from the ⚙︎ settings page.

## Development

```bash
npm install
npm test               # unit tests for the helpers
npm run lint           # validate the extension with web-ext
npm run build          # zip into dist/ for store upload
npm run start:firefox  # launch Firefox with the extension loaded
npm run start:chrome   # launch Chromium with the extension loaded
```

### Project structure

```
src/
├── manifest.json        # MV3 manifest (works in Chromium and Firefox)
├── background.js        # timer state machine, alarms, blocking rules
├── lib/common.js        # shared helpers + defaults
├── lib/theme.css        # shared styles (light/dark)
├── popup/               # toolbar popup
├── options/             # settings page
├── blocked/             # page shown instead of blocked sites
└── icons/
test/                    # Node tests (node:test)
```

Blocking uses the `declarativeNetRequest` API: when a focus session starts, one dynamic rule redirects blocked domains to `blocked/blocked.html`. When the session ends, the rule is removed. Timer state is kept in `storage.local` and driven by `alarms`, so it survives the service worker going to sleep and browser restarts.

## Roadmap

- [ ] Publish on Firefox Add-ons and Edge Add-ons, then the Chrome Web Store
- [x] Scheduled study sessions (for example, weekdays 6–9 PM)
- [x] Weekly focus history and streaks
- [x] Exam countdown
- [ ] Keyword blocking (for example, any URL containing "shorts" or "reels")
- [ ] Unlock challenge for ending strict sessions early
- [ ] Allow-list mode (block everything except study sites)
- [ ] Import/export settings
- [ ] Translations

## Contributing

Issues and pull requests are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md).

## Privacy

Exam Mode collects nothing. See [PRIVACY.md](PRIVACY.md).

## License

[MIT](LICENSE)
