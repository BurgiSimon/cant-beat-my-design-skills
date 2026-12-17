# Tine & Gall: build spec

The build contract for the site. Private (build.mjs does not publish `SPEC.md`, `README.md`, `tools/` or `src/`).
`tools/CONCEPT.md` holds the full creative concept (copy ideas, recipes, timings) and the judges' grafts and fixes; where
the two differ, **this file wins**. Read this file whole before touching code.

## 0. What we are making

**Tine & Gall** is a fictional marbling house (founded 1931 by the fictional Ismet Vey, an ebru apprentice from
Üsküdar who came to work beside a bindery). It hand-marbles paper for binders, conservators, libraries, stationers and
framers. Tagline: *Colour floats. Paper remembers.* The visitor's objective: **order a bath** (commission a run of
marbled sheets or marbled book edges) in the finale.

**The site is the bath.** One fixed WebGL canvas behind the whole page is a tray of size (the thickened water marblers
float colour on). Every image is computed live, exactly, from the same operations a marbler performs (Jaffer and Lu's
area-preserving marbling maps: drop, tine, comb, wave, vortex, stroke). Scroll throws colour; scrolling back un-throws
it exactly, because every map is invertible. The pointer is the stylus. A click throws a drop. A hidden press-and-hold
lays a sheet of paper on the water and turns the whole site into the printed, mirrored, dry specimen book.

It is inspired by two award sites, transformed (never copied):
- a portfolio whose background is a one-channel ink sim with a segment brush, a flood-then-drain intro, a
  press-and-hold that re-skins the site behind a glitch, ink that colonises a hovered table row, a fibrous shockwave,
  scrambled mono labels, interruptible hovers (`tweenTo(expo.out)`), frosted glass over the live canvas;
- an editions site whose chapters cross by one transition shader (a noise front, an edge band pushed over 1.0 into a
  threshold-1 bloom), assets burning in through noise islands, a torn paper overlay aligned with DOM cards, a click
  that spreads a line-drawing reveal while one object keeps its colour, scroll as a timeline (one viewport = one
  authored second), a title box whose contents fly to a rail as a staircase, construction lines drawn in SVG.

What it must feel like: a quiet working bench at dusk; exacting, wet, unhurried. A 19th-century specimen book with a
live bath in its plate window. A rigid ruled typographic frame around one living surface. Every move decelerates
(expo family, 0.6-1.5 s); nothing bounces, nothing is springy. Type is never faded: it is clipped, rolled or
scrambled. Colour lives only in the bath (historic pigments); the UI is monochrome plus one rubric red.

## 1. Scope

**Core** (all must ship, polished):
1. Intro: the tray outline draws as the progress bar, the size is poured (a front rising), colour is thrown (the cover
   stone builds itself), the label is laid, the type rises, the counter flies to the header.
2. Cover + six chapters (I-VI), each a plate scrubbed by scroll, with its card of text, its caption, and the sheet
   transition (lay, ghost, lift) between plates; the drying line in the header collects a proof of every plate passed.
3. Stylus: hover wake (elastic, relaxes) and pressed drag (permanent); click throws a drop; ripples.
4. The Pull (press-and-hold): wet to print skin across the whole site, mirrored dry plates, loupe cursor, your sheet
   on the YOURS pin; hold again to re-wet.
5. The finale "Order a bath": form + docket, live bath preview of the configuration, success = a Pull from the button,
   the proof hung, a stamp, a PNG download.
6. Footer: the bath at night (pigments sink, chalk contours), "Back to the first drop" rewinds (plates un-marble).
7. Reduced motion (a still, calm version), phones, no WebGL (CSS fallback), no JavaScript (readable, print skin).

**Stretch** (in this order; each must be complete if started): the master's-hand easter egg and the gall (IV);
the edge dip on the VI index rows; the pigment isolate engraving in I; per-plate lift dialects; audio.

**Cut** (do not build): burnishing, the rinse in Pl. V, raking light in the loupe, carnation/hyacinth variants beyond
one flower, a lab GUI library (lil-gui). Keep it lean.

## 2. Files and ownership

```
tine-and-gall/
  SPEC.md, README.md            private
  index.html                    ASSEMBLED from src/ by tools/assemble.mjs (never edit by hand)
  css/tg.css                    ASSEMBLED from src/css/*.css
  src/page.html                 the shell: head, import map, canvas, frame, header, loader, cursor, <main> includes, footer
  src/sections/NN-name.html     one file per section (00-cover, 10-bath, 20-throw, 30-comb, 40-hand, 50-pull, 60-edge,
                                70-order, 90-night)
  src/css/NN-name.css           00-tokens, 01-base, 02-type, 05-frame, 06-header, 07-cursor, 08-loader, then one per
                                section with the same numbers, 95-calm (reduced motion), 96-nogl, 97-nojs, 98-phone
  js/main.js                    entry: feature detection, boot order, wires modules
  js/core/                      store.js (the one clock), scroll.js (Lenis + ticker), motion.js (hover grammar, clip-rise,
                                combed-straight, scramble), gesture.js (pointer state machine), audio.js, util.js
  js/bath/                      the WebGL engine (section 5): engine.js, ops.js, plates.js, capture.js, glsl/*.js
  js/ui/                        frame.js (rulers, readouts, tray outline, caption), dryline.js (drying line + pins),
                                cursor.js, intro.js, cover.js, bath-i.js, throw.js, comb.js, hand.js, pull.js, edge.js,
                                order.js, night.js, egg.js
  assets/fonts/                 Playfair 2 (roman + italic, variable: opsz 5-1200, wdth 87.5-112.5, wght 300-900),
                                Fragment Mono 400; OFL licences
  assets/img/                   favicon.svg, og.jpg
  vendor/                       three 0.187.0, gsap 3.15.0 (index, core, CSSPlugin, CustomEase, SplitText,
                                ScrollTrigger, Observer, ScrambleTextPlugin, DrawSVGPlugin, Flip), lenis 1.3.30.
                                Generated by tools/vendor.sh. Do not edit.
  tools/                        assemble.mjs, vendor.sh, fonts.sh, shoot.mjs (screenshots), lab.html + lab.js (engine
                                bench), CONCEPT.md, stills for the picker later
```

Import map (in src/page.html, and in tools/lab.html with `../` prefixes):
`"three": "./vendor/three/three.module.js", "gsap": "./vendor/gsap/index.js", "gsap/": "./vendor/gsap/",
"lenis": "./vendor/lenis/lenis.js"`. Import plugins as `import { ScrollTrigger } from "gsap/ScrollTrigger.js"`.

Conventions:
- Plain ES modules, no build step, no TypeScript, no npm dependencies at runtime, nothing from a CDN.
- After editing `src/`, run `node tine-and-gall/tools/assemble.mjs` (or `--watch`).
- Preview with a static server on your own port, never 4321 (another agent may hold it):
  `python3 -m http.server <port> --directory /home/user/cant-beat-my-design-skills/tine-and-gall`
  then `http://localhost:<port>/index.html` or `/tools/lab.html`. `{{VERSION}}` and `{{SITE_URL}}` stay literal in dev;
  that is fine.
- Screenshots: Playwright is preinstalled (`require('playwright')` from a CommonJS file, or `createRequire` in ESM; do
  NOT run `playwright install`). Headless Chromium needs WebGL flags:
  `chromium.launch({ args: ['--ignore-gpu-blocklist','--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'] })`.
  Rendering is software (SwiftShader), so it is slow (a few fps): wait for frames, and judge looks, not speed.
  Look at your own screenshots with the Read tool. Write scratch files to `/tmp/claude-0/s/371419405656/scratchpad/`,
  never into the repo (except the tools named above).
- Comments: short, plain, say why. No commented-out code. No console.log left behind (console.warn for real problems).
- Never commit; the lead does that.
- `window.__tg` is the debug/test hook (section 9): keep it working.

## 3. Art direction

### Colour
Wet skin (default, "the bench"):
| token | value | use |
|---|---|---|
| `--slate` | `#111513` | page, rim, the CSS background (matches the shader's rim) |
| `--slate-2` | `#1A201D` | raised slate |
| `--chalk` | `#ECE6D6` | text on slate |
| `--chalk-dim` | `#9A978C` | secondary text |
| `--hair` | `rgba(236,230,214,.22)` | hairlines |
| `--size` | `#0C1411` | clear size / tray floor (shader) |
| `--caustic` | `#2E4A42` | caustic tint (shader) |
| `--window` | `#F4F1E8` | window reflection tint (shader) |

Print skin (`html[data-skin="print"]`, after the Pull):
| token | value |
|---|---|
| `--paper` | `#EFE7D4` (page) |
| `--card` | `#F6F0E1` (cards) |
| `--ink` | `#221F1A` |
| `--ink-dim` | `#5E574B` |
| `--hair` | `rgba(34,31,26,.28)` |
| `--rubric` | `#A8322A` (Turkey red: plate numerals, pins, the stamp, focus rings, errors; both skins) |

Cards are cream paper in both skins: card paper `#F6F0E1`, ink text `#221F1A`. (On the wet skin the chrome around the
tray is chalk on slate; the cards on the water are paper.)

House pigments (the only saturated colours; numbered like a colour card; index in the shader = number - 1):
`01 Bone #EEE6D2`, `02 Rose madder #C24A5E`, `03 Turkey red #A8322A`, `04 Indigo #263A66`, `05 Prussian #1E5272`,
`06 Verdigris #4E8F7A`, `07 Yellow ochre #C99A3E`, `08 Raw umber #6E5238`, `09 Lamp black #1D1C1A`. Index 15 is
clear size (no pigment: the water shows).

### Type
- **Playfair 2** (`"Playfair"`, variable; roman and italic files) for display and text. Chapter titles: `opsz` 1200
  (or the largest that looks right), wght 400-440, `clamp(56px, 9.5vw, 180px)`, leading 0.88, tracking -0.025em,
  sentence case. The wordmark *Tine & Gall* uses the italic `&` (a beautiful swash). Pattern names (*Gelgit*,
  *Nonpareil*, *Lale*) and plate numerals (*Pl. III*, in rubric) are italic. Body: opsz ~14, 18/27 px (16/25 on phones).
  Set `font-optical-sizing: auto` and override with `font-variation-settings` only where needed.
- **Fragment Mono** 400 for all UI: specs, rulers, readouts, captions, the docket, the cursor helper, buttons.
  10.5-12 px, uppercase, letter-spacing .08em, tabular figures.

### The frame (the viewport is the bench)
- Header 56 px (48 on phones), over the slate rim: left the wordmark + `MARBLERS · SINCE 1931` (mono); centre the
  **drying line** (a hairline catenary ~44vw between two hooks, 7 pins: I-VI and YOURS; a riding % counter); right
  `SOUND`, `PULL` (shown on touch and on keyboard focus only) and a glassine **Order a bath** button. On phones 400 px
  wide and under the wordmark gives way to its italic `&` and PULL moves down to the bench's lip, a 42 px strip of rim
  under the tray (the "Pull a sheet" key, shown there as `PULL` / `RE-WET`, at the strip's right, with the caption as
  one dim line at its left), so the key never covers a card, a field or a button and never has to stand down, the
  drying line runs 200+ px and each pin's tap slot is 24+ px wide (the slots tile the line, none overlapping).
- The **tray**: everything below the header inside a slate rim of 20 px (10 px on phones) and above a 28 px readout
  strip (desktop only). The canvas covers the whole viewport and draws the rim itself; the tray rect is published to
  the engine. Top and left rulers on the rim (1 cm ticks of a 70 x 50 cm tray, long every 5 cm, labels every 10 cm in
  9 px mono; hide labels under 1280 px wide). 12 px crop marks at the tray's outer corners.
- **Readout strip** (bottom rim, desktop): `BATH 12 · AGE 14:02:11 · SIZE 19.4 °C · DROPS 0213 · STYLUS 3.42 M ·
  PL. II STONE`. Age ticks every second since 23:40 last night (local), colon blinks at 0.49 s; size drifts ±0.1;
  drops counts drops on the current plate (recipe ops active + yours); stylus counts metres of pointer travel over the
  water at the tray's real scale (70 cm wide). Pl. II's "order of throwing" card counts each colour's drops from the
  recipe the engine is running for this tray (`recipes.js` `plateDrops`), so its rows add up to DROPS once the plate
  is thrown, on every aspect and after a resize; with no engine it says shares instead (`2 in 5 drops`).
- **Caption**: a glassine label at the tray's bottom-left: pattern, pigments by number, comb pitch, drops.
- **Glassine** (frosted translucent bookbinding paper) for all UI over the bath: `backdrop-filter: blur(22px)
  saturate(.85)`, background `rgba(236,230,214,.10)` wet / `rgba(34,31,26,.06)` print, 1 px hairline border.
- Inside the tray: 12-column grid, 24 px gutters, 64 px margins. Content sits on **sheets** (paper cards painted by the
  shader under transparent DOM boxes) 5 columns wide, alternating recto (cols 8-12) and verso (cols 1-5). At least 55 %
  of the tray is always open water.

### Motion grammar
- Every hover/focus state is a **paused linear timeline** (`ease: "none"`) with labels `off` and `on`; handlers only call
  `tl.tweenTo(label, { duration: 0.9, ease: "expo.out" })`, so interruptions reverse smoothly. Focus plays the same
  timeline as hover.
- Serif headlines **clip-rise**: SplitText lines (`autoSplit`), `clipPath inset(-50% 0 150% 0) → inset(-50% 0 0 0)`,
  `yPercent 110 → 0`, 1.4 s `expo.out`, stagger 0.08. Played once (tweenTo) when the block is 25 % into view, reset on
  leave-back. Not scrubbed.
- Italic pattern names are **combed straight**: chars start at `x = 14*sin(i*0.9)px`, `skewX(10deg)`, clipped from
  below, relax to 0 in 1.2 s `expo.out`, stagger 0.012.
- Mono labels **scramble** from comb marks `|¦‖≈~·` (ScrambleTextPlugin), 0.6-0.9 s, per-element speeds cycling
  `[0.6, 0.4, 0.5, 0.3]`.
- Counters tick as integers (modifiers `Math.round`).
- Text links: chars roll (original to y -100 %, clone from 100 %, stagger 0.025, 1 s), the underline (inline SVG path)
  morphs from straight to a gentle sine (a tine dragged it) and relaxes on leave.
- Lenis: `lerp` off, `duration` chosen from the input: time the first 10 wheel events; faster than 50 events/s
  (trackpad) → `duration 0.15`, else `0.85`, easing `t => Math.min(1, 1.001 - 2 ** (-10 * t))`. Driven by the gsap
  ticker (`gsap.ticker.lagSmoothing(0)`). Touch keeps native scroll. Off under reduced motion.

## 4. Page structure and pacing

Sections (ids are stable; `data-plate` = plate index):

| id | plate | height (desktop) | what scroll does (T in viewports since the section's top reached the viewport top) |
|---|---|---|---|
| `cover` | 0 Battal (stone) | 1.6 vh | T fixed (the intro threw it). 0-0.35 vh: the contents list flies to the drying-line pins as a staircase |
| `bath` (I) | 1 Suminagashi | 2.2 vh | T 0-1.0 rings grow; 1.1-1.6 strokes bend them into wood grain |
| `throw` (II) | 2 Stone | 2.4 vh | T 0-1.2 three bursts; 1.2-1.4 spirit drops |
| `comb` (III) | 3 Gelgit → Nonpareil | 2.6 vh | T 0.1-0.7 gelgit pass; 0.8-1.4 comb pass |
| `hand` (IV) | 4 Hatip + Lale | 2.2 vh | T 0.1-0.5 hatip; 0.6-1.5 two tulips pulled by a ghost needle |
| `pull` (V) | 5 Spanish wave | 2.6 vh | T 0-0.9 the wave builds; 0.9-1.6 the page performs a pull on its own (the plate only) |
| `edge` (VI) | 6 Peacock | max(content, 2.4 vh) | T 0-1.2 peacock; the specimen index table |
| `order` | 7 finale | content | no scrubbing; the configured recipe is thrown on a clock |
| `night` (footer) | 7 | 1.0 vh | uNight 0 → 1 over the last 0.8 vh |

**Transitions.** Every plate boundary is one viewport of scroll. For the boundary into section k:
`P = clamp((scrollY - (top_k - vh)) / vh, 0, 1)` (starts when k's top enters the bottom of the viewport). Each recipe's
ops finish by `T = H - 1.1` so the outgoing plate is complete (and frozen) before it is pulled.
`lay = smoothstep(0.08, 0.46, P)`, `lift = smoothstep(0.54, 0.92, P)`. At `P = 0.5`: the store switches the current
section, the drying line hangs the outgoing proof, the caption and readouts roll. The incoming plate's opening ops bloom
as they are uncovered: `T_next = -0.35 * (1 - lift)` during the transition. `vh` used for these maths updates only
when the viewport **width** changes (phone URL bars never re-time the plates).

Phones (≤ 720 px or coarse pointer): sections are content height (no sticky), `T` is normalised to each section so the
recipe completes within it, transitions keep 1 viewport.

Reduced motion: no scrub; each plate shows its final T; a plate change is a single 400 ms opacity crossfade at
`P = 0.5` (the only fade on the site); no fronts, no bloom, no ripples.

Deep links (`#comb` etc.): no intro; the plate is at its scroll T and the drying line is populated up to it.

Content (write it well; British English; it is a real-feeling house): see `tools/CONCEPT.md` section "sections" for
each chapter's content, the founder's line *"Three drops in one place and the bath knows what you mean."* (the egg
clue), the pigment specs (`04 INDIGO · SPREAD 1.00 · GALL 3 %`), the rake table (pitch 6/9/12/24 mm, brass pins,
70 cm), the edge-marbling text, the index table (Pl. 0-VI + YOURS: pattern, pigments by number, comb pitch, uses, price
from), who we make for, the footer (No. 9 Size Lane, hours Tuesday to Friday 9-17, Saturdays by appointment,
`baths@tineandgall.example`, colophon: Playfair and Fragment Mono; "every image on this site is computed from the same
equations as the craft"; and a line that the house, its people and prices are fictional). Each chapter has a
`<figure>`-style caption describing its plate in words (screen readers and no-JS readers get the picture in words).

## 5. The engine (`js/bath/`)

### 5.1 Overview
One fixed, opaque canvas `#bath-canvas` (z-index -1, full viewport) owned by `engine.js`. three.js r187 is used only as a thin
WebGL2 wrapper: `WebGLRenderer({ antialias: false, alpha: false, depth: false, stencil: false, powerPreference:
"high-performance" })`, `RawShaderMaterial` (GLSL3: `glslVersion: THREE.GLSL3`), one fullscreen triangle, an
`OrthographicCamera(-1, 1, 1, -1, 0, 1)`, `WebGLRenderTarget`s. No scene graph, no post-processing library.

Per frame (driven by the gsap ticker through `bath.frame(timeSec, dtSec)`):
1. **Stylus field** sim (ping-pong, half resolution): 1-4 fixed 1/120 s sub-steps.
2. **Ripples** (ping-pong, quarter resolution): 1-2 steps.
3. **Plate passes** (MRT) for plate A and, during a transition, plate B: re-rendered only when dirty.
4. **Display pass** into an HDR target (HalfFloat) at bath resolution.
5. **Bloom** (lean dual-filter, 5 mips at half resolution, threshold 1.0) and the **composite** to the screen
   (with blue-noise dither, clamp; no tone mapping beyond clamp).

Bath resolution scale: `min(devicePixelRatio, 1.5)` on desktop tier high, 1.0 on medium, 0.75 on low/phones (CSS px
x scale). An FPS monitor (EMA alpha 0.02, checked after 3 s) steps down once per level when under 45 fps: scale, then
bloom off, then edge AA off. Under reduced motion or when nothing changes, render on demand (scroll, input, resize).

### 5.2 Coordinates
- CSS px, viewport origin top-left: `p`.
- **Tray** rect `tray = {x, y, w, h}` in CSS px (published by the frame module through `bath.setTray`). Tray space:
  `q = (p - tray.xy) / tray.h`, so `q.x ∈ [0, aspect]`, `q.y ∈ [0, 1]` top to bottom, `aspect = tray.w / tray.h`.
- Recipes are generated for the current aspect (deterministic seeds per plate) and regenerated only on a width change
  (debounced 150 ms). Resize also clears the stylus field and ripples.

### 5.3 Operations (Jaffer & Lu marbling maps)
`ops.js` defines op types and packing; `plates.js` the recipes. A recipe is an ordered list of ops (oldest first).

Packing: one `DataTexture` `uOps`, `RGBA32F`, NearestFilter, **4 texels per op**, width `4 * 128`, rows:
row 0-6 = plates 0-6, row 7 = finale, row 8 = user ops (live plate), row 9 = YOURS (user ops frozen at the Pull),
row 10 = scratch (egg, previews). Counts in uniforms. Re-upload a row when it changes (`texture.needsUpdate`).

Each op: `t0 = (type, tStart, tDur, clock)`, `t1`, `t2`, `t3` as below. `clock` 0 = the plate's T (scroll viewports),
1 = wall seconds (`uClock`). Activation `a = clamp((now - tStart) / tDur, 0, 1)`; ops with `a <= 0` are skipped.

| type | id | t1 | t2 | t3 | forward map (inverse is used in the walk) |
|---|---|---|---|---|---|
| DROP | 1 | `cx, cy, r, pigment` | | | `P' = C + (P-C) sqrt(1 + r²/|P-C|²)`; disc interior = pigment. Radius `r (1-(1-a)³)` |
| CLEAR | 2 | `cx, cy, r, -` | `fibre` (0/1) | | as DROP, interior = clear size (15). `fibre` 1: the distance is scaled by `1 - 0.06(2·fibre(P)-1)` (the gall) |
| TINE | 3 | `bx, by, alpha, lambda` | `phi, -, -, -` | | line through B, `M = (cos φ, sin φ)`, `N` its normal, `d = |(P-B)·N|`: `P' = P + M α λ/(d+λ)`; strength `α·a` |
| COMB | 4 | `bx, by, alpha, lambda` | `phi, pitch, alternate, tip` | `len, -, -, -` | `d` = distance to the nearest of periodic tines (pitch along N); `alternate` flips the sign on every second tine; `tip` 1: a moving rake tip along M: displacement × `smoothstep(tip+0.08, tip-0.08, s)` with `s = (P-B)·M` and `tip = mix(-0.2, len+0.2, a)`, full strength; `tip` 0: strength `α·a` |
| WAVE | 5 | `ox, oy, amp, freq` | `phi, phase, -, -` | | `P' = P + M A sin(ω (P-O)·N + phase)`; `A·a` |
| VORTEX | 6 | `cx, cy, theta, sigma` | | | rotate about C by `θ·a·exp(-|v|²/σ²)` |
| STROKE | 7 | `ax, ay, bx, by` | `alpha, lambda, -, -` | | finite needle pull from A to B (capsule distance `d` to segment), `M = normalize(B-A)`, moving tip along the segment with `a`: `P' = P + M α λ/(d+λ) · behindTip` |
| SPRINKLE | 8 | `cell, fill, seed, spread` | `slot0..3` | `cum1..3, round` | a whole colour thrown at once (the whisk): one drop per cell of a jittered grid (integer hash, identical on CPU and GPU, slot 14 = no drop), each landing at its own moment within the op (`spread`) and growing to `fill` of its Voronoi cell (corners rounded by `round`·cell), pressing what was there into the shell between its stone and the cell edge (identity at the edge, so the map stays continuous). Inverted exactly per cell |

Inverses in the walk (newest to oldest): DROP/CLEAR/TINE/WAVE/VORTEX invert exactly (`d`, `|v|`, `P·N` are invariant
under their own displacement). COMB-with-tip and STROKE: 2 fixed-point iterations `P ← P' - D(P)`. Clamp α so the
forward map stays monotone (no folding): `α·λ/λ² ... ` i.e. keep `α < λ` per tine for TINE/COMB/STROKE (check in
plates.js, warn if violated).

The walk (GLSL, `glsl/evaluate.js`, used by the plate pass and the display pass's edge strips):
```
// returns pigment index (0-8, 15 = clear), rho (distance inside the hit drop, tray units, 0 at its rim),
// fresh (0..1, how recently the hit drop finished growing)
Hit walk(vec2 q, int row, int count, float T, float clock)   // user ops row is walked first, then the plate row
```
The first drop disc that contains the point wins; if none, the recipe's ground pigment (a uniform per row). For
DROP/CLEAR, when the point is outside the disc: `q = C + v sqrt(1 - r²/|v|²)`.

Budget (honest: with area-preserving drops the mean walk is ~N/2): plate recipes ≤ 96 ops on desktop, ≤ 56 on phones/low
tier; user ops ≤ 40 per plate. Author recipes so the last bursts are few and large.

### 5.4 Plate pass (`glsl/plate.js`) and edge anti-aliasing
Renders one plate into a plate target (MRT `count: 2`, RGBA16F, bath resolution):
- `o0 = (albedo.rgb linear, rho)`, `o1 = (idx/15, fresh, edge, clearCoverage)`.
- Per pixel: `q` from `p`; **stylus offset** `q += E(p) + D(p)` (sampled from the stylus field, linear); if the pixel is
  dry (print skin / inside a pull front) mirror `q.x = aspect - q.x`; inside the loupe circle (print skin only)
  `q = qLoupe + (q - qLoupe) / 2.5` (exact magnification, crisp at any zoom); then `walk`.
- Edge AA: after the walk (uniform control flow), if `fwidth(float(idx)) > 0` take 3 more rotated-grid sub-samples
  (offsets ±0.25/±0.375 px), average albedo over the non-clear samples, `clearCoverage` = clear fraction, `edge = 1`.
- Dirty flags: re-render when T changed, stylus moving or relaxing (`|E|` max > tiny), user drops growing, palette
  lerping, loupe moving, a front that changes mirroring is running, resize. Otherwise reuse the target.
- Plate B (incoming) is evaluated only where the lift mask > 0 (compute the front first; output ground elsewhere).
  Plate A is frozen during a transition (not re-rendered): the ghost and curl sample its target.

### 5.5 Stylus field (`glsl/stylus.js`)
Ping-pong `RGBA16F` (use `RGBA32F` if `EXT_color_buffer_float` + float linear is available) at half CSS resolution of
the tray: `RG = D` (permanent, from pressed drags), `BA = E` (elastic, from hover; relaxes with a half-life of 0.8 s).
Both are **backward offsets in tray units**: screen point `p` shows recipe point `p + E + D`.
Per sub-step (fixed 1/120 s, ≤ 4 per frame, pointer interpolated along the segment between frames):
- push `δ(p) = (b - a) · depth · λ/(dist + λ) · (1 - smoothstep(0.6R, R, dist))`, `dist` = distance to the segment ab
  (tray units). Hover: `λ 0.010, R 0.09, depth 0.55` into E. Pressed drag: `λ 0.016, R 0.14, depth 1.0` into D.
  `|δ|` clamped to 0.03 per sub-step; moves under 0.5 CSS px ignored; skip resampling where `δ = 0`.
- advect: `q2 = p - δ(p)`; `X'(p) = X(q2) - δ(p)` for the channel being pushed (the other channel is also read at q2).
- relax E: `E *= exp(-dt · ln2 / 0.8)`; plus a very slow curl drift (amplitude ~0.0006 tray units, from noise) so the
  water breathes when idle (reset at lift).
- Clear at lift, on resize, on SKIM, on re-wet.

User **drops** are not painted into the field: they are ops in row 8 (recipe space, wall clock), so they stay exact and
are carried by later stirring. When a drop is thrown at CSS point c, its recipe-space centre is `c_q + D(c_q)` (read
the one texel of D under c with a synchronous `readRenderTargetPixels`; if float readback is unavailable use 0). E is
not included (the drop settles as the water relaxes). Radius grows over 0.45 s (`expo.out` via `a`); pigments cycle
through the live plate's palette.

### 5.6 Ripples (`glsl/ripple.js`)
Ping-pong `RG16F` (h, h_prev) at quarter resolution: `h' = (2h - h_prev + 0.18·lap(h)) · damping`, damping 0.986
(0.95 while a sheet is charging). Sources (uniform arrays): stylus wake `-0.015·speed·gauss(6 px)`, each landing drop a
ring impulse 0.08 at its radius for 2 frames, pulses `uPulses[4] = (x, y, t0, strength)` (the Pull 0.3, gall rings,
the settling after a lift). Ripples never move pigment; they bend the window reflection, refract the floor seen through
clear size and feed meniscus glints.

### 5.7 Display pass (`glsl/display.js`) → HDR
For each pixel:
1. **Outside the tray**: the slate rim `#111513` with a faint fibre texture and a 1 px inner bevel shadow.
2. **The bath (wet finish)**:
   - `albedo` from plate A (or B behind the lift front).
   - pooling: `albedo *= 1 - 0.22·exp(-rho/0.0028)` (pigment pools at every drop's rim; the signature look).
   - granulation `albedo *= 1 + 0.05·(hash(p/1.5) - 0.5)`.
   - normal from ripples (+ a small rim ridge from `rho`); the **north window**: `R = reflect(-Z, N)`,
     `w = R.xy/(R.z+1)·1.6 + uWindow` (pointer parallax ±0.04), soft box `(0.32, 0.22)` minus two mullions; tint
     `#F4F1E8` · 0.28; a second soft warm lobe (the bench lamp, 2700 K) at low gain.
   - 1 px rim highlight on the side of each boundary facing the window (from the edge flag and the rho gradient).
   - **fresh-drop meniscus**: `+ vec3(1, .97, .9) · 2.6 · exp(-rho/0.0018) · fresh` (HDR, blooms); **beads**:
     inside rim bands, `bead = rim · smoothstep(.64, .72, noise(uv·7 + t·.02)) · spec`, pushed ×8-×20 (glints).
   - clear size (idx 15 / clearCoverage): floor `#0C1411`, caustics (3 warped abs-sin layers, ~0.07 scale, tint
     `#2E4A42`), a 1 cm floor grid at 5 %, refracted by `N.xy·0.01`.
3. **Sheets** (DOM cards, `uSheets[8]` rects in CSS px + `uSheetWick[8]`): rounded-rect SDF (radius 2 px) with a
   3-4 px fibre deckle, a 6 px soft shadow on the bath, paper `#F6F0E1` with fibres; **wicking**: within depth w of the
   edge (2-4 px, fibre-jittered; deepening to 24 px along the bottom edge under the cursor when hovered) the bath colour
   sampled just outside the edge stains the paper by `exp(-depth/w)`; keep stains out of a 24 px text inset. Sheets
   can be "laid" by a mini front inside their own rect (`uSheetLay[8]`, 0..1) when they enter.
4. **Fronts** (section 5.8): lay, ghost, lift, curl, meniscus line + beads, shadow, dialect.
5. **Dry finish** (print skin, `uWet` 0, per-pixel pull mask): `col = paper(#EFE7D4) · mix(1, albedo/paper, 0.94)`,
   pigments 6 % lighter, laid lines every 1 mm at 3 %, chain lines every 25 mm at 5 %, fibres 4 %, 2 % cockle, a deckle
   edge along the tray border, no bloom, no window, no ripples. Loupe ring: inside it the plate is magnified (5.4) and
   the paper fibre gets a 3 % emboss.
6. **Isolate** (I): `uIsolate = (pigment, cx, cy, progress)`: behind a radial front every other pigment becomes a
   copperplate engraving on `#F2EDDF` (boundary lines from the edge flag + hatching whose density follows the pigment's
   darkness, spacing 1/140 tray, angle idx·37°, cross-hatched above darkness 0.6); the chosen pigment stays wet and
   coloured; bloom off inside. `uOutline = (pigment, pulse)`: 1 px rubric outline around every region of that pigment.
7. **Edge strips** (VI, `uRows[8]`, `uRowPlate[8]`, `uRowDip[8]`): a 14 px fore-edge under each row's baseline (page
   lines every 2 px at 8 %); a dipped row shows its plate (walk at final T, y compressed ×3, ≤ 48 ops) revealed by a
   front `θ = |x-x0|/w·0.8 + (bottom-y)/h·0.4 + 0.08·fibre`.
8. **Night** (`uNight`): pigments sink into slate, boundaries survive as chalk lines `#D9D4C3` at 35 %, the window
   dims and a single warm lamp reflection replaces it.

All shading clamps pigment colour to ≤ 0.98 so only deliberate rims exceed 1.0 (bloom threshold).

### 5.8 One transition language: the sheet (`glsl/common.js`)
```
// mask 0..1 behind the front (anti-aliased), rim 0..1 on it
vec2 front(float theta, float p, float w) {
  float e = p * (1. + 2. * w) - w - theta;
  float aa = fwidth(e) * 1.5;
  return vec2(smoothstep(-aa, aa, e), exp(-pow(e / (w * .18), 2.)));
}
```
Default theta for a plate change (laid from the tray's left edge, crawling slowly even when scroll is parked):
`θ = dot(uv, normalize(vec2(.88,.12)))·.86 + .06·(uv.y-.5)² + .16·(fbm(uv·2.5 + t·.03) - .5) + .05·(fibre(uv·1.7) - .5)`.
**Dialects** (stretch; one extra theta term for the lift into each plate): into I concentric rings; into II drop
islands (from the incoming recipe's own rho); into III comb teeth `+0.04·tri(x/pitch)`; into IV a needle curve; into V a
sine; into VI peacock; the finale a straight skim.

A plate change = **LAY → GHOST → LIFT**:
1. **LAY** (`P 0.08-0.46`): a wet front; ahead of it the descending sheet's shadow (`col *= 1 - 0.25·smoothstep(0.12,
   0, -e)`); on it the meniscus (rim ×3.2 into HDR + beads, 0.006 refraction of the bath along ∇θ); behind it the
   sheet's wet back: `#D9D2BE` mixed 50 % with the **ghost** of plate A (2-4 taps jittered ±3 px along the fibre
   direction, desaturated 40 %, darkest just behind the front).
2. **GHOST** (`P 0.46-0.54`): the tray is covered; at `P = 0.5` the store switches sections and the outgoing plate is
   captured dry and mirrored at 320×240 for the drying line (async readback).
3. **LIFT** (`P 0.54-0.92`): a peel front with the same θ; behind it plate B (its opening ops bloom as uncovered);
   at the front the **curl band** (0.045 wide): the sheet's underside, i.e. the outgoing print mirrored, foreshortened
   (`x_m = x_front + (1 - cos(u·π/2))·0.12`), dry-shaded, × `0.72 + 0.28·sin(u·π)` for cylinder light, casting a soft
   shadow on the new bath (offset 0.03 toward lower right, 0.35). A counter-zoom: plate A 0.97 about the front, plate B
   1.03 → 1. When lift = 1: clear the stylus field and ripples, fire a settling ripple along the left edge.
   At the moment the sheet leaves the water push one bead to ~×30 for 0.3 s at the corner where it leaves.

The same `front()` also: pours the size (intro, `θ = 1 - y`), skims (`θ = y`), lays the radial Pull
(`θ = |p - press| / maxCornerDist + 0.05·fibre + 0.08·fbm`), isolates (radial from the swatch), dips book edges, clears
with gall (a CLEAR op; its meniscus ring refracts 0.012 and blooms), lays sheets, lays the finale proof. In print skin
every front is dry: no meniscus, no bloom; a paper-edge highlight +0.12 and shadow -0.2; the wet back becomes a blank
verso with 12 % show-through (a leaf turning).

### 5.9 Recipes (`plates.js`)
Seeded (`mulberry32`), Poisson-disc (Bridson) per colour with spacing ≥ 1.6r, generated for the aspect. See
`tools/CONCEPT.md` (sections) for each plate's recipe. Palettes:
- 0 Battal (cover): ground clear size; three SPRINKLEs (cell ≈ 72 px of tray height, .055-.13): Indigo over every
  cell, closing into one film (T 0-.42), Turkey red into every cell (.4-.9) pressing it into hairline veins, then the
  largest, Ochre 42 % / Indigo 16 % of their cells (.86-1.32), pressing the red into crescents and rims; four slow and
  short waves settle it; 12 Bone spirit eyes (1.36-1.5), each landing well inside a stone: a thin pale film of the
  stone's own colour, a shade deeper at its rim, flat (no shadow, no dome). Clock: the intro's wall clock
  (3.2 s → T 0 ... 4.9 s → T 1.7), then frozen.
- 1 Suminagashi: ground clear size; three centres × 14 alternating Indigo / clear / Lamp black / clear (r .022 steps),
  T 0-1.0; two long gentle STROKEs (α .06... keep α < λ) and one WAVE (A .02) at T 1.1-1.6.
- 2 Stone: ground Bone; SPRINKLEs: Prussian over every cell (T -.36 to -.04, open under the lifting sheet), Rose into
  every cell (0-.5), Ochre the largest on 56 % of cells (.55-1.05); settling waves; 16 Bone spirit eyes (1.12-1.26),
  as on the cover.
- 3 Gelgit → Nonpareil: a stone at T < 0 (Indigo ground, Bone, Turkey red, Ochre); alternating COMB horizontal
  (pitch .06, α .10, λ .025, tip) T .1-.7; fine COMB vertical (pitch .011, α .035, λ .004... respect α < λ) T .8-1.4.
- 4 Hatip + Lale: Bone ground, fine Verdigris stone at T < 0; three hatip sites (nested Rose .06, Bone .045, Turkey red
  .03, Bone .012) T .1-.5; two tulips T .4-.95: the stem first (a Verdigris drop pressed into a slim line between two Bone
  drops) with two Verdigris leaves swept out of its foot, then the cup thrown just above the stem's head (3 nested
  drops) drawn up by one STROKE wider than the cup (so the cup rises whole, rounded, and takes the stem into its foot)
  and pointed by three needles (sides from the shoulders, the middle longest). In a landscape tray
  every motif off the centre line has a twin at its mirror place (A − x, at the same height), so the mirrored print
  shows flowers clear of the cards too; each twin lies under the chapter's cards on the water (each hatip under them
  on the print). The strip between the chapter's card and the quote card (about 0.18 of the tray tall) sweeps up the
  tray from T .78 to 1.6, so everything under the cards passes through it; a hatip opens to about 2.9 R tall, so the
  landscape hatips are small (R .042) and end where the strip passes them whole: the high pair at 0.27 of the tray
  (in the strip at T 1.4), the low pair at 0.5 (at T 1.2), with water to both edges at 16:10 (1440×900, 1280×800).
  Nothing ends below 0.6: the chapter's card is pinned there while the reader reads. A hatip is cut by a card's
  edge only while that edge crosses it, and the strip is empty at T .78 and 1.0. The ground's Umber and Verdigris
  specks are thrown clear of the tulips' paths, in the hand chapter's landscape tray only on the open side of the
  cards (so on the water nothing else passes through the strip; on the print the open side's specks do, mirrored),
  and in the finale clear of its column. A low tier's op budget thins the ground's specks, never the motifs' drops
  (the smallest of all: without them a tulip loses a leaf, or its stem and leaves, and a hatip its eye), so a
  landscape phone's Pl. IV runs over the budget (82 ops of 128).
- 5 Spanish wave: Prussian ground, Ochre/Bone stone, WAVE (A .035, ω 2π·6) and a fine horizontal comb.
- 6 Peacock: Lamp black ground; Verdigris/Ochre/Rose/Bone stone; gelgit H T 0-.3, gelgit V .3-.6, fine comb .6-.9, WAVE
  tuned to the comb pitch .9-1.2.
- 7 Finale: built from the order form's choices (plate base, pigments in order, scale ×0.75/1/1.35), thrown on a clock
  in 2.4 s after a skim. On Pl. IV in a landscape tray the motifs are one column (hatip, tulip, hatip, and its twin)
  centred both ways in the band between the order's cards, with at least 0.4 R of water to the cards and the rims
  (smaller where the band is short), the foot's hatips thrown after the tulips; each motif is either clear of the
  night card's edges by at least 0.4 R or wholly under the card: its top edge (where it will stand in the footer,
  anywhere from there up to `rise` higher, as booking may make the card taller) and, given its height, its foot. On a
  phone the finale's tulips aim their stems as the column does (the stem drop thrown wherever it must be to stand
  under its cup), and its specks are kept off the tulips. A throw starts at the first frame drawn after `setFinale`.
  The landscape Pl. IV twin's head and tulip lie under the order's form card, but the card's top edge (0.45 of the
  viewport down as the chapter opens) would cut across them, so they are held under the card: each is thrown as the
  card's top passes above it with 0.4 R to spare (keyed to the card's place, not the clock, over 0.35 of the tray's
  height of scroll) and taken off again as it comes back down. They are older in the walk than the specks and the band's
  column (`ord`), so throwing them moves nothing that shows but the rims of the ground's own stones; the recipe, its
  deal of pigments and the docket stay in throwing order. A print, the proof and captures always show them whole.
Where the concept's numbers fold the map (α ≥ λ), reduce α. **Beauty is the bar**: tune every plate until it looks like
a real marbled paper at rest and mid-scrub, at 16:10 and 9:19.5. Use the lab.

### 5.10 Captures (`capture.js`)
`bath.capture({ plate, T, dry: true, mirrored: true, width, height, withUser })` renders the plate (with the stylus
field if asked) in the dry finish into an offscreen target and reads it back asynchronously
(`renderer.readRenderTargetPixelsAsync` if present, else PIXEL_PACK_BUFFER + fenceSync), flipping Y, into a 2D canvas.
Used for drying-line proofs (320×240), the YOURS sheet, the finale proof (960×720 on screen) and the download
(2048×1536 PNG, `tine-and-gall-bath-NNNN.png`). Never read back during a programmatic glide or fast scroll.

### 5.11 The engine API (`engine.js` exports `createBath(canvas, { tier, calm })`)
Everything the rest of the site may call. Unknown calls must not exist; if you need more, add it here (and say so).
```
bath.ready                         Promise, resolves after the first successful frame (then html gets .gl-live)
bath.frame(t, dt)                  called by the ticker every frame
bath.resize()                      reads window size, DPR, recomputes targets (debounced by caller)
bath.setTray({x,y,w,h})            CSS px
bath.setScroll({a, Ta, b, Tb, P, dialect, cut})   per frame from the store: plate ids, their T, transition progress;
                                   cut: true = instant change (reduced motion / programmatic jump: crossfade 0.6 s)
bath.setSheets([{x,y,w,h, lay, wick, hover:[x,y]|null}])  ≤ 8, CSS px viewport coords, per frame
bath.setRows([{x,y,w,h, plate, dip:{x0, rise, spread, settled}}])  ≤ 8 (VI)
bath.pointer({x, y, down, inside, t})   every pointer event over the tray layer (CSS px)
bath.throwDrop(x, y, opts)         → op id; opts {pigment, r (CSS px), grow 0.45}
bath.userOps                       read-only array (the op log), for the docket/YOURS caption
bath.runFront(kind, opts)          → Promise: 'pour' | 'skim' | 'pull' | 'rewet' | 'gall' | 'isolate' | 'label' | 'proof'
                                   opts: {x, y, duration, ease, sheetIndex, pigment}
bath.charge(v)                     0..1 while a hold charges (shadow contracts to the hand, ripples still, window dims)
bath.setSkin(wet)                  0..1 master value: 1 bath, 0 print (also used by the finale preview toggle)
bath.setLoupe({x, y, r, on})
bath.setIsolate({pigment, x, y, progress}) / bath.setOutline({pigment, pulse})
bath.setNight(v)
bath.setPalette(plateId, [pigments...], lerpSec)   / bath.setFinale({base, pigments, scale, safe, recompose})
                                   (finale recipe; safe: the CSS px band between the order's cards, safe.night the
                                   night card's { x, y, w } as it will stand in the footer, optionally h and rise
                                   (how much taller booking makes it, upwards); recompose: true re-lays the same
                                   bath into a new band on a resize instead of throwing it again; a throw starts at
                                   the next frame's time; ops a recipe holds under the form card, op.underCard, are
                                   keyed to that card's top as setSheets reports it: the sheet whose right edge is
                                   safe.x)
bath.setIntro({outline, pour, clock})              intro drivers
bath.resetUser()                   clears user ops (row 8) and the stylus field
bath.freezeYours()                 copies user ops + stylus field into YOURS (row 9 + a saved field target)
bath.capture(opts)                 → Promise<HTMLCanvasElement>; opts.region {x,y,w,h} (CSS px): a 1:1 crop of the
                                   tray at the screen's pixel ratio (2 at most), for thumbnails
bath.hand('lale', {x, y, side, heart, delay}) → {ids, steps, end, R} | null   the egg: the founder finishes the
                                   visitor's drops into a tulip (user ops); steps is the ghost needle's script
bath.undo(ids, {duration})         → Promise: user ops run backwards to nothing, exactly, and are forgotten
                                   (runFront('rewet', {wet: true}) re-blooms a bath that is still wet: the egg's gall)
bath.pigmentAt(x, y)               CPU evaluation (ops.js mirror of the walk) → pigment index under a CSS point
bath.stats                         {fps, tier, drops, ops}
bath.dispose()
```

### 5.12 Lab (`tools/lab.html` + `tools/lab.js`, private)
A bench page that mounts the engine full-screen without the site: keys/URL params choose the plate (`?plate=3`), T
(`?T=0.8` or a slider), the aspect (`?w=1440&h=900`), dry/wet, a transition (`?from=2&to=3&P=0.3`), the stylus, a
round-trip error heatmap for COMB-with-tip/STROKE inverses (reject > 0.25 px), and a thumbnail grid of every plate at
rest. Used for tuning and for screenshots.

## 6. DOM modules (`js/core`, `js/ui`)

### 6.1 Boot (`js/main.js`)
1. Before CSS paints (inline script in page.html): `html.no-js → .js`; `.calm` if reduced motion (or `?calm`);
   `.board` on a first visit in this tab (sessionStorage `tg:intro`), unless a deep link; a safety timer shows the page
   without the intro after 8 s if scripts never get there.
2. Feature detect WebGL2 (create the context once; on failure `html.no-gl`), tier (`?q=high|medium|low`, coarse
   pointer/small screen → low), calm.
3. Start the store, scroll (Lenis), motion, gesture, frame, dryline, cursor; create the bath (`createBath`); on
   `bath.ready` add `html.gl-live` (cards turn transparent only then).
4. Run the intro (6.5) or the repeat/deep-link variants.

### 6.2 Store (`js/core/store.js`): the one clock
Each ticker frame, before `bath.frame`: read Lenis' animated scroll, compute the current section, `P`, each plate's
`T`, the skin value, and push them with `bath.setScroll`; recompute sheet and row rects from cached offsets (no layout
reads per frame except ≤ 2 sticky cards) and push them; emit events: `section` (at `P = 0.5`), `skin`, `resize`,
`plateDone`. Exposes `store.state` (read-only) and `store.on/off`.

### 6.3 Gesture (`js/core/gesture.js`): one pointer state machine on the tray layer
Anything that is not a sheet, link, button, input, label or `[role=button]`.
- release < 180 ms and < 6 px: **click** → throw a drop. Three clicks within 1.2 s and 24 px → the egg (stretch).
- movement > 6 px before commit: **drag** (pressed stylus); the charge reverses.
- still ≥ 180 ms: **charge**: a paused tween `lay 0 → 1`, 1.0 s `power2.inOut`, `bath.charge(lay)`; **commit** at
  `lay ≥ 0.72` (~0.62 s after the press) → `pull.js` runs the Pull. Release before commit: reverse.
- `html.is-laying` sets `user-select: none` while charging.
- Touch: tap = drop; horizontal drag (|dx| > 1.4|dy| after 8 px) = stylus, else native scroll (`touch-action: pan-y`);
  long-press 450 ms then the charge (show the charge ring from 200 ms); suppress callout/context menu on the tray
  layer only; the PULL pill toggles the skin.
- Keyboard: the tray region is focusable (`tabindex=0`, `aria-label="The bath"`); Space held = charge; Enter = a drop
  at the centre; a visually hidden "Pull a sheet" button appears on `:focus-visible`.

### 6.4 Cursor (`js/ui/cursor.js`)
Over the water the system cursor is hidden; a **stylus needle** (SVG: a 1 px line 22 px long + a 4 px tip ring) follows
(position lerp 0.35, rotating toward motion, angle lerp 0.15, tilting 8° more while pressed). Over interactive elements
it retracts into a 26 px hairline ring. A 6 px dot in the next drop's pigment sits in the ring. While charging, the ring
closes from 64 px to 10 px with a riding mono `LAYING 0-100`. In print skin it is the **loupe** (90 px circle, hairline
ring, riding `×2.5`). After 1.4 s idle the helper words `STIR`, `DROP`, `HOLD` scramble in 3 slots with offset
rhythms; any move hides them in 0.2 s; retired after the first Pull. No custom cursor on touch.

### 6.5 Intro (`js/ui/intro.js`), first visit (~6.2 s to interactive)
- 0.0 s: slate; centred mono `PREPARING THE SIZE` scrambles in. The canvas draws the dry tray (zinc `#0F1613`, sharp
  1 cm grid, no reflection).
- 0.0-1.6 s: the tray outline (SVG rect hugging the tray, `pathLength=1`) draws clockwise from the top-left as the
  progress bar (`CustomEase "M0,0 C0.12,0.22 0.7,0.98 1,1"`), a % counter riding the drawing head (0 → 80), crop marks
  pop as it passes each corner; holds at 80 % until fonts, shaders and recipes are ready.
- 1.6-2.2 s: 80 → 100 (0.6 s expo.inOut); ruler ticks run along the rims (4 ms stagger); labels scramble in.
- 2.2-3.2 s: **pouring the size**: a front rising from the bottom (1.0 s power2.inOut, meniscus ×3, blooms); behind
  it the wet bath (window reflection slides in, caustics start).
- 3.2-4.9 s: **throwing colour**: the cover recipe's T driven by the intro clock (bursts: Bone ground, Indigo, Ochre,
  Turkey red + Bone spirit), each drop with a fresh glint and a ripple ring; ~130 glints in 1.7 s.
- 4.9-5.7 s: the label clips away; the % counter flies (Flip, 0.9 s expo.inOut) into the header and becomes the drying
  line's riding counter; the line draws from the left, pins drop in (30 ms stagger).
- 5.0-5.6 s: the cover label sheet is laid (a dry front across its rect, 0.6 s expo.out).
- 5.3-6.2 s: `Tine & Gall` clip-rises; the italic subtitle is combed straight; the contents list cascades (75 ms
  stagger, dotted leaders draw to the numerals); the CTA scales X in from the right; readouts scramble in.
- 6.2 s: Lenis starts, the stylus goes live, the cursor helper arms.
Repeat visit (sessionStorage): outline 0.6 s, no pour, one 0.9 s sprinkle, type 1.0 s; interactive at 2.4 s.

### 6.6 Drying line (`js/ui/dryline.js`)
A hairline catenary (SVG path) between two hooks; 7 pins (I-VI, YOURS). When a plate is passed (store `section` event
at P = 0.5) its 320×240 proof (2D canvas from `bath.capture`) is clipped by a small sheet (~34×26 px) that drops onto
its pin with a swing (rotation keyframes 0, 5, -3, 1.5, 0 deg over 1.2 s). Hover/focus: the sheet swings, its numeral
rolls, a glassine tooltip `Pl. II Stone · pulled 14:02 · 112 drops`; click jumps (Lenis 1.2 s expo.out, programmatic:
the bath cuts to the target plate behind a single 0.6 s lift). The riding % counter follows page progress.
The cover's contents list flies up into the pins as a staircase in the first 0.35 vh (Flip, 20 ms stagger, 0.6 s
`cubic-bezier(.72,.16,.19,.96)`).

### 6.7 The Pull (`js/ui/pull.js`)
Commit (from the gesture): ripple impulse 0.3 at the press point; radial wet front (`runFront('pull')`, 0.55 s
expo.out, meniscus ×3.2, beads); then a linear peel from the tray edge farthest from the press point (0.7 s
power2.inOut) with the curl band; behind it the plates are dry and mirrored. In the lift front's wake the DOM turns:
`html[data-skin="print"]`, CSS variables tween over 0.7 s, each label starting when the front passes its x
(`delay = x/vw · duration`), mono labels and pins roll over (rotateX 0 → -90 → 0 with the swap). At 1.3 s: the
composition is captured dry and mirrored (320×240) and hung on YOURS with a red pin; `bath.freezeYours()`.
In print skin: plates scroll as dry proofs, the cursor is the loupe, clicks do nothing on the water (a triple-click
scrambles `YOU CAN'T DRAW ON A DRY SHEET.` by the loupe), transitions are leaf turns, the footer night is a closed book
(cream fading to raw umber, chalk veins in ink), the HOLD helper is retired. Hold again = **re-wet** (a radial wet
front dissolves the print back into the bath; stylus cleared; the plate re-blooms over 0.9 s). Not persisted.
Pl. V shows a pull performed by the page itself, but **only inside the tray**: the chrome, cursor and sound stay wet,
and the card's clue stays a clue ("the sheet goes down from one edge, and the hands stay still").

### 6.8 Finale (`js/ui/order.js`): "Order a bath"
The form on a large sheet (cols 1-6), numbered specimen-book fields (see `tools/CONCEPT.md` objective): 1 Plate (radio
cards with live proof thumbnails, Pl. 0-VI + Yours if pulled), 2 Pigments (9 chips, pick 3-5, order matters, reorder
with up/down buttons, Flip 0.5 s), 3 Scale (Fine/Medium/Bold), 4 Paper (Laid 90 g/m² €18 a sheet, Wove 120 g/m² €22,
Cotton 180 g/m² €29) + "Preview the print" toggle (`bath.setSkin`), 5 Use (Endpapers, Covers, Book edges €12 per book
block, Wrapping, Framing), 6 Quantity (6/12/24/50 + stepper, min 6), 7 You (name, email required, press or studio,
country, notes 280 chars, required checkbox "Send me the proof and nothing else"). The docket (cols 9-12, sticky,
perforated top edge via CSS mask): BATH NO. (4-digit hash of the choices), PLATE, PIGMENTS in order, PAPER, USE, QTY,
TOTAL (integer counter), PULL DAY (the first Thursday ≥ 10 days ahead, "Thursday 7 January 2027"), and a prediction
line generated from the recipe ("04 Indigo will read as hairline veins under 07 Ochre stones"). Lines re-scramble when
a value changes. No-paint: the stylus and drops are disabled under the form sheet and the docket.
Submit "Pull the proof": native constraints + mono rubric messages under each field, focus to the first error. Success:
a Pull from the button's position, the proof (960×720 capture) hangs mid-viewport on the drying line held by a red pin
(no gall after it: the bath is a dry print by then, and a clearing would shove the flowers out of the gap between the
cards; the bath is re-laid into the gap as the cards stand after the docket grows, before the pull), a `PULLED` stamp (SVG, feTurbulence-roughened edge, scale 1.4 → 1,
rotate -6°, 0.35 s expo.out), the copy "Pulled. Bath No. 1217 is booked for Thursday 7 January 2027. Your proof is a
mirror image, as every print is; the run will look like its siblings, not its twin.", buttons "Download the proof"
(2048×1536 PNG) and "Start another bath". aria-live announces it. Saved in localStorage (`tg:order`); on a later
visit the header shows `BATH 1217 BOOKED`. The form has no action; without JS its button is gone (disabled in the
markup, enabled by `order.js`) and a `<noscript>` line says to write the order to `mailto:baths@tineandgall.example`.

### 6.9 Night (`js/ui/night.js`)
`bath.setNight` scrubbed over the footer's last 0.8 vh. "Back to the first drop": Lenis scrollTo top 1.8 s expo.inOut;
plates visibly un-marble in fast reverse (transitions use simplified fronts, captures skipped during the glide).

### 6.10 Audio (`js/core/audio.js`, stretch)
Off by default; `SOUND` toggle, remembered (localStorage `tg:sound`; never restored under reduced motion), and the
context starts only after a user gesture and sleeps while the tab is hidden. All synthesised (WebAudio, no files),
averaging under -18 dBFS. Master gain 0.5 → one DynamicsCompressor. Drop plip (sine 900 → 280 Hz
70 ms + a 2 kHz noise click, ±3 semitones, ≤ 24/s), stylus (noise → 520 Hz bandpass, gain ∝ speed), pour (pink noise,
lowpass 300 → 1400 Hz over 1 s), lay (a 250 ms thump + a 120 ms shhh), peel (Poisson crackle 600 ms), gall (sine
1200 → 300 Hz with 9 Hz tremolo), pins (a 30 ms wooden tock). Print skin swaps water for paper sounds.

### 6.11 The egg (`js/ui/egg.js`, stretch)
Three drops in one place (a triple click or tap through `createGesture({onTriple})`, or Enter three times on the
focused tray) call the founder's hand: a ghost needle signed `I.V. 1931` comes in from the nearest tray edge and draws
a tulip into the visitor's own drops with `bath.hand('lale')` (user ops, so it stirs and prints like anything else).
The cycle (sessionStorage `tg:egg`): a tulip, a mirrored tulip with a Rose heart, then the gall
(`runFront('gall')` past the far corner, a 1.5 s rest, `runFront('rewet', {wet: true})`). A caption chip scrambles in
beside the flower, on open water. Escape takes the last flower or the gall back exactly (`bath.undo`). The needle and
caption take no pointer and keep to the water; a page turn, a Pull or losing the bath sends the hand away. Off without
the bath and over a print (the dry-sheet line instead); under reduced motion the flower is complete at once, no needle.

## 7. Fallbacks
- **Reduced motion** (`html.calm`): section 4's still version; Lenis off; no intro animation (0.4 s crossfade from
  slate); no scrambles or reveals (text static); no ripples, window wobble, stylus deformation, cursor helper, swings;
  user-triggered things (a drop, the Pull, isolate, a dip) appear instantly; render on demand.
- **No WebGL** (`html.no-gl`): the tray gets a CSS marbling fallback (layered repeating-radial-gradients: suminagashi
  rings in Indigo, Bone and Rose round three centres on slate); cards get cream backgrounds and an SVG-mask deckle; the
  drying line shows numerals only; the Pull and the egg are disabled; the finale works with a typographic success.
- **No JavaScript** (`html.no-js`): semantic HTML in reading order, the print skin (cream and ink), the CSS ring
  fallback, the order form reads in full with a line to write the order by mail (a link, not a form action), anchor
  links reach the chapters.
- **Cards** keep a cream CSS background until `html.gl-live` (after the first successful GL frame); a lost context
  removes `gl-live` and falls back.

## 8. Quality bars
- Phones (390×844, 360×740, landscape 844×390) and desktops (1280-2560 wide) have no horizontal overflow; text never
  sits on open water without a sheet or glassine under it.
- Contrast ≥ 4.5:1 for all text in both skins (chalk on slate, ink on cream, labels on glassine).
- Keyboard: every control reachable; visible focus (2 px rubric or chalk outline, offset 3 px); every hover timeline
  also plays on focus.
- Performance: one WebGL context; the plate walk only when dirty; idle frames are cheap (display + ripples); no layout
  reads per frame beyond ≤ 2 sticky cards; no long tasks > 50 ms after the intro on a mid laptop.
- Zero console errors or warnings in a normal visit.
- Beauty: every plate must look like a real marbled paper (crisp veins, pooled rims, a wet surface with a window in it)
  at rest and mid-scrub; transitions must feel like a sheet meeting water, not a wipe.

## 9. Test hook (`window.__tg`)
```
__tg.ready          Promise (intro finished or skipped)
__tg.store          the store
__tg.bath           the engine
__tg.goto(id, p)    jump without glide to section id at progress p (0..1 of its height), bath snapped, intro skipped
__tg.settled()      Promise: resolves after 2 rendered frames with no pending plate re-render
__tg.skipIntro()
```
`tools/shoot.mjs` (screenshots) uses these: `--at comb:0.5`, `--y`, `--w/--h/--dpr`, `--mobile`, `--calm`, `--nogl`,
`--hover sel`, `--click sel`, `--wait ms`, `--series`, `--intro` (do not skip), `--out`.
