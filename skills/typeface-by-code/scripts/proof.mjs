// proof.mjs - proof sheets for any font files: one HTML page plus one PNG per sheet.
//
//   node proof.mjs out/*.woff2                          -> proof/proof.html, proof/<sheet>.png
//   node proof.mjs out/*.woff2 --only vietnamese,colour --dir proof --word "MY GAME" --say "Your own text"
//
// PNGs need Playwright (global install: NODE_PATH=$(npm root -g) node proof.mjs ...) or a Chrome/Chromium binary
// (CHROME=/path/to/chrome).  Without either, open proof.html in any browser: the sheets are the same.
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { spawnSync } from 'child_process';
import { pathToFileURL } from 'url';

const args = process.argv.slice(2), files = [], opt = { dir: 'proof', only: '', word: 'HAMBURGEFONSTIV', say: '' };
for (let i = 0; i < args.length; i++) args[i].startsWith('--') ? (opt[args[i].slice(2)] = args[++i]) : files.push(args[i]);
if (!files.length) { console.error('usage: node proof.mjs font.woff2 [...] [--only a,b] [--dir proof] [--word W] [--say text]'); process.exit(2); }
files.sort((a, b) => rank(a) - rank(b));
function rank(f) { const i = ['thin', 'light', 'regular', 'medium', 'semibold', 'extrabold', 'bold', 'black'].findIndex((n) => f.toLowerCase().includes(n)); return i < 0 ? 9 : i === 5 ? 6.5 : i; }

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const each = (fn) => files.map((f, i) => fn(`font-family:F${i}`, path.basename(f), i)).join('');
const line = (css, px, text, more = '') => `<div class=l style="${css};font-size:${px}px;${more}">${esc(text)}</div>`;
const note = (t) => `<p>${t}</p>`;
const VOWELS = ['aăâ', 'eê', 'i', 'oôơ', 'uư', 'y'].map((g) => [...g].map((c) => ['', '\u0300', '\u0301', '\u0309', '\u0303', '\u0323'].map((t) => (c + t).normalize('NFC')).join(' ')).join('  '));
const SAY = opt.say || 'Đường đua rực lửa — vượt qua mọi thử thách để giữ vững ngôi đầu bảng xếp hạng';

// what to look at on each sheet is written on the sheet: a picture without a question teaches nothing
const SHEETS = {
  letters: () => note('One family? Same corner, same thickness, same cut everywhere. Round letters as tall as flat ones to the eye.') +
    each((f) => line(f, 92, 'ABCDEFGHIJKLM') + line(f, 92, 'NOPQRSTUVWXYZ') + line(f, 92, 'abcdefghijklmnopq') + line(f, 92, 'rstuvwxyz ĐđƠơƯư') + line(f, 92, '0123456789') + line(f, 64, '.,:;…!?·-–—/\'"‘’“”()+−×=%')),
  spacing: () => note('White between stems = white between bowls = white between both. Then the pairs: no holes, no collisions.') +
    each((f) => line(f, 64, 'HHOHOOHH nnonoonn') + line(f, 64, 'AVA TO LT PA WAY RY KO') + line(f, 64, 'To Ty Va Yo We fa ry y. P. F, r. L’ “A”') + line(f, 64, opt.word) + line(f, 64, opt.word.toLowerCase())),
  vietnamese: () => note('Marks never touch, tone beside or above the first mark, horn grows out of the letter, dot clear of tails.') +
    each((f) => VOWELS.map((v) => line(f, 46, v)).join('') + VOWELS.map((v) => line(f, 46, v.toUpperCase())).join('')),
  small: () => note('14 px drawn at one device pixel per CSS pixel, enlarged 4 times. Can you still tell the tones apart?') +
    each((f, n, i) => `<canvas data-f=F${i} data-px=14 data-t="${esc('ấ ầ ẩ ẫ ậ ắ ằ ẳ ẵ ặ ỡ ữ ợ ự ỹ ỵ')}"></canvas><canvas data-f=F${i} data-px=14 data-t="${esc(SAY)}"></canvas>`),
  sizes: () => each((f) => [12, 14, 18, 28, 64, 150].map((px) => line(f, px, px < 100 ? SAY : opt.word, 'line-height:1.3')).join('')),
  figures: () => note('Columns must stand still: every figure has the same width. The last line is proportional (pnum).') +
    each((f) => line(f, 60, '0123456789') + line(f, 60, '11:11.11  +1,111') + line(f, 60, '08:48.60  +9,084') + line(f, 60, '11:17.41  +1,147', 'font-variant-numeric:proportional-nums')),
  colour: () => note('Out of focus on purpose. Every bright spot is a letter or join that is too heavy; every gap is loose spacing.') +
    each((f) => [opt.word, opt.word.toLowerCase(), 'MWNKXZ&'.replace('&', '') + ' mwkxz 0123456789'].map((t) => line(f, 84, t) + line(f, 84, t, 'filter:blur(.085em) contrast(1.5)')).join('')),
};
const names = Object.keys(SHEETS).filter((n) => !opt.only || opt.only.split(',').includes(n));

const html = `<!doctype html><html><head><meta charset=utf-8><title>Proof</title><style>
${each((f, n, i) => `@font-face{font-family:F${i};src:url(data:font/${path.extname(n).slice(1) === 'woff2' ? 'woff2' : 'ttf'};base64,${fs.readFileSync(files[i]).toString('base64')})}`)}
body{margin:0;background:#000;color:#fff;width:1500px}section{padding:16px 24px;width:1452px;overflow:hidden}h2,p{font:13px/1.4 monospace;color:#8a8a8a;margin:0 0 6px}
.l{white-space:pre;line-height:1.22;font-kerning:normal}canvas{display:block;image-rendering:pixelated;margin:4px 0}</style></head><body>
${names.map((n) => `<section id=${n}><h2>${n}: ${files.map((f) => path.basename(f)).join(', ')}</h2>${SHEETS[n]()}</section>`).join('')}
<script>
const only = new URLSearchParams(location.search).get('only');
if (only) for (const s of document.querySelectorAll('section')) if (s.id !== only) s.remove();
document.fonts.ready.then(async () => {
  await Promise.all([${files.map((_, i) => i)}].map((i) => document.fonts.load('40px F' + i, 'Aắ')));
  for (const c of document.querySelectorAll('canvas')) {
    const x = c.getContext('2d'), font = c.dataset.px + 'px ' + c.dataset.f; x.font = font;
    c.width = Math.min(360, Math.ceil(x.measureText(c.dataset.t).width) + 4); c.height = 22; c.style.width = c.width * 4 + 'px';
    x.font = font; x.fillStyle = '#fff'; x.fillText(c.dataset.t, 2, 16);
  }
  document.body.dataset.ready = 1;
});
</script></body></html>`;
fs.mkdirSync(opt.dir, { recursive: true });
const page = path.resolve(opt.dir, 'proof.html');
fs.writeFileSync(page, html);

const require = createRequire(import.meta.url);
let pw = null;
for (const n of ['playwright', 'playwright-core']) try { pw ??= require(n); } catch { /* not installed */ }
const chrome = !pw && [process.env.CHROME, 'google-chrome', 'chromium', 'chromium-browser'].find((c) => c && spawnSync(c, ['--version']).status === 0);
if (pw) {
  const browser = await pw.chromium.launch(), tab = await browser.newPage({ viewport: { width: 1500, height: 900 } });
  await tab.goto(pathToFileURL(page).href);
  await tab.waitForSelector('body[data-ready]');
  for (const n of names) { await tab.locator('#' + n).screenshot({ path: path.join(opt.dir, n + '.png') }); console.log(path.join(opt.dir, n + '.png')); }
  await browser.close();
} else if (chrome) {
  for (const n of names) {
    spawnSync(chrome, ['--headless', '--no-sandbox', '--hide-scrollbars', '--virtual-time-budget=4000', `--window-size=1500,${300 + 700 * files.length}`, `--screenshot=${path.resolve(opt.dir, n + '.png')}`, `${pathToFileURL(page).href}?only=${n}`]);
    console.log(path.join(opt.dir, n + '.png'));
  }
} else console.log('no browser found: open ' + page);
