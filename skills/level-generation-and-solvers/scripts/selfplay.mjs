// Strength ladder by self-play.   node selfplay.mjs [games per pair]
// Every random opening is played twice with sides changed: the advantage of the first move cancels out, and draws by a lucky opening do not count as skill.
import { rng } from './rng.mjs';
import { Opponent, level } from './opponent.mjs';
import { four } from './games.mjs';

/** Two players (state, brain, random) → move. → { score: share of points of A, elo, error (95 %, in Elo), n } */
export function match(game, optA, optB, { pairs = 40, opening = 3, seed = 1, longest = 400 } = {}) {
  const R = rng(seed); let points = 0, squares = 0, n = 0; const plies = [];
  for (let p = 0; p < pairs; p++) {
    let first = null; const O = R.fork(); for (let t = 0; !first && t < 50; t++) { const s = game.start(), line = []; for (let k = 0; k < opening && game.over(s) === null; k++) { const m = O.pick(game.moves(s)); if (game.make(s, m) === false) { k--; continue; } line.push(m); } if (game.over(s) === null) first = line; }
    let pair = 0; for (const swap of [0, 1]) {
      const s = game.start(), brains = [new Opponent(game, { bits: 14 }), new Opponent(game, { bits: 14 })], dice = R.fork(); for (const m of first) game.make(s, m); let ply = 0, end;
      while ((end = game.over(s)) === null && ply < longest) { const a = (ply & 1) === swap, r = brains[a ? 0 : 1].search(s, { ...(a ? optA : optB), ms: 1e9, random: dice.next }); if (r.move === null) { end = 0; break; } game.make(s, r.move); ply++; }
      const forA = (ply & 1) === swap ? end ?? 0 : -(end ?? 0); pair += (forA + 1) / 2; n++; plies.push(ply);
    } points += pair; squares += (pair / 2) ** 2;
  }
  const score = points / n, sd = Math.sqrt(Math.max(1e-9, squares / pairs - score * score) / pairs), elo = (x) => -400 * Math.log10(1 / Math.min(0.998, Math.max(0.002, x)) - 1); return { score, elo: elo(score), error: (elo(score + 1.96 * sd) - elo(score - 1.96 * sd)) / 2, n, plies: plies.reduce((a, b) => a + b, 0) / n };
}
export const STEPS = [0, 0.25, 0.5, 0.75, 1];
export function ladder(pairs = 30) { const o = (k) => ({ ...level(k, { unit: 27 }), nodes: k < 1 ? level(k).nodes : 40000 }), rows = []; for (let i = 1; i < STEPS.length; i++) rows.push({ who: `${STEPS[i]} beats ${STEPS[i - 1]}`, ...match(four, o(STEPS[i]), o(STEPS[i - 1]), { pairs, seed: i }) }); return rows; }
/** A beginner made of three habits: takes a win he sees (always), stops the opponent's next win (mostly), otherwise plays near his last move or anywhere. The lowest level has to lose to him now and then. */
export const novice = (game, care = 0.75) => (s, random) => {
  const list = game.moves(s), wins = () => game.moves(s).find((m) => { const u = game.make(s, m); if (u === false) return false; const w = game.over(s) === -1; game.unmake(s, m, u); return w; }); const now = wins(); if (now !== undefined) return now;
  if (random() < care) { const safe = list.filter((m) => { const u = game.make(s, m); if (u === false) return false; const bad = game.over(s) === null && wins() !== undefined; game.unmake(s, m, u); return !bad; }); if (safe.length) return safe[Math.floor(random() * Math.min(safe.length, 4))]; } return list[Math.floor(random() * list.length)];
};
/** Share of points that a player function gets against a level. */
export function versus(game, who, opt, { games = 60, seed = 1 } = {}) { const R = rng(seed); let points = 0; for (let g = 0; g < games; g++) { const s = game.start(), b = new Opponent(game, { bits: 14 }), dice = R.fork(); let ply = 0, end; while ((end = game.over(s)) === null) { game.make(s, (ply & 1) === (g & 1) ? who(s, dice.next) : b.search(s, { ...opt, ms: 1e9, random: dice.next }).move); ply++; } points += ((((ply & 1) === (g & 1) ? end : -end)) + 1) / 2; } return points / games; }

if (globalThis.process?.argv?.[1]?.endsWith('selfplay.mjs')) { const t = process.cpuUsage().user; for (const r of ladder(+(process.argv[2] || 30))) console.log(`level ${r.who.padEnd(18)} ${(100 * r.score).toFixed(0).padStart(3)} %   Elo +${r.elo.toFixed(0)} ± ${r.error.toFixed(0)}   ${r.n} games of ${r.plies.toFixed(0)} moves`); for (const k of STEPS.slice(0, 4)) console.log(`a beginner gets ${(100 * versus(four, novice(four), level(k, { unit: 27 }))).toFixed(0).padStart(3)} % against level ${k}`); console.log(`${((process.cpuUsage().user - t) / 1e6).toFixed(1)} s of CPU time`); }
