// Tine & Gall: boot. Detect what this browser can do, start the one clock and the page's modules, then bring in the
// bath. The engine is imported dynamically and every call to it goes through a safe wrapper: without WebGL2, with
// ?nogl, or if the engine fails to load or to start, the page runs on a null bath and the CSS fallback (html.no-gl).
import { gsap } from "gsap";
import { store } from "./core/store.js";
import { createScroll } from "./core/scroll.js";
import { safeBath, nullBath } from "./core/safebath.js";
import { createGesture } from "./core/gesture.js";
import { createAudio } from "./core/audio.js";
import { sheetReveal, rollLink } from "./core/motion.js";
import { env, qsa, raf2, wait, arrive, store_ } from "./core/util.js";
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
import { initEgg } from "./ui/egg.js";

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
    // every bath target is half float: without a renderable float colour buffer the engine could not draw at all,
    // so the fallback is chosen here rather than after the engine has loaded
    const floats = !!(gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float"));
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return floats;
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
// (its own id: "#bath" is chapter I, the deep link)
const canvas = document.getElementById("bath-canvas");

// 2 · the one clock, scroll and the page's modules
const scroll = createScroll({ calm });
if (html.classList.contains("board")) scroll.stop();
const frame = initFrame({ bath });
store.init({ bath, scroll });
const dryline = initDryline({ bath, scroll });
const pull = initPull({ bath, dryline });
// three drops in one place call the founder's hand (the egg, made below once the page's modules exist)
let egg = null;
const gesture = createGesture({
  bath,
  onCommit: (at) => pull.commit(at),
  onTriple: (at) => egg?.run(at),
});
pull.setGesture(gesture);
const cursor = initCursor({ bath });
// the SOUND toggle drives the synthesised bench sounds (listening before the chrome restores a remembered "on")
const audio = createAudio({ calm });
store.on("sound", (on) => audio.set(on));
const chrome = initChrome({ bath, gesture, pull });
const cover = initCover({ dryline });
initBathI({ bath, frame });
initThrow({ bath });
initComb({ bath });
initHand({ bath });
initEdge({ bath });
const order = initOrder({ bath, pull, dryline });
initNight({ bath, scroll });
egg = initEgg({ bath });

// every sheet reveals its type as it is laid on the water (and resets once it is below the fold again)
store.on("sheet:laid", (c) => {
  if (c.locked) return;
  sheetReveal(c.el).play(calm ? 0 : 0.18);
});
store.on("sheet:reset", (c) => sheetReveal(c.el).reset());
qsa(".link").forEach((a) => rollLink(a));

// where a jump to a section lands: a chapter 0.4 vh in (its card laid, its plate thrown), the order form just under
// the rim, the cover and the night at their tops
function landingP(sec) {
  const s = store.sections.find((q) => q.id === sec.id);
  if (!s || sec.id === "cover" || sec.id === "night") return 0;
  const form = sec.id === "order" && sec.querySelector(".order__form");
  if (form) return Math.max(0, (form.getBoundingClientRect().top + scrollY - s.top - store.state.tray.y - 28) / s.h);
  return (0.4 * store.state.vh) / Math.max(1, s.h);
}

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
  store.goto(sec.id, landingP(sec), { glide: true }).then(() => arrive(sec));
  history.replaceState(null, "", `#${sec.id}`);
});
// a hash typed or stepped to (back/forward): the browser has already jumped, so the bath cuts there and the line is
// populated, landing where an in-page link would
addEventListener("hashchange", () => {
  const sec = document.getElementById(location.hash.slice(1))?.closest(".sec");
  if (!sec || !html.classList.contains("is-live")) return;
  store.goto(sec.id, landingP(sec), { glide: false });
});
// Tab into a far chapter: the browser scrolls natively, and the store reads that as a jump (a cut, the line filled)
document.addEventListener("focusin", (e) => {
  const sec = e.target.closest?.(".sec");
  if (!sec || sec.id === store.state.sectionId) return;
  const r = e.target.getBoundingClientRect();
  if (r.bottom < 0 || r.top > innerHeight) store.markJump();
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
    // a lost context is often a brief GPU reset: the page shows its CSS fallback at once but keeps the engine, which
    // rebuilds itself if the browser gives the context back ('bathrestored'); only one that never returns is let go
    canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      suspend(real);
    });
    addEventListener("bathrestored", () => resume(real));
    const ok = await Promise.race([Promise.resolve(real.ready).then(() => true), wait(15000).then(() => false)]);
    if (!ok) {
      // never half-started: a bath that cannot draw its first frame in 15 s is let go, and the page runs without it
      fallBack("the bath took too long to start");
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
  if (html.classList.contains("no-gl") && bath.isNull) return;
  console.warn(`[tine-and-gall] no bath: ${why}. The page carries on with its CSS fallback.`);
  const old = bath.detach();
  try {
    old?.dispose?.();
  } catch { /* already gone */ }
  bath.attach(nullBath());
  html.classList.remove("gl-live");
  html.classList.add("no-gl");
  noGlCopy();
  store.emit("nogl");
}
// a lost context: the CSS fallback shows while the engine waits for the context to come back (30 s at most)
let lostTimer = 0;
function suspend(real) {
  if (bath.isNull || html.classList.contains("no-gl")) return;
  console.warn("[tine-and-gall] the WebGL context was lost; the CSS fallback shows until it comes back.");
  html.classList.remove("gl-live");
  html.classList.add("no-gl");
  noGlCopy();
  store.emit("nogl");
  clearTimeout(lostTimer);
  lostTimer = setTimeout(() => {
    if (html.classList.contains("no-gl") && !bath.isNull) fallBack("the WebGL context did not come back");
  }, 30000);
  real.lostAt = performance.now();
}
function resume(real) {
  // only the engine that was suspended, and only while it is still the page's bath
  if (!real.lostAt || bath.isNull) return;
  real.lostAt = 0;
  clearTimeout(lostTimer);
  html.classList.remove("no-gl");
  html.classList.add("gl-live");
  noGlCopy(false);
  const st = store.state;
  bath.setTray(st.tray);
  bath.resize();
  // the page went back to the wet skin while the bath was away: the engine agrees
  bath.setSkin(st.skin);
  store.measure();
  store.emit("bath:live");
}
// a frame loop that keeps throwing is a frozen bath that still looks live: fall back instead
bath.onFail = () => fallBack("the bath stopped drawing");
// without the bath there is no sheet to lay: the tray's description offers the drop only (and the hold again with it)
const helpText = document.getElementById("tray-help")?.textContent || "";
function noGlCopy(on = true) {
  const help = document.getElementById("tray-help");
  if (help) help.textContent = on ? "A tray of marbling size, drawn here in rings. Press Enter to throw a drop." : helpText;
}
if (!glOK) noGlCopy();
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

// the reader's place, for a reload or a step back (read by the inline script in page.html); the top needs none
const savePlace = () => {
  const a = store.anchor();
  const far = scrollY > 0.05 * store.state.vh && html.classList.contains("is-live");
  store_.set("sessionStorage", "tg:at", far && a ? JSON.stringify({ id: a.id, p: +a.p.toFixed(4) }) : "");
};
addEventListener("pagehide", savePlace);
document.addEventListener("visibilitychange", () => document.hidden && savePlace());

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
  audio,
  egg,
};
