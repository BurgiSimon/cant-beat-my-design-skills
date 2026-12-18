import { paintWorld } from "./scene/world.js";
import { H, W, WATER, SPOT } from "./scene/geometry.js";
import { DAY, NIGHT, River } from "./scene/water.js";
import { drawBirds, drawBoat, drawFlag, drawRiders, drawStrollers, drawSwans } from "./scene/life.js";
import { MOON, drawLampWater, drawNightSky, nightWorld } from "./scene/night.js";
import { Stage } from "./stage.js";
import { openWindows } from "./windows.js";
import { drawFaces } from "./faces.js";
import { wireForm } from "./form.js";

// The hero shows a window of the world by day, the footer the same world by night. Each window is magnified by a
// whole number of device pixels so every pixel of the picture stays a crisp square. Landscape screens put the
// cathedral right of centre with clear sky above the spire and the river below for the copy; tall screens give more
// room to the sky and the river.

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

// ── the hero, by day
const heroCanvas = document.querySelector("[data-scene='day']");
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
const hero = new Stage(heroCanvas, {
  ...daytime,
  framing: framer({ head: 100, headTall: 236, foot: 150 }),
  onLayout(v, px) {
    const el = heroCanvas.closest(".hero");
    el.style.setProperty("--px", `${px}px`);
    el.style.setProperty("--water", `${(WATER - v.top) * px}px`);
  },
});
hero.layout();
document.documentElement.classList.add("is-drawn");

// ── windows into the same day further down: stills, except the river, which flows
const live = [];
const redrawWindows = openWindows(hero.still(daytime.still), (canvas, framing) => {
  const stage = new Stage(canvas, { ...daytime, framing });
  stage.layout();
  watch(stage, canvas);
  live.push(stage);
});
drawFaces();
wireForm();

// ── the footer, by night: made from the day's layers once the page is idle or the footer comes near
const nightCanvas = document.querySelector("[data-scene='night']");
let footer = null;
function buildNight() {
  if (footer || !nightCanvas) return footer;
  const night = nightWorld(day);
  footer = new Stage(nightCanvas, {
    sky: night.sky,
    clouds: night.clouds,
    land: night.land,
    over: night.over,
    river: new River(NIGHT),
    path: { x: MOON.x, w: 5 },
    still: 30,
    framing: framer({ head: 160, headTall: 300, foot: 120, focus: 0.5, focusTall: 0.55, waterAt: 0.66, waterAtTall: 0.62 }),
    onLayout(v, px) {
      const el = nightCanvas.closest(".night");
      el.style.setProperty("--px", `${px}px`);
      el.style.setProperty("--water", `${(WATER - v.top) * px}px`);
    },
    onLand(f, t) {
      drawNightSky(f, t, night, spots.mast);
      drawStrollers(f, t, true);
      drawFlag(f, t, spots.flag, true);
    },
    onWater(f, t) {
      drawLampWater(f, t, day.lamps);
    },
    onTop(f, t) {
      drawRiders(f, t, spots.bridge, true);
    },
  });
  footer.layout();
  nightCanvas.closest(".night").classList.add("is-drawn");
  watch(footer, nightCanvas);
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

if (nightCanvas) {
  const near = new IntersectionObserver(
    ([e]) => {
      if (e.isIntersecting) {
        buildNight();
        near.disconnect();
      }
    },
    { rootMargin: "100% 0px" }
  );
  near.observe(nightCanvas.parentElement);
  (window.requestIdleCallback || ((fn) => setTimeout(fn, 1500)))(() => buildNight(), { timeout: 4000 });
}

let pending = 0;
window.addEventListener("resize", () => {
  cancelAnimationFrame(pending);
  pending = requestAnimationFrame(() => {
    hero.layout();
    footer?.layout();
    for (const s of live) s.layout();
    redrawWindows();
  });
});

// for tools/shoot.mjs: the whole world at 1:1, by day or by night, at a given moment
window.__elfwerk = {
  world: (t) => hero.snapshot(t),
  night: (t) => buildNight()?.snapshot(t),
  stages: { hero, get footer() { return footer; } },
};
