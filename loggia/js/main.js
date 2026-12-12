// Loggia — entry. The page-wide modules run first; then each [data-module="name"] gets js/<name>.js (default export
// init(root)), in page order: the entrance first (its preloader is the first thing anyone sees), then every other room
// side by side, none holding another up.
import { $, $$, run, startScroll, ScrollTrigger, calm, touch, html, lenis, emit, topOf, clamp } from "./core.js";

const GLOBAL = ["ui", "header", "reveals"];

// Arrive somewhere at once (a deep link landing, the visitor's place kept through a resize): the page goes there in
// one step, and what the scroll drives is already there too (a scrubbed doorway or pin does not walk the distance).
function jump(y) {
  if (lenis) {
    lenis.resize();
    lenis.scrollTo(y, { immediate: true, force: true });
  } else window.scrollTo(0, y);
  emit("scroll:jump");
  if (ScrollTrigger) {
    ScrollTrigger.update();
    for (const st of ScrollTrigger.getAll()) st.getTween?.()?.progress(1);
  }
}

// A deep link (#print) is followed by the browser before the pins above it have made their room, and rooms above it
// still settle for a moment. Land on the target again (a room's top at the top of the screen, anything else below the
// header), and keep it there while the page settles, until the visitor starts moving. Lenis measures the page on its
// own clock: told to go further than the page was when it last looked, it stops short (the footer, 2,870 px short),
// so it measures again first, and every landing is checked a frame later and tried again while the page still grows.
const INPUT = ["wheel", "touchstart", "keydown", "pointerdown"];
let touched = false;
for (const type of INPUT) addEventListener(type, () => (touched = true), { once: true, passive: true });
let tries = 0;
let checking = 0;
function land() {
  if (touched || !html.classList.contains("is-deep")) return;
  let target = null;
  try {
    target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
  } catch {}
  if (!target) return;
  const pad = target.matches("[data-room], main") ? 0 : parseFloat(getComputedStyle(html).scrollPaddingTop) || 0;
  const most = Math.max(0, html.scrollHeight - innerHeight);
  const y = Math.min(most, Math.max(0, Math.round(topOf(target) - pad)));
  if (Math.abs(y - scrollY) < 2) return;
  jump(y);
  // the page may not have been long enough yet: look again next frame (a bounded number of times)
  if (!checking && tries < 60) {
    tries++;
    checking = requestAnimationFrame(() => {
      checking = 0;
      land();
    });
  }
}
function holdLanding() {
  if (!html.classList.contains("is-deep") || touched || !window.ResizeObserver) return;
  const ro = new ResizeObserver(() => land());
  ro.observe(document.body);
  const stop = () => {
    ro.disconnect();
    ScrollTrigger?.removeEventListener("refresh", land);
  };
  // every refresh moves the pins, and every pin moves what is below it
  ScrollTrigger?.addEventListener("refresh", land);
  setTimeout(stop, 5000);
  for (const type of INPUT) addEventListener(type, stop, { once: true, passive: true });
}

// ── which room the visitor is standing in, and keeping them there when the screen changes size ──
// You are in a room once its wall is the one under the header: once the room's top has passed the header's foot. A
// room that opens with a doorway is then all but open (the arch wider than the screen, its last spandrels lifting
// away; on phones it is open already), so the header, the tab and the guide change as the new wall comes under them,
// never while the old room still fills the screen. The header takes the new colours at once (a quick UI change, not
// its slow fade), so it never sits half-way between two rooms over either wall. One exception, and it is the
// entrance's pin: once its iris has made the whole screen the lit room beyond the door (html.is-through, set by the
// entrance), you are through the door and in the Introduction, though its section is still a screen away.
// Sets html[data-room] (the header and the cursor take the room's colours from it) and emits "room" with the id.
//
// Where the rooms lie is measured when the page has settled (each ScrollTrigger refresh, any change of the page's
// height), never while scrolling: the scroll only looks the answer up. When the screen changes size, pins are made or
// unmade (they only exist on wide screens) and the page's length changes by thousands of pixels; ScrollTrigger keeps
// the scroll's pixel value through each of its refreshes, and they come several at a time, so left alone a visitor
// turning a tablet or resizing a window across 1000 px lands rooms away. So the place is kept: the room under the
// header's foot and how far into it, as it was before the screen changed; once the page has settled the visitor is
// put back there, unless the browser has already kept them close (its own scroll anchoring is finer than a fraction).
const ROOMS_SEL = "main [data-room], body > footer[data-room]";
const SETTLE = 700; // ms after the last resize or refresh: the page has settled
function rooms() {
  const header = $("[data-header]");
  const boxOf = (el) => (el.parentElement?.classList.contains("pin-spacer") ? el.parentElement : el);
  let walls = []; // [{ id, top, h }], in page order: each room's top in the page's flow and its height (with any pin)
  let foot = 64; // the header's foot, from the top of the screen
  let end = Infinity; // the furthest the page scrolls
  let y = scrollY; // the scroll as of the last scroll event (read there, never in a frame)
  const measure = () => {
    foot = header?.offsetHeight ?? 0;
    end = html.scrollHeight - innerHeight;
    walls = $$(ROOMS_SEL).map((el) => ({ id: el.dataset.room, top: topOf(el), h: boxOf(el).offsetHeight }));
  };
  const wallAt = (at) => {
    let w = walls[0];
    for (const x of walls) {
      if (x.top > at) break;
      w = x;
    }
    return w;
  };

  let current = html.dataset.room || "entrance";
  let quick = 0;
  const decide = () => {
    // (at the foot of the page, the middle of the screen will do: a last room shorter than the screen still counts)
    let id = wallAt(y >= end - 1 ? y + innerHeight / 2 : y + foot + 0.5)?.id;
    if (id === "entrance" && html.classList.contains("is-through")) id = "hang";
    if (!id || id === current) return;
    current = id;
    // the colours change with the wall under the header: quickly (inline, for this change only; the header's own
    // slower transitions, the entrance's bar filling in and Room IV's dimming, are left as they are)
    if (header && !calm) {
      header.style.transitionDuration = "var(--dur-micro, 160ms)";
      clearTimeout(quick);
      quick = setTimeout(() => header.style.removeProperty("transition-duration"), 400);
    }
    html.dataset.room = id;
    emit("room", id);
  };

  // ── the place, kept through a change of size ──
  let settling = 0; // a timer while the page settles after the screen changed size: its scrolling is not the visitor's
  let place = null; // { id, f }: the room under the header's foot before, and how far into it (0..1 of its height)
  let size = [innerWidth, innerHeight];
  const begin = () => {
    if (!settling) {
      const w = wallAt(y + foot);
      place = w && { id: w.id, f: (y + foot - w.top) / Math.max(1, w.h) };
    }
    clearTimeout(settling);
    settling = setTimeout(settled, SETTLE);
  };
  const restore = () => {
    measure();
    const w = place && walls.find((x) => x.id === place.id);
    if (w) {
      const now = scrollY;
      const here = wallAt(now + foot);
      const off = here === w ? Math.abs((now + foot - w.top) / Math.max(1, w.h) - place.f) * w.h : Infinity;
      if (off > innerHeight * 0.2) {
        const most = Math.max(0, html.scrollHeight - innerHeight);
        jump(clamp(Math.round(w.top + place.f * w.h - foot), 0, most));
      }
    }
    y = scrollY;
    decide();
  };
  let pending = 0;
  const restoreSoon = () => {
    if (!pending)
      pending = requestAnimationFrame(() => {
        pending = 0;
        if (settling) restore();
      });
  };
  function settled() {
    restore();
    settling = 0;
    place = null;
  }
  // the visitor moves on their own: from here, where they go is where they are
  const moved = () => {
    if (!settling) return;
    clearTimeout(settling);
    settling = 0;
    place = null;
    y = scrollY;
    decide();
  };
  for (const type of INPUT) addEventListener(type, moved, { passive: true });

  // has the screen changed size (since this was last asked)?
  const resized = () => {
    const [w, h] = size;
    size = [innerWidth, innerHeight];
    if (w === innerWidth && h === innerHeight) return false;
    // a phone's toolbars coming and going is not a new screen (nor is it to ScrollTrigger)
    return !(touch && w === innerWidth && Math.abs(innerHeight - h) <= innerHeight * 0.25);
  };
  addEventListener("resize", () => {
    if (resized()) begin();
    else end = html.scrollHeight - innerHeight; // (the toolbars: only the screen's height, and so the page's end, moved)
  });
  const scrolled = (to) => {
    if (settling) return;
    y = to;
    decide();
  };
  addEventListener("scroll", () => scrolled(scrollY), { passive: true });
  // (Lenis moves the page in the frame: told there, the header changes in the frame the wall passes under it)
  lenis?.on("scroll", (l) => scrolled(l.scroll));
  if (ScrollTrigger) {
    // (a refresh can come before the resize event, where a media query's change is told first)
    ScrollTrigger.addEventListener("refreshInit", () => {
      if (resized()) begin();
    });
    ScrollTrigger.addEventListener("refresh", () => {
      if (settling) {
        begin();
        restoreSoon();
        return;
      }
      measure();
      y = scrollY;
      decide();
    });
  }
  // anything that changes the page's length moves the rooms below it
  if (window.ResizeObserver)
    new ResizeObserver(() => {
      if (settling) return;
      measure();
      decide();
    }).observe(document.body);
  new MutationObserver(decide).observe(html, { attributes: true, attributeFilter: ["class"] });
  measure();
  decide();
}

async function boot() {
  const sections = $$("[data-module]");
  // every module the page uses starts loading now, side by side; run() below then finds each one already there
  const names = new Set([...GLOBAL, ...sections.flatMap((el) => el.dataset.module.split(/\s+/))]);
  for (const name of names) import(`./${name}.js`).catch(() => {});

  startScroll();
  for (const name of GLOBAL) await run(name, document);
  rooms();

  const first = sections.find((el) => el.dataset.module === "entrance");
  if (first) await run("entrance", first);
  await Promise.all(
    sections
      .filter((el) => el !== first)
      .flatMap((el) => el.dataset.module.split(/\s+/).map((name) => run(name, el))),
  );
  emit("ready");

  if (ScrollTrigger) {
    // fonts and late images change heights: measure again once they are in. Rooms start in parallel, so a pin is not
    // guaranteed to be made before the triggers below it: sort them into page order first. (The doorways ask for a
    // sort on every refresh after this one: a pin made again later, by a change of screen, is then put back in its
    // place in the order too.)
    const refresh = () => {
      ScrollTrigger.sort();
      ScrollTrigger.refresh();
      land();
    };
    refresh();
    document.fonts?.ready.then(refresh);
    addEventListener("load", refresh, { once: true });
  } else land();
  holdLanding();
  // the entrance sets is-ready when its preloader hands over; without one (calm, a repeat visit) the page is ready now
  if (calm || !first) html.classList.add("is-ready");
  try {
    sessionStorage.setItem("loggia:seen", "1");
  } catch {}
}

boot();
