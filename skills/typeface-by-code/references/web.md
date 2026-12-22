# The font on a page

## Files

- Ship WOFF2 only, one file per weight. 224 characters: about 10 KB; 489 characters: about 28 KB.
- Keep the TTF with glyph names for tests and desktop programs. The WOFF2 has none (`post` format 3).
- Preload only the weight that is visible first. `crossorigin` is needed even on the same host, otherwise the file is loaded twice:

```html
<link rel="preload" href="/fonts/MyDisplay-Bold.woff2" as="font" type="font/woff2" crossorigin>
```

## Subset

```sh
pyftsubset MyDisplay-Bold.ttf --unicodes="U+0020-007E,U+00A0" --layout-features='*' --flavor=woff2 --output-file=latin.woff2
```

- Without `--layout-features='*'` the tool drops `pnum`, `tnum` and `case` silently.
- Under 30 KB do not split by `unicode-range`: neither kerning nor `calt` works between two files, and Ă N G would come from two of them.

## `font-display`

| Value | Use |
|---|---|
| `swap` | headlines, with a fallback that has the same metrics (below) |
| `optional` | where a late change is worse than the wrong font |
| `block` | logo and game HUD that must never show another font (invisible for up to 3 s) |

## No layout jump

Give the fallback the width and the line box of your font. `s` = width of a typical text in your font / width of the same text in the fallback, at the same font size:

```
size-adjust: s          ascent-override: ascent / s          descent-override: descent / s          line-gap-override: 0%
```

The division is needed because the overrides are applied to the adjusted size. Run this once in the console of a page that has your font, and paste the result into the CSS:

```js
async function fallback(family, weight, face, ascent, descent, sample) {
  await document.fonts.load(`${weight} 100px "${family}"`, sample);
  document.fonts.add(await new FontFace('probe', `local("${face}")`).load());
  const x = document.createElement('canvas').getContext('2d');
  const width = (font) => { x.font = font; return x.measureText(sample).width; };
  const s = width(`${weight} 100px "${family}"`) / width('100px probe'), pc = (v) => (v * 100).toFixed(2) + '%';
  return `@font-face{font-family:"${family} Fallback";font-weight:${weight};src:local("${face}");size-adjust:${pc(s)};` +
    `ascent-override:${pc(ascent / s)};descent-override:${pc(descent / s)};line-gap-override:0%}`;
}
console.log(await fallback('My Display', 700, 'Arial Bold', 1.06, .30, 'A long, typical text of your site'));
```

```css
h1 { font: 700 2.5rem/1.3 "My Display", "My Display Fallback", sans-serif; }
```

- `local()` names **one face, not a family**: "Arial Bold", not "Arial" with `font-weight: 700`. List the PostScript name too (`local("Arial-BoldMT")`).
- Measured with the demo font, five lines at 40 px: 270 px high in both fonts; without the overrides 225 px, so the page jumped by 45 px.
- Android has no Arial: give it a second `@font-face` with its own numbers (Roboto). The method is the one described by Chrome's font team as "font fallbacks with metric overrides".

## Line height

Top of a line box above the baseline = `ascent + (L − ascent − descent) / 2`, with L = `line-height`. For ascent 1.06, descent .30 and Ẳ at 1.03 em: L ≥ 1.3 wherever text wraps, animates or is clipped by `overflow: hidden`. English capitals alone may go down to 1.0.

## CSS worth knowing

```css
:root { font-synthesis: none; }                       /* no fake bold or italic: better a missing style than a smeared one */
.title { font-variant-numeric: proportional-nums; }   /* large, static numbers only */
```

## Canvas and WebGL text

A font that only a canvas uses is never requested by the layout. `document.fonts.ready` resolves without it, and the first texture shows the fallback font.

```js
await document.fonts.load('700 64px "My Display"', 'AẮ0');   // the sample decides which files are fetched
```

Then draw, and draw cached textures again if they were made earlier. For the canvas size use `actualBoundingBoxAscent`, not the font size: Ẳ can be taller than 1 em.
