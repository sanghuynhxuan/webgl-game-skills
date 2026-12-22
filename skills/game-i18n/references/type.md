# Letters

- **Stack**: your display font → the system's fonts → Noto. The browser picks per letter, so a Latin display font may stand first even for Japanese; check that the two look alike in weight and height (`size-adjust` helps).
- CJK fonts weigh 2–8 MB: do not ship them. System fonts are good. Ship a subset only for a title (`pyftsubset --text="…"`).
- `<html lang="ja">` matters: Chinese, Japanese and Korean share code points but not shapes. In a canvas use `ctx.lang = 'ja'` where it exists, or a font of the right country first in the list.
- Vietnamese: check that all of `ẰẲẴẮẶ ỀỂỄẾỆ ỜỞỠỚỢ ỪỬỮỨỰ đ` are in the font. One missing letter makes the browser take another font for that letter only: ugly and typical.
- Thai has marks above and below two storeys high. Line height 1.45, no clipping boxes, never letter-spacing.
- No letter-spacing for Arabic, Thai, Devanagari; none on CJK titles beyond 0.05 em.
- Breaking lines: `word-break: keep-all` for Korean, `line-break: strict` for Japanese, `text-wrap: balance` for titles; `Intl.Segmenter` to break Thai or Japanese in a canvas.

**Text in a canvas or a texture**: wait for `document.fonts.load('900 64px "Name"', sampleText)` with a sample of the *language in use*; measure, then scale down to fit; draw into an atlas per language; throw the atlas away when the language changes. A distance-field atlas needs 48 px for Latin and 64 px for CJK.
