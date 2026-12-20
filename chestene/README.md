# Chestene

The site of **Chestene**, a (fictional) studio of five people in an old barn on the Rain, the slope south of
Kestenholz in the canton of Solothurn. Chestene takes on the software a firm already runs, hosts it in Switzerland and
tends it through the year: pruned in winter, grafted in spring, harvested every autumn. The name is Swiss German for
chestnuts: Kestenholz is named after the sweet chestnut, and one stands in its coat of arms.

The hero is a full-screen pixel-art view of Kestenholz from a drone hovering above the Rain, looking north-west across
the village to the Jura. In front, the meadow the words stand on, the fenced path down from the church, a power pole,
a pasture with five red-and-white cows, the Rain orchards and the chestnut tree. On the slope below the village, the
Chestene barn: a long eaves-on barn under a half-hipped roof with a strip of solar panels and a small drone pad, its
threshing-floor gate open and lit, the studio's house at its east end and a Spycher beside it. Behind it the
Gäustrasse's farmhouses with their round Ründi gables, the church of St. Urs und Viktor (a butter-yellow front with a
curved gable, green onions on the porch, the corner turret and the tower, a round side chapel), the Pfarrhof with its
shingled gable, the fountain and the Gasthof zum Kastanienbaum. Then the Gäu's parcels with St. Peter und Paul alone in
the fields, the Dünnern and the A1, Oensingen and Schloss Neu-Bechburg in the Klus, and the Roggen with the Roggenflue.
Nothing in it is a bitmap: the whole picture is painted in code, pixel by pixel, when the page loads.

**Status:** the static hero is up for review, in all four seasons. Weather, the interactive scene, the rest of the
site and a picker card come next.

## The picture, and the seasons

It is a quarter past noon on one of four days: late April, mid July, late September (the default) and mid January.
`?season=spring`, `?season=summer`, `?season=autumn` and `?season=winter` pick one; anything else is September. Each
day has its own sun, sky and haze; its own forest on the Jura (bare and purple-grey above the green in April, beech
turning in patches in September, snow above the plain in January); its own meadows, crops, orchards (blossom, fruit,
bare branches with snow) and chestnut tree (bare with breaking buds, covered in cream catkins, golden-green and full of
burrs with a few nuts already in the grass, bare with snow along its limbs). In September the beech turns in stands
high on the Roggen, rust and gold, where the slope faces the sun; in July a cumulus towers over the Klus. In January
the snow line wanders across the Jura with the light, with grey woods and white-capped firs above it and frosted
forest below, ledges of pale stone with snow on their shelves, and Oensingen as white roofs over dark eaves; the barn's
roof has a patch melted over the threshing floor, with a wet rim and icicles at the eave; the chimneys smoke, bent by
the Bise, the trees cast long blue shadows and, on wide screens, the words are set in ink. The Almanac follows the day:
the date, the chestnuts as five small glyphs, the weather, and the systems in care.

## How the picture is made

The view is one world, 1024 × 720 pixels, painted on the CPU into `Uint32Array`s and then shown through a window that
fits the screen. The window is magnified by a whole number of device pixels with smoothing switched off, so every pixel
stays square and crisp at any size.

- **The camera** ([geometry.js](js/scene/geometry.js)) hovers 650 m above the sea over the Rain, heading 317°. Rows
  come from true distances over the ground (which rises towards the drone), columns from packed bearings towards one
  vanishing point on the plain; the places of the landmarks are noted there in world pixels.
- **The light** comes from one sun behind the drone and a little to its left (in September from 158° at 40°): fronts
  are brightest, left flanks lit, right flanks in shade, and shadows fall up the slope and to the right.
- **The painter** paints back to front: the sky and its cloud sprites ([sky.js](js/scene/sky.js)), the Jura, the Klus
  and Oensingen ([jura.js](js/scene/jura.js)), the plain, its parcels, the Dünnern, the chapel and the field trees
  ([plain.js](js/scene/plain.js)), the village ([village.js](js/scene/village.js), [houses.js](js/scene/houses.js),
  [trees.js](js/scene/trees.js)), the church and the Pfarrhof ([church.js](js/scene/church.js)), the Rain with the barn
  ([rain.js](js/scene/rain.js): the road along the Rain, above the pasture; the power pole, its wires leading right to
  the farms behind the chestnut; the pasture, the orchard and the barn) and the chestnut
  ([chestnut.js](js/scene/chestnut.js)). [world.js](js/scene/world.js) sets the order and [season.js](js/scene/season.js)
  the day.
- **The layers** are kept apart: the sky, the clouds as sprites (low heaps rising behind the ridges, kept out of the
  bar's way on wide screens and out of the headline's on tall ones), the land, a fog overlay (painted for September,
  shown only when the weather brings it), the top of the church tower and the chestnut's crown as sprites of their own,
  and a few living things (cows, a tractor and gulls, a red kite, walkers, cars, chimney smoke) as small sprites hidden
  behind whatever stands nearer ([life.js](js/scene/life.js)). [compose.js](js/scene/compose.js) puts them together.
- **The marks**: as it paints, the land keeps for every pixel how far away the thing is, the row it stands on, a few
  flags (faces the sky, can look wet, is glass, is foliage, is a wall), what a click there would mean (the sky is marked
  as sky), whether a cast or cloud shadow lies on it, and a fixed noise byte; [marks.js](js/scene/marks.js) collects the
  hotspots, windows, chimneys, orchard trees (every one of the village's and the Rain's, with an id its pixels carry),
  roosts, parcels, routes and named places (the bell and the clock, the barn's gate, pad, solar strip and winter melt,
  the chestnut's burrs and its drop zone). The colours themselves are baked: a
  sprite can move and an overlay can be laid on top without painting again, but a new season, or a new sun, means a
  new paint. Weather that only adds (fog, rain streaks, wet glints on the faces that look wet, drifting cloud shadows)
  can work from the marks; weather that changes the light everywhere will repaint.
- **The look**: one palette ([color.js](js/scene/color.js)) of five-tone ramps from the shade to the sun; seeded noise
  and 4 × 4 Bayer dithering ([noise.js](js/scene/noise.js)); and a small raster library for lines, polygons and
  ellipses ([layer.js](js/scene/layer.js)). The same seed gives the same village every time.
- **The framing** ([main.js](js/main.js)) picks the magnification and the window for the screen, from the words as
  they are laid out. Wide screens keep the church a little right of the middle, and two rules must hold: the words
  stand on the meadow below the village's front row, and the Roggenflue keeps a band of sky above it, at least 30 rows
  and clear of the bar, and 15% of the screen where a smaller magnification can give that. Where both can't hold, the
  magnification steps down; where it can't step down, the words do (`data-fit` on the hero): the short lede and a
  smaller headline, then no lede, then the headline on one line.
- **The Almanac** belongs to a spot on the meadow below and right of the chestnut. On wide screens it is tried, four
  lines and then two, from the stylesheet's corner upwards and leftwards on a coarse map of the world (2 × 2 pixels to
  a cell, with running sums), and goes to the nearest place that covers none of the crown, the trunk, the path and its
  fence, the pole and its wire, the road, the pasture or the farm at the edge, and as few of the orchard trees as it
  can. Where there is none, it takes the two lines where it covers least, the trunk, the pole and the path above all.
  Tall screens put the headline in the sky with the one-line Almanac under the lede, the church in the middle and the
  buttons on the meadow, each label on one line (stacked under 340 px); where the Almanac would sit on the Roggenflue,
  the dial and the chestnuts go up into the bar beside the name. Phones on their side get one line of headline, the
  buttons side by side and one line of Almanac.

The world is painted in a module worker ([paint.worker.js](js/paint.worker.js)) and handed over whole, so the page never
waits for it: the words and a gradient of the season's sky show at once, and the picture follows. With the finished
picture come all of its layers and the land's planes ([pack.js](js/scene/pack.js)), transferred rather than copied, so
the weather and the living scene can start from them; `window.__chestene.scene()` gives them back as Layers. It takes
about 300 ms to paint in headless Chromium (a little more in Node); where a module worker can't start, the page paints
it itself. It is painted once and then only cropped on resize.

The scene follows photographs, old aerial views and the map of Kestenholz, but it is a picture of the village, not a
survey: distances are shortened, buildings are larger than they would be, the farmhouses are generated from a seed, and
the Chestene barn, like the studio, is invented.

## Type

[Jacquard 24](https://github.com/scfried/soft-type-jacquard) for the wordmark and the headline,
[VT323](https://github.com/phoikoi/VT323) for labels, buttons and the Almanac, and
[Vollkorn](https://github.com/FAlthausen/Vollkorn-Typeface) for body text, all self-hosted under the SIL Open Font
License (licences in [assets/fonts](assets/fonts/)).

## Development

From the repository root, run `node build.mjs --serve` and open [Chestene](http://localhost:4321/chestene/). The build
copies the site into `dist/chestene/` as it is, except that every relative import in its modules gets the site's
version (`?v=…`), as the page's script tag does, so a browser never mixes modules from two deploys; this README and
`tools/` stay behind.

To check the picture, take screenshots at a few screen sizes and seasons. This also writes the whole world at 1:1 for
each season it meets, as `world-<season>.png`. It needs Playwright with Chromium.

```sh
node chestene/tools/shoot.mjs /tmp/chestene 1440x900 1920x1080 390x844@3 1440x900:winter
```

With no viewports it takes a laptop, a desktop, an ultrawide, a short laptop, a tablet and two phones in September,
and the laptop in all four seasons.
