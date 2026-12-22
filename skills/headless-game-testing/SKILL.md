---
name: headless-game-testing
description: Test a browser game (canvas 2D, WebGL2, three.js, any engine) automatically and without a GPU - a test door in the game loop, time that runs 100× faster than real time without drawing, a bot with human error that plays whole runs, parallel smoke tests with Playwright, balance tables over hundreds of runs, save and resume checks, real touch input, and picture sheets that can be judged by an agent. Use when a game must be checked in CI or by a coding agent, when tests are slow or flaky, when screenshots are black or time out, when difficulty has to be tuned with numbers, or when someone asks "does my game still work?", "write tests for my game", "is this level beatable?", "why does the headless browser run at 3 fps?".
license: MIT
---

# Headless game testing

A headless browser on a machine without a GPU draws a game at 1–5 fps. Tests that wait for real frames are therefore slow, flaky and tell you nothing. The way out: **separate time from pictures**. Rules advance in fixed steps that cost microseconds; pictures are drawn only when somebody is going to look at them.

With that one change a two-minute run is simulated in about 40 ms, a bot plays hundreds of runs per minute, and a full smoke test (title, all modes, whole run, resume, phone) fits into one or two minutes on a busy laptop.

Do not use this for judging frame rate: software rendering says nothing about real GPUs. Count draw calls, triangles and CPU time per step instead.

## 1. Give the game a door

Copy [scripts/loop.js](scripts/loop.js) or bring your own loop to the same contract:

- `update(dt)`: all rules, fixed step, never reads a clock, never draws. `frame(dt)`: camera, particles, interface. `draw()`: shows the present state and may be called any number of times without changing it.
- `demo(dt)`: the bot. It writes into the **same input object** the player's devices write into, so it tests the real path.
- `window.__test` exists only with `?test` in the address: `play(options)`, `sim(seconds)`, `show(frames)`, `toEnd(limit)`, `bot(on)`, `info()`, `picture()`, `errors`.
- One seeded random generator for everything that belongs to the rules; `Math.random` only for decoration. Same seed + same input = same run.
- Timers live in game time (`Timers` in loop.js). Forbid `setTimeout`, `Date.now()` and `requestAnimationFrame` inside game code with a lint rule: they keep running during pause, slow motion and tests.

`info()` returns a small flat object: state, time, score, lives, wave, resources. It is printed in every line of every tool, so a failure explains itself.

## 2. Let four testers work at the same time

[scripts/smoke.mjs](scripts/smoke.mjs) runs four independent parts in parallel in one browser, each in its own context:

| part | proves |
|---|---|
| screens | title, first seconds, normal play: pictures are saved and are not blank |
| modes | every mode and level starts and survives 20 s |
| run | a whole run reaches its end; same seed gives the same result; pause → close the page → come back → continue keeps score, lives and time |
| phone | 390×844 with touch: buttons ≥ 44 px, a finger really moves the player, turning the phone in the middle breaks nothing |

```
npm i -D playwright && npx playwright install chromium
node scripts/smoke.mjs scripts --url "/example/?test" --modes calm,storm     # the example game that comes with this skill
node scripts/smoke.mjs dist --url "/?test" --part run                        # only one part while you repair something
```

![Seven pictures one smoke test took by itself: title, play, pause, ending, phone upright and turned, with the lines it printed](assets/smoke.jpg)

Adapt the names of your buttons and of the player's position (`game.px`); everything else is generic.

## 3. Tune difficulty with a clumsy bot

A perfect bot proves that a level *can* be beaten and nothing else. Give it a human error and play many seeds:

```
node scripts/balance.mjs scripts --url "/example/?test" --modes calm,storm --hands 0.03,0.06,0.1 --seeds 40
mode      hand   runs   length 10% / half / 90%      score half / best   unfinished
calm      0.06   40     24 / 40 / 68 s               108 / 311           0
storm     0.06   40     3 / 8 / 22 s                 17 / 175            0
116 minutes of play in 2.1 s
```

![Share of runs still alive over time for three bot hands in two modes: in calm half of the runs last 20, 37 and 73 seconds, in storm 5, 9 and 12](assets/balance.png)

This table says at once that `storm` kills an average player after eight seconds: too hard for a normal mode, fine for a dare. How to model the error, which numbers to use for which kind of game and which targets to aim at: [references/bots.md](references/bots.md). Read it before you write `demo()`.

## 4. Look at the pictures

Numbers do not see that a panel covers the player. Save few, well chosen pictures, put them on one sheet and look at it with fixed questions. Which moments, which questions and which measurements replace the eye: [references/pictures.md](references/pictures.md).

- Draw about 10 real frames before a picture (trails, particles and temporal effects need them), 40–60 for GPU simulations. `sim()` alone leaves the last drawn picture on the canvas.
- Copy the canvas with `toDataURL` **in the same task as the draw**. `page.screenshot()` goes through the compositor and waits for fonts and animations: under load it needs 10–30 s and times out. Use it only when HTML elements must be in the picture.

## 5. Rules for reliable runs

- Pass counts, not calls: `sim(20)` in one `evaluate`, not 1200 calls of `step(1)`. Every round trip costs 1–5 ms, every needless draw 200 ms.
- Yield every ~12 ms inside long simulations, through a `MessageChannel`: `setTimeout` is throttled to once per second in background pages.
- Give every tool a time limit below the limit of whoever calls it, and print what has passed so far when it strikes, together with the load per core. Above a load of 2 per core the machine is the problem, not the game.
- Fail on: page errors, unhandled rejections, console errors (shader compile logs arrive there), WebGL errors (`gl.getError()` once per frame, only in test mode), blank canvas.
- Memory: restart 10 times and compare the number of buffers, textures and nodes. They must return to the same values.

## 6. The traps

Fifteen real ones with symptom, cause and repair: [references/traps.md](references/traps.md). Read it when a test behaves strangely, and once before you build menus that lie over a running demo.
