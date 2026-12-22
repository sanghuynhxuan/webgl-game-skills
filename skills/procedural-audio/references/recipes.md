# Recipes: how to design a sound with numbers

All names refer to `scripts/dsp.mjs`. `scripts/more.mjs` holds 42 finished recipes in this vocabulary.

## Order of work

1. **Say the event in one sentence**: "a steel blade hits stone and rings". Every noun is a layer.
2. **Contact** (0–10 ms): band noise, `perc(0.0005, 0.005…0.03)`. Its centre frequency says what touches: 700 Hz flesh or leather, 1500 wood, 3000 stone and plastic, 6000 metal. Without it the sound has no "now".
3. **Body** (10–300 ms): `modes` for objects, falling sine for weight, oscillator for machines and signals, `voice` for creatures.
4. **Tail**: what goes on after the event. Debris, bubbles, ringing highs, air. 0.1–2 s, 10–20 dB below the body, irregular in time (`rand() ** 1.5` = dense first, then sparse).
5. **Shape the loudness**, then the peak: body with saturation (`drive` 1.5–4) sounds bigger at the same peak level.
6. **Variation**: draw the frequencies ±5–8 % and the times of the grains from the seed. Never only the level.

What makes effects sound cheap: one oscillator with a linear fade; no transient; perfectly regular events; the same sample twice in a row; everything at 440–880 Hz; long tails on frequent sounds.

## Struck bodies: ratios of the partials

| Body | Ratios (first = 1) | t60 of the partials | Notes |
|---|---|---|---|
| free bar (glockenspiel) | 1, 2.76, 5.40, 8.93 | 1.5 s, falling as 1/ratio | contact 6 kHz |
| tuned bar: marimba / vibraphone | 1, 3.93, 9.4 / 1, 4, 10.2 | 0.2–1.5 / 2–3.6 | upper partials 20 % and short |
| xylophone | 1, 3, 6.1 | 0.2–0.5 | hard contact 3.2 kHz |
| kalimba, music box | 1, 5.8, 10.4 / 1, 6.27, 9.4 | 0.5–1.5; partials 0.1 | second fundamental 0.2 % off = warmth |
| steel pan | 1, 2, 3.01, 4.03 with twins at +0.4 % | 1.1; partials 0.3–0.7 | `drive` 1.2 |
| church bell | 0.5, 1, 1.19, 1.5, 2, 2.66, 3.02, 4.1, 5.4 | 6 … 0.4 | the minor third 1.19 *is* the bell |
| bronze temple bell | the same with twins at +0.6 % | 6 | twins beat at 1–2 Hz |
| gong | 30+ ratios, step 0.28–0.4, scattered | 5 … 1 | highs swell in after 0.3 s |
| glass shard | 1, 1.53, 2.31 at 1.7–7 kHz | 0.06–0.3 | 20–30 shards |
| steel plate, sword | 1, 1.5, 2.1, 2.8, 3.4, 4.2, 5.4 ±1.5 % | 1.3 / (1 + 0.55 i) | |
| wood block, chop | 1, 2.3, 3.9, 6.1 at 300–900 Hz | 0.03–0.1 | short decay = wood |
| drum skin | 1, 1.59, 2.14, 2.30, 2.65, 2.92 | 0.15–0.5 | plus a sine falling by 35 % within 40 ms |

Same ratios with longer decay read as metal, with shorter decay as wood or plastic. Fundamental down = bigger object.

## Weight

`osc('sine', curve(0, 3 f, 0.03, 1.4 f, 0.12, f))`, f = 45–70 Hz for kicks and explosions, 80–130 for footfalls, punches, balls. Then `drive` 2–4: phones play the harmonics, headphones the fundamental. Never end the fall below 35 Hz.

## Air and motion

Pink noise through a band-pass (`q` 1–2.5) whose centre follows the speed: sword 420 → 2300 → 700 Hz in 0.3 s; cloth 300 → 900 → 400; passing arrow 1600 → 4200 → 1500. Loudness follows the same curve. Position of the peak in time: 0.4 swing, 0.15 launch, 0.9 arrival (teleport, "suck in").

## Gunfire

Crack (white noise above 1.5 kHz, 16 ms) + blast (pink, low-pass 7000 → 500 Hz in 0.2 s, `drive` 4) + thump (170 → 58 Hz, 0.16 s) + room (pink at 900 Hz, 0.7 s, −9 dB). Shotgun: blast twice as long, thump 150 → 42. Sniper: crack louder, tail 2 s with three echoes at 0.24, 0.41, 0.66 s, each duller. Automatic fire: cut the previous voice of the same gun after 60 ms.

## Voices of creatures

Source = saw plus breath; filter = formants in parallel. Pitch curve = meaning: rising asks, falling states, high start and fast fall = pain.

| Vowel | F1 | F2 | F3 |
|---|---|---|---|
| a | 730 | 1150 | 2600 |
| e | 530 | 1850 | 2500 |
| i | 280 | 2250 | 2900 |
| o | 500 | 900 | 2400 |
| u | 330 | 800 | 2300 |

`q` 3–5. Divide all by 0.6 for a small animal, multiply by 0.7 for a monster. Roughness: jump the pitch by ±10–35 % at random about 100× per second, and modulate the level at 30–40 Hz. Glide between vowels (`m` → `a` → `o`) instead of holding one. Dog 470 → 170 Hz in 0.25 s, cat 480 → 760 → 440 in 0.6 s, cow 110 → 150 → 105 in 1.4 s, roar 80 → 158 → 60 in 1.8 s with `drive` 3.5.

## Loops: rain, wind, fire, sea, crowd

Make them **periodic**, so that no crossfade is needed:

- Noise: fill a spectrum with random phases and the wanted magnitude curve, inverse FFT of 2^17 points → 2.7 s that repeat perfectly. Two different spectra left and right = wide.
- Slow movement (gusts, waves): sums of sines with whole cycles per loop: `0.6 + 0.25 sin(2π·3t/T) + 0.15 sin(2π·7t/T + 1)`.
- Grains (drops, crackle): add them with wrap-around, `y[(i + k) % n] += …`.
- Two layers with different lengths (2.7 s and 3.4 s) hide the repetition for half a minute.

| Loop | Bed | Grains per second |
|---|---|---|
| rain | noise falling 3 dB/oct above 500 Hz | 60–400 drops, 2–6 kHz, 3–8 ms |
| wind | two narrow bands (q 4–8) wandering 300–900 Hz | none |
| fire | brown noise below 250 Hz, −12 dB | 8–25 crackles, 1.8–3.6 kHz, 4–10 ms, wildly different levels |
| sea | pink noise, swell of 8–12 s, highs only at the top of the wave | foam: 50, 5 kHz |
| night | none | crickets: 4.2 kHz sine, 3 pulses of 15 ms at 30 ms, repeated at 1.5 Hz |

One parameter `x` 0…1 per loop is enough for a game: gain, playback rate 0.8–1.2 and low-pass follow it.

## Engines

Firing frequency = rpm / 60 × cylinders / 2. One pulse = steep attack (20 % of the pulse), exponential fall, a little negative tail; every cylinder ±16 % different in level and ±2 % in time, or it is an organ. Then a pipe (inverted damped echo of 4–9 ms, feedback 0.55), 3–5 fixed body resonances, `drive` 2–4. Render at 3–4 speeds, cross-fade with equal power, re-pitch between them. **Load** (throttle) opens a low-pass (700 → 3300 Hz) and adds 4 dB: it makes the difference between driving and rolling. Body resonances: car 110/260/560/1250, bike 170/390/820/1750/3400, tank 66/130/290/700, scooter 180/340/760/1500 Hz.

## Instruments

| Instrument | Recipe |
|---|---|
| guitar, harp, koto, banjo | `pluck`; pick position 0.38 harp, 0.24 nylon, 0.13 electric, 0.07 pipa; bright 0.4 / 0.5 / 0.65 / 0.75; t60 1–3.5 s, shorter upwards; two or three body modes (104, 205, 410 Hz) |
| electric piano | `fm` ratio 1, index 1.5 → 0.2 in 0.3 s, plus ratio 14 at −18 dB for 40 ms |
| piano | 20+ partials at `k f √(1 + B k²)`, B = 0.00024·2^((midi−60)/10), each with its own decay (low ones longer), three strings ±0.6 cents, wooden thump at 84/139/226 Hz |
| strings, choir | many partials, each smeared over 25–35 cents (random phase spectrum with Gaussian peaks, inverse FFT): a section, not a synthesiser; formant curve on top for choir |
| brass | saw, low-pass opening from 1.5 f to 9 kHz within 90 ms: brightness follows loudness |
| flute | partials 1, 0.3, 0.12, 0.04 + breath noise around 2–3 f at −25 dB + 60 ms chiff; pitch comes from 25–75 cents below |
| solo line | vibrato 5–6 Hz, 10–25 cents, starting after 0.15 s and growing; without that it is a test tone |
| distorted guitar | root + fifth + octave plucked, high-pass 110, `drive` 13–15, low-pass 4.7 kHz twice, two takes left and right 6 ms apart |
| kick | sine 190 → 82 → 50 Hz in 0.12 s, `drive` 1.7, 9 ms click; punch lives in the first 30 ms |
| snare | modes 186 and 320 Hz (0.16 s) + noise above 1.7 kHz (0.2 s) |
| hat | six square waves at inharmonic 4–8 kHz + noise, high-pass 7 kHz, 80 ms closed, 450 ms open |

Equal velocity for all notes kills any of them: velocity 0.45–1, level = `v ** 1.6`, and a duller zone or low-pass below 0.5.
