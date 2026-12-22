// A generative song as plain data: endless, deterministic, adaptive. No sound in here, only decisions about notes.
import { random } from './dsp.mjs';

const mod = (a, n) => ((a % n) + n) % n;

/** Tracks: layer = intensity (0…1) from which the part is heard; gain in dB; pan −1…1; send = share of the reverb. */
const TRACKS = {
  pad: { instrument: 'pad', layer: 0, gain: -8, pan: 0, send: 0.4 },
  bass: { instrument: 'bass', layer: 0.15, gain: -7, pan: 0, send: 0 },
  pluck: { instrument: 'pluck', layer: 0.3, gain: -5, pan: 0.25, send: 0.25 },
  kick: { instrument: 'kick', layer: 0.4, gain: -6, pan: 0, send: 0 },
  snare: { instrument: 'snare', layer: 0.5, gain: -5, pan: 0, send: 0.12 },
  hat: { instrument: 'hat', layer: 0.5, gain: -2, pan: -0.15, send: 0 },
  lead: { instrument: 'lead', layer: 0.6, gain: -4, pan: -0.1, send: 0.3 },
  bell: { instrument: 'bell', layer: 0.8, gain: -6, pan: 0.35, send: 0.45 },
};
/** Natural minor. Chords are scale degrees: 0 = i, 2 = III, 3 = iv, 5 = VI, 6 = VII. All loops end on a chord that wants to go home. */
const SCALE = [0, 2, 3, 5, 7, 8, 10];
const VERSES = [[0, 5, 2, 6], [0, 2, 5, 6], [0, 3, 5, 6]], CHORUSES = [[5, 6, 0, 2], [5, 2, 6, 0], [3, 5, 0, 6]];
/** One bar in eighths: x = new note, - = hold, . = rest. */
const RHYTHMS = ['x-x-x---', 'x--x--x-', '..x-x-x-', 'x-xxx---', 'x---x-x-'];
const FORM = [{ name: 'verse', bars: 8, energy: 0.6 }, { name: 'verse', bars: 8, energy: 0.7 }, { name: 'chorus', bars: 8, energy: 1 }, { name: 'break', bars: 4, energy: 0.3 }, { name: 'build', bars: 4, energy: 0.6 }];

/** One part (32 bars) of an endless song. Same seed → same key, tempo, theme; `part` counts up and varies the arrangement. */
export function compose({ seed = 1, bpm = 0, key = null, part = 0 } = {}) {
  const song = random(seed * 7919 + 1), rand = random(seed * 7919 + 101 * part + 2), pick = (list, r = rand) => list[Math.floor(r() * list.length)];
  // Decisions of the whole song come from `song`, always in this order; decisions of this part come from `rand`.
  const tonic = Math.floor(song() * 12), tempo = bpm || Math.round(96 + song() * 26), root = key ?? tonic;
  const verse = pick(VERSES, song), chorus = pick(CHORUSES, song), theme = [motif(song, pick), motif(song, pick)];
  const note = (degree, base) => base + mod(root - base, 12) + SCALE[mod(degree, 7)] + 12 * Math.floor(degree / 7); // scale degree → midi, 0 = lowest tonic ≥ base
  const T = Object.fromEntries(Object.keys(TRACKS).map((id) => [id, []])), chords = [], sections = [];
  const put = (id, t, d, midi, v) => T[id].push({ t: +(t + (id === 'kick' ? 0 : (rand() - 0.5) * 0.012)).toFixed(4), d, midi, v: +Math.min(1, v * (0.94 + rand() * 0.12)).toFixed(3) });
  let beat = 0, voicing = null;

  for (const [index, s] of FORM.entries()) {
    const loop = s.name === 'chorus' ? chorus : verse, first = beat, quiet = s.name === 'break', full = s.name === 'chorus', lift = FORM[index + 1]?.energy > s.energy + 0.2;
    sections.push({ ...s, startBeat: beat, endBeat: beat + s.bars * 4 });
    for (let bar = 0; bar < s.bars; bar++, beat += 4) {
      const degree = loop[bar % 4], next = loop[(bar + 1) % 4], last = bar === s.bars - 1;
      chords.push({ t: beat, d: 4, degree, pcs: [0, 2, 4].map((i) => note(degree + i, 60) % 12), root: note(degree, 60) % 12 });

      // Pad: the inversion nearest to the previous one. Common tones stay, the others move by a step.
      voicing = nearest([0, 1, 2].flatMap((inv) => [-7, 0].map((o) => [0, 2, 4].map((i, k) => note(degree + i + o + (k < inv ? 7 : 0), 60)).sort((a, b) => a - b))), voicing);
      for (const m of voicing) put('pad', beat, 4, m, quiet ? 0.75 : 0.62);

      // Bass: root on the kick, fifth or octave between, a step into the next root at the end of the bar.
      const low = (g) => { const m = note(g, 28); return m > 42 ? m - 12 : m; };
      if (quiet) put('bass', beat, 3.5, low(degree), 0.6);
      else for (const [t, d, m] of [[0, 1.4, low(degree)], [1.5, 0.45, low(degree)], [2, 0.9, low(degree) + 7], [3, 0.45, low(degree)], [3.5, 0.45, low(next) + (rand() < 0.5 ? 2 : -2)]]) put('bass', beat + t, d, inScale(m, root), t === 0 ? 0.9 : 0.7);

      // Broken chords in eighths; sixteenths in the chorus.
      const step = full ? 0.25 : 0.5, shape = [0, 2, 4, 7, 4, 2, 7, 9];
      for (let i = 0; i < 4 / step; i++) if (!quiet || i % 2 === 0) put('pluck', beat + i * step, step * 1.6, note(degree + shape[(i * (full ? 3 : 1)) % 8], 60), i % (1 / step) ? 0.45 : 0.65);

      // Drums: steady kick and backbeat, ghost notes, a fill at the end of every section.
      if (!quiet) {
        for (const t of full ? [0, 1, 2, 3] : [0, 2.5]) put('kick', beat + t, 0.5, 36, 0.95);
        if (rand() < 0.4) put('kick', beat + 3.75, 0.25, 36, 0.6);
        for (const t of [1, 3]) put('snare', beat + t, 0.5, 38, 0.85);
        if (rand() < 0.5) put('snare', beat + pick([1.75, 2.25, 3.25]), 0.25, 38, 0.25);
        for (let i = 0; i < 8; i++) put('hat', beat + i / 2, 0.25, 42, i % 2 ? 0.75 : 0.45);
        if (full) for (let i = 0; i < 8; i++) put('hat', beat + i / 2 + 0.25, 0.2, 42, 0.3);
        if (last) for (let i = 0; i < 8; i++) put('snare', beat + 2 + i / 4, 0.25, 38, 0.35 + 0.08 * i);
      }
      if (lift && bar >= s.bars - 2) for (let i = 0; i < 8; i++) put('hat', beat + i / 2, 0.2, 42, 0.4 + 0.06 * i);
    }
    // Melody: a two-bar idea, its echo, its variation, a close. That is what people remember; random notes are not.
    if (full || s.name === 'verse') {
      const id = full || index === 1 ? 'lead' : 'bell', m = theme[full ? 1 : 0];
      for (let bar = 0; bar < s.bars; bar++) melody(id, first + bar * 4, m[bar % 2], loop[bar % 4], bar, s.bars);
    }
  }

  function melody(id, t0, idea, degree, bar, bars) {
    const phrase = bar % 4, close = phrase === 3, base = id === 'bell' ? 72 : 67;
    idea.forEach(({ at, len, step }, i) => {
      if (close && i > 1) return; // phrases end early and leave room to breathe
      let g = idea[0].step + step + (phrase === 2 ? 1 : 0); // third bar: the idea one step higher
      if (at % 2 === 0 || close) g = onChord(g, degree); // strong beats sit on chord tones, the notes between may pass
      if (close && i === 1) { g = onChord(bar === bars - 1 ? 0 : g, degree); len = 2.5; }
      put(id, t0 + at, len * 0.92, note(g, base), at % 2 === 0 ? 0.85 : 0.68);
    });
  }
  const tracks = Object.entries(TRACKS).map(([id, t]) => ({ id, ...t, notes: T[id].sort((a, b) => a.t - b.t) }));
  return { seed, part, bpm: tempo, key: root, scale: SCALE.map((x) => (x + root) % 12), beatsPerBar: 4, beats: beat, sections, chords, tracks };
}

/** Two bars of melody: rhythm + contour in scale steps. Mostly steps, one leap, and the way back after a leap. */
function motif(r, pick) {
  return [0, 1].map((bar) => {
    const rhythm = pick(RHYTHMS, r), notes = [];
    let step = bar ? 2 : 0, leap = 0;
    for (let i = 0; i < 8; i++) {
      if (rhythm[i] !== 'x') continue;
      let len = 1; while (rhythm[i + len] === '-') len++;
      notes.push({ at: i / 2, len: len / 2, step });
      const move = leap ? -Math.sign(leap) : r() < 0.22 ? (r() < 0.7 ? 3 : -3) : r() < 0.55 ? 1 : -1;
      leap = Math.abs(move) > 2 ? move : 0;
      step = Math.max(-3, Math.min(7, step + move));
    }
    return notes;
  });
}
const onChord = (g, degree) => { let best = g, d = 99; for (let x = g - 3; x <= g + 3; x++) if ([0, 2, 4].includes(mod(x - degree, 7)) && Math.abs(x - g) < d) { d = Math.abs(x - g); best = x; } return best; };
const nearest = (list, prev) => { const cost = (v) => (prev ? v.reduce((a, m, i) => a + Math.abs(m - prev[i]), 0) : 0) + Math.abs((v[0] + v[2]) / 2 - 64) * 0.4; return list.reduce((a, b) => (cost(b) < cost(a) ? b : a)); };
const inScale = (m, root) => (SCALE.includes(mod(m - root, 12)) ? m : m + (SCALE.includes(mod(m + 1 - root, 12)) ? 1 : -1));

/** Notes for a rhythm game, taken from the song itself, so what players hit is what they hear.
 *  level 0 easy … 3 expert → [{ t, hold, lane, midi, track }] in beats. */
export function chart(song, { level = 1, lanes = 4 } = {}) {
  const [gap, perSecond] = [[0.42, 2.4], [0.21, 3.6], [0.12, 5.6], [0.085, 9]][level], spb = 60 / song.bpm; // shortest distance in s, density
  const weight = { lead: 1, bell: 0.95, pluck: 0.55, bass: 0.5, snare: 0.5, kick: 0.45 }, out = [];
  const strength = (t) => (Math.abs(t - Math.round(t / 4) * 4) < 0.03 ? 1 : Math.abs(t - Math.round(t)) < 0.03 ? 0.7 : Math.abs(t * 2 - Math.round(t * 2)) < 0.06 ? 0.4 : 0.15);
  for (let bar = 0; bar < song.beats / 4; bar++) {
    // The leading part of this bar carries it; the others only fill long rests. A chart that jumps between parts feels random.
    const parts = song.tracks.filter((k) => weight[k.id]).map((k) => ({ k, notes: k.notes.filter((n) => Math.floor(n.t / 4 + 0.01) === bar) })).filter((p) => p.notes.length > 1 || (p.notes.length && weight[p.k.id] > 0.9)).sort((a, b) => weight[b.k.id] - weight[a.k.id]);
    const room = Math.max(1, Math.round(perSecond * 4 * spb));
    const add = (n, id, distance) => { if (out.every((o) => Math.abs(o.t - n.t) * spb >= distance)) out.push({ t: n.t, d: n.d, midi: n.midi, track: id, bar }); };
    parts.forEach((p, rank) => [...p.notes].sort((a, b) => strength(b.t) + b.v * 0.4 - strength(a.t) - a.v * 0.4).forEach((n) => { if (out.filter((o) => o.bar === bar).length < room) add(n, p.k.id, rank ? Math.max(gap, [1.1, 0.6, 0.3, 0.16][level]) : gap); }));
  }
  out.sort((a, b) => a.t - b.t);
  // Lanes follow the melody: rank of the pitch among its neighbours. Same pitch = same lane, higher = further right.
  return out.map((o, i) => {
    const near = [...new Set(out.slice(Math.max(0, i - 6), i + 7).filter((x) => x.track === o.track).map((x) => x.midi))].sort((a, b) => a - b);
    const lane = near.length > 1 ? Math.round((near.indexOf(o.midi) / (near.length - 1)) * (lanes - 1)) : o.track === 'kick' ? 0 : lanes - 1;
    const free = i + 1 < out.length ? out[i + 1].t - o.t : 2;
    return { t: o.t, hold: ['lead', 'bell'].includes(o.track) && o.d >= 1.5 && free > 1.2 ? +Math.min(o.d, free - 0.5).toFixed(3) : 0, lane, midi: o.midi, track: o.track };
  });
}
