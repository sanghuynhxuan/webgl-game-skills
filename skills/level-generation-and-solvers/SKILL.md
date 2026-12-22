---
name: level-generation-and-solvers
description: Generate game levels that can always be finished, grade puzzles by the techniques a person needs, give board and strategy games an opponent that is fun at every strength, and prove all of it headless in Node. Contains a lock-and-key dungeon with an independent audit, a sudoku generator that solves like a person and gives hints, a state-space explorer that finds softlocks and picks movement puzzles by how they play, an alpha-beta search with five human strength dials, chess rules checked by perft, and mirrored self-play with Elo. Use for "procedural dungeon keys and locks", "is my level solvable", "sudoku difficulty rating", "puzzle generator unique solution", "sokoban / sliding puzzle levels", "game AI too strong or too stupid", "minimax alpha-beta JavaScript", "difficulty levels for AI", "balance by self-play", "perft".
license: MIT
---

# Levels that can be won, puzzles that keep their label, opponents worth beating

## The model

1. **Decide the order of events first, build the space around it.** A dungeon is "start, key, gate, treasure, boss" before it is rooms. Then solvability is a property of the plan and not luck.
2. **Two programs, two authors in one head.** The generator knows its rules. The audit knows only what a player can do, and works on the finished level. If both agree, you may ship.
3. **When you cannot construct a guarantee, search.** Movement puzzles have 50 to 200,000 states: look at all of them, then you know the shortest solution, every way to lose silently, and how tempting the mistakes are.
4. **Difficulty is the hardest thing a person must see**, and how many such things are visible at once. It is not the number of givens, rocks or moves.
5. **Generate many cheap drafts, keep the one that plays best.** 400 drafts in 10 ms beat any clever single draft.
6. **An opponent is a character with limits.** One strong search plus five dials that weaken it the way people are weak: short sight, lapses of attention, misjudgement, second-best moves, variety.
7. **Strength is measured, not chosen.** Levels play each other; a simulated beginner plays the lowest one.
8. **Everything takes a seed.** Same seed, same level, same game: bugs can be repeated, daily challenges shared, tests kept.
9. **Test the test.** Break finished levels on purpose; a checker that stays silent is worthless.

Not the right tool: hand-made story levels (use only the audit), real-time fighting enemies (state machines and telegraphs, not game trees), games with thousands of moves per turn (sample moves, or plan by rules and check by self-play).

## Files

| File | Content | Try |
|---|---|---|
| `scripts/dungeon.mjs` | plan with zones, tiles, `walk`, `audit`, text picture | `node dungeon.mjs 7` |
| `scripts/sudoku.mjs` | ladder of 7 techniques, `solveLikeAPerson`, `countSolutions`, `generate`, `hint` | `node sudoku.mjs 4 2` |
| `scripts/explore.mjs` | `explore(start, game)` for any movement puzzle, ice-sliding example, `appeal` | `node explore.mjs 1` |
| `scripts/opponent.mjs` | `Opponent.search / think / cancel`, `level(k)` | used by the next two |
| `scripts/games.mjs` | adapters: four in a row, complete chess rules, `perft` | |
| `scripts/selfplay.mjs` | `match` with mirrored openings and Elo, `novice`, `versus` | `node selfplay.mjs 20` |
| `scripts/prove.mjs` | all claims of this skill as 10 tests | `node prove.mjs` (≈ 20 s) |
| `scripts/rng.mjs` | seeded random numbers with `fork()` | |

Node 20 or newer, no dependencies; all modules except `prove.mjs` run unchanged in pages and workers.

- [references/solvable-levels.md](references/solvable-levels.md): read before writing a generator. Which guarantee fits which genre, softlocks, wave function collapse, land and tracks.
- [references/grading.md](references/grading.md): read when a puzzle needs difficulty levels or hints. Ladders for six puzzle families, calibration with players.
- [references/opponents.md](references/opponents.md): read when an opponent feels too strong, too stupid, unfair or slow. Characters, cards with hidden hands, strategy games, workers.
- [references/proving.md](references/proving.md): read when you write the tests. Random option sets, sabotage, perft tables, how many games prove a difference.

## Use

```js
import { dungeon, audit } from './dungeon.mjs';
const D = dungeon({ rooms: 14, locks: 2, loops: .35, seed: 'daily-2031-05-04' });     // tiles, rooms with zone and depth, keys, start, exit
if (audit(D).length) throw new Error('never happens, checked anyway');                   // costs a fraction of a millisecond

import { generate, hint } from './sudoku.mjs';
const P = generate({ level: 3, seed });      // show P.level, not the level you asked for
const h = hint(grid, P.solution);            // first press: highlight h.look; second press: show h.set

import { Opponent, level } from './opponent.mjs';
const ai = new Opponent(rules);
const r = await ai.think(state, { ...level(0.5, { unit: 27 }), random: dice.next }); // or ai.search(...) inside a worker
```

Your own game needs an adapter of six functions (`moves make unmake over value hash`, described at the top of `opponent.mjs`). Write `make`/`unmake` first, prove them with random games, then `value`.

## Decisions that held

**Locks.** Rule 1: key *k* lies in a zone ≤ *k*. Rule 2: every door into zone *z* needs key *z* − 1, shortcuts included. Nothing else is needed for the proof. New zones start from *any* earlier room, so that players must remember where the locked door was. Give corridors strips of their own: two that touch would open a way around a lock.

![One dungeon twice, as order of events (start, key, gate, key, gate, boss) and as map: rooms coloured by depth, the way through, the same lock on every way into a zone, a shortcut with the lock of the later zone](assets/dungeon.png)

**Failing.** A generator never returns `null` to a game. Stuck draft: throw it away and fork the seed. Still stuck after 40: relax the wish (more space, fewer rocks) and say so in the result.

**Uniqueness.** A grid that a ladder of pure deductions solves completely is unique. During removal you need no second solver; use `countSolutions(p, 2)` only as an independent test.

**Grade by the highest rung.** At every step the solver takes the easiest technique that works. Label = highest rung ever needed. Within a label, sort by effort = Σ weight / √(visible choices).

![Two sudokus at their hardest step with all steps counted on the ladder of techniques: 26 givens and 55 steps on the lowest rung are level 1, 30 givens that need one triple and one x-wing are level 5](assets/sudoku.png)

**Silent losses.** A puzzle state from which the goal can no longer be reached must either not exist, be announced, or be undoable. `explore().traps` counts them.

**Strength by nodes, time as a ceiling.** With a time limit alone the same level is a weakling on a phone and a master on a desktop.

**Noise belongs to the position.** Add `hash(position, salt)` to the evaluation, not a fresh random number: the same position must look the same however it was reached, else the transposition table contradicts itself.

**Never absurd.** A blunder is a move that costs at most `margin` and does not lose at once. A lapse (the search sees one ply) is what lets beginners win: they set a threat and it works.

![Five strength levels as stairs in Elo: the measured gain of each level with its 95 % range, its settings underneath, and the share of points a simulated beginner gets: 50, 33, 7, 1 and 1 %](assets/strength.png)

## Numbers

| what | works | outside of it |
|---|---|---|
| loops between rooms | 0.25–0.4 of the possible ones | 0: endless walking back; > 0.6: no structure left |
| rooms per lock | 4–6 | < 3: the key lies beside its door |
| dungeon | 0.2 ms, 1–2 drafts, 20–30 in tight grids | |
| sudoku level 1–5 | 20–500 ms each, 1–24 drafts; asking for 5 gives 5 in half of the seeds | generate ahead of time or in a worker, fill a pool by measured level |
| givens | 29.0 on average at level 1, 27.8 at level 5; a famous grid with 17 is level 2 | difficulty by number of givens is a random label |
| drafts for a movement puzzle | 400 (10 ms); 31 % solvable at all | first solvable one: dull |
| appeal | 6 × share of real decisions + 3 × tempting mistakes per step (≤ 2) − 2 × log2(shortest ways), then −2.5 per move of distance from the wish | sums instead of shares: the longest always wins, the wish is ignored |
| nodes per strength | 40 × 10^(3.2 k): 40, 250, 1,600, 10,000 | equal steps of time or depth: two levels feel the same, the next is a wall |
| lapses | 55 % at k = 0, 18 % at 0.5, 0 at 1 | none: the beginner's share against the *weakest* level falls from 44 to 13 %; weakened by nodes alone: 2 % |
| neighbours in the ladder | 57–78 % for the stronger one (+50 … +220 Elo) | > 85 %: missing level in between |
| beginner's share | 45–50 / 26–33 / 7 / 1 % against k = 0 / .25 / .5 / .75 | far below a third at the lowest level: the newcomer has no first success |
| time shown for a move | at least 0.3–0.6 s, at most 1.5 s on lower levels | 0 s: the player does not see what happened |

## Traps we fell into

| symptom | cause | fix |
|---|---|---|
| The checker approved levels full of NaN | every comparison with NaN is false, so "too small?" said no | state what must hold (`ok === true`, `v < limit`), test `Number.isFinite` |
| The same seed gave another level in another language | two names clashed in one language only, the retry took one more random number | one number of the outer generator per item, everything else from a fork |
| 324 of 1,728 dungeons had fewer locks than ordered, and nobody noticed | the fallback for tight maps quietly dropped a lock | return what was really built, let the test compare it with the wish |
| Up to 61 drafts and 1.6 s for one level | rejection sampling hid a weak construction | repair the draft (relax, push apart) or build it feasible: 1–2 drafts, 25 ms |
| The program hung on an impossible wish | cost `Infinity` in an assignment solver, `while` without a limit | cap costs at 1e9, count the rounds, relax the wish |
| The trace of the hanging program was empty | output into a pipe is lost when the process is killed | `appendFileSync` the name of each case *before* the call |
| Every wish for a short puzzle gave a long one | the score was a sum over steps, so length always won | score per step, distance from the wish as a separate penalty |
| No move at all when the search was cancelled, had 0 ms or 1 node | the answer existed only after the first complete depth | the first legal move is the answer until a better one exists |
| The page stood still for 500 ms although the search ran "in slices" | each root move got a fresh slice | one clock for everything, renewed only after a real pause |
| The sliced search needed 9 times as many positions | a small table forgot between slices what it had found | 2^18 entries (5.5 MB), slices that grow up to 3× when the same move is interrupted again |
| The weakest level beat nearly every beginner | weakened by nodes, noise and blunders, it still never overlooked a threat (beginner: 13 %) | lapses (beginner: 44 %) |
| Self-play took minutes | `lines.some((l) => l.every(…))` in `make` and `value` | flat typed arrays: win test 10×, evaluation 6× faster |
| Performance tests failed at random | wall clock on a busy machine | CPU time, fixed nodes instead of milliseconds |
| The worker kept silent behind a service worker, every job waited for its time-out | it recognised itself by the query in `import.meta.url`; behind a service worker that is the address of the *response*, without the query | recognise it by its `name` as well; test once with the service worker active |

More of them, by topic, in the references.

## Verify

`node scripts/prove.mjs` is the pattern: 1,500 dungeons with random wishes through the audit; sabotaged dungeons that the audit must reject; published grids; puzzles against a second, dumber solver; perft on four chess positions; random games played forward and taken back; mates; cancelling at the worst moment; the ladder. Copy it, replace the games, keep the structure. Then play ten generated levels yourself: a proof says that a level can be finished, not that anyone wants to.

## Next steps

- **Keys that are abilities**: double jump, lantern, boat; same two rules, the lock is a gap, darkness, water.
- **Consumable keys**: any key opens any door; then the plan must survive the worst order. Count: keys reachable before the *n*-th door ≥ *n* for every order (see solvable-levels.md).
- **Story graph on top**: rescue before betrayal before boss, as zones.
- **More rungs**: colouring, wings, uniqueness arguments for expert puzzles.
- **Learnt evaluation**: fit the weights of `value` to the results of self-play games with logistic regression, then prove the gain in a match against the old weights.
- **Replays as tests**: store seed and moves of every reported bug, replay them headless.
