---
name: procedural-audio
description: Create all sound of a browser game or web app with code only, no audio files - punchy sound effects (coin, jump, explosion, sword, footsteps, glass), playable instruments, endless adaptive music that follows the action, a beat clock true to the ear, and rhythm-game charts taken from the song. Covers offline DSP in plain JavaScript, Web Audio graph and mixing, look-ahead scheduling, voice limits, worker rendering, unlocking on iOS, and how to judge sound by measurement (LUFS, cents, spectra) when nobody can listen. Use for "sound effects without assets", "synthesize sounds", "procedural / generative music", "adaptive game music", "Web Audio synth", "zzfx/jsfxr alternative", "rhythm game beat sync", "audio crackles / clicks / is out of sync / silent on iPhone".
license: MIT
---

# Procedural audio for games

## The idea in ten lines

1. Render every sound **once, offline, into a buffer** with ordinary JavaScript; play the buffer. A buffer may cost 20 ms of thought (layers, saturation, 24 glass shards); a live node graph per shot may not.
2. The same code runs in a page, a worker and Node. So it can be **tested**: a sound is an array of numbers.
3. A good effect has **phases, not a waveform**: a transient (0–10 ms, noise), a body (pitch or resonances), a tail (what the event leaves behind). Thin beeps are bodies without the other two.
4. Real objects differ in **ratios of decaying sines**: bar, bell, glass, wood and skin are one function with different numbers.
5. Repetition kills realism: 3–4 variations per frequent sound plus ±2–3 % pitch per play.
6. Instruments are the same buffers, one per 4–6 semitones, looped where they must sustain.
7. Music is **decisions about notes, as plain data**: harmony first, then bass, then a motif that repeats and varies. Random notes in a scale are not music.
8. Adaptive = every track has a threshold; `intensity` opens and closes tracks **on bar lines**.
9. The audio thread keeps time, never a timer. The game reads one number, `beat`, corrected for the way to the ear.
10. Mix by numbers: loudness per sound, sum through a compressor and limiter, check with LUFS.

![Waveform and spectrogram of eight effects: coin, jump, explosion, glass, sword, gong, laser, frog. Each has its own shape in time and pitch, and none of them is a beep](assets/effects.jpg)

**Do not use it** for speech, for realistic recordings of a specific thing, or when a composer is available: buy or record those. Procedural sound wins on size (0 bytes of assets), variation, reaction to the game, and licences.

## Files

| File | Content |
|---|---|
| `scripts/dsp.mjs` | toolkit: band-limited oscillators, FM, plucked string, modal bank, noise colours, filter, envelopes, saturation |
| `scripts/sounds.mjs` | 12 commented effects, 8 instruments, `render(key)`; doubles as the render worker |
| `scripts/more.mjs` | 42 more effects as short recipes: interface, rewards, fighting, magic, creatures, machines, world |
| `scripts/song.mjs` | `compose()` → endless song as data; `chart()` → notes for a rhythm game |
| `scripts/player.mjs` | `Sound`: unlock, buses, voices, worker queue, scheduler, `beat`, `intensity`, `note()` |
| `scripts/demo.html` | page with a button for everything: `python3 -m http.server` in `scripts/`, open `/demo.html` |
| `scripts/measure.mjs` | `node measure.mjs [--wav out/]`: table and checks, exit code 1 when a number is off |

Read when needed:

- `references/recipes.md`: before designing an effect, instrument, loop or engine sound (ratios of materials, formants, layers)
- `references/music.md`: before writing a style, a melody, layers, an ending, a stinger or a chart
- `references/measuring.md`: before tuning sounds or a mix, and before testing in the browser
- `references/traps.md`: when something clicks, drifts, stutters, crackles or stays silent

## Use

```js
import { Sound } from './player.mjs';
const sound = new Sound();
for (const e of ['pointerdown', 'touchend', 'keydown']) addEventListener(e, () => sound.unlock(), true);

sound.play('coin', { pitch: 2 ** (combo / 12), pan: x / width * 2 - 1 });      // a semitone up per combo step
sound.music.play({ seed: level });                                             // same seed, same song
sound.music.intensity = danger;                                                // set it every frame if you like
sound.note('pluck', sound.music.degree(chain), 0.4);                           // always in the scale of the song
lamp.scale = 1 + 0.2 * (1 - sound.music.beat % 1) ** 2;                        // light on the beat, also when muted
```

New effect: add an entry to `EFFECTS`. Decide in this order: what touches what (transient), what rings (body), what remains (tail), then levels.

```js
chest: { n: 2, vol: 0.5, make: (s) => s.mix(
  [s.modes(s.range(150, 175), [[1, 1, 0.16], [2.3, 0.6, 0.1], [3.9, 0.35, 0.06]], 0.3)],             // wooden lid
  [s.shape(s.filter(s.noise(0.05), 'band', 1900, 1), perc(0.0005, 0.02)), 0.8],                       // latch
  ...[76, 79, 83, 88].map((m, i) => [s.shape(s.fm(hz(m), 3.01, 1.2, 0.9), perc(0.002, 0.8)), 0.3, 0.16 + i * 0.06])) }, // what is inside
```

![One generated song as a score: verse, verse, chorus, break and build with their energy, the chords, a motif that comes back, bass, drums, and the intensity at which every track opens](assets/song.png)

The picture is `compose({ seed: 7 })`, untouched: harmony first, one motif that returns in the chorus, fills before every new part.

## Architecture decisions that held

- **Key = whole description** (`fx|coin|1`, `in|pluck|60`). It is the cache key, the worker message and the random seed at once. Same key, same samples, everywhere.
- **Render on demand, first come what is needed now.** One job at a time in the worker; the queue stays outside, or an urgent shot waits behind the whole song.
- A sound that is not ready within **250 ms is dropped**. A late explosion is worse than a missing one.
- **Attack and release belong to the player** (gain node), not to the sample. One buffer serves every note length.
- **Loops are periodic by construction**: round every frequency, detuning and vibrato rate to whole cycles per loop. No crossfade needed.
- Song = `{ bpm, beats, sections, chords, tracks: [{ id, instrument, layer, gain, notes: [{ t, d, midi, v }] }] }`, `t` and `d` in beats. Player, offline mixer, tests and charts read the same data, so what you test is what people hear.
- **The clock runs without sound.** Locked, muted or unsupported audio must not stop a game: fall back to `performance.now()` and hand over without a jump when sound comes up.

## Numbers

| What | Value | Outside of it |
|---|---|---|
| Look-ahead / tick | 0.25 s / 40 ms; grow to 1 s on a busy page | shorter: gaps when a frame takes 200 ms; longer: tempo and layer changes feel late |
| Voices | 32–40 effects + ≤ 50 music; 28 + 34 on weak phones | above 100 nodes phones crackle |
| Same sound | merge within 25 ms; at most 6 at once (gongs, roars 1–2) | 20 coins in a frame = +13 dB and a flam |
| Render | median 10 ms per effect, worst 180 ms, all in a worker | on the main thread: dropped frames; there preload before play |
| Memory | 64 MB of buffers on phones, 150 MB desktop, least recently used goes first | iOS kills the tab |
| Effect length | ui 40–150 ms, hits 100–400 ms, explosions 1.2–2.5 s | longer tails cover the next event |
| Zone step | 4–6 semitones, shifted by ≤ 3 | more: chipmunk formants; less: memory |
| Loudness | song −16 LUFS (±1.5 between songs) before the limiter; frequent effects −24…−20, important −18…−14, one-time events −12 | see `measuring.md` |
| Compressor | glue −16 dB 2:1, 12 / 200 ms → limiter −3 dB 20:1, 1 / 80 ms → soft clip at −0.1 dBFS | limiter alone pumps on every kick |
| Ducking | big effect: music −5 dB in 12 ms, back after 0.5 s | deeper or slower draws attention to itself |
| Reverb | t60 0.6 s room, 1.7 plate, 2.5 hall, 3.2 cave; 10–40 % of the note level, no low end | bass in the reverb = mud |

## Ten traps (symptom → cause → fix; all 37 in `references/traps.md`)

1. **Silent on iPhone** → context created or resumed outside a gesture; or the ringer switch is off (mutes web audio, nothing to fix). → `unlock()` in every `pointerdown`/`touchend`/`keydown`, also later: calls and alarms leave the context `interrupted`.
2. **Music stutters in a background tab** → timers run once per second there. → suspend on `visibilitychange`, resume when back, freeze the game clock with it.
3. **Clicks at note ends** → source stopped while the release still sounds. → `setTargetAtTime(0, end, r / 4)`, stop at `end + 1.6 r`.
4. **Everything 5–10 dB louder than calculated** → `DynamicsCompressorNode` adds hidden make-up gain. → multiply by `10^(0.6 · thr · (1 − 1/ratio) / 20)` behind it.
5. **Filters whistle** → `Q` of lowpass and highpass is in **dB** in Web Audio. → −3 for a flat response, not 0.7.
6. **Beat visuals run ahead of the music** → `currentTime` is when samples leave the page, not when they arrive. → subtract `outputLatency || baseLatency` and 6 ms per compressor; offer a calibration slider for Bluetooth (150–250 ms).
7. **Motion on the beat jitters** → `currentTime` moves in steps of 3–20 ms. → follow it with `performance.now()` plus a slowly corrected offset; never let `beat` run backwards.
8. **High notes sour, whistles below them** → naive saw/square aliasing; plucked string with an integer delay. → PolyBLEP; allpass for the fraction, minus the delay of the loop filter.
9. **Explosion inaudible on phones** → its energy lies below 300 Hz. → saturate (harmonics) and add noise above 450 Hz; check with the phone column.
10. **Layers machine-gun at the threshold** → `intensity` hovers around it and restarts the pad every frame. → apply changes at the next bar line only.

## Input and rhythm

Never delay the answer to an input to make it "in time". Play the dry part (click, thud) at once and put the musical part on the grid: `note(..., { when: secondsToNextSixteenth })`. Up to 110 ms of waiting for the musical part is heard as groove; more is heard as lag, so then play it now. Pitch from the running scale (`degree`) makes any input sound intended.

Rhythm games: build the chart from the song (`chart(song, { level, lanes })`), never from an analysis. Judge with `Math.abs(beat - note.t) * 60000 / bpm`: ≤ 45 ms perfect, ≤ 90 good, ≤ 135 ok. For automated tests feed a manual clock instead of `beat`, so that the game can run faster than real time.

## Verify without ears

`node scripts/measure.mjs` after every change. It checks peak, DC, start and end steps, loudness, brightness, the loss on a phone speaker, tuning in cents, loop seams, scale membership, chart distances, determinism. While these files were written it found: four sounds whose "variations" were identical, a jump that lost 15 dB on phones, a drum, a ball and a temple bell with the same fault, a mix with 76 % of its energy below 200 Hz, a crowd that took 1.4 s to render. None of them is visible in the code.

Then in a real browser: play everything once, throw 200 effects into one second and look at voices and peak, hide the tab, block the worker, start muted.

What numbers cannot tell: whether a melody is liked and whether a sound fits the picture. Write WAV files (`--wav`) and ask someone.

## Next steps

- **Space**: pan and 1/distance gain from the camera, low-pass falling with distance; Doppler for vehicles from the change of distance.
- **Vehicles**: loops at 3–4 engine speeds, cross-faded and re-pitched by rpm; the throttle opens a low-pass (`recipes.md`).
- **More styles**: change progressions, rhythms, tempo, instruments and swing, keep the composer; ten numbers make a new style.
- **Side-chain**: every kick dips pads and bass by 3–8 dB for 100 ms; dance music breathes through it.
- **Stingers**: 2–4 s cues for win, lose, level up, composed in the key of the running song, music ducked by 70 %.
- **Lazy library**: load composer and recipes by dynamic `import()` after the first frame, so that the first page load carries the player only.
