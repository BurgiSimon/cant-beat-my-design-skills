# Loggia — brief for everyone building a part of the page

**Loggia** is a (fictional) small gallery that opens on your screen. Its show is **Five Rooms Deep**: five paintings
that arrived already cut into their planes (sky behind, a hill or a branch in front), taken apart and **hung in
depth**. Each room demonstrates one way a flat picture pretends to be deep (perspective, air, scale, order, light)
and lets you work that trick by hand. The rooms are live: every painting is drawn by one WebGL2 engine as real planes
at real depths (`js/diorama.js`), with its own slow life in the shaders: stars, a river, swaying pines, snow,
a breathing shaft of light.

The site must feel like **a very good small museum**: calm, exact, a little wry; square corners and hairlines; wall
labels hung on one eye line; one wry line of wall text per room, never a lecture; the paintings huge and the type
quiet. Premium comes from many tiny, precise, *true* details, not from decoration.

Open `http://localhost:4321/loggia/` (the dev server is running and rebuilds `dist/` on every change; an
`assemble --watch` is running too, but run `node loggia/tools/assemble.mjs` yourself after edits to be sure).

## Facts — the single source of truth for copy

- **Loggia**: a gallery open on one side onto a view, which is what each painting is. Admission free. "Always open.
  Getting here: you're here."
- **Five Rooms Deep**, curated by **Noor Halloran**; planes measured and conserved by **Teodor Vass**, conservator.
  Both are fictional. The painter is unknown. The works "arrived as a folder called layered-wallpapers" (true).
- **18 planes · 5 works · 2.4 MB** (the large tier: 2,482 kB). Paintings are 2048 × 1143 px; The Reach is 1344 × 756.

| Guide | Key | Room | Work (`SCENES` id) | Cue | Planes (back → front, `label`) | Section |
| --- | --- | --- | --- | --- | --- | --- |
| 101 | 1 | Entrance | *The Threshold* (`arch`) | Perspective | Sky and moon · Arch and cypress · Stair · Hillside | `#entrance` |
| 102 | 2 | Room I | *Noon* (`valley`) | Air | Sky and ridges · Valley floor · Pines · Branch | `#noon` |
| 103 | 3 | Room II | *Above* (`astronaut`) | Scale | Sky · Planet · Cloud sea · Lookout | `#above` |
| 104 | 4 | Room III | *Winter Print* (`fuji`) | Order | Seigaiha sky · Fuji · Cranes · Pines | `#print` |
| 105 | 5 | Room IV | *The Reach* (`figure`) | Light | Wall · Figure | `#reach` |

Wall-label medium, always: "Unknown painter · Digital painting in N planes". Measured share of each plane **never seen
from the front** (Teodor's numbers; in `SCENES[id].layers[z].hidden`): Above — sky 47.7%, cloud sea 6.3%; Noon — sky
and ridges 39.2%, valley floor 30.1%, pines 9.1%; Threshold — sky 42.4%, arch 1.0%, **stair 99.9%** (the hill's plane
carries its own painted stairs: the staircase exists twice); Winter Print — seigaiha 26.5%, Fuji 14.7%; The Reach —
wall 22.0%. Every other plane 0%. Front planes cover: Threshold's hillside 40.5% of the frame, Noon's branch 12.6%.

**Voice.** British English. Calm, exact, a little wry; explain one art term per room in a clause (repoussoir, kentō,
tenebrism, dolly zoom). Speak to "you" only to give an instruction. No hype, no selling, no exclamation marks, no
emoji. Never invent history: say what is true of these files (they were never printed, never hung, the painter is
unknown) and let the fiction live only in the gallery around them. Room titles carry **one** italic word (`<em>`), and
only room titles do.

## The page, in order (ids, rooms and modules are fixed)

| File no. | id | module | `data-room` | Owner | What it is | Pin (≥1000 px only) |
| --- | --- | --- | --- | --- | --- | --- |
| 20 | `#entrance` | entrance | entrance | entrance agent | The Threshold: preloader, hero, the door | 150vh |
| 25 | `#hang` | hang | hang | hang agent | Introduction: the scenery dock (18 planes, CSS 3D) | 120vh |
| 30 | `#noon` | noon | noon | noon agent | Room I: Noon — Air | optional, ≤120vh |
| 40 | `#above` | above | above | above agent | Room II: Above — Scale (dolly zoom) | 200vh |
| 50 | `#print` | print | print | print agent | Room III: Winter Print — Order (pull the print) | none (rubbing needs a still page) |
| 60 | `#reach` | reach | reach | reach agent | Room IV: The Reach — Light (hold the light) | none |
| 70 | `#behind` | behind | behind | behind agent | Conservation: behind the planes | none |
| 80 | `#take` | take | take | take agent | The Print Room: take one home | none |
| 85 | `#edition` | edition | edition | edition agent | The edition: the planes in acrylic and oak | none |
| 99 | `#visit` | visit | visit | edition agent | Footer (`<footer>`, outside `<main>`): the arch at night | none |

Every section root: `<section class="room NAME" id="ID" data-room="ROOM" data-module="NAME" aria-labelledby="ID-title">`
(the footer is a `<footer>` with the same attributes). `main.js` tracks which room's wall is under the header (its top past the header's foot; the entrance
holds until `html.is-through`) and sets `html[data-room]` and emits `"room"`; since the room tokens are keyed on `[data-room]`, **the header and
anything else outside the sections recolour to the current room by themselves.**

The rooms **I–IV** open with a doorway (shell-owned, see below): put `<div class="doorway" aria-hidden="true"></div>`
as the first child of your section root if you want the previous room's wall to part round an arch-shaped opening as
you walk in (default), or `<div class="doorway" data-kind="lights" aria-hidden="true"></div>` for a plain change of
light. It overlays the top ~100svh of your section while you scroll into it and is fully open by the time your
section's top reaches the top of the screen. Rooms I–IV use the arch kind; Behind uses "lights". Leave it out
elsewhere. It is hidden without JS and under calm; on phones it works over a shorter distance.

## Files, ownership, assembly

```
loggia/
  index.html, css/loggia.css   GENERATED by `node loggia/tools/assemble.mjs` — never edit by hand
  src/page.html                the shell (head, header, plan, cursor, includes) — shell agent only
  src/sections/NN-name.html    one file per section — you own yours (a placeholder until you write it)
  src/css/NN-name.css          one file per section — you own yours (concatenated in filename order)
  js/<name>.js                 one module per section: `export default function init(root) {}` — you own yours;
                               add helpers as js/<name>-*.js if you need more than one file
  js/core.js, main.js, ui.js, header.js, reveals.js, ascii.js — shell agent only
  js/diorama.js, scenes.js, paper.js — the engine and the scenes' data: READ-ONLY for everyone (ask in your report)
  src/css/00-tokens.css, 01-base.css — read-only (the lead's); 05-chrome.css, 10-header.css — shell agent only
  assets/scenes/               every plane (`<id>-z<k>-<l|s>.webp`), the flattened stills (`<id>-still-<l|s>.webp`),
                               the cover masks (`<id>-cover-z<k>.png`), manifest.json — read-only
  assets/img, assets/fonts     shared; add files of your own with your section's name as a prefix
```

- Your section's root carries `data-module="<name>"`; `js/main.js` imports `js/<name>.js` and calls its default
  export with that element (the entrance first; every other section in parallel). Errors are caught per module, but
  don't throw.
- **Only touch files you own.** Others are writing other sections at the same time. If a shared file needs a change,
  say so in your final report instead of making it.
- Scope CSS under your section's root class (`.noon`, `.noon__gauge`, `.noon__gauge--flat`), BEM-ish. Custom
  properties of your own go on your root. Never style bare elements globally. Use the tokens and components below;
  don't redefine fonts or colours that exist.

## The design language

**Type.** `--f-display` Cormorant (300/400 and italics) for titles only, never below 34 px. `--f-text` Instrument
Sans (variable: weight 400–700, `font-stretch` 75–100%) for wall text, body and every control; labels and buttons
are its condensed capitals (`.caps`, `.eyebrow`: 600, `font-stretch: 82%`, tracking 0.1em). `--f-mono` DM Mono for
figures and data (`.mono`, `.readout`, tabular numbers). Scale: `--t-hero --t-room --t-display-s --t-lede --t-body
--t-small --t-label --t-mono`.

**Colour.** Every room has `--wall --ink --muted --accent --line --line-strong` (00-tokens.css). Text is ink or muted
(both ≥ 4.9:1 on their wall). The accent is a **mark** colour: ticks, indices, lamps, the focus of attention, never
body text (Above's suit orange is only 2.9:1: marks only, and the only orange on the site). Constants: `--klein`
#0A2FB4, `--gesso` #F2EFE8, `--ink-black`, `--red-dot` #D3271C (only for red dots), `--moon` #F4E7B8.

**Shape.** Square corners everywhere, 1 px hairlines. The **only curve** on the site is the arch's opening (its
shape: a rectangle with a semicircular top, width : height to the springing ≈ 0.07 : 0.10 of the frame height; use
it for doors, the cursor over doors, masks, the favicon). The **only circles** are the moon and the red dot.

**Layout.** Twelve columns in `.wrap` (1440 max, `--margin`), `.grid`. A room's head is `.room-head`: eyebrow,
`.room-title` (h2), `.wall-text`, and the `.label` hung right at the same eye line in every room. Paintings are big:
let a painting take the full width (or bleed) where it is the subject. Generous space: rooms breathe.

**Components (01-base.css; use them):** `.eyebrow` (with `.eyebrow__no` for a guide number), `.room-title` with one
`<em>`, `.hero-title`, `.display-s`, `.wall-text` (`--small`), `.body`, `.small`, `.muted`, `.mono`, `.caps`,
`.tnum`; the wall label:

```html
<aside class="label" aria-label="Wall label">
  <p class="label__no">2</p>
  <p class="label__title">Noon</p>
  <p class="label__meta">Unknown painter · Digital painting in four planes</p>
  <p class="label__guide">Guide <b>102</b></p>
  <span data-dot="valley" title="Taken home" aria-hidden="true"></span>
</aside>
```

`.btn` (square, hairline, ink wipe; `--solid`, `--sm`, `--block`; put an `<svg class="icon icon--arrow">` inside for
the arrow), `.link`, `.roll`, `.icon` (24-grid SVG, 1.5 stroke, square caps), `.kbd`, `.rule`; controls: `.range`
(label, `<input type="range">` with `--fill` set from JS as a %, `.range__value`), `.tabs` + `.tab` (buttons with
`aria-selected`/`aria-pressed`, or labels wrapping a radio input: the selected one lights a small square lamp in the
accent), `.switch` (`role="switch"` + `aria-checked`, with a `.switch__track` inside); `.callout` (a word pinned to a
point of a plane: absolute at 0,0, you set `translate` from `d.project()`; `.callout__line` for a leader), `.readout`;
`[data-dot="<scene id>"]` (a red dot, hidden until that work is taken home; the shell toggles it); `.stage` (below).

**The stage pattern** (every painting on the page):

```html
<div class="stage stage--frame NAME__stage">
  <img class="stage__still" src="assets/scenes/valley-still-l.webp" width="2048" height="1143" alt="LONG ALT"
       loading="lazy" decoding="async" />
  <canvas class="stage__canvas" aria-hidden="true"></canvas>
</div>
```

The still is the painting for no-JS, calm-before-load, lost contexts and no WebGL2; add `.is-live` to the stage once
the canvas has drawn its first frame and it fades in over the still. Use `srcset`/`sizes` with the `-s` (1280) and
`-l` (2048) stills. Alt text describes the painting in one or two plain sentences.

## The motion law

**In a gallery the pictures don't move. Light does, and so do you.** Inside a room a painting never slides, scales or
fades as a block: the *camera* moves (parallax, push, dolly), *light* moves, and masked life moves in the shaders
(slow: cycles of 4 s or more). A work is changed for another only by a **strike-and-hang** (`d.change(id)`), or by a
section's own deliberate move of a plane (flying out the branch, lifting a plane on its hinge): physical, weighted,
on its lines. Text arrives (rises out of its line, `data-split`; `data-reveal`); UI answers at once.

- Eases: camera `--ease-camera` cubic-bezier(.65,0,.35,1); text `--ease-text` cubic-bezier(.16,1,.3,1) at 0.9 s; UI
  160/320 ms (`--dur-micro`, `--dur-ui`). Nothing bounces (the red dot's pop is the one exception).
- ScrollTrigger: `scrub: 0.8`, `invalidateOnRefresh`, no snapping. Pins only at ≥ 1000 px wide and never under calm.
  Below 1000 px: sticky or simply flowing, with the controls beneath the painting.
- Lenis is on for desktop (core.startScroll). Never fight it: read `ScrollTrigger` progress, don't add scroll listeners
  that write layout.

## The scene engine (`js/diorama.js`, `js/scenes.js`, `js/paper.js`) — read-only

Raw WebGL2. Each plane is a quad at its own depth in front of a camera 5 units away; each is scaled so that from the
rest position the planes compose **exactly** into the painting. Move the camera and they part like a diorama.

```js
import { Diorama, supported, pickTier, preload, routeOf } from "./diorama.js";
import { Paper } from "./paper.js";
import { SCENES, ORDER } from "./scenes.js";   // ORDER: ["arch", "valley", "astronaut", "fuji", "figure"]

const d = new Diorama(canvas, {
  base: "assets/scenes/", dpr: 1.5, transparent: false, overscan: 1.08, fit: "cover", // fit: "cover" | "contain"
  hook: GLSL,            // optional: your own fragment code (below)
  uniforms: { uIris: 0, uPortal: { texture: img } },   // values for your hook's uniforms (mutate d.uniforms.x)
});
await d.show("valley");                    // load and show (a cut)
d.change("astronaut");                     // strike and hang another (~2.4 s): planes leave front-first by their
                                           // routes (fly up / trap down / track into the wings), a bare beat, the new
                                           // planes come in back-first and settle (flown ones swing). Returns a promise.
d.busy                                     // a change or dissolve is running
d.go("fuji", { duration: 1.6 })           // a painterly dissolve (use change() in rooms; go() only for veils/doors)
d.set({ look: [x, y] });                   // -1..1: the camera slides, still aimed at focusZ (true parallax), eased
d.set({ push: 0.4 });                      // 0..1: the camera dollies in through the planes, eased
d.set({ explode: 1, orbit: [yaw, pitch] });// the planes spread into a stack of panes; orbit in radians, eased
d.set({ light: [u, v, strength] });        // a light at frame uv (0..1); what it does depends on the plane's fx, eased
d.set({ wind: 0..1 });                     // gusts: foliage, pines, cypress, flowers sway up to 3.2× harder, eased
d.set({ dolly: k });                       // DIRECT: camera distance ×k, field of view narrowed by 1/k so the focus
                                           // plane keeps its size: a dolly zoom (Room II). k ≤ ~3, with overscan ≥ 1.3
d.set({ depth: k });                       // DIRECT: scales the planes' distances from focusZ (rest composition kept)
d.set({ swing: radians });                 // DIRECT: planes in front roll on their wires (the SHELL sets this; don't)
d.set({ spread, zoom, panes, paneColor, opacity, dim, tint: [r, g, b] });   // DIRECT: the exploded view's look; a
                                           // colour laid over every plane (dim 0..1)
d.set({...}, true)                         // jump instead of easing
const P = d.pose(z)                        // the LIVE pose of plane z of the scene shown: set or tween its fields
P.x, P.y                                   //   frame widths right / frame heights down (a plane flying out: y = -1.2)
P.z                                        //   world units toward you
P.hinge = "top"|"bottom"|"left"|"right"; P.angle   // lift about an edge, radians, the free edge toward you
P.roll; P.pivot = [u, v]                   //   a swing in the picture's plane about a crop-uv pivot
P.alpha                                    //   0..1 (use sparingly: the motion law)
d.insert = { canvas, box: [x, y, w, h], after: z, at: 0.5, shadow: 0.35, offset: [0.004, -0.006], air: 0.08,
             alpha: 1, dirty: true }       // a plane of YOUR OWN (a canvas) hung in the gap after plane z, with a
                                           // contact shadow from the plane in front; set dirty = true after redrawing
d.reveal = [1, 1, 0.4, 0] | null           // per-plane painterly reveal (0 hidden .. 1 shown) — intros only
d.render(t, dt)                            // draw one frame: call it from loopWhileVisible (never free-run rAF)
d.project(z, u, v)                         // → { x, y, behind } client px of frame-uv (u, v) on plane z, with its pose:
                                           //   pin labels, leader lines, overlays to the planes as they move
d.pick(clientX, clientY)                   // → { scene, z, name, u, v } of the opaque plane under the point, or null
d.toFrame(clientX, clientY)                // → [u, v] where a screen point lands on the painting (for the light)
d.sleep(); await d.wake();                 // free / restore textures while far away (keeps the context)
d.load(id); d.loaded(id); d.unload(id); d.destroy(); d.resize();   // resize() on ResizeObserver
d.tier                                     // "l" (2048) or "s" (1280); ?q=low|high pins it
preload(ids, { tier, onLayer({ id, z, kb, done, total }) })   // fetch + decode planes (shared image cache)
supported()                                // WebGL2 available
routeOf(SCENES[id].layers[z])              // → { kind: "fly"|"trap"|"track", x, y } how a plane leaves
const p = new Paper(host, { tier: "s" }); p.show(id); p.set([x, y]); p.destroy()   // no-WebGL2 fallback: <img>
                                           // sheets with parallax (look -1..1); no shaders, no life
```

**Your own shader code (`hook`).** A string of GLSL spliced into the plane shader at top level. It must define
`vec4 hook(vec4 c, vec2 f, vec2 uv)` and may declare its own `uniform`s above it. `c` is the plane's straight
(un-premultiplied) colour and alpha after its built-in fx; `f` the frame uv (0..1 of the whole painting, y down);
`uv` the plane's own crop uv. Return the new colour and alpha. Available: `uLayer` (int, 0 = back), `uLayers`,
`uTime`, `uLight` (xy frame uv, z presence), `uAspect`, `uBox` (this plane's crop in the frame), `uWind`, `tex(uv)`
(this plane at a crop uv, straight), `nextAlpha(f, blur)` (the alpha of the plane in front at a frame uv, blurred by
a mip bias 0..6: shadows, contact shadows, "what covers me"), `luma`, `hash`, `noise`, `fbm`. Uniform values come from
`d.uniforms` (numbers → float, arrays → vecN, `{ i: n }` → int, `{ texture: img|canvas, repeat, dirty }` → a sampler2D
you declare; set `dirty = true` to re-upload a canvas). Example (an iris on plane 0):

```glsl
uniform float uIris;
vec4 hook(vec4 c, vec2 f, vec2 uv) {
  if (uLayer != 0) return c;
  float d = length((f - vec2(0.5)) * vec2(uAspect, 1.0));
  return vec4(mix(c.rgb, vec3(0.95, 0.94, 0.91), smoothstep(uIris, uIris + 0.01, d)), c.a);
}
```

**Cover masks** `assets/scenes/<id>-cover-z<k>.png` (512 wide, grayscale, frame-aligned): white where the planes in
front of plane k cover the frame. Load as an `Image` and pass as a texture uniform; sample at `f`. Hidden part of plane
k = its own alpha × cover. (Behind and Print use these.)

**What each scene already does on its own** (don't rebuild): *astronaut* — stars twinkle, a shooting star now and
then, the island floats, the planet drifts, the cloud sea breathes; *valley* — the cumulus billows, the river runs and
glints, pines and the branch sway in gusts and part round the light, pollen hangs in the sun; *arch* — the moon's glow
breathes, a band of light climbs the stair plane (hidden: the climbing light must be done in a hook on plane 3, the
hill, whose stairs you see), flowers nod, gusts comb the grass, the cypress sways, poppy petals blow past; *fuji* —
moonlight runs over the seigaiha, the cranes glide and beat, snow falls at three depths; *figure* — the shaft
breathes, motes turn in it, `light` is a candle that relights the figure's relief.

**Rules.** At most **3** live WebGL contexts on the page at once: create your Diorama when your section is within
~1.5 viewports (`onScreen(root, …, "150% 0px")`), and `destroy()` it when it is more than ~2.5 viewports away
(recreate on return; images stay cached, so it is quick). Check `supported()`; on failure or a throw, use `Paper` or
keep the still. Handle a lost context (the engine pauses; keep the still visible under the canvas). Under `calm`,
show the scene and render **one** frame (again on resize and on input), no loop. Call `d.resize()` from a
ResizeObserver. DPR ≤ 1.5. Register every Diorama with the shell: `const off = addStage(d, { hold, label })` and call
`off()` when you destroy it (see below).

## The shared toolkit (`js/core.js`; use it, don't rebuild it)

- `calm` (bool): reduced motion or `?reduced`. No animation at all, everything visible and complete. ALWAYS honour it.
- `fine` (bool): hover-capable fine pointer. `touch` = !fine.
- `gsap`, `ScrollTrigger`, `SplitText` (GSAP 3.13, vendored; may be null: guard).
- `lenis`, `scrollTo(target, {offset, duration})`, `stopScroll()`, `resumeScroll()`.
- `loop(fn)` → stop; `loopWhileVisible(el, fn, rootMargin)`: fn(timeSeconds, dtSeconds) only while el is on screen and
  the tab is visible. **Every continuous animation goes through these** (no free-running rAF or intervals).
- `onScreen(el, cb(visible), rootMargin)`, `once(el, fn)`.
- `pointer` {x, y, nx, ny, vx, vy, t, active}: the shared pointer (viewport px; nx/ny -1..1; vx/vy px per ms).
- `tilt` {x, y, on, needsPermission}, `requestTilt()` (from a tap), `recentreTilt()`; emits `"tilt"`.
- `split(el, type)`, `countUp(el, to, {duration, decimals, prefix, suffix})`, `scramble(el, text, {duration})`.
- `clamp, lerp, map, smooth, damp(a, b, lambda, dt)`, `rnd(i)`, `$`, `$$`, `setFavicon(svg)`.
- `emit(type, detail)` / `on(type, fn)`: the event bus.
- `sound` {on, set(v)}: room tone is off until the visitor turns it on in the header; listen to `on("sound")`.
- `stages` / `addStage(d, { hold = false, label = true })` → unregister: tells the shell about your Diorama. The shell
  then (1) names the plane under the cursor ("Plane 3 · Hillside", via `d.pick`) unless `label: false`; (2) swings the
  planes a little on their wires with the scroll's speed (`d.set({ swing })` — so never set `swing` yourself); (3) if
  `hold: true`, a long press (500 ms) on the canvas parts the planes (`explode` ≈ 0.32 + a little `orbit`) until
  release. Use `hold: true` only if your section never sets `explode`/`orbit` itself.
- `taken` (Set of scene ids) / `take(id)`: a work taken home (downloaded). Emits `"taken"`; red dots appear.

**Events:** `"room"` (id, as the visitor walks into a room), `"ready"` (every module has run), `"stages"`,
`"taken"` (id), `"sound"` (bool), `"tilt"`, `"scroll:jump"`, `"lights"` ({ level: 0..1 } — Room IV emits how dark the
page should be; the shell dims the header and cursor with it), `"plan"` (the shell opens the Plan overlay;
anyone may `emit("plan")`).

**Page-wide behaviours the shell provides (just use the attributes):** `data-reveal` (fades up as it enters;
`="fade"`), `data-reveal-stagger="0.08"` on a parent, `data-split` on a title (its words rise out of their lines),
`data-draw` on an `<svg>`, `data-cursor="Word"` (the cursor shows that word: one or two words, e.g. "Enter", "Rub",
"Lift"), `data-cursor="door"` (the cursor becomes the arch's outline), `data-plan-open` on a button (opens the
Plan), `[data-dot]`, `.roll` labels, the four corner focus marks on every focused control, copy-citation on
`.wall-text` ("— Wall text, Room I, *Five Rooms Deep*, Loggia" is appended when copied), keys 1–5 → the five works,
the `.doorway`. All rest visible and complete under calm and without JS.

## Quality bar (every section)

- **Beautiful first.** Look at it like the art director of a museum that wins design awards. Big paintings, quiet
  confident type, exact alignment to the grid and the eye line, generous space, nothing generic (no "cards with
  shadows", no rounded pills, no gradients-for-decoration, no emoji, no stock UI). Every interaction must have a
  physical, gallery-true feel and a reason.
- Semantic HTML: one `h2` per section (the only `h1` is the entrance's). Lists are lists, buttons are buttons, links go
  somewhere real. **No dead links, no `href="#"`**: in-page anchors, `../` ("More sites"), real asset files, or
  buttons. No CDNs, no external fonts or requests, no real brands/logos, no real email addresses or domains.
- Accessibility: keyboard-complete (tabs: arrow keys + roving tabindex; disclosures with `aria-expanded`; sliders as
  `<input type="range">` or `role="slider"`; switches `role="switch"`; radio groups as radios), visible focus,
  `aria-hidden="true"` on decorative visuals and canvases, **a real text equivalent** next to every canvas (what it
  shows and what the interaction demonstrates), text contrast ≥ 4.5:1, nothing only on hover, `aria-live="polite"` for
  values that change on input (throttled). Touch targets ≥ 44 px.
- Progressive enhancement: without JS and under calm the section is complete and readable, resting in its final
  state (all copy in the HTML; the painting as its still; any "result" of an interaction shown). Under calm nothing
  animates: no loops, scrubs, count-ups (final values), no pins; a canvas may draw one frame and redraw on input.
- Performance: WebGL and loops only while on screen; DPR ≤ 1.5 for GL, ≤ 2 for 2D canvas; no layout reads/writes in
  loops (transform/opacity or draw into a canvas); images lazy (`loading="lazy" decoding="async"`, width/height set);
  load scene planes only when near. No new libraries.
- ScrollTrigger: create after layout settles; `invalidateOnRefresh`; pins need `pinSpacing` and must survive resize;
  kill your triggers if you destroy what they drive.
- Responsive from **360 px to 1920 px**, no horizontal overflow at any width; phones get a layout of their own where a
  desktop idea doesn't suit them (portrait paintings: use the scene's `focus` — the engine keeps it in view with
  `fit: "cover"` — or show the painting full-width at its own aspect).

## How to check your work

```bash
node loggia/tools/assemble.mjs
node loggia/tools/shoot.mjs --at "#ID" --wait 1500 --out $SCRATCH/ID-1440.png         # desktop 1440 × 900
node loggia/tools/shoot.mjs --at "#ID" --w 1920 --h 1080 --out $SCRATCH/ID-1920.png
node loggia/tools/shoot.mjs --mobile --at "#ID" --out $SCRATCH/ID-390.png              # phone (390 × 844, touch)
node loggia/tools/shoot.mjs --reduced --el "#ID" --out $SCRATCH/ID-calm.png            # calm: complete?
node loggia/tools/shoot.mjs --w 360 --h 740 --el "#ID" --out $SCRATCH/ID-360.png       # narrowest
node loggia/tools/shoot.mjs --y 4200 --wait 800 --out …                                # any scroll position
```

It prints console errors and warnings. Screenshots use a software GPU (WebGL works, slowly; `--q low` is the default:
the 1280-wide planes). **Read every PNG you take** and iterate until it is genuinely beautiful and correct at each
size. Step through the scroll positions of anything scroll-driven; check hover/click states (`--hover`, `--click`).
Run `node --check loggia/js/NAME.js`. For drags, keys or several frames, write a short Playwright script in your
scratchpad (`require('/opt/node22/lib/node_modules/playwright')`, chromium with `args: ["--use-gl=angle",
"--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]`; add an init script
`sessionStorage.setItem("loggia:seen","1")` to skip the preloader). Screenshots go in your scratchpad, never the repo.
While other sections are placeholders, the page around yours will look unfinished: judge your own section.

---

# The sections

## SHELL (`src/page.html`, `js/ui.js`, `js/header.js`, `js/main.js`, `js/core.js`, `js/reveals.js`, `05-chrome.css`, `10-header.css`)

The frame round every room. Build:

- **Header** (64 px, fixed; takes the current room's `--wall`/`--ink` from `html[data-room]`, with a hairline under
  it; over the entrance it is transparent on the blue). Left: the wordmark **Loggia** (Cormorant 400, ~26 px; the
  entrance's preloader hands its wordmark over to it with a FLIP — expose `.header__brand` and listen for
  `on("handover")`, or simply fade in). Middle: the **mini plan**: a tiny SVG floor plan of five rooms in a row
  (squares joined by doorways, the entrance with an arch), the room you are in lit (accent), plus the guide number of
  the current work rolling like an odometer ("101"…"105"); each room is a link to it. Right: **Room tone** (a
  `role="switch"`, off by default), **Plan** (opens the overlay), **Take one home** (→ `#take`, with a red dot count if
  anything is taken). On phones: wordmark, guide number, Plan. Hidden while the entrance's preloader runs
  (`html:not(.is-ready)`), then fades in. After 22:00 local time it reads "Late. Mind the step." beside the plan.
- **Plan overlay** (`<dialog>`, focus-trapped, Esc closes, `data-plan-open` buttons open it, `emit("plan")` too):
  an SVG floor plan of the whole gallery drawn in hairlines (Entrance → Introduction → Rooms I–IV in an enfilade →
  Conservation → Print Room → shop → out the same door), each room a link that closes the plan and goes there; a
  guide keypad ("Enter a guide number": 101–105, digits and Enter) for the five works; "You are here" marks the room.
- **Cursor** (fine pointers only, not under calm): a small 6 px square at the pointer, and a crop-corner reticle (four
  L-shaped corners) that eases after it. Over a registered stage it names the plane under it in small caps beside the
  reticle ("Plane 3 · Hillside", from `d.pick` + `SCENES[id].layers[z].label`; throttle picks to ~15/s); over links
  and buttons the reticle closes round a 32 px square; `data-cursor="Word"` shows the word; `data-cursor="door"`
  turns the reticle into the arch outline. `mix-blend-mode: difference` or room-coloured, readable on every wall.
- **Focus marks:** four corner marks that glide (160 ms) to whichever control has `:focus-visible` (fallback: the
  base outline). Under calm they jump.
- **Hold to part** (stages with `hold: true`): a 500 ms long press parts the planes (`explode` 0.32, orbit ±0.08 by
  the pointer), release returns them with a registration flicker (three 120 ms steps). The first time ever, a toast:
  "Please don't touch the paintings. Parting them is allowed." (`.toast`, polite, 4 s). Not on touch scroll gestures.
- **Wires:** each frame, the scroll's speed (Lenis velocity, damped) → `d.set({ swing })` for every stage (≤ 0.012 rad,
  a damped spring, so planes swing a few px on their wires and settle). Not under calm.
- **The doorway** (`.doorway`, see "The page"): the previous room's wall colour (read from the previous `[data-room]`
  sibling's computed `--wall`) with an arch-shaped hole that grows from ~12vw wide to beyond the screen as the
  section's top travels from the bottom of the screen to the top (scrubbed), revealing the room behind it;
  `data-kind="lights"`: a plain band of the previous colour fading out. Hidden under calm and without JS.
- **Favicon** per room: the arch opening (as in `assets/img/favicon.svg`) on Klein, filled with the room's wall; in
  Room IV the square goes black with one pale dot. **Tab title:** "Loggia — Five Rooms Deep" at the entrance, then
  "Room I · Noon — Loggia" etc.; when the tab is hidden: "Someone is still in Room IV".
- **Keys 1–5** (not in inputs; not with modifiers) go to the five works (#entrance, #noon, #above, #print, #reach);
  `?` opens the Plan.
- **Room tone** (opt-in WebAudio, very quiet, ≈ −40 dBFS): one graph (filtered noise + a low sine), its filter and
  gain set per room (the hill's breeze, the river, a hum in a helmet, paper, a low drone in the dark), crossfading on
  `"room"`. Only after the switch is turned on (a user gesture); remember the choice (`sound`).
- **Console:** the arch in ASCII (the site's only ASCII), then "The planes are in /loggia/assets/scenes/. Take them."
- **Citation on copy** from `.wall-text`: append "\n— Wall text, ROOM, Five Rooms Deep, Loggia" (ROOM from the
  section's `data-room`: Entrance, Introduction, Room I…IV, Conservation, The Print Room, The edition, Visit).
- **Lights:** on `"lights"` ({ level }), dim the header and cursor (Room IV).
- Keep `main.js`'s room tracking and boot order; you may refine it. `core.js` additions are yours; keep its API.

## ENTRANCE `#entrance` (20) — *The Threshold* (`arch`), guide 101, cue Perspective

Owns the **preloader** too (markup at the top of `20-entrance.html`, fixed; CSS and JS in its files).

- **First paint is Klein blue** (#0A2FB4: the sky plane's own colour, so the hand-off cut is invisible).
- **Preloader** (first visit in a tab only; `html.is-repeat` and calm skip it): a centred 40 px **moon** waxes (a
  crescent drawn in SVG/canvas, its lit part ∝ bytes loaded) while `preload(["arch"], { onLayer })` reports real
  bytes; the status line in mono reads "Hanging the threshold · plane 2 of 4 · 214 kB". At least 0.9 s, at most ~6 s
  (then go on regardless; the still is there). **Hand-off (~1.4 s):** the moon flies to `d.project(0, moon…)` (the
  painted moon: `SCENES.arch.moon`) and shrinks onto it; the hill rises into place from below (a `pose(3).y` tween —
  the one time a plane enters on the page's first load); the title rises out of its lines; clear
  `window.__loggiaFallback`, add `html.is-ready`. Repeat visits: 0.5 s fade.
- **Layout:** the painting fills the first screen (100svh, `fit: "cover"`, focus keeps the arch in view on phones).
  The **h1** "Five rooms deep" (`.hero-title`, Cormorant Light, large) sits in the empty sky, left. At ≥ 1000 px its
  first i is set **dotless (ı, U+0131) and the painted moon is its tittle**: position the title (or its ı) from
  `d.project` each resize so the moon lands exactly where the dot would be (keep the accessible name "Five rooms deep"
  via `aria-label` or a visually-hidden copy). Eyebrow above it: "Loggia · Now showing". Lede: "Five paintings, taken
  apart and hung in depth. Walk in." Buttons: **Climb the stairs** (→ `#hang`; hovering it chases a band of light up
  the painted treads: a hook on plane 3 — the hill — that brightens a band moving from the foot of the stairs to the
  door) and **See the plan** (`data-plan-open`). Wall label bottom-right: "1 · The Threshold · Unknown painter ·
  Digital painting in four planes · Guide 101" with `data-dot="arch"`.
- **The door:** the opening in the arch (`SCENES.arch.door`: centre x, springing y, bottom y, r in frame heights) is
  transparent in plane 1, so plane 0 shows through. Make it a **portal**: a hook on plane 0 that, inside the door's
  shape (an SDF: a rectangle up to the springing line plus a half-disc), shows another room's still (a texture
  uniform; `-s` stills are enough) mapped into the opening, starting with Noon. Every ~6 s it changes to the next
  room (Noon, Above, Winter Print, The Reach) with a quick crossfade inside the opening; a small caption near the
  door scrambles to match: "Through the door: Room I, Noon". Hovering the door (`data-cursor="door"`) peeks: the
  aperture glows a little and the portal pushes in; clicking goes to that room.
- **Pointer:** parallax (`look`), damped; fast moves raise `wind` briefly (a draught through the poppies). Phones:
  tilt parallax (a small square "Tilt to look" button where permission is needed), else a gentle idle drift.
- **Scroll (pinned 150vh, ≥ 1000 px; not under calm):** text leaves first; the camera pushes (`push` ≤ 0.35) toward
  the door; then an **iris**: the door's shape grows (hook on plane 0 and an SVG/CSS mask on the canvas, or a hook on
  every plane) until the whole screen is the door, filled with **gesso #F2EFE8** (the lights are on inside), and the
  front planes have left the frame. The next section (`#hang`, gesso) then scrolls in seamlessly. Under 1000 px: no
  pin; the section simply ends and the doorway of the next room does the work.
- **Late opening:** after 22:00 local time the sky is a shade deeper (`dim`/`tint`) and the lede adds "Late opening.
  Mind the step."
- Register the stage: `addStage(d, { hold: true })`. Calm: no preloader, one frame, the title in place with its
  (projected) moon tittle, all text visible.

## HANG `#hang` (25) — Introduction: the scenery dock

- Eyebrow "Introduction"; h2 "Every painting is *flat.*"; wall text (≈ 110 words, write it in the voice): these five
  are pretending; they arrived as a folder called layered-wallpapers, each already cut into planes by a hand nobody
  can name; Teodor Vass measured every plane; "we hung them the only way that made sense: apart"; each room shows one
  way a flat thing pretends to be deep and lets you work it by hand. Rolling figures (countUp): **18** planes · **5**
  works · **2.4 MB**.
- **Centrepiece: the scenery dock** (CSS 3D, no WebGL): the five works stand side by side as stacks of their planes
  (`<img>` of each plane, `-s` tier, absolutely placed by its box inside a frame of the painting's aspect, each plane
  a layer in `preserve-3d` at its depth). At rest (top of the pin) the stacks face you flat, so each reads as its
  painting; the scroll (pinned 120vh at ≥ 1000 px) turns the dock to a ¾ view (rotateY ≈ −32°, rotateX a few degrees,
  the planes spaced apart in Z) so you see the paintings are planes hung in depth. Hairline edges on each plane
  ("glass"), a soft floor shadow. **Hover/focus a stack** fans it further and labels each plane (leader + "Hillside ·
  0% never seen", from `SCENES`); **click** goes to that room (`#entrance` for the arch). Each stack is a link (`<a
  href="#noon">`) with an accessible name ("Room I, Noon: four planes"). Below each stack: guide number + title
  (+ `data-dot`).
- Phones: no pin; the dock as a horizontal row (scroll-snap) or a grid of small stacks, already turned ¾ (a gentle
  CSS rotation), tap to go. Calm: the ¾ view, static.

## NOON `#noon` (30) — Room I, *Noon* (`valley`), guide 102, cue Air

- Doorway (arch). Eyebrow "Room I · Air" + guide no.; h2 "Air is the oldest trick in *painting.*"; wall text: "Far
  things are paler and bluer because there is more air in the way. Painters call it aerial perspective. Take the air
  out and the valley stands up against the glass." Wall label 2 · Noon (`data-dot="valley"`).
- **The painting, big** (full-bleed or near it). **The pointer is the wind** (`wind` from pointer speed over the
  painting, `light` follows the pointer so the pines and branch part round it); parallax `look`.
- **Centrepiece: the Air gauge.** A slider "Air" from 0 to 80 km (24 km is "as painted", marked on the scale).
  Implement as a hook: per plane, haze toward the sky colour in proportion to the plane's distance and the slider
  (at 24 km: identity; at 0: remove the painted haze — push the ridges darker, more saturated, toward the pines' value
  — and the picture flattens; at 80: everything but the branch fades into pale blue). The readout: "24 km of air · as
  painted". Projected callouts (`.callout` + `d.project`) name what's where: "The far ridge · 31 km", "The river · 6
  km", "The pines · 400 m", "The branch · 2 m. No air at all."
- **"Fly out the branch"** (button): explains *repoussoir* in one line ("Repoussoir, from the French for 'to push
  back': a dark shape in front that makes everything else look farther away.") and flies the branch plane up out of
  the frame on its lines (`pose(3).y` → −1.3 with a weighted ease, a small swing on arrival back); where it hung, a
  **chalk outline** remains (an overlay canvas/SVG of the branch's alpha edge, projected; slightly rough, white
  chalk). The button becomes "Hang it back".
- Register `addStage(d, { hold: true })`. Phones: the gauge and button under the painting. Calm: the gauge works
  (one frame per change).

## ABOVE `#above` (40) — Room II, *Above* (`astronaut`), guide 103, cue Scale

- Doorway (arch). Eyebrow "Room II · Scale"; h2 "The lookout never changes *size.*"; wall text: "A dolly zoom: the
  camera backs away while the lens gets longer, so what you are looking at stays exactly where it is and everything
  behind it grows. Film-makers use it to make a floor fall away. Here it only brings a planet closer." Wall label 3 ·
  Above (`data-dot="astronaut"`).
- **Centrepiece: the dolly zoom.** Pinned 200vh at ≥ 1000 px: the scroll turns a **lens ring** (a horizontal ruler of
  focal lengths 18–300 mm sliding under a fixed index; also draggable and a `role="slider"` with arrow keys,
  Home/End) and drives `d.set({ dolly: k, depth: ~2 })` with `overscan ≥ 1.3`, dolly ≤ 3. The lookout keeps his
  size; the planet grows from a far moon to filling the sky. **Check every edge** at the extremes: no plane may show
  its edge (raise overscan, cap the dolly). The readout (mono): "Lens 135 mm · Planet 1.9× · Lookout 1.00×, always"
  (ink text; the index tick and the underline of "always" in the suit orange — the site's only orange).
- **Récitatif captions** (comic caption boxes: square, hairline, small caps, appearing at stops of the lens): "18 mm.
  A moon, a long way off." / "50 mm. Roughly what your eye sees." / "135 mm. Something is coming." / "300 mm. He
  hasn't moved an inch."
- **Hit your mark:** drag the lookout (plane 3, `pose(3).x/y`) and on release he springs back onto his mark (a tiny
  spike-tape T in suit orange on the rock, projected). **A pebble** drops off his rock into the clouds about every
  20 s (a 2–3 px dot, projected, falling behind the cloud sea's edge — draw it in an overlay canvas, or as an
  `insert` canvas after plane 1).
- Register `addStage(d, { hold: false })` (you drive the camera). Phones: no pin; the lens ring under the painting.
  Calm: the ring works; no pin; one frame per change.

## PRINT `#print` (50) — Room III, *Winter Print* (`fuji`), guide 104, cue Order

- Doorway (arch). Eyebrow "Room III · Order"; h2 "What is printed last is *nearest.*"; wall text: "A Japanese
  woodblock print is cut as a set of blocks and printed one after another on the same sheet; *kentō*, two notches cut
  in every block, put the paper back in the same place each time. These four planes were never printed. But they
  would have worked." Wall label 4 · Winter Print (`data-dot="fuji"`).
- **Centrepiece: pull the print** (2D canvas for the printing; the live Diorama only at the end). A sheet of washi
  (the wall's paper, a little warmer, a faint fibre texture made procedurally) with **kentō marks** (an L and a bar
  in the corner) hangs on the wall; the four blocks, back to front, are printed in order: **each block prints only
  its visible region** (the plane's alpha × (1 − its cover mask `fuji-cover-z<k>.png`)), so the sky leaves gaps
  where the pines will go. The cursor is a **baren** (`data-cursor="Rub"`): rubbing builds ink in a grainy pressure
  mask (a woodgrain-modulated soft brush); at ~85% coverage the block is done, and the next lands **out of register**
  by a few px, then settles in three 120 ms steps (the registration flicker). **"Pull this block"** (a button) prints
  the current block in one go (keyboard, touch, the impatient). A block list shows progress ("Block 2 of 4 · Fuji").
  After the fourth, a **red seal** stamps (the accent, a square seal with a short mark) and the impression becomes
  the live painting (Diorama fades in exactly over the print; the only fade allowed: the impression lifting off),
  whose cranes then fly off by their route (`pose(2)`) and come back with the snow after 8 s of stillness. "Print it
  again" resets.
- Not pinned (rubbing needs a still page). Phones: rubbing works with touch (prevent scroll only while rubbing on the
  sheet, `touch-action: none` on the sheet), the button too. Calm and no-JS: the four **progressive proofs** side by
  side (block 1, 1–2, 1–3, all four; make them as small canvases at load under calm; without JS, the still with the
  wall text explaining the order).

## REACH `#reach` (60) — Room IV, *The Reach* (`figure`), guide 105, cue Light

- Doorway (arch; it darkens into the room). Eyebrow "Room IV · Light"; h2 "Two planes. The rest is *light.*"; wall
  text: "Tenebrism, from the Italian for murky: a body modelled out of the dark by a single light. There are only two
  planes here, a wall and a figure. Hold the light and see how much of the depth was ever in the planes." Wall label
  5 · The Reach (`data-dot="figure"`). The shortest, quietest room: one painting, very large, in the dark.
- **Centrepiece: hold the light.** The pointer is the light (`d.set({ light: [u, v, 1] })` via `d.toFrame`): the figure's
  relief is relit by the engine; **add a cast shadow on the wall** with a hook on plane 0 (sample `nextAlpha` at `f`
  offset away from the light, blurred; darken there). Cap any brightening at 1.6× and dither (the dark WebP has few
  levels: add ±1/255 noise). A radio group (`.tabs` with radios): **Window** (the painted shaft: light off,
  `light.z` 0), **Candle** (the pointer; on touch, drag), **From below** (a fixed light under the chin). Without a
  pointer, after 6 s the candle drifts gently.
- **Dark adaptation:** as you enter, `emit("lights", { level })` rises to ~0.8 over 4 s (the shell dims the header and
  cursor); falls back as you leave. **Breath:** if the pointer is still for 10 s, the figure breathes once, by less
  than a pixel (`pose(1)` tiny scale/y over 4 s), never again until you move.
- `addStage(d, { hold: false })`. Calm: Window, one frame, radios work.

## BEHIND `#behind` (70) — Conservation: behind the planes

- Doorway (`data-kind="lights"`: the lights come up). Eyebrow "Conservation"; h2 "What the front planes *hide.*";
  wall text: "Teodor Vass measured these planes and found them painted, like any good scenery, further than you can
  see: sky behind the hill, a valley floor under the pines. Lift the front plane and look. The ultramarine is paint
  nobody was ever meant to see."
- **Centrepiece:** one Diorama, a white lab wall around it. **Tabs** for the five works (`.tabs`, roving tabindex):
  switching runs `d.change(id)` (strike-and-hang). **Lift the front plane** (a range 0–40°, Fuji ≤ 30°): the front
  plane hinges up about its top edge (`pose(z).hinge = "top"`, `angle`), showing what's behind it. **Show the cut**
  (`role="switch"`): a hook hatches in **ultramarine** (diagonal hairline hatching, the conservator's colour) every
  part of every plane that is covered by the planes in front (cover masks per plane as texture uniforms), so the
  hidden paint is visible through/around the lifted planes.
- **The numbers** (rolling digits as you switch works): per plane "Sky and moon · 42.4% never seen", as a small table.
- **The headline fact**, its own block: "**The staircase exists twice.** The hill's plane carries its own painted
  stairs, so the staircase plane behind it is 99.9% hidden. Here it is, pulled out." — with the arch: the stair plane
  (`pose(2)`) slides out to the side and up a little, hatched, beside the painting (or a separate small canvas showing
  `arch-z2` alone with a hairline outline). Rolling "99.9%".
- `addStage(d, { hold: false })`. Phones: tabs scroll horizontally; controls under the painting. Calm: changes cut
  (`instant`), everything works.

## TAKE `#take` (80) — The Print Room: take one home

- Eyebrow "The Print Room"; h2 "Take a room *home.*"; wall text: "Every work in the show is yours to keep, at the size
  it was painted. We won't enlarge it; we'll only re-hang it."
- **Re-hang for your screen** (2D canvas preview, the planes composited by their boxes): aspect presets as tabs —
  **Your screen** ("2560 × 1600", from `screen.width/height × devicePixelRatio`), **16:9**, **21:9**, **Phone**
  (9:19.5) — each re-composes rather than crops: a curated position per preset for the free planes (the planet, the
  lookout, the arch, the cranes, the branch) and you can **drag** free planes (keyboard: select a plane, arrows nudge);
  the backcloth crops by `focus`. **Download** renders at the honest size (the painting's own height, 1143 px — 756
  for The Reach; e.g. phone 528 × 1143) as PNG via `toBlob`, and calls `take(id)` (a red dot appears beside that work
  everywhere).
- **Time at depth:** a switch "Put the time behind the …" with the occluder word per work ("hill" for the arch, after
  plane 1; "pines" for Noon, after 1; "clouds" for Above, after 1; "pines" for Winter Print, after 1; "him" for The
  Reach, after 0): the local time (Cormorant, large) drawn as a plane **between** the planes, so the front planes
  overlap it, with a contact shadow; minutes roll on the real minute. Included in the download.
- **Always on** (for The Reach): a switch that renders a 1-bit Bayer-dithered version (as an always-on display
  would), with "pixels lit: 3.2%" computed.
- **The checklist:** a real `<table>` of the five works (guide, title, planes, sizes, palette chips from
  `manifest.json`), with links that work without JS: the still (`assets/scenes/<id>-still-l.webp`, "2048 × 1143 ·
  webp · 310 kB") and each plane (`<id>-z<k>-l.webp`). `download` attributes; clicking any also calls `take(id)`.
- Calm/no-JS: the checklist and downloads work; the preview draws once per change.

## EDITION `#edition` (85) — the edition · and VISIT `#visit` (99) — the footer

**Edition.** Eyebrow "The edition"; h2 "The planes, in *acrylic.*"; text: "Each work printed plane by plane on 3 mm
acrylic and hung 9 mm apart in an oiled oak case, so the depth is real and the light gets between the planes. 42 × 24
× 5.5 cm. An edition of sixty of each. £240." A **CSS 3D object**: the oak case (warm wood, square edges) with the
four planes of the chosen work as `<img>` sheets inside it, visible through the front and from the edges; it turns a
little with the pointer (or tilt), with a hairline of light along each acrylic edge; tabs choose the work. "Reserve
one" opens a `<dialog>`: a short form (name; how many) that sends nothing and says so: "Reserved, in principle. This
gallery is a demonstration: nothing has been sent and nobody will charge you." Dark oak room (`data-room="edition"`).

**Visit (footer).** `<footer class="room visit" id="visit" data-room="visit" data-module="visit">`. The **arch at
night**: a Diorama of `arch` with a deeper tint, the wordmark **Loggia** (huge, Cormorant) hung as an `insert`
between plane 0 and plane 1 — so the arch and the hill stand in front of the word; the moon a little fuller: it
has **waxed 1% for every minute you spent inside** (track time on the page from `performance.now()` at boot; draw
the lit part in a hook on plane 0 at `SCENES.arch.moon`). Copy: "Always open. Getting here: you're here." Columns: the
rooms (anchors), Visit (Plan — `data-plan-open`, Take one home, the edition), More sites (`../`), credits: "Paintings:
unknown painter, from a folder called layered-wallpapers. Curated by Noor Halloran; planes measured and conserved by
Teodor Vass (both fictional). Type: Cormorant, Instrument Sans, DM Mono (SIL Open Font License). Motion: GSAP, Lenis. Drawn in WebGL2."
and "© {{YEAR}} Loggia". `addStage(d, { hold: true })`. Calm: one frame.

---

# Your final report

Return: files you created or changed; what you built (centrepiece, details); how you checked it (which screenshots
at which sizes, what you fixed after looking); anything unfinished or known-imperfect; any change you need in a file
you don't own (exact request).
