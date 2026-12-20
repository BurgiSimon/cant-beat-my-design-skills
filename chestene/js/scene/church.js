import { P, hex, mix } from "./color.js";
import { FLAG, Layer, SHADE } from "./layer.js";
import { HIT, ROOSTS, SPOTS, WINDOWS, hotspot } from "./marks.js";
import { hash2 } from "./noise.js";
import { CHURCH, H, W, at, clamp, scaleAt, viewV } from "./geometry.js";
import { building, framer } from "./houses.js";
import { lambert, sun as sunDir, tone, toneAt, wallTone } from "./light.js";
import { treeThing } from "./village.js";
import { S, hazeAt } from "./season.js";

// St. Urs und Viktor, straight behind the pitch and drawn more than twice its size, the clear middle of the village.
// The drone sees the long north-east flank of the nave, butter-yellow with white pilaster strips and tall round-headed
// windows, turned a little to the sun, under a steep red roof; the transept's short arm stands out of the middle of it,
// its gable to the drone, so the roofs make a cross; at the left end the lower choir, a three-sided apse under its own
// half-cone of tiles; and in front of it all the tower at the north corner, nearest the drone: yellow with white
// quoins, the louvred belfry and the clock (at the afternoon's hour), the cornice, the green onion with its lantern,
// the small onion and the gold cross. The tower's shadow falls to the left across the choir's roof. The curved
// Baroque front faces away, but its crown rises over the far end of the roof; the cemetery lies behind.
//
// The top of the tower is also copied into a sprite of its own (towerSprite), drawn over the life and the fog.

const GC = 2.2; // the church is drawn this many times larger than life
const A = 20; // the nave's long side against the line across the view: its right end, the front, the farther

const NAVE = { u: CHURCH.u, v: CHURCH.v, L: 34, S: 14, a: A, g: GC };
const BUTTER = P.butter;
const CA = Math.cos((A * Math.PI) / 180);
const SA = Math.sin((A * Math.PI) / 180);

/** A map point in the nave's own frame (metres along it, across it), for placing the other parts. */
function local(X, Y) {
  return { u: CHURCH.u + (X * CA - Y * SA) * GC, v: CHURCH.v + (X * SA + Y * CA) * GC };
}
/** A normal in the nave's frame, on the map. */
const nrm = (nx, ny) => [nx * CA - ny * SA, nx * SA + ny * CA];

const TOWER = { X: -13, Y: -10.6, side: 6.6, shaft: 33 }; // in the nave's frame, metres
const TRANSEPT = { X: 4, S: 10, out: 6 }; // its middle along the nave, its width, how far its arm stands out
const APSE = { X: -17, R: 6.2, H: 9.5 }; // the choir: where it starts, its radius, its walls' height
const CLOCK = { spring: [17, 10], summer: [17, 40], autumn: [16, 45], winter: [15, 30] };

/**
 * A tall round-headed window on a wall: a white surround, the glass with its round head (the top corners cut, a
 * keystone over it), a fleck of sky in it, and a lighter sill.
 */
function archWindow(L, proj, X, Y, z0, z1, w, t, haze, along = [1, 0]) {
  const [xa, ya] = proj(X - (along[0] * w) / 2, Y - (along[1] * w) / 2, z0);
  const [xb] = proj(X + (along[0] * w) / 2, Y + (along[1] * w) / 2, z0);
  const [, yt] = proj(X, Y, z1);
  const x0 = Math.round(Math.min(xa, xb));
  const x1 = Math.max(x0 + 1, Math.round(Math.max(xa, xb)));
  const y0 = Math.round(yt);
  const y1 = Math.round(ya);
  const z = (c) => (haze > 0 ? mix(c, S.haze, haze) : c);
  const trim = z(toneAt(P.trim[3], t + 0.25, x0, y0));
  const wall = z(toneAt(BUTTER[3], t, x0, y0));
  L.rect(x0 - 1, y0, x1 - x0 + 3, y1 - y0 + 1, trim);
  L.rect(x0, y0 + 1, x1 - x0 + 1, Math.max(1, y1 - y0 - 1), z(P.glass));
  // the round head: the surround's and the glass's top corners cut away
  L.px(x0 - 1, y0, wall);
  L.px(x1 + 1, y0, wall);
  L.px(x0, y0 + 1, trim);
  L.px(x1, y0 + 1, trim);
  L.px((x0 + x1) >> 1, y0 - 1, trim); // the keystone
  L.px(x1, y0 + 3, z(P.glassSky));
  L.hline(x0 - 1, x1 + 1, y1, z(toneAt(P.trim[4], t + 0.45, x0, y1))); // the sill
  WINDOWS.push({ x: x0, y: y0 + 1, w: x1 - x0 + 1, h: y1 - y0 - 1, d: L.g ? L.g.s.depth : 0 });
}

/**
 * An onion roof, lit on the upper right: half-widths (px) row by row from its foot upwards. Darker in the waist, lighter
 * on the bulb's upper third, a fleck of light on its upper right.
 */
function onion(L, cx, foot, halves, z, ramp) {
  const widest = halves.indexOf(Math.max(...halves));
  for (let i = 0; i < halves.length; i++) {
    const y = foot - i;
    const hw = halves[i];
    if (hw <= 0) continue;
    const x0 = Math.round(cx - hw);
    const x1 = Math.round(cx + hw) - 1;
    const waist = i < widest && hw < halves[widest] * 0.75 ? -1 : 0; // the concave foot, in its own shade
    const upper = i > widest && i < widest + (halves.length - widest) * 0.5 ? 1 : 0; // the bulb's shoulder, to the sky
    for (let x = x0; x <= x1; x++) {
      const k = (x + 0.5 - cx) / hw; // -1 the left edge, 1 the right
      let t = (k > 0.6 ? 3 : k > 0.1 ? 4 : k > -0.35 ? 3 : k > -0.7 ? 2 : 1) + waist + upper;
      if (x === x0) t = Math.min(t, 1);
      let c = ramp[clamp(t, 0, ramp.length - 1)];
      if (S.snow && i > 1 && i < halves.length * 0.6 && k > -0.4 && upper) c = P.snow[k > 0.2 ? 4 : 3];
      L.px(x, y, z(c));
    }
  }
  // the gleam on the bulb's upper right
  const gi = Math.min(halves.length - 1, widest + 2);
  if (halves[gi] > 2) L.px(Math.round(cx + halves[gi] * 0.35), foot - gi, z(ramp[ramp.length - 1]));
}

/** Scale a profile given in metres (half-widths, one per row of `rowM` metres) to pixels. */
function profile(halvesM, s, rowM) {
  const rows = Math.max(2, Math.round(halvesM.length * rowM * s));
  const out = [];
  for (let i = 0; i < rows; i++) {
    const f = (i / rows) * (halvesM.length - 1);
    const a = Math.floor(f);
    const b = Math.min(halvesM.length - 1, a + 1);
    out.push((halvesM[a] + (halvesM[b] - halvesM[a]) * (f - a)) * s);
  }
  return out;
}

/** A face of a box (the tower), as the drone sees it: whether it looks towards the drone. */
function facing(proj, pts) {
  const scr = pts.map(([X, Y, Z]) => proj(X, Y, Z));
  let a = 0;
  for (let i = 0; i < scr.length; i++) {
    const [x0, y0] = scr[i];
    const [x1, y1] = scr[(i + 1) % scr.length];
    a += x0 * y1 - x1 * y0;
  }
  return a < -0.05;
}

/** The tower: the shaft with its quoins, belfry and clock, the cornice, the onion, the lantern and the cross. */
function paintTower(L) {
  const p = local(TOWER.X, TOWER.Y);
  const spec = { u: p.u, v: p.v, L: TOWER.side, S: TOWER.side, a: A, g: GC, wallH: TOWER.shaft, roof: "flat", wall: BUTTER, tiles: P.trim, windows: 0, seed: 501, hit: HIT.TOWER, obj: 1 };
  const w = viewV(p.u, p.v);
  const haze = hazeAt(w);
  const z = (c) => (haze > 0 ? mix(c, S.haze, haze) : c);
  L.stamp({ depth: Math.round(w), foot: Math.round(at(p.u, p.v).y), flags: FLAG.WALL, hit: HIT.TOWER, obj: 1 });
  building(L, spec);
  const proj = framer(spec);
  const h = TOWER.side / 2;
  const sh = TOWER.shaft;
  const s = scaleAt(p.u, p.v) * GC;
  // the faces the drone sees, each with its light
  const faces = [
    { n: [0, -1], at: (a, zz) => proj(a, -h, zz), pts: [[-h, -h, 0], [h, -h, 0], [h, -h, sh]] },
    { n: [-1, 0], at: (a, zz) => proj(-h, -a, zz), pts: [[-h, h, 0], [-h, -h, 0], [-h, -h, sh]] },
    { n: [1, 0], at: (a, zz) => proj(h, a, zz), pts: [[h, -h, 0], [h, h, 0], [h, h, sh]] },
  ].filter((f) => facing(proj, f.pts));
  for (const f of faces) f.t = wallTone(...nrm(...f.n));
  // the white quoins on the outer corners, long and short blocks, lit where the sun is on them
  const corners = [[-h, -h], [h, -h], [-h, h], [h, h]].filter(([X, Y]) => faces.some((f) => (f.n[0] && Math.sign(X) === f.n[0]) || (f.n[1] && Math.sign(Y) === f.n[1])));
  for (const [X, Y] of corners) {
    const lit = faces.some((f) => f.t > 0.3 && ((f.n[0] && Math.sign(X) === f.n[0]) || (f.n[1] && Math.sign(Y) === f.n[1])));
    const [bx, by] = proj(X, Y, 0.3);
    const [, ty] = proj(X, Y, sh - 0.3);
    for (let y = Math.round(ty); y <= Math.round(by) - 1; y++) {
      const k = (Math.round(by) - y) % 5; // a joint every few rows
      if (k === 0) continue;
      L.px(Math.round(bx), y, z(P.trim[lit ? 4 : 2]));
    }
  }
  // a slit window low down, the belfry's round-arched louvred openings
  for (const f of faces) {
    const [bx0, by0] = f.at(-1.2, sh - 8.6);
    const [bx1] = f.at(1.2, sh - 8.6);
    const [, byt] = f.at(0, sh - 4.4);
    const x0 = Math.round(Math.min(bx0, bx1));
    const x1 = Math.round(Math.max(bx0, bx1));
    if (x1 - x0 < 1) continue;
    const yt = Math.round(byt);
    const yb = Math.round(by0);
    L.rect(x0 - 1, yt, x1 - x0 + 3, yb - yt + 1, z(toneAt(P.trim[3], f.t + 0.2, x0, yt)));
    L.rect(x0, yt + 1, x1 - x0 + 1, yb - yt - 1, z(P.darkbrown[0]));
    for (let yy = yt + 2; yy < yb - 1; yy += 2) L.hline(x0, x1, yy, z(P.woodGrey[f.t > 0 ? 3 : 2]));
    L.px(x0, yt + 1, z(toneAt(P.trim[3], f.t + 0.2, x0, yt)));
    L.px(x1, yt + 1, z(toneAt(P.trim[3], f.t + 0.2, x0, yt)));
    const [sx0, sy0] = f.at(0, sh * 0.42);
    L.vline(Math.round(sx0), Math.round(sy0) - Math.max(2, Math.round(2.4 * s)), Math.round(sy0), z(P.glass));
  }
  // the clock, on the face to the drone, under the cornice: a white face, a gold rim, the afternoon's hands
  const [cx0, cy0] = proj(0, -h, sh - 2.4);
  const cx = Math.round(cx0);
  const cy = Math.round(cy0);
  const r = Math.max(3.5, 1.5 * s);
  L.ellipse(cx + 0.5, cy + 0.5, r + 0.9, r + 0.9, z(P.goldDark));
  L.ellipse(cx + 0.5, cy + 0.5, r, r, z(P.trim[4]));
  const [hh, mm] = CLOCK[S.key] || CLOCK.autumn;
  const hand = (turns, len) => {
    const a = turns * Math.PI * 2;
    const dx = Math.sin(a);
    const dy = -Math.cos(a);
    for (let k = 1; k <= len; k++) L.px(cx + Math.round(dx * k), cy + Math.round(dy * k), z(P.ink));
  };
  hand(mm / 60, Math.max(3, Math.round(r - 0.6)));
  hand(((hh % 12) + mm / 60) / 12, Math.max(2, Math.round(r - 1.8)));
  L.px(cx, cy, z(P.ink));
  // the cornice: a white band, overhanging, its shadow under it
  const top = [[-h - 0.5, h + 0.5], [-h - 0.5, -h - 0.5], [h + 0.5, -h - 0.5], [h + 0.5, h + 0.5]].map(([X, Y]) => proj(X, Y, sh));
  for (let k = 0; k < 3; k++) {
    const [a, b] = [top[k], top[k + 1]];
    const f = k === 0 ? -1 : k === 1 ? 0 : 1;
    L.line(a[0], a[1], b[0], b[1], z(P.trim[f > 0 ? 4 : f < 0 ? 2 : 3]));
    L.line(a[0], a[1] - 1, b[0], b[1] - 1, z(P.trim[f > 0 ? 4 : 3]));
    L.line(a[0], a[1] + 1, b[0], b[1] + 1, z(toneAt(BUTTER[1], -0.4, 0, 0)));
  }
  // the onion: a bell-cast foot, a waist, the bulb, the lantern, a small onion, the spike and the gold cross
  const [ox, oy] = proj(0, 0, sh);
  const foot = Math.round(oy - 1);
  const ramp = P.verdigris;
  L.stamp({ flags: FLAG.UP | FLAG.WET });
  const bulb = profile([3.7, 3.1, 2.6, 2.8, 3.5, 4.2, 4.5, 4.4, 3.9, 3.1, 2.1, 1.3, 0.8, 0.6], s, 0.62);
  onion(L, ox, foot, bulb, z, ramp);
  let y = foot - bulb.length;
  const lw = Math.max(1.5, 1.05 * s);
  const lh = Math.max(4, Math.round(2.4 * s));
  L.stamp({ flags: FLAG.WALL });
  // the lantern: white posts and an open arch, the sky's green-grey through it
  const lx0 = Math.round(ox - lw);
  const lx1 = lx0 + Math.max(3, Math.round(lw * 2)) - 1;
  L.rect(lx0, y - lh + 1, lx1 - lx0 + 1, lh, z(P.trim[3]));
  L.vline(lx1, y - lh + 1, y, z(P.trim[4]));
  L.vline((lx0 + lx1) >> 1, y - lh + 3, y - 1, z(ramp[0]));
  L.hline(lx0, lx1, y, z(P.trim[2]));
  y -= lh;
  L.stamp({ flags: FLAG.UP | FLAG.WET });
  const small = profile([1.6, 1.9, 1.8, 1.4, 0.9, 0.5], s, 0.55);
  onion(L, ox, y, small, z, ramp);
  y -= small.length;
  const spike = Math.max(4, Math.round(2.6 * s));
  L.vline(Math.round(ox) - 1, y - spike, y, z(P.goldDark));
  L.vline(Math.round(ox), y - spike, y - 2, z(P.gold));
  const crossY = y - spike + 1;
  L.hline(Math.round(ox) - 2, Math.round(ox) + 1, crossY + 1, z(P.gold));
  return { x: ox, top: y - spike, cornice: Math.round(oy), clock: { x: cx, y: cy }, bell: { x: ox, y: Math.round(proj(0, -h, sh - 6.5)[1]) }, cross: { x: Math.round(ox) - 1, y: y - spike } };
}

/** The curved Baroque front at the nave's far end, seen from behind: its crown and volutes rise over the roof. */
function front(L, proj, haze) {
  const z = (c) => (haze > 0 ? mix(c, S.haze, haze) : c);
  const X = 17.3;
  // the outline across the front (Y from one corner to the other) and its height (m)
  const prof = [[-7, 11], [-6.4, 13], [-5.2, 13.8], [-4.4, 15.6], [-3.4, 17.6], [-2.6, 18.8], [-2.2, 20.6], [-1.4, 22.2], [0, 23], [1.4, 22.2], [2.2, 20.6], [2.6, 18.8], [3.4, 17.6], [4.4, 15.6], [5.2, 13.8], [6.4, 13], [7, 11]];
  const pts = [proj(X, 7, 0), ...prof.slice().reverse().map(([Y, Z]) => proj(X, Y, Z)), proj(X, -7, 0)];
  L.poly(pts, (x, y) => z(toneAt(BUTTER[2], -0.35, x, y)));
  for (let i = 0; i + 1 < prof.length; i++) {
    const [a, b] = [proj(X, ...prof[i]), proj(X, ...prof[i + 1])];
    L.line(a[0], a[1], b[0], b[1], z(toneAt(P.trim[4], prof[i][0] > 0 ? 0.3 : -0.1, 0, 0)));
  }
  const [cx, cy] = proj(X, 0, 23);
  L.vline(Math.round(cx), Math.round(cy) - 4, Math.round(cy) - 1, z(P.goldDark));
  L.hline(Math.round(cx) - 1, Math.round(cx) + 1, Math.round(cy) - 3, z(P.gold));
}

/**
 * The choir: a three-sided apse on the nave's left end, its walls with a tall window each and white strips at the
 * corners, under a half-cone of tiles that runs up to the nave's gable.
 */
function apse(L, projN, haze, w) {
  const z = (c) => (haze > 0 ? mix(c, S.haze, haze) : c);
  const { X: X0, R, H: Hw } = APSE;
  const ang = [90, 150, 210, 270].map((d) => (d * Math.PI) / 180);
  const pt = (a, r = R) => [X0 + Math.cos(a) * r, Math.sin(a) * r];
  const apex = [X0, 0, Hw + R * 0.95];
  L.stamp({ depth: Math.round(w - 16 * GC), foot: Math.round(projN(X0 - R, 0, 0)[1]), flags: FLAG.WALL, hit: HIT.CHURCH, obj: 3 });
  const faces = [];
  for (let k = 0; k < 3; k++) {
    const [a, b] = [pt(ang[k]), pt(ang[k + 1])];
    const mid = (ang[k] + ang[k + 1]) / 2;
    const n = nrm(Math.cos(mid), Math.sin(mid));
    const scr = [[...a, 0], [...b, 0], [...b, Hw], [...a, Hw]].map(([X, Y, Z]) => projN(X, Y, Z));
    if (!facing(projN, [[...a, 0], [...b, 0], [...b, Hw]])) continue;
    const t = wallTone(n[0], n[1]);
    faces.push({ a, b, t, mid });
    L.poly(scr, (x, y) => z(toneAt(BUTTER[3], t, x, y)));
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    archWindow(L, projN, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 2.6, 7.6, 1.5, t, haze, [(b[0] - a[0]) / len, (b[1] - a[1]) / len]);
    for (const c of [a, b]) {
      const [p0, p1] = [projN(c[0], c[1], 0), projN(c[0], c[1], Hw)];
      L.line(p0[0], p0[1] - 1, p1[0], p1[1], z(toneAt(P.trim[3], t + 0.3, 0, 0)));
    }
    L.line(scr[2][0], scr[2][1] + 1, scr[3][0], scr[3][1] + 1, z(toneAt(BUTTER[1], t - 0.6, 0, 0))); // the eave's shadow
  }
  // the half-cone: one slope over each face, lit by its own tilt
  L.stamp({ flags: FLAG.UP | FLAG.WET });
  for (const f of faces) {
    const ov = 0.7;
    const e0 = [X0 + (f.a[0] - X0) * (1 + ov / R), f.a[1] * (1 + ov / R), Hw - 0.4];
    const e1 = [X0 + (f.b[0] - X0) * (1 + ov / R), f.b[1] * (1 + ov / R), Hw - 0.4];
    const n = nrm(Math.cos(f.mid), Math.sin(f.mid));
    const lam = lambert(n[0] * 0.7, n[1] * 0.7, 0.72);
    const t = clamp((lam - 1) * 0.75, -1, 1);
    const scr = [e0, e1, apex].map(([X, Y, Z]) => projN(X, Y, Z));
    const ramp = S.snow ? P.snow : P.redbrown;
    L.poly(scr, (x, y) => z(toneAt(ramp[2], t + (y % 3 === 0 && !S.snow ? -0.1 : 0), x, y)));
    L.line(scr[0][0], scr[0][1], scr[1][0], scr[1][1], z(toneAt(S.snow ? P.snow[1] : P.redbrown[1], t - 0.4, 0, 0)));
  }
  for (const f of faces) {
    const [p0, p1] = [projN(f.a[0], f.a[1], Hw - 0.2), projN(...apex)];
    L.line(p0[0], p0[1], p1[0], p1[1], z((S.snow ? P.snow : P.redbrown)[4]));
  }
}

/**
 * The transept's roof where it runs back from the arm into the nave's: its slope towards the choir (the other looks
 * away from the drone), its ridge in the light back to where it meets the nave's roof, and the valley between the two.
 */
function transeptRoof(L, projN, haze) {
  const z = (c) => (haze > 0 ? mix(c, S.haze, haze) : c);
  const pitch = Math.tan((52 * Math.PI) / 180);
  const W0 = TRANSEPT.S / 2 + 0.7;
  const He = 12 - pitch * 0.7;
  const Hr = 12 + pitch * (TRANSEPT.S / 2); // the transept's ridge
  const naveHr = 12 + pitch * 7;
  const meet = -7.7 * ((naveHr - Hr) / (naveHr - He)); // where its ridge runs into the nave's roof (Y, nave frame)
  const X = TRANSEPT.X;
  const front = -7 - TRANSEPT.out - 0.7;
  const n = nrm(-pitch, 0);
  const t = clamp((lambert(n[0], n[1], 1) - 1) * 0.75, -1, 1);
  const ramp = S.snow ? P.snow : P.redbrown;
  const how = (c, k) => (S.snow ? toneAt(c, k, 0, 0) : mix(mix(c, hex("#3a2226"), Math.max(0, -k) * 0.42), S.shadow, Math.max(0, -k) * 0.14));
  const pts = [[X - W0, front, He], [X, front, Hr], [X, meet, Hr], [X - W0, -7.7, He]].map(([a, b, c]) => projN(a, b, c));
  L.stamp({ flags: FLAG.UP | FLAG.WET, hit: HIT.CHURCH, obj: 2 });
  L.poly(pts, (x, y) => z(how(ramp[2], t + (y % 3 === 0 && !S.snow ? -0.12 : 0))));
  const valley = [projN(X - W0, -7.7, He), projN(X, meet, Hr)];
  L.line(valley[0][0], valley[0][1], valley[1][0], valley[1][1], z(S.snow ? P.snow[0] : hex("#5e3a33")));
  const ridge = [projN(X, front, Hr), projN(X, meet, Hr)];
  L.line(ridge[0][0], ridge[0][1], ridge[1][0], ridge[1][1], z(S.snow ? P.snow[4] : hex("#c99575")));
  L.line(pts[0][0], pts[0][1], pts[1][0], pts[1][1], z(how(ramp[2], t - 0.45))); // the verge over the gable
}

/** The church and its tower, the cemetery and its trees, as things. */
export function churchThings() {
  const things = [];
  const w = viewV(CHURCH.u, CHURCH.v);
  // the cemetery behind and to the right: graves in rows on the lawn, gravel walks, a low white wall
  things.push({ d: w + 60, kind: "cemetery", draw: (L) => cemetery(L) });
  const nave = { ...NAVE, wallH: 12, roof: "gable", pitch: 52, ov: 0.7, wall: BUTTER, tiles: P.redbrown, windows: 0, seed: 401, hit: HIT.CHURCH, obj: 1 };
  const tr = local(TRANSEPT.X, -7 - TRANSEPT.out / 2); // the arm, out from the nave's wall to its gable
  const transept = { u: tr.u, v: tr.v, L: TRANSEPT.out, S: TRANSEPT.S, a: A + 90, g: GC, wallH: 12, roof: "gable", pitch: 52, ov: 0.7, wall: BUTTER, tiles: P.redbrown, windows: 0, seed: 402, hit: HIT.CHURCH, obj: 2 };
  things.push({
    d: w - 7 * GC,
    kind: "church",
    shape: { u: CHURCH.u, v: CHURCH.v, L: 40, S: 14, a: A, h: 18, g: GC },
    draw: (L) => {
      const projN = framer(nave);
      const haze = hazeAt(w);
      const z = (c) => (haze > 0 ? mix(c, S.haze, haze) : c);
      L.stamp({ depth: Math.round(w + 17 * GC), foot: Math.round(projN(17, 0, 0)[1]), flags: FLAG.WALL, hit: HIT.CHURCH, obj: 1 });
      front(L, projN, haze);
      building(L, nave);
      const tFlank = wallTone(...nrm(0, -1));
      L.stamp({ depth: Math.round(w - 7 * GC), foot: Math.round(projN(0, -7, 0)[1]), flags: FLAG.WALL, hit: HIT.CHURCH, obj: 1 });
      // the flank: white pilaster strips between the bays, the cornice, and the tall round-headed windows
      for (const X of [-17, -9, -1.2, 9.2, 13.6, 17]) {
        const [a, b] = [projN(X, -7, 0.4), projN(X, -7, 12)];
        L.line(a[0], a[1], b[0], b[1], z(toneAt(P.trim[3], tFlank + 0.3, 0, 0)));
      }
      const [k0, k1] = [projN(-17, -7.2, 12), projN(17, -7.2, 12)];
      L.line(k0[0], k0[1], k1[0], k1[1], z(toneAt(P.trim[4], tFlank + 0.4, 0, 0)));
      for (const X of [-12.8, -5, 11.4, 15.3]) archWindow(L, projN, X, -7, 3, 10, 1.9, tFlank, haze);
      // the choir's apse on the left end, then the transept's arm, its gable to the drone with a tall window
      apse(L, projN, haze, w);
      building(L, transept);
      transeptRoof(L, projN, haze);
      const projT = framer(transept);
      const tEnd = wallTone(...nrm(0, -1));
      L.stamp({ depth: Math.round(w - 11 * GC), flags: FLAG.WALL, hit: HIT.CHURCH, obj: 2 });
      const endX = -transept.L / 2;
      archWindow(L, projT, endX, 0, 3, 10.4, 2.3, tEnd, haze, [0, 1]);
      const [ox, oy] = projT(endX, 0, 14.2);
      L.ellipse(ox, oy, 1.6, 1.6, z(toneAt(P.trim[4], 0.2, 0, 0)));
      L.px(Math.round(ox) - 1, Math.round(oy) - 1, z(P.glass));
      for (const Y of [-TRANSEPT.S / 2, TRANSEPT.S / 2]) {
        const [a, b] = [projT(endX, Y, 0.4), projT(endX, Y, 12)];
        L.line(a[0], a[1], b[0], b[1], z(toneAt(P.trim[3], tEnd + 0.3, 0, 0)));
      }
      // the ridge lantern: a small dark onion on the nave's ridge, over the far end
      const [lx, ly] = projN(11, 0, 21);
      L.stamp({ depth: Math.round(w), flags: FLAG.WALL, hit: HIT.CHURCH, obj: 1 });
      L.rect(Math.round(lx) - 1, Math.round(ly) - 3, 3, 3, z(P.trim[2]));
      L.px(Math.round(lx) + 1, Math.round(ly) - 3, z(P.trim[4]));
      onion(L, lx + 0.5, Math.round(ly) - 4, [2.5, 2.5, 2, 1.5, 1], z, P.copperDark);
      L.vline(Math.round(lx), Math.round(ly) - 11, Math.round(ly) - 9, z(P.goldDark));
      ROOSTS.push([Math.round(projN(-17, 0, 21)[0]), Math.round(projN(-17, 0, 21)[1]), Math.round(projN(17, 0, 21)[0])]);
      SPOTS.lantern = { x: Math.round(lx), y: Math.round(ly) - 11 };
      const box = [projN(APSE.X - APSE.R, 0, 0)[0] - 2, projN(0, 0, 21)[1] - 4, projN(17, 7, 0)[0], projN(TRANSEPT.X, -7 - TRANSEPT.out, 0)[1]].map(Math.round);
      SPOTS.church = { x: Math.round(projN(0, -7, 0)[0]), y: Math.round(projN(0, -7, 0)[1]), d: Math.round(w), box };
      hotspot("church", HIT.CHURCH, "St. Urs und Viktor", box, { x: Math.round(projN(0, -7, 6)[0]), y: Math.round(projN(0, -7, 6)[1]) });
    },
  });
  // the tower, in front of the nave's left end; its shadow first, across the roofs to its left
  const tp = local(TOWER.X, TOWER.Y);
  things.push({
    d: viewV(tp.u, tp.v) - (TOWER.side / 2) * GC,
    kind: "tower",
    shape: { u: tp.u, v: tp.v, L: TOWER.side, S: TOWER.side, a: A, h: TOWER.shaft + 10, g: GC },
    draw: (L) => {
      towerShadow(L, tp);
      const m = paintTower(L);
      SPOTS.tower = { x: Math.round(m.x), top: m.top, d: Math.round(viewV(tp.u, tp.v)), clock: m.clock, bell: m.bell, pivot: { x: Math.round(m.x), y: m.cornice + 20 }, cross: m.cross, cornice: m.cornice };
      ROOSTS.push([Math.round(m.x) - 6, m.cornice - 1, Math.round(m.x) + 6]);
      hotspot("tower", HIT.TOWER, "The tower of St. Urs und Viktor", [Math.round(m.x) - 9, m.top, Math.round(m.x) + 9, Math.round(at(tp.u, tp.v).y)], { x: Math.round(m.clock.x), y: Math.round(m.clock.y) });
      hotspot("bell", HIT.TOWER, "The bell", [Math.round(m.x) - 6, m.bell.y - 6, Math.round(m.x) + 6, m.bell.y + 4], m.bell);
      hotspot("clock", HIT.TOWER, "The clock", [Math.round(m.clock.x) - 4, Math.round(m.clock.y) - 4, Math.round(m.clock.x) + 4, Math.round(m.clock.y) + 4], m.clock);
    },
  });
  // a lime by the churchyard gate, and thujas along the wall
  things.push(treeThing(CHURCH.u + 52, CHURCH.v - 20, 5.5, "plane", 2900, "churchyard", { hit: HIT.CHURCH }));
  for (const [du, dv] of [[44, 18], [50, 30], [-66, 10]]) things.push(treeThing(CHURCH.u + du, CHURCH.v + dv, 1.8, "thuja", 2901 + Math.abs(du), "churchyard", { hit: HIT.CHURCH }));
  return things;
}

/**
 * The tower's shadow on the church's walls and roofs to its left: the sun is low on the right, so it falls left and a
 * little down, a band as wide as the tower, on whatever of the church is already painted there.
 */
function towerShadow(L, tp) {
  const sun = sunDir();
  const s = scaleAt(tp.u, tp.v) * GC;
  const foot = at(tp.u, tp.v);
  const wide = Math.round(TOWER.side * s);
  const top = Math.round(foot.y - TOWER.shaft * s);
  const drop = sun.z / Math.max(0.2, Math.abs(sun.u)); // rows down per column to the left
  const g = L.g;
  for (let dx = 1; dx < wide * 3.2; dx++) {
    const x = Math.round(foot.x - wide * 0.5 - dx);
    for (let y = Math.round(top + dx * drop); y < foot.y; y++) {
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const i = y * W + x;
      if (g.hit[i] !== HIT.CHURCH || g.shadow[i] || g.obj[i] > 3) continue;
      if (y > top + dx * drop + wide * 1.6) break;
      L.d[i] = tone(L.d[i], -0.45);
      g.shadow[i] = SHADE.CAST;
    }
  }
}

/** The churchyard's ground: a lawn crossed by gravel walks, round the church and the graves behind it. */
export function churchyardGround(u, v, e, x, y, out) {
  const du = u - CHURCH.u;
  const dv = v - CHURCH.v;
  if (du < -62 || du > 68 || dv < -28 || dv > 76) return false;
  const walk = Math.abs(((dv + 300) % 9) - 4.5) > 3.9 || Math.abs(du - 40) < 1.2;
  out.c = S.snow ? P.snow[walk ? 3 : 4] : walk ? P.gravel[4] : S.meadow[hash2(x, y, 455) > 0.85 ? 3 : 4];
  out.hit = HIT.CHURCH;
  out.obj = 4;
  return true;
}

/** The cemetery's graves: small stones in rows, most with a dab of flowers (none under the snow). */
function cemetery(L) {
  for (let v = CHURCH.v + 18; v < CHURCH.v + 70; v += 4.5) {
    for (let u = CHURCH.u + 20; u < CHURCH.u + 62; u += 3) {
      if (hash2(Math.round(u), Math.round(v), 451) > 0.8) continue;
      const p = at(u, v);
      const d = viewV(u, v);
      L.stamp({ depth: Math.round(d), foot: Math.round(p.y), flags: FLAG.WALL, hit: HIT.CHURCH, obj: 4 });
      const hz = hazeAt(d);
      const z = (c) => mix(c, S.haze, hz);
      L.px(p.x, p.y - 1, z(P.stone[3]));
      L.px(p.x + 1, p.y - 1, z(P.stone[1]));
      if (S.snow) L.px(p.x, p.y - 2, z(P.snow[4]));
      else if (hash2(Math.round(u), Math.round(v), 452) > 0.4) L.px(p.x, p.y, z(hash2(Math.round(u), Math.round(v), 453) > 0.5 ? P.shutterRed[2] : hex("#e8c44a")));
    }
  }
}

/** The top of the tower again, on its own, for the sprite drawn over the life and the fog: its pixels in the land. */
export function towerSprite(land) {
  const t = SPOTS.tower;
  const x = t.x - 12;
  const y = t.top - 1;
  const h = t.cornice + 2 - y;
  const L = new Layer(25, h);
  for (let yy = 0; yy < h; yy++) {
    for (let xx = 0; xx < 25; xx++) {
      const i = (y + yy) * W + x + xx;
      if (land.g.hit[i] === HIT.TOWER) L.d[yy * 25 + xx] = land.d[i];
    }
  }
  return { L, x, y };
}
