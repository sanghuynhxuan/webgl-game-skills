// Sudoku that is graded the way people solve it.   node sudoku.mjs [level 1 … 5] [seed]   prints a puzzle, its grade and the way through.
// The ladder of techniques is ordered by how hard a step is to SEE. The solver always takes the lowest rung that gives progress; the highest rung it needed is the level.
import { rng } from './rng.mjs';

const N = 9, ALL = 0x1ff, cells = [...Array(81).keys()], row = (c) => (c / 9) | 0, col = (c) => c % 9, box = (c) => ((c / 27) | 0) * 3 + ((col(c) / 3) | 0);
const UNITS = [...Array(N).keys()].flatMap((u) => [cells.filter((c) => box(c) === u), cells.filter((c) => row(c) === u), cells.filter((c) => col(c) === u)]); // boxes, rows, columns take turns
const PEERS = cells.map((c) => cells.filter((d) => d !== c && (row(c) === row(d) || col(c) === col(d) || box(c) === box(d))));
const bits = (m) => { let n = 0; for (; m; m &= m - 1) n++; return n; }, digit = (m) => 32 - Math.clz32(m); // mask with one bit → 1 … 9
const kindOf = (u) => u % 3; // 0 box, 1 row, 2 column

/** Candidates of every empty cell as bit masks, 0 for filled cells; null when the givens contradict each other. */
export function candidates(g) { const m = new Uint16Array(81); for (const c of cells) { if (g[c]) { if (PEERS[c].some((p) => g[p] === g[c])) return null; continue; } m[c] = ALL; for (const p of PEERS[c]) if (g[p]) m[c] &= ~(1 << (g[p] - 1)); } return m; }

// ── The ladder. Every technique returns ALL steps it sees: { set: [[cell, digit]], cut: [[cell, mask]], look: cells to highlight }. One step to play, their number to grade.
const hidden = (want) => (g, m) => { const o = []; UNITS.forEach((U, u) => { if (kindOf(u) === 0 !== want) return; for (let d = 1; d <= N; d++) { const at = U.filter((c) => m[c] & (1 << (d - 1))); if (at.length === 1 && !o.some((s) => s.set[0][0] === at[0])) o.push({ set: [[at[0], d]], cut: [], look: U }); } }); return o; };
const naked = (g, m) => cells.filter((c) => bits(m[c]) === 1).map((c) => ({ set: [[c, digit(m[c])]], cut: [], look: [c] }));
const locked = (g, m) => { const o = []; for (let u = 0; u < 27; u++) for (let v = 0; v < 27; v++) { if ((kindOf(u) === 0) === (kindOf(v) === 0)) continue; const both = UNITS[u].filter((c) => UNITS[v].includes(c)); if (!both.length) continue; for (let b = 1; b < ALL; b <<= 1) { if (!both.some((c) => m[c] & b) || UNITS[u].some((c) => m[c] & b && !both.includes(c))) continue; const cut = UNITS[v].filter((c) => m[c] & b && !both.includes(c)); if (cut.length) o.push({ set: [], cut: cut.map((c) => [c, b]), look: both }); } } return o; }; // all places for a digit in one unit lie in another one: it is gone from the rest of that
const groups = (k) => (g, m) => { const o = []; UNITS.forEach((U) => { const open = U.filter((c) => m[c]); const go = (from, pick, mask) => { if (pick.length === k) { if (bits(mask) !== k) return; const cut = open.filter((c) => !pick.includes(c) && m[c] & mask).map((c) => [c, m[c] & mask]); if (cut.length) o.push({ set: [], cut, look: pick }); return; } for (let i = from; i < open.length; i++) if (bits(mask | m[open[i]]) <= k) go(i + 1, [...pick, open[i]], mask | m[open[i]]); }; go(0, [], 0); }); return o; }; // k cells share k digits. The "hidden" twin of a group is the naked group of the other cells
const xwing = (g, m) => { const o = []; for (const [a, b] of [[1, 2], [2, 1]]) { const A = UNITS.filter((_, u) => kindOf(u) === a), place = a === 1 ? col : row; for (let bit = 1; bit < ALL; bit <<= 1) for (let i = 0; i < 9; i++) { const p = A[i].filter((c) => m[c] & bit).map(place); if (p.length !== 2) continue; for (let j = i + 1; j < 9; j++) { const q = A[j].filter((c) => m[c] & bit).map(place); if (q.length !== 2 || q[0] !== p[0] || q[1] !== p[1]) continue; const cut = UNITS.filter((_, u) => kindOf(u) === b).filter((_, k) => p.includes(k)).flat().filter((c) => m[c] & bit && !A[i].includes(c) && !A[j].includes(c)); if (cut.length) o.push({ set: [], cut: cut.map((c) => [c, bit]), look: [...A[i], ...A[j]].filter((c) => m[c] & bit) }); } } } return o; };
export const LADDER = [['only place in a box', 1, 1, hidden(true)], ['only place in a row or column', 2, 1.6, hidden(false)], ['only digit for a cell', 2, 2.2, naked], ['box against line', 3, 4, locked], ['pair', 4, 6, groups(2)], ['triple', 5, 10, groups(3)], ['x-wing', 5, 12, xwing]]; // name, level, effort, function

/** Solve by the ladder only. → { solved, level (6 = needs trial and error), score, steps: [{ name, set, cut, look, choice }], narrow, grid } · choice = how many such steps were visible · narrow = the tightest moment that brings a digit */
export function solveLikeAPerson(puzzle) {
  const g = Uint8Array.from(puzzle), m = candidates(g), steps = []; let level = 0, score = 0, narrow = 99; if (!m) return { solved: false, level: 6, score: 0, steps, narrow: 0, grid: g };
  while (g.includes(0)) {
    let hit = null, seen = null; for (const t of LADDER) { seen = t[3](g, m); if (seen.length) { hit = t; break; } } if (!hit) break;
    const s = seen[0]; steps.push({ name: hit[0], ...s, choice: seen.length }); level = Math.max(level, hit[1]); score += hit[2] / Math.min(4, seen.length) ** 0.5; if (s.set.length) narrow = Math.min(narrow, seen.length); // one visible step is a needle in a haystack, four are a stroll
    for (const [c, b] of s.cut) m[c] &= ~b; for (const [c, d] of s.set) { g[c] = d; m[c] = 0; for (const p of PEERS[c]) m[p] &= ~(1 << (d - 1)); } if (cells.some((c) => !g[c] && !m[c])) break;
  }
  const solved = !g.includes(0); return { solved, level: solved ? level : 6, score: Math.round(score), steps, narrow, grid: g };
}
/** Number of solutions, stopping at `limit` (2 = "is it unique?"). Always the cell with the fewest candidates first; without that rule hard grids take minutes. */
export function countSolutions(puzzle, limit = 2, R = null, out = null) {
  const g = Uint8Array.from(puzzle), m = candidates(g); if (!m) return 0; let found = 0;
  const go = () => {
    let best = -1, few = 10; for (const c of cells) if (!g[c]) { const n = bits(m[c]); if (n < few) { few = n; best = c; if (n < 2) break; } } if (best < 0) { found++; if (out) out.set(g); return; } if (!few) return;
    let ds = []; for (let b = m[best]; b; b &= b - 1) ds.push(digit(b & -b)); if (R) ds = R.shuffle(ds);
    for (const d of ds) { const b = 1 << (d - 1), hit = PEERS[best].filter((p) => m[p] & b), keep = m[best]; g[best] = d; m[best] = 0; for (const p of hit) m[p] &= ~b; go(); for (const p of hit) m[p] |= b; m[best] = keep; g[best] = 0; if (found >= limit) return; }
  }; go(); return found;
}
/** New puzzle: full grid, then givens go in symmetric pairs as long as the puzzle stays unique AND the ladder still solves it at or below `level`. → { puzzle, solution, level, score, narrow, clues, drafts } */
export function generate({ level = 3, seed = 1, clues = 0 } = {}) {
  const R = rng(seed); let best = null; for (let drafts = 1; drafts <= 60; drafts++) {
    const solution = new Uint8Array(81); countSolutions(new Uint8Array(81), 1, R, solution); const puzzle = solution.slice(); let grade = null, left = 81;
    for (const c of R.shuffle(cells.slice(0, 41))) { const d = 80 - c, a = puzzle[c], b = puzzle[d]; if (left - (c === d ? 1 : 2) < clues) continue; puzzle[c] = puzzle[d] = 0; const s = solveLikeAPerson(puzzle); if (s.solved && s.level <= level) { grade = s; left -= c === d ? 1 : 2; } else { puzzle[c] = a; puzzle[d] = b; } } // solved by pure logic = unique: no need to count
    const r = { puzzle, solution, level: grade.level, score: grade.score, narrow: grade.narrow, clues: left, drafts }; if (!best || Math.abs(r.level - level) < Math.abs(best.level - level)) best = r; if (r.level === level) return r;
  } return best;
}
/** Help for a player: the next step as cells to look at first, the answer second. mistakes: cells that contradict the solution come before everything else */
export function hint(grid, solution) { const wrong = cells.filter((c) => grid[c] && grid[c] !== solution[c]); if (wrong.length) return { name: 'mistake', look: wrong, set: [], cut: [] }; const g = Uint8Array.from(grid), m = candidates(g); for (const [name, , , f] of LADDER) { const s = f(g, m)[0]; if (s) return { name, ...s }; } const c = cells.find((q) => !g[q]); return c === undefined ? null : { name: 'given', look: [c], set: [[c, solution[c]]], cut: [] }; }
export const show = (g) => cells.map((c) => (g[c] || '·') + (col(c) === 8 ? (row(c) % 3 === 2 && row(c) < 8 ? '\n\n' : '\n') : col(c) % 3 === 2 ? '  ' : ' ')).join('');

if (globalThis.process?.argv?.[1]?.endsWith('sudoku.mjs')) { const p = generate({ level: +(process.argv[2] || 3), seed: process.argv[3] ?? 1 }), s = solveLikeAPerson(p.puzzle), n = {}; for (const q of s.steps) n[q.name] = (n[q.name] || 0) + 1; console.log(show(p.puzzle)); console.log(`level ${p.level}, effort ${p.score}, ${p.clues} givens, tightest moment ${p.narrow}, drafts ${p.drafts}`); console.log(n); }
