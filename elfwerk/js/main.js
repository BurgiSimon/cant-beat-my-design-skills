import { paintWorld } from "./scene/world.js";
import { H, W, WATER, SPOT } from "./scene/geometry.js";
import { DAY, NIGHT, River } from "./scene/water.js";
import { drawBirds, drawBoat, drawFlag, drawRiders, drawStrollers, drawSwans } from "./scene/life.js";
import { MOON, drawLampWater, drawNightSky, nightWorld } from "./scene/night.js";
import { eveningParts } from "./scene/evening.js";
import { Stage } from "./stage.js";
import { openWindows } from "./windows.js";
import { dissolve, settle } from "./dissolve.js";
import { drawFaces } from "./faces.js";
import { wireForm } from "./form.js";

// The hero shows a window of the world by day, or by night in the dark theme; the footer shows the same world at
// another hour. Each window is magnified by a whole number of device pixels so every pixel of the picture stays a
// crisp square. Landscape screens put the cathedral right of centre with clear sky above the spire and the river
// below for the copy; tall screens give more room to the sky and the river.

const FOCUS_X = SPOT.cathedral.x;
const SPIRE = 266; // the top of St. Ursen's cross, in world rows
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** The window for a box: `head` is the room (CSS px) kept clear above the spire, `foot` the river kept below. */
function framer({ head, headTall, foot, focus = 0.58, focusTall = 0.62, waterAt = 0.62, waterAtTall = 0.6 }) {
  return (box, dpr) => {
    const dw = Math.round(box.width * dpr);
    const dh = Math.round(box.height * dpr);
    const portrait = box.height > box.width * 1.1;
    // device pixels per picture pixel: about 340 rows on a landscape screen, about 200 columns (or 400 rows) on a tall one
    const scale = Math.max(1, Math.round(portrait ? Math.min(dw / 200, dh / 400) : Math.min(dh / 340, dw / 520)));
    const cols = Math.min(W, Math.ceil(dw / scale));
    const rows = Math.min(H, Math.ceil(dh / scale));
    const px = scale / dpr;
    const headroom = Math.ceil((portrait ? headTall : head) / px);
    const waterRow = Math.min(rows - Math.ceil(foot / px), Math.max(Math.round(rows * (portrait ? waterAtTall : waterAt)), WATER - SPIRE + headroom));
    const left = clamp(Math.round(FOCUS_X - cols * (portrait ? focusTall : focus)), 0, W - cols);
    const top = clamp(WATER - waterRow, 0, H - rows);
    return { left, top, cols, rows, scale };
  };
}

const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
const day = paintWorld();
const spots = day.spots;

// ── the world by day, and by night (made from the day's layers when first wanted: at load in the dark theme, else
// once the page is idle, so the first press of the button has nothing left to build)
const daytime = {
  ...day,
  river: new River(DAY),
  still: 14,
  onLand(f, t) {
    drawStrollers(f, t);
    drawFlag(f, t, spots.flag);
    drawBirds(f, t);
  },
  onWater(f, t) {
    drawSwans(f, t);
    drawBoat(f, t);
  },
  onTop(f, t) {
    drawRiders(f, t, spots.bridge);
  },
};
let night = null;
function nighttime() {
  if (night) return night;
  const n = nightWorld(day);
  night = {
    sky: n.sky,
    clouds: n.clouds,
    land: n.land,
    over: n.over,
    river: new River(NIGHT),
    path: { x: MOON.x, w: 5 },
    still: 30,
    onLand(f, t) {
      drawNightSky(f, t, n, spots.mast);
      drawStrollers(f, t, true);
      drawFlag(f, t, spots.flag, true);
    },
    onWater(f, t) {
      drawLampWater(f, t, day.lamps);
    },
    onTop(f, t) {
      drawRiders(f, t, spots.bridge, true);
    },
  };
  return night;
}

// ── the theme: what the visitor chose, or else what their system prefers; the page's <head> has already set it
const root = document.documentElement;
const KEY = "elfwerk-theme";
const systemDark = window.matchMedia("(prefers-color-scheme: dark)");
const chosen = () => {
  try {
    const t = localStorage.getItem(KEY);
    return t === "light" || t === "dark" ? t : null;
  } catch {
    return null;
  }
};
let picked = null; // the visitor's choice on this page, kept here too in case storage is closed to us
let theme = root.dataset.theme === "dark" ? "dark" : "light";
const worldFor = (t) => (t === "dark" ? nighttime() : daytime);

// ── the hero
const heroCanvas = document.querySelector("[data-scene='hero']");
const hero = new Stage(heroCanvas, {
  ...worldFor(theme),
  framing: framer({ head: 100, headTall: 236, foot: 150 }),
  onLayout(v, px) {
    const el = heroCanvas.closest(".hero");
    el.style.setProperty("--px", `${px}px`);
    el.style.setProperty("--water", `${(WATER - v.top) * px}px`);
  },
});
hero.layout();
root.classList.add("is-drawn");

// ── windows into the same world further down: stills, except the river, which flows
// a stage of its own, never shown, for pictures of the whole world, so the hero is never disturbed
const offstage = (parts) => new Stage(document.createElement("canvas"), { ...parts, framing: null });
const stills = {};
const stillFor = (t) => (stills[t] ??= offstage(worldFor(t)).still(worldFor(t).still));
const live = [];
const windows = openWindows(
  () => stillFor(theme),
  (canvas, framing) => {
    const stage = new Stage(canvas, { ...worldFor(theme), framing });
    stage.layout();
    watch(stage, canvas);
    live.push(stage);
  }
);
drawFaces();
wireForm();

// ── the footer: the same world at golden hour in both themes, made from the day's layers once the page is idle or
// the footer comes near
const footCanvas = document.querySelector("[data-scene='foot']");
let footer = null;
function buildFooter() {
  if (footer || !footCanvas) return footer;
  const el = footCanvas.closest(".foot");
  const copy = el.querySelector(".foot__copy");
  footer = new Stage(footCanvas, {
    ...eveningParts(day),
    // on a tall screen the sun sets below the copy, however many lines the copy takes on a narrow phone
    framing: (box, dpr) =>
      framer({
        head: 180,
        headTall: Math.max(330, copy.offsetTop + copy.offsetHeight + 20),
        foot: 60,
        focus: 0.54,
        focusTall: 0.55,
        waterAt: 0.66,
        waterAtTall: 0.62,
      })(box, dpr),
    onLayout(v, px) {
      el.style.setProperty("--px", `${px}px`);
      el.style.setProperty("--water", `${(WATER - v.top) * px}px`);
    },
  });
  footer.layout();
  el.classList.add("is-drawn");
  watch(footer, footCanvas);
  return footer;
}

// ── run each stage only while it is on screen and motion is welcome
function watch(stage, canvas) {
  const io = new IntersectionObserver(([e]) => {
    stage.visible = e.isIntersecting;
    stage.setActive(stage.visible && !motion.matches);
  });
  io.observe(canvas.parentElement);
}
watch(hero, heroCanvas);
motion.addEventListener("change", () => {
  for (const s of [hero, footer, ...live]) if (s) s.setActive(s.visible && !motion.matches);
});

if (footCanvas) {
  const near = new IntersectionObserver(
    ([e]) => {
      if (e.isIntersecting) {
        buildFooter();
        near.disconnect();
      }
    },
    { rootMargin: "100% 0px" }
  );
  near.observe(footCanvas.parentElement);
  // the copy's height sets the footer's framing on a phone, so frame it again once the fonts are in
  document.fonts?.ready.then(() => footer?.layout());
}
// Once the page is idle: the footer, and then, in an idle moment of its own, the other hour and its still, so the first
// press of the theme button has nothing left to build.
const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 1500));
idle(
  () => {
    buildFooter();
    idle(() => stillFor(theme === "dark" ? "light" : "dark"), { timeout: 6000 });
  },
  { timeout: 4000 }
);

// ── turning day to night and back: the hero and the windows dissolve into the other hour; the footer keeps its sunset
const toggle = document.querySelector("[data-theme-toggle]");
const themeColor = document.querySelector('meta[name="theme-color"]');
function setTheme(t, save = false) {
  if (save) {
    picked = t;
    try {
      localStorage.setItem(KEY, t);
    } catch {
      /* private mode: the choice lasts as long as the page */
    }
  }
  toggle?.setAttribute("aria-pressed", String(t === "dark"));
  if (t === theme) return;
  theme = t;
  root.dataset.theme = t;
  themeColor?.setAttribute("content", t === "dark" ? "#0b1533" : "#2b5aa3");
  const parts = worldFor(t);
  const still = motion.matches;
  dissolve(heroCanvas, hero.view?.scale ?? 1, () => hero.use(parts), still || !onScreen(heroCanvas));
  for (const s of live) dissolve(s.canvas, s.view?.scale ?? 1, () => s.use(parts), still || !onScreen(s.canvas));
  for (const w of windows.flat) dissolve(w.c, w.scale ?? 1, w.redraw, still || !onScreen(w.c));
}
function onScreen(el) {
  const r = el.parentElement.getBoundingClientRect();
  return r.bottom > 0 && r.top < innerHeight && r.width > 0;
}
toggle?.setAttribute("aria-pressed", String(theme === "dark"));
toggle?.addEventListener("click", () => setTheme(theme === "dark" ? "light" : "dark", true));
systemDark.addEventListener("change", (e) => {
  if (!picked && !chosen()) setTheme(e.matches ? "dark" : "light");
});
// back from the back/forward cache, the page shows what it showed when it was left: catch up with a choice made on
// the other language's page in the meantime, or with the system's scheme
addEventListener("pageshow", (e) => {
  if (!e.persisted) return;
  const want = chosen() ?? picked ?? (systemDark.matches ? "dark" : "light");
  if (want !== theme) setTheme(want);
});

// ── the other language keeps the #section in the address: the same sections carry the same ids on both pages
for (const a of document.querySelectorAll(".lang a:not([aria-current])")) {
  a.addEventListener("click", () => {
    if (location.hash) a.hash = location.hash;
  });
}

let pending = 0;
window.addEventListener("resize", () => {
  cancelAnimationFrame(pending);
  pending = requestAnimationFrame(() => {
    settle();
    hero.layout();
    footer?.layout();
    for (const s of live) s.layout();
    windows.redraw();
  });
});

// for tools/shoot.mjs: the whole world at 1:1 at a given moment, by day, by night, or at the footer's golden hour
window.__elfwerk = {
  world: (t) => offstage(daytime).snapshot(t),
  night: (t) => offstage(nighttime()).snapshot(t),
  footer: (t) => buildFooter()?.snapshot(t),
  theme: (t) => setTheme(t),
  stages: { hero, get footer() { return footer; } },
};
