---
name: webgl2-game-engine
description: Build a small, dependency-free WebGL2 renderer and game shell that looks modern and runs on phones - HDR pipeline, stable shadows, instancing, physically based light from an analytic sky, bloom, tone mapping, SDF-based 2D drawing, procedural surfaces without textures, dynamic resolution, context loss, fixed time step, one input model for keyboard, touch and gamepad, save and resume. Contains a complete 150-line engine with a demo scene. Use when someone wants a browser game "without three.js", "no build step", "from scratch", "single file", asks why a WebGL scene looks flat, grey, noisy or washed out, why shadows crawl or detach, why a game stutters or dies on iPhone, or how to structure an engine for many small games.
license: MIT
---

# A small WebGL2 engine for games

![A town of lanterns on the water at dusk, on a desktop and on a phone: a pagoda with lit windows, hundreds of glowing lanterns in the sky and on the canal, their reflections on the ripples](assets/town.jpg)

This is `scripts/demo.html`: seven shapes made by code, 14 draw calls, no texture, no file to load.

## The idea in ten lines

1. Light is computed in **linear HDR** (`RGBA16F`), numbers above 1 are normal, and the screen's limits are applied once, at the very end (tone mapping). That single decision separates "modern" from "WebGL demo of 2012".
2. The **sky is a function** `sky(direction, roughness)`. Background, ambient light, reflections and fog all call it. Change the sky and the whole world follows; nothing has to be matched by hand.
3. One material model (GGX + Lambert), described by few numbers per vertex or per instance: colour, rough, metal, glow. No textures: detail comes from shape, from bevels that catch the light, and from noise in the shader.
4. **Everything is instanced.** A single object is a batch of one. Draw calls, not triangles, kill phones.
5. One directional light with one or two stable shadow maps, ambient from the sky, and a few point lights as accents. Enough for almost every game.
6. Bloom is the glue: glowing things are simply brighter than 1.
7. Time comes in fixed steps; pictures come whenever the screen asks. Rules never look at a clock.
8. The game writes to a scene and reads actions (`jump`, `move`). It never touches the GL context, key codes or the DOM.
9. Quality is a number that changes counts and resolution, never the rules.
10. Plain ES modules, relative paths, no build. The folder *is* the website.

![The same frame in four steps from left to right: plain colours; sun with shadows; the sky as light, reflection and haze; bloom from the bright pixels](assets/stages.jpg)

**Take three.js or Babylon instead** if you need glTF assets, an editor, XR, or a team that knows them. Own code wins when the content is procedural, when start-up size matters (a renderer like this is under 9 KB compressed), or when the art style needs its own pipeline.

## Files

| | |
|---|---|
| [scripts/mini.js](scripts/mini.js) | complete renderer in 150 lines: shadows → HDR scene with MSAA → sky → bloom → tone mapping; bevelled boxes, spheres, turned profiles (`lathe`), instancing, dynamic resolution, context loss |
| [scripts/demo.html](scripts/demo.html) | the town above: 10 000 instances, 540 000 triangles in both passes (`python3 -m http.server`, open `/demo.html`; `?t=12` freezes the time for screenshots) |

Read when needed:

- [references/pipeline.md](references/pipeline.md) before you write or change a pass: order, formats, constants, tone mapping, colour
- [references/surfaces.md](references/surfaces.md) before you make things look like rock, wood or paint: procedural detail, bevels, hooks in one big shader
- [references/2d.md](references/2d.md) for 2D games, interface in the canvas, text, glow and lights in 2D
- [references/shell.md](references/shell.md) before the first game logic: loop, timers, input, saving, dialogs
- [references/phones.md](references/phones.md) before you call it done: budgets, stutter, memory, iOS
- [references/traps.md](references/traps.md) when a picture is wrong

## Use

```js
import { Renderer, box, sphere, lathe, srgb } from './mini.js';
const r = new Renderer(canvas), walls = r.batch(box(1, 1, 1, 0.03), 500), ball = r.batch(sphere(1), 1);
walls.set(i, [x, h / 2, z], yaw, [w, h, d], srgb('#c9785a'), { rough: 0.7 });   // unit boxes keep the width of their bevel however they are stretched
ball.set(0, [0, 1, 0], 0, 0.5, [1, 0.4, 0.1], { glow: 6 });                     // above 1: it blooms
const roof = r.batch(lathe([[0.7, 0], [0.4, 0.4], [0, 1]], 4), 500);            // a profile turned around its axis; 4 segments make a hipped roof
ball.shadow = false;                                                            // glowing and tiny things stay out of the shadow pass
r.sun.dir = [-0.4, 0.15, -0.9]; r.shadowArea = { center: player, size: 25 };
function frame(t) { requestAnimationFrame(frame); r.adapt(t - last); last = t; game.step(); r.render(t / 1000); }
```

Grow it in this order, and stop where your game is served: merged static meshes with per-vertex material → frustum culling per batch → point lights → transparent pass, sorted → particles → planar mirror → ambient occlusion → skinning.

## Decisions that held

- **Per-vertex material.** Colour, rough, metal and glow live in the vertices, so a car with chrome, rubber, glass and lamps is one mesh, one material, one draw call.
- **Hooks instead of many shaders.** One uber-shader with named places (`vertex`, `world`, `surface`, `final`) into which a game inserts GLSL lines. Shadows, fog, skinning and lights stay correct for free.
- **Offset shadows along the normal**, not by a big depth bias. No acne, no floating objects.
- **Fog fades into the sky of that direction**, not into one colour. The world needs no visible edge.
- **Compile early.** Everything that can appear is drawn once behind the loading bar.
- **Content libraries are imported by the games that use them**; the core stays small.

## Numbers

| | value | otherwise |
|---|---|---|
| Sun / ambient | sun 3–6, sky 0.1–1, white wall about 1 before exposure | equal strengths look flat; more than 12:1 loses the shadow side |
| Albedo | 0.03 (coal) … 0.8 (snow), never 0 or 1 | pure black and pure white break light and tone mapping |
| Bevel | 2–5 % of the size, 3 % on walls | without: "generated"; more: toy |
| Shadow map | 2048 over 40–50 m = 2.4 cm per texel; 1024 on weak phones | above 5 cm per texel feet lose contact |
| Shadow filter | 8 taps rotated per pixel, radius 2.2 texels | 4 look noisy, 16 cost twice as much |
| MSAA | 4× on desktop, 0 on weak phones | 2× is not worth its bandwidth |
| Bloom | threshold 1.05–1.6, strength 0.4–0.6, 5–6 levels | below 1 everything glows: fog instead of light |
| Pixel ratio | cap at 2, start at 1.5 on phones | 3 = 2.25× the cost, nobody sees it |
| Budget per frame, phone | ≤ 120 draws, ≤ 250 k triangles, ≤ 4 ms JavaScript, ≤ 2 layers of full-screen transparency | |

## Verify without eyes

- Compile and link logs of every program are errors in tests, not warnings.
- Print draw calls, triangles, programs, textures and bytes per frame; compare with the budget above.
- Take the picture at a fixed time (`?t=12`), measure: mean brightness 40–150 of 255, under 5 % of the pixels burnt out, standard deviation above 25.
- Put a grey ball (albedo 0.18), a chrome ball and a white cube into every new scene once. If the grey ball looks wrong, the light is wrong, not the model.
- Lose the context on purpose: `gl.getExtension('WEBGL_lose_context').loseContext()`, then `restoreContext()`. The game must look the same afterwards.

## Next steps

Screen-space ambient occlusion at half resolution · a sky with clouds and stars in the same function · cube map of the sky with mip levels instead of the analytic call · cascades (each half the size of the last) · mirror floor with an oblique near plane · styles after tone mapping (ink, dither, halftone) as one replaceable function.
