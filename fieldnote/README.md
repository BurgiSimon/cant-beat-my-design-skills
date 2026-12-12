# Fieldnote

The website of **Fieldnote**, a (fictional) independent print quarterly "for people who go outside and look", for its
fourteenth issue, *Weather*. The issue's cover is a live hero taken whole from
[Lifelike Heroes](https://github.com/BurgiSimon/lifelike-heroes) (`src/meadow`): the word *Weather* in steel Bodoni
capitals, standing in a WebGL meadow under an evening sky after a storm. The rest of the page is the inside of that
issue, built round it: the contents, the editor's letter, five features and the back of the magazine, each a page of
its own with its folio, in one magazine's language.

- **Live:** https://burgisimon.github.io/cant-beat-my-design-skills/fieldnote/
- No build step to publish: plain HTML, CSS and ES modules. The page is assembled from `src/` by
  `node fieldnote/tools/assemble.mjs` (sections and CSS files in order → `index.html`, `404.html`, `css/fieldnote.css`); `build.mjs`
  at the repo root copies the result to `/fieldnote/` and stamps the cache-busting version; `node build.mjs --serve`
  serves it with live reload.

## The cover

`js/meadow/` is the Meadow from Lifelike Heroes, mounted as it is by `js/hero.js`. It is three.js (r187, cut down to
what it uses by `tools/three-bundle.mjs` and vendored as `vendor/three.min.js`) in WebGL2: up to 80,000 instanced
blades of grass on a rolling field (30,000 on the low tier), wild flowers, seed heads drifting in the light, the word
extruded from Bodoni Moda 600 in rusted steel, an HDRI sky with a low sun, and a post pass (depth of field, bloom,
AgX, grain). Click the field to sow a flower, drag to sow a row; the cover's buttons do the same and send a gust;
the wind has a WebAudio voice, off until asked for.

What changed in the move: the imports point at the vendored three and at `js/meadow/` (its kit and sound came along),
the textures live in `assets/meadow/` (credits there), shader error checks are off in production, and it reports its
loading (`onProgress`) so the intro can count the blades. `?q=low|high` pins its quality tier; otherwise a governor
picks one for the device. Without WebGL, under reduced motion before it draws, or without scripts, a photograph of the
same meadow stands in its place.

How it is kept light on a first visit, when nothing is in the browser's caches yet:
- Its plates are fetched and decoded off the main thread (`createImageBitmap`, checked once against a two-pixel probe,
  with three's own loader as the fallback), and a small frame or `?q=low` takes half-size plates.
- Every program it needs, the word's silhouette included, is built with `compileAsync` before the first frame is drawn
  (with `KHR_parallel_shader_compile` the main thread never waits on the driver), and nothing is drawn before that.
- Once its first frame is in, it holds still under the intro's sheet until the gust, as it does under the contents.
- A deep link far down the page leaves it unbuilt, the photograph standing, until the reader comes back up to it.

## What moves, and where

| Module | What it adds |
| --- | --- |
| `intro.js` | First visit in a tab: the cover typed in characters (a sky of wind streaks along the wind, a field of grass rows leaning with it, the low sun's glare, flowers), the word in rust exactly where the steel one will stand, while the real field is planted underneath and counted, blade by blade. When it is ready a gust front sweeps the type away left to right, the word blows off as particles, and the same gust goes through the real grass. Repeat visits, deep links and reduced motion skip it |
| `hero.js` | Mounts the Meadow; keeps the cover pinned while the contents slide over it, the frame drifting up and the veil darkening as it goes; the cover lines, the issue's tapes and the two buttons; the cursor says "Sowing a row" while you drag |
| `header.js` | The masthead: a bar gathers past the cover and takes the tone of the page under it (paper, field, sky); the folio is an odometer that rolls to the page you are on; the current feature is marked in the nav; a hairline fills with the page; it tucks away while reading down; the sound switch; the phone menu |
| `ui.js` | A weathervane for a cursor: it heads into the pointer's own wind on a spring, and left alone it swings back to the cover's wind (west-south-west) and hunts a little, as vanes do; it says what a click will do; a gust from the cover kicks it round. Magnetic buttons, anchors that glide (each a step in the history), a tab title that waits for you ("The wind's still up") |
| `reveals.js` | Blocks that fade up, titles whose lines rise, rules and figures that draw themselves |

Every section below the cover is its own HTML, stylesheet and module (`src/sections/NN-name.html`,
`src/css/NN-name.css`, `js/name.js`), started by `main.js` from the section's `data-module`:

| Page | Section | What happens there |
| --- | --- | --- |
| 004 | Contents (`contents.js`) | The fourteen pieces in the order they are printed, grouped into the front, the well and the back with their page bars. Point at a line and a taped print follows the pointer, swinging with its speed, showing a picture drawn live for that piece (footprints in snow, rooks in bare branches, a cumulus building, rain drying on a flagstone, hail on slate, haar round a lighthouse, star trails over the Old Station…). On touch each line has a small print of its own. The top edge of the paper turns over the pinned cover |
| 008 | The letter (`letter.js`) | The editor's letter, lit word by word as it is read, with a rust W drop cap and the signature drawn in one stroke; the weather at the moment of the cover typed out on a teleprinter; the issue in numbers and a countdown, by odometer, to 09:00 on the day it is out |
| 014 | The Beaufort scale (`beaufort.js`) | The hay meadow above the Old Station drawn in characters, and the wind taken from force 0 to 12 through it as you scroll (pinned on a desktop): smoke, the vane, the flag, the pond, the hawthorn, a walker, slates and the chimney pot do what the Met Office says they do, until at force 12 the page goes white with spray. A Bodoni numeral on a reel, the speeds, the Met Office's words and the field's own, a wind barb, a slider (arrow keys too), the wind's own sound, and the whole scale as a table |
| 030 | Clouds (`clouds.js`) | A cloud atlas for the impatient: the ten genera drawn live on one WebGL2 canvas, each plate made to be told apart at a glance. On a desktop a pinned climb from the ground to 13 km beside an altitude rail (height, the standard atmosphere's temperature and pressure, and the heat at which a kettle boils there); drag or fling the plates; an index of the ten by level, each a link (`#cloud-ns` lands on its plate). Each genus is a program of its own, built in the background (in parallel where the driver can, the plate in front first) only once the cover is live and the intro over, or when the section comes near; until then each plate shows a painting of itself and crossfades to the live one |
| 052 | Barograph (`barograph.js`) | A week on the moor as the pen drew it: the chart's curved hour lines, the week's trace drawn by the pen on its arm as you scroll (the low of 978 hPa at 03:40 on Wednesday, the pen shaking in the gale), the notes pinned where the pen passed them, an aneroid dial with its set hand, the reading on rolling digits, a crosshair, a strip to set the pen by hand, and the week in numbers |
| 170 | Your sky (`sky.js`) | The sky over the Old Station, or over the reader, worked out in the page (the sun by NOAA's method, the moon by Meeus's): a plate whose colour follows the sun through the twilights, with the real stars, the moon at its phase, meteors near their peaks, and a strip to scrub through the day; sunrise, sunset, the twilights and the moon in numbers; the light coming back from December to the equinox; and an almanac of the dates worth a cold night out |
| 176 | Subscriptions (`subscribe.js`) | The issue in your hand, a magazine in CSS 3D that tilts toward the pointer and turns to its spine and back; the four offers, with a switch between UK and rest-of-the-world prices that roll; one native dialog as the order slip (no backend: it says so); and the back issues on a shelf you can drag, each with how it was made |
| — | The colophon (`footer.js`) | The almanac letter, sent four times a year at the solstices and equinoxes, with the next four dates worked out; the masthead, the colophon (each face named in itself) and the credits; the reader's own time; and "Fieldnote" edge to edge, its letters filled with the cover's sky drifting by, over a verge of grass you can sow and that the cover's gusts reach |

## Across the page

- **One wind.** Every 25 to 70 seconds a gust goes down the page, and the cover's button sends one too; whatever is
  on screen answers it briefly, one thing a screen: the foot of a print on the contents page lifts, the free end of
  the letter's taped weather plate rises, the Beaufort figure quivers, the clouds run on, the barograph's pen shivers,
  the thorn on the sky's plate bends, the footer's verge lies over.
- **The release clock.** Everything that counts down to the issue (the masthead's Pre-order, the letter's countdown,
  the subscription page, the footer's next letter) turns over by itself at 09:00 on 21 December, while the page is open.
- **A magazine's pages.** Each section opens with a running head and its folio, ends on an end mark and "Next, p. NNN",
  and the paper's edge shows where a sheet of a different stock begins.
- **Print.** The issue prints on A4: the cover as its photograph, the pinned features laid flat, the controls left
  out, ending on the colophon (22 pages).
- **Lost.** `404.html` is a page of the magazine; the site's own 404 sends lost addresses under `/fieldnote/` there
  with `?from=`, and it says which one was looked for.

## Quality

- Every effect resolves to the resting design. Under `prefers-reduced-motion` (or `?reduced` in the URL) nothing
  animates, the cover is drawn once, the pinned sections become plain pages and everything is complete. Without
  JavaScript the whole issue reads, the cover as a photograph.
- Keyboard: skip link, a focus ring on everything, every slider and strip works from the keys, dialogs keep focus
  and give it back.
- From 360 px to wide screens with no horizontal scroll; phones get layouts of their own where a pin would not suit
  them. Canvases and loops run only while on screen and while the tab is visible; Lenis only where there is a wheel.
- The page starts in pieces, each section in a task of its own in page order, so the intro's frames and input go
  between them. The grain is a little larger than the screen and is not there under the intro.
- Links, deep links and Back all land the same way, a section's top at the top of the screen. A deep link is laid out
  and taken to its place unseen, then fades in there, rather than passing other sections on the way.

## Tools (not published)

| | |
| --- | --- |
| `tools/assemble.mjs` | Assembles `index.html`, `404.html` (from `tools/404.html`) and `css/fieldnote.css` from `src/`, setting no-break spaces between numbers and their units and dates |
| `tools/shoot.mjs` | Photographs the page at any size, scroll position or state, and reports console errors and overflow (`--q low\|high` sets the cover's tier; `--intro` plays the first visit) |
| `tools/og.mjs` | Renders `assets/img/og.jpg`, the share image: the live cover at 1200 × 630 without the header's links and the buttons |
| `tools/three-bundle.mjs` | Builds `vendor/three.min.js` from three.js, cut down to what the cover uses |
| `tools/BRIEF.md` | The brief every section was built to: page order, design language, toolkit, quality bar, voice and the magazine's facts |

## Credits

- The cover: the Meadow from [Lifelike Heroes](https://github.com/BurgiSimon/lifelike-heroes). Its sky, rust and
  grass textures are from [Poly Haven](https://polyhaven.com) (CC0); see `assets/meadow/CREDITS.md`.
- Type: [Bodoni Moda](https://github.com/indestructible-type/Bodoni) by Owen Earl,
  [Mona Sans](https://github.com/github/mona-sans) and [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono)
  (SIL Open Font License), self-hosted; licences in `assets/fonts/`.
- [three.js](https://threejs.org) (MIT), [GSAP](https://gsap.com) 3.13 with ScrollTrigger and SplitText (GSAP standard
  license) and [Lenis](https://github.com/darkroomengineering/lenis) (MIT), vendored in `vendor/`.
- The weather, the sky and the science are real: the Beaufort scale and its land descriptions as the Met Office gives
  them, the WMO's ten cloud genera and Luke Howard's names, the International Standard Atmosphere, the sun and moon
  from published astronomical algorithms. Fieldnote, its people, issues, prices and the Old Station are fictional. It
  is a design study, not a product.
