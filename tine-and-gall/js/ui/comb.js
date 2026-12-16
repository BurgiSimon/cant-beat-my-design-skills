// Pl. III: a hairline rake rides the comb's tip across the tray as the scroll draws it, with the tracks of its pins
// drawn as construction lines behind it. Positions follow the recipe exactly (the engine's moving-tip rule), so the
// bar sits on the line where the colour is being dragged. The rake's travel is added to the STYLUS readout.
import { store } from "../core/store.js";
import { clamp, qs, waterClip } from "../core/util.js";
import { recipeOps, OP } from "./recipes.js";

const NS = "http://www.w3.org/2000/svg";

export function initComb() {
  const st = store.state;
  const svg = qs(".rake");
  if (!svg) return {};
  const guides = qs(".rake__guides", svg);
  const bar = qs(".rake__bar", svg);
  const spine = document.createElementNS(NS, "path");
  spine.setAttribute("class", "rake__spine");
  const pins = document.createElementNS(NS, "path");
  pins.setAttribute("class", "rake__pins");
  const track = document.createElementNS(NS, "path");
  bar.append(spine, pins);
  guides.append(track);
  st.rakeM = 0;
  let passes = [];
  let aspect = 0;
  let on = false;
  let lastKey = "";

  async function load() {
    const t = st.tray;
    const a = t.w / Math.max(1, t.h);
    if (Math.abs(a - aspect) < 1e-3) return;
    aspect = a;
    passes = await recipeOps(3, a, OP.COMB);
    lastKey = "";
  }
  load();
  store.on("resize", load);
  store.on("measure", load);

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
    let d = "";
    let pd = "";
    let gd = "";
    const pinLen = 7;
    if (across) {
      const X = toX(p.x + tp);
      d = `M${X.toFixed(1)} ${t.y} V${t.y + t.h}`;
      for (let v = p.y; v <= 1.0001; v += p.pitch) {
        const Y = toY(v).toFixed(1);
        pd += `M${(X - pinLen).toFixed(1)} ${Y}H${X.toFixed(1)}`;
        gd += `M${t.x} ${Y}H${(X - pinLen).toFixed(1)}`;
      }
    } else {
      const Y = toY(p.y + tp);
      d = `M${t.x} ${Y.toFixed(1)} H${t.x + t.w}`;
      for (let u = p.x; u <= A + 0.0001; u += p.pitch) {
        const X = toX(u).toFixed(1);
        pd += `M${X} ${(Y - pinLen).toFixed(1)}V${Y.toFixed(1)}`;
        if (p.pitch * h >= 6) gd += `M${X} ${t.y}V${(Y - pinLen).toFixed(1)}`;
      }
    }
    spine.setAttribute("d", d);
    pins.setAttribute("d", pd);
    track.setAttribute("d", gd);
  });
  return {};
}
