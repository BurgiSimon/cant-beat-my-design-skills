// Pl. VI: each index row is a book block whose fore-edge dips into the bath. Hovering dips it: the edge colours from the
// pointer's x, first rising to full height then spreading to full width (a 2-segment linear timeline played with
// tweenTo expo.out, re-targeted between rows). Paper does not un-absorb: a dipped edge stays, settling to 70 %.
import { gsap } from "gsap";
import { store } from "../core/store.js";
import { qsa } from "../core/util.js";
import { scramble } from "../core/motion.js";

export function initEdge() {
  const st = store.state;
  const els = qsa(".index__row[data-row]");
  const rows = els.map((el) => {
    const plate = +el.dataset.plate;
    const row = { el, plate, dip: { x0: 0, rise: 0, spread: 0, settled: 0 }, tl: null, tw: null, hot: false };
    // rise for the first second, spread for the next: the timeline's progress is the dip's state
    const tl = gsap.timeline({ paused: true, defaults: { ease: "none" } });
    tl.fromTo(row.dip, { rise: 0 }, { rise: 1, duration: 1 }, 0);
    tl.fromTo(row.dip, { spread: 0 }, { spread: 1, duration: 1 }, 1);
    row.tl = tl;
    store.rows.push(row);
    return row;
  });

  const name = (r) => r.el.querySelector(".index__name");
  function dip(r, x) {
    if (r.hot) return;
    for (const o of rows) if (o !== r && o.hot) leave(o);
    r.hot = true;
    r.el.classList.add("is-dipped");
    // the dip grows from where the pointer entered (or the row's left for keyboard and touch)
    if (r.dip.rise < 0.02) r.dip.x0 = x ?? r.el.getBoundingClientRect().left + 24;
    gsap.to(r.dip, { settled: 0, duration: 0.4, ease: "expo.out", overwrite: "auto" });
    if (st.calm) r.tl.progress(1);
    else r.tw = r.tl.tweenTo(r.tl.duration(), { duration: 2.0 * (1 - r.tl.progress()) + 0.2, ease: "expo.out" });
    const n = name(r);
    if (n && !st.calm) scramble(n, n.textContent, { duration: 0.5 });
  }
  function leave(r) {
    if (!r.hot) return;
    r.hot = false;
    // what has been absorbed stays; the edge settles to 70 % of its colour
    r.tw?.kill();
    r.el.classList.remove("is-dipped");
    gsap.to(r.dip, { settled: 1, duration: st.calm ? 0 : 1.2, ease: "expo.out" });
  }

  rows.forEach((r) => {
    r.el.addEventListener("pointerenter", (e) => e.pointerType !== "touch" && dip(r, e.clientX));
    r.el.addEventListener("pointerleave", (e) => e.pointerType !== "touch" && leave(r));
    // touch: a tap dips the row (and a second tap lets it settle)
    r.el.addEventListener("click", (e) => {
      if (e.pointerType === "mouse") return;
      if (r.hot) leave(r);
      else dip(r, e.clientX || undefined);
    });
  });

  // the rows' rects are cached with the sheets'
  store.measure();
  return { rows };
}
