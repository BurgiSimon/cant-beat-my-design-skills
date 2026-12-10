---
name: Meridian
description: The scenic route to shipped work. A project timetable printed from the same plate as its engraved footer.
colors:
  sepia: "#4a2d1b"
  sepia-ink: "#2e1a0e"
  sepia-2: "#6e4a33"
  sepia-3: "#a3836b"
  sepia-4: "#d8c6b4"
  sepia-wash: "#f6efe7"
  engraving-ink: "#43291a"
  board: "#1b130e"
  board-2: "#2a1e17"
  flap: "#f3e8d2"
  flap-dim: "#b8a58a"
  amber: "#f0b54a"
  signal: "#c2412b"
  signal-soft: "#f8e4de"
  signal-ink: "#a3351f"
  go: "#2f7a4f"
  go-soft: "#e3f0e7"
  go-ink: "#276a43"
  paper: "#ffffff"
  paper-2: "#fbf9f6"
  paper-3: "#f4efe8"
  ink: "#111111"
  ink-2: "#2a2a2a"
  text: "#4a4a4a"
  link: "#5c5c5c"
  muted: "#6b6b6b"
  quiet: "#767676"
  hairline: "#dedede"
  line: "rgba(17, 17, 17, 0.08)"
  line-strong: "rgba(17, 17, 17, 0.14)"
typography:
  display:
    fontFamily: "Newsreader, Iowan Old Style, Palatino Linotype, Georgia, serif"
    fontSize: "clamp(48px, 8.4vw, 116px)"
    fontWeight: 600
    lineHeight: 0.96
    letterSpacing: "-0.032em"
  title:
    fontFamily: "Newsreader, Iowan Old Style, Palatino Linotype, Georgia, serif"
    fontSize: "clamp(38px, 5.4vw, 72px)"
    fontWeight: 600
    lineHeight: 1.02
    letterSpacing: "-0.026em"
  title-s:
    fontFamily: "Newsreader, Iowan Old Style, Palatino Linotype, Georgia, serif"
    fontSize: "clamp(28px, 3.2vw, 40px)"
    fontWeight: 600
    lineHeight: 1.1
    letterSpacing: "-0.018em"
  h3:
    fontFamily: "Newsreader, Iowan Old Style, Palatino Linotype, Georgia, serif"
    fontSize: "22px"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "-0.01em"
  wordmark:
    fontFamily: "Newsreader, Iowan Old Style, Palatino Linotype, Georgia, serif"
    fontSize: "28px"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "-0.012em"
    fontVariation: "'opsz' 28"
  lede:
    fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(17px, 1.5vw, 19px)"
    fontWeight: 400
    lineHeight: 1.55
  body:
    fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.55
  small:
    fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.5
  button:
    fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 500
    letterSpacing: "-0.005em"
  label:
    fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 500
    lineHeight: 1.4
  data:
    fontFamily: "JetBrains Mono, ui-monospace, SF Mono, Menlo, monospace"
    fontSize: "12px"
    fontWeight: 400
    letterSpacing: "0.04em"
  data-caps:
    fontFamily: "JetBrains Mono, ui-monospace, SF Mono, Menlo, monospace"
    fontSize: "10.5px"
    fontWeight: 500
    letterSpacing: "0.12em"
rounded:
  r-xs: "4px"
  tag: "5px"
  r-sm: "6px"
  r: "10px"
  r-lg: "14px"
  r-xl: "20px"
  pill: "999px"
  circle: "50%"
spacing:
  gutter: "clamp(20px, 5vw, 56px)"
  section-y: "clamp(96px, 12vw, 168px)"
  section-head: "clamp(48px, 6vw, 80px)"
  header-h: "72px"
  container: "1058px"
  container-wide: "1240px"
components:
  button-ink:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    typography: "{typography.button}"
    rounded: "{rounded.pill}"
    padding: "0 22px"
    height: "48px"
  button-ink-hover:
    backgroundColor: "{colors.sepia}"
    textColor: "{colors.paper}"
  button-line:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    typography: "{typography.button}"
    rounded: "{rounded.pill}"
    padding: "0 22px"
    height: "48px"
  button-lg:
    padding: "0 28px"
    height: "54px"
  button-sm:
    padding: "0 16px"
    height: "38px"
  chip:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink-2}"
    rounded: "{rounded.pill}"
    padding: "0 12px 0 10px"
    height: "30px"
  tag:
    backgroundColor: "{colors.sepia-wash}"
    textColor: "{colors.sepia}"
    rounded: "{rounded.tag}"
    padding: "0 7px"
    height: "20px"
  tag-go:
    backgroundColor: "{colors.go-soft}"
    textColor: "{colors.go-ink}"
  tag-live:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
  tag-quiet:
    backgroundColor: "{colors.paper-3}"
    textColor: "{colors.muted}"
  input:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.r}"
    padding: "0 14px"
    height: "46px"
  card:
    backgroundColor: "{colors.paper}"
    rounded: "{rounded.r-lg}"
  nav-link:
    textColor: "{colors.link}"
    padding: "8px 12px"
  nav-link-current:
    textColor: "{colors.ink}"
  ticket-stub:
    backgroundColor: "{colors.paper-3}"
    textColor: "{colors.sepia-2}"
    padding: "0 56px 0 24px"
    height: "76px"
  ticket-stub-season:
    backgroundColor: "{colors.sepia}"
    textColor: "{colors.sepia-4}"
  ticket-body:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    padding: "30px 26px 26px"
  board:
    backgroundColor: "{colors.board}"
    textColor: "{colors.flap}"
    rounded: "{rounded.r-lg}"
    padding: "22px 28px 0"
  counter-slip:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.r-xl}"
    width: "min(460px, calc(100vw - 24px))"
---

# Design System: Meridian

> Inferred, not confirmed: this run was unattended, so the North Star, the colour names and every philosophy below are read from the build, PRODUCT.md and the footer the page grew from (sepia ink on white, an engraving), not chosen by the owner.

## Overview

**Creative North Star: "The Engraved Timetable"**

Meridian is a railway timetable pulled from the same plate as its footer. The footer, a stone viaduct with a steam train crossing it, engraved in code in one sepia ink on white paper under a serif wordmark, is the authority: everything above it is cut from that plate and set by the same compositor. White paper carries the page. One brown-black ink carries the drawings, the accents and the shadows. Near-black serif heads and quiet grey sans copy carry the words. Where an ordinary product page would reach for a generic card, this one reaches for the railway's own printed matter: a departures board on split flaps, fares as punched tickets with stubs and perforations, testimonials on postcards, a booking office's counter slip for sign-up.

Density is generous between objects and exact inside them. Sections stand on deep fields of paper; the objects within them are as dense as the real thing (small mono codes, dotted leaders, hairline rings, a timetable's columns). Things move the way their counterparts do: flaps clatter into place, a sepia tide rises inside a pressed button, rails lay themselves under a link, an engine runs a rail along the header as you read. Every one of those effects has a resting state that reads complete without scripts and under reduced motion.

The brief commits the page to sepia ink on white. A dark page, a second accent ink or a neutral grey shadow would break the plate; only the departures board, a lit object in a dark station, is allowed to be night.

**Key Characteristics:**
- White paper (and a warmer sheet for alternate sections), one sepia ink, near-black serif heads.
- The railway's printed matter as the component set: boards, tickets, postcards, counter slips, station lines.
- Pictures are engravings drawn in code: paper-filled shapes with inked edges, shaded by hatching.
- Edges are 1px inset rings; shadows are cast in sepia, never in grey.
- Every effect rests: no script, reduced motion or `?reduced` shows the whole page still and complete.

## Colors

A single sepia ink on white paper, with a night-time board palette that stays on its boards and two signal colours that only ever report state.

### Primary
- **Engraver's Sepia** (#4a2d1b): the accent. The one italic word in a headline, the focus ring, text selection, station markers, the inked Season stub, the sepia tide inside the ink button, rail motifs.
- **Plate Brown-Black** (#2e1a0e): the deepest ink. The run of rail already travelled, completed stations, engines, checked boxes, and the colour every shadow is cast in.
- **Tone Sepia** (#6e4a33): printed small type on tickets and slips (codes, routes, classes), and the rails of the rail-and-sleeper motif. Safe for small text (7.8:1 on paper).
- **Pencil Sepia** (#a3836b): sleepers, dotted leaders, the line not yet ridden. Decoration only (3.5:1); never text.
- **Pale Sepia** (#d8c6b4): the line ahead, the ring round sepia tags, the inked stub's small print.
- **Sepia Wash** (#f6efe7): tinted fills behind sepia text: tags, the "What's new" capsule.
- **Engraving Ink** (#43291a): the canvas ink of the engravings (`js/engraving.js`, `js/depot.js`), a hair warmer than the CSS sepia; drawn at partial alpha for hatching and tone.

### Secondary
- **Board Black** (#1b130e) and **Board Brown** (#2a1e17): the departures board's ground, top to bottom; also the CTA's little board and the printed pass.
- **Flap Cream** (#f3e8d2): characters on the split flaps.
- **Faded Flap** (#b8a58a): column heads and secondary lettering on the board.
- **Lamp Amber** (#f0b54a): the board's clock, the boarding remark, the ticker, the row lamp. Lives only on the board.

### Tertiary
- **Signal Red** (#c2412b): live (the pulsing dot), delayed, blocked, the red semaphore arm, field errors. On its soft fill (#f8e4de) small type uses **Signal Red Ink** (#a3351f).
- **Clear Green** (#2f7a4f): on time, shipped, included, all signals clear. On its soft fill (#e3f0e7) small type uses **Clear Green Ink** (#276a43).

### Neutral
- **Plate White** (#ffffff): the page, the footer, every ticket and card body.
- **Warm Sheet** (#fbf9f6): alternate sections (Workflows, Journeys, Fares), sidebars, slip headers.
- **Ticket Card** (#f4efe8): ticket stubs, quiet tags, close-button hover.
- **Compositor's Black** (#111111): headings, the wordmark, the ink button, the live tag.
- **Press Black** (#2a2a2a): secondary dark text, labels, chip text.
- **Body Graphite** (#4a4a4a): body copy and ledes.
- **Footer Link Grey** (#5c5c5c): header and footer links at rest.
- **Muted Grey** (#6b6b6b): secondary copy, placeholders; AA on all three papers.
- **Quiet Grey** (#767676): fine print and the copyright; AA on Plate White only (4.3:1 on the Warm Sheet).
- **Hairline** (#dedede): the footer's top rule and the scrolled header's rule.
- **Line** and **Line Strong** (8% and 14% ink): the inset rings that draw cards, controls and dividers.

### Named Rules
**The One Ink Rule.** On paper, the only hue is the engraving's sepia. Black does the work of heads and primary buttons; sepia marks emphasis, focus and drawing. A second decorative accent breaks the plate.

**The Signals Report Rule.** Red and green appear only as state (live, delayed, error; on time, shipped, included), and never alone: each carries a word or a distinct shape beside it.

**The Night Board Rule.** Board Black, Flap Cream and Lamp Amber belong to boards and the printed pass. The page ground never goes dark.

## Typography

**Display Font:** Newsreader (with Iowan Old Style, Palatino Linotype, Georgia)
**Body Font:** Inter (with ui-sans-serif, system-ui)
**Label/Mono Font:** JetBrains Mono (with ui-monospace, SF Mono, Menlo)

**Character:** A bookish optical-size serif set heavy and tight for the heads, the way a Victorian compositor would set a timetable's title, over a plain neutral sans that gets out of the way. All three faces are self-hosted variable fonts.

### Hierarchy
- **Display** (600, clamp 48px to 116px, line-height 0.96): the hero headline only, two lines written as two lines.
- **Headline** (`title`, 600, clamp 38px to 72px, line-height 1.02): every section title.
- **Title** (`title-s`, 600, clamp 28px to 40px, 1.1; and `h3`, 600, 22px, 1.2): sub-sections, ticket names, the three points under the Platform window.
- **Body** (`lede` 400, clamp 17px to 19px, 1.55, measure 560 to 600px; `body` 400, 16px, 1.55; `small` 400, 14px, 1.5): ledes sit beside or under titles and hold to 560 to 600px (about 60ch); running copy keeps a similar measure.
- **Label** (500, 13px): form labels and control text; buttons at 500, 15px.
- **Data** (JetBrains Mono, 400, 12px, +0.04em; caps at 500, 10.5px, +0.12em, uppercase): times, ticket codes, counts, fares, board columns, figure numbers. Numbers in tables and prices are tabular.

### Named Rules
**The Compositor's Pair Rule.** Every heading and the wordmark are Newsreader at 600 with negative tracking; everything read at length or clicked is Inter; JetBrains Mono appears only where a railway would print it (a time, a code, a count, a column head, a fare). Mono is never a label laid over a heading.

**The One Italic Word Rule.** A serif heading may set one word in italic at 500 in Engraver's Sepia: the plate's ink entering the type. Never two in one heading, never in body copy.

## Layout

The page is built on the footer's own frame: a 1058px container with the footer's three 180px link columns at its right edge, and a 1240px wide frame for stages that need more room (the departures board, the Platform window, the Workflows plate). Side gutters run clamp(20px to 56px); sections stand on clamp(96px to 168px) of paper top and bottom, so separation is always far larger than any gap inside an object.

Section heads are split by default: the title on the left (1.25fr), the lede and any control on the right (1fr), aligned along their bottom edge; they stack under 860px. Journeys centres its head. Sections alternate Plate White and the Warm Sheet (Workflows, Journeys, Fares on the sheet) so the page reads as leaves of a printed timetable.

The header is fixed at 72px. Under 900px the section links fold into a full-height menu set in the serif at 34px; under 560px the hero's buttons go full width. On touch, small links get invisible hit pads instead of bigger type. The departures board is sized by container queries (five columns, then four, then two with status lamps) from one cell height capped at 30px.

## Elevation & Depth

A hybrid: tonal layering for planes (Plate White over the Warm Sheet over Ticket Card) and soft sepia shadows for objects that sit on the paper. Edges are drawn as 1px inset rings (`box-shadow: inset 0 0 0 1px`, Line or Line Strong) rather than borders, so hover and focus thicken them without shifting layout. Every shadow pairs a tight contact layer with a long, negatively spread drop, and every one is cast in Plate Brown-Black.

### Shadow Vocabulary
- **Rest** (`box-shadow: 0 1px 2px rgba(46, 26, 14, 0.06), 0 1px 1px rgba(46, 26, 14, 0.04)`): the selected tab, the current sidebar row, the hero capsule, workflow steps.
- **Lift** (`box-shadow: 0 2px 6px rgba(46, 26, 14, 0.05), 0 12px 32px -12px rgba(46, 26, 14, 0.18)`): cards on the paper.
- **Float** (`box-shadow: 0 4px 12px rgba(46, 26, 14, 0.06), 0 32px 64px -24px rgba(46, 26, 14, 0.28)`): the Platform window and the counter slip.
- **Ink button** (`box-shadow: 0 1px 0 rgba(255, 255, 255, 0.12) inset, 0 8px 20px -10px rgba(46, 26, 14, 0.6)`): a pressed-paper edge and a short drop under black pills.
- **Board** (`box-shadow: 0 2px 4px rgba(46, 26, 14, 0.2), 0 30px 60px -20px rgba(46, 26, 14, 0.45), 0 60px 120px -40px rgba(46, 26, 14, 0.35)`): the heaviest object on the page, hung over the hero.
- **Ticket outline** (`filter: drop-shadow(0 0 0.7px rgba(46, 26, 14, 0.5)) drop-shadow(0 18px 24px rgba(46, 26, 14, 0.08))`): follows a notched ticket's mask, where a box-shadow cannot.

### Named Rules
**The Brown Shadow Rule.** Shadows are cast in the engraving's ink (rgba(46, 26, 14, …)), soft and offset downward. No neutral black shadow on paper, no zero-blur offset block.

**The Ring Rule.** An edge on paper is a 1px inset ring at 8% or 14% ink. Hover darkens the ring to ink; focus swaps it for 1.5px sepia with a 4px sepia halo.

## Shapes

Controls are pills (buttons, chips, the billing switch, the hero capsule); stations, dots, lamps and avatars are circles; the terminus is a diamond. Small parts take small radii: tags at 5px, inputs at 10px, segmented tabs at 10px outside and 7px inside. Containers soften as they grow: cards and the board at 14px, the Platform window at 16px, the counter slip at 20px.

Printed matter keeps its paper geometry: tickets are notched at all four corners (11px) and at the perforation (9px) with a punched hole cut by a mask; postcards are nearly square-cornered (5px) and lie a degree or two askew (between -1.8° and 1.7°).

### Named Rules
**The Rail Rule.** When a line must be more than a rule, it is track: two 1 to 1.5px rails in Tone Sepia with Pencil Sepia sleepers every 4 to 7px, drawn with repeating gradients. It appears as the header's progress rail, the rail laid under the hero's italic word, the hover rail under footer links, the station line, and the tab rail in Journeys.

## Components

### Buttons
Tactile pills that answer a press the way paper takes ink.
- **Shape:** fully rounded pill (999px); heights 38px, 48px and 54px.
- **Primary (ink):** Compositor's Black with white Inter 500 at 15px, padding 0 22px (0 28px large); the ink-button shadow.
- **Hover / Focus:** a sepia tide rises inside the pill from below (translateY 101% to 0, 0.5s, ease-out); the label rolls up into a copy of itself (0.55s); a trailing arrow nudges 3px right. Focus shows the global 2px sepia ring at 3px offset. Busy hides the label behind a 18px spinner and drops pointer events.
- **Secondary (line):** Plate White with ink text and a Line Strong ring that darkens to ink on hover.

### Chips
- **Style:** the hero capsule and status chips are white pills at 30 to 34px with a Line Strong ring and 13px Press Black text; a live dot leads where something is happening.
- **Tags:** 20px high, 5px corners, 11.5px at 500; sepia on Sepia Wash by default, Clear Green Ink on its soft fill for arrived or shipped, white on black for live, Muted on Ticket Card for quiet.

### Cards / Containers
- **Corner Style:** 14px.
- **Background:** Plate White on either paper.
- **Shadow Strategy:** an 8% inset ring plus Lift (see Elevation & Depth).
- **Border:** none; the ring does the work.
- **Internal Padding:** 14 to 30px depending on density; objects in a mock app run tighter (8 to 16px) than printed matter (24 to 30px).

### Inputs / Fields
- **Style:** 46px high, 10px corners, white with a Line Strong ring, 15px ink text, Muted placeholder; labels sit 7px above at 13px, 500, Press Black.
- **Focus:** the ring becomes 1.5px Engraver's Sepia with a 4px sepia-tint halo.
- **Error / Disabled:** an invalid field takes a 1.5px Signal Red ring (2px with a red halo when focused) and a 13px red message under it that names the problem.

### Navigation
Clear over the hero; once the page moves, 90% white with a 10px backdrop blur and a hairline. It tucks away while reading down and returns on the way up. Links are 14px Inter in Footer Link Grey, turning ink on hover; the current section is marked by a 5px station ring in sepia under its name. Along the header's foot a rail lays itself with the reading progress and a small engine runs it. Under 900px a 40px round menu button opens a full-height sheet of serif links.

### Departures Board (signature)
A dark station board hung over the hero: Board Black to Board Brown, 14px corners, four bolts, the Board shadow. "Departures" in italic serif, the clock and column heads in mono caps, each cell a split-flap card (two halves, a dark seam, pins either side) whose characters clatter into place. Remarks are coloured by state on the board's own palette (green on time, amber boarding, coral delayed, dimmed shipped), and on narrow boards they become lamps told apart by shape. Pointer or keyboard focus holds the board still.

### Fare Ticket (signature)
A railway ticket on the Warm Sheet: a 76px stub on Ticket Card with mono codes, class and route, a punched hole and a row of perforation holes; a white body with the fare's name in serif at 30px, the price in serif at 56px (on paper split flaps when scripts run), and what the fare carries as a timetable with Pencil Sepia dotted leaders. The recommended fare inks its stub in sepia and stands 14px higher. A pointer sheen follows across it.

### Postcard (signature)
Testimonials on the backs of postcards: cream card (#fffcf6) with a faint sepia vignette, an italic serif message, a printed address block on ruled lines, an engraved stamp and a wavy postmark. Each lies slightly askew and leans with the row's scroll speed.

### Counter Slip (signature)
Sign-up and sign-in are native dialogs dressed as a booking-office slip: a Warm Sheet strip of mono caps over a perforation, a serif title with one italic word, three small ticket options for the fare (the chosen one inked), and on success a printed pass with a torn stub, a barcode and a punch. The backdrop is board-black at 42% with a 5px blur.

### The Engraving (signature)
Every picture is drawn in code on canvas: shapes filled with paper and edged in Engraving Ink, shaded by parallel hatching, stipple and grass strokes at 0.5 to 1.6 units, the darkest recesses under a flat tone with hatching over it. A seeded random keeps each drawing identical on every visit. A still print stands in when scripts are off.

## Do's and Don'ts

### Do:
- **Do** keep the footer exactly as drawn: type, columns, the viaduct, the train and its steam at the same pixels. It is the source the rest of the page answers to.
- **Do** set every heading in Newsreader 600 on Compositor's Black (#111111) with tracking between -0.01em and -0.032em, and let at most one italic sepia word carry the emphasis.
- **Do** draw edges as 1px inset rings at 8% or 14% ink and cast every shadow in rgba(46, 26, 14, …).
- **Do** reach for the railway's printed matter (a ticket, a board, a slip, a station line) before a generic card when a new surface needs a container.
- **Do** draw icons as authored SVG with a 1.5px round-capped stroke in currentColor, like the wheel, arrow, check, engine and the Platform icons.
- **Do** give every animated piece a resting state that reads complete with no script, under reduced motion and with `?reduced`; ease out on cubic-bezier(0.16, 1, 0.3, 1).
- **Do** theme the browser's own surfaces from the palette: selection in Engraver's Sepia with white text, a 2px sepia focus ring at 3px offset.

### Don't:
- **Don't** put a label, eyebrow or kicker above a heading, in mono or otherwise; the heading carries its own weight.
- **Don't** number sections or menu entries (01, 02, 03) unless the order itself is information the reader needs.
- **Don't** add a second accent hue on paper, or use red and green as decoration.
- **Don't** take the board palette (Board Black, Flap Cream, Lamp Amber) off the board or the pass.
- **Don't** set Quiet Grey (#767676) on the Warm Sheet, or Pencil Sepia (#a3836b) as text at all.
- **Don't** use Unicode glyphs (✓, —) as icons; use the SVG symbols the page already draws. Stars lettered on a stamp or postmark are lettering, not icons.
- **Don't** set new display type above 6rem (96px). The hero's 116px and the closing call's 148px ceilings ship today but are not a precedent.

**Not canonized.** The build carries devices this system does not adopt, recorded here so no new surface inherits them: a mono uppercase eyebrow with a rail glyph above eight section titles (Platform, Workflows, Integrations, Journeys, Voices, Fares, The depot, Platform 1) and kicker labels above other headings (the Depot's About, Journal and Contact; "01 · Roadmaps" and its siblings over the workflow steps; "Line · 6 stations · 19 stops" in the Platform mock; "Meridian Railway · Crew ticket" on the Journeys tickets; "Platform CH · 9 apps" in the Integrations panel); numbered entries in the phone menu (01 to 06) and the Depot index (01 to 03); ✓ and — glyphs as icons in the fare comparison table and on the hero board; display ceilings of 116px (hero) and 148px (closing call), past the 6rem display maximum; and one identical 28px fade-up reveal on every section head.
