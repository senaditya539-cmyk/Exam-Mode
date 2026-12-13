/* Exam Mode background: timer state machine + site blocking. */

// Chromium service worker: load helpers. Firefox loads them via manifest "scripts".
if (typeof importScripts === "function" && typeof normalizeDomain === "undefined") {
  importScripts("lib/common.js");
}

const PHASE_ALARM = "exam-mode-phase-end";
const TICK_ALARM = "exam-mode-badge-tick";
const SCHEDULE_ALARM = "exam-mode-schedule";
const BLOCK_RULE_ID = 1;
const BLOCKED_PAGE = "/blocked/blocked.html";

// ---------- Blocking ----------

async function applyBlocking() {
  const { state, settings, blocklist, scheduleActive } = await loadAll();
  const active = isBlockingActive(state, settings, scheduleActive) && blocklist.length > 0;

  const existing = await api.declarativeNetRequest.getDynamicRules();
  const addRules = active
    ? [
        {
          id: BLOCK_RULE_ID,
          priority: 1,
          action: { type: "redirect", redirect: { extensionPath: BLOCKED_PAGE } },
          condition: { requestDomains: blocklist, resourceTypes: ["main_frame"] },
        },
      ]
    : [];

  await api.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: existing.map((rule) => rule.id),
    addRules,
  });

  if (active) await redirectOpenTabs(blocklist);
}

/** Send already-open distracting tabs to the blocked page when a session starts. */
async function redirectOpenTabs(blocklist) {
  let tabs = [];
  try {
    tabs = await api.tabs.query({});
  } catch {
    return;
  }
  const blockedUrl = api.runtime.getURL(BLOCKED_PAGE);
  await Promise.all(
    tabs.map(async (tab) => {
      if (!tab.url || !/^https?:/.test(tab.url)) return;
      let hostname;
      try {
        hostname = new URL(tab.url).hostname;
      } catch {
        return;
      }
      if (blocklist.some((domain) => hostMatches(hostname, domain))) {
        try {
          await api.tabs.update(tab.id, { url: blockedUrl });
        } catch {
          /* tab may have closed */
        }
      }
    })
  );
}

// ---------- Badge ----------

async function updateBadge() {
  const { state, scheduleActive } = await loadAll();
  if (state.phase === "idle" || !state.endsAt) {
    await api.action.setBadgeText({ text: scheduleActive ? "ON" : "" });
    if (scheduleActive) await api.action.setBadgeBackgroundColor({ color: "#4F46E5" });
    return;
  }
  const minutesLeft = Math.max(0, Math.ceil((state.endsAt - Date.now()) / 60000));
  await api.action.setBadgeText({ text: `${minutesLeft}m` });
  await api.action.setBadgeBackgroundColor({
    color: state.phase === "focus" ? "#4F46E5" : "#16A34A",
  });
}

// ---------- Notifications ----------

async function notify(title, message) {
  const { settings } = await loadAll();
  if (!settings.notifications) return;
  try {
    await api.notifications.create({
      type: "basic",
      iconUrl: api.runtime.getURL("icons/icon-128.png"),
      title,
      message,
    });
  } catch {
    /* notifications may be disabled at OS level */
  }
}

// ---------- Schedules ----------

/** Recompute whether a scheduled window is active and arm an alarm for the next change. */
async function syncSchedule() {
  const { settings, scheduleActive: was } = await loadAll();
  const now = new Date();
  const active = Boolean(activeSchedule(settings.schedules, now));

  await api.alarms.clear(SCHEDULE_ALARM);
  const next = nextScheduleChange(settings.schedules, now);
  if (next) api.alarms.create(SCHEDULE_ALARM, { when: next });

  if (active !== was) {
    await api.storage.local.set({ scheduleActive: active });
    const slot = activeSchedule(settings.schedules, now);
    if (active) await notify("Study time 📚", `Scheduled block is on until ${slot.end}. Distracting sites are blocked.`);
    else await notify("Scheduled block finished", "Distracting sites are unblocked. Nice work!");
  }
  await applyBlocking();
  await updateBadge();
}

// ---------- State machine ----------

async function setPhase(phase, minutes, cycle) {
  await api.alarms.clear(PHASE_ALARM);
  await api.alarms.clear(TICK_ALARM);

  const state =
    phase === "idle"
      ? { phase: "idle", endsAt: null, cycle }
      : { phase, endsAt: Date.now() + minutes * 60000, cycle };

  await api.storage.local.set({ state });

  if (phase !== "idle") {
    api.alarms.create(PHASE_ALARM, { when: state.endsAt });
    api.alarms.create(TICK_ALARM, { periodInMinutes: 1 });
  }

  await applyBlocking();
  await updateBadge();
  return state;
}

async function startFocus() {
  const { settings, state } = await loadAll();
  return setPhase("focus", settings.focusMinutes, state.cycle || 0);
}

async function stopSession({ force = false } = {}) {
  const { settings, state } = await loadAll();
  if (!force && isLocked(state, settings) && state.phase === "focus") {
    return { error: "Strict mode is on. You can't stop a focus session early." };
  }
  return setPhase("idle", 0, state.cycle || 0);
}

async function onPhaseEnded() {
  const { settings, state, history } = await loadAll();

  if (state.phase === "focus") {
    const cycle = (state.cycle || 0) + 1;
    await api.storage.local.set({ history: recordSession(history, settings.focusMinutes) });
    await api.storage.local.remove("stats"); // migrated into history
    const isLong = cycle % settings.sessionsBeforeLongBreak === 0;
    const breakMinutes = isLong ? settings.longBreakMinutes : settings.breakMinutes;
    await setPhase("break", breakMinutes, cycle);
    await notify(
      "Focus session complete 🎉",
      `Nice work! Take a ${breakMinutes}-minute ${isLong ? "long " : ""}break.`
    );
  } else if (state.phase === "break") {
    await setPhase("idle", 0, state.cycle || 0);
    await notify("Break's over ⏰", "Ready for another focus session? Open Exam Mode to start.");
  }
}

/** After a browser restart or worker wake-up, make sure alarms and rules match stored state. */
async function reconcile() {
  await syncSchedule();
  const { state } = await loadAll();
  if (state.phase !== "idle" && state.endsAt) {
    if (state.endsAt <= Date.now()) {
      await onPhaseEnded();
      return;
    }
    const alarm = await api.alarms.get(PHASE_ALARM);
    if (!alarm) {
      api.alarms.create(PHASE_ALARM, { when: state.endsAt });
      api.alarms.create(TICK_ALARM, { periodInMinutes: 1 });
    }
  }
  await applyBlocking();
  await updateBadge();
}

// ---------- Event wiring ----------

api.runtime.onInstalled.addListener(async ({ reason }) => {
  if (reason === "install") {
    await api.storage.local.set({
      settings: { ...DEFAULT_SETTINGS },
      blocklist: [...DEFAULT_BLOCKLIST],
      state: { ...IDLE_STATE },
    });
    api.runtime.openOptionsPage();
  }
  await reconcile();
});

api.runtime.onStartup.addListener(reconcile);

api.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === PHASE_ALARM) await onPhaseEnded();
  else if (alarm.name === SCHEDULE_ALARM) await syncSchedule();
  else if (alarm.name === TICK_ALARM) await updateBadge();
});

api.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (changes.settings) syncSchedule(); // schedules may have changed; also re-applies blocking
  else if (changes.blocklist) applyBlocking();
});

api.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  const handlers = {
    start: () => startFocus(),
    stop: () => stopSession(),
    skipBreak: () => startFocus(),
    endBreak: () => stopSession({ force: true }),
  };
  const handler = handlers[message && message.type];
  if (!handler) return false;
  handler()
    .then((result) => sendResponse(result || { ok: true }))
    .catch((err) => sendResponse({ error: String(err && err.message ? err.message : err) }));
  return true; // keep the channel open for the async response
});
