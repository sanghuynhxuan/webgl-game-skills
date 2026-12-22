// Lets the bot play hundreds of whole runs without drawing and prints how long they last and what they score.
//   node balance.mjs <folder> [--url /?test] [--modes calm,storm] [--seeds 40] [--hands 0.03,0.06,0.1] [--key hand] [--max 600]
// "hand" is the human error of the bot (see references/bots.md). One line per mode and hand: tune the game to the middle one.
import path from 'node:path'; import { args, browser, serve } from './lib.mjs';
const A = args(), srv = await serve(path.resolve(A._[0] || '.')), b = await browser(), p = await b.newPage(), key = A.key || 'hand'; await p.goto(srv.url + (A.url || '/?test')); await p.waitForFunction(() => window.__test);
const q = (l, k) => l[Math.min(l.length - 1, Math.floor(l.length * k))], T0 = Date.now(); let sum = 0;
console.log('mode      hand   runs   length 10% / half / 90%      score half / best   unfinished');
for (const m of String(A.modes || '').split(',')) for (const h of String(A.hands || '0.03,0.06,0.1').split(',').map(Number)) {
  const r = await p.evaluate(async ({ m, h, key, n, max }) => { const t = window.__test, l = []; for (let s = 1; s <= n; s++) { t.game[key] = h; t.play({ mode: m || undefined, seed: s * 7919 }); await t.toEnd(max); const i = t.info(); l.push([i.t, i.score, i.state === 'over']); } return l; }, { m, h, key, n: +(A.seeds || 40), max: +(A.max || 600) });
  const t = r.map((v) => v[0]).sort((a, b) => a - b), s = r.map((v) => v[1]).sort((a, b) => a - b); sum += t.reduce((a, v) => a + v, 0);
  console.log(`${(m || '-').padEnd(9)} ${String(h).padEnd(6)} ${String(r.length).padEnd(6)} ${`${q(t, 0.1).toFixed(0)} / ${q(t, 0.5).toFixed(0)} / ${q(t, 0.9).toFixed(0)} s`.padEnd(28)} ${`${q(s, 0.5)} / ${s.at(-1)}`.padEnd(19)} ${r.filter((v) => !v[2]).length}`);
}
const err = await p.evaluate(() => window.__test.errors); console.log(`${(sum / 60).toFixed(0)} minutes of play in ${((Date.now() - T0) / 1000).toFixed(1)} s${err.length ? '\nERRORS ' + err.slice(0, 3).join('\n') : ''}`); await b.close(); srv.close(); process.exit(err.length ? 1 : 0);
