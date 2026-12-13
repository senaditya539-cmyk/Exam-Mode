/* Shared helpers for background, popup, options and blocked pages. */
/* eslint-disable no-unused-vars */

// Firefox exposes `browser`, Chromium exposes `chrome`. Both support promises in MV3.
const api = globalThis.browser ?? globalThis.chrome;

const DEFAULT_SETTINGS = Object.freeze({
  focusMinutes: 25,
  breakMinutes: 5,
  longBreakMinutes: 15,
  sessionsBeforeLongBreak: 4,
  blockDuringBreaks: false,
  strictMode: false,
  notifications: true,
});

const DEFAULT_BLOCKLIST = Object.freeze([
  "youtube.com",
  "instagram.com",
  "facebook.com",
  "x.com",
  "twitter.com",
  "reddit.com",
  "netflix.com",
]);

const IDLE_STATE = Object.freeze({ phase: "idle", endsAt: null, cycle: 0 });

function todayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Turn user input like "https://www.YouTube.com/watch?v=1" into "youtube.com".
 * Returns null if the input is not a usable domain.
 */
function normalizeDomain(input) {
  if (typeof input !== "string") return null;
  let value = input.trim().toLowerCase();
  if (!value) return null;
  value = value.replace(/^[a-z][a-z0-9+.-]*:\/\//, ""); // scheme
  value = value.split(/[/?#]/)[0]; // path, query, hash
  value = value.replace(/:\d+$/, ""); // port
  value = value.replace(/^www\./, "");
  value = value.replace(/\.$/, "");
  if (!/^([a-z0-9-]+\.)+[a-z0-9-]{2,}$/.test(value)) return null;
  if (value.split(".").some((label) => label.startsWith("-") || label.endsWith("-"))) return null;
  return value;
}

/** True if `hostname` is `domain` or one of its subdomains. */
function hostMatches(hostname, domain) {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  return host === domain || host.endsWith(`.${domain}`);
}

function formatTime(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

async function loadAll() {
  const data = await api.storage.local.get(["settings", "blocklist", "state", "stats"]);
  const stats =
    data.stats && data.stats.date === todayKey()
      ? data.stats
      : { date: todayKey(), focusSessions: 0, focusMinutes: 0 };
  return {
    settings: { ...DEFAULT_SETTINGS, ...(data.settings || {}) },
    blocklist: Array.isArray(data.blocklist) ? data.blocklist : [...DEFAULT_BLOCKLIST],
    state: data.state || { ...IDLE_STATE },
    stats,
  };
}

function isBlockingActive(state, settings) {
  return state.phase === "focus" || (state.phase === "break" && settings.blockDuringBreaks);
}

// Allow Node-based tests to import the pure helpers.
if (typeof module !== "undefined" && module.exports) {
  module.exports = { normalizeDomain, hostMatches, formatTime, todayKey, isBlockingActive, DEFAULT_SETTINGS };
}
