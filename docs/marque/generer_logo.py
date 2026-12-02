"""Génère le logo Lodiba « Maison-Bulle » en SVG 100 % vectoriel (texte converti en tracés).

Prérequis : pip install fonttools uharfbuzz, et la police Inter Display (licence SIL OFL).
Usage : python3 docs/marque/generer_logo.py [dossier de sortie] [dossier des polices]
"""
import math
import sys
from pathlib import Path

import uharfbuzz as hb
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

OUT = Path(sys.argv[1] if len(sys.argv) > 1 else Path(__file__).parent / 'logo')
FONT = Path(sys.argv[2] if len(sys.argv) > 2 else '/usr/share/fonts/opentype/inter') / 'InterDisplay-ExtraBold.otf'

GREEN, GOLD, PAPER, INK, WHITE = '#0B6E4F', '#F2A007', '#F7F5F0', '#15201B', '#FFFFFF'


def f(v):
    return f'{v:.2f}'.rstrip('0').rstrip('.')


def pt(p):
    return f'{f(p[0])} {f(p[1])}'


# ─── Mot « lodiba » : le point du i est remplacé par un rond doré ─────────
def wordmark(size, tracking=-0.035, dot_r=0.62, dot_gap=0.42):
    tt = TTFont(FONT)
    gs, order, upem, xh = tt.getGlyphSet(), tt.getGlyphOrder(), tt['head'].unitsPerEm, tt['OS/2'].sxHeight
    buf = hb.Buffer()
    buf.add_str('lodıba')
    buf.guess_segment_properties()
    hb.shape(hb.Font(hb.Face(hb.Blob.from_file_path(str(FONT)))), buf, {'kern': True, 'liga': True, 'calt': True})
    s = size / upem
    x, parts, dot = 0.0, [], None
    x0, x1, y0, y1 = 1e9, -1e9, 1e9, -1e9
    for info, pos in zip(buf.glyph_infos, buf.glyph_positions):
        name = order[info.codepoint]
        ox, oy = x + pos.x_offset * s, -pos.y_offset * s
        pen = SVGPathPen(gs, ntos=f)
        gs[name].draw(TransformPen(pen, (s, 0, 0, -s, ox, oy)))
        parts.append(pen.getCommands())
        bp = BoundsPen(gs)
        gs[name].draw(bp)
        if bp.bounds:
            bx0, by0, bx1, by1 = bp.bounds
            x0, x1 = min(x0, ox + bx0 * s), max(x1, ox + bx1 * s)
            y0, y1 = min(y0, oy - by1 * s), max(y1, oy - by0 * s)
            if name == 'dotlessi':
                stem = (bx1 - bx0) * s
                r = stem * dot_r
                dot = (ox + (bx0 + bx1) / 2 * s, -xh * s - stem * dot_gap - r, r)
                y0 = min(y0, dot[1] - r)
        x += pos.x_advance * s + tracking * size
    return ' '.join(parts), dot, (x0, y0, x1, y1)


# ─── Symbole : une maison-bulle percée d'une serrure (grille 512) ─────────
def rpoly(pts, r):
    """Polygone aux angles arrondis (courbes de Bézier cubiques, proches d'un arc de cercle)."""
    n = len(pts)
    rs = r if isinstance(r, (list, tuple)) else [r] * n
    corners = []
    for i in range(n):
        P, A, B = pts[i], pts[i - 1], pts[(i + 1) % n]
        da, db = math.dist(P, A), math.dist(P, B)
        ra, rb = min(rs[i], da / 2), min(rs[i], db / 2)
        corners.append(((P[0] + (A[0] - P[0]) * ra / da, P[1] + (A[1] - P[1]) * ra / da), P,
                        (P[0] + (B[0] - P[0]) * rb / db, P[1] + (B[1] - P[1]) * rb / db)))
    k = 0.5523
    d = f'M{pt(corners[0][2])}'
    for i in range(1, n + 1):
        P1, P, P2 = corners[i % n]
        c1 = (P1[0] + (P[0] - P1[0]) * k, P1[1] + (P[1] - P1[1]) * k)
        c2 = (P2[0] + (P[0] - P2[0]) * k, P2[1] + (P[1] - P2[1]) * k)
        d += f' L{pt(P1)} C{pt(c1)} {pt(c2)} {pt(P2)}'
    return d + ' Z'


def keyhole(cx, cy, R, w1, w2, yb):
    hx = w1 / 2
    yl = cy + math.sqrt(R * R - hx * hx)
    return f'M{f(cx - hx)} {f(yl)} A{f(R)} {f(R)} 0 1 1 {f(cx + hx)} {f(yl)} L{f(cx + w2 / 2)} {f(yb)} L{f(cx - w2 / 2)} {f(yb)} Z'


HOUSE = rpoly([(256, 72), (444, 226), (444, 398), (246, 398), (170, 470), (184, 398), (68, 398), (68, 226)], [40, 32, 40, 10, 12, 8, 40, 32])
KEYHOLE = keyhole(256, 244, 46, 40, 68, 338)
BBOX = (68, 72, 444, 470)


def symbol(body, hole=None):
    """Maison percée (evenodd), et serrure colorée si `hole` est donné."""
    out = f'<path d="{HOUSE} {KEYHOLE}" fill="{body}" fill-rule="evenodd"/>'
    return out + (f'<path d="{KEYHOLE}" fill="{hole}"/>' if hole else '')


def placed(inner, h, x, y):
    bx0, by0, bx1, by1 = BBOX
    s = h / (by1 - by0)
    return f'<g transform="translate({f(x - bx0 * s)} {f(y - by0 * s)}) scale({f(s)})">{inner}</g>', (bx1 - bx0) * s


def doc(w, h, body, title):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {f(w)} {f(h)}" width="{f(w)}" height="{f(h)}">'
            f'<title>{title}</title>{body}</svg>\n')


def word(size, x, y_top, color, dotc):
    d, (cx, cy, r), (x0, y0, x1, y1) = wordmark(size)
    g = f'<g transform="translate({f(x - x0)} {f(y_top - y0)})"><path d="{d}" fill="{color}"/><circle cx="{f(cx)}" cy="{f(cy)}" r="{f(r)}" fill="{dotc}"/></g>'
    return g, x1 - x0, y1 - y0


def word_size(target_h):
    _, _, (_, y0, _, y1) = wordmark(1000)
    return 1000 * target_h / (y1 - y0)


def horizontal(sym, wc, dc, title):
    SH, pad, gap = 1000, 260, 300
    size = word_size(SH * 0.62)
    sg, sw = placed(sym, SH, pad, pad)
    _, ww, wh = word(size, 0, 0, wc, dc)
    wg, _, _ = word(size, pad + sw + gap, pad + (SH - wh) / 2 + SH * 0.02, wc, dc)
    return doc(pad * 2 + sw + gap + ww, pad * 2 + SH, sg + wg, title)


def vertical(sym, wc, dc, title):
    SH, pad, gap = 1000, 260, 200
    size = word_size(SH * 0.40)
    _, ww, wh = word(size, 0, 0, wc, dc)
    bx0, by0, bx1, by1 = BBOX
    sw = (bx1 - bx0) * SH / (by1 - by0)
    W = pad * 2 + max(sw, ww)
    sg, _ = placed(sym, SH, (W - sw) / 2, pad)
    wg, _, _ = word(size, (W - ww) / 2, pad + SH + gap, wc, dc)
    return doc(W, pad * 2 + SH + gap + wh, sg + wg, title)


def icon():
    S = 1024
    bx0, by0, bx1, by1 = BBOX
    k = min(0.62 * S / (by1 - by0), 0.66 * S / (bx1 - bx0))
    sg, _ = placed(symbol(GOLD), (by1 - by0) * k, (S - (bx1 - bx0) * k) / 2, (S - (by1 - by0) * k) / 2)
    return doc(S, S, f'<rect width="{S}" height="{S}" rx="230" fill="{GREEN}"/>' + sg, 'Lodiba (icône)')


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    files = {
        'horizontal': horizontal(symbol(GREEN, GOLD), INK, GOLD, 'Lodiba'),
        'horizontal-fond-sombre': horizontal(symbol(GOLD), PAPER, GOLD, 'Lodiba (fond sombre)'),
        'vertical': vertical(symbol(GREEN, GOLD), INK, GOLD, 'Lodiba (vertical)'),
        'icone-appli': icon(),
        'symbole': doc(376 + 240, 398 + 240, placed(symbol(GREEN, GOLD), 398, 120, 120)[0], 'Lodiba (symbole)'),
        'mono-noir': horizontal(symbol(INK), INK, INK, 'Lodiba (noir)'),
        'mono-blanc': horizontal(symbol(WHITE), WHITE, WHITE, 'Lodiba (blanc)'),
    }
    for k, v in files.items():
        (OUT / f'lodiba-{k}.svg').write_text(v)
        print('ok', k)


main()
