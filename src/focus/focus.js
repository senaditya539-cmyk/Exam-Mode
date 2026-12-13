const $ = (id) => document.getElementById(id);
const LABELS = { idle: "Ready to focus", focus: "Focus session", break: "Break time" };

let current = null;
let lastPhase = null;

async function send(type) {
  const res = await api.runtime.sendMessage({ type });
  $("error").textContent = res && res.error ? res.error : "";
  $("error").classList.toggle("hidden", !(res && res.error));
  await refresh();
}

function greeting(now) {
  const h = now.getHours();
  if (h < 5) return "Late night study? Don't forget to sleep.";
  if (h < 12) return "Good morning. Let's get a session in.";
  if (h < 17) return "Good afternoon. One focused block at a time.";
  return "Good evening. A little progress still counts.";
}

function render() {
  if (!current) return;
  const { state, settings, stats, history, blocklist, keywords, scheduleActive, soundPlaying } = current;
  const now = new Date();
  document.body.dataset.phase = state.phase;

  $("clock").textContent = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  $("greeting").textContent = greeting(now);

  // Status pill
  const on = isBlockingActive(state, settings, scheduleActive);
  const slot = scheduleActive ? activeSchedule(settings.schedules, now) : null;
  const pill = document.createElement("span");
  pill.className = on ? "on" : "";
  if (on) {
    const parts = [`${blocklist.length} site${blocklist.length === 1 ? "" : "s"}`];
    if (keywords.length) parts.push(`${keywords.length} keyword${keywords.length === 1 ? "" : "s"}`);
    pill.textContent = `● Exam Mode is on · ${parts.join(", ")} blocked${slot ? ` until ${slot.end}` : ""}`;
  } else {
    pill.textContent = "○ Exam Mode is off · nothing blocked";
  }
  $("status").replaceChildren(pill);

  // Timer
  $("phase-label").textContent = slot && state.phase === "idle" ? "Scheduled study time" : LABELS[state.phase];
  const remaining = state.phase === "idle" ? settings.focusMinutes * 60000 : state.endsAt - Date.now();
  $("timer").textContent = formatTime(remaining);
  document.title = state.phase === "idle" ? "Focus — Exam Mode" : `${formatTime(remaining)} · ${LABELS[state.phase]}`;
  if (lastPhase !== null && lastPhase !== state.phase) {
    $("announce").textContent = `${LABELS[state.phase]}.`;
  }
  lastPhase = state.phase;

  $("start").classList.toggle("hidden", state.phase !== "idle");
  $("stop").classList.toggle("hidden", state.phase !== "focus");
  $("skip-break").classList.toggle("hidden", state.phase !== "break");
  $("end-break").classList.toggle("hidden", state.phase !== "break");
  const locked = isLocked(state, settings, scheduleActive);
  $("stop").disabled = locked;
  $("unlock-link").classList.toggle("hidden", !(locked && settings.unlockChallenge));

  // Cards
  const exam = nextExam(settings.exams);
  if (exam) {
    $("exam").textContent = exam.days === 0 ? "Today!" : exam.days === 1 ? "Tomorrow" : `${exam.days} days`;
    $("exam").classList.toggle("exam-soon", exam.days <= 3);
    $("exam-sub").textContent = `${exam.name} · ${exam.date}`;
  } else {
    $("exam").textContent = "—";
    $("exam").classList.remove("exam-soon");
    $("exam-sub").textContent = "Add exam dates in settings";
  }
  $("today").textContent = `${stats.focusMinutes} min`;
  const streak = computeStreak(history);
  const s = stats.focusSessions;
  $("streak").textContent = `${s} session${s === 1 ? "" : "s"}${streak ? ` · 🔥 ${streak}-day streak` : ""}`;

  if (document.activeElement !== $("sound-type")) $("sound-type").value = settings.soundType;
  if (document.activeElement !== $("sound-volume")) $("sound-volume").value = settings.soundVolume;
  $("sound-toggle").textContent = soundPlaying ? "❚❚" : "▶";
  $("sound-toggle").classList.toggle("playing", soundPlaying);
  $("sound-toggle").setAttribute("aria-label", soundPlaying ? "Pause sound" : "Play sound");
  $("sound-toggle").setAttribute("aria-pressed", String(soundPlaying));
}

async function refresh() {
  current = await loadAll();
  render();
}

async function toggleFocus() {
  if (!current) return;
  const phase = current.state.phase;
  await send(phase === "focus" ? "stop" : "start");
}

async function toggleSound() {
  await send(current && current.soundPlaying ? "soundStop" : "soundPlay");
}

async function saveSetting(change) {
  const { settings } = await loadAll();
  await api.storage.local.set({ settings: { ...settings, ...change } });
}

$("start").addEventListener("click", () => send("start"));
$("stop").addEventListener("click", () => send("stop"));
$("skip-break").addEventListener("click", () => send("skipBreak"));
$("end-break").addEventListener("click", () => send("endBreak"));
$("sound-toggle").addEventListener("click", toggleSound);
$("sound-type").addEventListener("change", () => saveSetting({ soundType: $("sound-type").value }));
let volumeTimer;
$("sound-volume").addEventListener("input", () => {
  clearTimeout(volumeTimer);
  volumeTimer = setTimeout(() => saveSetting({ soundVolume: Number($("sound-volume").value) }), 60);
});
$("open-options").addEventListener("click", (e) => {
  e.preventDefault();
  api.runtime.openOptionsPage();
});

// Page shortcuts. Skipped while typing in a field or when a modifier is held.
document.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
  const tag = (e.target.tagName || "").toLowerCase();
  if (["input", "select", "textarea"].includes(tag)) return;
  if (e.key === " " && tag !== "button" && tag !== "a") {
    e.preventDefault();
    toggleFocus();
  } else if (e.key.toLowerCase() === "s") {
    toggleSound();
  } else if (e.key === ",") {
    api.runtime.openOptionsPage();
  }
});

refresh();
setInterval(render, 1000);
api.storage.onChanged.addListener(refresh);
