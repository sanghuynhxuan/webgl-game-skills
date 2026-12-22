#!/usr/bin/env python3
"""
check_font.py - finds the faults of a home-made font without a trained eye.

    pip install fonttools brotli skia-pathops
    python3 check_font.py out/*.ttf                              # exit code 1 when something is wrong
    python3 check_font.py fonts/*.woff2 --text strings.json --text page.html --max-kb 30

Works on any TrueType-flavoured .ttf or .woff2.  All distances are per 1000 em.  What it cannot tell: whether the
letters are beautiful.  For that: proof.mjs.
"""
import argparse
import json
import math
import os
import re
import sys
import unicodedata

import pathops
from fontTools.pens.basePen import BasePen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

TONES = ["", "\u0300", "\u0301", "\u0309", "\u0303", "\u0323"]
VIET = "".join(unicodedata.normalize("NFC", c + t) for c in "aăâeêioôơuưy" for t in TONES) + "đ"
BASIC = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 .,:;!?'\"-+=/()%–—…‘’“”×−\u00a0"
STEP = 10                                                        # sampling of outlines, in units per 1000
# Ink per area (advance x height) of a letter, relative to the median letter of its case.  Two unrelated sans designs
# in three weights each agreed within 8 %, so this is a property of the letters.  A letter far off is too dark,
# too light, or badly spaced.
GREY = [{"A": .90, "B": 1.28, "C": .85, "D": 1.08, "E": 1.12, "F": .94, "G": 1.01, "H": .99, "J": .74, "K": .99, "L": .77, "M": 1.09, "N": 1.10,
         "O": 1.02, "P": 1.01, "Q": 1.08, "R": 1.17, "S": 1.03, "T": .74, "U": .95, "V": .80, "W": .97, "X": .89, "Y": .69, "Z": 1.05},
        {"a": 1.10, "c": .88, "e": 1.12, "g": 1.38, "h": 1.12, "k": 1.18, "m": .90, "n": .93, "o": 1.03, "r": .77, "s": 1.03, "u": .94,
         "v": .82, "w": .95, "x": .91, "y": 1.00, "z": 1.07}]


class Sampler(BasePen):
    """Turns an outline into contours of closely spaced complex points.  BasePen resolves the TrueType specials
    (implied points, contours without any on-curve point) that hand-written readers trip over."""

    def __init__(s, glyphs, k, step):
        super().__init__(glyphs)
        s.k, s.step, s.out = k, step, []

    def curve(s, size, f):
        n = max(1, math.ceil(size / s.step))
        s.out[-1] += [f(i / n) for i in range(1, n + 1)]

    def _moveTo(s, p):
        s.out.append([complex(*p) * s.k])

    def _lineTo(s, p):
        a, b = s.out[-1][-1], complex(*p) * s.k
        if abs(b - a) > 1e-6:
            s.curve(abs(b - a), lambda t: a + (b - a) * t)

    def _qCurveToOne(s, c, p):
        a, c, b = s.out[-1][-1], complex(*c) * s.k, complex(*p) * s.k
        s.curve(abs(c - a) + abs(b - c), lambda t: (1 - t) ** 2 * a + 2 * t * (1 - t) * c + t * t * b)

    def _curveToOne(s, c, d, p):
        a, c, d, b = s.out[-1][-1], complex(*c) * s.k, complex(*d) * s.k, complex(*p) * s.k
        s.curve(abs(c - a) + abs(d - c) + abs(b - d), lambda t: (1 - t) ** 3 * a + 3 * t * (1 - t) ** 2 * c + 3 * t * t * (1 - t) * d + t ** 3 * b)

    def _closePath(s):
        c = s.out[-1]
        a, b = c[-1], c[0]
        if abs(b - a) > 1e-6:
            s.curve(abs(b - a), lambda t: a + (b - a) * t)
        if len(c) > 1 and abs(c[-1] - c[0]) < 1e-6:
            c.pop()


class Font:
    def __init__(s, file):
        s.file, s.f = file, TTFont(file)
        s.k = 1000 / s.f["head"].unitsPerEm
        s.cmap, s.set, s.kern = s.f.getBestCmap(), s.f.getGlyphSet(), kerning(s.f)
        s.adv = {n: a * s.k for n, (a, _) in s.f["hmtx"].metrics.items()}

    def char(s, c):
        return s.cmap.get(ord(c))

    def contours(s, name, step=STEP):
        pen = Sampler(s.set, s.k, step)
        s.set[name].draw(pen)
        return pen.out

    def parts(s, name):
        """One point cloud per component of a composite glyph."""
        out = []
        for c in getattr(s.f["glyf"][name], "components", []):
            pen = Sampler(s.set, s.k, STEP)
            s.set[c.glyphName].draw(TransformPen(pen, (1, 0, 0, 1, c.x, c.y)))
            out.append(sum(pen.out, []))
        return out

    def true_area(s, name):
        """Ink that is really there: area after removing overlaps."""
        p = pathops.Path()
        s.set[name].draw(p.getPen(glyphSet=s.set))
        return abs(pathops.simplify(p, fix_winding=True, keep_starting_points=False).area) * s.k ** 2


def kerning(font):
    """All pair values of the first `kern` lookups (class and glyph pairs)."""
    if "GPOS" not in font:
        return lambda a, b: 0
    t, k = font["GPOS"].table, 1000 / font["head"].unitsPerEm
    ids = sorted({i for r in t.FeatureList.FeatureRecord if r.FeatureTag == "kern" for i in r.Feature.LookupListIndex})
    lookups = []
    for i in ids:
        subs = []
        for st in t.LookupList.Lookup[i].SubTable:
            st = getattr(st, "ExtSubTable", st)
            if st.LookupType != 2:
                continue
            cover = {g: n for n, g in enumerate(st.Coverage.glyphs)}
            if st.Format == 1:
                rows = {g: {r.SecondGlyph: getattr(r.Value1, "XAdvance", 0) for r in st.PairSet[n].PairValueRecord} for g, n in cover.items()}
                subs.append(lambda a, b, rows=rows: rows.get(a, {}).get(b))
            else:
                c1, c2 = st.ClassDef1.classDefs, st.ClassDef2.classDefs
                table = [[getattr(r.Value1, "XAdvance", 0) or 0 for r in c.Class2Record] for c in st.Class1Record]
                subs.append(lambda a, b, cover=cover, c1=c1, c2=c2, table=table: table[c1.get(a, 0)][c2.get(b, 0)] if a in cover else None)
        lookups.append(subs)

    def value(a, b):
        out = 0
        for subs in lookups:
            out += next((v for v in (f(a, b) for f in subs) if v is not None), 0)        # first subtable that covers the pair wins
        return out * k
    return value


def area(c):
    return sum(a.real * b.imag - b.real * a.imag for a, b in zip(c, c[1:] + c[:1])) / 2


def distance(a, b, stop=1e9):
    """Smallest distance between two point clouds, with a coarse grid."""
    cell, grid = 60, {}
    for z in b:
        grid.setdefault((int(z.real // cell), int(z.imag // cell)), []).append(z)
    best = stop
    for z in a:
        i, j = int(z.real // cell), int(z.imag // cell)
        for u in (i - 1, i, i + 1):
            for v in (j - 1, j, j + 1):
                for w in grid.get((u, v), ()):
                    d = abs(z - w)
                    if d < best:
                        best = d
    return best


def strokes(contours, y):
    """(thickness, angle) of the black runs on the row y, measured across the stroke, straight strokes only."""
    cuts = []
    for c in contours:
        for a, b in zip(c, c[1:] + c[:1]):
            if (a.imag <= y) != (b.imag <= y):
                t = (y - a.imag) / (b.imag - a.imag)
                cuts.append(((a + (b - a) * t).real, (b - a) / abs(b - a)))
    cuts.sort(key=lambda c: c[0])
    out = []
    for (x0, d0), (x1, d1) in zip(cuts[::2], cuts[1::2]):
        if abs((d0 * d1.conjugate()).imag) < .035:               # both edges parallel within 2 degrees
            out.append(((x1 - x0) * abs(d0.imag), math.degrees(math.atan2(abs(d0.imag), abs(d0.real)))))
    return out


def check(font, a, strings):
    f, F = font.f, []

    def fail(what, items):
        items = list(items)
        F.append(what)
        print("  FAIL  %s: %s" % (what, ", ".join(map(str, items[:14])) + (" ... %d in all" % len(items) if len(items) > 14 else "")))

    def ok(what):
        print("  ok    " + what)

    def report(bad, what, good):
        fail(what, bad) if bad else ok(good)
    # ---- 1 coverage
    want = {c for c in unicodedata.normalize("NFC", BASIC + (VIET + VIET.upper() if a.vietnamese else "") + strings) if c.isprintable() or c == "\u00a0"}
    want = {c for c in want if ord(c) < 0x2190 or c in BASIC}    # arrows, emoji: another font's job
    report(sorted("%s U+%04X" % (c, ord(c)) for c in want if ord(c) not in font.cmap), "missing characters", "%d characters wanted, all there" % len(want))
    # ---- 2 outlines
    names = [n for n in f.getGlyphOrder() if n != ".notdef"]
    wrong, cross, crumbs, clip_, dup = [], [], [], [], []
    top, low = f["OS/2"].usWinAscent * font.k, -f["OS/2"].usWinDescent * font.k
    for n in names:
        g = f["glyf"][n]
        if g.numberOfContours > 0:
            areas = [area(c) for c in font.contours(n, 4)]
            if areas and max(areas, key=abs) > 0:                # y up: a clockwise contour has a negative area
                wrong.append(n)
            if abs(abs(sum(areas)) - font.true_area(n)) > 60:
                cross.append(n)
            if min(map(abs, areas)) < 400:                       # smaller than a 20 x 20 dot
                crumbs.append(n)
            xy = list(g.coordinates)
            ends = [-1] + list(g.endPtsOfContours)
            if any(xy[i] == xy[i + 1 if i < e else s + 1] for s, e in zip(ends, ends[1:]) for i in range(s + 1, e + 1) if e - s > 1):
                dup.append(n)
        if g.numberOfContours and (g.yMax * font.k > top + .5 or g.yMin * font.k < low - .5):
            clip_.append("%s %d..%d" % (n, g.yMin * font.k, g.yMax * font.k))
    report(wrong, "outer contour runs counter-clockwise", "contours run the right way")
    report(cross, "overlapping or self-crossing contours", "no overlaps")
    report(crumbs, "crumbs: contours smaller than a dot", "no crumbs")
    report(dup, "double points (often a corner without room for its curve)", "no double points")
    report(clip_, "taller than the line box, will be clipped", "everything inside the line box %d / %d" % (top, low))
    # ---- 3 figures and metrics
    figs = [font.char(c) for c in "0123456789"]
    if None not in figs:
        report(["%s=%d" % (c, font.adv[n]) for c, n in zip("0123456789", figs)] if len({font.adv[n] for n in figs}) > 1 else [], "figures differ in width, timers will jitter", "tabular figures, %d wide" % font.adv[figs[0]])
        report(["%s%s" % (a_, b_) for a_ in "0123456789" for b_ in "0123456789" if font.kern(font.char(a_), font.char(b_))], "tabular figures are kerned", "no kerning between tabular figures")
    h, o = f["hhea"], f["OS/2"]
    box = {(h.ascent, -h.descent), (o.sTypoAscender, -o.sTypoDescender), (o.usWinAscent, o.usWinDescent)}
    report([box] if len(box) > 1 or h.lineGap or o.sTypoLineGap else [], "line height differs between systems (hhea, typo, win)", "one line box in all three tables")
    if o.fsType:
        fail("embedding is restricted", ["fsType %d" % o.fsType])
    kb = os.path.getsize(font.file) / 1024
    if a.max_kb and font.file.endswith("woff2"):
        report(["%.1f KB" % kb] if kb > a.max_kb else [], "file too large", "%.1f KB" % kb)
    # ---- 4 marks
    letters = [c for c in VIET + VIET.upper() if ord(c) in font.cmap and unicodedata.normalize("NFD", c) != c]
    touch, seen = [], {}
    for c in letters:
        parts = font.parts(font.char(c))
        if len(parts) > 1:
            d = min(distance(parts[i], parts[j]) for i in range(len(parts)) for j in range(i))
            seen[c] = d
            if d < a.mark_gap:
                touch.append("%s %d" % (c, d))
    if seen:
        c = min(seen, key=seen.get)
        report(touch, "marks closer than %d" % a.mark_gap, "marks keep their distance, smallest %d at %s" % (seen[c], c))
    # ---- 5 neighbours, with kerning
    if a.pairs:
        cs = sorted({c for c in BASIC + (VIET + VIET.upper() if a.vietnamese else "") if ord(c) in font.cmap and c not in " \u00a0—–…=+/%"})
        ink = {}
        for c in cs:
            cloud = sum(font.contours(font.char(c), 20), [])
            ink[c] = (cloud, min(z.real for z in cloud), max(z.real for z in cloud))
        close, worst = [], (999, "")
        for x in cs:
            A, _, xr = ink[x]
            edge = [z for z in A if z.real > xr - 260]
            for y in cs:
                if x in "0123456789" and y in "0123456789":
                    continue
                B, yl, _ = ink[y]
                dx = font.adv[font.char(x)] + font.kern(font.char(x), font.char(y))
                if dx + yl - xr >= a.pair_gap:
                    continue
                d = distance([z - dx for z in edge], [z for z in B if z.real < yl + 260], 99)
                if d < worst[0]:
                    worst = (d, x + y)
                if d < a.pair_gap:
                    close.append("%s%s %d" % (x, y, d))
        report(close, "neighbours closer than %d" % a.pair_gap, "%d pairs, none closer than %d" % (len(cs) ** 2, min(a.pair_gap, worst[0])))
    # ---- 6 weight of the strokes: diagonals against the stem of the same case
    for ref, group, share in (("I", "AVWXYKMNZ", (.40, .5, .60)), ("l", "vwxyk", (.25, .33, .40))):
        rows = [r * o.sCapHeight * font.k for r in share]
        stem = next((t for t, an in strokes(font.contours(font.char(ref)), rows[0]) if an > 80), None) if font.char(ref) else None
        if not stem:
            continue
        out, line_ = [], []
        for c in group:
            if font.char(c):
                t = [w for y in rows for w, an in strokes(font.contours(font.char(c)), y) if an < 80]
                if t:
                    r = sum(t) / len(t) / stem
                    line_.append("%s %.2f" % (c, r))
                    if not .72 <= r <= 1.08:
                        out.append("%s %.2f" % (c, r))
        report(out, "diagonals out of tune with the stem", "diagonals / stem %d:  %s" % (stem, "  ".join(line_)))
    # ---- 7 colour: grey value of every letter against the norm
    for norm, hgt, name in zip(GREY, (o.sCapHeight, o.sxHeight), ("capitals", "lower case")):
        g = {c: sum(-area(k) for k in font.contours(font.char(c))) / (font.adv[font.char(c)] * hgt * font.k) for c in norm if font.char(c) and hgt}
        if g:
            mid = sorted(g.values())[len(g) // 2]
            off = {c: v / mid / norm[c] - 1 for c, v in g.items()}
            report(["%s %+.0f%%" % (c, 100 * v) for c, v in sorted(off.items(), key=lambda i: -abs(i[1])) if abs(v) > a.grey / 100],
                   "%s darker or lighter than their neighbours" % name, "%s even, grey value %.0f%%, furthest off: %s" % (name, 100 * mid, ", ".join(
                       "%s %+.0f%%" % (c, 100 * v) for c, v in sorted(off.items(), key=lambda i: -abs(i[1]))[:3])))
    return len(F)


def text_of(file):
    """What a reader sees: string values of .json, .html without tags, everything else as it is."""
    t = open(file, encoding="utf-8").read()
    if file.endswith(".json"):
        def walk(v):
            return v if isinstance(v, str) else "".join(map(walk, v.values() if isinstance(v, dict) else v)) if isinstance(v, (dict, list)) else str(v)
        return walk(json.loads(t))
    if file.endswith((".html", ".htm")):
        return re.sub(r"(?s)<(script|style)\b.*?</\1>|<!--.*?-->|<[^>]*>", " ", t)
    return re.sub(r"\\u([0-9a-fA-F]{4})", lambda m: chr(int(m[1], 16)), t)


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description="Automatic checks for a font family.")
    ap.add_argument("fonts", nargs="+")
    ap.add_argument("--text", action="append", default=[], help="file whose text must be covered: .json (values), .html (without tags) or plain text; repeatable")
    ap.add_argument("--no-vietnamese", dest="vietnamese", action="store_false")
    ap.add_argument("--no-pairs", dest="pairs", action="store_false", help="skip the slow pair test")
    ap.add_argument("--mark-gap", type=float, default=20)
    ap.add_argument("--pair-gap", type=float, default=14)
    ap.add_argument("--grey", type=float, default=13, help="tolerance of the grey value test in %%; 18 for widths below .9 or above 1.15")
    ap.add_argument("--max-kb", type=float, default=0)
    a = ap.parse_args()
    strings = "".join(map(text_of, a.text))
    bad = 0
    for file in a.fonts:
        print(os.path.basename(file))
        bad += check(Font(file), a, strings)
    print("%d fault%s" % (bad, "" if bad == 1 else "s"))
    sys.exit(bool(bad))
