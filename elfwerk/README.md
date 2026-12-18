# Elfwerk

The site of **Elfwerk**, a (fictional) software studio of eleven engineers in Solothurn's old town. The name comes
from the town's number: Solothurn was the eleventh canton to join the Confederation, and the town counts eleven of
nearly everything, from its churches and chapels and its fountains to the bells and altars of its cathedral.

The hero is a full-screen pixel-art view of Solothurn as seen from a drone hovering over the Aare: the river and the
quay in front, the Landhaus, Palais Besenval and the roofs of the old town behind, with St. Ursen's dome and bell
tower, the Zytglogge and the Franciscan church rising above them. Beyond lie the Aare plain and the Weissenstein
ridge of the Jura. Nothing in it is a bitmap: the whole picture is painted in code, pixel by pixel, when the page
loads.

**Status:** the static hero is up for review. The Aare's flow, the drifting clouds, the rest of the site and a footer
in the same style come next.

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
  their projected anchors ([landmarks.js](js/scene/landmarks.js)), then the quay, its plane trees and walkers
  ([quay.js](js/scene/quay.js)). [world.js](js/scene/world.js) sets the order.
- **The river** ([water.js](js/scene/water.js)) mirrors the finished land about the waterline, then sways, streaks
  and darkens the reflection with depth. It already takes a time argument: that is where the animation will start.
- **The look**: one palette ([color.js](js/scene/color.js)) with light from the south-west, warm in the sun and cool
  in the shade; seeded noise and 4 × 4 Bayer dithering ([noise.js](js/scene/noise.js)); and a small raster library
  for lines, polygons and ellipses ([layer.js](js/scene/layer.js)). The same seed gives the same town every time.
- **The framing** ([main.js](js/main.js)) picks the magnification and the window for the screen. Wide screens keep
  the cathedral a little right of centre, with clear sky above the spire for the navigation and the river below
  for the headline. Tall screens put the headline in the sky, the town in the middle and the buttons on the water.

The world takes about 120 ms to paint in headless Chromium. It is painted once and then only cropped on resize.

The scene follows photographs of the view across the Aare to the Landhaus, Palais Besenval and St. Ursen, but it is
a picture of the town, not a survey: distances are shortened, and houses are generated from a seed.

## Type

[Pixelify Sans](https://github.com/eifetx/Pixelify-Sans) for headlines, [Silkscreen](https://github.com/googlefonts/silkscreen)
for labels and buttons and [Inter Tight](https://github.com/rsms/inter-tight) for body text, all self-hosted under the
SIL Open Font License (licences in [assets/fonts](assets/fonts/)).

## Development

From the repository root, run `node build.mjs --serve` and open [Elfwerk](http://localhost:4321/elfwerk/). The build
copies the site into `dist/elfwerk/` as it is; this README and `tools/` stay behind.

To check the picture, take screenshots at a few screen sizes. This also writes the whole world at 1:1 as `world.png`.
It needs Playwright with Chromium.

```sh
node elfwerk/tools/shoot.mjs /tmp/elfwerk 1440x900 1920x1080 390x844@3
```
