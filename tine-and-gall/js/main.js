// Tine & Gall: boot. Detect what this browser can do, start the one clock and the page's modules, then bring in the
// bath. The engine is imported dynamically and every call to it goes through a safe wrapper: without WebGL2, with
// ?nogl, or if the engine fails to load or to start, the page runs on a null bath and the CSS fallback (html.no-gl).
import { gsap } from "gsap";
import { store } from "./core/store.js";
import { createScroll } from "./core/scroll.js";
import { safeBath, nullBath } from "./core/safebath.js";
import { createGesture } from "./core/gesture.js";
import { sheetReveal, rollLink } from "./core/motion.js";
import { env, qsa, raf2, wait } from "./core/util.js";
import { initFrame } from "./ui/frame.js";
import { initDryline } from "./ui/dryline.js";
import { initCursor } from "./ui/cursor.js";
import { initChrome } from "./ui/chrome.js";
import { runIntro } from "./ui/intro.js";
import { initCover } from "./ui/cover.js";
import { initBathI } from "./ui/bath-i.js";
import { initThrow } from "./ui/throw.js";
import { initComb } from "./ui/comb.js";
import { initHand } from "./ui/hand.js";
import { initPull } from "./ui/pull.js";
import { initEdge } from "./ui/edge.js";
import { initOrder } from "./ui/order.js";
import { initNight } from "./ui/night.js";

const html = document.documentElement;
html.classList.add("is-booted");
clearTimeout(window.__tgSafety);

const params = env.params;
const calm = env.calm;
const wantGL = !params.has("nogl") && !html.classList.contains("no-gl");

// WebGL2, checked once on a scratch canvas (released at once), so the engine owns the only live context
function hasWebGL2() {
  try {
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl2");
    if (!gl) return false;
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}
function pickTier() {
  const q = params.get("q");
  if (q === "high" || q === "medium" || q === "low") return q;
  if (env.coarse || Math.min(innerWidth, innerHeight) < 600) return "low";
  return (navigator.hardwareConcurrency || 8) <= 4 ? "medium" : "high";
}
const tier = pickTier();
const glOK = wantGL && hasWebGL2();
if (!glOK) html.classList.add("no-gl");

// 1 · the bath wrapper exists from the start (a null bath until the engine arrives)
const bath = safeBath();
const canvas = document.getElementById("bath");

// 2 · the one clock, scroll and the page's modules
const scroll = createScroll({ calm });
if (html.classList.contains("board")) scroll.stop();
const frame = initFrame({ bath });
store.init({ bath, scroll });
const dryline = initDryline({ bath, scroll });
const pull = initPull({ bath, dryline });
const gesture = createGesture({
  bath,
  onCommit: (at) => pull.commit(at),
  onTriple: () => {},
});
pull.setGesture(gesture);
const cursor = initCursor({ bath });
const chrome = initChrome({ bath, gesture, pull });
const cover = initCover({ dryline });
initBathI({ bath, frame });
initThrow({ bath });
initComb({ bath });
initHand({ bath });
initEdge({ bath });
const order = initOrder({ bath, pull, dryline });
initNight({ bath, scroll });

// every sheet reveals its type as it is laid on the water (and resets once it is below the fold again)
store.on("sheet:laid", (c) => {
  if (c.locked) return;
  sheetReveal(c.el).play(calm ? 0 : 0.18);
});
store.on("sheet:reset", (c) => sheetReveal(c.el).reset());
qsa(".link").forEach((a) => rollLink(a));

// in-page links glide there; the bath cuts to the destination plate behind one lift
document.addEventListener("click", (e) => {
  const a = e.target.closest?.('a[href^="#"]');
  if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey) return;
  const id = a.getAttribute("href").slice(1);
  if (!id || a.classList.contains("night__back")) return;
  const target = id === "main" ? null : document.getElementById(id);
  const sec = target?.closest(".sec");
  if (!sec) return;
  e.preventDefault();
  const s = store.sections.find((q) => q.id === sec.id);
  let p = sec.id === "cover" || sec.id === "night" ? 0 : (0.4 * store.state.vh) / Math.max(1, s?.h || 1);
  // the order form lands just under the rim, ready to fill in
  const form = sec.id === "order" && sec.querySelector(".order__form");
  if (form && s) p = Math.max(0, (form.getBoundingClientRect().top + scrollY - s.top - store.state.tray.y - 28) / s.h);
  store.goto(sec.id, p, { glide: true }).then(() => {
    const focus = sec.querySelector("h1, h2") || sec;
    if (!focus.hasAttribute("tabindex")) focus.setAttribute("tabindex", "-1");
    focus.focus({ preventScroll: true });
  });
  history.replaceState(null, "", `#${sec.id}`);
});

// 3 · the ticker: scroll first, then the clock, then the page, then the bath
let last = 0;
gsap.ticker.add((time) => {
  const dt = last ? Math.min(0.1, time - last) : 1 / 60;
  last = time;
  scroll.raf(time);
  store.tick(time, dt * 1000);
  store.emit("frame", { time, dt });
  bath.frame(time, dt);
});

// 4 · the engine
let engineReady = Promise.resolve(false);
async function startEngine() {
  if (!glOK) return false;
  try {
    const mod = await import("./bath/engine.js");
    if (typeof mod.createBath !== "function") throw new Error("engine.js has no createBath");
    // ?ladder=0 keeps the FPS ladder off (screenshots in software GL would otherwise step every level down)
    const real = mod.createBath(canvas, { tier, calm, monitor: params.get("ladder") !== "0" });
    if (!real) throw new Error("createBath returned nothing");
    bath.attach(real);
    bath.setTray(store.state.tray);
    bath.resize();
    canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      fallBack("the WebGL context was lost");
    });
    const ok = await Promise.race([Promise.resolve(real.ready).then(() => true), wait(15000).then(() => false)]);
    if (!ok) {
      console.warn("[tine-and-gall] the bath took too long to start; showing the page without it.");
      return false;
    }
    if (!html.classList.contains("no-gl")) html.classList.add("gl-live");
    store.measure();
    // the page may already be live (no intro, a deep link): what was entered on the null bath catches up now
    store.emit("bath:live");
    return true;
  } catch (e) {
    fallBack(e.message || String(e));
    return false;
  }
}
function fallBack(why) {
  console.warn(`[tine-and-gall] no bath: ${why}. The page carries on with its CSS fallback.`);
  const old = bath.detach();
  try {
    old?.dispose?.();
  } catch { /* already gone */ }
  bath.attach(nullBath());
  html.classList.remove("gl-live");
  html.classList.add("no-gl");
  store.emit("nogl");
}
engineReady = startEngine();

// 5 · the intro (or its repeat and deep-link variants), then the page is live
let introCtl = null;
const ready = (async () => {
  await document.fonts?.ready;
  introCtl = runIntro({ bath, scroll, gesture, cursor, dryline, cover, engineReady, chrome });
  await introCtl.done;
  html.classList.add("is-live");
  gesture.enable(true);
  scroll.start();
  // a deep link lands on its plate, with the drying line populated up to it
  const hash = location.hash.slice(1);
  if (hash && document.getElementById(hash)?.closest(".sec") && !html.dataset.landed) {
    html.dataset.landed = "1";
  }
})();

// 6 · the test hook (SPEC 9)
window.__tg = {
  ready,
  store,
  bath,
  get tier() {
    return tier;
  },
  goto(id, p = 0) {
    introCtl?.skip();
    store.goto(id, p, { glide: false });
    dryline.populateTo(store.sections.find((s) => s.id === id)?.plate ?? 0);
    return window.__tg.settled();
  },
  scrollTo(y) {
    introCtl?.skip();
    scroll.to(y, { immediate: true });
    return window.__tg.settled();
  },
  async settled() {
    // two rendered frames with nothing pending (the engine may report pending work in stats.pending)
    const t0 = performance.now();
    await raf2();
    while (performance.now() - t0 < 6000) {
      const s = bath.stats || {};
      if (!s.pending && !store.state.jump) break;
      await raf2();
    }
    await raf2();
  },
  skipIntro() {
    introCtl?.skip();
    return ready;
  },
  order,
  pull,
  dryline,
  frame,
};
