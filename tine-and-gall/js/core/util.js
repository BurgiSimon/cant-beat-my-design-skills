// Small shared helpers and the house's facts (pigments, plates), so every module names things the same way.

export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const qs = (s, r = document) => r.querySelector(s);
export const qsa = (s, r = document) => Array.from(r.querySelectorAll(s));
export const pad = (n, w = 2) => String(Math.max(0, Math.round(n))).padStart(w, "0");
export const debounce = (fn, ms) => {
  let t;
  return (...a) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...a), ms);
  };
};
// a CSS clip-path for overlays drawn on the water (the rake, the ghost needle): the tray less every laid sheet. Under
// gl-live the bath paints the paper and the DOM card is transparent, so an overlay would otherwise cross its type.
export function waterClip(t, sheets) {
  let d = `M${t.x} ${t.y}h${t.w}v${t.h}h${-t.w}z`;
  for (const o of sheets) if (o.lay > 0.02) d += `M${o.x.toFixed(1)} ${o.y.toFixed(1)}h${o.w.toFixed(1)}v${o.h.toFixed(1)}h${(-o.w).toFixed(1)}z`;
  return `path(evenodd, "${d}")`;
}
export const raf2 = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// the comb marks that mono labels scramble from
export const COMB = "|¦‖≈~·";

export const store_ = {
  get(area, k) {
    try { return window[area].getItem(k); } catch { return null; }
  },
  set(area, k, v) {
    try { window[area].setItem(k, v); } catch { /* private mode: the visit simply forgets */ }
  },
};

// 01-09, index in the shader = number - 1
export const PIGMENTS = [
  { no: "01", name: "Bone", short: "Bone", hex: "#EEE6D2" },
  { no: "02", name: "Rose madder", short: "Rose", hex: "#C24A5E" },
  { no: "03", name: "Turkey red", short: "Turkey red", hex: "#A8322A" },
  { no: "04", name: "Indigo", short: "Indigo", hex: "#263A66" },
  { no: "05", name: "Prussian", short: "Prussian", hex: "#1E5272" },
  { no: "06", name: "Verdigris", short: "Verdigris", hex: "#4E8F7A" },
  { no: "07", name: "Yellow ochre", short: "Ochre", hex: "#C99A3E" },
  { no: "08", name: "Raw umber", short: "Umber", hex: "#6E5238" },
  { no: "09", name: "Lamp black", short: "Lamp black", hex: "#1D1C1A" },
];
export const pigmentByIndex = (i) => PIGMENTS[clamp(i | 0, 0, 8)];

export const ROMAN = ["0", "I", "II", "III", "IV", "V", "VI", "VII"];

// What each plate is, for captions, readouts, pins and the index. `drops` is a schedule of bursts
// [count, Tstart, Tend] used only when the engine cannot report its own count; `tEnd` is the plate's resting T.
export const PLATES = [
  { id: 0, sec: "cover", name: "Battal", kind: "stone", pigs: [1, 4, 7, 3], comb: "—", drops: [[170, 0, 0.5], [62, 0.3, 0.7], [240, 0.62, 1.42], [12, 1.36, 1.5]], tEnd: 1.7 },
  { id: 1, sec: "bath", name: "Suminagashi", kind: "floating ink", pigs: [4, 9], comb: "stylus", drops: [[42, 0, 1.0]], tEnd: 1.6 },
  { id: 2, sec: "throw", name: "Stone", kind: "spirit stone", light: true, pigs: [5, 2, 7, 1], comb: "—", drops: [[170, -0.36, -0.04], [252, 0, 0.5], [92, 0.55, 1.05], [16, 1.12, 1.26]], tEnd: 1.4 },
  { id: 3, sec: "comb", name: "Gelgit → Nonpareil", short: "Nonpareil", kind: "combed", pigs: [4, 1, 3, 7], comb: "12 mm · 6 mm", drops: [[72, -2, -1]], tEnd: 1.5 },
  { id: 4, sec: "hand", name: "Hatip + Lale", short: "Lale", kind: "needle", light: true, pigs: [6, 2, 1, 3], comb: "needle", drops: [[58, -2, -1], [12, 0.1, 0.5], [12, 0.6, 1.0]], tEnd: 1.5 },
  { id: 5, sec: "pull", name: "Spanish wave", kind: "moiré", pigs: [5, 7, 1], comb: "9 mm · wave", drops: [[64, -2, -1]], tEnd: 1.6 },
  { id: 6, sec: "edge", name: "Peacock", kind: "combed", pigs: [9, 6, 7, 2, 1], comb: "9 mm both ways", drops: [[70, -2, -1]], tEnd: 1.3 },
  { id: 7, sec: "order", name: "Your bath", kind: "commission", light: true, pigs: [5, 2, 7, 1], comb: "—", drops: [[96, 0, 2.4]], tEnd: 2.4 },
];
export const pigsLabel = (pigs) => pigs.map((p) => PIGMENTS[p - 1].no).join(" · ");
export function scheduledDrops(plate, T) {
  const p = PLATES[plate];
  if (!p) return 0;
  let n = 0;
  for (const [c, a, b] of p.drops) n += c * clamp((T - a) / (b - a || 1));
  return Math.round(n);
}

// A four-digit bath number from any string (stable for the same choices).
export function hash4(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return 1000 + ((h >>> 0) % 9000);
}

// The first Thursday at least `minDays` ahead.
export function pullDay(from = new Date(), minDays = 10) {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + minDays);
  while (d.getDay() !== 4) d.setDate(d.getDate() + 1);
  return d;
}
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const longDate = (d) => `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
export const hhmm = (d = new Date()) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

// Feature flags, read once at boot.
export const env = {
  calm: document.documentElement.classList.contains("calm"),
  coarse: matchMedia("(pointer: coarse)").matches,
  fine: matchMedia("(pointer: fine)").matches,
  get phone() {
    return innerWidth <= 720 || (matchMedia("(pointer: coarse)").matches && innerHeight <= 520);
  },
  params: new URLSearchParams(location.search),
};

// A thumbnail from a proof: the plate's heart (the central fraction f), drawn at about its own scale, so combed
// threads stay threads instead of aliasing into streaks when a whole tray is squeezed into a few dozen pixels.
export function cropInto(src, dst, f = 1) {
  const g = dst.getContext("2d");
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = "high";
  const a = dst.width / dst.height;
  let w = src.width * f;
  let h = w / a;
  if (h > src.height * f) {
    h = src.height * f;
    w = h * a;
  }
  g.drawImage(src, (src.width - w) / 2, (src.height - h) / 2, w, h, 0, 0, dst.width, dst.height);
}

// A deckled edge: the outline wanders by up to `amp` px, as torn paper does (seeded, so it never flickers).
export function deckle(el, seed = 7, { n = 36, amp = 1.5 } = {}) {
  let k = seed;
  const rnd = () => (k = (k * 16807) % 2147483647) / 2147483647;
  const j = () => (0.2 * amp + rnd() * amp).toFixed(2);
  const pc = (i) => ((i / n) * 100).toFixed(2);
  const pts = [];
  for (let i = 0; i <= n; i++) pts.push(`${pc(i)}% ${j()}px`);
  for (let i = 1; i <= n; i++) pts.push(`calc(100% - ${j()}px) ${pc(i)}%`);
  for (let i = n - 1; i >= 0; i--) pts.push(`${pc(i)}% calc(100% - ${j()}px)`);
  for (let i = n - 1; i >= 1; i--) pts.push(`${j()}px ${pc(i)}%`);
  el.style.clipPath = `polygon(${pts.join(",")})`;
}

// Arriving at a section by a jump: its heading takes focus (without a second scroll) and the URL names it.
export function arrive(sec) {
  if (!sec) return;
  const focus = sec.querySelector("h1, h2") || sec;
  if (!focus.hasAttribute("tabindex")) focus.setAttribute("tabindex", "-1");
  focus.focus({ preventScroll: true });
  if (location.hash !== `#${sec.id}`) history.replaceState(null, "", `#${sec.id}`);
}

// Visible-or-not for elements that only matter while on screen.
export function inView(el, margin = 0) {
  const r = el.getBoundingClientRect();
  return r.bottom > -margin && r.top < innerHeight + margin;
}
