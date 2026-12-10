# Meridian, refined: the design contract

This copy of Meridian (`/meridian/`) has had an anti-UI-slop pass, following the
[anti-ui-slop skill](https://github.com/uizze/uizze/tree/main/skills/anti-ui-slop). This contract is what the pass
and its critique rounds are measured against. The original stays as it is, for comparison (`/meridian/versions/?a=original&b=refined`).

## Product

- **Meridian** is a project-planning tool that runs work like a railway: every project is a line, its milestones are
  stations, its risks are signals, and its due date is an arrival.
- **Audience:** leads of small product teams, studios and agencies (a PM, an engineering lead, a studio producer)
  choosing a planning tool for their crew.
- **Primary task:** understand what Meridian does by *seeing it work*, then start (one action) or compare the fares.
- **This category's default page** is the SaaS template: a big headline with a glowing gradient button, a logo wall
  of customers, a three-feature grid, a stats band, a testimonial carousel, three pricing tiers with "Most popular",
  a CTA band and a footer, with everything fading up as it scrolls in.
- **Its predictable opposite** is an austere black-and-white text page with no product shown.
- **What Meridian does that neither shows:** the page is printed like a railway timetable and engraving (sepia ink on
  white paper, as in the footer it was grown from), and the product's own working views (the line, the timetable,
  the board) are the proof. Show the product in the first screen, and let its motion be what the product does
  (a train moves, a flap turns), not decoration.

## Truth

- No invented customers, testimonials, statistics or capabilities. No logo walls of made-up crews, no quotes from
  made-up people, no made-up percentages or counts. Sample data inside the product's own UI (a demo project, its
  stations and its crew) is allowed when it reads as sample data, not as a claim.
- No inert controls: every link has a destination and every button does something. No `href="#"`.
- No unshown capabilities: what the page names, it shows (the "network map" is never shown, so it is not named).
- Forms say what happened. Before sending, copy describes the product; after sending, the page says plainly that it
  is a demo and nothing was sent, rather than promising an email or a reply.

## The system

- **Accent: one, sepia ink** (`--sepia` family): active and selected states, progress, emphasis, links in copy.
  The primary action is the footer's near-black ink (`--ink`), a neutral, as a pill.
- **Semantic colours stay semantic:** signal red (`--signal`) for delays, blockers and errors; green (`--go`) for on
  time, shipped and success. Never for decoration or for calls to action. The departures board's amber flap type is
  the board's material (a split-flap display), confined to the board.
- **Greys:** the footer's neutral greys for type and lines, with the warm sepia papers (`--paper-2..4`,
  `--sepia-wash`) for surfaces. No cool or blue greys.
- **Radius scale:** `0` for printed paper (tickets, cards drawn as print, the board); `4px` small (inputs, chips,
  tags, keys); `10px` surfaces (app windows, panels, dialogs); `999px` pills (buttons, toggles, badges). Circles
  (clock faces, the wheel mark, dots) are shapes, not radii. Nothing else.
- **Type:** Newsreader (serif) for display and titles, Inter for UI and body, JetBrains Mono for timetable data
  (times, codes, figures). Emphasis is weight or the same typeface's italic, used where it means something, not
  one coloured italic word per headline.
- **Icons:** one family (thin line icons drawn in the same stroke); no emoji in UI chrome.
- **One label per intent:** "Get a ticket" (start; the dialog's own name), "Sign in", "See it work" (to the
  product), "Compare fares", "Contact" (the footer's word), used everywhere that intent appears. A fare button's
  accessible name adds its fare in visually hidden text.
- **Gradients:** only where they render a material (the engraving's shading, ticket perforations, a flap's hinge
  shadow). No decorative glows, fades or sheens. **No glass**: no frosted bars or blurred backdrops.

## Motion

- **Frequency gate first.** Scrolling, reading and hovering are met hundreds of times: nothing moves for style there.
  Scrolling is the browser's own (no smooth-scroll library; in-page links may use the browser's smooth scrolling).
  No fade-up reveals on blocks, no titles rising word by word, no custom cursor, no magnetic buttons, no tilt toward
  the pointer, no lean with scroll speed, no tab title that calls you back.
- **Motion that stays has a one-word purpose:** feedback (press, 100 to 150ms), state change (a flap turning, a
  status changing, the header stepping aside while reading down and back on the way up), explanation (the train
  running the line in Workflows, data running along a branch), delight only on a rare first-time moment (the ticket
  that prints when you sign up), or the footer (the recreation the site was grown from, kept as it is, its type
  arriving and its links rolling included).
- Ambient loops go: nothing smokes, pulses, sweeps or drifts on its own. A clock shows the time and moves on the
  minute. Content that updates by itself (the departures board) can be paused, and holds still while a slip, a note
  or the menu is open over it. A deliberate exception: the departures board's clock keeps the board's own time (the
  departure now boarding), not the visitor's, so its rows and its clock always agree; it is labelled "Board time".
- Entrances under 300ms with a strong ease-out, never ease-in; exits faster. Data the reader is reading never moves.
- Reduced motion: everything at rest, state changes still visible.

## States

- Forms (start, sign in, contact) have loading, inline specific error and success states; a corrected input loses its
  error. Disabled and focus states are visible. Long values (an email address) stay readable at 390px.

## Kept on purpose

- **The footer** is the brief: the recreation of the three reference frames. It stays visually identical (type,
  columns, the engraving and its train). Only link destinations may change.
- The engraved, printed character (serif heads, sepia ink, paper) and the section order that tells the product's
  story, minus the sections whose only job was invented social proof.
