# Vietnamese marks, spacing, kerning, features

Units per 1000 em. Three values = weights 500 / 700 / 900 of a production family. `build_font.py` sections 7 to 9 contain the code.

## Vietnamese

12 vowels (a ă â e ê i o ô ơ u ư y) with 6 tones, plus đ, in two cases: 134 letters beyond ASCII. All fit into composites: letter + first mark (circumflex, breve) + tone (grave, acute, hook, tilde, dot below). The horn of ơ and ư is part of the letter.

**Sizes and distances**

| What | Lower case | Capitals |
|---|---|---|
| gap letter – mark | 64 / 57 / 48 | 50 / 45 / 39 |
| gap mark – mark, shortest distance of the outlines | 34 / 30 / 26 | 30 / 27 / 23 |
| height of the circumflex | 112–134 | 90–108 |
| height of acute and grave; in a stack | 136–154; 118–130 | 112–126; 100–112 |
| dot below: size; distance to the baseline | 110 / 140 / 170; 74 / 66 / 56 | same |

- Capitals get flatter marks, about .85 of the height. The tone of a stack is about .9 of the single one.
- Curved marks (breve, tilde, hook): stroke at most .56 of the height of the mark. Thicker, and they become bars.

**Places**

- Centre a mark on the letter **without** its horn. Optical centre of J is at .8 of its width, of j .5, of L .4.
- Acute, grave and hook stand *beside and above* the circumflex, not on its tip: move them 110–205 to the right, and the circumflex 34–58 to the left. Then lower the tone until the gap is reached (bisection on the shortest distance). This saves 35–40 units of height against a tone on the tip.
- Tilde on a circumflex and every tone on a breve stay centred.
- Dot below y: 130–205 to the right, beside the tail.
- Horn: leaves the bowl level, about 100 below the x-height, turns up, ends about 110 above the x-height with a short cut. Capitals end 84–100 above the cap height. Bury its start inside the bowl.
- i loses its dot under a tone, but keeps it in ị.
- đ: bar at 600, through the ascender, thinner than other horizontals. Đ: bar at the middle of the stem.

**Line box.** The highest letter is Ẳ (.98–1.03 em), the lowest are g, y and Ạ (−.20). Ascent 1.06, descent .30 hold them all. Put the same numbers into `hhea`, `OS/2` typo and win, line gap 0, and set bit 7 of `fsSelection`.

**Text in decomposed form** (NFD, letter + combining marks): HarfBuzz composes it when the font has the finished letter. No `mark` feature is needed for Vietnamese alone.

## Spacing

The eye does not compare the smallest distance or the average area between two letters. Near rows dominate, far rows fade out. This formula behaves that way:

```
perceived = ( mean over rows of (gap + c)^-4 )^(-1/4) - c        c = 20
```

`gap` = white between two outlines on one row (every 20 units). Rows outside the x-height zone, or outside the cap height for two capitals, count .3. Rows without ink on one side count nothing.

1. Choose the side bearing of a straight stem: capitals 68 / 57 / 46, lower case 60 / 50 / 40.
2. Two stems side by side now have a perceived distance. Every other edge gets the side bearing that gives the same value against a stem. Round and diagonal sides come out smaller by themselves.
3. Overhangs (arm of f, hook of j, bar of Đ) do not count, but keep at least 12–17 units.
4. Test with HHOHOOHH and nnonoonn (Walter Tracy's order: stems first, then rounds, then the rest).

## Kerning

1. For every pair, solve the shift that gives the target distance, with the same formula.
2. Damp it: negative × .62 + 6, positive × .8. The full optical value looks nervous. Limits −120 and +60.
3. Raise the value where two outlines would come closer than 34 / 30 / 26 on neighbouring rows. After T or another ĩ, an ĩ gets +50 to +115.
4. Letters against points and commas: only take away big holes (P. T, y.). Proportional figures against points: × .4, or 17.4 becomes 174.
5. Tabular figures: never against each other or against punctuation.
6. Classes: put a letter into the first class whose first member differs by at most 9 units in every column. Do it for left sides, then for right sides of the averaged rows. Drop values under 7. 230 glyphs become about 90 × 70 classes and 2,100–2,800 pairs, 4 KB in the WOFF2.

Take the accented letters as they are, not their bases: Vietnamese breaks kerning that only knows A–Z.

## Features

| Feature | Why |
|---|---|
| `kern` | class kerning |
| default figures tabular, `pnum` / `tnum` | scores and clocks stand still; headlines use `pnum` |
| `calt` | colon between figures rises by (cap height − x-height) / 2 |
| `case` (not in the script) | brackets, hyphen and dots raised for capitals |

Write them as text and compile with `addOpenTypeFeaturesFromString`. Declare `languagesystem DFLT dflt` and `latn dflt`.

Map U+00A0 (no-break space) and, if texts use them, U+2010, U+2011 and U+00AD to the normal space and hyphen. One missing hyphen makes the browser take a fallback glyph in the middle of a word.
