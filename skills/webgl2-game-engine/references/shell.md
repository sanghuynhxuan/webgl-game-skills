# The shell around the game

What every game needs and no player ever praises. Write it once.

**Life cycle.** `init()` once (geometry, pools, with progress) → `start(run)` any number of times → `update(dt)` fixed steps → `frame(dt)` per picture (camera, particles, interface) → `draw()`. `start` must reset everything it can touch, including camera, slow motion, post effects and visibility. The same objects serve the title demo and the real run.

**Time.** Accumulate real time, clamp a frame to 0.1 s, step 1/60 s, at most 5–8 steps per frame. Slow motion and hit-stop scale the time that goes in. Timers and tweens belong to the run and die with it. Smooth with `a + (b - a) * (1 - exp(-rate * dt))`, never with `a += (b - a) * 0.1`.

**Input.** The game declares actions: `{ id: 'jump', keys: ['Space'], pad: 'A', touch: 'A' }`. From this list come bindings, on-screen buttons, key hints and the help page.

- `pressed(id)` is true for exactly one step, `down(id)` while held. Keep a press for 0.1–0.15 s if it cannot be used yet (buffering).
- Touch sticks appear where the thumb lands; dead zone 12 %, full at 55–60 px.
- Remember **how long ago** a press happened inside the frame (`event.timeStamp` against the frame's start). In timing games judge `position - speed * late`: a 60 Hz screen otherwise rounds every tap to 16 ms.
- The bot writes into the same object. If the bot can play, the input model is complete.

**Saving.** `localStorage`, one key per game, JSON, with a version number and defaults merged over what was read. It throws in private windows and in sandboxed frames: catch, keep a copy in memory, tell the player once. Save on pause, on `visibilitychange` and on every purchase, never per frame. A resumable run is a plain object from `serialize()`; restore it through the same `start(run)`.

**Whose hand is it?** A demo behind the title may not earn achievements, spend coins or make noise. But what the *player* clicks in front of that demo is real. Two different questions, two different variables; mixing them up produces the strangest bugs of all.

**Screens.** Dialogs return promises (`const card = await choose(cards)`) and freeze the game until answered. Real `<button>`s give focus, keyboard and screen readers for free; add movement by direction for gamepads. While a full screen is open, hide the HUD, and hide covered screens (`visibility: hidden`), or their text shines through.

**Leaving.** Pause on `visibilitychange`, on `blur` only when the pointer is locked. Coming back shows the pause screen, never the running game.
