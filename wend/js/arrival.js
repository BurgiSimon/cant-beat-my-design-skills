// Wend — #arrival, the footer. Places the footer proper (a held pane where it fits clear of the painted WEND, else
// slips one under another) and raises it after the picture's moment; works the blind's cord (press it, or drag it
// down and let go); puts up the flat linen blind while the woven one isn't built yet.
// The turnaround and the loop are js/loop.js; the blind's reckoning is js/arrival-blind.js.
import { journey } from "./journey.js";
import { shell } from "./shell.js";
import { on, gsap, clamp, smoothstep, fitWidth, altWeight, fine } from "./core.js";
import { hem, linen, shared, SPAN } from "./arrival-blind.js";
import { startLoop, TURN } from "./loop.js";

const STAGE_W = 1024;         // the held pane wants this width (and room above and below the painted WEND)
const OPEN = 0.42;            // p: the held pane is stuck from here (still hidden: it rises at RISE)
const PLATEAU = 0.45;         // p: the blind is up and WEND has risen; the picture alone …
const RISE = 0.5;             // … until the footer proper rises here (earlier only where its slips can't fit after)
const HYST = 0.004;           // p: the rise's hysteresis (forwards and back show the same)
const PIER = 0.55;            // p: the held pane, settled (data-states "pier")
const CAP_W = 0.174;          // WEND's cap height over its ink width (Archivo X 850): its top, from its layout
const GAP_TOP = 12, GAP_BASE = 16;   // px kept clear above WEND's cap line and below its baseline
const GRACE = 320;            // ms a built woven blind gets to draw before the flat one stands in
const MIN_ZONE = 0.12;        // p: a turnaround shorter than this is dropped (the footer then runs to the end)
const PACK = ["is-tight", "is-snug", "is-paged"];   // the held pane's packings, each closer than the last
const PAGE_W = 0.015;         // p: half the paged pane's turn (a crossfade, scrubbed: about 70 px of scroll)

export default function init(root, env) {
  const $ = (s) => root.querySelector(s);

  // the switches here are the timetable's own settings; the lockup fills its measure
  root.querySelectorAll(".sw[data-switch]").forEach((b) => shell.bindSwitch(b, b.dataset.switch));
  root.querySelectorAll("[data-up]").forEach((el, i) => el.style.setProperty("--i", i));
  const word = $(".arrival__word"), name = $(".arrival__name");
  // The name shows only at the pier, so it keeps the pier's weight (the altitude's, from the last of data-alt) from
  // the start: its fit then holds wherever the page was opened, and is solved at that weight.
  const pierAlt = +(root.dataset.alt || "").trim().split(/\s*,\s*/).pop().split(/\s+/)[1];
  const pierW = pierAlt >= 0 ? altWeight(pierAlt) : null;
  if (pierW) root.style.setProperty("--pier-wght", pierW);
  // (fitWidth keeps solving on every resize, with any transition held while it measures)
  const fit = () => {
    fitWidth(word, { min: 80, max: 125, weight: 850 });
    fitWidth(name, { min: 62, max: 125, weight: pierW });
  };
  fit();
  if (document.fonts?.status !== "loaded") document.fonts?.ready.then(fit);
  if (env.mode !== "live") return;   // the poster book: everything at rest, "Go round again" a plain link

  const sec = journey.sec("arrival");
  if (!sec) return;
  const deck = $(".arrival__deck"), pane = $(".arrival__pane"), cord = $(".arrival__cord"), blind = $(".arrival__blind");
  const head = $(".arrival__head"), lost = $(".arrival__lost"), stub = $(".arrival__stub");
  const office = $(".arrival__office"), print = $(".arrival__print");
  const sky = document.getElementById("sky");
  let W = innerWidth, H = innerHeight, cordX = W - 80, hdr = 64, dpr = devicePixelRatio || 1;
  let deckY = 0, rise = RISE, stage = false, paged = false, pageAt = NaN, states = {}, offMeasure = null, kicked = "", kicks = 0, placing = null;
  // the clock's turnaround keyframe (06:15 at p 0.72) moves with the turnaround when the slips push it later
  const tk = sec.time.findIndex(([q]) => Math.abs(q - TURN) < 1e-6);
  const lost0 = sec.states.lost ?? 0.66;    // data-states' "lost" (moved only on a paged pane)

  // ── the held pane: where WEND stands (its layout), and whether the slips fit above and below it ──
  // (from 1024 px wide, landscape or portrait: packed closer and closer (.is-tight, then .is-snug) until it fits, then
  // in two pages (.is-paged: the head and the ticket office, then lost property and the small print); where even that
  // can't, the flow)
  function composeStage() {
    const L = env.sky?.layout?.("dawn"), T = L?.type, v = T?.view;
    const off = () => { root.classList.remove("is-stage", ...PACK); root.style.removeProperty("--head-pad"); return false; };
    if (W < STAGE_W || !T || (v ? v.x1 == null : T.x1 == null)) return off();
    // WEND's baseline and cap line on screen (a portrait layout places it in the view, a landscape one in the frame)
    const base = v ? v.baseline * H : L.origin[1] + T.baseline * L.fh;
    const top = base - CAP_W * (v ? (v.x1 - v.x0) * W : (T.x1 - T.x0) * L.fw);
    root.classList.add("is-stage");
    root.classList.remove(...PACK);
    root.style.setProperty("--head-pad", "88px");
    const fits = () => {
      const cs = getComputedStyle(pane), padT = parseFloat(cs.paddingTop) || 0, padB = parseFloat(cs.paddingBottom) || 0;
      const room = top - GAP_TOP - (hdr + padT), headH = head.offsetHeight - 88;
      const ok = lost.offsetHeight <= room && headH <= room && stub.offsetHeight <= H - padB - (base + GAP_BASE);
      return { ok, pad: clamp(room - headH, 0, 88) };
    };
    let f = fits();
    for (const k of PACK) if (!f.ok) { root.classList.add(k); f = fits(); }
    if (!f.ok) return off();
    root.style.setProperty("--head-pad", `${Math.floor(f.pad)}px`);
    return true;
  }

  // the footer's length: a fine pointer's flow needs room for its turnaround after the slips, and slips long for the
  // screen need room for the picture's moment before them (the last section's length is what the page measures, so a
  // min-height makes it). Until the journey has it, the footer is measured again at the start of the next frame
  // (journey.relayout(), the reader kept where they are) and placed again by the new length. (Its first measure after
  // a change of size can count the deck still standing past the footer's end, where the old size left it; placed by
  // that length it can still stand a little past, so it may take a second: three at most for one size and length.)
  function lengthen(minLen, L0) {
    // (the journey reads the last section's length as the page's scroll range below its top: its height less innerHeight)
    const want = minLen > 0 ? `${Math.ceil(minLen + Math.max(journey.vh, innerHeight))}px` : "";
    if (root.style.minHeight !== want) root.style.minHeight = want;
    // (a min-height under the section's own height changes nothing)
    const target = Math.max(L0, Math.ceil(minLen)), key = `${W}x${H}:${Math.round(target)}`;
    if (kicked !== key) { kicked = key; kicks = 0; }
    if (Math.abs(sec.len - target) > 2 && !placing && kicks < 3) {
      kicks++;
      placing = journey.relayout().then(() => { placing = null; place(); });
    }
  }
  // a real change of size: the journey lays out again without the old extra length (placed again after it); the
  // touch screen's URL bar is no change (as in the journey)
  let vw = innerWidth, vh = innerHeight;
  addEventListener("resize", () => {
    if (!fine && innerWidth === vw && Math.abs(innerHeight - vh) < 120) return;
    vw = innerWidth; vh = innerHeight;
    if (root.style.minHeight) root.style.minHeight = "";
  });

  // ── placing the footer proper (reads and writes: init, resize and the fonts only) ──
  // The deck must end inside the footer: if it ran past, the page would grow and the journey's length for this last
  // section would no longer be the one it was placed by.
  function place() {
    W = innerWidth; dpr = devicePixelRatio || 1;
    H = sky?.clientHeight || innerHeight;
    hdr = W < 700 ? 56 : 64;
    blind.style.height = `${H + 24}px`;
    const P = sec.P, unit = journey.vh, L0 = Math.max(1, (parseFloat(root.style.height) || 0) - unit);
    const packing = () => PACK.filter((k) => root.classList.contains(k)).join();
    const was = stage, wasPack = packing();
    stage = composeStage();
    paged = stage && root.classList.contains("is-paged");
    if (stage !== was || packing() !== wasPack) fit();   // (the lockup's measure moves with the packing)
    let turn = TURN, zone = P === 1;
    if (stage) {
      lengthen(0, L0);
      const len = sec.len;
      rise = RISE;
      deckY = (OPEN / P) * len + hdr;
      deck.style.top = `${deckY}px`;
      deck.style.height = `${Math.max(0, len + unit - deckY)}px`;
    } else {
      deck.style.height = "";
      const D = deck.offsetHeight, c = hdr + 12;   // its head 12 px under the header as it rises
      if (P === 1) {
        // a fine pointer: the turnaround follows once the deck's foot has been on screen a while (gap); the length
        // it needs for its usual share after that comes from lengthen()
        const gap = 0.3 * H, Z = (1 - TURN) * L0;
        lengthen((c + D - H + gap + Z) / (1 - RISE), L0);
        const len = sec.len, end = len + unit;
        rise = RISE;
        deckY = Math.min((rise / P) * len + c, end - 8 - D);
        turn = Math.max(TURN, (P * (deckY + D - H + gap)) / len);
        zone = 1 - turn >= MIN_ZONE;
        if (!zone) turn = P;
      } else {
        // no turnaround (p ends at P): the head under the header as it rises, the foot inside the footer; where the
        // slips are long for the screen (a landscape phone), the length that keeps the picture's moment (placed again
        // once the journey has it, see lengthen)
        const need = (c + D - unit + 8) / (1 - RISE / P) + 4;
        lengthen(need > L0 + 2 ? need : 0, L0);
        const len = sec.len, end = len + unit;
        const fitP = (P * (end - 8 - D - c)) / len;
        if (fitP >= PLATEAU) { rise = Math.min(RISE, fitP); deckY = (rise / P) * len + c; }
        else {
          // too long for that: as low as it can be, up as soon as the hem has swept past its top
          deckY = Math.max(hdr, end - 8 - D);
          rise = PLATEAU;
          for (let p = 0.3; p < PLATEAU; p += 0.0025) if (hem(p / SPAN, W, H).y < deckY - (p / P) * len + 32) { rise = p; break; }
        }
        turn = P;
      }
      deck.style.top = `${deckY}px`;
    }
    shared.turn = turn;
    shared.zone = zone;
    // the paged pane turns halfway between the rise and the turn (or the end)
    const hi = zone ? turn : P;
    pageAt = paged ? rise + 0.5 * (hi - rise) : NaN;
    if (tk >= 0) sec.time[tk][0] = zone ? Math.max(TURN, turn) : TURN;
    // the states that move with the layout (measured: a pending landing lands on them again)
    const T = (q) => turn + ((q - TURN) / (1 - TURN)) * (1 - turn);
    // (in flow, the pier is the moment the deck has risen: its head just under the header)
    states = stage ? { pier: PIER } : { pier: Math.min(rise + 0.001, P) };
    Object.assign(states, zone ? { turn, turnaround: T(0.8), clone: T(0.97) } : { turn: P, turnaround: P, clone: P });
    states.lost = paged ? 0.5 * (pageAt + PAGE_W + hi) : Math.min(lost0, P);     // (paged: the second page, whole)
    offMeasure?.();
    offMeasure = journey.measure("arrival", () => states);
    const r = cord.getBoundingClientRect();
    cordX = r.left + r.width / 2;
    last.cordY = last.blindY = last.swing = NaN;
    sync(journey.state);
  }

  // ── every frame the journey moves ──
  const last = { up: false, cordOn: false, dom: false, blindY: NaN, tilt: NaN, c: "", cordY: NaN, swing: NaN, pg: null, pgOn: false };
  let enteredAt = 0, graceTimer = 0, risingTimer = 0, fadeTimer = 0, fadeUntil = 0, quiet = false;
  function sync(st) {
    const p = st.id === "arrival" ? st.p : -1;
    // the footer proper rises after the picture's moment (a function of p: forwards and back show the same)
    const up = last.up ? p >= rise - HYST : p >= rise;
    if (up !== last.up) {
      last.up = up;
      root.classList.add("is-rising");
      root.classList.toggle("is-up", up);
      clearTimeout(risingTimer);
      risingTimer = setTimeout(() => root.classList.remove("is-rising"), 700);
      if (up) shell.hush("arrival");     // the porter's line makes way for the footer
    }
    // the paged pane's turn (a function of p, scrubbed); the page that is away takes no pointer
    if (paged) {
      const g = Math.round(1000 * smoothstep(pageAt - PAGE_W, pageAt + PAGE_W, p)) / 1000;
      if (g !== last.pg) { last.pg = g; root.style.setProperty("--pg", g); }
      const on2 = g >= 0.5;
      if (on2 !== last.pgOn) { last.pgOn = on2; root.classList.toggle("is-pg", on2); }
    } else if (last.pg !== null) {
      last.pg = null; last.pgOn = false;
      root.style.removeProperty("--pg");
      root.classList.remove("is-pg");
    }

    // the blind: its hem, the cord on it, and the flat one while the woven one isn't drawing yet
    const s = p < 0 ? 0 : clamp(p / SPAN);
    const h = hem(s, W, H);
    const now = performance.now();
    if (h.on && !enteredAt) {
      enteredAt = now;
      clearTimeout(graceTimer);
      graceTimer = setTimeout(() => sync(journey.state), GRACE + 20);
    }
    if (!h.on) enteredAt = 0;
    // the woven blind is drawing once its seam has been built and has drawn twice (a shader that fails to compile
    // draws once); until then, or if it never does after GRACE, the flat one stands in
    const woven = shared.built && shared.n >= 2;
    const dom = h.on && !woven && (!shared.built || now - enteredAt > GRACE);
    if (dom !== last.dom) {
      // on at once; off, it fades over the woven one (360 ms), then leaves the page (display: none: a fixed layer
      // parked above the window, even hidden, has Chromium drop the Sky's lowest header-height strip)
      const was = last.dom === true;
      last.dom = dom;
      root.classList.toggle("is-domblind", dom);
      clearTimeout(fadeTimer);
      root.classList.toggle("is-domfade", !dom && was);
      if (!dom && was) {
        fadeUntil = now + 400;
        fadeTimer = setTimeout(() => root.classList.remove("is-domfade"), 400);
      }
      last.blindY = NaN;
    }
    if (dom || now < fadeUntil) {
      const y = Math.round((h.y - H - 24) * 10) / 10, tilt = Math.round(h.tilt * 1000) / 1000;
      if (y !== last.blindY || tilt !== last.tilt) {
        last.blindY = y; last.tilt = tilt;
        blind.style.transform = `translate3d(0,${y}px,0) rotate(${tilt}deg)`;
      }
      const c = linen(s);
      if (c !== last.c) { last.c = c; blind.style.setProperty("--blind-c", c); }
    }

    // the cord hangs from the hem where it crosses the cord's x; it swings with the hem's tilt (a function of s) and
    // a little with the scroll's speed (none at rest)
    const yAt = h.y + (cordX - W / 2) * Math.tan((h.tilt * Math.PI) / 180);
    const cordOn = h.on && yAt > hdr + 24 && s < 0.99;
    if (cordOn !== last.cordOn) { last.cordOn = cordOn; root.classList.toggle("is-cord", cordOn); }
    // the cord goes once the footer has risen (90-arrival.css); if it had the focus, the footer's first link takes it
    if (up && document.activeElement === cord) {
      quiet = true;
      deck.querySelector("a[href], button")?.focus({ preventScroll: true });
      quiet = false;
    }
    if (cordOn) {
      const cy = Math.round((yAt - 1) * dpr) / dpr;   // whole device pixels: the same raster both ways
      if (cy !== last.cordY) { last.cordY = cy; cord.style.transform = `translate3d(0,${cy}px,0)`; }
      const sw = Math.round((-h.tilt * 5 + clamp(-(st.V || 0) / 500, -5, 5)) * 100) / 100;
      if (sw !== last.swing) { last.swing = sw; cord.style.setProperty("--swing", `${sw}deg`); }
    }
  }
  // the woven blind's first frames: the flat one may go now (no journey frame need come)
  shared.onDraw = () => { if (last.dom && shared.n >= 2) queueMicrotask(() => sync(journey.state)); };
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

  // Tabbing into the footer cuts straight to where the focused control is on screen, under the header (a jump, not
  // a scrub through the blind): the held pane once it has risen, the flow's slips by where the control sits in them;
  // never into the turnaround, where they fade. Not just after the loop (focus goes to the top then).
  function focusP(el) {
    const st = journey.state, P = sec.P, len = sec.len;
    const p = st.id === "arrival" ? st.p : -1;
    const lo = rise + 0.002, hi = Math.max(lo, shared.zone ? shared.turn - 0.004 : P);
    if (stage) {
      // (paged: on the page that holds it, whole)
      let a = lo, b = hi;
      if (paged && (head.contains(el) || office.contains(el))) b = Math.max(a, pageAt - PAGE_W - 0.002);
      else if (paged && (lost.contains(el) || print.contains(el))) a = Math.min(b, pageAt + PAGE_W + 0.002);
      return p >= a && p <= b ? null : clamp(Math.max(p, PIER), a, b);
    }
    // the flow: the control whole (and its ring) between 16 px under the header and 24 px above the foot of the
    // screen, and 8 px clear of a PA on screen over its column (at the foot on a phone); its top first if it is taller
    // than that. Measured where it stands in the footer once risen (less what is left of the rise's 14 px), from where
    // the footer stands now. Where it still can't clear the PA (the last controls, at the very end), the PA goes.
    const r = el.getBoundingClientRect(), up = el.closest("[data-up]"), t0 = root.getBoundingClientRect().top;
    const y = r.top - (up ? parseFloat(getComputedStyle(up).translate.split(" ")[1]) || 0 : 0) - t0;
    const pa = document.getElementById("pa");
    const b = pa?.matches(".is-in:not(.is-out)") ? pa.firstElementChild.getBoundingClientRect() : null;
    const over = b && r.left < b.right && r.right > b.left, high = over && pa.dataset.dock === "top";
    const top = high ? Math.max(hdr + 16, b.bottom + 8) : hdr + 16, foot = over && !high ? Math.min(H - 24, b.top - 8) : H - 24;
    const now = (P * -t0) / len;
    const qTop = (P * (y - top)) / len, qBot = (P * (y + r.height - foot)) / len;
    const q = clamp(Math.min(Math.max(now, qBot), qTop), lo, hi), at = y - (q / P) * len;
    if (over && at < b.bottom + 4 && at + r.height > b.top - 4) shell.hush();
    return Math.abs(q - now) > 1e-4 ? q : null;
  }
  // (a length still being measured places the slips again, and a height above that the journey has still to measure
  // (the page still settling) is measured first: the control is placed by the page as it is)
  deck.addEventListener("focusin", (e) => {
    if (quiet || (shared.loopAt && performance.now() - shared.loopAt < 1500)) return;
    const bring = (again) => {
      if (document.activeElement !== e.target) return;
      if (placing) return placing.then(() => bring(again));
      if (again && Math.abs(root.getBoundingClientRect().top + scrollY - sec.top) > 1) return journey.relayout().then(() => bring(false));
      const q = focusP(e.target);
      if (q != null) journey.go("arrival", q, { snap: true });
    };
    bring(true);
  });

  startLoop(root, env);
}
