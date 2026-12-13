const $ = (id) => document.getElementById(id);

const NUMBER_FIELDS = ["focusMinutes", "breakMinutes", "longBreakMinutes", "sessionsBeforeLongBreak"];
const TOGGLE_FIELDS = ["blockDuringBreaks", "strictMode", "notifications", "unlockChallenge", "soundAutoplay"];
// Turning these off mid-lock would loosen nothing, but turning them on/off could be used to escape, so lock them.
const LOCKED_TOGGLES = ["strictMode", "unlockChallenge"];

let locked = false;
let savedTimer;

function flashSaved() {
  $("saved").textContent = "Saved ✓";
  clearTimeout(savedTimer);
  savedTimer = setTimeout(() => ($("saved").textContent = ""), 1500);
}

function showError(id, text) {
  $(id).textContent = text;
  $(id).classList.toggle("hidden", !text);
}

function listItem(main, sub, actions, extraClass = "") {
  const li = document.createElement("li");
  if (extraClass) li.className = extraClass;
  const left = document.createElement("div");
  left.className = "item-main";
  const title = document.createElement("span");
  title.textContent = main;
  left.append(title);
  if (sub) {
    const small = document.createElement("span");
    small.className = "item-sub";
    small.textContent = sub;
    left.append(small);
  }
  const right = document.createElement("div");
  right.className = "item-actions";
  right.append(...actions);
  li.append(left, right);
  return li;
}

function button(label, onClick, { disabled = false, aria } = {}) {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = label;
  b.disabled = disabled;
  if (aria) b.setAttribute("aria-label", aria);
  b.addEventListener("click", onClick);
  return b;
}

// ---------- Rendering ----------

function renderWeek(history) {
  const days = lastDays(history, 7);
  const max = Math.max(1, ...days.map((d) => d.minutes));
  const total = days.reduce((sum, d) => sum + d.minutes, 0);
  const chart = $("week-chart");
  chart.replaceChildren();
  chart.setAttribute("aria-label", `Focus minutes over the last 7 days: ${total} minutes total`);
  days.forEach((d, i) => {
    const bar = document.createElement("div");
    bar.className = `bar${d.minutes ? "" : " empty"}${i === days.length - 1 ? " today" : ""}`;
    bar.title = `${d.key}: ${d.minutes} min, ${d.sessions} session${d.sessions === 1 ? "" : "s"}`;
    const value = document.createElement("span");
    value.textContent = d.minutes ? `${d.minutes}m` : "";
    const fill = document.createElement("div");
    fill.className = "fill";
    fill.style.height = `${Math.round((d.minutes / max) * 100)}%`;
    const label = document.createElement("span");
    label.className = "day";
    label.textContent = d.label;
    bar.append(value, fill, label);
    chart.append(bar);
  });

  const streak = computeStreak(history);
  const hours = (total / 60).toFixed(total % 60 ? 1 : 0);
  $("streak-line").textContent =
    `${streak > 0 ? `🔥 ${streak}-day streak · ` : ""}${hours} hour${hours === "1" ? "" : "s"} focused in the last 7 days`;
}

function renderExams(exams) {
  const list = $("exam-list");
  list.replaceChildren();
  const sorted = [...exams].sort((a, b) => a.date.localeCompare(b.date));
  for (const exam of sorted) {
    const days = daysUntil(exam.date);
    const past = days !== null && days < 0;
    const when = days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`;
    const sub = past ? `${exam.date} · done ✓` : `${exam.date} · ${when}`;
    list.append(
      listItem(exam.name, sub, [button("Remove", () => removeExam(exam), { aria: `Remove ${exam.name}` })], past ? "past" : "")
    );
  }
}

function renderSchedules(schedules) {
  const list = $("schedule-list");
  list.replaceChildren();
  schedules.forEach((s, index) => {
    const toggle = button(s.enabled ? "On" : "Off", () => toggleSchedule(index), {
      disabled: locked && s.enabled,
      aria: `${s.enabled ? "On" : "Off"}: ${describeSchedule(s)}`,
    });
    toggle.setAttribute("aria-pressed", String(Boolean(s.enabled)));
    const remove = button("Remove", () => removeSchedule(index), {
      disabled: locked,
      aria: `Remove ${describeSchedule(s)}`,
    });
    list.append(listItem(describeSchedule(s), s.end < s.start ? "Runs overnight" : "", [toggle, remove], s.enabled ? "" : "past"));
  });
}

async function render() {
  const { settings, blocklist, keywords, state, history, scheduleActive, soundPlaying } = await loadAll();
  locked = isLocked(state, settings, scheduleActive);
  $("strict-note").classList.toggle("hidden", !locked);

  for (const key of NUMBER_FIELDS) {
    if (document.activeElement !== $(key)) $(key).value = settings[key];
    $(key).disabled = locked;
  }
  for (const key of TOGGLE_FIELDS) {
    $(key).checked = Boolean(settings[key]);
    $(key).disabled = locked && LOCKED_TOGGLES.includes(key);
  }
  $("strict-unlock").classList.toggle("hidden", !(locked && settings.unlockChallenge));

  if (document.activeElement !== $("soundType")) $("soundType").value = settings.soundType;
  if (document.activeElement !== $("soundVolume")) $("soundVolume").value = settings.soundVolume;
  $("sound-preview").textContent = soundPlaying ? "❚❚ Stop" : "▶ Preview";

  renderKeywords(keywords);

  renderWeek(history);
  renderExams(settings.exams);
  renderSchedules(settings.schedules);

  const list = $("blocklist");
  list.replaceChildren();
  for (const domain of blocklist) {
    list.append(listItem(domain, "", [button("Remove", () => removeSite(domain), { disabled: locked, aria: `Remove ${domain}` })]));
  }
  $("empty").classList.toggle("hidden", blocklist.length > 0);
}

function renderKeywords(keywords) {
  const list = $("keyword-list");
  list.replaceChildren();
  for (const kw of keywords) {
    list.append(listItem(kw, "", [button("Remove", () => removeKeyword(kw), { disabled: locked, aria: `Remove ${kw}` })]));
  }
  const chips = $("keyword-suggestions");
  chips.replaceChildren();
  for (const kw of SUGGESTED_KEYWORDS.filter((k) => !keywords.includes(k))) {
    chips.append(button(`+ ${kw}`, () => addKeyword(kw), { aria: `Add keyword ${kw}` }));
  }
}

// ---------- Saving ----------

async function updateSettings(change) {
  const { settings } = await loadAll();
  await api.storage.local.set({ settings: { ...settings, ...change(settings) } });
  flashSaved();
}

async function saveSettings() {
  await updateSettings(() => {
    const next = {};
    for (const key of NUMBER_FIELDS) {
      const input = $(key);
      const value = Math.round(Number(input.value));
      const min = Number(input.min);
      const max = Number(input.max);
      next[key] = Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : DEFAULT_SETTINGS[key];
    }
    for (const key of TOGGLE_FIELDS) next[key] = $(key).checked;
    return next;
  });
}

async function addSite(raw) {
  const domain = normalizeDomain(raw);
  if (!domain) {
    showError("add-error", "That doesn't look like a website. Try something like youtube.com");
    return false;
  }
  showError("add-error", "");
  const { blocklist } = await loadAll();
  if (!blocklist.includes(domain)) {
    await api.storage.local.set({ blocklist: [...blocklist, domain].sort() });
  }
  return true;
}

async function removeSite(domain) {
  if (locked) return;
  const { blocklist } = await loadAll();
  await api.storage.local.set({ blocklist: blocklist.filter((d) => d !== domain) });
}

async function addKeyword(raw) {
  const kw = normalizeKeyword(raw);
  if (!kw) {
    showError("keyword-error", "Use 2–40 letters, numbers, dots or dashes, with no spaces. For example: shorts");
    return false;
  }
  const { keywords } = await loadAll();
  if (keywords.length >= MAX_KEYWORDS && !keywords.includes(kw)) {
    showError("keyword-error", `You can block up to ${MAX_KEYWORDS} keywords.`);
    return false;
  }
  showError("keyword-error", "");
  if (!keywords.includes(kw)) await api.storage.local.set({ keywords: [...keywords, kw] });
  return true;
}

async function removeKeyword(kw) {
  if (locked) return;
  const { keywords } = await loadAll();
  await api.storage.local.set({ keywords: keywords.filter((k) => k !== kw) });
}

async function addExam() {
  const name = $("exam-name").value.trim();
  const date = $("exam-date").value;
  if (!name) return showError("exam-error", "Give the exam a name, like DBMS or Maths.");
  if (!parseDateKey(date)) return showError("exam-error", "Pick the exam date.");
  if (daysUntil(date) < 0) return showError("exam-error", "That date is already in the past.");
  showError("exam-error", "");
  await updateSettings((s) => ({ exams: [...s.exams, { name, date }] }));
  $("exam-name").value = "";
  $("exam-date").value = "";
}

async function removeExam(exam) {
  await updateSettings((s) => ({
    exams: s.exams.filter((e) => !(e.name === exam.name && e.date === exam.date)),
  }));
}

async function addSchedule() {
  const days = [...document.querySelectorAll(".days input:checked")].map((i) => Number(i.value));
  const schedule = { days, start: $("schedule-start").value, end: $("schedule-end").value, enabled: true };
  if (!days.length) return showError("schedule-error", "Pick at least one day.");
  if (!isValidSchedule(schedule)) return showError("schedule-error", "Pick a start and end time that aren't the same.");
  showError("schedule-error", "");
  await updateSettings((s) => ({ schedules: [...s.schedules, schedule] }));
}

async function toggleSchedule(index) {
  await updateSettings((s) => {
    const schedules = s.schedules.map((x) => ({ ...x }));
    if (locked && schedules[index].enabled) return {};
    schedules[index].enabled = !schedules[index].enabled;
    return { schedules };
  });
}

async function removeSchedule(index) {
  if (locked) return;
  await updateSettings((s) => ({ schedules: s.schedules.filter((_, i) => i !== index) }));
}

// ---------- Wiring ----------

for (const key of NUMBER_FIELDS) $(key).addEventListener("change", saveSettings);
for (const key of TOGGLE_FIELDS) $(key).addEventListener("change", saveSettings);

$("add-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (await addSite($("new-site").value)) $("new-site").value = "";
});

$("keyword-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (await addKeyword($("new-keyword").value)) $("new-keyword").value = "";
});

$("soundType").addEventListener("change", () => updateSettings(() => ({ soundType: $("soundType").value })));

let volumeTimer;
$("soundVolume").addEventListener("input", () => {
  clearTimeout(volumeTimer);
  volumeTimer = setTimeout(() => updateSettings(() => ({ soundVolume: Number($("soundVolume").value) })), 60);
});

$("sound-preview").addEventListener("click", async () => {
  const { soundPlaying } = await loadAll();
  await api.runtime.sendMessage({ type: soundPlaying ? "soundStop" : "soundPlay" });
});

$("exam-form").addEventListener("submit", (e) => {
  e.preventDefault();
  addExam();
});

$("schedule-form").addEventListener("submit", (e) => {
  e.preventDefault();
  addSchedule();
});

// ---------- Keyboard shortcuts ----------

const SHORTCUT_NAMES = {
  _execute_action: "Open the popup",
  "toggle-focus": "Start / stop focus",
  "toggle-sound": "Sound on / off",
  "open-focus-page": "Open Focus page",
};

async function renderShortcuts() {
  let commands = [];
  try {
    commands = await api.commands.getAll();
  } catch {
    return;
  }
  const list = $("shortcut-list");
  list.replaceChildren();
  for (const c of commands) {
    const li = document.createElement("li");
    const name = document.createElement("span");
    name.textContent = SHORTCUT_NAMES[c.name] || c.description || c.name;
    const key = document.createElement(c.shortcut ? "kbd" : "span");
    key.textContent = c.shortcut || "Not set";
    if (!c.shortcut) key.className = "muted";
    li.append(name, key);
    list.append(li);
  }
  const isFirefox = typeof browser !== "undefined" && navigator.userAgent.includes("Firefox");
  if (isFirefox) {
    $("shortcut-help").textContent = "To change them, open about:addons, click the gear icon, then Manage Extension Shortcuts.";
  } else {
    $("change-shortcuts").classList.remove("hidden");
  }
}

$("change-shortcuts").addEventListener("click", () => {
  const page = navigator.userAgent.includes("Edg/") ? "edge://extensions/shortcuts" : "chrome://extensions/shortcuts";
  api.tabs.create({ url: page });
});

api.storage.onChanged.addListener(render);
render();
renderShortcuts();
