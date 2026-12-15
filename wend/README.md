# Wend

Wend is an airship line with exactly one route, and this is its site: one long scroll that flies through seven layered
paintings (a green valley, a ringed planet over a cloud sea, Rome in 1740, a snowy coast under Fuji, a verdigris sky,
a marble stair to a lone arch, and a figure in the umber dark), then lands back where it started at dawn. Each painting
is a stack of cut-out planes drawn by a small three.js stage, moved by the scroll, and joined to the next by a seam.

This file is private (the build does not publish `README.md`, `tools/` or `src/`).

## Layout of the folder

| Path | What it is |
| --- | --- |
| `index.html` | the page, assembled from `src/` by `tools/assemble.mjs` |
| `src/` | the page's parts (markup and CSS per section) |
| `js/` | the site's code: the shell, the journey, the sky (`js/sky/`), the legs (`js/legs/`) and the seams (`js/seams/`) |
| `assets/legs.json` | the single source for the stage and the tools: frames, planes, boxes, budgets, anchors, grades, stills |
| `assets/layouts/<leg>.json` | each painting's composition, landscape and portrait (owned by the leg's section) |
| `assets/planes/` | `<leg>-z<k>-<l\|s>.webp`, each plane cropped to its alpha box + 8 px; Rome's `-soft` copies |
| `assets/holes/` | `<leg>-z<k>.png`, 512 wide, frame-aligned: 255 marks a plane's holes, 160 a 2 px band at a frame edge it is cut by |
| `assets/lines/` | `rome-lines.webp`, the ink outlines of Rome's planes (data: load it unpremultiplied) |
| `assets/sprites/` | `cranes-<l\|s>.webp`, the atlas of Fuji's crane blobs |
| `assets/stills/` | `<leg>-<land\|port>-<l\|s>.webp`, the paintings at rest (poster mode and loading); `rome-ink.webp`, the obscura seam's ink map (data, baked by `tools/ink.py`) |
| `assets/fonts/` | Archivo, Brygada 1918 (roman and italic), Martian Mono, and the Archivo X instance, with their OFL licences |
| `assets/img/` | `favicon.svg`, `og.jpg` |
| `vendor/` | three r187, gsap 3.15.0 (ESM), Lenis 1.3.30, minified; versions and licences in `vendor/README.txt` |
| `tools/` | the scripts below, and `archivo-x125.ttf` (Archivo X as a TTF, for PIL) |

## Tools

Python is always run isolated (`python3 -I`); it needs PIL, numpy and fontTools (with brotli). There is no scipy.

- **`tools/vendor.sh`**: `npm pack`s three@0.187.0, gsap@3.15.0 and lenis@1.3.30 into a scratch folder (`SCRATCH=...`,
  default a temp dir), copies the files into `vendor/`, minifies each in place with `npx -y esbuild@0.25.10 --minify
  --format=esm` and writes `vendor/README.txt`. The names stay the same (`three.module.js` imports
  `./three.core.js`; the server has no `.mjs` type, so Lenis's `lenis.mjs` is saved as `lenis.js`).
- **`tools/fonts.sh`**: `npm pack`s the three Fontsource packages (5.3.1), copies the four latin woff2 files and the
  licences, and builds `assets/fonts/archivo-x125.woff2` and `tools/archivo-x125.ttf` with fontTools' instancer at
  wdth 125 (wght kept, 100-900; family name "Archivo X").
- **`tools/planes.py --raw rome=<folder> --raw verdigris=<folder> [--leg <id> ...] [--check <scratch folder>]`**: processes every painting into
  `assets/` and writes `assets/legs.json`. Valley, astronaut, arch, fuji and figure are re-encoded from Loggia's
  processed planes (`loggia/assets/scenes/`, placed by their boxes in its `manifest.json`); Rome and Verdigris come from
  the raw layered paintings, so each `--raw <leg>=<folder>` names one raw painting folder, kept outside the repo. It writes the planes (alpha bleed, WebP q82 / q80 for z0, lossless alpha), Rome's fixes,
  soft copies and line maps, Verdigris's fixes, the Fuji crane atlas, the holes masks, the budgets, the
  anchors, the grades and the palettes, logging every decision. `--check` writes check images (rest composites,
  anchors, holes, the amphitheatre fill, the crane atlas) and `planes-log.txt` to a scratch folder. Never point it into
  the repo.
- **`tools/stills.py --leg <id> | --all`**: composites the stills from the planes and the leg's layout with the same
  layout rules as the stage (below), in the leg's grade (no grain, no vignette). Landscape at the frame size (S 1280
  wide), portrait 1080 x 1920 (S 720 x 1280), WebP q78. Only valley and dawn carry their type plane (WEND, drawn with
  PIL from `tools/archivo-x125.ttf`); dawn is the valley in the dawn grade. `--og` writes `assets/img/og.jpg`.
  `--preview WxH --out <file> [--type]` renders one viewport (with the leg's type plane if `--type`) for tuning a
  layout by eye.
- **`tools/contrast.py <background.png> <boxes.json> [--min 4.5] [--json]`**: reads a shot taken with the text made
  transparent and the text boxes written by `shoot.mjs --boxes`, and reports each box's WCAG ratio against the worst 5%
  of the background under it (the 95th luminance percentile for light text, the 5th for dark). Exit status 1 if any
  box is under 4.5 (or its own `min`).
- **`tools/ink.py <rome-lines.webp> <rome-ink.webp>`**: bakes `assets/stills/rome-ink.webp`, the obscura seam's ink map,
  from `assets/lines/rome-lines.webp` (each plane's strokes thinned, bridged and stored as nearness; lossless; the
  procedure the seam once ran in the browser, byte for byte). Run it after `planes.py` changes the line maps.
- **`tools/assemble.mjs`**, **`tools/shoot.mjs`**: the page assembler and the screenshot tool (see their headers).
- The picker's Wend stills: `node picker/tools/stills.mjs wend` (the valley flattened from its four planes, without
  WEND, in the valley grade). It also re-renders `picker/assets/og.jpg`.

Order after a change to the paintings: `planes.py` (and `ink.py` if Rome's lines changed), then `stills.py --all` and
`stills.py --og`, then the picker still.
After a change to a layout: `stills.py --leg <id>` (valley also needs `--leg dawn` and `--og`).

## `assets/legs.json`

One entry per leg: `valley`, `astronaut`, `rome`, `fuji`, `verdigris`, `arch`, `figure`, and `dawn` (the valley's
planes in the dawn grade: `"uses": "valley"`, its own `grade`, `stills` and `alt`). All coordinates are frame uv
(0-1, y down) unless named otherwise.

- `frame`: `{ l: [W, H], s: [W, H] }`, the frame in px at each texture tier.
- `planes[]`, back to front:
  - `z`, `name` (our own words);
  - `box: [x, y, w, h]`, the texture's box in the frame (the plane's alpha box plus 8 px, z0 the whole frame); the S
    file has the same box;
  - `files: { l, s }`, `px: { l: [w, h], s: [w, h] }`, `kb: { l, s }` (Rome adds `soft` to all three);
  - `avg` (the plane's mean opaque colour), `soft?` (Rome: the blurred copy for the focus pull), `holes?` (the mask);
  - `budget: { x: [-a, b], y: [-c, d] }`: the largest shift (frame units, 0.25% steps, at the landscape rest, relative
    to the planes in front) that reveals none of the plane's holes and none of the frame edges it is cut by. 1.0 means
    unlimited. `budgetHoles` is the same for the holes alone: it applies when the composition keeps the plane's cut
    edges off screen by at least the move (a layout `zoom` or a crop gives that slack).
- `anchors`: measured points, boxes and lines (see below).
- `grade`: `{ name, lift, gamma, gain, tint: [r, g, b, a], formula }`. Per channel, sRGB-encoded 0-1, before grain and
  vignette: `c = pow(max(c * gain + lift * (1 - c), 0), 1 / gamma); c = mix(c, tint.rgb, tint.a)`. Every grade stays
  within 8% of identity.
- `stills`: `{ land: { l, s }, port: { l, s }, graded: true, type }`.
- `alt` (the alt text), `palette` (six colours, k-means of the rest composite).
- Rome adds `lines` (the line map file: R = z1, G = z2, B = z3, A = z4, 960 x 540) and `source` (per plane: whether
  it was re-cut from the source picture, its mean difference, offset, region size and the pixels the local guard kept).
- Fuji adds `sprites` (one record per crane blob: `rect` in the L atlas, px; `box` and `pos` in the
  frame; `size` (L px); `pose` `up | level | down`; `pair`) and `atlas` (`{ files, px, kb }`; S rects are the L rects
  scaled by `px.s / px.l`).
- Verdigris adds `source` (re-cut decisions and the colour fits of z0 and z1).

Anchors: valley `shadow` (`c`, `r` radii, `on` planes, `soft`, `k` darkening); astronaut `horizon`, `lookout`,
`lookoutBox`, `planet` (box), `planetDisc` (`c`, `r` in frame widths); rome `bay` [x0, y0, x1, y1], `road`; fuji
`fuji` (the peak), `coastStart` (`u`, `uPhone`, `hillsEnd`); verdigris `sun` (`c`, `r` in frame widths, `rv` in
frame heights), `peaks` (25 points), `craft` (boxes of z1-z4); arch `moon`, `moonBox`, `arch` [x0, y0, x1, y1],
`slope` (32 points); figure `head`, `palm`, `reach`, `shaft` (`p0`, `p1` on its centre line, `width`, `angle` in
degrees from horizontal, `edge` (its lit left edge), `at`).

## `assets/layouts/<leg>.json`

```json
{ "leg": "valley",
  "land": { "focus": [0.55, 0.5], "zoom": 1.0, "planes": {},
            "type": { "text": "WEND", "x0": 0.21, "x1": 0.83, "baseline": 0.64, "after": 0, "weight": 850,
                      "colors": ["#7BAC9C", "#557F69"], "alpha": 1, "haze": 0.12, "hazeColor": "#D8F1F4" } },
  "port": { "focus": [0.64, 0.5], "zoom": 1.0,
            "planes": { "1": { "s": 1.25, "pivot": [0.55, 0.75] },
                        "3": { "view": { "at": [0, 1], "anchor": [0, 1], "w": 0.8 } } },
            "type": { "view": { "x0": 0.04, "x1": 0.96, "baseline": 0.42 }, "after": 0 } } }
```

- `port` applies when the viewport's aspect is < 0.8; otherwise `land`.
- **Cover fit**: `k = max(Vw / Fw, Vh / Fh) * zoom`; the frame is drawn `Fw * k` by `Fh * k`, placed so `focus` lands
  on the viewport centre, then clamped so the frame covers the viewport.
- **A plane in frame space**: its box at rest, scaled by `s` (or `sx`, `sy`) about `pivot` (frame uv at rest; default
  the box centre), then offset by `dx`, `dy` (frame units). **In view space**: `view: { at: [x, y] (viewport
  fractions), anchor: [u, v] (in the plane's box), w | h (fraction of the viewport width | height) }`, the other side
  following the box's aspect. `hide: true` leaves it out; `flip: true` mirrors it in u.
- **The type block**: `x0`, `x1` are the ink extent of the widest line (first glyph's ink to last glyph's ink),
  `baseline` the first line's alphabetic baseline, in frame uv, or in viewport fractions under `view`. The font size
  follows from the width. `lines` breaks the text (each line `leading` x the font size below the last, default 1.0;
  `align` `center` | `left` | `right`, default `center`). `colors` is a vertical gradient from the first line's cap top
  to the last line's baseline; `haze` mixes it toward `hazeColor`; `alpha` multiplies. `after` is the plane it is
  drawn in front of. A `port` type block inherits `text`, `weight`, `colors`, `alpha`, `haze` and `hazeColor` from
  `land`.
- The dawn leg reads `valley.json`; there is no dawn layout.
