# Shader building blocks

GLSL ES 3.00, taken from the structure of `scripts/fx.mjs`. `t` = age / life, `n` = noise 0…1, `c` = HDR colour of the effect.

## Erosion instead of fading

```glsl
float erode(float n, float open, out float rim) {
  float e = open * 1.35 - .35;                       // starts below every noise value, ends above
  float body = smoothstep(e, e + .15, n);
  rim = body * (1. - smoothstep(e + .12, e + .3, n)); // the strip that burns next
  return body;
}
```

Shape the noise before you erode it: add height for a ball (`n * .72 + h * .42`) and it dies from the rim, add `y` for a flame and it dies from the tip, add the distance behind the head for a slash and it dies from the tail. Value noise sits around 0.5 ± 0.2: stretch it first (`(n - .28) * 1.7`), or half of the lifetime shows no change and then everything goes at once.

## Palette from one colour

```glsl
vec3 hot(vec3 c)  { float m = max(c.r, max(c.g, c.b)); return mix(sqrt(c / m), vec3(1.), .42) * min(m, 1.6); }
vec3 deep(vec3 c) { float m = max(c.r, max(c.g, c.b)); return pow(c / m, vec3(1.7)) * .16 * m; }
vec3 ramp(vec3 c, float h) { return h < .5 ? mix(deep(c), c, smoothstep(0., .5, h)) : mix(c, hot(c) * 2., smoothstep(.5, 1., h)); }
```

`sqrt` pulls the weaker channels up: orange goes to warm yellow, blue to ice, never to plain white. Good base colours (linear): fire `2.6 .95 .2`, steel `.35 1.35 2.2`, arcane `1.7 .45 2.3`, poison `.7 2.1 .25`, holy `2.4 1.8 .7`, blood `1.5 .06 .05` (body, almost no glow).

## Fake volume for fire and smoke

One quad, `h = sqrt(1 - r²)` is the height of a ball. Sample 3D noise at `vec3(q, h) * 1.35 + seed`, warped once by itself; move the sample point down over time so that the lumps rise. Heat = `1.02 - 2.2·t + (n - .62)·1.5`: hot lumps stay longer, cold gaps turn to smoke first. Smoke is lit from above *and* by its own noise: `top = .5 + .42·q.y + (n - .5)·1.5`. Add the pooled lights once per puff in the vertex shader.

## Soft edge and occlusion in one comparison

```glsl
float z = texelFetch(uDepth, ivec2(gl_FragCoord.xy), 0).r * 2. - 1.;
z = 2. * near * far / (far + near - z * (far - near));            // metres
float fade = soft > 0. ? clamp((z - viewDepth) / soft, 0., 1.)    // hidden and soft
                       : step(viewDepth, z + .02 + viewDepth * .004); // flat layers: only hidden
```

The effect target shares the colour texture with the scene but has **no** depth attachment; reading an attached depth texture is undefined and raises an error in WebGL. Works only with a non-multisampled depth texture of the same size: resolve first.

## Motion without simulation

Linear drag `k` and gravity `g`, exact for any `age`:

```glsl
float e = exp(-k * age), s = (1. - e) / k;      // k ≥ .05, below that the difference loses all digits
vec3 p = p0 + v0 * s + g * (age - s) / k, v = v0 * e + g * s;
```

A stone that bounces three times, also exact:

```glsl
float stone(float h, float v, float g, float t) {
  for (int i = 0; i < 3; i++) {
    float land = (v + sqrt(v * v + 2. * g * h)) / g;
    if (t < land) return h + v * t - .5 * g * t * t;
    t -= land; v = (g * land - v) * .38; h = 0.;
  }
  return 0.;
}
```

Hide unborn and dead instances by a position outside the clip volume (`vec4(2, 2, 2, 1)`): no buffer change when a particle ends.

## Streaks

A spark is a quad along the *screen* velocity: length = width + speed × 0.02 s, bright head at 70 %, tail to zero. Without velocity the direction is undefined: add 1e-4 before `normalize`.

## Slash

A strip of 32 quads bent to an arc: `a = x · angle / 2`, inner radius `mix(.5 + .47·x², 1., y)`, so both ends run out to a point. Head position `min(1.12, 5·t)`, visible is what lies behind it. Noise stretched along the arc (`x·5, y·9` plus `x·14, y·26`) gives brush strokes. The outer edge is the blade: a thin line at 2.4 ×.

## Lightning

A strip from A to B, displaced across its length by *piecewise linear* random values (smooth noise looks like a rope): two octaves, 7 and 17 knots, second at 50 %. Amplitude 16 % of the length in the middle, 0 at the strike point. New seed 24 times per second, brightness dropped in a third of these steps. Two bolts with different seeds look like one rich bolt.

## Ring, telegraph, cracks

- Ring: quad on the ground, the size does the growth with ease-out `1 - (1 - t)^2.6`; the shader only narrows the front and tears it.
- Telegraph: outline from the first frame, fill `r < t`, brighter at its front, so that the front reaches the outline at `t = 1`, the damage frame. Add ticks or a pattern for colour-blind players.
- Cracks: distance between the nearest and second nearest random cell point, `smoothstep(.09, .015, f2 - f1)`, limited by noise at the border; glowing for the first third, then dark.

## Bright ground

Pass 0…1 for “sunlit”. Scale alpha by up to 1.7 and pull the colour to `c·c / max(c)`: more body, more saturation, less white. Bloom threshold above the brightest ground, or the meadow blooms and the effect drowns.
