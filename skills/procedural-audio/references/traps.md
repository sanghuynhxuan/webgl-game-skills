# Traps we fell into: symptom → cause → fix

## Starting and stopping

1. **No sound on iPhone although the context says "running"** → the first gesture must also play something. → start a one-sample silent buffer inside `unlock()` if a device still stays silent; test on `touchend`, because older iOS does not accept `touchstart`/`pointerdown`.
2. **Sound gone after a phone call, Siri or an alarm** → state is `interrupted`, a value that exists on iOS only. → resume on every gesture, on `pageshow` and `focus`, and whenever `state !== 'running'`, not only when it equals `suspended`.
3. **Loading screen hangs forever** → `await ctx.resume()` outside a gesture never settles. → never await it; look at `state`.
4. **`init()` of the game fails because of audio** → `preload()` rejected (blocked worker, unknown name). → audio promises never reject; the worst outcome is silence.
5. **Music plays on in a hidden tab, stutters, then a burst of notes** → timers at 1 Hz, look-ahead too short. → suspend the context while hidden; when notes are late by more than 50 ms, skip them.
6. **Sound of the previous run goes on after "restart"** (engine hum, alarm) → loops belong to nobody. → tie loops to a run, stop all at its start *and* end.

## Clocks

7. **Beat visuals tremble** → `currentTime` advances in render quanta grouped by the hardware buffer (3–20 ms). → `performance.now()` + offset; follow the offset fast upwards (0.4) and slowly downwards (0.003), re-lock above 90 ms.
8. **`beat` jumps back by a hundredth** → the offset was corrected. → return the maximum of the last values unless the step is > 0.2 beats (a real seek).
9. **Everything judged late in a rhythm game** → output latency (5–40 ms wired, 150–250 Bluetooth) ignored. → subtract `outputLatency || baseLatency`, plus the look-ahead of the compressors (6 ms each in current browsers); offer calibration, store it per device.
10. **`beat` is 0 or belongs to the old song right after `play()`** → the song is still being composed or rendered. → hold the start position of the new song from the call on; start its clock when it is ready.
11. **A song without sound never ends, the level neither** → position derived from the context alone. → page clock as fallback, one position for both.

## Scheduler

12. **Holes in the music while the game loads** → main thread busy longer than the look-ahead. → measure the distance between ticks, look-ahead = max(old × 0.998, distance × 1.7 + 0.12 s), limits 0.25–1 s.
13. **Layer change comes a bar late or in the middle of a bar** → notes of the next bar were already handed over. → changes count from the first bar line behind the look-ahead.
14. **Pads missing after a layer opens** → their long notes started earlier. → when a track opens, look for notes with `t < now < t + d` and start them inside the buffer.
15. **Same note twice at the seam of two parts** → end and start both contain beat 0. → half-open ranges: `from <= t < to`.

## Buffers and workers

16. **A shot is heard 2 s late in the first minute** → it waits in the worker's inbox behind the whole song. → keep the queue outside, one job at a time, urgent first.
17. **No sound at all inside an iframe or on a host with strict rules** → module worker blocked, and no error arrives. → `onerror` plus a start-up timeout (3 s), then render in slices on the main thread; put the job in flight back into the queue.
18. **Loading fails once and then forever** → a failed `import()` is remembered by the browser. → retry with another query string.
19. **Tab killed on older iPhones** → decoded audio is 32-bit float: a 5 s stereo sound = 1.9 MB. → budget, least recently used goes first, instruments mono where possible, zones at 32 kHz for dark sounds.
20. **First page load grew by 400 KB of code** → sound library imported statically. → dynamic import after the first frame; the calls before it are queued or dropped.

## Graph and mix

21. **Music gets loud when nothing happens** → release of the glue compressor too long with a hot input. → 0.2 s, ratio ≤ 2:1, −16 dB; the limiter does the rest.
22. **Kick makes everything pump although no side-chain exists** → sub energy drives the limiter. → high-pass at 25–30 Hz on the master, sub sine below −10 dBFS.
23. **Ducked music, but its reverb goes on at full level** → return of the reverb bypasses the duck gain. → route it through the same gain.
24. **Crackles after 60 s of play** → nodes never disconnected; `onended` was overwritten. → one owner per source, disconnect in `onended`, count voices in the test.
25. **Clicks when a voice is stolen** → `stop()` at once. → `setTargetAtTime(0, t, 0.01)`, stop 60 ms later.
26. **`gain.value = x` produces zipper noise or is ignored** → automation still active, or 60 steps per second. → `setTargetAtTime(x, t, 0.03)`; cancel first.
27. **Old Safari throws** → no `StereoPannerNode`. → `PannerNode` with `equalpower`, position (sin, 0, −cos).

## Synthesis

28. **Loop clicks although the period fits** → the filter started from zero. → run the filter over the material twice, keep the second round.
29. **Vibrato clicks at the loop point** → rate or mean pitch is not periodic. → whole vibrato cycles per loop; divide by the mean of `2^(depth · sin)`.
30. **Plucked string flat in the treble (up to 40 cents)** → loop filter delays by a fraction of a sample. → take it off the delay line, allpass for the rest.
31. **FM bell sounds like a phone** → index constant. → let it fall to 10 % within half the note.
32. **Noise explosion sounds like a wave on the beach** → attack too soft, no pitch, no crack. → 2 ms attack, separate crack above 900 Hz, falling sine below, saturation over noise body.
33. **"Variations" are identical** → seed taken from the name, or nothing in the recipe is random. → variation number in the key, compare the samples in the test.
34. **Different sound on every reload** → `Math.random()` in the recipe. → own generator, seeded by the key. `Math.random()` only for the pitch at play time.

## Players

35. **Players switch the sound off** → same interface click 200 times. → ≤ 60 ms, ≤ −22 LUFS, 2+ variations, never above 5 kHz; hover sounds only for mouse users and at half level.
36. **Important sounds drown** → every sound at full level. → three classes (constant, important, unique) with 5–6 dB between them, and only the third ducks the music.
37. **Deaf or muted players miss information** → sound was the only channel. → everything audible is visible as well; the beat drives light and motion from the same `beat`.
