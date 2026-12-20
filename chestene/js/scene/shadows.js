import { mix } from "./color.js";
import { SHADE } from "./layer.js";
import { bayer } from "./noise.js";
import { H, W, at, clamp } from "./geometry.js";
import { shadowDir, tone } from "./light.js";
import { S } from "./season.js";

// Cast shadows on the ground. Every house and tree throws its shadow away from the sun, to the left and a little
// towards the drone, long in the September afternoon and longer still in January; the shadow's outline is worked out
// on the map and laid on the ground, so it follows the slope. Painted after the ground and before anything that stands
// on it, so the houses and trees stand in their own shadows' light.

/**
 * The shadow's outline on the map for a thing's shape: a footprint (house), a crown on a trunk (tree), or a mast
 * (a thin line, and the lamps at its top as a small blob: two outlines).
 */
function outline(shape, dir) {
  const k = dir.len;
  if (shape.mast) {
    const reach = shape.h * k;
    const tip = [shape.u + dir.u * reach, shape.v + dir.v * reach];
    const w = 0.35;
    const line = [[shape.u - dir.v * w, shape.v + dir.u * w], [tip[0] - dir.v * w, tip[1] + dir.u * w], [tip[0] + dir.v * w, tip[1] - dir.u * w], [shape.u + dir.v * w, shape.v - dir.u * w]];
    const lamp = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      lamp.push([tip[0] + dir.u * Math.cos(a) * 2.2 - dir.v * Math.sin(a) * 1.6, tip[1] + dir.v * Math.cos(a) * 2.2 + dir.u * Math.sin(a) * 1.6]);
    }
    return [line, lamp];
  }
  if (shape.L) {
    const g = shape.g || 1;
    const ca = Math.cos((shape.a * Math.PI) / 180);
    const sa = Math.sin((shape.a * Math.PI) / 180);
    const l = (shape.L / 2) * g;
    const w = (shape.S / 2) * g;
    const foot = [[-l, -w], [l, -w], [l, w], [-l, w]].map(([X, Y]) => [shape.u + X * ca - Y * sa, shape.v + X * sa + Y * ca]);
    const reach = shape.h * g * k;
    const tip = foot.map(([u, v]) => [u + dir.u * reach, v + dir.v * reach]);
    return hull([...foot, ...tip]);
  }
  // a tree: the crown's shadow, an ellipse along the light, and the trunk's line to it
  const reach = shape.h * k;
  const cu = shape.u + dir.u * reach * 0.62;
  const cv = shape.v + dir.v * reach * 0.62;
  const pts = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const along = Math.cos(a) * Math.max(shape.r, reach * 0.32);
    const across = Math.sin(a) * shape.r;
    pts.push([cu + dir.u * along - dir.v * across, cv + dir.v * along + dir.u * across]);
  }
  pts.push([shape.u, shape.v]);
  return hull(pts);
}

function hull(p) {
  p = p.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [];
  const up = [];
  for (const q of p) {
    while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop();
    lo.push(q);
  }
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i];
    while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop();
    up.push(q);
  }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}

/** Darken the ground under every thing's shadow. things: { shape }, as world.js collects them. */
export function castShadows(L, ground, things) {
  const dir = shadowDir();
  const sh = L.g.shadow;
  const flags = L.g.flags;
  const depth = clamp(0.62 + (S.snow ? 0.08 : 0), 0, 1);
  const { V } = ground;
  for (const t of things) {
    if (!t.shape) continue;
    // the outline on the map, laid on the ground and filled on the screen: only ground pixels take it (V is set)
    const outlines = t.shape.mast ? outline(t.shape, dir) : [outline(t.shape, dir)];
    const tree = !t.shape.L && !t.shape.mast;
    for (const o of outlines) {
      const poly = o.map(([u, v]) => {
        const p = at(u, v);
        return [p.x, p.y];
      });
      fill(poly, (x, y) => {
        const i = y * W + x;
        if (sh[i] || V[i] !== V[i] || (flags[i] & 64) !== 0) return; // already in shade, no ground, or a wood
        if (tree && bayer(x, y) > 0.86) return; // a tree's shadow is dappled at its edge
        L.d[i] = S.snow ? mix(L.d[i], S.shadow, 0.34) : tone(L.d[i], -depth);
        sh[i] = SHADE.CAST;
      });
    }
  }
}

/** Fill a polygon on the screen by scanline, calling f(x, y) for every pixel inside it. */
function fill(pts, f) {
  let y0 = Infinity;
  let y1 = -Infinity;
  for (const [, y] of pts) {
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
  }
  y0 = Math.max(0, Math.floor(y0));
  y1 = Math.min(H - 1, Math.ceil(y1));
  const xs = [];
  for (let y = y0; y <= y1; y++) {
    const sy = y + 0.5;
    xs.length = 0;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i];
      const [xj, yj] = pts[j];
      if (yi > sy !== yj > sy) xs.push(xi + ((sy - yi) / (yj - yi)) * (xj - xi));
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const xa = Math.max(0, Math.ceil(xs[k] - 0.5));
      const xb = Math.min(W - 1, Math.ceil(xs[k + 1] - 0.5) - 1);
      for (let x = xa; x <= xb; x++) f(x, y);
    }
  }
}
