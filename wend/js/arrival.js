// Wend — #arrival, the footer. Places the footer proper and raises it once the hem has cleared it; works the blind's
// cord (press it, or drag it down and let go); draws the flat linen blind when the Sky isn't drawing the woven one.
// The turnaround and the loop are js/loop.js; the blind's reckoning is js/arrival-blind.js.
import { journey } from "./journey.js";
import { shell } from "./shell.js";
import { on, gsap, clamp, fitWidth, altWeight } from "./core.js";
import { hem, linen, shared, SPAN } from "./arrival-blind.js";
import { startLoop } from "./loop.js";

const STAGE = "(min-width: 1200px) and (min-height: 760px)";   // the sticky pane (90-arrival.css)
const OPEN = 0.42;            // p: the stage's pane is stuck from here
const DECK = 0.55;            // p: the footer proper, settled (data-states "pier")
const GRACE = 320;            // ms a built woven blind gets to draw before the flat one stands in

export default function init(root, env) {
  const $ = (s) => root.querySelector(s);

  // the switches here are the timetable's own settings; the lockup fills its measure
  root.querySelectorAll(".sw[data-switch]").forEach((b) => shell.bindSwitch(b, b.dataset.switch));
  root.querySelectorAll("[data-up]").forEach((el, i) => el.style.setProperty("--i", i));
  const word = $(".arrival__word"), name = $(".arrival__name");
  // The name shows only at the pier, so it keeps the pier's weight (the altitude's, from the last of data-alt) from
  // the start: its fit then holds wherever the page was opened. Never measured mid-unfold (a running transition
  // would be read as its start).
  const pierAlt = +(root.dataset.alt || "").trim().split(/\s*,\s*/).pop().split(/\s+/)[1];
  if (pierAlt >= 0) root.style.setProperty("--pier-wght", altWeight(pierAlt));
  // (fitWidth keeps solving on every resize; this runs now and once more when the fonts have come)
  const fit = () => {
    const rising = root.classList.contains("is-rising");
    root.classList.remove("is-rising");
    fitWidth(word, { min: 80, max: 125 });
    fitWidth(name, { min: 62, max: 125 });
    if (rising) root.classList.add("is-rising");
  };
  fit();
  if (document.fonts?.status !== "loaded") document.fonts?.ready.then(fit);
  if (env.mode !== "live") return;   // the poster book: everything at rest, "Go round again" a plain link

  const sec = journey.sec("arrival");
  if (!sec) return;
  const deck = $(".arrival__deck"), cord = $(".arrival__cord"), blind = $(".arrival__blind");
  const sky = document.getElementById("sky");
  const stageMQ = matchMedia(STAGE);
  let W = innerWidth, H = innerHeight, cordX = W - 80, hdr = 64, dpr = devicePixelRatio || 1;
  let deckY = 0, upOn = 0.43, upOff = 0.41;

  // ── placing the footer proper (reads and writes: init and resize only) ──
  // The deck must end inside the footer: if it ran past, the page would grow and the journey's length for this last
  // section would no longer be the one it was placed by.
  function place() {
    W = innerWidth; dpr = devicePixelRatio || 1;
    H = sky?.clientHeight || innerHeight;
    hdr = W < 700 ? 56 : 64;
    const P = sec.P, len = sec.len, end = len + journey.vh;    // the footer's height (the last section has a screen more)
    blind.style.height = `${H + 24}px`;
    if (stageMQ.matches) {
      deckY = (OPEN / P) * len + hdr;
      deck.style.top = `${deckY}px`;
      deck.style.height = `${Math.max(0, end - deckY)}px`;
    } else {
      // the flow: the first slip just under the header as the hem clears; earlier when the slips are long (a small
      // phone), so that the last of them still ends inside the footer
      deck.style.height = "";
      const want = (0.45 / P) * len + hdr + 12;
      deckY = Math.max(hdr, Math.min(want, end - deck.offsetHeight - 8));
      deck.style.top = `${deckY}px`;
    }
    // the deck rises once the hem has swept up past its top (hem and scroll are both functions of p)
    upOn = 0.45;
    for (let p = 0.3; p < 0.45; p += 0.0025) {
      if (hem(p / SPAN, W, H).y < deckY - (p / P) * len + 32) { upOn = p; break; }
    }
    upOff = upOn - 0.02;
    const r = cord.getBoundingClientRect();
    cordX = r.left + r.width / 2;
    last.cordY = last.blindY = last.swing = NaN;
    sync(journey.state);
  }

  // ── every frame the journey moves ──
  const last = { up: false, cordOn: false, dom: false, blindY: NaN, tilt: NaN, c: "", cordY: NaN, swing: NaN };
  let enteredAt = 0, graceTimer = 0, risingTimer = 0;
  function sync(st) {
    const p = st.id === "arrival" ? st.p : -1;
    // the footer proper rises once the hem has cleared it
    const up = last.up ? p >= upOff : p >= upOn;
    if (up !== last.up) {
      last.up = up;
      root.classList.add("is-rising");
      root.classList.toggle("is-up", up);
      clearTimeout(risingTimer);
      risingTimer = setTimeout(() => root.classList.remove("is-rising"), 1200);
    }

    // the blind: its hem, the cord on it, and the flat one when the Sky isn't drawing
    const s = p < 0 ? 0 : clamp(p / SPAN);
    const h = hem(s, W, H);
    const now = performance.now();
    if (h.on && !enteredAt) {
      enteredAt = now;
      clearTimeout(graceTimer);
      graceTimer = setTimeout(() => sync(journey.state), GRACE + 20);
    }
    if (!h.on) enteredAt = 0;
    const gl = shared.gl > 0 && now - shared.gl < 600;
    const dom = h.on && !gl && (!shared.built || now - enteredAt > GRACE);
    if (dom !== last.dom) { last.dom = dom; root.classList.toggle("is-domblind", dom); last.blindY = NaN; }
    if (dom) {
      const y = Math.round((h.y - H - 24) * 10) / 10, tilt = Math.round(h.tilt * 1000) / 1000;
      if (y !== last.blindY || tilt !== last.tilt) {
        last.blindY = y; last.tilt = tilt;
        blind.style.transform = `translate3d(0,${y}px,0) rotate(${tilt}deg)`;
      }
      const c = linen(s);
      if (c !== last.c) { last.c = c; blind.style.setProperty("--blind-c", c); }
    }

    // the cord hangs from the hem where it crosses the cord's x, and swings with the hem's tilt (both from s alone)
    const yAt = h.y + (cordX - W / 2) * Math.tan((h.tilt * Math.PI) / 180);
    const cordOn = h.on && yAt > hdr + 24 && s < 0.99;
    if (cordOn !== last.cordOn) { last.cordOn = cordOn; root.classList.toggle("is-cord", cordOn); }
    // the cord goes once the footer has risen (90-arrival.css); if it had the focus, the footer's first link takes it
    if ((up || !cordOn) && document.activeElement === cord) deck.querySelector("a[href], button")?.focus({ preventScroll: true });
    if (cordOn) {
      const cy = Math.round((yAt - 36 - h.bar) * dpr) / dpr;   // whole device pixels: the same raster both ways
      if (cy !== last.cordY) { last.cordY = cy; cord.style.transform = `translate3d(0,${cy}px,0)`; }
      const sw = Math.round(-h.tilt * 500) / 100;
      if (sw !== last.swing) { last.swing = sw; cord.style.setProperty("--swing", `${sw}deg`); }
    }
  }
  journey.onFrame(sync);
  on("resize", place);
  place();
  // the slips' heights change when the fonts come (after the fit above): placed again, they still end inside
  if (document.fonts?.status !== "loaded") document.fonts?.ready.then(() => requestAnimationFrame(place));

  // ── the cord: press it, or pull it down and let go; either raises the blind ──
  const raise = () => {
    const p = journey.state.id === "arrival" ? journey.state.p : 0;
    journey.go("arrival", SPAN, { smooth: true, duration: 1.1 + 1.3 * clamp((SPAN - p) / SPAN) });
  };
  const pull = { v: 0 };
  const writePull = () => cord.style.setProperty("--pull", `${pull.v.toFixed(1)}px`);
  let drag = null, swallow = false;
  cord.addEventListener("click", () => { if (swallow) { swallow = false; return; } raise(); });
  cord.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    drag = { id: e.pointerId, y0: e.clientY, max: 0 };
    gsap.killTweensOf(pull);
    try { cord.setPointerCapture(e.pointerId); } catch {}
  });
  cord.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dy = Math.max(0, e.clientY - drag.y0);
    pull.v = 64 * (1 - Math.exp(-dy / 64));     // gives, then resists
    drag.max = Math.max(drag.max, pull.v);
    writePull();
  });
  const letGo = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const { max } = drag, now = pull.v;
    drag = null;
    if (max > 6) { swallow = true; setTimeout(() => (swallow = false), 0); }
    gsap.to(pull, { v: 0, duration: 0.55, ease: "buoy", onUpdate: writePull });
    if (now > 26) raise();
  };
  cord.addEventListener("pointerup", letGo);
  cord.addEventListener("pointercancel", letGo);

  // Tabbing into the footer while it's behind the blind (or made way for the turnaround) cuts straight to it: a jump,
  // not a scrub through the blind. Not just after the loop (focus goes to the top then).
  deck.addEventListener("focusin", () => {
    if (performance.now() - shared.loopAt < 1500) return;
    if (!root.classList.contains("is-up") || root.classList.contains("is-gone")) journey.go("arrival", DECK, { snap: true });
  });

  startLoop(root, env);
}
