const $ = (id) => document.getElementById(id);

const POPULAR_SITES = [
  "youtube.com",
  "instagram.com",
  "facebook.com",
  "x.com",
  "twitter.com",
  "reddit.com",
  "netflix.com",
  "snapchat.com",
  "discord.com",
  "twitch.tv",
  "primevideo.com",
  "hotstar.com",
  "pinterest.com",
];

let step = 1;
let exams = [];
let sites = new Set();
let extraSites = [];

function showError(id, text) {
  $(id).textContent = text;
  $(id).classList.toggle("hidden", !text);
}

function goTo(n) {
  step = n;
  for (let i = 1; i <= 3; i++) {
    $(`step-${i}`).classList.toggle("hidden", i !== n);
    const dot = $(`dot-${i}`);
    if (i === n) dot.setAttribute("aria-current", "step");
    else dot.removeAttribute("aria-current");
    dot.classList.toggle("done", i < n);
  }
  $(`h-${n}`).focus(); // move screen readers and keyboard users to the new step
  if (n === 3) renderSummary();
}

// ---------- Step 1: exams ----------

function renderExams() {
  const list = $("exam-list");
  list.replaceChildren();
  for (const exam of exams) {
    const li = document.createElement("li");
    const days = daysUntil(exam.date);
    li.textContent = `${exam.name} · ${days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`}`;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "Remove";
    remove.setAttribute("aria-label", `Remove ${exam.name}`);
    remove.addEventListener("click", () => {
      exams = exams.filter((e) => e !== exam);
      renderExams();
    });
    li.append(remove);
    list.append(li);
  }
}

function addExamFromForm() {
  const name = $("exam-name").value.trim();
  const date = $("exam-date").value;
  if (!name && !date) return true; // nothing typed, fine
  if (!name) return showError("exam-error", "Add the subject name too."), false;
  if (!parseDateKey(date)) return showError("exam-error", "Pick the exam date."), false;
  if (daysUntil(date) < 0) return showError("exam-error", "That date has already passed."), false;
  showError("exam-error", "");
  exams.push({ name, date });
  $("exam-name").value = "";
  $("exam-date").value = "";
  renderExams();
  return true;
}

$("exam-form").addEventListener("submit", (e) => {
  e.preventDefault();
  addExamFromForm();
  $("exam-name").focus();
});

$("next-1").addEventListener("click", async () => {
  if (!addExamFromForm()) return; // keep half-filled input instead of losing it
  const { settings } = await loadAll();
  await api.storage.local.set({ settings: { ...settings, exams } });
  goTo(2);
});

$("skip-1").addEventListener("click", () => goTo(2));

// ---------- Step 2: sites & keywords ----------

function renderSites() {
  const grid = $("site-grid");
  grid.replaceChildren();
  for (const site of [...POPULAR_SITES, ...extraSites]) {
    const label = document.createElement("label");
    label.className = "check";
    const box = document.createElement("input");
    box.type = "checkbox";
    box.value = site;
    box.checked = sites.has(site);
    box.addEventListener("change", () => (box.checked ? sites.add(site) : sites.delete(site)));
    label.append(box, document.createTextNode(` ${site}`));
    grid.append(label);
  }
}

$("site-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const domain = normalizeDomain($("new-site").value);
  if (!domain) return showError("site-error", "That doesn't look like a website. Try something like hotstar.com");
  showError("site-error", "");
  if (!POPULAR_SITES.includes(domain) && !extraSites.includes(domain)) extraSites.push(domain);
  sites.add(domain);
  $("new-site").value = "";
  renderSites();
});

$("back-2").addEventListener("click", () => goTo(1));

$("next-2").addEventListener("click", async () => {
  const keywords = [...document.querySelectorAll('input[name="kw"]:checked')].map((i) => i.value);
  await api.storage.local.set({ blocklist: [...sites].sort(), keywords });
  goTo(3);
});

// ---------- Step 3: permission & start ----------

async function checkPermission() {
  let granted = true;
  try {
    granted = await api.permissions.contains({ origins: ["<all_urls>"] });
  } catch {
    /* older browsers: assume granted */
  }
  $("permission").classList.toggle("hidden", granted);
}

async function renderSummary() {
  const { settings, blocklist, keywords } = await loadAll();
  const parts = [];
  parts.push(blocklist.length ? `${blocklist.length} site${blocklist.length === 1 ? "" : "s"}` : "no sites yet");
  if (keywords.length) parts.push(`${keywords.map((k) => `“${k}”`).join(" and ")} pages`);
  const exam = nextExam(settings.exams);
  $("summary").textContent =
    `Exam Mode will block ${parts.join(" plus ")} during ${settings.focusMinutes}-minute focus sessions.` +
    (exam ? ` ${describeExam(exam)}, so let's get going.` : "");
  await checkPermission();
}

$("grant").addEventListener("click", async () => {
  await api.permissions.request({ origins: ["<all_urls>"] });
  await checkPermission();
});

$("back-3").addEventListener("click", () => goTo(2));

$("open-settings").addEventListener("click", () => api.runtime.openOptionsPage());

$("start").addEventListener("click", async () => {
  await api.storage.local.set({ onboarded: true });
  await api.runtime.sendMessage({ type: "start" });
  location.href = api.runtime.getURL("focus/focus.html");
});

// ---------- Init ----------

(async () => {
  const { settings, blocklist, keywords } = await loadAll();
  exams = [...settings.exams];
  sites = new Set(blocklist);
  extraSites = blocklist.filter((s) => !POPULAR_SITES.includes(s));
  for (const box of document.querySelectorAll('input[name="kw"]')) box.checked = keywords.includes(box.value);
  renderExams();
  renderSites();
})();
