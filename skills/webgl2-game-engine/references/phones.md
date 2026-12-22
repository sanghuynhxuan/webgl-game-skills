# Phones

**Where the time goes**: transparent pixels first, draw calls second, JavaScript allocation third, triangles last.

- Fill rate: 2–3 layers of full-screen transparency are the whole budget. Smoke: few, small, cropped quads that fade when the camera is close. Full-screen effects only for moments.
- Tile-based GPUs: clear every target before use, never sample what you are rendering to, `invalidateFramebuffer` for depth and multisampled colour, few changes of targets.
- `mediump` for colours, `highp` for positions, depth and anything with time. `mediump` time stutters after some minutes.
- Quality tiers change: pixel ratio (1 / 1.5 / 2), shadow size (1024 / 2048), taps (4 / 8), MSAA (0 / 4), occlusion (off / on), particle and grass counts (0.5 / 0.75 / 1). Rules, level layout and difficulty stay the same.
- **Dynamic resolution**: average the frame time over ~20 frames, look every 2 s, drop to 85 % when 25 % too slow, never go up again after a drop in the same run (pumping is worse than soft pixels). Floor 50 %.
- **Hitches**: a shader compiles when it is first *drawn*. Draw one of everything behind the loading bar; use `KHR_parallel_shader_compile` where available. Garbage collection: no `new`, spread, `map`, closures or template strings per object per frame.
- Heat: after 5–10 minutes phones halve their clock. Aim at 60 % of the budget when cold.

**iOS and Android details**

- `height: 100dvh`, `viewport-fit=cover`, and `env(safe-area-inset-*)` for everything at the edge.
- `touch-action: none` on the canvas, `user-select: none`, `-webkit-touch-callout: none`, `overscroll-behavior: none`; call `preventDefault()` in a non-passive `touchmove`.
- Never double tap to zoom: `touch-action: manipulation` on buttons.
- The browser takes the **WebGL context** away in the background. `preventDefault()` on `webglcontextlost`, rebuild everything on `webglcontextrestored`: keep geometry in JavaScript, or be able to generate it again.
- At most 8–16 contexts per page; the oldest one is lost silently. Pages with previews show one live canvas at a time.
- Audio starts only inside a gesture, also after a phone call.
- `requestAnimationFrame` runs at 30 Hz in low-power mode and at 90–120 Hz on good screens: test 30, 60 and 144 steps per second.
- iPhones have no fullscreen for pages except when installed to the home screen; offer landscape without needing it.
