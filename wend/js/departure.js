// #departure: the board (the preloader), the hero's live departure board, and the hero's moves (the compact hero's
// turn and falling board; every hero's exit under the header).
//
// The board shows under html.board (the first visit in a tab). Its clock is the progress bar: 06:40 → 07:10 in step
// with the real bytes of the critical set (sky.assets), never faster than 1.2 s, never slower than 7 s, and each minute
// punches a real hole in the board (the valley shows through it). At 07:10: "Casting off", a 300 ms hold, then the
// clock flies to the header clock while the board slides up off the valley; the hero rises. Then boarded: html.board
// off, html.is-boarded on, sessionStorage wend:boarded, emit("boarded"). The fallback (any error) fades the board out.
// Someone at the keyboard (a key, or a focus moving under the board) cuts it short to that fade at once; the section's
// inline script hears them from the board's first paint, and keeps main aria-busy until the board has gone. A repeat
// visit has no board: the valley fades up from indigo in 400 ms.
// The poster book is boarded at once.
import { on, emit, store, gsap, lenis, ease } from "./core.js";
import { journey } from "./journey.js";
import { nextDeparture } from "./route.js";
import { schedulePost, postHead, POST } from "./departure-post.js";
import { altitudeAt, dropOf } from "./legs/valley.js";

const MIN = 1.2, MAX = 7, HOLD = 300, FLY = 900;
const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const kB = (b) => `${Math.max(0, Math.round(b / 1024)).toLocaleString("en-GB")} kB`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export default function init(root, env) {
  const h = document.documentElement;
  const sky = env.mode === "live" ? env.sky : null;
  const board = root.querySelector(".gate");
  liveBoard(root);

  const post = sky ? morningPost(sky) : null;
  const main = document.querySelector("main");
  let finished = false;
  const boarded = () => {
    if (finished) return;
    finished = true;
    main?.removeAttribute("aria-busy");
    h.classList.add("is-boarded");
    store.set("boarded", "1");
    emit("boarded");
    post?.();
  };
  const gone = () => {
    h.classList.remove("board");
    board?.classList.add("is-gone");
    unlock();
  };
  if (!sky || !board) { boarded(); gone(); return; }

  h.classList.add("board-run");
  hero(root, sky);
  // the loop lands on the hero as it is: no rise, and the morning post goes again (undrawn until then)
  on("loop", () => {
    root.classList.add("is-instant");
    setTimeout(() => root.classList.remove("is-instant"), 400);
    if (finished) post();
  });

  const fade = () => {
    board.classList.add("is-fading");
    sky.wake(450);
    boarded();
    setTimeout(gone, 420);
  };

  if (!h.classList.contains("board")) {
    // a repeat visit: the indigo the valley fades up from
    Promise.race([sky.ready, wait(MAX * 1000)]).then(fade, fade);
    return;
  }
  lock();
  try {
    runBoard(board, sky, boarded, gone, fade);
  } catch (e) {
    console.warn("[wend] the board fell back to a fade:", e);
    fade();
  }
}

// ── the morning post ──────────────────────────────────────────────────────────────────────────────────────────────
// It leaves POST.delay s after boarding (and again after each loop) and draws itself in POST.draw s. The stage is kept
// awake for it only while someone can see it: the departure on screen, the sky not yet given over to the climb
// (p < 0.6), the tab visible. The trail is a function of the clock, so when the valley is next drawn it is simply
// further along, or done. Returns "start the post now".
function morningPost(sky) {
  let raf = 0, timer = 0;
  const seen = () => !document.hidden && journey.state.id === "departure" && journey.p("departure") < 0.6;
  const pump = () => {
    raf = 0;
    const now = performance.now() / 1000;
    if (now < POST.t0 || postHead(now) >= 1 || !seen()) return;
    sky.wake(120);
    raf = requestAnimationFrame(pump);
  };
  const kick = () => { if (!raf && POST.t0 < Infinity) pump(); };
  journey.onFrame(kick);
  document.addEventListener("visibilitychange", kick);
  return () => {
    schedulePost();
    clearTimeout(timer);
    timer = setTimeout(kick, POST.delay * 1000 + 20);
  };
}

// ── the hero's frame, from journey.scrollY (the real scroll, read at the start of the frame: the panes move with it) ─
// The compact hero (portrait, and landscape under 520 px tall: the CSS decides which layout uses these): once under
// way the head turns over to the lede in the same place at the top (.is-turned, with hysteresis), and the board, which
// stays on the pier, falls away with the pines as we lift (--drop: the pines' drop at this p, so it leaves the screen
// before the climb).
// Every layout: once the pane lets go of the header (p 0.45), each part of the text that rides in it (the head and the
// foot; on the compact hero the head and the lede) fades as it nears the header, --exit 1 → 0 over the last `reach`
// px, so it has gone before it gets there; once faint it is .is-past, out of the pointer's reach.
function hero(root, sky) {
  const text = root.querySelector(".departure__text"), board = root.querySelector(".departure__board");
  const head = root.querySelector(".departure__head"), foot = root.querySelector(".departure__foot");
  const slip = root.querySelector(".departure__slip"), pane = text?.closest(".beat__in");
  const sec = journey.sec("departure");
  if (!text || !board || !head || !foot || !slip || !pane || !sec) return;
  const compact = matchMedia("(max-aspect-ratio: 4/5), (max-height: 520px)");
  let fh = 0, H = 0, reach = 1, parts = [], drop = "", flip = false, away = false, far = false;
  // where a part sits in its pane, from layout offsets (the rise's and the turn's translates don't count)
  const topIn = (el) => { let y = 0; for (let e = el; e && e !== pane; e = e.offsetParent) y += e.offsetTop; return y; };
  // layout reads: only here (at the start, after each layout, when the fonts arrive)
  const measure = () => {
    fh = sky.layout("valley")?.fh || innerHeight;
    H = innerHeight;
    // (the compact lede sits right under the header: a short fade, so it reads for as long as it can)
    reach = compact.matches ? 72 : Math.min(150, Math.max(72, 0.14 * H));
    for (const o of parts) { o.el.style.removeProperty("--exit"); o.el.classList.remove("is-past"); }
    parts = (compact.matches ? [head, slip] : [head, foot]).map((el) => ({ el, top: topIn(el), exit: 1, past: false }));
    drop = ""; far = false;
  };
  measure();
  on("resize", measure);
  document.fonts?.ready.then(measure);
  // where the pane lets go of the header, and a part's exit with the scroll at y
  const y1 = () => sec.beats[0]?.y1 ?? sec.top + 0.45 * sec.len;
  const exitAt = (o, y) => Math.round(1000 * Math.min(1, Math.max(0, (o.top - (y - y1())) / reach))) / 1000;
  // the keyboard reaches a link in a part that has gone (it still takes the focus): the ship glides back to where that
  // part is whole again (on the compact hero, no earlier than the lede's turn). Not a cue: a focus outside the Tab
  // order (a jump or the loop putting it on the h1: they steer the ship themselves), or a part that is whole where the
  // ship is going. That is read now, from the scroll (Lenis's target while it glides), never from the last frame's
  // exit: in the frame after a jump (the loop, a data-jump, ?at, a resize) that is still the old place's.
  text.addEventListener("focusin", (e) => {
    const o = parts.find((part) => part.el.contains(e.target));
    if (!o || e.target.tabIndex < 0 || exitAt(o, lenis?.targetScroll ?? journey.scrollY) >= 1) return;
    const at = (y1() + o.top - reach - 8 - sec.top) / sec.len;
    journey.go("departure", Math.min(0.45, Math.max(compact.matches ? 0.12 : 0, at)), { smooth: true });
  });
  journey.onFrame(() => {
    const y = journey.scrollY, p = journey.p("departure");
    // the section and its pane well behind us, and everything written in its final place: nothing to do
    const gone = p >= 1 && y > sec.top + sec.len + H;
    if (gone && far) return;
    far = gone;
    const q = sec.len > 0 ? (y - sec.top) / sec.len : 0;
    const f = flip ? q > 0.07 : q > 0.11;
    if (f !== flip) { flip = f; text.classList.toggle("is-turned", f); }
    const d = `${(dropOf(2, altitudeAt(p)) * fh).toFixed(1)}px`;
    if (d !== drop) { drop = d; board.style.setProperty("--drop", d); }
    const w = p > 0.985;
    if (w !== away) { away = w; board.classList.toggle("is-away", w); }
    for (const o of parts) {
      const e = exitAt(o, y);
      if (e !== o.exit) { o.exit = e; if (e < 1) o.el.style.setProperty("--exit", e); else o.el.style.removeProperty("--exit"); }
      const past = e < 0.3;
      if (past !== o.past) { o.past = past; o.el.classList.toggle("is-past", past); }
    }
  });
}

// ── the board ─────────────────────────────────────────────────────────────────────────────────────────────────────
function runBoard(board, sky, boarded, gone, fade) {
  const panel = board.querySelector(".gate__panel");
  const time = board.querySelector(".gate__time");
  const status = board.querySelector(".gate__status");
  const punches = [...board.querySelectorAll(".gate__holes .punch")];
  const N = punches.length || 30;
  const start = performance.now();
  let frac = 0, bytes = 0, total = 0, label = "the valley", ready = false, shown = -1, handed = false;

  const off = sky.assets.onProgress((e) => {
    bytes = e.bytes || 0; total = e.totalBytes || 0;
    frac = total > 0 ? bytes / total : e.total ? e.loaded / e.total : 0;
    if (e.label) label = e.label;
  });
  sky.ready.then(() => { ready = true; }, () => { ready = true; });

  // the board's paper, with its holes cut: measured once (and again on resize and when the fonts arrive)
  const R = 4, holes = punches.map(() => ({ r: 0, t0: -1 }));
  const sheet = paper(panel, N);
  const measure = () => {
    const b = panel.getBoundingClientRect();
    sheet.layout(b.width, b.height, punches.map((p) => {
      const q = p.getBoundingClientRect();
      return [q.left - b.left + q.width / 2, q.top - b.top + q.height / 2];
    }));
  };
  measure();
  addEventListener("resize", measure);
  document.fonts?.ready.then(measure);

  // someone at the keyboard (html.board-cut, from the section's inline script: a key that is not a shortcut, or a
  // focus moving; also a focus that moved before that script ran): no clock to watch, only the fade, at once. The
  // stage shows the valley's still until the valley is ready.
  const h = document.documentElement;
  const quit = () => { removeEventListener("keydown", hear, true); removeEventListener("focusin", hear, true); };
  const cut = () => {
    quit();
    if (handed) return;
    handed = true;
    off?.();
    removeEventListener("resize", measure);
    fade();
  };
  const hear = () => { if (h.classList.contains("board-cut")) cut(); };
  addEventListener("keydown", hear, true);
  addEventListener("focusin", hear, true);
  const a = document.activeElement;
  if (h.classList.contains("board-cut") || (a && a !== document.body)) cut();

  const tick = () => {
    const now = performance.now();
    const t = (now - start) / 1000;
    let f = Math.min(frac, t / MIN);
    if (!ready) f = Math.min(f, (N - 0.5) / N);
    if (t >= MAX) f = 1;
    const m = Math.max(0, Math.min(N, Math.floor(f * N + 1e-6)));
    if (m !== shown) {
      for (let i = Math.max(0, shown); i < m; i++) {
        holes[i].t0 = now;
        punches[i].style.setProperty("--chad-x", `${((i * 37) % 7) - 3}px`);
        punches[i].classList.add("is-on");
      }
      shown = m;
      time.textContent = hhmm(400 + m);
    }
    // each hole opens in 120 ms: only the opening ones are touched
    let opening = false;
    holes.forEach((o, i) => {
      if (o.t0 < 0 || o.r >= R) return;
      o.r = R * ease.buoy(Math.min(1, (now - o.t0) / 120));
      sheet.cut(i, o.r);
      opening = true;
    });
    if (!handed) {
      status.textContent = m >= N ? "Casting off" : total > 0 ? `Loading ${label} · ${kB(bytes)} of ${kB(total)}` : `Loading ${label}`;
      sky.wake(250);
    }
    if (m >= N && !handed) { handed = true; off?.(); quit(); handOff(); }
    if (opening || !handed) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);

  async function handOff() {
    sky.wake(HOLD + FLY + 600);
    await wait(HOLD);
    try {
      flyAndLift(board, panel, time, boarded, () => { removeEventListener("resize", measure); gone(); });
    } catch (e) {
      console.warn("[wend] the board fell back to a fade:", e);
      removeEventListener("resize", measure);
      fade();
    }
  }
}

// The board's paper: an indigo sheet under the panel's content, its mask cutting the 30 minute holes and the torn
// perforation along its foot. Opening a hole changes one circle's radius; nothing is re-encoded.
function paper(panel, n) {
  const NS = "http://www.w3.org/2000/svg";
  const el = (tag, at = {}) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); return e; };
  const svg = el("svg", { class: "gate__paper", "aria-hidden": "true", focusable: "false" });
  const mask = el("mask", { id: "gate-holes", maskUnits: "userSpaceOnUse", x: 0, y: 0 });
  const white = el("rect", { fill: "#fff" }), tear = el("path", { fill: "#000" });
  const cuts = Array.from({ length: n }, () => el("circle", { r: 0, fill: "#000" }));
  const ink = el("rect", { fill: "currentColor", mask: "url(#gate-holes)" });
  const defs = el("defs");
  mask.append(white, tear, ...cuts);
  defs.append(mask);
  svg.append(defs, ink);
  panel.prepend(svg);
  panel.classList.add("has-paper");
  const size = (e, w, h) => { e.setAttribute("width", w); e.setAttribute("height", h); };
  return {
    layout(w, h, centres) {
      w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
      for (const e of [svg, mask, white, ink]) size(e, w, h);
      centres.forEach(([x, y], i) => { cuts[i]?.setAttribute("cx", x.toFixed(1)); cuts[i]?.setAttribute("cy", y.toFixed(1)); });
      let d = "";
      for (let x = 5; x < w; x += 10) d += `M${x - 2} ${h - 7}a2 2 0 1 0 4 0a2 2 0 1 0 -4 0Z`;
      tear.setAttribute("d", d);
    },
    cut(i, r) { cuts[i]?.setAttribute("r", r.toFixed(2)); },
  };
}

// The clock flies to the header clock's place while the board slides up; the hero rises a third of the way through.
// The clock keeps the board's cloud while the board is under it and takes the header's ink as the board's edge passes
// it, so it never sits dark on the dark board.
function flyAndLift(board, panel, time, boarded, done) {
  const target = document.getElementById("hdr-clock");
  if (!target || !gsap) throw new Error("no header clock");
  const a = time.getBoundingClientRect(), b = target.getBoundingClientRect();
  const fs0 = parseFloat(getComputedStyle(time).fontSize), tcs = getComputedStyle(target);
  const fs1 = parseFloat(tcs.fontSize);
  if (!(a.width > 0 && b.width > 0 && fs0 > 0 && fs1 > 0)) throw new Error("nothing to measure");

  const fly = document.createElement("span");
  fly.className = "gate__fly";
  fly.setAttribute("aria-hidden", "true");
  fly.textContent = time.textContent;
  board.append(fly);
  // its box at the end: the header's figures (wdth 100, weight 400, no tracking), measured unscaled
  fly.style.cssText = "font-stretch:100%;font-weight:400;letter-spacing:0";
  const end = fly.getBoundingClientRect();
  fly.style.cssText = "";
  const f0 = fly.getBoundingClientRect();
  const s = fs1 / fs0;
  const x0 = a.left + (a.width - f0.width) / 2, y0 = a.top + (a.height - f0.height) / 2;
  const x1 = b.left + b.width / 2 - (s * end.width) / 2, y1 = b.top + b.height / 2 - (s * end.height) / 2;
  const H = panel.getBoundingClientRect().height;
  const cloud = rgb(getComputedStyle(fly).color), ink = rgb(tcs.color);
  if (!cloud || !ink) throw new Error("no colours");
  time.style.visibility = "hidden";

  const lift = { k: 0 };
  let last = "";
  const paint = () => {
    panel.style.transform = `translate3d(0, ${(-lift.k * (H + 2)).toFixed(2)}px, 0)`;
    const foot = H * (1 - lift.k);
    const y = +gsap.getProperty(fly, "y"), sc = +gsap.getProperty(fly, "scale");
    const top = y + sc * f0.height * 0.18, bot = y + sc * f0.height * 0.86;   // the figures' ink, near enough
    const k = Math.min(1, Math.max(0, (bot - foot) / Math.max(1, bot - top)));
    const c = `rgb(${cloud.map((v, i) => Math.round(v + (ink[i] - v) * k)).join(", ")})`;
    if (c !== last) { last = c; fly.style.color = c; }
  };
  gsap.set(fly, { x: x0, y: y0, scale: 1 });
  const tl = gsap.timeline({ onUpdate: paint, onComplete: () => {
    document.documentElement.classList.remove("board");      // the header clock shows where this one landed
    gsap.to(fly, { opacity: 0, duration: 0.12, ease: "none", onComplete: () => { fly.remove(); done(); } });
  } });
  tl.to(fly, { x: x1, y: y1, scale: s, fontStretch: "100%", fontWeight: 400, letterSpacing: 0, duration: FLY / 1000, ease: "buoy" }, 0);
  tl.to(lift, { k: 1, duration: FLY / 1000, ease: "trim" }, 0);
  tl.call(boarded, null, 0.3);
}
const rgb = (s) => { const m = String(s).match(/[\d.]+/g); return m && m.length >= 3 ? m.slice(0, 3).map(Number) : null; };

// ── scroll lock while the board is up (no overflow change: the scrollbar never jumps) ──────────────────────────────
const KEYS = new Set([" ", "PageDown", "PageUp", "ArrowDown", "ArrowUp", "Home", "End"]);
const stop = (e) => e.preventDefault();
const stopKey = (e) => { if (KEYS.has(e.key) && !e.target.closest?.("input, textarea, select, [contenteditable]")) e.preventDefault(); };
let locked = false;
function lock() {
  if (locked) return;
  locked = true;
  lenis?.stop();
  addEventListener("wheel", stop, { passive: false });
  addEventListener("touchmove", stop, { passive: false });
  addEventListener("keydown", stopKey);
}
function unlock() {
  if (!locked) return;
  locked = false;
  removeEventListener("wheel", stop);
  removeEventListener("touchmove", stop);
  removeEventListener("keydown", stopKey);
  lenis?.start();
}

// ── the hero's departure board: live from route.nextDeparture() (the visitor's clock), once a minute ──────────────
function liveBoard(root) {
  const cells = {
    next: root.querySelector('[data-board="next"]'),
    in: root.querySelector('[data-board="in"]'),
    berths: root.querySelector('[data-board="berths"]'),
  };
  if (!cells.next) return;
  let first = true;
  const write = () => {
    const n = nextDeparture(new Date());
    const v = { next: `07:10 · ${n.label}`, in: n.boardsIn, berths: String(n.berthsLeft) };
    for (const k in cells) {
      const el = cells[k];
      if (!el || el.textContent === v[k]) continue;
      el.textContent = v[k];
      // a figure that changes while you watch turns over, like a board's flap
      if (!first && !document.documentElement.classList.contains("poster")) {
        el.classList.remove("is-flip");
        requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add("is-flip")));
      }
    }
    first = false;
  };
  write();
  const next = () => setTimeout(() => { write(); next(); }, 60000 - (Date.now() % 60000) + 50);
  next();
}
