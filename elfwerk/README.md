# Elfwerk

The site of **Elfwerk**, a (fictional) software studio of eleven engineers in Solothurn's old town. The name comes
from the town's number: Solothurn was the eleventh canton to join the Confederation, and the town counts eleven of
nearly everything, from its churches and chapels and its fountains to the bells and altars of its cathedral.

The hero is a full-screen pixel-art view of Solothurn as seen from a drone hovering over the Aare: the river and the
quay in front, the Landhaus, Palais Besenval and the roofs of the old town behind, with St. Ursen's dome and bell
tower, the Zytglogge and the Franciscan church rising above them. Beyond lie the Aare plain and the Weissenstein
ridge of the Jura. Nothing in it is a bitmap: the whole picture is painted in code, pixel by pixel, when the page
loads.

The hero is live. The Aare flows past the quay and carries the town's reflection, clouds drift over the Jura, swans
and a Weidling boat ride the current, people walk the quay and cross the footbridge, the Solothurn flag flies on the
Landhaus and now and then a flock of birds crosses the sky. Below it, the page shows the studio in small windows onto
the same world, and the footer is the same view at sunset: the sun going down on the Weissenstein, the town lit amber,
the first windows and lamps coming on and a violet Aare carrying the sun's path. In dark mode the hero and the windows
turn to night: floodlit cathedral, lit windows, lamps along the quay and a moon on the water.

**Status:** the static hero was approved; the animation, the rest of the site, the dark mode, the German page and the
sunset footer are up for review.

## The page

| Section | What it is |
| --- | --- |
| Hero | The live drone view, a headline on the water and a small drone HUD (position, heading, altitude, the Aare's temperature) |
| Intro | Why eleven, and four figures: eleven people, the year they started, the systems they run, the uptime |
| Services | Design, build and run, each under a window onto a part of the town; the third window is live and shows the river flowing under the footbridge |
| Work | Four case studies for (fictional) Swiss clients, each with one result |
| Rules | Eleven rules the studio works by, on the colour of the Aare |
| Studio | A pinned window onto the old town and the eleven people, each a 12 × 12 pixel portrait drawn in code |
| Contact | Address, phone and mail, and a form that checks what it needs and then explains that it sends nothing |
| Footer | The same view at sunset, live, with the links and the small print over the water |

## English and German, day and night

The page is in English at `/elfwerk/` and in Swiss Standard German at [`de/`](de/index.html): the same markup with
every text translated, in Swiss spelling (no ß). Each names the other as its alternate. The selector in the top bar
links the two and carries the address's #section across, so a reader who followed a section link lands on the same
section in the other language.

The page follows the system's colour scheme until the visitor chooses with the button beside the selector, and the
choice is kept in `localStorage` (`elfwerk-theme`). A small script in the page's head sets the theme before the first
paint, so a dark page never flashes light. In dark mode the hero and the windows show the town at night and the
sections take a deep blue palette from the same CSS tokens. Switching dissolves the hero and the windows into the
other hour through a 4 × 4 Bayer pattern, in eight steps at the picture's 15 frames a second
([dissolve.js](js/dissolve.js)); with reduced motion the picture simply changes. The footer keeps its sunset in both.

## How the picture is made

The town is one world, 1024 × 640 pixels, painted on the CPU into a `Uint32Array` and then shown through a window
that fits the screen. The window is magnified by a whole number of device pixels with smoothing switched off, so
every pixel stays square and crisp at any size.

- **The camera** ([geometry.js](js/scene/geometry.js)) is a simple perspective. Each row of the town has a depth `z`,
  and `sx`/`sy` project ground points towards one vanishing point on the horizon. The camera sits a little above the
  roofs, far enough back to see the river and high enough to look over the quay.
- **The painter** paints back to front: the sky and clouds ([sky.js](js/scene/sky.js)), the Jura
  ([jura.js](js/scene/jura.js)), the plain ([plain.js](js/scene/plain.js)), the town's rows of houses
  ([town.js](js/scene/town.js), [buildings.js](js/scene/buildings.js)) with the landmarks drawn by hand around
  their projected anchors ([landmarks.js](js/scene/landmarks.js)), then the quay with its plane trees and lamps
  ([quay.js](js/scene/quay.js)). [world.js](js/scene/world.js) sets the order and returns the picture in layers:
  the sky, each cloud on its own, the land, and the footbridge, which passes in front of the water. While it paints,
  the landmarks and houses note where their windows, lamps, flagpole and bridge are ([marks.js](js/scene/marks.js)),
  for the night and for the life on the scene.
- **The river** ([water.js](js/scene/water.js)) mirrors whatever is above the waterline in the current frame, then
  sways, streaks and darkens the reflection with depth. Each row of water has a ripple table that loops seamlessly
  and slides with the current, faster near the camera, so the river is drawn by shifting tables, not by noise
  computed every frame.
- **The look**: one palette ([color.js](js/scene/color.js)) with light from the south-west, warm in the sun and cool
  in the shade; seeded noise and 4 × 4 Bayer dithering ([noise.js](js/scene/noise.js)); and a small raster library
  for lines, polygons and ellipses ([layer.js](js/scene/layer.js)). The same seed gives the same town every time.
- **The framing** ([main.js](js/main.js)) picks the magnification and the window for the screen. Wide screens keep
  the cathedral a little right of centre, with clear sky above the spire for the navigation and the river below
  for the headline. Tall screens put the headline in the sky, the town in the middle and the buttons on the water.

The world takes about 100 ms to paint in headless Chromium. It is painted once and then only cropped on resize.

## How it moves

[stage.js](js/stage.js) turns the layers into frames. Each frame copies the sky with the clouds at their places, lays
the land over them, draws the walkers, then the river (whose reflection is read from what is already in the frame,
so moving clouds and walkers are mirrored too), then the swans and the boat, and last the bridge with the people and bikes crossing it. Only the
part of the world on screen is drawn, then magnified in whole pixels.

- **Everything is a function of time.** The walkers, cyclists, swans, the Weidling, the birds and the flag
  ([life.js](js/scene/life.js)) take `t` and return a place and a pose, with nothing stored between frames, so any
  moment can be drawn directly.
- **Game pace.** The picture steps at 15 frames a second, like an old game, and a frame takes about 3 ms. It stops
  while it is off screen. With reduced motion it shows one still moment and never moves.
- **Night** ([night.js](js/scene/night.js)) is made from the day's layers, not painted again: a dusk grade, stone
  landmarks lit by floodlights, lamps glowing along the quay and on the bridge, villages on the plain and the inn on
  the Weissenstein lit up, a field of stars that twinkles, a moon with its glitter path on the water and a red light
  blinking on the mast. It is the hero in dark mode, built in about 25 ms once the page is idle, so the first press of the button has
  nothing left to build.
- **Evening** ([evening.js](js/scene/evening.js)) is the footer in both themes, also made from the day's layers:
  dithered sunset bands, the sun on the Weissenstein with a gold rim along the dark Jura, the town lit amber on its
  sunlit sides and violet in shade with its copper staying cool, a few windows and the quay lamps on, a violet Aare
  with the sun's path, more people on the quay and swifts in the sky. It is built when the page is idle or the footer
  comes near, in about 20 ms once warm.
- **Windows** ([windows.js](js/windows.js)) frame parts of the world further down the page, at whole-pixel
  scales. They are crops of one still frame of the hero's world, by day or by night with the theme; a window marked
  live gets a stage of its own.
- **Portraits** ([faces.js](js/faces.js)) are 12 × 12 pixels each, drawn from a short description: skin, hair and
  style, glasses, beard, shirt.

The scene follows photographs of the view across the Aare to the Landhaus, Palais Besenval and St. Ursen, but it is
a picture of the town, not a survey: distances are shortened, and houses are generated from a seed.

## Type

[Pixelify Sans](https://github.com/eifetx/Pixelify-Sans) for headlines, [Silkscreen](https://github.com/googlefonts/silkscreen)
for labels and buttons and [Inter Tight](https://github.com/rsms/inter-tight) for body text, all self-hosted under the
SIL Open Font License (licences in [assets/fonts](assets/fonts/)).

## Development

From the repository root, run `node build.mjs --serve` and open [Elfwerk](http://localhost:4321/elfwerk/). The build
copies the site into `dist/elfwerk/` as it is; this README and `tools/` stay behind.

To check the picture, take screenshots at a few screen sizes: the hero by day and in dark mode, the footer, and at
the first size the German page's hero. This also writes the whole world at 1:1 by day, by night and at the footer's
hour, as `world.png`, `world-night.png` and `world-footer.png`. It needs Playwright with Chromium.

```sh
node elfwerk/tools/shoot.mjs /tmp/elfwerk 1440x900 1920x1080 390x844@3
```
