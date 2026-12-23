#!/usr/bin/env python3
"""Makes the two pixel typefaces of the site from their glyph sheets.

    python3 elfwerk/tools/type/build.py            writes elfwerk/assets/fonts/elfer.woff and elfwerk-seven.woff
    python3 elfwerk/tools/type/build.py --sheet    prints what a face holds, drawn in characters

Needs fontTools. A sheet (elfer.txt, elfwerk-seven.txt) is the whole truth about a face: change a picture there and run this.
Every pixel is a square of the em, so a face is only sharp at whole multiples of its own size: Elfer at 16 px times n,
Elfwerk Seven at 10 px times n.
"""
import sys
from pathlib import Path
from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

HERE = Path(__file__).resolve().parent
FONTS = HERE.parent.parent / "assets" / "fonts"

# em, up and down are in pixels. Kerning is in pixels too: {left letters: {right letters: step}}; the first match counts.
FACES = [
    dict(
        sheet="elfer.txt", file="elfer.woff", family="Elfer", unit=64, em=16, cap=11, x=7, up=13, down=3, space=4,
        kern=[
            ("T", "aàáâäcçdeèéêëgoòóôöqs", -2), ("T", "mnprtuùúûüvwxyz", -1), ("T", ".,…-–−«‹", -2), ("T", "AÄ", -1),
            ("VW", "aàáâäcçdeèéêëgoòóôöqs", -2), ("VW", "mnprtuùúûüz", -1), ("VW", ".,…-–−«‹", -2), ("VW", "AÄ", -2),
            ("Y", "aàáâäcçdeèéêëgoòóôöqs", -2), ("Y", "mnpruùúûüvwz", -1), ("Y", ".,…-–−«‹", -2), ("Y", "AÄ", -2),
            ("AÄ", "TVWY", -2), ("AÄ", "vwy", -1), ("AÄ", "’”", -2), ("L", "TVWY", -2), ("L", "’”", -2), ("L", "vy", -1),
            ("FP", "aäeèéoöAÄ", -1), ("FP", ".,…", -3), ("vwy", ".,…", -2), ("r", ".,…", -2), ("f", ".,…", -1), ("K", "vwy", -1),
            ("’", "sS", -1), ("’", "AÄ", -2), ("dl", "’", 0), ("“", "AÄ", -2), ("7", ".,", -2),
        ],
        about="A small baroque Roman drawn for Elfwerk, with capitals eleven pixels high.",
    ),
    dict(
        sheet="elfwerk-seven.txt", file="elfwerk-seven.woff", family="Elfwerk Seven", unit=100, em=10, cap=7, x=5, up=9, down=3, space=3,
        kern=[
            ("T", "aàâäcçdeèéêëgoôöqsmnpruüvwxyz", -1), ("T", ".,…-–−", -1), ("Y", "aàâäcçdeèéêëgoôöqs", -1), ("Y", ".,…-–", -1),
            ("FP", ".,…", -1), ("L", "TYV’”", -1), ("r", ".,…", -1), ("VW", ".,…", -1),
        ],
        about="A label face drawn for Elfwerk, seven pixels high.",
    ),
]


def read(sheet):
    """{character: (width, set of (x, y))}, y counted upwards from the line the letters stand on."""
    glyphs = {}
    cap = next(f["cap"] for f in FACES if f["sheet"] == sheet)
    for line in (HERE / sheet).read_text(encoding="utf8").splitlines():
        if not line or line.startswith("# "):
            continue
        char, top, *rows = line.split(" ")
        if len({len(r) for r in rows}) != 1:
            raise SystemExit(f"{sheet}: the rows of {char} differ in length")
        glyphs[char] = (len(rows[0]), {(x, cap - 1 - int(top) - y) for y, r in enumerate(rows) for x, c in enumerate(r) if c == "#"})
    return glyphs


def outline(ink):
    """The edges of a set of pixels as closed paths, clockwise round ink. Where two pixels meet at a corner the paths stay apart."""
    edges = {}
    for x, y in ink:
        if (x, y + 1) not in ink: edges.setdefault((x, y + 1), []).append((x + 1, y + 1))
        if (x + 1, y) not in ink: edges.setdefault((x + 1, y + 1), []).append((x + 1, y))
        if (x, y - 1) not in ink: edges.setdefault((x + 1, y), []).append((x, y))
        if (x - 1, y) not in ink: edges.setdefault((x, y), []).append((x, y + 1))
    paths = []
    while edges:
        start = at = next(iter(edges))
        path, way = [start], None
        while True:
            out = edges[at]
            to = out[0]
            if len(out) > 1 and way:
                right = (at[0] + way[1], at[1] - way[0])
                to = right if right in out else out[0]
            out.remove(to)
            if not out: del edges[at]
            way, at = (to[0] - at[0], to[1] - at[1]), to
            if at == start: break
            path.append(at)
        n = len(path)
        corner = lambda i: not (path[i - 1][0] == path[i][0] == path[(i + 1) % n][0] or path[i - 1][1] == path[i][1] == path[(i + 1) % n][1])
        paths.append([p for i, p in enumerate(path) if corner(i)])
    return paths


def make(face):
    u, glyphs = face["unit"], read(face["sheet"])
    name = lambda c: f"u{ord(c):04X}"
    empty = TTGlyphPen(None).glyph()
    # the narrow space (U+202F) stands between a number and its unit
    order, shapes = [".notdef", "space", "narrow"], {".notdef": empty, "space": empty, "narrow": empty}
    chars = {0x20: "space", 0xA0: "space", 0x202F: "narrow", 0x2009: "narrow"}
    steps = {".notdef": (6 * u, 0), "space": (face["space"] * u, 0), "narrow": ((face["space"] - 1) * u, 0)}
    for c, (width, ink) in glyphs.items():
        pen = TTGlyphPen(None)
        for path in outline(ink):
            pen.moveTo((path[0][0] * u, path[0][1] * u))
            for x, y in path[1:]: pen.lineTo((x * u, y * u))
            pen.closePath()
        order.append(name(c))
        chars[ord(c)], shapes[name(c)] = name(c), pen.glyph()
        steps[name(c)] = ((width + 1) * u, min(x for x, _ in ink) * u)
    chars[0xAD] = name("-")
    fb = FontBuilder(face["em"] * u, isTTF=True)
    fb.setupGlyphOrder(order)
    fb.setupCharacterMap(chars)
    fb.setupGlyf(shapes)
    fb.setupHorizontalMetrics(steps)
    up, down = face["up"] * u, face["down"] * u
    high = max(y for _, ink in glyphs.values() for _, y in ink) + 1
    low = -min(y for _, ink in glyphs.values() for _, y in ink)
    fb.setupHorizontalHeader(ascent=up, descent=-down)
    fb.setupOS2(version=4, sTypoAscender=up, sTypoDescender=-down, sTypoLineGap=0, usWinAscent=high * u, usWinDescent=low * u,
                sxHeight=face["x"] * u, sCapHeight=face["cap"] * u, fsSelection=0xC0, fsType=0)
    fb.setupNameTable({
        "copyright": "Copyright 2026 The Elfwerk site", "familyName": face["family"], "styleName": "Regular", "version": "Version 1.000",
        "uniqueFontIdentifier": f"1.000;{face['family'].replace(' ', '')}-Regular", "fullName": face["family"],
        "psName": f"{face['family'].replace(' ', '')}-Regular", "description": face["about"],
        "licenseDescription": "This Font Software is licensed under the SIL Open Font License, Version 1.1.", "licenseInfoURL": "https://openfontlicense.org",
    })
    fb.setupPost()
    pairs, seen = [], set()
    for left, right, step in face["kern"]:
        for a in left:
            for b in right:
                if (a, b) in seen or a not in glyphs or b not in glyphs: continue
                seen.add((a, b))
                if step: pairs.append(f"pos {name(a)} {name(b)} {step * u};")
    addOpenTypeFeaturesFromString(fb.font, "languagesystem DFLT dflt; languagesystem latn dflt; feature kern {\n" + "\n".join(pairs) + "\n} kern;")
    fb.font.flavor = "woff"
    fb.font.recalcTimestamp = False
    fb.font["head"].created = fb.font["head"].modified = 3849984000  # 2026, fixed: the same sheet gives the same file
    fb.save(FONTS / face["file"])
    print(f"{face['file']}: {len(glyphs)} glyphs, {len(pairs)} kerning pairs, {(FONTS / face['file']).stat().st_size} bytes")


if "--sheet" in sys.argv:
    for face in FACES:
        for c, (width, ink) in read(face["sheet"]).items():
            ys = [y for _, y in ink]
            print(c, *("".join("█" if (x, y) in ink else "·" for x in range(width)) for y in range(max(ys), min(ys) - 1, -1)), "", sep="\n")
else:
    for face in FACES: make(face)
