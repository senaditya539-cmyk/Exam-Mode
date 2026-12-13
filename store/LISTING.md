# Store listing kit

Everything you need to submit Exam Mode to the Firefox, Edge and Chrome stores. Copy each field into the matching box.

- **Upload file:** run `npm run build` (or download the zip from the latest CI run in the Actions tab) → `dist/exam_mode-<version>.zip`
- **Images:** `store/screenshots/` (1280×800) and `store/promo/` (440×280 small tile, 1400×560 marquee)
- **Store icon:** `src/icons/icon-128.png`

---

## Name

```
Exam Mode
```

## Short summary

Chrome / Edge (132 characters max; this one is 110):

```
Pomodoro focus timer + site blocker for students, with exam countdowns and study schedules. Free, no tracking.
```

Firefox (250 characters max; this one is 231):

```
A focus timer and site blocker made for exam prep. Start a Pomodoro session and distracting sites stay closed until it ends. Count down to your exams, block sites on a schedule, and play focus noise. Free, open-source, no tracking.
```

## Full description

Paste as plain text (Chrome/Edge) or Markdown (Firefox supports basic Markdown).

```
Exam Mode helps you actually study. Start a focus session and the sites that eat your time stay closed until it ends.

★ FOCUS TIMER
• Pomodoro sessions with short and long breaks (all lengths adjustable)
• A full-screen Focus page with a big timer, your next exam and today's progress
• Notifications when a session or break ends

★ SITE BLOCKER
• Blocks YouTube, Instagram, Reddit and any site you add, including subdomains
• Keyword blocking: block just "shorts" or "reels" pages and keep YouTube for lectures
• Already-open distracting tabs are sent to a calm "back to studying" page when a session starts

★ BUILT FOR EXAMS
• Exam countdown: "DBMS in 4 days" right in the popup
• Study schedule: block sites automatically, e.g. weekdays 6–9 PM, even if you forget to start
• Streaks and a 7-day chart of your focused hours

★ STAY HONEST WITH YOURSELF
• Strict mode: no stopping early and no unblocking mid-session
• Unlock challenge: the only way out is typing a paragraph word for word (no pasting)

★ FOCUS SOUNDS
• White, pink, brown and grey noise, generated on your device (works offline)
• Optional autoplay during focus sessions

★ PRIVATE BY DESIGN
• No account, no analytics, no ads, no network requests
• Everything is stored locally in your browser
• Free and open-source (MIT): https://github.com/senaditya539-cmyk/Exam-Mode

Keyboard shortcuts: Alt+Shift+F start/stop focus · Alt+Shift+M sound · Alt+Shift+O Focus page
```

## Category & tags

| Store | Field | Value |
| --- | --- | --- |
| Chrome | Category | Productivity → Workflow & Planning (or "Productivity") |
| Edge | Category | Productivity |
| Firefox | Categories | Productivity |
| Firefox | Tags | `productivity`, `focus`, `pomodoro`, `block`, `study` |
| Edge | Search terms | `pomodoro`, `site blocker`, `focus timer`, `study`, `exam`, `productivity` |
| All | Language | English |

## URLs

| Field | Value |
| --- | --- |
| Homepage / website | `https://github.com/senaditya539-cmyk/Exam-Mode` |
| Support | `https://github.com/senaditya539-cmyk/Exam-Mode/issues` |
| Privacy policy | `https://github.com/senaditya539-cmyk/Exam-Mode/blob/main/PRIVACY.md` |
| License (Firefox) | MIT |

---

## Privacy & permissions (Chrome "Privacy practices" tab, Edge and Firefox reviewer notes)

### Single purpose (Chrome)

```
Exam Mode helps students focus by running a study timer and blocking distracting websites during study sessions or scheduled study hours.
```

### Permission justifications

| Permission | Justification to paste |
| --- | --- |
| `storage` | Saves the user's settings, block list, exam dates, timer state and focus history locally on the device. |
| `alarms` | Ends focus sessions and breaks on time and turns scheduled blocking on and off at the times the user chose, even when the browser is idle. |
| `notifications` | Tells the user when a focus session, break or scheduled block starts or ends. Can be turned off in settings. |
| `declarativeNetRequest` | Redirects websites the user has chosen to block to the extension's "back to studying" page while a session or scheduled block is active. |
| `offscreen` | Plays optional background noise (generated locally with Web Audio) while the user studies, because the service worker cannot play audio. |
| Host permission `<all_urls>` | Needed to redirect blocked sites the user chooses (any site can be added to the block list), to send already-open distracting tabs to the focus page when a session starts, and to catch in-page navigations such as opening a YouTube Short. Page content is never read or modified. |

### Remote code

```
No, I am not using remote code. All JavaScript is included in the package.
```

### Data usage

Tick **none** of the data types (Exam Mode collects no personal data, browsing history, website content, etc.). Then certify:

- ✅ I do not sell or transfer user data to third parties, outside of the approved use cases
- ✅ I do not use or transfer user data for purposes that are unrelated to my item's single purpose
- ✅ I do not use or transfer user data to determine creditworthiness or for lending purposes

### Firefox: data collection

The manifest already declares `data_collection_permissions: { required: ["none"] }`. Answer "No" to collecting or transmitting data.

### Notes for reviewers (paste into "Notes to reviewer" / "Certification notes")

```
Exam Mode is a focus timer and site blocker. To test:
1. Install; a welcome page opens. Add any exam date, keep the default sites, click Next, then "Start my first session".
2. Open youtube.com in a new tab: it redirects to the extension's "Back to studying" page.
3. Popup → Stop ends the session and unblocks sites.
4. Settings → Strict mode on, start a session: Stop is disabled; "Take the unlock challenge" opens a typing page.
5. Popup → ▶ plays generated noise (no audio files are downloaded).
No account or server is involved; the source is not minified and is identical to https://github.com/senaditya539-cmyk/Exam-Mode.
On Firefox, the add-on asks for site access on first run (needed for blocking).
```

---

## Images

| File | Use for |
| --- | --- |
| `screenshots/1-focus-page.png` | Screenshot 1 (all stores) |
| `screenshots/2-popup.png` | Screenshot 2 |
| `screenshots/3-blocked-page.png` | Screenshot 3 |
| `screenshots/4-exams-schedule.png` | Screenshot 4 |
| `screenshots/5-unlock-challenge.png` | Screenshot 5 (Chrome allows 5 max: skip #6 there) |
| `screenshots/6-keywords.png` | Screenshot 6 (Firefox and Edge) |
| `promo/small-tile-440x280.png` | Chrome small promo tile (required), Edge small promotional tile |
| `promo/marquee-1400x560.png` | Chrome marquee and Edge large promotional tile (needed for the Edge homepage carousel) |

To regenerate after UI changes, re-capture the pages at 1280×800 and keep the same captions.

---

## Submission order (suggested)

1. **Firefox** (free): addons.mozilla.org/developers → Submit a New Add-on → "On this site" → upload the zip. Test it in Firefox first; sounds use a different code path there.
2. **Edge** (free): partner.microsoft.com → Edge → Create new extension → upload the same zip.
3. **Chrome** (one-time developer fee): chrome.google.com/webstore/devconsole → New item.

Review usually takes from a few hours to a few days. Releases after that only need a new zip with a higher `version` in `src/manifest.json`.
