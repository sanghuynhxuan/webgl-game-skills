---
name: game-feel
description: Make a game feel good to play - instant answers to input, freeze frames, camera shake and kick, squash and stretch, springs, slow motion, input buffers, grace time, sub-frame tap timing, anticipation, layered feedback for hits, pickups, wins and losses, sound and vibration that match. Use when a game works but feels flat, stiff, floaty, laggy, unfair or cheap, when someone asks for "juice", polish, impact, better controls or a satisfying hit, or when tuning the feedback of buttons and menus.
license: MIT
---

# Game feel

A player judges a game with the hands, within ten seconds. This skill makes the same rules feel twice as good. It has two halves and the first one matters more: **the game must do what the player meant**, then **the world must show that it happened**.

`scripts/demo.html` plays the same hammer blow twice, side by side: left only the rules, right the same rules with `scripts/feel.js` (60 lines, no dependencies). Open it first; it is the shortest explanation there is.

![Two hammer blows frame by frame, each with rules only and with feel: wind-up, contact with flash and freeze, weight, follow-through; the last blow leaves nothing on one side and flying splinters on the other](assets/frames.jpg)

## Order of work

Do not start with particles. Every step builds on the one before.

1. **Answer at once.** Something visible changes in the first frame after a press, also when the action itself needs time.
2. **Forgive.** Buffers, grace time, generous hit boxes (table below).
3. **Tune the motion.** Acceleration, gravity, turn speed: with grey boxes and no effects until moving around alone is fun.
4. **Give weight.** Anticipation, contact, follow-through. Freeze and kick at the contact.
5. **Layer the feedback** by importance (the ladder below).
6. **Quieten everything else.** If all things shake, nothing is important. Take away until the big moment stands out.
7. **Let the player turn it down**: shake, flashes and vibration are settings, reduced by default for `prefers-reduced-motion`.

![Timeline of one blow, recorded from the demo: the hammer waits, strikes and stays; the world stands still for 67 ms; the crate is white; then it squashes and swings back while the camera follows](assets/timeline.png)

## Numbers to start from

| What | Start with | Notes |
|---|---|---|
| press → first visible change | the same frame | squash, light or sound, even if the punch lands 100 ms later |
| wind-up of the player's own attack | 40–80 ms | enemies 300–700 ms: theirs is a warning, yours is a delay |
| jump buffer / attack buffer | 100–130 ms | a press shortly before it is possible still counts |
| grace after an edge ("coyote time") | 80–110 ms | |
| jump: rise / fall | gravity × 1 / × 1.6–2.2 | let go early: gravity × 3 while rising; time to the top 0.32–0.42 s |
| running: to full speed / to a stop | 80–120 ms / 50–80 ms | turning round uses both |
| freeze on contact | light 30–50, heavy 80–120, boss 200 ms | world at 4 % speed, not 0; never freeze input or interface |
| shake | trauma 0.25 step, 0.5 hit, 1.0 explosion | amplitude = trauma², gone after 0.6 s |
| camera kick | 6–18 px in the direction of the blow | springs back at rate 14/s |
| flash on the victim | 60–100 ms, plain white | the cheapest effect with the largest result |
| hit box of the player / of a pickup | 70 % / 140 % of the picture | unfair deaths and missed coins are remembered |
| touch target | 48 px and more | plus 12 px of invisible margin |
| time between two waves of tension | 20–40 s | loud needs quiet |

## The ladder of importance

Give every event a level and use only the tools of that level. One level louder than its importance is the most frequent mistake.

| Level | Example | Sound | Picture | Time and camera |
|---|---|---|---|---|
| 0 tick | cursor moves, step | soft, pitch ±5 % | – | – |
| 1 confirm | button, shot, landing | clear | squash, small puff | – |
| 2 gain | coin, combo, small hit | rises with the chain | flash, 8–14 bits, number | kick 6 px |
| 3 blow | heavy hit, kill, perfect | layered, low end | flash, 20–40 bits, ring, decal | freeze 80 ms, shake 0.4 |
| 4 turning point | boss falls, level up, record | music reacts | whole picture: light, colour, slow burst | slow motion 0.3, zoom, silence before it |

**A chain makes itself heard**: raise the pitch one step of the scale per link, not in Hz. **A loss is short**: 0.4–0.8 s, then the restart is one press away and takes less than a second.

## Using feel.js

```js
import { Feel, Spring, Buffer, Grace, squash, damp, late } from './feel.js';
const feel = new Feel({ amount: settings.shake }), jump = new Buffer(0.13), ground = new Grace(0.1), body = new Spring(0, 5, 0.65);
function frame(real) {                                    // real = seconds since the last frame, at most 0.1
  jump.update(real);                                      // input lives in real time, also during a freeze
  const dt = feel.update(real);                           // the world lives in game time
  if (jump.t > 0 && ground.update(player.onFloor, dt)) { jump.take(); ground.t = 0; player.vy = -JUMP; body.punch(0.35); }
  if (landed) { body.punch(-0.3); dust(player); feel.shake(0.12 * impact); }
  const [sx, sy] = squash(-body.update(dt));              // wider means flatter: the volume stays
  camera.set(feel.x, feel.y, feel.r, 1 + feel.zoom);      // the world only, never the score
}
```

- `hit(k, dx, dy)` bundles freeze, shake and kick for "something heavy happened". Freezes and shakes take the larger value, they do not add up: twenty kills in one frame must not stop the game for two seconds.
- `damp(a, b, rate, dt)` instead of `a += (b - a) * 0.1`: the second one is twice as fast on a 120 Hz phone.
- `late(event)` gives the seconds between the finger and the frame. In timing games judge at `x - speed * late(event)`; otherwise a 60 Hz screen rounds every tap to 16 ms and "perfect" becomes luck.

More: [references/recipes.md](references/recipes.md) (hit, jump, pickup, button, card, explosion, win, loss, tap timing, step by step) · [references/faults.md](references/faults.md) (symptom → cause → cure).

## Check

Play it with the sound off, then with your eyes on something else: both alone must tell what happened. Record five seconds, step through the frames of one hit: is there a frame of wind-up, one of contact with flash and freeze, and a follow-through? Then ask someone who does not know the game to play for one minute and write down every "but I pressed!".
