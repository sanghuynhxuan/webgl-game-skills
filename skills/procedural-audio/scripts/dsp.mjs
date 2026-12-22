// Offline DSP toolkit in plain JavaScript. No Web Audio in here: every function works on Float32Array samples,
// so the same code runs in a page, in a worker and in Node, where measure.mjs checks it.

/** Deterministic random numbers (mulberry32): the same seed always gives the same sound. */
export const random = (seed) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

export const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

/** Break points (t0, v0, t1, v1, …) → function of time. Positive values move geometrically: that is how ears hear pitch and level. */
export const curve = (...p) => (t) => {
  if (t <= p[0]) return p[1];
  for (let i = 2; i < p.length; i += 2) {
    if (t < p[i]) {
      const a = p[i - 1], b = p[i + 1], x = (t - p[i - 2]) / (p[i] - p[i - 2]);
      return a > 0 && b > 0 ? a * (b / a) ** x : a + (b - a) * x;
    }
  }
  return p[p.length - 1];
};

/** Percussive envelope: linear attack, exponential decay. `decay` = seconds until it has fallen by 60 dB. */
export const perc = (attack, decay) => (t) => (t < attack ? t / attack : Math.exp((-6.9 * (t - attack)) / decay));

const fn = (x) => (typeof x === 'function' ? x : () => x);
/** Rounds the corners of saw and square waves. Without it, high notes alias: inharmonic whistles below the note. */
const blep = (p, dp) => {
  if (p < dp) { p /= dp; return p + p - p * p - 1; }
  if (p > 1 - dp) { p = (p - 1) / dp; return p * p + p + p + 1; }
  return 0;
};

export class Synth {
  constructor(sr = 48000, seed = 1) { this.sr = sr; this.rand = random(seed); }

  range(a, b) { return a + (b - a) * this.rand(); }

  /** A signal from a function of time. */
  make(dur, f) {
    const x = new Float32Array(Math.max(1, Math.round(dur * this.sr)));
    for (let i = 0; i < x.length; i++) x[i] = f(i / this.sr);
    return x;
  }

  /** Oscillator: 'sine' 'tri' 'saw' 'square'. freq is a number or a function of time. */
  osc(shape, freq, dur) {
    const f = fn(freq);
    let p = shape === 'saw' ? 0.5 : 0;
    return this.make(dur, (t) => {
      const dp = Math.min(0.49, f(t) / this.sr), q = p;
      p += dp; if (p >= 1) p -= 1;
      if (shape === 'sine') return Math.sin(q * 2 * Math.PI);
      if (shape === 'tri') return 1 - 4 * Math.abs(((q + 0.25) % 1) - 0.5);
      if (shape === 'saw') return 2 * q - 1 - blep(q, dp);
      return (q < 0.5 ? 1 : -1) + blep(q, dp) - blep((q + 0.5) % 1, dp);
    });
  }

  /** Two-operator FM (Chowning 1973). ratio near an integer = bell or key, odd ratio = metal; a falling index = a struck sound. */
  fm(freq, ratio, index, dur) {
    const k = fn(index), w = 2 * Math.PI * freq;
    return this.make(dur, (t) => Math.sin(w * t + k(t) * Math.sin(w * ratio * t)));
  }

  /** 'white', 'pink' (−3 dB/octave: wind, breath, cymbals) or 'brown' (−6 dB/octave: rumble, explosions). */
  noise(dur, color = 'white') {
    let a = 0, b = 0, c = 0;
    return this.make(dur, () => {
      const w = this.rand() * 2 - 1;
      if (color === 'white') return w;
      if (color === 'brown') { a = 0.996 * a + 0.09 * w; return a; }
      a = 0.99765 * a + 0.099046 * w; b = 0.963 * b + 0.2965164 * w; c = 0.57 * c + 1.0526913 * w; // Kellet's pink filter
      return (a + b + c + 0.1848 * w) * 0.25;
    });
  }

  /** Plucked string (Karplus–Strong 1983, tuned as in Jaffe–Smith). bright 0…1, pick = where the string is plucked (0.05 bridge … 0.5 middle). */
  pluck(freq, dur, { t60 = 2, bright = 0.6, pick = 0.18 } = {}) {
    const damp = 0.02 + 0.48 * (1 - bright); // loop low-pass; it delays by `damp` samples, which must come off the delay line
    const period = this.sr / freq - damp, n = Math.floor(period - 0.1), frac = period - n;
    const ap = (1 - frac) / (1 + frac), loss = 10 ** (-3 / (freq * t60));
    const burst = new Float32Array(n), line = new Float32Array(n);
    let mean = 0, lp = 0;
    for (let i = 0; i < n; i++) { lp += (this.rand() * 2 - 1 - lp) * (0.25 + 0.7 * bright); burst[i] = lp; mean += lp / n; }
    const shift = Math.max(1, Math.round(pick * n));
    for (let i = 0; i < n; i++) line[i] = burst[i] - mean - (burst[(i + n - shift) % n] - mean); // a string has no harmonic where it is plucked
    let k = 0, last = 0, apIn = 0, apOut = 0;
    return this.make(dur, () => {
      const y = line[k], x = (1 - damp) * y + damp * last;
      last = y;
      apOut = ap * (x - apOut) + apIn; apIn = x;
      line[k] = apOut * loss; k = (k + 1) % n;
      return y;
    });
  }

  /** Struck body: a bank of decaying sines, partials = [[ratio, gain, t60], …]. Bars, bells, glass, wood, metal differ only in these numbers. */
  modes(freq, partials, dur) {
    const x = new Float32Array(Math.round(dur * this.sr));
    for (const [ratio, gain, t60] of partials) {
      const w = (2 * Math.PI * freq * ratio) / this.sr, r = 10 ** (-3 / (t60 * this.sr));
      if (w > 3) continue; // above Nyquist
      let y1 = 0, y2 = -Math.sin(w) * gain / r;
      for (let i = 0, c = 2 * r * Math.cos(w), d = r * r; i < x.length; i++) { const y = c * y1 - d * y2; y2 = y1; y1 = y; x[i] += y; }
    }
    return x;
  }

  /** State-variable filter 'low' 'band' 'high' (Simper's form: stays stable while the cutoff sweeps). cutoff: Hz or function of time. */
  filter(x, type, cutoff, q = 0.707) {
    const f = fn(cutoff), y = new Float32Array(x.length), k = 1 / q;
    let s1 = 0, s2 = 0, g = 0, a = 0;
    for (let i = 0; i < x.length; i++) {
      if (i % 16 === 0) { g = Math.tan(Math.PI * Math.min(0.45, Math.max(5, f(i / this.sr)) / this.sr)); a = 1 / (1 + g * (g + k)); }
      const v3 = x[i] - s2, v1 = a * s1 + a * g * v3, v2 = s2 + g * v1;
      s1 = 2 * v1 - s1; s2 = 2 * v2 - s2;
      y[i] = type === 'low' ? v2 : type === 'band' ? v1 * k : x[i] - k * v1 - v2;
    }
    return y;
  }

  /** Multiply by an envelope (function of time). */
  shape(x, env) { const y = new Float32Array(x.length); for (let i = 0; i < x.length; i++) y[i] = x[i] * env(i / this.sr); return y; }

  /** Soft saturation: adds harmonics, so that basses and explosions are heard on small speakers. */
  drive(x, k) { const y = new Float32Array(x.length), n = 1 / Math.tanh(k); for (let i = 0; i < x.length; i++) y[i] = Math.tanh(x[i] * k) * n; return y; }

  /** Sum of layers [signal, gain, start in seconds]. */
  mix(...layers) {
    let n = 1;
    for (const [x, , at = 0] of layers) n = Math.max(n, x.length + Math.round(at * this.sr));
    const y = new Float32Array(n);
    for (const [x, gain = 1, at = 0] of layers) { const o = Math.round(at * this.sr); for (let i = 0; i < x.length; i++) y[o + i] += x[i] * gain; }
    return y;
  }

  /** Last step of every one-shot: no DC, no click at either end, known peak. */
  finish(x, peak = 0.9) {
    const y = this.filter(x, 'high', 24), n = y.length, tail = Math.min(n >> 1, Math.round(0.012 * this.sr)), head = Math.min(24, n);
    let m = 1e-9;
    for (let i = 0; i < head; i++) y[i] *= i / head;
    for (let i = 0; i < tail; i++) y[n - 1 - i] *= i / tail;
    for (const v of y) m = Math.max(m, Math.abs(v));
    for (let i = 0; i < n; i++) y[i] *= peak / m;
    return y;
  }
}
