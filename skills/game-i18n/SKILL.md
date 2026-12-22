---
name: game-i18n
description: Make a browser game or small web app speak many languages without a framework - follow the browser's language, let players switch in the middle of a game, plural forms, English text as the key, extraction of all texts from the code, a compact numbered sheet that a translator or a language model can answer cheaply, checks for placeholders, a pseudo language that reveals cut-off and untranslated texts before anything is translated, fonts for Vietnamese, Thai, Chinese, Japanese and Korean, and an automatic test for texts that overflow or overlap on phones. Use for "translate my game", "add languages", "i18n / localization / l10n", "plural rules", "text is cut off in German", "wrong characters or squares", "language switcher".
license: MIT
---

# Languages for games

![The same pause menu in English, Vietnamese, French, German, Russian, Japanese, Thai and in the pseudo language, with the right plural form after 1, 3 and 1250](assets/languages.jpg)

## The idea in ten lines

1. The **English text itself is the key**: `L('Resume')`. Code stays readable, a missing translation shows English, nobody maintains `menu.pause.btn2`.
2. Whole sentences with `{placeholders}`, never glued fragments. Word order belongs to the translator.
3. Words after a number carry their plural forms in the text: `{n|coin|coins}`. Russian brings three, Japanese one. `Intl.PluralRules` chooses.
4. Only **literals** may stand in `L()`. Then a script can find every text, and an unknown one is an error, not a surprise.
5. Translators get numbered lines and answer with numbered lines. With ten languages this is half the tokens of JSON with keys.
6. Every answer is checked by machine: same placeholders, same key caps, nothing missing.
7. The language is: `?lang=` → what the player chose → the browser's list, in order → English.
8. Switching works everywhere, also in the middle of a run: save, reload, stand in the same pause screen again. Rebuilding every texture and every 3D sign live is the harder way to the same result.
9. Test the layout with a **pseudo language** before you translate, with German, Russian and Thai afterwards.
10. Titles, tagline, page description and `<html lang>` are texts too.

## Files

| | |
|---|---|
| [scripts/i18n.js](scripts/i18n.js) | runtime, 35 lines: `L`, `detectLang`, `loadLang`, `num`, plural forms, pseudo language `?lang=xx` |
| [scripts/strings.mjs](scripts/strings.mjs) | `status`, `sheet`, `merge`, `prune`; no dependencies |
| [scripts/fits.mjs](scripts/fits.mjs) | opens the page in every language on phone and desktop, lists texts that are cut off, off screen or on top of each other (Playwright) |
| [scripts/example/](scripts/example/index.html) | a pause menu in seven languages |

Read [references/translating.md](references/translating.md) before you translate or brief a translator: tone per language, typography, names, length. Read [references/type.md](references/type.md) before choosing fonts or drawing text into a canvas.

## Steps

```
node scripts/strings.mjs status src i18n            # which texts exist, what is missing
node scripts/strings.mjs sheet  src i18n > todo.txt  # 1<TAB>Resume<TAB>(src/menu.js:12)
#   answer.txt:   # ja
#                 1<TAB>つづける
node scripts/strings.mjs merge  src i18n answer.txt  # refuses changed placeholders
node scripts/fits.mjs . /index.html --langs xx,de,ru,ja,th --out pictures
```

![The same button in English, where it fits, in the pseudo language and in German, where it is cut off, and the lines with which fits.mjs reports it](assets/pseudo.jpg)

1. Wrap every visible text in `L()`. Search the running game in the pseudo language: whatever has no accents and brackets was forgotten.
2. Repair the layout while everything is still pseudo: it is a third longer than English, like German and Finnish.
3. Translate per screen or per game, not per language: whoever knows what the words name writes all languages at once.
4. Check, look at pictures, let the second reading be done by somebody who has not seen the first.

## Numbers

| | |
|---|---|
| Length against English | German, Russian, French +30 % (short buttons up to +100 %), Chinese −40 %, Japanese −20 % but wider letters, Thai +10 % and taller |
| Line height | 1.2 is enough for English; Vietnamese and Thai need 1.35–1.45, or marks collide |
| Smallest size | 12 px Latin, 14 px Chinese, Japanese, Thai |
| Cost | 300 texts × 10 languages ≈ 40 000 tokens of output with numbered lines |

## Traps

1. **Sentences from pieces** (`L('You have') + n + L('lives')`): untranslatable. → One sentence with placeholders.
2. **`L(won ? 'You win' : 'You lose')`** is invisible for the script. → `won ? L('You win') : L('You lose')`. `strings.mjs` reports it.
3. **One English word, two meanings** ("Play" the verb, "Play" the drama; "Right" direction or correct). → Note behind `##`: `L('Right##direction')`.
4. **Texts read too early**: `const NAME = L('Sword')` at the top of a module runs before the dictionary is loaded. → Load the language first, import the game after it; or keep functions in tables.
5. **Translated text in saved games**: after a change of language the old one is back. → Save ids, never texts.
6. **Everything in capitals by CSS** destroys German ß and Turkish i, and says nothing in Japanese. → Emphasis by size, weight and colour.
7. **Squares instead of letters** in the canvas: the font was not loaded when the text was drawn, or has no such glyph. → references/type.md.
8. **Dates, numbers**: `1,234` is one thousand here and one point two there. → `toLocaleString(lang)`, and no hand-made formats.
9. **Flags for languages**: Spanish is not Spain. → Name every language in itself: Deutsch, 日本語.
10. **Automatic redirect by country**: people travel, and search engines come from the USA. → Follow the browser's language, never the address of the connection.

## Verify

`merge` with exit code 0 · `status` without "missing" · `fits.mjs` without findings · one picture per language of the title, one full dialog and the result screen · switch the language in the middle of a run and compare score and position before and after.

## Next steps

One page per language with `hreflang` for search engines · right-to-left languages: `dir="rtl"`, mirrored layout, not mirrored playfield · voices and spoken hints with `speechSynthesis` · contributions from players through the same numbered sheet.
