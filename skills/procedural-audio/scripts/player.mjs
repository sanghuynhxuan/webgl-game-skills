// The live side: Web Audio graph, unlocking, voices, adaptive music, a beat clock that is true to the ear.
//
//   import { Sound } from './player.mjs';
//   const sound = new Sound();
//   addEventListener('pointerdown', () => sound.unlock());
//   sound.play('coin', { pitch: 1.1 });      sound.music.play({ seed: 7 });      sound.music.intensity = 0.8;
import { EFFECTS, INSTRUMENTS, render, zone } from './sounds.mjs';
import { compose } from './song.mjs';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), dB = (x) => 10 ** (x / 20), now = () => performance.now() / 1000;

export class Sound {
  /** context: pass an OfflineAudioContext to render to a file or to test. */
  constructor({ context = null, maxVoices = 32 } = {}) {
    this.ctx = null; this.given = context; this.maxVoices = maxVoices; this.voices = []; this.last = new Map(); this.turn = new Map();
    this.buffers = new Map(); this.waiting = new Map(); this.queue = []; this.worker = null; this.volume = { master: 0.9, music: 0.8, sfx: 1 };
    this.music = new Music(this);
  }

  // ───────────── life cycle
  /** Call in every pointerdown / keydown: browsers start sound only inside a user gesture. Cheap when nothing is to be done. */
  unlock() {
    if (!this.ctx) this.build();
    if (this.ctx.state !== 'running' && !this.hidden) this.ctx.resume?.().catch(() => {}); // also brings sound back after an iOS call or alarm ('interrupted')
  }

  get running() { return !!this.ctx && (this.ctx.state === 'running' || !!this.given); }

  build() {
    const c = (this.ctx = this.given || new (globalThis.AudioContext || globalThis.webkitAudioContext)({ latencyHint: 'interactive' }));
    const gain = (v, to) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; };
    // buses → glue compressor → limiter → soft clipper → master volume
    this.out = gain(this.volume.master, c.destination);
    const clip = c.createWaveShaper(); clip.curve = softClip(); clip.connect(this.out);
    const limiter = compressor(c, -3, 20, 0.001, 0.08, clip), glue = compressor(c, -16, 2, 0.012, 0.2, limiter);
    this.master = gain(1, glue);
    this.sfx = gain(this.volume.sfx, this.master);
    this.duck = gain(1, this.master); this.musicBus = gain(this.volume.music, this.duck);
    const hall = c.createConvolver(); hall.buffer = impulse(c, 2.2); hall.connect(this.duck); this.reverb = gain(this.volume.music * 0.5, hall); // return through `duck` as well, or the tail gives the ducking away
    if (this.given) return;
    this.timer = setInterval(() => this.music.tick(), 40);
    // Hidden tab: timers slow down to 1 s and the music would stutter, so stop everything and go on where it stopped.
    document.addEventListener('visibilitychange', () => { this.hidden = document.hidden; if (this.hidden) c.suspend(); else c.resume(); });
    try {
      const w = new Worker(new URL('./sounds.mjs', import.meta.url), { type: 'module', name: 'render' });
      w.onmessage = ({ data }) => { if (data.ready) this.worker = w; else this.done(data.key, data); };
      w.onerror = () => { if (this.worker && this.current) this.queue.unshift(this.current); this.current = this.worker = null; this.pump(); }; // no module workers, or blocked by a sandbox: render here instead
    } catch { /* same fallback */ }
    this.preload(['click', 'coin']);
  }

  // ───────────── buffers: rendered once, on demand, off the main thread
  /** Promise of an AudioBuffer. urgent = needed right now, goes to the front of the queue. */
  load(key, urgent = false) {
    if (this.buffers.has(key)) return Promise.resolve(this.buffers.get(key));
    let job = this.waiting.get(key);
    if (!job) { job = {}; job.promise = new Promise((ok) => (job.ok = ok)); this.waiting.set(key, job); this.queue.push(key); }
    if (urgent && this.queue.includes(key)) { this.queue = [key, ...this.queue.filter((k) => k !== key)]; }
    this.pump();
    return job.promise;
  }

  /** One job at a time: what already sits in a worker's inbox cannot be overtaken by the shot that is needed now. */
  pump() {
    if (this.current || !this.queue.length) return;
    const key = (this.current = this.queue.shift());
    if (this.worker) this.worker.postMessage({ key, sr: this.ctx.sampleRate });
    else setTimeout(() => this.done(key, render(key, this.ctx.sampleRate)), 8); // small slices, frames in between
  }

  done(key, { L, R, loop }) {
    const b = this.ctx.createBuffer(R ? 2 : 1, L.length, this.ctx.sampleRate);
    b.copyToChannel(L, 0); if (R) b.copyToChannel(R, 1);
    b.isLoop = loop; this.buffers.set(key, b);
    this.waiting.get(key)?.ok(b); this.waiting.delete(key);
    this.current = null; this.pump();
  }

  /** Render ahead of the first use: preload(['explosion', 'step']). */
  preload(names) { return Promise.all(names.flatMap((n) => Array.from({ length: EFFECTS[n].n }, (_, v) => this.load(`fx|${n}|${v}`)))); }

  // ───────────── effects
  /** One-shot. Options: vol, pitch (2 ** (semitones / 12)), pan −1…1, delay in s. Always safe to call. */
  play(name, { vol = 1, pitch = 1, pan = 0, delay = 0 } = {}) {
    const d = EFFECTS[name];
    if (!d || !this.running) return;
    const c = this.ctx, t = c.currentTime + delay, level = vol * d.vol, prev = this.last.get(name);
    if (prev && Math.abs(t - prev.t) < 0.025 && prev.on) { prev.level = Math.min(prev.base * 1.35, Math.hypot(prev.level, level * 0.6)); if (prev.gain) prev.gain.gain.value = prev.level; return; } // twenty coins in one frame are one louder coin
    // Voice limit: at most six of a kind; then steal the quietest and oldest voice, unless the new one is weaker still.
    const worth = (v) => v.level * Math.max(0, 1 - (t - v.t) / v.length) ** 2, weakest = (list) => list.reduce((a, b) => (worth(b) < worth(a) ? b : a)), same = this.voices.filter((v) => v.name === name);
    if (same.length >= 6) this.stop(weakest(same));
    else if (this.voices.length >= this.maxVoices) { const w = weakest(this.voices); if (worth(w) > level) return; this.stop(w); }
    const v = { name, t, level, base: level, length: 0.5, on: true, gain: null, src: null }, turn = (this.turn.get(name) ?? -1) + 1;
    this.turn.set(name, turn); this.last.set(name, v); this.voices.push(v);
    const asked = now();
    this.load(`fx|${name}|${turn % d.n}`, true).then((b) => {
      if (!v.on || now() - asked > 0.25) return this.free(v); // a late sound is worse than a missing one
      v.src = c.createBufferSource(); v.gain = c.createGain(); v.src.buffer = b; v.gain.gain.value = v.level;
      v.src.playbackRate.value = pitch * (1 + (Math.random() - 0.5) * 0.05); v.length = b.duration / pitch; // ±2.5 %: no two footsteps alike
      let node = v.src.connect(v.gain); if (pan) { const p = c.createStereoPanner(); p.pan.value = pan; node = node.connect(p); }
      node.connect(this.sfx); v.src.onended = () => { node.disconnect(); this.free(v); }; v.src.start(Math.max(t, c.currentTime));
      if (level > 0.7) this.music.dip(0.45, 0.6); // big sounds push the music down for a moment
    });
  }

  stop(v, fade = 0.03) { this.free(v); if (!v.src) return; const t = this.ctx.currentTime; v.gain.gain.setTargetAtTime(0, t, fade / 3); v.src.stop(t + fade * 2); }
  free(v) { v.on = false; const i = this.voices.indexOf(v); if (i >= 0) this.voices.splice(i, 1); }

  /** One note of an instrument, for play in key: note('pluck', music.degree(combo), 0.3). when = seconds from now. */
  note(instrument, midi, seconds = 0.4, velocity = 0.8, { when = 0, to = this.sfx } = {}) {
    if (!this.running) return;
    const z = zone(instrument, midi), t = this.ctx.currentTime + when;
    this.load(z.key, true).then((b) => { if (this.ctx.currentTime < t + 0.25) this.sound(b, z.rate, INSTRUMENTS[instrument], Math.max(t, this.ctx.currentTime), seconds, velocity, to); });
  }

  /** Start a rendered note at context time t. Attack and release belong to the player, not to the sample, so one buffer serves every length. */
  sound(buffer, rate, d, t, seconds, velocity, to) {
    const c = this.ctx, src = c.createBufferSource(), g = c.createGain(), peak = d.vol * velocity ** 1.6, end = t + (d.drum ? buffer.duration : seconds);
    src.buffer = buffer; src.loop = buffer.isLoop; src.playbackRate.value = rate;
    g.gain.setValueAtTime(d.a > 0.003 ? 0 : peak, t); if (d.a > 0.003) g.gain.linearRampToValueAtTime(peak, t + Math.min(d.a, seconds));
    if (!d.drum) g.gain.setTargetAtTime(0, end, d.r / 4);
    src.connect(g).connect(to); src.start(t); src.stop(end + (d.drum ? 0.01 : d.r * 1.6)); // 1.6 r = 6.4 time constants = −55 dB: stopping earlier clicks
    src.onended = () => g.disconnect();
    return src;
  }
}

class Music {
  constructor(sound) { this.s = sound; this.x = 0.6; this.on = false; this.listeners = new Set(); this.silent = 0; this.look = 0.25; }

  /** Start an endless song. Its position runs even while sound is locked, blocked or muted, so the game never waits for audio. */
  play({ seed = 1, bpm = 0, key = null } = {}) {
    this.stop(); this.options = { seed, bpm, key }; this.on = true;
    this.parts = [{ song: compose({ ...this.options, part: 0 }), from: 0, index: {} }];
    this.gates = [{ beat: 0, x: this.x }]; this.done = 0; this.strips = null; this.lastBeat = -1; this.heard = 0;
    this.clock = this.s.running ? 'audio' : 'page'; this.zero = this.time() + (this.clock === 'audio' ? 0.15 : 0); // time of beat 0
    this.prepare(this.parts[0].song); this.poll();
  }

  stop(fade = 0.5) { this.on = false; const st = this.strips; if (!st) return; const t = this.s.ctx.currentTime; for (const q of Object.values(st)) q.gain.gain.setTargetAtTime(0, t, fade / 3); setTimeout(() => { for (const q of Object.values(st)) q.gain.disconnect(); }, fade * 2000); this.strips = null; }

  get spb() { return 60 / this.parts[0].song.bpm; }
  time() { return this.clock === 'audio' ? this.s.ctx.currentTime : now(); }

  /** Song position in beats as heard: the context clock minus the way to the ear. */
  get beat() {
    if (!this.on) return 0;
    if (this.s.hidden) return this.heard; // the context is suspended: the song waits, whoever asks
    this.sync();
    const c = this.s.ctx;
    if (this.clock === 'page') return (this.heard = Math.max(0, (now() - this.zero) / this.spb));
    // currentTime advances in steps of 3–20 ms; performance.now() between two steps makes motion smooth.
    const offset = c.currentTime - now(); this.offset = this.offset === undefined || Math.abs(offset - this.offset) > 0.09 ? offset : this.offset + (offset - this.offset) * (offset > this.offset ? 0.4 : 0.003);
    const b = Math.max(0, (now() + this.offset - (c.outputLatency || c.baseLatency || 0) - 0.012 - this.zero) / this.spb); // 0.012 = look-ahead of two DynamicsCompressors
    return (this.heard = b < this.heard && this.heard - b < 0.2 ? this.heard : b); // never backwards: a game that sees a beat twice scores it twice
  }

  /** Sound came up (or went away) in the middle of a song: move to the other clock without a jump. */
  sync() {
    const want = this.s.running ? 'audio' : 'page'; if (want === this.clock) return;
    const beat = (this.time() - this.zero) / this.spb; this.clock = want; this.zero = this.time() - beat * this.spb; this.done = Math.max(this.done, beat);
  }

  /** 0…1. Layers enter and leave on the next bar line, never in the middle of a phrase. */
  get intensity() { return this.x; }
  set intensity(x) { x = clamp(x, 0, 1); if (x === this.x) return; this.x = x; if (!this.on) return; const beat = Math.ceil((this.done + 0.05) / 4) * 4; this.gates = this.gates.filter((g) => g.beat < beat); this.gates.push({ beat, x }); }
  gate(beat) { let x = this.gates[0].x; for (const g of this.gates) if (g.beat <= beat + 0.1) x = g.x; return x; }

  /** The i-th scale note above `base`: pickups and combos in tune with the music. */
  degree(i, base = 72) { const S = this.on ? this.parts[0].song.scale : [0, 2, 4, 7, 9], L = []; for (let m = base; L.length <= i && m < base + 48; m++) if (S.includes(m % 12)) L.push(m); return L[Math.min(i, L.length - 1)]; }

  /** cb(beat) on every beat as it is heard. Returns unsubscribe. */
  onBeat(cb) { this.listeners.add(cb); this.poll(); return () => this.listeners.delete(cb); }
  poll() { if (this.polling || !globalThis.requestAnimationFrame) return; this.polling = true; const f = () => { if (!this.on) { this.polling = false; return; } const b = Math.floor(this.beat); if (b > this.lastBeat) { this.lastBeat = b; for (const cb of this.listeners) cb(b); } requestAnimationFrame(f); }; requestAnimationFrame(f); }

  /** Short dip under an important sound; recovers by itself. */
  dip(depth, seconds) { const p = this.s.duck.gain, t = this.s.ctx.currentTime; p.cancelScheduledValues(t); p.setTargetAtTime(1 - depth, t, 0.012); p.setTargetAtTime(1, t + seconds * 0.35, seconds * 0.25); }

  prepare(song) { if (!this.s.ctx) return; const first = new Map(); for (const k of song.tracks) for (const n of k.notes) { const z = zone(k.instrument, n.midi).key; first.set(z, Math.min(first.get(z) ?? 1e9, n.t)); } for (const [key] of [...first].sort((a, b) => a[1] - b[1])) this.s.load(key); }

  strip(k) {
    const c = this.s.ctx, gain = c.createGain(), send = c.createGain(), pan = c.createStereoPanner();
    gain.gain.value = dB(k.gain); pan.pan.value = k.pan; send.gain.value = k.send;
    gain.connect(pan); pan.connect(this.s.musicBus); pan.connect(send); send.connect(this.s.reverb);
    return { gain };
  }

  /** Every 40 ms: hand all notes of the next quarter second to the audio thread. It plays them on the sample; a timer never could. */
  tick() {
    const s = this.s; if (!this.on || !s.running) return; this.sync();
    if (!this.strips) { this.strips = Object.fromEntries(this.parts[0].song.tracks.map((k) => [k.id, this.strip(k)])); this.prepare(this.parts[0].song); }
    const t = s.ctx.currentTime, wall = now(); this.look = clamp(Math.max(this.look * 0.998, (wall - (this.wall || wall)) * 1.7 + 0.12), 0.25, 1); this.wall = wall; // busy page → look further ahead
    const until = (t + this.look - this.zero) / this.spb;
    for (const p of this.parts) for (const k of p.song.tracks) {
      let i = p.index[k.id] ?? k.notes.findIndex((n) => p.from + n.t >= this.done); if (i < 0) i = k.notes.length;
      for (; i < k.notes.length && p.from + k.notes[i].t < until; i++) {
        const n = k.notes[i], beat = p.from + n.t, at = this.zero + beat * this.spb; if (k.layer > this.gate(beat) || at < t - 0.05) continue;
        const z = zone(k.instrument, n.midi), b = s.buffers.get(z.key); if (b) s.sound(b, z.rate, INSTRUMENTS[k.instrument], Math.max(at, t), n.d * this.spb, n.v, this.strips[k.id].gain); else s.load(z.key, true);
      }
      p.index[k.id] = i;
    }
    this.done = Math.max(this.done, until);
    const end = this.parts.at(-1); if (end.from + end.song.beats - this.done < 16) { const song = compose({ ...this.options, part: end.song.part + 1 }); this.parts.push({ song, from: end.from + end.song.beats, index: {} }); this.prepare(song); }
    if (this.parts.length > 2) this.parts.shift();
  }
}

/** Compressor without the browser's hidden make-up gain, so that levels are what the numbers say. */
function compressor(c, threshold, ratio, attack, release, to) {
  const n = c.createDynamicsCompressor(), g = c.createGain();
  n.threshold.value = threshold; n.knee.value = 0; n.ratio.value = ratio; n.attack.value = attack; n.release.value = release;
  g.gain.value = dB(0.6 * threshold * (1 - 1 / ratio)); n.connect(g); g.connect(to); return n;
}
/** Linear below −1.7 dBFS, never above −0.1 dBFS: catches what the limiter's 1 ms attack lets through. */
function softClip() { const y = new Float32Array(4097); for (let i = 0; i < y.length; i++) { const x = i / 2048 - 1, a = Math.abs(x); y[i] = Math.sign(x) * (a < 0.82 ? a : 0.82 + 0.165 * Math.tanh((a - 0.82) / 0.165)); } return y; }
/** Reverb from noise: decays by 60 dB in t60, darker with time, and a different noise in each ear. */
function impulse(c, t60) {
  const n = Math.round(c.sampleRate * t60), b = c.createBuffer(2, n, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const x = b.getChannelData(ch); let y = 0; for (let i = 0; i < n; i++) { const t = i / c.sampleRate, k = 0.12 + 0.75 * Math.exp(-3.5 * t); y += (Math.random() * 2 - 1 - y) * k; x[i] = i < 0.012 * c.sampleRate ? 0 : y * 10 ** ((-3 * t) / t60); } }
  return b;
}
