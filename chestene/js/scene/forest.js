import { hex, hexes, mix } from "./color.js";
import { FLAG } from "./layer.js";
import { HIT, hotspot } from "./marks.js";
import { bayer, hash2, tnoise2 } from "./noise.js";
import { H, HG, W, elev, rowAt, scaleAt, viewV, xAt } from "./geometry.js";
import { inForest } from "./terrain.js";
import { S, hazeAt } from "./season.js";

// The Chilchban: a steep hill of mixed forest on the left, beech and oak with dark stands of spruce. Every tree is a
// crown of its own, on a grid on the map shaken a little, painted from the back of the hill to its front edge, lit on
// its upper right; the crowns on the crest stand against the sky. The beech turns rust and gold in patches in late
// September, is bare in January (a violet-grey net of twigs over the snow on the floor, snow on the spruces' tiers)
// and just greening in April.

const SPRUCE = hexes(["#132219", "#1b2e21", "#243c2a", "#2e4a33", "#3c5a40"]);
const BEECH = {
  spring: hexes(["#3a5a2a", "#4e7434", "#6a903e", "#88ac4c", "#a8c464"]),
  summer: hexes(["#223a1e", "#2c4a24", "#38592b", "#466a33", "#567a3c"]),
  autumn: hexes(["#2c4222", "#3a5428", "#4a6630", "#5c7838", "#728a42"]),
  winter: hexes(["#4a4048", "#584c52", "#685a5e", "#7a6a6a", "#8e7e78"]),
};
const TURNING = [hexes(["#5a3020", "#7a4026", "#9a522c", "#b8683a", "#cc8446"]), hexes(["#6a5222", "#8a6a2a", "#a88232", "#c49a3e", "#d8b456"])];

const CELL = 9.5;
const SNOW = hex("#eef2f8");

/** A ramp in the haze, with the snow and the sunlit rim in the same haze: worked out once per ramp and haze step. */
const hazeCache = new Map();
function hazed(ramp, haze) {
  const q = Math.round(haze * 48);
  let byRamp = hazeCache.get(ramp);
  if (!byRamp) hazeCache.set(ramp, (byRamp = new Map()));
  let v = byRamp.get(q);
  if (!v) {
    const k = q / 48;
    v = { ramp: ramp.map((c) => mix(c, S.haze, k)), snow: mix(SNOW, S.haze, k), rim: mix(mix(ramp[4], S.light, 0.35), S.haze, k) };
    byRamp.set(q, v);
  }
  return v;
}

export function drawForest(L, ground) {
  hazeCache.clear(); // a new season, a new haze

  const g = L.g;
  const box = [W, H, 0, 0];
  const beech = BEECH[S.key] || BEECH.autumn;
  for (let v = 2200; v >= 800; v -= CELL) {
    for (let u = -1500; u <= -180; u += CELL) {
      const cu = Math.round(u / CELL);
      const cv = Math.round(v / CELL);
      const tu = u + (hash2(cu, cv, 1201) - 0.5) * CELL * 0.9;
      const tv = v + (hash2(cu, cv, 1202) - 0.5) * CELL * 0.9;
      if (!inForest(tu, tv)) continue;
      const x0 = Math.round(xAt(tu, tv));
      const y0 = Math.round(rowAt(tu, tv, elev(tu, tv)));
      if (x0 < -12 || x0 > W + 12 || y0 < 0 || y0 >= H + 20) continue;
      const w = viewV(tu, tv);
      // hidden behind a nearer rise of the hill: skip it
      const fi = Math.min(H - 1, y0) * W + Math.min(W - 1, Math.max(0, x0));
      if (g.depth[fi] && g.depth[fi] + 30 < w) continue;
      const s = scaleAt(tu, tv) * HG;
      const spruce = tnoise2(tu / 70, tv / 70, 1203) > 0.62 || hash2(cu, cv, 1204) < 0.12;
      const r = Math.max(1.6, (spruce ? 3.3 : 4.8 + hash2(cu, cv, 1205) * 1.7) * s);
      let ramp = spruce ? SPRUCE : beech;
      if (!spruce && S.key === "autumn") {
        // the beech turns in patches, on the crest and where the slope faces the sun first
        const turn = tnoise2(tu / 45, tv / 45, 1206) + (tv > 1100 ? 0.08 : 0);
        if (turn > 0.7) ramp = TURNING[hash2(cu, cv, 1207) > 0.5 ? 1 : 0];
        else if (turn > 0.6 && hash2(cu, cv, 1208) > 0.6) ramp = TURNING[1];
      }
      const hz = hazed(ramp, hazeAt(w)); // the crown's colours in the haze
      const zr = hz.ramp;
      const bare = S.snow && !spruce;
      const zs = hz.snow;
      const zw = hz.rim;
      const cy = y0 - r * (spruce ? 1.4 : 1.05);
      const ry = spruce ? r * 1.6 : r * 0.95;
      const depth = Math.round(w);
      for (let y = Math.floor(cy - ry); y <= Math.ceil(y0); y++) {
        if (y < 0 || y >= H) continue;
        const dy = (y + 0.5 - cy) / ry;
        if (dy > 1.15) continue;
        // a spruce narrows to its top; a broadleaf crown is round, a little flat beneath
        const half = spruce ? r * Math.max(0, Math.min(1, (dy + 1) / 2)) * 0.85 : r * Math.sqrt(Math.max(0, 1 - dy * dy));
        const xa = Math.round(x0 - half);
        const xb = Math.round(x0 + half);
        for (let x = xa; x <= xb; x++) {
          if (x < 0 || x >= W) continue;
          const i = y * W + x;
          if (g.depth[i] && g.depth[i] + 6 < depth) continue;
          const dx = (x + 0.5 - x0) / Math.max(1, r);
          let t = 0.45 + dx * 0.38 - dy * 0.42 + (hash2(x, y, 1209) - 0.5) * 0.22;
          if (dy > 0.6) t -= 0.25;
          let c = zr[Math.max(0, Math.min(4, Math.floor(t * 5)))];
          if (bare) {
            // a bare beech: a net of twigs the snow shows through, a dark core, its right rim warm in the low sun,
            // snow on its topmost twigs, and the trunk below
            const rim = dx > 0.55 && dy < 0.4;
            const trunk = Math.abs(x + 0.5 - x0) < 0.6 && dy > 0.1;
            if (!trunk && bayer(x, y) > (dx * dx + dy * dy < 0.3 ? 0.5 : 0.33)) continue;
            c = trunk ? zr[0] : rim ? zw : dy < -0.82 && hash2(x, y, 1211) > 0.3 ? zs : zr[dx * dx + dy * dy < 0.3 ? 1 : 2 + (hash2(x, y, 1212) > 0.6 ? 1 : 0)];
          } else if (S.snow && spruce && hash2(x, y, 1210) > 0.4 && (y + cu) % 3 === 0 && dx > -0.5) c = zs; // snow on the spruce's tiers
          L.d[i] = c;
          if (x < box[0]) box[0] = x;
          if (y < box[1]) box[1] = y;
          if (x > box[2]) box[2] = x;
          if (y > box[3]) box[3] = y;
          g.depth[i] = depth;
          g.foot[i] = y0;
          g.flags[i] = FLAG.LEAF;
          g.hit[i] = HIT.FOREST;
          g.obj[i] = 0;
          g.shadow[i] = 0;
        }
      }
    }
  }
  hotspot("chilchban", HIT.FOREST, "The Chilchban", box, { x: Math.round(box[0] * 0.35 + box[2] * 0.65), y: Math.round(box[1] + (box[3] - box[1]) * 0.3) });
}
