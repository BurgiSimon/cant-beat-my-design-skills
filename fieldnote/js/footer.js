// The colophon: the inside back cover. The almanac letter (a form that names the day the next letter leaves, and
// the dates of the four after today); the visitor's own time, its figures rolling up as the minute turns; and the
// verge: the magazine's name, edge to edge, with the cover's sky drifting through its letters, standing in a strip
// of grass (canvas 2D) that sways in the page's wind, parts round the pointer on a spring, bends as the page's gusts
// go through it (wind:gust, the cover's among them) and lets a click sow a flower, as on the cover. Under reduced
// motion: one still frame, and nothing moves. In print: the name fitted to the paper in CSS, and nothing here
// measures the page again for the printer's width (the printout is laid out before scripts hear of it).
import { $, $$, calm, fine, on, onScreen, loopWhileVisible, pointer, clamp, lerp, damp, rnd, WIND, RELEASE, isOut, whenOut } from "./core.js";

export default function init(root) {
  const parts = [letter, clock, mark, verge];
  for (const part of parts) {
    try {
      part(root);
    } catch (err) {
      console.error("[fieldnote] footer:", err);
    }
  }
}

// ── the turns of the year (dates at the Old Station): the solstices and equinoxes the letter goes out on ──
const DAY = 86400000;
const KINDS = ["spring equinox", "summer solstice", "autumn equinox", "winter solstice"];
const TURNS = [
  ["2026-09-23", 2],
  ["2026-12-21", 3],
  ["2027-03-20", 0],
  ["2027-06-21", 1],
  ["2027-09-23", 2],
  ["2027-12-22", 3],
];
// what each letter carries: the sky until the next turn
const UNTIL = ["midsummer", "the autumn equinox", "midwinter", "the spring equinox"];
// the season that ends on each turn
const ENDS = ["winter", "spring", "summer", "autumn"];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const ymd = (y, m, d) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
const dayNo = (iso) => {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, m - 1, d) / DAY;
};
const parts = (iso) => {
  const [y, m, d] = iso.split("-").map(Number);
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return { y, m, d, wd };
};
// a date holds together on its line, as the page's typesetting has it (U+00A0)
const longDate = (iso) => {
  const p = parts(iso);
  return `${WEEKDAYS[p.wd]} ${p.d}\u00a0${MONTHS[p.m - 1]}\u00a0${p.y}`;
};
const shortDate = (iso, full = false) => {
  const p = parts(iso);
  return `${p.d}\u00a0${full ? MONTHS[p.m - 1] : MONTHS[p.m - 1].slice(0, 3)}\u00a0${p.y}`;
};
const printing = () => matchMedia("print").matches;

// Beyond the dates above, the turns are worked out (Meeus, Astronomical Algorithms, ch. 27: the mean instants,
// good to well under an hour), and dated as the Old Station would date them.
const MEAN = [
  [2451623.80984, 365242.37404, 0.05169, -0.00411, -0.00057],
  [2451716.56767, 365241.62603, 0.00325, 0.00888, -0.0003],
  [2451810.21715, 365242.01767, -0.11575, 0.00337, 0.00078],
  [2451900.05952, 365242.74049, -0.06223, -0.00823, 0.00032],
];
function londonDay(ms) {
  try {
    const p = {};
    for (const x of new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(ms))) p[x.type] = x.value;
    return `${p.year}-${p.month}-${p.day}`;
  } catch {
    return new Date(ms).toISOString().slice(0, 10);
  }
}
function turnsOf(year) {
  const Y = (year - 2000) / 1000;
  return MEAN.map((c, i) => {
    const jde = c[0] + c[1] * Y + c[2] * Y ** 2 + c[3] * Y ** 3 + c[4] * Y ** 4;
    return [londonDay((jde - 2440587.5) * DAY - 69000), i];
  });
}
function calendar(today) {
  const list = [...TURNS];
  const y = +today.slice(0, 4);
  for (let year = 2028; year <= Math.max(2028, y + 2); year++) list.push(...turnsOf(year));
  return list;
}
function localToday() {
  const d = new Date();
  return ymd(d.getFullYear(), d.getMonth() + 1, d.getDate());
}
// the letter this issue goes out with (21 December 2026): it leaves at 09:00 in London, not at midnight, as the rest of
// the page has it (core.js RELEASE)
const ISSUE_DAY = new Date(RELEASE).toISOString().slice(0, 10);
/** The letters still to come after today, and the turn just gone. The issue's own letter is still to come until it is
 *  out (core.js isOut()), whatever the day says; every other is to come after today. */
function season() {
  const today = localToday();
  const list = calendar(today);
  const coming = ([d]) => (d === ISSUE_DAY ? !isOut() : d > today);
  const next = list.filter(coming);
  const gone = list.filter((t) => !coming(t));
  return { today, next, prev: gone[gone.length - 1] || null };
}

// ── the almanac letter ──
function letter(root) {
  const post = $("[data-post]", root);
  const form = $("[data-letter-form]", root);
  if (!post || !form) return;
  const input = $("input", form);
  const error = $("#colophon-error", form);
  const send = $("[data-send]", form);
  const sendText = $$("[data-send-text]", form);
  const done = $("[data-letter-done]", root);

  const render = () => {
    const s = season();
    const [nextIso, nextKind] = s.next[0] || [];

    // the dates, from today
    schedule(root, s);

    // what the answer will say, and the day on the postmark
    if (nextIso) {
      const p = parts(nextIso);
      $("[data-next-long]", root).textContent = `the ${KINDS[nextKind]}, ${longDate(nextIso)}`;
      $("[data-next-until]", root).textContent = UNTIL[nextKind];
      $("[data-stamp-day]", root).textContent = `${p.d}\u00a0${MONTHS[p.m - 1].slice(0, 3).toUpperCase()}`;
      $("[data-stamp-yr]", root).textContent = String(p.y);
    }
  };
  render();
  // a page left open over 09:00 on the solstice: the issue's letter has gone, and the next is the spring's (as the
  // masthead, the letter and the order turn over at that minute)
  if (!isOut()) whenOut(render);

  const valid = (v) => /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(v) && !/\.\./.test(v);
  let tried = false;
  let busy = false;
  const check = () => {
    const v = input.value.trim();
    const msg = !v ? "We need an address to write to." : !valid(v) ? "That address isn’t quite whole: it wants an @, and a place after it." : "";
    error.textContent = msg;
    if (msg) input.setAttribute("aria-invalid", "true");
    else input.removeAttribute("aria-invalid");
    return !msg;
  };
  input.addEventListener("input", () => tried && check());
  input.addEventListener("blur", () => tried && input.value && check());

  const label = (text) => sendText.forEach((el) => (el.textContent = text));
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (busy) return;
    tried = true;
    if (!check()) {
      input.focus();
      return;
    }
    // busy: the address is written down (a pen line runs under it), then the answer
    busy = true;
    post.classList.add("is-busy");
    form.setAttribute("aria-busy", "true");
    input.readOnly = true;
    send.setAttribute("aria-disabled", "true");
    label("Writing it down");
    setTimeout(answer, calm ? 500 : 1350);
  });

  function answer() {
    busy = false;
    post.classList.remove("is-busy");
    form.removeAttribute("aria-busy");
    send.removeAttribute("aria-disabled");
    input.readOnly = false;
    label("Write to me");
    form.hidden = true;
    done.hidden = false;
    done.classList.remove("is-in");
    void done.offsetWidth; // the stamp lands again on a second address
    done.classList.add("is-in");
    $("[data-done-focus]", done).focus({ preventScroll: true });
  }

  $("[data-again]", root)?.addEventListener("click", () => {
    done.hidden = true;
    done.classList.remove("is-in");
    form.hidden = false;
    input.value = "";
    tried = false;
    error.textContent = "";
    input.removeAttribute("aria-invalid");
    input.focus();
  });
}

// the next four letters (the next one named, not counted down: the letter at the front of the issue keeps the page's
// one countdown), and how much of the season is gone
const bars = new WeakMap(); // the season's bar: its length, and whether it has been seen to fill
function schedule(root, s) {
  const list = $("[data-sched]", root);
  if (!list) return;
  const box = $("[data-season]", root);
  if (box && list.contains(box)) list.after(box); // (set out again: it goes with the next letter, below)
  const four = s.next.slice(0, 4);
  if (four.length) {
    const [iso, kind] = four[0];
    const html = [
      `<li class="footer__turn is-next"><p class="footer__turn-tag">Next</p>` +
        `<p class="footer__turn-date"><time datetime="${iso}"><span class="footer__turn-wd">${WEEKDAYS[parts(iso).wd]}</span> ${shortDate(iso, true)}</time></p>` +
        `<p class="footer__turn-what">The ${KINDS[kind]}, with the sky until ${UNTIL[kind]}.</p></li>`,
      ...four.slice(1).map(([d, k]) => `<li class="footer__turn"><time class="footer__turn-d" datetime="${d}">${shortDate(d)}</time><span class="footer__turn-n">${KINDS[k][0].toUpperCase() + KINDS[k].slice(1)}</span></li>`),
    ];
    list.innerHTML = html.join("");
  }
  if (!box || !s.prev || !four.length) return;
  const total = dayNo(four[0][0]) - dayNo(s.prev[0]);
  const gone = clamp(dayNo(s.today) - dayNo(s.prev[0]), 0, total); // (far enough west, the release comes on the day before)
  const name = ENDS[four[0][1]];
  $("[data-season-text]", box).textContent = `${name[0].toUpperCase() + name.slice(1)}: ${gone} of ${total}\u00a0days gone`;
  $(".is-next", list)?.append(box); // it belongs to the next letter: the season that letter closes
  box.hidden = false;
  const fill = $("[data-season-fill]", box);
  // the bar fills as it comes into view; set again later (the issue's letter gone), it simply goes to its new length
  let bar = bars.get(fill);
  if (!bar) bars.set(fill, (bar = { p: "0", seen: calm }));
  bar.p = clamp(gone / total).toFixed(4);
  if (bar.seen) fill.style.setProperty("--p", bar.p);
  else if (!bar.io) {
    bar.io = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      bar.io.disconnect();
      bar.seen = true;
      fill.style.setProperty("--p", bar.p);
    });
    bar.io.observe(box);
  }
}

// ── the visitor's own time, and the Old Station's: the figures roll up as each minute turns ──
function clock(root) {
  const el = $("[data-time]", root);
  if (!el) return;
  const face = $("[data-clock]", el);
  const there = $("[data-there]", el);
  const say = $("[data-time-say]", el);
  const fmt = (d, tz) => {
    try {
      return new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", ...(tz ? { timeZone: tz } : {}) }).format(d);
    } catch {
      return tz ? null : `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    }
  };
  face.textContent = "";
  const cells = [];
  for (const ch of "00:00") {
    if (ch === ":") {
      face.append(":");
      continue;
    }
    const cell = document.createElement("span");
    cell.className = "footer__d";
    const fig = document.createElement("span");
    cell.append(fig);
    face.append(cell);
    cells.push({ cell, v: "" });
  }
  const show = (text, roll) => {
    [...text.replace(":", "")].forEach((ch, i) => {
      const c = cells[i];
      if (!c || c.v === ch) return;
      c.v = ch;
      const old = c.cell.lastElementChild;
      if (!roll || !old || !old.animate) {
        c.cell.replaceChildren(Object.assign(document.createElement("span"), { textContent: ch }));
        return;
      }
      const fig = Object.assign(document.createElement("span"), { textContent: ch });
      c.cell.append(fig);
      const opts = { duration: 900, easing: "cubic-bezier(0.16, 1, 0.3, 1)", fill: "both", delay: (cells.length - 1 - i) * 70 };
      fig.animate([{ transform: "translateY(105%)" }, { transform: "none" }], opts);
      old.animate([{ transform: "none", opacity: 1 }, { transform: "translateY(-105%)", opacity: 0 }], opts).onfinish = () => old.remove();
    });
  };
  let minute = -1;
  const tick = (roll) => {
    const now = new Date();
    const m = Math.floor(now.getTime() / 60000);
    if (m === minute) return;
    minute = m;
    const here = fmt(now);
    const station = fmt(now, "Europe/London");
    show(here, roll);
    const tail = !station ? "" : station === here ? ", as it is at the Old Station" : `, and ${station} at the Old Station`;
    there.textContent = tail;
    say.textContent = `It is ${here} where you are${tail}.`;
  };
  tick(false);
  el.hidden = false;
  // checked each frame while it is on screen, so the minute turns when it does (and nothing runs off screen)
  loopWhileVisible(el, () => tick(!calm), "0px");
}

// ── the name: its letters hold the cover's sky, which drifts with the wind ──
let gustSky = null; // the verge tells the sky when a gust goes through
function mark(root) {
  const el = $("[data-mark]", root);
  const verge = $("[data-verge]", root);
  if (!el || !verge) return;

  // fit the ink of the word to the page's width, a hair in from each edge, centred by eye: the F's foot serif is a
  // hairline (and stands in the grass), so it hangs into the left margin and the F's stem lines up with the e.
  // The fit is kept as a ratio too (--mark-k: px of type per px of width; --mark-l: the ink's left overhang, em), so
  // the printout sets the name to the paper's width in CSS, with no script to wait for (99-footer.css, print).
  const HANG = 0.06; // em: how far that serif reaches out past the stem, less a little for the e's round side
  const fit = () => {
    if (printing()) return;
    const w = verge.clientWidth;
    if (!w) return;
    const c = document.createElement("canvas").getContext("2d");
    if (!c) return;
    const size = 200;
    c.font = `italic 500 ${size}px "Bodoni Moda Variable", serif`;
    if ("letterSpacing" in c) c.letterSpacing = `${-0.025 * size}px`;
    const m = c.measureText("Fieldnote");
    const left = m.actualBoundingBoxLeft || 0;
    const ink = left + (m.actualBoundingBoxRight || m.width);
    if (!ink) return;
    const inset = clamp(w * 0.012, 6, 22);
    const k = size / (ink + HANG * size);
    const fs = k * (w - inset * 2);
    el.style.setProperty("--mark-k", k.toFixed(5));
    el.style.setProperty("--mark-l", (left / size).toFixed(4));
    el.style.setProperty("--mark-fs", `${fs.toFixed(2)}px`);
    root.style.setProperty("--mark-fs", `${fs.toFixed(2)}px`);
    el.style.setProperty("--mark-x", `${(inset + left * (fs / size)).toFixed(2)}px`);
  };
  const refit = () => fit();
  (document.fonts?.load ? document.fonts.load('italic 500 200px "Bodoni Moda Variable"') : Promise.resolve()).then(refit, refit);
  new ResizeObserver(refit).observe(verge);

  // the sky comes in as the foot of the page comes near (it is not needed at the top)
  const offNear = onScreen(
    el,
    (near) => {
      if (!near) return;
      el.classList.add("is-sky");
      queueMicrotask(() => offNear?.());
    },
    "1600px 0px",
  );
  if (calm) return;

  // drifting right, as the cover's clouds do; a gust hurries it for a few seconds
  let x = 0;
  let speed = 9;
  let boost = 0;
  gustSky = (s) => (boost = Math.max(boost, 70 * s));
  loopWhileVisible(el, (t, dt) => {
    boost = damp(boost, 0, 0.7, dt);
    speed = damp(speed, 9 + boost, 3, dt);
    x += speed * dt;
    el.style.setProperty("--sky-x", `${x.toFixed(1)}px`);
  });
}

// ── the verge: a strip of grass along the foot of the page ──
const SPECIES = ["poppy", "marigold", "scabious", "cornflower"];
const SAY = { poppy: "A poppy", marigold: "A marigold", scabious: "A scabious", cornflower: "A cornflower" };
// the field's olive behind (hay at the tips, where the low sun is), its near-black in front
const BACK = ["#2c3517", "#39441e", "#475326", "#56632d"];
const FRONT = ["#0b0e08", "#10150c", "#161d10", "#1d2515"];
const HAY = ["rgba(170, 156, 96, 0.38)", "rgba(196, 176, 112, 0.6)", "rgba(226, 196, 128, 0.8)"];
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const easeBack = (t) => {
  const c = 1.9;
  return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
};

function verge(root) {
  const wrap = $("[data-verge]", root);
  const cv = $("[data-grass]", wrap || root);
  const probe = $("[data-probe]", wrap || root);
  if (!wrap || !cv) return;
  const ctx = cv.getContext("2d");
  if (!ctx) return;
  const say = $("[data-verge-say]", wrap);
  const sowBtn = $("[data-sow]", wrap);
  const gustBtn = $("[data-gust]", wrap);

  let W = 0;
  let H = 0;
  let gh = 0; // the grass's height (the tallest blade), above the safe area
  let safe = 0; // the phone's own bottom edge (home bar), under the grass
  let dpr = 1;
  let blades = [];
  let flowers = [];
  let motes = [];
  let gusts = [];
  let heads = {};
  let shade = null;
  let shadeTop = 0;
  let time = 0;
  let nextGust = -1; // set on the first frame: the first gust comes a few seconds after you arrive
  let gustNo = 0;
  let sown = 0;
  let visible = false;
  let sizedW = 0;
  const cap = () => (W < 720 ? 14 : 28);

  function plant() {
    const n = Math.round(clamp(W / 1.9, 140, 1000));
    const k = clamp(gh / 150, 0.7, 1.3);
    blades = [];
    for (let i = 0; i < n; i++) {
      const front = rnd(i * 11 + 1) < 0.4;
      const seed = !front && rnd(i * 11 + 8) < 0.035;
      const r3 = rnd(i * 11 + 3);
      blades.push({
        x: ((i + rnd(i * 11 + 2)) / n) * (W + 24) - 12,
        // (their roots run on down behind the phone's home bar, so what shows above it is the full height)
        h: safe + gh * (seed ? lerp(0.7, 1.22, r3) : front ? lerp(0.2, 0.74, r3 * r3) : lerp(0.34, 1, Math.sqrt(r3))),
        w: (seed ? 0.55 : front ? lerp(1.8, 4.2, rnd(i * 11 + 4)) : lerp(1.3, 3.2, rnd(i * 11 + 4))) * k,
        front,
        seed,
        col: Math.floor(rnd(i * 11 + 5) * 4),
        k: seed ? lerp(16, 24, rnd(i * 11 + 6)) : lerp(26, 64, rnd(i * 11 + 6)),
        off: (rnd(i * 11 + 9) - 0.5) * 0.42, // each blade grows a little its own way
        ph: rnd(i * 11 + 7) * Math.PI * 2,
        a: 0.18,
        v: 0,
      });
    }
    // the tips catch the low sun, the more the taller and the further left; bucketed so a frame draws in few strokes
    for (const b of blades) b.lit = clamp(Math.floor(((b.h - safe) / gh) * 2.6 * (1.2 - (0.55 * b.x) / W)) - 1, -1, 2);
  }

  // one sprite per flower, drawn once, then stamped
  function paintHeads() {
    const r = clamp(gh * 0.06, 5.5, 12.5);
    heads = {};
    for (const kind of SPECIES) {
      const c = document.createElement("canvas");
      const size = Math.ceil(r * 3.2 * dpr);
      c.width = c.height = size;
      const g = c.getContext("2d");
      g.translate(size / 2, size / 2);
      g.scale(dpr, dpr);
      drawHead(g, kind, r);
      heads[kind] = { c, s: size / dpr };
    }
  }

  function size() {
    const rect = cv.getBoundingClientRect();
    W = rect.width;
    H = rect.height;
    if (!W || !H) return false;
    safe = probe?.offsetWidth || 0;
    gh = Math.max(40, probe?.offsetHeight || 120);
    dpr = Math.min(2, devicePixelRatio || 1);
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
    // the ground the name stands in: dark at the foot, clearing upward into the letters
    const at = (s) => clamp((H - safe - s * gh) / H, 0, 1);
    shadeTop = Math.max(0, H - safe - gh * 0.95);
    shade = ctx.createLinearGradient(0, 0, 0, H);
    shade.addColorStop(0, "rgba(11, 13, 12, 0)");
    shade.addColorStop(at(0.95), "rgba(11, 13, 12, 0)");
    shade.addColorStop(at(0.7), "rgba(11, 13, 12, 0.42)");
    shade.addColorStop(at(0.45), "rgba(11, 13, 12, 0.9)");
    shade.addColorStop(at(0.15), "rgba(11, 13, 12, 1)");
    shade.addColorStop(1, "rgba(11, 13, 12, 1)");
    for (const f of flowers) f.x *= W / (sizedW || W);
    sizedW = W;
    plant();
    paintHeads();
    return true;
  }

  // ── the wind: a lean to the right (the cover's wind), ripples that travel downwind, gusts, the pointer ──
  const LEAN = 0.17;
  function wind(x, b, t) {
    let a = LEAN + (b.off || 0) + 0.12 * Math.sin(x * 0.0105 - t * 1.2 + b.ph * 0.3) + 0.06 * Math.sin(x * 0.029 - t * 2.3 + b.ph) + 0.025 * Math.sin(t * 4.1 + b.ph * 5);
    for (const g of gusts) {
      const d = x - (g.x0 + g.speed * (t - g.t0));
      a += g.s * (d > 0 ? Math.exp(-(d * d) / (g.w * g.w)) : 0.6 * Math.exp(d / (g.w * 2)) + 0.4 * Math.exp(-(d * d) / (g.w * g.w)));
    }
    return a;
  }
  let px = -1e4;
  let py = -1e4;
  let pv = 0;
  function part(x, h) {
    if (px < -1e3) return 0;
    const top = H - h;
    const vf = clamp(1 - (top - 26 - py) / 80) * clamp(1 - (py - H) / 40);
    if (vf <= 0) return 0;
    const sig = 34 + h * 0.12;
    const d = x - px;
    const g = Math.exp(-(d * d) / (2 * sig * sig));
    return vf * (clamp(d / sig, -1.6, 1.6) * g * 1.25 + pv * 0.16 * Math.exp(-(d * d) / (8 * sig * sig)));
  }

  function step(t, dt) {
    time = t;
    // the pointer, in the canvas's own space
    const r = cv.getBoundingClientRect();
    const fresh = performance.now() - pointer.t < 120;
    if (fine && pointer.active && pointer.x >= r.left && pointer.x <= r.right && pointer.y >= r.top - 60 && pointer.y <= r.bottom) {
      px = pointer.x - r.left;
      py = pointer.y - r.top;
    } else px = py = -1e4;
    pv = damp(pv, fresh ? clamp(pointer.vx, -3, 3) : 0, 8, dt);

    // a gust now and then, as the field gets them
    if (nextGust < 0) nextGust = t + 3.5;
    if (t > nextGust) {
      gust(lerp(0.32, 0.52, rnd(gustNo * 3 + 1)), false);
      nextGust = t + lerp(8, 15, rnd(gustNo * 3 + 2));
    }
    gusts = gusts.filter((g) => g.x0 + g.speed * (t - g.t0) < W + g.w * 6);

    for (const b of blades) {
      const target = wind(b.x, b, t) + part(b.x, b.h);
      b.v += ((target - b.a) * b.k - b.v * 5.2) * dt;
      b.a += b.v * dt;
    }
    for (const f of flowers) {
      const target = (wind(f.x, f, t) - LEAN) * 0.6 + LEAN * 0.7 + part(f.x, f.h) * 0.7;
      f.v += ((target - f.a) * 30 - f.v * 4.6) * dt;
      f.a += f.v * dt;
    }
    // seed lifted into the light where a gust goes through
    for (const g of gusts) {
      const gx = g.x0 + g.speed * (t - g.t0);
      if (gx > -20 && gx < W + 20 && Math.random() < g.s * dt * (W / 40)) {
        motes.push({ x: gx + (Math.random() - 0.3) * g.w, y: H - safe - gh * lerp(0.4, 0.95, Math.random()), vx: lerp(30, 70, Math.random()) * (0.6 + g.s), vy: -lerp(12, 34, Math.random()), life: 0, max: lerp(2.6, 5, Math.random()), r: lerp(0.7, 1.5, Math.random()), ph: Math.random() * 6.28 });
      }
    }
    if (motes.length > 90) motes.splice(0, motes.length - 90);
    for (const m of motes) {
      m.life += dt;
      m.x += (m.vx * WIND.x + Math.sin(m.life * 2.1 + m.ph) * 8) * dt;
      m.y += (m.vy + m.vx * WIND.y + Math.cos(m.life * 1.7 + m.ph) * 6) * dt;
      m.vx *= 1 - 0.18 * dt;
    }
    motes = motes.filter((m) => m.life < m.max);
    for (const f of flowers) if (f.dead !== null && t - f.dead > 1.2) f.gone = true;
    flowers = flowers.filter((f) => !f.gone);
  }

  // ── drawing ──
  function bladePath(b) {
    const s = Math.sin(b.a);
    const c = Math.cos(b.a);
    const s2 = Math.sin(b.a * 0.5);
    const c2 = Math.cos(b.a * 0.5);
    const by = H + 2;
    const tx = b.x + b.h * s;
    const ty = by - b.h * c;
    const cx = b.x + b.h * 0.5 * s2;
    const cy = by - b.h * 0.56 * c2;
    ctx.moveTo(b.x - b.w, by);
    ctx.quadraticCurveTo(cx - b.w * 0.55, cy, tx, ty);
    ctx.quadraticCurveTo(cx + b.w * 0.55, cy, b.x + b.w, by);
  }
  // a blade's geometry: its two edges are quadratics from the root, either side, to the tip
  function geo(b) {
    const by = H + 2;
    const s2 = Math.sin(b.a * 0.5);
    const c2 = Math.cos(b.a * 0.5);
    return { by, tx: b.x + b.h * Math.sin(b.a), ty: by - b.h * Math.cos(b.a), cx: b.x + b.h * 0.5 * s2, cy: by - b.h * 0.56 * c2 };
  }
  // the point at t along one edge (side -1 left, +1 right), and the control point of the edge from t to the tip
  const edge = (b, g, side, t) => {
    const u = 1 - t;
    const x0 = b.x + side * b.w;
    const qx = g.cx + side * b.w * 0.55;
    return [u * u * x0 + 2 * u * t * qx + t * t * g.tx, u * u * g.by + 2 * u * t * g.cy + t * t * g.ty, u * qx + t * g.tx, u * g.cy + t * g.ty];
  };
  // the upper part of a blade, where the sun gets in among the grass
  function tipPath(b) {
    const g = geo(b);
    const t0 = 0.58;
    const L = edge(b, g, -1, t0);
    const R = edge(b, g, 1, t0);
    ctx.moveTo(L[0], L[1]);
    ctx.quadraticCurveTo(L[2], L[3], g.tx, g.ty);
    ctx.quadraticCurveTo(R[2], R[3], R[0], R[1]);
    ctx.closePath();
  }
  // its sunward (left) edge, lit
  function rimPath(b) {
    const g = geo(b);
    const L = edge(b, g, -1, 0.42);
    ctx.moveTo(L[0], L[1]);
    ctx.quadraticCurveTo(L[2], L[3], g.tx, g.ty);
  }
  // a seed head: a short spray that nods downwind off the top of its stem, grains hanging either side of it
  function seedPath(b, grains) {
    const g = geo(b);
    const seg = b.h * 0.032;
    let x = g.tx;
    let y = g.ty;
    if (!grains) ctx.moveTo(x, y);
    for (let i = 0; i < 5; i++) {
      const phi = b.a + 0.4 + i * 0.24;
      x += Math.sin(phi) * seg;
      y -= Math.cos(phi) * seg;
      if (!grains) {
        ctx.lineTo(x, y);
        continue;
      }
      const psi = phi + (i % 2 ? 0.75 : -0.45);
      const gl = seg * lerp(1.15, 0.8, i / 4);
      const ex = x + Math.sin(psi) * gl * 0.5;
      const ey = y - Math.cos(psi) * gl * 0.5;
      ctx.moveTo(ex + Math.sin(psi) * gl * 0.5, ey - Math.cos(psi) * gl * 0.5);
      ctx.ellipse(ex, ey, gl * 0.5, Math.max(0.55, gl * 0.16), psi - Math.PI / 2, 0, Math.PI * 2);
    }
  }
  function layer(front) {
    const cols = front ? FRONT : BACK;
    for (let k = 0; k < 4; k++) {
      ctx.beginPath();
      for (const b of blades) if (b.front === front && b.col === k && !b.seed) bladePath(b);
      ctx.fillStyle = cols[k];
      ctx.fill();
    }
    if (!front) {
      // the seed stems: fine, a little paler, and their heads in the light
      ctx.beginPath();
      for (const b of blades) if (b.seed) bladePath(b);
      ctx.fillStyle = "#6b6a3a";
      ctx.fill();
      ctx.beginPath();
      for (const b of blades) if (b.seed) seedPath(b, false);
      ctx.strokeStyle = "rgba(170, 156, 100, 0.7)";
      ctx.lineWidth = 0.7;
      ctx.stroke();
      ctx.beginPath();
      for (const b of blades) if (b.seed) seedPath(b, true);
      ctx.fillStyle = "rgba(214, 190, 128, 0.72)";
      ctx.fill();
      for (let k = 0; k <= 2; k++) {
        ctx.beginPath();
        for (const b of blades) if (!b.front && !b.seed && b.lit === k) tipPath(b);
        ctx.fillStyle = HAY[k];
        ctx.fill();
      }
    }
    ctx.lineWidth = front ? 1 : 0.8;
    for (let k = 1; k <= 2; k++) {
      ctx.beginPath();
      for (const b of blades) if (b.front === front && b.lit === k && !b.seed) rimPath(b);
      ctx.strokeStyle = front ? `rgba(240, 181, 106, ${k === 2 ? 0.62 : 0.34})` : `rgba(246, 214, 150, ${k === 2 ? 0.55 : 0.3})`;
      ctx.stroke();
    }
  }
  function drawFlowers() {
    for (const f of flowers) {
      const grow = calm ? 1 : clamp((time - f.born) / 1.6);
      const wilt = f.dead === null ? 1 : 1 - clamp((time - f.dead) / 1.2);
      const len = f.h * easeOut(grow) * (0.85 + 0.15 * wilt);
      if (len < 1) continue;
      const by = H + 2;
      const s = Math.sin(f.a);
      const c = Math.cos(f.a);
      const tx = f.x + len * s;
      const ty = by - len * c;
      ctx.globalAlpha = wilt;
      ctx.beginPath();
      ctx.moveTo(f.x, by);
      ctx.quadraticCurveTo(f.x + len * 0.5 * Math.sin(f.a * 0.5), by - len * 0.56 * Math.cos(f.a * 0.5), tx, ty);
      ctx.strokeStyle = "#3a4620";
      ctx.lineWidth = 1.3;
      ctx.stroke();
      const open = calm ? 1 : easeBack(clamp((grow - 0.42) / 0.58));
      const head = heads[f.kind];
      if (head && open > 0.01) {
        ctx.save();
        ctx.translate(tx, ty);
        ctx.rotate(f.a * 0.55);
        ctx.scale(open * wilt, open * 0.86 * wilt);
        ctx.drawImage(head.c, -head.s / 2, -head.s / 2, head.s, head.s);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }
  }
  function drawMotes() {
    for (const m of motes) {
      const a = Math.sin(Math.PI * (m.life / m.max)) * clamp(m.y / 40);
      if (a <= 0.01) continue;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 233, 196, ${(a * 0.85).toFixed(3)})`;
      ctx.fill();
    }
  }
  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    layer(false);
    ctx.fillStyle = shade;
    ctx.fillRect(0, shadeTop, W, H - shadeTop);
    drawFlowers();
    layer(true);
    drawMotes();
  }

  // ── what a visitor can do: sow, and send a gust ──
  function sow(x) {
    const kind = SPECIES[sown % SPECIES.length];
    const i = sown++;
    const live = flowers.filter((f) => f.dead === null);
    if (live.length >= cap()) live[0].dead = time;
    flowers.push({ x, h: safe + gh * lerp(0.72, 1.02, rnd(i * 5 + 1)), kind, born: time, dead: null, a: LEAN, v: 0, ph: rnd(i * 5 + 2) * 6.28 });
    // the grass makes room for it
    if (!calm) for (const b of blades) {
      const d = b.x - x;
      if (Math.abs(d) < 40) b.v += Math.sign(d || 1) * 3.2 * Math.exp(-(d * d) / 500);
    }
    const n = flowers.filter((f) => f.dead === null).length;
    if (say) say.textContent = `${SAY[kind]}, sown at the foot of the page. ${n} ${n === 1 ? "flower" : "flowers"} in the verge.`;
    if (calm) draw();
  }
  // a gust: a front that goes through the verge from the left, bending it the stronger it is. The verge's own and a
  // sent one walk across and hurry the sky in the letters; the page's (wind:gust) is through in under a second, and
  // only the grass answers it
  function gust(strength = 1, loud = true, brief = false) {
    if (calm) return;
    gustNo++;
    const w = lerp(120, 190, strength) * clamp(W / 1440, 0.5, 1.2);
    const speed = brief ? (W + w * 6) / 0.85 : lerp(260, 620, strength) * clamp(W / 1440, 0.55, 1.3);
    gusts.push({ x0: -w * 2, t0: time, speed, w, s: lerp(0.25, 0.95, strength) });
    if (!brief) gustSky?.(strength);
    if (loud && gustBtn) {
      gustBtn.classList.add("is-blowing");
      setTimeout(() => gustBtn.classList.remove("is-blowing"), 1400);
    }
    if (loud && say) say.textContent = "A gust goes through the verge.";
  }

  cv.addEventListener("click", (e) => {
    const r = cv.getBoundingClientRect();
    sow(clamp(e.clientX - r.left, 4, W - 4));
  });
  sowBtn?.addEventListener("click", () => sow(W * lerp(0.1, 0.9, rnd(sown * 13 + 7))));
  gustBtn?.addEventListener("click", () => gust(1));

  const start = () => {
    if (!size()) return false;
    if (calm) {
      // one still frame: the grass leaning in the wind, as a photograph would have it
      for (const b of blades) b.a = wind(b.x, b, 0);
      draw();
    }
    return true;
  };
  let ready = start();
  let lastW = W;
  new ResizeObserver(() => {
    if (printing()) return; // no grass in print, and nothing to measure again for it
    const r = cv.getBoundingClientRect();
    if (Math.abs(r.width - lastW) < 1 && Math.abs(r.height - H) < 1 && ready) return;
    ready = start();
    lastW = W;
  }).observe(cv);
  if (calm) return;

  onScreen(wrap, (v) => (visible = v), "0px");
  // the page's wind: every gust that goes down the page (and every one the cover sends) goes through the verge too,
  // while it is on screen
  on("wind:gust", ({ strength = 0.6 } = {}) => visible && gust(strength, false, true));
  loopWhileVisible(wrap, (t, dt) => {
    if (!ready && !(ready = start())) return;
    step(t, dt);
    draw();
  });
}

// the four flowers, small, seen from a little above, in the last of the light: lit from the left, the low sun
// coming through the petals at their edges, and the far side of each head in the evening's shade
function drawHead(g, kind, r) {
  const ell = (x, y, rx, ry, rot = 0) => {
    g.beginPath();
    g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
    g.fill();
  };
  const glow = (x, y, r0, r1, inner, outer) => {
    const gr = g.createRadialGradient(x, y, r0, x, y, r1);
    gr.addColorStop(0, inner);
    gr.addColorStop(1, outer);
    return gr;
  };
  if (kind === "poppy") {
    // four papery petals, cupped: two behind, two in front, their edges lit through
    g.fillStyle = glow(0, r * 0.1, r * 0.1, r * 1.1, "#7d1d0e", "#d2482a");
    ell(-r * 0.4, -r * 0.2, r * 0.66, r * 0.58, -0.2);
    ell(r * 0.42, -r * 0.2, r * 0.64, r * 0.56, 0.2);
    g.fillStyle = glow(0, -r * 0.1, r * 0.15, r * 1.05, "#9e2812", "#e0552e");
    ell(-r * 0.3, r * 0.12, r * 0.62, r * 0.54, 0.15);
    ell(r * 0.34, r * 0.14, r * 0.6, r * 0.52, -0.15);
    // the dark blotches at the heart, and the seed head's grey-green crown
    g.fillStyle = "#1a120e";
    ell(0, -r * 0.1, r * 0.3, r * 0.22);
    g.fillStyle = "#6f7652";
    ell(0, -r * 0.14, r * 0.15, r * 0.11);
  } else if (kind === "marigold") {
    g.fillStyle = "#d98a22";
    for (let i = 0; i < 15; i++) {
      const a = (i / 15) * Math.PI * 2;
      ell(Math.cos(a) * r * 0.6, Math.sin(a) * r * 0.6, r * 0.42, r * 0.17, a);
    }
    g.fillStyle = "#eca43a";
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2 + 0.28;
      ell(Math.cos(a) * r * 0.36, Math.sin(a) * r * 0.36, r * 0.3, r * 0.14, a);
    }
    g.fillStyle = "#7a3d0e";
    ell(0, 0, r * 0.2, r * 0.2);
  } else if (kind === "scabious") {
    // a pincushion: a ring of frilled outer florets round a dome of small ones
    g.fillStyle = "#7a5b98";
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      ell(Math.cos(a) * r * 0.64, Math.sin(a) * r * 0.64, r * 0.36, r * 0.3, a);
    }
    g.fillStyle = glow(-r * 0.15, -r * 0.15, r * 0.05, r * 0.6, "#b7a0cf", "#8a6ca8");
    ell(0, 0, r * 0.56, r * 0.56);
    g.fillStyle = "rgba(236, 226, 244, 0.85)";
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4;
      const d = Math.sqrt((i + 0.5) / 9) * r * 0.42;
      ell(Math.cos(a) * d, Math.sin(a) * d, r * 0.055, r * 0.055);
    }
  } else {
    // cornflower: a ring of ragged funnels, the inner florets darker
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      g.save();
      g.rotate(a);
      g.beginPath();
      g.moveTo(r * 0.18, -r * 0.08);
      g.lineTo(r * 0.9, -r * 0.3);
      g.lineTo(r * 1.0, -r * 0.14);
      g.lineTo(r * 0.9, -r * 0.04);
      g.lineTo(r * 1.0, r * 0.08);
      g.lineTo(r * 0.9, r * 0.26);
      g.lineTo(r * 0.18, r * 0.08);
      g.closePath();
      g.fillStyle = i % 2 ? "#4468b8" : "#5279c6";
      g.fill();
      g.restore();
    }
    g.fillStyle = "#2b2f66";
    ell(0, 0, r * 0.3, r * 0.3);
    g.fillStyle = "#4b3f86";
    ell(0, 0, r * 0.16, r * 0.16);
  }
  // the light: warm on the sunward side, the far side gone into the evening
  g.globalCompositeOperation = "source-atop";
  const sun = g.createLinearGradient(-r, -r * 0.4, r, r * 0.4);
  sun.addColorStop(0, "rgba(255, 214, 160, 0.34)");
  sun.addColorStop(0.45, "rgba(255, 214, 160, 0)");
  sun.addColorStop(0.6, "rgba(12, 14, 20, 0)");
  sun.addColorStop(1, "rgba(12, 14, 20, 0.42)");
  g.fillStyle = sun;
  g.fillRect(-r * 1.6, -r * 1.6, r * 3.2, r * 3.2);
  g.globalCompositeOperation = "source-over";
}
