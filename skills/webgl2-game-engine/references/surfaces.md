# Surfaces without textures

## Three levels of detail

A model reads as "made" when it has a big silhouette, medium parts, and small accents (bolts, seams, vents, lamps), with bevels on hard edges and two to four colours of different roughness. Shader detail never replaces the medium level.

## Bevels that keep their width

A unit box stretched to a tower gets stretched bevels. Move the corners instead of scaling them: `p = sign(a) * max(0.5 * scale - 0.5 + abs(a), 0.0)`, normals untouched. One geometry then serves walls, planks and tiles (see `iScl.w` in mini.js).

## Material in the vertices

`vec4 aMat = (rough, metal, glow, flex)` next to the colour. `flex` = how much wind or springs move this vertex: 0 at the root of a leaf, 1 at its tip. Colour jitter of ±4 % per part stops surfaces from looking poured.

## Procedural detail

Write a function that changes albedo, roughness and height from a position in metres:

- Two sizes of noise with a factor of about 7 between them; a pattern (bricks, planks, scales, hexagons) with its own random value per cell; dirt where `normal.y` is high or occlusion is strong; lighter, smoother edges where things rub.
- Roughness variation of ±0.1–0.15 does more than colour variation: highlights break up.
- **Fade it before it aliases.** `float k = 1.0 - smoothstep(0.3, 0.8, length(fwidth(p * frequency)))`, multiply every octave by its own `k`. Shimmering floors are the sign of missing fades.
- Normals from height: `n = normalize(n - amount * (gradient - dot(gradient, n) * n))`, gradient from `dFdx/dFdy` of the height with the positions' derivatives. No tangents needed.
- Local space for things that move, world space for terrain and walls that touch each other.
- Triplanar (three projections blended by the normal) for rock; blend with noise, or the seams show as soft stripes.

## Hooks

One shader, four insertion points; everything else (shadows, fog, lights, skinning, instancing) is shared:

```glsl
vertex   // edit pos, nrm in local space           wobble, squash, morph
world    // edit w.xyz after the matrix            wind, waves, bending worlds
surface  // edit s.albedo s.rough s.metal s.normal s.emissive s.alpha
final    // edit col after lighting, before fog    dissolve edges, rim light, scan lines
```

Build the program text from the hooks and a list of `#define`s, cache by the complete text. The depth pass must run `vertex` and `world` too, otherwise shadows ignore the wind.

## Cheap looks with a high return

rim light `pow(1 - n·v, 3)` in the sky's colour (separates figures from the ground) · clear coat = second, sharp reflection with fresnel only (car paint, wet stone) · translucency: light from behind through leaves, wax, ears · sheen for cloth · planar mirror on wet streets: half of the picture for a second scene pass at 40 % size · contact shadows as soft dark ellipses under everything small.
