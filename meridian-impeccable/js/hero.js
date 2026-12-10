// The hero: the headline, lede and buttons are there from the first paint; under them the departures board is hoisted
// onto the station canopy's rods and clatters into life: every cell falls from blank to its value, then the board
// runs — the earliest departure starts boarding, ships, and the board rolls up to make room for the next one; a delay
// clears now and then. The board's clock is the visitor's own time, and its departures are timed from it. Scrolling
// away, the board tips back like a sign overhead. The board holds still while you read it (pointer on its rows or
// ticker, or focus on its table), stops for good when its Pause button is pressed (for the rest of the visit), and
// everything in it rests while it is off screen.
import { $, $$, calm, gsap, ScrollTrigger, onScreen } from "./core.js";
import { Flap } from "./flap.js";

const COLS = [
  ["time", 5],
  ["dest", 16],
  ["line", 9],
  ["plat", 2],
  ["rem", 11],
];
// the departures that join at the foot as the board rolls up, each this many minutes after the one before it
const POOL = [
  [25, "ONBOARDING FLOW", "GROWTH", "3"],
  [25, "DATA EXPORT", "CORE", "4"],
  [20, "ANDROID 2.4", "MOBILE", "2"],
  [30, "PRICING PAGE", "STUDIO", "1"],
  [25, "AUDIT LOG", "PLATFORM", "5"],
  [35, "HELP CENTRE", "SUPPORT", "3"],
  [20, "DESIGN TOKENS", "STUDIO", "2"],
  [40, "Q2 PLANNING", "PRODUCT", "1"],
  [40, "SEARCH V3", "CORE", "4"],
  [35, "PARTNER API", "PLATFORM", "5"],
];
// the rows as written (shipped, boarding, on time, on time, delayed, on time), timed from the clock: minutes from now
const OFFSETS = [-15, 5, 20, 45, 70, 95];
const REMARK = { ontime: "ON TIME", boarding: "BOARDING", shipped: "SHIPPED" };
const HELD = "meridian:board-held";

const pad = (n) => String(n).padStart(2, "0");
const hm = (mins) => {
  const m = ((Math.round(mins) % 1440) + 1440) % 1440;
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
};
const minutes = (t) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};

export default function init(root) {
  const board = $("[data-board]", root);
  const tilt = $("[data-board-tilt]", root);
  const rowsEl = $$(".board__row", root);
  // the board's state, read from the page as written
  const rows = rowsEl.map((el) => ({
    el,
    status: el.dataset.status,
    values: COLS.map(([k]) => $(`.board__${k}`, el).textContent.trim()),
    flaps: null,
  }));
  for (const r of rows) r.flaps = COLS.map(([k, len]) => new Flap($(`.board__${k}`, r.el), { length: len, align: k === "plat" ? "right" : "left" }));
  const clock = $("[data-clock]", root);
  const clockFlap = clock ? new Flap(clock, { length: 5 }) : null;
  clockFlap?.el.classList.add("board__hm");
  const sec = $("[data-clock-sec]", root);
  const now = () => {
    const d = new Date();
    return [`${pad(d.getHours())}:${pad(d.getMinutes())}`, pad(d.getSeconds())];
  };
  // the departures as the clock has them: the printed 09:41 board becomes the visitor's own, rounded to five minutes
  const base = Math.round(minutes(now()[0]) / 5) * 5;
  rows.forEach((r, i) => (r.values[0] = hm(base + (OFFSETS[i] ?? OFFSETS.at(-1) + 25 * (i - OFFSETS.length + 1)))));
  // the columns the board has room for at this width (the others are in the table, off screen: they land at once)
  const shown = () => COLS.map(([k]) => ($(`.board__cols .board__${k}`, root)?.offsetWidth || 0) > 1);
  // someone is reading it: the pointer on its rows or its ticker, or keyboard focus on its table
  const reading = () => !!$(".board__table:hover, .board__foot:hover, .board__table:focus", board);

  // ── Pause: holds the rows, the ticker, the flaps and the seconds until it is pressed again (for this visit) ──
  const hold = $("[data-board-hold]", root);
  const holdLabel = hold && $("[data-board-hold-label]", hold);
  let held = false;

  // ── the clock: kept while the board is on screen (under reduced motion too: it lands, but tells the truth) ──
  let lastHM = now()[0];
  let clockId = 0;
  const tickClock = () => {
    const [t, s] = now();
    if (sec && !held) sec.textContent = s;
    if (t !== lastHM) clockFlap?.set(t, held ? { instant: true } : { speed: 0.07 });
    lastHM = t;
  };
  let visible = false;
  onScreen(
    board,
    (v) => {
      visible = v;
      clearInterval(clockId);
      if (v) {
        tickClock();
        clockId = setInterval(tickClock, 1000);
      }
    },
    "0px",
  );
  // the ticker and the boarding lamp rest (css) whenever their own part of the board is off screen, and the rows
  // only roll while one of them is in sight (on a phone the first screen shows the board's head, not its rows)
  const inSight = new Set();
  for (const el of rowsEl)
    onScreen(
      el,
      (v) => {
        el.classList.toggle("is-off", !v);
        inSight[v ? "add" : "delete"](el);
      },
      "0px",
    );
  const foot = $(".board__foot", root);
  if (foot) onScreen(foot, (v) => foot.classList.toggle("is-off", !v), "0px");

  if (calm) {
    // at rest: the board hangs in place, timed from the clock, with nothing turning
    root.classList.add("is-in");
    rows.forEach((r) => r.flaps[0].set(r.values[0], { instant: true }));
    if (clockFlap) clockFlap.set(now()[0], { instant: true });
    if (sec) sec.textContent = now()[1];
    return;
  }

  const setHeld = (v) => {
    held = v;
    board.classList.toggle("is-held", v);
    if (hold) {
      hold.setAttribute("aria-pressed", String(v));
      if (holdLabel) holdLabel.textContent = v ? "Run" : "Pause";
    }
    try {
      if (v) sessionStorage.setItem(HELD, "1");
      else sessionStorage.removeItem(HELD);
    } catch {}
    if (!v) tickClock();
  };
  if (hold) {
    hold.hidden = false;
    hold.addEventListener("click", () => setHeld(!held));
    let was = false;
    try {
      was = sessionStorage.getItem(HELD) === "1";
    } catch {}
    if (was) setHeld(true);
  }

  // every cell starts blank and falls to its value as the board is hoisted in (held, it is simply there)
  if (!held) {
    for (const r of rows) r.flaps.forEach((f) => f.set("", { instant: true }));
    clockFlap?.set("", { instant: true });
  } else {
    rows.forEach((r) => r.flaps[0].set(r.values[0], { instant: true }));
    clockFlap?.set(lastHM, { instant: true });
  }
  const start = () => {
    root.classList.add("is-in");
    if (held) return;
    setTimeout(() => {
      const vis = shown();
      rows.forEach((r, i) =>
        // (each cell falls through its last eight cards: at most forty turn at once, so the board lands as a ripple)
        r.flaps.forEach((f, j) =>
          f.set(r.values[j], { instant: held || !vis[j], delay: i * 0.12 + j * 0.06, stagger: 0.018, speed: 0.05, maxSteps: 8 }),
        ),
      );
      lastHM = now()[0];
      clockFlap?.set(lastHM, held ? { instant: true } : { delay: 0.2 });
    }, 700);
  };
  if (document.fonts?.ready) document.fonts.ready.then(start);
  else start();

  // ── the board runs ──
  let pool = 0;
  let vis = COLS.map(() => true);
  const setRow = (r, values, status, opts = {}) => {
    r.values = values;
    r.status = status;
    r.el.dataset.status = status;
    return Promise.all(
      r.flaps.map((f, j) => f.set(values[j], { instant: !vis[j], delay: (opts.delay || 0) + j * 0.05, stagger: 0.02, speed: 0.05 })),
    );
  };
  let tick = 0;
  let busy = false;
  const step = async () => {
    // nothing moves while the board is held, off screen, or being read
    if (held || !visible || !inSight.size || busy || document.hidden || reading()) return;
    busy = true;
    tick++;
    vis = shown();
    const first = rows[0];
    if (first.status === "shipped") {
      // the board rolls up: every row takes the one below it, and a new departure joins at the foot, timed after it
      const [gap, ...next] = POOL[pool++ % POOL.length];
      const data = rows.map((r) => [r.values.slice(), r.status]);
      const last = data.at(-1)[0][0];
      await Promise.all(
        rows.map((r, i) => {
          const [values, status] = i < rows.length - 1 ? data[i + 1] : [[hm(minutes(last) + gap), ...next, REMARK.ontime], "ontime"];
          return setRow(r, values, status, { delay: i * 0.08 });
        }),
      );
    } else {
      const r = rows.find((x) => x.status !== "shipped" && x.status !== "delayed") || first;
      const to = r.status === "ontime" ? "boarding" : "shipped";
      await setRow(r, [...r.values.slice(0, 4), REMARK[to]], to);
    }
    // and every few ticks a delay clears, a day at a time
    if (tick % 3 === 0) {
      const d = rows.find((x) => x.status === "delayed");
      if (d) {
        const days = parseInt(d.values[4].replace(/\D/g, ""), 10) || 1;
        if (days > 1) await setRow(d, [...d.values.slice(0, 4), `DELAYED ${days - 1}D`], "delayed");
        else await setRow(d, [...d.values.slice(0, 4), REMARK.ontime], "ontime");
      }
    }
    busy = false;
  };
  setTimeout(() => setInterval(step, 4200), 3600);

  // ── scrolling away, the board tips back overhead and the headline drifts up (it stays at full strength) ──
  if (gsap && ScrollTrigger) {
    const stage = $("[data-hero-stage]", root);
    // the tilt turns a wrapper, never the board: the board's entrance is a css transition on its own transform, and
    // a tween on the same element would read that not-yet-arrived pose as its start and hold it there for good
    gsap.fromTo(
      tilt || board,
      { rotateX: 0, scale: 1 },
      {
        rotateX: 9,
        scale: 0.965,
        transformOrigin: "50% 0%",
        ease: "none",
        immediateRender: false,
        scrollTrigger: { trigger: stage, start: "top 45%", end: "bottom top", scrub: true },
      },
    );
    gsap.to($(".hero__inner", root), {
      yPercent: -8,
      ease: "none",
      scrollTrigger: { trigger: root, start: "top top", end: "45% top", scrub: true },
    });
  }
}
