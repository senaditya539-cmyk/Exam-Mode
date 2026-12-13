/* Exam Mode background: timer state machine, site blocking and focus sounds. */

// Chromium service worker: load helpers. Firefox loads them via manifest "scripts".
if (typeof importScripts === "function" && typeof normalizeDomain === "undefined") {
  importScripts("lib/common.js");
}

const PHASE_ALARM = "exam-mode-phase-end";
const TICK_ALARM = "exam-mode-badge-tick";
const SCHEDULE_ALARM = "exam-mode-schedule";
const BLOCK_RULE_ID = 1;
const KEYWORD_RULE_ID = 2;
const BLOCKED_PAGE = "/blocked/blocked.html";

// ---------- Blocking ----------

async function applyBlocking() {
  const { state, settings, blocklist, keywords, scheduleActive } = await loadAll();
  const active = isBlockingActive(state, settings, scheduleActive);
  const regex = keywordRegex(keywords);
  const redirect = { type: "redirect", redirect: { extensionPath: BLOCKED_PAGE } };

  const addRules = [];
  if (active && blocklist.length) {
    addRules.push({
      id: BLOCK_RULE_ID,
      priority: 1,
      action: redirect,
      condition: { requestDomains: blocklist, resourceTypes: ["main_frame"] },
    });
  }
  if (active && regex) {
    addRules.push({
      id: KEYWORD_RULE_ID,
      priority: 1,
      action: redirect,
      condition: { regexFilter: regex, isUrlFilterCaseSensitive: false, resourceTypes: ["main_frame"] },
    });
  }

  const existing = await api.declarativeNetRequest.getDynamicRules();
  await api.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: existing.map((rule) => rule.id),
    addRules,
  });

  if (addRules.length) await redirectOpenTabs(blocklist, keywords);
}

/** Send already-open distracting tabs to the blocked page when a session starts. */
async function redirectOpenTabs(blocklist, keywords) {
  let tabs = [];
  try {
    tabs = await api.tabs.query({});
  } catch {
    return;
  }
  const blockedUrl = api.runtime.getURL(BLOCKED_PAGE);
  await Promise.all(
    tabs.map(async (tab) => {
      if (tab.url && urlIsBlocked(tab.url, blocklist, keywords)) {
        try {
          await api.tabs.update(tab.id, { url: blockedUrl });
        } catch {
          /* tab may have closed */
        }
      }
    })
  );
}

/**
 * Sites like YouTube change pages without a full load (e.g. opening a Short),
 * which network rules never see. Catch those URL changes here.
 */
async function checkTabUrl(tabId, url) {
  if (!url || !/^https?:/.test(url)) return;
  const { state, settings, blocklist, keywords, scheduleActive } = await loadAll();
  if (!isBlockingActive(state, settings, scheduleActive)) return;
  if (urlIsBlocked(url, blocklist, keywords)) {
    try {
      await api.tabs.update(tabId, { url: api.runtime.getURL(BLOCKED_PAGE) });
    } catch {
      /* tab may have closed */
    }
  }
}

// ---------- Focus sounds ----------

// Firefox's background page has a DOM and can play audio itself.
// Chrome's service worker can't, so audio runs in an offscreen document.
const canPlayHere = typeof document !== "undefined" && typeof AudioContext !== "undefined";
let localPlayer = null;
let keepAlive = null;
let creatingOffscreen = null;

async function hasOffscreenDocument() {
  if (!api.runtime.getContexts) return false;
  const contexts = await api.runtime.getContexts({ contextTypes: ["OFFSCREEN_DOCUMENT"] });
  return contexts.length > 0;
}

async function ensureOffscreenDocument() {
  if (await hasOffscreenDocument()) return;
  if (!creatingOffscreen) {
    creatingOffscreen = api.offscreen
      .createDocument({
        url: "offscreen/offscreen.html",
        reasons: ["AUDIO_PLAYBACK"],
        justification: "Play optional background noise during study sessions.",
      })
      .finally(() => {
        creatingOffscreen = null;
      });
  }
  await creatingOffscreen;
}

async function sendToSoundEngine(command) {
  if (canPlayHere) {
    if (!localPlayer) localPlayer = new NoisePlayer();
    handleNoiseCommand(localPlayer, command);
    // Firefox may suspend an idle event page; regular API calls keep it awake while playing.
    clearInterval(keepAlive);
    keepAlive = localPlayer.playing ? setInterval(() => api.runtime.getPlatformInfo(), 20000) : null;
    return;
  }
  if (!api.offscreen) return;
  if (command.cmd !== "play" && !(await hasOffscreenDocument())) return;
  await ensureOffscreenDocument();
  await api.runtime.sendMessage({ target: "offscreen", ...command });
}

async function setSound(playing) {
  const { settings } = await loadAll();
  if (playing) {
    await sendToSoundEngine({
      cmd: "play",
      sound: SOUND_TYPES[settings.soundType] ? settings.soundType : "brown",
      volume: settings.soundVolume / 100,
    });
  } else {
    await sendToSoundEngine({ cmd: "stop" });
  }
  await api.storage.local.set({ soundPlaying: playing });
  return { ok: true, playing };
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
  const { settings, scheduleActive: was, scheduleSnoozedUntil } = await loadAll();
  const now = new Date();
  const snoozed = scheduleSnoozedUntil > now.getTime();
  const active = Boolean(activeSchedule(settings.schedules, now)) && !snoozed;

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
  const { state: previous, settings } = await loadAll();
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

  if (settings.soundAutoplay) {
    if (phase === "focus") await setSound(true);
    else if (previous.phase === "focus") await setSound(false);
  }
  return state;
}

async function startFocus() {
  const { settings, state } = await loadAll();
  return setPhase("focus", settings.focusMinutes, state.cycle || 0);
}

async function stopSession({ force = false } = {}) {
  const { settings, state } = await loadAll();
  if (!force && isLocked(state, settings) && state.phase === "focus") {
    return {
      error: settings.unlockChallenge
        ? "Strict mode is on. Take the unlock challenge to end early."
        : "Strict mode is on. You can't stop a focus session early.",
    };
  }
  return setPhase("idle", 0, state.cycle || 0);
}

/** Called after the user completes the typing challenge: end the session and pause any scheduled block. */
async function unlockStrict() {
  const { settings, state } = await loadAll();
  if (!settings.unlockChallenge) return { error: "The unlock challenge is turned off in settings." };
  if (state.phase === "focus") await setPhase("idle", 0, state.cycle || 0);
  const now = new Date();
  if (activeSchedule(settings.schedules, now)) {
    // Pause until the current scheduled window ends; it comes back on next time.
    await api.storage.local.set({ scheduleSnoozedUntil: nextScheduleChange(settings.schedules, now) || 0 });
  }
  await syncSchedule();
  return { ok: true };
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

/** After a browser restart or extension update, make sure alarms, rules and sound match stored state. */
async function reconcile() {
  await syncSchedule();
  const { state, settings } = await loadAll();
  // Audio never survives a restart; resume it only if a focus session with autoplay is still running.
  await setSound(state.phase === "focus" && settings.soundAutoplay && state.endsAt > Date.now());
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

// ---------- Focus page & shortcuts ----------

async function openFocusPage() {
  const url = api.runtime.getURL("focus/focus.html");
  let existing = null;
  if (api.runtime.getContexts) {
    // Chromium: tab URLs of our own pages aren't visible without the "tabs" permission, but contexts are.
    const [ctx] = await api.runtime.getContexts({ contextTypes: ["TAB"], documentUrls: [url] });
    if (ctx && ctx.tabId >= 0) existing = { id: ctx.tabId, windowId: ctx.windowId };
  } else {
    const tabs = await api.tabs.query({});
    existing = tabs.find((t) => t.url === url) || null;
  }
  if (existing) {
    await api.tabs.update(existing.id, { active: true });
    await api.windows.update(existing.windowId, { focused: true });
  } else {
    await api.tabs.create({ url });
  }
  return { ok: true };
}

async function toggleFocusFromShortcut() {
  const { state } = await loadAll();
  if (state.phase === "focus") {
    const res = await stopSession();
    if (res && res.error) await notify("Strict mode is on 🔒", res.error);
  } else {
    await startFocus();
  }
}

// ---------- Event wiring ----------

api.runtime.onInstalled.addListener(async ({ reason }) => {
  if (reason === "install") {
    await api.storage.local.set({
      settings: { ...DEFAULT_SETTINGS },
      blocklist: [...DEFAULT_BLOCKLIST],
      state: { ...IDLE_STATE },
    });
    api.tabs.create({ url: api.runtime.getURL("welcome/welcome.html") });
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
  if (changes.settings) {
    syncSchedule(); // schedules may have changed; also re-applies blocking
    loadAll().then(({ soundPlaying }) => soundPlaying && setSound(true)); // pick up new sound/volume
  } else if (changes.blocklist || changes.keywords) {
    applyBlocking();
  }
});

api.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.url) checkTabUrl(tabId, changeInfo.url);
});

api.commands.onCommand.addListener(async (command) => {
  if (command === "toggle-focus") await toggleFocusFromShortcut();
  else if (command === "toggle-sound") await setSound(!(await loadAll()).soundPlaying);
  else if (command === "open-focus-page") await openFocusPage();
});

api.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  const handlers = {
    start: () => startFocus(),
    stop: () => stopSession(),
    skipBreak: () => startFocus(),
    endBreak: () => stopSession({ force: true }),
    unlock: () => unlockStrict(),
    soundPlay: () => setSound(true),
    soundStop: () => setSound(false),
    openFocusPage: () => openFocusPage(),
  };
  if (message && message.target === "offscreen") return false; // meant for the audio page
  const handler = handlers[message && message.type];
  if (!handler) return false;
  handler()
    .then((result) => sendResponse(result || { ok: true }))
    .catch((err) => sendResponse({ error: String(err && err.message ? err.message : err) }));
  return true; // keep the channel open for the async response
});
