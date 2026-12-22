---
name: typeface-by-code
description: Design an original display typeface entirely in code and ship it as WOFF2 - strokes and superelliptic curves from parameters, optical corrections, joins and ink traps, tabular figures, full Vietnamese with stacked tones and horns, automatic spacing and class kerning, OpenType features, loading without layout jumps. Includes a stand-alone Python generator (any weight from 400 to 900, 224 characters, about 10 KB per file), an automatic font checker and proof sheets. Use when a project needs its own headline, logo or game HUD font without licences or external assets, or for "make a custom font", "generate a typeface", "font from code", "Vietnamese diacritics", "kerning", "timer digits jitter", "subset woff2", "web font makes the page jump".
license: MIT
---

# A typeface from parameters

## The idea in ten lines

1. A letter is a few strokes. A stroke is a row of **stations**: point, direction, thickness. Stations sit on the extremes of the shape (top, bottom, left, right), nowhere else.
2. Between two stations each edge is **one cubic**. The outer edge gets the squareness you choose. The inner edge gets the squareness that leaves the wanted thickness in the corner, found by bisection. Offsetting a centre line cannot do this; it is why expanded strokes look cheap.
3. All letters call the same few functions (`ring`, `lobe`, `arch`, `bowl`, `roof`, `trim`). That makes 26 drawings a family.
4. Every dimension is two numbers, Regular and Black. Weights in between are interpolated.
5. The eye wants lies: round letters taller than flat ones, horizontals thinner than stems, diagonals thinner than stems, joins thinner still, crossbars above the middle.
6. Parts overlap freely while drawing. Exact Bézier booleans unite them at the end.
7. Spacing is measured, not typed: one function answers "how far apart does this look" for side bearings and for kerning.
8. Accented letters are composites. The place of a mark is solved from distances, so it is right in every weight.
9. Faults are found by numbers (thickness, grey value, distances, coverage), beauty by proof sheets.
10. The heaviest weight shows every fault first. Design it together with the lightest one, never afterwards.

![The word Rồng drawn as outline: points on the extremes, the stations of o and n, base line, x-height, cap height, accent zone, overshoot, stem against bar, and the measured white between the letters](assets/anatomy.png)

**Do not use it** for long text at 14 px on low-resolution screens (there is no hinting: take the system font), for scripts with hundreds of shapes, for handwriting, or when a free font already says the right thing. Do not trace or copy outlines of existing fonts.

## Files

| File | Content |
|---|---|
| `scripts/build_font.py` | the generator: A–Z a–z 0–9, punctuation, 134 Vietnamese letters, spacing, kerning, TTF, WOFF2, CSS |
| `scripts/check_font.py` | 15 automatic tests for any TrueType font or WOFF2; exit code 1 on a fault |
| `scripts/proof.mjs` | proof sheets: letters, spacing, Vietnamese, 14 px pixels, sizes, figures, blur test |

Read when needed:

- `references/marks-spacing-features.md`: before you change marks, spacing, kerning or OpenType features
- `references/web.md`: before the font goes on a page or into a canvas

## Use

```sh
pip install fonttools brotli skia-pathops
python3 scripts/build_font.py --family "My Display"        # out/: Regular, Bold, Black + fonts.css
python3 scripts/check_font.py out/*.ttf --text strings.json
node scripts/proof.mjs out/*.woff2 --word "MY GAME"        # proof/proof.html; PNGs too if Playwright or Chrome is there
```

One set of drawings, different typefaces: `--squareness .56 --cut 0` (geometric), `--squareness .82 --cut 30 --width 1.18 --trap 2` (racing), `--squareness .66 --width .85 --xheight .78` (narrow, friendly). For a face of your own, change the drawings too: 10–15 lines per letter.

![Alphabet and figures in the weights 400, 500, 700 and 900, a line of Vietnamese, and one word in three other settings of squareness, cut and width](assets/specimen.png)

## Order of work

1. **Collect the characters.** Pass every text file of the project to `check_font.py --text`. Do it first, not after the launch.
2. **Fix the vertical numbers**: cap height, x-height, overshoot, line box. Everything else hangs on them.
3. **Draw H O n o** in the lightest and heaviest weight. Choose stem, horizontals, squareness and cut here. Go on only when these four look like one family.
4. **Then D B E V A and h u b d p q a.** Most other letters are parts of these. The hard ones last: S K R M W, 2 3 5 6 8, s g y.
5. **Space** H and O, n and o; then all letters; then kerning.
6. **Marks, figures, punctuation, features.**
7. **Build, check, look, fix**, at least four rounds. Each round: write down the five worst things, fix those, look again at 200 px and at 14 px.

## Numbers that worked

Units per 1000 em, cap height 700. Three values = weights 500 / 700 / 900 of a production family (544 glyphs, 27 KB per file). The scripts use the same or near values.

| What | Value | Outside of it |
|---|---|---|
| stem of the capitals | 102 / 141 / 185 | much heavier: the counters of B, 8 and a close |
| horizontals | 14 / 16 / 20 % thinner | equal: E, F and Z look like blocks |
| lower-case strokes | 6–8 % thinner than capitals | equal: small letters look bolder than capitals |
| overshoot of round shapes | 10 | 0: O looks smaller than H; 16: the line looks bumpy |
| x-height | .71–.73 of the cap height | above .78 stacked tones have no room |
| squareness (.55 = circle, 1 = square) | .74–.80 | above .85 a rounded rectangle with dark corners |
| squareness limit of inner corners | .70 + .22 · (turn / 90°)², at most .92 | shallow bends get beaks |
| diagonals of A V / W / M, across the stroke | .98–.95 / .95–.84 / .95–.87 of the stem | M at 1.1 was the darkest letter of the page |
| horizontal width of a diagonal | thickness · √(1 + run²) | typed by eye it is 10–25 % too thick |
| crotches of A V W M Y | 3–6 % deeper than the geometry | dark spot in the join |
| arch leaves the stem: outer edge | 54–88 below the top, at 36–46° | shallower: the join of n fills up |
| arch leaves the stem: inner edge | 112–174 below the top | |
| depth of that notch | at most .62 of the run stem → crown | the crown of the arch gets a corner |
| bar of H; waist of B; spine of S | .51; .53; .51 of the height | at .50 they look too low |
| upper bowl of B and 8 | 5 % narrower than the lower one | top-heavy |
| closest two letters may come | 40 / 36 / 32, never under 14 | touching pairs in headlines |
| width of all figures | 592 / 612 / 658 | |
| grid of the file | 2000 per em | at 1000, rounding puts kinks into curves |

## Traps

![Three faults, wrong above and right below: an M whose diagonals are too heavy, accents drawn with the full stroke that turn into bars, and Tĩnh with a tilde that runs into the T because kerning ignored it](assets/traps.png)

1. **M is the darkest letter, nobody notices for five rounds** → its diagonals were not parallel and a quarter too thick → compute both edges from one slope; the checker measures diagonals across the stroke.
2. **Beaks and pinched corners in 2 3 5 ? s and in tildes** → the inner corner was solved too square on a shallow bend → limit the squareness (table) and pull the inner point back along the stroke (`slide`).
3. **A corner where a curve should be, or two points on the same spot** → the curve has no room: crown behind the inner edge, notch deeper than the run → `crown()` and `notch()` keep 34 units free.
4. **Hairline or spike where two parts meet** → a part ends exactly on the edge of the other, or its hidden start is already bent → bury 20–50 units, keep the buried piece straight (`join()`).
5. **A nick in the stem of j f t in narrow letters** → the cut of the terminal was longer than the arm is thick → let it reach `1.06 · thickness + 10`.
6. **Dust beside S and c** → the cutting polygon missed the far end of the arm → make it deeper far out; test for contours smaller than a dot.
7. **Breve and tilde turn into bars in Black** → stroke thicker than 60 % of the height of the mark → limit the stroke of curved marks to .56 of their height.
8. **ĩ, Ĩ and ỉ touch their neighbours** → kerning was computed from the base letters → use the complete accented outline and a minimum distance that may give *positive* kerning.
9. **6 and 9 lose their counter or cross themselves** → a stroke that overlaps itself → unite even a single stroke with itself.
10. **T + lower case is far too tight** → the optical model pulls the letter under the arm → damp negative values (.6) and cap them at −120.
11. **The colon in 12:34 hangs too low** → it is made for lower case → contextual alternate, raised by (cap height − x-height) / 2.
12. **A timer jitters** → proportional figures → tabular by default, proportional as `pnum`; no kerning between tabular figures.
13. **Own test tool crashes on the finished font** → a round TrueType contour may have no on-curve point at all → read outlines through fontTools' `BasePen`.
14. **Files differ on every build** → timestamps in `head` → set `created` and `modified` to a constant.
15. **Weights other than Regular and Bold are missing on Windows** → name IDs 1/2 know only two styles → own ID 1 plus IDs 16/17 for the others.
16. **Vietnamese capitals are cut off** → `line-height: 1` with `overflow: hidden`, or `usWinAscent` too small → line box that holds Ẳ and Ạ, `line-height` ≥ 1.3.
17. **"Facets" on big curves in a screenshot** → the image viewer scaled it down → judge crops at 100 %.

## Verify without a trained eye

- `check_font.py`: missing characters, contour direction, overlaps, dust, double points, clipping, figure widths, line metrics, embedding flag, file size, distance of marks, distance of all 45,000 pairs with kerning, thickness of diagonals, grey value of every letter. Every test was proven by injecting its fault.
- Grey value = ink / (advance × height), relative to the median letter. Two unrelated designs in three weights agreed within 8 % for every letter, so the table in the checker works as a norm. For widths below .9 or above 1.15 use `--grey 18`.
- `proof.mjs`, sheet `colour`: blurred words. A bright spot is a join that is too heavy, a gap is loose spacing.
- Sheet `spacing`: in HHOHOOHH and nnonoonn all gaps must look alike. Sheet `small`: tones must differ at 14 px.

## Where to go from here

Variable font from the two masters (same point structure needed), italics by slant plus correction, more languages with `mark`/`mkmk` anchors, hinting for small sizes, alternates and ligatures for a logo, icons in the same stroke system.

## Credits

Donald Knuth, Metafont (letters as programs with parameters). Piet Hein, the superellipse. Walter Tracy, *Letters of Credit* (spacing from H and O). Andrés Torresi, HT Letterspacer (spacing by measured white). Donny Trương, *Vietnamese Typography* (places of the marks).
