# Skiclub Kestenholz, «Dört!»

The middle way for the **Skiclub Kestenholz**'s site, made for the phone first. It starts from the club's live site, its look
and its content, not from [«Die Abfahrt»](../skiclub/), the first redesign here, which had become a lot. A first «Dört!» then
went too far the other way, all white and quiet; this one replaces it. On an iPhone the live site is 23 screens long, «Die
Abfahrt» 41, the quiet version was 9 and this one is 14. The page is in German.

**The one idea:** the first screen is a photo of six members on the slope, two of them pointing at something. Here it is the
next event. From there on everything is something a skier has in a pocket or on the fridge at home: tickets, polaroids,
signposts, stickers.

| Part | What it is |
| --- | --- |
| First screen | One photo, the headline, the next event as a ticket. A tap on the bubble makes them say something else, a tap on the snowflake makes it snow |
| Menu | All five parts next to each other, always there, with a ski boot that rides along as far as you have read |
| Agenda | A pile of lift tickets, coloured like the pistes for how hard it is going to be. A tap pulls one out; it goes into the phone's calendar or can be shared, and gets stamped when it is over |
| Heimspiel | The day it snowed at home, as polaroids that move, and the data plate of half a ski lift |
| Club | A signpost with what they do, the eight founders, and a boot for every member |
| Fotos | Ten polaroids; full screen they are swiped sideways and pulled down to close |
| Mitmachen | Ticket no. 19. Put your name on it and the button copies the message for Instagram |

Kept from the live site: black, white and Swiss red, the narrow capitals, the handwriting, the piste colours, the polaroids,
the boots, seat no. 19, the photos and clips, and the humour. Left out on purpose: 3D, the game, tickers, counters, numbered
headings, text that fades in on scroll, and a menu to open. Snow only falls when asked to.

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
[Archivo](https://github.com/Omnibus-Type/Archivo) and, for the handwriting,
[Caveat](https://github.com/googlefonts/caveat) (SIL Open Font License, licences in `fonts/`), and the page is built with [Vue](https://github.com/vuejs/core) (MIT, licence in `LICENSE-Vue.txt`).
