// Runs every proof that comes with the skills and checks all texts and links.   node check.mjs [name of one skill]
// Node 20+ is enough for the first half. Playwright (npm i -D playwright && npx playwright install chromium) and Python with
// fonttools, brotli and skia-pathops add the rest; what cannot run here is reported as skipped, never as passed.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import http from 'node:http'; import { spawnSync, spawn } from 'node:child_process'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const root = path.dirname(fileURLToPath(import.meta.url)), only = process.argv[2], tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'skills-')), rows = [], T0 = Date.now();
const add = (skill, what, state, note = '') => { rows.push(state); console.log(`${{ ok: 'ok     ', bad: 'FAIL   ', skip: 'skipped' }[state]} ${skill.padEnd(29)}${what}${note ? '  ' + note : ''}`); };
const run = (cmd, args, cwd) => new Promise((done) => { const p = spawn(cmd, args, { cwd }), out = []; for (const s of [p.stdout, p.stderr]) s.on('data', (d) => out.push(d)); p.on('error', () => done({ code: -1, text: '' })); p.on('close', (code) => done({ code, text: Buffer.concat(out).toString() })); });
const last = (t) => t.trim().split('\n').at(-1).slice(0, 110);

// 1 texts: header, length, links, pictures
const skills = fs.readdirSync(path.join(root, 'skills')).filter((s) => fs.existsSync(path.join(root, 'skills', s, 'SKILL.md')) && (!only || s === only));
const links = (file) => { const dir = path.dirname(file), s = fs.readFileSync(file, 'utf8').replace(/```[\s\S]*?```/g, ''); return [...s.matchAll(/\]\(([^)\s]+)\)/g)].map((m) => m[1]).filter((l) => !/^(https?:|mailto:|#)/.test(l) && !fs.existsSync(path.join(dir, l.split('#')[0]))); };
for (const s of skills) {
  const dir = path.join(root, 'skills', s), text = fs.readFileSync(path.join(dir, 'SKILL.md'), 'utf8'), head = text.match(/^---\n([\s\S]*?)\n---\n/)?.[1] || '', get = (k) => head.match(new RegExp(`^${k}: (.*)$`, 'm'))?.[1] || '', bad = [];
  if (get('name') !== s) bad.push('name is not the folder'); if (!get('description') || get('description').length > 1024) bad.push(`description ${get('description').length} characters`); if (text.split('\n').length > 500) bad.push('longer than 500 lines'); if (/<[a-z]+>/i.test(get('description'))) bad.push('tags in the description');
  const md = fs.readdirSync(dir, { recursive: true }).map(String).filter((f) => f.endsWith('.md')); for (const f of md) for (const l of links(path.join(dir, f))) bad.push(`${f} → ${l}`); add(s, 'text and links', bad.length ? 'bad' : 'ok', bad.join(', ') || `${text.split('\n').length} lines, ${md.length - 1} references`);
}
if (!only) for (const f of ['README.md', 'README.vi.md']) { const l = links(path.join(root, f)); add('repository', f, l.length ? 'bad' : 'ok', l.join(', ')); }

// 2 proofs that need nothing but Node
const at = (s, ...f) => path.join(root, 'skills', s, 'scripts', ...f), has = (s) => skills.includes(s), node = async (s, what, args, cwd = tmp) => { const r = await run(process.execPath, args, cwd); add(s, what, r.code === 0 ? 'ok' : 'bad', last(r.text)); return r; };
if (has('level-generation-and-solvers')) await node('level-generation-and-solvers', 'prove.mjs', [at('level-generation-and-solvers', 'prove.mjs')]);
if (has('procedural-audio')) await node('procedural-audio', 'measure.mjs', [at('procedural-audio', 'measure.mjs')]);
if (has('game-i18n')) { const r = await run(process.execPath, [at('game-i18n', 'strings.mjs'), 'status', at('game-i18n', 'example'), at('game-i18n', 'example', 'i18n')], tmp); add('game-i18n', 'strings.mjs status', r.code === 0 && /^vi  4\/4$/m.test(r.text) ? 'ok' : 'bad'); }

// 3 pages and pictures: Playwright
let pw = null; for (const from of [path.join(root, 'x.js'), path.join(process.cwd(), 'x.js')]) try { pw ||= createRequire(from)('playwright'); } catch { /* next place */ }
const pages = [['webgl2-game-engine', 'demo.html?t=12', 'canvas'], ['layered-vfx', 'demo.html', 'canvas'], ['procedural-audio', 'demo.html', 'button'], ['game-feel', 'demo.html', 'canvas'], ['game-i18n', 'example/index.html?lang=vi', 'button'], ['headless-game-testing', 'example/index.html', 'canvas']].filter(([s]) => has(s));
if (!pw) for (const [s, p] of pages) add(s, p, 'skip', 'Playwright is not installed');
else {
  const T = { html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json' }, srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); fs.readFile(f, (e, b) => (e ? r.writeHead(404).end() : r.writeHead(200, { 'content-type': T[f.split('.').at(-1)] || 'application/octet-stream' }).end(b))); }); await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const b = await pw.chromium.launch(); for (const [s, url, sel] of pages) { const p = await b.newPage({ viewport: { width: 800, height: 450 } }), bad = []; p.on('pageerror', (e) => bad.push(e.message)); p.on('console', (m) => m.type() === 'error' && !/favicon/.test(m.location().url) && bad.push(m.text())); try { await p.goto(`http://127.0.0.1:${srv.address().port}/skills/${s}/scripts/${url}`, { timeout: 60000 }); await p.waitForSelector(sel, { timeout: 60000 }); await p.waitForTimeout(1500); } catch (e) { bad.push(e.message.split('\n')[0]); } add(s, url, bad.length ? 'bad' : 'ok', bad.slice(0, 2).join(' | ')); await p.close(); } await b.close(); srv.close();
  if (has('headless-game-testing')) { await node('headless-game-testing', 'smoke.mjs', [at('headless-game-testing', 'smoke.mjs'), at('headless-game-testing'), '--url', '/example/index.html?test', '--modes', 'calm,storm', '--out', path.join(tmp, 'smoke')], root); await node('headless-game-testing', 'balance.mjs', [at('headless-game-testing', 'balance.mjs'), at('headless-game-testing'), '--url', '/example/index.html?test', '--modes', 'calm,storm', '--seeds', '20'], root); }
  if (has('game-i18n')) await node('game-i18n', 'fits.mjs', [at('game-i18n', 'fits.mjs'), at('game-i18n'), '/example/index.html', '--langs', 'xx,de,ru,ja,th'], root);
  if (has('layered-vfx')) await node('layered-vfx', 'strip.mjs', [at('layered-vfx', 'strip.mjs'), '--out', path.join(tmp, 'strip')], root);
}

// 4 the typeface: Python
if (has('typeface-by-code')) {
  const py = spawnSync('python3', ['-c', 'import fontTools, brotli, pathops']).status === 0; if (!py) add('typeface-by-code', 'build_font.py, check_font.py', 'skip', 'pip install fonttools brotli skia-pathops');
  else { const r = await run('python3', [at('typeface-by-code', 'build_font.py'), '--family', 'Check Display', '--out', path.join(tmp, 'font')], tmp); add('typeface-by-code', 'build_font.py', r.code === 0 ? 'ok' : 'bad', last(r.text)); const f = r.code === 0 ? fs.readdirSync(path.join(tmp, 'font')).filter((x) => x.endsWith('.ttf')).map((x) => path.join(tmp, 'font', x)) : []; if (f.length) { const c = await run('python3', [at('typeface-by-code', 'check_font.py'), ...f], tmp); add('typeface-by-code', 'check_font.py', c.code === 0 ? 'ok' : 'bad', last(c.text)); } }
}
fs.rmSync(tmp, { recursive: true, force: true }); const n = (k) => rows.filter((r) => r === k).length; console.log(`\n${n('ok')} passed, ${n('bad')} failed, ${n('skip')} skipped, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exit(n('bad') ? 1 : 0);
