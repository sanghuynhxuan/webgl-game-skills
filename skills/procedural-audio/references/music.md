# Generative music that sounds composed

Reference code: `scripts/song.mjs` (`compose` and `chart`). Everything below is about *decisions*; none of it needs audio.

## Order of decisions

1. **Style and tempo.** Tempo ranges are narrow; 20 % outside and the style is gone.
2. **Key and scale** from the seed.
3. **Form**: sections with bars and energy. 8-bar sections, 4 for intro, break and outro.
4. **Harmony** per section: 3–5 good progressions written by hand per style, one chosen by seed. Never random chords.
5. **Bass**: root on every chord change, together with the kick. Fifth or octave between, a scale step into the next root.
6. **Chord voicing**: of all inversions take the one with the least movement from the previous. Centre around midi 64, so that melody has the room above.
7. **Melody**: two-bar motif (rhythm first, then contour), then echo, variation, close.
8. **Drums**: pattern per style, ghost notes, a fill in the last bar of every section, crash on the first beat after it.
9. **Counter line**, only where the melody rests.
10. **Humanise**: ±3–12 ms, velocity ±6 %. Kick and sub bass stay exact.

Separate random streams: one for what belongs to the whole song (key, theme, progressions), one per part (fills, ghosts, variations). Otherwise adding one hi-hat changes the melody of every seed.

## Melody rules that made the difference

- Strong beats sit on chord tones; notes between may pass by step.
- Mostly steps; after a leap (≥ a fourth) go back by step in the other direction.
- Phrase = 4 bars: idea, idea on the next chord, idea a step higher, close. The close has fewer notes and a long last note on root, third or fifth.
- Rests are part of it: 30–45 % of the time silent.
- Range of a tenth. The chorus lies a third to a fifth higher than the verse and has longer notes.
- The motif returns: at least 60 % of melody bars should be a variation of bars 1–2. Measure it with the rhythm (`at % 4` lists) before trusting your ear.

## Progressions (roman numerals; `:2` = two bars)

| Mood | Verse | Chorus |
|---|---|---|
| heroic minor | i bVI bIII bVII | bVI bVII i:2 |
| night drive | i bVII bVI bVII | bVI bIII bVII i |
| bright | I V vi IV | IV V iii vi |
| calm puzzle | Iadd9 vi7 IVmaj7 V7sus4 | IVmaj7 V iii7 vi7 |
| jazz, lounge | iii7 VI7b9 ii9 V13 | IVmaj7 iv6 iii7 VI7b9 |
| tension | i:4 / i:2 bVI:2 V:2 | bVI:2 V:2 |
| dread | i:4 bvi:4 / i:4 #ivo:4 | i:2 bII:2 |
| space | Imaj9:2 II/I:2 (lydian) | vi9:2 II:2 |
| underwater | i9:2 bVImaj7:2 | bVImaj7:2 bVII:2 |
| battle | i:2 bVI V (harmonic minor) | bVI bVII i V |
| pentatonic folk | I5 IV5 V5 I5, no thirds | IV5 V5 II5 I5 |

## Styles in one line each

| Style | bpm | Swing | Scale | Carried by |
|---|---|---|---|---|
| synthwave | 84–118 | 0 | minor | octave bass in eighths, gated snare, saw lead |
| techno | 124–136 | 0 | minor | kick on 4, acid line with accents, one chord for 8 bars |
| trance | 132–142 | 0 | minor | off-beat bass, detuned saw chords, 16th arpeggio |
| drum & bass | 170–176 | 0 | minor | kick 1 and 2.75, snare 2 and 4, reese bass, half-time chords |
| lo-fi | 70–88 | 0.55 on 16ths | major with 7ths and 9ths | dusty drums late by 10–20 ms, soft keys |
| jazz | 112–176 | 1 (triplets) | major / minor ii–V–I | walking bass in quarters, ride |
| funk | 96–114 | 0.22 on 16ths | dorian | bass and clavinet interlocking, rests |
| orchestral | 84–140 | 0 | minor | string ostinato, brass theme, big drums on 1 |
| chiptune | 132–168 | 0 | major | three voices, 50 Hz arpeggios for chords, square echo |
| music box | 96–150, 3/4 | 0 | major | left hand oom-pah-pah |
| horror | 48–66 | 0 | octatonic | clusters, silence, single low notes |
| Vietnamese folk | 70–98 | 0 | pentatonic (0 2 5 7 9) | zither runs, bamboo flute with slides, few chords |

Swing: delay every second eighth (or sixteenth) by `swing × unit / 3`.

## Adaptive layers

- Threshold per track, for example pad 0, bass 0.15, pluck 0.3, kick 0.4, snare and hat 0.5, lead 0.6, counter line 0.8. The mix must work at *every* level: listen to (measure) 0.2, 0.5, 0.8, 1.
- Changes at the next bar line. Rising: at once at the next bar. Falling: wait 2–4 bars, or the music flickers with the fight.
- Long notes that already started when their track opens must be picked up in the middle, or the pad is missing for four bars.
- Feed `intensity` with a smoothed value: `x += (target − x) * (1 − e^(−dt / 1.5 s))`.
- Tempo may change by ±6 % without a new song. More: finish the bar and start another section.
- Never cut to change scenes: next bar line, or a stinger that covers the seam.
- Let the game play along: collected things = `degree(chain)`, hits = drum samples quantised to 16ths. Two of these are enough; ten make noise.

## Endings and stingers

A loop that is faded out feels like an error. To end: in the last two bars put the dominant (V, or bVII in modal styles) before last, then *everybody* on the tonic on beat 1, bass an octave lower, ringing 2–4 s, no drums after it except a cymbal. When a level ends early, play the stinger in the key of the song and duck the music by 70 % in 60 ms:

| Stinger | Material |
|---|---|
| win | 5–8 notes up through the major chord, last one long, 1.8–2.5 s |
| lose | 3 notes down, minor, slower and slower |
| level up | two chords IV → I with a run between them, 1.2 s |
| discovery | sus4 → major with bells, quiet |

If a mode has a fixed length (90 s), compose for it: choose sections until their bars fill the time, so that the climax is at 70–85 % and the ending is there. Cutting a longer song loses both.

## Rhythm-game charts

Take notes from the song data (`chart()` in `song.mjs`), never from audio analysis.

1. Per bar choose the leading part: lead, else counter line, else bass or arpeggio, else drums. Follow it for the whole bar.
2. Rank its notes: strong beat, velocity, length, chord tone; take the best until the density for the level is reached.
3. Fill long rests from the other parts, at a larger distance.
4. Lane = rank of the pitch among its neighbours: up is right, repeated pitch = same lane.
5. No same lane faster than 160 ms (below "expert"), no hold shorter than 0.5 s, no more than 2 at once on phones.

| Level | Shortest distance | Notes per second | Longest rest |
|---|---|---|---|
| easy | 0.42 s | 2.4 | 1.2 s |
| normal | 0.21 s | 3.6 | 0.6 s |
| hard | 0.11 s | 5.6 | 0.3 s |
| expert | 0.08 s | 9 | 0.16 s |

Styles without a melody (techno, tribal) gave almost empty charts until step 1 was allowed to choose bass or drums. Check all styles × levels × 50 seeds in Node.

## Tests worth having

Same seed = same notes. Every pitched note in the scale or chord. Bass and kick on the first beat of every sounding bar. Section energies differ in loudness by ≥ 2 LU between verse and chorus. No more than 24 notes at once. Longest gap without any note < 1.5 bars outside breaks. Over 200 seeds: how many different themes?
