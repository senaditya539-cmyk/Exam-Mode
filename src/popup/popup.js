const $ = (id) => document.getElementById(id);

let current = null;
let lastAnnounced = null;
let currentDomain = null;

async function send(type) {
  const res = await api.runtime.sendMessage({ type });
  if (res && res.error) showError(res.error);
  else showError("");
  await refresh();
}

function showError(text) {
  $("error").textContent = text;
  $("error").classList.toggle("hidden", !text);
}

function render() {
  if (!current) return;
  const { state, settings, stats, blocklist, history, scheduleActive, soundPlaying } = current;
  document.body.dataset.phase = state.phase;

  const labels = { idle: "Ready to focus", focus: "Focus session", break: "Break time" };
  $("phase-label").textContent = labels[state.phase] || "";
  // Announce phase changes once, instead of making the ticking timer a live region.
  if (lastAnnounced !== null && lastAnnounced !== state.phase) {
    $("announce").textContent = `${labels[state.phase]}. ${formatTime(state.phase === "idle" ? 0 : state.endsAt - Date.now())} remaining.`;
  }
  lastAnnounced = state.phase;

  const remaining =
    state.phase === "idle" ? settings.focusMinutes * 60000 : state.endsAt - Date.now();
  $("timer").textContent = formatTime(remaining);

  $("start").classList.toggle("hidden", state.phase !== "idle");
  $("stop").classList.toggle("hidden", state.phase !== "focus");
  $("skip-break").classList.toggle("hidden", state.phase !== "break");
  $("end-break").classList.toggle("hidden", state.phase !== "break");

  const locked = isLocked(state, settings, scheduleActive);
  $("stop").disabled = locked;
  $("stop").title = locked ? "Strict mode is on" : "";
  $("unlock-link").classList.toggle("hidden", !(locked && settings.unlockChallenge));

  if (document.activeElement !== $("sound-type")) $("sound-type").value = settings.soundType;
  if (document.activeElement !== $("sound-volume")) $("sound-volume").value = settings.soundVolume;
  $("sound-toggle").textContent = soundPlaying ? "❚❚" : "▶";
  $("sound-toggle").classList.toggle("playing", soundPlaying);
  $("sound-toggle").setAttribute("aria-label", soundPlaying ? "Pause sound" : "Play sound");
  $("sound-toggle").setAttribute("aria-pressed", String(soundPlaying));

  const s = stats.focusSessions;
  const streak = computeStreak(history);
  $("stats").replaceChildren(
    `Today: ${s} session${s === 1 ? "" : "s"} · ${stats.focusMinutes} min focused`
  );
  if (streak > 0) {
    const el = document.createElement("span");
    el.className = "streak";
    el.textContent = ` · 🔥 ${streak}-day streak`;
    $("stats").append(el);
  }

  const exam = nextExam(settings.exams);
  $("exam").classList.toggle("hidden", !exam);
  if (exam) {
    $("exam").textContent = `📅 ${describeExam(exam)}`;
    $("exam").classList.toggle("soon", exam.days <= 3);
  }

  const slot = scheduleActive ? activeSchedule(settings.schedules) : null;
  $("schedule-note").classList.toggle("hidden", !slot);
  if (slot) $("schedule-note").textContent = `📚 Scheduled block on until ${slot.end}`;

  if (currentDomain) {
    const blocked = blocklist.some((d) => hostMatches(currentDomain, d));
    $("site-row").classList.remove("hidden");
    $("site-name").textContent = currentDomain;
    $("block-site").textContent = blocked ? "Blocked ✓" : "Block this site";
    $("block-site").disabled = blocked;
  }
}

async function refresh() {
  current = await loadAll();
  render();
}

async function detectCurrentSite() {
  try {
    const [tab] = await api.tabs.query({ active: true, currentWindow: true });
    if (tab && tab.url && /^https?:/.test(tab.url)) {
      currentDomain = normalizeDomain(new URL(tab.url).hostname);
    }
  } catch {
    currentDomain = null;
  }
}

async function checkPermission() {
  // Firefox treats host permissions as optional in MV3; Chromium grants them at install.
  const granted = await api.permissions.contains({ origins: ["<all_urls>"] });
  $("permission-banner").classList.toggle("hidden", granted);
}

$("start").addEventListener("click", () => send("start"));
$("stop").addEventListener("click", () => send("stop"));
$("skip-break").addEventListener("click", () => send("skipBreak"));
$("end-break").addEventListener("click", () => send("endBreak"));

$("block-site").addEventListener("click", async () => {
  if (!currentDomain) return;
  const { blocklist } = await loadAll();
  if (!blocklist.includes(currentDomain)) {
    await api.storage.local.set({ blocklist: [...blocklist, currentDomain].sort() });
  }
  await refresh();
});

async function saveSetting(change) {
  const { settings } = await loadAll();
  await api.storage.local.set({ settings: { ...settings, ...change } });
}

$("sound-toggle").addEventListener("click", async () => {
  const { soundPlaying } = await loadAll();
  await send(soundPlaying ? "soundStop" : "soundPlay");
});

$("sound-type").addEventListener("change", () => saveSetting({ soundType: $("sound-type").value }));

let volumeTimer;
$("sound-volume").addEventListener("input", () => {
  clearTimeout(volumeTimer);
  volumeTimer = setTimeout(() => saveSetting({ soundVolume: Number($("sound-volume").value) }), 60);
});

$("unlock-link").addEventListener("click", (e) => {
  e.preventDefault();
  api.tabs.create({ url: api.runtime.getURL("unlock/unlock.html") });
  window.close();
});

$("open-focus").addEventListener("click", async (e) => {
  e.preventDefault();
  await api.runtime.sendMessage({ type: "openFocusPage" });
  window.close();
});

$("open-options").addEventListener("click", (e) => {
  e.preventDefault();
  api.runtime.openOptionsPage();
  window.close();
});

$("grant-permission").addEventListener("click", async () => {
  // Must be called directly from the click handler (user gesture).
  await api.permissions.request({ origins: ["<all_urls>"] });
  await checkPermission();
});

(async () => {
  await detectCurrentSite();
  await refresh();
  await checkPermission();
  setInterval(render, 1000);
  api.storage.onChanged.addListener(refresh);
})();
