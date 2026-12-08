# Meridian

A landing page for **Meridian**, "the scenic route to shipped work": a project-planning tool that runs work like a
railway (every project a line, its milestones stations, its risks signals, its due date an arrival). It is recreated
from three frames of its footer and grown into the whole page that footer closes, in the same language.

The frames: a white page with a hairline across its top; the wheel mark and the "meridian" wordmark in a serif, the
tagline and "© 2026 Meridian Works LTD."; three columns of links (Explore, Journeys, Depot); and under them a sepia
engraving of a stone viaduct, a steam train crossing it (two open wagons, a tender with its coal, a tall-chimneyed
engine) and engraved cumulus steam rolling back from the chimney.

- **Live:** https://burgisimon.github.io/cant-beat-my-design-skills/meridian/
- No build step to publish: plain HTML, CSS and ES modules. The page is assembled from `src/` by
  `node meridian/tools/assemble.mjs` (sections and CSS files in order → `index.html`, `css/meridian.css`); `build.mjs`
  at the repo root copies the result to `/meridian/` and stamps the cache-busting version; `node build.mjs --serve`
  serves it with live reload.
- The footer is measured against the second frame at 1440 × 808 (`node meridian/tools/compare.mjs` sets a photograph
  of the page's foot against it): the type, the logo and the columns lie on the frame's to within a pixel, the arches
  on its arches, and the resting train where the frame has it.

## The engraving

Nothing in the footer is a picture. `js/engraving.js` draws it in Canvas 2D, in design units (1 unit is 1px of the
1440-wide frame; the scene is 640 units tall and scales with the screen), in the frames' sepia ink on white:

| | |
| --- | --- |
| Viaduct | Coursed ashlar, every stone with a drafted margin and a few burin marks; round arches of seventeen voussoirs and a keystone over stilted imposts; each opening's soffit seen obliquely, dark and hatched along its depth with its joints; a parapet of coping, balusters and a corbelled cornice, with a pilaster over every pier |
| Train | Two open wagons, a tender heaped with coal and an engine with a tall chimney, its body drawn once into sprites; its wheels, spokes, coupling rod, connecting rod, crosshead and piston drawn live, turning as it runs |
| Steam | Engraved cumulus: each chuff is a body, a crown of lobes and a hanging lobe or two, every lobe a lumpy outline with a crescent of hatching on its shadow side and a curl when it is large. The fills stay opaque (the steam hides what is behind it, as it does in the frames) and only the ink fades |

`js/footer.js` sets it in motion:

- **Building.** When the footer comes into view the viaduct is engraved course by course from the ground up, stone by
  stone, left to right; the train steams in once the deck is laid.
- **Running.** The train crosses with the scroll: scrolling hurries it, stopping lets it settle back to its own pace.
  It chuffs every half turn of its driving wheels (now and then it skips one), with a draft column from the chimney
  that ties the plume together; the steam rises, spreads and drifts back on the wind. When it has gone, another comes
  a few seconds later.
- **Pointer.** The pointer parts the steam, which closes again behind it. Over the train the cursor says "Pull the
  whistle", and a click (or the whistle button, for the keyboard) sounds a three-chime whistle made in WebAudio while
  the steam jets from the whistle.
- The viaduct is drawn once into its own canvas and only redrawn on resize; the train and steam are drawn only while
  the footer is on screen and the tab is visible.
- Under reduced motion the scene is drawn once, at rest, with the train mid-span and a plume that has had five
  seconds to form (seeded, so it is the same every time). Without scripts it is a picture of that rest
  (`assets/img/viaduct.webp`), which visitors with scripts never download.

## What moves, and where

| Module | What it adds |
| --- | --- |
| `hero.js` | A departures board of real split flaps (`flap.js`: each cell a top and bottom leaf flipping through the spindle on the Web Animations API) listing the crew's projects. Every few seconds a train advances: on time, boarding, departed, shipped; a shipped row rolls up and the next project comes in at the foot. A clock flaps the minutes. Behind the headline a wireframe globe (orthographic meridians and parallels on a canvas) turns and leans toward the pointer; the board tilts back as you scroll past |
| `header.js` | A frosted bar once you scroll, a rail along its foot that fills with the page with a small engine running along it, the current section marked, a full-screen menu on small screens; it steps aside while reading down and returns on the way up |
| `proof.js` | The crews on board drift past like station names from a window; the scroll hurries them along and they lean with its speed |
| `dialogs.js` | Get a ticket and Sign in as native dialogs. The fare is picked from the button that opened it; on sending, a ticket prints out of a slot in two pushes (its number and barcode made from the email) and is punched |
| `ui.js` | A cursor that says what a click will do, magnetic buttons, anchors that glide (a link to a journey opens its tab), the header's wheel turning with the scroll, a tab title that waits for you |
| `reveals.js` | Blocks that fade up and titles whose lines rise as they enter |

Below the hero every section is its own HTML, stylesheet and module (`src/sections/NN-name.html`,
`src/css/NN-name.css`, `js/name.js`), started by `main.js` from the section's `data-module`:

<!-- @sections -->

## Quality

- Every effect resolves to the resting design. Under `prefers-reduced-motion` (or `?reduced` in the URL) nothing
  animates: the board shows its departures, the globe and the footer are drawn once. Without JavaScript the whole
  page reads.
- Keyboard: skip link, a focus ring on everything, tabs with arrow keys, dialogs that keep focus inside and give it
  back, the train's whistle on a button.
- From 360 px to wide screens with no horizontal scroll. Canvases and loops run only while on screen and while the
  tab is visible; Lenis only where there is a wheel.

## Tools (not published)

| | |
| --- | --- |
| `tools/assemble.mjs` | Assembles `index.html` and `css/meridian.css` from `src/` (`--watch` to keep doing it) |
| `tools/compare.mjs` | Photographs the foot of the page at 1440 × 808 and sets it against `tools/shot.png` (blend, difference) |
| `tools/shoot.mjs` | Photographs the page at any size, scroll position or state, and reports console errors and overflow |
| `tools/BRIEF.md` | The brief every section was built to: design language, toolkit, quality bar, voice and product facts |
| `tools/shot*.png` | The three frames the footer is recreated from |

The poster (`assets/img/viaduct.webp`) is the footer's scene at rest under reduced motion at 2880 × 1280, and the share
image (`assets/img/og.jpg`) the footer at 1200 × 630, its scene trimmed to fit.

## Credits

- Design: recreated from three frames of a Meridian footer. The engraving is drawn in code, not cut from them, and
  everything above the footer is extrapolated.
- Type: [Newsreader](https://github.com/productiontype/Newsreader), [Inter](https://github.com/rsms/inter) and
  [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono) (SIL Open Font License), self-hosted; licences in
  `assets/fonts/`.
- [GSAP](https://gsap.com) 3.13 with ScrollTrigger and SplitText (GSAP standard license) and
  [Lenis](https://github.com/darkroomengineering/lenis) (MIT), vendored in `vendor/`.
- Meridian, its crews, people, quotes, prices and numbers are fictional. It is a design study, not a product.
