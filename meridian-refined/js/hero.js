// The hero's departures board: the crew's projects as a station shows them, on split-flap cards. It runs: the earliest
// departure starts boarding, ships, and the board rolls up to make room for the next one; a delay clears now and then.
// Its clock keeps the board's own time (the departure now boarding, or else the next one due), so the rows and the
// clock always agree. The board holds still while you read it (pointer over its table, or focus on it), while it is
// paused (its Pause button, by pointer, keyboard or touch), while a slip, a note or the menu is open over the page, and
// while it is off screen. Under reduced motion it rests as written.
import { $, $$, calm, html, onScreen } from "./core.js";
import { Flap } from "./flap.js";

const COLS = [
  ["time", 5],
  ["dest", 16],
  ["line", 9],
  ["plat", 2],
  ["rem", 11],
];
const POOL = [
  ["11:45", "ONBOARDING FLOW", "GROWTH", "3"],
  ["12:10", "DATA EXPORT", "CORE", "4"],
  ["12:30", "ANDROID 2.4", "MOBILE", "2"],
  ["13:00", "PRICING PAGE", "STUDIO", "1"],
  ["13:25", "AUDIT LOG", "PLATFORM", "5"],
  ["14:00", "HELP CENTRE", "SUPPORT", "3"],
  ["14:20", "DESIGN TOKENS", "STUDIO", "2"],
  ["15:00", "Q2 PLANNING", "PRODUCT", "1"],
  ["15:40", "SEARCH V3", "CORE", "4"],
  ["16:15", "PARTNER API", "PLATFORM", "5"],
];
const REMARK = { ontime: "ON TIME", boarding: "BOARDING", shipped: "SHIPPED ✓" };

export default function init(root) {
  const board = $("[data-board]", root);
  if (!board) return;
  const table = $(".board__table", board);
  // the board's state, read from the page as written (each flap paints its cell as it is made)
  const rows = $$(".board__row", board).map((el) => ({
    el,
    status: el.dataset.status,
    values: COLS.map(([k]) => $(`.board__${k}`, el).textContent.trim()),
    flaps: null,
  }));
  for (const r of rows) r.flaps = COLS.map(([k, len]) => new Flap($(`.board__${k}`, r.el), { length: len, align: k === "plat" ? "right" : "left" }));
  const clock = $("[data-clock]", board);
  const clockFlap = clock ? new Flap(clock, { length: 5 }) : null;
  // the hour the board is at: the departure now boarding, or else the next one due
  const boardTime = () => (rows.find((r) => r.status === "boarding") || rows.find((r) => r.status === "ontime"))?.values[0];
  if (boardTime()) clockFlap?.set(boardTime(), { instant: true });

  if (calm) return;

  // ── the board runs ──
  // the columns the board has room for at this width (the others are in the table, off screen: they land at once)
  const shown = () => COLS.map(([k]) => ($(`.board__cols .board__${k}`, board)?.offsetWidth || 0) > 1);
  let pool = 0;
  let vis = COLS.map(() => true);
  const setRow = (r, values, status, opts = {}) => {
    r.values = values;
    r.status = status;
    r.el.dataset.status = status;
    return Promise.all(
      r.flaps.map((f, j) => f.set(values[j], { instant: !vis[j] || covered(), delay: (opts.delay || 0) + j * 0.05, stagger: 0.02, speed: 0.05 })),
    );
  };

  // Pause: a toggle button, pressed while the board is held. Its name stays "Pause the departures"; its pressed state
  // is aria-pressed, and the label reads "Paused" (css) while it is pressed.
  const hold = $("[data-board-hold]", board);
  let held = false;
  if (hold) {
    hold.hidden = false;
    hold.addEventListener("click", () => {
      held = !held;
      hold.setAttribute("aria-pressed", String(held));
    });
  }
  let visible = false;
  onScreen(board, (v) => (visible = v), "0px");
  // a slip, a note or the menu open over the page (core.js holds the page: html.is-held)
  const covered = () => html.classList.contains("is-held");
  // nothing moves while the board is paused, covered, off screen, or being read
  const still = () => held || covered() || !visible || document.hidden || table.matches(":hover, :focus-within");

  let tick = 0;
  let busy = false;
  const step = async () => {
    if (busy || still()) return;
    busy = true;
    tick++;
    vis = shown();
    const first = rows[0];
    if (first.status === "shipped") {
      // the board rolls up: every row takes the one below it, and a new departure joins at the foot
      const next = POOL[pool++ % POOL.length];
      const data = rows.map((r) => [r.values.slice(), r.status]);
      await Promise.all(
        rows.map((r, i) => {
          const [values, status] = i < rows.length - 1 ? data[i + 1] : [[...next, REMARK.ontime], "ontime"];
          return setRow(r, values, status, { delay: i * 0.08 });
        }),
      );
    } else {
      const r = rows.find((x) => x.status !== "shipped" && x.status !== "delayed") || first;
      const to = r.status === "ontime" ? "boarding" : "shipped";
      await setRow(r, [...r.values.slice(0, 4), REMARK[to]], to);
    }
    // and every few ticks a delay clears, a day at a time (unless the board was paused or covered meanwhile)
    if (tick % 3 === 0 && !held && !covered()) {
      const d = rows.find((x) => x.status === "delayed");
      if (d) {
        const days = parseInt(d.values[4].replace(/\D/g, ""), 10) || 1;
        if (days > 1) await setRow(d, [...d.values.slice(0, 4), `DELAYED ${days - 1}D`], "delayed");
        else await setRow(d, [...d.values.slice(0, 4), REMARK.ontime], "ontime");
      }
    }
    // the clock follows the board
    const at = boardTime();
    if (at) await clockFlap?.set(at, { speed: 0.07, instant: covered() });
    busy = false;
  };
  // covered while it turns: what is turning lands at once where it was going, and the board waits there (its next turn
  // comes on its usual beat once the last slip, note or menu has closed)
  let wasCovered = false;
  new MutationObserver(() => {
    if (covered() === wasCovered) return;
    wasCovered = covered();
    if (!wasCovered || !busy) return;
    for (const r of rows) r.flaps.forEach((f, j) => f.set(r.values[j], { instant: true }));
    if (boardTime()) clockFlap?.set(boardTime(), { instant: true });
  }).observe(html, { attributes: true, attributeFilter: ["class"] });
  setTimeout(() => setInterval(step, 4200), 3600);
}
