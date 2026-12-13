const $ = (id) => document.getElementById(id);

const NUMBER_FIELDS = ["focusMinutes", "breakMinutes", "longBreakMinutes", "sessionsBeforeLongBreak"];
const TOGGLE_FIELDS = ["blockDuringBreaks", "strictMode", "notifications"];

let locked = false;
let savedTimer;

function flashSaved() {
  $("saved").textContent = "Saved ✓";
  clearTimeout(savedTimer);
  savedTimer = setTimeout(() => ($("saved").textContent = ""), 1500);
}

async function render() {
  const { settings, blocklist, state } = await loadAll();
  locked = settings.strictMode && state.phase === "focus";
  $("strict-note").classList.toggle("hidden", !locked);

  for (const key of NUMBER_FIELDS) {
    if (document.activeElement !== $(key)) $(key).value = settings[key];
    $(key).disabled = locked;
  }
  for (const key of TOGGLE_FIELDS) {
    $(key).checked = Boolean(settings[key]);
    // Strict mode itself can't be switched off mid-session.
    $(key).disabled = locked && key === "strictMode";
  }

  const list = $("blocklist");
  list.replaceChildren();
  for (const domain of blocklist) {
    const li = document.createElement("li");
    const name = document.createElement("span");
    name.textContent = domain;
    const remove = document.createElement("button");
    remove.textContent = "Remove";
    remove.disabled = locked;
    remove.setAttribute("aria-label", `Remove ${domain}`);
    remove.addEventListener("click", () => removeSite(domain));
    li.append(name, remove);
    list.append(li);
  }
  $("empty").classList.toggle("hidden", blocklist.length > 0);
}

async function saveSettings() {
  const { settings } = await loadAll();
  const next = { ...settings };
  for (const key of NUMBER_FIELDS) {
    const input = $(key);
    const value = Math.round(Number(input.value));
    const min = Number(input.min);
    const max = Number(input.max);
    next[key] = Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : DEFAULT_SETTINGS[key];
  }
  for (const key of TOGGLE_FIELDS) next[key] = $(key).checked;
  await api.storage.local.set({ settings: next });
  flashSaved();
}

async function addSite(raw) {
  const domain = normalizeDomain(raw);
  const error = $("add-error");
  if (!domain) {
    error.textContent = "That doesn't look like a website. Try something like youtube.com";
    error.classList.remove("hidden");
    return false;
  }
  error.classList.add("hidden");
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

for (const key of NUMBER_FIELDS) $(key).addEventListener("change", saveSettings);
for (const key of TOGGLE_FIELDS) $(key).addEventListener("change", saveSettings);

$("add-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (await addSite($("new-site").value)) $("new-site").value = "";
});

api.storage.onChanged.addListener(render);
render();
