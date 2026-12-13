/* Procedural focus noise (white / pink / brown / grey) using the Web Audio API.
 * Runs in Chrome's offscreen document or in Firefox's background page. */
/* eslint-disable no-unused-vars */

const NOISE_SECONDS = 12; // length of the looped buffer
const CROSSFADE_SECONDS = 0.5; // blended across the loop point so there is no click
const FADE_SECONDS = 0.6; // fade in/out when starting, stopping or switching

/** Fill `out` with one colour of noise. Values are roughly in -1..1 before normalising. */
function generateNoise(type, out) {
  const n = out.length;
  if (type === "pink") {
    // Paul Kellet's refined pink noise filter.
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856;
      b4 = 0.55 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.016898;
      out[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362;
      b6 = w * 0.115926;
    }
  } else if (type === "brown") {
    // Leaky integrator over white noise.
    let last = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      last = (last + 0.02 * w) / 1.02;
      out[i] = last;
    }
  } else {
    // White (grey starts as white and is shaped by filters at playback).
    for (let i = 0; i < n; i++) out[i] = Math.random() * 2 - 1;
  }

  // Remove DC offset and normalise to a comfortable peak.
  let mean = 0;
  for (let i = 0; i < n; i++) mean += out[i];
  mean /= n;
  let peak = 0;
  for (let i = 0; i < n; i++) {
    out[i] -= mean;
    peak = Math.max(peak, Math.abs(out[i]));
  }
  const scale = peak > 0 ? 0.9 / peak : 1;
  for (let i = 0; i < n; i++) out[i] *= scale;
}

class NoisePlayer {
  constructor() {
    this.ctx = null;
    this.source = null;
    this.gain = null;
    this.type = null;
    this.volume = 0.4;
  }

  _context() {
    if (!this.ctx) this.ctx = new AudioContext();
    if (this.ctx.state === "suspended") this.ctx.resume();
    return this.ctx;
  }

  _buffer(type) {
    const ctx = this._context();
    const rate = ctx.sampleRate;
    const length = Math.floor(NOISE_SECONDS * rate);
    const fade = Math.floor(CROSSFADE_SECONDS * rate);
    const raw = new Float32Array(length + fade);
    generateNoise(type, raw);
    // Blend the tail into the head so the loop is seamless.
    for (let i = 0; i < fade; i++) {
      const t = i / fade;
      raw[i] = raw[i] * t + raw[length + i] * (1 - t);
    }
    const buffer = ctx.createBuffer(1, length, rate);
    buffer.copyToChannel(raw.subarray(0, length), 0);
    return buffer;
  }

  /** Grey noise ≈ white noise shaped by an inverted equal-loudness curve. */
  _chain(type, input, output) {
    if (type !== "grey") {
      input.connect(output);
      return;
    }
    const ctx = this.ctx;
    const low = ctx.createBiquadFilter();
    low.type = "lowshelf";
    low.frequency.value = 250;
    low.gain.value = 12;
    const mid = ctx.createBiquadFilter();
    mid.type = "peaking";
    mid.frequency.value = 3500;
    mid.Q.value = 0.8;
    mid.gain.value = -12;
    const high = ctx.createBiquadFilter();
    high.type = "highshelf";
    high.frequency.value = 10000;
    high.gain.value = 4;
    input.connect(low);
    low.connect(mid);
    mid.connect(high);
    high.connect(output);
  }

  _level(volume) {
    // Perceptual curve, plus per-colour trim so every colour is about equally loud
    // (measured: white is ~8 dB hotter than pink/brown; grey's bass boost needs headroom).
    const TRIM = { white: 0.32, pink: 0.8, brown: 0.8, grey: 0.35 };
    const v = Math.max(0, Math.min(1, volume));
    return v * v * (TRIM[this.type] ?? 0.5);
  }

  play(type, volume) {
    const ctx = this._context();
    this.volume = volume;
    if (this.source && this.type === type) {
      this.setVolume(volume);
      return;
    }
    this._fadeOutCurrent();
    this.type = type;

    const source = ctx.createBufferSource();
    source.buffer = this._buffer(type);
    source.loop = true;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(this._level(volume), ctx.currentTime + FADE_SECONDS);
    this._chain(type, source, gain);
    gain.connect(ctx.destination);
    source.start();

    this.source = source;
    this.gain = gain;
  }

  setVolume(volume) {
    this.volume = volume;
    if (!this.gain) return;
    const now = this.ctx.currentTime;
    this.gain.gain.cancelScheduledValues(now);
    this.gain.gain.setValueAtTime(this.gain.gain.value, now);
    this.gain.gain.linearRampToValueAtTime(this._level(volume), now + 0.15);
  }

  _fadeOutCurrent() {
    if (!this.source) return;
    const { source, gain } = this;
    const now = this.ctx.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(gain.gain.value, now);
    gain.gain.linearRampToValueAtTime(0, now + FADE_SECONDS);
    source.stop(now + FADE_SECONDS + 0.05);
    this.source = null;
    this.gain = null;
  }

  stop() {
    this._fadeOutCurrent();
    this.type = null;
  }

  get playing() {
    return Boolean(this.source);
  }
}

/** Handle a command object from the background script. */
function handleNoiseCommand(player, msg) {
  if (msg.cmd === "play") player.play(msg.sound, msg.volume);
  else if (msg.cmd === "volume") player.setVolume(msg.volume);
  else if (msg.cmd === "stop") player.stop();
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { generateNoise };
}
