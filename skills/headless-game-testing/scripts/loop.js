// A game loop with a door for tests. The game never looks at a clock: all it knows about time is the dt it is given.
//
//   const loop = new Loop(game, { test: location.search.includes('test') }); loop.start();
//
// game = {
//   update(dt)          fixed step, all rules, no drawing
//   frame(dt)           once per picture: camera, particles, interface (optional)
//   draw()              draws the present state; may be called any number of times without changing it
//   start(options)      begins a run: { mode, seed, data }
//   demo(dt)            the bot: writes into the same input object that the player's devices write into
//   state               'title' | 'play' | 'paused' | 'over'
//   info()              small plain object with the numbers a test wants to see
// }
export class Loop {
  constructor(game, { hz = 60, maxFrame = 0.1, test = false } = {}) {
    this.game = game; this.dt = 1 / hz; this.maxFrame = maxFrame; this.acc = 0; this.last = 0; this.manual = false; this.bot = false; this.errors = [];
    addEventListener('error', (e) => this.errors.push(String(e.error?.stack || e.message)));
    addEventListener('unhandledrejection', (e) => this.errors.push('promise: ' + String(e.reason?.stack || e.reason)));
    if (test) window.__test = this.door();
  }

  start() {
    const tick = (t) => {
      requestAnimationFrame(tick); const d = Math.min(this.maxFrame, (t - this.last) / 1000 || 0); this.last = t;
      if (!this.manual && !document.hidden) { this.advance(d); this.game.draw(); }
    }; requestAnimationFrame(tick);
  }

  one(dt) { if (this.bot) this.game.demo(dt); this.game.update(dt); }

  advance(d) { this.acc += d; let n = 0; while (this.acc >= this.dt - 1e-9 && n++ < 8) { this.one(this.dt); this.acc -= this.dt; } if (n > 8) this.acc = 0; this.game.frame?.(d); }

  /** Time passes, nothing is drawn. Works in slices so that the page stays alive. Stops early when until() is true. */
  async sim(seconds, { dt = this.dt, until } = {}) {
    const g = this.game, total = Math.round(seconds / dt); let i = 0, slice = performance.now();
    for (; i < total; i++) {
      if (until?.()) break; this.one(dt); if (i % 2) g.frame?.(dt * 2);
      if (performance.now() - slice > 12) { await new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); }); slice = performance.now(); } // setTimeout is throttled in background tabs, a message is not
    }
    return i * dt;
  }

  /** Real frames, for everything that builds up over pictures: trails, particles, temporal effects. */
  async show(frames = 10, dt = this.dt) { for (let i = 0; i < frames; i++) { this.advance(dt); this.game.draw(); if (i % 4 === 3) await new Promise((r) => setTimeout(r)); } }

  door() {
    const loop = this, g = this.game;
    return {
      game: g, errors: this.errors,
      hold: (on = true) => { loop.manual = on; }, bot: (on) => { loop.bot = on; },
      play: (o = {}) => { loop.manual = true; loop.bot = o.bot ?? true; g.start(o); },
      sim: (s, o) => loop.sim(s, o), show: (n, dt) => loop.show(n, dt),
      toEnd: (limit = 600) => loop.sim(limit, { until: () => g.state === 'over' }),
      info: () => ({ state: g.state, ...g.info() }),
      /** The canvas right after a draw in the same task: no compositor, no waiting, works without preserveDrawingBuffer. */
      picture: (type = 'image/jpeg', q = 0.9) => { g.draw(); return g.canvas.toDataURL(type, q); },
    };
  }
}

/** Seeded random numbers for everything that belongs to the rules. Math.random is for decoration only. */
export function rng(seed) { let a = seed >>> 0; const f = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; f.state = () => a; f.set = (v) => { a = v >>> 0; }; return f; }

/** Timers that live in game time. setTimeout keeps running during pause, slow motion and tests; these do not. */
export class Timers { constructor() { this.l = []; } after(s, fn) { this.l.push({ s, fn }); } update(dt) { for (let i = this.l.length - 1; i >= 0; i--) { const t = this.l[i]; if ((t.s -= dt) <= 0) { this.l.splice(i, 1); t.fn(); } } } clear() { this.l.length = 0; } }
