// Game effects and eight instruments made with dsp.mjs. The first twelve are commented; more.mjs holds the rest. This file is also the render worker: see the last lines.
import { Synth, curve, hz, perc } from './dsp.mjs';
import { MORE } from './more.mjs'; // remove this line and `...MORE` for a smaller library

/** Every effect: n = number of variations (repeated sounds need 3–4), vol = place in the mix, make = recipe. A pair [left, right] is stereo. */
export const EFFECTS = {
  click: { n: 2, vol: 0.35, make: (s) => s.mix([s.modes(s.range(1850, 2050), [[1, 1, 0.05], [1.74, 0.5, 0.03]], 0.07)], [s.shape(s.noise(0.07), perc(0.0004, 0.008)), 0.25]) },

  coin: { n: 2, vol: 0.5, make: (s) => { // two small bells, the second one a fourth higher and louder
    const i = s.range(1.8, 2.6), bell = (f, d) => s.shape(s.fm(f, 3.01, curve(0, i, d * 0.5, 0.15), d), perc(0.001, d));
    return s.mix([bell(1244, 0.3), 0.7], [bell(1661, 0.7), 1, s.range(0.05, 0.062)], [bell(3322, 0.4), 0.15, 0.055]);
  } },

  jump: { n: 3, vol: 0.5, make: (s) => { // rising pitch = going up; the square wave carries it on small speakers
    const k = s.range(0.95, 1.06), f = curve(0, 310 * k, 0.13, 760 * k, 0.2, 820 * k), body = s.mix([s.osc('tri', f, 0.24)], [s.filter(s.osc('square', f, 0.24), 'low', 3400), 0.75]);
    return s.mix([s.shape(body, perc(0.004, 0.22))], [s.shape(s.filter(s.noise(0.1), 'band', 1400, 1), perc(0.002, 0.07)), 0.4]);
  } },

  land: { n: 3, vol: 0.6, make: (s) => s.mix([s.drive(s.shape(s.osc('sine', curve(0, 210, 0.05, 105, 0.2, 70), 0.24), perc(0.001, 0.2)), 2.4), 0.6], [s.shape(s.filter(s.noise(0.12, 'pink'), 'band', s.range(700, 950), 0.7), perc(0.001, 0.08)), 3.4]) },

  step: { n: 4, vol: 0.48, make: (s) => { // heel, then toe: two contacts are what makes it a step and not a tap
    const f = s.range(380, 560), toe = s.range(0.04, 0.06), part = (hzz, d) => s.shape(s.filter(s.noise(0.09, 'pink'), 'band', hzz, 1.6), perc(0.001, d));
    return s.mix([part(f, 0.05)], [part(f * 3.1, 0.03), 0.5], [part(f * 1.5, 0.045), 0.55, toe], [part(f * 5, 0.05), 0.3, toe]);
  } },

  clang: { n: 3, vol: 0.55, make: (s) => { // steel on steel: ratios of a free bar with a little scatter, highs die first
    const p = [1, 1.51, 2.13, 2.76, 3.42, 4.17, 5.4, 6.8, 8.9].map((r, i) => [r * s.range(0.985, 1.015), 0.9 ** i * s.range(0.6, 1), 1.3 / (1 + i * 0.55)]);
    return s.mix([s.modes(s.range(690, 760), p, 1.4)], [s.shape(s.filter(s.noise(0.05), 'high', 3000), perc(0.0003, 0.02)), 1.8]);
  } },

  laser: { n: 2, vol: 0.45, make: (s) => { const k = s.range(0.94, 1.06), f = curve(0, 1900 * k, 0.05, 900, 0.3, 160 * k), x = s.mix([s.osc('saw', f, 0.32)], [s.osc('square', (t) => f(t) * 0.502, 0.32), 0.5]); return s.shape(s.drive(s.filter(x, 'low', curve(0, 9000, 0.3, 700), 2.5), 1.6), perc(0.001, 0.32)); } },

  explosion: { n: 3, vol: 1, make: (s) => { // crack, body, sub, debris: one layer for every phase of the event
    const side = () => {
      const body = s.drive(s.shape(s.filter(s.noise(1.7, 'brown'), 'low', curve(0, 6500, 0.14, 2200, 1.4, 220)), perc(0.003, 1.5)), 3.6);
      const crack = s.shape(s.filter(s.noise(0.05), 'high', 900), perc(0.0004, 0.03));
      const debris = Array.from({ length: 26 }, () => [s.shape(s.filter(s.noise(0.05), 'band', s.range(700, 4200), 2.5), perc(0.001, s.range(0.015, 0.05))), s.range(0.1, 0.5), 0.12 + 1.1 * s.rand() ** 1.7]);
      return s.mix([body, 1], [crack, 1.6], ...debris);
    };
    const sub = s.shape(s.osc('sine', curve(0, 105, 0.09, 52, 0.7, 31), 0.9), perc(0.002, 0.85));
    return [s.mix([side()], [sub, 0.8]), s.mix([side()], [sub, 0.8])];
  } },

  whoosh: { n: 3, vol: 0.5, make: (s) => { const top = s.range(1900, 2600), x = s.filter(s.noise(0.42, 'pink'), 'band', curve(0, 320, 0.17, top, 0.42, 480), 1.3); return s.shape(x, (t) => Math.sin(Math.PI * Math.min(1, t / 0.42) ** 0.75) ** 2); } },

  glass: { n: 3, vol: 0.55, make: (s) => { // one impact and two dozen shards, each a tiny bell of its own
    const side = () => s.mix([s.shape(s.filter(s.noise(0.06), 'high', 2500), perc(0.0004, 0.04)), 0.9], ...Array.from({ length: 24 }, () => { const f = s.range(1700, 7200); return [s.modes(f, [[1, 1, s.range(0.06, 0.3)], [1.53, 0.5, 0.09], [2.31, 0.3, 0.05]], 0.4), s.range(0.08, 0.35), 0.42 * s.rand() ** 1.8]; }));
    return [side(), side()];
  } },

  powerup: { n: 1, vol: 0.5, make: (s) => { // rising pentatonic run, then a bright chord
    const note = (m, d) => s.shape(s.filter(s.mix([s.osc('square', hz(m), d), 0.5], [s.osc('saw', hz(m) * 1.004, d), 0.5]), 'low', curve(0, 5200, d, 1200), 1), perc(0.003, d));
    return s.mix(...[60, 62, 64, 67, 69, 72, 74, 76].map((m, i) => [note(m, 0.2), 0.7, i * 0.045]), ...[72, 76, 79, 84].map((m) => [note(m, 0.75), 0.45, 0.36]));
  } },

  splash: { n: 3, vol: 0.55, make: (s) => { // a slap of noise, then bubbles: short sines that rise as they shrink (Minnaert)
    const drops = Array.from({ length: 22 }, () => { const f = s.range(260, 1500), d = s.range(0.03, 0.1); return [s.shape(s.osc('sine', curve(0, f, d, f * s.range(1.5, 2.3)), d), perc(0.004, d)), s.range(0.08, 0.3), 0.05 + 0.6 * s.rand() ** 1.5]; });
    return s.mix([s.shape(s.filter(s.noise(0.6, 'pink'), 'band', curve(0, 2600, 0.5, 700), 0.8), perc(0.004, 0.45)), 1.5], ...drops);
  } },

  ...MORE,
};

// ───────────────────────────── instruments
/** Seconds of a looped instrument. Everything inside (pitches, detuning, vibrato) is rounded to whole cycles per LOOP,
 *  so the buffer is periodic by construction: no crossfade, no click, no seam. */
const LOOP = 2, whole = (f) => Math.round(f * LOOP) / LOOP;
/** Filters need time to settle: run the material twice and keep the second round. */
const settled = (s, x, type, cutoff, q) => { const twice = new Float32Array(x.length * 2); twice.set(x); twice.set(x, x.length); return s.filter(twice, type, cutoff, q).slice(x.length); };

/** step = semitones per rendered zone, loop = sustained, a / r = attack and release of the player's envelope, vol = level in the mix. */
export const INSTRUMENTS = {
  kick: { drum: true, vol: 1, r: 0.1, make: (s) => s.mix([s.drive(s.shape(s.osc('sine', curve(0, 190, 0.028, 82, 0.12, 50, 0.4, 44), 0.42), perc(0.0006, 0.4)), 1.7)], [s.shape(s.filter(s.noise(0.02), 'high', 2500), perc(0.0002, 0.009)), 0.35]) },
  snare: { drum: true, vol: 0.7, r: 0.1, make: (s) => s.mix([s.modes(186, [[1, 1, 0.16], [1.72, 0.6, 0.1]], 0.3)], [s.shape(s.filter(s.noise(0.3), 'high', 1700), perc(0.0005, 0.21)), 0.8]) },
  hat: { drum: true, vol: 0.28, r: 0.04, make: (s) => s.shape(s.filter(s.mix([s.noise(0.12), 1], ...[4171, 5417, 6353, 7919].map((f) => [s.osc('square', f, 0.12), 0.25])), 'high', 7000), perc(0.0004, 0.08)) },
  bass: { lo: 28, hi: 55, step: 4, vol: 0.75, a: 0.002, r: 0.06, make: (s, f) => { const d = 1.8; return s.shape(s.drive(s.mix([s.filter(s.osc('saw', f, d), 'low', curve(0, 1900, 0.14, 620, d, 240), 1.3), 0.8], [s.osc('sine', f, d), 0.7]), 1.5), perc(0.003, 2.6)); } },
  pluck: { lo: 48, hi: 91, step: 4, vol: 0.6, a: 0.002, r: 0.18, make: (s, f) => s.pluck(f, 1.6, { t60: 1.5, bright: 0.72, pick: 0.13 }) },
  bell: { lo: 60, hi: 96, step: 5, vol: 0.4, a: 0.002, r: 0.5, make: (s, f) => s.mix([s.shape(s.fm(f, 3.5, curve(0, 1.6, 1.2, 0.1), 1.8), perc(0.001, 1.7))], [s.shape(s.fm(f * 1.002, 1, curve(0, 0.5, 1, 0.05), 1.8), perc(0.001, 1.9)), 0.6]) },
  pad: { lo: 48, hi: 81, step: 5, loop: true, vol: 0.34, a: 0.35, r: 0.8, make: (s, f) => { // three saws a few whole cycles apart, weighted differently in each ear
    const F = whole(f), d = Math.max(1, Math.round(f * 0.0035 * LOOP)) / LOOP, voices = [F - d, F, F + d].map((x) => s.osc('saw', x, LOOP));
    const side = (...w) => settled(s, s.mix(...voices.map((x, i) => [x, w[i]])), 'low', Math.min(3600, f * 3.6), 0.7);
    return [side(0.55, 0.4, 0.2), side(0.2, 0.4, 0.55)];
  } },
  lead: { lo: 60, hi: 91, step: 4, loop: true, vol: 0.42, a: 0.012, r: 0.12, make: (s, f) => { const F = whole(f); let p = 0; const x = s.make(LOOP, (t) => { const q = p; p += (F * (1 + 0.0045 * Math.sin(2 * Math.PI * 5.5 * t))) / s.sr; return Math.sin(2 * Math.PI * q) + 0.42 * Math.sin(4 * Math.PI * q) + 0.2 * Math.sin(6 * Math.PI * q) + 0.08 * Math.sin(8 * Math.PI * q); }); return x; } },
};

/** Zone that plays a note: { key, rate }. One buffer per `step` semitones, shifted by at most step / 2: small enough to sound natural. */
export const zone = (name, midi) => {
  const d = INSTRUMENTS[name];
  if (d.drum) return { key: `in|${name}|0`, rate: 1 };
  while (midi < d.lo) midi += 12;
  while (midi > d.hi) midi -= 12;
  const m = d.lo + Math.round((midi - d.lo) / d.step) * d.step;
  return { key: `in|${name}|${m}`, rate: 2 ** ((midi - m) / 12) };
};

const hash = (text) => { let h = 2166136261; for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

/** Render any buffer from its key: 'fx|coin|1' or 'in|pluck|60' → { L, R, loop }. The key is the whole description, so it can cross to a worker. */
export function render(key, sr = 48000) {
  const [kind, name, n] = key.split('|'), s = new Synth(sr, hash(key)), pair = (x) => (Array.isArray(x) ? x : [x]);
  const d = kind === 'fx' ? EFFECTS[name] : INSTRUMENTS[name], loop = !!d.loop;
  let ch = pair(kind === 'fx' ? d.make(s) : d.make(s, hz(+n)));
  if (!loop) ch = ch.map((x) => s.finish(x));
  else { let m = 0; for (const x of ch) for (const v of x) m = Math.max(m, Math.abs(v)); ch = ch.map((x) => x.map((v) => (v * 0.8) / m)); }
  return { L: ch[0], R: ch[1] || null, loop };
}

// Used as a module worker, this file answers { key, sr } with the finished samples.
if (typeof document === 'undefined' && typeof self !== 'undefined' && self.name === 'render') {
  self.onmessage = ({ data: { key, sr } }) => { const d = render(key, sr); self.postMessage({ key, ...d }, [...new Set([d.L.buffer, ...(d.R ? [d.R.buffer] : [])])]); };
  self.postMessage({ ready: true });
}
