// A dungeon with keys, locks, loops and a boss that can always be finished.   node dungeon.mjs [seed]   prints one.
// The order of events is decided first (zones), the map is built around it. Two rules carry the whole proof:
//   1. key k lies in a zone ≤ k      2. every door into zone z > 0 needs key z − 1, shortcuts included
// `audit` does not know these rules. It walks through the finished tiles like a player and tells whether they came true.
import { rng } from './rng.mjs';

export const ROCK = 0, FLOOR = 1, WALL = 2, DOOR = 3, GATE = 10; // GATE + k = door with lock k
const SIDE = [[1, 0], [0, 1], [-1, 0], [0, -1]], CW = 13, CH = 10; // every room lives in a cell of CW × CH tiles

/** Plan only: rooms in cells, links with locks. → { rooms: [{ cx, cy, zone, depth, kind }], links: [{ a, b, lock }], keys: [room of key k] } or null when the random growth got stuck. */
function plan(R, { cols, rows, rooms: want, locks, loops }) {
  const rooms = [], links = [], keys = [], at = new Map(), id = (x, y) => y * cols + x, share = Array.from({ length: locks + 1 }, (_, z) => Math.floor((want * (z + 1)) / (locks + 1)) - Math.floor((want * z) / (locks + 1)));
  const free = (r) => SIDE.map(([x, y]) => [r.cx + x, r.cy + y]).filter(([x, y]) => x >= 0 && y >= 0 && x < cols && y < rows && !at.has(id(x, y)));
  const add = (cx, cy, zone, from, lock) => { const r = { id: rooms.length, cx, cy, zone, depth: from ? from.depth + 1 : 0, kind: 'room' }; at.set(id(cx, cy), r); rooms.push(r); if (from) links.push({ a: from.id, b: r.id, lock }); return r; };
  const ends = (z) => rooms.filter((r) => r.zone === z).sort((a, b) => b.depth - a.depth); // deepest first
  add(R.int(0, cols - 1), R.int(0, rows - 1), 0, null, -1).kind = 'start';
  for (let z = 0; z <= locks; z++) {
    if (z) { const from = R.pick(rooms.filter((r) => free(r).length)); if (!from) return null; add(...R.pick(free(from)), z, from, z - 1); } // from ANY earlier room: the player has to remember where the locked door was
    for (let n = 1; n < share[z]; n++) {
      const open = rooms.filter((r) => r.zone === z && free(r).length); if (!open.length) return null;
      const from = R.chance(0.6) ? open[open.length - 1] : R.pick(open); add(...R.pick(free(from)), z, from, -1); // mostly from the newest room: long arms; sometimes from any: branches
    }
    const last = ends(z).find((r) => r.kind === 'room'); if (!last) return null; last.kind = z < locks ? 'key' : 'boss'; if (z < locks) keys.push(last.id); // the reward sits at the far end of its zone
  }
  for (const a of rooms) for (const [x, y] of [[1, 0], [0, 1]]) { // shortcuts turn a tree into a place; one that crosses zones gets the lock of the later zone (rule 2)
    const b = a.cx + x < cols && a.cy + y < rows && at.get(id(a.cx + x, a.cy + y)); if (!b || links.some((l) => (l.a === a.id && l.b === b.id) || (l.a === b.id && l.b === a.id)) || !R.chance(loops)) continue;
    if (a.kind === 'boss' || b.kind === 'boss') continue; const z = Math.max(a.zone, b.zone); links.push({ a: a.id, b: b.id, lock: a.zone === b.zone ? -1 : z - 1 });
  }
  return { rooms, links, keys };
}
/** o: cols, rows (cells) · rooms · locks · loops (0 … 1) · seed. Always returns a dungeon: { w, h, tiles, rooms, links, keys: [{ lock, x, y }], start, exit, drafts }. */
export function dungeon({ cols = 5, rows = 4, rooms = 14, locks = 2, loops = 0.35, seed = 1 } = {}) {
  const R = rng(seed); locks = Math.max(0, Math.min(locks, 7)); let p = null, drafts = 0; rooms = Math.max(2 * (locks + 1), Math.min(rooms, cols * rows)); while (cols * rows < rooms) rows++;
  while (!p) { drafts++; if (drafts % 40 === 0) { cols++; rows++; } p = plan(R.fork(), { cols, rows, rooms, locks, loops }); } // stuck: throw the draft away. Still stuck after 40: the wish was too tight, take more space instead of failing
  const w = cols * CW + 1, h = rows * CH + 1, tiles = new Uint8Array(w * h), dig = (x, y, v = FLOOR) => { tiles[y * w + x] = v; }; const T = R.fork();
  for (const r of p.rooms) { // a border of at least two tiles stays free on each side of the cell: that strip belongs to the corridors
    r.w = T.int(4, CW - 6); r.h = T.int(3, CH - 5); r.x = r.cx * CW + T.int(3, CW - r.w - 2); r.y = r.cy * CH + T.int(3, CH - r.h - 1); for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) dig(r.x + x, r.y + y);
  }
  for (const l of p.links) { // out of one room, along the cell border, into the other. No two corridors ever share a strip, so none can open a way around a lock
    let a = p.rooms[l.a], b = p.rooms[l.b]; if (a.cx > b.cx || a.cy > b.cy) [a, b] = [b, a]; const flat = a.cy === b.cy, v = l.lock < 0 ? DOOR : GATE + l.lock;
    if (flat) { const x = b.cx * CW, y0 = T.int(a.y, a.y + a.h - 1), y1 = T.int(b.y, b.y + b.h - 1); for (let i = a.x + a.w; i < x; i++) dig(i, y0); for (let i = Math.min(y0, y1); i <= Math.max(y0, y1); i++) dig(x, i); for (let i = x + 1; i < b.x; i++) dig(i, y1); dig(b.x - 1, y1, v); l.x = b.x - 1; l.y = y1; } else { const y = b.cy * CH, x0 = T.int(a.x, a.x + a.w - 1), x1 = T.int(b.x, b.x + b.w - 1); for (let i = a.y + a.h; i < y; i++) dig(x0, i); for (let i = Math.min(x0, x1); i <= Math.max(x0, x1); i++) dig(i, y); for (let i = y + 1; i < b.y; i++) dig(x1, i); dig(x1, b.y - 1, v); l.x = x1; l.y = b.y - 1; }
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (tiles[y * w + x] === ROCK) for (let k = 0; k < 9; k++) { const u = x + (k % 3) - 1, v = y + ((k / 3) | 0) - 1, t = u >= 0 && v >= 0 && u < w && v < h ? tiles[v * w + u] : ROCK; if (t !== ROCK && t !== WALL) { dig(x, y, WALL); break; } }
  const mid = (r) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) }); return { w, h, tiles, ...p, keys: p.keys.map((r, lock) => ({ lock, ...mid(p.rooms[r]) })), start: mid(p.rooms[0]), exit: mid(p.rooms.find((r) => r.kind === 'boss')), drafts };
}
/** Walk through the tiles as a player would: collect keys, open what they fit, until nothing new appears. without = a key that he overlooks. → Uint8Array of tiles he has been on */
export function walk(D, without = -1) {
  const seen = new Uint8Array(D.w * D.h), have = new Set(), shut = []; const q = [D.start.y * D.w + D.start.x]; seen[q[0]] = 1;
  const enter = (i) => { if (seen[i]) return; const t = D.tiles[i]; if (t === ROCK || t === WALL) return; if (t >= GATE && !have.has(t - GATE)) { shut.push(i); return; } seen[i] = 1; q.push(i); };
  for (let k = 0; k < q.length; k++) { const i = q[k]; for (const key of D.keys) if (key.y * D.w + key.x === i && key.lock !== without && !have.has(key.lock)) { have.add(key.lock); for (const s of shut.splice(0)) enter(s); } for (const d of [1, -1, D.w, -D.w]) enter(i + d); }
  return seen;
}
/** Independent proof on the finished map. → list of complaints, empty = fine */
export function audit(D) {
  const at = (s, p) => s[p.y * D.w + p.x], bad = [], all = walk(D); if (!at(all, D.exit)) bad.push('the boss cannot be reached'); for (let i = 0; i < D.tiles.length; i++) if (D.tiles[i] === FLOOR && !all[i]) { bad.push('some floor can never be reached'); break; }
  for (const k of D.keys) if (at(walk(D, k.lock), D.exit)) bad.push(`lock ${k.lock} can be walked around`); return bad;
}
export const draw = (D) => { const mark = new Map([...D.keys.map((k) => [k.y * D.w + k.x, 'abcdefg'[k.lock]]), [D.start.y * D.w + D.start.x, '@'], [D.exit.y * D.w + D.exit.x, '!']]); let s = ''; for (let i = 0; i < D.tiles.length; i++) { const t = D.tiles[i]; s += mark.get(i) ?? (t >= GATE ? 'ABCDEFG'[t - GATE] : ' .#+'[t]); if (i % D.w === D.w - 1) s += '\n'; } return s; };

if (globalThis.process?.argv?.[1]?.endsWith('dungeon.mjs')) { const D = dungeon({ seed: process.argv[2] ?? 7 }); console.log(draw(D)); console.log(`@ start  ! boss  a, b keys  A, B gates   drafts ${D.drafts}   ${audit(D).join(', ') || 'audit: fine'}`); }
