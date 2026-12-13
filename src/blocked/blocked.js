const LINES = [
  "Future you is going to be really glad you stayed.",
  "One more session. The feed will still be there later.",
  "You opened this tab on autopilot. Close it on purpose.",
  "Small sessions add up to big results.",
  "Marks don't come from scrolling.",
];

const countdown = document.getElementById("countdown");
const examLine = document.getElementById("exam");
document.getElementById("line").textContent = LINES[Math.floor(Math.random() * LINES.length)];

async function tick() {
  const { state, settings, scheduleActive } = await loadAll();
  const slot = scheduleActive ? activeSchedule(settings.schedules) : null;
  if (state.phase === "focus" && state.endsAt) {
    countdown.textContent = `Focus session ends in ${formatTime(state.endsAt - Date.now())}`;
  } else if (slot) {
    countdown.textContent = `Scheduled study time until ${slot.end}`;
  } else if (state.phase === "break" && state.endsAt) {
    countdown.textContent = `Break ends in ${formatTime(state.endsAt - Date.now())}`;
  } else {
    countdown.textContent = "Session finished. You can go back to this site now.";
  }
  const exam = nextExam(settings.exams);
  examLine.classList.toggle("hidden", !exam);
  if (exam) examLine.textContent = `📅 ${describeExam(exam)}`;
}

document.getElementById("close-tab").addEventListener("click", async () => {
  try {
    const tab = await api.tabs.getCurrent();
    if (tab && tab.id !== undefined) await api.tabs.remove(tab.id);
  } catch {
    window.close();
  }
});

document.getElementById("open-focus").addEventListener("click", () => {
  // Replace this tab with the Focus page.
  location.href = api.runtime.getURL("focus/focus.html");
});

tick();
setInterval(tick, 1000);
