# Judging sound without ears

`scripts/measure.mjs` contains every method below in plain code. Principle: measure what a listener would complain about, set a limit, let the script fail.

| Complaint | Measurement | Limit |
|---|---|---|
| "too loud / too quiet" | loudness in LUFS after BS.1770 (K-weighting, 400 ms blocks, gates). Short effects: loudest block | effects in the mix −24…−12; songs −16 ±1.5; within one group ±3 |
| "it clicks" | first sample < 0.02, last < 0.004; second difference at a loop point ÷ largest second difference elsewhere | < 1.3 |
| "out of tune" | FFT 32768 with Hann window, peak near the fundamental, parabola through the log magnitudes | ±6 cents; bells and drums ±10 |
| "thin", "harsh" | spectral centroid: 100–500 Hz heavy, 1–3 kHz natural, > 6 kHz hiss | per category |
| "I hear nothing on my phone" | loudness after two high-passes at 450 Hz minus loudness before | > −9 dB |
| "muddy" | share of energy below 200 Hz / 200–3000 / above | 45–70 / 30–50 / 1–8 % |
| "always the same" | difference between two variations; must not be 0 | correlation < 0.98 |
| "it distorts" | peak before the soft clipper; samples ≥ 0.98 behind it | < +3 dB; < 0.01 % |
| "it hums", "less headroom than expected" | mean of the samples (DC) | < 0.01 |
| "the game stutters when it starts" | CPU time per rendered buffer | median < 5 ms, worst < 250 ms (worker only) |
| "it drags / rushes" | recorded output: onset of the first drum − scheduled time | < 3 ms |

## Method

1. Render offline in Node with exactly the code of the page.
2. Print one table for all sounds. Outliers in a column show problems faster than limits: a coin 9 dB above everything else is obvious in a table and invisible in code.
3. Fix the *recipe*, not the number: too quiet on phones needs harmonics, not gain.
4. Compare before and after with the same script. Keep the old table in the commit message.

## Mistakes in measuring that cost time

- **Detuned voices**: two or three lines beat against each other; the strongest FFT line jumps between them and reports −13 cents for a pad that is in tune. Measure loops over several rounds and take the centre of gravity of the cluster.
- **Piano and bells** are stretched on purpose: compare with the fundamental, not with a fitted harmonic series.
- **Loudness of 50 ms effects**: a 400 ms block contains mostly silence. Compare effects among themselves, by the same method.
- **Peak level says nothing about loudness**: a click with peak 0.9 is quieter than a pad with peak 0.2.
- **Wall-clock limits fail on a busy machine.** Use `process.cpuUsage()` and the best of three runs.
- **First call of every function is 5–10× slower** (not compiled yet). Render everything once, then measure.
- **Mix of stereo**: measure left + right as well; wide effects made by inverting one side vanish on phones (mono).

## In the real browser

Offline numbers do not show the graph. Use an `AnalyserNode` on the last node, or an `OfflineAudioContext` passed to the player, and compare with the offline mix of the same notes: correlation of the 50 ms loudness envelopes > 0.95 means the scheduler, gains and layers are right.

Scenes to run (automated, 30 s in total):

1. Song started before the first gesture: `beat` advances; click; clock changes to audio, difference < 0.05 beats.
2. Every effect once; `voices` returns to 0 afterwards.
3. 200 effects within half a second: voices at the limit, peak < 1.
4. Jump to 6 beats before the end of the form: next part follows, no hole in the level.
5. `Worker` replaced by a function that throws: everything still sounds after a second.
6. Hide the tab for 5 s and come back: position where it was, no burst of late notes.
7. 60 frames of `beat`: never backwards, no step larger than two frames.

## What stays open

Whether a melody is catchy, whether a sound *means* what the game means, whether it annoys after an hour. For the last one there is a proxy: length × rate per minute × (centroid > 3 kHz). Anything heard more than 20 times a minute must be short (< 200 ms), soft (< −20 LUFS) and varied (≥ 3). For the rest, export WAV and ask a person.
