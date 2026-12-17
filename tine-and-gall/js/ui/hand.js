// Pl. IV: the founder's ghost needle. While the tulips are pulled (the STROKE ops of the recipe), a hairline needle
// signed I.V. rides each pull from its start to its end, leaning into the stroke.
import { store } from "../core/store.js";
import { clamp, qs, waterClip } from "../core/util.js";
import { recipeOps, OP } from "./recipes.js";

export function initHand({ bath } = {}) {
  const st = store.state;
  const svg = qs(".ghost");
  if (!svg) return {};
  const needle = qs(".ghost__needle", svg);
  let strokes = [];
  let key = "";
  let asked = 0;
  let on = false;
  let lean = 0;

  // the recipe as the engine builds it: the tray's shape and height, and the engine's tier once it is in
  async function load() {
    const t = st.tray;
    const a = t.w / Math.max(1, t.h);
    const tier = bath?.stats?.tier;
    const opts = { px: t.h, tier: tier === "low" || tier === "medium" ? tier : "high" };
    const k = `${a.toFixed(3)}:${Math.round(t.h)}:${opts.tier}`;
    if (k === key) return;
    key = k;
    const ask = ++asked;
    const ops = await recipeOps(4, a, OP.STROKE, opts);
    if (ask === asked) strokes = ops; // (a later tray's answer is never overwritten by an earlier one's)
  }
  load();
  store.on("resize", load);
  store.on("measure", load);
  store.on("bath:live", load);
  let lastClip = "";
  const fit = () => {
    svg.setAttribute("viewBox", `0 0 ${innerWidth} ${innerHeight}`);
    lastClip = "";
  };
  fit();
  store.on("resize", fit);

  store.on("frame", ({ dt }) => {
    const T = st.b === 4 && st.P > 0.6 ? st.Tb : st.a === 4 ? st.Ta : null;
    let cur = null;
    if (T != null && st.skin > 0.5) {
      for (const s of strokes) {
        // a short linger after each pull, so the needle is seen lifting rather than vanishing
        const a = (T - s.t0) / Math.max(s.dur, 1e-4);
        if (a > 0 && a < 1.35) {
          cur = { s, a: clamp(a) };
          break;
        }
      }
    }
    const vis = !!cur;
    if (vis !== on) {
      on = vis;
      svg.classList.toggle("is-on", on);
    }
    if (!cur) return;
    // the needle rides the open water only (never across a sheet's type)
    const c = waterClip(st.tray, store.onScreen);
    if (c !== lastClip) svg.style.clipPath = lastClip = c;
    const t = st.tray;
    const { s, a } = cur;
    const x = t.x + (s.ax + (s.bx - s.ax) * a) * t.h;
    const y = t.y + (s.ay + (s.by - s.ay) * a) * t.h;
    // the needle leans along the pull (up to 18°), easing towards it
    const ang = Math.atan2(s.by - s.ay, s.bx - s.ax);
    const target = a < 1 ? Math.max(-18, Math.min(18, Math.cos(ang) * 18)) : 0;
    lean += (target - lean) * (1 - Math.exp(-(dt || 0.016) * 10));
    needle.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${lean.toFixed(2)})`);
  });
  return {};
}
