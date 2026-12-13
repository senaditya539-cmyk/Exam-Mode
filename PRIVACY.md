# Privacy Policy

_Last updated: November 2026_

Exam Mode does not collect, store, sell, or transmit any personal data.

**What is stored, and where:** your settings (timer lengths, toggles), your list of blocked sites, the current timer state, and today's session count. All of it is saved in your browser's local extension storage (`storage.local`) on your own device. Nothing is synced to any server.

**Network requests:** none. Exam Mode has no backend, no analytics, and no third-party scripts.

**Permissions and why they're needed:**

| Permission | Why |
| --- | --- |
| `storage` | Save your settings, block list and timer state locally |
| `alarms` | End focus sessions and breaks on time, even when the browser is idle |
| `notifications` | Tell you when a session or break ends (can be turned off) |
| `declarativeNetRequest` | Redirect blocked sites to the "back to studying" page |
| `offscreen` (Chrome/Edge only) | Play focus sounds in the background. The audio is generated locally; nothing is downloaded |
| Access to all sites | Needed to redirect blocked sites and to close distracting tabs that are already open when a session starts. Page contents are never read. |

**Removing your data:** uninstalling the extension deletes everything it stored.

Questions? Open an issue at https://github.com/senaditya539-cmyk/Exam-Mode/issues
