---
name: layered-vfx
description: Build game effects (explosions, sword slashes, telegraphed slams, lightning, magic missiles, portals, fire, smoke, shock rings, hit sparks) from timed layers in plain WebGL2 or any engine, without textures or assets. Covers anticipation, core, edge, debris and aftermath, noise erosion instead of fading, soft particles, stateless GPU particles, pooled lights, premultiplied blending that also reads on bright ground, two clocks for telegraphs and hit-stop, hit feel numbers, budgets, and reviewing effects as frame strips with automatic measurements. Use when effects look like white blobs, flat sprites or grey mush, when they vanish on grass or sand, when explosions stutter, when a warning circle and its damage disagree, or when asked for VFX, particles, juice, impact, hit feel, explosion, slash, spell or muzzle flash.
license: MIT
---

# Layered game effects

## The model

1. An effect is a short score, not a particle system. Five voices enter one after the other: **anticipation → core → edge → debris → aftermath**.
2. Anticipation tells the player *what and where* (0.1–1 s). Core is one flash and one clear silhouette (≤ 0.25 s). Edge is a fast thin front that gives the size (0.3–0.45 s). Debris gives weight (gravity, bounces, 0.3–2 s). Aftermath proves that it happened (smoke 1–2 s, marks 6–30 s).
3. Every voice starts at full strength and decays slowly: attack ≤ 0.05 s, never a symmetric fade.
4. Shapes *tear apart* by a rising noise threshold. Fading alpha turns everything into grey mush.
5. Half of an explosion is the light it throws on the floor and on its own smoke.
6. Every layer is a pure function of its age. Then pause, slow motion, replays, tests and frame strips cost nothing.
7. Rules run on the game clock, impacts on the real clock.
8. Judge effects at the game camera, on dark *and* on bright ground, as a strip of still frames.

![One explosion taken apart: anticipation, core, edge, debris and aftermath, each alone and all together](assets/anatomy.jpg)

Not the right tool for: fluids that players push around, volumetric clouds you fly through, thousands of colliding bodies.

## Start here

`scripts/fx.mjs` (≈ 250 lines, no dependencies) is a complete implementation: 11 layer kinds in 4 instanced draw calls, 6 recipes, pooled lights, two clocks. `scripts/demo.html` hosts it with a small HDR arena. `scripts/strip.mjs` saves the frame strips and fails when a limit is broken.

```sh
cd scripts && python3 -m http.server     # open http://localhost:8000/demo.html, press “frame strip”
npm i playwright && npx playwright install chromium && node strip.mjs --out strip
```

![Frame strips of six effects at five moments, drawn by demo.html: every row opens with a warning, peaks early and leaves something behind](assets/strips.jpg)

To use it in your own renderer you need three things: an HDR colour target, the scene depth as a texture, and six point lights in your scene shader fed from `fx.lights()`. A recipe is a list of `emit` calls, one per layer:

```js
fx.light({ p, color, power: 9, radius: 11, life: .55 });
fx.emit('glow',  { p, size: [2.4, 3.6], life: .13, color, extra: 7 });                       // core
fx.emit('ring',  { p, size: [.6, 4.6], life: .42, color });                                  // edge
fx.emit('puff',  { n: 13, p, cone: .85, speed: [2, 7], drag: 4.6, gravity: -1.6, size: [.5, 1.35], life: [.55, 1.05], color, extra: 1, soft: .7 });
fx.emit('chunk', { n: 12, p, speed: [3, 8], gravity: 13, size: .13, life: [1.3, 2] });       // debris
fx.emit('mark',  { p, size: 2.1, life: 7, color });                                          // aftermath
```

- Read [references/recipes.md](references/recipes.md) when you design an effect: layer tables with times, counts and speeds for 14 effect types, plus shake, hit-stop and rumble.
- Read [references/shaders.md](references/shaders.md) when you write or port the shaders: erosion, palette from one colour, soft edges, slashes, bolts, stones that bounce without simulation.

## The decisions that matter

**Blending.** Premultiplied alpha for everything: `blendFunc(ONE, ONE_MINUS_SRC_ALPHA)`. The shader chooses per pixel between light (`rgb` high, `a` low) and matter (`rgb = colour·a`). One state, one draw, no sorting inside a pool. Draw order: marks → smoke, fire, debris → ribbons → glows.

**Colour.** Derive everything from one HDR colour `c`: hot = near white *with* a rest of hue, mid = `c`, dark = same hue, richer, 16 %. A core of 1.6–3 × is enough; more only feeds the bloom. One accent per effect. Keep the hue order dark → saturated → hot in space and in time.

**Two clocks.** `advance(gameDt, realDt)`. Telegraph, wind-up and everything whose end is a rule: game clock. Impact, sparks, smoke: real clock. During hit-stop the world stands, the impact blooms, the next warning circle waits.

**Stateless particles.** Upload birth, position, velocity, drag, gravity once; the vertex shader solves the motion. Linear drag has an exact solution, bounces too (see shaders.md). 1,000 living particles cost the processor nothing, and `birth` in the future is your delay: whole sequences are laid out at the moment of the call, even the trail of a missile.

**Lights.** Six pooled point lights are enough for a fight. Attack 0.008–0.02 s, decay `(1−t)²`, radius 3–4 × the visible core, placed 1–2 m above the floor. The dimmest gives way.

**Noise budget.** Effects are read in 0.2 s. One silhouette at a time: if the slash is the message, the sparks stay under 20 pieces.

## Numbers

| what | works | outside of it |
|---|---|---|
| flash | 0.08–0.16 s, size 1–1.5 × the core | longer: a lamp; shorter than 2 frames: invisible at 30 fps |
| shock ring | 0.3–0.45 s, ease-out, width 20 % → 3 % | linear growth looks like a drawn circle |
| sparks | 14–36, 5–17 m/s, drag 3–4, 0.2–0.7 s, 2–4 cm wide, streak = speed × 0.02 s | no drag: fireworks; no streak: confetti |
| fire → smoke | 10–14 puffs, drag 4–5, buoyancy −1.6, 0.5–1.1 s | > 20 puffs: a white ball |
| debris | 10–16, gravity 12–14, 2–3 bounces with 38 % | real 9.8 looks slow at a game camera |
| big versions | radius × s, time × s^0.3 | same time at 4 ×: looks like a toy; time × s: slow motion |
| telegraph | ≥ 0.4 s, 0.6–1 s for heavy hits; the fill meets the outline at the damage frame | shorter: unfair; pulsing without a filling shape: no timing |
| soft distance | 0.4–0.9 m for smoke, 0 for marks, bolts, slashes | > 1.5 m: smoke disappears near walls |
| erosion | threshold 0 → 1.35 − 0.35, edge 0.15, burning rim 0.15 behind it | edge < 0.05 flickers, > 0.4 is a fade again |
| alive | 1,500 particles, 420 large puffs, 6 lights, 4–10 draws | the limit is pixels: 14 puffs over the whole screen cost more than 4,000 sparks |

## Traps we fell into

| symptom | cause | fix |
|---|---|---|
| Every effect is the same white blob | additive layers add up, tone mapping bleaches the sum | premultiplied; hot tone capped at 1.6; fewer glows; bloom threshold ≥ 1 |
| Perfect at night, invisible on grass or sand | light cannot be added to bright ground | give body and a dark rim (alpha), saturate the mid tone, less white; pass a `bright` value to the shader |
| The hit freezes on an empty first frame | the effect runs on the game clock, hit-stop began in the same frame | impacts on the real clock |
| Warning circle full, damage comes later (or before) | circle on real time, damage on game time, slow motion in between | one timer on the game clock drives both |
| Nothing is drawn, `INVALID_OPERATION: feedback loop` | the depth texture is read while it is attached to the target | second framebuffer: same colour, no depth; compare depth in the shader |
| Decals flicker or are missing | soft fade is 0 where a decal touches the floor | no softness for flat layers, instead a bias of 2 cm + 0.4 % of the distance |
| Strong light missing when many effects start at once | the pool compared current brightness; lights born in this frame are all still 0 | compare `power·(1−t)²` without the attack |
| A long aura vanishes in a big fight | ring buffer overwrites the oldest slot | take a free slot, else the one that ends first |
| First explosion stops the game for 100–300 ms | driver compiles at the first draw | draw one invisible instance of each kind behind the loading screen |
| Sparks jump after an hour of play | 32-bit time: steps of 0.5 ms at 5,000 s, 8 ms at 100,000 s | shift the clock and all births back to zero every 2,000 s |
| Shells and slashes vanish from one side | back-face culling of ribbons | cull off for effects |
| Smoke looks like balloons | smooth sphere shading, round silhouette | start with the threshold already at 0.34, shade by the noise itself |
| Attached flames point to the sky | direction given in world space | directions of attached effects are local to the node |
| Everything swims when the camera rolls | billboards turn with the camera, all with the same angle | random start angle, slow spin |
| The last third is grey haze | alpha fades linearly | erosion to the end; the last frame before death must be empty |
| Impressive close-up, nothing in the game | tuned at 3 m, played at 12 m | tune at the game camera; core ≥ 5 % of the picture height |
| Screen full of smoke right at the camera | puffs in front of the lens | fade by distance 0.25–1.1 m |
| Loop starts and ends with a pop | endless effects without opening and closing | first 16 % open, last 16 % tear shut |

## Verify without eyes

`strip()` in demo.html draws each effect at six moments (anticipation, peak, fall, leftovers) with a fixed seed and compares every frame with the empty scene:

- `area`: share of changed pixels. Peak ≥ 2.5 %, last frame < 75 % of the peak.
- `white`: share of the effect that is blown out. > 40 % is a blob, except in a flash of one or two frames.
- `contrast`: mean difference to the ground. < 38 of 255 is hard to see; check on bright ground.
- `saturation`: < 0.1 through a whole effect means the hue got lost in the tone mapping.
- `alive`, `draws`: budgets.

Then look at the sheet and ask per row: Can I name the effect from one still? Is there exactly one brightest place? Does the size of the danger match the size of the damage? Is the last frame clean? Compare two versions only with the same seed, moments and camera.

Measure processor time as process time or in many repetitions: wall-clock samples on a busy machine were wrong by a factor of ten.

## Next steps

- **Directional hits**: turn the cone of sparks to the reflected blow and send the debris along it; it reads twice as strong.
- **Screen refraction** for shock waves: write offsets into a small target, shift the scene lookup in the final pass.
- **Dissolving characters**: the same erosion on object-space noise, sparks born at the burning edge.
- **Lit smoke**: evaluate the pooled lights per puff in the vertex shader (done here), then add shadow from the main light.
- **Trails for fast blades**: keep the last 12–24 tip positions in a small texture and bend one ribbon through them.
- **Weather** from the same idea: hashed positions wrapped in a box around the camera, no processor work per drop.
