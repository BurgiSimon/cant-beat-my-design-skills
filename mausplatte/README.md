# Mausplatte

The site of **Mausplatte**, a (fictional) firm of seven people and a cat in an old larch barn above Zermatt. It looks
after **OT**, operational technology: the controls of lifts, the rack railway, hydropower and the waterworks, and
their security. The name is the thing the firm sells. A *Mausplatte* is the flat round stone between the leg of a
Valais barn and its floor: a mouse climbs the leg, meets the stone and goes home. No lock, no updates, 760 years.

The hero is a pixel-art view from the knoll above the Findelbach over the village to the Matterhorn, for **any minute
of the day** in all four seasons. It isn't four painted pictures but one small world: the real terrain, the real
houses, the real railway, painted once per season into buffers of colour, height, normal and depth, and lit again by
the real sun of that minute. The first light touches the summit at 06:05 in spring and at 07:56 in winter, when the
village has to wait until 11:06, because that is what the mountains allow. Nothing in it is a bitmap.

**Status:** finished. The page is in English at `/mausplatte/` and in Swiss Standard German at `/mausplatte/de/`.

## The page

| Part | What it is |
| --- | --- |
| The picture | The barn on its stone plates, the rack railway past its door, the village with St. Mauritius, the gondola, the Hörnli ridge and the Matterhorn, lit for the minute on the clock. One simulated minute a second. Everything can be clicked, the names can be switched on, and *Send a mouse* sends a mouse |
| The desk | What the picture is run from: the clock with a line for the hour, the day's graphic timetable to drag through, the wind, the gondola's state and an emergency stop that behaves like one. From 40 km/h the gondola slows down, from 60 it is cleared and stopped. The emergency stop must be released before anything starts, and starting is a third step, because releasing an emergency stop must never start a machine. After a stop for the wind, too, somebody has to start it |
| The barn | The five services as the five parts of the barn, cut open: the foot (know what you have), the plates (keep things apart), the door (one way in), the cat (somebody listens), the roof (practise the bad day) |
| One day | The graphic timetable large, time against height, with the moments that kept the firm busy. It shares its clock with the picture |
| The grey screen | A control room's screen after ISA-101: grey while all is well, colour only for what needs a hand, with a fault to start and to clear |
| The people | Who has the watch: seven people and Ida, the cat, by the hour and the week |
| Contact | What to do first when something is wrong right now, and a form that sends nothing |
| The lake | The Matterhorn before sunrise in the Stellisee, with the climbers' lamps on the Hörnli ridge |

**Orange means one thing:** here something needs your hand. The one button that matters, the alarm, the line you drag.
Nothing decorative is orange. The rest is the grey of a good control room, tinted like the mountain's shadow.

**Night shift** is the dark mode. The button runs the clock to the evening, or to the first light, in four seconds; the
page changes with it. It follows the system's setting until the visitor chooses.

For links: `?season=spring|summer|autumn|winter` (otherwise the visitor's own season), `?at=HH:MM`,
`?theme=light|dark`.

## How the picture is made

1. **The world** (`js/scene/`). `assets/zermatt.bin.gz` (313 KB) holds the terrain in four grids (50 m to the horizon,
   20 m, 10 m for the Matterhorn, 10 m for the village), what lies where, and 1495 houses with their footprint, storeys,
   kind and age. `tools/map/` makes it from open federal data.
2. **The camera** (`camera.js`) is a lens whose scale changes with the distance, so that the village lies wide in front
   and the Matterhorn stands as large as it feels. Every point still has one true place, so all shadows are right.
3. **Painting** (`world.js`, in the worker `js/paint.worker.js`): terrain, houses, landmarks, wood, lines and the barn go
   through a small rasteriser into geometry buffers, about a second per season. It happens off the page's thread.
4. **Light** (`relight.js`, `sun.js`, `shadow.js`): the sun's place comes from the date and the minute, the shadows from
   the terrain itself. A new minute is relit in a few milliseconds, and the light is stepped to the palette of the pixels.
5. **The living layer** (`js/stage.js`, `js/live/`): trains after the timetable, gondolas, smoke, clouds and the banner
   cloud off the summit, stars, windows, street lamps, people, goats and the mouse, fifteen times a second, each hidden
   by whatever stands before it.

The picture is shown in whole device pixels, so it stays sharp at any size. It stops when it is out of sight, when the
tab is hidden, on *Pause*, and for `prefers-reduced-motion` it stands still until it is asked to move.

The words on it take the darker or the lighter ink, whichever reads better on the pixels behind them. Between day and
night neither would do, so the sky gets a little deeper or paler in those rows until small text has about 5:1.

## Files

```text
index.html, de/index.html   the page in both languages (keep them in step by hand)
css/                        mausplatte.css (tokens, bar, hero, desk, contact, footer) and one file per section
js/main.js                  the app: clock, plant, stage, theme, pause; loads each section when it comes near
js/desk.js, picture.js      the desk; the picture's frame, names, clicks and the mouse
js/words.js, lang.js        what the desk and the picture say, in both languages
js/timetable.js             the rack railway's day, used by the picture, the desk and the large timetable
js/barn.js, day.js, mimic.js, people.js, foot.js, sound.js   one module per section, and the sound
js/scene/, js/live/         the world that is painted once, and what moves on it
tools/                      stays out of the published site
  dev.mjs                   helpers for painting the scene in Node, without a browser: a PNG writer, the map
  shoot.mjs                 screenshots: node mausplatte/tools/shoot.mjs "name|1440x900|season=winter&at=08:20"
  make_font.py              draws Platte Display and Platte Label, the site's two pixel faces
  map/                      fetch.py, mosaic.py, classes.py, pack.py: from open data to zermatt.bin.gz
```

No build step to publish: plain HTML, CSS and ES modules, copied into `dist/mausplatte/` by the root's `build.mjs`,
which fills in the site's address, puts a version on every import and names the modules of the first view in the page's
head (`modulepreload`), so that the browser fetches them together and not one after the other.

## What is real

- The terrain, the houses, the railway line, the lifts' places, the sun and the shadows. The view is composed: the
  knoll is lifted, the barn on it is the firm's own, and the stars are made up.
- The rack railway's rhythm follows the pattern of the real timetable: every 24 minutes, 33 up, 44 down.
- The oldest barn of this kind known, above the village, has timber felled in 1260/61 (dendrochronology).
- The 48 and 10 of 100 faults seen before the alarm come from the study at an ethylene plant that is usually quoted for
  such screens (Abnormal Situation Management Consortium; quoted in *PTQ* Q3 2025). They belong to whole redesigned
  displays, not to the colour grey alone.
- The 24-hour duty to report has been Swiss law since 1 April 2025 (Information Security Act, art. 74a ff.); the page says
  where the exceptions for smaller operators stand.
- The firm, its people, its prices and its cat are made up, and the footer says so. No operator is named as a client.

## Sources and licences

- Federal Office of Topography swisstopo (swissALTI3D, SWISSIMAGE, swissTLM3D, VECTOR25) and Federal Statistical Office
  (Register of Buildings and Dwellings GWR), open data, source to be named; NASA SRTM beyond the border.
- [B612](https://github.com/polarsys/b612) and B612 Mono, drawn for the screens of Airbus cockpits (SIL Open Font
  License 1.1, licences in `assets/fonts/`). Platte Display and Platte Label are this site's own.
