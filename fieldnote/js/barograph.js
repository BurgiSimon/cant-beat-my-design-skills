// p. 052 — "Barograph", by Ruth Abernethy. One week on the moor (Monday 9 to Sunday 15 November 2026) as the Old
// Station's barograph drew it, and Fig. 1: the week's chart drawn again by the scroll. The chart is ruled as a real one
// is: days and hours across, hectopascals up, and the hour lines curved, because the pen swings on an arm about a
// pivot (the pen here follows that very arc). A violet line (barograph ink), shaking in the gale as a real pen does;
// the arm and its nib; an aneroid dial whose needle follows the pressure under the pen, with the set hand left where it
// was on Monday; a readout with rolling digits and the tendency over three hours; Ruth's notes, pinned to the line as
// the pen passes them. Point at the chart to read it anywhere; the strip under it sets the pen from the keyboard.
// On a tall screen the figure stands still (CSS sticky) while the scroll turns the drum; on a short one the drum turns
// as the figure goes by. Under reduced motion it is all drawn, the notes are up and the needle is at the week's end.
// The margin notes of the excerpt are set beside the lines that call them (the spread).
import { $, $$, calm, fine, gsap, ScrollTrigger, loop, loopWhileVisible, onScreen, on, emit, sound, clamp, lerp, map, damp, rnd, lenis } from "./core.js";

const NS = "http://www.w3.org/2000/svg";
const HEADER = 72;
const P0 = 960; // the chart's printed range, hPa
const P1 = 1040;
const INHG = 33.8639; // hPa in an inch of mercury
const DAY = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const DAY_LONG = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const DATE = [9, 10, 11, 12, 13, 14, 15];
const SET = 1017.5; // where the set hand was left on Monday morning, when the chart went on
const MINUS = "−";
const NB = "\u00a0"; // a figure and its unit, a date and its month, never part at the end of a line
// The page is being printed: layouts measured for the screen stand as they are (the printout's pages are counted
// before scripts see its width, so nothing may change height now)
const printing = matchMedia("print");

// <week>
const HOURS = 168;
const START = 8; // the chart went on at 08:00 on Monday: the paper is ruled from midnight, the line starts here
// the week, as the pen drew it: hour of the week (Mon 00:00 = 0) and hPa, read off the chart at the hours that matter
const ANCHORS = [
  [START, 1017.5], [12, 1016.9], [18, 1016.0], [24, 1015.0],
  [30, 1013.1], [36, 1009.0], [41, 1004.4], [46, 998.0], [49, 990.6], [51 + 40 / 60, 978.0],
  [54, 980.4], [57, 985.4], [60, 990.0], [66, 996.3], [72, 1001.0],
  [78, 1004.1], [84, 1006.2], [90, 1007.1], [96, 1008.0],
  [102, 1011.1], [108, 1014.0], [114, 1016.3], [120, 1018.4],
  [126, 1020.3], [132, 1022.0], [138, 1023.3], [144, 1024.5],
  [150, 1025.4], [156, 1026.0], [162, 1026.3], [168, 1026.2],
];
const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
// the atmosphere's own tide: twice a day, highest near ten in the morning and ten at night
const tide = (h) => 0.3 * Math.cos((2 * Math.PI * (h - 10)) / 12);
// a little weather in the weather: slow wobble, quieter under the high at the week's end
const knot = (i) => rnd(i * 13 + 5) * 2 - 1;
const wobble = (h) => {
  const s = h / 2.2;
  const i = Math.floor(s);
  const f = s - i;
  const v = knot(i) + (knot(i + 1) - knot(i)) * f * f * (3 - 2 * f);
  return v * (0.24 - 0.16 * smoothstep(118, 140, h));
};
// Thursday's showers: each one a little step up in the line, a sharp rise and a slower settling
const SHOWERS = [[80.6, 0.55], [83.4, 0.8], [86.2, 0.95], [89.1, 0.6], [92.5, 0.4]];
const showers = (h) => {
  let v = 0;
  for (const [c, a] of SHOWERS) {
    const d = h - c;
    v += d < 0 ? a * Math.exp(-(d * d) / 0.08) : a * Math.exp(-d / 0.9);
  }
  return v;
};
// (held still right at the low, so the line turns where it was read: 03:40)
const extra = (h) => (tide(h) + wobble(h) + showers(h)) * (1 - Math.exp(-(((h - 51 - 40 / 60) / 1.4) ** 2)));
// how hard the gusts shake the pen: the gale, Tuesday night to Wednesday's dinner time; a little in Thursday's showers
const gale = (h) => smoothstep(43.5, 49.5, h) * (1 - smoothstep(57, 65, h)) + 0.25 * smoothstep(79.5, 81, h) * (1 - smoothstep(91, 93.5, h));
function monotone(pts) {
  const n = pts.length;
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1] - extra(p[0])); // so the anchors are read exactly once the extras go back on
  const d = [];
  const m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d[i] = (ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]);
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) {
      m[i] = m[i + 1] = 0;
      continue;
    }
    const a = m[i] / d[i];
    const b = m[i + 1] / d[i];
    const s = a * a + b * b;
    if (s > 9) {
      const t = 3 / Math.sqrt(s);
      m[i] = t * a * d[i];
      m[i + 1] = t * b * d[i];
    }
  }
  return (x) => {
    let lo = 0;
    let hi = n - 2;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (xs[mid] <= x) lo = mid;
      else hi = mid - 1;
    }
    const i = lo;
    const w = xs[i + 1] - xs[i];
    const t = Math.min(1, Math.max(0, (x - xs[i]) / w));
    const t2 = t * t;
    const t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * w * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * w * m[i + 1];
  };
}
const curve = monotone(ANCHORS);
/** The pressure under the pen at hour h of the week, as the reader reads the middle of the line (hPa). */
const pressure = (h) => {
  const x = Math.min(HOURS, Math.max(START, h));
  return curve(x) + extra(x);
};
/** The line itself: what the pen drew, shaking in the gusts (h, hPa), finer where it shakes. */
function trace() {
  const out = [];
  let i = 0;
  for (let h = START; h <= HOURS + 1e-9; ) {
    const g = gale(h);
    const shake = g > 0.02 ? g * ((rnd(i * 7 + 3) * 2 - 1) * 0.62 + (i % 2 ? 0.38 : -0.38)) * 0.95 : 0;
    out.push([h, pressure(h) + shake]);
    h += g > 0.02 ? 0.1 : 0.25;
    i++;
  }
  return out;
}
// </week>

// ── reading the week ──────────────────────────────────────────────────────────────────────────────────────────────
/** Day, hours and minutes at hour h of the week, to ten minutes (the end of the week is Sunday 24:00). */
function when(h) {
  const m = Math.round(clamp(h, 0, HOURS) * 6) * 10;
  let d = Math.floor(m / 1440);
  let mm = m - d * 1440;
  if (d > 6) {
    d = 6;
    mm = 1440;
  }
  return { d, hh: Math.floor(mm / 60), mi: mm % 60 };
}
const two = (n) => String(n).padStart(2, "0");
const signed = (v) => (Math.abs(v) < 0.05 ? "0.0" : (v > 0 ? "+" : MINUS) + Math.abs(v).toFixed(1));
/** The tendency over the last three hours, in an observer's words (the Met Office's): steady under 0.1 hPa in three
 *  hours; rising or falling slowly to 1.5; rising or falling to 3.5; quickly to 6; very rapidly beyond that. */
function tendency(h) {
  const a = Math.max(START, h - 3);
  const d = h - a > 0.5 ? ((pressure(h) - pressure(a)) * 3) / (h - a) : (pressure(h + 0.5) - pressure(h)) * 6;
  const r = Math.round(Math.abs(d) * 10) / 10;
  const word = r < 0.1 ? "Steady" : `${d < 0 ? "Falling" : "Rising"}${r <= 1.5 ? " slowly" : r <= 3.5 ? "" : r <= 6 ? " quickly" : " very rapidly"}`;
  return { d, word };
}
function sentence(h) {
  const w = when(h);
  const p = pressure(h);
  return `${DAY_LONG[w.d]} ${DATE[w.d]}${NB}November, ${two(w.hh)}:${two(w.mi)}: ${p.toFixed(1)}${NB}hPa, ${tendency(h).word.toLowerCase()}`;
}

const svgEl = (name, attrs = {}, parent) => {
  const el = document.createElementNS(NS, name);
  for (const k in attrs) el.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(el);
  return el;
};
const f1 = (v) => (Math.round(v * 10) / 10).toString();

export default function init(root) {
  const run = $("[data-baro-run]", root);
  const stage = $("[data-baro-stage]", root);
  const plate = $("[data-baro-plate]", root);
  const svg = $("[data-baro-chart]", root);
  const input = $("[data-baro-input]", root);
  const notesList = $("[data-baro-notes]", root);
  sidenotes(root);
  daySparks(root);
  if (!run || !stage || !plate || !svg || !input || !notesList) return;

  const samples = trace();
  const notes = $$(".barograph__note", notesList).map((el, i) => {
    const [ah, ap, side] = (el.dataset.at || "").split(/\s+/);
    return { el, i, h: parseFloat(el.dataset.h) || 0, ah: parseFloat(ah), ap: parseFloat(ap), side: side || "l", on: false };
  });
  root.classList.add("is-live");

  const fig = chart(svg, plate, samples, notes, root);
  const read = readout(root);
  const dial = gauge(root);
  const status = $("[data-baro-status]", root);
  const hint = $("[data-baro-hint]", root);
  const track = $("[data-baro-track]", root);
  const scratch = penSound(run);

  // ── the state: the hour the scroll (or the strip) asks for, and the hour the pen is at ──
  let target = calm ? HOURS : START;
  let shown = target;
  let mode = calm ? "still" : "free"; // "run": sticky, scrubbed; "pass": the figure going by; "free": the strip only
  let st = null;
  let hold = -1;
  let holdUntil = 0;
  let manual = false;
  let manualAt = 0;
  let dragging = false;
  let lastInt = -1;

  // a gust of the page's wind: the pen shivers with it, as it does when a gust leans on the house (set up below)
  let gustAt = -1;
  let gustK = 0;
  const shiver = (t) => {
    if (gustAt < 0) return 0;
    const u = (performance.now() - gustAt) / 900; // over in under a second
    if (u >= 1) {
      gustAt = -1;
      return 0;
    }
    const env = Math.min(1, u / 0.05) * Math.pow(1 - u, 2.4); // at once, then easing out
    return gustK * env * 0.8 * (Math.sin(t * 47) * 0.6 + Math.sin(t * 73 + 1.3) * 0.4);
  };

  const progOf = (h) => map(h, START, HOURS, 0.04, 0.96);
  const hourOf = (p) => clamp(map(p, 0.04, 0.96, START, HOURS), START, HOURS);

  const render = (t = 0, dt = 0) => {
    const g = gale(shown);
    // a gale shakes the pen and the needle even when the drum is still; a calm day leaves them be
    const gust = 0.55 + 0.45 * Math.sin(t * 1.3) * Math.sin(t * 0.71 + 2);
    const shake = calm ? 0 : g * gust * (Math.sin(t * 37) * 0.5 + Math.sin(t * 61 + 1.7) * 0.3 + Math.sin(t * 23 + 0.4) * 0.2) * 0.9;
    fig.draw(shown, shake + shiver(t));
    const p = pressure(shown);
    read.set(shown, p + shake * 0.35, dt);
    dial.set(p + shake, dt);
    if (track) track.style.setProperty("--p", ((shown - START) / (HOURS - START)).toFixed(4));
    const n = Math.round(shown);
    if (n !== lastInt) {
      lastInt = n;
      if (!dragging && hold < 0) input.value = String(n);
      input.setAttribute("aria-valuetext", sentence(+input.value));
    }
    if (hint) root.classList.toggle("is-drawing", shown > START + 0.4);
    scratch.set(shown, g);
  };

  // ── the strip: sets the pen (on a tall screen, by turning the scroll to that hour, so the two always agree) ──
  let say = 0;
  const announce = () => {
    clearTimeout(say);
    say = setTimeout(() => status && (status.textContent = sentence(+input.value)), 260);
  };
  const setHour = (h) => {
    h = clamp(h, START, HOURS);
    input.setAttribute("aria-valuetext", sentence(h));
    announce();
    if (calm) {
      target = shown = h;
      render();
      return;
    }
    target = h;
    if (mode === "run" && st) {
      hold = h;
      holdUntil = performance.now() + 1400;
      const y = st.start + progOf(h) * (st.end - st.start);
      emit("scroll:jump"); // the strip moves the page for the reader: the masthead stays as it is on the way
      if (lenis) lenis.scrollTo(y, { duration: clamp(0.5 + Math.abs(shown - h) / 60, 0.5, 1.4) });
      else window.scrollTo({ top: y, behavior: "instant" });
    } else {
      manual = true;
      manualAt = st ? st.progress : 0;
    }
  };
  input.addEventListener("input", () => setHour(+input.value));
  input.addEventListener("keydown", (e) => {
    if (e.key !== "PageUp" && e.key !== "PageDown") return;
    e.preventDefault();
    const v = clamp(+input.value + (e.key === "PageUp" ? 24 : -24), START, HOURS);
    input.value = String(v);
    setHour(v);
  });
  input.addEventListener("pointerdown", () => (dragging = true));
  addEventListener("pointerup", () => (dragging = false));
  addEventListener("pointercancel", () => (dragging = false));
  input.addEventListener("blur", () => (lastInt = -1));

  const scrolled = (progress) => {
    if (hold >= 0) {
      if (performance.now() < holdUntil && Math.abs(hourOf(progress) - hold) > 0.6) return;
      hold = -1;
    }
    if (manual) {
      if (Math.abs(progress - manualAt) < 0.03) return;
      manual = false;
    }
    target = hourOf(progress);
  };

  // ── read the chart anywhere: a crosshair along the hour's own curve ──
  fig.reader(() => shown);

  // ── tap the glass: the dial is a button. The needle kicks the way the last three hours went, and the reading is said
  function glass() {
    const svgDial = $(".barograph__dial", root);
    if (!svgDial || svgDial.parentElement.matches("button")) return;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "barograph__glass";
    btn.dataset.cursor = "Tap";
    btn.setAttribute("aria-label", "Tap the barometer’s glass");
    svgDial.replaceWith(btn);
    btn.appendChild(svgDial);
    btn.addEventListener("click", () => {
      const td = tendency(shown);
      const r = Math.round(Math.abs(td.d) * 10) / 10;
      const jump = r < 0.1 ? (rnd(Math.round(performance.now())) < 0.5 ? -0.1 : 0.1) : Math.sign(td.d) * clamp(0.3 + r * 0.03, 0.3, 0.6);
      dial.kick(jump);
      scratch.tick();
      clearTimeout(say);
      if (status) {
        status.textContent = "";
        say = setTimeout(() => (status.textContent = `You tap the glass, and the needle says: ${td.word.toLowerCase()}.`), 60);
      }
    });
  }

  if (calm) {
    fig.ready();
    render();
    glass();
    return;
  }

  // ── the drum turns with the scroll ──
  if (gsap && ScrollTrigger) {
    const mm = gsap.matchMedia();
    // (a printout keeps the mode the screen had: it is set flat by the print styles, whatever its height)
    mm.add({ tall: "(min-height: 560px), print", short: "not print and (max-height: 559.98px)" }, (ctx) => {
      mode = ctx.conditions.tall ? "run" : "pass";
      st = ScrollTrigger.create(
        mode === "run"
          ? { trigger: run, start: `top ${HEADER}px`, end: "bottom bottom", invalidateOnRefresh: true, onUpdate: (s) => scrolled(s.progress) }
          : { trigger: plate, start: "top 82%", end: "bottom 30%", invalidateOnRefresh: true, onUpdate: (s) => scrolled(s.progress) },
      );
      scrolled(st.progress);
      shown = target;
      return () => {
        st = null;
        mode = "free";
      };
    });
  } else {
    mode = "free";
  }

  fig.ready();
  render();
  glass();

  // ── a gust: only while the chart is on screen, never under reduced motion (nothing is sent then) ──
  let plateOn = false;
  onScreen(plate, (v) => (plateOn = v), "0px");
  on("wind:gust", ({ strength = 0.6 } = {}) => {
    if (!plateOn || document.hidden) return;
    gustAt = performance.now();
    gustK = clamp(strength, 0.3, 1);
  });

  // ── print: the dial and the readout come to rest at the week's end, beside the still of the whole week; the screen
  //    has them back as they were afterwards ──
  let onScreenAt = null;
  addEventListener("beforeprint", () => {
    if (onScreenAt == null) onScreenAt = shown;
    shown = HOURS;
    render(0, 0);
  });
  addEventListener("afterprint", () => {
    if (onScreenAt == null) return;
    shown = onScreenAt;
    onScreenAt = null;
    render(0, 0);
  });

  loopWhileVisible(run, (t, dt) => {
    if (!st && !manual && !ScrollTrigger) {
      // no ScrollTrigger: read the scroll ourselves
      const r = run.getBoundingClientRect();
      const span = r.height - (innerHeight - HEADER);
      target = span > 40 ? hourOf((HEADER - r.top) / span) : hourOf(map(r.top, innerHeight * 0.8, -r.height * 0.4, 0, 1));
    }
    const before = shown;
    shown = damp(shown, target, mode === "run" ? 6.5 : 4, dt);
    if (Math.abs(shown - target) < 0.002) shown = target;
    render(t, dt);
    fig.speed(Math.abs(shown - before) / Math.max(dt, 1e-3));
  });
}

// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
// Fig. 1: the chart, the line, the pen on its arm, the notes, and the reader's crosshair (SVG, sized to its box).
function chart(svg, plate, samples, notes, root) {
  const pins = $("[data-baro-pins]", root);
  const slot = $("[data-baro-slot]", root);
  const list = $("[data-baro-notes]", root);
  const tag = $("[data-baro-tag]", root);
  const scrub = $(".barograph__scrub", root);
  const hs = samples.map((s) => s[0]);
  let g = null;
  let pts = [];
  let cum = [];
  let total = 0;
  let el = {};
  let days = [];
  let lastDay = -1;
  let compact = false;
  let built = false;
  let lastH = -1;
  let lastShake = 0;
  let cross = null; // { x, y } the reader is pointing at
  let shownNow = () => HOURS;

  const index = (h) => {
    let lo = 0;
    let hi = hs.length - 2;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (hs[mid] <= h) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  };

  function geometry(w, h) {
    const narrow = w < 620;
    const L = narrow ? 38 : 50;
    const Rg = narrow ? 10 : 44;
    const T = narrow ? 26 : 34;
    const B = narrow ? 20 : 26;
    const y0 = T;
    const y1 = h - B;
    const ch = y1 - y0;
    const yc = y1 - ((1000 - P0) / (P1 - P0)) * ch; // the arm's pivot is level with 1000 hPa
    const R = ch * 1.32; // the arm, pivot to nib
    const bow = (y) => R - Math.sqrt(Math.max(0, R * R - (y - yc) * (y - yc)));
    const x0 = L;
    const x1 = w - Rg - Math.max(bow(y0), bow(y1));
    const xOf = (hr) => x0 + (hr / HOURS) * (x1 - x0);
    const yOf = (p) => y1 - ((p - P0) / (P1 - P0)) * ch;
    const pOf = (y) => P0 + ((y1 - y) / ch) * (P1 - P0);
    const pt = (hr, p) => {
      const y = yOf(p);
      return [xOf(hr) + bow(y), y];
    };
    const hourAt = (x, y) => ((x - bow(y) - x0) / (x1 - x0)) * HOURS;
    const arc = (hr) => `M${f1(xOf(hr) + bow(y0))} ${f1(y0)}A${f1(R)} ${f1(R)} 0 0 0 ${f1(xOf(hr) + bow(y1))} ${f1(y1)}`;
    return { w, h, narrow, x0, x1, y0, y1, yc, R, bow, xOf, yOf, pOf, pt, hourAt, arc, pxPerHpa: ch / (P1 - P0), pxPerHour: (x1 - x0) / HOURS };
  }

  function build() {
    const w = Math.round(plate.clientWidth);
    const h = Math.round(plate.clientHeight);
    if (w < 40 || h < 40) return false;
    if (g && g.w === w && g.h === h) return true;
    g = geometry(w, h);
    // the strip under the chart lines up with the chart's own week
    scrub?.style.setProperty("--x0", `${f1(g.x0)}px`);
    scrub?.style.setProperty("--xr", `${f1(w - g.x1)}px`);
    scrub?.style.setProperty("--xs", `${f1(g.xOf(START))}px`); // the pen's strip starts where the chart went on
    scrub?.style.setProperty("--s0", `${f1(((g.xOf(START) - g.x0) / (g.x1 - g.x0)) * 100)}%`);
    svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    svg.setAttribute("width", w);
    svg.setAttribute("height", h);
    svg.replaceChildren();

    // the ruling: hectopascals every 2 (every 10 heavier), hours every 2 (noon and midnight heavier)
    let minor = "";
    let mid = "";
    let major = "";
    for (let p = P0; p <= P1; p += 2) {
      const y = g.yOf(p);
      const seg = `M${f1(g.xOf(0) + g.bow(y))} ${f1(y)}H${f1(g.xOf(HOURS) + g.bow(y))}`;
      if (p % 10 === 0) mid += seg;
      else minor += seg;
    }
    const step = g.pxPerHour * 2 < 5 ? 6 : 2;
    for (let hr = 0; hr <= HOURS; hr += step) {
      if (hr % 24 === 0) major += g.arc(hr);
      else if (hr % 12 === 0) mid += g.arc(hr);
      else minor += g.arc(hr);
    }
    const grid = svgEl("g", { class: "barograph__grid" }, svg);
    svgEl("path", { class: "g-minor", d: minor }, grid);
    svgEl("path", { class: "g-mid", d: mid }, grid);
    svgEl("path", { class: "g-major", d: major }, grid);
    // the frame's own edges: the first and last hour of the week, and the top and bottom rules
    svgEl("path", { class: "g-edge", d: `M${f1(g.xOf(0) + g.bow(g.y0))} ${f1(g.y0)}H${f1(g.xOf(HOURS) + g.bow(g.y0))}M${f1(g.xOf(0) + g.bow(g.y1))} ${f1(g.y1)}H${f1(g.xOf(HOURS) + g.bow(g.y1))}` }, grid);

    // the printed labels: days along the top, hours along the foot, hPa on the left, inches on the right
    const lab = svgEl("g", { class: "barograph__labels" }, svg);
    days = [];
    for (let d = 0; d < 7; d++) {
      const x = g.xOf(d * 24 + 12) + g.bow(g.y0);
      const t = svgEl("text", { x: f1(x), y: f1(g.y0 - (g.narrow ? 9 : 12)), class: "l-day" }, lab);
      t.textContent = g.narrow ? DAY[d].slice(0, 1) + " " + DATE[d] : `${DAY[d]} ${DATE[d]}`;
      days.push(t);
    }
    for (let d = 0; d < 7; d++) {
      for (const hr of g.narrow ? [12] : g.pxPerHour * 6 > 22 ? [6, 12, 18] : [12]) {
        const x = g.xOf(d * 24 + hr) + g.bow(g.y1);
        const t = svgEl("text", { x: f1(x), y: f1(g.y1 + (g.narrow ? 13 : 16)), class: "l-hour" }, lab);
        t.textContent = hr === 12 ? "Noon" : two(hr);
        if (g.narrow) t.textContent = "12";
      }
    }
    const every = g.narrow || g.pxPerHpa * 10 < 26 ? 20 : 10;
    for (let p = P0; p <= P1; p += every) {
      const y = g.yOf(p);
      const t = svgEl("text", { x: f1(g.xOf(0) + g.bow(y) - 8), y: f1(y), class: "l-hpa" }, lab);
      t.textContent = p;
    }
    const u = svgEl("text", { x: f1(g.x0 - 8), y: f1(g.y0 - (g.narrow ? 9 : 12)), class: "l-unit" }, lab);
    u.textContent = "hPa";
    if (!g.narrow) {
      let ticks = "";
      for (const inch of [28.5, 29, 29.5, 30, 30.5]) {
        const y = g.yOf(inch * INHG);
        const x = g.xOf(HOURS) + g.bow(y);
        ticks += `M${f1(x)} ${f1(y)}h5`;
        const t = svgEl("text", { x: f1(x + 9), y: f1(y), class: "l-in" }, lab);
        t.textContent = inch.toFixed(1);
      }
      svgEl("path", { class: "g-in", d: ticks }, lab);
      const ui = svgEl("text", { x: f1(g.xOf(HOURS) + g.bow(g.y0) + 9), y: f1(g.y0 - 12), class: "l-in l-unit-in" }, lab);
      ui.textContent = "in";
    } else {
      // a narrow chart keeps the inches too, as the caption says, in the margin it has: the two whole inches, in one
      // column just clear of the week's last hour (inside the chart's own width), and the unit over it
      const ins = [29, 30].map((inch) => {
        const y = g.yOf(inch * INHG);
        return { inch, y, x: g.xOf(HOURS) + g.bow(y) };
      });
      const t = ins.map(({ inch, y }) => {
        const el = svgEl("text", { y: f1(y), class: "l-in" }, lab);
        el.textContent = inch.toFixed(1);
        return el;
      });
      const wide = Math.max(...t.map((el) => el.getComputedTextLength()));
      const edge = Math.max(...ins.map((i) => i.x));
      const col = Math.max(edge + 4, Math.min(edge + 7, g.w - 2 - wide));
      t.forEach((el) => el.setAttribute("x", f1(col)));
      svgEl("path", { class: "g-in", d: ins.map(({ x, y }) => `M${f1(x)} ${f1(y)}h${f1(Math.min(4, col - x - 2))}`).join("") }, lab);
      const ui = svgEl("text", { x: f1(col), y: f1(ins[1].y - 14), class: "l-in l-unit-in" }, lab);
      ui.textContent = "in";
    }

    // the line: what the pen drew. Its points, and how far along it each one is
    pts = samples.map(([hr, p]) => g.pt(hr, p));
    cum = new Array(pts.length);
    cum[0] = 0;
    let d = `M${f1(pts[0][0])} ${f1(pts[0][1])}`;
    for (let i = 1; i < pts.length; i++) {
      cum[i] = cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      d += `L${f1(pts[i][0])} ${f1(pts[i][1])}`;
    }
    total = cum[cum.length - 1];
    const ink = svgEl("g", { class: "barograph__ink" }, svg);
    el.bleed = svgEl("path", { class: "t-bleed", d }, ink);
    el.line = svgEl("path", { class: "t-line", d }, ink);
    for (const p of [el.bleed, el.line]) {
      p.style.strokeDasharray = `${total.toFixed(1)} ${(total + 10).toFixed(1)}`;
      p.style.strokeDashoffset = calm ? "0" : total.toFixed(1);
    }

    // Ruth's pins: a dot on the line and a hairline to her note
    const pinG = svgEl("g", { class: "barograph__pinmarks" }, svg);
    for (const n of notes) {
      const [x, y] = g.pt(n.h, pressure(n.h));
      n.x = x;
      n.y = y;
      n.lead = svgEl("path", { class: "p-lead" }, pinG);
      n.dot = svgEl("circle", { class: "p-dot", cx: f1(x), cy: f1(y), r: "3" }, pinG);
      // in a trough the number hangs below the dot, clear of the line
      const trough = pressure(n.h) < pressure(n.h - 2) && pressure(n.h) < pressure(n.h + 2);
      n.num = svgEl("text", { class: "p-num", x: f1(x), y: f1(trough ? y + 18 : y - 9) }, pinG);
      n.num.textContent = n.i + 1;
    }

    // the reader's crosshair
    const cr = svgEl("g", { class: "barograph__cross" }, svg);
    el.cArc = svgEl("path", { class: "c-arc" }, cr);
    el.cLine = svgEl("path", { class: "c-line" }, cr);
    el.cDot = svgEl("circle", { class: "c-dot", r: "4" }, cr);

    // the pen: a steel rod from its pivot (off to the right, as on the instrument), its shadow on the paper, and at its
    // end the nib, a little V of a reservoir holding the violet ink
    const pen = svgEl("g", { class: "barograph__pen" }, svg);
    el.shadow = svgEl("line", { class: "pen-shadow" }, pen);
    el.hubShadow = svgEl("circle", { class: "pen-shadow-hub", r: "7" }, pen);
    el.arm = svgEl("line", { class: "pen-arm" }, pen);
    el.armHi = svgEl("line", { class: "pen-arm-hi" }, pen);
    el.pivot = svgEl("g", { class: "pen-pivot" }, pen);
    svgEl("circle", { class: "pen-hub", r: "6.5" }, el.pivot);
    svgEl("circle", { class: "pen-screw", r: "2" }, el.pivot);
    el.nib = svgEl("g", { class: "pen-nib" }, pen);
    svgEl("path", { class: "pen-cup", d: "M0 0L10 -3.6L10 3.6Z" }, el.nib);
    svgEl("path", { class: "pen-cup-edge", d: "M10 -3.6L0 0L10 3.6" }, el.nib);
    el.tip = svgEl("circle", { class: "pen-tip", r: "1.5" }, pen);

    layoutNotes();
    built = true;
    lastH = -1;
    lastDay = -1;
    return true;
  }

  // ── the notes: on the chart where there is room for all of them, else in a slot under it ──
  function layoutNotes() {
    const room = g.w >= 640 && !g.narrow;
    let ok = room;
    if (room) {
      pins.appendChild(list);
      list.classList.add("is-pinned");
      list.classList.remove("is-slot", "is-list");
      const rects = [];
      for (const n of notes) {
        const [ax, ay] = g.pt(n.ah, n.ap);
        const w = n.el.offsetWidth;
        const h = n.el.offsetHeight;
        let x = n.side === "r" ? ax - w : ax;
        let y = ay;
        x = clamp(x, 4, g.w - w - 4);
        y = clamp(y, 4, g.h - h - 4);
        n.el.style.setProperty("--x", `${x.toFixed(1)}px`);
        n.el.style.setProperty("--y", `${y.toFixed(1)}px`);
        n.el.style.setProperty("--r", `${((rnd(n.i * 3 + 1) - 0.5) * 1.6).toFixed(2)}deg`);
        const r = { x, y, w, h };
        rects.push(r);
        // the hairline from the pin to the nearest point of the note
        const cx = clamp(n.x, x + 6, x + w - 6);
        const cy = n.y < y ? y : n.y > y + h ? y + h : n.y;
        const len = Math.hypot(cx - n.x, cy - n.y);
        if (len > 8) {
          const ux = (cx - n.x) / len;
          const uy = (cy - n.y) / len;
          n.lead.setAttribute("d", `M${f1(n.x + ux * 5)} ${f1(n.y + uy * 5)}L${f1(cx)} ${f1(cy)}`);
        } else n.lead.setAttribute("d", "");
        try {
          n.lead.style.setProperty("--len", Math.ceil(n.lead.getTotalLength() + 2));
        } catch {}
      }
      // room means: no note on another, and none on the line
      for (let i = 0; i < rects.length && ok; i++) {
        const a = rects[i];
        for (let j = i + 1; j < rects.length; j++) {
          const b = rects[j];
          if (a.x < b.x + b.w + 6 && b.x < a.x + a.w + 6 && a.y < b.y + b.h + 6 && b.y < a.y + a.h + 6) ok = false;
        }
        for (const [px, py] of pts) {
          if (px > a.x - 3 && px < a.x + a.w + 3 && py > a.y - 4 && py < a.y + a.h + 4) {
            ok = false;
            break;
          }
        }
      }
    }
    compact = !ok;
    root.classList.toggle("is-compact", compact);
    if (compact) {
      slot.appendChild(list);
      list.classList.remove("is-pinned");
      // under reduced motion a phone shows them all, as a list; otherwise the note the pen last passed
      list.classList.toggle("is-list", calm);
      list.classList.toggle("is-slot", !calm);
      for (const n of notes) n.lead.setAttribute("d", "");
    }
    for (const n of notes) n.on = !n.on; // force a refresh of every note's state
  }

  function draw(h, shake) {
    if (!built && !build()) return;
    const i = index(h);
    const a = hs[i];
    const b = hs[i + 1];
    const t = clamp((h - a) / (b - a), 0, 1);
    const x = lerp(pts[i][0], pts[i + 1][0], t);
    const y = lerp(pts[i][1], pts[i + 1][1], t);
    const changed = Math.abs(h - lastH) > 1e-4 || Math.abs(shake - lastShake) > 1e-3;
    if (!changed) return;
    lastShake = shake;
    if (Math.abs(h - lastH) > 1e-4) {
      lastH = h;
      if (!calm) {
        const len = lerp(cum[i], cum[i + 1], t);
        const off = (total - len).toFixed(1);
        el.line.style.strokeDashoffset = off;
        el.bleed.style.strokeDashoffset = off;
      }
      // the day under the pen is printed in ink, the rest in grey
      const day = Math.min(6, Math.floor(h / 24));
      if (day !== lastDay) {
        days.forEach((t, k) => t.classList.toggle("is-now", k === day));
        lastDay = day;
      }
      // the notes the pen has passed
      let current = -1;
      for (const n of notes) {
        const on = calm || h >= n.h - 0.02;
        if (on) current = n.i;
        if (on !== n.on) {
          n.on = on;
          n.el.classList.toggle("is-on", on);
          n.dot.classList.toggle("is-on", on);
          n.lead.classList.toggle("is-on", on);
          n.num.classList.toggle("is-on", on && compact);
        }
      }
      if (compact && !calm) {
        for (const n of notes) n.el.classList.toggle("is-current", n.i === current);
        slot.classList.toggle("is-empty", current < 0);
      }
    }
    // the pen: its nib on the line (shivering in a gale), its rod back to the pivot
    const ny = y - shake * g.pxPerHpa;
    const nx = x + (g.bow(ny) - g.bow(y));
    const px = g.xOf(h) + g.R;
    const py = g.yc;
    const len = Math.hypot(px - nx, py - ny) || 1;
    const ux = (px - nx) / len;
    const uy = (py - ny) / len;
    const bx = nx + ux * 9; // the rod starts at the back of the nib
    const by = ny + uy * 9;
    const line = (l, x1, y1, x2, y2) => {
      l.setAttribute("x1", f1(x1));
      l.setAttribute("y1", f1(y1));
      l.setAttribute("x2", f1(x2));
      l.setAttribute("y2", f1(y2));
    };
    line(el.arm, bx, by, px, py);
    // the light is from the upper left: a bright edge along the rod's top, a shadow down and to the right of it
    const hx = uy; // the rod's upper side (the pivot is always to the right, so this is up)
    const hy = -ux;
    line(el.armHi, bx + hx * 0.55, by + hy * 0.55, px + hx * 0.55, py + hy * 0.55);
    line(el.shadow, nx + 2, ny + 3.5, px + 2, py + 3.5);
    el.hubShadow.setAttribute("cx", f1(px + 2));
    el.hubShadow.setAttribute("cy", f1(py + 3.5));
    el.pivot.setAttribute("transform", `translate(${f1(px)} ${f1(py)})`);
    const ang = (Math.atan2(uy, ux) * 180) / Math.PI;
    el.nib.setAttribute("transform", `translate(${f1(nx)} ${f1(ny)}) rotate(${ang.toFixed(2)})`);
    el.tip.setAttribute("cx", f1(nx));
    el.tip.setAttribute("cy", f1(ny));
    if (cross) point(cross.x, cross.y);
  }

  // ── the reader's crosshair: the hour's own curve, the pressure's rule, and the reading on tape ──
  function point(x, y) {
    if (!g) return;
    if (x < g.x0 - 6 || x > g.xOf(HOURS) + g.bow(y) + 6 || y < g.y0 - 4 || y > g.y1 + 4) return hide();
    let h = clamp(g.hourAt(x, clamp(y, g.y0, g.y1)), 0, HOURS);
    h = Math.round(h * 6) / 6;
    const before = h < START;
    const drawn = !before && h <= shownNow() + 0.01;
    const p = pressure(h);
    const [px, py] = g.pt(h, p);
    el.cArc.setAttribute("d", g.arc(h));
    el.cLine.setAttribute("d", drawn ? `M${f1(g.xOf(0) + g.bow(py))} ${f1(py)}H${f1(g.xOf(HOURS) + g.bow(py))}` : "");
    el.cDot.setAttribute("cx", f1(px));
    el.cDot.setAttribute("cy", f1(py));
    svg.classList.toggle("is-reading", true);
    svg.classList.toggle("is-ahead", !drawn);
    const w = when(h);
    tag.textContent = `${DAY[w.d]}${NB}${DATE[w.d]} · ${two(w.hh)}:${two(w.mi)} · ${drawn ? p.toFixed(1) + NB + "hPa" : before ? "before the chart went on" : "not drawn yet"}`;
    const tw = tag.offsetWidth || 160;
    const ax = drawn ? px : x;
    const ay = drawn ? py : y;
    let tx = ax + 14;
    if (tx + tw > g.w - 4) tx = ax - 14 - tw;
    const ty = clamp(ay - 34, 2, g.h - 26);
    tag.style.transform = `translate(${f1(tx)}px, ${f1(ty)}px)`;
    tag.classList.add("is-on");
  }
  function hide() {
    svg.classList.remove("is-reading", "is-ahead");
    tag.classList.remove("is-on");
  }
  function reader(getShown) {
    shownNow = getShown;
    const local = (e) => {
      const r = plate.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    if (fine) {
      plate.addEventListener("pointermove", (e) => {
        if (e.pointerType !== "mouse" && e.pointerType !== "pen") return;
        cross = local(e);
        point(cross.x, cross.y);
      });
      plate.addEventListener("pointerleave", () => {
        cross = null;
        hide();
      });
    }
    // a tap reads the chart too, for a while
    let off = 0;
    plate.addEventListener("click", (e) => {
      if (fine && e.pointerType === "mouse") return;
      cross = local(e);
      point(cross.x, cross.y);
      clearTimeout(off);
      off = setTimeout(() => {
        cross = null;
        hide();
      }, 2600);
    });
  }

  let speed = 0;
  const ro = new ResizeObserver(() => {
    if (printing.matches) return;
    const w = Math.round(plate.clientWidth);
    const h = Math.round(plate.clientHeight);
    if (g && Math.abs(g.w - w) < 1 && Math.abs(g.h - h) < 1) return;
    built = false;
    const hNow = lastH < 0 ? shownNow() : lastH;
    if (build()) draw(hNow, 0);
  });
  ro.observe(plate);
  document.fonts?.ready.then(() => {
    if (!g) return;
    const hNow = lastH;
    layoutNotes();
    lastH = -1;
    if (hNow >= 0) draw(hNow, 0);
  });

  return {
    draw,
    reader,
    ready: () => build(),
    speed: (v) => (speed = v),
  };
}

// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
// The readout: day and time on little reels, the pressure on an odometer (its tenths roll as the pen moves; the
// figures to the left turn over only as the one to their right passes 9), the tendency with its last three hours.
function readout(root) {
  const num = $("[data-baro-num]", root);
  const time = $("[data-baro-time]", root);
  const day = $("[data-baro-day]", root);
  let moving = false; // the pen, this frame
  const dayLine = ticker(day, () => moving);
  const tend = $("[data-baro-tend]", root);
  const delta = $("[data-baro-delta]", root);
  const since = $("[data-baro-since]", root);
  const spark = $("[data-baro-spark]", root);

  const reel = (cells, cls = "") => {
    const r = document.createElement("span");
    r.className = `barograph__reel ${cls}`;
    const inner = document.createElement("span");
    inner.className = "barograph__reel-in";
    for (const c of cells) {
      const s = document.createElement("span");
      s.textContent = c;
      inner.appendChild(s);
    }
    r.appendChild(inner);
    return { r, inner };
  };
  const ten = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "0"];
  // the pressure: thousands, hundreds, tens, units . tenths. Under a thousand the thousands' column folds away (978.0,
  // as the table and every barometer write it), and opens again as its 1 rolls in
  const pr = [];
  let kCol = null;
  let kOpen = true;
  if (num) {
    const label = num.textContent;
    num.textContent = "";
    num.setAttribute("aria-label", `${label} hPa`);
    for (let k = 4; k >= 0; k--) {
      const rr = reel(ten, k === 4 ? "barograph__reel--k" : "");
      if (k === 0) {
        const dot = document.createElement("span");
        dot.className = "barograph__reel-dot";
        dot.textContent = ".";
        num.appendChild(dot);
      }
      num.appendChild(rr.r);
      pr[k] = rr.inner;
      if (k === 4) kCol = rr.r;
    }
  }
  $("[data-baro-read]", root)?.setAttribute("aria-hidden", "true"); // the strip's value text and the status say it in words
  const tr = [];
  if (time) {
    time.textContent = "";
    time.setAttribute("aria-hidden", "true");
    const add = (k) => {
      const rr = reel(ten.slice(0, 10), "barograph__reel--t");
      time.appendChild(rr.r);
      tr[k] = rr.inner;
    };
    add(0);
    add(1);
    const c = document.createElement("span");
    c.className = "barograph__colon";
    c.textContent = ":";
    time.appendChild(c);
    add(2);
    const z = document.createElement("span");
    z.textContent = "0";
    time.appendChild(z);
  }

  let pd = null; // the pressure on the counter (eases after the pen)
  let lastPos = [];
  let lastT = [];
  let lastDay = -1;
  let lastWord = "";
  let lastDelta = "";
  let lastSince = "";
  let lastSparkH = -1;

  let lastH = null;
  function set(h, p, dt) {
    moving = lastH != null && Math.abs(h - lastH) > 1e-3;
    lastH = h;
    pd = pd == null || calm || !dt ? p : damp(pd, p, 14, dt);
    // the odometer
    const v = Math.max(0, pd * 10);
    let lower = (v % 10 + 10) % 10;
    for (let k = 0; k <= 4; k++) {
      let pos;
      if (k === 0) {
        // a detent, as a counter's wheels have: each figure rests square and turns over in the middle of its tenth
        const i0 = Math.floor(lower);
        const fr = clamp((lower - i0 - 0.5) * 3 + 0.5, 0, 1);
        pos = lower = i0 + fr * fr * (3 - 2 * fr);
      } else {
        const d = Math.floor(v / 10 ** k) % 10;
        const carry = Math.max(0, lower - 9);
        pos = d + carry;
        lower = pos;
      }
      if (pr[k] && Math.abs((lastPos[k] ?? -9) - pos) > 0.002) {
        lastPos[k] = pos;
        pr[k].style.transform = `translateY(${(-pos * 1.1).toFixed(3)}em)`;
      }
    }
    // (with a little give either side of 1000, so a trembling pen does not make it flutter)
    const open = kOpen ? pd >= 999.85 : pd >= 999.95;
    if (kCol && open !== kOpen) {
      kOpen = open;
      kCol.classList.toggle("is-folded", !open);
    }
    // the time, ten minutes at a time
    const w = when(h);
    const digits = [Math.floor(w.hh / 10), w.hh % 10, Math.floor(w.mi / 10)];
    digits.forEach((d, k) => {
      if (tr[k] && lastT[k] !== d) {
        lastT[k] = d;
        tr[k].style.transform = `translateY(${-d * 1.25}em)`;
      }
    });
    if (time) time.setAttribute("data-t", `${two(w.hh)}:${two(w.mi)}`);
    if (day && w.d !== lastDay) {
      dayLine(`${DAY[w.d]} ${DATE[w.d]}${NB}Nov`, lastDay >= 0 && !!dt);
      lastDay = w.d;
    }
    const td = tendency(h);
    if (tend && td.word !== lastWord) {
      tend.textContent = td.word;
      lastWord = td.word;
      tend.dataset.dir = td.word === "Steady" ? "0" : td.d < 0 ? "-1" : "1";
    }
    const dText = `${signed(td.d)}${NB}hPa in 3${NB}h`;
    if (delta && dText !== lastDelta) {
      delta.textContent = dText;
      lastDelta = dText;
    }
    const sText = signed(pressure(h) - SET);
    if (since && sText !== lastSince) {
      since.textContent = sText;
      lastSince = sText;
    }
    // the last three hours, as a little line (steepness is the rate)
    if (spark && Math.abs(h - lastSparkH) > 0.04) {
      lastSparkH = h;
      const pe = pressure(h);
      let d = "";
      for (let i = 0; i <= 12; i++) {
        const hh = h - 3 + i * 0.25;
        const pp = pressure(hh); // (held level before the chart went on)
        const y = clamp(10 - (pp - pe) * 0.75, 1, 19);
        d += `${i ? "L" : "M"}${(i * 3).toFixed(1)} ${y.toFixed(2)}`;
      }
      spark.setAttribute("d", d);
    }
  }
  return { set };
}

// A short reading that always reads right (the Beaufort readout's way): while the pen is moving it is simply set, the
// true value every frame; once the pen has come to rest on it, its figures (only the figures, as figures) turn over
// into place, the way a teleprinter's settle. Letters never turn, so the line never changes length or says nonsense.
function ticker(el, busy = () => false) {
  let text = el?.textContent || "";
  let timer = 0;
  let stop = null;
  const settle = () => {
    if (busy()) {
      timer = setTimeout(settle, 140);
      return;
    }
    const start = performance.now();
    const run = loop(() => {
      const p = Math.min(1, (performance.now() - start) / 360);
      const fixed = Math.floor(p * text.length);
      let out = "";
      for (let i = 0; i < text.length; i++) {
        const c = text[i];
        out += i < fixed || c < "0" || c > "9" ? c : String((Math.random() * 10) | 0);
      }
      el.textContent = out;
      if (p >= 1) {
        run();
        if (stop === run) stop = null;
      }
    });
    stop = run;
  };
  return (next, animate) => {
    if (!el || next === text) return;
    text = next;
    stop?.();
    stop = null;
    clearTimeout(timer);
    el.textContent = next;
    if (animate && !calm && /[0-9]/.test(next)) timer = setTimeout(settle, 280);
  };
}

// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
// The aneroid dial: the needle follows the pressure under the pen on a spring (a little past, and back), and
// trembles in the gale. The set hand stays where it was set on Monday. Tap the glass, as people tap a hall barometer
// to see which way it is going, and the needle jumps a little the way the pressure is moving, and settles.
function gauge(root) {
  const needle = $("[data-baro-needle]", root);
  let a = null;
  let v = 0;
  let o = 0; // the tap's kick, degrees, on its own softer spring
  let ov = 0;
  let last = "";
  const angle = (p) => -135 + (clamp(p, 945, 1055) - 950) * 2.7;
  function set(p, dt) {
    if (!needle) return;
    const want = angle(p);
    if (a == null || calm || !dt) {
      a = want;
      v = 0;
    } else {
      // a light spring, a little under-damped, as a needle on its staff
      const k = 90;
      const c = 13;
      v += (k * (want - a) - c * v) * dt;
      a += v * dt;
    }
    if (o || ov) {
      // the kick dies away in about a second, with one small swing back
      const step = Math.min(dt || 0, 1 / 30);
      ov += (-36 * o - 6 * ov) * step;
      o += ov * step;
      if (Math.abs(o) < 0.005 && Math.abs(ov) < 0.05) o = ov = 0;
    }
    const s = (a + o).toFixed(2);
    if (s !== last) {
      last = s;
      needle.setAttribute("transform", `rotate(${s} 150 150)`);
    }
  }
  /** A tap on the glass: a jump of about `hpa` (signed), on a spring that peaks near it. */
  function kick(hpa) {
    if (calm || !needle) return;
    ov += hpa * 2.7 * 11;
  }
  return { set, kick };
}

// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
// The spread: each numbered margin note stands level with the line that calls it (on a wide page); hovering
// either one marks the other.
function sidenotes(root) {
  const spread = $("[data-baro-spread]", root);
  const prose = spread && $(".barograph__prose", spread);
  if (!prose) return;
  const refs = $$("[data-ref]", prose);
  const sides = $$("[data-side]", prose);
  const mq = matchMedia("(min-width: 760px)");
  const wide = matchMedia("(min-width: 1200px)");
  const place = () => {
    if (printing.matches) return;
    if (!mq.matches) {
      spread.classList.remove("is-aligned");
      sides.forEach((s) => (s.style.top = ""));
      spread.style.paddingBottom = "";
      return;
    }
    spread.classList.add("is-aligned");
    const box = prose.getBoundingClientRect();
    // two columns: a note goes to the outer margin of its own column, as on a printed spread
    const two = wide.matches;
    const floor = { l: 0, r: 0 };
    let bottom = 0;
    for (const s of sides) {
      const ref = refs.find((r) => r.dataset.ref === s.dataset.side);
      if (!ref) continue;
      const r = ref.getBoundingClientRect();
      const side = two && r.left < box.left + box.width / 2 ? "l" : "r";
      s.classList.toggle("is-l", side === "l");
      s.classList.toggle("is-r", side === "r");
      // the note's first line level with the line that calls it (a superscript sits high: its middle is the x-height)
      let y = r.top + r.height / 2 - box.top - 19;
      y = Math.max(y, floor[side]);
      s.style.top = `${y.toFixed(1)}px`;
      floor[side] = y + s.offsetHeight + 24;
      bottom = Math.max(bottom, y + s.offsetHeight);
    }
    spread.style.paddingBottom = bottom > box.height ? `${Math.ceil(bottom - box.height)}px` : "";
  };
  place();
  mq.addEventListener?.("change", place);
  wide.addEventListener?.("change", place);
  new ResizeObserver(() => place()).observe(prose);
  document.fonts?.ready.then(place);
  for (const ref of refs) {
    const side = sides.find((s) => s.dataset.side === ref.dataset.ref);
    if (!side) continue;
    const on = (v) => {
      ref.classList.toggle("is-hot", v);
      side.classList.toggle("is-hot", v);
    };
    for (const el of [ref, side]) {
      el.addEventListener("pointerenter", () => on(true));
      el.addEventListener("pointerleave", () => on(false));
    }
  }
}

// ── the table: each day's line, small, beside its name (the same scale for every day, so Wednesday shows) ──
function daySparks(root) {
  for (const tr of $$("[data-baro-table] tbody tr[data-day]", root)) {
    const d = +tr.dataset.day;
    const cell = $(".barograph__td", tr);
    if (!cell) continue;
    const s = svgEl("svg", { class: "barograph__dayline", viewBox: "0 0 48 20", "aria-hidden": "true", focusable: "false" });
    let path = "";
    for (let i = 0; i <= 48; i++) {
      if (d * 24 + i / 2 < START) continue; // Monday's line starts when the chart went on
      const p = pressure(d * 24 + i / 2);
      path += `${path ? "L" : "M"}${i} ${(19 - ((p - 975) / 55) * 18).toFixed(2)}`;
    }
    svgEl("path", { d: path }, s);
    cell.after(s);
  }
}

// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
// Sound (only with the page's sound on): the nib on the paper, a dry whisper that comes with the pen's speed, rougher
// in the gale, and a small tick when the glass is tapped. Quiet: it never rises much above −30 dBFS (the tick, −24).
// The audio is built only once the figure is on screen with the sound on, after the visitor has touched the page; when
// it falls silent (the pen at rest, the sound off, the figure gone, the tab hidden) it fades and, a moment later, the
// audio thread is let go (suspended) until the pen moves again.
function penSound(el) {
  const AC = window.AudioContext || window.webkitAudioContext;
  let ctx = null;
  let gain = null;
  let band = null;
  let noise = null;
  let visible = false;
  let level = 0;
  let lastH = null;
  let lastT = 0;
  let rest = 0;
  const may = () => !!navigator.userActivation?.hasBeenActive;
  const live = () => sound.on && visible && !calm && !document.hidden;
  const build = () => {
    if (ctx || !AC) return !!ctx;
    try {
      ctx = new AC();
    } catch {
      ctx = null;
      return false;
    }
    const len = ctx.sampleRate * 2;
    noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = noise.getChannelData(0);
    let b = 0;
    for (let i = 0; i < len; i++) {
      // a grainy noise: paper fibres under a steel nib
      const w = Math.random() * 2 - 1;
      b = 0.6 * b + 0.4 * w;
      ch[i] = (Math.random() < 0.02 ? w * 2.2 : b) * 0.6;
    }
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    band = ctx.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = 3200;
    band.Q.value = 0.9;
    gain = ctx.createGain();
    gain.gain.value = 0;
    src.connect(band).connect(gain).connect(ctx.destination);
    src.start();
    return true;
  };
  // let the audio thread go a little after the sound has faded, unless something wants it again by then
  const sleep = () => {
    clearTimeout(rest);
    rest = setTimeout(() => {
      rest = 0;
      if (ctx && ctx.state === "running" && !(live() && level > 0)) ctx.suspend().catch(() => {});
    }, 1200);
  };
  const hush = (tc = 0.08) => {
    if (!ctx) return;
    gain.gain.setTargetAtTime(0, ctx.currentTime, tc);
    level = 0;
    sleep();
  };
  const wake = () => {
    clearTimeout(rest);
    rest = 0;
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
  };
  on("sound", (v) => !v && hush());
  onScreen(el, (v) => {
    visible = v;
    if (!v) hush(0.1);
  });
  document.addEventListener("visibilitychange", () => document.hidden && hush(0.05));
  return {
    set(h, galeK) {
      const now = performance.now();
      const dtS = Math.max(0.001, (now - lastT) / 1000);
      lastT = now;
      const v = lastH == null ? 0 : Math.abs(h - lastH) / dtS; // hours a second
      lastH = h;
      const want = live() ? clamp(v / 40, 0, 1) * (0.022 + 0.03 * galeK) : 0;
      if (want > 0.001 && !ctx && may()) build();
      if (!ctx) return;
      if (want > 0.001) {
        wake();
        if (Math.abs(want - level) > 0.001) {
          level = want;
          gain.gain.setTargetAtTime(want, ctx.currentTime, 0.06);
          band.frequency.setTargetAtTime(2600 + 1600 * galeK + 900 * clamp(v / 40, 0, 1), ctx.currentTime, 0.1);
        }
      } else if (level > 0) hush();
    },
    // a fingernail on the glass: a short bright click
    tick() {
      if (!sound.on || calm || !build()) return;
      wake();
      const t = ctx.currentTime + 0.01;
      const src = ctx.createBufferSource();
      src.buffer = noise;
      const hp = ctx.createBiquadFilter();
      hp.type = "bandpass";
      hp.frequency.value = 4200;
      hp.Q.value = 1.4;
      const env = ctx.createGain();
      env.gain.setValueAtTime(0, t);
      env.gain.linearRampToValueAtTime(0.16, t + 0.002);
      env.gain.exponentialRampToValueAtTime(0.0005, t + 0.045);
      src.connect(hp).connect(env).connect(ctx.destination);
      src.start(t, Math.random() * 1.5, 0.06);
      src.onended = () => src.disconnect();
      if (level === 0) sleep();
    },
  };
}
