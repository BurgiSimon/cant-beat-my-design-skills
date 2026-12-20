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

**Status:** finished. The hero lives in all four seasons, in eight weathers, by day and by night (the dark mode),
with clouds, smoke, people, birds and a tractor moving on it and things for the visitor to set going. Below it the
page runs through the studio's year in sections laid out like field parcels, with windows into the same living
picture, the orchard of systems in its care, the five people in the barn's door, the house sayings on a white Ründi
board and a form that sends nothing, and it ends above the fog. The whole page is in English and in Swiss Standard
German ([de/](de/)), and it has a card in the picker.

## The picture, and the seasons

It is late afternoon on one of four days, the sun low in the west-south-west, on the right of the view: 25 April at
17:10, 12 July at 17:40, 27 September at 16:45 and 15 January at 15:30. The visitor's date picks one (March to May
spring, June to August summer, September to November autumn, December to February winter); `?season=spring`,
`?season=summer`, `?season=autumn` and `?season=winter` pick one for a link, and any other value is ignored (the date
picks). Each day has its own sun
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
  [compose.js](js/scene/compose.js) puts them together into one still picture (the hero does not use it: its stage
  puts the layers together frame by frame, below; the worker uses it for the still pieces of the year's windows,
  [scene/crops.js](js/scene/crops.js), and tools use it).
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
  would cut is left out where the pitch can stay right of the middle (where no smaller magnification is left to show
  the tree whole, as on a short 1366 × 657 laptop window, the pitch may go a little further right for it). Where the rules can't all hold, the pitch moves a little further right, then the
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
them; `window.__chestene.scene()` gives them back as Layers. It takes about 500 to 800 ms to paint in headless
Chromium, depending on the machine's load; where a module worker can't start, the page paints it itself. The worker
stays: once the page is idle it paints the next season too, so a turn of the Almanac's dial has nothing to wait for.
A season is painted once and then only cropped on resize; the weather and everything that moves are laid over it
(below).

The scene follows the federal map, its building register and terrain model, aerial photographs and photographs of the
church and the chapel, but it is a picture of the village, not a survey: distances are shortened, the relief and the
buildings are larger than they would be, a few houses are left out (in front of the church, on the training field,
at the lower left), the training field and the chapel are a little nearer than they are, the church is turned a
little more broadside than it stands, so its flank and its cross show, the Alps are a little closer together at the
right, the club is not named, and the chestnut tree, the orchard on the Chilchban's foot and the Chestene barn, like
the studio, are invented.

## The living scene

[stage.js](js/stage.js) shows the world. It steps at 15 frames a second, like an old game, and only while the hero is
on screen and the tab is visible (an `IntersectionObserver`, `visibilitychange` and `pageshow`); with
`prefers-reduced-motion` it shows one still moment, and whatever the visitor sets going jumps to its end. A frame is
put together for the window's pixels only: the sky, the clouds and the land are kept in one buffer, put together
again only when a cloud has moved a whole pixel or the land has changed; then the **passes** draw on it, back to
front, each a function `(t, rect)` writing straight into the frame's `Uint32Array`; then the window is magnified by
whole device pixels with smoothing off. A tall screen's look above the world's top is part of the frame (180 rows),
so the rain and the snow fall there too. A frame costs about 2 to 4 ms at 1440 × 900 and on a phone at three device
pixels (the mean in headless Chromium; the worst frames, a lightning flash or a dissolve, 10 to 20 ms).

What moves ([live/actors.js](js/live/actors.js)), each hidden behind whatever stands nearer (the land's depth plane):

- the clouds drift with the wind, and in the sun blots of cloud shade cross the land with it (laid on the ground's
  map, so they climb the Rain's slope and fade into the distance);
- smoke from the chimneys that the season lights, leaning with the wind;
- on the pitch the club's evening training, a game in bibs chasing a ball, with a keeper in each goal; in winter
  children playing on the snow and sledging beside it; walkers and a dog on the field road to the chapel; cars and
  a plain unbranded bus on the Gäustrasse and the St. Peterstrasse; a tractor at work in a parcel;
- a red kite circling over the fields right of the pitch, jackdaws round the church tower, swallows low over the
  pitch in spring and summer, and in autumn a flock of starlings wheeling over the far hills;
- the chestnut's crown swaying a pixel in the gusts, the flag at the clubhouse.

## The weather

The weather is made from the marks, not painted: [live/weather.js](js/live/weather.js) grades every pixel of the land
again from its planes (how far away it is, which way it faces, whether it can look wet, whether a cast shadow lies on
it), gives it its own sky and its own clouds, and adds passes that move. A new weather costs one grading on the main
thread (a few tens of milliseconds) and dissolves in; only a new season, where the light changes everywhere, is a
new paint.

- **Clear**: the day as painted.
- **Hochnebel**: a grey lid over the Mittelland; the Alps vanish first, then the far hills; flat light, no shadows.
- **Ground fog** at the pitch's level: the fields and the Unterdorf go milky with wisps drifting, while the church
  tower and the top of the Rain with the barn stand out above it.
- **Bise**: crisp and blue, cloud streets in rows, the smoke leaning hard to the right, the flag out.
- **Rain**: ragged grey scud, curtains of rain in three depth bands, a wet sheen on the roofs and roads, puddles with
  rings on the field roads, no shadows.
- **Thunderstorm** (summer): an anvil over the Oberland with rain shafts under it, bolts of lightning down to the
  Alps with the sky behind lit for a frame, and after half a minute it passes over and the light comes back clean
  (**clearing**).
- **Snow** (winter): falling in three depth bands and settling on the pixels that face the sky, slowly, the pitch's
  lines going last; the Almanac counts the centimetres.
- **Föhn**: the Alps near and sharp, the haze gone, warm light.

Each season offers what fits it: spring clear, rain, Bise and Föhn; summer clear, thunderstorm, rain and Bise; autumn
clear, ground fog, Hochnebel, rain, Bise and Föhn; winter clear, snow, Hochnebel, ground fog, Bise and Föhn. The
Almanac's weather line follows (`FOG TOP 820 M · BISE 1 · 8 °C`, `BISE 3 · CLEAR · 13 °C`, `SNOW 21 CM · FALLING ·
−3 °C`).

## The night (dark mode)

A toggle in the bar (a pixel moon and a star by day, offering the night; a sun by night) turns the page dark and the
hero into the same view after dark. It is a `button` named "Dark mode" with `aria-pressed`; the page follows the
visitor's system (`prefers-color-scheme`, and its changes) until they choose, then remembers their choice under
`chestene-theme` (`light` or `dark`) in `localStorage`, as Elfwerk does with `elfwerk-theme`. A script in the head
sets `data-theme` on `<html>` before the first paint (and the `theme-color`), so a dark page never flashes light;
another tab's choice, or the page brought back from the back-forward cache, is followed too. On a switch the page's
colours change at once and the hero dissolves into its night (or its day) in the same Bayer steps as a new weather;
with reduced motion, or when the hero is off screen, it is simply there. The live region says what happened.

The night is not painted again. [scene/night.js](js/scene/night.js) makes it in the worker from the day it painted,
after the day (about 90 to 140 ms, on top of the day's 550 to 800 ms): every pixel moved into moonlight, dark and
cool, the palest things keeping the most (the Alps stand faintly pale under the moon, the snow glows blue in
January), and the village's lights worked out from the marks and the land's planes:

- the **windows**: about two in five lit, warm in six shades, dimmer and browner far off; whole houses dark here and
  there (away, or asleep), a few busy ones with most windows lit; one in nine of the near houses' lit windows the
  flickering blue of a television; the clubhouse's all lit after the training, the school dark but for the
  caretaker's, the barns' half;
- **street lamps** along the Gäustrasse (warm white LEDs) and the St. Peterstrasse, and the older amber ones up the
  Rain's streets, each a head and a pool of light on the street and the walls beside it; one at the car park and one
  over the clubhouse's door;
- the **church floodlit** from its foot, the light fading up the tower, the roofs catching a little, its lamps glowing
  in the air, and red lights on a few graves;
- the **pitch under its four floodlights**: a pool of cool white light over the pitch and a margin round it, the lamp
  banks blazing, and the training goes on in it;
- the barn's **threshing-floor gate** glowing on the crest, a pool of light on the meadow before it, and the Spycher's
  **green LED**, with a heartbeat.

Three planes hold the lights (`lamp`: the light falling on a pixel; `emit`: what shines by itself; `halo`: the glow
round the bright things, which the air carries), and one grade, `nightPost`, puts them together over any weather's
grade: the weather goes on at night. A clear night, the ground fog (moonlit, the lamps glowing wide in it), the Bise
and the Föhn show the **stars** (twinkling, thinner towards the horizon, only where the sky is clear of cloud and of
hills) and the **moon**, a waxing gibbous lit from the right with a dithered halo that silvers the clouds near it.
main.js puts it in a clear patch of the sky the frame shows, clear of the bar and every word, right of the middle as
the evening's moon stands in the south-west, or just rising over the Alps where the sky is too narrow. Under the lid
of Hochnebel the sky is a dull grey lit amber from below; rain and snow are low and dark, the drops and the flakes
catching the light where they pass a lamp, the wet roads shining; the storm's lightning lights up the whole picture.
The clouds keep their day's shading in the night's greys. The Almanac's hour turns to the evening (`LATE SEPTEMBER ·
WEEK 39 · 21:10`, `MID JULY · WEEK 28 · 22:30`, `MID JANUARY · WEEK 3 · 18:30`) and its temperature drops a few
degrees (the Föhn keeps its warmth).

Life goes on, a little quieter ([live/actors.js](js/live/actors.js), [live/night.js](js/live/night.js)): the
training under the floodlights, but the young ones have gone home; fewer cars, with headlights, their beams on the
road, and tail lights; one walker with a dog and a head torch on the field road, two on the village street; the
tractor working on with its headlights and an amber beacon; the jackdaws asleep on the roofs until the bell lifts
them; bats round the floodlights and the nearest lamps from April to September (not in the rain); a barn owl gliding
low over the meadows every forty seconds; a fox crossing the second field, stopping to look up, its eyes catching
the light; the televisions flickering; the drone's red and white lights; walkers sent to the chapel take torches.

While the page is idle the worker makes the other one ready: by day the night of the season shown, by night the next
season's day and night; so the toggle has nothing to wait for (switching costs about 15 ms on the page, a new
weather at night 70 to 160 ms, the night's frames about 1.5 ms).

### The page's colours

The page's colours are tokens on `:root`, light and dark (`[data-theme="dark"]`), so the sections that come next turn
with the toggle: `--page`, `--text`, `--text-muted`, `--line`, `--link`, `--link-hover`, `--focus`, the small labels
over the picture (`--chip`, `--chip-ink`, `--chip-line`), and two bands for the sections, the concept's ploughland
and the Jura's blue-violet (`--band-plough`, `--band-jura`, each with its `-text`). The words in the hero stay cream
by night, also on the snow and in the grey sky, which are dark then, over a shade of the night's blue. Every pair
passes WCAG AA:

| Pair | Light | Dark |
| --- | --- | --- |
| text on page | #2e1e16 on #f6efdf, 14.0 : 1 | #f1e8d4 on #131830, 14.4 : 1 |
| muted text on page | #5e5048 on #f6efdf, 6.8 : 1 | #b9ae9c on #131830, 8.0 : 1 |
| link on page (hover) | #7a3b1e on #f6efdf, 7.4 : 1 (5.8) | #e2bd62 on #131830, 9.7 : 1 (12.1) |
| labels over the picture | #2e1e16 on #f6efdf, 14.0 : 1 | #f3ead6 on #1b2142, 13.1 : 1 |
| ploughland band | #2e1e16 on #e9dcc4, 11.8 : 1 | #fdf8ee on #8a6446, 5.0 : 1 |
| Jura band | #26294a on #dfe1ec, 10.8 : 1 | #f6efdf on #4a5580, 6.3 : 1 (gold links 5.0 : 1) |
| buttons | ink on cream 14.0 : 1, cream on chestnut 7.4 : 1 (hover 5.8) | the same |
| focus ring (3 : 1) | chestnut on the page; over the picture burr gold on a 3 px band of ink (gold on ink 6.7 : 1, ink on the sky and the meadow 4 : 1 or more) | pale gold (#e2bd62) on the page, 9.7 : 1; the same gold and ink over the picture |

Over the night picture, with the words hidden, the lede's ground measured at its 95th percentile still gives cream
5.2 : 1 or more (on the January snow at 1440 × 900, the brightest), the headline 4.5 : 1 and the Almanac 4.1 : 1
(both large text, needing 3 : 1), before their ink shadows.

## What the visitor can do

Everything in the picture that can be set going is under the pointer (the cursor turns to a hand, and a small VT323
chip says what a click will do), on touch (a slightly larger target), and on the keyboard: a toolbar of buttons, one
per target (the orchard's trees one for all: each press reads the next tree the window shows, with its tag and its
brackets), comes after the hero's own buttons and the Almanac in the tab order. It is a single tab stop: the arrow
keys, Home and End move in it. Its buttons are hidden until one has the focus; then it shows (wrapped to the screen's
width on a phone), and burr-gold brackets mark its target in the picture. Only the targets the window shows are in
it. What happened is said in an `aria-live` region ([live/ui.js](js/live/ui.js), [live/acts.js](js/live/acts.js)),
with the almanac's middle dots read as commas. Under the headline a visually hidden paragraph describes the picture
in words, with its day, its hour and its weather, kept up to date.

- **Shake the chestnut tree**: in autumn burrs fall, split, and chestnuts roll out into the grass (the Almanac counts
  them, and at five the wordmark's chestnut shines); in summer catkins drift down; in spring buds and a blackbird; in
  winter puffs of snow.
- **Ring the bell**: the tower sways a pixel, dithered rings spread from the belfry, the jackdaws lift off and circle.
  A soft bell, synthesised with Web Audio ([live/bell.js](js/live/bell.js)), sounds only on that click; once it has,
  a speaker button in the bar mutes it (and remembers).
- **Kick off** on the pitch: the players run a move down the left, cross, score; a pixel GOAL! over the goal.
- **Fly the drone** from the barn: the studio's little drone lifts off the roof, loops out over the village towards
  the viewer and lands back on the barn.
- **Send the tractor** to a parcel: it drives there by the field roads and works it, row by row, for the season
  (mowing, ploughing, sowing, harvesting the wheat, carting wood across the snow); the parcel stays worked.
- **Name the Alps**: tags name the peaks the window shows, with their heights (in Hochnebel, rain and snow they are
  hidden).
- **An apple tree on the Rain's crest** (hover or focus): a tag names the fictional system in its care, as
  `Planted 2003 · order book of a cider press · grafted 2022 · pruned Jan 2026`.
- **The chapel, or its field road**: four walkers set out from the village along the field road to the chapel.
- **The sky**, or the Almanac's weather line: the next weather the season offers. **The Almanac's dial**: the next
  season, painted (or already painted) in the worker and dissolved in.

## The URL

- `?season=spring|summer|autumn|winter` picks the day; without it the visitor's date picks it (March to May spring,
  June to August summer, September to November autumn, December to February winter).
- `?weather=clear|fog|hochnebel|bise|rain|storm|after|snow|foehn` picks the weather, if the season offers it (no snow
  in July, no thunderstorm in January); otherwise the day is clear.
- `?theme=light|dark` shows the day or the night for that link, without remembering it; without it the visitor's own
  choice, or else their system's.

## The page below the hero

The sections follow the hero in the concept's order, each on a band like a parcel of the fields (stubble, meadow,
butter, and the sayings' deeper ground; by night a deeper field and the ploughland), with a track of pale gravel
between them that scatters into the field below. Buttons have Ründi tops, their corners stepped like the arch of a
gable's boarding; the hero's foot is a row of small stepped cream arches.

- **#about, Five chestnuts**: what Chestene is and is not, and four figures (5 people, 31 systems, 2014, 1998); five
  chestnuts in pixels stand by the first.
- **#care, What we do**: Adopt, Tend and Graft, each with its price, each over a window into the world with a small
  thing of ours drawn into it: the handcart at the Tenn gate, a ladder against a walnut of the hedge, a fresh graft on
  a tree by the chapel.
- **#year, Our year**: Pruning, Grafting, Watching, Harvest, one square window per season onto the chestnut and the
  pitch. The season the hero shows lives in its window and is framed in burr gold, marked *In the picture*; the card
  of the visitor's own season by the date is marked *Now*. The others are still pieces of their season, painted for
  them by the worker once the page is idle (or when the section comes near), by day and by night; until a piece is
  there its window shows the season's field, dithered. Each is a link (`?season=…`): it turns the hero to that season
  (a second card clicked while a season is on its way is turned to next), scrolls back up to it and gives the
  Almanac's dial the focus.
- **#orchard, The orchard**: six of the 31 systems as the tall trees of a *Hostet*, painted for the season and the
  theme ([js/sprites.js](js/sprites.js)), each with a numbered tin tag, its species, the year it was planted, its
  keeper and what was done to it. The same six stand on the Rain's crest in the hero, on trees of the same species,
  and their tags there say the same years.
- **#barn, The barn**: the barn, how to find it, a window onto the top of the Rain with a pin on the barn, and the
  Tenn's open door with the five of us standing in it as 16 × 24 sprites, each over their name, role and systems (on
  narrower screens a small chip in each one's colour stands in for the picture above them); through the Tenn's back
  windows the field of the season the hero shows, or the night.
- **#sayings, House sayings**: five sayings in Jacquard 24, painted in mahogany on a white board with a stepped Ründi
  top, a rule inside its edge and the date MMXIV.
- **#contact, Bring us your software**: the address, a fictional email at `chestene.example` and +41 62 000 55 55,
  and a form ([js/form.js](js/form.js)) that checks its fields, says what is missing, gives the first missing field
  the focus, and then explains that nothing was sent.
- **The footer, Above the fog**: the world after the drone has climbed through the *Hochnebel*
  ([js/above.js](js/above.js)): a sea of fog that breathes and drifts towards the viewer, the Bernese Alps from the
  hero's own data, drawn closer and steeper, bare rock on their steepest faces (more of it as the year's snow line
  rises), Pilatus, the Hohgant and the Napf as islands, and jackdaws by day. By night the fog is silver under the moon,
  the snow of the peaks catches its light and the stars are out. Over it, *Above the fog, it's always clear.*, the small
  print, the links, the language and the theme.

### The windows

The windows ([js/windows.js](js/windows.js)) look into the hero's world, magnified by whole device pixels (two to
four CSS pixels a pixel), each through a frame of barn ink with a stepped top. Most show the world as the hero does,
alive: the stage calls them on each of its frames after the hero, and each composes its own small rectangle with the
same passes, so the players run and the night's windows are lit in them too. They and the hero run only while on
screen; when the hero is scrolled away only the windows are drawn. A turn of season, weather or theme dissolves them
together with the hero. The night's moon shows in a window only where the window holds it whole. A season window
for another season is a still piece, asked of the worker as a crop
(`{ id, season, crops: [[x, y, w, h]] }` → `{ id, season, crops: { day, night } }`, [js/scene/crops.js](js/scene/crops.js)).

### Above the fog

The footer's picture is painted once for its size, theme and season (about 80 to 170 ms on a wide screen, 20 ms on a
phone), and then only the fog is stepped, at 15 frames a second, while the footer is on screen (about 2 to 8 ms a
frame). It starts when the footer comes within 900 px. With reduced motion it is a still picture.

### German

[de/index.html](de/index.html) is the same page in Swiss Standard German (no ß; *Hostet*, *Tenn*, *Spycher*,
*Feierabe* and *Rain* stay in dialect). Both pages carry `hreflang` alternates and an EN / DE selector in the bar and
the footer, which keeps the place on the page (`#orchard` stays `#orchard`). The scripts read the page's `lang`
([js/lang.js](js/lang.js)): the Almanac, the dial, the weather lines, the systems' tags, the live region and the
hints speak German there. The German page is a copy of the English one with every word translated: a change to
one needs the same change to the other.

### Access and motion

Everything that can be clicked can be reached with the keyboard, in the order it is seen, and has a name; two skip
links lead to the page's main content and past the picture (to #about). Under reduced motion the hero, the windows and
the footer are still pictures, and the hero's acts and the dissolves jump to their end. Without it, a pause button in
the bar (`aria-pressed`, remembered under `chestene-paused`) holds the hero, the windows and the footer's fog still
in the same way, and the visitor's acts jump to their end while it is pressed. The focus ring is chestnut on the
page by day and pale gold by night, and over the picture burr gold on a band of ink. Where the words step down for a
small screen (the lede at `data-fit` 2 and 3, the Almanac's day and systems on tall screens), they are hidden for the
eye only and still read out; only the Almanac's weather button goes, since the toolbar's sky button does the same.
The contact form names the fields that are wrong, links each to its note (`aria-describedby`), marks the required
ones with an asterisk, and says its note anew each time. In forced colours the chips' tick and the buttons' edges are
drawn in the system's colours.

## Files

- [js/main.js](js/main.js): the page: the season by date or `?season=`, the theme and its toggle, the worker, the
  framing (it owns the window into the world), the moon's place, the Almanac (date, dial, chestnuts, weather line),
  turning seasons, weathers and day and night, `window.__chestene`.
- [js/paint.worker.js](js/paint.worker.js): paints a season and makes its night on request (`{ id, season, day,
  night }`), answers with the same id (`{ id, season, world, marks, paintMs, night, nightMs }`), keeping a copy of the
  last three days' land and marks so a night can be asked for later; [js/scene/pack.js](js/scene/pack.js) packs and
  revives the world; with `crops` it cuts pieces of a season's day and night instead (see The windows).
- [js/scene/night.js](js/scene/night.js): the night: each season's night sky, the lights (`lightsOf`), the night grade
  (`nightPost`), the stars, and the whole clear night (`nightOf`), typed so it crosses from the worker without a copy.
- [js/live/night.js](js/live/night.js): the night on the page: the night skies and clouds of each weather, the night
  grade's options by weather, the stars and the moon, the small lights that live (televisions, the LED, the graves),
  the Almanac's night lines.
- [js/stage.js](js/stage.js): the stage: the frame, the passes, 15 fps, running only when seen.
- [js/dissolve.js](js/dissolve.js): the Bayer dissolve between two pictures.
- [js/live/index.js](js/live/index.js): the living scene (`Live`): one world in one weather, what lies under a point,
  the targets, the acts.
- [js/live/weather.js](js/live/weather.js): the weathers: which a season offers, their lines, their wind, their sky
  and clouds, the land's grading, the air for moving sprites, and their passes (cloud shadows, fog wisps, rain and
  snow, puddles, snow settling, the storm's shafts and lightning).
- [js/live/actors.js](js/live/actors.js): everything that moves by itself, and the tractor's way by the field roads.
- [js/live/acts.js](js/live/acts.js): what the visitor sets going (the chestnut's fall, the bell's rings, the drone,
  the tractor's work), the brackets, the systems of the orchard.
- [js/live/ui.js](js/live/ui.js): the pointer, the touch, the keyboard's buttons, the tags, the hint chip, the live
  region, the sound button.
- [js/live/bell.js](js/live/bell.js): the bell's sound and its mute.
- [js/windows.js](js/windows.js): the windows below the hero: their framing, the live ones drawn with the stage, the
  season pieces, the things of ours drawn into them (cart, ladder, graft, pin).
- [js/scene/crops.js](js/scene/crops.js): pieces of a season's day and night for the windows, cut in the worker.
- [js/sprites.js](js/sprites.js): the sprites of the sections: the five of us, the Tenn's door, the orchard's six
  trees in each season, and `night()`, the moon's grade for a sprite's colours.
- [js/above.js](js/above.js): the footer's picture above the fog (`aboveScene`) and its loop (`Above`).
- [js/form.js](js/form.js): the contact form that sends nothing.
- [js/lang.js](js/lang.js): `DE` and `L(en, de)` for the scripts' words.
- [css/chestene.css](css/chestene.css): the whole page, light and dark.
- [de/index.html](de/index.html): the German page.

## For tools, and for what comes next

`window.__chestene` has `season`, `paintMs`, `readyMs`, `worker` (painted in the worker or not), `view()` (the
window: x, y, cols, rows, scale), `marks`, `world()` (the whole world at the moment shown, as a PNG data URL),
`scene()`, `stage`, `live`, `weather(key)` (no key: the next), `turn(season)`, `nextSeason()`, `act(kind, arg)` (kinds
`chestnut`, `bell`, `pitch`, `barn`, `chapel`, `alps`, `orchard` with a tree id, `parcel` with a parcel id, `sky`),
`cost()` (frames, total, mean, worst and last milliseconds), `theme(t)` (`light` or `dark`, remembered; no argument:
the other one), `themeNow`, `night()` (the night shown, or null), `nightMs` (how long the worker took to make it) and
`moon()` (where it stands, in world pixels), `windows` (the windows below the hero: `list`, `wanted()`, `layout()`) and `above` (the footer's picture:
`paintMs`, `frameMs`, `running`, `dark`, `season`).

For the night and for the page's sections: `stage.passes` is a plain list of `(t, rect)` functions (add one, or wrap
one); `live.truth` is the land as painted, `live.landNow` the land as the weather (and the night) shows it,
`live.grade(c, i)` the grading of a colour at a pixel (the weather's, then the night's), `live.night` the night's
planes (`lamp`, `emit`, `halo`, the lamps' `heads`), `live.setNight(night | null)` day or night for the same world,
and `airFor(key, fog)` / `nightAir()` the light for a moving sprite; and `stage.whole()` gives the whole world at one
moment, for a section's window into it (a footer at night, say).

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
each season it meets, as `world-<season>.png` (and `world-<season>-night.png`). It needs Playwright with Chromium.

```sh
node chestene/tools/shoot.mjs /tmp/chestene 1440x900 1920x1080 390x844@3 1440x900:winter 1440x900:autumn:fog 1440x900:dark 390x844@3:dark:winter:snow
```

A viewport is `WIDTHxHEIGHT[@DPR]` and then, after colons and in any order, a season, a weather and a theme (`light`
or `dark`). With no viewports it takes a laptop, a desktop, an ultrawide, a short laptop, a tablet and two phones in
the season of the day, the laptop in all four seasons, and the laptop and a phone at night.

The German page is at [/chestene/de/](http://localhost:4321/chestene/de/).

## In the picker

The picker's Chestene card shows a still of the hero in autumn (wide and tall, from `picker/tools/stills.mjs`; run
`node picker/tools/stills.mjs chestene` after the picture changes) and, while it opens, a band of the hero's colours
(`--arrive`, by day or by night as the visitor last chose). Over the card the pointer is a chestnut burr
(`TRACES.chestene` in `picker/picker.js`): it steps after the pointer at 15 frames a second, and when it rests it
splits and drops a chestnut that bounces once and rolls to rest (five at most lie there); left alone it tours the
church tower, the pitch, the barn on the Rain, the Titlis and the church's transept, whichever the card shows. The
opener's band follows the season by the visitor's date, as the hero does. With reduced motion, or without
a fine pointer, there is no burr.
