// Seeded random numbers (mulberry32, Tommy Ettinger, public domain). Same seed, same level, on every machine.
export function rng(seed = 1) {
  let s = typeof seed === 'string' ? [...seed].reduce((h, c) => Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0, 2166136261) : seed >>> 0;
  const next = () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const int = (a, b) => a + Math.floor(next() * (b - a + 1)), R = {
    next, int, chance: (p) => next() < p, pick: (l) => l[int(0, l.length - 1)], range: (a, b) => a + next() * (b - a),
    shuffle(l) { for (let i = l.length - 1; i > 0; i--) { const j = int(0, i); [l[i], l[j]] = [l[j], l[i]]; } return l; },
    // Give every part of a level its own generator. Then a change in one part (or a retry inside it) does not shift all the others.
    fork: () => rng(Math.floor(next() * 4294967296)),
  };
  return R;
}
