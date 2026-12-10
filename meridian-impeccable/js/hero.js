// The hero: the headline, lede and buttons are there from the first paint; under them the departures board is hoisted
// onto the station canopy's rods and clatters into life: every cell falls from blank to its value, then the board
// runs — the earliest departure starts boarding, ships, and the board rolls up to make room for the next one; a delay
// clears now and then. The board's clock is the visitor's own time, and its departures are timed from it, again at
// every change, so nothing on it has shipped later than the clock says. Scrolling away, the board tips back like a
// sign overhead. The board holds still while you read it (pointer on its rows or ticker, or focus on its table),
// stops for good when its Pause button is pressed (for the rest of the visit), and everything in it rests while it
// is off screen.
import { $, $$, calm, gsap, ScrollTrigger, onScreen } from "./core.js";
import { Flap } from "./flap.js";

const COLS = [
  ["time", 5],
  ["dest", 16],
  ["line", 9],
  ["plat", 2],
  ["rem", 11],
];
// the departures that join at the foot as the board rolls up, each this many minutes after the one before it (any
// five in a row span at most 2h15, so the board never reaches much past two hours ahead, as the printed one does)
const POOL = [
  [25, "ONBOARDING FLOW", "GROWTH", "3"],
  [20, "DATA EXPORT", "CORE", "4"],
  [30, "ANDROID 2.4", "MOBILE", "2"],
  [20, "PRICING PAGE", "STUDIO", "1"],
  [25, "AUDIT LOG", "PLATFORM", "5"],
  [30, "HELP CENTRE", "SUPPORT", "3"],
  [20, "DESIGN TOKENS", "STUDIO", "2"],
  [25, "Q2 PLANNING", "PRODUCT", "1"],
  [35, "SEARCH V3", "CORE", "4"],
  [15, "PARTNER API", "PLATFORM", "5"],
];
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
const round5 = (m) => Math.round(m / 5) * 5;
const clockNow = () => {
  const d = new Date();
  return [`${pad(d.getHours())}:${pad(d.getMinutes())}`, pad(d.getSeconds())];
};
// The times of these departures (top to bottom) as the clock has them now: what has shipped left a quarter of an hour
// before it (and the one before that half an hour), the next departure leaves five minutes after it, and each after
// that keeps its own distance from the one above. (A delay never reaches the top of the board: it clears as it gets
// there, in step().) Writes each row's time in place.
function timetable(list) {
  const base = round5(minutes(clockNow()[0]));
  const gone = list.findLastIndex((x) => x.status === "shipped");
  let at = base;
  list.forEach((x, i) => {
    at = i <= gone ? base - 15 * (gone - i + 1) : i === gone + 1 ? base + 5 : at + x.gap;
    x.values[0] = hm(at);
  });
  return list;
}

export default function init(root) {
  const board = $("[data-board]", root);
  const tilt = $("[data-board-tilt]", root);
  const rowsEl = $$(".board__row", root);
  // the board's state, read from the page as written
  // (each row keeps the distance from the one above it that the printed board gives it)
  const rows = rowsEl.map((el, i) => ({
    el,
    status: el.dataset.status,
    values: COLS.map(([k]) => $(`.board__${k}`, el).textContent.trim()),
    gap: i ? minutes($(".board__time", el).textContent) - minutes($(".board__time", rowsEl[i - 1]).textContent) : 0,
    flaps: null,
  }));
  for (const r of rows) r.flaps = COLS.map(([k, len]) => new Flap($(`.board__${k}`, r.el), { length: len, align: k === "plat" ? "right" : "left" }));
  const clock = $("[data-clock]", root);
  const clockFlap = clock ? new Flap(clock, { length: 5 }) : null;
  clockFlap?.el.classList.add("board__hm");
  const sec = $("[data-clock-sec]", root);
  const now = clockNow;
  // the departures as the clock has them: the printed 09:41 board becomes the visitor's own
  timetable(rows);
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
    if (t !== lastHM) {
      clockFlap?.set(t, held ? { instant: true } : { speed: 0.07 });
      // at rest nothing rolls, but the times still keep to the clock (they land, as everything does at rest)
      if (calm) {
        timetable(rows);
        for (const r of rows) r.flaps[0].set(r.values[0], { instant: true });
      }
    }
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
    // (one pattern with the crew names' Pause: the label says what a press will do, and the name with it)
    if (hold) {
      hold.classList.toggle("is-held", v);
      if (holdLabel) holdLabel.textContent = v ? "Resume" : "Pause";
    }
    // held, a turn still in flight lands where it was going at once: nothing moves on after Pause
    if (v) for (const f of [...rows.flatMap((r) => r.flaps), clockFlap]) if (f && f.text != null) f.set(f.text, { instant: true });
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
        // (each cell falls through its last six cards, row after row: at most about twenty turn at once, so the board
        // lands as a ripple and a slow phone is not asked for every cell in the same frames)
        r.flaps.forEach((f, j) =>
          f.set(r.values[j], { instant: held || !vis[j], delay: i * 0.2 + j * 0.07, stagger: 0.024, speed: 0.05, maxSteps: 6 }),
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
  // a row takes its next state; only the cells whose text changes turn
  const setRow = (r, { values, status, gap }, { delay = 0 } = {}) => {
    const was = r.values;
    r.values = values;
    r.status = status;
    r.gap = gap;
    r.el.dataset.status = status;
    return Promise.all(
      r.flaps.map((f, j) =>
        values[j] === was[j] ? null : f.set(values[j], { instant: !vis[j], delay: delay + j * 0.05, stagger: 0.02, speed: 0.05 }),
      ),
    );
  };
  // the board as it is, to be changed and then timed from the clock again before it is shown
  const draft = () => rows.map((r) => ({ values: r.values.slice(), status: r.status, gap: r.gap }));
  const show = (next, stagger = 0.05) => Promise.all(rows.map((r, i) => setRow(r, next[i], { delay: i * stagger })));
  let tick = 0;
  let waited = 0;
  let busy = false;
  const step = async () => {
    // nothing moves while the board is held, off screen, or being read
    if (held || !visible || !inSight.size || busy || document.hidden || reading()) return;
    busy = true;
    try {
      tick++;
      vis = shown();
      if (rows[0].status === "shipped") {
        // the board rolls up: every row takes the one below it, and a new departure joins at the foot, after it
        const [gap, ...joins] = POOL[pool++ % POOL.length];
        const next = draft().slice(1);
        next.push({ values: ["", ...joins, REMARK.ontime], status: "ontime", gap });
        // (a delay never reaches the top of the board: one still there when it rolls up has cleared, so the first
        // departure is always the next to leave and the times below it keep to the clock, Pauses or not)
        if (next[0].status === "delayed") [next[0].status, next[0].values[4]] = ["ontime", REMARK.ontime];
        await show(timetable(next), 0.08);
      } else {
        // the next departure on time starts boarding; boarding, it ships
        const next = draft();
        const r = next.find((x) => x.status !== "shipped" && x.status !== "delayed") || next[0];
        r.status = r.status === "ontime" ? "boarding" : "shipped";
        r.values[4] = REMARK[r.status];
        await show(timetable(next));
      }
      // (pressed while that was turning: the board stays as it is)
      if (held) return;
      // and now and then a delay clears (it waits out two of these checks first, as the board's days once counted)
      if (tick % 3 === 0) {
        const next = draft();
        const d = next.find((x) => x.status === "delayed");
        if (d && ++waited >= 2) {
          waited = 0;
          [d.status, d.values[4]] = ["ontime", REMARK.ontime];
          await show(timetable(next));
        }
      }
    } finally {
      busy = false;
    }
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
