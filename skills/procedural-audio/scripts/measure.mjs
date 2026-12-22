// Judge sound without ears: renders every effect, instrument and the song, measures them, and fails when a number is off.
//   node measure.mjs              table + checks
//   node measure.mjs --wav out/   also writes WAV files, for people who can listen
import { mkdirSync, writeFileSync } from 'node:fs';
import { EFFECTS, INSTRUMENTS, render, zone } from './sounds.mjs';
import { chart, compose } from './song.mjs';
import { Synth, hz } from './dsp.mjs';

const SR = 48000, db = (x) => 20 * Math.log10(Math.max(x, 1e-9)), problems = [];
const check = (ok, text) => { if (!ok) problems.push(text); };

// ───────────────────────────── measurements
/** Loudness after ITU-R BS.1770 / EBU R128: K-weighting (two biquads), 400 ms blocks, two gates → { integrated, max } in LUFS. */
export function loudness({ L, R }, sr = SR) {
  const biquad = (x, b0, b1, b2, a1, a2) => { const y = new Float64Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; } return y; };
  const weigh = (x) => { // high shelf +4 dB above 1.7 kHz (the head), then a high-pass at 38 Hz; formulas valid for any sample rate
    let K = Math.tan((Math.PI * 1681.974) / sr), Q = 0.70717, V = 10 ** (3.99984 / 20), W = V ** 0.49967, a = 1 + K / Q + K * K;
    const y = biquad(x, (V + (W * K) / Q + K * K) / a, (2 * (K * K - V)) / a, (V - (W * K) / Q + K * K) / a, (2 * (K * K - 1)) / a, (1 - K / Q + K * K) / a);
    K = Math.tan((Math.PI * 38.13547) / sr); Q = 0.50033; a = 1 + K / Q + K * K;
    return biquad(y, 1, -2, 1, (2 * (K * K - 1)) / a, (1 - K / Q + K * K) / a);
  };
  const ch = [weigh(L), weigh(R || L)], size = Math.min(L.length, Math.round(0.4 * sr)), hop = Math.max(1, size >> 2), blocks = [];
  for (let o = 0; o + size <= L.length; o += hop) { let e = 0; for (const x of ch) for (let i = o; i < o + size; i++) e += x[i] * x[i]; blocks.push(e / size); }
  const lufs = (e) => -0.691 + 10 * Math.log10(Math.max(e, 1e-12)), mean = (a) => a.reduce((s, v) => s + v, 0) / Math.max(1, a.length);
  const loud = blocks.filter((e) => lufs(e) > -70), gated = loud.filter((e) => lufs(e) > lufs(mean(loud)) - 10);
  return { integrated: lufs(mean(gated)), max: lufs(Math.max(...blocks)) };
}
/** Magnitude spectrum of a Hann-windowed piece (radix-2 FFT). */
export function spectrum(x, from = 0, size = 16384) {
  const re = new Float64Array(size), im = new Float64Array(size);
  for (let i = 0; i < size; i++) { let j = 0; for (let b = 1, k = i; b < size; b <<= 1, k >>= 1) j = (j << 1) | (k & 1); re[j] = (x[from + i] || 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size)); }
  for (let len = 2; len <= size; len <<= 1) for (let i = 0; i < size; i += len) for (let k = 0; k < len / 2; k++) {
    const w = (-2 * Math.PI * k) / len, c = Math.cos(w), s = Math.sin(w), p = i + k, q = p + len / 2, a = re[q] * c - im[q] * s, b = re[q] * s + im[q] * c;
    re[q] = re[p] - a; im[q] = im[p] - b; re[p] += a; im[p] += b;
  }
  return Float64Array.from({ length: size / 2 }, (_, i) => Math.hypot(re[i], im[i]));
}
/** Centre of gravity of the spectrum in Hz: 100–500 dull and heavy, 1–3 k natural, above 6 k thin or harsh. */
export const centroid = (x, sr = SR) => { let a = 0, b = 0; for (let o = 0; o < x.length; o += 8192) spectrum(x, o).forEach((m, i) => { a += (m * m * i * sr) / 16384; b += m * m; }); return a / (b || 1); };
/** Deviation from the target pitch in cents. One line: spectral peak near the fundamental, refined by a parabola through its log
 *  magnitudes. A cluster of detuned voices (chorus): centre of gravity of the lines, because that is the pitch we hear. */
export const cents = (x, f, { sr = SR, size = 32768, cluster = false } = {}) => {
  const m = spectrum(x, Math.round(0.05 * sr), size), k0 = (f * size) / sr, a = Math.floor(k0 * 0.97), b = Math.ceil(k0 * 1.03);
  let k = a, sum = 0, moment = 0;
  for (let i = a; i <= b; i++) { if (m[i] > m[k]) k = i; sum += m[i] ** 2; moment += i * m[i] ** 2; }
  const [l, c, r] = [m[k - 1], m[k], m[k + 1]].map((v) => Math.log(v + 1e-12)), top = cluster ? moment / sum : k + (0.5 * (l - r)) / (l - 2 * c + r);
  return 1200 * Math.log2((top * sr) / size / f);
};
/** Detuned voices beat against each other: measure loops over several rounds, or the result depends on where the window falls. */
const repeat = (x, n) => Float32Array.from({ length: n }, (_, i) => x[i % x.length]);
/** A click = a jump in the slope that is much larger than anything around it. */
export const click = (x, at) => { const bend = (i) => Math.abs(x[(i - 1 + x.length) % x.length] - 2 * x[i % x.length] + x[(i + 1) % x.length]); let here = 0, around = 1e-9; for (let i = -2; i <= 2; i++) here = Math.max(here, bend(at + i + x.length)); for (let i = 50; i < 4000; i++) around = Math.max(around, bend(at + i)); return here / around; };
/** What a phone speaker leaves over: nothing much below 450 Hz. */
export const phone = ({ L, R }) => { const s = new Synth(SR), cut = (x) => s.filter(s.filter(x, 'high', 450), 'high', 450); return { L: cut(L), R: R && cut(R) }; };
const basics = (x) => { let peak = 0, sum = 0, sq = 0; for (const v of x) { peak = Math.max(peak, Math.abs(v)); sum += v; sq += v * v; } return { peak, dc: sum / x.length, rms: Math.sqrt(sq / x.length), finite: Number.isFinite(sq) }; };

/** Offline mixdown with the player's own rules (zones, envelopes, gains, layers), without master effects and reverb. */
export function mixdown(song, { from = 0, seconds = 20, intensity = 1 } = {}) {
  const n = Math.round(seconds * SR), L = new Float32Array(n), R = new Float32Array(n), spb = 60 / song.bpm, cache = new Map();
  for (const k of song.tracks) if (k.layer <= intensity) for (const note of k.notes) {
    const start = Math.round((note.t - from) * spb * SR); if (start < 0 || start >= n) continue;
    const d = INSTRUMENTS[k.instrument], z = zone(k.instrument, note.midi); if (!cache.has(z.key)) cache.set(z.key, render(z.key, SR));
    const b = cache.get(z.key), level = d.vol * note.v ** 1.6 * 10 ** (k.gain / 20), hold = d.drum ? 1e9 : note.d * spb, a = (k.pan + 1) * Math.PI / 4, gl = Math.cos(a) * 1.414, gr = Math.sin(a) * 1.414;
    for (let i = 0; start + i < n; i++) {
      const t = i / SR; if (!d.drum && t > hold + d.r * 1.6) break;
      let p = i * z.rate; if (b.loop) p %= b.L.length; else if (p >= b.L.length - 1) break;
      const j = Math.floor(p), f = p - j, q = (j + 1) % b.L.length, env = (d.a > 0.003 ? Math.min(1, t / Math.min(d.a, hold)) : 1) * (t > hold ? Math.exp(-(t - hold) / (d.r / 4)) : 1) * level, right = b.R || b.L;
      L[start + i] += (b.L[j] + (b.L[q] - b.L[j]) * f) * env * gl; R[start + i] += (right[j] + (right[q] - right[j]) * f) * env * gr;
    }
  }
  return { L, R };
}
export function wav({ L, R }, sr = SR) {
  const n = L.length, b = Buffer.alloc(44 + n * 4); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) for (const [k, x] of [L, R || L].entries()) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, x[i])) * 32767), 44 + i * 4 + k * 2);
  return b;
}

// ───────────────────────────── report
if (import.meta.url === new URL(process.argv[1], 'file://').href) {
  const out = process.argv.includes('--wav') ? process.argv[process.argv.indexOf('--wav') + 1] : null; if (out) mkdirSync(out, { recursive: true });
  const save = (name, d) => { if (out) writeFileSync(`${out}/${name}.wav`, wav(d)); };
  for (const n of Object.keys(EFFECTS)) render(`fx|${n}|0`); // first calls are slow until the code is compiled
  console.log('effect      seconds  LUFS in the mix  on a phone  centroid  render');
  for (const [n, d] of Object.entries(EFFECTS)) for (let v = 0; v < d.n; v++) {
    const t = performance.now(), b = render(`fx|${n}|${v}`, SR), ms = performance.now() - t, s = basics(b.L), c = centroid(b.L), l = loudness(b).max, loss = loudness(phone(b)).max - l, id = `${n}#${v}`; if (!v) { console.log(n.padEnd(11), (b.L.length / SR).toFixed(2).padStart(6), (l + db(d.vol)).toFixed(1).padStart(12), (loss.toFixed(1) + ' dB').padStart(14), c.toFixed(0).padStart(7) + ' Hz', ms.toFixed(1).padStart(6) + ' ms'); save(n, b); }
    check(loss > -9, `${id}: ${loss.toFixed(1)} dB on a phone speaker, needs harmonics or noise above 450 Hz`);
    check(s.finite && s.peak <= 1, `${id}: broken or clipping (${s.peak})`); check(Math.abs(s.dc) < 0.01, `${id}: DC offset ${s.dc.toFixed(3)}`); check(Math.abs(b.L.at(-1)) < 0.004 && Math.abs(b.L[0]) < 0.02, `${id}: starts or ends with a step`); check(c > 60 && c < 9000, `${id}: centroid ${c.toFixed(0)} Hz`); check(l + db(d.vol) > -26 && l + db(d.vol) < -10, `${id}: ${(l + db(d.vol)).toFixed(1)} LUFS in the mix`);
    if (v) { const a = render(`fx|${n}|0`).L; check(a.length !== b.L.length || a.some((x, i) => x !== b.L[i]), `${id}: same as variation 0`); }
  }
  console.log('\ninstrument  worst tuning  seam');
  for (const [n, d] of Object.entries(INSTRUMENTS)) if (!d.drum) {
    let worst = 0, seam = 0; for (let m = d.lo; m <= d.hi; m += d.step) { const b = render(`in|${n}|${m}`, SR), mono = b.R ? b.L.map((x, i) => x + b.R[i]) : b.L, e = b.loop ? cents(repeat(mono, 1 << 18), hz(m), { size: 1 << 17, cluster: true }) : cents(mono, hz(m)); if (Math.abs(e) > Math.abs(worst)) worst = e; if (b.loop) seam = Math.max(seam, click(b.L, 0)); }
    console.log(n.padEnd(11), (worst.toFixed(1) + ' cents').padStart(12), d.loop ? seam.toFixed(2).padStart(5) : ''); check(Math.abs(worst) < 6, `${n}: ${worst.toFixed(1)} cents off`); check(seam < 1.3, `${n}: click at the loop point (${seam.toFixed(2)})`);
  }
  console.log('\nsong   bpm  verse  chorus LUFS   peak   low/mid/high %   notes at once');
  for (const seed of [1, 2, 3, 4]) {
    const s = compose({ seed }), at = (name) => s.sections.find((q) => q.name === name).startBeat, m = mixdown(s, { from: at('chorus'), seconds: 14 }), a = loudness(m).integrated, v = loudness(mixdown(s, { from: at('verse'), seconds: 12 })).integrated, p = basics(m.L).peak, e = [0, 0, 0];
    for (let o = 0; o < m.L.length; o += 48000) spectrum(m.L, o).forEach((x, i) => { const f = (i * SR) / 16384; e[f < 200 ? 0 : f < 3000 ? 1 : 2] += x * x; }); const sum = e[0] + e[1] + e[2], ends = s.tracks.flatMap((k) => k.notes.flatMap((n) => [[n.t, 1], [n.t + n.d + 0.3, -1]])).sort((x, y) => x[0] - y[0]); let now = 0, top = 0; for (const [, d] of ends) top = Math.max(top, (now += d));
    console.log(String(seed).padEnd(5), String(s.bpm).padStart(4), v.toFixed(1).padStart(7), a.toFixed(1).padStart(8), p.toFixed(2).padStart(10), e.map((x) => ((100 * x) / sum).toFixed(0).padStart(5)).join(''), String(top).padStart(12)); if (seed === 1) save('song', m);
    check(a > -20 && a < -13, `song ${seed}: ${a.toFixed(1)} LUFS`); check(e[2] / sum < 0.25 && e[0] / sum < 0.75, `song ${seed}: unbalanced spectrum`); check(JSON.stringify(compose({ seed })) === JSON.stringify(s), `song ${seed}: not deterministic`);
    for (const k of s.tracks) if (!INSTRUMENTS[k.instrument].drum) for (const n of k.notes) check(s.scale.includes(n.midi % 12), `song ${seed} ${k.id}: ${n.midi} is not in the scale`);
    for (let level = 0; level < 4; level++) { const c = chart(s, { level }), real = new Set(s.tracks.flatMap((k) => k.notes.map((n) => n.t))); check(c.every((n) => real.has(n.t)), `chart ${seed}/${level}: note that nobody plays`); c.forEach((n, i) => { if (i) check((n.t - c[i - 1].t) * 60 / s.bpm > [0.4, 0.2, 0.11, 0.08][level], `chart ${seed}/${level}: too close at ${n.t}`); }); }
  }
  console.log(problems.length ? `\n${problems.length} problems\n  ${problems.slice(0, 20).join('\n  ')}` : '\nall checks passed'); process.exitCode = problems.length ? 1 : 0;
}
