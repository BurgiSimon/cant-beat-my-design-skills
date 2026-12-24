# Elfwerk

The site of **Elfwerk**, a (fictional) software studio of eleven people in Solothurn's old town. The name comes from the town's
number: Solothurn stands eleventh in the list of cantons in the Federal Constitution, and the town counts eleven of nearly everything,
from its fountains to the bells and altars of its cathedral.

The page is one flight. A drone hovers over the Aare, and as the page is scrolled it goes from the cathedral steps to the
Landhaus, round the clock tower, over the roofs in all four directions and back to the river at sunset: eleven stops, one for
each part of the page. The town it flies over is real. Its houses, trees, bridges and mountains come from open survey data, and the
picture is drawn from that model as pixel art, live, in the visitor's browser. The text stands on a river that runs down the page and
swings from bank to bank. Anybody who wants to can take the controls, fly the drone by hand and look for the eleven
fountains.

**Status:** second version. It replaces the first one, whose town was painted from one side only.

## The page

| Stop | Section | What it is |
| --- | --- | --- |
| 1 | Take-off | The town from the river, a headline on the water |
| 2, 3, 4 | Design, Build, Run | The three services, over St. Ursen, the Landhaus and the clock tower, each with a true story about the place |
| 5 to 8 | Work | Four cases for (fictional) Swiss clients, seen from one spot over the roofs: west, north, east and south |
| 9 | Rules | Eleven rules, each tied to one of the eleven fountains, with a picture and a story when it is opened |
| 10 | People, contact | The house itself: eleven people at eleven windows, and a form that checks what it needs and then says that it sends nothing |
| 11 | Feierabend | The town at sunset, with the lamps coming on |

The dial in the corner has eleven hours, like the clock on the Amthausplatz. It shows the stop and opens the list of all of them;
in flight its marks count the fountains.

## English and German, day and night

The page is in English at `/elfwerk/` and in Swiss Standard German at [`de/`](de/index.html): the same markup with every text
translated, in Swiss spelling (no ß). The language links lead to the same section of the other page.

The page follows the system's colour scheme until the visitor chooses with the button in the bar. By night the church is floodlit,
the windows are lit and the lamps stand in the water. The last stop has its own light and is the same in both.

## How it works

Plain HTML, CSS and ES modules, no libraries, nothing from another host. [main.js](js/main.js) starts the parts, which speak to each
other through events on `document`; the list of them is at the top of that file.

**The town** is [one file](assets/solothurn.bin.gz) of 755 KB: about 3,900 houses with their real roofs, 15,000 more as plain bodies,
14,500 trees, 16 bridges, the ground, the Jura and the Alps. [data.js](js/town/data.js) explains and unpacks it, in a
[worker](js/town/worker.js), so that the page never waits. The scripts in [tools/map](tools/map/README.md) make it from open geodata; that
file also says what is measured and what is made up.

**The picture** ([js/picture](js/picture/index.js)) is a small WebGL2 renderer of its own. The town is drawn two or three times finer
than the picture. No colours yet: every sample says which ramp of the [palette](js/picture/ramps.js) it wears and how much light it gets. Then the
samples of one pixel vote, so a window stays a window and every pixel on the screen has a colour of the palette, never an average.
[shaders.js](js/picture/shaders.js) has the four steps. The walls everybody in town knows are drawn by hand
([fronts.js](js/picture/fronts.js)), so are the figures on the fountains ([figures.js](js/picture/figures.js)) and everything that moves
([life.js](js/picture/life.js), [sprites.js](js/picture/sprites.js)).
One pixel of the picture is always a whole number of the screen's pixels. It takes 15 steps a second, 20 in flight, and none while it
is paused, out of sight or behind the house.

**The way** along the page is one number from 1 to 11 ([stops.js](js/stops.js)); [camera.js](js/picture/camera.js) knows where the drone is
and where it looks at every value of it, and how the first and the last picture stand in windows of any shape. The page is only read, never
scrolled. [show.js](js/show.js) keeps the clock and decides what has to be drawn.

**Flying by hand** ([js/flight](js/flight/index.js)): point at a place, or use keys, mouse or thumbs. The drone brakes four metres in front of
every wall, says so and drifts back a little; [drone.js](js/flight/drone.js) keeps that promise by making only steps that hold afterwards.
The eleven fountains carry a question mark until they are found and their number in gold after that
([fountains.js](js/flight/fountains.js)). Which ones are found is remembered in the browser.

**The signs** in the picture ([signs.js](js/signs.js)) name a place and keep clear of it, of the words, of the buttons and of each other. What
finds no room does not show.

**The river** behind the text ([river.js](js/river.js)) is drawn on the same grid of pixels as the picture. On an upright screen the
picture stands above the words, so the river keeps out of it: between two texts it runs along one side of the window. The dial and the
pause button ([dial.js](js/dial.js)) stand on the side where there are no words. On an upright screen the button goes when words need its
place, and the list of stops has a second one.

**The small pictures** on the page are rows of characters, one a pixel: people, fountains and things in [faces.js](js/faces.js), the four
pictures of the work and the street in front of the house in [scenes.js](js/scenes.js).

## Without all that

The page shows a finished picture first, which lies pixel on pixel where the live one will be, and the live one takes over within a
dissolve. When the town is long in coming, or somebody scrolls on before it is there, the finished pictures go along from stop to stop
until it is. Without WebGL2, on a very slow machine, with data saving or when the graphics chip is lost twice, the finished pictures stay:
one for every stop, by day and by night, wide and tall. With reduced motion nothing moves by itself and the views change with a cut. Without
scripts all text is there, on plain water.

## Type

Two pixel faces drawn for this site, Elfer for headlines and Elfwerk Seven for labels and buttons ([tools/type](tools/type/build.py) makes them
from their glyph sheets), and Alegreya Sans for reading. All under the SIL Open Font License, with the licences in
[assets/fonts](assets/fonts/).

## Sources

> Geodaten: Bundesamt für Landestopografie swisstopo; Bundesamt für Statistik (GWR); Amtliche Vermessung, Kanton Solothurn

This line has to stay on both pages. The footer also links to where the true stories come from. The firm, its people, its clients and
its numbers are invented.

## Development

From the repository root, `node build.mjs --serve` and open [Elfwerk](http://localhost:4321/elfwerk/). The build copies the site into
`dist/elfwerk/`; this README and `tools/` stay behind. On localhost the address takes `?q=1`, `2` or `3` for one fineness of the picture,
`?shot=4` for one still view of a stop and `?hour=day` or `night`.

Two tools need Playwright with its Chromium. After a change to the town, a camera, a drawn wall or a colour, make the finished pictures
again, and then check the built site:

```sh
node elfwerk/tools/stills.mjs                      # assets/stills and assets/share.png
node build.mjs
node elfwerk/tools/check.mjs dist                  # everything, or name the parts: files flight clock ...
```
