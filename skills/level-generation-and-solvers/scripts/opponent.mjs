// An opponent for any board game with open information: alpha-beta (iterative deepening, principal variation search, transposition table, killers, history, quiescence)
// plus the part that makes it fun: strength levels that err like people. Runs in a page, a worker and Node.
//
// The game is an adapter; states are changed in place, moves are integers ≥ 0:
//   moves(s)            legal or pseudo-legal moves, promising ones first
//   make(s, m)          plays it, returns what unmake needs, or false (and changes nothing) when it was illegal
//   unmake(s, m, undo)  restores s EXACTLY, hash included
//   over(s)             null = goes on, otherwise the result FOR THE PLAYER TO MOVE: -1 lost, 0 draw, 1 won
//   value(s)            estimate FOR THE PLAYER TO MOVE, in units where a clear advantage is about 100
//   hash(s)             { lo, hi } two 32-bit integers of the position including the side to move
//   loud(s)  optional   only captures and the like, for the quiet search · check(s) optional: side to move is threatened, look one ply further
//   none(s)  optional   result when there is no legal move (chess: check ? -1 : 0), default -1
const MATE = 1e6, SURE = MATE - 1000, EXACT = 1, LOWER = 2, UPPER = 3, MAXPLY = 64;
const mix = (h) => { h = Math.imul(h ^ (h >>> 16), 0x45d9f3b); h = Math.imul(h ^ (h >>> 16), 0x45d9f3b); return h ^ (h >>> 16); };

export class Opponent {
  constructor(game, { bits = 18 } = {}) { const n = 1 << bits; this.g = game; this.mask = n - 1; this.lo = new Int32Array(n); this.hi = new Int32Array(n); this.best = new Int32Array(n); this.score = new Float64Array(n); this.info = new Uint8Array(n); this.hist = new Float64Array(8192); this.kill = new Int32Array(MAXPLY * 2); this.dead = false; }
  /** New game: nothing learnt from the last one may leak into it (otherwise the same seed gives another game). */
  clear() { this.info.fill(0); this.hist.fill(0); }
  cancel() { this.dead = true; }
  /** → { move, score (for the player to move), depth, nodes, line: [moves], list: [{ move, score }] when exact, mate: plies to a forced end or null }. o: ms · nodes · depth · exact (true scores for ALL root moves, costs more) · lapse, noise, blunder, margin, spread, random (see `level`) */
  search(s, o = {}) { const run = this.#run(s, { ...o, slice: Infinity }); for (;;) { const r = run.next(); if (r.done) return r.value; } }
  /** The same in slices, for the main thread. pause = how to let the page breathe. A worker is better; this is the way out when there is none. */
  async think(s, o = {}, pause = () => new Promise((r) => setTimeout(r, 0))) { const run = this.#run(s, { slice: 9, ...o }); for (;;) { const r = run.next(); if (r.done) return r.value; await pause(); } }

  *#run(s, { ms = 500, nodes = Infinity, depth = MAXPLY - 1, slice, exact = false, lapse = 0, noise = 0, blunder = 0, margin = 60, spread = 0, random = Math.random }) {
    const g = this.g, t0 = performance.now(), roots = []; this.dead = false; this.nodes = 0; this.noise = noise; this.salt = noise ? (random() * 2 ** 32) | 0 : 0; this.kill.fill(-1); if (noise) this.info.fill(0); // scores with the noise of the last move would contradict the new ones
    for (const m of g.moves(s)) { const u = g.make(s, m); if (u !== false) { g.unmake(s, m, u); roots.push({ move: m, score: -MATE, line: [m] }); } } if (!roots.length || g.over(s) !== null) return { move: null, score: 0, depth: 0, nodes: 0, line: [], mate: null };
    if (lapse > 0 && random() < lapse) depth = 1; const slip = blunder > 0 && random() < blunder; exact ||= slip || spread > 0; let done = { move: roots[0].move, score: 0, depth: 0, line: [roots[0].move] }, pause = t0 + slice; // a legal answer exists from the first moment, whenever somebody cancels
    for (let d = 1; d <= Math.max(1, depth); d++) {
      let alpha = -Infinity, top = null; for (const r of roots) {
        for (let tries = 1; ; tries++) { // a slice ends in the middle of a move: breathe and search the same move again. The table remembers most of it; slices grow a little (up to 3×) so that a big move gets through even when it does not
          this.until = d === 1 ? pause : Math.min(pause, t0 + ms); this.most = d === 1 ? Infinity : nodes; this.cut = false; const u = g.make(s, r.move), low = exact ? -Infinity : alpha; let v = 0, full = !top || exact; if (!full) { v = -this.#ab(s, d - 1, -low - 1e-3, -low, 1); full = v > low; } if (full && !this.cut) v = -this.#ab(s, d - 1, -Infinity, -low, 1); g.unmake(s, r.move, u);
          if (!this.cut) { r.score = v; if (v > alpha) { alpha = v; top = r; r.line = [r.move, ...this.#line(s, r.move, d - 1)]; } break; }
          if (this.dead || performance.now() >= t0 + ms || this.nodes >= nodes) break; yield d; pause = performance.now() + slice * Math.min(3, 1 + tries / 10);
        } if (this.cut) break;
      }
      if (top && (!this.cut || (!exact && top !== roots[0] && d > 1))) done = { move: top.move, score: top.score, depth: d, line: top.line, list: exact && !this.cut ? roots.map((r) => ({ move: r.move, score: r.score })).sort((a, b) => b.score - a.score) : done.list }; // a better move from an unfinished round counts, because the old favourite was searched first
      if (this.cut) break; if (exact) roots.sort((a, b) => b.score - a.score); else { roots.splice(roots.indexOf(top), 1); roots.unshift(top); } if (Math.abs(done.score) > SURE || this.nodes >= nodes || performance.now() - t0 > ms * 0.6 || (roots.length === 1 && !exact)) break;
    }
    if (done.list && (slip || spread)) { // which move would a person of this strength have played? Never one that loses at once, never one that throws away more than `margin`
      const top = done.list[0].score, fair = done.list.filter((r) => r.score > -SURE && top - r.score <= (slip ? margin : spread)); if (fair.length > 1 && top < SURE) { const want = slip ? top - margin * random() : NaN, r = slip ? fair.slice(1).reduce((a, b) => (Math.abs(b.score - want) < Math.abs(a.score - want) ? b : a)) : fair[Math.floor(random() * fair.length)]; done = { ...done, move: r.move, score: r.score, slip }; }
    } return { ...done, nodes: this.nodes, mate: Math.abs(done.score) > SURE ? Math.sign(done.score) * (MATE - Math.abs(done.score)) : null, cancelled: this.dead };
  }
  #ab(s, d, a, b, ply) {
    const g = this.g; if ((++this.nodes & 255) === 0 && (this.dead || this.nodes > this.most || performance.now() > this.until)) this.cut = true; if (this.cut) return 0;
    const end = g.over(s); if (end !== null) return end * (MATE - ply); if (ply >= MAXPLY - 1) return this.#value(s); if (g.check?.(s)) d++; if (d <= 0) return g.loud ? this.#quiet(s, a, b, ply) : this.#value(s);
    const h = g.hash(s), lo = h.lo | 0, hi = h.hi | 0, i = mix(lo ^ hi) & this.mask; let first = -1; if (this.info[i] && this.lo[i] === lo && this.hi[i] === hi) { first = this.best[i]; if (this.info[i] >> 2 >= d) { let v = this.score[i]; if (Math.abs(v) > SURE) v -= Math.sign(v) * ply; const f = this.info[i] & 3; if (f === EXACT || (f === LOWER && v >= b) || (f === UPPER && v <= a)) return v; } } // a forced end is stored as distance from HERE, not from the root
    const list = g.moves(s), k0 = this.kill[ply * 2], k1 = this.kill[ply * 2 + 1], rank = (m, i) => (m === first ? 1e15 : m === k0 ? 1e12 : m === k1 ? 1e11 : 0) + this.hist[m & 8191] - i * 1e-3; const w = list.map(rank); let top = -Infinity, best = -1, flag = UPPER, n = 0;
    for (let q = 0; q < list.length; q++) {
      let p = q; for (let j = q + 1; j < list.length; j++) if (w[j] > w[p]) p = j; const m = list[p]; list[p] = list[q]; w[p] = w[q]; const u = g.make(s, m); if (u === false) continue; n++;
      let v; if (n === 1) v = -this.#ab(s, d - 1, -b, -a, ply + 1); else { const less = d > 2 && n > 4 && !g.check?.(s) ? 1 : 0; v = -this.#ab(s, d - 1 - less, -a - 1e-3, -a, ply + 1); if (v > a && (less || v < b)) v = -this.#ab(s, d - 1, -b, -a, ply + 1); } g.unmake(s, m, u); if (this.cut) return 0;
      if (v > top) { top = v; best = m; if (v > a) { a = v; flag = EXACT; if (a >= b) { flag = LOWER; this.hist[m & 8191] += d * d; if (k0 !== m) { this.kill[ply * 2 + 1] = k0; this.kill[ply * 2] = m; } break; } } }
    } if (!n) return (g.none ? g.none(s) : -1) * (MATE - ply); this.lo[i] = lo; this.hi[i] = hi; this.best[i] = best; this.score[i] = Math.abs(top) > SURE ? top + Math.sign(top) * ply : top; this.info[i] = (Math.min(d, 63) << 2) | flag; return top;
  }
  #quiet(s, a, b, ply) { const v = this.#value(s); if (v >= b || ply >= MAXPLY - 1) return v; if (v > a) a = v; let top = v; for (const m of this.g.loud(s)) { const u = this.g.make(s, m); if (u === false) continue; this.nodes++; const e = this.g.over(s), w = e !== null ? -e * (MATE - ply - 1) : -this.#quiet(s, -b, -a, ply + 1); this.g.unmake(s, m, u); if (w > top) { top = w; if (w > a) a = w; if (a >= b) break; } } return top; } // stop only when nothing hangs in the air
  #value(s) { const v = this.g.value(s); if (!this.noise) return v; const h = this.g.hash(s); return v + (((mix(h.lo ^ this.salt) ^ mix(h.hi)) >>> 0) / 2 ** 32 - 0.5) * 2 * this.noise; } // the error belongs to the POSITION: the same place looks the same however it was reached, else the table lies
  #line(s, m, d) { const g = this.g, back = [[m, g.make(s, m)]], out = []; while (d-- > 0 && g.over(s) === null) { const h = g.hash(s), i = mix((h.lo | 0) ^ (h.hi | 0)) & this.mask; if (!this.info[i] || this.lo[i] !== (h.lo | 0) || this.hi[i] !== (h.hi | 0) || this.best[i] < 0) break; const n = this.best[i]; if (!g.moves(s).includes(n)) break; const u = g.make(s, n); if (u === false) break; back.push([n, u]); out.push(n); } while (back.length) { const [n, u] = back.pop(); g.unmake(s, n, u); } return out; }
}
/** Strength k = 0 (first game ever) … 1 (everything it has) as options for search(). Five dials, because people are not weak in one way: they see less far, look away for a moment (lapse: does not see your answer),
 *  judge worse (noise), take the second best (blunder, never beyond `margin`), and vary (spread). unit = the size of a clear advantage in your value(): a pawn, an open three. */
export function level(k, { unit = 100, ms = 1000 } = {}) { k = Math.max(0, Math.min(1, k)); const e = 1 - k; return { ms, nodes: k >= 1 ? Infinity : Math.round(40 * 10 ** (3.2 * k)), lapse: 0.55 * e ** 1.6, noise: unit * 1.5 * e * e, blunder: 0.3 * e ** 1.5, margin: unit * (0.6 + 1.2 * e), spread: k < 0.95 ? unit * 0.08 * (1 + e) : 0 }; }
