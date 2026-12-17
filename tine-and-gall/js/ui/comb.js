// Pl. III: a rake rides the comb's tip across the tray as the scroll draws it: a beech bar with a highlight, brass
// pins at the plate's pitch running forward into the water, a dark wake where each enters, and the bar's soft shadow
// on the water (a bare cream line read as an image-comparison slider). Positions follow the recipe exactly (the engine's moving-tip rule), so the
// bar sits on the line where the colour is being dragged. The rake's travel is added to the STYLUS readout.
import { store } from "../core/store.js";
import { clamp, qs, waterClip } from "../core/util.js";
import { recipeOps, OP } from "./recipes.js";

const NS = "http://www.w3.org/2000/svg";

export function initComb({ bath } = {}) {
  const st = store.state;
  const svg = qs(".rake");
  if (!svg) return {};
  const guides = qs(".rake__guides", svg);
  const bar = qs(".rake__bar", svg);
  const el = (tag, attrs = {}, parent = bar) => {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    parent.append(n);
    return n;
  };
  // beech across the strip: a darker heart, a warm face, a lit edge (the gradient turns with the bar)
  const defs = el("defs", {}, svg);
  const wood = el("linearGradient", { id: "rake-wood", x1: 0, y1: 0, x2: 1, y2: 0 }, defs);
  [["0", "#7f5d3d"], ["0.18", "#a98259"], ["0.5", "#b8916a"], ["0.82", "#c6a27a"], ["1", "#8a6646"]].forEach(([o, c]) => el("stop", { offset: o, "stop-color": c }, wood));
  const blur = el("filter", { id: "rake-shadow", x: "-50%", y: "-50%", width: "200%", height: "200%" }, defs);
  el("feGaussianBlur", { stdDeviation: 4 }, blur);
  const shadow = el("rect", { class: "rake__shadow", filter: "url(#rake-shadow)" });
  // each pin is a brass line on a dark under-stroke, so it reads over indigo and over bone alike
  const pinsU = el("path", { class: "rake__pins-u" });
  const pins = el("path", { class: "rake__pins" });
  const wakes = el("path", { class: "rake__wakes" });
  const strip = el("rect", { class: "rake__wood", fill: "url(#rake-wood)", rx: 1.5 });
  const grain = el("path", { class: "rake__grain" });
  const lit = el("path", { class: "rake__lit" });
  const track = document.createElementNS(NS, "path");
  guides.append(track);
  st.rakeM = 0;
  let passes = [];
  let recipeKey = "";
  let asked = 0;
  let on = false;
  let lastKey = "";

  // the recipe as the engine builds it: the tray's shape and height, and the engine's tier once it is in
  async function load() {
    const t = st.tray;
    const a = t.w / Math.max(1, t.h);
    const tier = bath?.stats?.tier;
    const opts = { px: t.h, tier: tier === "low" || tier === "medium" ? tier : "high" };
    const k = `${a.toFixed(3)}:${Math.round(t.h)}:${opts.tier}`;
    if (k === recipeKey) return;
    recipeKey = k;
    const ask = ++asked;
    const ops = await recipeOps(3, a, OP.COMB, opts);
    if (ask !== asked) return; // (a later tray's answer is never overwritten by an earlier one's)
    passes = ops;
    lastKey = "";
  }
  load();
  store.on("resize", load);
  store.on("measure", load);
  store.on("bath:live", load);

  function fit() {
    svg.setAttribute("viewBox", `0 0 ${innerWidth} ${innerHeight}`);
    lastClip = "";
  }
  // the rake lives on the open water only
  let lastClip = "";
  function clipToWater() {
    const c = waterClip(st.tray, store.onScreen);
    if (c !== lastClip) svg.style.clipPath = lastClip = c;
  }
  fit();
  store.on("resize", fit);

  store.on("frame", () => {
    // T of Pl. III if it is on the water (the outgoing plate during a lift, or the current one)
    const T = st.b === 3 && st.P > 0.6 ? st.Tb : st.a === 3 ? st.Ta : null;
    let shown = null;
    let metres = 0;
    const t = st.tray;
    const h = t.h;
    const pxPerM = (t.w / 70) * 100;
    if (T != null && st.skin > 0.5) {
      for (const p of passes) {
        const a = clamp((T - p.t0) / Math.max(p.dur, 1e-4));
        metres += (a * p.len * h) / pxPerM;
        if (a > 0 && a < 1 && !shown) shown = { p, a };
      }
    }
    st.rakeM = T != null ? metres : 0;
    const vis = !!shown;
    if (vis !== on) {
      on = vis;
      svg.classList.toggle("is-on", on);
    }
    if (!on) return;
    clipToWater();
    const { p, a } = shown;
    const key = `${p.t0}:${a.toFixed(4)}:${t.x},${t.y},${t.w},${t.h}`;
    if (key === lastKey) return;
    lastKey = key;
    // the engine's moving tip: tp = -(tw + 0.12) + a (len + 2 (tw + 0.12)) along M from the op's origin
    const tw = p.tipW ?? 0.1;
    const tp = -(tw + 0.12) + a * (p.len + 2 * (tw + 0.12));
    const Mx = Math.cos(p.phi);
    const My = Math.sin(p.phi);
    const across = Math.abs(Mx) > 0.5; // gelgit: the bar is vertical and moves across
    const toX = (u) => t.x + u * h;
    const toY = (v) => t.y + v * h;
    const A = t.w / h;
    let pd = "";
    let wd = "";
    let gd = "";
    // the pins' tips are on the drag line (where the colour moves); the bar trails behind them over combed water
    const pinLen = 24;
    const W = 12;
    const f = (n) => n.toFixed(1);
    let bx, by, bw, bh, gr, li;
    if (across) {
      const X = toX(p.x + tp);
      for (let v = p.y; v <= 1.0001; v += p.pitch) {
        const Y = f(toY(v));
        pd += `M${f(X - pinLen)} ${Y}H${f(X)}`;
        wd += `M${f(X)} ${Y}h0`;
        gd += `M${t.x} ${Y}H${f(X - pinLen)}`;
      }
      [bx, by, bw, bh] = [X - pinLen - W, t.y - 4, W, t.h + 8];
      gr = `M${f(bx + 3.5)} ${by}V${by + bh}M${f(bx + 7.5)} ${by}V${by + bh}`;
      li = `M${f(bx + W - 0.5)} ${by}V${by + bh}`;
      wood.setAttribute("x2", 1);
      wood.setAttribute("y2", 0);
    } else {
      const Y = toY(p.y + tp);
      for (let u = p.x; u <= A + 0.0001; u += p.pitch) {
        const X = f(toX(u));
        pd += `M${X} ${f(Y - pinLen)}V${f(Y)}`;
        wd += `M${X} ${f(Y)}h0`;
        if (p.pitch * h >= 6) gd += `M${X} ${t.y}V${f(Y - pinLen)}`;
      }
      [bx, by, bw, bh] = [t.x - 4, Y - pinLen - W, t.w + 8, W];
      gr = `M${bx} ${f(by + 3.5)}H${bx + bw}M${bx} ${f(by + 7.5)}H${bx + bw}`;
      li = `M${bx} ${f(by + W - 0.5)}H${bx + bw}`;
      wood.setAttribute("x2", 0);
      wood.setAttribute("y2", 1);
    }
    const box = (n, x, y, w, hh) => {
      n.setAttribute("x", f(x));
      n.setAttribute("y", f(y));
      n.setAttribute("width", f(w));
      n.setAttribute("height", f(hh));
    };
    box(strip, bx, by, bw, bh);
    // light from the upper left: the shadow falls a little down and to the right of the bar
    box(shadow, bx + 4, by + 6, bw, bh);
    grain.setAttribute("d", gr);
    lit.setAttribute("d", li);
    pins.setAttribute("d", pd);
    pinsU.setAttribute("d", pd);
    wakes.setAttribute("d", wd);
    track.setAttribute("d", gd);
  });
  return {};
}
