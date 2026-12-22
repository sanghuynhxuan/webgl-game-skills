#!/usr/bin/env python3
"""
build_font.py - a complete display typeface from a dozen numbers, in one file.

    pip install fonttools brotli skia-pathops
    python3 build_font.py                                       # three weights -> out/*.ttf, *.woff2, fonts.css
    python3 build_font.py --weights 700 --squareness .60 --cut 0 --width .9 --family "Soft Demo"

Draws A-Z a-z 0-9, punctuation and all 134 Vietnamese letters, spaces and kerns them, writes the fonts.
Units while drawing: 1000 per em, y up, points are complex numbers. A drawing stands on y = 0 with its
left edge near x = 0; side bearings are added later by measurement, never typed in.

Sections: 1 parameters  2 geometry  3 capitals  4 lower case  5 figures  6 punctuation  7 Vietnamese
          8 spacing and kerning  9 font files
"""
import argparse
import cmath
import math
import os
import unicodedata

import pathops
from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
from fontTools.fontBuilder import FontBuilder
from fontTools.misc.timeTools import timestampFromString
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.ttGlyphPen import TTGlyphPen

# ============================================================================ 1. parameters

CAP, ASC, DSC, OVER = 700, 745, -190, 10        # cap height, ascender, descender, overshoot of round shapes
LINE = (1060, -300)                             # line box: must hold a capital with two marks and a dot below


class Pen:
    """All numbers a drawing may ask for, for one weight."""

    def __init__(s, weight, squareness, cut, width, xheight, trap):
        s.weight, s.k, s.cut, s.width, s.trap = weight, squareness, cut, width, trap
        s.t = (weight - 400) / 500              # 0 = Regular, 1 = Black
        s.V = 82 + 102 * s.t                    # vertical stem of the capitals
        s.H = s.V * s(.87, .80)                 # horizontals look heavier than they are: draw them thinner
        s.v, s.h = s.V * .94, s.H * s(.92, .87)  # lower case: smaller counters, lighter strokes
        s.xh = CAP * xheight

    def __call__(s, regular, black):
        """Interpolate between the two masters."""
        return regular + (black - regular) * s.t

    def w(s, n, grow=.75):
        """Glyph width: `n` in Regular; heavier weights add `grow` x the extra stem width."""
        return n * s.width + grow * (s.V - 82)


# ============================================================================ 2. geometry

def cis(deg):
    return cmath.exp(1j * math.radians(deg))


def cross(a, b):
    return a.real * b.imag - a.imag * b.real


def path(*contours):
    """pathops.Path from contours; a contour is a list of segments (p, q) or (p, c, c, q)."""
    out = pathops.Path()
    pen = out.getPen()
    for c in contours:
        pen.moveTo((c[0][0].real, c[0][0].imag))
        for s in c:
            pts = [(z.real, z.imag) for z in s[1:]]
            pen.lineTo(pts[0]) if len(s) == 2 else pen.curveTo(*pts)
        pen.closePath()
    return out


def poly(*pts):
    p = [complex(*q) if isinstance(q, tuple) else q for q in pts]
    return path([(a, b) for a, b in zip(p, p[1:] + p[:1])])


def rect(x0, y0, x1, y1):
    return poly((x0, y0), (x1, y0), (x1, y1), (x0, y1))


def add(first, *more):
    """Union, one part after the other: the winding of the parts does not matter then."""
    out = pathops.simplify(first, keep_starting_points=False)
    for s in more:
        out = pathops.op(out, s, pathops.PathOp.UNION, keep_starting_points=False)
    return out


def minus(a, b):
    return pathops.op(a, b, pathops.PathOp.DIFFERENCE, keep_starting_points=False)


def clip(a, b):
    return pathops.op(a, b, pathops.PathOp.INTERSECTION, keep_starting_points=False)


def move(s, dx, dy=0):
    return s.transform(1, 0, 0, 1, dx, dy)


def flipx(s, width):
    return s.transform(-1, 0, 0, 1, width, 0)


def flipy(s, height):
    return s.transform(1, 0, 0, -1, 0, height)


def turn(s, width, height):
    return s.transform(-1, 0, 0, -1, width, height)


class N:
    """Station of a stroke: travel direction in degrees, thickness, and a point lying on its left edge
    ('l'), its right edge ('r') or its centre line ('c').  Put stations on the extremes of a shape.
    `slide` pulls the right edge's point back along the stroke: room for the inside of a shallow bend."""

    def __init__(s, x, y, deg, t, on="c", k=None, slide=0):
        s.dl = s.dr = cis(deg)
        n = 1j * s.dl * t / 2                   # half a stroke to the left
        c = complex(x, y) + {"l": -n, "r": n, "c": 0}[on]
        s.l, s.r, s.k = c + n, c - n - s.dr * slide, k


def join(x, left, right, back=56):
    """Two stations where a curve grows out of a stem edge at x.  Each edge has its own (height, direction), so
    the stroke gets thinner there and the corner does not fill up.  The straight part between the two stations
    is buried in the stem; a negative `back` is for the end of a stroke."""
    out = []
    for b in (back, 0):
        s = N(0, 0, 0, 0)
        (yl, al), (yr, ar) = left, right
        s.dl, s.dr = cis(al), cis(ar)
        s.l, s.r = complex(x, yl) - s.dl * b, complex(x, yr) - s.dr * b
        out.append(s)
    return out if back > 0 else out[::-1]


def corner(p, d, q, e, k):
    """One cubic from p (direction d) to q (direction e). Handles reach the fraction k of the way to the
    point where the tangents meet: .55 = circle, about .75 = superellipse, 1 = square."""
    k0, k1 = k if isinstance(k, tuple) else (k, k)
    det = cross(d, e)
    if abs(det) < 1e-3:                         # parallel: straight, or a gentle S
        if abs(cross(d, q - p)) < .3:
            return (p, q)
        a = b = (q - p).real * d.real + (q - p).imag * d.imag
    else:
        a, b = cross(q - p, e) / det, cross(d, q - p) / det
        if min(a, b) <= 0:                      # tangents do not meet ahead
            a = b = abs(q - p) * .6
    return (p, p + d * a * k0, q - e * b * k1, q)


def at(s, t):
    if len(s) == 2:
        return s[0] + (s[1] - s[0]) * t
    u = 1 - t
    return u ** 3 * s[0] + 3 * u * u * t * s[1] + 3 * u * t * t * s[2] + t ** 3 * s[3]


def edges(nodes, k, even):
    """Left and right edge of the stroke through `nodes`.  The outer edge gets the squareness k; the inner one
    the squareness that leaves the wanted thickness in the corner.  An offset curve cannot do that."""
    left, right = [], []
    for a, b in zip(nodes, nodes[1:]):
        kk = a.k or k
        bend = math.degrees(cmath.phase((b.dl + b.dr) / (a.dl + a.dr)))
        l, r = (a.l, a.dl, b.l, b.dl), (a.r, a.dr, b.r, b.dr)
        if abs(bend) < 12:                      # nearly straight: both edges alike
            left.append(corner(*l, kk))
            right.append(corner(*r, kk))
            continue
        out, inn = (r, l) if bend > 0 else (l, r)
        o = corner(*out, kk)
        mid, want = at(o, .5), even * (abs(a.l - a.r) + abs(b.l - b.r)) / 2
        lo, hi = .30, min(.92, .70 + .22 * (bend / 90) ** 2)     # shallow bends pinch when they get too square
        for _ in range(18):
            m = (lo + hi) / 2
            c = corner(*inn, m)
            thick = min(abs(at(c, i / 24) - mid) for i in range(1, 24))
            lo, hi = (m, hi) if thick > want else (lo, m)
        i = corner(*inn, lo)
        left.append(i if bend > 0 else o)
        right.append(o if bend > 0 else i)
    return left, right


def back(segs):
    return [s[::-1] for s in reversed(segs)]


def tube(p, *nodes, k=None):
    """Closed outline of a stroke with flat ends."""
    l, r = edges(nodes, k or p.k, p(1, .96))
    return add(path(l + [(l[-1][-1], r[-1][-1])] + back(r) + [(r[0][0], l[0][0])]))


def ring(p, x0, x1, y0, y1, V, H, bottom=None, k=None):
    """Closed superelliptic bowl; V and H are the thicknesses at the sides and at top/bottom."""
    xm, ym = (x0 + x1) / 2, (y0 + y1) / 2
    n = [N(xm, y1, 180, H, "r"), N(x0, ym, 270, V, "r"), N(xm, y0, 0, bottom or H, "r"), N(x1, ym, 90, V, "r")]
    l, r = edges(n + n[:1], k or p.k, p(1, .96))
    return path(r, back(l))


def slab(x0, y0, x1, y1, w0, w1=None):
    """Diagonal with level ends: centres (x0, y0) and (x1, y1), HORIZONTAL widths w0, w1."""
    a, b = w0 / 2, (w1 or w0) / 2
    return poly((x0 - a, y0), (x0 + a, y0), (x1 + b, y1), (x1 - b, y1))


def level(t, run):
    """Horizontal width of a diagonal of thickness t that moves `run` sideways per unit of height."""
    return t * math.hypot(1, run)


def trim(p, s, x, y, side, up, t):
    """Cut the end of an arm along a line through (x, y): side = 1 right end, -1 left end; up = 1 arm at the top,
    -1 at the bottom.  The outer edge stays longer than the inner one.  The cut reaches just through the arm, whose
    thickness is t: a longer one would bite into the stem of narrow letters."""
    u = up * cis(90 - side * up * p.cut)                         # points out of the letter
    a, b = complex(x, y) + u * 60, complex(x, y) - u * (t * 1.06 + 10) / math.cos(math.radians(p.cut))
    return minus(s, poly(a, b, b + side * 600 - up * 240j, a + side * 600))      # deeper far out: no crumbs left


# ============================================================================ 3. capitals

GLYPHS = {}                                     # character -> (kind, function)


def glyph(chars, kind="cap"):
    def deco(fn):
        for c in chars.split():
            GLYPHS[c] = (kind, fn)
        return fn
    return deco


ARM, DROP = 80, 22                              # open arms run ARM too far and DROP a little, then get sliced


def roof(W, h, t, apex, deep):
    """Two equal diagonals under a flat apex: A without its bar, upside down a V.  The inner edges are parallel
    to the outer ones; `deep` > 1 pushes the crotch into the join, where two strokes would make a dark spot."""
    run = (W - apex) / 2 / h
    wh = level(t, run)
    return poly((0, 0), ((W - apex) / 2, h), ((W + apex) / 2, h), (W, 0), (W - wh, 0),
                (W / 2, (W / 2 - wh) / run * deep), (wh, 0))


def deep(p):
    return 1 + p(.03, .06) * p.trap


def lobe(p, x0, x1, y0, y1, V, H, bottom=None, rx=None):
    """D-shaped stroke: from a stem at x0 to the extreme x1 and back."""
    xc = x1 - (rx or min((y1 - y0) * .56 + V * .25, x1 - x0))
    return tube(p, N(x0, y1, 0, H, "l"), N(xc, y1, 0, H, "l"), N(x1, (y0 + y1) / 2, 270, V, "l"),
                N(xc, y0, 180, bottom or H, "l"), N(x0, y0, 180, bottom or H, "l"))


def cee(p, W, top, V, H, dx=6):
    s = tube(p, N(W + ARM, top + OVER - DROP, 172, H, "r"), N(W * .55, top + OVER, 180, H, "r"),
             N(0, top / 2, 270, V * 1.02, "r"), N(W * .55, -OVER, 0, H, "r"), N(W + ARM, DROP - OVER, 8, H, "r"))
    return trim(p, trim(p, s, W - dx, top, 1, 1, H), W, 0, 1, -1, H)


def ess(p, W, bot, top, V, H, spine, slope=13):
    """S: the upper bowl is a little narrower and lower than the bowl that carries it; the spine is the
    heaviest part and leans."""
    h, soft = top - bot, (p.k, .66)
    s = tube(p, N(W + ARM, top - DROP, 172, H, "r"), N(W * .52, top, 180, H, "r"),
             N(W * .03, bot + h * .738, 270, V * .97, "r", soft), N(W * .5, bot + h * .512, -slope, spine, "c", soft[::-1]),
             N(W, bot + h * .268, 270, V, "l"), N(W * .48, bot, 180, H, "l"), N(-ARM, bot + DROP, 172, H, "l"))
    return trim(p, trim(p, s, W * .945, top, 1, 1, H), W * .012, bot, -1, -1, H)


@glyph("A")
def _(p):
    W, t, apex, b = p.w(620, .82), p.V * p(.97, .92), p.V * p(1.12, 1.10), p.H * p(.95, .86)
    run, y = (W - apex) / 2 / CAP, p(170, 142)  # bar low: the upper counter is the smaller one
    x = run * y + level(t, run) / 2
    return add(roof(W, CAP, t, apex, deep(p)), poly((x, y), (W - x, y), (W - x - run * b, y + b), (x + run * b, y + b)))


@glyph("B")
def _(p):
    W, ym, hm = p.w(545, .74), CAP * .528, p.H * .92
    return add(rect(0, 0, p.V, CAP), lobe(p, p.V / 2, W * .945, ym - hm / 2, CAP, p.V * .97, p.H, hm),
               lobe(p, p.V / 2, W, 0, ym + hm / 2, p.V, hm, p.H))


@glyph("C")
def _(p):
    return cee(p, p.w(588, .62), CAP, p.V, p.H)


@glyph("D")
def _(p):
    W = p.w(596, .74)
    return add(rect(0, 0, p.V, CAP), lobe(p, p.V / 2, W, 0, CAP, p.V * 1.02, p.H, rx=W * .54))


@glyph("E")
def _(p):
    W, H, ym = p.w(462, .68), p.H, CAP * .518
    return add(rect(0, 0, p.V, CAP), rect(0, CAP - H, W * .97, CAP), rect(0, ym - H * .46, W * .89, ym + H * .46), rect(0, 0, W, H))


@glyph("F")
def _(p):
    W, H, ym = p.w(446, .68), p.H, CAP * .478
    return add(rect(0, 0, p.V, CAP), rect(0, CAP - H, W, CAP), rect(0, ym - H * .47, W * .90, ym + H * .47))


@glyph("G")
def _(p):
    W, V, H, y = p.w(622, .74), p.V, p.H, CAP * .53
    s = tube(p, N(W + ARM, CAP + OVER - DROP, 172, H, "r"), N(W * .55, CAP + OVER, 180, H, "r"), N(0, CAP / 2, 270, V * 1.02, "r"),
             N(W * .53, -OVER, 0, H, "r"), N(W, CAP * .33, 90, V, "r"), N(W, y, 90, V, "r"))
    return add(trim(p, s, W * .95, CAP, 1, 1, H), rect(W * .53, y - H * .95, W - V / 2, y))


@glyph("H")
def _(p):
    W, ym = p.w(572, .80), CAP * .513           # bars sit above the geometric middle
    return add(rect(0, 0, p.V, CAP), rect(W - p.V, 0, W, CAP), rect(0, ym - p.H * .48, W, ym + p.H * .48))


@glyph("I")
def _(p):
    return rect(0, 0, p.V, CAP)


@glyph("J")
def _(p):
    W = p.w(410, .74)
    s = tube(p, N(W, CAP, 270, p.V, "l"), N(W, CAP * .35, 270, p.V, "l"), N(W * .46, -OVER, 180, p.H, "l"), N(-ARM, DROP - OVER, 172, p.H, "l"))
    return trim(p, s, 0, 0, -1, -1, p.H)


def kay(p, W, top, stem_top, V, t):
    """The arm runs through the stem and is clipped there; the leg starts on the centre line of the arm."""
    ra, rl = max(1.02, (W - V * 1.6) / top / .70), .70           # sideways run per unit of height: arm, leg
    wa, wl = level(t, ra), level(t, rl)
    xa = W - wa / 2 - 12
    yb = top - (xa + wa / 2 - V / 2) / ra
    yl = (W - wl / 2 - (xa - ra * top)) / (ra + rl)              # where the centre lines of leg and arm meet
    arm = clip(slab(xa - ra * (top - yb), yb, xa, top, wa * .92, wa), rect(V / 2, 0, W * 2, top))
    return add(rect(0, 0, V, stem_top), arm, slab(W - wl / 2, 0, W - wl / 2 - rl * yl, yl, wl, wl * .92))


@glyph("K")
def _(p):
    return kay(p, p.w(585, .92), CAP, CAP, p.V, p.V * p(.96, .91))


@glyph("L")
def _(p):
    return add(rect(0, 0, p.V, CAP), rect(0, 0, p.w(430, .68), p.H))


@glyph("M")
def _(p):
    W, V, a, yv = p.w(700, 1.36), p.V * p(.97, .93), p.V * .98, p(110, 70)       # a, yv: flat vertex and its height
    run = (W - a) / 2 / (CAP - yv)
    wd = level(p.V * p(.95, .87), run)
    vee = poly((0, CAP), (wd, CAP), (W / 2, CAP - (W / 2 - wd) / run * deep(p)), (W - wd, CAP), (W, CAP), (W / 2 + a / 2, yv), (W / 2 - a / 2, yv))
    return add(rect(0, 0, V, CAP), rect(W - V, 0, W, CAP), vee)


@glyph("N")
def _(p):
    W, V = p.w(590, .98), p.V * p(.96, .92)
    wd = p.V * p(1.14, 1.08)
    return add(rect(0, 0, V, CAP), rect(W - V, 0, W, CAP), poly((0, CAP), (wd, CAP), (W, 0), (W - wd, 0)))


@glyph("O")
def _(p):
    return ring(p, 0, p.w(648, .74), -OVER, CAP + OVER, p.V * 1.02, p.H)


@glyph("P")
def _(p):
    return add(rect(0, 0, p.V, CAP), lobe(p, p.V / 2, p.w(528, .74), CAP * p(.365, .335), CAP, p.V, p.H, p.H * .97))


@glyph("Q")
def _(p):
    W, run, y0, y1 = p.w(648, .74), 1.0, p.H * .7, -76           # the tail starts inside the stroke: the counter stays clean
    wh = level(p.V * p(.95, .84), run)
    x = W - wh / 2 + p(2, 14)
    return add(ring(p, 0, W, -OVER, CAP + OVER, p.V * 1.02, p.H), slab(x, y1, x - run * (y0 - y1), y0, wh))


@glyph("R")
def _(p):
    W, y1, run = p.w(536, .76), CAP * p(.40, .375), .56
    wh = level(p.V * .97, run)
    return add(rect(0, 0, p.V, CAP), lobe(p, p.V / 2, W, y1, CAP, p.V, p.H, p.H * .96),
               slab(W + 14 - wh / 2, 0, W + 14 - wh / 2 - run * (y1 + p.H * .5), y1 + p.H * .5, wh))


@glyph("S")
def _(p):
    return ess(p, p.w(548, .70), -OVER, CAP + OVER, p.V, p.H * p(1, .96), p.V * p(.93, .89))


@glyph("T")
def _(p):
    W = p.w(548, .62)
    return add(rect(0, CAP - p.H, W, CAP), rect((W - p.V) / 2, 0, (W + p.V) / 2, CAP))


@glyph("U")
def _(p):
    W, y = p.w(576, .76), CAP * .38
    return tube(p, N(0, CAP, 270, p.V, "r"), N(0, y, 270, p.V, "r"), N(W / 2, -OVER, 0, p.H, "r"), N(W, y, 90, p.V, "r"), N(W, CAP, 90, p.V, "r"))


def vee(p, W, h, t, apex):
    return flipy(roof(W, h, t, apex, deep(p)), h)


def double(p, W, h, t, apex):
    """W as two V whose neighbouring arms coincide at the top: the middle apex is one stroke wide, never two."""
    one = W / 2
    for _ in range(20):
        one = (W + level(t, (one - apex) / 2 / h)) / 2
    v = vee(p, one, h, t, apex)
    return add(v, move(v, W - one))


@glyph("V")
def _(p):
    return vee(p, p.w(612, .82), CAP, p.V * p(.97, .92), p.V * p(1.10, 1.06))


@glyph("W")
def _(p):
    return double(p, p.w(915, 1.62), CAP, p.V * p(.94, .87), p.V * p(1.04, .96))


def ex(W, h, t, inset):
    """X: crossing above the middle, upper half narrower, strokes thinner where they cross."""
    c, y = W / 2, h * .515
    wh = level(t, (W / 2 - level(t, .7) / 2) / y)
    n = wh * .92
    return add(*[slab(x, yy, c, y, wh, n) for x, yy in ((wh / 2, 0), (W - wh / 2, 0), (wh / 2 + inset, h), (W - wh / 2 - inset, h))])


@glyph("X")
def _(p):
    return ex(p.w(606, .94), CAP, p.V * p(.96, .91), 14)


@glyph("Y")
def _(p):
    W, V, y = p.w(604, .94), p.V, CAP * p(.40, .375)
    run = (W - V) / 2 / (CAP - y)
    wh = level(V * p(.95, .91), run)
    return poly((0, CAP), (wh, CAP), (W / 2, CAP - (W / 2 - wh) / run * deep(p)), (W - wh, CAP), (W, CAP),
                ((W + V) / 2, y), ((W + V) / 2, 0), ((W - V) / 2, 0), ((W - V) / 2, y))


def zed(W, h, H, t, inset=12):
    """Z: the diagonal enters both bars through short upright corners."""
    x1, y0 = W - inset, H * .86
    wd = level(t, (x1 - t) / (h - 2 * y0))
    r = (x1 - wd) / (h - 2 * y0)
    return poly((inset, h), (x1, h), (x1, h - y0), (wd + r * (H - y0), H), (W, H), (W, 0), (0, 0), (0, y0), (r * (h - H - y0), h - H), (inset, h - H))


@glyph("Z")
def _(p):
    return zed(p.w(520, .74), CAP, p.H, p.V * p(1.0, .92))


# ============================================================================ 4. lower case
# Everything with a stem and a curve uses two functions: arch() (n h m u r) and bowl() (a b d p q g).

def notch(p, top, run):
    """(height, angle) of the outer and inner edge where an arch leaves its stem: deeper and thinner in heavy weights.
    `run` = distance from the stem to the crown; a notch deeper than .62 of it turns the crown into a corner."""
    a, b = min(p(54, 84) * (.5 + .5 * p.trap), run * .62), p(112, 170)
    return (top - a, p(36, 42)), (top - b, p(34, 46))


def crown(x0, x1, v):
    """x of the highest point of an arch: left of the middle, but the inner corner needs 34 units of room."""
    return min(x0 + (x1 - x0) * .47, x1 - v * 1.02 - 34)


def arch(p, x0, x1, y0, v, h):
    top, x = p.xh + OVER, crown(x0, x1, v)
    return tube(p, *join(x0, *notch(p, top, x - x0)), N(x, top, 0, h, "l"), N(x1, top - p.xh * .44, 270, v, "l"), N(x1, y0, 270, v, "l"))


def bowl(p, x0, x1, v, h, bot=-OVER):
    top, x = p.xh + OVER, crown(x0, x1, v)
    start = notch(p, top, x - x0)
    end = [(top + bot - y, 180 - a) for y, a in start]
    return tube(p, *join(x0, *start), N(x, top, 0, h, "l"), N(x1, (top + bot) / 2, 270, v * 1.02, "l"), N(x, bot, 180, h, "l"), *join(x0, *end, back=-56))


@glyph("n", "lc")
def small_n(p):
    return add(rect(0, 0, p.v, p.xh), arch(p, p.v, p.w(482, .72), 0, p.v, p.h))


@glyph("h", "lc")
def _(p):
    return add(rect(0, 0, p.v, ASC), arch(p, p.v, p.w(482, .72), 0, p.v, p.h))


@glyph("u", "lc")
def small_u(p):
    return turn(small_n(p), p.w(482, .72), p.xh)


@glyph("m", "lc")
def _(p):
    W, v, h = p.w(764, 1.26), p.v * p(.97, .92), p.h * .98
    x = (W + v) / 2
    return add(rect(0, 0, v, p.xh), arch(p, v, x, 0, v, h), arch(p, x, W, 0, v, h))


@glyph("r", "lc")
def _(p):
    W, top = p.w(318, .62), p.xh + OVER
    arm = tube(p, *join(p.v, *notch(p, top, (W - p.v) * .8)), N(p.v + (W - p.v) * .80, top, 0, p.h, "l"), N(W + ARM, top - 6, -6, p.h, "l"))
    return add(rect(0, 0, p.v, p.xh), trim(p, arm, W, p.xh, 1, 1, p.h))


def small_b(p, y0=0, y1=ASC):
    return add(rect(0, y0, p.v, y1), bowl(p, p.v, p.w(506, .72), p.v, p.h))


glyph("b", "lc")(small_b)
glyph("d", "lc")(lambda p: flipx(small_b(p), p.w(506, .72)))
glyph("p", "lc")(lambda p: small_b(p, DSC, p.xh))
glyph("q", "lc")(lambda p: flipx(small_b(p, DSC, p.xh), p.w(506, .72)))
glyph("a", "lc")(lambda p: flipx(small_b(p, 0, p.xh), p.w(506, .72)))


@glyph("g", "lc")
def _(p):
    W, h = p.w(506, .72), p.h * p(1, .95)
    tail = tube(p, N(0, p.xh, 270, p.v, "r"), N(0, -20, 270, p.v, "r"), N(W * .46, DSC - OVER, 0, h, "r"), N(W + ARM, DSC - OVER + DROP, 8, h, "r"))
    return flipx(add(trim(p, tail, W * .90, DSC, 1, -1, h), bowl(p, p.v, W, p.v, h, bot=p(-4, 14))), W)


@glyph("c", "lc")
def _(p):
    return cee(p, p.w(442, .60), p.xh, p.v, p.h, 4)


@glyph("e", "lc")
def _(p):
    W, v, h, y = p.w(498, .72), p.v, p.h * p(1, .97), p.xh * p(.455, .44)
    s = tube(p, N(W, y - h * .42, 90, v, "r"), N(W, p.xh * .56, 90, v, "r"), N(W / 2, p.xh + OVER, 180, h, "r"), N(0, p.xh / 2, 270, v * 1.02, "r"),
             N(W * .54, -OVER, 0, h, "r"), N(W + ARM, DROP - OVER, 8, h, "r"))
    return add(trim(p, s, W * .955, 0, 1, -1, h), rect(v / 2, y - h * .42, W - v / 2, y + h * p(.46, .40)))


@glyph("o", "lc")
def _(p):
    return ring(p, 0, p.w(516, .72), -OVER, p.xh + OVER, p.v * 1.02, p.h)


@glyph("s", "lc")
def _(p):
    return ess(p, p.w(430, .66), -OVER, p.xh + OVER, p.v * p(.98, .92), p.h * p(.98, .90), p.v * p(.92, .84))


@glyph("t", "lc")
def _(p):
    W, x = p.w(322, .62), p(74, 70)
    s = tube(p, N(x, p.xh + 150, 270, p.v, "r"), N(x, p.xh * .32, 270, p.v, "r"), N(x + (W - x) * .72, -OVER + 2, 0, p.h, "r"), N(W + ARM, DROP - OVER - 8, 6, p.h, "r"))
    return add(trim(p, s, W, 0, 1, -1, p.h), rect(0, p.xh - p.h, W * .97, p.xh))


@glyph("f", "lc")
def _(p):
    W, x = p.w(318, .62), p(74, 70)
    s = tube(p, N(x, 0, 90, p.v, "l"), N(x, ASC - p.xh * .32, 90, p.v, "l"), N(x + (W - x) * .74, ASC + 4, 0, p.h, "l"), N(W + ARM, ASC - 8, -6, p.h, "l"))
    return add(trim(p, s, W, ASC, 1, 1, p.h), rect(0, p.xh - p.h, W * .93, p.xh))


def tittle(p):
    d, y = p.v * p(1.14, 1.06), p.xh + p(84, 64)
    return rect((p.v - d) / 2, y, (p.v + d) / 2, y + p(94, 150))


glyph("ı", "lc")(lambda p: rect(0, 0, p.v, p.xh))
glyph("i", "lc")(lambda p: add(rect(0, 0, p.v, p.xh), tittle(p)))
glyph("l", "lc")(lambda p: rect(0, 0, p.v, ASC))


@glyph("j", "lc")
def _(p):
    s = tube(p, N(p.v, p.xh, 270, p.v, "l"), N(p.v, -24, 270, p.v, "l"), N(-p(60, 30), DSC - 4, 180, p.h, "l"), N(-p(290, 330), DSC + 12, 174, p.h, "l"))
    return add(trim(p, s, -p(112, 104), DSC, -1, -1, p.h), tittle(p))


glyph("k", "lc")(lambda p: kay(p, p.w(478, .88), p.xh, ASC, p.v, p.v * p(.96, .90)))
glyph("v", "lc")(lambda p: vee(p, p.w(484, .82), p.xh, p.v * p(.97, .90), p.v * p(1.08, 1.0)))
glyph("w", "lc")(lambda p: double(p, p.w(742, 1.52), p.xh, p.v * p(.93, .83), p.v * p(1.02, .92)))
glyph("x", "lc")(lambda p: ex(p.w(476, .90), p.xh, p.v * p(.96, .89), 10))
glyph("z", "lc")(lambda p: zed(p.w(424, .74), p.xh, p.h, p.v * p(1.0, .90), 9))


@glyph("y", "lc")
def _(p):
    W, t, apex, h = p.w(484, .82), p.v * p(.97, .90), p.v * p(1.08, 1.0), p.xh
    run = (W - apex) / 2 / h
    wh = level(t, run)
    x = W - wh / 2                                               # centre of the long stroke at the x-height
    y = (W - wh) / (2 * run)                                     # depth at which both centre lines meet
    return add(slab(wh / 2, h, W / 2, h - y, wh, wh * .94), slab(x - run * (h - DSC), DSC, x, h, wh))


# ============================================================================ 5. figures

@glyph("0", "fig")
def _(p):
    return ring(p, 0, p.w(500, .70), -OVER, CAP + OVER, p.V, p.H)


@glyph("1", "fig")
def _(p):
    W, V, f = p.w(290, .96), p.V, p.H * 1.16
    s = .72                                                      # slope of the flag
    x = W - V
    return add(rect(x, 0, W, CAP), poly((0, CAP - x * s), (x, CAP), (W - V / 2, CAP), (W - V / 2, CAP - f + V / 2 * s), (0, CAP - x * s - f)))


@glyph("2", "fig")
def _(p):
    W, V, H = p.w(488, .70), p.V, p.H
    a = math.atan2(CAP * p(.60, .565) - H, W - V * .7)           # slope of the neck
    wh = V * .94 / math.sin(a)
    y = -H                                                       # run through the base, then clip
    s = tube(p, N(-ARM, CAP + OVER - DROP, 8, H, "l"), N(W * .47, CAP + OVER, 0, H, "l"), N(W - 6, CAP * p(.735, .755), 270, V, "l", (.66, .55), slide=p(26, 4)),
             N(wh / 2 + (y - H) / math.tan(a), y, 180 + math.degrees(a), V * .94))
    s = trim(p, s, W * .03, CAP, -1, 1, H)
    return add(clip(s, rect(0, 0, W * 2, 900)), rect(0, 0, W, H))


@glyph("3", "fig")
def _(p):
    W, V, H, ym, hm = p.w(488, .70), p.V, p.H, CAP * .53, p.H * .92
    y1, y2, xm, r = ym - hm / 2, ym + hm / 2, W * .30, W * .955
    up = tube(p, N(-ARM, CAP + OVER - DROP, 8, H, "l"), N(W * .47, CAP + OVER, 0, H, "l"), N(r, (CAP + OVER + y1) / 2, 270, V * .97, "l"),
              N(r - p(170, 215), y1, 180, hm, "l"), N(xm, y1, 180, hm, "l"))
    lo = tube(p, N(xm, y2, 0, hm, "l"), N(W - p(190, 225), y2, 0, hm, "l"), N(W, (y2 - OVER) / 2, 270, V, "l"),
              N(W * .47, -OVER, 180, H, "l"), N(-ARM, DROP - OVER, 172, H, "l"))
    return add(trim(p, up, W * .04, CAP, -1, 1, H), trim(p, lo, 0, 0, -1, -1, H))


@glyph("4", "fig")
def _(p):
    W, V, y0, hb = p.w(530, .80), p.V * p(1, .95), p(140, 108), p.H * p(.96, .90)
    x1 = W - p(84, 68)
    x0 = x1 - V
    a, b = complex(0, y0 + hb + 6), complex(x0 - p(30, 26), CAP)
    d = (b - a) / abs(b - a)
    q = a - 1j * d * V * p(.96, .92)                             # inner edge of the diagonal
    lo = q + d * ((y0 + hb - q.imag) / d.imag)
    hi = q + d * ((x0 - q.real) / d.real)
    body = poly((0, y0), a, b, (x1, CAP), (x1, y0 + hb), (W, y0 + hb), (W, y0), (x1, y0), (x1, 0), (x0, 0), (x0, y0))
    return minus(body, poly(lo, hi, (x0, y0 + hb)))


@glyph("5", "fig")
def _(p):
    W, V, H, x, yb = p.w(488, .70), p.V, p.H, 38, CAP * p(.635, .655)
    vs, yo = V * .94, yb - 34
    yi = yo - H * .95                                            # the bowl leaves the stem between yo and yi
    lo = tube(p, *join(x + vs, (yo, 24), (yi, 30)), N(W * .52, yb, 0, H * p(.98, .92), "l"),
              N(W, (yb - OVER) / 2, 270, V, "l"), N(W * .47, -OVER, 180, H, "l"), N(-ARM, DROP - OVER, 172, H, "l"))
    lo = minus(lo, rect(x - 90, yi - 90, x + vs, yo + 90))       # its buried start would show below the stem
    return add(rect(x, CAP - H, W * .945, CAP), rect(x, yi, x + vs, CAP), trim(p, lo, 0, 0, -1, -1, H))


@glyph("6", "fig")
def six(p):
    W, V, H, yb = p.w(500, .70), p.V, p.H, CAP * p(.625, .645)
    (yo, ao), (yi, ai) = notch(p, yb, W * .56 - V)
    s = tube(p, N(W + ARM, CAP + OVER - DROP, 172, H, "r"), N(W * .56, CAP + OVER, 180, H, "r"), N(0, CAP * .54, 270, V, "r"), N(0, CAP * .36, 270, V, "r"),
             N(W / 2, -OVER, 0, H, "r"), N(W, (yb - OVER) / 2, 90, V, "r"), N(W * .56, yb, 180, H * .94, "r", (p.k, .62)),
             *join(V, (yi, 180 + ai), (yo, 180 + ao), back=-40))
    return trim(p, s, W * .945, CAP, 1, 1, H)


glyph("9", "fig")(lambda p: turn(six(p), p.w(500, .70), CAP))


@glyph("7", "fig")
def _(p):
    W, V, H = p.w(468, .70), p.V, p.H
    x, e = p(104, 84), H * .76
    wh = level(V * p(1, .95), (W - x - V) / CAP)
    r = (W - x - wh) / (CAP - e)
    return poly((0, CAP), (W, CAP), (W, CAP - e), (x + wh, 0), (x, 0), (x + r * (CAP - H), CAP - H), (0, CAP - H))


@glyph("8", "fig")
def _(p):
    W, V, H, ym, hm, i = p.w(506, .72), p.V, p.H, CAP * .532, p.H * p(.90, .82), p(18, 20)
    return add(ring(p, i, W - i, ym - hm / 2, CAP + OVER, V * .96, H * .97, hm), ring(p, 0, W, -OVER, ym + hm / 2, V, hm, H))


# ============================================================================ 6. punctuation

def dot(p):
    return p.V * p(1.12, 1.02)


def spot(p, x=0, y=0):
    d = dot(p)
    return rect(x, y, x + d, y + d * .96)


def drop(p):
    """Comma: a dot whose tail leans at the angle of a diagonal."""
    d = dot(p)
    return poly((0, 0), (0, d * .96), (d, d * .96), (d, d * .10), (d * .42, -d * .78), (d * -.06, -d * .78), (d * .34, 0))


def bar(p, w, y, t):
    return rect(0, y - t / 2, w, y + t / 2)


MATH = CAP / 2                                                   # operators are centred on the figures
glyph(".", "punct")(spot)
glyph(",", "punct")(drop)
glyph(":", "punct")(lambda p: add(spot(p), spot(p, 0, p.xh - dot(p) * .96)))
glyph(";", "punct")(lambda p: add(drop(p), spot(p, 0, p.xh - dot(p) * .96)))
glyph("·", "punct")(lambda p: spot(p, 0, MATH - dot(p) / 2))
glyph("…", "punct")(lambda p: add(*[spot(p, i * (dot(p) + p(108, 86))) for i in range(3)]))
glyph("’", "punct")(lambda p: move(drop(p), 0, CAP - dot(p) * .96))
glyph("‘", "punct")(lambda p: turn(move(drop(p), 0, CAP - dot(p) * .96), dot(p), 2 * CAP - dot(p) * 1.74))
glyph("”", "punct")(lambda p: add(*[move(drop(p), i * (dot(p) + p(40, 30)), CAP - dot(p) * .96) for i in (0, 1)]))
glyph("“", "punct")(lambda p: turn(GLYPHS["”"][1](p), 2 * dot(p) + p(40, 30), 2 * CAP - dot(p) * 1.74))
glyph("'", "punct")(lambda p: slab(p.V / 2, CAP * .64, p.V / 2, CAP, p.V * .76, p.V))
glyph('"', "punct")(lambda p: add(*[slab(p.V / 2 + i * (p.V + p(58, 44)), CAP * .64, p.V / 2 + i * (p.V + p(58, 44)), CAP, p.V * .76, p.V) for i in (0, 1)]))
glyph("-", "punct")(lambda p: bar(p, p(270, 320), CAP * .375, p.H * .94))
glyph("–", "punct")(lambda p: bar(p, 500, CAP * .375, p.H * .88))
glyph("—", "punct")(lambda p: bar(p, 840, CAP * .375, p.H * .88))
glyph("!", "punct")(lambda p: add(spot(p), slab(dot(p) / 2, dot(p) + p(66, 48), dot(p) / 2, CAP, p.V * .86, p.V * p(1.1, 1.04))))
glyph("/", "punct")(lambda p: slab(p.V / 2, -70, p.V / 2 + p(350, 400), 770, p.V))
glyph("+", "math")(lambda p: add(bar(p, p(470, 540), MATH, p.H * .95), move(bar(p, p.H, MATH, p(470, 540)), p(235, 270) - p.H / 2)))
glyph("−", "math")(lambda p: bar(p, p(470, 540), MATH, p.H * .95))
glyph("=", "math")(lambda p: add(bar(p, p(470, 540), MATH + p(82, 116), p.H * .92), bar(p, p(470, 540), MATH - p(82, 116), p.H * .92)))


@glyph("×", "math")
def _(p):
    r = p(180, 222)                                              # half size; two diagonals clipped by a square
    s = [slab(r - f * r * 1.2, MATH - r * 1.2, r + f * r * 1.2, MATH + r * 1.2, p.H * 1.36) for f in (1, -1)]
    return clip(add(*s), rect(0, MATH - r, 2 * r, MATH + r))


@glyph("(", "punct")
def paren(p):
    W, ym = p(150, 205), 320
    s = tube(p, N(W + 40, 1000, 236, p.V * .92, "r"), N(0, ym, 270, p.V * .94, "r"), N(W + 40, -360, 304, p.V * .92, "r"), k=.60)
    return clip(s, rect(-20, -130, 600, 770))


glyph(")", "punct")(lambda p: flipx(paren(p), paren(p).bounds[2]))


@glyph("?", "punct")
def _(p):
    W, V, H, d = p.w(430, .66), p.V, p.H, dot(p)
    x = W * .50
    s = tube(p, N(-ARM, CAP + OVER - DROP, 8, H, "l"), N(W * .47, CAP + OVER, 0, H, "l"), N(W, CAP * .74, 270, V, "l", (p.k, .60), slide=p(14, 8)),
             N(W * p(.66, .64), CAP * p(.485, .515), p(216, 222), V * p(.92, .86), "c", (.62, .70)), N(x, d + p(70, 44), 270, V * p(.92, .88)))
    return add(trim(p, s, W * .02, CAP, -1, 1, H), spot(p, x - d / 2))


@glyph("%", "punct")
def _(p):
    a, b, V, H = p(210, 300), p(330, 350), p.V * p(.86, .70), p.H * p(.86, .70)
    W = p(720, 960)
    return add(ring(p, 0, a + 40, CAP + OVER - b, CAP + OVER, V, H), ring(p, W - a - 40, W, -OVER, b - OVER, V, H),
               slab(W / 2 - 170, 0, W / 2 + 170, CAP, p.V * p(.90, .72)))


# ============================================================================ 7. Vietnamese

TONES = ("grave", "acute", "hook", "tilde", "dotbelow")
COMB = {"\u0300": "grave", "\u0301": "acute", "\u0309": "hook", "\u0303": "tilde", "\u0323": "dotbelow", "\u0302": "circumflex", "\u0306": "breve"}
VIET = "".join(unicodedata.normalize("NFC", c + t) for c in "aăâeêioôơuưy" for t in ["", "\u0300", "\u0301", "\u0309", "\u0303", "\u0323"])
VIET += "đ" + VIET.upper() + "Đ"


def mark(p, name, cap, small=False):
    """Marks are drawn round x = 0 and stand on y = 0.  Capitals get flatter ones, the tone of a stack a smaller one.
    The stroke of a curved mark stays below 60 % of its height, or breve and tilde turn into bars."""
    f, g = (.92 if small else 1), (.86 if cap else 1) * (.90 if small else 1)        # scale of width and of height
    t = p(58, 92) * f                                                                # stroke of the straight marks
    if name in ("acute", "grave"):
        h, lean = p(130, 146) * g, 74
        s = poly((-lean / 2 - t * .56, 0), (-lean / 2 + t * .56, 0), (lean / 2 + t * .80, h), (lean / 2 - t * .80, h))
        return s if name == "acute" else flipx(s, 0)
    if name == "circumflex":
        W, h, v = p(250, 340), p(106, 128) * g, p(62, 90) * g                        # v = vertical thickness
        return poly((-W / 2, 0), (-t * .56, h), (t * .56, h), (W / 2, 0), (W / 2 - t * 1.35, 0), (0, h - v), (t * 1.35 - W / 2, 0))
    if name == "breve":
        W, h = p(230, 312), p(100, 132) * g
        b = min(t * .88, h * .56)
        return tube(p, N(-W / 2, h, 270, t * .92, "r"), N(0, 0, 0, b, "r"), N(W / 2, h, 90, t * .92, "r"), k=.70)
    if name == "tilde":
        W, h = p(262, 352) * f, p(96, 134) * g
        b = min(t * .90, h * .56)
        return tube(p, N(-W / 2, 0, 90, t * .84, "l"), N(-W * .22, h, 0, b, "l", (.66, .60)), N(0, h / 2, p(-26, -30), b * 1.12, "c", (.60, .66)),
                    N(W * .22, 0, 0, b, "r"), N(W / 2, h, 90, t * .84, "r"), k=.66)
    if name == "hook":
        W, h = p(152, 222) * f, p(172, 212) * g
        b = min(t * .86, h * .34)
        return tube(p, N(-W / 2, h, 0, b, "l"), N(-W * .04, h, 0, b, "l", (.66, .62)), N(W / 2, h * .57, 270, t * .90, "l", (.52, .60)), N(-W * .04, 0, 270, t * .92))
    d = p(94, 158)
    return rect(-d / 2, 0, d / 2, d * .94)                       # dotbelow


def distance(a, b):
    """Smallest distance between two shapes, sampled."""
    q = outline(b, 10)
    return min(abs(u - v) for u in outline(a, 10) for v in q)


def horn(p, x, y, xr, top):
    """Leaves the letter level, turns up, ends in a short cut stroke."""
    t = p(56, 92)
    s = tube(p, N(x, y, 0, t * .94, "r"), N(xr - t - 16, y, 0, t * .94, "r"), N(xr, y + t + 26, 90, t, "r"), N(xr, top + 60, 90, t, "r"))
    return minus(s, poly((xr - 300, top - 300 * .36), (xr + 40, top + 40 * .36), (xr + 40, top + 400), (xr - 300, top + 400)))


@glyph("ơ", "lc")
def _(p):
    W = p.w(516, .72)
    return add(GLYPHS["o"][1](p), horn(p, W - p.v * p(1, .8), p.xh - p(98, 116), W + p(78, 118), p.xh + 108))


@glyph("ư", "lc")
def _(p):
    W = p.w(482, .72)
    return add(small_u(p), horn(p, W - p.v / 2, p.xh - p(92, 116), W + p(100, 150), p.xh + 108))


@glyph("Ơ")
def _(p):
    W = p.w(648, .74)
    return add(GLYPHS["O"][1](p), horn(p, W - p.V * p(1, .8), CAP - p(120, 142), W + p(72, 112), CAP + 84))


@glyph("Ư")
def _(p):
    W = p.w(576, .76)
    return add(GLYPHS["U"][1](p), horn(p, W - p.V / 2, CAP - p(96, 124), W + p(100, 150), CAP + 90))


@glyph("đ", "lc")
def _(p):
    W, t = p.w(506, .72), p.h * p(.92, .78)
    return add(GLYPHS["d"][1](p), rect(W - p.v - p(140, 150), 600 - t / 2, W + p(50, 42), 600 + t / 2))


@glyph("Đ")
def _(p):
    t = p.H * p(.92, .82)
    return add(GLYPHS["D"][1](p), rect(-p(62, 56), CAP * .508 - t / 2, p.w(290, .5), CAP * .508 + t / 2))


# ============================================================================ 8. spacing and kerning

ROWS = range(-240, 1000, 20)


def outline(s, step=14):
    """Points along the outline of a shape, at most `step` apart."""
    pts, p0, start = [], None, None
    for verb, q in s.segments:
        q = [complex(*z) for z in q]
        if verb == "moveTo":
            p0 = start = q[0]
            continue
        if verb in ("closePath", "endPath"):
            seg = (p0, start)
        elif verb == "qCurveTo":
            seg = (p0, p0 + (q[0] - p0) * 2 / 3, q[1] + (q[0] - q[1]) * 2 / 3, q[1])
        else:
            seg = (p0, *q)
        n = max(1, math.ceil(sum(abs(b - a) for a, b in zip(seg, seg[1:])) / step))
        pts += [at(seg, i / n) for i in range(n + 1)]
        p0 = seg[-1]
    return pts


def sides(s):
    """Leftmost and rightmost ink on every row (None where a row is empty)."""
    left, right = {}, {}
    for z in outline(s, 6):                                      # points closer than a row are enough here
        r = round(z.imag / 20) * 20
        left[r], right[r] = min(left.get(r, 1e9), z.real), max(right.get(r, -1e9), z.real)
    return left, right


def weight_of(row, top):
    return 1 if 0 <= row <= top else .3


def shift(gaps, target, rows):
    """Distance k to add to all `gaps` so that they feel like `target`.  The eye does not average white: near
    rows dominate.  A power mean with exponent -4 behaves like that; far rows and empty rows fade out by themselves."""
    k, goal = 0., rows / (target + 20) ** 4
    for _ in range(6):                                           # Newton on f(k) = sum^(-1/4)
        d = [(max(g + k + 20, 5), w) for g, w in gaps]
        s4, s5 = sum(w / x ** 4 for x, w in d), sum(w / x ** 5 for x, w in d)
        if s4 <= 0:
            return 0.
        step = (goal ** -.25 - s4 ** -.25) / (s4 ** -1.25 * s5)
        k = max(-400., min(400., k + step))
        if abs(step) < .1:
            break
    return k


def bearings(p, s, kind):
    """Put a straight stem at the same perceived distance on both sides that two stems keep between them."""
    x0, _, x1, _ = s.bounds
    if kind == "math":
        return p(44, 34), p(44, 34)
    if kind == "punct":
        return p(48, 36), p(48, 36)
    top, half = (p.xh, p(60, 40)) if kind == "lc" else (CAP, p(68, 46))
    n, out = len([r for r in ROWS if 0 <= r <= top]), []
    for edge, ref, sign in zip(sides(s), (x0, x1), (1, -1)):
        zone = {r: x for r, x in edge.items() if 0 <= r <= top}
        e = min(zone.values()) if sign > 0 else max(zone.values())       # overhangs (f, j, D with bar) do not count
        k = shift([((x - e) * sign + half, weight_of(r, top)) for r, x in zone.items()], 2 * half, n)
        out.append(max(k, p(14, 12)) - (e - ref) * sign)
    return out


def kerning(p, G):
    """Pair values for all letters and proportional figures, then classes."""
    names = [n for n, g in G.items() if g.kind in ("cap", "lc", "prop", "punct", "fig", "math") and g.adv > 0]
    side = {n: sides(G[n].shape) for n in names}
    L = {n: {r: x for r, x in side[n][0].items()} for n in names}
    R = {n: {r: G[n].adv - x for r, x in side[n][1].items()} for n in names}
    near = p(34, 26)                                             # no two letters come closer than this
    K = []
    for a in names:
        row = []
        for b in names:
            A, B = G[a], G[b]
            low = "lc" in (A.kind, B.kind)
            top = p.xh if low else CAP
            half = [p(60, 40) if g.kind == "lc" else p(68, 46) for g in (A, B)]
            gaps = [(R[a][r] + L[b][r], weight_of(r, top)) for r in R[a].keys() & L[b].keys()]
            if "punct" in (A.kind, B.kind):                      # punctuation: only take away big holes
                k = min(0, shift(gaps, sum(half) + 24, top / 20 + 1)) if gaps else 0
            else:
                k = shift(gaps, sum(half), top / 20 + 1) if gaps else 0
            if {A.kind, B.kind} == {"prop", "punct"}:
                k *= .4                                          # 17.4: the point must stay a point
            if {A.kind, B.kind} & {"fig", "math"}:
                if {A.kind, B.kind} <= {"fig", "math", "punct"}:
                    row.append(0)                                # columns of figures stand still
                    continue
                k = 0                                            # next to letters: only avoid collisions
            k = min(k * .62 + 6, 0) if k < 0 else k * .8         # the full optical value looks nervous: damp it
            floor = max((near - R[a][r] - L[b][q] for r in R[a] for q in (r - 20, r, r + 20) if q in L[b]), default=-999)
            row.append(max(-120, min(k, 60), min(floor, 140)))
        K.append(row)
    return names, K


def classes(names, K, tol=9, least=7):
    """Greedy classes for the left and the right glyph; every member agrees with its class within `tol`."""
    def group(M):
        out = []
        for i, v in enumerate(M):
            for g in out:
                if all(abs(x - y) <= tol for x, y in zip(M[g[0]], v)):
                    g.append(i)
                    break
            else:
                out.append([i])
        return out
    lefts = group(K)
    means = [[sum(K[i][j] for i in g) / len(g) for j in range(len(names))] for g in lefts]
    rights = group([list(c) for c in zip(*means)])
    val = [[sum(m[j] for j in g) / len(g) for g in rights] for m in means]
    val = [[0 if abs(x) < least else x for x in row] for row in val]
    return [[names[i] for i in g] for g in lefts], [[names[i] for i in g] for g in rights], val


# ============================================================================ 9. font files

EM = 2000                                                        # finer grid than 1000: fewer kinks after rounding
NAMES = {400: "Regular", 500: "Medium", 600: "SemiBold", 700: "Bold", 800: "ExtraBold", 900: "Black"}


class Glyph:
    def __init__(s, shape, adv, kind, parts=None):
        s.shape, s.adv, s.kind, s.parts = shape, adv, kind, parts        # parts: [(glyph, dx, dy)] = a composite


def master(p):
    """{glyph name: Glyph} and {code point: glyph name}"""
    G, cmap = {}, {}
    for ch, (kind, fn) in GLYPHS.items():
        s, name = fn(p), "uni%04X" % ord(ch)
        l, r = bearings(p, s, kind)
        x0, _, x1, _ = s.bounds
        G[name], cmap[ord(ch)] = Glyph(move(s, l - x0), l + x1 - x0 + r, kind), name
    # figures: tabular by default, so that clocks and scores do not jitter; ".prop" for headlines
    figs = ["uni%04X" % ord(c) for c in "0123456789"]
    tab = max(G[f].adv for f in figs if f != "uni0031")
    for f in figs:
        g = G[f]
        G[f + ".prop"] = Glyph(g.shape, g.adv, "prop")
        G[f] = Glyph(move(g.shape, (tab - g.adv) / 2), tab, "fig")
    G["uni003A.fig"] = Glyph(move(G["uni003A"].shape, 0, (CAP - p.xh) / 2), G["uni003A"].adv, "alt")       # raised colon
    space = p(230, 205)
    for name, cp in (("space", 0x20), ("uni00A0", 0xA0)):
        G[name], cmap[cp] = Glyph(pathops.Path(), space, "space"), name
    G[".notdef"] = Glyph(add(minus(rect(60, 0, 540, CAP), rect(120, 60, 480, CAP - 60))), 600, "alt")
    vietnamese(p, G, cmap)
    return G, cmap


AXIS = {"J": .8, "j": .5, "L": .4}                              # optical middle of a letter, as a fraction of its width


def vietnamese(p, G, cmap):
    """Letters with marks as composites.  Positions are solved from distances, so every weight comes out right."""
    M = {}
    for name in COMB.values():
        for cap in (0, 1):
            for small in (0, 1):
                M[name, cap, small] = mark(p, name, cap, small)
                if not (small and name in ("circumflex", "breve", "dotbelow")) and not (cap and name == "dotbelow"):
                    G[mname(name, cap, small)] = Glyph(M[name, cap, small], 0, "mark")

    def stack(first, tone, cap):
        """Tone beside and above a circumflex, above a breve: slide it down until `gap` is left."""
        a, b, gap = M[first, cap, 0], M[tone, cap, 1], p(33, 26)
        dx, back_ = {("circumflex", "acute"): (p(148, 184), -p(40, 52)), ("circumflex", "grave"): (p(112, 144), -p(34, 44)),
                     ("circumflex", "hook"): (p(150, 196), -p(42, 56))}.get((first, tone), (0, 0))
        lo, hi = 0., 260.
        for _ in range(12):
            m = (lo + hi) / 2
            lo, hi = (m, hi) if distance(a, move(b, dx, m)) < gap else (lo, m)
        return back_, back_ + dx, hi

    done = {}
    for ch in VIET:
        parts = unicodedata.normalize("NFD", ch)
        marks = [COMB[m] for m in parts[1:] if m in COMB]
        if not marks:
            continue
        base = parts[0] + ("\u031b" if "\u031b" in parts else "")
        base = unicodedata.normalize("NFC", base)
        tops = [m for m in marks if m != "dotbelow"]
        cap, body = int(base.isupper()), "ı" if base == "i" and tops else base          # a tone replaces the dot of i
        name = "uni%04X" % ord(body)
        plain = "uni%04X" % ord({"ơ": "o", "ư": "u", "Ơ": "O", "Ư": "U"}.get(body, body))
        x0, _, x1, _ = G[plain].shape.bounds                     # centre on the letter without its horn
        x = x0 + (x1 - x0) * AXIS.get(base, .5) + (bearing_shift(G, name, plain))
        y = (CAP if cap else p.xh) + (p(50, 42) if cap else p(60, 46))
        comp = [(name, 0, 0)]
        if len(tops) == 2:
            first, tone = sorted(tops, key=lambda m: m in TONES)
            if (first, tone, cap) not in done:
                done[first, tone, cap] = stack(first, tone, cap)
            xa, xb, dy = done[first, tone, cap]
            comp += [(mname(first, cap, 0), x + xa, y), (mname(tone, cap, 1), x + xb, y + dy)]
        elif tops:
            comp.append((mname(tops[0], cap, 0), x, y))
        if "dotbelow" in marks:
            dx = p(130, 180) if base == "y" else 0               # y: beside the tail
            comp.append((mname("dotbelow", 0, 0), x + dx, -p(70, 52) - M["dotbelow", 0, 0].bounds[3]))
        shape = pathops.Path()
        for g, dx, dy in comp:
            shape.addPath(move(G[g].shape, dx, dy))
        key = "uni%04X" % ord(ch)
        G[key], cmap[ord(ch)] = Glyph(shape, G[name].adv, G[name].kind, comp), key


def mname(name, cap, small):
    return name + (".cap" if cap else "") + (".small" if small else "")


def bearing_shift(G, name, plain):
    return G[name].shape.bounds[0] - G[plain].shape.bounds[0]


def features(p, G):
    names, K = kerning(p, G)
    L, R, val = classes(names, K)
    u = EM / 1000
    figs = ["uni%04X" % ord(c) for c in "0123456789"]
    out = ["languagesystem DFLT dflt; languagesystem latn dflt;",
           "@FIG = [%s]; @PROP = [%s];" % (" ".join(figs), " ".join(f + ".prop" for f in figs)),
           "feature pnum { sub @FIG by @PROP; } pnum;", "feature tnum { sub @PROP by @FIG; } tnum;",
           "feature calt { sub [@FIG @PROP] uni003A' [@FIG @PROP] by uni003A.fig; } calt;", "feature kern {"]
    out += ["@L%d = [%s];" % (i, " ".join(g)) for i, g in enumerate(L)] + ["@R%d = [%s];" % (i, " ".join(g)) for i, g in enumerate(R)]
    pairs = ["pos @L%d @R%d %d;" % (i, j, round(x * u)) for i, row in enumerate(val) for j, x in enumerate(row) if x]
    return "\n".join(out + pairs + ["} kern;"]), "%d x %d classes, %d pairs" % (len(L), len(R), len(pairs))


def draw(shape, pen):
    """Without the micro segments that boolean operations leave behind: rounding would turn them into double points."""
    contour = []
    for verb, q in shape.segments:
        if verb == "closePath":
            if abs(complex(*contour[-1][1][-1]) - complex(*contour[0][1][0])) < 1.5:
                contour[-1][1][-1] = contour[0][1][0]
            for v, pts in contour:
                getattr(pen, v)(*pts)
            pen.closePath()
            contour = []
        elif verb == "moveTo" or max(abs(complex(*z) - complex(*contour[-1][1][-1])) for z in q) >= 1.5:
            contour.append((verb, list(q)))


def build(weight, style, family, folder):
    p = Pen(weight, **style)
    G, cmap = master(p)
    u, glyf, order = EM / 1000, {}, [".notdef", "space"] + [n for n in G if n not in (".notdef", "space")]
    for n in sorted(order, key=lambda n: bool(G[n].parts)):      # bases first, composites need them
        pen = TTGlyphPen(glyf)
        if G[n].parts:
            for g, dx, dy in G[n].parts:
                pen.addComponent(g, (1, 0, 0, 1, round(dx * u), round(dy * u)))
        else:                                                    # outer contours clockwise, no overlaps, quadratic curves
            s = pathops.simplify(G[n].shape.transform(u, 0, 0, u, 0, 0), fix_winding=True, keep_starting_points=False, clockwise=True)
            draw(s, Cu2QuPen(pen, .5))
        glyf[n] = pen.glyph(dropImpliedOnCurves=not G[n].parts)
    fb = FontBuilder(EM, isTTF=True)
    fb.setupGlyphOrder(order)
    fb.setupCharacterMap(cmap)
    fb.setupGlyf(glyf)
    table = fb.font["glyf"]
    fb.setupHorizontalMetrics({n: (round(G[n].adv * u), getattr(table[n], "xMin", 0)) for n in order})
    asc, dsc = (round(x * u) for x in LINE)
    fb.setupHorizontalHeader(ascent=asc, descent=dsc)
    sub, bold = NAMES.get(weight, "W%d" % weight), weight == 700
    ps = family.replace(" ", "") + "-" + sub
    # name IDs 1/2 know only Regular and Bold; other weights need their own ID 1 plus the typographic IDs 16/17
    own = family if weight in (400, 700) else "%s %s" % (family, sub)
    fb.setupNameTable({"familyName": own, "styleName": "Bold" if bold else "Regular", "uniqueFontIdentifier": "1.0;" + ps, "fullName": "%s %s" % (family, sub),
                       "version": "Version 1.000", "psName": ps, "typographicFamily": family, "typographicSubfamily": sub}, mac=False)
    # one line box in all three places + USE_TYPO_METRICS (bit 7): same line height on every system
    fb.setupOS2(version=4, usWeightClass=weight, fsType=0, sTypoAscender=asc, sTypoDescender=dsc, sTypoLineGap=0, usWinAscent=asc, usWinDescent=-dsc,
                sxHeight=round(p.xh * u), sCapHeight=round(CAP * u), fsSelection=0x80 | (0x20 if bold else 0x40))
    fb.font["OS/2"].recalcUnicodeRanges(fb.font)
    fb.setupPost(keepGlyphNames=True, underlinePosition=-150, underlineThickness=round(p.H * 1.2))
    head = fb.font["head"]
    head.macStyle, head.created, head.modified = int(bold), *[timestampFromString("Thu Jan 01 00:00:00 2026")] * 2      # reproducible files
    fea, info = features(p, G)
    addOpenTypeFeaturesFromString(fb.font, fea)
    os.makedirs(folder, exist_ok=True)
    fb.save(os.path.join(folder, ps + ".ttf"))                   # with glyph names: for tests and desktop
    fb.font["post"].formatType, fb.font.flavor = 3.0, "woff2"    # without: for the web
    fb.save(os.path.join(folder, ps + ".woff2"))
    print("%-32s %6d bytes  %d glyphs  %d characters  kerning %s" % (ps + ".woff2", os.path.getsize(os.path.join(folder, ps + ".woff2")), len(order), len(cmap), info))
    return '@font-face{font-family:"%s";src:url(%s.woff2) format("woff2");font-weight:%d;font-display:swap}' % (family, ps, weight)


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description="Builds a parametric display typeface.")
    ap.add_argument("--family", default="Parameter Display")
    ap.add_argument("--weights", default="400,700,900", help="400 to 900")
    ap.add_argument("--squareness", type=float, default=.74, help=".55 round, .66 soft, .74 superellipse, .82 nearly square")
    ap.add_argument("--cut", type=float, default=16, help="terminals: degrees off the vertical, 0 to 30")
    ap.add_argument("--width", type=float, default=1.0, help=".85 to 1.2; stems keep their weight")
    ap.add_argument("--xheight", type=float, default=.71, help="of the cap height, .66 to .78")
    ap.add_argument("--trap", type=float, default=1.0, help="depth of crotches and joins: 0 plain, 1 normal, 2 visible ink traps")
    ap.add_argument("--out", default="out")
    a = ap.parse_args()
    style = {k: getattr(a, k) for k in ("squareness", "cut", "width", "xheight", "trap")}
    css = [build(int(w), style, a.family, a.out) for w in a.weights.split(",")]
    with open(os.path.join(a.out, "fonts.css"), "w") as f:
        f.write("\n".join(css) + "\n")
