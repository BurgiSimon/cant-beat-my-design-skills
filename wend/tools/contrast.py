#!/usr/bin/env python3
"""Wend: text contrast over the live sky, measured from a shot.

    node wend/tools/shoot.mjs --at <state> --notext --boxes /scratch/boxes.json --out /scratch/bg.png
    python3 -I wend/tools/contrast.py /scratch/bg.png /scratch/boxes.json [--min 4.5] [--json]

The background shot is taken with the text made transparent (--notext); the boxes file lists each visible text
element's box and computed colour (--boxes). For every box, the background under it is read pixel by pixel and the
WCAG contrast ratio of the text colour against each pixel is computed; the box's ratio is the worst 5% (the 5th
percentile of the per-pixel ratios). For opaque text this is the ratio against the background's luminance at the 95th
percentile for light text and at the 5th percentile for dark text. Translucent text (rgba) is composited over each
pixel first. Anything under 4.5 (or the box's own "min") fails, and the exit status is 1.

The boxes file: either a list of boxes or {"viewport": {"width", "height"}, "dpr", "boxes": [...]}. A box is
{"x", "y", "w", "h"} (or "left", "top", "width", "height", or a "rect" holding either) in CSS px of the viewport, with
"color" (a computed CSS colour: "rgb(r, g, b)", "rgba(r, g, b, a)", "color(srgb r g b / a)" or "#rrggbb") and,
optionally, "label" / "selector" / "text" (for the report) and "min". The shot's scale (device pixels per CSS px) comes
from "dpr", else from the image width over viewport.width, else 1.

A box marked "covered": true (shoot.mjs: page text wholly under the fixed header's slips, the phone's header band or
the PA toast, which paint over it) is not measured: it is counted apart ("covered") and never fails. --include-covered
measures those too.
"""
import argparse
import json
import re
import sys

import numpy as np
from PIL import Image


def parse_color(s):
    s = s.strip()
    if s.startswith("#"):
        h = s[1:]
        if len(h) in (3, 4):
            h = "".join(c * 2 for c in h)
        rgb = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
        a = int(h[6:8], 16) / 255 if len(h) == 8 else 1.0
        return np.array(rgb, np.float64), a
    m = re.match(r"rgba?\(([^)]*)\)", s)
    if m:
        parts = [p for p in re.split(r"[\s,/]+", m.group(1).strip()) if p]
        rgb = [float(p.rstrip("%")) * (2.55 if p.endswith("%") else 1) / 255 for p in parts[:3]]
        a = float(parts[3].rstrip("%")) / (100 if parts[3].endswith("%") else 1) if len(parts) > 3 else 1.0
        return np.array(rgb, np.float64), a
    m = re.match(r"color\(srgb\s+([^)]*)\)", s)
    if m:
        parts = [p for p in re.split(r"[\s/]+", m.group(1).strip()) if p]
        return np.array([float(p) for p in parts[:3]], np.float64), float(parts[3]) if len(parts) > 3 else 1.0
    raise ValueError(f"unreadable colour: {s!r}")


def linear(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def luminance(rgb):
    lin = linear(rgb)
    return lin[..., 0] * 0.2126 + lin[..., 1] * 0.7152 + lin[..., 2] * 0.0722


def ratio(l1, l2):
    hi, lo = np.maximum(l1, l2), np.minimum(l1, l2)
    return (hi + 0.05) / (lo + 0.05)


def box_rect(b):
    r = b.get("rect", b)
    x = r.get("x", r.get("left"))
    y = r.get("y", r.get("top"))
    w = r.get("w", r.get("width"))
    h = r.get("h", r.get("height"))
    return float(x), float(y), float(w), float(h)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("background")
    ap.add_argument("boxes")
    ap.add_argument("--min", type=float, default=4.5)
    ap.add_argument("--dpr", type=float)
    ap.add_argument("--json", action="store_true", help="print the results as JSON")
    ap.add_argument("--include-covered", action="store_true", help="measure boxes marked covered too")
    a = ap.parse_args()

    img = np.asarray(Image.open(a.background).convert("RGB"), np.float64) / 255
    H, W = img.shape[:2]
    with open(a.boxes) as f:
        data = json.load(f)
    boxes = data if isinstance(data, list) else data.get("boxes", [])
    scale = a.dpr or (data.get("dpr") if isinstance(data, dict) else None)
    if not scale and isinstance(data, dict) and data.get("viewport", {}).get("width"):
        scale = W / data["viewport"]["width"]
    scale = scale or 1.0

    results, failed, covered = [], 0, 0
    for i, b in enumerate(boxes):
        label = b.get("label") or " ".join(v for v in (b.get("selector"), f'"{b["text"][:40]}"' if b.get("text") else None)
                                           if v) or f"box {i}"
        if b.get("covered") and not a.include_covered:
            covered += 1
            results.append({"label": label, "skipped": "covered by the header or the PA toast", "covered": True})
            continue
        x, y, w, h = box_rect(b)
        x0, y0 = max(int(np.floor(x * scale)), 0), max(int(np.floor(y * scale)), 0)
        x1, y1 = min(int(np.ceil((x + w) * scale)), W), min(int(np.ceil((y + h) * scale)), H)
        if x1 <= x0 or y1 <= y0:
            results.append({"label": label, "skipped": "off the shot"})
            continue
        bg = img[y0:y1, x0:x1].reshape(-1, 3)
        rgb, alpha = parse_color(b["color"])
        text = rgb[None, :] * alpha + bg * (1 - alpha)
        lt, lb = luminance(text), luminance(bg)
        r = ratio(lt, lb)
        worst = float(np.percentile(r, 5))
        light = float(np.median(lt)) > float(np.median(lb))
        pct = 95 if light else 5
        need = float(b.get("min", a.min))
        ok = worst >= need
        failed += not ok
        results.append({"label": label, "color": b["color"], "text": "light" if light else "dark",
                        "background": f"luminance {float(np.percentile(lb, pct)):.3f} at the {pct}th percentile",
                        "ratio": round(worst, 2), "min": need, "pass": ok})

    if a.json:
        print(json.dumps({"failed": failed, "covered": covered, "results": results}, indent=2))
    else:
        for r in results:
            if "skipped" in r:
                print(f"  --    {r['label']}: skipped ({r['skipped']})")
                continue
            print(f"  {'ok  ' if r['pass'] else 'FAIL'}  {r['ratio']:5.2f}:1 (min {r['min']})  {r['label']}  "
                  f"[{r['text']} text {r['color']}; background {r['background']}]")
        print(f"{len(results) - covered} boxes, {failed} failing" + (f" ({covered} covered, not measured)" if covered else ""))
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
