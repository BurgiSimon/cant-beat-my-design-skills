// After hours: the hero's meadow again, on a canvas of its own, carried from golden hour through the afterglow into
// night by the scroll. The stage is CSS-sticky inside a tall section (no pin); each frame this reads how far the
// section has travelled and drives the painting (m.u.night, a little m.u.push), the captions (they cross-fade over the
// sky), the clock in the corner (6:40 PM to 2:12 AM, its minutes rolling like an odometer), and the tone of the type
// and the cursor. Under calm: one still frame of the night, every caption stacked and complete. Without WebGL the CSS
// night underneath does the work (the still, an afterglow and a painted night, faded by the same progress).
import { $, $$, calm, fine, clamp, smooth, damp, lerp, lenis, loopWhileVisible, onScreen, pointer } from "./core.js";
import { Meadow } from "./meadow.js";

const START = 18 * 60 + 40; // 6:40 PM, in minutes
const END = 26 * 60 + 12; // 2:12 AM
// each caption: [fade in from, in by, fade out from, gone by], in progress through the stage (0..1). Every one holds
// for about a tenth of the travel or more (a slow read, not a flicker), each in its own light: the title in daylight,
// then golden hour, the afterglow, night, and the moon high for the last
const WINDOWS = [
  [-1, -0.5, 0.07, 0.11], // the title: already there as the stage arrives
  [0.12, 0.17, 0.27, 0.31],
  [0.34, 0.39, 0.52, 0.56],
  [0.59, 0.64, 0.75, 0.79],
  [0.82, 0.87, 9, 9], // the last one stays, with the button
];
const DARK_AT = 0.32; // between the second and third captions the sky has gone; the type turns light (60-night.css too)
const ss = (a, b, v) => smooth(clamp((v - a) / (b - a)));

export default function init(root) {
  const stage = $("[data-night-stage]", root);
  const canvas = $("[data-night-canvas]", root);
  const copy = $(".night__copy", root);
  const panels = $$("[data-night-panel]", root);
  const kids = panels.map((p) => [...p.children]);
  const cta = $("[data-night-cta]", root);
  const clockEl = $("[data-night-clock]", root);
  const layer = (cls) => $(`.night__${cls}`, root);
  const scrim = layer("scrim");
  const foot = layer("foot");
  const dusk = layer("dusk");
  const sky = layer("sky");
  if (!stage || !canvas) return;

  // ── the painting ──
  const meadow = new Meadow(canvas, { maxDpr: fine ? 1.5 : 1.25 });
  let ready = null;
  let redraw = () => {};
  // if the browser takes the GPU back, the painted CSS night takes over (rather than a black stage)
  canvas.addEventListener("webglcontextlost", () => {
    meadow.ready = false;
    root.classList.remove("has-gl");
    root.classList.add("no-gl");
    // the scrim's clearing goes back to the painted moon (its place in 60-night.css)
    for (const k of ["--moon-x", "--moon-y", "--moon-r"]) scrim?.style.removeProperty(k);
    redraw();
  });
  const start = () =>
    (ready ??= meadow
      .init()
      .then(() => {
        place();
        root.classList.add("has-gl");
        return meadow;
      })
      .catch((err) => {
        console.info("[lansen] after hours keeps its painted night:", err.message);
        root.classList.add("no-gl");
        return null;
      }));

  // the moon the painting draws (meadow.js, night branch: the same path, size and portrait rule), css px of the stage
  const moon = { w: 0, h: 0, hz: 0, x: -1, y: -1 };

  // where the horizon goes: --hz of the always-visible screen height (the captions sit in the sky above it)
  const place = () => {
    if (!meadow.ready) return;
    const hz = parseFloat(getComputedStyle(root).getPropertyValue("--hz")) || 0.45;
    if (calm) {
      meadow.horizon = canvas.getBoundingClientRect().height * hz;
    } else {
      const s = stage.getBoundingClientRect();
      const c = copy.getBoundingClientRect();
      meadow.horizon = c.bottom - s.top;
    }
    meadow.resize();
    if (calm || !scrim) return;
    moon.w = canvas.clientWidth;
    moon.h = canvas.clientHeight;
    moon.hz = meadow.horizon;
    moon.x = moon.y = -1;
    scrim.style.setProperty("--moon-r", `${Math.min(moon.h * 0.021, moon.w * 0.045).toFixed(1)}px`);
  };
  // the scrim behind the captions keeps a clearing round the moon, so it shines at its own white, halo and all
  const clearMoon = (nt) => {
    if (!moon.w) return;
    const rise = smooth(clamp((nt - 0.42) / 0.58));
    const tall = moon.w <= moon.h * 1.05;
    const x = moon.w * (tall ? 0.83 : 0.79);
    const y = moon.hz * (tall ? 0.2 : 1 - lerp(0.1, 0.64, rise));
    if (Math.abs(x - moon.x) < 0.5 && Math.abs(y - moon.y) < 0.5) return;
    moon.x = x;
    moon.y = y;
    scrim.style.setProperty("--moon-x", `${x.toFixed(1)}px`);
    scrim.style.setProperty("--moon-y", `${y.toFixed(1)}px`);
  };

  // ── under calm: one frame of the night, and nothing moves ──
  if (calm) {
    const still = () =>
      start().then((m) => {
        if (!m) return;
        m.u.night = 1;
        m.u.push = 0.12;
        m.u.detail = 0;
        place();
        m.render(6.0);
      });
    const off = onScreen(root, (vis) => vis && (still(), off()), "100% 0px");
    let rt;
    addEventListener("resize", () => {
      clearTimeout(rt);
      rt = setTimeout(() => meadow.ready && still(), 120);
    });
    return;
  }

  // ── live ──
  root.classList.add("is-live");
  const tick = clock(clockEl);
  const state = { p: 0, mins: START, dark: null, arrive: -1 };
  // the painting is made a screen and a half early, and drawn once, so it is there before it is seen
  const off = onScreen(
    root,
    (vis) => {
      if (!vis) return;
      off();
      start().then((m) => {
        if (!m) return;
        m.u.night = state.p;
        m.u.push = 0.16 * smooth(state.p);
        m.render(3.0);
      });
    },
    "150% 0px",
  );
  let last = -1;
  redraw = () => (last = -1);
  let stageH = stage.offsetHeight;
  let rt;
  addEventListener("resize", () => {
    clearTimeout(rt);
    rt = setTimeout(() => {
      stageH = stage.offsetHeight;
      place();
      last = -1;
    }, 100);
  });
  document.fonts?.ready.then(() => (stageH = stage.offsetHeight));

  // the button in the last caption: reaching it from the keyboard brings the night on at once. Not a glide: the next
  // Tab would come while it still ran, and it would carry the page away from wherever focus had gone. Only from the
  // keyboard: a press of the mouse focuses it too, and a jump then would move the button out from under the pointer
  const keyed = () => {
    try {
      return cta.matches(":focus-visible");
    } catch {
      return true; // a browser that cannot tell: as before
    }
  };
  cta?.addEventListener("focus", () => {
    if (!keyed()) return;
    const r = root.getBoundingClientRect();
    const travel = r.height - stageH;
    if (-r.top / travel > WINDOWS[4][1]) return;
    const y = r.top + scrollY + travel * 0.96;
    if (lenis) lenis.scrollTo(y, { immediate: true });
    else window.scrollTo({ top: y, behavior: "instant" });
  });

  // everything that follows the scroll (only written when the progress moves)
  const apply = (p) => {
    const nt = p;
    panels.forEach((el, i) => {
      const [a, b, c, d] = WINDOWS[i];
      const x = ss(c, d, p);
      const o = ss(a, b, p) * (1 - x);
      el.style.opacity = o.toFixed(3);
      el.classList.toggle("is-on", o > 0.6);
      kids[i].forEach((k, j) => {
        // the lines arrive one after another and leave together, drifting up
        const e = ss(a + j * 0.012, b + j * 0.012, p);
        const y = (1 - e) * (22 + 12 * j) - x * (18 + 6 * j);
        k.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0)`;
      });
    });
    if (scrim) scrim.style.opacity = (ss(0.28, 0.4, nt) * (0.8 + 0.2 * ss(0.6, 1, nt))).toFixed(3);
    if (foot) foot.style.opacity = ss(0.45, 0.95, nt).toFixed(3);
    // the painted fallback follows the same evening
    if (!meadow.ready) {
      if (dusk) dusk.style.opacity = (ss(0.08, 0.4, nt) * (1 - ss(0.55, 0.85, nt)) * 0.9).toFixed(3);
      if (sky) sky.style.opacity = ss(0.4, 0.85, nt).toFixed(3);
    }
    const dark = nt > DARK_AT;
    if (dark !== state.dark) {
      state.dark = dark;
      root.classList.toggle("is-dark", dark);
      root.toggleAttribute("data-cursor-dark", dark);
      nudgeCursor();
    }
  };

  // the cursor reads [data-cursor-dark] as the pointer crosses elements; the sky changes under a still pointer
  const nudgeCursor = () => {
    if (!fine || !pointer.active) return;
    const el = document.elementFromPoint(pointer.x, pointer.y);
    if (el && root.contains(el)) el.dispatchEvent(new PointerEvent("pointerover", { bubbles: true }));
  };

  const cur = { px: 0, py: 0, x: -1e5, y: -1e5, vx: 0, vy: 0, near: 0, live: false };
  const t0 = performance.now() / 1000;
  apply(0);
  loopWhileVisible(
    root,
    (t, dt) => {
      // read first, write after: no layout forced inside the frame
      const r = root.getBoundingClientRect();
      const s = stage.getBoundingClientRect();
      const travel = Math.max(1, r.height - stageH);
      const p = clamp(-r.top / travel);
      state.p = p;
      if (Math.abs(p - last) > 1e-5) {
        last = p;
        apply(p);
      }
      // the clock eases toward the whole minute, so it always comes to rest on one
      const target = Math.round(START + (END - START) * Math.pow(p, 1.5));
      state.mins = Math.abs(target - state.mins) < 0.002 ? target : damp(state.mins, target, 9, dt);
      tick?.(state.mins, p);
      // and it comes in with the stage as it settles under the header, not before (alone over the fog it is a stray)
      const arrive = 1 - ss(0, 0.2, s.top / stageH);
      if (clockEl && Math.abs(arrive - state.arrive) > 0.004) {
        state.arrive = arrive;
        clockEl.style.opacity = arrive.toFixed(3);
      }

      const m = meadow.ready ? meadow : null;
      if (!m) return;
      // the painting: the night comes on with the scroll, and the meadow leans gently away from the pointer
      if (!cur.live) {
        // its first frame starts where the scroll already is (a deep link, a jump), not at noon
        cur.live = true;
        m.u.night = p;
        m.u.push = 0.16 * smooth(p);
      }
      const inside = fine && pointer.active && pointer.y >= s.top && pointer.y <= s.bottom;
      cur.px = damp(cur.px, inside ? pointer.nx * 0.7 : 0, 2, dt);
      cur.py = damp(cur.py, inside ? pointer.ny * 0.5 : 0, 2, dt);
      const tx = inside ? pointer.x - s.left : cur.x;
      const ty = inside ? pointer.y - s.top : cur.y;
      if (inside && cur.x < -1e4) {
        cur.x = tx;
        cur.y = ty;
      }
      cur.x = damp(cur.x, tx, 8, dt);
      cur.y = damp(cur.y, ty, 8, dt);
      cur.vx = damp(cur.vx, inside ? clamp(pointer.vx * 14, -36, 36) : 0, 4, dt);
      cur.vy = damp(cur.vy, inside ? clamp(pointer.vy * 14, -36, 36) : 0, 4, dt);
      cur.near = damp(cur.near, inside ? 1 : 0, 3, dt);
      m.u.parallax = [cur.px, cur.py];
      m.u.pointer = cur.near > 0.02 ? [cur.x, cur.y] : [-1e5, -1e5];
      m.u.pointerVel = [cur.vx, cur.vy];
      m.u.night = damp(m.u.night, p, 10, dt);
      m.u.push = damp(m.u.push, 0.16 * smooth(p), 10, dt);
      clearMoon(m.u.night);
      // adapt first: a change of resolution clears the canvas, and this frame's drawing then fills it again
      m.adapt(dt);
      m.render(t - t0 + 3.0);
    },
    "80px 0px",
  );
}

// The clock: hours, two minute digits and AM/PM, each a strip of cells. The ones digit turns over in the last half of
// every minute and carries into the tens, the tens into the hour (which widens from "9" to "10"), the hour into PM/AM.
// The little disc beside it is the sun, slowly eclipsed into a crescent moon.
function clock(el) {
  if (!el) return null;
  const strip = (host, labels) => {
    host.textContent = "";
    const s = document.createElement("span");
    s.className = "night__strip";
    for (const l of labels) {
      const c = document.createElement("span");
      c.textContent = l;
      s.appendChild(c);
    }
    host.appendChild(s);
    return { host, s, n: labels.length, cells: [...s.children], pos: -1 };
  };
  const HOURS = ["6", "7", "8", "9", "10", "11", "12", "1", "2", "3"];
  const hh = strip($("[data-night-hh]", el), HOURS);
  const m1 = strip($("[data-night-m1]", el), ["0", "1", "2", "3", "4", "5", "0"]);
  const m2 = strip($("[data-night-m2]", el), ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "0"]);
  const ap = strip($("[data-night-ap]", el), ["PM", "AM"]);
  const shade = $("[data-night-shade]", el);
  el.classList.add("is-rolling");

  // widths: the hour box eases between one and two figures; AM/PM keep the wider of the two
  let w1 = 0;
  let w2 = 0;
  const measure = () => {
    w1 = hh.cells[0].getBoundingClientRect().width;
    w2 = hh.cells[4].getBoundingClientRect().width;
    ap.host.style.width = `${Math.max(...ap.cells.map((c) => c.getBoundingClientRect().width)).toFixed(2)}px`;
  };
  measure();
  document.fonts?.ready.then(measure);

  const set = (d, pos) => {
    if (Math.abs(pos - d.pos) < 0.0005) return;
    d.pos = pos;
    d.s.style.transform = `translate3d(0, ${((-pos / d.n) * 100).toFixed(3)}%, 0)`;
  };
  let lastW = -1;
  let lastShade = -1;
  return (mins, p) => {
    const whole = Math.floor(mins + 1e-4);
    const roll = smooth(clamp((mins - whole - 0.5) / 0.5));
    const mm = whole % 60;
    const ones = mm % 10;
    const h = Math.floor(whole / 60) - 18; // 0 = 6 PM
    set(m2, ones + roll);
    set(m1, Math.floor(mm / 10) + (ones === 9 ? roll : 0));
    const hr = mm === 59 ? roll : 0;
    set(hh, clamp(h + hr, 0, HOURS.length - 1));
    set(ap, (whole >= 24 * 60 ? 1 : 0) + (whole === 24 * 60 - 1 ? roll : 0));
    // the hour's box: as wide as what it shows
    const wa = HOURS[h]?.length > 1 ? w2 : w1;
    const wb = HOURS[h + 1]?.length > 1 ? w2 : w1;
    const w = lerp(wa, wb, hr);
    if (w && Math.abs(w - lastW) > 0.05) {
      lastW = w;
      hh.host.style.width = `${w.toFixed(2)}px`;
    }
    // sun to crescent
    if (shade) {
      const cx = lerp(21, 11.2, ss(0.22, 0.62, p));
      if (Math.abs(cx - lastShade) > 0.01) {
        lastShade = cx;
        shade.setAttribute("cx", cx.toFixed(2));
      }
    }
  };
}
