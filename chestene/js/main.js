import { H, ROADS, SPOT, W, along, at, inPoly, polyLength } from "./scene/geometry.js";
import { SEASONS, S as painting, setSeason } from "./scene/season.js";
import { DE, L } from "./lang.js";

// The hero shows a window of the world, magnified by a whole number of device pixels so every pixel of the picture
// is a crisp square. Landscape screens keep the pitch and the church a little right of the middle, the words on the
// fields at the lower left, the pitch's near end and the clubhouse in the frame, a band of sky over the Alps and the
// crest of the Rain clear of the bar, and the almanac on a quiet patch of the fields by the chestnut; tall screens
// centre the church and the pitch and give the sky to the headline.
//
// The season follows the visitor's calendar (March to May spring, June to August summer, September to November
// autumn, December to February winter); ?season=spring, summer, autumn or winter picks one, and the almanac's dial
// turns them. ?weather= picks a weather the season offers (js/live/weather.js); a click on the sky changes it.
//
// The world is painted in a worker (js/paint.worker.js), started first of all, so the page is never held up: the
// words and a gradient of the season's sky show at once and the picture follows. The worker stays, and paints the
// next season while the page is idle, so a turn of the dial has nothing to wait for. Where a module worker can't
// start, the world is painted here. The tables the framing needs (the skyline, the village's front row) come from the
// same painters, loaded while the worker paints. Then the Stage (js/stage.js) keeps the picture alive and the live
// scene (js/live/) moves on it; this file stays the owner of the framing.
//
// Light or dark: the page follows the visitor's system (prefers-color-scheme) until they choose with the toggle in the
// bar; their choice is remembered under "chestene-theme" ("light" or "dark"), and ?theme= sets one for a link without
// remembering it. A script in the page's head sets data-theme before the first paint. Dark is the same view at night
// (scene/night.js): the worker makes it from the day it painted, after the day, and while the page is idle makes the
// other one ready, so the toggle has nothing to wait for; the hero dissolves into it.
//
// Below the hero: the windows into the same world (js/windows.js), alive with the stage while they are on screen;
// the five of us in the Tenn door and the six trees of the orchard (js/sprites.js); the contact form (js/form.js);
// and the footer's view above the fog (js/above.js). They all follow the theme and the season.

const canvas = document.querySelector("[data-scene]");
const hero = canvas.closest(".hero");
const html = document.documentElement;
const params = new URLSearchParams(window.location.search);
const ORDER = ["spring", "summer", "autumn", "winter"];
const bySeason = () => ["winter", "winter", "spring", "spring", "spring", "summer", "summer", "summer", "autumn", "autumn", "autumn", "winter"][new Date().getMonth()];
const askedSeason = params.get("season");
let season = ORDER.includes(askedSeason) ? askedSeason : bySeason(); // only the four: not a name every object answers to
const askedWeather = params.get("weather");
html.dataset.season = season;
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const still = reduced.matches;

// ── the theme
const THEME_KEY = "chestene-theme";
const systemDark = matchMedia("(prefers-color-scheme: dark)");
const askedTheme = ["light", "dark"].includes(params.get("theme")) ? params.get("theme") : null;
const stored = () => {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === "light" || v === "dark" ? v : null;
  } catch {
    return null;
  }
};
const themeNow = () => askedTheme || stored() || (systemDark.matches ? "dark" : "light");
let theme = themeNow();
const toggles = [...document.querySelectorAll("[data-theme-toggle]")]; // in the bar and in the footer
const metaTheme = document.querySelector('meta[name="theme-color"]');
const THEME_COLOR = { light: metaTheme ? metaTheme.content : "#5a8a36", dark: "#131830" };
function showTheme() {
  html.dataset.theme = theme;
  if (metaTheme) metaTheme.content = THEME_COLOR[theme];
  for (const t of toggles) t.setAttribute("aria-pressed", String(theme === "dark"));
}
showTheme();
const dark = () => theme === "dark";

// ── the pause: the picture and the footer's fog hold still, as with reduced motion, until the visitor lets them go
// again (remembered under "chestene-paused"); with reduced motion nothing moves anyway, and there is no button
const PAUSE_KEY = "chestene-paused";
let paused = false;
try {
  paused = !still && localStorage.getItem(PAUSE_KEY) === "1";
} catch {
  // not remembered, then
}
const pauser = document.querySelector("[data-pause]");
function showPause() {
  html.classList.toggle("is-paused", paused || still);
  if (!pauser) return;
  pauser.hidden = still;
  pauser.setAttribute("aria-pressed", String(paused));
}
showPause();
/** Words to be spoken: the middle dots the screen shows between the almanac's parts read as commas. */
const spoken = (text) => String(text).replace(/ · /g, ", ");
/** The almanac's line in an element: its middle dots shown, and read out as commas. */
function dotted(el, text) {
  if (!el) return;
  const line = document.createElement("span"); // one piece of the row's flex, its spaces kept
  String(text)
    .split(" · ")
    .forEach((part, k) => {
      if (k) {
        const dot = document.createElement("span");
        dot.setAttribute("aria-hidden", "true");
        dot.textContent = " · ";
        const comma = document.createElement("span");
        comma.className = "vh";
        comma.textContent = ", ";
        line.append(dot, comma);
      }
      line.append(part);
    });
  el.replaceChildren(line);
}

let view = null;
let stage = null;
let live = null;
let ui = null;
let dissolve = null;
let settle = () => {};
let windows = null; // the windows into the world below the hero
let above = null; // the footer's picture

// for tools: the whole picture at 1:1, how long it took to paint, how long until it was on the screen, the world
// behind it, and the hands to change the weather and the season and set things going
window.__chestene = {
  get season() {
    return season;
  },
  paintMs: null,
  readyMs: null,
  worker: null,
  view: () => view,
  marks: null,
  world: () => null,
  scene: async () => (live ? live.world : null),
  get themeNow() {
    return theme;
  },
  nightMs: null,
};

// ── painting: in the worker, one world per season asked for, and its night; the current ones and the next are kept
const worlds = new Map(); // season → Promise<{ world, paintMs, worker }>
const nights = new Map(); // season → Promise<night>
let worker = null;
let nextId = 1;
const waiting = new Map(); // id → resolve
let revive = null;
const reviving = import("./scene/pack.js").then((m) => (revive = m.revive));

// Painted here, a season sets the painters' season (S), which the live scene reads too (its weathers, its wind, its
// words): it is put back to the season shown as soon as the paint is done.
const shownSeason = (fallback) => (live && live.world ? live.world.season : fallback);
async function paintHere(key) {
  const [{ paintWorld }] = await Promise.all([import("./scene/world.js")]);
  const keep = painting.key;
  const started = performance.now();
  try {
    const world = paintWorld(key);
    return { world: { ...world, season: world.season.key }, paintMs: Math.round(performance.now() - started), worker: false };
  } finally {
    setSeason(shownSeason(keep));
  }
}

/** The night made here, from the day (where the worker can't). */
async function nightHere(key) {
  const [{ nightOf }, got] = await Promise.all([import("./scene/night.js"), request(key)]);
  const keep = painting.key;
  setSeason(key);
  try {
    return nightOf(got.world);
  } finally {
    setSeason(shownSeason(keep));
  }
}

function startWorker() {
  try {
    const url = new URL("./paint.worker.js", import.meta.url);
    url.search = new URL(import.meta.url).search; // the same version as this script
    worker = new Worker(url, { type: "module" });
  } catch {
    worker = null;
    return;
  }
  worker.onmessage = async (event) => {
    const { id, world, paintMs, marks, night, nightMs, crops } = event.data;
    if (world) await reviving;
    const done = waiting.get(id);
    waiting.delete(id);
    if (crops) {
      if (done) done(crops);
      return;
    }
    if (done) done({ world: world ? revive(world) : null, paintMs, marks, night: night || null, nightMs, worker: true });
  };
  worker.onerror = (event) => {
    event.preventDefault();
    worker.terminate();
    worker = null;
    // whatever was asked of it is painted here instead
    for (const [id, done] of waiting) {
      waiting.delete(id);
      done(null);
    }
  };
}

/** Ask the worker for a season's day, its night, or both: its answer, or null where there is no worker. */
function ask(key, day, night) {
  return new Promise((resolve) => {
    if (!worker) {
      resolve(null);
      return;
    }
    const id = nextId++;
    waiting.set(id, resolve);
    worker.postMessage({ id, season: key, day, night });
  });
}

/** Pieces of a season's picture for the windows below the hero: { day, night } for the rectangle, or null. */
function cropsFor(key, rect) {
  return new Promise((resolve) => {
    if (!worker) {
      resolve(null); // painted here, another season would unsettle the live scene's: the windows keep their colour
      return;
    }
    const id = nextId++;
    waiting.set(id, (got) => resolve(got && got.day ? { day: got.day[0], night: got.night[0] } : null));
    worker.postMessage({ id, season: key, crops: [rect] });
  });
}

/** The world of a season (with its night, if `withNight` and it isn't on its way): painted once, kept while it is the current or the next. */
function request(key, withNight = false) {
  if (!worlds.has(key)) {
    const both = withNight && !nights.has(key);
    const job = ask(key, true, both).then(async (got) => (got && got.world ? got : { ...(await paintHere(key)), night: null }));
    worlds.set(
      key,
      job.then(({ world, paintMs, worker: w }) => ({ world, paintMs, worker: w }))
    );
    if (both) nights.set(key, job.then((got) => got.night || nightHere(key)).then(noted));
  } else if (withNight && !nights.has(key)) requestNight(key);
  prune(key);
  return worlds.get(key);
}

/** The night of a season: made once from its day (in the worker, which kept what it needs), kept while it is the current or the next. */
function requestNight(key) {
  if (!nights.has(key)) nights.set(key, ask(key, false, true).then((got) => (got && got.night) || nightHere(key)).then(noted));
  prune(key);
  return nights.get(key);
}
const noted = (n) => {
  if (n && n.season === season) window.__chestene.nightMs = n.ms;
  return n;
};
function prune(key) {
  for (const map of [worlds, nights]) for (const k of map.keys()) if (k !== key && k !== season && k !== following(season)) map.delete(k);
}
const following = (key) => ORDER[(ORDER.indexOf(key) + 1) % 4];

startWorker();
const first = request(season, dark());
// the stage and the live scene, loaded while the worker paints
const parts = Promise.all([import("./stage.js"), import("./live/index.js"), import("./live/ui.js"), import("./dissolve.js")]);

async function begin() {
  const [{ world, paintMs, worker: inWorker }, [{ Stage }, { Live }, { makeUI }, dis]] = await Promise.all([first, parts]);
  const night = dark() ? await requestNight(season) : null;
  dissolve = dis.dissolve;
  settle = dis.settle;
  stage = new Stage(canvas);
  live = new Live(stage, { still: still || paused, onChange: changed });
  live.setWorld(world, askedWeather || "clear", dark() && night && night.season === season ? night : null);
  ui = makeUI({
    live,
    hero,
    canvas,
    view: () => view,
    weather: () => changeWeather(),
    season: () => turnSeason(),
  });
  ui.rebuild();
  const { Windows } = await import("./windows.js");
  windows = new Windows({ stage, still, dark, season: () => season, crops: cropsFor, marks: world.marks, onWant: () => updateStage(), live });
  Object.assign(window.__chestene, {
    paintMs,
    worker: inWorker,
    marks: world.marks,
    world: () => stage.whole().toDataURL("image/png"),
    stage,
    live,
    weather: (key) => changeWeather(key),
    nextSeason: () => turnSeason(),
    turn: (key) => turnSeason(key),
    act: (kind, arg) => ui.act(kind, arg, "tool"),
    cost: () => ({ ...stage.cost, mean: stage.cost.frames ? stage.cost.total / stage.cost.frames : 0 }),
    theme: (t) => setTheme(t || (dark() ? "light" : "dark")),
    night: () => live.night,
    moon: () => live.moon,
    windows,
  });
  frame();
  watch();
  // while the page is idle: the other theme of this season (the night, if it is day), then the next season
  const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 1200));
  setTimeout(
    () =>
      idle(async () => {
        if (!dark()) await requestNight(season);
        idle(async () => {
          await request(following(season), dark());
          // and then the still pieces of the other seasons for the year's windows, before anyone scrolls there
          idle(() => windows && windows.fetchPieces());
        });
      }),
    2500
  );
}
begin();

/** Light or dark: the page at once, the hero dissolving into its night or its day. `remember`: the visitor chose it. */
async function setTheme(next, remember = true) {
  if (next !== "light" && next !== "dark") return;
  theme = next;
  if (remember) {
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // not remembered, then
    }
  }
  showTheme();
  below(true);
  if (!live) {
    drawAlmanac();
    return; // begin() takes the theme as it finds it
  }
  // the night of the season shown; if the season turns while it is on its way, the night of the new one
  let night = null;
  for (;;) {
    const at = season;
    night = next === "dark" ? await requestNight(at) : null;
    if (theme !== next || !live) return; // the theme changed again meanwhile: that change shows
    if (season === at) break;
  }
  if (night ? live.night && live.night.season === night.season : !live.night) return; // already so
  const after = windows ? windows.dissolveAll() : () => {};
  const show = () => {
    live.setNight(night);
    placeMoon();
    drawAlmanac();
    stage.draw(stage.now());
    after();
    if (ui) ui.rebuild();
  };
  if (view && dissolve) dissolve(canvas, view.scale, show, still || !onScreen);
  else show();
  if (ui) {
    ui.clear();
    ui.say(
      night
        ? L(`Night falls over Kestenholz: ${whenNow()}. The lights come on in the village, the church is floodlit, and the training goes on under the floodlights.`, `Es wird Nacht über Kestenholz: ${whenNow()}. Im Dorf gehen die Lichter an, die Kirche wird angestrahlt, und das Training geht unter dem Flutlicht weiter.`)
        : L(`Day again: ${whenNow()}.`, `Wieder Tag: ${whenNow()}.`),
    );
  }
}
for (const t of toggles) t.addEventListener("click", () => setTheme(dark() ? "light" : "dark"));
pauser?.addEventListener("click", () => {
  paused = !paused;
  try {
    localStorage.setItem(PAUSE_KEY, paused ? "1" : "0");
  } catch {
    // not remembered, then
  }
  showPause();
  if (live) live.still = still || paused; // what the visitor sets going jumps to its end while it is paused
  if (above) above.setPaused(paused);
  updateStage();
  if (ui) ui.say(paused ? L("The picture holds still.", "Das Bild steht still.") : L("The picture moves again.", "Das Bild bewegt sich wieder."));
});
// the system's choice, followed until the visitor makes their own; and another tab's, or the page brought back
systemDark.addEventListener?.("change", () => {
  if (!askedTheme && !stored()) setTheme(systemDark.matches ? "dark" : "light", false);
});
window.addEventListener("storage", (e) => {
  if (e.key === THEME_KEY && !askedTheme) setTheme(themeNow(), false);
});
window.addEventListener("pageshow", (e) => {
  if (e.persisted && themeNow() !== theme) setTheme(themeNow(), false);
});

/** The almanac's hour: the season's afternoon, or its night. */
const almanacOf = (key) => (DE ? SEASONS[key].almanac.de : SEASONS[key].almanac);
const whenNow = () => almanacOf(season)[dark() ? "night" : "when"];

/** What the live scene reports: the almanac's weather line, the chestnuts collected, the storm passing over. */
function changed(e) {
  const almanac = document.querySelector("[data-almanac]");
  if (e.type === "line") {
    const w = almanac && almanac.querySelector("[data-weather-line]");
    if (w) {
      w.textContent = e.line;
      w.setAttribute("aria-label", spoken(L(`Weather: ${e.line}. Change the weather`, `Wetter: ${e.line}. Wetter wechseln`)));
    }
    describe();
  } else if (e.type === "weather") {
    html.dataset.weather = e.key;
    if (ui) ui.relabel();
  } else if (e.type === "collected") {
    const n = almanac && almanac.querySelector("[data-count]");
    if (n) {
      n.hidden = false;
      n.textContent = L(`${e.n} collected`, `${e.n} gesammelt`);
    }
    document.querySelector(".brand")?.classList.toggle("is-shiny", e.n >= 5);
  } else if (e.type === "auto") {
    changeWeather(e.key, true);
  }
}

/** The next weather (or `key`), dissolved in. */
function changeWeather(key, quiet = false) {
  if (!live) return;
  const next = key || live.nextWeather();
  const after = windows ? windows.dissolveAll() : () => {};
  const show = () => {
    live.setWeather(next);
    stage.draw(stage.now());
    after();
  };
  if (view && dissolve) dissolve(canvas, view.scale, show, still);
  else show();
  if (ui) {
    ui.clear();
    if (!quiet || next === "after") ui.say(`${L("The weather turns", "Das Wetter wechselt")}: ${weatherName(next)}. ${document.querySelector("[data-weather-line]")?.textContent || ""}`);
  }
}
const weatherName = (key) => (live ? live.names[key] || key : key);

/** The next season (or `key`): painted already, most often; dissolved in. */
let turning = null;
let queued = null; // a season asked for while another was on its way: turned to once that one shows
async function turnSeason(key) {
  if (!live) return;
  const next = key || following(season);
  if (next === season && !key) return;
  if (turning) {
    if (key) queued = key;
    return turning;
  }
  turning = (async () => {
    const [got, early] = await Promise.all([request(next, dark()), dark() ? requestNight(next) : null]);
    // the theme may have turned dark while the day was on its way: then its night too
    const night = dark() ? early || (await requestNight(next)) : null;
    const after = windows ? windows.dissolveAll() : () => {};
    const show = () => {
      season = next;
      html.dataset.season = season;
      // the night only if it is still dark (and if it turned dark this very moment, the night follows below)
      live.setWorld(got.world, live.key, dark() && night && night.season === next ? night : null);
      if (dark() && !live.night) {
        requestNight(next).then((n) => {
          if (!n || !dark() || season !== next || live.night) return;
          live.setNight(n);
          placeMoon();
          drawAlmanac();
          stage.draw(stage.now());
          if (ui) ui.rebuild();
        });
      }
      drawAlmanac();
      ui.rebuild();
      frame();
      markSeason(); // before the windows are laid out: the gold frame of the season now is thicker
      if (windows) {
        windows.setMarks(got.world.marks);
        windows.seasonTurned();
      }
      after();
      below(false);
    };
    if (view && dissolve) dissolve(canvas, view.scale, show, still);
    else show();
    ui.say(`${L("The season turns", "Die Jahreszeit wechselt")}: ${whenNow()}. ${document.querySelector("[data-weather-line]")?.textContent || ""}`);
    const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 1200));
    idle(() => request(following(season), dark()));
  })();
  try {
    await turning;
  } finally {
    turning = null;
  }
  if (queued) {
    const k = queued;
    queued = null;
    if (k !== season) await turnSeason(k);
  }
}

/** Run the stage while the hero is on screen, the tab is shown and motion is welcome. */
let onScreen = true;
/** The stage runs for the hero, or for a window into it, whichever is on screen (and only while motion is welcome). */
function updateStage() {
  if (!stage) return;
  stage.showHero = onScreen || still;
  stage.setActive((onScreen || (windows && windows.wanted())) && document.visibilityState === "visible" && !still && !paused);
}
function watch() {
  if ("IntersectionObserver" in window) {
    new IntersectionObserver((entries) => {
      onScreen = entries[entries.length - 1].isIntersecting;
      updateStage();
    }).observe(hero);
  }
  document.addEventListener("visibilitychange", updateStage);
  window.addEventListener("pageshow", updateStage);
  reduced.addEventListener?.("change", () => window.location.reload());
  updateStage();
}

const FOCUS = SPOT.pitch.x; // the pitch's axis, with the church straight behind it
const PITCH_FOOT = SPOT.clubhouse.y + 8; // the pitch's near end with its goal, the clubhouse and the car park
const PITCH_FOOT_MIN = SPOT.pitch.near.y + 6; // or, where the words need the room, the near goal and the clubhouse's roof
const TREE_FOOT = SPOT.chestnut.y + 3; // the chestnut's trunk, where it stands
// what a frame shows whole or not at all: the chestnut's crown and the chapel (their columns, and the row their foot
// needs above the frame's bottom)
const WHOLE = [
  { x0: SPOT.chestnut.x - 54, x1: SPOT.chestnut.x + 54, foot: TREE_FOOT },
  { x0: SPOT.chapel.x - 30, x1: SPOT.chapel.x + 34, foot: SPOT.chapel.y + 6 },
];
const ANCHOR = { x: SPOT.chestnut.x - 214, y: SPOT.chestnut.y - 16 }; // the almanac's corner: the field left of the chestnut
// The sky over the Alps and the crest: always at least this many rows and clear of the bar; and, where a smaller
// magnification can give it, this share of the screen too
const MIN_SKY = 26;
const SKY_SHARE = 0.12;
const SKY_ABOVE = 180; // on a tall screen, at most this many rows of sky above the world's top (more of its sky)

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ── The skyline (the Alps, the hills, the crest of the Rain with the barn on it) and the village's front row, column
// by column: the sky rule keeps a band of sky over the first, the words stand below the second. Loaded after the
// worker has started.
let T = null;
const tables = Promise.all([import("./scene/alps.js"), import("./scene/ground.js"), import("./scene/village.js")]).then(([{ farTop }, { crestRow }, { frontRows }]) => {
  const step = 8;
  const pts = [];
  for (let x = 0; x <= W; x += step) pts.push(Math.min(farTop(x), crestRow(x), x >= SPOT.barn.x - 24 && x <= SPOT.barn.x + 24 ? SPOT.barn.y - 18 : H));
  T = { SKYLINE: (x) => pts[clamp(Math.round(x / step), 0, pts.length - 1)], FRONT: frontRows(W), BUSY: null };
  frame();
});
const highest = (table, x0, x1) => {
  let m = H;
  for (let x = Math.max(0, Math.floor(x0)); x < Math.min(W, Math.ceil(x1)); x += 2) m = Math.min(m, table(x));
  return m;
};
const lowest = (x0, x1) => {
  let m = 0;
  for (let x = Math.max(0, Math.floor(x0)); x < Math.min(W, Math.ceil(x1)); x++) m = Math.max(m, T.FRONT[x] + 4);
  return m;
};

const rel = (el) => {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return null; // not shown (or only to screen readers)
  const h = hero.getBoundingClientRect();
  return { left: r.left - h.left, right: r.right - h.left, top: r.top - h.top, bottom: r.bottom - h.top, width: r.width, height: r.height };
};
const $ = (q) => document.querySelector(q);
/** Whether an element's words show (a lede hidden for the eye, but kept for screen readers, is 1 px). */
const showing = (el) => !!el && !!el.offsetParent && el.getBoundingClientRect().width >= 2;
/** The boxes the words take: each line of the headline and of the lede, each button (hero-relative CSS pixels). */
function wordBoxes() {
  const h = hero.getBoundingClientRect();
  const boxes = [];
  for (const el of [$(".hero__title"), $(".hero__lede")]) {
    if (!showing(el)) continue;
    const range = document.createRange();
    range.selectNodeContents(el);
    for (const r of range.getClientRects()) if (r.width > 2) boxes.push({ left: r.left - h.left, right: r.right - h.left, top: r.top - h.top });
  }
  for (const el of document.querySelectorAll(".hero__actions > *")) {
    const r = rel(el);
    if (r) boxes.push(r);
  }
  return boxes;
}
const barBottom = () => Math.max(0, ...[".brand", ".bar__tag", ".nav", ".lang", ".mode"].map((q) => rel($(q))).filter(Boolean).map((b) => b.bottom));

/** The right edge of an element's words, not of its box (a headline's block is wider or narrower than its lines). */
const inkRight = (el) => {
  if (!showing(el)) return 0;
  const range = document.createRange();
  range.selectNodeContents(el);
  return range.getBoundingClientRect().right - hero.getBoundingClientRect().left;
};

// ── Where the almanac must not stand, on a coarse map of the world (one cell per 2 × 2 pixels) with running sums, so
// testing a box is four lookups. Hard: the pitch, the church, the top of the hill and the Alps, the chestnut's crown
// and trunk, the field road and its hedge, the chapel. Village: the houses above the front row (a little of them is
// allowed, never much). Soft (better avoided): the hedge's surroundings, the foot of the trunk, the chestnut's shadow.
// Core (worst of all, when nothing else is left): the trunk, the near goal, the clubhouse. The St. Peterstrasse along
// the pitch counts as hard. Made when first needed.
const CELL = 2;
const GW = W / CELL;
const GH = H / CELL;
function busyMaps() {
  const tree = SPOT.chestnut;
  const crown = { x: tree.x, y: tree.y - 58, rx: 51, ry: 39 };
  // the field road to the chapel, laid into the grid once: near (the road and its hedge) and around it
  const road = ROADS.find((r) => r.id === "chapelroad");
  const near = new Uint8Array(GW * GH);
  for (let d = 0, n = polyLength(road.pts); d <= n; d += 3) {
    const p = along(road.pts, d);
    const q = at(p.u, p.v);
    for (const [k, mark] of [[11, 1], [5, 2]]) {
      for (let gy = Math.floor((q.y - k * 0.7) / CELL); gy <= (q.y + k * 0.7) / CELL; gy++) {
        for (let gx = Math.floor((q.x - k) / CELL); gx <= (q.x + k) / CELL; gx++) if (gx >= 0 && gy >= 0 && gx < GW && gy < GH) near[gy * GW + gx] = Math.max(near[gy * GW + gx], mark);
      }
    }
  }
  // the St. Peterstrasse along the pitch's near end and its side: the road itself, hard
  const street = ROADS.find((r) => r.id === "peterstrasse");
  for (let d = 0, n = polyLength(street.pts); d <= n; d += 2) {
    const p = along(street.pts, d);
    if (p.v < 360 || p.v > 520) continue;
    const q = at(p.u, p.v);
    for (let gy = Math.floor((q.y - 3) / CELL); gy <= (q.y + 3) / CELL; gy++) {
      for (let gx = Math.floor((q.x - 4) / CELL); gx <= (q.x + 4) / CELL; gx++) if (gx >= 0 && gy >= 0 && gx < GW && gy < GH) near[gy * GW + gx] = 2;
    }
  }
  const chapel = SPOT.chapel;
  const goal = SPOT.pitch.near;
  const core = (x, y) =>
    (x > tree.x - 8 && x < tree.x + 8 && y > crown.y + crown.ry * 0.5 && y < tree.y + 2) ||
    (Math.abs(x - goal.x) < 16 && y > goal.y - 10 && y < goal.y + 4) ||
    (Math.abs(x - SPOT.clubhouse.x) < 24 && y > SPOT.clubhouse.y - 16 && y < SPOT.clubhouse.y + 4);
  // the pitch and its near end, as a quadrilateral a little larger than the lines, and on up to the church's foot:
  // the pitch and the church are one picture, nothing stands between them
  const [c0, c1, c2, c3] = SPOT.pitch.corners;
  const church = SPOT.church.box;
  const pitch = [[c0[0] - 14, c0[1] + 16], [c1[0] + 14, c1[1] + 16], [c2[0] + 14, church[3]], [c3[0] - 30, church[3]]];
  const hard = (x, y, gx, gy) => {
    if (y < SPOT.church.box[1]) return true; // the hill of houses' upper half, the crest, the Alps
    if (inPoly(x, y, pitch)) return true;
    if (x > church[0] - 4 && x < church[2] + 4 && y > church[1] - 4 && y < church[3] + 4) return true;
    const ex = (x - crown.x) / (crown.rx + 3);
    const ey = (y - crown.y) / (crown.ry + 3);
    if (ex * ex + ey * ey < 1) return true;
    if (x > tree.x - 8 && x < tree.x + 8 && y < tree.y + 3) return true; // the trunk
    if (Math.abs(x - chapel.x) < 26 && y > chapel.y - 52 && y < chapel.y + 6) return true;
    return near[gy * GW + gx] === 2;
  };
  const village = (x, y) => y < T.FRONT[Math.min(W - 1, x)] + 6;
  const soft = (x, y, gx, gy) => (x > tree.x - 14 && x < tree.x + 14 && y < tree.y + 6) || near[gy * GW + gx] === 1 || (x < tree.x && x > tree.x - 190 && Math.abs(y - tree.y) < 12);
  const sums = (test) => {
    const s = new Int32Array((GW + 1) * (GH + 1));
    for (let gy = 0; gy < GH; gy++) {
      let row = 0;
      for (let gx = 0; gx < GW; gx++) {
        row += test(gx * CELL + 1, gy * CELL + 1, gx, gy) ? 1 : 0;
        s[(gy + 1) * (GW + 1) + gx + 1] = s[gy * (GW + 1) + gx + 1] + row;
      }
    }
    return s;
  };
  return { core: sums(core), hard: sums(hard), village: sums(village), soft: sums(soft) };
}

/** How many busy cells a box of the world covers: [x0, y0, x1, y1] in world pixels. */
function busyIn(s, x0, y0, x1, y1) {
  const a = clamp(Math.floor(x0 / CELL), 0, GW);
  const b = clamp(Math.floor(y0 / CELL), 0, GH);
  const c = clamp(Math.ceil(x1 / CELL), 0, GW);
  const d = clamp(Math.ceil(y1 / CELL), 0, GH);
  if (c <= a || d <= b) return 0;
  const R = GW + 1;
  return s[d * R + c] - s[b * R + c] - s[d * R + a] + s[b * R + a];
}

function frame() {
  const almanac = $("[data-almanac]");
  if (almanac) {
    almanac.removeAttribute("style");
    almanac.hidden = false;
    almanac.classList.remove("is-short", "is-bar");
  }
  if (!T) return; // the words as the stylesheet sets them, until the tables are there
  const dpr = window.devicePixelRatio || 1;
  const box = canvas.parentElement.getBoundingClientRect();
  const dw = Math.round(box.width * dpr);
  const dh = Math.round(box.height * dpr);
  const portrait = matchMedia("(max-aspect-ratio: 10/11)").matches; // the stylesheet's own test
  // never so few device pixels per picture pixel that the world runs out (a 32:9 screen; a tall one may look into
  // the sky above the world's top)
  const least = Math.max(1, Math.ceil(dw / W), Math.ceil(dh / (portrait ? H + SKY_ABOVE : H)));

  view = portrait ? framePortrait(dw, dh, dpr, least) : frameLandscape(dw, dh, dpr, least, box);
  canvas.dataset.view = `${view.x},${view.y},${view.cols},${view.rows},${view.scale}`;
  hero.dataset.fit = view.fit;
  setPixel(view.px, dpr);
  if (portrait) placeAlmanacTall(almanac);
  else placeAlmanacWide(almanac);

  if (!stage) return;
  settle(); // a dissolve still running would lie askew over the new framing
  placeMoon();
  stage.layout(view, dpr);
  if (ui) ui.fit();
  if (!html.classList.contains("is-drawn")) {
    html.classList.add("is-drawn");
    window.__chestene.readyMs = Math.round(performance.now());
  }
}

/**
 * The moon, at night: in a clear patch of the sky the frame shows, clear of the bar and of every word, above the
 * skyline (or, where the sky is too narrow for that, just rising over the Alps), right of the middle as a waxing moon
 * stands in the south-west a few hours after sunset, and high enough to read as sky. The live scene draws it there.
 */
const MOON_R = 5;
function placeMoon() {
  if (!live) return;
  if (!dark() || !view || !T) {
    live.moon = null;
    return;
  }
  const { x: vx, y: vy, cols, rows, px } = view;
  const margin = MOON_R + Math.max(3, Math.ceil(16 / px)); // and some 16 CSS pixels of sky between it and any word
  // the words, the almanac and the bar, as boxes of the world
  const boxes = [];
  const addRect = (r) => r && r.width > 0 && boxes.push([vx + r.left / px - margin, vy + r.top / px - margin, vx + r.right / px + margin, vy + r.bottom / px + margin]);
  const h = hero.getBoundingClientRect();
  for (const el of [$(".hero__title"), $(".hero__lede")]) {
    if (!showing(el)) continue;
    const range = document.createRange();
    range.selectNodeContents(el);
    for (const r of range.getClientRects()) addRect({ left: r.left - h.left, right: r.right - h.left, top: r.top - h.top, bottom: r.bottom - h.top, width: r.width });
  }
  for (const q of [".hero__actions", "[data-almanac]:not([hidden])", ".brand", ".bar__tag", ".nav", ".lang", "[data-theme-toggle]", "[data-pause]:not([hidden])", "[data-sound]:not([hidden])"]) addRect(rel($(q)));
  // and the bar's whole row: the moon stands in the sky below it, never beside the links like a stray bullet
  const bar = barBottom();
  if (bar > 0) boxes.push([-Infinity, -Infinity, Infinity, vy + bar / px + margin]);
  const top = Math.max(vy, -180) + MOON_R + 2;
  const sky = (x) => highest(T.SKYLINE, x - MOON_R - 1, x + MOON_R + 2);
  let best = null;
  for (const rising of [false, true]) {
    for (let x = vx + 12; x <= vx + cols - 12; x += 3) {
      const line = sky(x);
      const low = rising ? line + 1 : line - MOON_R - 3; // rising: its lower half behind the Alps
      for (let y = top; y <= Math.min(low, vy + rows - MOON_R - 2); y += 2) {
        if (boxes.some(([a, b, c, d]) => x > a && x < c && y > b && y < d)) continue;
        const band = Math.max(1, line - top);
        const score = Math.abs((x - vx) / cols - 0.74) * 100 + Math.abs((line - y) / band - 0.55) * 40;
        if (!best || score < best.score) best = { x, y, score };
      }
    }
    if (best) break;
  }
  live.moon = best ? { x: best.x, y: best.y } : null;
}

/** The size of a picture pixel, and of the almanac's glyph pixels (about 2.5 to 4 CSS pixels, whole device pixels). */
function setPixel(px, dpr) {
  document.documentElement.style.setProperty("--px", `${px}px`);
  document.documentElement.style.setProperty("--npx", `${Math.round(clamp(px, 2.5, 4) * dpr) / dpr}px`);
}

/**
 * Tall screens: about 240 columns or 480 rows, the church and the pitch in the middle. The headline stands in the sky,
 * so the skyline must stay below the lede (and the almanac's line under it); the buttons stand at the bottom, so the
 * pitch's near end must stay above them. The window may look a little above the world's top, into more of the same
 * sky. Where both rules can't hold, the magnification steps down; where it can't, the words do (data-fit: no lede,
 * then only the first button); and where nothing holds, the pitch wins.
 */
function framePortrait(dw, dh, dpr, least) {
  const first = Math.max(least, Math.round(Math.min(dw / 240, dh / 480)));
  let last = null;
  for (let fit = 0; fit <= 2; fit++) {
    hero.dataset.fit = fit;
    const lede = rel($(".hero__lede")) || rel($(".hero__title"));
    const actions = rel($(".hero__actions"));
    const almanac = rel($("[data-almanac]"));
    const words = lede ? lede.bottom + 14 + (almanac ? almanac.height + 8 : 0) : 0; // the headline, the lede and the almanac's line
    for (let scale = first; scale >= least; scale--) {
      const px = scale / dpr;
      const cols = Math.min(W, Math.ceil(dw / scale));
      const rows = Math.min(H + SKY_ABOVE, Math.ceil(dh / scale));
      const x = keepWhole(clamp(Math.round(FOCUS - cols * 0.5), 0, W - cols), cols, cols * 0.12);
      const summit = highest(T.SKYLINE, x, x + cols);
      const upper = summit - (words || rows * 0.3 * px) / px; // the highest top that keeps the skyline under the words
      const lower = PITCH_FOOT - (actions ? actions.top - 8 : rows * 0.85 * px) / px; // the lowest that keeps the pitch over the buttons
      const y = Math.round(clamp(Math.min(upper, Math.max(lower, upper - rows * 0.04)), -SKY_ABOVE, H - rows));
      last = { x, y: Math.round(clamp(lower, -SKY_ABOVE, H - rows)), cols, rows, scale, px, fit };
      if (lower <= upper && y >= -SKY_ABOVE) return { ...last, y };
    }
  }
  return last;
}

/**
 * Landscape screens: about 380 rows or 600 columns, the pitch a little right of the middle. Three rules must hold: the
 * words stand on the fields below the village's front row; the pitch's near end, with its goal and the clubhouse,
 * stays in the frame; and the skyline (the Alps and the crest of the Rain) keeps a band of sky above it, clear of the
 * bar. Then, as far as they go: the chestnut's trunk in the frame, and a good share of sky. The chestnut and the chapel
 * are shown whole or not at all, never without their foot. Where the rules can't all hold, the pitch moves a little
 * further right, then the words step down (the short lede and a smaller headline, with the pitch's near end allowed to
 * the clubhouse's roof, then no lede, then the headline on one line, and only then may the pitch move further right
 * still), then the magnification (more of the world shows). Where nothing holds, the skyline and the pitch keep their
 * places and the words stand where they must.
 */
function frameLandscape(dw, dh, dpr, least, box) {
  const first = Math.max(least, Math.round(Math.min(dh / 380, dw / 600)));
  let fallback = null;
  for (let scale = first; scale >= least; scale--) {
    const px = scale / dpr;
    const cols = Math.min(W, Math.ceil(dw / scale));
    const rows = Math.min(H, Math.ceil(dh / scale));
    for (let fit = 0; fit <= 3; fit++) {
      hero.dataset.fit = fit;
      const boxes = wordBoxes();
      const bar = barBottom();
      /** The frame's top for a left edge: the words on the fields, the pitch's near end in, the skyline's sky clear. */
      const place = (x, foot) => {
        const summit = highest(T.SKYLINE, x, x + cols);
        // the frame's top that puts every line of the words on the fields, below the village's front row
        let low = 0;
        for (const b of boxes) low = Math.max(low, lowest(x + b.left / px, x + b.right / px) - (b.top - 8) / px);
        const firm = summit - Math.max(MIN_SKY, (bar + 10) / px); // the highest top that keeps the skyline off the bar
        const clear = Math.min(firm, summit - (bar + 24) / px); // and a little way below it
        const roomy = Math.min(clear, summit - (box.height * SKY_SHARE) / px); // and that gives it its share of sky
        const lo = Math.max(low, foot - rows); // the words on the fields, the pitch's near end in the frame
        let top = Math.max(lo, Math.min(roomy, firm));
        top = Math.max(top, Math.min(clear, TREE_FOOT - rows)); // the chestnut's trunk, where the sky can spare it
        return { x, y: clamp(Math.round(Math.min(top, firm)), 0, H - rows), lo, low, firm, roomy };
      };
      // the pitch a little right of the middle, the chestnut in the frame; only with the fewest words further right
      const shares = fit < 3 ? [0.6, 0.64] : box.height <= 500 ? [0.6, 0.64, 0.68, 0.72] : [0.6, 0.64, 0.68];
      for (const foot of fit === 1 ? [PITCH_FOOT, PITCH_FOOT_MIN] : [PITCH_FOOT]) {
        for (const share of shares) {
          let p = place(keepWhole(clamp(Math.round(FOCUS - cols * share), 0, W - cols), cols, cols * 0.07), foot);
          // a crown or a chapel in the frame whose foot the frame's bottom cuts off: leave it out instead (the pitch
          // may then stand further right, and further still where no smaller magnification could show the tree whole)
          const cut = WHOLE.find((o) => p.x < o.x1 && p.x + cols > o.x0 && o.foot > p.y + rows);
          if (cut) {
            const x2 = clamp(cut.x0 - cols, 0, W - cols);
            if ((FOCUS - x2) / cols <= (scale === least ? 0.8 : 0.72)) p = place(x2, foot);
          }
          const v = { x: p.x, y: p.y, cols, rows, scale, px, fit };
          if (fit === 3 && scale === first && share === shares[shares.length - 1]) {
            // if nothing fits: the fewest words, the usual magnification, the skyline clear and the pitch in the frame
            // (the sky clear of the bar before the clubhouse: the near goal's line is enough at the frame's foot)
            fallback = { ...v, y: clamp(Math.round(Math.max(SPOT.pitch.near.y + 2 - rows, Math.min(p.firm, p.low))), 0, H - rows) };
          }
          if (p.lo > p.firm + 1 || p.low > H - rows) continue;
          if (p.lo <= p.roomy + 1 || scale === least) return v;
        }
      }
    }
  }
  return fallback;
}

/**
 * A frame's left edge, moved where its right edge would cut the chestnut's crown or the chapel in two: to the right,
 * showing it whole, where that is the shorter move or no more than `reach` columns; else to the left, leaving it out.
 */
function keepWhole(x, cols, reach) {
  const right = x + cols;
  const o = WHOLE.find((k) => right > k.x0 && right < k.x1);
  if (!o) return x;
  const grow = o.x1 - right;
  const drop = right - o.x0;
  if ((grow <= reach || grow <= drop) && x + grow <= W - cols) return x + grow;
  return Math.max(0, x - drop);
}

/**
 * Wide screens: the almanac on its spot on the field beside the chestnut if it is clear there; else, four lines or
 * two, the nearest patch of the fields that is clear of the tree, the field road and its hedge, the chapel, the pitch,
 * the church and the hill, and covers next to none of the village, right of the words; else the dial and the
 * chestnuts up in the bar, between the tagline and the links; else the two lines where they cover the least.
 */
function placeAlmanacWide(almanac) {
  if (!almanac || !view) return;
  const { px } = view;
  if (!T.BUSY) T.BUSY = busyMaps();
  const { BUSY } = T;
  const buttons = [...document.querySelectorAll(".hero__actions > *")].map((b) => rel(b)?.right || 0);
  const words = Math.max(inkRight($(".hero__title")), inkRight($(".hero__lede")), ...buttons);
  let best = null;
  let least = null; // if nowhere is clear: the two lines where they cover the least, the trunk and the goal above all
  for (const short of [false, true]) {
    almanac.classList.toggle("is-short", short);
    const a = rel(almanac);
    if (!a) return;
    const maxLeft = a.left; // the stylesheet's place: as far right and as low as it may go
    const maxTop = a.top;
    const minLeft = words + 40;
    const minTop = Math.max(0, (SPOT.church.box[1] - view.y) * px);
    const want = { left: clamp((ANCHOR.x - view.x) * px, minLeft, maxLeft), top: clamp((ANCHOR.y - view.y) * px, minTop, maxTop) };
    for (let top = maxTop; top >= minTop; top -= 4) {
      for (let left = maxLeft; left >= minLeft; left -= 4) {
        const wx0 = view.x + left / px;
        const wy0 = view.y + top / px;
        const wx1 = wx0 + a.width / px;
        const wy1 = wy0 + a.height / px;
        const hard = busyIn(BUSY.hard, wx0, wy0, wx1, wy1);
        const cells = ((wx1 - wx0) * (wy1 - wy0)) / (CELL * CELL);
        const village = busyIn(BUSY.village, wx0, wy0, wx1, wy1);
        if (hard > 0 || village > cells * 0.1) {
          if (short) {
            const cost = busyIn(BUSY.core, wx0, wy0, wx1, wy1) * 12 + hard + village + Math.abs(left - want.left) / (8 * px);
            if (!least || cost < least.score) least = { left, top, score: cost, short };
          }
          continue;
        }
        // four lines are better than two; near the spot better than far; the fields better than the village
        const score = Math.abs(left - want.left) + Math.abs(top - want.top) * 1.5 + (busyIn(BUSY.soft, wx0, wy0, wx1, wy1) + village * 3) * 6 * px + (short ? 160 : 0);
        if (!best || score < best.score) best = { left, top, score, short };
      }
    }
  }
  almanac.classList.remove("is-short");
  if (!best && inBar(almanac)) return;
  best = best || least;
  if (!best) return;
  almanac.classList.toggle("is-short", best.short);
  almanac.style.cssText = `left: ${Math.round(best.left)}px; top: ${Math.round(best.top)}px; right: auto; bottom: auto;`;
}

/** The dial and the chestnuts up in the bar, if there is room for them beside the name (and the tagline) and the links. */
function inBar(almanac) {
  almanac.classList.add("is-bar");
  const b = rel(almanac);
  const brand = rel($(".brand"));
  const tag = rel($(".bar__tag"));
  const nav = rel($(".nav"));
  if (!b || !brand) {
    almanac.classList.remove("is-bar");
    return false;
  }
  const from = Math.max(brand.right, tag ? tag.right : 0) + 20;
  const to = (nav ? nav.left : innerWidth) - 20;
  if (to - from < b.width) {
    almanac.classList.remove("is-bar");
    return false;
  }
  almanac.style.cssText = `left: ${Math.round(Math.max(from, (from + to - b.width) / 2))}px; right: auto; top: ${Math.round((brand.top + brand.bottom - b.height) / 2)}px; bottom: auto;`;
  return true;
}

/**
 * Tall screens: the one-line almanac in the sky under the lede, right or left, wherever it stays clear of the skyline;
 * else the dial and the chestnuts alone, up in the bar, if it has room beside the name; else on the fields just above
 * the buttons, on whichever side is clear of the pitch and the clubhouse; and if neither is, not at all.
 */
function placeAlmanacTall(almanac) {
  if (!almanac || !view) return;
  if (!T.BUSY) T.BUSY = busyMaps();
  const { px } = view;
  const lede = rel($(".hero__lede")) || rel($(".hero__title"));
  const a = rel(almanac);
  if (!lede || !a) return;
  const top = Math.round(lede.bottom + 14);
  const pad = parseFloat(getComputedStyle(hero.querySelector(".hero__copy")).paddingLeft) || 18;
  const clearOf = (left) => {
    const x0 = view.x + left / px;
    const summit = (highest(T.SKYLINE, x0, x0 + a.width / px) - view.y) * px;
    return top + a.height < summit - 8;
  };
  if (clearOf(a.left)) {
    almanac.style.cssText = `top: ${top}px; bottom: auto;`;
    return;
  }
  if (clearOf(pad)) {
    almanac.style.cssText = `top: ${top}px; bottom: auto; left: ${Math.round(pad)}px; right: auto;`;
    return;
  }
  if (inBar(almanac)) return;
  // on the fields above the buttons: the stylesheet's place on the right, or the same on the left
  for (const left of [a.left, pad]) {
    const x0 = view.x + left / px;
    const y0 = view.y + a.top / px;
    const x1 = x0 + a.width / px;
    const y1 = y0 + a.height / px;
    if (!busyIn(T.BUSY.hard, x0, y0, x1, y1) && !busyIn(T.BUSY.core, x0, y0, x1, y1)) {
      if (left !== a.left) almanac.style.cssText = `left: ${Math.round(left)}px; right: auto;`;
      return;
    }
  }
  almanac.hidden = true;
}

// ── the almanac: the season's lines, the dial and the five nuts, drawn as pixel glyphs
const INK = "#2e1e16";
const QUARTERS = [
  // from the day each season begins, its colour on the dial
  { from: 79, key: "spring", color: "#9ccb4a" },
  { from: 172, key: "summer", color: "#e1b84a" },
  { from: 265, key: "autumn", color: "#b85a2a" },
  { from: 355, key: "winter", color: "#c9d3da" },
];
const quarterOf = (day) => {
  let q = QUARTERS[3];
  for (const k of QUARTERS) if (day >= k.from) q = k;
  return q;
};

/** Ring every glyph pixel with ink on its four sides, so the glyphs read on snow as on grass. */
function outlined(cells) {
  const lit = new Set(cells.map(([x, y]) => `${x},${y}`));
  const ring = new Map();
  for (const [x, y] of cells) {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const k = `${x + dx},${y + dy}`;
      if (!lit.has(k)) ring.set(k, [x + dx, y + dy, INK]);
    }
  }
  return [...ring.values(), ...cells];
}

function rects(cells) {
  // cells: [x, y, colour]; one path per colour
  const by = new Map();
  for (const [x, y, c] of cells) by.set(c, (by.get(c) || "") + `M${x} ${y}h1v1h-1z`);
  return [...by].map(([c, d]) => `<path fill="${c}" d="${d}"/>`).join("");
}

function drawDial(svg, S) {
  const cells = [];
  const now = quarterOf(S.day);
  for (let y = 0; y < 15; y++) {
    for (let x = 0; x < 15; x++) {
      const dx = x - 7;
      const dy = y - 7;
      const r = Math.hypot(dx, dy);
      if (r > 7.4) continue;
      if (r > 6.5) {
        cells.push([x, y, INK]);
        continue;
      }
      // the year runs clockwise from the top: 1 January at twelve o'clock
      const angle = (Math.atan2(dx, -dy) + Math.PI * 2) % (Math.PI * 2);
      const q = quarterOf((angle / (Math.PI * 2)) * 365);
      cells.push([x, y, q === now ? q.color : mixHex(q.color, INK, 0.45)]);
    }
  }
  // the hand, to today
  const a = (S.day / 365) * Math.PI * 2;
  for (let i = 0; i <= 6; i++) cells.push([Math.round(7 + Math.sin(a) * i), Math.round(7 - Math.cos(a) * i), "#f6efdf"]);
  cells.push([7, 7, INK]);
  svg.innerHTML = rects(cells); // the dial has its own ring of ink
}

const NUT = {
  ripe: [".mhm.", "mhmmm", "mmmmd", "mmmmd", ".bbb."],
  burr: [".s.s.", "sGggs", ".ggg.", "sgggs", ".s.s."],
  bud: ["..g..", ".gGg.", ".gGg.", "..w..", "..w.."],
  empty: ["..c..", ".ccc.", "ccccc", "ccccc", ".ccc."], // the harvest is in: a pale nut, the shape of one gone
};
const NUT_COLOURS = { m: "#6b3418", h: "#a0582a", d: "#4a2410", b: "#e8d7b0", g: "#6e8f3a", s: "#9fbf5a", G: "#9ccb4a", w: "#7a5a3a", c: "#f6efdf" };
const NUTS = {
  ripe: { glyphs: ["ripe", "ripe", "ripe", "burr", "burr"], text: L("three ripe, two still green", "drei reif, zwei noch grün") },
  burr: { glyphs: ["burr", "burr", "burr", "burr", "burr"], text: L("five green burrs", "fünf grüne Igel") },
  bud: { glyphs: ["bud", "bud", "bud", "bud", "bud"], text: L("only buds yet", "erst Knospen") },
  empty: { glyphs: ["empty", "empty", "empty", "empty", "empty"], text: L("none, the harvest is in", "keine, die Ernte ist eingebracht") },
};
const SEASON_NAMES = { spring: L("spring", "Frühling"), summer: L("summer", "Sommer"), autumn: L("autumn", "Herbst"), winter: L("winter", "Winter") };

function drawNuts(svg, label, S) {
  const set = NUTS[S.almanac.nuts] || NUTS.ripe;
  const cells = [];
  set.glyphs.forEach((g, i) => {
    NUT[g].forEach((row, y) => {
      for (let x = 0; x < 5; x++) if (row[x] !== ".") cells.push([i * 6 + x, y, NUT_COLOURS[row[x]]]);
    });
  });
  svg.innerHTML = rects(outlined(cells));
  label.textContent = set.text;
}

function mixHex(a, b, t) {
  const p = (h, i) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  const c = [0, 1, 2].map((i) => Math.round(p(a, i) * (1 - t) + p(b, i) * t));
  return `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

/** The almanac for the season now: its day, the dial (a button: it turns the seasons), the chestnuts, the weather. */
function drawAlmanac() {
  const almanac = document.querySelector("[data-almanac]");
  if (!almanac) return;
  const S = SEASONS[season];
  dotted(almanac.querySelector("[data-when]"), whenNow());
  almanac.querySelector("[data-short]").textContent = almanacOf(season).short;
  const w = almanac.querySelector("[data-weather-line]");
  if (!live) w.textContent = almanacOf(season).weather;
  const dial = almanac.querySelector("[data-dial]");
  drawDial(dial.querySelector("svg") || dial, S);
  if (dial.tagName === "BUTTON") dial.setAttribute("aria-label", spoken(L(`Season: ${whenNow()}. Turn to ${SEASON_NAMES[following(season)]}`, `Jahreszeit: ${whenNow()}. Weiter zum ${SEASON_NAMES[following(season)]}`)));
  drawNuts(almanac.querySelector("[data-nuts]"), almanac.querySelector("[data-nuts-text]"), S);
  const count = almanac.querySelector("[data-count]");
  if (count) count.hidden = season !== "autumn" || !(live && live.collected);
  describe();
}
/** The picture in words, for those who cannot see it: the view, the day and the hour, the weather (under the headline). */
const viewDesc = document.querySelector("[data-view-desc]");
function describe() {
  if (!viewDesc) return;
  const line = document.querySelector("[data-weather-line]")?.textContent || "";
  const weather = live ? weatherName(live.key) : "";
  const now = `${whenNow()}${dark() ? L(", after dark", ", nach dem Eindunkeln") : ""}${weather ? `; ${weather}` : ""}${line ? `: ${line}` : ""}.`;
  viewDesc.textContent = spoken(
    L(
      `The picture: a drone's view in pixels over the Eigenmatten fields and down the football pitch to the church of St. Urs und Viktor and the village climbing the Rain, the slope above it, with the Chilchban wood on the left and the Bernese Alps on the horizon. ${now}`,
      `Das Bild: der Blick einer Drohne, in Pixeln, über die Felder der Eigenmatten und den Fussballplatz hinunter zur Kirche St. Urs und Viktor und zum Dorf, das den Rain hinaufsteigt, links der Wald des Chilchban, am Horizont die Berner Alpen. ${now}`,
    ),
  );
}

const almanacEl = document.querySelector("[data-almanac]");
if (almanacEl) {
  drawAlmanac();
  almanacEl.querySelector("button[data-dial]")?.addEventListener("click", () => turnSeason());
  almanacEl.querySelector("button[data-weather-line]")?.addEventListener("click", () => changeWeather());
}

frame();
let pending = 0;
const reframe = () => {
  cancelAnimationFrame(pending);
  pending = requestAnimationFrame(frame);
};
window.addEventListener("resize", reframe);
if (document.fonts) document.fonts.ready.then(() => tables.then(reframe));

// ── below the hero: the door and the orchard, the season cards, the five chestnuts, the footer, the form

const sprites = import("./sprites.js");
const doorCanvas = document.querySelector("[data-door]");
const orchardCanvas = document.querySelector("[data-orchard]");
const footer = document.querySelector(".foot");
const footCanvas = document.querySelector("[data-foot]");

/** The five of us and the six trees, for the theme and the season now; on wide screens each of us over our name. */
function drawBelow() {
  sprites.then(({ drawDoor, drawOrchard, PEOPLE }) => {
    const dpr = window.devicePixelRatio || 1;
    document.querySelectorAll("[data-person]").forEach((li, i) => PEOPLE[i] && li.style.setProperty("--chip-colour", PEOPLE[i].top));
    if (doorCanvas) {
      const view = doorCanvas.parentElement.getBoundingClientRect();
      const names = [...document.querySelectorAll("[data-person]")];
      const row = names.length === 5 && names.every((li) => Math.abs(li.getBoundingClientRect().top - names[0].getBoundingClientRect().top) < 2);
      const places = row ? names.map((li) => li.getBoundingClientRect().left + li.getBoundingClientRect().width / 2 - view.left) : null;
      drawDoor(doorCanvas, { dark: dark(), dpr, places, season });
    }
    if (orchardCanvas) drawOrchard(orchardCanvas, { season, dark: dark(), dpr });
  });
}

/**
 * The card of the season the hero shows: its window lives and its frame is gold, marked "In the picture"; the card of
 * the visitor's own season (by the date) is marked "Now".
 */
const today = bySeason();
function markSeason() {
  for (const card of document.querySelectorAll("[data-season-card]")) {
    const key = card.dataset.seasonCard;
    card.classList.toggle("is-now", key === season);
    card.classList.toggle("is-today", key === today);
    const label = card.querySelector(".season__now");
    if (label) label.textContent = key === today ? L("Now", "Jetzt") : L("In the picture", "Im Bild");
  }
}

/** The theme or the season has changed: everything below the hero follows (`themed`: the theme; the footer dissolves). */
function below(themed) {
  markSeason();
  drawBelow();
  if (!above) return;
  const change = () => above.set({ dark: dark(), season });
  if (themed && dissolve && above.visible) dissolve(footCanvas, above.scale, change, still);
  else change();
}

// the season cards: each window is a link to the hero in its season; here the hero turns to it where it is
for (const link of document.querySelectorAll("[data-window-season]")) {
  link.addEventListener("click", (e) => {
    const key = link.dataset.windowSeason;
    if (!ORDER.includes(key) || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    const url = new URL(window.location.href);
    url.searchParams.set("season", key);
    url.hash = "";
    history.replaceState(null, "", url);
    hero.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "start" });
    document.querySelector("[data-dial]")?.focus({ preventScroll: true });
    if (key !== season) turnSeason(key);
  });
}

// the five chestnuts beside the five of us: the almanac's ripe nut, five times
const fiveNuts = document.querySelector(".figures__nuts");
if (fiveNuts) {
  const cells = [];
  for (let i = 0; i < 5; i++) NUT.ripe.forEach((r, y) => [...r].forEach((ch, x) => ch !== "." && cells.push([i * 6 + x, y, NUT_COLOURS[ch]])));
  fiveNuts.innerHTML = `<svg viewBox="-1 -1 31 7" shape-rendering="crispEdges">${rects(outlined(cells))}</svg>`;
}

// the language: the other page at the same place on it
for (const a of document.querySelectorAll(".lang a[hreflang]")) {
  a.addEventListener("click", () => {
    if (window.location.hash && !a.hasAttribute("aria-current")) a.href = a.href.split("#")[0] + window.location.hash;
  });
}

// the footer's view above the fog: painted when the footer comes near, alive while it shows
if (footer && footCanvas) {
  let started = false;
  const start = () => {
    if (started) return;
    started = true;
    import("./above.js").then(({ Above }) => {
      above = new Above(footer, footCanvas, { still, dark: dark(), season });
      above.setPaused(paused);
      window.__chestene.above = above;
    });
  };
  if ("IntersectionObserver" in window) {
    const near = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        near.disconnect();
        start();
      },
      { rootMargin: "900px 0px" }
    );
    near.observe(footer);
  } else start();
}

import("./form.js").then(({ wireForm }) => wireForm());
markSeason();
drawBelow();
let belowPending = 0;
const relayoutBelow = () => {
  cancelAnimationFrame(belowPending);
  belowPending = requestAnimationFrame(() => {
    drawBelow();
    if (windows) windows.layout();
    if (above) above.layout();
  });
};
window.addEventListener("resize", relayoutBelow);
if (document.fonts) document.fonts.ready.then(relayoutBelow);
