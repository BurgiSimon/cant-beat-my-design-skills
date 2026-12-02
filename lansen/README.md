# Lansen

A landing page for **Lansen**, "the calm workspace for founders and creators turning late-night ideas into products",
recreated from one hero shot and grown into a full page in the same language. The shot: a painted meadow under white
morning fog, a winding river, violet irises and two deer, the headline "Build quietly. / Launch *beautifully.*" in
Instrument Serif with its second line in iris violet, and one glossy violet button.

- **Live:** https://burgisimon.github.io/cant-beat-my-design-skills/lansen/
- No build step to publish: plain HTML, CSS and ES modules. The page is assembled from `src/` by
  `node lansen/tools/assemble.mjs` (sections and CSS files in order → `index.html`, `css/lansen.css`); `build.mjs` at
  the repo root copies the result to `/lansen/` and stamps the cache-busting version; `node build.mjs --serve` serves it
  with live reload.
- The hero is measured against the shot at 1440 × 832 (`node lansen/tools/compare.mjs` sets a photograph of the page
  against it): its type, logo and buttons lie on the shot's to within a pixel or two. Sizes there are the shot's own,
  in its pixels (`--u` is 1px of the 1440-wide shot); under 900px the hero has a layout of its own.

## The painting

`tools/plate.py` cuts the painting out of the shot: the headline, subtitle, logo and the Sign in pill are painted out of
the fog by diffusion, the Start Building button and its glow row by row (the sky behind it is horizontal, so this
keeps the horizon straight), and a breath of grain goes back over the filled areas. It also makes a data map from the
painting's own colours: **depth** (far at the horizon, near at the foot, the trees down both edges forward, the irises
just in front of their grass), **water** (the river, found by its cyan and held to its course) and **sway** (grass,
irises and leaves, nearer more; not the deer, not the river).

`js/meadow.js` draws it in one raw-WebGL fragment shader:

| | |
| --- | --- |
| Fit | The painting is fitted so its horizon lies just under the button at any size, as in the shot; above it the white fog simply carries on |
| Wind | Grass, irises and leaves sway, and gusts roll across the meadow as travelling bands of lighter green |
| Pointer | The meadow leans with the pointer (2.5D: near things move more than far ones), the grass parts round it and the irises it passes light up |
| River | Its surface drifts toward you and its light breaks up; glints slide downstream |
| Air | Cloud shadows cross the meadow, haze breathes on the horizon, pollen drifts in the light |
| Mist | The intro lifts the morning mist off the painting from the foot up; scrolling away lays it back as the view pushes into the meadow |
| Night | The same meadow after hours: night sky, stars and a moon, moonlit river, fireflies over the irises (used further down the page) |

It draws only while on screen, caps the device pixel ratio, and drops resolution if the device struggles. Without
WebGL, or before it is ready, the painted picture is there as a plain image.

## What moves, and where

| Module | What it adds |
| --- | --- |
| `intro.js` | First visit in a tab: the logo's sixteen pixels pop in on white and count the meadow in; the mark flies to its place in the header, the morning mist lifts off the painting from the foot up and the headline rises letter by letter. A repeat visit or a deep link only lifts the mist |
| `hero.js` | The painting (above); two butterflies that wander over the irises and keep their distance from the pointer; "beautifully." ripples when touched; the type drifts up and fades as the view pushes in |
| `header.js` | Past the hero the header gathers a frosted bar, the section links (the current one marked) and a Start building button; it steps aside while reading down and returns on the way up; a hairline fills with the page; over the night it turns dark |
| `dialogs.js` | Start building and Sign in as native dialogs: a soft entrance, the mark's pixels, a checked email, a busy state and an answer (there is no backend) |
| `ui.js` | A cursor that says what a click will do, magnetic buttons, light that follows the pointer over the violet buttons, anchors that glide, a tab title that waits for you |
| `reveals.js` | Blocks that fade up and titles whose lines rise as they enter |

## Quality

- Every effect resolves to the resting design. Under `prefers-reduced-motion` (or `?reduced` in the URL) nothing
  animates, the painting is drawn once and the page is complete. Without JavaScript the whole page reads.
- Keyboard: skip link, a focus ring on everything, dialogs that keep focus inside and give it back.
- From 360 px to wide screens with no horizontal scroll. Canvases and loops run only while on screen and while the
  tab is visible; Lenis only where there is a wheel.

## Tools (not published)

| | |
| --- | --- |
| `tools/plate.py` | Cuts the painting and its data map out of `tools/shot.webp` (Pillow and numpy) |
| `tools/assemble.mjs` | Assembles `index.html` and `css/lansen.css` from `src/` (`--watch` to keep doing it) |
| `tools/compare.mjs` | Photographs the hero at 1440 × 832 and sets it against the shot (blend, difference, numbers) |
| `tools/shoot.mjs` | Photographs the page at any size, scroll position or state, and reports console errors and overflow |
| `tools/BRIEF.md` | The brief every section was built to: design language, toolkit, quality bar, voice and product facts |

The share image is the hero at 1200 × 630 under reduced motion (`node lansen/tools/shoot.mjs --w 1200 --h 630 --reduced`),
saved as `assets/img/og.jpg`.

## Credits

- Design: recreated from a Lansen hero shot; its painting is cut from that shot. Everything below the hero is
  extrapolated.
- Type: [Instrument Serif](https://github.com/Instrument/instrument-serif) and [Inter](https://github.com/rsms/inter)
  (SIL Open Font License), self-hosted; licences in `assets/fonts/`.
- [GSAP](https://gsap.com) 3.13 with ScrollTrigger and SplitText (GSAP standard license) and
  [Lenis](https://github.com/darkroomengineering/lenis) (MIT), vendored in `vendor/`.
- Lansen, its people, products and numbers are fictional. It is a design study, not a product.
