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
| Night | The same meadow after hours: night sky, stars and a moon, moonlit river, fireflies over the irises (After hours, further down the page) |

The same renderer draws the painting three times on the page, each on its own canvas: the hero, After hours and
the closing call. It draws only while on screen, caps the device pixel ratio, and drops resolution if the device
struggles. Without WebGL, or before it is ready, the painted picture is there as a plain image.

## What moves, and where

| Module | What it adds |
| --- | --- |
| `intro.js` | First visit in a tab: the logo's sixteen pixels pop in on white and count the meadow in; the mark flies to its place in the header, the morning mist lifts off the painting from the foot up and the headline rises letter by letter. A repeat visit or a deep link only lifts the mist |
| `hero.js` | The painting (above); two butterflies that wander over the irises and keep their distance from the pointer; "beautifully." ripples when touched; the type drifts up and fades as the view pushes in |
| `header.js` | Past the hero the header gathers a frosted bar, the section links (the current one marked) and a Start building button; it steps aside while reading down and returns on the way up; a hairline fills with the page; over the night it turns dark |
| `dialogs.js` | Start building and Sign in as native dialogs: a soft entrance, the mark's pixels, a checked email, a busy state and an answer (there is no backend) |
| `ui.js` | A cursor that says what a click will do, magnetic buttons, light that follows the pointer over the violet buttons, anchors that glide, a tab title that waits for you |
| `reveals.js` | Blocks that fade up and titles whose lines rise as they enter |

Below the hero every section is its own HTML, stylesheet and module (`src/sections/NN-name.html`,
`src/css/NN-name.css`, `js/name.js`), started by `main.js` from the section's `data-module`:

| Section | What happens there |
| --- | --- |
| Proof (`proof.js`) | "Trusted by 14,000+" counts up once; the products made with Lansen drift past in an endless row that hurries and leans with the scroll and slows under the pointer |
| Manifesto (`manifesto.js`) | The statement lights up word by word as it is read (and dims again on the way back); a pressed iris in the margin draws itself stroke by stroke, takes its wash of colour and is taped down; the facts count up |
| Product (`product.js`) | One idea through the four movements. On desktop the app window pins for about four screens and is scrubbed from a 2 a.m. note typed into quick capture, through a brief where Wren asks questions and a board with a Focus timer, to a waitlist that rolls up and a Launch button that lets go of a few iris pixels. Phones get a small window per step, each playing its moment once |
| Features (`features.js`) | Six cards, six small living demos: late-night notes arriving in the inbox, Focus fields (River, Rain, Night meadow) generated live with WebAudio, noisy pings folding into one evening letter, a week drawn as a hill you can scrub, a line that decrypts as the lock opens |
| After hours (`night.js`) | The hero's meadow again, carried by the scroll from golden hour through the afterglow into night: stars, a moon, a moonlit river and fireflies over the irises, captions crossing the sky and a clock rolling from 6:40 PM to 2:12 AM. The header turns dark over it |
| Voices (`voices.js`) | Dawn comes up; seven index-card notes are dealt onto the fog and highlighted. The row drags and throws with inertia (native swipe on touch), the cards lean with its speed, and a timeline of the night shows how far you have read |
| Pricing (`pricing.js`) | The monthly/yearly switch rolls every price digit by digit, "Save 17%" lets a few pixels fly, a beam of light travels the Maker card's border, and "Compare plans" opens the table. The switch works without scripts (CSS `:has`) |
| FAQ (`faq.js`) | An accordion of buttons, one answer open at a time, arrow keys between the questions, a row of eight pixels marking the open one |
| Closing call (`cta.js`) | The painting returns as a wide band rising out of the fog, with a field of iris pixels over the mist that lights around the pointer and sends a ring out on a click |
| Footer (`footer.js`) | "It's 6:09 PM where you are": the visitor's own time, each new minute rolling in; the giant wordmark's letters rise one by one and lean toward the pointer like stalks toward the light |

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
