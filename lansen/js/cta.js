// CTA: the way back into the meadow. Under the last headline the hero's painting returns as a wide band (meadow.js on a
// canvas of its own), cropped to the irises and the river:
//   - it rises out of white fog: the mist lifts off it from the foot up as the band comes into view (scrubbed)
//   - a gentle parallax: the painting drifts a little slower than the page, and leans away from the pointer (2.5D)
//   - the wind, the river, the pointer brushing the grass: the hero's own life, only while it is on screen
// Over the fog, a field of iris pixels: the pointer lights the cells around it (they linger, then fade), the button
// pours a little light into the fog while it is hovered or focused, and a tap or click sends a ring out across it.
// Every glow is drawn with an ordered dither, so its middle tone is the logo's own checker.
// Under calm: one still, clear frame, and the pixels at rest. Without WebGL: the still painting.
import { $, calm, fine, clamp, smooth, damp, lerp, loopWhileVisible, onScreen, pointer } from "./core.js";
import { Meadow } from "./meadow.js";

const IW = 2000; // the painting, its own px
const IH = 1155;
const ss = (a, b, v) => smooth(clamp((v - a) / (b - a)));
// a finger is only "there" while it moves (a mouse stays where it was left)
let lastMove = 0;
addEventListener("pointermove", () => (lastMove = performance.now()), { passive: true });
const present = () => pointer.active && (fine || performance.now() - lastMove < 500);

export default function init(root) {
  const band = $("[data-cta-band]", root);
  if (!band) return;
  const art = painting(root, band, $("[data-cta-meadow]", root));
  const btn = $("[data-cta-btn]", root);
  const field = pixels($("[data-cta-pixels]", root), btn);
  const wisps = $("[data-cta-wisps]", root);

  // the band's size follows the width only: a phone's toolbar sliding in and out (a height-only resize) must not
  // rebuild the canvases mid-scroll
  let rt;
  let lastW = innerWidth;
  addEventListener("resize", () => {
    if (innerWidth === lastW) return;
    lastW = innerWidth;
    clearTimeout(rt);
    rt = setTimeout(() => {
      field?.size();
      art?.resize();
    }, 100);
  });

  if (calm) return; // the painting rests as it was drawn, clear and still; the pixels rest unlit

  // the button lights the fog beneath it while it is hovered or focused
  let glowOn = false;
  if (btn) {
    const set = (v) => () => (glowOn = v);
    btn.addEventListener("pointerenter", set(true));
    btn.addEventListener("pointerleave", set(false));
    btn.addEventListener("focus", () => (glowOn = btn.matches(":focus-visible")));
    btn.addEventListener("blur", set(false));
  }

  // a tap or a click on the fog sends a ring of light out across the field
  root.addEventListener("pointerdown", (e) => {
    if (e.target.closest("a, button")) return;
    field?.ripple(e.clientX, e.clientY, band.getBoundingClientRect());
  });

  const st = { glow: 0 };
  loopWhileVisible(
    band,
    (t, dt) => {
      // read everything first, then write
      const r = band.getBoundingClientRect();
      const b = btn?.getBoundingClientRect();
      const vh = innerHeight;
      // 0: the band's top is at the foot of the screen .. 1: its foot has left the top
      const q = clamp((vh - r.top) / (vh + r.height));
      const qFull = r.height / (vh + r.height); // the whole band is on screen from here
      st.glow = damp(st.glow, glowOn ? 1 : 0, glowOn ? 5 : 2.4, dt);

      art?.frame(t, dt, r, q, qFull);
      field?.frame(t, dt, r, b, st.glow);
      if (wisps) wisps.style.transform = `translate3d(${(Math.sin(t * 0.045) * 4.5).toFixed(3)}%, ${(Math.sin(t * 0.07 + 1) * 3).toFixed(3)}%, 0)`;
    },
    "60px 0px",
  );
}

// ── the painting ──
function painting(root, band, canvas) {
  if (!canvas) return null;
  const m = new Meadow(canvas, { maxDpr: fine ? 1.5 : 1.25 });
  let ready = null;
  const start = () =>
    (ready ??= m
      .init()
      .then(() => {
        root.classList.add("has-gl");
        return m;
      })
      .catch((err) => {
        console.info("[lansen] the last meadow stays a still picture:", err.message);
        return null;
      }));

  // cover the band with its foot at the bottom, the top of the crop just under the far banks; `sink` (0..1) lowers it
  // by a few percent of the band (the parallax), so the painting is made that much taller than the band
  const fit = (sink) => {
    const W = m.cssW;
    const H = m.cssH;
    const narrow = W < 720;
    const top = narrow ? 430 : 520; // painting px at the band's top edge, at most (the fog hides the far meadow)
    const travel = H * 0.08;
    const s = Math.max(W / IW, (H + travel) / (IH - top));
    const focus = narrow ? 0.6 : 0.5; // phones keep the river's bend and the irises on its right bank
    let ox = W / 2 - focus * IW * s;
    ox = Math.min(0, Math.max(W - IW * s, ox));
    m.scale = s;
    m.offset = [ox, H - IH * s + travel * sink];
  };

  const cur = { px: 0, py: 0, x: -1e5, y: -1e5, vx: 0, vy: 0, near: 0, reveal: 0.06, sink: 0, t0: 0, live: false };

  if (calm) {
    const still = () =>
      start().then((mm) => {
        if (!mm) return;
        mm.u.reveal = 1;
        mm.u.detail = 0;
        mm.resize();
        fit(0.5);
        mm.render(4.0);
      });
    const off = onScreen(root, (vis) => vis && (still(), off()), "100% 0px");
    return {
      resize: () => m.ready && still(),
      frame() {},
    };
  }

  // made a screen and a half early, and drawn once in its mist, so it is there before it is seen
  const off = onScreen(
    root,
    (vis) => {
      if (!vis) return;
      off();
      start().then((mm) => {
        if (!mm) return;
        mm.u.reveal = cur.reveal;
        fit(cur.sink);
        mm.render(3.0);
        cur.t0 = performance.now() / 1000;
        cur.live = true;
      });
    },
    "150% 0px",
  );

  return {
    resize() {
      if (m.ready) m.resize();
    },
    frame(t, dt, r, q, qFull) {
      if (!cur.live) return;
      // the mist lifts from the foot up while the band rises into view; clear before it is all on screen
      const reveal = lerp(0.04, 1, ss(qFull * 0.28, qFull * 1.08, q));
      cur.reveal = damp(cur.reveal, reveal, 6, dt);
      cur.sink = damp(cur.sink, q, 8, dt);
      // the pointer leans the meadow and brushes the grass (as in the hero)
      const here = present();
      const inside = here && pointer.y >= r.top && pointer.y <= r.bottom;
      cur.px = damp(cur.px, here ? pointer.nx : 0, 2.2, dt);
      cur.py = damp(cur.py, here ? clamp((pointer.y - (r.top + r.height / 2)) / (r.height / 2), -1, 1) : 0, 2.2, dt);
      const tx = inside ? pointer.x - r.left : cur.x;
      const ty = inside ? pointer.y - r.top : cur.y;
      if (inside && cur.x < -1e4) {
        cur.x = tx;
        cur.y = ty;
      }
      cur.x = damp(cur.x, tx, 10, dt);
      cur.y = damp(cur.y, ty, 10, dt);
      cur.vx = damp(cur.vx, inside ? clamp(pointer.vx * 16, -40, 40) : 0, 4, dt);
      cur.vy = damp(cur.vy, inside ? clamp(pointer.vy * 16, -40, 40) : 0, 4, dt);
      cur.near = damp(cur.near, inside ? 1 : 0, 3, dt);

      m.u.reveal = cur.reveal;
      m.u.parallax = [cur.px, cur.py * 0.6];
      m.u.pointer = cur.near > 0.02 ? [cur.x, cur.y] : [-1e5, -1e5];
      m.u.pointerVel = [cur.vx, cur.vy];
      m.adapt(dt); // may resize (and refit) on a slow device: fit again after it, every frame
      fit(cur.sink);
      m.render(t - cur.t0 + 3.0);
    },
  };
}

// ── the pixel field over the fog ──
// A grid of square cells. Each light source gives every cell in its reach an intensity (0..1); a cell is on when its
// intensity passes its place in a 4×4 ordered-dither matrix, so a glow fills in from a sparse sprinkle, through the
// logo's checker at half strength, to solid at its heart. Cells light fast and go out slower (shrinking as they fade),
// so the pointer leaves a short trail. With nothing lit and no light about, it does no work at all.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
// outer to inner: lilac, a violet between, the logo's iris
const TONES = ["#b9a8ff", "#8b80f0", "#5f5fe4"];

function pixels(cv, btn) {
  const ctx = cv?.getContext("2d");
  if (!ctx) return null;
  const f = { W: 0, H: 0, dpr: 1, pitch: 12, px: 5, cols: 0, rows: 0, x0: 0, y0: 0, e: null, tone: null, mask: null, lit: 0 };

  const size = () => {
    const r = cv.getBoundingClientRect();
    f.W = r.width;
    f.H = r.height;
    f.dpr = Math.min(devicePixelRatio || 1, 2);
    cv.width = Math.max(1, Math.round(f.W * f.dpr));
    cv.height = Math.max(1, Math.round(f.H * f.dpr));
    f.pitch = f.W < 560 ? 11 : f.W > 1700 ? 14 : 12;
    f.px = Math.round(f.pitch * 0.42);
    f.cols = Math.floor(f.W / f.pitch);
    f.rows = Math.floor(f.H / f.pitch);
    f.x0 = (f.W - (f.cols - 1) * f.pitch) / 2;
    f.y0 = f.pitch / 2;
    f.e = new Float32Array(f.cols * f.rows);
    f.tone = new Uint8Array(f.cols * f.rows);
    f.mask = new Float32Array(f.rows);
    for (let j = 0; j < f.rows; j++) {
      const v = (j + 0.5) / f.rows;
      // in from the top, full through the fog, sinking away into the meadow
      f.mask[j] = ss(0.2, 0.42, v) * (1 - ss(0.58, 0.98, v));
    }
    f.lit = 0;
    if (calm) draw(-1, []);
  };

  // sources: {x, y, r, k} (a glow: brightest at its heart) or {x, y, r, w, k} (a ring of width w at radius r)
  // dt < 0: no easing (a still frame)
  const draw = (dt, sources) => {
    if (!sources.length && !f.lit) return; // dark, and staying dark: nothing to do
    const { W, H, dpr, pitch, px, cols, rows, x0, y0, e, tone, mask } = f;
    let lit = 0;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const up = dt < 0 ? 1 : 1 - Math.exp(-12 * dt);
    const down = dt < 0 ? 1 : 1 - Math.exp(-3 * dt);
    let last = -1;
    for (let j = 0; j < rows; j++) {
      const mj = mask[j];
      if (mj <= 0.001) continue;
      const cy = y0 + j * pitch;
      const brow = (j & 3) * 4;
      for (let i = 0; i < cols; i++) {
        const n = j * cols + i;
        const cx = x0 + i * pitch;
        let I = 0;
        for (const s of sources) {
          const dx = cx - s.x;
          const dy = cy - s.y;
          const reach = s.w ? s.r + s.w : s.r;
          const d2 = dx * dx + dy * dy;
          if (d2 >= reach * reach) continue;
          const d = Math.sqrt(d2);
          const fall = s.w ? 1 - Math.abs(d - s.r) / s.w : 1 - d / s.r;
          if (fall <= 0) continue;
          const v = fall * fall * (3 - 2 * fall) * s.k;
          if (v > I) I = v;
        }
        I *= mj;
        const on = I > BAYER[brow + (i & 3)];
        if (on) tone[n] = I > 0.62 ? 2 : I > 0.3 ? 1 : 0;
        let v = e[n];
        const target = on ? 0.55 + 0.45 * I : 0;
        v += (target - v) * (target > v ? up : down);
        e[n] = v;
        if (v < 0.07) continue; // the last of a trail goes out rather than lingering as dust
        lit++;
        if (tone[n] !== last) {
          last = tone[n];
          ctx.fillStyle = TONES[last];
        }
        // a cell going out shrinks as it fades, so the trail stays crisp rather than grey
        const sz = Math.max(1, Math.round(px * (0.4 + 0.6 * Math.min(1, v * 1.3)) * dpr)) / dpr;
        ctx.globalAlpha = Math.min(1, 0.2 + v);
        ctx.fillRect(Math.round((cx - sz / 2) * dpr) / dpr, Math.round((cy - sz / 2) * dpr) / dpr, sz, sz);
      }
    }
    ctx.globalAlpha = 1;
    f.lit = lit;
  };

  size();
  document.fonts?.ready.then(size);

  const p = { x: -1e5, y: -1e5, on: 0 };
  const rings = [];
  return {
    size,
    ripple(x, y, r) {
      if (calm || !f.e || y < r.top - 40 || y > r.top + f.H) return;
      rings.push({ x: x - r.left, y: y - r.top, age: 0 });
      if (rings.length > 3) rings.shift();
    },
    frame(t, dt, r, b, glow) {
      if (!f.e) return;
      const sources = [];
      // the button's light, poured into the fog under it while it is hovered or focused
      if (b && glow > 0.01)
        sources.push({ x: b.left + b.width / 2 - r.left, y: b.bottom - r.top + f.H * 0.3, r: lerp(90, Math.min(240, f.W * 0.4), glow), k: 1.05 * glow });
      // the pointer: lit where it is, a trail where it has been
      const inField = present() && pointer.y > r.top - 40 && pointer.y < r.top + f.H + 40;
      p.on = damp(p.on, inField ? 1 : 0, inField ? 8 : 3, dt);
      if (inField) {
        p.x = pointer.x - r.left;
        p.y = pointer.y - r.top;
      }
      if (p.on > 0.01) {
        const speed = performance.now() - lastMove < 120 ? Math.min(1, Math.hypot(pointer.vx, pointer.vy) * 0.5) : 0;
        sources.push({ x: p.x, y: p.y, r: (fine ? 96 : 84) + 30 * speed, k: p.on });
      }
      // rings from taps and clicks, travelling out and thinning
      for (let i = rings.length - 1; i >= 0; i--) {
        const g = rings[i];
        g.age += dt;
        const k = g.age / 1.4;
        if (k >= 1) {
          rings.splice(i, 1);
          continue;
        }
        const ease = 1 - Math.pow(1 - k, 3);
        sources.push({ x: g.x, y: g.y, r: lerp(8, Math.min(380, f.W * 0.6), ease), w: lerp(16, 34, ease), k: 1.5 * (1 - k * k) });
      }
      draw(dt, sources);
    },
  };
}
