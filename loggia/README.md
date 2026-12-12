# Loggia

The website of **Loggia**, a (fictional) small gallery that opens on your screen, and its show **Five Rooms Deep**:
five paintings that arrived as a folder called `layered-wallpapers`, each already cut into its planes (a sky behind, a
hill or a branch in front). The gallery takes them apart and **hangs them in depth**. Each room shows one way a flat
picture pretends to be deep (perspective, air, scale, order, light) and lets you work that trick by hand. Every
painting is drawn live, as real planes at real depths, by one small WebGL2 engine. Each has a slow life of its own in
the shaders: stars, a river, swaying pines, snow, a breathing shaft of light.

- **Live:** https://burgisimon.github.io/cant-beat-my-design-skills/loggia/
- No build step to publish: plain HTML, CSS and ES modules. `node loggia/tools/assemble.mjs` assembles the page from
  `src/` (the sections and CSS files in order → `index.html`, `css/loggia.css`). `build.mjs` at the repo root copies
  the result to `/loggia/` and stamps the cache-busting version, and `node build.mjs --serve` serves it with live
  reload.

## The engine

`js/diorama.js` is raw WebGL2 with no library. It puts each of a work's planes on a quad at its measured depth and
scales it about the camera, so that from the resting eye the planes compose exactly into the painting. Pointer
parallax, a push-in, a dolly zoom, a hinge that lifts the front plane, an exploded view and the orbit round it all come
from that one camera, and all are true to depth.

- **Life on each plane** is drawn in that plane's fragment shader:
  - The Threshold: stars and a moon.
  - Noon: a river and wind in the pines.
  - Winter Print: the seigaiha's shimmer and cranes.
  - The Reach: candle-light relief.
- **Particles:** snow, pollen and motes are points in the gaps between the planes, so they have depth too.
- **Hooks:** a room can hand the engine a GLSL hook (`vec4 hook(vec4 c, vec2 f, vec2 uv)`) with uniforms of its own:
  - Noon's air gauge.
  - The conservator's hatching of hidden paint.
  - The entrance's walk through the stone.
  - The footer's night.
- **Changing works:** paintings never slide or fade. A work changes by **strike-and-hang**: stagehands take the old
  planes out front first, a beat with the frame empty, then hang the new ones back first.
- **Assets:** `js/scenes.js` holds the five works:
  - each plane's crop, depth and life;
  - the conservator's labels;
  - the share of each plane never seen from the front, measured from the planes' alpha.

  The planes are in `assets/scenes/` as WebP at two sizes (2048 and 1280 wide; 2.4 MB for all 18 at the large size).
- **Contexts:** at most **three** contexts are live at once. `glLife()` in `core.js` keeps the rooms nearest the screen
  hung and takes down the farthest, however fast you scroll or jump. Without WebGL2 every room keeps its still or a
  paper version (`paper.js`).

## The rooms

Every section is its own HTML, stylesheet and module (`src/sections/NN-name.html`, `src/css/NN-name.css`,
`js/name.js`), started by `main.js` from the section's `data-module`.

| Guide | Room | What happens there |
| --- | --- | --- |
| 101 | **Entrance**: *The Threshold* · Perspective (`entrance.js`) | On a first visit the preloader's moon waxes as the four planes arrive, then flies up to the painted moon and becomes it: on wide screens the title's i is dotless and the moon is its tittle. The pointer (or a phone's tilt) moves the camera. "Climb the stairs" chases a light up the treads. Scrolling walks up to the door and through it: the arch and the hill come on toward you, the stone goes past the edges of the screen and the lit room beyond fills it |
| — | **Introduction**: the scenery dock (`hang.js`) | All 18 planes in CSS 3D, the five works as stacks of sheets at their measured depths. The scroll turns the dock to a three-quarter view and the planes stand apart. Point at a stack and it draws out of the rack, each plane's name and hidden share rising on a hairline |
| 102 | **Room I**: *Noon* · Air (`noon.js`) | An air gauge from 0 to 80 km (24 as painted) takes the painted haze off each plane or lays more on, by its distance. The pointer is the wind in the pines. "Fly out the branch" hauls the front plane up out on its lines and leaves a chalk outline where it hung (repoussoir) |
| 103 | **Room II**: *Above* · Scale (`above.js`) | A zoom ring from 18 to 300 mm, with a dolly zoom done by hand: the lookout keeps his size to the pixel while the planet behind him grows to fill the sky. On wide screens the scroll turns the ring, resting at each stop with a caption. Drag him and he swings on his wire, then goes back onto his mark of tape |
| 104 | **Room III**: *Winter Print* · Order (`print.js`) | Pull the print. A sheet of washi with its kentō marks; the cursor is a baren. Rub, and each block's ink comes up through the grain, back to front, each block nudged into register. After the fourth comes the seal; the impression lifts off and the painting under it is live |
| 105 | **Room IV**: *The Reach* · Light (`reach.js`) | Hold the light: the window, a candle (the pointer, a drag or the arrow keys) or from below. The engine relights his relief and throws his shadow across the real gap to the wall. The page dims as you walk in and the darks open as pupils do. Left alone, the candle drifts as if someone else had taken it |
| — | **Conservation** (`behind.js`) | One work at a time on the conservator's bench, under a white lab light. Lift the front plane on its hinge and every part the planes in front hide is hatched in ultramarine, beside Teodor Vass's numbers and a section drawn from the side. The Threshold's stair plane slides out to stand beside the painting: 99.9% of it is never seen |
| — | **The Print Room** (`take.js`) | Take one home: re-hang any work for your screen, 16:9, 21:9 or a phone; the free planes are hung again for the shape and can be dragged. Download a PNG at its honest size, with the local time hung between two planes if you like |
| — | **The edition** (`edition.js`) | The planes in acrylic and oak, a case in CSS 3D lit by a spot as it turns. Choosing a work lifts the sheets out through the slots and lowers the next set in. A reservation slip that sends nothing, and says so |
| — | **Footer** (`visit.js`) | The Threshold at night, the lamp on inside the door, and the wordmark cut from board, hung on two wires between the sky and the arch. The moon has waxed 1% for every minute you have spent inside |

## The shell

| Module | What it adds |
| --- | --- |
| `header.js` | A bar in the colours of the room you are in. A mini floor plan with your room lit, and the work's guide number rolling like an odometer. Room tone, the Plan, and Take one home with a red dot for every work taken. After 22:00 it minds your step |
| `ui-plan.js` | The Plan: the whole gallery as a floor plan in hairlines, in the colours of the room you are in; each room a link, and a guide keypad that takes the works' numbers (101–105) |
| `ui-doorway.js` | Rooms meet at doorways shaped like the arch's opening, or by the lights coming up; no section simply scrolls into the next |
| `ui-cursor.js` | A cursor that names the plane under it ("Plane 3 · Hillside") and says what a hold or a click will do |
| `ui-stages.js` | The wires each plane hangs from, set swinging a little by the scroll; hold on a painting to part its planes, which find their register again as a print's blocks do |
| `ui-focus.js` | Focus marks: four corner ticks that frame whatever has the keyboard's focus |
| `ui-tone.js` | Room tone, what each room sounds like when nobody is talking (WebAudio, very quiet, off until asked for) |
| `ui.js`, `reveals.js` | Anchors that glide and take the focus along; keys 1–5 to walk to a work; the tab's title, icon and colour per room; the citation on copy; titles that rise out of their lines |
| `main.js` | Starts the rooms; tracks the room whose wall is under the header; lands deep links exactly, and keeps your place through a resize or a turn of the phone |

## Quality

- **Reduced motion:** every effect resolves to the resting design. Under `prefers-reduced-motion` (or `?reduced` in the
  URL) nothing glides or loops, each painting is drawn once per change, and every control still works.
- **Without JavaScript:** every room reads, each painting as its still with its wall label and numbers.
- **Keyboard and screen readers:** a skip link and focus marks on everything; tabs, radios, ranges and the ring all
  work from the keys, and every painting has a description and a live readout of what a control has done. Forced
  colours are supported, and the type follows the visitor's own default size.
- **Screens:** from 360 px to wide screens with no horizontal scroll, landscape phones included. Pins only from 1000 px
  up, and never under reduced motion. Loops run only on screen and while the tab is visible, and Lenis only where
  there is a wheel.

## Tools (not published)

| | |
| --- | --- |
| `tools/assemble.mjs` | Assembles `index.html` and `css/loggia.css` from `src/` (`--watch` to keep doing it) |
| `tools/shoot.mjs` | Photographs the page at any size, place or state, or one element (`--el`), and reports console errors |
| `tools/og.mjs` | Renders `assets/img/og.jpg`, the share image: the entrance as it stands, without the header's links and the buttons |
| `tools/BRIEF.md` | The brief every room was built to: page order, the engine's contract, design language, voice and the show's facts |

## Credits

- **The paintings** come from a folder of layered wallpapers, each already cut into its planes. Their painter is
  unknown; check the source's licence before using them commercially. They were converted to WebP and measured; they
  are not otherwise altered.
- **Type:** [Cormorant](https://github.com/CatharsisFonts/Cormorant),
  [Instrument Sans](https://github.com/Instrument/instrument-sans) and [DM Mono](https://github.com/googlefonts/dm-mono)
  (SIL Open Font License), self-hosted; licences are in `assets/fonts/`.
- **Libraries:** [GSAP](https://gsap.com) 3.13 with ScrollTrigger and SplitText (GSAP standard license) and
  [Lenis](https://github.com/darkroomengineering/lenis) (MIT), vendored in `vendor/`. The planes are drawn by the
  site's own WebGL2 engine.
- **The fiction:** Loggia, its curator Noor Halloran, its conservator Teodor Vass and the edition are fictional. The
  planes, their depths as hung and the share of each that is never seen from the front are measured from the files. It
  is a design study, not a product.
