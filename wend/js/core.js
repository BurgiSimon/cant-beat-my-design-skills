// Wend — core (foundation; read-only). The shared toolkit every module imports:
//   mode, calm, fine, phone · gsap · lenis · on/emit · ease · maths · fmt · wait · headerPx, nameLift, focusHeading ·
//   fitWidth · holes · store · sound
import { gsap } from "gsap";
import { CustomEase } from "gsap/CustomEase.js";

// (SplitText and Flip are vendored but not loaded: nothing on the page uses them; import them where one does)
gsap.registerPlugin(CustomEase);
export { gsap };

// ── mode ─────────────────────────────────────────────────────────────────────────────────────────────────────────
// live bindings: main.js decides them before any section's init runs
export let mode = document.documentElement.classList.contains("poster") ? "poster" : "live";
export let calm = document.documentElement.classList.contains("calm");
export const fine = matchMedia("(hover: hover) and (pointer: fine)").matches;
export let phone = innerWidth < 700;
export let lenis = null;
export function _setMode(m) { mode = m; }
export function _setLenis(l) { lenis = l; }
export function _setPhone(v) { phone = v; }

// ── events ───────────────────────────────────────────────────────────────────────────────────────────────────────
// "boarded" · "leg" {id} · "stop" {id} · "loop" · "jump" {to} · "resize" · (shell) "pa" {key}
const bus = new Map();
export function on(type, fn) {
  if (!bus.has(type)) bus.set(type, new Set());
  bus.get(type).add(fn);
  return () => bus.get(type)?.delete(fn);
}
export function emit(type, detail) {
  for (const fn of [...(bus.get(type) || [])]) {
    try { fn(detail); } catch (e) { console.error(`[wend] "${type}" listener:`, e); }
  }
}

// ── eases ────────────────────────────────────────────────────────────────────────────────────────────────────────
function bezier(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const sx = (t) => ((ax * t + bx) * t + cx) * t;
  const sy = (t) => ((ay * t + by) * t + cy) * t;
  const dx = (t) => (3 * ax * t + 2 * bx) * t + cx;
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 6; i++) {
      const e = sx(t) - x, d = dx(t);
      if (Math.abs(e) < 1e-6) return sy(t);
      if (Math.abs(d) < 1e-6) break;
      t -= e / d;
    }
    let lo = 0, hi = 1;
    t = x;
    for (let i = 0; i < 30; i++) {
      const v = sx(t);
      if (Math.abs(v - x) < 1e-6) break;
      if (v < x) lo = t; else hi = t;
      t = (lo + hi) / 2;
    }
    return sy(t);
  };
}
export const ease = {
  buoy: bezier(0.3, 0, 0.1, 1),
  trim: bezier(0.6, 0, 0.4, 1),
  whip: bezier(0.7, 0, 0.25, 1),
  // once on the site: the Stair's hillside settling as the mooring line takes the weight
  backOut: (s = 1.2) => (t) => { t = Math.min(Math.max(t, 0), 1) - 1; return t * t * ((s + 1) * t + s) + 1; },
};
// GSAP knows them by name: gsap.to(el, { ease: "buoy" })
CustomEase.create("buoy", "M0,0 C0.3,0 0.1,1 1,1");
CustomEase.create("trim", "M0,0 C0.6,0 0.4,1 1,1");
CustomEase.create("whip", "M0,0 C0.7,0 0.25,1 1,1");

// ── maths ────────────────────────────────────────────────────────────────────────────────────────────────────────
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a || 1e-9), 0, 1); return t * t * (3 - 2 * t); };
export const span = (p, a, b) => clamp((p - a) / (b - a || 1e-9), 0, 1);
// exponential smoothing toward b; halfLife and dt in the same unit (seconds)
export const damp = (a, b, halfLife, dt) => b + (a - b) * Math.pow(2, -dt / Math.max(halfLife, 1e-6));
// stable 0..1 for any number (integer-ish inputs give well-spread outputs)
export function hash(n) {
  let x = Math.floor(n * 1000003) | 0;
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

// ── formatting ───────────────────────────────────────────────────────────────────────────────────────────────────
const nf = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 });
export const fmt = {
  // minutes since midnight (any number: wraps, floors) → "07:10". The floor forgives 6 s, so a keyframe reached by a
  // scroll position a fraction of a pixel short still reads its own minute (06:15 at p 0.45, not 06:14).
  time(m) {
    const t = ((Math.floor(m + 0.1) % 1440) + 1440) % 1440;
    return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
  },
  alt: (m) => `${nf.format(Math.round(m))} m`,
  int: (n) => nf.format(n),
};
// "07:10" → 430
export const minutes = (s) => { const [h, m] = String(s).trim().split(":").map(Number); return h * 60 + (m || 0); };
// thin air, thin type: 900 − 700 × alt / 2400, quantised to 25
export const altWeight = (alt) => Math.round((900 - (700 * clamp(alt, 0, 2400)) / 2400) / 25) * 25;
// the lean of display type with scroll speed (degrees, ≤ 5 either way; forwards leans to −5°)
export const leanOf = (V) => -5 * clamp(V / 3000, -1, 1);

// ── small shared helpers ─────────────────────────────────────────────────────────────────────────────────────────
// a section's copy is laid down (.is-shown) while p is in [a, b), with a little hysteresis (HYST) so a spring settling
// on a boundary can't flicker it. s: { el, on }; returns whether it is shown
export const HYST = 0.004;
export function shownIn(s, p, a, b) {
  const h = s.on ? HYST : 0, on = p >= a - h && p < b + h;
  if (on !== s.on) { s.on = on; s.el.classList.toggle("is-shown", on); }
  return on;
}
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// the header's height (CSS px), as the tokens set it (--header)
export const headerPx = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--header")) || 64;
// A painted name's cap top stays 16 px under the header (the header never covers key text): on a short screen where
// the layout would put it under the header, the name comes down by this many px (#stair's and #umber's names)
export const nameLift = (capTop) => Math.max(0, Math.ceil(headerPx() + 16 - capTop));
// keyboard focus to a section's heading (or the section itself), without scrolling
export function focusHeading(id) {
  const h = document.getElementById(`${id}-title`) || document.getElementById(id);
  if (!h) return;
  if (!h.hasAttribute("tabindex")) h.setAttribute("tabindex", "-1");
  h.focus({ preventScroll: true });
}

// ── fitWidth: solve font-stretch (62–125) so a display word fills its measure; again on every resize ─────────────
// fitWidth(el, { min, max, weight }): one entry per element (calling it again replaces the options). With `weight`
// the fit is solved at that font-weight (the weight the word rests at); without it, at the element's own computed
// weight, and solved again (150 ms after the last change) whenever the altitude moves --alt-wght and so that weight.
const fitted = new Map();      // el → { min, max, weight, at: the weight it was solved at }
// the widest font-stretch in [lo, hi] whose width(s) is at most room, bisected n times (lo when even that is too wide;
// width(s) sets the stretch it measures at, so the last one it was called with is left set)
export function widest(width, room, lo = 62, hi = 125, n = 9) {
  if (width(hi) <= room) return hi;
  if (width(lo) > room) return lo;
  for (let i = 0; i < n; i++) { const s = (lo + hi) / 2; if (width(s) > room) hi = s; else lo = s; }
  return lo;
}
export function fitWidth(el, { min = 62, max = 125, weight = null } = {}) {
  if (!el) return 100;
  const f = { min, max, weight, at: null };
  fitted.set(el, f);
  return solveFit(el, f);
}
function solveFit(el, f) {
  const measure = el.clientWidth;
  if (!measure) return null;
  const { min, max } = f;
  // no transition may run while it measures (a font-stretch or weight transition would be read at its start)
  const tr = el.style.transition, fw = el.style.fontWeight;
  el.style.transition = "none";
  if (f.weight != null) el.style.fontWeight = String(f.weight);
  const range = document.createRange();
  range.selectNodeContents(el);
  const widthAt = (s) => { el.style.setProperty("--fit-stretch", `${s}%`); el.style.fontStretch = `${s}%`; return range.getBoundingClientRect().width; };
  const s = Math.round(widest(widthAt, measure, min, max) * 10) / 10;
  el.style.fontStretch = "";
  el.style.fontWeight = fw;
  el.style.setProperty("--fit-stretch", `${s}%`);
  const cw = getComputedStyle(el).fontWeight;   // (reading it also settles the style before the transition returns)
  f.at = f.weight ?? cw;
  el.style.transition = tr;
  return s;
}
const refit = (all) => {
  for (const [el, f] of fitted) {
    if (!el.isConnected) fitted.delete(el);
    else if (all || (f.weight == null && getComputedStyle(el).fontWeight !== f.at)) solveFit(el, f);
  }
};
on("resize", () => refit(true));
let refitT = 0;
// the shell calls this when it writes a new --alt-wght (layout reads wait until the weight has held for 150 ms)
export function _weightChanged() {
  if (!fitted.size) return;
  clearTimeout(refitT);
  refitT = setTimeout(() => refit(false), 150);
}

// ── holes: real punched holes. Cuts every `.punch` in `el` out of its paper (a .slip's ::before, or el's own mask) ──
// const h = holes(slip); h.open(i, true|false, animate) · h.layout() (call on resize; done for you on "resize")
// Every hole starts closed; an open one has radius R.
const holed = new Set();
const R = 4;
export function holes(el) {
  const punches = [...el.querySelectorAll(".punch")];
  const st = punches.map(() => ({ r: 0, x: 0, y: 0, raf: 0 }));
  let w = 0, h = 0;
  const own = !el.classList.contains("slip");
  el.classList.add("is-holed");
  const write = () => {
    let d = `M0 0H${w}V${h}H0Z`;
    for (const s of st) {
      if (!(s.r > 0.05)) continue;
      const r = s.r.toFixed(2);
      d += `M${(s.x - s.r).toFixed(2)} ${s.y.toFixed(2)}a${r} ${r} 0 1 0 ${(2 * s.r).toFixed(2)} 0a${r} ${r} 0 1 0 ${(-2 * s.r).toFixed(2)} 0Z`;
    }
    const url = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}' viewBox='0 0 ${w} ${h}' preserveAspectRatio='none'><path fill-rule='evenodd' d='${d}'/></svg>`)}")`;
    if (own) { el.style.maskImage = url; el.style.webkitMaskImage = url; el.style.maskSize = "100% 100%"; el.style.maskRepeat = "no-repeat"; }
    else el.style.setProperty("--holes-img", url);
  };
  const ctl = {
    el,
    layout() {
      const b = el.getBoundingClientRect();
      w = Math.max(1, Math.round(b.width)); h = Math.max(1, Math.round(b.height));
      punches.forEach((p, i) => { const q = p.getBoundingClientRect(); st[i].x = q.left - b.left + q.width / 2; st[i].y = q.top - b.top + q.height / 2; });
      write();
    },
    // open (or close) hole i; animate: the hole opens in 120 ms
    open(i, on, animate = true) {
      const s = st[i];
      if (!s) return;
      const to = on ? R : 0;
      // each hole animates on its own (opening two at once never cancels the first)
      cancelAnimationFrame(s.raf);
      s.raf = 0;
      if (!animate || calm || mode === "poster") { s.r = to; write(); return; }
      const from = s.r, t0 = performance.now();
      const step = (t) => {
        const k = clamp((t - t0) / 120);
        s.r = from + (to - from) * ease.buoy(k);
        write();
        s.raf = k < 1 ? requestAnimationFrame(step) : 0;
      };
      s.raf = requestAnimationFrame(step);
    },
  };
  holed.add(ctl);
  ctl.layout();
  return ctl;
}
on("resize", () => { for (const h of holed) { if (!h.el.isConnected) holed.delete(h); else h.layout(); } });

// ── the session store (sessionStorage) and the preferences (localStorage), prefixed wend: ──────────────────────────
// (the storage is reached inside the try: merely naming it can throw where storage is blocked)
const keep = (area) => ({
  get(k) { try { return area().getItem(`wend:${k}`); } catch { return null; } },
  set(k, v) { try { if (v == null) area().removeItem(`wend:${k}`); else area().setItem(`wend:${k}`, String(v)); } catch {} },
});
export const store = keep(() => sessionStorage);
export const prefs = keep(() => localStorage);

// ── cabin sound: opt-in, synthesised (no files). Off by default; the timetable's switch turns it on. ─────────────
let ac = null;
const audio = () => (ac ||= new (window.AudioContext || window.webkitAudioContext)());
function tone(freq, t0, dur, gain, type = "sine") {
  const a = audio(), o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0, a.currentTime + t0);
  g.gain.linearRampToValueAtTime(gain, a.currentTime + t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + t0 + dur);
  o.connect(g).connect(a.destination);
  o.start(a.currentTime + t0); o.stop(a.currentTime + t0 + dur + 0.05);
}
export const sound = {
  get on() { return store.get("sound") === "on"; },
  set on(v) { store.set("sound", v ? "on" : null); if (v) audio().resume?.(); },
  // the PA's two-note chime
  chime() { if (!sound.on || calm) return; try { tone(659.25, 0, 0.9, 0.06); tone(523.25, 0.32, 1.2, 0.05); } catch {} },
  // a ticket punch: a short dry click
  punch() {
    if (!sound.on || calm) return;
    try {
      const a = audio(), n = Math.floor(a.sampleRate * 0.03), b = a.createBuffer(1, n, a.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 6);
      const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
      f.type = "bandpass"; f.frequency.value = 2400; f.Q.value = 1.2; g.gain.value = 0.5;
      s.buffer = b; s.connect(f).connect(g).connect(a.destination); s.start();
    } catch {}
  },
};
