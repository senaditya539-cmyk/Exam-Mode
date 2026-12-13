# Contributing to Exam Mode

Thanks for helping out! 🎉

## Getting started

1. Fork the repo and clone your fork.
2. Run `npm install`.
3. Load the `src` folder as an unpacked extension (see the README), or run `npm run start:firefox` / `npm run start:chrome`.
4. Make your change on a new branch.

## Before opening a pull request

- `npm test` passes
- `npm run lint` shows no errors. Two warnings are expected: `background.service_worker` and the `offscreen` permission are Chrome-only, and Firefox ignores them
- You've tried your change in at least one Chromium browser **and** Firefox if it touches browser APIs
- Keep it dependency-free inside `src/` (no bundlers or frameworks), so the extension stays small and easy to review

## Guidelines

- Use the `api` global from `lib/common.js` instead of `chrome` or `browser` directly. That keeps code cross-browser.
- No tracking, analytics, or remote code. Exam Mode must keep working fully offline.
- Keep UI text short and friendly.
- Keep it accessible: every control needs a visible label or `aria-label`, text must meet WCAG AA contrast in both light and dark mode (use `--accent-text` for coloured text, not `--primary`), and nothing should update a live region every second.

## Reporting bugs

Open an issue with your browser and version, what you expected, and what happened instead.
