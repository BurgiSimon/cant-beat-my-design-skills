# Product

<!-- impeccable:product-schema 1 -->

> Written by `init` without an interview. This session runs unattended, so no question round could be put to the
> owner. Every fact below comes from one of two sources, marked as it goes: **[brief]** is the owner's own request
> for this page, and **[page]** is the incumbent page's copy and behaviour, which the owner approved when it shipped
> (`meridian/`). Nothing is marked **[confirmed]** yet. Any marked fact can be overturned by the owner.

## Platform

web

## Users

- **Primary [brief]:** people judging the craft of this page. It is one of several sites in a design showcase
  (`cant-beat-my-design-skills`), published side by side and compared with a slider against the original it came
  from. They arrive from the showcase's picker, look at the first screen, scroll the whole page, try the toys, and
  judge the result against the original.
- **In the fiction [page]:** project leads at studios, agencies and product teams ("two-person studios to forty-team
  agencies") who plan work for a crew and need everyone to see where it stands. They are deciding whether to try a
  planning tool, and they compare fares.

## Product Purpose

- **[brief]** The page is a premium landing page grown out of a footer the owner supplied as three frames: a white
  page, the wheel mark and serif "meridian" wordmark, three link columns (Explore, Journeys, Depot) and a sepia
  engraving of a steam train crossing a stone viaduct. The whole page has to speak the footer's language.
- **[page]** Meridian, "the scenic route to shipped work", is a project-planning tool that runs work like a railway:
  every project a line, its milestones stations, its risks signals, its due date an arrival. Success for a visitor in
  the fiction is getting a ticket (signing up) or picking a fare.

## Positioning

**[page]** A timetable instead of a task list: the whole crew reads one line per project, sees what is late the way
a passenger reads a departures board, and gets a signal at red before a risk becomes a delay. The railway is the
mechanism, not decoration; a neighbouring planning tool could not claim it without the timetable model behind it.

## Operating Context

**[page]** Teams plan on Lines (stations along a route), a Timetable (dated plan with a "today" line) and a Board
(cards moving platform to platform). The tool connects to chat, code, design, docs, calendar, mail, support,
analytics, webhooks and an API. Crews come in three kinds: teams, studios, agencies.

## Capabilities and Constraints

- **[brief]** The footer is the source and stays exactly as the original draws it: type, columns, the engraved
  viaduct, the train and its steam, at the same pixels.
- **[brief]** Plain HTML, CSS and ES modules with no build step to publish. The page is assembled from `src/` by
  `tools/assemble.mjs`, and `build.mjs` at the repo root publishes it under `/meridian-impeccable/`.
- **[page]** Every effect resolves to a resting design: reduced motion (or `?reduced`) shows everything at rest, and
  without JavaScript the whole page reads.
- **[page]** Terminology the copy commits to: line, station, signal, platform, timetable, crew, ticket, fare
  (Single, Season, Charter), depot, telegram, "All aboard".
- **Undecided:** whether any feature claim, number or price reflects a real product. Treat them all as fiction that
  stays as written.

## Brand Commitments

- **[brief]** Name "Meridian", the wheel mark, the lowercase serif wordmark, sepia ink on white, the engraved
  railway world of the footer.
- **[page]** The voice is warm, dry and railway-literate: short declaratives with a railway pun only where it
  carries meaning ("Lines, not lists.", "Change here for every tool.").

## Evidence on Hand

- **[page]** Every customer, crew count ("4,200+ crews"), quote (the six postcards), person (Mira, the team in the
  Depot), price and article title on the page is invented for the showcase. None of it may be presented as more real
  than it is, and no new customers, quotes, numbers, logos or claims may be added.
- **[page]** Assets: four engravings drawn in code in the Depot, the viaduct engraving drawn in code in the footer
  and its no-script fallback `assets/img/viaduct.webp`, the favicon and `og.jpg`.

## Product Principles

1. **The footer is the authority.** Everything above it should look like it was cut from the same engraving and
   set by the same compositor.
2. **The railway carries meaning.** A metaphor earns its place when it explains how the product works (a line, a
   signal at red), not when it decorates.
3. **Every toy rests.** Motion is a reward for looking, never a cost of reading: the page reads still, without
   scripts and under reduced motion.
4. **Fiction stays honest.** The page shows its invented company plainly and never adds claims.

## Accessibility & Inclusion

**[page]** WCAG 2.2 AA as the floor: keyboard reachable throughout (skip link, visible focus, tabs on arrow keys,
dialogs that hold and return focus), reduced motion honoured everywhere, no information carried by motion or colour
alone.
