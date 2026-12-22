// Shard Rain: steer under falling shards, pass close for points. Small, but complete: title, two modes, pause, ending, record, resume, bot.
import { Loop, rng, Timers } from '../loop.js';
const $ = (s) => document.querySelector(s), canvas = $('canvas'), x = canvas.getContext('2d'), W = 100, H = 160; // the world is always 100 × 160 units
const store = { get: (k) => { try { return JSON.parse(localStorage.getItem('shard.' + k)); } catch { return null; } }, set: (k, v) => localStorage.setItem('shard.' + k, JSON.stringify(v)), del: (k) => localStorage.removeItem('shard.' + k) };
const MODES = { calm: { name: 'Calm', every: 0.62, speed: 52, grow: 0.007, lives: 3 }, storm: { name: 'Storm', every: 0.42, speed: 66, grow: 0.012, lives: 1 } };

class Game {
  canvas = canvas; state = 'title'; input = { x: 0, want: null }; timers = new Timers(); hand = 0.06; // hand: how badly the bot sees, in world widths
  constructor() { this.reset({ mode: 'calm', seed: 1 }); this.panel(); }
  reset({ mode = 'calm', seed = Date.now() % 1e9, data = null }) {
    this.mode = mode; this.m = MODES[mode]; this.seed = seed; this.rand = rng(seed); this.t = 0; this.score = 0; this.lives = this.m.lives; this.px = 50; this.vx = 0; this.shards = []; this.next = 0.6; this.safe = 0; this.sparks = []; this.timers.clear(); this.see = { t: 0, x: 50 };
    if (data) { Object.assign(this, data.own); this.shards = data.shards.map((s) => ({ ...s })); this.rand.set(data.rand); }
  }
  start(o = {}) { this.reset(o); this.state = 'play'; this.panel(); }
  serialize() { const { t, score, lives, px, vx, next, safe } = this; return { mode: this.mode, seed: this.seed, data: { own: { t, score, lives, px, vx, next, safe }, shards: this.shards, rand: this.rand.state() } }; }
  info() { return { mode: this.mode, t: +this.t.toFixed(2), score: this.score, lives: this.lives, shards: this.shards.length }; }

  update(dt) {
    this.timers.update(dt); if (this.state !== 'play') return; this.t += dt; const k = 1 + this.t * this.m.grow;
    const want = this.input.want != null ? Math.max(-1, Math.min(1, (this.input.want - this.px) / 6)) : this.input.x; this.vx += (want * 95 - this.vx) * (1 - Math.exp(-dt * 14)); this.px = Math.max(4, Math.min(W - 4, this.px + this.vx * dt)); this.safe = Math.max(0, this.safe - dt);
    if ((this.next -= dt) <= 0) { this.next += this.m.every / k; const r = 3 + this.rand() * 4; this.shards.push({ x: this.rand() < 0.35 ? Math.max(6, Math.min(94, this.px + (this.rand() - 0.5) * 20)) : 6 + this.rand() * 88, y: -10, r, v: this.m.speed * k * (0.85 + this.rand() * 0.3), a: this.rand() * 6, near: 0 }); }
    for (let i = this.shards.length - 1; i >= 0; i--) {
      const s = this.shards[i]; s.y += s.v * dt; const dx = Math.abs(s.x - this.px), dy = Math.abs(s.y - 140), gap = Math.hypot(dx, dy) - s.r - 3; if (gap < 5) s.near = 1;
      if (gap < 0 && !this.safe) { this.lives--; this.safe = 1.4; this.burst(this.px, 140, '#ff5d73'); this.shards.splice(i, 1); if (this.lives <= 0) return this.over(); }
      else if (s.y > H + 12) { this.score += s.near ? 5 : 1; if (s.near) this.burst(s.x, 150, '#ffd166'); this.shards.splice(i, 1); }
    }
  }
  over() { this.state = 'over'; store.del('run'); const best = store.get('best') || 0; if (this.score > best && !this.quiet) store.set('best', this.score); this.timers.after(0.5, () => this.panel()); }
  frame(dt) { for (const s of this.sparks) { s.x += s.u * dt; s.y += s.v * dt; s.l -= dt; } this.sparks = this.sparks.filter((s) => s.l > 0); $('#hud').textContent = this.state === 'title' ? '' : `${this.score}   ${'♥'.repeat(Math.max(0, this.lives))}`; }
  burst(px, py, c) { for (let i = 0; i < 14; i++) { const a = Math.random() * 6.3, v = 20 + Math.random() * 50; this.sparks.push({ x: px, y: py, u: Math.cos(a) * v, v: Math.sin(a) * v, l: 0.3 + Math.random() * 0.4, c }); } }

  // the bot sees the world a little late and a little wrong, like a person
  demo(dt) {
    if ((this.see.t -= dt) <= 0) {
      this.see.t = 0.12 + this.hand; let best = 1e9, bx = this.px; for (let c = 6; c <= 94; c += 4) { let d = Math.abs(c - this.px) * 0.05 + Math.abs(c - 50) * 0.01; for (const s of this.shards) { const left = (140 - s.y) / s.v; if (left > -0.1 && left < 1.1) d += Math.max(0, s.r + 6 - Math.abs(s.x - c)) * (1.3 - left) * 4; } if (d < best) { best = d; bx = c; } }
      this.see.x = bx + (Math.random() - 0.5) * 2 * this.hand * W;
    } this.input.want = this.see.x;
  }

  draw() {
    const dpr = Math.min(2, devicePixelRatio), w = innerWidth, h = innerHeight; if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    const k = Math.min(w / W, h / H), g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#101a3c'); g.addColorStop(1, '#3a1a4a'); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.globalCompositeOperation = 'source-over'; x.fillStyle = g; x.fillRect(0, 0, w, h); x.translate(w / 2 - (W * k) / 2, h - H * k); x.scale(k, k);
    x.globalCompositeOperation = 'lighter'; for (const s of this.shards) { x.save(); x.translate(s.x, s.y); x.rotate(s.a + s.y * 0.02); x.fillStyle = s.near ? '#ffd166' : '#6fd3ff'; x.shadowColor = x.fillStyle; x.shadowBlur = 14 * dpr; x.beginPath(); x.moveTo(0, -s.r); x.lineTo(s.r * 0.7, 0); x.lineTo(0, s.r); x.lineTo(-s.r * 0.7, 0); x.fill(); x.restore(); }
    for (const s of this.sparks) { x.globalAlpha = Math.min(1, s.l * 3); x.fillStyle = s.c; x.fillRect(s.x - 0.6, s.y - 0.6, 1.2, 1.2); } x.globalAlpha = this.safe && Math.sin(this.t * 40) > 0 ? 0.35 : 1; x.globalCompositeOperation = 'source-over';
    if (this.state !== 'over') { x.fillStyle = '#fff'; x.shadowColor = '#8fb4ff'; x.shadowBlur = 18 * dpr; x.beginPath(); x.moveTo(this.px, 134); x.lineTo(this.px + 4, 145); x.lineTo(this.px, 142); x.lineTo(this.px - 4, 145); x.fill(); x.shadowBlur = 0; } x.globalAlpha = 1;
  }

  panel() {
    const p = $('#panel'), s = this.state, run = store.get('run'); $('#pause').hidden = s !== 'play'; p.hidden = s === 'play'; if (s === 'play') return;
    const rows = { title: [...(run ? [['Continue', () => { this.start(run); }]] : []), ...Object.entries(MODES).map(([k, m]) => [m.name, () => this.start({ mode: k })])], paused: [['Resume', () => { this.state = 'play'; this.panel(); }], ['Quit', () => this.title()]], over: [['Again', () => this.start({ mode: this.mode })], ['Title', () => this.title()]] }[s];
    p.replaceChildren(Object.assign(document.createElement('h1'), { textContent: { title: 'Shard Rain', paused: 'Paused', over: String(this.score) }[s] }), Object.assign(document.createElement('div'), { textContent: s === 'over' ? 'Best ' + (store.get('best') || 0) : '' }), ...rows.map(([t, on]) => Object.assign(document.createElement('button'), { textContent: t, onclick: on })));
  }
  pause() { if (this.state !== 'play') return; this.state = 'paused'; store.set('run', this.serialize()); this.panel(); }
  title() { this.state = 'title'; this.panel(); }
}
const game = new Game(), loop = new Loop(game, { test: new URLSearchParams(location.search).has('test') }), keys = new Set(), steer = () => { game.input.want = null; game.input.x = (keys.has('ArrowRight') ? 1 : 0) - (keys.has('ArrowLeft') ? 1 : 0); };
addEventListener('keydown', (e) => { if (e.key === 'Escape') game.pause(); keys.add(e.key); steer(); }); addEventListener('keyup', (e) => { keys.delete(e.key); steer(); }); $('#pause').onclick = () => game.pause(); addEventListener('visibilitychange', () => { if (document.hidden) game.pause(); });
const at = (e) => { const k = Math.min(innerWidth / W, innerHeight / H); game.input.want = (e.clientX - innerWidth / 2) / k + W / 2; }; canvas.addEventListener('pointerdown', at); canvas.addEventListener('pointermove', (e) => { if (e.buttons || e.pointerType === 'touch') at(e); });
loop.start();
