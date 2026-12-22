// Saves the frame strip of demo.html as pictures and prints the measurements, without a window.
// Run: npm i playwright && npx playwright install chromium && node strip.mjs [effect,effect] [--out strip] [--size 300x200]
// Exit code 1 when a limit is broken, so it can stand in a build.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
const here = path.dirname(fileURLToPath(import.meta.url)), args = process.argv.slice(2), opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d), names = args[0] && !args[0].startsWith('--') ? args[0].split(',') : undefined, [w, h] = opt('--size', '300x200').split('x').map(Number), out = opt('--out', 'strip');
const type = { '.html': 'text/html', '.mjs': 'text/javascript' }, server = http.createServer((q, r) => { const f = path.join(here, path.basename(q.url.split('?')[0])); if (!type[path.extname(f)] || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': type[path.extname(f)] }); r.end(fs.readFileSync(f)); }).listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); let bad = 0;
try {
  const page = await browser.newPage({ viewport: { width: 480, height: 300 } }); page.on('pageerror', (e) => { bad++; console.error('page error:', e.message); }); page.on('console', (m) => { if (m.type() === 'error') { bad++; console.error(m.text()); } });
  await page.goto(`http://127.0.0.1:${server.address().port}/demo.html`); await page.waitForSelector('html[data-ready]');
  for (const [light, name] of [[0, 'dark'], [1, 'bright']]) {
    const r = await page.evaluate(([names, w, h, light]) => { const v = window.vfx; v.hold = true; const s = v.strip({ names, w, h, light }); return { png: s.sheet.toDataURL('image/png'), table: v.table(s.rows), judge: v.judge(s.rows) }; }, [names, w, h, light]);
    fs.writeFileSync(`${out}-${name}.png`, Buffer.from(r.png.split(',')[1], 'base64')); console.log(`\n${name} ground → ${out}-${name}.png\n${r.table}\n${r.judge.join('\n')}`); if (r.judge[0] !== 'no findings') bad++;
  }
} finally { await browser.close(); server.close(); }
process.exitCode = bad ? 1 : 0;
