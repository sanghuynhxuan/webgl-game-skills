# Proving it in Node

Everything here runs without a browser, in seconds, with an exit code. `scripts/prove.mjs` is the complete example.

## Kinds of proof, strongest first

1. **Published numbers.** Perft for chess rules, counts of known puzzles, the longest shortest solution of the 8-puzzle (31 moves, 181,440 positions). If they match, whole classes of errors are gone.
2. **Two different methods agree.** Breadth first says 10 moves; a depth-first search with 9 moves finds nothing. The ladder solves it; the counting solver finds exactly one solution.
3. **Invariants under random use.** make → unmake restores the state; same position by another order → same hash; the audit of the finished map.
4. **Sabotage.** Damage a good level (move the key behind its door, open a gate, wall up a door): the audit must complain. Without this step you do not know whether it looks at all.
5. **Statistics.** Self-play for strength and balance.

## Perft

| position | 1 | 2 | 3 | 4 |
|---|---|---|---|---|
| start | 20 | 400 | 8,902 | 197,281 |
| `r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq -` | 48 | 2,039 | 97,862 | |
| `8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - -` | 14 | 191 | 2,812 | 43,238 |
| `n1n5/PPPk4/8/8/8/8/4Kppp/5N1N b - -` | 24 | 496 | 9,483 | |

Wrong number: print it per first move, compare with a program you trust, step into the move that differs, repeat. For your own game, write a second, slow and obvious move generator and compare perft of both.

## Random option sets

Draw every option at random, inside *and* a little outside of its sensible range: 0, 1, more rooms than space, seven locks in one room. Assert only what must always hold. Print the options of a failure as JSON: the case is then one line in a test.

- 1,500 sets take less than a second for a dungeon. Run them on every commit, and 100,000 once before a release.
- Then the awkward list by hand: empty list, 0, negative, NaN, Infinity, one player, everybody on the same spot, called twice, cancelled at once.
- Write the case to a file before the call (`appendFileSync`): a hang leaves no other trace.
- Every bug found becomes a permanent test. Put the old bug back once and see the test fail.

## Self-play

- Play every random opening twice with sides exchanged; count the *pair* as one sample.
- Fixed nodes, not time. `random` from a seed. New brains for every game, or `clear()`: what one learnt must not leak into the next game.
- How many games? 95 % interval for a share near 50 %: ± 98 / √n percent. 40 games ± 15, 100 ± 10, 400 ± 5, 2,500 ± 2. Do not tune on differences smaller than that.
- Elo = −400 · log10(1 / share − 1): 55 % = 35, 60 % = 70, 70 % = 147, 76 % = 200.
- Stop early only by a rule fixed beforehand (sequential test, Wald 1945), never because the number looks good.

Balance of factions with *p* equal players: expected share 1/*p*. Report per faction the share with its interval, the mean length, the share of games without an end, and *why* games ended. A faction with a fair share that always wins by the same path is still a problem.

A simulated beginner is worth more than a second strong player: he shows whether the first level can be won at all. Three habits are enough: takes a win he sees, usually stops a direct threat, otherwise plays anywhere.

## Time

- `process.cpuUsage()` for speed tests. Wall clock only for promises about time ("answers within 100 ms"), best of three.
- The first call is 5–25 times slower than later ones. That is the number a player feels: measure it in a fresh process.
- Look at the slowest of 1,000 seeds, not at the mean.
