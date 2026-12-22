// Smoke test of a browser game: four independent parts at the same time, one minute instead of four.
//   node smoke.mjs <folder with index.html> [--url /path/?test] [--modes calm,storm] [--part screens,modes,run,phone] [--out dir] [--limit 110]
// Needs the door of loop.js at window.__test. Exit code 1 when something failed.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { args, browser, load, serve } from './lib.mjs';
const A = args(), root = path.resolve(A._[0] || '.'), url = A.url || '/?test', modes = String(A.modes || '').split(',').filter(Boolean), out = path.resolve(A.out || path.join(os.tmpdir(), 'smoke')), T0 = Date.now(); fs.mkdirSync(out, { recursive: true });
const srv = await serve(root), b = await browser(), bad = [], say = (part, what, ok = true) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${part.padEnd(8)}${what}  ${((Date.now() - T0) / 1000).toFixed(1)}s`); if (!ok) bad.push(`${part}: ${what}`); };
const stop = setTimeout(() => { console.log(`TIME LIMIT. Load per core ${load()}: above 2 the machine is the problem, not the game. Failed so far: ${bad.join(' | ') || 'nothing'}`); process.exit(3); }, (A.limit || 110) * 1000);

async function open(o = {}) {
  const c = await b.newContext({ viewport: { width: 1280, height: 720 }, ...o }), p = await c.newPage(); p.errs = []; p.on('pageerror', (e) => p.errs.push(String(e.stack || e).slice(0, 300))); p.on('console', (m) => { if (m.type() === 'error') p.errs.push(m.text().slice(0, 300)); });
  await p.goto(srv.url + url); await p.waitForFunction(() => window.__test, null, { timeout: 40000 }); return p;
}
const T = (p, fn, arg) => p.evaluate(fn, arg), save = async (p, name) => { const d = await T(p, () => window.__test.picture()); const f = path.join(out, name + '.jpg'); fs.writeFileSync(f, Buffer.from(d.split(',')[1], 'base64')); return f; };
/** Is anything on the canvas? Standard deviation of the brightness of a small copy: under 2 of 255 means a blank or broken picture. */
const alive = (p) => T(p, () => { const t = window.__test; t.game.draw(); const c = document.createElement('canvas'); c.width = 64; c.height = 64; const x = c.getContext('2d'); x.drawImage(t.game.canvas, 0, 0, 64, 64); const d = x.getImageData(0, 0, 64, 64).data; let s = 0, q = 0; for (let i = 0; i < d.length; i += 4) { const l = (d[i] * 2 + d[i + 1] * 5 + d[i + 2]) / 8; s += l; q += l * l; } s /= 4096; return Math.sqrt(q / 4096 - s * s); });
const clean = (p, part) => T(p, () => window.__test.errors).then((e) => { const l = [...new Set([...e, ...p.errs])].filter((m) => !/favicon/.test(m)); say(part, l.length ? 'errors: ' + l.slice(0, 3).join(' || ') : 'no errors', !l.length); });

const PARTS = {
  // what the player sees: title, start, normal play, pause
  async screens() {
    const p = await open(); say('screens', 'title', (await alive(p)) > 2); await p.screenshot({ path: path.join(out, 'title.png') });
    await T(p, () => { window.__test.play({ seed: 7 }); return window.__test.sim(1.5); }); for (const t of [0, 8, 20]) { await T(p, (t) => window.__test.sim(t).then(() => window.__test.show(10)), t); await save(p, 'play-' + t); say('screens', `picture after ${t} s more ${JSON.stringify(await T(p, () => window.__test.info()))}`, (await alive(p)) > 2); }
    await clean(p, 'screens'); await p.context().close();
  },
  // every mode starts, runs for a while and can end
  async modes() {
    const p = await open(), list = modes.length ? modes : [undefined]; for (const m of list) { const i = await T(p, async (m) => { const t = window.__test; t.play({ mode: m, seed: 3 }); await t.sim(20); return t.info(); }, m); say('modes', `${m || 'default'} ${JSON.stringify(i)}`, i.state === 'play' || i.state === 'over'); }
    await clean(p, 'modes'); await p.context().close();
  },
  // a whole run: the same seed gives the same run, it ends, a second one starts clean; pause, close the page, come back, go on
  async run() {
    const p = await open(), run = () => T(p, async () => { const t = window.__test, g = t.game; const M = Math.random; let s = 1; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647; t.play({ seed: 11 }); await t.toEnd(900); Math.random = M; await t.sim(2); return t.info(); });
    const a = await run(), c = await run(); say('run', `ends ${JSON.stringify(a)}`, a.state === 'over'); say('run', 'same seed, same run', JSON.stringify(a) === JSON.stringify(c)); await T(p, () => window.__test.show(2)); await p.screenshot({ path: path.join(out, 'over.png') });
    const before = await T(p, async () => { const t = window.__test; t.play({ seed: 5 }); await t.sim(6); t.bot(false); t.game.pause(); await t.show(2); return t.info(); }); await p.screenshot({ path: path.join(out, 'paused.png') }); await p.reload(); await p.waitForFunction(() => window.__test);
    await p.getByRole('button', { name: /continue/i }).click(); const after = await T(p, () => { window.__test.hold(); return window.__test.info(); }); say('run', `resume after reload ${JSON.stringify(before)} → ${JSON.stringify(after)}`, after.state === 'play' && after.score >= before.score && Math.abs(after.t - before.t) < 1.5 && after.lives <= before.lives);
    await clean(p, 'run'); await p.context().close();
  },
  // a phone in both directions with real touches; turning it in the middle of a run
  async phone() {
    const p = await open({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); const small = await T(p, () => [...document.querySelectorAll('button')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.width < 44 || r.height < 44); }).map((e) => e.textContent)); say('phone', 'buttons at least 44 px' + (small.length ? ': ' + small : ''), !small.length);
    await p.getByRole('button').last().tap(); const cdp = await p.context().newCDPSession(p), x0 = await T(p, () => window.__test.game.px); for (const [type, x] of [['touchStart', 200], ['touchMove', 320], ['touchMove', 370]]) { await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [{ x, y: 600 }] }); await p.waitForTimeout(120); } await T(p, () => { window.__test.hold(); return window.__test.sim(0.6); }); const x1 = await T(p, () => window.__test.game.px); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); say('phone', `finger moves the player ${x0.toFixed(0)} → ${x1.toFixed(0)}`, x1 > x0 + 5);
    await T(p, () => window.__test.show(6)); await p.screenshot({ path: path.join(out, 'phone.png') }); await p.setViewportSize({ width: 844, height: 390 }); await T(p, () => window.__test.show(4)); await p.screenshot({ path: path.join(out, 'phone-land.png') }); const wide = await T(p, () => document.documentElement.scrollWidth > innerWidth + 1); say('phone', 'turned, nothing sticks out', !wide && (await alive(p)) > 2);
    await clean(p, 'phone'); await p.context().close();
  },
};
const want = A.part ? String(A.part).split(',') : Object.keys(PARTS); await Promise.all(want.map((k) => PARTS[k]().catch((e) => say(k, String(e.stack || e).slice(0, 500), false))));
clearTimeout(stop); await b.close(); srv.close(); console.log(`${bad.length ? 'PROBLEMS\n  ' + bad.join('\n  ') : 'all fine'}  (${((Date.now() - T0) / 1000).toFixed(1)} s, pictures in ${out})`); process.exit(bad.length ? 1 : 0);
