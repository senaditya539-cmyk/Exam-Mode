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
- 🔤 **Keyword blocking**: block any page whose address contains a word, like `shorts` or `reels`. This catches YouTube Shorts even when you click into one from the home page
- 🔒 **Strict mode**: no stopping a session early and no unblocking sites or removing schedules until it ends
- 🔓 **Unlock challenge**: in strict mode, the only way out early is to type a paragraph word for word (no pasting). It's enough friction to stop autopilot
- 🎧 **Focus sounds**: white, pink, brown and grey noise with a volume slider, optionally playing automatically during focus sessions. The audio is generated on your device, so there are no downloads and it works offline
- ➕ **One-click block**: block the site you're on straight from the popup
- 🖥️ **Focus page**: a full-screen page showing your timer, whether Exam Mode is on, your exam countdown, today's progress and sound controls. Open it from the popup (⤢) or with <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>O</kbd>, and pin it if you like
- ⌨️ **Keyboard shortcuts** (changeable): <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>F</kbd> start/stop focus, <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>M</kbd> sound on/off, <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>O</kbd> Focus page, <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>E</kbd> popup
- ♿ **Accessible**: passes automated WCAG 2.2 AA checks (axe-core) in light and dark mode, fully usable by keyboard, screen-reader friendly, respects reduced motion
- 🔔 **Notifications** when a session or break ends
- 🌙 **Light and dark mode** that follows your system
- 🛡️ **Private by design**: no accounts, no analytics, no network requests. Data lives in your browser's local storage

## Screenshots

![Focus page](docs/focus-page.png)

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

A short welcome guide opens when you install. It asks for your next exam date and which sites distract you, then starts your first session. You can run it again from the bottom of the settings page.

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
├── focus/               # full-screen Focus page
├── unlock/              # typing challenge to end strict mode early
├── welcome/             # first-run setup guide
├── offscreen/           # Chrome-only page that plays focus sounds
├── lib/noise.js         # procedural noise generator (Web Audio)
└── icons/
test/                    # Node tests (node:test)
```

Blocking uses the `declarativeNetRequest` API: while blocking is on, dynamic rules redirect blocked domains (and URLs matching blocked keywords) to `blocked/blocked.html`. A `tabs.onUpdated` listener also catches in-page navigations (like opening a YouTube Short), which network rules can't see.

Focus sounds are synthesised with the Web Audio API. Chrome's service worker can't play audio, so on Chrome and Edge the sound runs in an [offscreen document](https://developer.chrome.com/docs/extensions/reference/api/offscreen). Firefox's background page plays it directly. Timer state is kept in `storage.local` and driven by `alarms`, so it survives the service worker going to sleep and browser restarts.

## Roadmap

- [ ] Publish on Firefox Add-ons and Edge Add-ons, then the Chrome Web Store
- [x] Scheduled study sessions (for example, weekdays 6–9 PM)
- [x] Weekly focus history and streaks
- [x] Exam countdown
- [x] Keyword blocking (for example, any URL containing "shorts" or "reels")
- [x] Unlock challenge for ending strict sessions early
- [x] Focus sounds (white, pink, brown, grey noise)
- [ ] Nature sounds (rain, café, forest)
- [ ] Allow-list mode (block everything except study sites)
- [ ] Import/export settings
- [ ] Translations

## Publishing

Everything needed for the Firefox, Edge and Chrome stores (descriptions, permission justifications, privacy answers, screenshots and promo tiles) is in [`store/`](store/LISTING.md).

## Contributing

Issues and pull requests are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md).

## Privacy

Exam Mode collects nothing. See [PRIVACY.md](PRIVACY.md).

## License

[MIT](LICENSE)
