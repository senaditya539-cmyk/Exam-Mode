const test = require("node:test");
const assert = require("node:assert/strict");
const c = require("../src/lib/common.js");
const { generateNoise } = require("../src/lib/noise.js");

test("normalizeKeyword accepts URL-ish words only", () => {
  assert.equal(c.normalizeKeyword("  Shorts "), "shorts");
  assert.equal(c.normalizeKeyword("watch-later"), "watch-later");
  assert.equal(c.normalizeKeyword("a"), null);
  assert.equal(c.normalizeKeyword("two words"), null);
  assert.equal(c.normalizeKeyword("(.*)"), null);
  assert.equal(c.normalizeKeyword(5), null);
});

test("keywordRegex escapes and joins, or returns null", () => {
  assert.equal(c.keywordRegex(["shorts", "reels"]), "shorts|reels");
  assert.equal(c.keywordRegex(["v1.2"]), "v1\\.2");
  assert.equal(c.keywordRegex([]), null);
  assert.equal(c.keywordRegex(["bad word"]), null);
  const re = new RegExp(c.keywordRegex(["v1.2"]), "i");
  assert.ok(re.test("https://x.com/v1.2"));
  assert.ok(!re.test("https://x.com/v1x2"));
});

test("urlIsBlocked checks domains and keywords", () => {
  const sites = ["instagram.com"];
  const words = ["shorts", "reels"];
  assert.ok(c.urlIsBlocked("https://www.instagram.com/", sites, []));
  assert.ok(c.urlIsBlocked("https://www.youtube.com/shorts/abc123", sites, words));
  assert.ok(c.urlIsBlocked("https://www.facebook.com/REELS/1", [], words));
  assert.ok(!c.urlIsBlocked("https://www.youtube.com/watch?v=abc", sites, words));
  assert.ok(!c.urlIsBlocked("chrome-extension://abc/shorts.html", sites, words));
  assert.ok(!c.urlIsBlocked("not a url", sites, words));
});

test("textMatchesTarget ignores extra whitespace but not wording", () => {
  const target = "I am  choosing to stop.\nReally.";
  assert.ok(c.textMatchesTarget("I am choosing to stop. Really.", target));
  assert.ok(c.textMatchesTarget("  I am choosing   to stop.  Really.  ", target));
  assert.ok(!c.textMatchesTarget("I am choosing to stop. Really", target));
  assert.ok(!c.textMatchesTarget("i am choosing to stop. Really.", target));
});

test("challengeProgress reports correct prefix and errors", () => {
  const target = "Hello world";
  assert.deepEqual(c.challengeProgress("Hello", target), { correct: 5, total: 11, hasError: false });
  assert.deepEqual(c.challengeProgress("Help", target), { correct: 3, total: 11, hasError: true });
  assert.deepEqual(c.challengeProgress("Hello  world", target), { correct: 11, total: 11, hasError: false });
  assert.deepEqual(c.challengeProgress("", target), { correct: 0, total: 11, hasError: false });
});

// Rough spectral check: energy in a low band vs a high band of a sample.
function bandEnergy(samples, rate, lowHz, highHz) {
  // Goertzel-style DFT at a few frequencies in the band, averaged.
  const n = 4096;
  const seg = samples.subarray(0, n);
  let total = 0;
  let count = 0;
  for (let f = lowHz; f <= highHz; f += (highHz - lowHz) / 8) {
    const k = Math.round((f * n) / rate);
    let re = 0;
    let im = 0;
    for (let i = 0; i < n; i++) {
      const a = (2 * Math.PI * k * i) / n;
      re += seg[i] * Math.cos(a);
      im -= seg[i] * Math.sin(a);
    }
    total += re * re + im * im;
    count++;
  }
  return total / count;
}

function averageRatio(type, trials = 6) {
  const rate = 48000;
  let ratio = 0;
  for (let t = 0; t < trials; t++) {
    const buf = new Float32Array(8192);
    generateNoise(type, buf);
    ratio += Math.log10(bandEnergy(buf, rate, 100, 400) / bandEnergy(buf, rate, 6000, 12000));
  }
  return ratio / trials;
}

test("noise colours have the expected tilt (white flat < pink < brown)", () => {
  const white = averageRatio("white");
  const pink = averageRatio("pink");
  const brown = averageRatio("brown");
  assert.ok(Math.abs(white) < 0.6, `white should be roughly flat, got ${white}`);
  assert.ok(pink > white + 0.8, `pink should tilt toward bass (${pink} vs ${white})`);
  assert.ok(brown > pink + 0.8, `brown should tilt more (${brown} vs ${pink})`);
});

test("generated noise is normalised with no DC offset", () => {
  for (const type of ["white", "pink", "brown", "grey"]) {
    const buf = new Float32Array(48000);
    generateNoise(type, buf);
    let mean = 0;
    let peak = 0;
    for (const v of buf) {
      mean += v;
      peak = Math.max(peak, Math.abs(v));
    }
    mean /= buf.length;
    assert.ok(Math.abs(mean) < 1e-3, `${type} mean ${mean}`);
    assert.ok(peak > 0.85 && peak <= 0.9001, `${type} peak ${peak}`);
  }
});
