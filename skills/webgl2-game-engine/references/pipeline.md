# The frame, pass by pass

| # | pass | target | why like this |
|---|---|---|---|
| 1 | shadow map(s) | depth 24, comparison sampler | casters only, no colour writes, `polygonOffset(1.5, 2)`. The covered area follows the player and moves in **whole texels** measured in light space, or every edge crawls. Never rotate it with the camera |
| 2 | sky cube (if you use one) | 64–128 px, half float, mipmaps | only when the sky changes (version number). Mip level = roughness |
| 3 | mirror (if any) | 30–50 % resolution | reflected camera, oblique near plane at the water line; blur by mip level |
| 4 | opaque | HDR, 4× MSAA renderbuffer | sorted by material, then front to back |
| 5 | sky | same | full-screen triangle at depth 1 with `LEQUAL`: only free pixels cost something |
| 6 | copy for refraction | with mipmaps | only if something on screen refracts |
| 7 | transparent, particles | same, no depth write | sorted back to front; additive ones need no order |
| 8 | resolve | HDR texture + depth texture | `blitFramebuffer`, then `invalidateFramebuffer` on the multisampled one: on tile-based GPUs this saves the most expensive write of the frame |
| 9 | ambient occlusion | half size, 8 bit | 9–16 samples on a spiral, blur that respects depth. Apply to the scene with less effect on bright pixels: lamps do not get dirty |
| 10 | bloom | half, quarter, … 5–6 levels | down with a wide filter, up with a 3×3 tent, each level added to the next larger one. The first step weights samples by `1 / (1 + brightness)`: fireflies vanish |
| 11 | composite | 8 bit | aberration → occlusion → god rays → bloom → exposure → tone mapping → grading → vignette → grain/dither |
| 12 | FXAA + sharpen | canvas | only when there is no MSAA, or for shader edges |
| 13 | interface | HTML or 2D layer | never through tone mapping: text must keep its colour |

## Formats

- `RGBA16F` needs `EXT_color_buffer_float` or `EXT_color_buffer_half_float`. Without both (rare): `RGBA8`, bloom threshold 0.75, skip exposure games.
- `R11F_G11F_B10F` for bloom and mirror: half the memory, no alpha. Slight yellow drift in very smooth gradients; not for the scene itself.
- Multisampled float buffers fail on some drivers: check `checkFramebufferStatus`, fall back to no MSAA instead of a black screen.

## Colour

- Hex colours are sRGB: convert to linear before any arithmetic, once (`srgb()`).
- Colours above 1 are the switch for "this is a light": lamp 4–10, sun disc 40, neon tube 3–6, lit window 3–8, interface glow 1.5–2.
- Clamp what goes into bloom (40–200). One NaN or infinity floods the screen: guard `normalize(0)`, `pow(negative)`, division by a distance of 0.

## Tone mapping

| | character | for |
|---|---|---|
| ACES (fitted) | contrast, warm highlights; pure blue turns purple, everything a little brown | drama, night, fire |
| AgX | soft, desaturates bright colours gracefully | realistic daylight, strong coloured lights |
| neutral (Khronos) | keeps colours exactly up to 0.76, then rolls off | toys, products, cartoon, bright worlds |
| soft shoulder above 0.8 | everything below is untouched | 2D games: `#ff7a2f` must arrive as `#ff7a2f` |

A colourful scene that looks dull or brownish is usually ACES at work: change the curve before you raise the saturation.

## Exposure without surprises

Fix it per scene. Automatic exposure makes games unreadable: the player's marks change brightness whenever the camera turns.
