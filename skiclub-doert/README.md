# Skiclub Kestenholz, «Dört!»

The calmer version of the **Skiclub Kestenholz**'s site, made for the phone first. It starts from the club's live site and
its content, not from [«Die Abfahrt»](../skiclub/), the first redesign here, which had become a lot: on an iPhone the live
site is 23 screens long, «Die Abfahrt» 41, this one 9. The page is in German.

**The one idea:** the first screen is a photo of six members on the slope, two of them pointing at something. Here it is the
next event. The photo's sky goes on upwards behind the headline and its snow goes on downwards as the page, which stays white
until the last photo, a table by the fire with a seat left.

| Part | What it is |
| --- | --- |
| First screen | One photo, the headline, the next event. A tap on the bubble makes them say something else |
| Agenda | Every event has the round marker of a piste: its number is the day, its colour how hard it is going to be. A tap opens it; it goes into the phone's calendar or can be shared |
| Heimspiel | The day it snowed at home, in three clips and a photo to swipe |
| Club | Who they are, in one paragraph, one photo and six numbers |
| Fotos | Thirteen photos as a wall; full screen they are swiped sideways and pulled down to close |
| Mitmachen | Seat no. 19 is still free |

What stayed out on purpose: 3D, the game, the ski pass, falling snow, tickers, counters, things that fade in on scroll,
a menu to open. What was kept from the live site: the piste colours, the photos and clips, and the humour.

## Folders

Everything here but this file and `source/` is a finished build. **Don't edit it**, the next one replaces it.

`source/` is the project: Vue 3 and Vite, prerendered, with [Bun](https://bun.sh). Its content is in `source/src/data/`,
in the shape the live site ([`BurgiSimon/skiclubWOW`](https://github.com/BurgiSimon/skiclubWOW)) keeps it, so this version
could take that one's place.

```bash
cd skiclub-doert/source
bun install
bun dev               # the site while working on it
bun run check         # lint, tests, build, and a look at the finished build
bun run publish       # builds the copy for this repo and puts it into the folder above
cd ../.. && node build.mjs --serve     # http://localhost:4321/skiclub-doert/
```

`?heute=2027-03-07` shows the page as of another day. If the first screen looks different afterwards, render the picker's
stills again (`node picker/tools/stills.mjs skiclub-doert`) and the link preview, `source/public/og-image.jpg`, which is the
first screen at 1200 × 630 without the dates.

The copy that is published here asks search engines to stay away and is not in the sitemap: the club's own address is the one
to find. `bun run build` alone builds the site for that address.

## Credits

The club and its people are real, and the photos and clips of them belong to the club. The type is
[Overpass](https://github.com/RedHatOfficial/Overpass), drawn after road signs (SIL Open Font License, licence in `fonts/`),
and the page is built with [Vue](https://github.com/vuejs/core) (MIT, licence in `LICENSE-Vue.txt`).
