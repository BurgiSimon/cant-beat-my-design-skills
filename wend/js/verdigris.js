// #verdigris: the section module. The painting is js/legs/verdigris.js and the turn for home js/seams/whip.js; this
// file only handles the paperwork.
//
// Live: each slip is laid down (`.is-shown`) inside its own window of the section's progress and lifted as the page
// carries it away, so the whip, the hold (p 0.6, the frame exactly as painted) and the groundrush into the Stair play
// with no paper over them. The portrait composition stacks the craft down the narrow screen, where they cross in well
// under a screen of scroll, so it has windows of its own: the line is read before the near craft arrive and the
// comparison once they have gone. The windows are read from the real scroll, the same place the sticky panes are
// drawn from (the Sky follows a damped copy of it), so a slip never disagrees with its pane. The slips stay in the
// accessibility tree throughout: only their opacity changes.
//
// On resize (the only place this file reads layout) it checks that the paper keeps off the painted name, and whether
// the next section's first lines would reach the pinned comparison; then that pane lets go early (`--vg-carry`) and
// the page carries the slip away ahead of them, so text never lies on text.
// Poster: the h2 is condensed to fit its column, like every display word.
import { fitWidth, on, clamp, phone } from "./core.js";
import { journey } from "./journey.js";

// [from, to) in p for each slip, by composition. In portrait the line sits above the name, so it may stay a little
// while z4 comes in below it (from p 0.39), and is lifted before the pass (0.45); the comparison waits until z4 has
// gone (0.82), and lying under the name it is lifted before its pane lets go (0.96, or earlier with --vg-carry)
const WINDOWS = {
  land: { line: [0.236, 0.565], table: [0.61, 0.985] },
  port: { line: [0.236, 0.44], table: [0.82, 0.94] },
};
const RHYME = 0.36;        // portrait, closer set: here the rhyme's stub takes the line's place
const HYST = 0.004;
// the painted name is placed in view space by assets/layouts/verdigris.json; its cap height per px of ink width in
// Archivo X (measured: VERDIGRIS at weight 375, and 450 in portrait)
const CAP = { land: 0.102, port: 0.105 };
const GAP = 12;            // px of sky kept between the paper and the name

export default function init(root, env) {
  if (env.mode !== "live" || !env.sky) {
    fitWidth(root.querySelector(".leg__name"), { min: 62, max: 125 });
    return;
  }
  const sky = env.sky;
  const slips = ["line", "table"].map((k) => {
    const el = root.querySelector(`.verdigris__beat--${k}`);
    return el && { k, el, inner: el.querySelector(".beat__in"), papers: [...el.querySelectorAll(".verdigris__slip")], on: false };
  }).filter(Boolean);
  const [line, table] = slips;
  const next = root.nextElementSibling;
  const theirs = next ? [...next.querySelectorAll(".beat [data-rise], .beat .slip")] : [];
  let win = WINDOWS.land, swap = false, rhyme = false;

  // where a pane's paper (the line and its stub, or the comparison) sits on screen while it is pinned under the header
  const pinned = (s) => {
    const y = parseFloat(getComputedStyle(s.inner).top);
    return { top: y + Math.min(...s.papers.map((p) => p.offsetTop)), bottom: y + Math.max(...s.papers.map((p) => p.offsetTop + p.offsetHeight)) };
  };
  const measure = () => {
    root.classList.remove("is-tight", "is-split", "is-small", "is-low", "is-close");
    table?.el.style.removeProperty("--vg-carry");
    const L = sky.layout("verdigris"), v = L?.type?.view, port = !!L?.portrait;
    const W = WINDOWS[port ? "port" : "land"];
    win = { line: W.line, table: [...W.table] };
    swap = false;
    if (!line || !table) return;
    // the name's band on screen: from its cap line to its baseline
    if (v) {
      const base = v.baseline * innerHeight, cap = base - CAP[port ? "port" : "land"] * (v.x1 - v.x0) * innerWidth;
      // (once the stub is torn off and left at the foot, only the line itself has to keep above the name)
      const head = () => (root.classList.contains("is-split") ? { ...line, papers: line.papers.slice(0, 1) } : line);
      const clear = () => pinned(head()).bottom <= cap - GAP && (port || pinned(table).top >= base + GAP);
      if (!clear()) {
        root.classList.add("is-tight");
        swap = port && phone;
        // landscape: the stub left at the foot, then the line set smaller, and only then the line dropped to the foot
        for (const k of port ? [] : ["is-split", "is-small"]) if (!clear()) root.classList.add(k);
        if (!port && !clear()) { root.classList.remove("is-split", "is-small"); root.classList.add("is-low"); }
      }
      // portrait: each of the comparison's papers wholly above the name or wholly below it (on a phone the slip at the
      // foot, its note's stub at the head); set closer where it is not
      const off = () => table.papers.every((p) => { const b = pinned({ ...table, papers: [p] }); return b.bottom <= cap - GAP || b.top >= base + GAP; });
      if (port && !off()) root.classList.add("is-close");
    }
    // the next section's first rising line, in document px, against the comparison's foot while pinned
    const me = journey.sec("verdigris");
    if (!me) return;
    const to = parseFloat(table.el.dataset.to);
    let lets = to;
    if (theirs.length) {
      const nextTop = next.getBoundingClientRect().top + scrollY;
      let first = Infinity;
      for (const el of theirs) {
        const beat = el.closest(".beat"), inner = el.closest(".beat__in");
        if (beat && inner && el.offsetHeight) first = Math.min(first, nextTop + beat.offsetTop + el.getBoundingClientRect().top - inner.getBoundingClientRect().top);
      }
      lets = Math.min(to, (first - me.top - pinned(table).bottom - 12) / me.len);
      if (lets < to) table.el.style.setProperty("--vg-carry", `${Math.round((to - lets) * me.len)}px`);
    }
    // portrait: the comparison lies under the name, so the page must never carry it up across it: it is lifted a
    // little before its pane lets go
    if (port) win.table[1] = Math.min(win.table[1], lets - 0.02);
  };

  // the real scroll (Lenis's, or the page's), as the journey read it at the start of this frame: no layout read here,
  // and no page-wide scroll listener
  const sync = () => {
    const me = journey.sec("verdigris");
    if (!me) return;
    const p = clamp((journey.scrollY - me.top) / me.len);
    for (const s of slips) {
      const [a, b] = win[s.k], h = s.on ? HYST : 0;
      const on = p >= a - h && p < b + h;
      if (on !== s.on) { s.on = on; s.el.classList.toggle("is-shown", on); }
    }
    const r = swap && p >= RHYME;
    if (r !== rhyme) { rhyme = r; root.classList.toggle("is-rhyme", r); }
  };
  measure();
  on("resize", () => { measure(); sync(); });
  // the slips' heights depend on the webfont: measure again once it is in
  document.fonts?.ready.then(() => { measure(); sync(); });
  sync();
  journey.onFrame(sync);
}
