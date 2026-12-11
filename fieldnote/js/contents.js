// Contents (p. 004): the issue's table of contents. The page turns over the pinned cover (a shadow cast up onto it,
// long while the sheet is lifting, tight as it lands); the title rises out of its lines; so do the issue's figures,
// digit by digit (never counted: a figure about the printed issue is never shown wrong on the way).
// The centrepiece is the print: point at a line and a small photograph on its paper comes up in the margin beside
// it, under the part's heading, follows the line you are on with a little inertia, leans when the pointer moves
// quickly, and shows that piece's weather, live, drawn in one shared canvas (grass bending in gusts, a cumulus
// building, a barograph pen on its drum, rain on dry stone...). Where there is no margin, it comes up above or below
// the line, never over it. On a touch screen every line keeps a small print of its own, and the line in the middle
// of the screen comes alive. When a gust goes down the page, the print that is up lifts its foot a degree or two.
import { $, $$, calm, fine, ScrollTrigger, loop, loopWhileVisible, onScreen, once, on, pointer, clamp, lerp, damp, smooth, rnd, WIND } from "./core.js";

const TAU = Math.PI * 2;

// ── small tools for the pictures ──
function prng(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function canvasOf(w, h, k) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w * k));
  c.height = Math.max(1, Math.round(h * k));
  return c;
}
/** An offscreen layer, painted once in the picture's own units. */
function layer(w, h, k, paint) {
  const c = canvasOf(w, h, k);
  const g = c.getContext("2d");
  g.scale(k, k);
  paint(g);
  return c;
}
/** A layer from a value function, at a low resolution (the browser smooths it up): rgb fixed, alpha from fn. */
function field(cw, ch, rgb, fn) {
  const c = canvasOf(cw, ch, 1);
  const g = c.getContext("2d");
  const img = g.createImageData(c.width, c.height);
  for (let y = 0; y < c.height; y++) {
    for (let x = 0; x < c.width; x++) {
      const i = (y * c.width + x) * 4;
      img.data[i] = rgb[0];
      img.data[i + 1] = rgb[1];
      img.data[i + 2] = rgb[2];
      img.data[i + 3] = clamp(fn(x / c.width, y / c.height)) * 255;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}
const vn = (x, s = 0) => {
  const i = Math.floor(x);
  const f = x - i;
  return lerp(rnd(i + s * 7919), rnd(i + 1 + s * 7919), f * f * (3 - 2 * f));
};
const fbm = (x, s = 0) => vn(x, s) * 0.55 + vn(x * 2.1, s + 1) * 0.28 + vn(x * 4.3, s + 2) * 0.17;
/** 2D value noise; wraps every `px` cells across when px > 0 (for strips that scroll forever). */
const vn2 = (x, y, s = 0, px = 0) => {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const wx = (i) => (px ? ((i % px) + px) % px : i);
  const hh = (a, b) => rnd(Math.imul(wx(a), 374761) + Math.imul(b, 668265) + s * 1013);
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  return lerp(lerp(hh(xi, yi), hh(xi + 1, yi), u), lerp(hh(xi, yi + 1), hh(xi + 1, yi + 1), u), v);
};
const fbm2 = (x, y, s = 0, px = 0) => vn2(x, y, s, px) * 0.5 + vn2(x * 2, y * 2, s + 1, px * 2) * 0.27 + vn2(x * 4, y * 4, s + 2, px * 4) * 0.15 + vn2(x * 8, y * 8, s + 3, px * 8) * 0.08;
const ellipse = (g, x, y, rx, ry, a = 0) => {
  g.beginPath();
  g.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), a, 0, TAU);
  g.fill();
};
const rgb = (c) => `rgb(${c[0]},${c[1]},${c[2]})`;
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${clamp(a).toFixed(3)})`;
const mix = (a, b, t) => [lerp(a[0], b[0], t) | 0, lerp(a[1], b[1], t) | 0, lerp(a[2], b[2], t) | 0];
const gauss = (R) => (R() + R() + R() - 1.5) / 1.5;

// ── the fourteen pictures. Each is made for a size (w × h in css px, k = device pixels per px) and has
//    step(dt) (its own clock) and draw(g) (g is scaled to css px). Light is low and warm from the left; anything
//    that drifts drifts with the page's wind (right, and a little up). ──
const V = {};

// 004 Contributors — "Who went out in it.": a line of boot prints going away across a snowfield, snow still falling
V.snow = (w, h, k) => {
  const S = w / 240;
  const hy = h * 0.3;
  const R = prng(14);
  const bg = layer(w, h, k, (g) => {
    let gr = g.createLinearGradient(0, 0, 0, hy);
    gr.addColorStop(0, "#5e6973");
    gr.addColorStop(0.7, "#9aa2a6");
    gr.addColorStop(1, "#bfc3c1");
    g.fillStyle = gr;
    g.fillRect(0, 0, w, hy + 2);
    // the far moor, white under the snow cloud
    g.fillStyle = "#b4b9b8";
    g.beginPath();
    g.moveTo(0, hy + 2);
    for (let x = 0; x <= w + 4; x += 3) g.lineTo(x, hy - (3 + fbm(x / (70 * S), 2) * 15) * S);
    g.lineTo(w + 4, hy + 2);
    g.fill();
    gr = g.createLinearGradient(0, hy, 0, h);
    gr.addColorStop(0, "#cdd0ce");
    gr.addColorStop(0.3, "#dfe0dc");
    gr.addColorStop(1, "#f2f0ea");
    g.fillStyle = gr;
    g.fillRect(0, hy, w, h - hy);
    // drifts: long soft blue shadows lying along the wind
    for (let i = 0; i < 10; i++) {
      const y = hy + (h - hy) * Math.pow((i + R()) / 10, 1.6);
      const s = (y - hy) / (h - hy);
      const rg = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      rg.addColorStop(0, "rgba(112,130,146,0.22)");
      rg.addColorStop(1, "rgba(112,130,146,0)");
      g.save();
      g.translate(R() * w, y);
      g.rotate(-0.04);
      g.scale((50 + 110 * R()) * S * (0.4 + s), (1.5 + 8 * s) * S);
      g.fillStyle = rg;
      ellipse(g, 0, 0, 1, 1);
      g.restore();
    }
    // a dry-stone wall running off across the field, capped with snow
    const wall = (x) => hy + (13 - x / w * 6) * S;
    g.fillStyle = "#3d403c";
    g.beginPath();
    g.moveTo(-2, wall(0));
    for (let x = -2; x <= w + 2; x += 1.5) g.lineTo(x, wall(x) - (2.6 + vn(x / (2.2 * S), 5) * 1.6) * S);
    g.lineTo(w + 2, wall(w));
    g.closePath();
    g.fill();
    g.strokeStyle = "rgba(250,250,247,0.95)";
    g.lineWidth = 1.1 * S;
    g.beginPath();
    for (let x = -2; x <= w + 2; x += 1.5) g.lineTo(x, wall(x) - (3 + vn(x / (2.2 * S), 5) * 1.6) * S);
    g.stroke();
    // a few far posts and a thorn tree, dark against the snow
    g.fillStyle = "#4b4f4b";
    for (let i = 0; i < 5; i++) g.fillRect(w * (0.62 + i * 0.07), hy - 1 * S, 0.9 * S, 4 * S);
  });
  // the prints: from just in front of you, away up the field
  const N = 30;
  const prints = [];
  const F = w * 1.05 * 1.3;
  const D = (h - hy) * 0.98 * 1.3;
  for (let i = 0; i < N; i++) {
    const z = 1.32 + i * 0.36;
    const side = i % 2 ? 1 : -1;
    const path = (zz) => 0.3 * Math.sin(zz * 0.33 + 0.5) - 0.14;
    const X = path(z) + side * 0.075;
    const dir = (path(z + 0.1) - path(z)) / 0.1;
    prints.push({
      x: w * 0.5 + (X * F) / z,
      y: hy + D / z,
      rx: (0.034 * F) / z,
      ry: (D * 0.29) / (z * z) / 2,
      a: -dir * 0.6 / z,
    });
  }
  const flakes = Array.from({ length: 80 }, () => ({ x: R() * w, y: R() * h, d: 0.25 + R() * 0.75, p: R() * TAU }));
  const rate = 2.1;
  const walk = N / rate;
  let T = 0;
  return {
    step(dt) {
      T += dt;
      if (T > walk + 4.6) T = 0;
      for (const f of flakes) {
        f.y += (9 + 20 * f.d) * S * dt;
        f.x += ((10 + 16 * f.d) * WIND.x + Math.sin(T * 1.1 + f.p) * 5) * S * dt;
        if (f.y > h + 3) (f.y = -3), (f.x = R() * w);
        if (f.x > w + 3) f.x = -3;
      }
    },
    draw(g) {
      g.drawImage(bg, 0, 0, w, h);
      const all = T > walk + 3 ? 1 - (T - walk - 3) / 1.6 : 1;
      for (let i = N - 1; i >= 0; i--) {
        const p = prints[i];
        const al = clamp((T * rate - i) / 0.5) * clamp(all);
        if (al <= 0) continue;
        g.save();
        g.translate(p.x, p.y);
        g.rotate(p.a);
        // a boot: the sole ahead, the heel behind (nearer you), each a hollow in the snow. The sun is low on the
        // left, so the hollow's left wall is in its own blue shade and its right lip catches the light
        const parts = p.ry > 4 * S ? [[-p.ry * 0.32, p.ry * 0.6, 1], [p.ry * 0.6, p.ry * 0.3, 0.82]] : [[0, p.ry, 1]];
        for (const [oy, ry, sx] of parts) {
          const rx = p.rx * sx;
          g.fillStyle = `rgba(92,110,128,${0.55 * al})`;
          ellipse(g, 0, oy, rx, ry);
          g.fillStyle = `rgba(172,184,194,${0.9 * al})`;
          ellipse(g, rx * 0.22, oy + ry * 0.06, rx * 0.78, ry * 0.86);
          g.strokeStyle = `rgba(255,255,253,${0.85 * al})`;
          g.lineWidth = Math.max(0.5, rx * 0.2);
          g.beginPath();
          g.ellipse(0, oy, rx * 1.04, ry * 1.02, 0, -0.9, 1.1);
          g.stroke();
        }
        g.restore();
      }
      for (const f of flakes) {
        g.fillStyle = `rgba(255,255,255,${0.45 + f.d * 0.45})`;
        ellipse(g, f.x, f.y, (0.45 + f.d * 1.3) * S, (0.45 + f.d * 1.3) * S);
      }
    },
  };
};

// 008 Look up. — straight up through bare winter branches; rooks wheeling, cloud going over
V.look = (w, h, k) => {
  const S = w / 240;
  const cx = w * 0.53;
  const cy = h * 0.45;
  const R = prng(8);
  const sky = layer(w, h, k, (g) => {
    const gr = g.createRadialGradient(cx - 10 * S, cy - 14 * S, 0, cx, cy, Math.max(w, h) * 0.82);
    gr.addColorStop(0, "#e2e3de");
    gr.addColorStop(0.45, "#bcc3c6");
    gr.addColorStop(1, "#7d8a95");
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
  });
  const cw = 170 * S;
  const ch = 80 * S;
  const puff = layer(cw, ch, k, (g) => {
    const r = prng(3);
    for (let i = 0; i < 26; i++) {
      const x = cw * (0.15 + r() * 0.7);
      const y = ch * (0.3 + r() * 0.4) + Math.abs(x - cw / 2) * 0.12;
      const rr = (12 + r() * 22) * S * (1 - Math.abs(x / cw - 0.5));
      const gr = g.createRadialGradient(x, y, 0, x, y, rr);
      gr.addColorStop(0, "rgba(250,250,247,0.55)");
      gr.addColorStop(1, "rgba(250,250,247,0)");
      g.fillStyle = gr;
      g.fillRect(x - rr, y - rr, rr * 2, rr * 2);
    }
  });
  const clouds = Array.from({ length: 4 }, (_, i) => ({ x: (i / 4) * (w + cw) - cw, y: h * (0.1 + R() * 0.8), s: 0.7 + R() * 0.6 }));
  const trees = layer(w, h, k, (g) => {
    g.strokeStyle = "#151812";
    g.lineCap = "round";
    const branch = (x, y, a, len, wd, depth) => {
      const x2 = x + Math.cos(a) * len;
      const y2 = y + Math.sin(a) * len;
      const bend = (R() - 0.5) * len * 0.3;
      g.lineWidth = wd;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo((x + x2) / 2 + Math.cos(a + 1.57) * bend, (y + y2) / 2 + Math.sin(a + 1.57) * bend, x2, y2);
      g.stroke();
      if (depth <= 0 || len < 2.5 * S) return;
      branch(x2, y2, a + (R() - 0.5) * 0.5, len * (0.72 + R() * 0.12), wd * 0.72, depth - 1);
      const n = depth > 5 ? 1 : 1 + (R() < 0.6 ? 1 : 0);
      for (let i = 0; i < n; i++) branch(x2, y2, a + (R() < 0.5 ? -1 : 1) * (0.45 + R() * 0.6), len * (0.5 + R() * 0.25), wd * 0.55, depth - 1);
    };
    // the trunks rise from the edges of the frame and meet toward the middle of the sky, as they do overhead
    const roots = [[-0.08, 1.04, 15], [1.08, 0.92, 13], [0.18, -0.06, 9], [1.04, 0.12, 8], [-0.06, 0.4, 7]];
    for (const [rx, ry, wd] of roots) {
      const x = rx * w;
      const y = ry * h;
      const a = Math.atan2(cy - y, cx - x) + (R() - 0.5) * 0.5;
      const dist = Math.hypot(cx - x, cy - y);
      branch(x, y, a, dist * 0.2, wd * S, 9);
    }
  });
  const birds = Array.from({ length: 5 }, (_, i) => ({
    r: (26 + i * 11 + R() * 10) * S,
    a: R() * TAU,
    sp: 0.32 + R() * 0.2,
    ph: R() * TAU,
    s: 0.55 + R() * 0.3,
    ox: (R() - 0.5) * 30 * S,
    oy: (R() - 0.5) * 30 * S,
  }));
  let T = 0;
  const bird = (g, b) => {
    const x = cx + b.ox + Math.cos(b.a) * b.r;
    const y = cy + b.oy + Math.sin(b.a) * b.r * 0.86;
    const head = b.a + Math.PI / 2;
    const glide = vn(T * 0.35 + b.ph * 3) > 0.55;
    const f = glide ? 0.92 : 0.55 + 0.45 * Math.cos(T * 9 + b.ph);
    g.save();
    g.translate(x, y);
    g.rotate(head);
    g.scale(b.s * S, b.s * S);
    // a rook from below: a short body, a wedge of tail, long wings with fingered tips
    g.beginPath();
    g.moveTo(4.2, 0);
    g.quadraticCurveTo(2.6, -1.4, 1.4, -1.6);
    g.quadraticCurveTo(1.4, -9 * f, -1.2, -15 * f);
    g.lineTo(-2.6, -14.2 * f);
    g.quadraticCurveTo(-2.4, -7 * f, -1.8, -1.5);
    g.lineTo(-4.8, -1.2);
    g.lineTo(-7.4, -2.4);
    g.lineTo(-7.4, 2.4);
    g.lineTo(-4.8, 1.2);
    g.lineTo(-1.8, 1.5);
    g.quadraticCurveTo(-2.4, 7 * f, -2.6, 14.2 * f);
    g.lineTo(-1.2, 15 * f);
    g.quadraticCurveTo(1.4, 9 * f, 1.4, 1.6);
    g.quadraticCurveTo(2.6, 1.4, 4.2, 0);
    g.fill();
    g.restore();
  };
  return {
    step(dt) {
      T += dt;
      for (const c of clouds) {
        c.x += 7 * S * dt * c.s;
        c.y += WIND.y * 7 * S * dt;
        if (c.x > w + 10) (c.x = -cw * c.s - 10), (c.y = h * (0.1 + R() * 0.8));
      }
      for (const b of birds) b.a += b.sp * dt;
    },
    draw(g) {
      g.drawImage(sky, 0, 0, w, h);
      for (const c of clouds) g.drawImage(puff, c.x, c.y, cw * c.s, ch * c.s);
      g.fillStyle = "#1b1d19";
      for (const b of birds) bird(g, b);
      g.drawImage(trees, 0, 0, w, h);
    },
  };
};

// 014 The Beaufort scale — the hay meadow, a gust going across it (the grass bends, the seed lifts)
V.grass = (w, h, k) => {
  const S = w / 240;
  const hy = h * 0.43;
  const R = prng(21);
  const bg = layer(w, h, k, (g) => {
    let gr = g.createLinearGradient(0, 0, 0, hy);
    gr.addColorStop(0, "#28333e");
    gr.addColorStop(0.55, "#5f6066");
    gr.addColorStop(0.86, "#a7835a");
    gr.addColorStop(1, "#d7a065");
    g.fillStyle = gr;
    g.fillRect(0, 0, w, hy + 1);
    // the low sun, under the cloud on the left
    gr = g.createRadialGradient(w * 0.08, hy - 6 * S, 0, w * 0.08, hy - 6 * S, w * 0.75);
    gr.addColorStop(0, "rgba(255,214,150,0.85)");
    gr.addColorStop(0.18, "rgba(240,181,106,0.4)");
    gr.addColorStop(1, "rgba(240,181,106,0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, w, hy + 1);
    // a band of torn cloud above the light
    for (let i = 0; i < 40; i++) {
      const x = R() * w;
      const y = hy * (0.25 + R() * 0.45);
      const r = (10 + R() * 26) * S;
      const cg = g.createRadialGradient(x, y, 0, x, y, r);
      cg.addColorStop(0, "rgba(38,48,58,0.45)");
      cg.addColorStop(1, "rgba(38,48,58,0)");
      g.fillStyle = cg;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // the far moor and the meadow under it
    g.fillStyle = "#3b3b2c";
    g.beginPath();
    g.moveTo(0, hy + 1);
    for (let x = 0; x <= w + 3; x += 3) g.lineTo(x, hy - (2 + fbm(x / (60 * S), 7) * 7) * S);
    g.lineTo(w + 3, hy + 1);
    g.fill();
    gr = g.createLinearGradient(0, hy, 0, h);
    gr.addColorStop(0, "#4a4326");
    gr.addColorStop(0.2, "#262712");
    gr.addColorStop(1, "#0c0d08");
    g.fillStyle = gr;
    g.fillRect(0, hy, w, h - hy);
  });
  const blades = [];
  for (let i = 0; i < 420; i++) {
    const d = Math.pow(R(), 0.8);
    const tall = (0.06 + 0.62 * d * d) * h * (0.65 + 0.55 * R());
    const hay = R();
    blades.push({
      x: (R() * 1.2 - 0.1) * w,
      y: hy + (0.03 + d * 1.0) * (h - hy),
      d,
      len: tall,
      wd: (0.3 + 1.5 * d) * S,
      ph: R() * TAU,
      col: mix(mix([43, 51, 23], [92, 107, 46], R()), [156, 128, 72], hay * 0.7),
      tip: mix([196, 170, 104], [232, 196, 132], R()),
      seed: d > 0.25 && R() < 0.16,
    });
  }
  blades.sort((a, b) => a.d - b.d);
  const seeds = Array.from({ length: 16 }, () => ({ x: R() * w, y: hy + R() * (h - hy) * 0.5, v: 0, a: 0 }));
  let T = 3;
  let gx = -0.3;
  const gust = (x) => {
    const u = x / w - gx;
    return Math.exp(-(u * u) / 0.05);
  };
  return {
    step(dt) {
      T += dt;
      gx += dt * 0.22;
      if (gx > 1.5) gx = -0.5;
      for (const s of seeds) {
        const gs = gust(s.x);
        s.a = Math.max(s.a - dt * 0.4, gs > 0.5 ? 1 : 0);
        s.x += (4 + 46 * gs) * S * dt * WIND.x;
        s.y += (WIND.y * 40 * gs - 2 + Math.sin(T * 2 + s.x) * 3) * S * dt;
        if (s.x > w + 4 || s.y < -4 || s.y > h) (s.x = -4 + R() * w * 0.5), (s.y = hy + R() * (h - hy) * 0.4), (s.a = 0);
      }
    },
    draw(g) {
      g.drawImage(bg, 0, 0, w, h);
      for (const b of blades) {
        const gs = gust(b.x);
        const bend = 0.16 + 0.06 * Math.sin(T * 1.6 + b.x * 0.04 + b.ph) + gs * (0.75 + 0.1 * Math.sin(T * 9 + b.ph)) * (0.6 + 0.4 * b.d);
        const L = b.len * (1 - gs * 0.12);
        const tx = b.x + Math.sin(bend) * L;
        const ty = b.y - Math.cos(bend) * L;
        const mx = b.x + Math.sin(bend * 0.35) * L * 0.5;
        const my = b.y - L * 0.55;
        const lit = clamp(0.25 + gs * 0.55 + (1 - b.d) * 0.2);
        const c = mix(b.col, b.tip, lit * 0.55);
        g.fillStyle = rgb(c);
        g.beginPath();
        g.moveTo(b.x - b.wd, b.y);
        g.quadraticCurveTo(mx - b.wd * 0.5, my, tx, ty);
        g.quadraticCurveTo(mx + b.wd * 0.5, my, b.x + b.wd, b.y);
        g.fill();
        if (b.seed) {
          g.fillStyle = `rgb(${b.tip[0] - 20},${b.tip[1] - 30},${b.tip[2] - 40})`;
          ellipse(g, tx, ty, b.wd * 1.1, b.wd * 4.4, bend);
        }
      }
      for (const s of seeds) {
        if (s.a <= 0) continue;
        g.fillStyle = `rgba(255,222,160,${0.85 * s.a})`;
        ellipse(g, s.x, s.y, 0.9 * S, 0.9 * S);
      }
    },
  };
};

// 030 A cloud atlas — a cumulus building: a dome of rising lobes on a flat grey base, the sunlit side warm and bright,
// the side away from the sun in its own grey shade. Drawn as a density field (a noise tile, scrolled upward as the
// turrets boil), lit by looking a little way toward the sun through it.
let tile = null;
const NT = 64;
function noiseTile() {
  if (tile) return tile;
  tile = new Float32Array(NT * NT);
  for (let y = 0; y < NT; y++) for (let x = 0; x < NT; x++) tile[y * NT + x] = fbm2((x / NT) * 4, (y / NT) * 4, 17, 4);
  return tile;
}
const tap = (x, y) => {
  x = ((x % 1) + 1) % 1 * NT;
  y = ((y % 1) + 1) % 1 * NT;
  const xi = x | 0;
  const yi = y | 0;
  const xf = x - xi;
  const yf = y - yi;
  const x1 = (xi + 1) % NT;
  const y1 = (yi + 1) % NT;
  const a = tile[yi * NT + xi];
  const b = tile[yi * NT + x1];
  const c = tile[y1 * NT + xi];
  const d = tile[y1 * NT + x1];
  return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
};
V.cumulus = (w, h, k) => {
  const S = w / 240;
  noiseTile();
  const sky = layer(w, h, k, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, "#34506c");
    gr.addColorStop(0.45, "#6a87a0");
    gr.addColorStop(0.82, "#b7c2c3");
    gr.addColorStop(1, "#d8c8a8");
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
    const lg = g.createRadialGradient(0, h * 0.95, 0, 0, h * 0.95, w * 1.1);
    lg.addColorStop(0, "rgba(255,214,160,0.35)");
    lg.addColorStop(1, "rgba(255,214,160,0)");
    g.fillStyle = lg;
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#28301f";
    g.beginPath();
    g.moveTo(0, h);
    for (let x = 0; x <= w + 3; x += 3) g.lineTo(x, h * 0.93 - fbm(x / (50 * S), 9) * 7 * S);
    g.lineTo(w + 3, h);
    g.fill();
  });
  const GW = 120;
  const GH = Math.round((GW * h) / w);
  const grid = canvasOf(GW, GH, 1);
  const gg = grid.getContext("2d");
  const img = gg.createImageData(GW, GH);
  const px = img.data;
  const aspect = h / w;
  let T = 0;
  // the heaps: [centre x, base y, half width, height, how lumpy], in 0..1 of the width (y in 0..1 of the height)
  const heaps = [
    { x: 0.42, y: 0.68, W: 0.36, H: 0.4, n: 0.42, sp: 0.0028 },
    { x: 0.08, y: 0.8, W: 0.13, H: 0.05, n: 0.3, sp: 0.009 },
    { x: 0.8, y: 0.86, W: 0.09, H: 0.035, n: 0.3, sp: 0.012 },
  ];
  const dens = (x, y, t, grow) => {
    let best = -1;
    for (let i = 0; i < heaps.length; i++) {
      const c = heaps[i];
      const cx = i ? (((c.x + t * c.sp) % 1.3) + 1.3) % 1.3 - 0.15 : c.x + (t % 28) * c.sp;
      const H = i ? c.H : c.H * (0.25 + 0.75 * grow);
      const u = (x - cx) / c.W;
      const v = ((c.y - y) * aspect) / (H * aspect + 0.0001);
      if (v < -0.2 || Math.abs(u) > 1.4) continue;
      const top = Math.pow(Math.max(0, 1 - u * u), 0.55);
      // the lobes rise as the cloud grows: the noise is read lower down as time goes on
      const nz = tap(x * 2.2 + i * 0.37, y * 2.2 * aspect + t * 0.012) - 0.5;
      const nz2 = tap(x * 5.1 + 0.5, y * 5.1 * aspect + t * 0.02) - 0.5;
      let d = top - v + nz * c.n * 1.6 + nz2 * c.n * 0.5;
      // the flat base
      d = Math.min(d, v * 6 + 0.04);
      if (d > best) best = d;
    }
    return best;
  };
  const render = (grow) => {
    const L = [-0.022, -0.026]; // toward the sun: left and up
    for (let j = 0; j < GH; j++) {
      const y = (j + 0.5) / GH;
      for (let i = 0; i < GW; i++) {
        const x = (i + 0.5) / GW;
        const d = dens(x, y, T, grow);
        const o = (j * GW + i) * 4;
        if (d <= 0) {
          px[o + 3] = 0;
          continue;
        }
        const a = smooth(clamp(d / 0.07));
        // how much cloud lies between here and the sun
        const ds = Math.max(0, dens(x + L[0], y + L[1], T, grow)) + Math.max(0, dens(x + L[0] * 2.5, y + L[1] * 2.5, T, grow)) * 0.6;
        const lit = Math.exp(-ds * 5.5);
        // lower in the cloud is darker (its base is in the shade of everything above it)
        const low = clamp((y - 0.4) / 0.3);
        const sh = clamp(lit * (1 - low * 0.35));
        px[o] = lerp(124, 255, sh) + 0;
        px[o + 1] = lerp(134, 248, sh);
        px[o + 2] = lerp(148, 236, sh);
        px[o + 3] = a * 255;
      }
    }
    gg.putImageData(img, 0, 0);
  };
  let since = 1;
  let grow = 0;
  return {
    step(dt) {
      T += dt;
      since += dt;
    },
    draw(g) {
      const cyc = (T % 28) / 28;
      grow = smooth(clamp(cyc / 0.86));
      // the field changes slowly: drawing it fifteen times a second is plenty
      if (since > 1 / 15) {
        since = 0;
        render(grow);
      }
      g.drawImage(sky, 0, 0, w, h);
      const fade = cyc > 0.92 ? 1 - (cyc - 0.92) / 0.08 : clamp(cyc / 0.05);
      g.globalAlpha = 0.25 + 0.75 * fade;
      g.imageSmoothingQuality = "high";
      g.drawImage(grid, 0, 0, w, h);
      g.globalAlpha = 1;
    },
  };
};

// 052 Barograph — the drum turning, the violet ink line drawn by a pen on its arm
V.baro = (w, h, k) => {
  const S = w / 240;
  const top = h * 0.12;
  const bot = h * 0.86;
  const cy = (top + bot) / 2;
  const L = w * 0.78; // the pen's arm
  const pivot = w * 0.6 + L; // pivot x when the arm is level (off the frame, right)
  const per = (bot - top) / 44; // px per hPa: 988 to 1032 on the paper
  const pY = (p) => cy - (p - 1010) * per;
  const day = w * 0.46;
  const drumR = w * 0.62;
  const mx = (x) => w / 2 + drumR * Math.sin((x - w / 2) / drumR); // the drum's curve: the paper runs round it
  const DAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];
  let off = 0;
  let T = 0;
  const trace = [];
  const pressure = (t) => 1010 + (fbm(t * 0.05, 4) - 0.5) * 34 + Math.sin(t * 0.21) * 2.5;
  const nib = (p) => {
    const dy = pY(p) - cy;
    const th = Math.asin(clamp(dy / L, -1, 1));
    return [pivot - L * Math.cos(th), cy + L * Math.sin(th)];
  };
  // write a little of the week before the picture opens
  for (let i = 0; i < 200; i++) {
    const p = pressure(T);
    const [x, y] = nib(p);
    trace.push(x + off, y);
    off += 1.4;
    T += 1.4 / (10 * S);
  }
  const shade = layer(w, h, k, (g) => {
    const gr = g.createLinearGradient(0, 0, w, 0);
    gr.addColorStop(0, "rgba(40,28,16,0.42)");
    gr.addColorStop(0.16, "rgba(40,28,16,0.08)");
    gr.addColorStop(0.42, "rgba(255,255,255,0.1)");
    gr.addColorStop(0.62, "rgba(40,28,16,0)");
    gr.addColorStop(1, "rgba(40,28,16,0.45)");
    g.fillStyle = gr;
    g.fillRect(0, top, w, bot - top);
    // the brass ends of the drum
    for (const [y0, y1] of [[0, top], [bot, h]]) {
      const bg = g.createLinearGradient(0, y0, 0, y1);
      bg.addColorStop(0, "#2a2620");
      bg.addColorStop(0.45, "#8a7550");
      bg.addColorStop(0.6, "#b49a6a");
      bg.addColorStop(1, "#3a3226");
      g.fillStyle = bg;
      g.fillRect(0, y0, w, y1 - y0);
      const sg = g.createLinearGradient(0, 0, w, 0);
      sg.addColorStop(0, "rgba(0,0,0,0.5)");
      sg.addColorStop(0.4, "rgba(0,0,0,0)");
      sg.addColorStop(1, "rgba(0,0,0,0.55)");
      g.fillStyle = sg;
      g.fillRect(0, y0, w, y1 - y0);
    }
  });
  return {
    step(dt) {
      T += dt;
      const adv = 10 * S * dt;
      off += adv;
      const p = pressure(T);
      const [x, y] = nib(p);
      const lx = trace[trace.length - 2];
      if (x + off - lx > 1.2) trace.push(x + off, y);
      while (trace.length > 2 && trace[0] - off < -w * 0.3) trace.splice(0, 2);
    },
    draw(g) {
      g.fillStyle = "#efe8d8";
      g.fillRect(0, 0, w, h);
      // pressure lines: every 2 hPa, heavier every 10
      g.lineWidth = 0.5 * S;
      for (let p = 988; p <= 1032; p += 2) {
        const y = pY(p);
        g.strokeStyle = p % 10 === 0 ? "rgba(120,86,60,0.55)" : "rgba(150,112,82,0.24)";
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(w, y);
        g.stroke();
      }
      // time lines: arcs, the path the pen's arm would swing through (every two hours; midnight heavier)
      const step = day / 12;
      const first = Math.floor((off - w * 0.6) / step) - 1;
      for (let i = first; i < first + 40; i++) {
        const x0 = i * step - off; // where this hour crosses the middle line
        if (x0 > w * 1.2) break;
        const mid = i % 12 === 0;
        g.strokeStyle = mid ? "rgba(120,86,60,0.6)" : "rgba(150,112,82,0.26)";
        g.lineWidth = (mid ? 0.8 : 0.5) * S;
        g.beginPath();
        for (let y = top; y <= bot; y += 4) {
          const dy = y - cy;
          const x = x0 + (L - Math.sqrt(Math.max(0, L * L - dy * dy)));
          if (y === top) g.moveTo(mx(x), y);
          else g.lineTo(mx(x), y);
        }
        g.stroke();
        if (mid) {
          g.fillStyle = "rgba(110,78,54,0.85)";
          g.font = `500 ${7.5 * S}px "JetBrains Mono Variable", ui-monospace, monospace`;
          const dx = x0 + (L - Math.sqrt(Math.max(0, L * L - (top + 9 * S - cy) ** 2)));
          g.fillText(DAYS[((i / 12) % 7 + 7) % 7], mx(dx) + 3 * S, top + 9 * S);
          g.fillText("1020", mx(x0 + 3 * S), pY(1020) - 2 * S);
          g.fillText("1000", mx(x0 + 3 * S), pY(1000) - 2 * S);
        }
      }
      // the ink: violet, a little bled into the paper
      for (const [lw, col] of [[3 * S, "rgba(96,64,150,0.16)"], [1.15 * S, "rgba(78,48,132,0.9)"]]) {
        g.strokeStyle = col;
        g.lineWidth = lw;
        g.lineJoin = "round";
        g.beginPath();
        for (let i = 0; i < trace.length; i += 2) {
          const x = mx(trace[i] - off);
          if (i === 0) g.moveTo(x, trace[i + 1]);
          else g.lineTo(x, trace[i + 1]);
        }
        g.stroke();
      }
      g.drawImage(shade, 0, 0, w, h);
      // the pen: an arm from the right, a small v-shaped nib holding its ink
      const p = trace.length ? trace[trace.length - 1] : cy;
      const nx = mx(trace[trace.length - 2] - off);
      const ny = p;
      g.strokeStyle = "rgba(30,26,20,0.28)";
      g.lineWidth = 2.6 * S;
      g.beginPath();
      g.moveTo(nx + 2 * S, ny + 3 * S);
      g.lineTo(w + 4, cy + (ny - cy) * 0.2 + 5 * S);
      g.stroke();
      g.strokeStyle = "#9b8c6c";
      g.lineWidth = 1.6 * S;
      g.beginPath();
      g.moveTo(nx + 4 * S, ny - 1 * S);
      g.lineTo(w + 4, cy + (ny - cy) * 0.2 - 1 * S);
      g.stroke();
      g.fillStyle = "#4b3a6a";
      g.beginPath();
      g.moveTo(nx, ny);
      g.lineTo(nx + 7 * S, ny - 3.2 * S);
      g.lineTo(nx + 7 * S, ny + 1.6 * S);
      g.closePath();
      g.fill();
      g.fillStyle = "#cdbf9e";
      ellipse(g, nx + 7.5 * S, ny - 0.8 * S, 1.6 * S, 2.6 * S);
    },
  };
};

// 070 Petrichor — the first fat drops on a dry flagstone, each a dark spot and a ring; then it dries again
V.stone = (w, h, k) => {
  const S = w / 240;
  const R = prng(70);
  // the joint between two flags, running across the frame
  const joint = (x) => h * 0.64 - x * 0.16 + Math.sin(x / (40 * S)) * 1.2 * S;
  const mottle = field(60, 75, [96, 78, 56], (x, y) => Math.pow(fbm2(x * 4, y * 5, 7), 1.4) * 0.9);
  const pale = field(60, 75, [250, 244, 228], (x, y) => Math.pow(fbm2(x * 7 + 3, y * 8, 8), 2.2) * 0.9);
  const stone = layer(w, h, k, (g) => {
    g.fillStyle = "#c5b89f";
    g.fillRect(0, 0, w, h);
    g.globalAlpha = 0.5;
    g.drawImage(mottle, 0, 0, w, h);
    g.globalAlpha = 0.55;
    g.drawImage(pale, 0, 0, w, h);
    g.globalAlpha = 1;
    // the grain: sand and mica, pits
    for (let i = 0; i < 1400; i++) {
      const dark = R() < 0.55;
      g.fillStyle = dark ? `rgba(86,70,52,${0.06 + R() * 0.16})` : `rgba(255,252,240,${0.08 + R() * 0.2})`;
      const r = (0.3 + Math.pow(R(), 3) * 1.6) * S;
      ellipse(g, R() * w, R() * h, r, r * (0.6 + R() * 0.4), R() * 3);
    }
    // crusts of lichen, pale grey-green with a white rim
    for (let i = 0; i < 6; i++) {
      const x = R() * w;
      const y = R() * h;
      const r = (3 + R() * 7) * S;
      for (let j = 0; j < 14; j++) {
        const a = R() * TAU;
        const d = R() * r;
        g.fillStyle = `rgba(206,204,160,${0.25 + R() * 0.25})`;
        ellipse(g, x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8, (1 + R() * 2) * S, (0.8 + R() * 1.6) * S);
      }
      g.strokeStyle = "rgba(240,238,224,0.4)";
      g.lineWidth = 0.6 * S;
      g.beginPath();
      g.ellipse(x, y, r * 1.15, r * 0.95, 0, 0, TAU);
      g.stroke();
    }
    // the joint: a dark crack of earth with moss in it, the edges of the flags worn round
    g.fillStyle = "#231c14";
    g.beginPath();
    for (let x = -2; x <= w + 2; x += 2) g.lineTo(x, joint(x) - (2.4 + vn(x / (6 * S), 3) * 1.4) * S);
    for (let x = w + 2; x >= -2; x -= 2) g.lineTo(x, joint(x) + (2.6 + vn(x / (5 * S), 4) * 1.2) * S);
    g.fill();
    for (let i = 0; i < 40; i++) {
      const x = R() * w;
      g.fillStyle = `rgba(${60 + R() * 30},${70 + R() * 30},${34 + R() * 10},${0.5 + R() * 0.4})`;
      ellipse(g, x, joint(x) + (R() - 0.5) * 2.4 * S, (0.5 + R()) * S, (0.4 + R() * 0.8) * S);
    }
    g.strokeStyle = "rgba(255,250,236,0.4)";
    g.lineWidth = 0.9 * S;
    g.beginPath();
    for (let x = -2; x <= w + 2; x += 2) g.lineTo(x, joint(x) + 3 * S);
    g.stroke();
    g.strokeStyle = "rgba(60,46,30,0.35)";
    g.beginPath();
    for (let x = -2; x <= w + 2; x += 2) g.lineTo(x, joint(x) - 3 * S);
    g.stroke();
  });
  const wet = canvasOf(w, h, k);
  const wg = wet.getContext("2d");
  wg.scale(k, k);
  const rings = [];
  let T = 0;
  let acc = 0;
  const spot = (x, y, r, a) => {
    const gr = wg.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(70,50,30,${a})`);
    gr.addColorStop(0.7, `rgba(70,50,30,${a * 0.92})`);
    gr.addColorStop(1, "rgba(70,50,30,0)");
    wg.fillStyle = gr;
    wg.beginPath();
    wg.arc(x, y, r, 0, TAU);
    wg.fill();
  };
  const drop = () => {
    const x = R() * w;
    const y = R() * h;
    const r = (3.2 + R() * 3.6) * S;
    // a drop lands a little out of round, and throws a bead or two
    for (let i = 0; i < 3; i++) spot(x + (R() - 0.5) * r * 0.7, y + (R() - 0.5) * r * 0.7, r * (0.75 + R() * 0.45), 0.2);
    for (let i = 0, n = (R() * 3) | 0; i < n; i++) {
      const a = R() * TAU;
      const d = r * (1.8 + R() * 1.2);
      spot(x + Math.cos(a) * d, y + Math.sin(a) * d, r * (0.2 + R() * 0.2), 0.42);
    }
    rings.push({ x, y, r, age: 0 });
  };
  return {
    step(dt) {
      T += dt;
      const cyc = T % 24;
      if (cyc < dt) wg.clearRect(0, 0, w, h);
      // a few big drops at first, then more; then it stops, and the stone dries
      const rate = cyc < 15 ? 1.2 + 11 * smooth(cyc / 15) : 0;
      acc += rate * dt;
      while (acc > 1) (acc -= 1), drop();
      if (cyc > 16.5) {
        wg.save();
        wg.setTransform(1, 0, 0, 1, 0, 0);
        wg.globalCompositeOperation = "destination-out";
        wg.fillStyle = `rgba(0,0,0,${Math.min(1, dt * 0.55)})`;
        wg.fillRect(0, 0, wet.width, wet.height);
        wg.restore();
      }
      for (const r of rings) r.age += dt;
      while (rings.length && rings[0].age > 0.7) rings.shift();
    },
    draw(g) {
      g.drawImage(stone, 0, 0, w, h);
      g.drawImage(wet, 0, 0, w, h);
      for (const r of rings) {
        const p = r.age / 0.7;
        // just before it lands, the drop catches the light
        if (p < 0.08) {
          g.fillStyle = `rgba(255,255,250,${0.9 * (1 - p / 0.08)})`;
          ellipse(g, r.x - 0.4 * S, r.y - 0.4 * S, r.r * 0.45, r.r * 0.45);
        }
        g.strokeStyle = `rgba(255,252,240,${0.5 * (1 - p) * (1 - p)})`;
        g.lineWidth = (1.1 - p * 0.7) * S;
        g.beginPath();
        g.arc(r.x, r.y, r.r * (1 + p * 2.4), 0, TAU);
        g.stroke();
        if (p < 0.25) {
          g.fillStyle = `rgba(255,255,250,${0.75 * (1 - p * 4)})`;
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * TAU + r.x;
            const d = r.r * (0.9 + p * 8);
            ellipse(g, r.x + Math.cos(a) * d, r.y + Math.sin(a) * d * 0.9, 0.6 * S, 0.6 * S);
          }
        }
      }
    },
  };
};

// 086 Waiting for lightning — a moor at night, a camera on its tripod on the rise; a forked bolt, and its afterimage
V.storm = (w, h, k) => {
  const S = w / 240;
  const R = prng(86);
  const crest = w * 0.3;
  const hill = (x) => h * 0.8 - Math.exp(-((x / w - 0.3) ** 2) / 0.07) * h * 0.075 - fbm(x / (36 * S), 3) * 4 * S;
  const sky = layer(w, h, k, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, "#06080c");
    gr.addColorStop(0.5, "#121924");
    gr.addColorStop(0.8, "#202a35");
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
  });
  const deck = field(80, 40, [20, 24, 32], (x, y) => smooth(clamp(1 - y * 1.2)) * (0.5 + fbm2(x * 6, y * 5, 2) * 0.75));
  const lit = field(80, 40, [182, 176, 220], (x, y) => smooth(clamp(1 - y * 1.2)) * Math.pow(fbm2(x * 6, y * 5, 2), 1.5) * 1.35);
  const land = layer(w, h, k, (g) => {
    g.fillStyle = "#030403";
    g.beginPath();
    g.moveTo(-2, h + 2);
    for (let x = -2; x <= w + 3; x += 2) g.lineTo(x, hill(x));
    g.lineTo(w + 3, h + 2);
    g.fill();
    // heather on the skyline
    for (let x = 0; x < w; x += 1.3 * S) {
      const y = hill(x);
      const l = (0.6 + vn(x / (3 * S), 9) * 2.2) * S;
      g.fillRect(x, y - l, 0.8 * S, l + 1);
    }
    // the camera on its tripod, on the rise
    const y = hill(crest) - 1 * S;
    g.strokeStyle = "#030403";
    g.lineWidth = 0.9 * S;
    g.beginPath();
    g.moveTo(crest, y - 13 * S);
    g.lineTo(crest - 5 * S, y + 1);
    g.moveTo(crest, y - 13 * S);
    g.lineTo(crest + 5.5 * S, y + 1);
    g.moveTo(crest, y - 13 * S);
    g.lineTo(crest + 0.6 * S, y + 1);
    g.stroke();
    g.fillRect(crest - 3.6 * S, y - 17.5 * S, 7 * S, 4.6 * S);
    g.fillRect(crest + 3 * S, y - 16.8 * S, 3 * S, 3 * S);
  });
  // a bolt: a straight line broken in half again and again, each break pushed sideways a little less
  const zig = (ax, ay, bx, by, levels, amp) => {
    let pts = [[ax, ay], [bx, by]];
    for (let l = 0; l < levels; l++) {
      const next = [pts[0]];
      for (let i = 1; i < pts.length; i++) {
        const [x0, y0] = pts[i - 1];
        const [x1, y1] = pts[i];
        const len = Math.hypot(x1 - x0, y1 - y0) || 1;
        const o = (R() - 0.5) * amp;
        next.push([(x0 + x1) / 2 - ((y1 - y0) / len) * o, (y0 + y1) / 2 + ((x1 - x0) / len) * o], pts[i]);
      }
      pts = next;
      amp *= 0.56;
    }
    return pts;
  };
  let bolt = null;
  let next = 0.9;
  let T = 0;
  const make = () => {
    const x0 = w * (0.5 + R() * 0.38);
    const y0 = h * 0.16;
    const x1 = x0 + (R() - 0.6) * w * 0.32;
    const main = zig(x0, y0, x1, hill(x1) + 6 * S, 6, 70 * S);
    const lines = [{ pts: main, wd: 1 }];
    const forks = 3 + ((R() * 3) | 0);
    for (let f = 0; f < forks; f++) {
      const i = 6 + ((R() * (main.length * 0.55)) | 0);
      const [sx, sy] = main[i];
      const side = R() < 0.5 ? -1 : 1;
      const len = (22 + R() * 46) * S;
      const pts = zig(sx, sy, sx + side * len * (0.5 + R() * 0.5), sy + len, 4, 26 * S);
      lines.push({ pts, wd: 0.42 });
      if (R() < 0.5) {
        const j = 3 + ((R() * 8) | 0);
        const [tx, ty] = pts[Math.min(j, pts.length - 1)];
        lines.push({ pts: zig(tx, ty, tx + side * 14 * S, ty + 18 * S, 3, 10 * S), wd: 0.22 });
      }
    }
    bolt = { lines, t: 0, strokes: [[0, 1], [0.07, 0.35], [0.13, 0.95], [0.27, 0.55], [0.42, 0.22]] };
  };
  const env = () => {
    if (!bolt) return 0;
    let e = 0;
    for (const [t0, a] of bolt.strokes) if (bolt.t >= t0) e = Math.max(e, a * Math.exp(-(bolt.t - t0) * 24));
    return e;
  };
  const trace = (g, col, core, glow, glowW) => {
    for (const ln of bolt.lines) {
      g.beginPath();
      ln.pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      if (glow) {
        g.strokeStyle = glow;
        g.lineWidth = glowW * ln.wd + 1;
        g.stroke();
      }
      g.strokeStyle = col;
      g.lineWidth = core * ln.wd + 0.35;
      g.stroke();
    }
  };
  return {
    // a still is the moment of the second stroke, the bolt at its brightest
    pose() {
      make();
      bolt.t = 0.135;
    },
    step(dt) {
      T += dt;
      if (bolt) bolt.t += dt;
      if (T >= next) {
        make();
        next = T + 3.4 + R() * 3.4;
      }
      if (bolt && bolt.t > 3.2) bolt = null;
    },
    draw(g) {
      const e = env();
      g.drawImage(sky, 0, 0, w, h);
      g.drawImage(deck, 0, 0, w, h * 0.52);
      if (e > 0.01) {
        g.globalAlpha = e;
        g.drawImage(lit, 0, 0, w, h * 0.52);
        g.globalAlpha = 1;
        g.fillStyle = `rgba(140,150,205,${e * 0.16})`;
        g.fillRect(0, 0, w, h);
      }
      if (bolt) {
        g.lineCap = "round";
        g.lineJoin = "round";
        if (bolt.t < 0.55) {
          trace(g, `rgba(170,160,255,${e * 0.12})`, 14 * S, null, 0);
          trace(g, `rgba(252,250,255,${clamp(e * 1.5)})`, 1.5 * S, `rgba(186,176,255,${e * 0.4})`, 4.5 * S);
        }
        // the afterimage: the bolt stays on the eye, violet, and goes slowly
        const ai = bolt.t > 0.1 ? 0.4 * Math.exp(-(bolt.t - 0.1) * 1.2) : 0;
        if (ai > 0.01) trace(g, `rgba(146,132,216,${ai})`, 1.6 * S, `rgba(120,110,200,${ai * 0.25})`, 5 * S);
      }
      g.drawImage(land, 0, 0, w, h);
      if (e > 0.01) {
        g.strokeStyle = `rgba(170,170,225,${e * 0.45})`;
        g.lineWidth = 0.7 * S;
        g.beginPath();
        for (let x = 0; x <= w; x += 3) g.lineTo(x, hill(x) - 1.5 * S);
        g.stroke();
      }
      // the camera's small red light, waiting
      g.fillStyle = `rgba(201,58,32,${0.5 + 0.3 * Math.sin(T * 1.3)})`;
      ellipse(g, crest - 2 * S, hill(crest) - 17.2 * S, 0.7 * S, 0.7 * S);
    },
  };
};

// 104 Frost flowers — ribbons of ice curling out of the foot of a dead stem on a still November morning
V.frost = (w, h, k) => {
  const S = w / 240;
  let R = prng(104);
  const bg = layer(w, h, k, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, "#1d252b");
    gr.addColorStop(0.55, "#121712");
    gr.addColorStop(1, "#0a0c09");
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
    const lg = g.createRadialGradient(w * 0.05, 0, 0, w * 0.05, 0, w * 1.1);
    lg.addColorStop(0, "rgba(160,186,206,0.24)");
    lg.addColorStop(1, "rgba(160,186,206,0)");
    g.fillStyle = lg;
    g.fillRect(0, 0, w, h);
    // grass far behind, out of focus, rimed
    const r = prng(5);
    for (let i = 0; i < 5; i++) {
      const x = r() * w;
      g.strokeStyle = `rgba(150,166,176,${0.025 + r() * 0.03})`;
      g.lineWidth = (4 + r() * 8) * S;
      g.beginPath();
      g.moveTo(x, h);
      g.quadraticCurveTo(x + (r() - 0.5) * 30 * S, h * 0.6, x + (r() - 0.5) * 50 * S, h * 0.1);
      g.stroke();
    }
    // the ground: dead leaves, white with frost
    for (let i = 0; i < 340; i++) {
      const y = h * (0.86 + r() * 0.14);
      g.fillStyle = r() < 0.5 ? `rgba(214,226,236,${r() * 0.3})` : `rgba(70,56,40,${r() * 0.5})`;
      ellipse(g, r() * w, y, (0.6 + r() * 2.4) * S, (0.4 + r() * 0.8) * S, r() * 3);
    }
  });
  const stemX = (y) => w * 0.46 + (h - y) * 0.07 + Math.sin(y * 0.025) * 2 * S;
  let ribbons = [];
  const grow = () => {
    ribbons = [];
    for (let i = 0; i < 9; i++) {
      const side = i % 2 ? 1 : -1;
      const y = h * (0.66 + R() * 0.21);
      ribbons.push({
        x: stemX(y) + side * 1.2 * S,
        y,
        side,
        a0: side > 0 ? -0.1 - R() * 0.8 : Math.PI + 0.1 + R() * 0.8,
        curl: 2.6 + R() * 3.2,
        L: (0.14 + R() * 0.22) * w,
        W: (7 + R() * 11) * S,
        fold: 0.16 + R() * 0.12,
        delay: i * 0.5 + R() * 0.4,
        n: 16,
        ph: R() * 10,
      });
    }
  };
  grow();
  let T = 0;
  return {
    step(dt) {
      T += dt;
      if (T > 17) {
        T = 0;
        R = prng(((Math.random() * 1e6) | 0) + 1);
        grow();
      }
    },
    draw(g) {
      g.drawImage(bg, 0, 0, w, h);
      // the stem: dead, brown, a node or two, the light on its left
      g.lineCap = "round";
      for (const [col, wd, dx] of [["#4b3d30", 3.2, 0], ["rgba(226,200,160,0.4)", 0.8, -1]]) {
        g.strokeStyle = col;
        g.lineWidth = wd * S;
        g.beginPath();
        for (let y = h + 4; y >= -4; y -= 6) g.lineTo(stemX(y) + dx * S, y);
        g.stroke();
      }
      const fade = T > 14.5 ? 1 - (T - 14.5) / 2.5 : 1;
      for (const r of ribbons) {
        const t = Math.max(0, T - r.delay);
        const len = r.L * (1 - Math.exp(-t * 0.34));
        if (len < 1) continue;
        // its centre line, curling over more and more as it grows out from the stem
        const pts = [];
        let x = r.x;
        let y = r.y;
        const stepL = 1.5 * S;
        for (let s = 0; s <= len; s += stepL) {
          const a = r.a0 + r.side * r.curl * Math.pow(s / r.L, 1.6);
          pts.push([x, y, a, s]);
          x += Math.cos(a) * stepL;
          y += Math.sin(a) * stepL;
        }
        if (pts.length < 2) continue;
        const grown = clamp((len / r.L) * 1.5);
        // a ribbon twists as it grows: where it turns edge-on it narrows to a fold
        const wdt = (s) => r.W * grown * Math.pow(Math.sin(Math.PI * clamp(0.1 + (s / len) * 0.86)), 0.5) * (0.3 + 0.7 * Math.abs(Math.cos(s / (r.L * r.fold) + r.ph)));
        const edge = (o) =>
          pts.map(([px, py, a, s]) => {
            const off = o * wdt(s) + Math.sin(s / (3 * S) + o * 4 + r.ph) * 0.5 * S;
            return [px - Math.sin(a) * off, py + Math.cos(a) * off];
          });
        // the ribbon itself: a thin white sheet, folded, the light coming through it
        const a = edge(-0.5);
        const b = edge(0.5);
        g.fillStyle = `rgba(228,238,246,${0.16 * fade})`;
        g.beginPath();
        a.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
        for (let i = b.length - 1; i >= 0; i--) g.lineTo(b[i][0], b[i][1]);
        g.fill();
        g.lineWidth = 0.5 * S;
        for (let j = 0; j < r.n; j++) {
          const o = j / (r.n - 1) - 0.5;
          const rim = Math.abs(o) > 0.45;
          g.strokeStyle = `rgba(240,246,252,${(rim ? 0.8 : 0.14 + 0.32 * (1 - Math.abs(o) * 2)) * fade})`;
          g.beginPath();
          edge(o).forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
          g.stroke();
        }
      }
      // a few points of light on the ice, slow
      for (let i = 0; i < 7; i++) {
        const r = ribbons[i % ribbons.length];
        const a = 0.5 + 0.5 * Math.sin(T * 0.8 + i * 2.1);
        g.fillStyle = `rgba(255,255,255,${a * 0.8 * fade * clamp((T - r.delay) / 4)})`;
        ellipse(g, r.x + r.side * (6 + i * 2.5) * S, r.y - (2 + i * 0.8) * S, 0.8 * S, 0.8 * S);
      }
    },
  };
};

// 118 Hail, to scale — stones bouncing on wet dark slate, most of them pea-sized, now and then a marble
V.hail = (w, h, k) => {
  const S = w / 240;
  const R = prng(118);
  const hy = h * 0.2;
  const vx0 = w * 0.5;
  const F = w * 0.95;
  const Z0 = 1;
  const gy = (z) => hy + ((h - hy) * Z0) / z;
  const sx = (X, z) => vx0 + (X * F) / z;
  const bg = layer(w, h, k, (g) => {
    // beyond the slab: a garden out of focus, under a white sky
    const gr = g.createLinearGradient(0, 0, 0, hy);
    gr.addColorStop(0, "#8d9593");
    gr.addColorStop(0.45, "#3d4740");
    gr.addColorStop(1, "#1b221d");
    g.fillStyle = gr;
    g.fillRect(0, 0, w, hy + 1);
    for (let i = 0; i < 26; i++) {
      const x = R() * w;
      const y = hy * (0.35 + R() * 0.7);
      const r = (8 + R() * 18) * S;
      const bgr = g.createRadialGradient(x, y, 0, x, y, r);
      bgr.addColorStop(0, `rgba(${R() < 0.5 ? "24,32,26" : "70,82,74"},0.55)`);
      bgr.addColorStop(1, "rgba(24,32,26,0)");
      g.fillStyle = bgr;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // the slate: dark, wet, the white sky lying in it toward the far edge
    const sg = g.createLinearGradient(0, hy, 0, h);
    sg.addColorStop(0, "#69767a");
    sg.addColorStop(0.12, "#3a4447");
    sg.addColorStop(0.4, "#263033");
    sg.addColorStop(1, "#161b1d");
    g.fillStyle = sg;
    g.fillRect(0, hy, w, h - hy);
    g.fillStyle = "rgba(225,232,232,0.5)";
    g.fillRect(0, hy, w, 0.8 * S);
    // the cleavage of the stone: fine lines running across it
    for (let i = 0; i < 90; i++) {
      const z = 1 + R() * 9;
      const y = gy(z);
      g.strokeStyle = `rgba(${R() < 0.5 ? "150,165,170" : "8,10,12"},${0.05 + R() * 0.08})`;
      g.lineWidth = (0.4 + R() * 0.7) * S;
      g.beginPath();
      const x = R() * w;
      g.moveTo(x, y);
      g.lineTo(x + ((20 + R() * 70) * S) / Math.sqrt(z), y + (R() - 0.5) * 1.5);
      g.stroke();
    }
    // one joint between two slabs, running away from you
    g.strokeStyle = "rgba(6,8,9,0.6)";
    g.lineWidth = 1 * S;
    g.beginPath();
    g.moveTo(sx(0.42, 0.9), gy(0.9));
    g.lineTo(sx(0.42, 40), gy(40));
    g.stroke();
    g.strokeStyle = "rgba(170,186,190,0.12)";
    g.beginPath();
    g.moveTo(sx(0.42, 0.9) + 1.2 * S, gy(0.9));
    g.lineTo(sx(0.42, 40) + 0.3 * S, gy(40));
    g.stroke();
  });
  const sizes = [0.011, 0.011, 0.011, 0.011, 0.014, 0.014, 0.019, 0.019, 0.026, 0.036];
  const stones = [];
  let T = 0;
  let acc = 0;
  const spawn = () => {
    const z = 1.05 + Math.pow(R(), 0.8) * 7;
    stones.push({ X: (R() * 2 - 1) * 0.6 * z, z, y: 1.6 + R() * 0.6, vy: -7 - R() * 2, vX: 0, vz: 0, rr: sizes[(R() * sizes.length) | 0] * (0.85 + R() * 0.3), rest: 0 });
  };
  return {
    step(dt) {
      T += dt;
      const rate = 16 + 10 * Math.sin(T * 0.5);
      acc += rate * dt;
      while (acc > 1) (acc -= 1), spawn();
      for (const s of stones) {
        if (s.rest) {
          s.rest += dt;
          if (s.rest > 3) s.rr *= 1 - dt * 0.07;
          continue;
        }
        s.vy -= 9.8 * dt;
        s.y += s.vy * dt;
        s.X += s.vX * dt;
        s.z += s.vz * dt;
        if (s.y <= s.rr) {
          s.y = s.rr;
          if (Math.abs(s.vy) > 0.9) {
            s.vy = -s.vy * (0.32 + R() * 0.15);
            s.vX = (R() - 0.5) * 0.5 + WIND.x * 0.08;
            s.vz = (R() - 0.5) * 0.4;
          } else {
            s.rest = 0.0001;
            s.vy = 0;
          }
        }
      }
      for (let i = stones.length - 1; i >= 0; i--) if (stones[i].rr < 0.004 || stones.length > 420) stones.splice(i, 1);
    },
    draw(g) {
      g.drawImage(bg, 0, 0, w, h);
      stones.sort((a, b) => b.z - a.z);
      for (const s of stones) {
        const x = sx(s.X, s.z);
        const yg = gy(s.z);
        const r = Math.max(0.45, (s.rr * F) / s.z);
        const y = yg - ((s.y - s.rr) * F) / s.z - r;
        if (y < -10 || x < -10 || x > w + 10) continue;
        // its shadow on the slate (the light is from the left)
        g.fillStyle = `rgba(0,0,0,${0.35 * clamp(1 - s.y * 2)})`;
        ellipse(g, x + r * 0.35, yg - r * 0.15, r * 1.1, r * 0.4);
        if (!s.rest && s.vy < -3) {
          g.strokeStyle = "rgba(220,228,232,0.35)";
          g.lineWidth = r * 1.4;
          g.beginPath();
          g.moveTo(x, y - (-s.vy * 0.03 * F) / s.z);
          g.lineTo(x, y);
          g.stroke();
        }
        const gr = g.createRadialGradient(x - r * 0.35, y - r * 0.4, 0, x, y, r);
        gr.addColorStop(0, "#ffffff");
        gr.addColorStop(0.45, "#dde3e6");
        gr.addColorStop(1, "#8b989f");
        g.fillStyle = gr;
        g.beginPath();
        g.arc(x, y, r, 0, TAU);
        g.fill();
      }
    },
  };
};

// 132 Words for weather — haar: a cold sea fog rolling in across the water, past the light on the headland
V.haar = (w, h, k) => {
  const S = w / 240;
  const R = prng(132);
  const hy = h * 0.5;
  const sea = layer(w, h, k, (g) => {
    let gr = g.createLinearGradient(0, 0, 0, hy);
    gr.addColorStop(0, "#8f989b");
    gr.addColorStop(1, "#bcc0bd");
    g.fillStyle = gr;
    g.fillRect(0, 0, w, hy + 1);
    gr = g.createLinearGradient(0, hy, 0, h);
    gr.addColorStop(0, "#7d888a");
    gr.addColorStop(0.3, "#56646a");
    gr.addColorStop(1, "#2f3b41");
    g.fillStyle = gr;
    g.fillRect(0, hy, w, h - hy);
    // the headland, the light and the keeper's house
    g.fillStyle = "#2a3331";
    g.beginPath();
    g.moveTo(w * 0.5, hy + 1);
    g.bezierCurveTo(w * 0.62, hy - 4 * S, w * 0.66, hy - 22 * S, w * 0.74, hy - 26 * S);
    g.lineTo(w + 2, hy - 30 * S);
    g.lineTo(w + 2, hy + 1);
    g.fill();
    const lx = w * 0.82;
    const ly = hy - 28 * S;
    g.fillStyle = "#e9e5dc";
    g.beginPath();
    g.moveTo(lx - 3.4 * S, ly);
    g.lineTo(lx - 2.3 * S, ly - 24 * S);
    g.lineTo(lx + 2.3 * S, ly - 24 * S);
    g.lineTo(lx + 3.4 * S, ly);
    g.fill();
    g.fillStyle = "#1d2322";
    g.fillRect(lx - 3.2 * S, ly - 25.5 * S, 6.4 * S, 1.4 * S);
    g.fillRect(lx - 2 * S, ly - 30 * S, 4 * S, 4.6 * S);
    g.beginPath();
    g.moveTo(lx - 2.6 * S, ly - 30 * S);
    g.lineTo(lx, ly - 33 * S);
    g.lineTo(lx + 2.6 * S, ly - 30 * S);
    g.fill();
    g.fillStyle = "#d9d4c8";
    g.fillRect(lx + 5 * S, ly - 5 * S, 9 * S, 5 * S);
    g.fillStyle = "#1d2322";
    g.beginPath();
    g.moveTo(lx + 4.4 * S, ly - 5 * S);
    g.lineTo(lx + 9.5 * S, ly - 8.5 * S);
    g.lineTo(lx + 14.6 * S, ly - 5 * S);
    g.fill();
  });
  const lamp = [w * 0.82, hy - 28 * S - 27.8 * S];
  // the fog: a strip of soft noise that wraps, drawn three times at three speeds
  const fog = field(128, 48, [222, 225, 222], (x, y) => {
    const n = fbm2(x * 6, y * 3, 9, 6);
    const band = Math.sin(Math.PI * y);
    return smooth(clamp((n - 0.28) * 2.1)) * band * band;
  });
  const waves = Array.from({ length: 50 }, () => ({ x: R() * w, y: hy + Math.pow(R(), 1.6) * (h - hy), l: 3 + R() * 10, p: R() * TAU }));
  const banks = [
    { y: hy - 52 * S, hgt: 90 * S, sp: 5, a: 0.75, off: 0 },
    { y: hy - 26 * S, hgt: 70 * S, sp: 9, a: 0.85, off: 0.4 },
    { y: hy + 4 * S, hgt: 110 * S, sp: 15, a: 0.7, off: 0.75 },
  ];
  let T = 0;
  return {
    step(dt) {
      T += dt;
    },
    draw(g) {
      g.drawImage(sea, 0, 0, w, h);
      for (const wv of waves) {
        const s = (wv.y - hy) / (h - hy);
        g.strokeStyle = `rgba(220,226,226,${(0.08 + 0.18 * s) * (0.5 + 0.5 * Math.sin(T * 1.2 + wv.p))})`;
        g.lineWidth = (0.5 + s) * S;
        g.beginPath();
        const x = (wv.x + T * 3 * S) % (w + 20) - 10;
        g.moveTo(x, wv.y);
        g.lineTo(x + wv.l * S * (0.4 + s), wv.y);
        g.stroke();
      }
      // the light: one flash every six seconds, its beam showing in the fog
      const ph = (T % 6) / 6;
      const fl = Math.exp(-((ph - 0.1) ** 2) / 0.0025);
      const thick = 0.55 + 0.45 * vn(T * 0.08, 4);
      if (fl > 0.02) {
        const bg = g.createRadialGradient(lamp[0], lamp[1], 0, lamp[0], lamp[1], w * 0.9);
        bg.addColorStop(0, `rgba(255,226,170,${0.5 * fl})`);
        bg.addColorStop(1, "rgba(255,226,170,0)");
        g.fillStyle = bg;
        g.beginPath();
        g.moveTo(lamp[0], lamp[1]);
        g.lineTo(-10, lamp[1] - 40 * S);
        g.lineTo(-10, lamp[1] + 30 * S);
        g.closePath();
        g.fill();
      }
      g.fillStyle = `rgba(255,222,160,${0.25 + 0.75 * fl})`;
      ellipse(g, lamp[0], lamp[1], 1.6 * S, 1.6 * S);
      const fw = w * 1.6;
      for (const b of banks) {
        const x = (((T * b.sp * S + b.off * fw) % fw) + fw) % fw;
        g.globalAlpha = b.a * thick;
        g.drawImage(fog, x - fw, b.y, fw, b.hgt);
        g.drawImage(fog, x, b.y, fw, b.hgt);
      }
      g.globalAlpha = 1;
      // the whole air is white with it
      g.fillStyle = `rgba(214,218,216,${0.12 + 0.22 * thick})`;
      g.fillRect(0, 0, w, h);
    },
  };
};

// 146 Making the cover — sparks off a grinder on the edge of the steel
V.sparks = (w, h, k) => {
  const S = w / 240;
  const R = prng(146);
  const C = [w * 0.42, h * 0.58];
  const floor = h * 0.9;
  const bg = layer(w, h, k, (g) => {
    g.fillStyle = "#0a0b09";
    g.fillRect(0, 0, w, h);
    const lg = g.createRadialGradient(C[0], C[1], 0, C[0], C[1], w * 0.9);
    lg.addColorStop(0, "rgba(120,62,24,0.55)");
    lg.addColorStop(0.4, "rgba(60,32,14,0.25)");
    lg.addColorStop(1, "rgba(20,12,6,0)");
    g.fillStyle = lg;
    g.fillRect(0, 0, w, h);
    // the workshop floor
    const fg = g.createLinearGradient(0, floor, 0, h);
    fg.addColorStop(0, "#2a1d12");
    fg.addColorStop(1, "#0d0a07");
    g.fillStyle = fg;
    g.fillRect(0, floor, w, h - floor);
    // the steel: six millimetres of it, edge on, rusting, ground bright where the disc has been
    g.save();
    g.beginPath();
    g.moveTo(-4, C[1] + 6 * S);
    g.lineTo(C[0] + 44 * S, C[1] - 6 * S);
    g.lineTo(C[0] + 48 * S, C[1] + 1 * S);
    g.lineTo(C[0] + 30 * S, floor + 2);
    g.lineTo(-4, floor + 2);
    g.closePath();
    const sg = g.createLinearGradient(0, C[1], 0, floor);
    sg.addColorStop(0, "#9c5230");
    sg.addColorStop(0.3, "#6e3219");
    sg.addColorStop(1, "#2a140a");
    g.fillStyle = sg;
    g.fill();
    g.clip();
    for (let i = 0; i < 500; i++) {
      g.fillStyle = R() < 0.5 ? `rgba(40,16,6,${R() * 0.4})` : `rgba(201,106,59,${R() * 0.35})`;
      ellipse(g, R() * w, C[1] + R() * (floor - C[1]), (0.5 + R() * 2) * S, (0.4 + R()) * S);
    }
    g.restore();
    g.strokeStyle = "rgba(220,214,200,0.75)";
    g.lineWidth = 1.4 * S;
    g.beginPath();
    g.moveTo(C[0] - 30 * S, C[1] + 3.6 * S);
    g.lineTo(C[0] + 4 * S, C[1] - 0.2 * S);
    g.stroke();
  });
  const N = 900;
  const px = new Float32Array(N);
  const py = new Float32Array(N);
  const vx = new Float32Array(N);
  const vy = new Float32Array(N);
  const life = new Float32Array(N);
  const age = new Float32Array(N);
  let head = 0;
  let T = 0;
  let acc = 0;
  let press = 1;
  return {
    step(dt) {
      T += dt;
      press = 0.55 + 0.45 * vn(T * 1.4, 8);
      acc += (180 + 320 * press) * dt;
      while (acc > 1) {
        acc -= 1;
        const i = head;
        head = (head + 1) % N;
        const a = -0.12 + gauss(R) * 0.42;
        const sp = (240 + R() * 420) * S;
        px[i] = C[0] + (R() - 0.5) * 2 * S;
        py[i] = C[1] + (R() - 0.5) * 2 * S;
        vx[i] = Math.cos(a) * sp;
        vy[i] = Math.sin(a) * sp - 40 * S;
        life[i] = 0.3 + R() * 0.9;
        age[i] = 0;
      }
      const drag = Math.exp(-1.1 * dt);
      for (let i = 0; i < N; i++) {
        if (age[i] >= life[i]) continue;
        age[i] += dt;
        vx[i] *= drag;
        vy[i] = vy[i] * drag + 480 * S * dt;
        px[i] += vx[i] * dt;
        py[i] += vy[i] * dt;
        if (py[i] > floor && vy[i] > 0) {
          py[i] = floor;
          vy[i] *= -0.32;
          vx[i] *= 0.6;
          life[i] = Math.min(life[i], age[i] + 0.25);
        }
      }
    },
    draw(g) {
      g.drawImage(bg, 0, 0, w, h);
      g.globalCompositeOperation = "lighter";
      const gl = g.createRadialGradient(C[0], C[1], 0, C[0], C[1], 34 * S);
      gl.addColorStop(0, `rgba(255,200,120,${0.65 * press})`);
      gl.addColorStop(1, "rgba(255,120,40,0)");
      g.fillStyle = gl;
      g.fillRect(C[0] - 34 * S, C[1] - 34 * S, 68 * S, 68 * S);
      g.lineCap = "round";
      g.lineWidth = 1.05 * S;
      for (let i = 0; i < N; i++) {
        if (age[i] >= life[i]) continue;
        const heat = 1 - age[i] / life[i];
        const c = heat > 0.6 ? [255, 236, 196] : heat > 0.3 ? [255, 176, 84] : [214, 92, 34];
        g.strokeStyle = `rgba(${c[0]},${c[1]},${c[2]},${0.35 + heat * 0.65})`;
        g.beginPath();
        g.moveTo(px[i], py[i]);
        g.lineTo(px[i] - vx[i] * 0.018, py[i] - vy[i] * 0.018);
        g.stroke();
      }
      g.globalCompositeOperation = "source-over";
      // the grinder, dark against its own sparks: the disc's lowest point on the steel, the guard over the back of
      // the disc, the gear head, the side handle, the motor running off the frame to the left
      const tilt = -0.16;
      const rx = 23 * S;
      const ry = 8.5 * S;
      g.save();
      g.translate(C[0] + Math.sin(tilt) * ry, C[1] - Math.cos(tilt) * ry);
      g.rotate(tilt);
      const rim = `rgba(255,168,88,${0.3 + 0.45 * press})`;
      g.fillStyle = "#141517";
      g.beginPath();
      g.moveTo(-8 * S, -20 * S);
      g.lineTo(-150 * S, -26 * S);
      g.lineTo(-150 * S, -2 * S);
      g.lineTo(-10 * S, -6 * S);
      g.fill();
      g.fillStyle = "#1a1b1d";
      g.fillRect(-12 * S, -27 * S, 24 * S, 22 * S);
      g.fillStyle = "#121314";
      g.save();
      g.translate(4 * S, -24 * S);
      g.rotate(0.5);
      g.fillRect(-3 * S, -36 * S, 7 * S, 36 * S);
      g.restore();
      g.fillStyle = "#26272a";
      ellipse(g, 0, 0, rx, ry);
      g.fillStyle = "#0f1011";
      ellipse(g, 0, 0, 5 * S, 2 * S);
      g.fillStyle = "#1c1d20";
      g.beginPath();
      g.ellipse(0, -1.2 * S, rx + 3 * S, ry + 3 * S, 0, Math.PI * 1.02, Math.PI * 1.98);
      g.lineTo(rx * 0.7, -2 * S);
      g.lineTo(-rx * 0.7, -2 * S);
      g.closePath();
      g.fill();
      g.strokeStyle = rim;
      g.lineWidth = 1 * S;
      g.beginPath();
      g.ellipse(0, 0, rx, ry, 0, -0.35, 1.6);
      g.stroke();
      g.beginPath();
      g.ellipse(0, -1.2 * S, rx + 3 * S, ry + 3 * S, 0, -0.55, -0.08);
      g.stroke();
      g.restore();
    },
  };
};

// 160 Field notes — a postcard being written in pencil
V.card = (w, h, k) => {
  const S = w / 240;
  const cw = w * 0.9;
  const ch = cw / 1.42;
  const cx = w * 0.5;
  const cyc = h * 0.5;
  const rot = -0.06;
  const desk = layer(w, h, k, (g) => {
    const gr = g.createLinearGradient(0, 0, w, h);
    gr.addColorStop(0, "#3a3226");
    gr.addColorStop(1, "#16130e");
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
    const r = prng(9);
    for (let i = 0; i < 90; i++) {
      g.strokeStyle = `rgba(${r() < 0.5 ? "0,0,0" : "120,98,70"},${0.06 + r() * 0.08})`;
      g.lineWidth = (0.5 + r() * 1.5) * S;
      const y = r() * h * 1.4 - h * 0.2;
      g.beginPath();
      g.moveTo(-5, y);
      g.bezierCurveTo(w * 0.3, y + (r() - 0.5) * 8 * S, w * 0.7, y + (r() - 0.5) * 8 * S, w + 5, y + 6 * S);
      g.stroke();
    }
    const lg = g.createRadialGradient(0, 0, 0, 0, 0, w * 1.2);
    lg.addColorStop(0, "rgba(255,214,150,0.22)");
    lg.addColorStop(1, "rgba(255,214,150,0)");
    g.fillStyle = lg;
    g.fillRect(0, 0, w, h);
  });
  const card = layer(cw + 2, ch + 2, k, (g) => {
    g.fillStyle = "#efe7d5";
    g.fillRect(1, 1, cw, ch);
    const r = prng(4);
    for (let i = 0; i < 300; i++) {
      g.fillStyle = `rgba(120,100,70,${r() * 0.06})`;
      g.fillRect(1 + r() * cw, 1 + r() * ch, 1, 1);
    }
    // the divide, the address lines, the stamp and its postmark
    g.strokeStyle = "rgba(90,80,64,0.5)";
    g.lineWidth = 0.6 * S;
    g.beginPath();
    g.moveTo(1 + cw * 0.56, 1 + ch * 0.12);
    g.lineTo(1 + cw * 0.56, 1 + ch * 0.9);
    for (let i = 0; i < 4; i++) {
      const y = 1 + ch * (0.5 + i * 0.12);
      g.moveTo(1 + cw * 0.61, y);
      g.lineTo(1 + cw * 0.94, y);
    }
    g.stroke();
    const sx = 1 + cw * 0.78;
    const sy = 1 + ch * 0.08;
    const sw = cw * 0.15;
    const sh = sw * 1.2;
    g.fillStyle = "#faf6ec";
    g.fillRect(sx, sy, sw, sh);
    g.fillStyle = "#a2532e";
    g.fillRect(sx + sw * 0.12, sy + sw * 0.12, sw * 0.76, sh - sw * 0.24);
    g.fillStyle = "#f0b56a";
    ellipse(g, sx + sw * 0.5, sy + sh * 0.45, sw * 0.16, sw * 0.16);
    g.fillStyle = "#2b3317";
    g.fillRect(sx + sw * 0.12, sy + sh * 0.58, sw * 0.76, sh * 0.3);
    g.strokeStyle = "rgba(40,40,44,0.45)";
    g.lineWidth = 0.7 * S;
    g.beginPath();
    g.arc(sx - sw * 0.2, sy + sh * 0.55, sw * 0.42, 0, TAU);
    g.stroke();
    for (let i = 0; i < 4; i++) {
      g.beginPath();
      for (let x = 0; x <= sw * 1.3; x += 2) g.lineTo(sx + sw * 0.15 + x, sy + sh * (0.3 + i * 0.16) + Math.sin(x * 0.5 / S) * 1.2 * S);
      g.stroke();
    }
  });
  // pencil writing: loops of a cursive hand, word after word, line after line (then the address)
  let R;
  let strokes;
  let total;
  const write = () => {
    R = prng(((Math.random() * 1e6) | 0) + 1);
    strokes = [];
    const xh = ch * 0.045;
    const line = (x0, y0, x1, words = 99) => {
      let x = x0 + R() * 4 * S;
      for (let wn = 0; wn < words; wn++) {
        const n = 2 + ((R() * 6) | 0);
        const ww = n * xh * 1.15;
        if (x + ww > x1) break;
        const pts = [];
        for (let l = 0; l < n; l++) {
          const tall = R() < 0.22 ? 2.2 : R() < 0.1 ? -1.6 : 1;
          const lw = xh * (1 + R() * 0.3);
          for (let u = 0; u <= TAU; u += 0.35) {
            const hgt = tall > 0 ? (xh * tall * (1 - Math.cos(u))) / 2 : (xh * (1 - Math.cos(u))) / 2 - (u > Math.PI ? xh * 1.4 * Math.sin(u - Math.PI) : 0);
            const px = x + (lw * u) / TAU + Math.sin(u) * xh * 0.42 + hgt * 0.22;
            pts.push([px, y0 - hgt + Math.sin(x * 0.05) * 0.4 * S]);
          }
          x += lw;
        }
        strokes.push(pts);
        x += xh * (0.9 + R() * 0.8);
      }
    };
    for (let i = 0; i < 6; i++) line(cw * 0.06, ch * (0.22 + i * 0.12), cw * (i === 5 ? 0.3 : 0.52));
    for (let i = 0; i < 3; i++) line(cw * 0.62, ch * (0.49 + i * 0.12), cw * (0.84 - i * 0.08), 3);
    total = strokes.reduce((n, s) => n + s.length, 0);
  };
  write();
  let T = 0;
  const speed = 64; // points a second
  return {
    step(dt) {
      T += dt;
      if (T > total / speed + 3.5) {
        T = 0;
        write();
      }
    },
    draw(g) {
      g.drawImage(desk, 0, 0, w, h);
      const fade = clamp(1 - (T - total / speed - 2.5) / 1);
      g.save();
      g.translate(cx, cyc);
      g.rotate(rot);
      g.translate(-cw / 2, -ch / 2);
      g.fillStyle = "rgba(0,0,0,0.35)";
      g.fillRect(4 * S, 6 * S, cw, ch);
      g.drawImage(card, -1, -1, cw + 2, ch + 2);
      let left = Math.min(total, T * speed);
      g.strokeStyle = `rgba(62,60,58,${0.82 * fade})`;
      g.lineWidth = 0.75 * S;
      g.lineJoin = "round";
      g.lineCap = "round";
      let tip = null;
      for (const s of strokes) {
        if (left <= 0) break;
        const n = Math.min(s.length, Math.floor(left));
        g.beginPath();
        for (let i = 0; i < n; i++) (i ? g.lineTo : g.moveTo).call(g, s[i][0], s[i][1]);
        g.stroke();
        if (n > 0) tip = s[n - 1];
        left -= s.length;
      }
      // the pencil, held from the lower right
      if (tip && T * speed < total) {
        g.save();
        g.translate(tip[0], tip[1]);
        g.rotate(0.62);
        g.fillStyle = "rgba(0,0,0,0.22)";
        g.fillRect(8 * S, 4 * S, 120 * S, 5 * S);
        g.fillStyle = "#3a3936";
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(5 * S, -1.2 * S);
        g.lineTo(5 * S, 1.2 * S);
        g.fill();
        g.fillStyle = "#d6b285";
        g.beginPath();
        g.moveTo(4.6 * S, -1.3 * S);
        g.lineTo(13 * S, -2.7 * S);
        g.lineTo(13 * S, 2.7 * S);
        g.lineTo(4.6 * S, 1.3 * S);
        g.fill();
        g.fillStyle = "#2b3317";
        g.fillRect(13 * S, -2.7 * S, 120 * S, 5.4 * S);
        g.fillStyle = "rgba(255,255,255,0.14)";
        g.fillRect(13 * S, -2.7 * S, 120 * S, 1.5 * S);
        g.fillStyle = "rgba(0,0,0,0.25)";
        g.fillRect(13 * S, 1.4 * S, 120 * S, 1.3 * S);
        g.restore();
      }
      g.restore();
    },
  };
};

// 170 The almanac — the stars wheeling round the pole over the Old Station (its mast, its one lit window)
V.pole = (w, h, k) => {
  const S = w / 240;
  const R = prng(170);
  const P = [w * 0.56, h * 0.3];
  const hz = h * 0.8;
  const sky = layer(w, h, k, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, hz);
    gr.addColorStop(0, "#03060b");
    gr.addColorStop(0.7, "#0b121b");
    gr.addColorStop(1, "#1c2027");
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
  });
  const land = layer(w, h, k, (g) => {
    g.fillStyle = "#020302";
    g.beginPath();
    g.moveTo(-2, h + 2);
    for (let x = -2; x <= w + 3; x += 3) g.lineTo(x, hz - fbm(x / (60 * S), 12) * 12 * S + (x / w) * 4 * S);
    g.lineTo(w + 3, h + 2);
    g.fill();
    // the Old Station: a stone house, its chimney, and the weather mast with its cups and vane
    const bx = w * 0.2;
    const by = hz - 6 * S;
    g.fillRect(bx, by - 12 * S, 26 * S, 14 * S);
    g.beginPath();
    g.moveTo(bx - 2 * S, by - 12 * S);
    g.lineTo(bx + 13 * S, by - 21 * S);
    g.lineTo(bx + 28 * S, by - 12 * S);
    g.fill();
    g.fillRect(bx + 19 * S, by - 21 * S, 3 * S, 6 * S);
    const mx = bx + 38 * S;
    g.fillRect(mx, by - 46 * S, 1.2 * S, 48 * S);
    g.fillRect(mx - 6 * S, by - 46 * S, 13 * S, 0.9 * S);
    for (const d of [-6, 6]) {
      g.beginPath();
      g.arc(mx + d * S, by - 46.5 * S, 1.6 * S, 0, TAU);
      g.fill();
    }
    g.fillRect(mx - 4 * S, by - 51 * S, 9 * S, 0.9 * S);
  });
  const window_ = [w * 0.2 + 6 * S, hz - 6 * S - 8 * S];
  const stars = Array.from({ length: 300 }, () => {
    const b = Math.pow(R(), 3.2);
    const t = R();
    return {
      r: Math.sqrt(R()) * Math.hypot(w, h) * 0.95 + 3 * S,
      a: R() * TAU,
      b,
      c: t < 0.3 ? [210, 224, 255] : t < 0.75 ? [255, 246, 232] : [255, 220, 180],
    };
  });
  let E = 7;
  const om = 0.075;
  return {
    step(dt) {
      E += dt;
      if (E > 26) E = 0;
    },
    draw(g) {
      g.drawImage(sky, 0, 0, w, h);
      const fade = E > 24.5 ? 1 - (E - 24.5) / 1.5 : clamp(E / 0.8);
      const span = E * om;
      g.lineCap = "round";
      for (const s of stars) {
        const a1 = s.a - span;
        g.strokeStyle = rgba(s.c, (0.18 + s.b * 0.75) * fade);
        g.lineWidth = (0.45 + s.b * 1.3) * S;
        g.beginPath();
        g.arc(P[0], P[1], s.r, a1, s.a);
        g.stroke();
      }
      g.fillStyle = `rgba(255,250,240,${0.95 * fade})`;
      ellipse(g, P[0] + 1.4 * S, P[1] - 0.8 * S, 1.3 * S, 1.3 * S);
      g.drawImage(land, 0, 0, w, h);
      const gl = g.createRadialGradient(window_[0], window_[1], 0, window_[0], window_[1], 10 * S);
      gl.addColorStop(0, "rgba(240,181,106,0.4)");
      gl.addColorStop(1, "rgba(240,181,106,0)");
      g.fillStyle = gl;
      g.fillRect(window_[0] - 10 * S, window_[1] - 10 * S, 20 * S, 20 * S);
      g.fillStyle = "#f0b56a";
      g.fillRect(window_[0] - 1.6 * S, window_[1] - 1.8 * S, 3.2 * S, 3.6 * S);
    },
  };
};

// 176 Last light — the last band of sunset sinking under the cloud, and the steel word in the meadow against it
V.dusk = (w, h, k) => {
  const S = w / 240;
  const hz = h * 0.7;
  // the cloud deck: lumpy, with a ragged base; and the same base lit from below by the sun under it
  const edge = (x) => 0.84 + (fbm(x * 7, 5) - 0.5) * 0.22;
  const deck = field(120, 60, [28, 35, 44], (x, y) => smooth(clamp((edge(x) - y) * 9)) * (0.82 + fbm2(x * 6, y * 5, 6) * 0.35));
  const rim = field(120, 60, [226, 128, 66], (x, y) => {
    const d = edge(x) - y;
    return smooth(clamp(d * 9)) * Math.exp(-d * 9) * (0.5 + fbm2(x * 9, y * 7, 4) * 0.9);
  });
  const land = layer(w, h, k, (g) => {
    g.fillStyle = "#070806";
    g.beginPath();
    g.moveTo(-2, h + 2);
    for (let x = -2; x <= w + 3; x += 2) g.lineTo(x, hz - fbm(x / (55 * S), 14) * 5 * S);
    g.lineTo(w + 3, h + 2);
    g.fill();
    // the meadow's seed heads against the last of the light
    const r = prng(176);
    g.strokeStyle = "#070806";
    for (let i = 0; i < 220; i++) {
      const x = r() * w;
      const y = hz + (1 + r() * 9) * S;
      const l = (3 + Math.pow(r(), 2) * 16) * S;
      g.lineWidth = (0.4 + r() * 0.5) * S;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + l * 0.1, y - l * 0.6, x + l * 0.28, y - l);
      g.stroke();
      if (r() < 0.25) ellipse(g, x + l * 0.28, y - l, 0.8 * S, 2 * S, 0.3);
    }
    // the word, standing in it
    g.font = `600 ${30 * S}px "Bodoni Moda", "Bodoni Moda Variable", serif`;
    g.textBaseline = "alphabetic";
    g.textAlign = "center";
    g.fillText("Weather", w * 0.6, hz + 3.5 * S);
  });
  let T = 0;
  return {
    step(dt) {
      T += dt;
    },
    draw(g) {
      const c = (T % 18) / 18;
      const p = smooth(clamp(c / 0.85));
      const fade = c > 0.9 ? (c - 0.9) / 0.1 : 0;
      // the deck lowers over the band of clear sky; the sun goes under the moor
      const base = lerp(h * 0.47, h * 0.58, p);
      const sun = [w * 0.24, hz + lerp(-5, 8, p) * S];
      const gr = g.createLinearGradient(0, base - h * 0.1, 0, hz);
      gr.addColorStop(0, rgb(mix([150, 124, 120], [58, 62, 78], p)));
      gr.addColorStop(0.45, rgb(mix([226, 170, 108], [104, 82, 84], p)));
      gr.addColorStop(0.85, rgb(mix([246, 190, 114], [150, 96, 72], p)));
      gr.addColorStop(1, rgb(mix([255, 222, 164], [176, 108, 70], p)));
      g.fillStyle = gr;
      g.fillRect(0, 0, w, hz + 1);
      const sg = g.createRadialGradient(sun[0], sun[1], 0, sun[0], sun[1], w * 0.55);
      sg.addColorStop(0, `rgba(255,230,170,${0.95 * (1 - p * 0.75)})`);
      sg.addColorStop(0.1, `rgba(248,176,100,${0.5 * (1 - p * 0.7)})`);
      sg.addColorStop(1, "rgba(220,120,60,0)");
      g.fillStyle = sg;
      g.fillRect(0, 0, w, hz + 1);
      g.fillStyle = `rgba(255,240,210,${1 - p * 0.25})`;
      g.beginPath();
      g.arc(sun[0], sun[1], 6.5 * S, 0, TAU);
      g.fill();
      const dh = base / 0.84;
      g.drawImage(deck, -w * 0.05, 0, w * 1.1, dh);
      g.globalAlpha = 1 - p * 0.9;
      g.globalCompositeOperation = "lighter";
      g.drawImage(rim, -w * 0.05, 0, w * 1.1, dh);
      g.globalCompositeOperation = "source-over";
      g.globalAlpha = 1;
      // the first star, once the light has gone low enough
      if (p > 0.55) {
        g.fillStyle = `rgba(255,250,236,${(p - 0.55) * 2})`;
        ellipse(g, w * 0.78, base + (hz - base) * 0.35, 0.9 * S, 0.9 * S);
      }
      g.drawImage(land, 0, 0, w, h);
      if (fade > 0) {
        g.fillStyle = `rgba(7,8,6,${Math.sin(fade * Math.PI)})`;
        g.fillRect(0, 0, w, h);
      }
    },
  };
};

// the moment each picture is shown at when it cannot move (calm), and how long to run it first
const STILL = { snow: 9.5, look: 3, grass: 4.6, cumulus: 17, baro: 4, stone: 9, storm: 1, frost: 11, hail: 7, haar: 5, sparks: 1.6, card: 8, pole: 14, dusk: 6 };

// ── the press: one renderer for all the pictures. It draws one (or, while one gives way to the next, two), then
//    finishes the print: a warm tone, the edges falling off, and a little grain ──
class Press {
  constructor() {
    this.cache = new Map();
    this.cur = null;
    this.prev = null;
    this.mix = 1;
    this.w = 0;
    this.h = 0;
    this.k = 1;
  }
  resize(w, h, k) {
    w = Math.round(w);
    h = Math.round(h);
    if (w < 8 || h < 8 || (w === this.w && h === this.h && k === this.k)) return false;
    Object.assign(this, { w, h, k });
    this.a = canvasOf(w, h, k).getContext("2d");
    this.b = canvasOf(w, h, k).getContext("2d");
    this.cache.clear();
    this.tone = layer(w, h, k, (g) => {
      const gr = g.createRadialGradient(w * 0.46, h * 0.42, Math.min(w, h) * 0.2, w * 0.5, h * 0.5, Math.hypot(w, h) * 0.62);
      gr.addColorStop(0, "rgb(255,249,238)");
      gr.addColorStop(1, "rgb(168,158,146)");
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
    });
    const n = canvasOf(128, 128, 1);
    const ng = n.getContext("2d");
    const img = ng.createImageData(128, 128);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = (Math.random() * 255) | 0;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    ng.putImageData(img, 0, 0);
    this.noise = n;
    this.pattern = new WeakMap();
    return true;
  }
  get(id) {
    let v = this.cache.get(id);
    if (!v && V[id]) {
      v = V[id](this.w, this.h, this.k);
      this.cache.set(id, v);
    }
    return v;
  }
  /** Show a picture: cut to it, or let the last one give way to it. */
  show(id, cut = false) {
    if (id === this.cur) return;
    this.warm(id, STILL[id] ?? 3);
    if (cut || !this.cur) {
      this.prev = null;
      this.mix = 1;
    } else {
      this.prev = this.cur;
      this.mix = 0;
    }
    this.cur = id;
  }
  paint(ctx, v) {
    ctx.setTransform(this.k, 0, 0, this.k, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    v.draw(ctx);
  }
  /** Run a picture on for a while (so a still has something in it). */
  warm(id, seconds) {
    const v = this.get(id);
    if (!v || v.warmed) return v;
    v.warmed = true;
    for (let t = 0; t < seconds; t += 1 / 30) v.step(1 / 30);
    return v;
  }
  frame(dt) {
    const v = this.get(this.cur);
    if (!v) return;
    v.step(dt);
    this.paint(this.a, v);
    if (this.prev && this.mix < 1) {
      this.mix = Math.min(1, this.mix + dt / 0.6);
      const p = this.get(this.prev);
      if (p) {
        p.step(dt);
        this.paint(this.b, p);
      }
    }
  }
  still(id) {
    const v = this.warm(id, STILL[id] ?? 3);
    if (!v) return;
    if (v.pose && !v.posed) {
      v.posed = true;
      v.pose();
    }
    this.paint(this.a, v);
  }
  /** Print what was drawn onto a visible canvas (device pixels, same size). */
  present(g, grain = true) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = "source-over";
    g.globalAlpha = 1;
    if (this.prev && this.mix < 1) {
      g.drawImage(this.b.canvas, 0, 0);
      g.globalAlpha = smooth(this.mix);
    }
    g.drawImage(this.a.canvas, 0, 0);
    g.globalAlpha = 1;
    g.globalCompositeOperation = "multiply";
    g.drawImage(this.tone, 0, 0);
    if (grain) {
      let pat = this.pattern.get(g);
      if (!pat) {
        pat = g.createPattern(this.noise, "repeat");
        this.pattern.set(g, pat);
      }
      g.globalCompositeOperation = "overlay";
      g.globalAlpha = 0.09;
      const ox = (Math.random() * 128) | 0;
      const oy = (Math.random() * 128) | 0;
      g.translate(-ox, -oy);
      g.fillStyle = pat;
      g.fillRect(ox, oy, g.canvas.width, g.canvas.height);
      g.setTransform(1, 0, 0, 1, 0, 0);
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";
  }
}

// for checking the pictures on their own (tools in a scratchpad); not used by the page
export const pictures = { V, Press, STILL };

export default function init(root) {
  if (!root) return;
  root.classList.add("contents--js");
  title(root);
  numbers(root);
  edge(root);
  turn(root);
  const rows = $$(".contents__row", root);
  if (!rows.length) return;
  if (fine) float(root, rows);
  else sheet(root, rows);
}

// the title rises out of its lines as it comes on
function title(root) {
  const el = $(".contents__title", root);
  if (!el) return;
  if (calm) el.classList.add("is-in");
  else once(el, () => el.classList.add("is-in"), "0px 0px -8% 0px");
}

// the issue's figures rise into place, digit by digit, as their fact comes on (with its reveal): the figure is the
// right one all the way up. The eye gets the moving digits; a screen reader gets the figure, whole. Under calm (and
// without scripts) they simply stand.
function numbers(root) {
  if (calm) return;
  for (const dd of $$(".contents__fact-v", root)) {
    const said = dd.textContent.replace(/[ \t\n\r]+/g, " ").trim(); // keeps the no-break space (21 December)
    const seen = document.createElement("span");
    seen.className = "contents__rise";
    seen.setAttribute("aria-hidden", "true");
    let k = 0;
    for (const node of [...dd.childNodes]) {
      if (node.nodeType === 3) {
        for (const ch of node.nodeValue) {
          if (!ch.trim()) {
            seen.append(ch);
            continue;
          }
          const d = document.createElement("span");
          d.className = "contents__digit";
          d.style.setProperty("--k", k++);
          d.textContent = ch;
          seen.append(d);
        }
      } else if (node.nodeType === 1) {
        // a word set beside the figure (the month) rises with it, as one piece
        node.classList.add("contents__digit");
        node.style.setProperty("--k", k++);
        seen.append(node);
      }
    }
    const heard = document.createElement("span");
    heard.className = "visually-hidden";
    heard.textContent = said;
    dd.replaceChildren(seen, heard);
  }
}

// "Last light" is the back page: its line goes down to the issue in Fig. 1 of p. 176 and turns it round to show it
function turn(root) {
  root.addEventListener("click", (e) => {
    const row = e.target.closest?.("a.contents__row[data-turn]");
    if (!row) return;
    const target = document.getElementById(row.getAttribute("href").slice(1));
    $(`[data-view="${row.dataset.turn}"]`, target || document)?.click();
  });
}

// the sheet's shadow on the cover: long and soft while it lifts over, tight as it lands
function edge(root) {
  const el = $(".contents__edge", root);
  if (!el || calm || !ScrollTrigger) return;
  const set = (p) => el.style.setProperty("--lift", (1 - p).toFixed(3));
  set(0);
  ScrollTrigger.create({
    trigger: root,
    start: "top bottom",
    end: "top top",
    onUpdate: (s) => set(s.progress),
    onRefresh: (s) => set(s.progress),
  });
}

const dprOf = () => Math.min(2, window.devicePixelRatio || 1);
const NB = "\u00a0"; // a "Fig." or a "p." is never left at the end of a line without its number
const captionOf = (row) => `Fig.${NB}${row.dataset.fig} — p.${NB}${row.dataset.p}, ${row.dataset.cap}`;
// printing: the page is laid out again at the paper's width, and counted before scripts can answer; nothing here
// measures or re-places itself for it (the prints are not printed)
const printing = matchMedia("print");

// a gust, as a print taped by its top edge feels it: its foot lifts and swings a degree or two downwind and drops
// back, all in under a second, easing out. lift(s) is 0 at the gust, 1 at its height (0.16 s), and 0 again by 0.95 s.
const LIFT = 0.95;
const lift = (s) => (s <= 0 || s >= LIFT ? 0 : (s / 0.16) * Math.exp(1 - s / 0.16) * (1 - smooth(clamp((s - 0.55) / (LIFT - 0.55)))));
/** degrees for a gust of this strength (0.4 to 1): foot downwind (the wind runs right, so a turn to the left) */
const liftDeg = (strength) => -(1 + clamp(strength)) * (Math.sign(WIND.x) || 1);

// ── a fine pointer: the print follows it over the lines ──
function float(root, rows) {
  const plate = $("[data-plate]", root);
  const canvas = $("[data-plate-canvas]", root);
  const cap = $("[data-plate-cap]", root);
  const g = canvas?.getContext("2d");
  if (!plate || !g) return;
  root.classList.add("contents--float");
  const hint = $("[data-hint]", root);
  if (hint) hint.hidden = false;
  const press = new Press();
  const ticks = $$(".contents__bar b", root);
  let pw = 0;
  let ph = 0;
  const measure = () => {
    if (printing.matches) return;
    pw = plate.offsetWidth;
    ph = plate.offsetHeight;
    const box = canvas.parentElement;
    const k = dprOf();
    if (press.resize(box.clientWidth, box.clientHeight, k)) {
      canvas.width = Math.round(press.w * k);
      canvas.height = Math.round(press.h * k);
      if (active) {
        press.show(active.dataset.plateId, true);
        if (calm) paintStill();
      }
    }
  };

  let active = null;
  let text = "";
  let typed = 0;
  let typeAt = 0;
  const paintStill = () => {
    press.still(press.cur);
    press.present(g, true);
  };
  const setActive = (row, now = performance.now() / 1000) => {
    if (row === active) return;
    const from = active;
    from?.classList.remove("is-active");
    active = row;
    root.classList.toggle("is-pointing", !!row);
    plate.classList.toggle("is-shown", !!row);
    const p = row?.dataset.p;
    for (const t of ticks) t.classList.toggle("is-on", !!p && t.dataset.p === p);
    if (!row) return;
    row.classList.add("is-active");
    press.show(row.dataset.plateId, !from || calm);
    text = captionOf(row);
    if (calm) {
      cap.textContent = text;
      paintStill();
      return;
    }
    typed = 0;
    typeAt = now;
    cap.textContent = "";
    plate.classList.add("is-typing");
  };

  // where the print wants to be. Never over the line it illustrates: you point at a line to read it.
  // · where the parts are set beside their headings (a wide page), in that margin, under the part's heading: level
  //   with the line you are on, kept inside the part (and clear of its heading) as far as the screen allows
  // · where there is no margin, above the line (or below it, if there is no room above), beside the pointer
  let hover = null;
  let focus = null;
  const want = (row) => {
    const rr = row.getBoundingClientRect();
    const group = row.closest(".contents__group") || root;
    const list = row.closest(".contents__list")?.getBoundingClientRect();
    const gh = $(".contents__gh", group)?.getBoundingClientRect();
    const top = 72 + 14;
    const bottom = innerHeight - ph - 14;
    let x;
    let y;
    if (list && gh && list.left - gh.left >= pw + 16) {
      x = gh.left;
      y = rr.top + rr.height / 2 - ph * 0.5;
      y = Math.min(y, group.getBoundingClientRect().bottom - ph);
      y = Math.max(y, gh.bottom + 28);
    } else {
      const byPointer = row === hover && pointer.active;
      x = byPointer ? pointer.x + 28 : rr.left + Math.min(rr.width * 0.42, 260);
      if (x + pw > innerWidth - 18) x = (byPointer ? pointer.x - 28 : rr.right) - pw;
      // above it if it fits there; otherwise whichever side, once kept on screen, comes least over the line
      const above = rr.top - ph - 14;
      const below = rr.bottom + 14;
      const overAbove = Math.max(0, clamp(above, top, Math.max(top, bottom)) + ph - rr.top);
      const overBelow = Math.max(0, rr.bottom - clamp(below, top, Math.max(top, bottom)));
      y = overAbove <= overBelow ? above : below;
    }
    const sec = root.getBoundingClientRect();
    y = Math.min(y, sec.bottom - ph - 12);
    y = clamp(y, top, Math.max(top, bottom));
    x = clamp(x, 14, Math.max(14, innerWidth - pw - 14));
    return [x, y];
  };
  const pick = () => {
    if (!pointer.active) return null;
    const el = document.elementFromPoint(pointer.x, pointer.y);
    const row = el?.closest?.(".contents__row");
    return row && root.contains(row) ? row : null;
  };

  root.addEventListener("focusin", (e) => {
    const row = e.target.closest?.(".contents__row");
    focus = row && e.target.matches(":focus-visible") ? row : null;
    if (calm) place(focus);
  });
  root.addEventListener("focusout", (e) => {
    if (!e.relatedTarget || !e.relatedTarget.closest?.(".contents__row")) focus = null;
    if (calm && !hover) place(null);
  });
  // a click on a line turns to its page: the print goes until the pointer moves again
  let hush = false;
  root.addEventListener("click", (e) => {
    if (e.target.closest?.("a.contents__row")) {
      hush = true;
      setActive(null);
    }
  });

  const P = { x: 0, y: 0, lx: 0, r: -1.2, vr: 0 };
  const put = (extra = 0) => {
    plate.style.translate = `${P.x.toFixed(1)}px ${P.y.toFixed(1)}px`;
    plate.style.rotate = `${(P.r + extra).toFixed(2)}deg`;
  };
  // calm: the print comes up where the pointer meets a line, still, and does not follow
  const place = (row) => {
    setActive(row);
    if (!row) return;
    [P.x, P.y] = want(row);
    P.r = -1.2;
    put();
  };

  new ResizeObserver(measure).observe(plate);
  measure();

  // run each picture on to a good moment before it is asked for, one at a time while the browser is idle
  let primed = false;
  const prime = () => {
    if (primed) return;
    primed = true;
    const ids = [...new Set(rows.map((r) => r.dataset.plateId))];
    const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 90));
    const next = () => {
      const id = ids.shift();
      if (!id) return;
      press.warm(id, STILL[id] ?? 3);
      idle(next, { timeout: 800 });
    };
    idle(next, { timeout: 800 });
  };
  onScreen(root, (vis) => (vis ? prime() : setActive(null)), "0px");

  if (calm) {
    root.addEventListener("pointermove", (e) => {
      if (hush) hush = false;
      const row = e.target.closest?.(".contents__row") || null;
      hover = row;
      if (row !== active) place(row || focus);
    });
    root.addEventListener("pointerleave", () => {
      hover = null;
      place(focus);
    });
    addEventListener("scroll", () => !focus && active && setActive(null), { passive: true });
    return;
  }

  let seenT = -1;
  let seenY = -1;
  let fade = 0;
  let fresh = true;
  let gust = 0; // 0..1: how hard the pointer is moving (a quick move is a gust, and the print leans with the wind)
  const WIND_LEAN = Math.sign(WIND.x) || 1;
  // a gust down the page reaches the print that is up (only that one: one thing a screen), and lifts its foot
  let blowAt = -1;
  let blowDeg = 0;
  let lifted = false;
  let onPage = false;
  onScreen(root, (vis) => (onPage = vis), "0px");
  on("wind:gust", ({ strength = 0.6 } = {}) => {
    if (!active || !onPage || document.hidden || printing.matches) return;
    blowAt = performance.now() / 1000;
    blowDeg = liftDeg(strength);
  });
  loopWhileVisible(root, (t, dt) => {
    const moving = performance.now() - pointer.t < 90;
    gust = damp(gust, moving ? clamp((Math.hypot(pointer.vx, pointer.vy) - 0.6) / 1.8) : 0, moving ? 10 : 3, dt);
    if (pointer.t !== seenT || scrollY !== seenY) {
      if (pointer.t !== seenT) hush = false;
      seenT = pointer.t;
      seenY = scrollY;
      hover = pick();
    }
    const row = hush ? null : hover || focus;
    if (row !== active) setActive(row, t);
    if (active) {
      const [tx, ty] = want(active);
      if (fresh) {
        // it comes up where it is wanted (rising a little into place), not flying in from where it last was
        P.x = P.lx = tx;
        P.y = ty + 16;
        P.vr = 0;
        fresh = false;
      }
      P.x = damp(P.x, tx, 9, dt);
      P.y = damp(P.y, ty, 9, dt);
    } else if (fade <= 0) fresh = true;
    // it hangs from its tape: a quick move swings its foot back, a gust leans it about a degree the way the wind
    // blows (its foot downwind), and it settles like paper does
    const vx = dt > 0 ? (P.x - P.lx) / dt : 0;
    P.lx = P.x;
    const lean = -1.2 + clamp(vx * 0.009, -7, 7) - gust * 1.1 * WIND_LEAN;
    P.vr += (lean - P.r) * 150 * dt;
    P.vr *= Math.exp(-12 * dt);
    P.r += P.vr * dt;
    // the gust: the foot swings downwind and, the paper being light, comes off the page a little (a turn in depth
    // about the tape, so the downwind corner rises toward you)
    const b = blowAt < 0 ? 0 : lift(t - blowAt);
    if (blowAt >= 0 && t - blowAt >= LIFT) blowAt = -1;
    if (b || lifted) plate.style.transform = b ? `perspective(900px) rotateY(${(b * blowDeg * 3.2).toFixed(2)}deg) rotateX(${(b * Math.abs(blowDeg) * 2.4).toFixed(2)}deg)` : "";
    lifted = b > 0;
    put(b * blowDeg);
    fade = active ? 1 : Math.max(0, fade - dt * 2.6);
    if (fade > 0 && press.cur) {
      press.frame(dt);
      press.present(g);
    }
    // the caption types itself, as on the back of a print
    if (active && typed < text.length) {
      typed = Math.min(text.length, Math.floor((t - typeAt) * 52) + 1);
      cap.textContent = text.slice(0, typed);
      if (typed >= text.length) plate.classList.remove("is-typing");
    }
  });
}

// ── a touch screen: a small print in every line (a still), and the line in the middle of the screen comes alive ──
function sheet(root, rows) {
  root.classList.add("contents--touch");
  const thumbs = rows.map((row) => {
    const box = document.createElement("span");
    box.className = "contents__thumb";
    box.setAttribute("aria-hidden", "true");
    box.innerHTML = `<span class="contents__thumb-img"><canvas></canvas></span><span class="contents__thumb-fig">Fig.${NB}${row.dataset.fig}</span>`;
    $(".contents__lead", row)?.appendChild(box);
    const c = $("canvas", box);
    return { row, box, c, g: c.getContext("2d"), id: row.dataset.plateId, drawn: false };
  });
  const press = new Press();
  const k = dprOf();
  const fit = () => {
    if (printing.matches) return;
    const r = thumbs[0].c.parentElement;
    if (!press.resize(r.clientWidth, r.clientHeight, k)) return;
    for (const t of thumbs) {
      t.c.width = Math.round(press.w * k);
      t.c.height = Math.round(press.h * k);
      t.drawn = false;
    }
    queue = thumbs.filter((t) => t.near);
    pump();
  };
  // stills, one a frame, as their lines come near
  let queue = [];
  let pumping = null;
  const pump = () => {
    if (pumping || !queue.length) return;
    pumping = loop(() => {
      const t = queue.shift();
      if (t && !t.drawn && press.w) {
        press.show(t.id, true);
        press.still(t.id);
        press.present(t.g, false);
        t.drawn = true;
        t.box.classList.add("is-drawn");
      }
      if (!queue.length) {
        pumping();
        pumping = null;
      }
    });
  };
  for (const t of thumbs) {
    onScreen(
      t.box,
      (vis) => {
        t.near = vis;
        if (vis && !t.drawn) {
          queue.push(t);
          pump();
        }
      },
      "300px 0px",
    );
  }
  new ResizeObserver(fit).observe(thumbs[0].c.parentElement);
  fit();

  // the line at the middle of the screen
  let active = null;
  const pickMiddle = () => {
    if (printing.matches) return;
    const mid = innerHeight * 0.5;
    let best = null;
    for (const t of thumbs) {
      const r = t.row.getBoundingClientRect();
      if (r.top <= mid && r.bottom > mid) best = t;
    }
    if (best === active) return;
    active?.row.classList.remove("is-active");
    active = best;
    active?.row.classList.add("is-active");
  };
  let raf = 0;
  addEventListener(
    "scroll",
    () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        pickMiddle();
      });
    },
    { passive: true },
  );
  addEventListener("resize", pickMiddle, { passive: true });
  pickMiddle();
  if (calm) return;
  // a gust down the page lifts the foot of the print in the middle of the screen (only that one: one thing a screen)
  let onPage = false;
  onScreen(root, (vis) => (onPage = vis), "0px");
  on("wind:gust", ({ strength = 0.6 } = {}) => {
    const box = active?.box;
    if (!box?.animate || !active.drawn || !onPage || document.hidden || printing.matches) return;
    const deg = liftDeg(strength);
    const frames = [];
    for (let i = 0; i <= 19; i++) {
      const s = (i / 19) * LIFT;
      frames.push({ offset: i / 19, transform: `rotate(${(lift(s) * deg).toFixed(3)}deg)` });
    }
    box.getAnimations?.().forEach((a) => a.id === "gust" && a.cancel());
    box.animate(frames, { duration: LIFT * 1000, easing: "linear", id: "gust" });
  });
  loopWhileVisible(root, (t, dt) => {
    if (!active || !active.drawn || !press.w) return;
    press.show(active.id, true);
    press.frame(dt);
    press.present(active.g, true);
  });
}
