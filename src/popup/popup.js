const $ = (id) => document.getElementById(id);

let current = null;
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
  const { state, settings, stats, blocklist, history, scheduleActive } = current;
  document.body.dataset.phase = state.phase;

  const labels = { idle: "Ready to focus", focus: "Focus session", break: "Break time" };
  $("phase-label").textContent = labels[state.phase] || "";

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
