# Recipes: layers, times, numbers

Units: metres, seconds, a human is 1.8 m, camera 9–15 m away. `t0` is the impact. Scale sizes with `s`, times with `s^0.3`. Colours are linear HDR; “smoke” is unlit colour that receives light.

## Layer tables

| effect | anticipation | core | edge | debris | aftermath | light |
|---|---|---|---|---|---|---|
| **Explosion** (3 m) | fuse blink or 0.1 s inward sparks | flash 0.13 s; 13 fire puffs, 2–7 m/s, drag 4.6, 0.55–1.05 s | ring 0.6 → 4.6 m in 0.42 s | 34 sparks 6–17 m/s; 12 stones 3–8 m/s, gravity 13 | 7 smoke puffs from +0.12 s, 1.1–1.9 s; scorch 7 s | 9, radius 11 m, 0.55 s |
| **Slash** | body pose, 0.05–0.15 s; blade glint | arc 200°, radius 2 m, sweeps in 0.2 s, gone at 0.36 s | second arc +0.03 s, 80 % radius, half as bright | 14 sparks along the end of the sweep | none | 3, radius 5 m, 0.22 s |
| **Ground slam** | circle fills in 0.9 s (game clock) | cracks 2.9 m, bright for 0.3 s, dark for 6 s | dust-coloured ring to 4.4 m in 0.42 s | 16 stones 3–7.5 m/s, 20 cm | 12 dust puffs outwards on the rim, 0.6–1 s | 5, radius 8 m, 0.4 s |
| **Lightning** | 14 rising motes, thin leader at +0.1 s | 2 bolts at +0.2 s, new shape every 1/24 s, 0.3 s; 4 branches 30 ms apart | flash on the floor 0.16 s | 26 sparks | 5 grey puffs, burnt mark 5 s | 10, radius 13 m, attack 0.008 s |
| **Magic missile** | 16 sparks run together in 0.2 s while an orb grows for 0.32 s | orb 0.5 m, 12 m/s; trail: one glow every 7 cm, 0.2–0.42 s | ring across the flight direction, 0.32 s | 24 sparks thrown back | 7 coloured puffs 0.35–0.65 s | 2 at the hand, 7 at the hit |
| **Portal** (loop) | dot and small ring | disc opens in 16 % of the time, arms turn 2.4 rad/s | bright torn rim, 46 sparks leave it tangentially | none | shrinks to a star 0.16 s | 3.2, radius 7 m, attack 0.35 s |
| **Muzzle flash** | none | star with 5–7 points, 0.05–0.07 s, random angle, new shape per shot | thin cone 0.05 s | shell: 3 m/s to the side, 2 bounces | 1–2 puffs 0.5 s, every third shot only | 2.5, radius 5 m, 0.06 s |
| **Bullet on metal** | none | star 0.06 s | small ring in the surface plane | 8–14 sparks around the reflected direction | glowing dent 1 s, dark 10 s | none below 5 hits/s |
| **Bullet on earth** | none | dust jet along the normal, 4–6 m/s, drag 5 | none | 5–8 clods | 2 puffs, hole 10 s | none |
| **Block / parry** | none | cross of two strokes 0.09 s, white | ring 0.2 s in the plane between the fighters | 18 sparks to both sides | none | 5, radius 7 m, 0.15 s |
| **Ice burst** | frost grows on the floor 0.4 s | 9–14 crystals shoot up in 0.08 s, stay 0.5 s | cold ring, low | splinters, gravity 12, glint at each turn | mist close to the floor 1.5 s, frost mark | 4, blue, 0.5 s |
| **Heal / buff** | none | soft column 0.6 s | ring rises along the body, 0.5 s | 12–20 motes, up 1 m/s, no gravity | motes only | 1.5, radius 4 m, slow attack 0.15 s |
| **Water splash** | none | crown: sheet that opens 70°, 0.35 s | ripple rings 1.5 s | 20 drops, gravity 12 | foam ring | none |
| **Implosion** | everything runs inwards for 0.5 s, light *falls* | black ball 0.1 s, silence | white line ring 0.25 s | then an explosion, 1.3 × | long smoke | negative beat first: 0.1 s without light |

## Hit feel

The effect is one third; camera, time and sound are the rest. `shake` 0…1 with a decay of about 0.35 s, applied as shake² and capped.

| hit | shake | hit-stop | slow motion | rumble | extra |
|---|---|---|---|---|---|
| light | 0.05 | 0.03 s | – | 20 ms weak | target flashes white 0.06 s |
| heavy | 0.3 | 0.09 s | – | 60 ms | push 0.4 m, sparks along the blow |
| critical | 0.4 | 0.12 s | 0.3 for 0.5 s | 90 ms strong | second colour, larger number |
| parry | 0.25 | 0.1 s | 0.35 for 0.4 s | 40 ms strong | everything else gets darker for 0.2 s |
| explosion | 0.2–0.8 by distance | 0.05 s | – | 120 ms | white frame only within 6 m, alpha ≤ 0.35 |
| slam | 0.8 | 0.09 s | – | 150 ms | camera drops 10 cm and returns |

Machine guns: no hit-stop, shake ≤ 0.02 per shot, or players get sick. Offer a switch for shake and flashes; never more than three full-screen flashes per second.

## Sequencing rules

- Offsets between layers of 20–60 ms separate them for the eye. Everything at 0 ms is a blob, more than 120 ms is a second event.
- The loudest sound belongs to the flash frame, not to the start of the animation.
- Chain effects (cluster, chain lightning): 40–70 ms apart, each 5 % smaller, pitch rising.
- A death gets one more layer than a hit, a boss death at least three beats: small bursts for 1 s, 0.3 s of silence, then the big one.
- Repeated effects need variation in angle, size (± 15 %) and pitch; same seed only in tests.
