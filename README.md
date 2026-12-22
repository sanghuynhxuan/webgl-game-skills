![A town of lanterns at dusk, drawn by one of the demos, with the name webgl-game-skills](assets/hero.jpg)

# webgl-game-skills

**English** · [Tiếng Việt](README.vi.md)

Eight skills that teach a coding agent to make browser games out of code alone: no models, no images, no sound files, no framework, no build step. They work in Claude Code and in every other agent that reads the open *Agent Skills* format (a folder with a `SKILL.md`).

## Install

In Claude Code:

```
/plugin marketplace add sanghuynhxuan/webgl-game-skills
/plugin install webgl-game-skills@webgl-game-skills
/reload-plugins
```

Only one of them, or another agent: copy a folder from `skills/` into `~/.claude/skills/`, into `.claude/skills/` of your project, or into the skill folder of your agent.

Then simply ask for what you need. The agent opens the right skill by itself:

> *My WebGL scene looks flat and grey. What is missing?* · *Make an explosion for my tower defence that also reads on grass.* · *I need a coin sound that climbs with the combo.* · *Is every level of my puzzle game solvable?* · *The jump feels floaty.* · *Add Vietnamese, Japanese and German.* · *Does my game still work after this change?*

## How a skill is written

Everything in here was written while building real games, and it is written down the way we wish we had found it:

- **the model in ten lines**, so that you know what you are doing before you copy anything
- **numbers that work**, and what happens outside of them
- **traps**: symptom → cause → repair, each of them met in real work
- **scripts that run as they are**: small, commented, without dependencies, with a demo page
- **proofs**: `node check.mjs` runs them all

## The skills

| | Skill | What you get |
|---|---|---|
| 1 | [webgl2-game-engine](#1--webgl2-game-engine) | a renderer in 150 lines that looks modern, and how to grow it |
| 2 | [layered-vfx](#2--layered-vfx) | explosions, slashes, portals, lightning from timed layers |
| 3 | [procedural-audio](#3--procedural-audio) | 54 sound effects, 8 instruments, music that follows the game |
| 4 | [level-generation-and-solvers](#4--level-generation-and-solvers) | levels that can be finished, fair difficulty, opponents with limits |
| 5 | [typeface-by-code](#5--typeface-by-code) | your own headline font as a 10 KB file, with full Vietnamese |
| 6 | [game-feel](#6--game-feel) | hits with weight, jumps that forgive, buttons that answer |
| 7 | [game-i18n](#7--game-i18n) | many languages, plural forms, a test for texts that do not fit |
| 8 | [headless-game-testing](#8--headless-game-testing) | bots that play hours of your game in seconds, without a GPU |

### 1 · webgl2-game-engine

Linear HDR light, a sky that is one function for background, ambient light, reflections and fog, stable shadows, bevels instead of textures, instancing, bloom, tone mapping. Plus the shell around it: fixed time step, one input model for keys, touch and gamepad, saving, lost graphics contexts, phones.

![The same frame in four steps from left to right: plain colours; sun with shadows; the sky as light, reflection and haze; bloom from the bright pixels](skills/webgl2-game-engine/assets/stages.jpg)

→ [Read the skill](skills/webgl2-game-engine/SKILL.md)

### 2 · layered-vfx

An effect is a short score for five voices: anticipation, core, edge, debris, aftermath. Shapes tear apart instead of fading, everything is a pure function of its age, and one blend state serves fire and smoke.

![One explosion taken apart: anticipation, core, edge, debris and aftermath, each alone and all together](skills/layered-vfx/assets/anatomy.jpg)
![Frame strips of six effects at five moments](skills/layered-vfx/assets/strips.jpg)

→ [Read the skill](skills/layered-vfx/SKILL.md)

### 3 · procedural-audio

Sounds are arrays of numbers, so they can be computed once, cached, and tested. Transient, body, tail for effects; harmony, motif and layers for songs that open and close with the tension of the game.

![Waveform and spectrogram of eight effects: coin, jump, explosion, glass, sword, gong, laser, frog](skills/procedural-audio/assets/effects.jpg)
![One generated song as a score with sections, chords, melody, bass and drums](skills/procedural-audio/assets/song.png)

→ [Read the skill](skills/procedural-audio/SKILL.md)

### 4 · level-generation-and-solvers

Decide the order of events first and build the space around it, then let an independent audit walk through the finished level. Puzzles are graded by the hardest thing a person must see. Opponents get human limits, and their strength is measured.

![One dungeon twice, as order of events and as map with the way through](skills/level-generation-and-solvers/assets/dungeon.png)
![Two sudokus at their hardest step with all steps counted on the ladder of techniques](skills/level-generation-and-solvers/assets/sudoku.png)
![Five strength levels as stairs in Elo](skills/level-generation-and-solvers/assets/strength.png)

→ [Read the skill](skills/level-generation-and-solvers/SKILL.md)

### 5 · typeface-by-code

A letter is a few strokes, a stroke is a row of stations with point, direction and thickness. From that come any weight between 400 and 900, stacked Vietnamese accents with solved distances, measured spacing and kerning, and a checker that finds faults by numbers.

![The word Rồng drawn as outline with its stations, metrics and measured spacing](skills/typeface-by-code/assets/anatomy.png)
![Alphabet in four weights, a line of Vietnamese and three variants](skills/typeface-by-code/assets/specimen.png)

→ [Read the skill](skills/typeface-by-code/SKILL.md)

### 6 · game-feel

First the game must do what the player meant, then the world must show that it happened. Buffers, grace time, freeze, kick, squash, slow motion, and a ladder that keeps small things small.

![Two hammer blows frame by frame, each with rules only and with feel](skills/game-feel/assets/frames.jpg)
![Timeline of one blow: hammer, time, flash, crate and camera](skills/game-feel/assets/timeline.png)

→ [Read the skill](skills/game-feel/SKILL.md)

### 7 · game-i18n

The English text is the key. A script finds every text, prints numbered lines for the translator, and refuses answers with broken placeholders. A pseudo language shows cut-off texts before anything is translated.

![The same pause menu in seven languages and in the pseudo language](skills/game-i18n/assets/languages.jpg)
![A button that fits in English and is cut off in the pseudo language and in German](skills/game-i18n/assets/pseudo.jpg)

→ [Read the skill](skills/game-i18n/SKILL.md)

### 8 · headless-game-testing

Separate time from pictures: rules advance in steps that cost microseconds, pictures are drawn only when somebody looks. A bot with human error plays hundreds of whole runs and tells you how hard your game is.

![Pictures one smoke test took by itself, with the lines it printed](skills/headless-game-testing/assets/smoke.jpg)
![Share of runs still alive over time for three bot hands in two modes](skills/headless-game-testing/assets/balance.png)

→ [Read the skill](skills/headless-game-testing/SKILL.md)

## Games made this way

![Two finished games: Geo Swarm, an arena shooter drawn with glowing lines on a bent grid, and Sky Stack, a tower that grows from a street corner to the moon](assets/games.jpg)

Two games built with these methods. Every shape, letter, sound and note in them is computed in the browser.

## See them run

```sh
git clone https://github.com/sanghuynhxuan/webgl-game-skills && cd webgl-game-skills
python3 -m http.server 8000
```

| Demo | Address |
|---|---|
| town of lanterns | `http://localhost:8000/skills/webgl2-game-engine/scripts/demo.html` |
| six effects in an arena | `http://localhost:8000/skills/layered-vfx/scripts/demo.html` |
| every sound, instruments, endless music | `http://localhost:8000/skills/procedural-audio/scripts/demo.html` |
| the same blow twice | `http://localhost:8000/skills/game-feel/scripts/demo.html` |
| a menu in seven languages | `http://localhost:8000/skills/game-i18n/scripts/example/index.html` |
| the little game the tests play | `http://localhost:8000/skills/headless-game-testing/scripts/example/index.html` |

`node check.mjs` checks texts and links and runs the proofs of all skills: generated levels are audited, sounds are measured, pages are opened, the bot plays, a font is built and tested. What cannot run on your machine is reported as skipped.

## What we could not check

- Pictures and speed were judged on software rendering. Counts (draw calls, triangles, time per step) are measured; frame rates on real phones are not.
- Sound was judged by measurement and spectra, not by a trained ear.
- Numbers for difficulty come from bots, not from players.

If you find something that is wrong on your machine, open an issue with symptom, device and browser. A trap that is confirmed gets its line in the table.

## Licence

[MIT](LICENSE). All code, letters, sounds and pictures in this repository were made for it. The pictures show the real output of the scripts.
