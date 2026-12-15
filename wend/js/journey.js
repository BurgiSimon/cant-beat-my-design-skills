// Wend — the journey (foundation; read-only). The only scroll reader on the page.
//
// Every section is a leg of the trip and its height is its duration (data-len × vh; data-len-phone × svh under
// 700 px; data-len-short "L P" when the pointer isn't fine or under 700 px; "auto" is its own height). The stage's
// position follows the scroll through a critically damped spring (ballast), and everything else derives from it:
//
//   journey.state     { J, V, id, index, p, seam, s, from, to, prev, leg, time, alt, ink, y, settled }
//   journey.sec(id)   { el, id, index, module, leg, seam, span, states, top, len, P, auto, ink }
//   journey.p(id)     that section's damped progress (0..1; 0..P for a short section)
//   journey.onFrame(fn) → off      fn(state) on every frame the journey moves: DOM writes only, never layout reads
//   journey.go(id, p, { cut = false, snap = true, smooth = false, duration })
//   journey.resolve("rome:f1310" | "rome:0.5" | "#rome") → { id, p } | null   ("#rome": the end of its seam)
//   journey.measure(id, fn) → off   fn(sec) → { state: p, … } merged into sec.states after every layout and
//                     re-measure (reads only: an auto section names its states by what is where)
//   journey.land(target)            journey.go(resolve(target)), and again after each layout, re-measure and measure
//                     until the visitor moves (wheel, touch, pointer, key), another go() or 4 s (main.js: ?at, a #hash)
//   journey.layout()  (the foundation calls it: load, fonts.ready, resize, mode)
//   journey.relayout() → Promise    a module changed a section's height (the last one's min-height): every top and
//                     length is measured again at the start of the next frame (calls coalesce; safe at rest or in a
//                     frame), the reader keeps their place (same section and p) and the measurers run; resolves then
//   sec.time and sec.alt are parsed once and read live: a module may move a keyframe's p (arrival's turnaround)
//   events: "resize" after every layout (not after a re-measure or relayout: use journey.measure, or relayout's
//   promise); "settled" (state) each time the ship comes to rest (live mode)
import { mode, fine, clamp, damp, minutes, emit, jumpTo, _setPhone } from "./core.js";
import * as core from "./core.js";
import { frame } from "./frame.js";
import { STOPS } from "./route.js";

const secs = [];
const byId = new Map();
const frameFns = new Set();
let vh = innerHeight, svh = innerHeight, unit = innerHeight, phone = innerWidth < 700, maxY = 0, Jend = 1;
let yT = 0, yLast = 0, y = 0, v = 0, V = 0, still = 0, primed = false, prevSnap = true, lastLegShown = null;
const played = new Set();
const measurers = new Map();   // section id → Set of fn(sec) → states
let landing = null;            // { target, until } while a first landing is being held (see journey.land)
// a beat's place in its section: at/to are in the section's own p (0..P), the section is len px long
const beatY = (s, q) => (Math.min(q, s.P) / s.P) * s.len;

const pairs = (s) => (s || "").split(",").map((x) => x.trim()).filter(Boolean).map((x) => x.split(/\s+/));
function keyframes(attr, time = false) {
  const out = [];
  let add = 0, prev = -Infinity;
  for (const [p, val] of pairs(attr)) {
    let x = time ? minutes(val) : parseFloat(val);
    if (time) { x += add; if (x < prev) { add += 1440; x += 1440; } prev = x; }
    out.push([parseFloat(p), x]);
  }
  return out;
}
function interp(kf, p) {
  if (!kf.length) return 0;
  if (p <= kf[0][0]) return kf[0][1];
  for (let i = 1; i < kf.length; i++) {
    if (p <= kf[i][0]) { const [a, va] = kf[i - 1], [b, vb] = kf[i]; return va + ((vb - va) * (p - a)) / (b - a || 1); }
  }
  return kf[kf.length - 1][1];
}

function parse() {
  secs.length = 0; byId.clear();
  document.querySelectorAll(".leg[data-leg]").forEach((el, index) => {
    const d = el.dataset;
    const span = d.seamSpan ? d.seamSpan.trim().split(/\s+/).map(Number) : null;
    const short = d.lenShort ? d.lenShort.trim().split(/\s+/).map(Number) : null;
    const states = {};
    for (const [k, p] of pairs(d.states)) states[k] = parseFloat(p);
    const stop = STOPS.find((s) => s.section === el.id);
    const s = {
      el, id: el.id, index, module: d.module, leg: d.leg, ink: d.ink || "day",
      seam: d.seam && span ? d.seam : null, span: d.seam && span ? span : null, states,
      time: keyframes(d.time, true), alt: keyframes(d.alt),
      lenAttr: d.len, lenPhone: d.lenPhone || d.len, short, clockWide: d.clockWide ? d.clockWide.trim().split(/\s+/).map(Number) : null,
      auto: d.len === "auto", top: 0, len: 1, P: 1, stop,
      beats: [...el.querySelectorAll(":scope > .beat")].map((b) => ({ el: b, at: parseFloat(b.dataset.at) || 0, to: parseFloat(b.dataset.to ?? 1), on: false })),
      pas: [...el.querySelectorAll(".pa[data-pa-at]")].map((p) => ({ el: p, key: p.dataset.pa, at: parseFloat(p.dataset.paAt) })),
    };
    s.beats.forEach((b) => b.el.querySelectorAll("[data-rise]").forEach((r, i) => r.style.setProperty("--i", i)));
    secs.push(s); byId.set(s.id, s); byId.set(s.module, s);
  });
}

let probes = null;
function measureViewport() {
  if (!probes) {
    probes = ["100vh", "100svh"].map((h) => {
      const d = document.createElement("div");
      d.setAttribute("aria-hidden", "true");
      d.style.cssText = `position:fixed;left:-10px;top:0;width:1px;height:${h};visibility:hidden;pointer-events:none`;
      document.body.appendChild(d);
      return d;
    });
  }
  vh = probes[0].offsetHeight || innerHeight;
  svh = probes[1].offsetHeight || vh;
}

const scrollPos = () => (core.lenis ? core.lenis.animatedScroll : scrollY);

export const journey = {
  state: { J: 0, V: 0, id: null, index: 0, p: 0, seam: null, s: 0, from: null, to: null, prev: null, leg: null, time: 430, alt: 186, ink: "day", y: 0, settled: true },
  get sections() { return secs; },
  get Jend() { return Jend; },
  get vh() { return unit; },
  // the real scroll position, read once at the start of this frame: use it in onFrame instead of scrollY,
  // which would force a layout after the frame's style writes (state.y and p() follow the spring instead)
  get scrollY() { return mode === "poster" ? scrollY : yT; },

  sec(id) { return byId.get(String(id).replace(/^#/, "")) || null; },

  p(id) {
    const s = journey.sec(id);
    if (!s) return 0;
    return progressAt(s, mode === "poster" ? scrollY : y);
  },

  timeAt(id, p) { const s = journey.sec(id); return s ? interp(s.time, p) % 1440 : 0; },
  altAt(id, p) { const s = journey.sec(id); return s ? interp(s.alt, p) : 0; },
  // the section's arrival on the clock: the stop's own time if it is a stop, else its first keyframe
  arrivalOf(id) {
    const s = journey.sec(id);
    if (!s) return { time: 0, alt: 0 };
    if (s.stop) return { time: minutes(s.stop.arrives || s.stop.departs), alt: s.stop.alt };
    return { time: interp(s.time, 0) % 1440, alt: interp(s.alt, s.span ? s.span[1] : 0) };
  },

  // a clock time (minutes) → where on the page the ship is then: { id, p } (preferring section `prefer` if it has it)
  locate(clock, prefer = null) {
    const trip = (m) => (((m - 430) % 1440) + 1440) % 1440;
    const T = trip(clock);
    let hit = null;
    for (const s of secs) {
      let add = 0, last = -1;
      const kf = s.time.map(([p, m]) => { let t = trip(m) + add; if (t < last) { add += 1440; t += 1440; } last = t; return [p, t]; });
      for (let i = 1; i < kf.length; i++) {
        const [pa, ta] = kf[i - 1], [pb, tb] = kf[i];
        if (tb > ta && T >= ta && T <= tb) {
          const r = { id: s.id, p: pa + ((pb - pa) * (T - ta)) / (tb - ta) };
          if (s.id === prefer) return r;
          hit ||= r;
        }
      }
    }
    return hit;
  },

  onFrame(fn) { frameFns.add(fn); frame.wake(); return () => frameFns.delete(fn); },

  resolve(target) {
    if (!target) return null;
    let [id, q] = String(target).replace(/^#/, "").split(":");
    const s = journey.sec(id);
    if (!s) return null;
    // "#rome" alone means the section's arrival: the end of its seam (p 0 where it has none); "rome:0" is p 0
    let p = q == null && s.span ? s.span[1] : 0;
    if (q != null && q !== "") {
      if (q in s.states) p = s.states[q];
      else if (!Number.isNaN(parseFloat(q))) p = parseFloat(q);
      else console.warn(`[wend] no state "${q}" in #${s.id} (it has: ${Object.keys(s.states).join(", ") || "none"})`);
    }
    return { id: s.id, p: clamp(p, 0, s.P) };
  },

  // the scroll position for a section's progress
  yFor(id, p = 0) {
    const s = journey.sec(id);
    if (!s) return 0;
    // the poster book: keep the section under the observer's line (38–40% down the screen) whatever p is
    if (mode === "poster") return s.el.getBoundingClientRect().top + scrollY + clamp(p, 0, 1) * Math.max(0, s.el.offsetHeight - 0.42 * innerHeight);
    return clamp(s.top + (clamp(p, 0, s.P) / s.P) * s.len, 0, maxY);
  },

  // a section's own states, measured from its DOM (an auto section: fractions of a height that moves with the
  // viewport, the fonts and the content). fn(sec) runs now (if laid out) and after every layout and re-measure.
  measure(id, fn) {
    const s = journey.sec(id);
    if (!s || typeof fn !== "function") return () => {};
    if (!measurers.has(s.id)) measurers.set(s.id, new Set());
    measurers.get(s.id).add(fn);
    if (s.len) { runMeasure(s, fn); reland(); }
    return () => measurers.get(s.id)?.delete(fn);
  },

  // the first landing (?at, a #hash): land now, and land again whenever the layout or a section's states move
  // under it, until the visitor takes over
  land(target) {
    const r = journey.resolve(target);
    if (!r) return false;
    journey.go(r.id, r.p, { snap: true });
    if (mode === "poster") return true;
    const stop = () => { landing = null; };
    landing = { target, until: performance.now() + 4000, stop };
    for (const e of ["wheel", "touchstart", "pointerdown", "keydown"]) addEventListener(e, stop, { once: true, passive: true, capture: true });
    return true;
  },

  go(id, p = 0, { cut = false, snap = true, smooth = false, duration = 1.2, _land = false } = {}) {
    const s = journey.sec(id);
    if (!s) return Promise.resolve();
    if (!_land && landing) landing = null;   // somebody else is steering now
    if (cut) return jumpTo(`${s.id}:${p}`);
    const ty = journey.yFor(s.id, p);
    if (smooth && mode !== "poster" && !core.calm) {
      if (core.lenis) core.lenis.scrollTo(ty, { duration, easing: core.ease.buoy, force: true });
      else scrollTo({ top: ty, behavior: "smooth" });
      frame.wake(duration * 1000 + 600);
      return Promise.resolve();
    }
    if (core.lenis) core.lenis.scrollTo(ty, { immediate: true, force: true });
    scrollTo(0, ty);
    if (mode === "poster") return Promise.resolve();   // the IntersectionObserver reports where we are
    if (snap) { y = yT = yLast = ty; v = 0; V = 0; prevSnap = true; }
    update(0, true);
    frame.wake(300);
    return Promise.resolve();
  },

  layout() {
    parse.done || (parse(), (parse.done = true));
    phone = innerWidth < 700;
    _setPhone(phone);
    if (mode === "poster") {
      for (const s of secs) { s.el.style.height = ""; s.beats.forEach((b) => { b.el.style.top = b.el.style.height = ""; b.el.classList.add("is-on"); }); }
      for (const s of secs) { s.top = s.el.getBoundingClientRect().top + scrollY; s.len = s.el.offsetHeight || 1; }
      emit("resize");
      return;
    }
    measureViewport();
    unit = phone ? svh : vh;
    const short = !fine || phone;
    // writes first …
    secs.forEach((s, i) => {
      s.P = 1;
      if (s.auto) { s.el.style.height = ""; return; }
      let L = parseFloat(phone ? s.lenPhone : s.lenAttr) || 100;
      if (short && s.short) { L = s.short[0]; s.P = s.short[1]; }
      s.len = (L * unit) / 100;
      s.el.style.height = `${s.len + (i === secs.length - 1 ? unit : 0)}px`;
      for (const b of s.beats) {
        b.el.style.top = `${beatY(s, b.at)}px`;
        b.el.style.height = `${Math.max(0, beatY(s, b.to) - beatY(s, b.at)) + unit}px`;
      }
    });
    // … then one pass of reads
    measure();
    measureStates();
    if (!primed) { y = yT = yLast = scrollPos(); primed = true; }
    update(0, true);
    reland();
    emit("resize");
  },

  relayout() {
    // (before the first layout, which measures everything anyway, and in the poster book, which reads the page live)
    if (!started || mode === "poster") return Promise.resolve();
    if (!relaying) { let r; relaying = new Promise((res) => (r = res)); relaying.done = r; }
    frame.wake();
    return relaying;
  },
};

// journey.relayout(), at the start of a frame (before the scroll is read): the reader's place and the ship's (the
// spring's) are taken in the old measure as a section and p and put back in the new one; the reader's own scroll since
// the last frame rides along, unless a page that got shorter has already clamped it at the end
let relaying = null;
function relayoutNow() {
  const done = relaying.done;
  relaying = null;
  const at = (yy) => { const a = activeAt(yy); return [a.id, progressAt(a, yy)]; };
  const R = at(yT), S = at(y), s0 = scrollPos();
  measure();
  const to0 = journey.yFor(...R), d = to0 - yT;
  if (Math.abs(d) > 0.5) {
    const to = clamp(yT > maxY && s0 >= maxY - 1 ? to0 : s0 + d, 0, maxY);
    if (core.lenis) core.lenis.scrollTo(to, { immediate: true, force: true });
    scrollTo(0, to);
  }
  yT = yLast = to0;
  y = journey.yFor(...S);
  measureStates();
  reland();
  done();
  return true;
}

function runMeasure(s, fn) {
  try {
    const r = fn(s);
    if (r && typeof r === "object") for (const [k, v] of Object.entries(r)) if (Number.isFinite(v)) s.states[k] = clamp(v, 0, s.P);
  } catch (e) { if (!fn.err) { fn.err = true; console.error(`[wend] journey.measure(#${s.id}):`, e); } }
}
function measureStates() {
  for (const [id, fns] of measurers) { const s = journey.sec(id); if (s) for (const fn of fns) runMeasure(s, fn); }
}
// hold a first landing on its target while the page is still settling its lengths
function reland() {
  if (!landing) return;
  if (performance.now() > landing.until) { landing.stop(); return; }
  const r = journey.resolve(landing.target);
  if (!r) return;
  const ty = journey.yFor(r.id, r.p);
  if (Math.abs(scrollPos() - ty) > 0.5 || Math.abs(y - ty) > 0.5) journey.go(r.id, r.p, { snap: true, _land: true });
}

// the reads: every section's top, the auto sections' lengths, the end
function measure() {
  for (const s of secs) {
    s.top = s.el.getBoundingClientRect().top + scrollY;
    if (s.auto) s.len = Math.max(1, s.el.offsetHeight);
  }
  maxY = Math.max(0, document.documentElement.scrollHeight - innerHeight);
  const last = secs[secs.length - 1];
  if (last && !last.auto) last.len = Math.max(1, maxY - last.top);
  Jend = last ? last.index + last.P : 1;
  // each beat's page y where its pane arrives (y0) and where it lets go of the header (y1), for syncBeats
  for (const s of secs) for (const b of s.beats) { b.y0 = s.top + beatY(s, b.at); b.y1 = s.top + beatY(s, b.to); }
  beatsAt = NaN;
  core.lenis?.resize();
}

// An auto-length section can change height after layout (a <details> opening, late content, a title re-wrapping at a
// new altitude weight). Re-measure, and keep the ship where it is: when the change is above the reader, the browser's
// scroll anchoring has already moved the scroll by it (if it hasn't, we do), and the spring moves with it.
// (It runs inside the ResizeObserver callback: after the layout that moved things, before the next frame reads them.)
function remeasure() {
  if (mode === "poster" || !primed) return;
  const cur = journey.sec(journey.state.id);
  const top0 = cur ? cur.top : 0;
  measure();
  const d = cur ? cur.top - top0 : 0;
  if (Math.abs(d) > 0.5) {
    const moved = scrollPos() - yT;   // what anchoring already did since the last frame read the scroll
    if (Math.abs(moved - d) > 1) {
      const to = scrollPos() + (d - moved);
      if (core.lenis) core.lenis.scrollTo(to, { immediate: true, force: true });
      scrollTo(0, to);
    }
    y += d; yLast += d; yT += d;
  }
  measureStates();
  update(0, true);
  reland();
  frame.wake(100);
}
const autoObserver = typeof ResizeObserver === "function" ? new ResizeObserver((entries) => {
  // compare with what the model measured (not with the observer's first report, which can come after a change)
  if (entries.some((e) => { const s = secs.find((q) => q.el === e.target); return s && Math.abs(e.target.offsetHeight - s.len) > 0.5; })) remeasure();
}) : null;

function progressAt(s, yy) {
  return clamp((yy - s.top) / s.len, 0, 1) * s.P;
}
function activeAt(yy) {
  let a = secs[0];
  for (const s of secs) if (s.top <= yy + 0.5) a = s;
  return a;
}

function compute(yy) {
  const st = journey.state;
  const a = activeAt(yy);
  if (!a) return st;
  const p = progressAt(a, yy);
  const prevSec = secs[a.index - 1] || null;
  let seam = null, s = 0;
  if (a.span && prevSec && p >= a.span[0] && p < a.span[1]) { seam = a.seam; s = (p - a.span[0]) / (a.span[1] - a.span[0]); }
  st.id = a.id; st.index = a.index; st.p = p; st.J = a.index + p; st.y = yy;
  st.seam = seam; st.s = s; st.prev = prevSec?.id || null;
  st.from = seam ? prevSec.leg : null; st.to = a.leg;
  st.leg = seam && s < 0.5 ? prevSec.leg : a.leg;
  st.time = interp(a.time, p) % 1440;
  st.alt = interp(a.alt, p);
  st.ink = a.ink;
  st.V = V;
  return st;
}

// beats: .is-on while the pane is on screen, with hysteresis (from the real scroll: the DOM moves with it)
// (per frame: only when the scroll or the viewport moved since the last call; plain numbers, nothing made)
let beatsAt = NaN, beatsH = 0;
function syncBeats(yy) {
  const H = innerHeight;
  if (yy === beatsAt && H === beatsH) return;
  beatsAt = yy; beatsH = H;
  const hdr = phone ? 56 : 64, inner = unit - hdr;
  const inLo = 0.32 * H, inHi = 0.68 * H, outLo = 0.22 * H, outHi = 0.78 * H;
  for (let i = 0; i < secs.length; i++) {
    const s = secs[i];
    if (s.auto) continue;
    const bs = s.beats;
    for (let j = 0; j < bs.length; j++) {
      const b = bs[j];
      const top = yy < b.y0 - hdr ? b.y0 - yy : yy <= b.y1 ? hdr : b.y1 + hdr - yy;
      const bottom = top + inner;
      const on = b.on ? top < outHi && bottom > outLo : top < inHi && bottom > inLo;
      if (on !== b.on) { b.on = on; b.el.classList.toggle("is-on", on); }
    }
  }
}

function syncPA(prevSt, st) {
  if (prevSnap) return;
  const a = secs[st.index];
  if (!a || !a.pas.length) return;
  // from the same section, or from the one before it (a slow frame can cross the boundary and the line together);
  // a frame that skips whole sections is flying past them, and says nothing
  const from = prevSt.index === st.index ? prevSt.p : prevSt.index === st.index - 1 ? -1 : null;
  if (from == null) return;
  for (const pa of a.pas) {
    if (!played.has(pa.key) && from < pa.at && st.p >= pa.at) { played.add(pa.key); emit("pa", { key: pa.key, el: pa.el }); }
  }
}

const prev = { index: -1, p: 0, J: -1, V: 0 };
let holding = false;   // a resize is pending: hold the place until the relayout (see startJourney)
function update(dt, force = false) {
  if (!secs.length || holding) return false;
  yT = scrollPos();
  // a teleport (End, an anchor, a find-in-page) is not a flight: snap the ballast rather than fly past every seam
  if (Math.abs(yT - y) > 2.5 * unit && !(core.lenis && core.lenis.isScrolling === "smooth")) { y = yLast = yT; v = 0; V = 0; prevSnap = true; }
  if (dt > 0) {
    const raw = (yT - yLast) / dt;
    V = damp(V, raw, 0.25, dt);
    // a critically damped spring: half-life 160 ms with Lenis, 120 ms on touch
    const hl = core.lenis ? 0.16 : 0.12;
    const w = (4 * Math.LN2) / hl / 2;
    const j0 = y - yT, j1 = v + j0 * w, e = Math.exp(-w * dt);
    y = e * (j0 + j1 * dt) + yT;
    v = e * (v - j1 * w * dt);
    if (Math.abs(y - yT) < 0.02 && Math.abs(v) < 0.5) { y = yT; v = 0; }
    if (Math.abs(V) < 0.5 && yT === yLast) V = 0;
  }
  yLast = yT;
  const st = compute(y);
  const moved = force || Math.abs(st.J - prev.J) > 1e-7 || Math.abs(V - prev.V) > 0.01;
  still = Math.abs(st.J - prev.J) < 1e-5 && Math.abs(V) < 2 ? still + 1 : 0;
  const was = st.settled;
  st.settled = still >= 3 && y === yT;
  if (st.settled && !was) emit("settled", st);
  syncBeats(yT);
  syncPA(prev, st);
  if (st.leg !== lastLegShown) { lastLegShown = st.leg; emit("leg", { id: st.leg, sec: st.id }); }
  prev.index = st.index; prev.p = st.p; prev.J = st.J; prev.V = V;
  prevSnap = false;
  if (moved) dirty = true;
  return !st.settled;
}

let dirty = true;
function dispatch() {
  if (!dirty) return false;
  dirty = false;
  for (const fn of frameFns) {
    try { fn(journey.state); } catch (e) { if (!fn.err) { fn.err = true; console.error("[wend] onFrame:", e); } }
  }
  return false;
}

// ── poster mode: no ballast; the active section comes from an IntersectionObserver ──────────────────────────────
function startPoster() {
  const vis = new Map();
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) vis.set(e.target, e.isIntersecting);
    const a = secs.filter((s) => vis.get(s.el)).pop() || secs[0];
    const st = journey.state;
    if (a && st.id !== a.id) {
      const arr = journey.arrivalOf(a.id);
      Object.assign(st, { id: a.id, index: a.index, p: 0, J: a.index, seam: null, s: 0, from: null, to: a.leg, leg: a.leg, time: arr.time, alt: arr.alt, ink: a.ink, V: 0, settled: true });
      emit("leg", { id: a.leg, sec: a.id });
      dirty = true;
      dispatch();
    }
  }, { rootMargin: "-38% 0px -60% 0px" });
  secs.forEach((s) => io.observe(s.el));
}

let started = false;
export function startJourney() {
  if (started) return;
  started = true;
  parse(); parse.done = true;
  if (mode === "poster") { journey.layout(); startPoster(); return; }
  frame.add((t, dt) => update(dt, !!relaying && !holding && relayoutNow()), 0);
  frame.add(() => dispatch(), 20);
  journey.layout();
  for (const s of secs) if (s.auto) autoObserver?.observe(s.el);
  // layout is read only on load, fonts.ready, resize (debounced; touch: height-only changes under 120 px are the URL bar)
  // The place is read at the first resize event of a burst, before anything has moved (text re-wrapping at the new
  // width could move the scroll before the debounce ends; live mode also turns scroll anchoring off, see 01-base.css).
  // Until the relayout the journey holds still (the scroll the browser shows meanwhile is the old layout's).
  let w = innerWidth, h = innerHeight, t = 0, keep = null;
  addEventListener("resize", () => {
    if (!fine && innerWidth === w && Math.abs(innerHeight - h) < 120) return;   // the URL bar: nothing to keep
    if (!keep) { keep = journey.resolve(`${journey.state.id}:${journey.state.p}`); holding = true; }
    clearTimeout(t);
    t = setTimeout(() => {
      const k = keep;
      keep = null; holding = false;
      w = innerWidth; h = innerHeight;
      journey.layout();
      // sections that re-wrap in their own resize handlers change their height after this layout: put the place
      // back once the relayout has measured them too
      if (k) journey.relayout().then(() => journey.go(k.id, k.p, { snap: true }));
    }, 150);
  });
}
document.fonts?.ready.then(() => { if (started) journey.layout(); });
export const _internal = { played };
