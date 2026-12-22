# Recipes

Times count from the moment of the event. "Real" runs on during a freeze, everything else in game time.

## A blow that lands
| Time | What |
|---|---|
| −60 ms | wind-up: the weapon goes back 25 % of the way, the body leans against it. Ease out |
| −25 ms | strike: fast, ease in, stretched along the path or with a smear of 3–5 copies |
| 0 | contact: overlap the two bodies visibly and **set the animation to the pose of contact** before you freeze: the blow is noticed one step late, and the picture that stands still would show a weapon already bouncing off. Freeze 30–120 ms by weight, victim white, sound at the same instant (not after the freeze), kick the camera along the blow |
| 0–80 ms real | the victim trembles ±3 px during the freeze, the attacker stands still |
| after the freeze | bits fly within a cone in the direction of the blow, the victim is pushed back (ease out, 150–250 ms), its picture springs from −0.4 |
| +100 ms | the attacker follows through and overshoots, the number rises |
| +0.5 s | something stays: a mark on the floor, a dent, smoke. A world that forgets feels cheap |

The bits leave from the contact point, not from the centre. Their speed varies by a factor of 2.5; equal speeds look like a ring of confetti.

## A jump
Squash on the ground for two frames **while already rising** (never delay the take-off), stretch along the speed, turn the head or the clothes first. At the top halve the gravity for |v| < 12 % of the jump speed: the hang time makes aiming possible. Landing: squash by fall speed, dust to both sides, a low thud above a certain speed only. Head hits a corner by less than 6 px: push the player past it instead of stopping the jump.

## A pickup
Magnet from 1.5 times the reach, accelerating towards the player. At the touch: vanish within 80 ms by growing to 1.3 and fading, one ring, sound a step higher than the last if it comes within 0.8 s. The counter in the corner bumps when the flying picture **arrives**, not when the coin is taken.

## A button
Down: scale 0.96 and darker in the same frame, sound on down if the action is harmless. Up: action, spring to 1. Hover: 60 ms in, 150 ms out. Disabled buttons still answer: a short shake and the reason.

## A card, piece or tile that is dropped
Follow the finger with a spring (12 Hz), tilt by sideways speed (max 12°), shadow further away while held. Near a valid place it pulls (magnet 0.35 of the distance) and the place lights up. Dropped: 120 ms to the place, 6 % too deep, back, tick. Not allowed: back along a curve within 250 ms, no red cross.

## An explosion, in layers
1 white disc for two frames · 2 a ring that runs 3 times faster than the fire · 3 fire balls that cool from white over yellow to dark red · 4 sparks with gravity and a stretched shape · 5 smoke that stays 1–2 s · 6 light on the surroundings · 7 a mark on the floor. Silence of 60 ms before the bang makes it twice as loud.

## A win
Hold still for 200 ms (freeze or slow motion 0.2), then let go: light, colour, music chord. Count points up in 0.6–1.2 s with a rising tick, stars one by one at 250 ms distance, the last one heavier. The button is usable from the first moment; whoever has seen it ten times skips it.

## A loss
Show the cause: freeze 150 ms and point at what hit the player. Then desaturate, low-pass the music, no lecture. "Again" is under the finger that is already there.

## Tap timing better than the frame rate
Browsers deliver events between frames; `event.timeStamp` and `performance.now()` share one clock.
```js
addEventListener('pointerdown', (e) => taps.push(late(e)));                 // seconds before this frame began
for (const t of taps.splice(0)) judge(block.x - block.speed * t);           // where the block was when the finger came down
```
Add a calibration screen for music games: output delay on phones with wireless headphones reaches 200 ms.

## Vibration
`navigator.vibrate?.(8)` for ticks, 18 for blows, `[12, 40, 28]` for a win. Not for every coin, only after a real touch, and always with a switch in the settings.
