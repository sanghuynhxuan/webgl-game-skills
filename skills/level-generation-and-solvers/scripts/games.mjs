// Two adapters for opponent.mjs, small enough to read: four in a row, and complete chess rules (so that `perft` can prove make, unmake and hash).
import { rng } from './rng.mjs';
const R = rng('zobrist'), keys = (n) => { const a = new Int32Array(n * 2); for (let i = 0; i < a.length; i++) a[i] = (R.next() * 2 ** 32) | 0; return a; };

// ── Four in a row, 7 × 6
const LINES = []; for (let y = 0; y < 6; y++) for (let x = 0; x < 7; x++) for (const [a, b] of [[1, 0], [0, 1], [1, 1], [1, -1]]) if (x + 3 * a < 7 && y + 3 * b < 6 && y + 3 * b >= 0) LINES.push([0, 1, 2, 3].map((i) => (y + i * b) * 7 + x + i * a));
const THROUGH = Array.from({ length: 42 }, (_, i) => Int8Array.from(LINES.filter((l) => l.includes(i)).flat())), FLAT = Int8Array.from(LINES.flat()), CUBE = [0, 1, 8, 27, 64], FZ = keys(84); // flat typed arrays: this runs a million times per second
const fourIn = (c, l, t) => { for (let i = 0; i < l.length; i += 4) if (c[l[i]] === t && c[l[i + 1]] === t && c[l[i + 2]] === t && c[l[i + 3]] === t) return true; return false; };
export const four = {
  start: () => ({ c: new Int8Array(42), top: new Int8Array(7), t: 1, n: 0, won: false, lo: 0, hi: 0 }), moves: (s) => [3, 2, 4, 1, 5, 0, 6].filter((x) => s.top[x] < 6), hash: (s) => s, over: (s) => (s.won ? -1 : s.n === 42 ? 0 : null),
  make(s, x) { const i = s.top[x]++ * 7 + x, k = (s.t > 0 ? i : i + 42) * 2; s.c[i] = s.t; s.lo ^= FZ[k]; s.hi ^= FZ[k + 1]; s.won = fourIn(s.c, THROUGH[i], s.t); s.t = -s.t; s.n++; return i; },
  unmake(s, x, i) { s.top[x]--; s.t = -s.t; const k = (s.t > 0 ? i : i + 42) * 2; s.lo ^= FZ[k]; s.hi ^= FZ[k + 1]; s.c[i] = 0; s.won = false; s.n--; },
  value(s) { let v = 0; const { c, t } = s; for (let i = 0; i < FLAT.length; i += 4) { let a = 0, b = 0; for (let k = i; k < i + 4; k++) { const p = c[FLAT[k]]; if (p === t) a++; else if (p) b++; } if (!b) v += CUBE[a]; else if (!a) v -= CUBE[b]; } return v; }, // open lines: a three is worth 27, a two 8
};

// ── Chess. Board of 128 squares (0x88): square & 0x88 = off the board. Pieces 1 … 6 = P N B R Q K, black negative. Move = from | to << 7 | promotion << 14 | kind << 17 (1 en passant, 2 castling, 3 double step)
const JUMP = { 2: [31, 33, 14, 18, -31, -33, -14, -18], 6: [1, -1, 16, -16, 15, 17, -15, -17], 3: [15, 17, -15, -17], 4: [1, -1, 16, -16], 5: [1, -1, 16, -16, 15, 17, -15, -17] }, WORTH = [0, 100, 320, 330, 500, 900, 0], CZ = keys(13 * 128), EZ = keys(128), KZ = keys(16), TZ = keys(1), LETTER = '.PNBRQK';
const KEEP = new Uint8Array(128).fill(15); KEEP[0x00] = 13; KEEP[0x07] = 14; KEEP[0x04] = 12; KEEP[0x70] = 7; KEEP[0x77] = 11; KEEP[0x74] = 3; // castling rights (1 K, 2 Q, 4 k, 8 q) that survive a move from or to this square; it covers captured rooks as well
export const name = (m) => 'abcdefgh'[m & 7] + (((m >> 4) & 7) + 1) + 'abcdefgh'[(m >> 7) & 7] + (((m >> 11) & 7) + 1) + ((m >> 14) & 7 ? LETTER[(m >> 14) & 7].toLowerCase() : '');
const flip = (s, k, z) => { s.lo ^= z[k * 2]; s.hi ^= z[k * 2 + 1]; }, put = (s, q, p) => { if (s.b[q]) flip(s, (s.b[q] + 6) * 128 + q, CZ); s.b[q] = p; if (p) flip(s, (p + 6) * 128 + q, CZ); };
export function attacked(b, q, by) { for (const d of [15, 17]) { const f = q - by * d; if (!(f & 0x88) && b[f] === by) return true; } for (const t of [2, 6]) for (const d of JUMP[t]) if (!((q + d) & 0x88) && b[q + d] === by * t) return true; for (const d of JUMP[6]) { const line = d === 1 || d === -1 || d === 16 || d === -16 ? 4 : 3; for (let f = q + d; !(f & 0x88); f += d) { const p = b[f] * by; if (!p) { if (b[f]) break; continue; } if (p === line || p === 5) return true; break; } } return false; }
function list(s, loud) {
  const o = [], q = [], { b, t } = s, add = (f, to, kind = 0, take = b[to]) => { const row = to >> 4; if (b[f] === t && (row === 0 || row === 7)) for (const p of [5, 2, 4, 3]) (take || p === 5 ? o : q).push(f | (to << 7) | (p << 14)); else (take || kind === 1 ? o : q).push(f | (to << 7) | (kind << 17)); };
  for (let f = 0; f < 128; f++) { if (f & 0x88) { f += 7; continue; } const p = b[f] * t; if (p <= 0) continue;
    if (p === 1) { const one = f + 16 * t; if (!b[one]) { add(f, one); if (f >> 4 === (t > 0 ? 1 : 6) && !b[one + 16 * t]) add(f, one + 16 * t, 3); } for (const d of [15, 17]) { const to = f + d * t; if (!(to & 0x88) && (b[to] * t < 0 || to === s.ep)) add(f, to, to === s.ep ? 1 : 0); } continue; }
    for (const d of JUMP[p]) for (let to = f + d; !(to & 0x88); to += d) { if (b[to] * t > 0) break; add(f, to); if (b[to] || p === 2 || p === 6) break; }
    if (p === 6 && !loud) { const r = t > 0 ? 0 : 0x70, k = t > 0 ? 1 : 4; if (s.castle & k && !b[r + 5] && !b[r + 6] && !attacked(b, r + 4, -t) && !attacked(b, r + 5, -t)) add(f, r + 6, 2); if (s.castle & (k * 2) && !b[r + 1] && !b[r + 2] && !b[r + 3] && !attacked(b, r + 4, -t) && !attacked(b, r + 3, -t)) add(f, r + 2, 2); }
  } o.sort((x, y) => WORTH[Math.abs(b[(y >> 7) & 127])] * 8 - WORTH[Math.abs(b[y & 127])] - WORTH[Math.abs(b[(x >> 7) & 127])] * 8 + WORTH[Math.abs(b[x & 127])]); return loud ? o : o.concat(q); // biggest victim first, smallest attacker first
}
export const chess = {
  fen(text) { const [rows, side, castle, ep] = text.split(' '), s = { b: new Int8Array(128), t: 1, castle: 0, ep: -1, king: { 1: 0, '-1': 0 }, lo: 0, hi: 0 }; rows.split('/').forEach((r, i) => { let x = 0; for (const c of r) { if (c > '0' && c < '9') { x += +c; continue; } const k = LETTER.indexOf(c.toUpperCase()), p = c === c.toUpperCase() ? k : -k, q = (7 - i) * 16 + x++; put(s, q, p); if (k === 6) s.king[Math.sign(p)] = q; } }); for (const c of castle || '') s.castle |= { K: 1, Q: 2, k: 4, q: 8 }[c] || 0; flip(s, s.castle, KZ); if (side === 'b') { s.t = -1; flip(s, 0, TZ); } if (ep && ep !== '-') { s.ep = 'abcdefgh'.indexOf(ep[0]) + (ep[1] - 1) * 16; flip(s, s.ep, EZ); } return s; },
  start: () => chess.fen('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -'), moves: (s) => list(s, false), loud: (s) => list(s, true), hash: (s) => s, over: () => null, check: (s) => attacked(s.b, s.king[s.t], -s.t), none: (s) => (chess.check(s) ? -1 : 0),
  make(s, m) {
    const { b, t } = s, f = m & 127, to = (m >> 7) & 127, up = (m >> 14) & 7, kind = m >> 17, p = b[f], u = { took: b[to], castle: s.castle, ep: s.ep, lo: s.lo, hi: s.hi }; if (s.ep >= 0) flip(s, s.ep, EZ); s.ep = -1; put(s, to, up ? up * t : p); put(s, f, 0); if (kind === 1) put(s, to - 16 * t, 0); if (kind === 3) { s.ep = to - 16 * t; flip(s, s.ep, EZ); } if (kind === 2) { const [a, z] = to > f ? [to + 1, to - 1] : [to - 2, to + 1]; put(s, z, b[a]); put(s, a, 0); } if (p * t === 6) s.king[t] = to;
    flip(s, s.castle, KZ); s.castle &= KEEP[f] & KEEP[to]; flip(s, s.castle, KZ); s.t = -t; flip(s, 0, TZ); if (attacked(b, s.king[t], -t)) { chess.unmake(s, m, u); return false; } return u;
  },
  unmake(s, m, u) { const { b } = s, f = m & 127, to = (m >> 7) & 127, kind = m >> 17, t = -s.t; b[f] = (m >> 14) & 7 ? t : b[to]; b[to] = u.took; if (kind === 1) b[to - 16 * t] = -t; if (kind === 2) { const [a, z] = to > f ? [to + 1, to - 1] : [to - 2, to + 1]; b[a] = b[z]; b[z] = 0; } if (b[f] * t === 6) s.king[t] = f; s.t = t; s.castle = u.castle; s.ep = u.ep; s.lo = u.lo; s.hi = u.hi; },
  value(s) { let v = 0; for (let q = 0; q < 128; q++) { if (q & 0x88) { q += 7; continue; } const p = s.b[q]; if (!p) continue; const k = Math.abs(p), t = Math.sign(p), y = t > 0 ? q >> 4 : 7 - (q >> 4), mid = 7 - Math.abs((q & 7) * 2 - 7) + 7 - Math.abs((q >> 4) * 2 - 7); v += t * (WORTH[k] + (k === 1 ? y * y + (mid > 9 ? 12 : 0) : k === 6 ? -mid * 2 : k === 5 ? mid * 0.5 : mid * 2)); } return v * s.t + 8; },
};
/** Number of positions after d plies: the standard proof for move generators. */
export function perft(g, s, d) { if (!d) return 1; let n = 0; for (const m of g.moves(s)) { const u = g.make(s, m); if (u === false) continue; n += d === 1 ? 1 : perft(g, s, d - 1); g.unmake(s, m, u); } return n; }
