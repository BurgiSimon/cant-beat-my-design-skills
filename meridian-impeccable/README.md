# Meridian, after Impeccable

The Meridian landing page ("the scenic route to shipped work": a project-planning tool that runs work like a railway)
refined with [Impeccable](https://github.com/pbakaus/impeccable), a design skill for coding agents that critiques,
audits and improves an interface with a fixed set of commands. It started again from a fresh copy of the original in
[`../meridian/`](../meridian/), whose README tells how the page and its footer were made.

- **Live:** https://burgisimon.github.io/cant-beat-my-design-skills/meridian-impeccable/
- **Compared:** https://burgisimon.github.io/cant-beat-my-design-skills/meridian-impeccable/compare/ sets the
  original and this page side by side behind a slider (desktop or phone width, scrolling together or not).
- **The original:** https://burgisimon.github.io/cant-beat-my-design-skills/meridian/
- **The footer is locked.** Its HTML, CSS and scripts, the engraving, the poster, the fonts and every token, rule and
  `core.js` export it reads are as the original has them. After every step a pixel comparison against the original's
  footer (with motion off and without scripts, at 721, 1024, 1440 and 1920 px wide) reported it identical.
- Impeccable ran from a local checkout of its skill (engine 0.1.35); nothing of it is installed in this repo.

## The run

The steps, in order. The commands write their working files under `.impeccable/`; the critique and audit snapshots
there are local state that Impeccable keeps out of git, so their numbers are given here.

1. **`init`** wrote `PRODUCT.md`: who the page is for, what it must say, its brand commitments and its accessibility
   bar, each fact marked with where it came from (the owner's brief or the shipped page).
2. **`document`** wrote `DESIGN.md`, the visual system read from the build (palette, type ramp, layout, depth,
   shapes, components, named rules, do's and don'ts), and its machine-readable sidecar `.impeccable/design.json`
   (tonal ramps, motion, component snippets, the narrative copied word for word).
3. **`critique`** and **`audit`**. The critique ran as two isolated assessments that never saw each other's work: A, a
   design review of the live page in every state (motion, reduced motion, no script, keyboard, touch, every dialog),
   and B, the deterministic detector (`impeccable detect`) over the files and the served page. Their synthesis scored
   the page 23/32 (Good) with 63 findings: P0 0, P1 4, P2 14, P3 45. The audit scored it 14/20 (Good): P1 3, P2 7,
   P3 6, the weakest dimension performance (the hero text waited on the script's entrance).
4. **The action plan.** The plan's recommended actions, in priority order: `bolder`, `animate`, `colorize`, `harden`,
   `optimize`, `distill`, `clarify`, `typeset`, `adapt`, `quieter` and `layout`, then `document` and `polish`. They
   were applied in five work packages, each owning its own files, side by side:

   | Package | What it covered | Commands applied |
   | --- | --- | --- |
   | WP1 | The first screen: the hero, its board and the flaps | bolder, colorize, harden, animate, optimize, clarify, distill, typeset |
   | WP2 | The shell: header, menu, crests strip, shared base, start-up | optimize, distill, quieter, clarify, adapt, layout, typeset |
   | WP3 | Platform, Workflows, Integrations | distill, clarify, animate, quieter, adapt, harden, optimize, typeset |
   | WP4 | Journeys, Postcards, Fares, All aboard | distill, clarify, colorize, harden, typeset, adapt |
   | WP5 | The Depot and the Get a ticket and Sign in slips | distill, clarify, harden, layout, typeset, adapt |

5. **A fix round.** A verifier checked each package on the rendered page (every finding, the footer, the detector,
   contrast on rendered pixels, rest states, keyboard and touch, the console) and sent all five back with 22 fixes
   between them: the board's times running ahead of its clock, the canopy's engraving, the cards ahead of the train
   still emptied, the map's lettering under the type floor at middle widths, the CHECKED stamp over the ticket's fine
   print, the telegram's "As sent" label crowding the tape, and the leftover SplitText code. Three fixers made them;
   each fix was verified again, and two of them needed a second round.
6. **`document`** (refresh) brought `DESIGN.md` and the sidecar up to date with what the packages decided: the
   eyebrows, numbering, glyph icons and title animations gone, the type floor, the canopy, and what is kept on
   purpose.
7. **`polish`**: a token pass (the inks' colour channels, the lit board signals, the corner and duration steps),
   styles left behind by removed markup taken out, consistency across the packages, and the five defects `DESIGN.md`
   had listed as not canonized fixed (see the Closing review).
8. **Closing review**: a fresh `critique` and the finish review, below.

Deferred, with reasons in the plan: the six section heads that share one split layout and the Platform's feature trio
(both re-compositions, not refinements), moving the Depot's telegram, larger stills for visitors without scripts, the
all-caps ticker (the board's printed voice, now stoppable), the small overshoot on the railway objects' settles, Inter
(the footer is set in it), the 116 and 148 px display sizes (kept as `DESIGN.md`'s named exceptions), and the parts of
the performance and hit-area findings that sit in the locked footer.

## What changed for a visitor

- **First screen.** The wireframe globe and the "What's new" pill are gone. The board now hangs on rods from an
  engraved station canopy drawn in the footer's hand, with "Now boarding: Meridian 3.0" lettered on a nameplate. The
  headline, lede and buttons are there from the first paint instead of waiting for the entrance, and the lede lost its
  first sentence. The board's times are set from the visitor's clock, it has a Pause button that holds it for the rest
  of the visit, only the cells that change turn (at most 40 at once), and "SHIPPED ✓" reads "SHIPPED". The caption
  under the board sits clear of its shadow and reads at 4.5:1 or better. Scrolling away, the headline drifts up
  without fading. "See the timetable" opens the Platform on its Timetable.
- **Header and menu.** A Depot link from 1024 px wide. The phone menu is no longer numbered, and the bar's Get a
  ticket steps aside while the menu (which has its own) is open. The ring that followed the pointer is gone; the label
  that says what a click will do sits by the pointer. The tab's title no longer changes when you look away. The page
  starts sooner: the hero no longer waits for the page-wide scripts, and the italic and mono fonts are preloaded.
- **The crests strip.** It drifts as a plain CSS animation; it no longer speeds up and leans with the scroll. Pause
  reads Resume while it is held.
- **Section titles, page-wide.** No small label in capitals over any title, and titles no longer rise line by line:
  they are set in place. The lede under a section's title no longer fades in.
- **Platform.** A new title, "Read the plan like a *timetable*." The window lost its three traffic-light dots, and
  "Find a stop… ⌘K" became "19 stops". The route line sits under the arrival it belongs to, and the tags are 12 px.
  The Board view moves two cards the first time it opens, then rests. Mira tours once, in under five seconds, through
  the empty paper beside what she looks at, then rests by her avatar. On a phone the timetable drops its driver and
  lane columns so the statuses fit. Tabs have a 44 px touch pad, and up to about 1360 px the ARRIVED stamp lands lower,
  clear of the card's title.
- **Workflows.** A new title, "From first idea to *arrival*.", and a reworded lede. The pin lasts about 1.3 screens
  instead of 2.6. Cards ahead of the train read whole, marked only by an open ring, a quieter name and a small drop.
  The "01 · Roadmaps" numbers became a plain feature line under each card's title, and the percentages are printed
  rather than counted up.
- **Integrations.** On a phone the map becomes a key plan over a two-column index of all ten stations (it showed
  three). The stations are one Tab stop, moved between with the arrow keys, Home and End. Dragging the map keeps hold
  of the pointer. The panels' codes sit under their titles without app counts, and the drag hint has a drawn arrow.
- **Journeys.** A new title, "Same line, a different *crew*." Each ticket's issuer line sits under its title, the
  CHECKED stamp is in sepia instead of signal red, and the ticket panels are no longer announced as articles.
- **Voices.** The postcard stamps are printed in three sepia tints instead of signal red and green.
- **Fares.** A new title, "Single, Season or *Charter*." The comparison table uses a drawn check and dash in place of
  typed ones, a change of billing is announced to screen readers, and the stamp's stars are not read out.
- **Depot.** No label over the section or its three parts, and no 01–03 numbers. The Journal's title is "Notes from
  the *footplate*." The telegram's placeholder no longer reads as a message already written (the example moved to a
  help line), its foot line and thanks now agree that it is a demo (the thanks no longer promises a reply), the
  RECEIVED stamp lands at the tape's lower right clear of the reply-to, and a bad reply-to address is told what it
  lacks. The notes' close is a drawn cross, and "See it draw" became "Try it on your first line".
- **All aboard.** The "Platform 1" label is gone, and a narrow board drops its platform column.
- **Get a ticket and Sign in.** The pass's Line reads "To be named", and long names wrap to the full width. The done
  step adds "Show me a line", which takes you to the Platform. A second press while sending does nothing, a bad email
  is told what it lacks, and the sign-in strip reads "All ticket holders".
- **Across the page.** Text that does a job is at least 12 px and printed codes at least 11 px (lettering inside a
  picture, such as the station clock's dial, aside), and every control has a 44 px target on a touch screen. The
  footer is excepted from both.
- **Footer.** Unchanged.

## Substitutions

Impeccable assumes someone at the keyboard. This run was unattended, so:

- **`init` ran without its interview:** `PRODUCT.md` marks every fact as from the brief or the page, none confirmed.
- **`critique`'s questions were skipped:** the orchestrator set the scope instead, every P0–P2 finding and cheap P3s.
- **`document`'s questions were not asked:** the North Star and the colour names are read from the build and marked
  inferred.
- **No hooks and no live mode:** neither was turned on; the detector was run by hand after each step.
- **The document refresh was chosen without asking:** `document` offers refresh, overwrite or merge; refresh was taken.
- **The design hook is not installed,** so the engine reports its wiring missing or stale on every `context` call
  (MANUAL_DETECTOR_REQUIRED, recorded in this run as CONTEXT_STALE) and asks for the detector to be run by hand.

## Detector totals

Before, measured on the original (identical to this copy then): **146** findings in the files, **58** on the desktop
URL and **49** at 390 × 844. Most were functional text under the detector's 11 px floor (89 in the files) and the
eleven small capitalised labels printed above titles. The numbers after are in the Closing review.

## Closing review

Filled in by the orchestrator after the closing `critique` and the finish review.

Before it, `DESIGN.md` and `.impeccable/design.json` were brought up to date with what the polish added, and the
five defects its "Not canonized" paragraph listed (the two labels over the Platform's arrival and the Journeys
tickets' titles, the 11.5 px tags, the ARRIVED stamp over a title, an off-house easing on Mira's cursor and a typed
arrow in the map's drag hint) were checked against the source, all fixed, and taken out.

**TODO (orchestrator): critique __/32 (P0 __, P1 __, P2 __, P3 __; before 23/32 with 0, 4, 14, 45); detector __
in the files, __ on the desktop URL, __ at 390 × 844 (before 146, 58, 49); finish review verdict: __.**

## Building, running and editing

- No build step to publish: plain HTML, CSS and ES modules. The page is assembled from `src/` by
  `node meridian-impeccable/tools/assemble.mjs` (sections and CSS files in order → `index.html`, `css/meridian.css`;
  `--watch` to keep doing it). Edit `src/`, never those two files. `build.mjs` at the repo root copies the result to
  `/meridian-impeccable/` and stamps the cache-busting version; `node build.mjs --serve` serves it at
  http://localhost:4321/meridian-impeccable/ with live reload.
- `README.md`, `PRODUCT.md`, `DESIGN.md`, `.impeccable/`, `tools/` and `src/` stay in the repo and are not published.
- `PRODUCT.md` and `DESIGN.md` are what Impeccable reads before any command. A change to the system (a new token,
  component or rule) goes into `DESIGN.md` with `document`, which also writes the sidecar.

## The footer

Nothing in the footer is a picture. `js/engraving.js` draws it in Canvas 2D, in design units (1 unit is 1px of the
1440-wide frame; the scene is 640 units tall and scales with the screen), in the frames' sepia ink on white:

| | |
| --- | --- |
| Viaduct | Coursed ashlar, every stone with a drafted margin and a few burin marks; round arches of seventeen voussoirs and a keystone over stilted imposts; each opening's soffit seen obliquely, dark and hatched along its depth with its joints; a parapet of coping, balusters and a corbelled cornice, with a pilaster over every pier |
| Train | Two open wagons, a tender heaped with coal and an engine with a tall chimney, its body drawn once into sprites; its wheels, spokes, coupling rod, connecting rod, crosshead and piston drawn live, turning as it runs |
| Steam | Engraved cumulus: each chuff is a body, a crown of lobes and a hanging lobe or two, every lobe a lumpy outline with a crescent of hatching on its shadow side and a curl when it is large. The fills stay opaque (the steam hides what is behind it, as it does in the frames) and only the ink fades |

`js/footer.js` sets it in motion:

- **Building.** When the footer comes into view the viaduct is engraved course by course from the ground up, stone by
  stone, left to right; the train steams in once the deck is laid.
- **Running.** The train crosses with the scroll: scrolling hurries it, stopping lets it settle back to its own pace.
  It chuffs every half turn of its driving wheels (now and then it skips one), with a draft column from the chimney
  that ties the plume together; the steam rises, spreads and drifts back on the wind. When it has gone, another comes
  a few seconds later.
- **Pointer.** The pointer parts the steam, which closes again behind it. Over the train the cursor says "Pull the
  whistle", and a click (or the whistle button, for the keyboard) sounds a three-chime whistle made in WebAudio while
  the steam jets from the whistle.
- The viaduct is drawn once into its own canvas and only redrawn on resize; the train and steam are drawn only while
  the footer is on screen and the tab is visible.
- Under reduced motion the scene is drawn once, at rest, with the train mid-span and a plume that has had five
  seconds to form (seeded, so it is the same every time). Without scripts it is a picture of that rest
  (`assets/img/viaduct.webp`), which visitors with scripts never download.

## What moves, and where

| Module | What it adds |
| --- | --- |
| `hero.js` | A departures board of real split flaps (`flap.js`: each cell a top and bottom leaf flipping through the spindle on the Web Animations API; only cells that change turn, at most 40 at once) hung from the engraved canopy, listing the crew's projects. Its clock is the visitor's time and its departures are timed from it. Every few seconds a train advances: on time, boarding, departed, shipped; a shipped row rolls up and the next project comes in at the foot. It holds still while you read it, its Pause button stops it for the visit, and scrolling away it tips back like a sign overhead while the headline drifts up |
| `header.js` | A frosted bar once you scroll, a rail along its foot that fills with the page with a small engine running along it, the current section marked, a full-screen menu under 900 px; it steps aside while reading down and returns on the way up |
| `proof.js` | The crews on board drift past like station names from a window (a CSS animation paced to the line's length); a pointer over the line brings it to a stop, Pause holds it, and it rests off screen |
| `dialogs.js` | Get a ticket and Sign in as native dialogs. The fare is picked from the button that opened it and the email is checked; on sending, a ticket prints out of a slot in two pushes (its number and barcode made from the email) and is punched, and "Show me a line" goes to the Platform |
| `ui.js` | A cursor label that says what a click will do, magnetic buttons, anchors that glide (a link to a journey opens its tab), the header's wheel turning with the scroll |
| `reveals.js` | Blocks that fade up as they enter. Section titles take no part: they are set in place, present at rest |

Below the hero every section is its own HTML, stylesheet and module (`src/sections/NN-name.html`,
`src/css/NN-name.css`, `js/name.js`), started by `main.js` from the section's `data-module`:

| Section | Module | What it adds |
| --- | --- | --- |
| Platform | `platform.js` | The app itself, as a window with real tabs (arrow keys, Home, End) over three views of the Harbour launch: the Line (stations to hover for their detail and an engine that glides to where the work is), the Timetable (a "today" line that keeps the time) and the Board (the first time it opens, two cards move on, then it rests). Mira's cursor tours once through the empty paper beside what she looks at, then rests by her avatar. A link that names a view, as the hero's "See the timetable" does, opens it |
| Workflows | `workflows.js` | Plan, track, deliver. On a wide, tall screen the section pins for about 1.3 screens and the scroll becomes a journey: the line is laid as you go, the footer's train runs it station to station (each car on its own bogies, chuffing by the distance run), each card comes up as it pulls in, the home signal stands at red until the blocker clears and the arrivals flap turns over at the end. A card ahead of the train reads whole. Shorter screens get the journey without the pin; narrow ones, reduced motion and no script a list at rest |
| Integrations | `integrations.js` | A railway map of the tools Meridian connects to. The main line lays itself from the left and each branch follows from its junction; point at a station (or focus it) and its branch is inked while a data train runs down to the main line; choose it and the panel says what that station carries. The stations are one Tab stop, moved between with the arrow keys; on a phone the map is a key plan over an index of all ten |
| Journeys | `journeys.js` | Three crew tickets (teams, studios, agencies) behind real tabs. Choosing one hands the new ticket over the counter and takes the old one back; each stub can be punched (a hole, a chad that flies off, a "Checked" stamp); an arrivals board clatters its figures into place. `#teams`, `#studios` and `#agencies` open their ticket |
| Voices | `postcards.js` | Six postcards from crews in a row that scrolls natively and can be dragged and thrown with a mouse, coasting to a stop; the cards lean with its speed and settle back |
| Fares | `fares.js` | Single, Season and Charter as tickets. The Monthly / Yearly switch slides and flips every price on split flaps (it works without scripts too) and the change is announced; the Season ticket is stamped "Most travelled" as it arrives; the tickets lean toward the pointer. Every fare compared in a table that opens under them |
| Depot | `depot.js` | The company, the journal and the contact form, around four engravings drawn in code that live a little: a signal box whose chimney smokes, a semaphore that drops to clear, a pocket watch that keeps real time, a train over a truss bridge. The line so far is scrubbed by the scroll; notes open in a drawer; the telegram is checked, counted, pasted up as tape and comes back stamped RECEIVED |
| All aboard | `cta.js` | A station clock that keeps the visitor's time the way a railway clock does (the seconds hand sweeps in 58.5 seconds, waits, and releases the minute hand) beside a board counting down, on flaps, to the next quarter-hour train |

## Quality

- Every effect resolves to the resting design. Under `prefers-reduced-motion` (or `?reduced` in the URL) nothing
  animates: the board shows its departures and the footer is drawn once. Without JavaScript the whole page reads,
  the canopy and a printed board included.
- Whatever keeps moving can be stopped: the board and the crests strip have a Pause button, and the Platform's Board
  view and Mira's tour play once and rest.
- Keyboard: skip link, a focus ring on everything (Lamp Amber on the dark boards, where the sepia ring would not
  show), tabs and the map's stations with arrow keys, Home and End, dialogs that keep focus inside and give it back,
  the train's whistle on a button.
- From 360 px to wide screens with no horizontal scroll. Canvases and loops run only while on screen and while the
  tab is visible; Lenis only where there is a wheel.
- The page holds still behind a slip, a note or the menu: it doesn't scroll, and where a scrollbar takes room it
  keeps that room, so nothing behind moves as they open and close. When the width changes (a window resized, a phone
  turned, a zoom), `core.js` keeps the reader's place: the block they were reading stays under the same line of the
  view.

## Files and tools (not published)

| | |
| --- | --- |
| `PRODUCT.md` | Impeccable's product context, written by `init` |
| `DESIGN.md` | The visual system: tokens, components, named rules, do's and don'ts |
| `.impeccable/design.json` | `DESIGN.md`'s sidecar, written by `document` beside it |
| `tools/assemble.mjs` | Assembles `index.html` and `css/meridian.css` from `src/` (`--watch` to keep doing it) |
| `tools/shoot.mjs` | Photographs the page at any size, scroll position or state, and reports console errors and overflow |
| `tools/compare.mjs` | Photographs the foot of the page at 1440 × 808 and sets it against `tools/shot.png` (blend, difference) |
| `tools/BRIEF.md` | The original's brief, kept, with a note on where this copy differs; `PRODUCT.md` and `DESIGN.md` govern |
| `tools/shot*.png` | The three frames the footer is recreated from |

`shoot.mjs` and `compare.mjs` still point at the original by default: give them
`--url http://localhost:4321/meridian-impeccable/`.

The poster (`assets/img/viaduct.webp`) is the footer's scene at rest under reduced motion at 2880 × 1280, and the share
image (`assets/img/og.jpg`) the footer at 1200 × 630, its scene trimmed to fit.

## Credits

- Design: recreated from three frames of a Meridian footer, everything above it extrapolated (see `../meridian/`),
  then refined with [Impeccable](https://github.com/pbakaus/impeccable) (Apache 2.0).
- Type: [Newsreader](https://github.com/productiontype/Newsreader), [Inter](https://github.com/rsms/inter) and
  [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono) (SIL Open Font License), self-hosted; licences in
  `assets/fonts/`.
- [GSAP](https://gsap.com) 3.13 with ScrollTrigger (GSAP standard license) and
  [Lenis](https://github.com/darkroomengineering/lenis) (MIT), vendored in `vendor/`.
- Meridian, its crews, people, quotes, prices and numbers are fictional. It is a design study, not a product.
