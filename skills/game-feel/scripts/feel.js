// feel.js: the small tools behind good game feel. No dependencies, works with any renderer. Give every update real seconds.
//
//   const feel = new Feel();
//   const dt = feel.update(realDt);          // game time: slowed or frozen. Move the world with it; menus, input buffers and the shake itself use realDt
//   feel.hit(0.6);                           // one call for "something heavy happened": freeze, shake, kick
//   ctx.translate(feel.x, feel.y); ctx.rotate(feel.r);        // camera only, never the interface

/** Smooth noise −1…1: shaking with random numbers per frame looks like an error, smooth noise looks like force. */
const wave = (t, s) => Math.sin(t * 1.13 + s) * 0.6 + Math.sin(t * 2.31 + s * 1.7) * 0.4;
export const damp = (a, b, rate, dt) => b + (a - b) * Math.exp(-rate * dt); // the only correct smoothing: the same at 30, 60 and 144 Hz
export const ease = { out: (t) => 1 - (1 - t) ** 3, in: (t) => t ** 3, back: (t) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2 };

export class Feel {
  constructor({ px = 26, turn = 0.03, amount = 1 } = {}) { Object.assign(this, { px, turn, amount, t: 0, trauma: 0, stop: 0, slow: 1, slowT: 0, slowD: 1, x: 0, y: 0, r: 0, kx: 0, ky: 0, zoom: 0 }); }
  /** Freeze the world for a moment. 0.03–0.05 light, 0.08–0.12 heavy, 0.2 the end of a boss. Takes the longer one, never the sum. */
  freeze(s) { this.stop = Math.max(this.stop, s); }
  /** Slow motion that eases back to normal by itself. */
  slowmo(k, s) { this.slow = k; this.slowT = this.slowD = s; }
  /** 0…1. Shake grows with the square: small things stay small, big ones shout. */
  shake(k) { this.trauma = Math.min(1, Math.max(this.trauma, k) + k * 0.25); }
  /** Push the camera once in the direction of the blow; it springs back. Reads better than shaking. */
  kick(dx, dy, zoom = 0) { this.kx += dx; this.ky += dy; this.zoom += zoom; }
  hit(k, dx = 0, dy = 0) { this.freeze(0.02 + k * 0.1); this.shake(k); this.kick(dx * k * 18, dy * k * 18, k * 0.03); }
  update(real) {
    this.t += real; this.trauma = Math.max(0, this.trauma - real * 1.7); const s = this.trauma ** 2 * this.amount, t = this.t * 31;
    this.kx = damp(this.kx, 0, 14, real); this.ky = damp(this.ky, 0, 14, real); this.zoom = damp(this.zoom, 0, 9, real); this.x = wave(t, 0) * s * this.px + this.kx * this.amount; this.y = wave(t, 5) * s * this.px + this.ky * this.amount; this.r = wave(t * 0.8, 9) * s * this.turn;
    let k = 1; if (this.slowT > 0) { const e = 1 - this.slowT / this.slowD; k = this.slow + (1 - this.slow) * e ** 3; this.slowT -= real; } if (this.stop > 0) { this.stop -= real; k *= 0.04; } return real * k; // 4 %, not 0: a tiny rest of movement keeps the picture alive
  }
}

/** Spring towards a target: overshoots like a thing with weight. freq in Hz (4–6 for objects, 8–12 for buttons), bounce 0…1. */
export class Spring { constructor(v = 0, freq = 5, bounce = 0.5) { this.v = this.to = v; this.s = 0; this.w = freq * Math.PI * 2; this.z = 1 - bounce; } punch(k) { this.s += k * this.w; return this; } update(dt) { for (let n = Math.ceil(dt * 240), h = dt / n; n-- > 0; ) { this.s += ((this.to - this.v) * this.w * this.w - 2 * this.z * this.w * this.s) * h; this.v += this.s * h; } return this.v; } }
/** Volume stays the same: what gets wider gets flatter. */
export const squash = (k) => { const s = Math.exp(k); return [s, 1 / s]; };

/** Remembers a press for a while: pressing 0.1 s too early still counts. Feed it real time, also during a freeze. */
export class Buffer { constructor(keep = 0.13) { this.keep = keep; this.t = 0; } press() { this.t = this.keep; } update(real) { this.t = Math.max(0, this.t - real); } take() { const y = this.t > 0; this.t = 0; return y; } }
/** True for a while after the condition ended: the jump just after the edge ("coyote time"). */
export class Grace { constructor(keep = 0.1) { this.keep = keep; this.t = 0; } update(on, dt) { this.t = on ? this.keep : Math.max(0, this.t - dt); return this.t > 0; } }
/** Seconds between the real press and the start of this frame. Judge moving things at x - v * late(event): a 60 Hz screen otherwise rounds every tap to 16 ms. */
export const late = (event, frameStart = performance.now()) => Math.min(0.05, Math.max(0, (frameStart - event.timeStamp) / 1000));
