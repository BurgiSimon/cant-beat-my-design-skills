// The doorway between two rooms (.doorway, the first child of a room's section). As the room's top travels up the
// screen, the previous room's wall carries on over the top of it, with an arch-shaped opening in it that grows from a
// door in the distance (~12vw) until you have walked through and it is wider than the screen: fully open by the time
// the room's top reaches the top of the screen (on phones, sooner). data-kind="lights" is a plainer change: the
// previous room's dark lies evenly over all of this one that is on the screen, and the lights come up as you walk in.
// Hidden under calm and without scripts (CSS).
import { $$, calm, gsap, ScrollTrigger, clamp, smooth } from "./core.js";

const NS = "http://www.w3.org/2000/svg";
const ARCH = 0.7; // the arch's width : its height to the springing (the brief's 0.07 : 0.10)
const START = 0.12; // the opening's width at the start, of the screen's width (never under 64 px)
const PHONE = "(max-width: 999px)";
const RISE = 3; // the lights: how quickly they come up (the dark left is (1 - p)^RISE: half up by a fifth of the way in)

export function doorways() {
  if (calm || !gsap || !ScrollTrigger) return;
  for (const el of $$(".doorway")) {
    try {
      doorway(el);
    } catch (err) {
      console.error("[loggia] doorway:", err);
    }
  }
}

// the room before this one: its wall colour and hairline are what the doorway is made of
function previousRoom(section) {
  let p = section.previousElementSibling;
  while (p && !p.matches("[data-room]")) p = p.previousElementSibling;
  // the footer's previous room is the last one in <main>
  if (!p && section.parentElement?.matches("body")) p = [...document.querySelectorAll("main > [data-room]")].pop();
  return p;
}

function doorway(el) {
  const section = el.closest("[data-room]");
  const prev = section && previousRoom(section);
  if (!prev) return;
  const kind = el.dataset.kind === "lights" ? "lights" : "arch";
  const paint = () => {
    const cs = getComputedStyle(prev);
    el.style.setProperty("--door-wall", cs.getPropertyValue("--wall").trim());
    // (from the room's own ink: --line itself is resolved once, on the root, in the colours of the room you are in)
    el.style.setProperty("--door-line", `color-mix(in srgb, ${cs.getPropertyValue("--ink").trim()} 22%, transparent)`);
  };
  paint();
  el.classList.add("is-on", `doorway--${kind}`);

  let svg, wall, jamb;
  if (kind === "arch") {
    svg = document.createElementNS(NS, "svg");
    svg.setAttribute("class", "doorway__svg");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    wall = document.createElementNS(NS, "path");
    wall.setAttribute("class", "doorway__wall");
    wall.setAttribute("fill-rule", "evenodd");
    jamb = document.createElementNS(NS, "path");
    jamb.setAttribute("class", "doorway__jamb");
    svg.append(wall, jamb);
    el.append(svg);
  }

  // sizes, measured on refresh (never in the scrub)
  let W = innerWidth;
  let H = innerHeight;
  let vh = innerHeight;
  let end = 0; // the viewport y of the room's top when the opening is complete
  const phone = matchMedia(PHONE);
  const measure = () => {
    W = el.clientWidth || innerWidth;
    H = el.clientHeight || innerHeight;
    vh = innerHeight;
    end = phone.matches ? vh * 0.3 : 0;
    svg?.setAttribute("viewBox", `0 0 ${W} ${H}`);
    paint();
  };

  let shown = -1;
  const draw = (p) => {
    p = clamp(p);
    const open = p >= 0.999;
    if (open !== (shown === 1)) el.classList.toggle("is-open", open);
    shown = open ? 1 : 0;
    if (open) return;
    if (kind === "lights") {
      // the lights come up: a level, not a line. The old room's dark lies evenly over all of the new room that is on
      // the screen (the band is a screen tall, so it always covers it), the same dark as the old wall at first, so the
      // two rooms meet without an edge; as you walk in it lifts, most of the way while the room's head comes into view,
      // so its words are never read on a muddy grey, and it is gone before the room's top reaches the header.
      el.style.opacity = Math.pow(1 - p, RISE).toFixed(3);
      return;
    }
    // the visible band of the doorway (doorway coordinates): from its top to the bottom of the screen
    const top = vh + (end - vh) * p; // the room's top on screen
    const band = Math.max(1, vh - top);
    // Four beats, as you walk up to a door and through it:
    //   the door rises into view (its top first, as over a step), ~12vw wide;
    //   it stands whole in the wall, on the bottom of the screen, and grows as you near it;
    //   it outgrows the screen, its top held just below the wall's edge, until it is as wide as the screen;
    //   you pass under it: it lifts out of view, the last of the wall the two spandrels off the top corners.
    const travel = vh - end;
    const tall = 1 / ARCH + 0.5; // the whole opening's height, in widths
    const head = 0.14; // the wall left above the crown, of the band
    const fit = (1 - head) / tall; // the widest door that stands whole in a band, per px of band
    const w0 = Math.max(W * START, 64);
    const a = 0.6; // the end of the whole-door beat
    const reach = 0.85; // as wide as the screen
    const wa = Math.max(w0, travel * a * fit);
    let w;
    let crown;
    if (p <= a) {
      w = Math.max(w0, band * fit);
      crown = w > band * fit ? band * head : band - w * tall;
    } else if (p <= reach) {
      w = wa * Math.pow(Math.max(1, W / wa), Math.pow((p - a) / (reach - a), 1.2));
      crown = band * head;
    } else {
      const lift = smooth((p - reach) / (1 - reach));
      w = W * (1 + 0.08 * lift);
      crown = band * head * (1 - lift) - lift * (w / 2 + 8);
    }
    const r = w / 2;
    const hs = w / ARCH; // height to the springing
    const spring = crown + r;
    const sill = Math.max(spring + hs, band + 2);
    const cx = W / 2;
    const x0 = cx - r;
    const x1 = cx + r;
    const f = (n) => n.toFixed(1);
    const hole = `M${f(x0)} ${f(sill)}V${f(spring)}A${f(r)} ${f(r)} 0 0 1 ${f(x1)} ${f(spring)}V${f(sill)}Z`;
    wall.setAttribute("d", `M0 0H${W}V${H}H0Z${hole}`);
    jamb.setAttribute("d", `M${f(x0)} ${f(sill)}V${f(spring)}A${f(r)} ${f(r)} 0 0 1 ${f(x1)} ${f(spring)}V${f(sill)}`);
  };

  const state = { p: 0 };
  measure();
  draw(0);
  gsap.to(state, {
    p: 1,
    ease: "none",
    onUpdate: () => draw(state.p),
    scrollTrigger: {
      trigger: section,
      start: "top bottom",
      end: () => (phone.matches ? "top 30%" : "top top"),
      scrub: 0.8,
      invalidateOnRefresh: true,
      // measured after every pin above it, whenever it was made: a pin made again later (a change of screen makes the
      // wide screens' pins anew, at the end of ScrollTrigger's list) would otherwise be measured after this, and the
      // doorway would open a long way above its room. (A priority also has every refresh sort the list by page order.)
      refreshPriority: -1,
      // drawn again at the new size, as the scrub holds it (state.p), never at the trigger's own progress: a change of
      // screen refreshes while the page still stands at the old scroll (a rotated phone: Room III's top a screen below
      // the fold), and the visitor is put back a moment later (main.js), where the scrub already was. Drawn from the
      // trigger's progress the doorway shut there, and the scrub, with nothing to move, never drew it open again
      onRefresh: () => {
        measure();
        draw(state.p);
      },
    },
  });
}
