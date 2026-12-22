# Bots with human error

A bot serves four masters: tests (it must reach the end), the title screen (it plays behind the menu), balance (it must be as clumsy as people), and level checks (it must be able to be perfect). One implementation is enough if its error is a parameter.

## Where the error goes

People do not know the state of the game; they know how it looked a moment ago, and their hands miss. Put the error there, not into the rules:

1. **Seeing late.** The bot decides on a snapshot that is `reaction` seconds old, and looks again only every 0.1–0.2 s.
2. **Aiming wrong.** The target it wants gets a random offset, chosen once per decision (an offset per frame averages out and makes the bot perfect again).
3. **Pressing late or early.** For timing games: a normal distribution around the right moment.
4. **Choosing badly.** With probability `p` it takes the second-best option. Without this, puzzle and card bots never lose.
5. **Attention.** With more than five threats, look only at the nearest three to five.

| | expert | good | average | beginner |
|---|---|---|---|---|
| timing, standard deviation | 15 ms | 30 ms | 45 ms | 60–80 ms |
| reaction | 0.18 s | 0.25 s | 0.35 s | 0.5 s |
| aim | 0.8° | 1.5° | 3° | 5–6° |
| steering target, share of the width | 1 % | 3 % | 6 % | 10 % |
| second-best choice | 0 | 5 % | 15 % | 30 % |

Phones: add 10–15 ms to timing and 1–2 % to positions.

## What to aim for

Tune with the *average* hand; check with the others that skill pays.

| | easy | normal | hard |
|---|---|---|---|
| levels: chance to win at first try | 85–95 % | 55–70 % | 20–35 % |
| endless arcade: length of the first runs | 60–120 s | 40–80 s | 20–40 s |

- The good hand should last 1.6–2.5 times as long as the average one. Below 1.3 the game is luck; above 4 beginners will leave.
- Look at the 10 % row: one run in ten that ends within three seconds feels unfair, however good the median is.
- The curve over levels may rise and fall, but no level should be more than 15 points harder than its neighbours. Print win rate per level and look for steps.
- "Unfinished" runs in an endless mode mean that difficulty stops growing: raise the growth or add an end.

## Writing it

- Score a handful of candidates (positions, moves, targets) with a cheap danger function and take the best. A search over 20 candidates every 0.15 s beats any clever rule, and it survives changes of the design.
- Look ahead in time, not in space: "will this place be hit within 1.1 s?"
- Prefer the present place slightly (−0.05 per unit of distance), or it trembles.
- The bot must also use everything the menu offers: abilities, shops, upgrades. What the bot never uses is never tested.
- For levels, keep a second, perfect setting (error 0, or a solver) and let it prove in Node that each level can be won. Store its solution length: it is the par.
