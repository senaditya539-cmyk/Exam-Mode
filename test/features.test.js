const test = require("node:test");
const assert = require("node:assert/strict");
const c = require("../src/lib/common.js");

// Local-time helper: new Date(y, m-1, d, h, min)
const at = (y, m, d, h = 12, min = 0) => new Date(y, m - 1, d, h, min);

test("daysUntil counts calendar days, not 24h blocks", () => {
  assert.equal(c.daysUntil("2026-12-20", at(2026, 12, 13, 23, 59)), 7);
  assert.equal(c.daysUntil("2026-12-13", at(2026, 12, 13, 0, 1)), 0);
  assert.equal(c.daysUntil("2026-12-12", at(2026, 12, 13)), -1);
  assert.equal(c.daysUntil("2027-01-02", at(2026, 12, 31)), 2);
  assert.equal(c.daysUntil("2026-02-30", at(2026, 1, 1)), null);
  assert.equal(c.daysUntil("garbage", at(2026, 1, 1)), null);
});

test("nextExam picks the soonest upcoming exam and skips past ones", () => {
  const exams = [
    { name: "OS", date: "2026-12-22" },
    { name: "DBMS", date: "2026-12-16" },
    { name: "Old", date: "2026-12-01" },
  ];
  const next = c.nextExam(exams, at(2026, 12, 13));
  assert.equal(next.name, "DBMS");
  assert.equal(next.days, 3);
  assert.equal(c.nextExam([{ name: "Old", date: "2026-12-01" }], at(2026, 12, 13)), null);
  assert.equal(c.nextExam([], at(2026, 12, 13)), null);
});

test("describeExam reads naturally", () => {
  assert.equal(c.describeExam({ name: "DBMS", days: 3 }), "DBMS in 3 days");
  assert.equal(c.describeExam({ name: "DBMS", days: 1 }), "DBMS is tomorrow");
  assert.match(c.describeExam({ name: "DBMS", days: 0 }), /^DBMS is today/);
  assert.equal(c.describeExam(null), "");
});

test("parseTime and isValidSchedule", () => {
  assert.equal(c.parseTime("18:30"), 18 * 60 + 30);
  assert.equal(c.parseTime("7:05"), 7 * 60 + 5);
  assert.equal(c.parseTime("24:00"), null);
  assert.equal(c.parseTime("bad"), null);
  assert.ok(c.isValidSchedule({ days: [1], start: "18:00", end: "21:00" }));
  assert.ok(!c.isValidSchedule({ days: [], start: "18:00", end: "21:00" }));
  assert.ok(!c.isValidSchedule({ days: [1], start: "18:00", end: "18:00" }));
  assert.ok(!c.isValidSchedule({ days: [9], start: "18:00", end: "21:00" }));
});

// 2026-12-14 is a Monday.
const weekdayEvenings = { days: [1, 2, 3, 4, 5], start: "18:00", end: "21:00", enabled: true };

test("activeSchedule: normal window", () => {
  assert.ok(c.activeSchedule([weekdayEvenings], at(2026, 12, 14, 18, 0)));
  assert.ok(c.activeSchedule([weekdayEvenings], at(2026, 12, 14, 20, 59)));
  assert.equal(c.activeSchedule([weekdayEvenings], at(2026, 12, 14, 21, 0)), null);
  assert.equal(c.activeSchedule([weekdayEvenings], at(2026, 12, 14, 17, 59)), null);
  assert.equal(c.activeSchedule([weekdayEvenings], at(2026, 12, 13, 19, 0)), null); // Sunday
  assert.equal(c.activeSchedule([{ ...weekdayEvenings, enabled: false }], at(2026, 12, 14, 19, 0)), null);
});

test("activeSchedule: overnight window belongs to the day it starts", () => {
  const friNight = { days: [5], start: "22:00", end: "01:00", enabled: true }; // Fri 2026-12-18
  assert.ok(c.activeSchedule([friNight], at(2026, 12, 18, 23, 0)));
  assert.ok(c.activeSchedule([friNight], at(2026, 12, 19, 0, 30))); // Saturday early morning
  assert.equal(c.activeSchedule([friNight], at(2026, 12, 19, 1, 0)), null);
  assert.equal(c.activeSchedule([friNight], at(2026, 12, 18, 0, 30)), null); // Thursday night not scheduled
});

test("nextScheduleChange finds the next on/off minute", () => {
  const before = at(2026, 12, 14, 17, 30);
  assert.equal(c.nextScheduleChange([weekdayEvenings], before), at(2026, 12, 14, 18, 0).getTime());
  const during = at(2026, 12, 14, 19, 10);
  assert.equal(c.nextScheduleChange([weekdayEvenings], during), at(2026, 12, 14, 21, 0).getTime());
  const friLate = at(2026, 12, 18, 22, 0); // after Friday's window → next is Monday 18:00
  assert.equal(c.nextScheduleChange([weekdayEvenings], friLate), at(2026, 12, 21, 18, 0).getTime());
  assert.equal(c.nextScheduleChange([], before), null);
});

test("describeSchedule names common day sets", () => {
  assert.equal(c.describeSchedule(weekdayEvenings), "Weekdays, 18:00–21:00");
  assert.equal(c.describeSchedule({ days: [6, 0], start: "10:00", end: "12:00" }), "Weekends, 10:00–12:00");
  assert.equal(c.describeSchedule({ days: [3, 1], start: "10:00", end: "12:00" }), "Mon, Wed, 10:00–12:00");
});

test("recordSession adds to today and prunes old days", () => {
  let h = c.recordSession({ "2026-01-01": { sessions: 3, minutes: 75 } }, 25, at(2026, 12, 13));
  h = c.recordSession(h, 25, at(2026, 12, 13));
  assert.deepEqual(h["2026-12-13"], { sessions: 2, minutes: 50 });
  assert.equal(h["2026-01-01"], undefined);
});

test("computeStreak counts back from today, or yesterday if today is empty", () => {
  const h = {
    "2026-12-10": { sessions: 1, minutes: 25 },
    "2026-12-11": { sessions: 2, minutes: 50 },
    "2026-12-12": { sessions: 1, minutes: 25 },
  };
  assert.equal(c.computeStreak(h, at(2026, 12, 13)), 3); // today not done yet, streak still alive
  assert.equal(c.computeStreak({ ...h, "2026-12-13": { sessions: 1, minutes: 25 } }, at(2026, 12, 13)), 4);
  assert.equal(c.computeStreak(h, at(2026, 12, 14)), 0); // missed yesterday
  assert.equal(c.computeStreak({}, at(2026, 12, 13)), 0);
});

test("lastDays returns 7 days oldest first with zero-filled gaps", () => {
  const days = c.lastDays({ "2026-12-13": { sessions: 2, minutes: 50 } }, 7, at(2026, 12, 13));
  assert.equal(days.length, 7);
  assert.equal(days[0].key, "2026-12-07");
  assert.equal(days[6].key, "2026-12-13");
  assert.equal(days[6].label, "Sun");
  assert.equal(days[6].minutes, 50);
  assert.equal(days[3].minutes, 0);
});

test("blocking and lock rules include scheduled windows", () => {
  const s = { blockDuringBreaks: false, strictMode: true };
  assert.ok(c.isBlockingActive({ phase: "idle" }, s, true));
  assert.ok(!c.isBlockingActive({ phase: "idle" }, s, false));
  assert.ok(c.isLocked({ phase: "idle" }, s, true));
  assert.ok(!c.isLocked({ phase: "break" }, s, false));
  assert.ok(!c.isLocked({ phase: "focus" }, { strictMode: false }, true));
});
