# Solvable by construction, or searched, or repaired

Pick the guarantee before you write the generator.

| genre | guarantee | how |
|---|---|---|
| rooms, keys, bosses | construction | zones with the two rules; `scripts/dungeon.mjs` |
| caves, islands | repair | flood fill, connect every pocket to the largest one or fill it |
| platforms, gaps | construction with the real jump | simulate the jump with the game's own physics, place the next platform inside the reachable set, with a reserve of 10–20 % for human thumbs |
| sliding, pushing, swapping | search | `scripts/explore.mjs`: all states |
| number and logic grids | removal under a solver | `scripts/sudoku.mjs`: take away as long as a person can still solve it |
| merge, sort, solitaire | reverse play | start from the solved state, apply inverse moves; store the reverse moves as the solution |
| tiles with matching edges | constraint propagation | wave function collapse with restart (below) |
| race tracks | repair, then measure | relax curvature and distance, then check both; reject what still fails |
| waves of enemies | budget | cost per enemy, a budget per wave, the cheapest one always affordable |

## Zones in more detail

- Zone *z* = everything reachable with keys 0 … *z* − 1. A new zone hangs on any earlier room, with gate *z* − 1.
- The reward of a zone (key, tool, boss) sits in its deepest room. Depth = distance from the start in rooms.
- Loops: connect neighbours. Same zone: open door. Different zones: a gate with the lock of the **later** zone. That is the only place where a careless generator breaks the proof.
- Difficulty, treasure and lighting follow zone and depth, not the distance in tiles.
- Interchangeable keys: the player may waste them. With *d* closed doors and any order of opening, the level is safe if in every reachable situation at least one key is still reachable. Check it by searching over sets of opened doors (≤ 12 doors: 4,096 sets).

## The audit

It must not import anything from the plan. Input: finished tiles, start, exit, keys. Steps of `walk`: flood fill; a gate without its key goes on a list; every new key empties the list again. Ask four questions:

1. Is the exit reached with everything?
2. Is the exit *not* reached when one key is ignored? Do this for every key; otherwise the lock is decoration.
3. Is every floor tile reached?
4. Does the result contain what was ordered (rooms, locks)?

Bodies wider than one tile: shrink the free space by the radius first and walk on the result. Diagonal steps only when both neighbours are free.

## Softlocks

`explore` walks backwards from all goals. A state that the walk does not reach is lost. `traps` = share of such states.

- 0: relaxed puzzle, no undo needed.
- up to about half: classic pushing puzzle; give undo and restart on one key each, and show "stuck" only when the player asks.
- Pushing puzzles: mark dead squares first (from each goal, *pull* a box as far as it goes; squares never reached are dead). It halved the search in our case: 27,636 → 14,714 positions.

State key: every bit that influences the future, nothing else. A forgotten bit makes the search "prove" nonsense; a superfluous one (move counter, facing) makes it explode.

## Choosing among drafts

`appeal` in `explore.mjs` uses four measurements that all exist after one search: decisions, wander, ways, traps. Normalise by length. Then subtract the distance from the wish. Print ten chosen levels next to ten random ones: if you cannot tell which is which, your score measures nothing.

## Wave function collapse (Gumin 2016)

- Entropy pick with a tiny random addition, propagate with a queue, on contradiction **restart** from a fork of the seed: simpler than backtracking and enough for maps of game size. Count the restarts and relax a rule when there are too many.
- Border rules are constraints too: apply them before the first pick.
- It guarantees matching edges and nothing global. Reachability needs a path carved first, or a flood fill afterwards.

## Land, rivers, tracks

- Height limits by relaxation converge slowly. For a maximum slope along a line use two passes, forwards `h[i] = min(h[i], h[i−1] + s)` and backwards: exact and linear.
- Rivers: walk down the *filled* height map (Barnes 2014, priority flood), else they end in pits.
- Closed tracks: three numbers decide whether a track is good, and all are measured on the finished curve: smallest radius, smallest distance between two parts that are far apart along the lap, number of crossings.
