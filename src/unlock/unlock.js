const $ = (id) => document.getElementById(id);
const target = UNLOCK_PARAGRAPHS[Math.floor(Math.random() * UNLOCK_PARAGRAPHS.length)];
const normalizedTarget = target.replace(/\s+/g, " ").trim();

function renderTarget(progress) {
  const box = $("target");
  box.replaceChildren();
  const done = document.createElement("span");
  done.className = "done";
  done.textContent = normalizedTarget.slice(0, progress.correct);
  const next = document.createElement("span");
  next.className = progress.hasError ? "error" : "cursor";
  next.textContent = normalizedTarget.slice(progress.correct, progress.correct + 1);
  const rest = document.createTextNode(normalizedTarget.slice(progress.correct + 1));
  box.append(done, next, rest);
}

function update() {
  const typed = $("typing").value;
  const progress = challengeProgress(typed, target);
  const percent = Math.floor((progress.correct / progress.total) * 100);
  $("bar").style.width = `${percent}%`;
  $("percent").textContent = `${percent}%`;
  $("hint").textContent = progress.hasError ? "Mistake: fix the highlighted character to continue." : "";
  $("unlock").disabled = !textMatchesTarget(typed, target);
  renderTarget(progress);
}

async function closeTab() {
  try {
    const tab = await api.tabs.getCurrent();
    if (tab && tab.id !== undefined) return api.tabs.remove(tab.id);
  } catch {
    /* fall through */
  }
  window.close();
}

// No shortcuts: block paste, drop and autocomplete-style insertions.
for (const evt of ["paste", "drop"]) {
  $("typing").addEventListener(evt, (e) => {
    e.preventDefault();
    $("hint").textContent = "Pasting is turned off. Type it out!";
  });
}
$("typing").addEventListener("beforeinput", (e) => {
  if (e.inputType === "insertFromPaste" || e.inputType === "insertFromDrop" || e.inputType === "insertReplacementText") {
    e.preventDefault();
  }
});
$("target").addEventListener("copy", (e) => e.preventDefault());
$("typing").addEventListener("input", update);

$("unlock").addEventListener("click", async () => {
  if (!textMatchesTarget($("typing").value, target)) return;
  $("unlock").disabled = true;
  const res = await api.runtime.sendMessage({ type: "unlock" });
  if (res && res.error) {
    $("hint").textContent = res.error;
    return;
  }
  await closeTab();
});

$("keep-going").addEventListener("click", closeTab);
$("close-inactive").addEventListener("click", closeTab);

(async () => {
  const { state, settings, scheduleActive } = await loadAll();
  if (!isLocked(state, settings, scheduleActive)) {
    $("challenge").classList.add("hidden");
    $("inactive").classList.remove("hidden");
    return;
  }
  update();
  $("typing").focus();
})();
