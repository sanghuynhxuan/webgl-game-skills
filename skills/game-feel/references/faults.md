# Symptom → cause → cure

| The player says | Usually it is | Do this |
|---|---|---|
| "laggy" | action starts after the animation; input read after the update; vsync plus a queue of frames | act on press, animate afterwards; read input first; never render more than one frame ahead |
| "I pressed!" | press between two updates lost, or 80 ms too early | count presses in the event handler, not by polling; `Buffer` |
| "I was still on the edge!" | exact physics | `Grace`, plus 4–6 px of overhang |
| "floaty" | gravity equal up and down, slow stop, no landing | fall × 1.6–2.2, stop faster than you start, squash and dust |
| "stiff" | constant speeds, all things start and stop together | ease, offset parts by 30–60 ms (head, hair, weapon) |
| "weak hits" | no contact frame, bits from the centre, sound late | recipe "a blow that lands"; check that sound starts within 20 ms |
| "makes me sick" | shake from random numbers per frame, turning, long | smooth noise, amplitude = trauma², turn below 2°, end after 0.6 s |
| "stutters when much happens" | freezes add up | take the maximum, not the sum; at most one freeze per 0.25 s for small things |
| "everything glows, I see nothing" | too many level-3 effects | the ladder; background 20 % darker during fights; effects under the enemies' bullets |
| "unfair" | attacks without warning, hit box = picture | 300–700 ms wind-up with its own colour and sound; player's hit box 70 % |
| different on another phone | `x += (t - x) * 0.1`, motion per frame | `damp` with seconds; test at 30, 60 and 120 Hz |
| "slow menus" | animations block input | menus may move, but take the press at once |
| "boring after ten minutes" | same sound, same bits | 3–5 variants, pitch ±6 %, volume −3 dB for the fifth repeat within a second |

## Traps in the code

- **Freezing with `dt = 0`** divides by zero somewhere. Use 4 %.
- **A timer in game time that ends the freeze** never ends. Freeze and slow motion run in real time.
- **Shake applied to positions** instead of the camera breaks aiming, collision and the interface.
- **Shake with the interface**: the numbers must stay readable.
- **Slow motion without sound**: pitch the ambience down or duck the music by 6 dB, otherwise it looks like a frame drop.
- **Tab in the background**: the first frame afterwards is seconds long. Cap `real` at 0.1 s.
- **Springs with `dt` above 1/60** explode at high frequencies; `Spring` therefore takes small steps.
- **Flashes**: not more than three per second over large areas (photosensitive epilepsy), and honour `prefers-reduced-motion`.
