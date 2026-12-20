# Chestene

The site of **Chestene**, a (fictional) studio of five people in an old barn on the Rain, the slope above
Kestenholz in the canton of Solothurn. Chestene takes on the software a firm already runs, hosts it in Switzerland and
tends it through the year: pruned in winter, grafted in spring, harvested every autumn. The name is Swiss German for
chestnuts: Kestenholz is named after the sweet chestnut, and one stands in its coat of arms.

The hero is a full-screen pixel-art view of Kestenholz from a drone hovering over the Eigenmatten fields north-north-
west of the village, looking south-south-east straight down the length of the football pitch to the church of St. Urs
und Viktor and the Rain behind it: a hill covered in houses from the old farms along the Gäustrasse up to the Chöpfli,
with the Chestene barn and its Spycher on the top meadow below the Chöpfli's two lindens. On the left the wooded
Chilchban, an old orchard on the slope between its wood and the Unterdorf; far behind, over the hills of the Emmental, the Napf and the grey-blue pre-Alps (the jagged Pilatus, the
Hohgant's long back), the Bernese Alps: the Finsteraarhorn, the Wetterhorn and the twin Schreckhorn, the Eiger, the Mönch
and the Jungfrau, the Blüemlisalp and the Doldenhorn, with the Titlis further left. In front, the Eigenmatten: big
quiet parcels the words stand on, a gravel road along the village's foot to the school, the St. Peterstrasse past the
clubhouse and its car park, the field road with its hedge and walnuts running down to the little chapel of St. Peter und Paul, and
the chestnut tree. On the pitch, the club's evening training. Nothing in it is a bitmap: the whole picture is painted
in code, pixel by pixel, when the page loads.

**Status:** the static hero is up for review, in all four seasons. Weather, the interactive scene, the rest of the
site and a picker card come next.

## The picture, and the seasons

It is late afternoon on one of four days, the sun low in the west-south-west, on the right of the view: 25 April at
17:10, 12 July at 17:40, 27 September at 16:45 (the default) and 15 January at 15:30. `?season=spring`,
`?season=summer`, `?season=autumn` and `?season=winter` pick one; anything else is September. Each day has its own sun
(and so its own light and the length and direction of every shadow), sky and haze; its own Alps (deep snow in April,
a pale ghost in the July haze with cumulus towering behind them, fresh snow over grey rock in September, crisp in
January); its own Chilchban (greening beech in April, full green in July, beech turning rust and gold in patches in
September, in January a bare net of twigs over the snow on its floor, with snow on the spruces); its own fields (the
parcel under the words always mid-toned and calm: drilled in April beside a mown meadow and drifts of dandelions,
potatoes in July with golden wheat in front and to the right, freshly ploughed in September with stubble, bales and
maize beyond, snow in January with the crops showing through), orchards (blossom, fruit, bare branches with snow) and chestnut tree (bare with breaking buds,
covered in cream catkins, golden-green and full of burrs with a few nuts already in the grass, bare with snow along its
limbs). In January the pitch lies under rolled snow, its lines trodden blue-grey and the grass showing in the
goalmouths and the centre, a trail of footprints from the clubhouse, children sledge beside it, the chimneys smoke,
most roofs show their tiles at the eaves, the walls in the shade show their colours a step deeper and the shadows are
long and blue. The Almanac follows the day: the date and the hour, the chestnuts as five small glyphs, the weather, and
the systems in care.

## How the picture is made

The view is one world, 1024 × 720 pixels, painted on the CPU into `Uint32Array`s and then shown through a window that
fits the screen. The window is magnified by a whole number of device pixels with smoothing switched off, so every pixel
stays square and crisp at any size.

- **The camera** ([geometry.js](js/scene/geometry.js)) hovers over the Eigenmatten (LV95 2623480 / 1237510, 560 m)
  and looks down the pitch's axis (148°). Everything stands on a map in metres (u to the right, v ahead). It is a
  long-lens view: distances beyond the pitch are shortened, bearings far to the side are packed, the Unterdorf left of
  the pitch is set back a little so the fields under the words stay open, and comes back to its place further up the
slope, so the quarters on the Chilchban's foot close up behind it (a smooth warp, with its exact inverse), the
  hills' relief is drawn 2.15 times as high (so the houses stack up the Rain row above row), and buildings and trees
  are drawn larger than life (the church 2.2 times, the barn 1.7, the houses 1.35 or so). The picture is kept short
  from top to bottom, so even a short laptop screen holds the Alps, the crest, the church and the whole pitch. The
  terrain is a few smooth bumps shaped after swissALTI3D (the Chilchban, the Rain and the Chöpfli, the ridges behind);
  the places of the pitch, the church, the school, the chapel, the chestnut and the barn, the roads and the parcels are
  noted there in metres, and the landmarks in world pixels (`SPOT`).
- **The houses** are the federal register's ([buildings.js](js/scene/buildings.js), from swisstopo's VECTOR25
  footprints and the GWR's storeys, kind and building period): every one where it stands, as large as it is and
  turned as it stands. Their kind and age decide their look ([village.js](js/scene/village.js)): the Gäu farmhouses
  with their boarded barns, big half-hipped roofs and round Ründi gables; houses of the 1960s to the 1990s under brown
  and red tiles; newer ones lower or flat-roofed, in white, cream or pastel render under anthracite, many with solar
  panels; blocks of flats, sheds and garages. Where the register draws a farm and its barns, or a row of houses, as
  one deep outline, it is built as two or three buildings side by side with a yard between them, never as one slab of
  roof. [houses.js](js/scene/houses.js) paints a building as a box on its
  footprint under its roof (gable, half hip, hip or flat), face by face, only the faces that look towards the drone,
  each in its own light, with windows, shutters, chimneys and panels, and its ridge in the light whichever slope
  shows.
- **The ground** is found by marching out from the drone along every column ([ground.js](js/scene/ground.js)): every
  pixel learns where on the map it lies, how high and how far away, so the crest of the Rain hides what is behind it.
  [terrain.js](js/scene/terrain.js) then colours each pixel from that: the pitch and the school's grounds
  ([pitch.js](js/scene/pitch.js)), the parcels ([fields.js](js/scene/fields.js)), the churchyard
  ([church.js](js/scene/church.js)), the gardens (village.js), and the meadows, the Chilchban's floor and the far
  farmland itself; then the hedges between the gardens (only those across the view, in pieces, each a lit top over
  its face) and the roads go on it, lit by the slope.
- **The painters**, back to front ([world.js](js/scene/world.js) sets the order and
  [season.js](js/scene/season.js) the day): the sky and its cloud sprites ([sky.js](js/scene/sky.js)); the far
  horizon ([alps.js](js/scene/alps.js)): the Alps, each summit with its own outline (the Finsteraarhorn's sharp
  pyramid, the Schreckhorn's twin spires, the Eiger's dark north face turned to the drone, the Mönch's round dome,
  the Jungfrau with the Silberhorn's shoulder, the broad Blüemlisalp) and the faces below it following the small
  summits near the crest and only the big ones lower down, the sunlit snow kept clear of the haze against a sky a
  little deeper behind them, streaked with rock on the shaded faces, each at its own slant, and in front of them the pre-Alps, the Napf and two layers of nearer hills, woods in clustered crowns
  and fields between them, paler with every layer; the ground; the roads and the pitch's lines; the cast shadows of
  everything that stands ([shadows.js](js/scene/shadows.js)), worked out on the map so they lie on the slopes; the
  Chilchban's wood, crown by crown ([forest.js](js/scene/forest.js)); then, far to near and each hidden behind
  whatever nearer stands there already, the houses and their garden trees, the old orchard in rows on the slope
  between the Unterdorf and the wood, the church (the flank with its tall round-headed windows, the transept's arm
  with its roof running back into the nave's, the apse of the choir) and its tower, which throws its shadow across the
  roofs to its left, the school, the goals, the ball-stop nets, the masts and shelters, the clubhouse, the chapel and
  its planes, the hedge, the crest's orchard in loose clumps, the Chöpfli's lindens and the Chestene barn with its
  Spycher ([rain.js](js/scene/rain.js)); and the chestnut ([chestnut.js](js/scene/chestnut.js)), whose shadow is cast
  from its own crown along the sun's rays, with holes where the sun comes through and joined to the trunk's foot. Trees are [trees.js](js/scene/trees.js).
- **The light** ([light.js](js/scene/light.js)) comes from one sun on the right: what faces right is in the sun,
  warm; what faces the drone is in a soft shade lit by the sky; what faces left is blue (tiles in the shade keep their
  red-brown); shadows fall to the left (straight to the left in September, a little away from the drone in April and
  July, a little towards it in January), long in the afternoon.
- **The layers** are kept apart: the sky, the clouds as sprites (low heaps rising behind the hills and the Alps, kept
  out of the bar's way on wide screens and out of the headline's on tall ones), the land, a fog overlay (mist along
  the village's foot, painted for September, shown only when the weather brings it), the top of the church tower and
  the chestnut's crown as sprites of their own (the tower's copied out of the land), and the living things (the
  training on the pitch, walkers on the field road, a tractor, cars on the Gäustrasse and the St. Peterstrasse, puffs
  of chimney smoke, a red kite, swallows, starlings, jackdaws) as small sprites hidden behind whatever stands nearer
  ([life.js](js/scene/life.js)).
  [compose.js](js/scene/compose.js) puts them together.
- **The marks**: as it paints, the land keeps for every pixel how far away the thing is, the row it stands on, a few
  flags (faces the sky, can look wet, is glass, is foliage, is a wall), what a click there would mean (the sky is marked
  as sky), whether a cast shadow lies on it, and a fixed noise byte; [marks.js](js/scene/marks.js) collects the
  hotspots (the pitch, both goals, the training goals, the four floodlights, the clubhouse, the school, the sports hall
  and the kindergarten, the church, its tower, bell and clock, the chapel, the barn, the chestnut, the Chilchban, the
  Rain (its crest's meadow, its slope and its gardens carry the Rain's own hit code), the Eigenmatten (the meadows
  between the parcels too), and every named Alp and pre-Alp, each box shrunk to what shows of it and each summit's
  pixels carrying its number), the windows, chimneys, houses (every one of the village's, with its row in the
  register as its id, which its pixels carry), fruit trees (every one, with an id), roosts, parcels, routes
  (every road) and named places. The colours themselves are baked: a sprite can move and an overlay can be laid on top
  without painting again, but a new season, or a new sun, means a new paint.
- **The look**: one palette ([color.js](js/scene/color.js)) of five-tone ramps from the shade to the sun; seeded noise
  and 4 × 4 Bayer dithering ([noise.js](js/scene/noise.js)); and a small raster library for lines, polygons and
  ellipses, with a depth test ([layer.js](js/scene/layer.js)). The same seed gives the same village every time.
- **The framing** ([main.js](js/main.js)) picks the magnification and the window for the screen, from the words as
  they are laid out. Wide screens keep the pitch and the church a little right of the middle, and three rules must
  hold: every line of the words stands on the fields below the village's front row (worked out from the same houses);
  the pitch's near end, with its goal and the clubhouse, stays in the frame; and the skyline (the Alps, the hills and
  the crest of the Rain with the barn) keeps a band of sky above it, clear of the bar. Then, as far as they go: the
  chestnut's trunk in the frame, the skyline a little way below the bar, and 12% of the screen of sky. The words are
  measured line by line, as they are set. The chestnut and the chapel are shown whole or not at all: a frame whose
  edge would cut one moves a little right to show it or left to leave it out, and one whose foot the frame's bottom
  would cut is left out where the pitch can stay right of the middle (on a very short laptop screen the crown may
  stand at the bottom edge instead). Where the rules can't all hold, the pitch moves a little further right, then the
  words step down (`data-fit` on the hero: the short lede, set narrower, and a smaller headline, with the pitch's near
  end allowed down to the clubhouse's roof; then no lede; then the headline on one line, and only then may the pitch
  move further right still), then the magnification. A short screen gets a slimmer bar.
  Tall screens put the headline in the sky, the church and the pitch in the middle and the buttons on the fields; the
  skyline must stay under the words and the pitch's near end above the buttons. The window may look up to 180 rows
  above the world's top, into more of the same sky deepening upwards (so a tall screen at one device pixel per CSS
  pixel can still show the whole village); where the rules still can't hold, the magnification steps down, then the
  words (no lede, then only the first button), and where nothing holds the pitch wins. Phones on their side get one
  smaller line of headline, its shadow as light as its strokes, and the buttons side by side, and keep the crest of
  the Rain and the Alps in the frame. Tall and wide are told apart by the stylesheet's own test (10:11 and taller is
  tall), in the script as in the stylesheet.
- **The Almanac** belongs to a spot on the field left of the chestnut, below the pitch's near end. On wide screens it
  is tried, four lines and two, from the stylesheet's corner upwards and leftwards on a coarse map of the world
  (2 × 2 pixels to a cell, with running sums), and goes to the best place (four lines before two, near its spot before
  far) that covers none of the pitch, the church, the top of the hill, the chestnut's crown and trunk, the field road
  and its hedge, the St. Peterstrasse along the pitch or the chapel, and next to none of the village. Where there is none, the dial and the chestnuts go up
  into the bar between the tagline and the links; and if the bar has no room, it takes the two lines where they cover
  least, the trunk, the near goal and the clubhouse above all. Tall screens put the one-line Almanac in the sky under
  the lede, on the right or the left, wherever it stays clear of the skyline; else the dial and the chestnuts go up
  into the bar beside the name; else it stands on the fields above the buttons, on a side clear of the pitch and the
  clubhouse, or not at all. Phones on their side put the dial and the chestnuts in the bar.

The world is painted in a module worker ([paint.worker.js](js/paint.worker.js)), started before anything else, and
handed over whole, so the page never waits for it: the words and a gradient of the season's sky and village show at
once, and the picture follows. The framing's tables (the skyline, the village's front row) are loaded meanwhile from
the same painters. With the finished picture come all of its layers and the land's planes
([pack.js](js/scene/pack.js)), transferred rather than copied, so the weather and the living scene can start from
them; `window.__chestene.scene()` gives them back as Layers. It takes about 500 to 700 ms to paint in headless
Chromium, depending on the machine's load; where a module worker can't start, the page paints it itself. It is
painted once and then only cropped on resize.

The scene follows the federal map, its building register and terrain model, aerial photographs and photographs of the
church and the chapel, but it is a picture of the village, not a survey: distances are shortened, the relief and the
buildings are larger than they would be, a few houses are left out (in front of the church, on the training field,
at the lower left), the training field and the chapel are a little nearer than they are, the church is turned a
little more broadside than it stands, so its flank and its cross show, the Alps are a little closer together at the
right, the club is not named, and the chestnut tree, the orchard on the Chilchban's foot and the Chestene barn, like
the studio, are invented.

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
