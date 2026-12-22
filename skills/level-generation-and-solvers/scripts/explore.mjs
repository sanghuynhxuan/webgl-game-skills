// Look at the whole state space of a movement puzzle and pick levels by how they will play.   node explore.mjs [seed]
// Example game: ice. You slide until something stops you; collect every gem, then stop on the exit. Replace `ice` by your own rules, `explore` stays the same.
import { rng } from './rng.mjs';
const INF = Infinity;

/** All states reachable from start, breadth first. game: { moves(s) → [[name, next state], …], key(s) → string or number, goal(s) → bool }.
 *  → { solvable, length (shortest solution), path: [names], count (states), traps (share of states from which it cannot be won any more), ways (different shortest solutions), decisions (steps of the solution with a real choice), wander } */
export function explore(start, game, limit = 200000) {
  const S = [start], id = new Map([[game.key(start), 0]]), depth = [0], from = [-1], via = [null], out = [], ways = [1]; let win = -1;
  for (let i = 0; i < S.length; i++) {
    out.push([]); if (game.goal(S[i])) { if (win < 0) win = i; continue; }
    for (const [name, t] of game.moves(S[i])) { const k = game.key(t); let j = id.get(k); if (j === undefined) { if (S.length >= limit) return { solvable: false, count: limit, tooBig: true }; j = S.length; id.set(k, j); S.push(t); depth.push(depth[i] + 1); from.push(i); via.push(name); ways.push(0); } out[i].push(j); if (depth[j] === depth[i] + 1) ways[j] += ways[i]; }
  }
  // Backwards from every goal: whatever is not reached is lost without the player knowing it.
  const back = S.map(() => []); out.forEach((l, i) => l.forEach((j) => back[j].push(i))); const left = new Int32Array(S.length).fill(-1), q = []; S.forEach((s, i) => { if (game.goal(s)) { left[i] = 0; q.push(i); } }); for (let k = 0; k < q.length; k++) for (const i of back[q[k]]) if (left[i] < 0) { left[i] = left[q[k]] + 1; q.push(i); }
  if (win < 0) return { solvable: false, count: S.length, path: [], length: Infinity, traps: 1, ways: 0, decisions: 0, wander: 0 }; const path = [], steps = []; for (let i = win; i > 0; i = from[i]) { path.unshift(via[i]); steps.unshift(from[i]); }
  const decisions = steps.filter((i) => new Set(out[i].filter((j) => j !== i && left[j] !== left[i] - 1)).size > 0).length; // somewhere else to go that is not on a shortest way
  const wander = steps.reduce((n, i) => n + out[i].filter((j) => left[j] >= left[i]).length, 0) / path.length; // tempting wrong moves per step
  const wins = S.map((s, i) => i).filter((i) => left[i] === 0 && depth[i] === path.length); return { solvable: true, length: path.length, path, count: S.length, traps: left.filter((v) => v < 0).length / S.length, ways: wins.reduce((n, i) => n + ways[i], 0), decisions, wander, distance: (s) => left[id.get(game.key(s))] ?? -1 };
}

// ── The example game
const DIRS = { left: -1, right: 1, up: 0, down: 0 };
export const ice = (L) => ({
  key: (s) => s.at * 64 + s.gems, goal: (s) => s.at === L.exit && s.gems === (1 << L.gems.length) - 1,
  moves(s) { const o = []; for (const name of Object.keys(DIRS)) { const d = name === 'up' ? -L.w : name === 'down' ? L.w : DIRS[name]; let at = s.at, gems = s.gems; while (!L.rock[at + d]) { at += d; const g = L.gems.indexOf(at); if (g >= 0) gems |= 1 << g; if (L.snow[at]) break; } if (at !== s.at) o.push([name, { at, gems }]); } return o; },
});
function draft(R, { w, h, rocks, snow, gems }) {
  const L = { w, h, rock: new Uint8Array(w * h), snow: new Uint8Array(w * h), gems: [], start: 0, exit: 0 }, free = []; for (let i = 0; i < w * h; i++) { const x = i % w, y = (i / w) | 0; if (!x || !y || x === w - 1 || y === h - 1) L.rock[i] = 1; else free.push(i); }
  R.shuffle(free); const room = free.length - 2 - gems; rocks = Math.min(rocks, room >> 1); snow = Math.min(snow, room - rocks); for (let i = 0; i < rocks; i++) L.rock[free.pop()] = 1; for (let i = 0; i < snow; i++) L.snow[free.pop()] = 1; L.start = free.pop(); L.exit = free.pop(); for (let i = 0; i < gems; i++) L.gems.push(free.pop()); return L;
}
/** How good will it be to play? Real choices, tempting mistakes, few ways to the goal, all PER STEP: otherwise the longest level always wins and `want` means nothing. A level that can be lost silently is out, however clever it is. */
export const appeal = (r) => (!r.solvable || r.traps > 0 ? -INF : 6 * (r.decisions / r.length) + 3 * Math.min(r.wander, 2) - 2 * Math.log2(r.ways));
/** Make many cheap drafts, keep the one that plays best. want = length of the shortest solution. Never null: when a whole round of drafts brings nothing, the next one has a rock less, then a tile more (rocks and w in the result tell) */
export function iceLevel({ w = 10, h = 9, rocks = 11, snow = 3, gems = 1, want = 10, seed = 1, drafts = 400 } = {}) {
  const R = rng(seed); w = Math.max(4, w); h = Math.max(4, h); gems = Math.min(gems, 5); drafts = Math.max(1, drafts); let best = null, good = -INF, solvable = 0, k = 0; for (; k < drafts || !best; k++) { if (k && k % drafts === 0) { if (rocks > 2) rocks--; else { w++; rocks = 6; } } const L = draft(R.fork(), { w, h, rocks, snow, gems }), r = explore({ at: L.start, gems: 0 }, ice(L)); if (r.solvable) solvable++; const a = appeal(r) - 2.5 * Math.abs(r.length - want); if (a > good) { best = { ...L, ...r }; good = a; } } return { ...best, share: solvable / k };
}
export const picture = (L) => { let s = ''; for (let i = 0; i < L.w * L.h; i++) { s += i === L.start ? '@' : i === L.exit ? '>' : L.gems.includes(i) ? '*' : L.rock[i] ? '#' : L.snow[i] ? ':' : ' '; if (i % L.w === L.w - 1) s += '\n'; } return s; };

if (globalThis.process?.argv?.[1]?.endsWith('explore.mjs')) { const L = iceLevel({ seed: process.argv[2] ?? 1 }); console.log(picture(L)); console.log(`${L.length} moves: ${L.path.join(' ')}\n${L.count} states, ${L.decisions} decisions, ${L.wander.toFixed(1)} tempting mistakes per step, ${L.ways} shortest ways; ${(100 * L.share).toFixed(0)} % of the drafts were solvable at all`); }
