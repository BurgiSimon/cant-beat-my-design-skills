import { P, hex, mix } from "./color.js";
import { FLAG } from "./layer.js";
import { HIT, ROUTES } from "./marks.js";
import { bayer, fbm1, hash2, tnoise2 } from "./noise.js";
import { H, ROADS, W, along, at, clamp, polyLength, viewV } from "./geometry.js";
import { slopeAt } from "./ground.js";
import { sun as sunDir, toneAt } from "./light.js";
import { S, hazeAt } from "./season.js";

// The ground itself, pixel by pixel, from where each pixel lies on the map (ground.js): every painter that owns a
// piece of ground says what colour it is there (the pitch, the fields, the village's gardens and streets, the crest
// of the Rain), and what nobody claims is meadow, or the Chilchban's forest floor, or the far farmland on the ridges
// behind. Then the slope's light (the hills are lit from the right) and the haze of the distance go over it.
//
// A painter claims a pixel by filling `out` and returning true: out.c the colour, out.flags, out.hit, out.obj, and
// out.flat (no light from the slope: the pitch's lines, the roads). world.js hands over one function that asks them
// in turn.

/** The Chilchban's wood: where it begins on the map (its front edge, v at u) and how far right it reaches. */
function forestEdge(u) {
  return 905 - 70 * clamp((-u - 560) / 400, 0, 1) + (fbm1(u / 70, 601) - 0.5) * 70;
}
// both edges looked up every 4 m, as the wood is asked about at every pixel and every crown
const EDGE_U0 = -2400;
const FRONT_EDGE = Float32Array.from({ length: 600 }, (_, i) => forestEdge(EDGE_U0 + i * 4));
const SIDE_EDGE = Float32Array.from({ length: 600 }, (_, i) => -250 + (fbm1((800 + i * 4) / 60, 602) - 0.5) * 60);
export function inForest(u, v) {
  if (u > -210 || v < 820 || v >= 2600) return false;
  if (u > SIDE_EDGE[Math.min(599, Math.max(0, Math.round((v - 800) / 4)))]) return false;
  return v > FRONT_EDGE[Math.min(599, Math.max(0, Math.round((u - EDGE_U0) / 4)))];
}

const out = { c: 0, flags: 0, hit: 0, obj: 0, flat: false };

/**
 * The meadow: broad, soft swells of a lighter and a darker green; on the flat the mower's wide stripes, on the hills
 * its swathes along the contours.
 */
function meadowAt(u, v, e, x, y) {
  const m = S.meadow;
  const f = tnoise2(u / 90, v / 90, 611) * 0.7 + tnoise2(u / 14, v / 14, 612) * 0.3;
  const stripe = e < 449 ? (Math.floor(u / 7) & 1 ? 0.06 : 0) : Math.floor(e / 2.2) % 3 === 0 && tnoise2(u / 60, v / 60, 613) > 0.55 ? 0.07 : 0;
  const t = f + stripe + (bayer(x, y) - 0.5) * 0.08;
  return m[t > 0.6 ? 4 : t > 0.44 ? 3 : 2];
}

/** A far wood: its crowns in small clusters (2 × 2 cells, set like bricks), lit on the right, dusted with snow in January. */
function farWood(x, y) {
  const f = S.forest.low;
  const row = y >> 1;
  const cell = hash2((x + (row & 1)) >> 1, row, 625);
  const k = cell > 0.66 ? 3 : cell > 0.3 ? 2 : 1;
  const c = f[((x + (row & 1)) & 1) && (y & 1) === 0 ? Math.min(4, k + 1) : k - ((y & 1) === 1 && cell < 0.5 ? 1 : 0)];
  return S.snow && (y & 1) === 0 && cell > 0.25 ? mix(c, P.snow[4], 0.38) : c;
}

/**
 * The far farmland on the ridges behind the Rain and the Chilchban: parcels of a few colours, and woods, their edges
 * ragged, their crowns in small clusters lit on the right, dusted with snow in January.
 */
// the parcels' wavering edges, looked up every 2 m
const WAVE_V = Float32Array.from({ length: 2200 }, (_, i) => fbm1((1100 + i * 2) / 90, 621) * 0.8);
const WAVE_U = Float32Array.from({ length: 2800 }, (_, i) => fbm1((-2800 + i * 2) / 110, 622) * 0.6);
function farGround(u, v, x, y, o) {
  const rag = (tnoise2(u / 14, v / 14, 624) - 0.5) * 0.35;
  const cu = Math.floor((u + 4000) / 170 + WAVE_V[clamp(Math.round((v - 1100) / 2), 0, 2199)] + rag);
  const cv = Math.floor((v + 200) / 120 + WAVE_U[clamp(Math.round((u + 2800) / 2), 0, 2799)] - rag);
  const h = hash2(cu, cv, 623);
  const m = S.meadow;
  if (h < 0.16) {
    o.c = farWood(x, y);
    o.flags = FLAG.LEAF;
    return;
  }
  if (S.snow) o.c = h < 0.5 ? m[4] : m[5];
  else if (h < 0.55) o.c = m[h < 0.35 ? 2 : 3];
  else o.c = CROPS[S.key][Math.floor((h - 0.55) / 0.1125) & 3];
}
const CROPS = {
  spring: ["#8a6a4c", "#a8c45a", "#e8d64a", "#7ea84a"].map(hex),
  summer: ["#d8b65a", "#a8a85a", "#7e9a42", "#c8a24a"].map(hex),
  autumn: ["#9a7a5a", "#7e9a4a", "#b49a62", "#6e8e44"].map(hex),
};

// The light on the hills' slopes against the level, on a grid of 16 m over the map (the hills are smooth, and the
// grid is read with bilinear weights), worked out once per season: lambert(), as light.js has it.
const SG = 16;
const SU0 = -2600;
const SV0 = 680;
const SNU = Math.ceil(5200 / SG);
const SNV = Math.ceil(3600 / SG);
let slopeGrid = null;
let slopeKey = null;
function slopeLight() {
  if (slopeKey === S.key) return slopeGrid;
  const sun = sunDir();
  slopeGrid = new Float32Array(SNU * SNV);
  for (let j = 0; j < SNV; j++) {
    for (let i = 0; i < SNU; i++) {
      const { su, sv } = slopeAt(SU0 + i * SG, SV0 + j * SG);
      slopeGrid[j * SNU + i] = su === 0 && sv === 0 ? 1 : Math.max(0, (-su * sun.u - sv * sun.v + sun.z) / Math.sqrt(su * su + sv * sv + 1)) / sun.z;
    }
  }
  slopeKey = S.key;
  return slopeGrid;
}

/**
 * Paint every pixel of ground. claim(u, v, e, x, y, out): whether one of the painters claims the pixel (see above).
 */
export function paintTerrain(L, ground, claim) {
  const { U, V, E, D } = ground;
  const g = L.g;
  const lambert = slopeLight();
  const hr = S.haze & 255;
  const hg = (S.haze >>> 8) & 255;
  const hb = (S.haze >>> 16) & 255;
  let first = H;
  for (let x = 0; x < W; x++) first = Math.min(first, ground.top[x]);
  for (let i = first * W; i < U.length; i++) {
    const u = U[i];
    if (u !== u) continue; // NaN: no ground here
    const v = V[i];
    const e = E[i];
    const y = (i / W) | 0;
    const x = i - y * W;
    out.flags = FLAG.UP;
    out.hit = HIT.NONE;
    out.obj = 0;
    out.flat = false;
    if (!claim(u, v, e, x, y, out)) {
      if (inForest(u, v)) {
        // the forest floor: the deep shade between the crowns (the crowns themselves stand on it, forest.js); beyond
        // their reach, the wood's far end as far woods are painted
        const f = S.forest;
        if (v > 2150) out.c = farWood(x, y);
        else out.c = S.snow ? P.snow[hash2(x, y, 631) > 0.7 ? 2 : 3] : hash2(x, y, 631) > 0.5 ? f.low[0] : f.conifer ? f.conifer[1] : f.low[1];
        out.hit = HIT.FOREST;
        out.flags = FLAG.LEAF;
      } else if (v > 1350 || (v > 1150 && u < -200)) {
        farGround(u, v, x, y, out);
      } else {
        out.c = meadowAt(u, v, e, x, y);
        if (v > 1060 && e > 474 && u > -200 && u < 460) out.hit = HIT.RAIN; // the meadow on the crest of the Rain
        else if (v > 760 && e > 452 && u > -150 && u < 560) out.hit = HIT.RAIN; // the Rain's slope between its houses
        else if (v < 620 && e < 449) out.hit = HIT.PARCEL; // the Eigenmatten's meadows between the parcels (obj 0)
      }
    }
    let c = out.c;
    if (!out.flat && v > 690 && e > 448.05) {
      // (nearer than 690 m, and on the level, there is no slope to light)
      const fu = clamp((u - SU0) / SG, 0, SNU - 1.001);
      const fv = clamp((v - SV0) / SG, 0, SNV - 1.001);
      const iu = fu | 0;
      const iv = fv | 0;
      const tu = fu - iu;
      const tv = fv - iv;
      const k = iv * SNU + iu;
      const lam = (lambert[k] * (1 - tu) + lambert[k + 1] * tu) * (1 - tv) + (lambert[k + SNU] * (1 - tu) + lambert[k + SNU + 1] * tu) * tv;
      if (Math.abs(lam - 1) > 0.02) c = toneAt(c, clamp((lam - 1) * 0.85, -1, 1), x, y);
    }
    const w = D[i];
    const hz = hazeAt(w, bayer(x, y)); // dithered between its steps
    if (hz > 0.004) {
      // mix(c, S.haze, hz), written out: it runs for nearly every pixel
      const r0 = c & 255;
      const g0 = (c >>> 8) & 255;
      const b0 = (c >>> 16) & 255;
      c = ((255 << 24) | (((b0 + (hb - b0) * hz + 0.5) | 0) << 16) | (((g0 + (hg - g0) * hz + 0.5) | 0) << 8) | ((r0 + (hr - r0) * hz + 0.5) | 0)) >>> 0;
    }
    // written straight into the planes: the stamp is for the painters that come after
    L.d[i] = c;
    g.depth[i] = Math.min(65000, Math.round(w));
    g.foot[i] = y;
    g.flags[i] = out.flags;
    g.hit[i] = out.hit;
    g.obj[i] = out.obj;
  }
}


// ── The roads, laid on the ground as strips: asphalt for the Gäustrasse and the streets, gravel for the field roads,
// cleared and wet between banks of snow in January. Each strip is cut in short pieces, every piece painted at its
// own distance, so a road over the crest disappears behind it.
const ROAD_COLOURS = {
  main: () => (S.snow ? [P.road[1], P.road[1], P.snow[2]] : [P.road[2], P.road[1], P.gravel[2]]),
  road: () => (S.snow ? [P.road[2], P.road[1], P.snow[3]] : [P.road[3], P.road[2], P.gravel[3]]),
  gravel: () => (S.snow ? [P.snow[3], P.snow[2], P.snow[4]] : [P.gravel[2], P.gravel[1], S.meadow[2]]),
};

export function drawRoads(L) {
  for (const road of ROADS) {
    const [body, rut, verge] = ROAD_COLOURS[road.kind]();
    const len = polyLength(road.pts);
    const route = [];
    let prev = null;
    for (let d = 0; d <= len; ) {
      const p = along(road.pts, Math.min(d, len));
      const hw = (road.w / 2) * (road.kind === "gravel" ? 1.5 : 1); // the field roads drawn a little wider than they are
      const l = at(p.u - p.dv * hw, p.v + p.du * hw);
      const r = at(p.u + p.dv * hw, p.v - p.du * hw);
      const w = viewV(p.u, p.v);
      if (prev) {
        L.stamp({ depth: Math.round(w), foot: Math.round((l.y + r.y) / 2), flags: FLAG.UP | FLAG.WET | (road.kind === "gravel" ? FLAG.PUDDLE : 0), hit: HIT.NONE, obj: 0 });
        const hz = hazeAt(w);
        const z = (c) => (hz > 0 ? mix(c, S.haze, hz) : c);
        const quad = [[prev.l.x, prev.l.y], [l.x, l.y], [r.x, r.y], [prev.r.x, prev.r.y]];
        const wide = Math.hypot(l.x - r.x, l.y - r.y);
        // how thick the road shows across the screen (a road running across the view is seen edge-on)
        const ax = (r.x + prev.r.x - l.x - prev.l.x) / 2;
        const ay = (r.y + prev.r.y - l.y - prev.l.y) / 2;
        const dx = (l.x + r.x - prev.l.x - prev.r.x) / 2;
        const dy = (l.y + r.y - prev.l.y - prev.r.y) / 2;
        const thick = Math.abs(ax * dy - ay * dx) / (Math.hypot(dx, dy) || 1);
        if (wide < 1.2) L.line((prev.l.x + prev.r.x) / 2, (prev.l.y + prev.r.y) / 2, (l.x + r.x) / 2, (l.y + r.y) / 2, z(body));
        else if (road.kind === "gravel" && thick >= 6) {
          // near the drone a field road shows its two wheel tracks, a strip of grass between them and grassy edges
          const mx = (l.x + prev.l.x) / 2;
          const my = (l.y + prev.l.y) / 2;
          const aa = ax * ax + ay * ay;
          L.poly(quad, (x, y) => {
            const t = ((x + 0.5 - mx) * ax + (y + 0.5 - my) * ay) / aa;
            if (t < 0.12 || t > 0.9) return z(S.snow ? P.snow[3] : S.meadow[1]);
            if (t > 0.4 && t < 0.62) return z(S.snow ? P.snow[4] : S.meadow[bayer(x, y) > 0.5 ? 2 : 3]);
            const h = hash2(x, y, 641);
            return z(h > 0.85 ? rut : h < 0.08 ? P.gravel[4] : body);
          });
        } else
          L.poly(quad, (x, y) => {
            const h = hash2(x, y, 641);
            return z(h > 0.92 ? rut : body);
          });
        // the verges: a pale line on the far side, a darker one on the near side, where the road is wide enough
        if (wide >= 2.5) {
          L.stamp({ flags: FLAG.EDGE });
          L.line(prev.l.x, prev.l.y, l.x, l.y, z(verge));
        }
      }
      prev = { l, r };
      if (Math.round(d) % 12 === 0) route.push([Math.round((l.x + r.x) / 2), Math.round((l.y + r.y) / 2)]);
      d += clamp(w / 400, 1.5, 6); // finer near the drone, coarser far off
    }
    ROUTES[road.id] = route;
  }
}
