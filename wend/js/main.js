// Wend — boot (foundation; read-only). Decides the mode, raises the Sky behind the board, starts the journey and the
// shell, then starts every [data-module] section in parallel, each isolated: one section failing never stops the page.
//
// Modes (classes on <html>, set first by the inline boot script in page.html):
//   no-js → js            always, when scripts run
//   calm                  reduced motion, the seatbelt sign on (localStorage wend:seatbelt = "on"), or ?calm
//   poster                calm, ?poster, sessionStorage wend:poster = "1" (a slow device or a second lost context),
//                         no WebGL2, or the Sky failing to start. Poster = the static book: no Sky, no ballast.
//   board                 first visit this session (no wend:boarded, no ?at, no #hash): the departure board shows
//   is-live | is-poster   set here when boot is done (the 8 s safety timer in page.html falls back to poster)
import * as core from "./core.js";
import { frame } from "./frame.js";
import { journey, startJourney } from "./journey.js";
import { startShell, shell } from "./shell.js";

const html = document.documentElement;
const qs = new URLSearchParams(location.search);
const MODULES = ["departure", "climb", "clearline", "rome", "snowcoast", "verdigris", "stair", "umber", "fares", "gangway", "arrival"];

// no probe canvas: there is one WebGL context on the page, ever (the stage's). If the browser has WebGL2 but can't
// make a context, the stage's renderer throws and boot falls back to the poster book ("no Sky").
function hasWebGL2() {
  return "WebGL2RenderingContext" in window;
}
function poster(why) {
  if (why) console.info(`[wend] poster mode: ${why}`);
  html.classList.add("poster");
  html.classList.remove("board");
  return "poster";
}

async function initModule(root) {
  const name = root.dataset.module;
  if (!MODULES.includes(name)) return;
  try {
    const mod = await import(`./${name}.js`);
    await mod.default?.(root, env);
  } catch (e) {
    console.error(`[wend] #${root.id} (${name}.js) failed to start:`, e);
  }
}

// where to start: ?at=…, a restore (the seatbelt switch, a poster switch), a #hash, or where a reload left off
function startAt() {
  const take = (k) => { const v = core.store.get(k); if (v) { try { sessionStorage.removeItem("wend:" + k); } catch {} } return v; };
  const restore = take("restore");
  const resume = take("resume");
  const reload = performance.getEntriesByType?.("navigation")?.[0]?.type === "reload";
  const at = qs.get("at");
  const hash = location.hash.length > 1 ? decodeURIComponent(location.hash.slice(1)) : null;
  const target = at || restore || (hash && journey.sec(hash) ? hash : null) || (reload ? resume : null);
  // held on its target while fonts, auto sections and measured states settle (see journey.land)
  if (target && journey.land(target)) return;
  if (hash) document.getElementById(hash)?.scrollIntoView();
}

let env = { mode: "live", calm: core.calm, sky: null };

async function boot() {
  history.scrollRestoration = "manual";
  let mode = html.classList.contains("poster") ? "poster" : "live";
  if (mode === "live" && !hasWebGL2()) mode = poster("no WebGL2");
  let sky = null;
  if (mode === "live") {
    try {
      const { createSky } = await import("./sky/stage.js");
      sky = await createSky({ journey });
    } catch (e) {
      if (e?.quiet) mode = poster("no WebGL2");
      else { console.warn("[wend] the Sky could not start:", e); mode = poster("no Sky"); }
    }
    // the safety timer may have fired while we were loading
    if (html.classList.contains("poster") && mode === "live") { sky?.stop(); sky = null; mode = "poster"; }
  }
  core._setMode(mode);
  env = { mode, calm: core.calm, sky };

  if (mode === "live" && core.fine) {
    try {
      const { default: Lenis } = await import("lenis");
      const lenis = new Lenis({ autoRaf: false, lerp: 0.1, smoothWheel: true });
      core._setLenis(lenis);
      frame.lenis = lenis;
    } catch (e) { console.warn("[wend] smooth scrolling unavailable:", e); }
  }

  startJourney();
  startAt();
  sky?.start();
  startShell(env);
  await Promise.all([...document.querySelectorAll("[data-module]")].map(initModule));
  html.classList.add(mode === "live" ? "is-live" : "is-poster");
  clearTimeout(window.__wendSafety);

  // a reload comes back where it was
  addEventListener("pagehide", () => { const st = journey.state; if (st.id) core.store.set("resume", `${st.id}:${st.p.toFixed(4)}`); });

  expose(sky);
}

function expose(sky) {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const inView = (el) => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth && r.width > 0; };
  window.__wend = {
    ready: sky ? sky.ready : Promise.resolve(),
    // J still, textures loaded, no one-shots running (three checks in a row, 50 ms apart); 20 s at most
    async settled() {
      await document.fonts?.ready;
      const t0 = performance.now();
      let ok = 0;
      while (ok < 3 && performance.now() - t0 < 20000) {
        frame.wake(60);
        await wait(50);
        const st = journey.state;
        const imgs = core.mode === "poster" ? [...document.images].filter(inView).every((i) => i.complete) : true;
        const good = imgs && (core.mode === "poster" || (st.settled && (!sky || sky.idle())));
        ok = good ? ok + 1 : 0;
      }
      if (ok < 3) console.warn("[wend] settled(): gave up waiting after 20 s");
      return journey.state;
    },
    go(id, p = 0) { const r = journey.resolve(`${id}:${p}`); return journey.go(r?.id || id, r?.p ?? p, { snap: true }); },
    get state() { return journey.state; },
    journey, sky, shell, core,
  };
}

boot().catch((e) => {
  console.error("[wend] boot failed:", e);
  poster();
  html.classList.add("is-poster");
});
