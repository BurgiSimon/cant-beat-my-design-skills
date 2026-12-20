import { P, hex, mix, shade } from "../scene/color.js";
import { SHADE } from "../scene/layer.js";
import { HIT } from "../scene/marks.js";
import { bayer, hash2, rng } from "../scene/noise.js";
import { G, H, HY, K, VPX, W, mapV, unpack, vp } from "../scene/geometry.js";
import { S, hazeAt } from "../scene/season.js";
import { tone } from "../scene/light.js";
import { cropColour, cropOf, parcelMap } from "../scene/fields.js";
import { F0 } from "../stage.js";
import { DE, L } from "../lang.js";

// What the visitor can set going in the picture, and what it leaves behind: shaking the chestnut tree (what falls
// depends on the season: burrs that split on their nuts, catkins, buds and a blackbird, puffs of snow), ringing the
// bell (rings spreading over the fields), the studio's drone lifting off the barn for a loop over the village, the
// tractor working a field (row by row the parcel turns ploughed, sown, mown or harvested, until the page is left).
// The kick-off, the walkers and the jackdaws are the actors' (actors.js); this draws the rest, every frame.

const INK = P.ink;
const R = Math.round;
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const NUT = { dark: hex("#4a2410"), body: hex("#6b3418"), lit: hex("#a0582a") };
const HUSK = [hex("#565c24"), hex("#727428"), hex("#968a34")];
const CATKIN = [hex("#e6d690"), hex("#efe2a6")];
const BUD = [hex("#8fae4a"), hex("#b6cf6a")];
const SNOWC = [hex("#f8fafc"), hex("#dfe6ef"), hex("#c9d3e2")];
const RING = hex("#fffbe6");
const GOLD = hex("#c9a23e");

/** vp's inverse, for the level fields: the view distance whose vp is q. */
const VPI = (() => {
  const t = new Float32Array(2001);
  let w = 0;
  for (let q = 0; q <= 2000; q++) {
    while (vp(w) < q) w += 0.25;
    t[q] = w;
  }
  return (q) => (q <= 2000 ? t[Math.round(q)] : q);
})();

/** The effects for one world, and the acts that set them going. `scene` gives the land (as painted and as shown). */
export function makeEffects(stage, world, actors, scene) {
  const F = stage.F;
  const { depth, hit, obj, foot, shadow } = world.land.g;
  const spots = world.marks.spots;
  const tree = spots.chestnut;
  let rect = null;
  let air = null; // the weather's light and air (for what falls and flies; not for the rings and the brackets)
  const put = (x, y, c, d = 0) => {
    if (x < rect.x0 || x >= rect.x1 || y < rect.y0 || y >= rect.y1) return;
    if (d && y >= 0) {
      const b = depth[y * W + x];
      if (b !== 0 && b < d) return;
    }
    F[F0 + y * W + x] = air && y >= 0 ? air(c, y * W + x, d) : c;
  };
  const blend = (x, y, c, k) => {
    if (x < rect.x0 || x >= rect.x1 || y < rect.y0 || y >= rect.y1) return;
    F[F0 + y * W + x] = mix(F[F0 + y * W + x], c, k);
  };

  // ── the chestnut: what falls, and the nuts that stay in the grass
  const burrs = tree ? (tree.burrs || []).map((b) => ({ ...b })) : [];
  const falling = []; // { kind, x, y, t0, ... }
  const lying = []; // nuts and husks in the grass: { x, y, kind }
  let collected = 0;
  const groundY = (x) => (tree ? tree.drop.y + R((hash2(x, 3, 851) - 0.5) * tree.drop.ry * 1.6) : 0);

  /** Take a burr out of the crown sprite: its pixels become the leaves beside it. */
  function pluck(b) {
    const raw = world.crown.L;
    const ox = world.crown.x;
    const oy = world.crown.y;
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const x = b.x - ox + dx;
        const y = b.y - oy + dy;
        if (x < 0 || y < 0 || x >= raw.w || y >= raw.h) continue;
        const i = y * raw.w + x;
        if (!(raw.d[i] >>> 24)) continue;
        const src = raw.d[y * raw.w + Math.max(0, x - 4 - (dy & 1))];
        if (src >>> 24) raw.d[i] = src;
      }
    }
    scene.crownChanged();
  }

  function shake(t, still) {
    actors.shake(t);
    if (!tree) return { said: "" };
    const r = rng(Math.floor(t * 1000) + collected);
    if (S.key === "autumn") {
      const left = burrs.filter((b) => !b.gone);
      if (!left.length) return { said: L("The chestnut tree shakes, but every burr has fallen. You have collected all its chestnuts.", "Der Kastanienbaum schüttelt sich, aber alle Igel sind gefallen. Sie haben alle seine Kastanien gesammelt.") };
      const n = Math.min(left.length, 3 + Math.floor(r() * 4));
      let nuts = 0;
      for (let k = 0; k < n; k++) {
        const b = left.splice(Math.floor(r() * left.length), 1)[0];
        b.gone = true;
        pluck(b);
        const x = b.x + R((r() - 0.5) * 6);
        const gy = groundY(x + k);
        const roll = (r() < 0.5 ? -1 : 1) * (2 + Math.floor(r() * 4));
        const nut = r() < 0.8;
        if (nut) nuts++;
        const item = { kind: "burr", x, y0: b.y, gy, roll, nut, t0: t + k * 0.12 };
        if (still) settleBurr(item);
        else falling.push(item);
      }
      collected += nuts;
      scene.onCollected(collected);
      return {
        said: DE
          ? `Der Kastanienbaum schüttelt sich. ${n} Igel fallen und springen im Gras auf${nuts ? `, und ${nuts === 1 ? "eine Kastanie rollt" : `${nuts} Kastanien rollen`} heraus` : ""}. Gesammelte Kastanien: ${collected}.`
          : `The chestnut tree shakes. ${n} burrs fall and split in the grass${nuts ? `, and ${nuts === 1 ? "one chestnut rolls" : `${nuts} chestnuts roll`} out` : ""}. Chestnuts collected: ${collected}.`,
        collected,
      };
    }
    if (still) return { said: shakeWords() };
    const tips = tree.tips && tree.tips.length ? tree.tips : [{ x: tree.x, y: tree.y }];
    if (S.key === "summer") {
      for (let k = 0; k < 14; k++) {
        const [x, y] = Array.isArray(tips[0]) ? tips[Math.floor(r() * tips.length)] : [tree.x + (r() - 0.5) * tree.rx * 1.6, tree.y + (r() - 0.3) * tree.ry];
        falling.push({ kind: "catkin", x, y0: y, gy: groundY(x), t0: t + r() * 0.5, ph: r() * 6 });
      }
    } else if (S.key === "spring") {
      for (let k = 0; k < 10; k++) {
        const [x, y] = tips[Math.floor(r() * tips.length)];
        falling.push({ kind: "bud", x, y0: y, gy: groundY(x), t0: t + r() * 0.4 });
      }
      falling.push({ kind: "blackbird", x: tree.x - 6, y0: tree.y + 4, t0: t + 0.15 });
    } else {
      for (let k = 0; k < 8; k++) {
        const [x, y] = tips[Math.floor(r() * tips.length)];
        falling.push({ kind: "snow", x, y0: y, gy: groundY(x), t0: t + r() * 0.35 });
      }
    }
    return { said: shakeWords() };
  }
  const shakeWords = () =>
    ({
      summer: L("The chestnut tree shakes, and its cream catkins drift down. The burrs are still green: no chestnuts until September.", "Der Kastanienbaum schüttelt sich, und seine cremefarbenen Kätzchen schweben herab. Die Igel sind noch grün: Kastanien gibt es erst im September."),
      spring: L("The chestnut tree shakes. A few buds fall, and a blackbird flies out of the crown, scolding.", "Der Kastanienbaum schüttelt sich. Ein paar Knospen fallen, und eine Amsel fliegt schimpfend aus der Krone."),
      winter: L("The chestnut tree shakes, and puffs of snow fall from its bare branches. The harvest is long in.", "Der Kastanienbaum schüttelt sich, und Schnee stäubt von seinen kahlen Ästen. Die Ernte ist längst eingebracht."),
    })[S.key] || L("The chestnut tree shakes.", "Der Kastanienbaum schüttelt sich.");

  function settleBurr(b) {
    lying.push({ kind: "husk", x: b.x, y: b.gy });
    if (b.nut) lying.push({ kind: "nut", x: b.x + b.roll, y: b.gy + (b.roll > 0 ? 1 : 0) });
  }

  function drawNut(x, y, d) {
    put(x, y, NUT.body, d);
    put(x + 1, y, NUT.dark, d);
    put(x, y - 1, NUT.lit, d);
    put(x + 1, y - 1, NUT.body, d);
  }
  function drawHusk(x, y, d) {
    put(x - 1, y, HUSK[1], d);
    put(x, y, HUSK[0], d);
    put(x + 1, y, HUSK[1], d);
    put(x - 1, y - 1, HUSK[2], d);
    put(x + 2, y - 1, HUSK[0], d);
  }
  function drawBurr(x, y, d) {
    put(x, y, HUSK[1], d);
    put(x + 1, y, HUSK[2], d);
    put(x, y - 1, HUSK[2], d);
    put(x + 1, y - 1, HUSK[1], d);
    put(x - 1, y, HUSK[0], d);
    put(x + 2, y - 1, HUSK[0], d);
  }

  function drawFalling(t) {
    const d = tree ? tree.d - 3 : 0;
    for (let k = falling.length - 1; k >= 0; k--) {
      const f = falling[k];
      const a = t - f.t0;
      if (a < 0) continue;
      if (f.kind === "burr") {
        const fall = Math.sqrt((2 * Math.max(1, f.gy - f.y0)) / 170);
        if (a < fall) drawBurr(f.x, R(f.y0 + 85 * a * a), 0);
        else if (a < fall + 0.16) drawBurr(f.x, f.gy - 1, d);
        else if (a < fall + 0.6) {
          const s = clamp01((a - fall - 0.16) / 0.44);
          drawHusk(f.x, f.gy, d);
          if (f.nut) drawNut(f.x + R(f.roll * s), f.gy + (s > 0.5 && f.roll > 0 ? 1 : 0), d);
        } else {
          falling.splice(k, 1);
          settleBurr(f);
        }
      } else if (f.kind === "catkin") {
        const y = f.y0 + a * 16;
        if (y >= f.gy) {
          if (a > (f.gy - f.y0) / 16 + 1.2) falling.splice(k, 1);
          else put(f.x + R(Math.sin(f.ph) * 2), f.gy, CATKIN[0], d);
          continue;
        }
        const x = R(f.x + Math.sin(a * 3 + f.ph) * 2);
        put(x, R(y), CATKIN[1], 0);
        put(x, R(y) + 1, CATKIN[0], 0);
      } else if (f.kind === "bud") {
        const y = f.y0 + 60 * a * a;
        if (y >= f.gy) {
          if (a > 2.5) falling.splice(k, 1);
          else put(R(f.x), f.gy, BUD[0], d);
          continue;
        }
        put(R(f.x), R(y), BUD[1], 0);
      } else if (f.kind === "snow") {
        const fall = Math.sqrt((2 * Math.max(1, f.gy - f.y0)) / 140);
        if (a < fall) {
          const y = R(f.y0 + 70 * a * a);
          put(R(f.x), y, SNOWC[0], 0);
          put(R(f.x) + 1, y, SNOWC[1], 0);
        } else if (a < fall + 0.9) {
          // the puff on the snow below, spreading and thinning
          const s = (a - fall) / 0.9;
          const rr = 1 + s * 4;
          for (let dy = -2; dy <= 0; dy++) {
            for (let dx = -R(rr); dx <= R(rr); dx++) {
              if (bayer(f.x + dx, f.gy + dy) < s * 0.9 || (dx * dx) / (rr * rr) + (dy * dy) / 4 > 1) continue;
              put(R(f.x) + dx, f.gy + dy, SNOWC[s > 0.5 ? 1 : 0], d);
            }
          }
        } else falling.splice(k, 1);
      } else if (f.kind === "blackbird") {
        if (a > 3) {
          falling.splice(k, 1);
          continue;
        }
        const x = R(f.x + a * 70);
        const y = R(f.y0 - a * 38 - Math.sin(a * 6) * 2);
        const up = Math.floor(a * 12) & 1;
        const b = hex("#1d1a1a");
        put(x, y, b, 0);
        put(x + 1, y, b, 0);
        put(x + 2, y, hex("#e0a020"), 0);
        put(x - 1, y - (up ? 1 : 0), b, 0);
        put(x, y - (up ? 1 : -1), b, 0);
      }
    }
    for (const n of lying) (n.kind === "nut" ? drawNut : drawHusk)(n.x, n.y, d);
  }

  // ── the bell: three strikes, a ring of sound spreading over the fields from each
  let strikes = [];
  function bell(t, still) {
    actors.bell(t);
    strikes = still ? [] : [t, t + 1.25, t + 2.5];
    return { said: L("The bell of St. Urs und Viktor rings three times. The tower sways, and the jackdaws lift off the roofs and circle it.", "Die Glocke von St. Urs und Viktor schlägt dreimal. Der Turm schwankt, und die Dohlen fliegen von den Dächern auf und kreisen um ihn.") };
  }
  function drawRings(t) {
    const b = spots.tower && spots.tower.bell;
    if (!b) return;
    const bx = R(b.x);
    strikes.forEach((ts) => {
      const a = (t - ts) / 2.4;
      if (a < 0 || a > 1) return;
      // the ring of sound: a flat ellipse round the belfry, widening; a fainter one just inside it; thinning out
      // (a dither eats it) as it spreads
      for (const [grow, k] of [[0, 0.9], [-4, 0.5]]) {
        const rx = 5 + a * 140 + grow;
        if (rx < 3) continue;
        const ry = rx * 0.4;
        const n = Math.ceil(Math.PI * 2 * Math.sqrt((rx * rx + ry * ry) / 2) * 1.5);
        let px = null;
        let py = null;
        for (let q = 0; q < n; q++) {
          const ang = (q / n) * Math.PI * 2;
          const x = R(bx + Math.cos(ang) * rx);
          const y = R(b.y + Math.sin(ang) * ry);
          if (x === px && y === py) continue;
          px = x;
          py = y;
          if (bayer(x, y) < (a - 0.25) * 1.2) continue;
          blend(x, y, RING, k * (1 - a * 0.5));
        }
      }
    });
  }

  // ── the studio's drone: up from the barn, a loop over the village towards us, and home
  let flight = null;
  const barn = spots.barn;
  // up off the roof, out over the Rain's slope and down over the village towards us, across in front of the church
  // and the pitch, and back up over the houses to the roof
  const PATH = barn
    ? [
        [barn.x, barn.box[1] - 1],
        [barn.x, barn.box[1] - 14],
        [barn.x - 70, barn.box[1] - 4],
        [barn.x - 170, 288],
        [barn.x - 215, 350],
        [barn.x - 150, 410],
        [barn.x - 10, 432],
        [barn.x + 110, 396],
        [barn.x + 140, 320],
        [barn.x + 80, 252],
        [barn.x + 20, barn.box[1] - 14],
        [barn.x, barn.box[1] - 1],
      ]
    : null;
  const FLIGHT = 15;
  function drone(t, still) {
    if (!PATH) return { said: "" };
    flight = still ? null : { t0: t };
    return { said: L("The studio's little drone lifts off the barn on the Rain, loops out over the village towards you, and lands back on the barn's roof.", "Die kleine Drohne des Studios hebt von der Scheune am Rain ab, dreht eine Schlaufe über das Dorf auf Sie zu und landet wieder auf dem Scheunendach.") };
  }
  const catmull = (pts, s) => {
    const n = pts.length - 1;
    const f = Math.min(n - 1e-6, s * n);
    const i = Math.floor(f);
    const u = f - i;
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(n, i + 2)];
    const c = (k) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * u + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * u * u + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * u * u * u);
    return [c(0), c(1)];
  };
  function drawDrone(t) {
    if (!flight) return;
    const a = (t - flight.t0) / FLIGHT;
    if (a < 0) return;
    if (a > 1) {
      flight = null;
      return;
    }
    const lift = 0.05;
    const s = a < lift ? 0 : (a - lift) / (1 - lift);
    const [x0, y0] = catmull(PATH, s * s * (3 - 2 * s));
    const x = R(x0);
    const y = R(y0);
    const near = y > 360; // nearer the drone that films us all, it looks bigger
    const d = a < lift || a > 0.96 ? barn.d - 6 : 0;
    const spin = Math.floor(t * 15) & 1;
    const C = {
      w: hex("#f4f6f8"), // a small white drone
      g: hex("#a9b0ba"), // its belly
      a: hex("#3a3f48"), // its arms
      b: spin ? hex("#ffffff") : hex("#c3c9d2"), // the rotors, a blur
      l: Math.floor(t * 4) & 1 ? hex("#ff4a3a") : hex("#ffd0c8"), // its light, blinking
    };
    const rows = near ? ["bbb...bbb", ".aawwwaa.", "..awwla..", "...ggg..."] : ["bb...bb", ".awwwa.", "..wla..", "..ggg.."];
    const ox = x - (rows[0].length >> 1);
    const oy = y - 1;
    const lit = new Set();
    rows.forEach((r, j) => [...r].forEach((ch, i) => ch !== "." && lit.add((oy + j) * 4096 + ox + i)));
    // an outline of ink round it, so it reads over the roofs
    for (const k of lit) {
      const yy = Math.floor(k / 4096);
      const xx = k - yy * 4096;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!lit.has((yy + dy) * 4096 + xx + dx)) put(xx + dx, yy + dy, INK, d);
    }
    const dark = scene.night && scene.night();
    rows.forEach((r, j) => [...r].forEach((ch, i) => ch !== "." && (ch === "l" && dark ? blend(ox + i, oy + j, C[ch], 1) : put(ox + i, oy + j, C[ch], d))));
    if (dark && spin) blend(ox + (rows[0].length >> 1), oy + rows.length - 1, hex("#ffffff"), 1); // and its white strobe underneath
    const w = near ? 4 : 3;
    // its shadow, far below on the ground, when the sun is out
    if (scene.sunny() && y > 280 && y < H - 4) {
      const gy = R(Math.min(H - 2, y + 26 + (y - 280) * 0.5));
      for (let k = -w; k <= w; k++) blend(x - 8 + k, gy, S.shadow, 0.3);
    }
  }

  // ── the tractor's work: the parcel's pixels, sorted into its rows, recoloured as it passes
  let job = null;
  // what the season's work on a field is, by what grows on it now, and what it leaves
  const GRASS = ["meadow", "pasture", "mown"];
  const WORK = {
    autumn: (c) => (GRASS.includes(c) ? { crop: "hay", what: L("mowing the last cut", "Mähen des letzten Schnitts") } : c === "plough" ? { crop: "drilled", what: L("sowing the winter wheat", "Säen des Winterweizens") } : { crop: "plough", what: L("ploughing", "Pflügen") }),
    spring: (c) => (GRASS.includes(c) ? { crop: "hay", what: L("mowing the first cut", "Mähen des ersten Schnitts") } : { crop: "drilled", what: L("harrowing and sowing", "Eggen und Säen") }),
    summer: (c) => (GRASS.includes(c) ? { crop: "hay", what: L("making hay", "Heuen") } : c === "wheat" || c === "plough" ? { crop: "stubble", what: L("harvesting the wheat", "Weizenernte") } : { crop: "drilled", what: c === "potatoes" ? L("lifting the potatoes", "Kartoffelernte") : L("ploughing", "Pflügen") }),
    winter: () => ({ crop: "ruts", what: L("carting wood across the snow", "Holzfuhren über den Schnee") }),
  };
  function planJob(id) {
    const p = parcelMap(id);
    if (!p) return null;
    const now = cropOf(id);
    const work = (WORK[S.key] || WORK.autumn)(now);
    const [bu0, , bu1] = [p.box[0], p.box[1], p.box[2]];
    const n = 6;
    const rw = (bu1 - bu0) / n;
    const rows = [];
    for (let k = 0; k < n; k++) {
      const u = bu0 + rw * (k + 0.5);
      const vs = [];
      for (let i = 0, j = p.q.length - 1; i < p.q.length; j = i++) {
        const [ua, va] = p.q[i];
        const [ub, vb] = p.q[j];
        if (ua > u !== ub > u) vs.push(va + ((u - ua) / (ub - ua)) * (vb - va));
      }
      if (vs.length < 2) continue;
      const lo = Math.max(232, Math.min(...vs) + 2);
      const hi = Math.max(...vs) - 2;
      if (hi - lo < 4) continue;
      rows.push(k % 2 ? [[u, hi], [u, lo]] : [[u, lo], [u, hi]]);
    }
    if (!rows.length) return null;
    const len = rows.reduce((s, r) => s + Math.abs(r[1][1] - r[0][1]), 0);
    // the pixels of the parcel's ground, by row, each with its place along the row
    const buckets = Array.from({ length: n }, () => []);
    const pts = p.q.map(([u, v]) => [u, v]);
    let y0 = H;
    let y1 = 0;
    for (const [, v] of pts) {
      const y = HY + K / vp(Math.max(200, v));
      y0 = Math.min(y0, Math.floor(y) - 2);
      y1 = Math.max(y1, Math.ceil(y) + 2);
    }
    y0 = Math.max(Math.ceil(HY) + 1, y0);
    y1 = Math.min(H, y1);
    for (let y = y0; y < y1; y++) {
      const q = K / (y + 0.5 - HY);
      const w = VPI(q);
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        if (hit[i] !== HIT.PARCEL || obj[i] !== id || foot[i] !== y) continue;
        const u = unpack(((x + 0.5 - VPX) * q) / G);
        const k = Math.floor((u - bu0) / rw);
        if (k < 0 || k >= n) continue;
        buckets[k].push({ i, u, v: mapV(u, w) });
      }
    }
    for (const b of buckets) b.sort((a, c) => a.v - c.v);
    return { id, ...work, rows, rw, u0: bu0, n, buckets, speed: Math.max(7, len / n / 4), entry: rows[0][0], done: false };
  }
  function recolour(i, u, v) {
    const y = (i / W) | 0;
    const x = i - y * W;
    const truth = scene.truth;
    let c;
    if (job.crop === "ruts") {
      const s = K / (y + 0.5 - HY) / G; // metres per pixel across
      const k = Math.floor((u - job.u0) / job.rw);
      const mid = job.u0 + job.rw * (k + 0.5);
      const off = Math.abs(Math.abs(u - mid) - 1.3);
      if (off > Math.max(0.35, s * 0.6)) return;
      c = mix(truth[i], hex("#8f9fb8"), 0.7);
    } else {
      c = cropColour(job.id, job.crop, u, v, x, y);
      // the haze, the edge where another parcel meets it, and the cast shadow lying on it, as the painters do
      const hz = hazeAt(depth[i], bayer(x, y));
      if (hz > 0.004) c = mix(c, S.haze, hz);
      const other = (j) => j >= 0 && hit[j] === HIT.PARCEL && obj[j] !== job.id && obj[j] !== 0;
      if (other(i - W) || (x > 0 && other(i - 1))) c = shade(c, -0.14);
      if (shadow[i] === SHADE.CAST) c = S.snow ? mix(c, S.shadow, 0.34) : tone(c, -0.62);
    }
    truth[i] = c;
    scene.landNow[i] = scene.grade ? scene.grade(c, i) : c;
    stage.landAt(i);
  }
  const workRange = (w, u, va, vb) => {
    if (!job || w !== job) return;
    const k = Math.floor((u - job.u0) / job.rw);
    const b = job.buckets[k];
    if (!b) return;
    let lo = 0;
    let hi = b.length;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (b[m].v < va - 0.5) lo = m + 1;
      else hi = m;
    }
    for (let n = lo; n < b.length && b[n].v <= vb + 0.5; n++) {
      if (b[n].done) continue;
      b[n].done = true;
      recolour(b[n].i, b[n].u, b[n].v);
    }
  };
  actors.tractor.onWork = workRange;
  function tractor(id, t, still) {
    const plan = planJob(id);
    if (!plan) return { said: "" };
    job = plan;
    const seconds = actors.sendTractor(job, t);
    if (still) {
      for (const b of job.buckets) for (const p of b) if (!p.done) {
        p.done = true;
        recolour(p.i, p.u, p.v);
      }
      actors.tractor.t0 = t - seconds - 1;
    }
    return { said: L(`The tractor drives out by the field roads to the {parcel} and works it, row by row: ${job.what}.`, `Der Traktor fährt über die Feldwege {parcel} und arbeitet dort Reihe um Reihe: ${job.what}.`) };
  }

  // ── a bracket round what has the focus or the pointer
  let marked = null; // [x0, y0, x1, y1]
  function drawMark() {
    if (!marked) return;
    const [x0, y0, x1, y1] = marked;
    const arm = Math.max(3, Math.min(6, R((x1 - x0) / 5)));
    const corner = (x, y, sx, sy) => {
      for (let k = 0; k < arm; k++) {
        put(x + k * sx, y, GOLD);
        put(x, y + k * sy, GOLD);
        put(x + k * sx, y - sy, INK);
        put(x - sx, y + k * sy, INK);
      }
    };
    corner(x0, y0, 1, 1);
    corner(x1, y0, -1, 1);
    corner(x0, y1, 1, -1);
    corner(x1, y1, -1, -1);
  }

  return {
    pass(t, r) {
      rect = r;
      air = null;
      drawRings(t);
      air = scene.air();
      drawFalling(t);
      drawDrone(t);
    },
    markPass(t, r) {
      rect = r;
      air = null;
      drawMark();
    },
    shake,
    bell,
    drone,
    tractor,
    mark: (box) => (marked = box),
    get collected() {
      return collected;
    },
    set collected(n) {
      collected = n;
    },
  };
}

// ── The systems in care, one to a tree of the orchard on the Rain's crest (all of them fictional)
const SYSTEMS = [
  [2003, "order book of a cider press", 2022, "Jan"],
  [2009, "milk-quality log of a dairy co-op", 2023, "Jan"],
  [2001, "bookings of a riding school", 2020, "Feb"],
  [2012, "payroll of a joinery", 2024, "Jan"],
  [1998, "cutting lists of a sawmill", 2019, "Feb"],
  [2015, "meter readings of a water co-op", 2025, "Jan"],
  [2004, "stock list of a seed merchant", 2018, "Feb"],
  [2017, "delivery rounds of a bakery", 2025, "Jan"],
  [2008, "loans of a village library", 2022, "Feb"],
  [2013, "orders of a cheese dairy", 2023, "Jan"],
  [2000, "herd book of a goat breeders' club", 2021, "Jan"],
  [2006, "grant register of a foundation", 2024, "Jan"],
  [2010, "job sheets of a roofer", 2024, "Feb"],
  [2016, "rota of a care home's kitchen", 2025, "Jan"],
  [2005, "members' list of a brass band", 2020, "Jan"],
  [2014, "invoices of a stonemason", 2023, "Feb"],
  [2007, "timetables of a school bus firm", 2022, "Jan"],
  [2019, "bookings of a holiday flat", 2025, "Feb"],
  [2011, "parts catalogue of a farm-machinery dealer", 2021, "Feb"],
  [2002, "orders of a printer", 2019, "Jan"],
  [2018, "harvest log of a fruit farm", 2024, "Jan"],
  [1999, "accounts of a village shop", 2021, "Feb"],
];
const SYSTEMS_DE = [
  "Auftragsbuch einer Mosterei",
  "Milchqualitätsprotokoll einer Käsereigenossenschaft",
  "Reitstunden einer Reitschule",
  "Lohnbuchhaltung einer Schreinerei",
  "Zuschnittlisten einer Sägerei",
  "Zählerstände einer Wassergenossenschaft",
  "Lagerliste einer Samenhandlung",
  "Lieferrunden einer Bäckerei",
  "Ausleihen einer Dorfbibliothek",
  "Bestellungen einer Käserei",
  "Herdebuch eines Ziegenzuchtvereins",
  "Beitragsregister einer Stiftung",
  "Arbeitsrapporte eines Dachdeckers",
  "Dienstplan der Küche eines Altersheims",
  "Mitgliederliste einer Musikgesellschaft",
  "Rechnungen eines Steinmetzen",
  "Fahrpläne eines Schulbusbetriebs",
  "Buchungen einer Ferienwohnung",
  "Ersatzteilkatalog eines Landmaschinenhändlers",
  "Aufträge einer Druckerei",
  "Erntejournal eines Obstbetriebs",
  "Buchhaltung eines Dorfladens",
];
export function systemOf(tree, k) {
  const [planted, what, grafted, month] = SYSTEMS[k % SYSTEMS.length];
  if (DE) return `Gepflanzt ${planted} · ${SYSTEMS_DE[k % SYSTEMS.length]} · veredelt ${grafted} · geschnitten ${month === "Jan" ? "Jan." : "Feb."} 2026`;
  return `Planted ${planted} · ${what} · grafted ${grafted} · pruned ${month} 2026`;
}
