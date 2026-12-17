# Tine & Gall

The website of **Tine & Gall**, a (fictional) marbling house founded in 1931 by Ismet Vey, an ebru apprentice from
Üsküdar who came to work beside a bindery and stayed. The house marbles paper and book edges by hand for binders,
conservators, libraries, stationers and framers. *Colour floats. Paper remembers.*

The site is the house's bath. One fixed WebGL2 canvas behind the whole page is a tray of size (the thickened water
marblers float colour on), and every picture on the page is computed live from the operations a marbler performs:
drops thrown, a stylus drawn through, a rake combed across, a wave rocked in. Scrolling throws each chapter's colour,
and scrolling back takes it off again exactly. The pointer is the stylus and a click throws a drop. A press held still
lays a sheet of paper on the water and lifts it: the whole site comes up printed, mirrored and dry, a specimen book,
and your own sheet hangs on the drying line. At the end you can order a bath of your own.

This file is private (the build does not publish `README.md`, `SPEC.md`, `tools/` or `src/`).

- **Live:** https://burgisimon.github.io/cant-beat-my-design-skills/tine-and-gall/
- No build step to publish: plain HTML, CSS and ES modules. `node tine-and-gall/tools/assemble.mjs` assembles the page
  from `src/` (the sections and CSS files in order → `index.html`, `css/tg.css`). `build.mjs` at the repo root copies
  the result to `/tine-and-gall/` and stamps the cache-busting version, and `node build.mjs --serve` serves it with
  live reload.
- `SPEC.md` is the build contract (art direction, pacing, the engine's API, fallbacks, quality bars);
  `tools/CONCEPT.md` is the concept it came from (copy, recipes, timings). Where they differ, `SPEC.md` wins.

## The idea

Marbling is one of the few crafts whose look is an algorithm. Jaffer and Lu's *Mathematical Marbling* gives exact,
area-preserving, invertible maps for an ink drop, a tine stroke, a wave and a vortex. So the house needs no photograph
of a paper: the page performs the craft, and each step of it is also something to do.

| The craft | On the page |
| --- | --- |
| Pouring the size | The loader. The tray's outline draws as the progress bar, then the size is poured in, a front rising from the foot |
| Throwing colour | The scroll. A viewport of scroll is a burst of drops, and scrolling back un-throws it |
| The stylus | The pointer. A hover moves the water and it relaxes; a drag stirs it for good |
| A drop | A click (a tap, or Enter on the focused tray) |
| The comb | In III a brass rake rides across the tray as the scroll draws it |
| Laying the sheet | A press held still: the Pull. Hold again to wet the bath again |
| The edge | Pointing at a row of the index dips its book block's fore-edge in the bath |

It was made with two sites from Awwwards in mind, for the level of finish they set, not as models to copy:

- **Adrien Quechon's 2026 portfolio**: a background of simulated ink painted by the pointer, an intro that floods and
  drains, a press-and-hold that re-skins the site, ink that colonises a hovered row, mono labels that scramble, hovers
  that reverse smoothly when interrupted, frosted glass over the live canvas. Here the ink became a bath with an exact
  recipe, the hold became the Pull, the hovered row a book edge dipped in the bath, and the labels scramble out of comb
  marks.
- **Shopify's Renaissance Edition** (Editions, Winter '26): chapters that cross by one transition shader (a noise front
  whose edge burns into bloom), scroll as a timeline, a title box whose contents fly to a rail as a staircase, paper
  overlays that line up with the cards. Here every chapter crosses by one sheet, laid on the water and lifted with a
  curl; the scroll is each recipe's clock; the cover's contents fly up to the drying line's pins as a staircase; and the
  paper cards the text sits on are painted by the shader and wick the bath's colour into their edges.

Nothing is taken from either: no glossy black liquid, no paintings, no 3D. It is matte historic pigment on water and
on paper, in a ruled specimen-book frame.

## Run it

```bash
node tine-and-gall/tools/assemble.mjs                       # src/ → index.html, css/tg.css (--watch to keep at it)
python3 -m http.server 4460 --directory tine-and-gall       # any free port, then http://localhost:4460/
```

`{{VERSION}}` and `{{SITE_URL}}` stay literal in development; `build.mjs` stamps them. The page answers to:

| | |
| --- | --- |
| `?nointro` | No intro: the page opens on the cover with its stone already thrown |
| `?nogl` | The CSS fallback, as without WebGL2 |
| `?calm` | The reduced-motion version |
| `?q=high\|medium\|low` | Pins the engine's tier (otherwise it follows the pointer, the screen and the cores) |
| `?ladder=0` | Keeps the FPS ladder still, for screenshots in software WebGL (which would step every level down) |
| `#comb`, `#order`, ... | A deep link: no intro, the plate at its place in the scroll, the drying line hung up to it |

`window.__tg` is the test hook (SPEC 9): `ready`, `store`, `bath`, `goto(id, p)`, `settled()` and `skipIntro()`.

## Tools (not published)

| | |
| --- | --- |
| `tools/assemble.mjs` | Assembles `index.html` and `css/tg.css` from `src/` (`--watch` to keep doing it) |
| `tools/shoot.mjs` | Photographs the page through the test hook: `--at comb:0.5`, `--y`, `--w`, `--h`, `--dpr`, `--mobile`, `--calm`, `--nogl`, `--nojs`, `--hover sel`, `--click sel`, `--wait ms`, `--series` (every section, or the intro in 0.5 s steps with `--intro`), `--out`. `--url` or `TG_URL` names the server. Reports console errors and horizontal overflow |
| `tools/lab.html` | The bench: the engine full-screen without the site. `?plate=N&T=rest\|mid\|<T>`, `&dry=1` (the print), `&from=a&to=b&P=` (a plate change), `&front=pour\|pull\|skim\|rewet\|label&f=` (a front held at f), `&grid=1` (every plate at rest, at 16:10 and 9:19.5), `&heat=1` (the round-trip error of the iterated inverses), `&q=`, `&calm=1`, `&clock=` (the intro's clock), `&ladder=N` (walk the FPS ladder down first), `&scene=` (a scripted run through the API, from `tools/lab-scenes.js`). Keys move the plate and T, and run the fronts |
| `tools/lab-shoot.mjs` | Shots of the lab from the command line: `--q "plate=3&T=rest" --w 1200 --h 750 --out x.png`, or `--batch shots.json`; `--port` uses a server that is running |
| `tools/vendor.sh`, `tools/fonts.sh` | Vendor three, GSAP and Lenis (minified with esbuild) and self-host the type, from npm |

Software WebGL (SwiftShader, in headless Chromium) draws the bath at a frame or two a second: add `?nointro&ladder=0`,
wait for `html.gl-live` (or `no-gl`) before a shot, and judge looks from stills. The picker's stills are the cover
plate drawn by this engine on a bare page: `node picker/tools/stills.mjs tine`. `assets/img/og.jpg`, the share image
(1200 × 630), is the same plate with the label laid on it and the wordmark set over it, rendered once by the engine.

## Layout of the folder

| Path | What it is |
| --- | --- |
| `index.html`, `css/tg.css` | The page, assembled from `src/` (never edited by hand) |
| `src/page.html` | The shell: the head and import map, the canvas, the frame, the header, the loader, the cursor and the sections' includes |
| `src/sections/` | One file per section: `00-cover`, `10-bath` (I), `20-throw` (II), `30-comb` (III), `40-hand` (IV), `50-pull` (V), `60-edge` (VI), `70-order`, `90-night` |
| `src/css/` | Tokens, base, type, sheets, the frame, header, cursor and loader, one file per section, then `95-calm`, `96-nogl`, `97-nojs` and `98-phone` |
| `js/main.js` | Boot: what this browser can do, the one clock and the page's modules, then the engine (imported on its own, behind `js/core/safebath.js`) |
| `js/core/` | `store.js` (the one clock), `scroll.js` (Lenis on the gsap ticker), `motion.js` (the hover grammar, clip-rise, combed-straight, scramble), `gesture.js` (one pointer state machine: drop, stylus, hold), `audio.js`, `safebath.js`, `util.js` |
| `js/ui/` | The frame and its readouts, the drying line, the cursor, the intro, the header's controls, one module per chapter (`cover`, `bath-i`, `throw`, `comb`, `hand`, `pull`, `edge`, `order`, `night`) and the egg |
| `js/bath/` | The engine: `engine.js` (its header lists the API and its extensions), `ops.js`, `plates.js`, `field.js`, `capture.js` |
| `js/bath/glsl/` | The shaders: `evaluate.js` (the walk), `plate.js`, `display.js`, `stylus.js`, `ripple.js`, `bloom.js`, `composite.js`, `support.js` (noise, paper fibre and blue noise, drawn on the GPU at load) and `common.js` (the one front) |
| `assets/fonts/` | Playfair 2 (roman and italic, variable) and Fragment Mono, with their OFL licences |
| `assets/img/` | `favicon.svg`, `og.jpg` |
| `vendor/` | three 0.187.0, GSAP 3.15.0 and Lenis 1.3.30, minified; versions and licences in `vendor/README.txt` |

The site loads no picture: every image in it is computed.

## How the bath works

**One canvas.** `js/bath/engine.js` owns one opaque canvas, fixed behind the page. three.js is only a thin WebGL2
wrapper there: raw GLSL 3 materials on one fullscreen triangle and some render targets, no scene graph. Each frame,
from the gsap ticker, it steps the stylus field and the ripples, walks a plate again only if something changed it,
draws the display pass into a half-float target, blooms what rises over 1.0 and composites to the screen with a
blue-noise dither. The page talks to it through the API in SPEC 5.11 (`setScroll`, `setTray`, `setSheets`, `pointer`,
`throwDrop`, `runFront`, `capture`, ...), always through `safebath.js`, so a missing or failing engine never breaks
the page.

**Plates are lists of ops.** A plate is a recipe: an ordered list of marbling operations (drop, clear, tine, comb,
wave, vortex and the needle's stroke), made by `plates.js` for the tray's shape from a fixed seed (mulberry32), each
colour's drops spread by Bridson's Poisson-disc sampling. The ops are packed into one float texture, four texels an op
and a row a plate, with rows for the finale, the visitor's own drops, YOURS and scratch. Each op starts and runs on a
clock: its plate's T, or wall seconds for the visitor's drops and the finale.

**Walked per pixel, newest to oldest.** Jaffer and Lu's maps preserve area and can be undone. A drop of radius r at c
moves every point p to c + (p − c) √(1 + r² / |p − c|²); a tine drawn along a line moves p along it by αλ / (d + λ),
d its distance from the line; and so on. To colour a pixel, `glsl/evaluate.js` walks the ops from the newest to the
oldest and undoes each one; the first drop whose disc holds the point gives the pigment, and how deep inside it the
point lies, how fresh the drop is and how near the next rim. Drops, tines, waves and vortices undo exactly; the comb
with a moving tip and the needle's stroke take two fixed-point steps (the lab's heatmap checks the round trip).
Colour is never resampled, so the veins stay sharp at any size, and a pixel whose neighbours hold another pigment
takes three more samples. `ops.js` runs the same walk on the CPU, for `pigmentAt`.

**Scroll is the recipe's clock.** The store turns the scroll into each plate's T (viewports since its section reached
the top), and an op's progress depends on T alone: scrolling throws the colour, scrolling back takes it off, exactly.
Each recipe is complete before its sheet is laid, and the next plate's first ops bloom as its sheet lifts.

**The stylus field.** The pointer does not paint; it moves the water. A half-resolution ping-pong target holds two
backward offsets. D is permanent, from a pressed drag: the plate pass walks the displaced point, so stirred colour
stays exact and drops thrown later land on it. E is elastic, from a hover: it relaxes with a half-life of 0.8 s and
only warps the finished picture, so hovering never walks a plate again. A thrown drop is an op in the visitor's row,
placed through D, so later stirring carries it too.

**Ripples.** A damped wave equation at quarter resolution, fed by the pointer's wake, landing drops and pulses (the
Pull, the gall, a sheet settling). Ripples never move pigment: they bend the window's reflection, refract the tray's
floor through clear size and catch glints.

**Wet and dry.** The display pass finishes a plate one of two ways. Wet, it is the bath: pigment pooled at every
drop's rim, granulation, the north window and the bench lamp reflected in the water, thin glints along the edges, a
meniscus on a fresh drop, and through clear size the tray's floor with its caustics. Dry, it is the print: the plate
read at the mirrored pixel (a print is the bath's mirror image), on laid paper with chain lines, fibre, cockle and a
deckle. The Pull's front turns one into the other across the whole site. On the print the cursor is a loupe that
magnifies by asking the walk about nearer points, so the veins stay sharp under it. The same pass paints the paper
cards the text sits on (their deckle and shadow, and the bath's colour wicking into their edges), the index's book
edges, the engraving that isolates one pigment in I and the night in the footer.

**One transition: the sheet.** Every change is a front from one function in `glsl/common.js` (a mask behind it, a rim
on it). A plate change lays a sheet on the water, its shadow ahead of it, a meniscus along the front and its wet back
carrying a ghost of the outgoing plate; then lifts it with a curl that shows the outgoing print on its underside while
the new plate blooms behind. The pour, the skim, the Pull, the re-wet, the gall, the isolate, the label and the
finale's proof are the same front along other lines.

**Captures.** `capture.js` renders a plate alone, dry and mirrored, into an offscreen target and reads it back
asynchronously, so a frame never waits, into a 2D canvas: the drying line's proofs (320 × 240), YOURS, the finale's
proof (960 × 720) and the download (a 2048 × 1536 PNG).

**Budget.** The bath draws at most 2.6 million device pixels. An FPS ladder steps down when the frame rate stays under
45 (edge anti-aliasing off, then bloom, then resolution) and back up when it recovers. Idle water is drawn at half
rate, and under reduced motion a frame is drawn only when something in it has changed.

## The page

| Section | Plate | What happens there |
| --- | --- | --- |
| Cover | 0, Battal | The intro pours the size and throws the stone; the label is laid and its type rises. The contents fly up to the drying line's pins as a staircase in the first scroll |
| I, The bath | Suminagashi | Rings grow round three centres, then two strokes bend them into wood grain. Point at a swatch and its pigment is outlined in the bath; click it and every other pigment turns into a copperplate engraving |
| II, Throwing colour | Turkish stone | Three bursts and the spirit drops; the card counts the drops on the bath, the plate's and yours |
| III, The comb | Gelgit → nonpareil | A brass rake rides the comb's tip across the tray, exactly where the recipe drags the colour |
| IV, The hand | Hatip and lale | The founder's ghost needle, signed I.V., pulls two tulips |
| V, The pull | Spanish wave | The page pulls a sheet of its own, inside the tray only |
| VI, The edge | Peacock | The specimen index: each row is a book block whose fore-edge dips into the bath |
| Order a bath | The finale | A form on a sheet and a docket; the bath behind throws the order live. "Pull the proof" pulls it, hangs the proof, stamps the docket and offers a PNG |
| Footer | Night | The bath sinks into slate and its veins survive as chalk; "Back to the first drop" rewinds the book, every plate un-marbling |

Around them: a ruled frame (rulers for a 70 cm tray, crop marks, a readout strip of the bath's age, temperature, drops
and the stylus's travel), the drying line with a pin per plate and one for YOURS, a stylus cursor (a needle over the
water, a ring over controls, a closing ring as a sheet charges, a loupe on the print), synthesised sound (off until
asked for), and the egg: three drops in one place, and the founder comes to finish them.

## Fallbacks

- **Reduced motion** (or `?calm`): the still version. No scrubbing: each plate is shown complete, and a plate change is
  a single crossfade. No Lenis, no intro, no scrambles, no ripples or wake; a drop, the Pull or a dip happens at once,
  and the bath is drawn only when something changes.
- **No WebGL2** (or `?nogl`, no float render targets, or an engine that fails to start): a CSS marbling of suminagashi
  rings in the tray, cream cards with a masked deckle, numerals on the drying line; the Pull and the egg are off, and
  the order succeeds in type. A lost context shows the same fallback until the context comes back.
- **No JavaScript:** the page in reading order in its print skin (cream and ink), the CSS rings, anchor links to the
  chapters, and the order form to read, with a line that says where to write the order (a `mailto:` link: the
  form itself has no action, so an https page never warns of a mail hand-off).
- **Phones:** sections are as tall as their content and each recipe completes within its own; a tap throws a drop, a
  sideways drag stirs, a long press charges the sheet, and the PULL pill in the header turns the skin.

## Credits

- **The mathematics:** the marbling maps are Jaffer and Lu's (*Mathematical Marbling*, IEEE Computer Graphics and
  Applications, 2012), walked here per pixel in GLSL.
- **Type:** [Playfair 2](https://github.com/clauseggers/Playfair) and
  [Fragment Mono](https://github.com/weiweihuanghuang/fragment-mono) (SIL Open Font License), self-hosted from
  Fontsource; licences are in `assets/fonts/`.
- **Libraries:** [three.js](https://threejs.org) 0.187.0 (MIT), used only as a thin WebGL2 wrapper;
  [GSAP](https://gsap.com) 3.15.0 with CustomEase, SplitText, ScrollTrigger, Observer, ScrambleText, DrawSVG and Flip
  (GSAP's standard no-charge licence); [Lenis](https://github.com/darkroomengineering/lenis) 1.3.30 (MIT). All
  vendored in `vendor/`.
- **Inspiration:** Adrien Quechon's 2026 portfolio and Shopify's Renaissance Edition, for their level of finish. No
  code, asset or look was taken from them.
- **The fiction:** Tine & Gall, Ismet Vey, the house, its address, its baths and its prices are fictional, and no
  order is sent anywhere. The craft is real (ebru, suminagashi, the Turkish stone, nonpareil, the Spanish wave, the
  peacock), and so is the mathematics. It is a design study, not a product.
