# Meridian, refined

The same Meridian landing page (`/meridian/`) after an anti-UI-slop pass: the decoration a generated page reaches
for by default is taken out, and what is left is the product, shown working, in the footer's printed language.
The pass follows the [anti-ui-slop skill](https://github.com/uizze/uizze/tree/main/skills/anti-ui-slop) (UIZZE,
Apache-2.0): a written contract first, then an audit against it, the fixes, a counted finish gate and critique rounds
in a separate context.

- **Live:** https://burgisimon.github.io/cant-beat-my-design-skills/meridian-refined/
- **Compared:** https://burgisimon.github.io/cant-beat-my-design-skills/meridian/versions/?a=original&b=refined (the
  original and the refined page, one over the other, with a slider between them; desktop or phone width; scrolling
  together). That page holds all three Meridians; `compare/` here only redirects to it.
- **The contract:** [`CONTRACT.md`](CONTRACT.md): the audience and the one task, what this category's default page
  looks like, the truth rules, one accent, the radius scale, the motion gate, the states, and what is kept on purpose.
- The original stays as it is. The footer, which the whole site was grown from, is kept pixel-identical: the
  engraved viaduct, the train and its steam, the type and the links.

## What went

| Slop | What the refined page does instead |
| --- | --- |
| **Invented proof.** A wall of crews "on board", six postcards of quotes from made-up people, and made-up figures ("98.2% of milestones on time", "4,000 teams", "99.95% uptime") | Gone. The product's own working views are the proof: the departures board, the line, the timetable, the board of cards. Sample data inside the app (the Harbour launch, its crew) stays, and reads as sample data |
| **Unshown capabilities.** A "network map" named in the fares, a search field that searched nothing | Not named, not drawn |
| **Promises a static page cannot keep.** "We'll email a boarding link", "your link is on its way" | Every form says what happened: a ticket prints, and the page says plainly that it is a demo and nothing was sent |
| **Motion on everything.** Lenis smooth scroll, blocks fading up, titles rising word by word, a custom cursor, magnetic buttons, a board tilting with the scroll, a globe turning behind the headline, a tab title that calls you back, live dots pulsing, smoke drifting, a ticker sweeping, a countdown board, a seconds hand sweeping, a stamp slamming, tickets leaning toward the pointer, postcards leaning with the scroll | The browser's own scroll. Motion stays only where it has a purpose: feedback (a press), a state changing (a flap turning, the header stepping aside while you read down), explaining the product (the train running the Workflows line, data running down a branch when you point at it), and one rare delight (the ticket that prints when you sign up). The departures board, which updates by itself, has a Pause button and holds still while you read it. The CTA's clock moves on the minute. Under reduced motion everything rests |
| **Decoration posing as design.** Glass bars and blurred backdrops, glows, sheens, an ink tide in the buttons, one coloured italic word in every headline, a rail across the header with an engine running along it | A solid paper header with a hairline. Gradients only where they draw a material (a flap's hinge, a ticket's perforation, the engraving's hatching). Headlines in one ink |
| **A drifting system.** Four accent hues, radii of seventeen sizes from 1 to 24 px, raw colours outside the tokens | One sepia accent; red and green only for delays and on-time; the board's amber confined to the board. Radii 0 (print, the board), 4 (inputs, chips), 10 (windows, panels, dialogs) and 999 (pills). The footer's greys, on warm sepia papers |
| **Six names for one action.** "Get a ticket", "Get your ticket", "Board for free", "Board with your team", "Board with your studio", "Start a timetable" | One label per intent: Get a ticket, Sign in, See it work, Compare fares, Contact. A fare button adds its fare for screen readers |

The page went from ten sections to eight (Proof and Voices were only invented social proof), and its HTML, CSS and
scripts from about 745 KB to 578 KB.

## How it was done

1. **Contract** ([`CONTRACT.md`](CONTRACT.md)), written before any change.
2. **Audit.** Five auditors, one per slice of the page, measured it against the contract and the skill's laws, with
   renders at 1440 and 390 px in motion, at rest and without JavaScript. Every finding has a smallest fix.
3. **Plan.** One consolidated plan settled every question the auditors raised (labels, the radius conflicts, what
   motion stays and why).
4. **Fixes.** Five implementers, each owning its own files, verified their slice with renders and interaction tests.
5. **Finish gate.** `count-finish.mjs --radius 0,4,10,999` over every source file: 0 errors and 0 warnings (the
   original: 4 accent hues and 17 radius values). The footer compared pixel by pixel with the original at 360, 390,
   600, 721, 1024, 1440 and 1920 px, at rest and without JavaScript: identical.
6. **Critique rounds.** A fresh critic, who never saw the code being written, gets the contract, the captures and the
   counter's output and names the one difference that matters most; it is fixed, recaptured, and the next critic
   gets the list of what was fixed. Three rounds ran, and all three found a truth problem the pass had carried over
   from the original:
   - the "Continue with SSO" note made up a fact about the visitor's company ("acme.com hasn't set up SSO with us
     yet"); it now says the page is a demo;
   - the Contact block gave an address on a real domain someone else owns and promised a reply; the page now says
     the depot has no inbox, and nothing points at that address;
   - the Studios and Agencies tickets promised client views, budgets and templates the page never shows; their ticks
     now name only what it shows.
7. **The critics' side notes.** What they saw in passing was fixed in one sweep, and a verifier who tried to refute
   each fix confirmed all eleven: honest empty-email errors and success lines in the slips, a pass that reads "To be
   named" when no line is given, a telegram that asks for an address without promising an answer, the departures
   board and Platform's board holding still under a slip, a note or the menu, prices that flip through digits only
   (under 400 ms, not 1.8 s of letters), and the compare page's tags and width toggle at phone width.
**Skipped, and why:** the skill can ground a contract in real screens through the paid Uizze MCP and set an image
target before building. Neither was available here (no Uizze connection, no image generation), so the contract and
the critique are measured against the existing system and the contract alone, not a reference screen. The skill's
evidence checker (`verify-visual-evidence.mjs`) is not in the published skill, so the visual receipt was kept but not
machine-checked.

## The compare page

The comparison lives in [`/meridian/versions/`](../meridian/versions/index.html) now, with the Impeccable Meridian
beside these two (`compare/index.html` here redirects to it). Compared, it loads both pages in the same place: the
right-hand page on top, clipped at the divider.
Drag the line or its handle, or focus the handle and use the arrow keys (Page Up and Down for bigger steps, Home and End for the ends).
Desktop or Phone sets the frames' width. With Scroll together on, whichever page you scroll leads and the other follows
section by section, so the same section stays under the divider even though the refined page is shorter. It sets
the pages' "seen" flag so their intro does not play every time.

## Build

Like the original: plain HTML, CSS and ES modules, no build step to publish. `node meridian-refined/tools/assemble.mjs`
assembles `index.html` and `css/meridian.css` from `src/` (`--watch` to keep doing it); `build.mjs` at the repo root
copies the result to `/meridian-refined/` (this README, the contract, `src/` and `tools/` stay behind).

## Credits

As the original: Newsreader, Inter and JetBrains Mono (SIL Open Font License); GSAP 3.13 with ScrollTrigger (for the
Workflows journey only). Lenis and SplitText are no longer used. Meridian, its crew and its numbers are fictional.
