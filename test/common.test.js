const test = require("node:test");
const assert = require("node:assert/strict");
const { normalizeDomain, hostMatches, formatTime, isBlockingActive } = require("../src/lib/common.js");

test("normalizeDomain cleans up user input", () => {
  assert.equal(normalizeDomain("youtube.com"), "youtube.com");
  assert.equal(normalizeDomain("  https://www.YouTube.com/watch?v=abc "), "youtube.com");
  assert.equal(normalizeDomain("http://old.reddit.com:8080/r/all"), "old.reddit.com");
  assert.equal(normalizeDomain("instagram.com/"), "instagram.com");
});

test("normalizeDomain rejects junk", () => {
  assert.equal(normalizeDomain(""), null);
  assert.equal(normalizeDomain("youtube"), null);
  assert.equal(normalizeDomain("not a site"), null);
  assert.equal(normalizeDomain("-bad.com"), null);
  assert.equal(normalizeDomain(42), null);
});

test("hostMatches covers subdomains but not lookalikes", () => {
  assert.ok(hostMatches("reddit.com", "reddit.com"));
  assert.ok(hostMatches("old.reddit.com", "reddit.com"));
  assert.ok(hostMatches("WWW.Reddit.com", "reddit.com"));
  assert.ok(!hostMatches("notreddit.com", "reddit.com"));
  assert.ok(!hostMatches("reddit.com.evil.io", "reddit.com"));
});

test("formatTime renders mm:ss and never goes negative", () => {
  assert.equal(formatTime(25 * 60000), "25:00");
  assert.equal(formatTime(61000), "01:01");
  assert.equal(formatTime(500), "00:01");
  assert.equal(formatTime(-5000), "00:00");
});

test("isBlockingActive follows phase and break setting", () => {
  assert.ok(isBlockingActive({ phase: "focus" }, { blockDuringBreaks: false }));
  assert.ok(!isBlockingActive({ phase: "break" }, { blockDuringBreaks: false }));
  assert.ok(isBlockingActive({ phase: "break" }, { blockDuringBreaks: true }));
  assert.ok(!isBlockingActive({ phase: "idle" }, { blockDuringBreaks: true }));
});
