# Opponents that are fun at every strength

## Five dials (`level(k)` in `scripts/opponent.mjs`)

| dial | what it imitates | k = 0 | 0.5 | 1 |
|---|---|---|---|---|
| nodes | how far one looks | 40 | 1,600 | no limit, only time |
| lapse | not looking at the answer at all | 55 % | 18 % | 0 |
| noise | misjudging a position | 1.5 units | 0.38 | 0 |
| blunder, margin | taking a worse move, never beyond the margin | 30 %, 1.8 units | 11 %, 1.2 | 0 |
| spread | choosing freely among nearly equal moves | 0.16 units | 0.12 | 0 |

*Unit* = a clear advantage in your evaluation (a pawn, an open three). Set it once per game.

What the dials do against the simulated beginner, at k = 0: nodes alone 2 % for the beginner; with noise and spread 10 %; with blunders 13 %; with lapses 44 %.

Never touch: winning moves in one (even a child takes them), resigning, and the time shown. A weak opponent that ignores its own win looks broken, not weak.

## Characters

A character is a different `value`, not a different strength. Three or four weights are enough: material, mobility, own king's safety, attack on the other king; in strategy games land, trade, army, grudges. Start with weights between 0.6 and 1.6 times the balanced ones; beyond that a character soon is simply weaker. Check it: all characters at the same k in a round robin, each should take 40–60 %.

Tell the player: a name, one sentence of temperament, a habit that can be learnt ("opens at the edge", "attacks when you save money"). A habit that the player can exploit is the best difficulty setting there is.

Adaptive strength: move k by ±0.04 after each game towards a win rate of about 50–60 % for the player, and say so in the settings.

## Where which method fits

| game | method |
|---|---|
| two players, open information, ≤ 40 moves per turn | alpha-beta as in `opponent.mjs` |
| more moves, no good evaluation | Monte Carlo tree search (Kocsis & Szepesvári 2006); 500–5,000 playouts; strength by playouts and by temperature when choosing |
| hidden hands (cards) | determinization: deal the unseen cards at random in a way that fits everything seen so far, search, repeat, vote |
| three or more players | every player maximises his own result (max^n), or playouts |
| many units per turn | do not search turns. Score orders one unit at a time by a utility function, execute, score again; use search only for local fights |
| real time | state machine, reaction delay 0.2–0.5 s, telegraphs |

Cards: first measure how much skill the game contains. Let a cheating player who sees all hands sit down with three plain ones. In one climbing game he won 35 % (25 % is average), honest determinization 34 %, the same with purely random playouts 32 %: the ceiling was reached, more thinking time would have been wasted.

## Strategy games

- Several plans compete with a score (defend, expand, build, attack). The winner stays for some turns: add 10–20 % to the current plan, or the opponent dithers.
- Threat map: enemy strength / (distance + 1), summed per tile. Defend where threat exceeds defence.
- Attack only with an estimated ratio above a threshold that belongs to the character (1.1 bold … 1.8 careful).
- Same rules, same information as the player: give it only what its own units have seen. If the top level gets a head start, print it on the level button.

## In a page

- Worker first. `think()` in slices is the way out when workers are blocked. 9 ms per slice; the table must be large.
- The state goes to the worker as plain data; never share a mutable state object.
- Give each game a token. After `await`, compare it: the player may have restarted, left, or taken a move back.
- Think at least 0.3–0.6 s *for the eye*: start the search and a timer together, wait for both.
- Do not think during the player's turn: phones get hot, and the gain is small.
- Same seed + fixed nodes = same game. With a time limit replays differ from machine to machine.

## Signs of a wrong adapter

| symptom | cause | fix |
|---|---|---|
| Plays well for ten moves, then nonsense | `unmake` does not restore one field (en-passant square, counter, hash) | random game forward and back, compare the JSON of the state |
| Weaker with a table than without | the hash ignores something: side to move, castling rights, jokers left | everything that changes the legal moves or the value belongs into the hash |
| Loses pieces at the end of its horizon | stops in the middle of an exchange | `loud(s)`: captures are searched until it is quiet |
| Good and bad swapped at odd depths | `value` from the view of player 1 | from the view of the player to move; test: value(s) = −value(s with colours exchanged) |
