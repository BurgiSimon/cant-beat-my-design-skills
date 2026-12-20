import { P, hex, mix } from "./color.js";
import { FLAG, Layer } from "./layer.js";
import { HIT, ROOSTS, SPOTS, WINDOWS, hotspot } from "./marks.js";
import { hash2 } from "./noise.js";
import { H, W, distAt } from "./geometry.js";
import { S, hazeAt } from "./season.js";
import { house } from "./houses.js";
import { tree } from "./trees.js";

// St. Urs und Viktor, the village church, right of the middle of the view and facing the drone. A broad butter-yellow
// front with white pilasters; over its cornice the curved Schweifgiebel with a round crown and a cross; behind it the
// long red-brown roof with a small dark onion lantern on the ridge. In front of the door a porch under a green onion,
// on the left corner a little green onion turret, on the right a round side chapel under a cone. The tower stands at
// the right rear: yellow, a louvred belfry, the clock under its cornice, a verdigris onion, a lantern, a gold cross.
// Around it all the churchyard inside a low white wall. Right of it the Pfarrhof, its gable shingled in red with
// ochre diamonds under a dark bell-curved roof, and the village fountain.
//
// The tower's top is also painted into a sprite of its own (towerSprite), drawn over the fog and the life.

const B = 450; // the church front stands on this row
const CX = 592; // the middle of the front
const TOWER = { x0: 620, x1: 638, top: 314 };

function setup(base) {
  const d = distAt(base);
  const haze = hazeAt(d);
  return { d, z: (c) => (haze > 0 ? mix(c, S.haze, haze) : c) };
}

/** An onion roof: half-widths from its foot upwards, lit on the left, a rib of light on each course. */
function onion(L, cx, foot, halves, z, ramp, dark = false) {
  for (let i = 0; i < halves.length; i++) {
    const y = foot - i;
    const hw = halves[i];
    if (hw <= 0) continue;
    const x0 = Math.round(cx - hw);
    const x1 = Math.round(cx + hw) - 1;
    for (let x = x0; x <= x1; x++) {
      const u = (x + 0.5 - cx) / hw; // -1 at the left edge, +1 at the right
      let t = u < -0.55 ? 3 : u < -0.1 ? 4 : u < 0.35 ? 3 : u < 0.7 ? 2 : 1;
      if (dark) t = Math.max(0, t - 2);
      if (S.snow && i > 1 && i < halves.length * 0.6 && u < 0.4 && !dark) t = 4;
      let c = ramp[Math.min(ramp.length - 1, t)];
      if (S.snow && i > 1 && i < halves.length * 0.6 && u < 0.2) c = P.snow[u < -0.3 ? 4 : 3];
      L.px(x, y, z(c));
    }
  }
}

/** A round-headed window: glass, a white surround, a fleck of sky in the top pane. */
function archWindow(L, x, top, w, h, z, d) {
  L.hline(x, x + w - 1, top, z(P.trim[3])); // the round head: the surround's top corners are left out
  L.rect(x - 1, top + 1, w + 2, h, z(P.trim[3]));
  L.rect(x, top + 1, w, h - 1, z(P.glass));
  if (w >= 3) L.px(x + 1, top + 2, z(P.glassSky));
  WINDOWS.push({ x, y: top + 1, w, h: h - 1, d: Math.round(d) });
}

/** The Schweifgiebel's half-width, row by row above the cornice. */
const GABLE = [
  [18, 428],
  [18, 426],
  [17.5, 424],
  [16, 422],
  [13, 420],
  [11, 418],
  [10.5, 416],
  [11, 414],
  [10.5, 412],
  [9.5, 410],
  [9, 409],
  [9, 404],
];
const CROWN = { cy: 404, r: 9 };

function gableHalf(y) {
  if (y >= CROWN.cy) {
    for (let i = 0; i < GABLE.length - 1; i++) {
      const [w0, y0] = GABLE[i];
      const [w1, y1] = GABLE[i + 1];
      if (y <= y0 && y >= y1) return w0 + ((w1 - w0) * (y0 - y)) / Math.max(1e-6, y0 - y1);
    }
    return 0;
  }
  const dy = CROWN.cy - y;
  return dy >= CROWN.r ? 0 : Math.sqrt(CROWN.r * CROWN.r - dy * dy);
}

/** The tower, from its foot behind the church to the cross. Painted into the land and again into the sprite. */
function paintTower(L, z, d, stamp = true) {
  const { x0, x1 } = TOWER;
  const cx = (x0 + x1 + 1) / 2;
  const foot = 444;
  const cornice = 362;
  if (stamp) L.stamp({ depth: Math.round(d), foot, flags: FLAG.WALL, hit: HIT.TOWER, obj: 2 });
  // the shaft: the front in the sun, a narrow left flank a little darker, white corner quoins
  L.rect(x0, cornice, x1 - x0 + 1, foot - cornice, (x, y) => z(hash2(x, y, 31) > 0.95 ? P.butter[2] : P.butter[3]));
  L.rect(x0 - 2, cornice + 1, 2, foot - cornice - 1, z(P.butter[2]));
  L.vline(x0, cornice, foot, z(P.trim[4]));
  L.vline(x1, cornice, foot, z(P.trim[2]));
  L.vline(x0 - 2, cornice + 1, foot, z(P.trim[3]));
  for (let y = cornice + 6; y < foot; y += 7) L.px(x1, y, z(P.trim[3])); // quoins
  // a slit window, and the belfry: a round-arched opening with its louvres
  L.rect(cx - 1, 410, 2, 5, z(P.glass));
  const bx = Math.round(cx) - 3;
  L.rect(bx - 1, 378, 8, 14, z(P.trim[3]));
  L.rect(bx, 379, 6, 13, z(P.darkbrown[0]));
  L.px(bx - 1, 378, z(P.butter[3]));
  L.px(bx + 6, 378, z(P.butter[3]));
  for (let y = 381; y < 391; y += 2) L.hline(bx, bx + 5, y, z(P.woodGrey[2]));
  // the clock under the cornice: a white face, gold hands at a quarter past twelve
  const ck = { x: Math.round(cx) - 0.5, y: 369.5 };
  L.ellipse(ck.x, ck.y, 3.6, 3.6, z(P.goldDark));
  L.ellipse(ck.x, ck.y, 2.7, 2.7, z(P.trim[4]));
  L.vline(Math.round(ck.x - 0.5), 367, 369, z(P.ink));
  L.hline(Math.round(ck.x - 0.5), Math.round(ck.x + 1.5), 369, z(P.ink));
  // the cornice, overhanging, its shadow under it
  L.rect(x0 - 3, cornice - 1, x1 - x0 + 5, 2, z(P.trim[4]));
  L.hline(x0 - 3, x1 + 1, cornice + 1, z(P.butter[1]));
  // the onion: a bell-cast foot, the bulb, a lantern, a small onion, the spike and the cross
  if (stamp) L.stamp({ flags: FLAG.UP | FLAG.WET });
  onion(L, cx, cornice - 2, [8.5, 7.5, 6.5, 6.5, 7.5, 8.5, 9, 9.5, 9.5, 9, 8.5, 7.5, 6, 4.5, 3.5, 2.5, 2, 1.5, 1], z, P.verdigris);
  L.rect(Math.round(cx) - 2, cornice - 25, 4, 5, z(P.trim[3])); // the lantern
  L.rect(Math.round(cx) - 1, cornice - 24, 2, 3, z(P.darkbrown[0]));
  L.px(Math.round(cx) + 1, cornice - 25, z(P.trim[1]));
  onion(L, cx, cornice - 26, [3, 3, 2.5, 2, 1], z, P.verdigris);
  L.vline(Math.round(cx) - 1, cornice - 37, cornice - 31, z(P.goldDark));
  L.px(Math.round(cx) - 1, cornice - 33, z(P.gold));
  L.px(Math.round(cx), cornice - 33, z(P.goldDark));
  // the gold cross
  L.vline(Math.round(cx) - 1, TOWER.top, cornice - 38, z(P.gold));
  L.hline(Math.round(cx) - 3, Math.round(cx) + 1, TOWER.top + 3, z(P.gold));
  L.px(Math.round(cx) + 1, TOWER.top + 3, z(P.goldDark));
  return { clock: { x: ck.x, y: ck.y }, belfry: [bx, 379, bx + 5, 391], cornice };
}

export function drawChurch(L) {
  const { d, z } = setup(B);
  const dt = d + 30; // the tower stands behind the front

  // ── the churchyard: lawn, gravel walks, the graves in rows, a low white wall
  const yard = { x0: 546, x1: 648, y0: 449, y1: 466 };
  for (let y = yard.y0; y <= yard.y1; y++) {
    const dy = distAt(y);
    L.stamp({ depth: Math.round(dy), foot: y, flags: FLAG.UP, hit: HIT.NONE, obj: 0 });
    for (let x = yard.x0; x <= yard.x1; x++) {
      const v = hash2(x, y, 44);
      let c = S.snow ? (v > 0.8 ? P.snow[3] : P.snow[4]) : S.meadow[v > 0.7 ? 4 : 3];
      if (Math.abs(x - CX) <= 4 || y === 452 || (y >= 452 && (x === 560 || x === 626))) c = S.snow ? P.snow[3] : P.gravel[4];
      L.px(x, y, z(c));
    }
  }
  // the graves: small stones, lit on their fronts, with a dab of flowers on most
  for (let gy = 456; gy <= 462; gy += 3) {
    for (let gx = 551; gx <= 644; gx += 5) {
      if (Math.abs(gx - CX) <= 7 || (gx > 556 && gx < 566) || (gx > 620 && gx < 632)) continue;
      const v = hash2(gx, gy, 45);
      if (v > 0.78) continue;
      L.stamp({ depth: Math.round(distAt(gy)), foot: gy, flags: FLAG.WALL, hit: HIT.NONE, obj: 0 });
      L.rect(gx, gy - 2, 2, 2, z(v > 0.5 ? P.stone[2] : P.stone[1]));
      L.px(gx, gy - 2, z(P.stone[3]));
      if (!S.snow && v > 0.35) L.px(gx + 2, gy - 1, z(v > 0.6 ? P.shutterRed[1] : P.butter[3]));
      if (S.snow) L.px(gx, gy - 3, z(P.snow[4]));
    }
  }
  // the wall around it, white with a shaded cap, broken for the gate on the walk to the porch
  L.stamp({ depth: Math.round(distAt(466)), foot: 466, flags: FLAG.WALL | FLAG.EDGE, hit: HIT.NONE, obj: 0 });
  for (let x = yard.x0; x <= yard.x1; x++) {
    if (Math.abs(x - CX) <= 3) continue;
    L.px(x, 465, z(P.trim[3]));
    L.px(x, 466, z(P.white[2]));
  }
  L.vline(yard.x1, 452, 466, z(P.white[1]));
  for (const gx of [CX - 4, CX + 4]) L.rect(gx, 462, 1, 5, z(P.trim[4])); // the gate posts

  // ── the tower, at the right rear
  const towerMarks = paintTower(L, z, dt);

  // ── the nave roof, running back from the front: lit to the left of the ridge, in shade to its right
  const lean = -4;
  const back = 12;
  const eave = 429;
  const ridge = 405;
  L.stamp({ depth: Math.round(d + 20), foot: B, flags: FLAG.UP | FLAG.WET, hit: HIT.TOWER, obj: 1 });
  const ramp = P.redbrown;
  const tileAt = (x, y, lit) => {
    const course = Math.floor(y + (lit ? 0.5 : -0.5) * x * 0.5);
    let t = lit ? (course & 1 ? 4 : 3) : course & 1 ? 2 : 1;
    if (hash2(x, y, 51) > 0.93) t -= 1;
    if (S.snow) return z(lit ? P.snow[hash2(x, y, 52) > 0.9 ? 3 : 4] : P.snow[hash2(x, y, 53) > 0.9 ? 1 : 2]);
    return z(ramp[Math.max(0, t)]);
  };
  // the left slope and the right slope, as seen from above, each a quadrilateral from the front eave to the back one
  L.poly([[559, eave], [CX, ridge], [CX + lean, ridge - back], [559 + lean, eave - back]], (x, y) => tileAt(x, y, true));
  L.poly([[CX, ridge], [625, eave], [625 + lean, eave - back], [CX + lean, ridge - back]], (x, y) => tileAt(x, y, false));
  L.line(CX, ridge, CX + lean, ridge - back, z(S.snow ? P.snow[4] : ramp[4]));
  ROOSTS.push([CX + lean, ridge - back, CX]);
  // the hipped corners of the aisle roofs, where they meet the front
  L.line(559, eave, 566, eave - 7, z(S.snow ? P.snow[3] : ramp[2]));
  L.line(625, eave, 619, eave - 6, z(S.snow ? P.snow[2] : ramp[0]));
  // the ridge lantern: a small dark onion with a spike, a third of the way back
  const lx = CX - 1;
  const ly = ridge - 4;
  L.stamp({ flags: FLAG.WALL });
  L.rect(lx - 2, ly - 2, 5, 4, z(P.trim[2]));
  L.px(lx, ly - 1, z(P.darkbrown[0]));
  onion(L, lx + 0.5, ly - 3, [3.5, 3.5, 3, 2.5, 1.5, 1], z, P.copperDark, false);
  L.vline(lx, ly - 13, ly - 9, z(P.copperDark[0]));
  L.px(lx, ly - 13, z(P.goldDark));

  // ── the front: butter-yellow render, white pilasters and cornice
  const wall = { x0: 562, x1: 622, top: 430 };
  L.stamp({ depth: Math.round(d), foot: B, flags: FLAG.WALL, hit: HIT.TOWER, obj: 1 });
  L.rect(wall.x0, wall.top, wall.x1 - wall.x0 + 1, B - wall.top, (x, y) => z(hash2(x, y, 61) > 0.96 ? P.butter[2] : P.butter[3]));
  for (const px of [wall.x0, 573, 610, wall.x1 - 1]) {
    L.rect(px, wall.top, 2, B - wall.top, z(P.trim[4]));
    L.vline(px + 1, wall.top, B - 1, z(P.trim[3]));
  }
  L.hline(wall.x0, wall.x1, B - 1, z(P.stone[2])); // the plinth
  // the cornice: white, overhanging by a pixel, its shadow under it
  L.rect(wall.x0 - 1, eave - 1, wall.x1 - wall.x0 + 3, 2, z(P.trim[4]));
  L.hline(wall.x0, wall.x1, eave + 1, z(P.butter[1]));
  // the round-headed windows, two in each half
  for (const wx of [567, 578, 604, 615]) archWindow(L, wx, 434, 3, 9, z, d);

  // the Schweifgiebel: the curved gable over the middle, with a white rim and a cross in its crown
  L.stamp({ flags: FLAG.WALL });
  for (let y = 394; y <= 428; y++) {
    const hw = gableHalf(y + 0.5);
    if (hw <= 0) continue;
    const xa = Math.round(CX - hw);
    const xb = Math.round(CX + hw) - 1;
    for (let x = xa; x <= xb; x++) {
      const rim = x <= xa || x >= xb || gableHalf(y - 0.5) < Math.abs(x + 0.5 - CX) + 0.5;
      L.px(x, y, z(rim ? (x < CX ? P.trim[4] : P.trim[3]) : P.butter[x < CX - 6 ? 4 : 3]));
    }
  }
  // its pilasters, and the cross in the crown
  L.vline(CX - 9, 409, 427, z(P.trim[3]));
  L.vline(CX + 8, 409, 427, z(P.trim[2]));
  L.vline(CX - 1, 398, 403, z(P.goldDark));
  L.hline(CX - 3, CX + 1, 400, z(P.goldDark));
  L.hline(CX - 8, CX + 7, 409, z(P.trim[4])); // the moulding under the crown
  // a little oculus in the crown
  L.rect(CX - 2, 404, 3, 3, z(P.trim[2]));
  L.px(CX - 1, 405, z(P.glass));

  // the green onion turret on the left corner
  L.stamp({ flags: FLAG.WALL });
  L.rect(560, 421, 5, 7, z(P.butter[3]));
  L.vline(560, 421, 427, z(P.trim[4]));
  L.hline(559, 565, 420, z(P.trim[4]));
  onion(L, 562.5, 419, [3.5, 3.5, 3, 2.5, 2, 1], z, P.verdigris);
  L.vline(562, 409, 413, z(P.goldDark));

  // ── the porch: white pilasters, a round arch, the door in its shade, the green onion above
  const po = { x0: 584, x1: 600, top: 433 };
  L.stamp({ depth: Math.round(d) - 6, foot: B + 1, flags: FLAG.WALL, hit: HIT.TOWER, obj: 1 });
  L.rect(po.x0, po.top, po.x1 - po.x0 + 1, B - po.top + 1, z(P.trim[3]));
  L.rect(po.x0 + 1, po.top, 2, B - po.top + 1, z(P.trim[4]));
  L.rect(po.x1 - 2, po.top, 2, B - po.top + 1, z(P.trim[2]));
  // the arch: dark at its top, the door's warm wood below
  for (let y = 437; y <= B; y++) {
    const hw = y < 441 ? Math.sqrt(Math.max(0, 25 - (441 - y) ** 2)) : 5;
    for (let x = Math.round(CX - hw); x < Math.round(CX + hw); x++) L.px(x, y, z(y < 442 ? P.darkbrown[1] : x < CX - 2 || x > CX + 1 ? P.darkbrown[2] : P.door));
  }
  L.vline(CX - 1, 443, B, z(P.doorDark));
  L.rect(po.x0 - 1, po.top - 1, po.x1 - po.x0 + 3, 2, z(P.trim[4])); // the porch cornice
  L.stamp({ flags: FLAG.UP | FLAG.WET });
  // a bell-cast foot, the bulb at its widest halfway up, a pinched neck, a knob and a one-pixel spike with its cross
  onion(L, CX + 0.5, po.top - 2, [9.5, 8.5, 9.5, 10.5, 11.5, 11.5, 11.5, 10.5, 9.5, 7.5, 5.5, 3.5, 2.5, 1.5, 0.5, 1.5, 0.5], z, P.verdigris);
  L.vline(CX, po.top - 23, po.top - 19, z(P.gold));
  L.hline(CX - 1, CX + 1, po.top - 22, z(P.gold));

  // ── the round side chapel on the right: a yellow drum shaded round, a white cornice curving with it, a red-brown
  // cone swelling a little, with an oculus
  const ch = { cx: 632, r: 8.5, top: 437 };
  const bulgeAt = (x) => Math.round(Math.sqrt(Math.max(0, 1 - ((x + 0.5 - ch.cx) / (ch.r + 1)) ** 2)) * 2);
  L.stamp({ depth: Math.round(d) - 2, foot: B, flags: FLAG.WALL, hit: HIT.TOWER, obj: 1 });
  for (let x = Math.round(ch.cx - ch.r); x < Math.round(ch.cx + ch.r); x++) {
    const u = (x + 0.5 - ch.cx) / ch.r;
    const t = u < -0.75 ? 2 : u < -0.15 ? 4 : u < 0.35 ? 3 : u < 0.75 ? 2 : 1; // four tones round the drum
    const bulge = bulgeAt(x);
    L.vline(x, ch.top + bulge, B + bulge - 1, z(P.butter[t]));
    L.px(x, B + bulge - 1, z(P.stone[2]));
    L.px(x, ch.top + bulge, z(P.butter[Math.max(0, t - 2)])); // the shade under the eave
  }
  archWindow(L, ch.cx - 1, 441, 2, 6, z, d);
  L.stamp({ flags: FLAG.UP | FLAG.WET });
  const coneTone = (u, y) => {
    const t = u < -0.45 ? 4 : u < 0.05 ? 3 : u < 0.5 ? 2 : 1;
    if (S.snow) return P.snow[t >= 3 ? 4 : t === 2 ? 3 : 2];
    return P.redbrown[Math.max(0, t - (y % 3 === 2 ? 1 : 0))];
  };
  for (let y = 0; y <= 12; y++) {
    const hw = (ch.r + 1) * (1 - (y / 13) ** 1.9);
    const yy = ch.top - 2 - y;
    for (let x = Math.round(ch.cx - hw); x < Math.round(ch.cx + hw); x++) {
      const u = (x + 0.5 - ch.cx) / hw;
      // the lowest course runs down to the curved eave
      const y1 = y === 0 ? ch.top - 2 + bulgeAt(x) : yy;
      for (let k = yy; k <= y1; k++) L.px(x, k, z(coneTone(u, y)));
    }
  }
  for (let x = Math.round(ch.cx - ch.r - 1); x <= Math.round(ch.cx + ch.r); x++) {
    const u = (x + 0.5 - ch.cx) / (ch.r + 1);
    L.px(x, ch.top - 1 + bulgeAt(x), z(P.trim[u < 0.4 ? 4 : 2]));
  }
  L.rect(ch.cx - 2, ch.top - 8, 3, 3, z(P.trim[3])); // the oculus on the cone
  L.px(ch.cx - 1, ch.top - 7, z(P.glass));
  L.vline(ch.cx - 1, ch.top - 17, ch.top - 15, z(P.gold));

  // ── the Pfarrhof, and the fountain in front of it
  pfarrhof(L);
  fountain(L, 680, 451);

  // a lime in the churchyard's left corner, and two dark thujas by the gate
  L.stamp({ depth: Math.round(distAt(458)), foot: 458, flags: FLAG.LEAF, hit: HIT.NONE, obj: 0 });
  tree(L, 552, 458, 7, { species: "plane", seed: 552, d: distAt(458), trunk: 5, shadow: false });
  for (const tx of [CX - 9, CX + 8]) thuja(L, tx, 463, z);

  // the marks the bell, the clock and the weather will need
  SPOTS.church = { x: CX, y: B, d: Math.round(d), door: [CX - 5, 437, CX + 5, B] };
  SPOTS.tower = {
    x: (TOWER.x0 + TOWER.x1 + 1) / 2,
    top: TOWER.top,
    d: Math.round(dt),
    clock: towerMarks.clock,
    belfry: towerMarks.belfry,
    bell: { x: (TOWER.x0 + TOWER.x1 + 1) / 2, y: 385 },
    pivot: { x: (TOWER.x0 + TOWER.x1 + 1) / 2, y: 400 },
    cross: { x: (TOWER.x0 + TOWER.x1 + 1) / 2 - 1, y: TOWER.top },
  };
  SPOTS.lantern = { x: lx, y: ly - 13 };
  ROOSTS.push([TOWER.x0 - 3, towerMarks.cornice - 1, TOWER.x1 + 2]);
  hotspot("tower", HIT.TOWER, "St. Urs und Viktor", [TOWER.x0 - 4, TOWER.top, TOWER.x1 + 4, B], { x: SPOTS.tower.bell.x, y: 385 });
  hotspot("church", HIT.TOWER, "St. Urs und Viktor", [556, 394, 641, B + 2], { x: CX, y: 420 });
}

const THUJA = [hex("#2a4026"), hex("#3f5b33")];

/** A thuja by the churchyard gate: a dark green column, lit on the left. */
function thuja(L, x, base, z) {
  L.stamp({ depth: Math.round(distAt(base)), foot: base, flags: FLAG.LEAF, hit: HIT.NONE, obj: 0 });
  for (let y = 0; y < 11; y++) {
    const hw = y < 2 || y > 8 ? 1 : 2;
    for (let dx = -hw; dx < hw; dx++) {
      const c = S.snow && dx < 0 && y > 3 && hash2(x + dx, y, 7) > 0.5 ? P.snow[3] : THUJA[dx < 0 ? 1 : 0];
      L.px(x + dx, base - y, z(c));
    }
  }
}

/** The Pfarrhof: a gable to the front, the gable shingled in red with a lattice of ochre diamonds, a dark bell-cast roof. */
function pfarrhof(L) {
  const base = 446;
  const d = distAt(base);
  const shingles = (z, cx, ye) => (x, y) => {
    const ux = x - cx;
    const k = ((Math.round(ux) + 1000 + (ye - y)) % 6 + 6) % 6;
    const j = ((Math.round(ux) + 1000 - (ye - y)) % 6 + 6) % 6;
    if (k === 0 || j === 0) return z(P.diamond);
    return z(P.shingle[(y & 1) === 0 ? 3 : 2]);
  };
  house(L, {
    kind: "gable",
    x: 645,
    w: 26,
    base,
    fh: 13,
    rh: 18,
    wall: P.white,
    tiles: P.darkbrown,
    shutter: P.shutterGreen,
    d,
    seed: 140,
    chimneys: 2,
    back: 8,
    flare: 1.9,
    gableFill: shingles,
    hit: HIT.NONE,
    obj: 1300,
  });
  SPOTS.pfarrhof = { x: 658, y: base, d: Math.round(d) };
}

/** The village fountain: a long limestone trough, a stock with a spout, the water dark and still. */
function fountain(L, x, y) {
  const { d, z } = setup(y);
  L.stamp({ depth: Math.round(d), foot: y, flags: FLAG.WALL, hit: HIT.NONE, obj: 0 });
  L.rect(x - 6, y - 3, 13, 3, z(P.stone[3]));
  L.hline(x - 6, x + 6, y - 3, z(P.stone[4]));
  L.hline(x - 5, x + 5, y - 2, z(S.snow ? P.snow[2] : P.glass));
  L.hline(x - 6, x + 6, y, z(P.stone[1]));
  L.rect(x - 7, y - 7, 2, 6, z(P.stone[2]));
  L.px(x - 7, y - 7, z(P.stone[4]));
  L.px(x - 5, y - 5, z(P.stone[1])); // the spout
  SPOTS.fountain = { x, y: y - 2, spout: { x: x - 5, y: y - 5 }, d: Math.round(d) };
}

/** The top of the tower again, on its own, for the sprite drawn over the fog and the life. */
export function towerSprite() {
  const { d, z } = setup(B);
  const full = new Layer(W, H);
  paintTower(full, z, d + 30, false);
  const x = TOWER.x0 - 4;
  const y = TOWER.top - 1;
  const h = 400 - y; // the part that rises over the roofs; the rest stays in the land
  return { L: full.crop(x, y, TOWER.x1 - TOWER.x0 + 9, h), x, y };
}
