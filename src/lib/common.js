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
  exams: [], // [{ name: "Maths", date: "2026-12-20" }]
  schedules: [], // [{ days: [1,2,3,4,5], start: "18:00", end: "21:00", enabled: true }]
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

// ---------- Dates ----------

/** Parse "YYYY-MM-DD" as a local date at midnight. */
function parseDateKey(key) {
  const [y, m, d] = String(key).split("-").map(Number);
  if (!y || !m || !d) return null;
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d ? date : null;
}

function addDays(date, n) {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  copy.setDate(copy.getDate() + n);
  return copy;
}

/** Whole calendar days from `from` to the "YYYY-MM-DD" `key` (0 = today, negative = past). */
function daysUntil(key, from = new Date()) {
  const target = parseDateKey(key);
  if (!target) return null;
  const start = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  return Math.round((target - start) / 86400000);
}

// ---------- Exam countdown ----------

/** The soonest exam that is today or later, with its day count, or null. */
function nextExam(exams, now = new Date()) {
  let best = null;
  for (const exam of exams || []) {
    const days = daysUntil(exam.date, now);
    if (days === null || days < 0) continue;
    if (!best || days < best.days) best = { ...exam, days };
  }
  return best;
}

function describeExam(exam) {
  if (!exam) return "";
  if (exam.days === 0) return `${exam.name} is today. You've got this! 💪`;
  if (exam.days === 1) return `${exam.name} is tomorrow`;
  return `${exam.name} in ${exam.days} days`;
}

// ---------- Schedules ----------

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function parseTime(hhmm) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm));
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  return h < 24 && m < 60 ? h * 60 + m : null;
}

function isValidSchedule(s) {
  const start = parseTime(s && s.start);
  const end = parseTime(s && s.end);
  return (
    s &&
    Array.isArray(s.days) &&
    s.days.length > 0 &&
    s.days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6) &&
    start !== null &&
    end !== null &&
    start !== end
  );
}

/**
 * Returns the schedule active at `date`, or null. A window whose end is before
 * its start runs overnight (e.g. 22:00-01:00) and belongs to the day it starts on.
 */
function activeSchedule(schedules, date = new Date()) {
  const day = date.getDay();
  const prevDay = (day + 6) % 7;
  const minute = date.getHours() * 60 + date.getMinutes();
  for (const s of schedules || []) {
    if (!s.enabled || !isValidSchedule(s)) continue;
    const start = parseTime(s.start);
    const end = parseTime(s.end);
    if (start < end) {
      if (s.days.includes(day) && minute >= start && minute < end) return s;
    } else if ((s.days.includes(day) && minute >= start) || (s.days.includes(prevDay) && minute < end)) {
      return s;
    }
  }
  return null;
}

/** Timestamp of the next minute at which schedule blocking turns on or off (within a week), or null. */
function nextScheduleChange(schedules, now = new Date()) {
  if (!(schedules || []).some((s) => s.enabled && isValidSchedule(s))) return null;
  const current = Boolean(activeSchedule(schedules, now));
  const t = new Date(now);
  t.setSeconds(0, 0);
  for (let i = 0; i < 7 * 24 * 60 + 1; i++) {
    t.setMinutes(t.getMinutes() + 1);
    if (Boolean(activeSchedule(schedules, t)) !== current) return t.getTime();
  }
  return null;
}

function describeSchedule(s) {
  const days = [...s.days].sort((a, b) => a - b);
  let label;
  if (days.length === 7) label = "Every day";
  else if (days.join() === "1,2,3,4,5") label = "Weekdays";
  else if (days.join() === "0,6") label = "Weekends";
  else label = days.map((d) => DAY_NAMES[d]).join(", ");
  return `${label}, ${s.start}–${s.end}`;
}

// ---------- History & streaks ----------

const HISTORY_DAYS = 90;

/** Add a finished focus session to the per-day history, dropping very old days. */
function recordSession(history, minutes, now = new Date()) {
  const key = todayKey(now);
  const next = { ...(history || {}) };
  const day = next[key] || { sessions: 0, minutes: 0 };
  next[key] = { sessions: day.sessions + 1, minutes: day.minutes + minutes };
  const cutoff = todayKey(addDays(now, -HISTORY_DAYS));
  for (const k of Object.keys(next)) if (k < cutoff) delete next[k];
  return next;
}

/**
 * Consecutive days with at least one session. Today still counts as "in progress",
 * so a streak that ended yesterday is kept until today is over.
 */
function computeStreak(history, now = new Date()) {
  const has = (date) => ((history || {})[todayKey(date)] || {}).sessions > 0;
  let day = has(now) ? now : addDays(now, -1);
  let streak = 0;
  while (has(day) && streak <= HISTORY_DAYS) {
    streak++;
    day = addDays(day, -1);
  }
  return streak;
}

/** The last `n` days (oldest first) as { key, label, sessions, minutes }. */
function lastDays(history, n = 7, now = new Date()) {
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const date = addDays(now, -i);
    const entry = (history || {})[todayKey(date)] || { sessions: 0, minutes: 0 };
    out.push({ key: todayKey(date), label: DAY_NAMES[date.getDay()], ...entry });
  }
  return out;
}

// ---------- Storage ----------

async function loadAll() {
  const data = await api.storage.local.get(["settings", "blocklist", "state", "stats", "history", "scheduleActive"]);
  let history = data.history || {};
  // v0.1 kept only today's numbers in `stats`; fold them into history once.
  if (data.stats && data.stats.date && !history[data.stats.date] && data.stats.focusSessions > 0) {
    history = { ...history, [data.stats.date]: { sessions: data.stats.focusSessions, minutes: data.stats.focusMinutes } };
  }
  const today = history[todayKey()] || { sessions: 0, minutes: 0 };
  return {
    settings: { ...DEFAULT_SETTINGS, ...(data.settings || {}) },
    blocklist: Array.isArray(data.blocklist) ? data.blocklist : [...DEFAULT_BLOCKLIST],
    state: data.state || { ...IDLE_STATE },
    history,
    stats: { focusSessions: today.sessions, focusMinutes: today.minutes },
    scheduleActive: Boolean(data.scheduleActive),
  };
}

function isBlockingActive(state, settings, scheduleActive = false) {
  return (
    scheduleActive ||
    state.phase === "focus" ||
    (state.phase === "break" && settings.blockDuringBreaks)
  );
}

/** Strict mode locks unblocking while a focus session or scheduled window is running. */
function isLocked(state, settings, scheduleActive = false) {
  return Boolean(settings.strictMode) && (state.phase === "focus" || scheduleActive);
}

// Allow Node-based tests to import the pure helpers.
if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    normalizeDomain,
    hostMatches,
    formatTime,
    todayKey,
    isBlockingActive,
    isLocked,
    DEFAULT_SETTINGS,
    parseDateKey,
    daysUntil,
    nextExam,
    describeExam,
    parseTime,
    isValidSchedule,
    activeSchedule,
    nextScheduleChange,
    describeSchedule,
    recordSession,
    computeStreak,
    lastDays,
  };
}
