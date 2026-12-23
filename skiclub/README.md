# Skiclub Kestenholz

A look at the redesign of the **Skiclub Kestenholz**'s site, «Die Abfahrt»: one descent from the summit at dawn (2255 m)
to the village at night (450 m), for a ski club in a village without a ski lift. The page is in German.

**Everything in this folder but this file and `tools/` is a finished build. Don't edit it here**: the next import
replaces it. The source is a Vue 3 and Vite project of its own,
[`BurgiSimon/skiclubWOW`](https://github.com/BurgiSimon/skiclubWOW). Its `main` branch is the club's live site. The
branch and the commit this build comes from are in [`tools/source.json`](tools/source.json).

## A newer build

Needs [Bun](https://bun.sh) and a checkout of the source with the wanted branch checked out and its changes committed.

```bash
cd ../skiclubWOW && bun install && cd -
node skiclub/tools/import.mjs ../skiclubWOW
node build.mjs --serve        # http://localhost:4321/skiclub/
```

The tool builds a copy of the last commit for the address it gets here, runs the project's own check of the result
(page weight, no requests to other servers) and replaces the build in this folder. The checkout is not changed. If the
hero looks different afterwards, render the picker's stills again: `node picker/tools/stills.mjs skiclub`.

## What is different from the source

- **It stays out of search engines.** `index.html` says `noindex`, and the page is not in the sitemap, so that the club's
  own address is the one people find.
- **It knows its address here.** The link previews and the calendar files point to this copy. The picture in the link
  previews still names the club's own address.
- **Its calendar says that it is a copy.** The live site can keep a subscribed calendar up to date, a finished build
  can't, so the menu to subscribe says that this one stays as it is.
- **Its 404 page is its own.** Pages has one 404 page for the whole repository, Mist's; it sends lost addresses under
  `/skiclub/` to the one in this folder.

The page is prerendered as of the day it was built. In the browser it goes by the visitor's date, so past events move
to the end of the agenda by themselves.
