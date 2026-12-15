// Wend — #clearline: the paperwork laid over the clear line.
//
// The Sky draws the cruise, the Lookout and the stop (js/legs/astronaut.js). This module keeps the two cloud slips in
// step with it, every frame the journey moves, and writes only:
//   --cl-line   the crew line's fade: in during #climb's last screen (its beat is at rest under the header from p 0),
//               out at p 0.33–0.37, so 09:40 (p 0.38, where the timetable lands) is the painting as painted;
//   --cl-board  "On board": in at p 0.41–0.45 where it lies along the foot, under the painted word; where it has to
//               go elsewhere (phones and portrait screens: the band of sky above the word; a short screen in
//               landscape: over the word, which steps back under it) it waits for the pass, 0.62–0.66, so the stop is
//               the painting, the Lookout and the PA. Out at 0.85–0.89, so the obscura (#rome) takes the picture with
//               nothing laid over it. (The beats and the rule for a short screen are shared with the leg:
//               js/clearline-slips.js, so this module never loads the leg.)
//   data-line, data-board "off" when a slip is faded right out (CSS lets the pointer through it; its text stays in the
//               reading order and the tab order, and focusing the link in it brings it into view: see focusin);
//   and, on load and resize only, where things go: data-fit/data-head/data-list, --cl-c and --cl-band (see
//   30-clearline.css).
// The fades are pure functions of the scroll. In the poster book none of this runs.
import { on, span } from "./core.js";
import { journey } from "./journey.js";
import { SLIPS, crowded, nudge } from "./clearline-slips.js";

const GAP = 12;                // px kept clear between a slip and the painted word or the Lookout's helmet
const FOOT = 16;               // the board's grid padding at the foot of the screen (--s4)
const HELMET = 0.5398;         // the top of the Lookout's helmet, frame v (legs.json lookoutBox)
const SKY = 24;                // px kept clear under the header (--s5)

export default function init(root, env) {
  const sky = env.sky;
  if (env.mode !== "live" || !sky) return;
  const board = root.querySelector(".clearline__board");
  const grid = root.querySelector(".clearline__grid--board");
  const head = root.querySelector(".clearline__head");
  const lineGrid = root.querySelector(".clearline__beat--line .clearline__grid");
  const stacked = matchMedia("(max-aspect-ratio: 4/5)");
  let mctx = null;
  let fit = "foot";

  // the painted word as the Sky draws it at rest: { cap, base } (px from the top of the screen), from the same layout,
  // measured on a 2D canvas the way the type plane measures it (its ink spans x0–x1)
  const word = (L, W, H) => {
    const t = L.type;
    if (!t) return null;
    const v = t.view;
    const x0 = v ? v.x0 * W : L.origin[0] + (t.x0 ?? 0.06) * L.fw, x1 = v ? v.x1 * W : L.origin[0] + (t.x1 ?? 0.94) * L.fw;
    // the landscape word is placed across the viewport but sits on the frame's horizon (see the leg)
    const base = L.portrait && v ? v.baseline * H : L.origin[1] + (t.baseline ?? 0.69) * L.fh;
    mctx ||= document.createElement("canvas").getContext("2d");
    mctx.font = `${Math.round((t.weight || 200) / 25) * 25} 200px "Archivo X"`;
    const m = mctx.measureText(t.text || "CLEARLINE");
    const k = (x1 - x0) / Math.max(1, m.actualBoundingBoxLeft + m.actualBoundingBoxRight);
    return { cap: base - m.actualBoundingBoxAscent * k, base };
  };
  // the Lookout's rock at rest: { top (his helmet), right } in px
  const lookout = (L) => {
    const d = sky.data?.("astronaut")?.planes?.find((q) => q.z === 3);
    if (!d) return null;
    const R = L.rest(3), B = d.box;
    return { top: R.y + ((HELMET - B[1]) / B[3]) * R.h, right: R.x + R.w + nudge(R, document.documentElement.clientWidth) };
  };
  // the first grid column whose left edge clears x (1-based), from the board's grid as laid out
  const columnAfter = (x) => {
    const cs = getComputedStyle(grid), r = grid.getBoundingClientRect();
    const tracks = cs.gridTemplateColumns.split(" ").map(parseFloat).filter((n) => n > 0);
    const gap = parseFloat(cs.columnGap) || 0, n = tracks.length || 1;
    let left = r.left + (parseFloat(cs.paddingLeft) || 0);
    let c = 1;
    for (; c < n && left < x; c++) left += tracks[c - 1] + gap;
    return Math.max(n >= 24 ? 2 : 1, Math.min(c, Math.floor(n / 2) + 1));
  };
  // lay it out one way: its height, or Infinity where its columns overrun the slip
  const place = (f, head, list) => {
    fit = f;
    if (root.dataset.fit !== f) root.dataset.fit = f;
    if (root.dataset.head !== head) root.dataset.head = head;
    if (root.dataset.list !== list) root.dataset.list = list;
    return board.scrollWidth > board.clientWidth + 1 ? Infinity : board.offsetHeight;
  };
  // the first of these that is at most `room` tall (false: none is)
  const first = (tries, room) => tries.some((t) => place(...t) <= room);
  // the shortest of these
  const shortest = (tries) => {
    let best = null;
    for (const t of tries) {
      const h = place(...t);
      if (!best || h < best.h) best = { t, h };
    }
    place(...best.t);
  };

  // ── layout reads: load and resize only ──
  const measure = () => {
    const W = document.documentElement.clientWidth, H = innerHeight;
    let L = null, m = null, lk = null;
    try { L = sky.layout("astronaut"); m = L && word(L, W, H); lk = L && lookout(L); } catch {}
    delete root.dataset.wide;
    if (stacked.matches) {
      // phones and portrait screens: the band of clear sky ends above the painted word and above his helmet
      let foot = m ? m.cap : 0.69 * H;
      if (lk && L.portrait) foot = Math.min(foot, lk.top);
      root.style.setProperty("--cl-band", `${Math.max(0, Math.round(H - foot + GAP))}px`);
      place("band", "top", "table");
    } else if (crowded(W, H)) {
      // a short screen in landscape: no room above or below the word, so both slips go over it from the top, across
      // the page, and the leg lets the word step back under them; On board waits for the pass
      shortest([["top", "side", "run"], ["top", "top", "run"]]);
    } else {
      // landscape: On board along the foot, clear of his rock, under the word: five columns with the head on top,
      // or beside them where the foot is shallow, or else run in as one paragraph (a narrow or shallow foot).
      // Where none of those fits (a squarish window), in the sky between the header and the word, during the pass
      const base = m ? m.base : 0.69 * H, cap = m ? m.cap : 0.55 * H;
      const header = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--header")) || 64;
      // the crew line, upper left, ends above the word; where it would not, it takes the width of the page
      const crew = () => header + (parseFloat(getComputedStyle(lineGrid).paddingTop) || 0) + head.offsetHeight;
      if (crew() > cap - GAP) root.dataset.wide = "";
      root.style.setProperty("--cl-c", lk ? columnAfter(lk.right + 16) : 8);
      root.style.setProperty("--cl-band", `${Math.max(0, Math.round(H - cap + GAP))}px`);
      const foot = [["foot", "top", "cols"], ["foot", "side", "cols"], ["foot", "side", "run"], ["foot", "top", "run"]];
      if (!first(foot, H - base - GAP - FOOT) && !first([["sky", "top", "run"], ["sky", "side", "run"]], cap - GAP - header - SKY)) shortest(foot);
    }
    want.line = want.board = -1;   // write again on the next frame
    sync();
  };

  // ── DOM writes, every frame the journey moves (only what changed) ──
  const want = { line: -1, board: -1 };
  const level = (k, v) => {
    v = Math.round(v * 100) / 100;
    if (want[k] === v) return;
    want[k] = v;
    root.style.setProperty(`--cl-${k}`, v);
    const state = v === 0 ? "off" : "on";
    if (root.dataset[k] !== state) root.dataset[k] = state;
  };
  function sync() {
    const s = journey.sec("clearline");
    if (!s) return;
    const p = (journey.state.y - s.top) / s.len;            // unclamped: the crew line arrives before the section does
    level("line", span(p, -0.12, -0.04) * (1 - span(p, ...SLIPS.lineOut)));
    const a = fit === "foot" ? SLIPS.boardIn.foot : SLIPS.boardIn.sky;
    level("board", span(p, a, a + SLIPS.fadeIn) * (1 - span(p, ...SLIPS.boardOut)));
  }

  // the keyboard reaches the link in On board wherever the page is: bring the slip to where it rests in full
  board.addEventListener("focusin", () => {
    if (want.board === 1) return;
    journey.go("clearline", fit === "foot" ? 0.5 : 0.75, { smooth: true });
  });

  measure();
  on("resize", measure);
  sky.ready?.then(measure);
  document.fonts?.ready.then(measure);
  document.fonts?.load?.('200 100px "Archivo X"').then(measure, () => {});
  journey.onFrame(sync);
}
