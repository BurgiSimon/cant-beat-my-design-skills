import { P, hex, hexes, mix, shade } from "./color.js";
import { FLAG } from "./layer.js";
import { HIT, ROOSTS, ROUTES, SPOTS, hotspot } from "./marks.js";
import { hash2, rng, tnoise2 } from "./noise.js";
import { CARPARK, CLUBHOUSE, COURT, GYM, H, KINDERGARTEN, PITCH, SCHOOL, TRAINING, W, at, scaleAt, viewV } from "./geometry.js";
import { building } from "./houses.js";
import { toneAt } from "./light.js";
import { S } from "./season.js";

// The football ground of the Eigenmatten, seen down its length from behind the near goal: natural grass mown in
// stripes across, crisp white lines in perspective, two white goals with their nets, corner flags, a tall ball-stop
// net behind the near goal and along the east side, four floodlight masts, the team shelters, the clubhouse with its
// car park at the near corner, and right of it the second field, mown but unlined. Beyond the far left corner, the
// school, its sports hall and the hard court. The club is not named. The grass is painted with the ground
// (pitchGround); the lines lie on it; the rest stands on it, far to near, with everything else (pitchThings).

const GL = 1.5; // the goals, nets, masts and flags are drawn this many times larger than life

const GRASS = {
  spring: hexes(["#5a9a3a", "#68aa44"]),
  summer: hexes(["#4a8a30", "#58a03a"]),
  autumn: hexes(["#4c8c32", "#5a9e3c"]),
  winter: hexes(["#d4deec", "#dee6f1"]), // rolled snow, smoother and bluer than the fields
};
const WORN = { spring: hex("#9a9a5a"), summer: hex("#a89a5e"), autumn: hex("#8e9050"), winter: hex("#6e8a52") }; // in January the grass shows through
const LINE = hex("#f6f4ea");
const LAMP = hex("#e8e4d6"); // a floodlight's lamps, off in the daylight

/** The ground of the football ground: the pitch, the second field, the car park, the court and the school's yard. */
export function pitchGround(u, v, e, x, y, out) {
  if (u < -160 || u > 135 || v < 355 || v > 625) return false;
  const grass = GRASS[S.key] || GRASS.autumn;
  // the pitch and its run-off, mown in stripes across, worn in the goalmouths and the centre
  if (Math.abs(u) <= 37 && v >= 394 && v <= 506) {
    const stripe = Math.floor((v - PITCH.v0) / 5.25) & 1;
    let c = grass[stripe];
    if (S.snow) {
      // January: the goalmouths and the centre trodden through to the grass, in patches
      const mouth = Math.abs(u) < 9 && (v < PITCH.v0 + 8 || v > PITCH.v1 - 8);
      const centre = Math.hypot(u, (v - 450) * 1.2) < 6.5;
      if ((mouth || centre) && tnoise2(u / 2.2, v / 2.2, 906) > (mouth ? 0.42 : 0.5)) c = hash2(x, y, 901) < 0.3 ? mix(WORN.winter, c, 0.35) : WORN.winter;
    } else {
      const mouth = Math.abs(u) < 7 && (v < PITCH.v0 + 6 || v > PITCH.v1 - 6);
      const centre = Math.hypot(u, (v - 450) * 1.2) < 5;
      if ((mouth || centre) && hash2(x, y, 901) < (mouth ? 0.55 : 0.25)) c = mix(c, WORN[S.key], 0.6);
    }
    out.c = c;
    out.hit = HIT.PITCH;
    out.obj = 1;
    return true;
  }
  // the second field: mown along its length, a little paler, worn in front of its little goals
  if (u >= TRAINING.u0 && u <= TRAINING.u1 && v >= TRAINING.v0 && v <= TRAINING.v1) {
    let c = shade(grass[Math.floor((u - TRAINING.u0) / 6) & 1], 0.04);
    const mouth = Math.abs(u - (TRAINING.u0 + TRAINING.u1) / 2) < 6 && (v < TRAINING.v0 + 7 || v > TRAINING.v1 - 7);
    if (mouth && hash2(x, y, 902) < 0.5) c = mix(c, WORN[S.key], 0.6);
    out.c = c;
    out.hit = HIT.PITCH;
    out.obj = 2;
    return true;
  }
  // the car park, beside the clubhouse
  if (u >= CARPARK.u0 && u <= CARPARK.u1 && v >= CARPARK.v0 && v <= CARPARK.v1) {
    out.c = S.snow ? P.road[1] : hash2(x, y, 903) > 0.9 ? P.road[1] : P.road[2];
    out.flags = FLAG.UP | FLAG.WET;
    out.hit = HIT.PITCH;
    out.obj = 3;
    out.flat = true;
    return true;
  }
  // the clubhouse's paved forecourt
  if (u >= CLUBHOUSE.u - 14 && u <= CLUBHOUSE.u + 14 && v >= CLUBHOUSE.v - 9 && v <= CLUBHOUSE.v + 8) {
    out.c = S.snow ? P.snow[3] : P.gravel[(Math.floor(u) + Math.floor(v)) & 1 ? 3 : 2];
    out.hit = HIT.CLUBHOUSE;
    out.flat = true;
    return true;
  }
  // the hard court: grey asphalt lined in white, and a sand pit at its far end
  if (u >= COURT.u0 && u <= COURT.u1 && v >= COURT.v0 && v <= COURT.v1) {
    const pit = u > COURT.u1 - 7;
    out.c = S.snow ? P.snow[3] : pit ? (hash2(x, y, 904) > 0.8 ? hex("#c8ad78") : hex("#d8c08a")) : hash2(x, y, 904) > 0.9 ? P.road[2] : P.road[3];
    out.hit = HIT.SCHOOL;
    out.flat = true;
    return true;
  }
  // the school's yard and the forecourt of the sports hall
  if (u >= -165 && u <= -58 && v >= 538 && v <= 622) {
    out.c = S.snow ? P.snow[3] : hash2(x, y, 905) > 0.88 ? P.road[2] : P.road[3];
    out.hit = HIT.SCHOOL;
    out.flags = FLAG.UP | FLAG.WET;
    out.flat = true;
    return true;
  }
  return false;
}

// ── The lines, laid on the grass after it.
// (in January every line is trodden two rows wide: `thick`)
let thick = 0;
function seg(L, u0, v0, u1, v1, c) {
  const n = Math.max(1, Math.ceil(Math.hypot(u1 - u0, v1 - v0) / 4));
  let p = at(u0, v0);
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const u = u0 + (u1 - u0) * t;
    const v = v0 + (v1 - v0) * t;
    const q = at(u, v);
    L.stamp({ depth: Math.round(viewV(u, v)), foot: Math.round(q.y), flags: FLAG.UP, hit: HIT.PITCH, obj: 1 });
    for (let k = 0; k <= thick; k++) L.line(p.x, p.y + k, q.x, q.y + k, c);
    p = q;
  }
}

function arc(L, cu, cv, r, a0, a1, c) {
  const n = 48;
  let p = null;
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    const u = cu + Math.cos(a) * r;
    const v = cv + Math.sin(a) * r;
    const q = at(u, v);
    L.stamp({ depth: Math.round(viewV(u, v)), foot: Math.round(q.y), flags: FLAG.UP, hit: HIT.PITCH, obj: 1 });
    for (let k = 0; k <= thick; k++) {
      if (p) L.line(p.x, p.y + k, q.x, q.y + k, c);
      else L.px(q.x, q.y + k, c);
    }
    p = q;
  }
}

/** The pitch's markings: touchlines, goal lines, the halfway line and the circle, the boxes, the spots and arcs. */
export function drawPitchLines(L) {
  const c = S.snow ? hex("#6f7c9a") : LINE; // in January the lines are trodden into the snow, blue-grey
  thick = S.snow ? 1 : 0;
  const { u0, u1, v0, v1 } = PITCH;
  const mid = (v0 + v1) / 2;
  seg(L, u0, v0, u1, v0, c);
  seg(L, u0, v1, u1, v1, c);
  seg(L, u0, v0, u0, v1, c);
  seg(L, u1, v0, u1, v1, c);
  seg(L, u0, mid, u1, mid, c);
  arc(L, 0, mid, 9.15, 0, Math.PI * 2, c);
  for (const [gv, dir] of [[v0, 1], [v1, -1]]) {
    // the penalty area and the goal area
    seg(L, -20.16, gv + dir * 16.5, 20.16, gv + dir * 16.5, c);
    seg(L, -20.16, gv, -20.16, gv + dir * 16.5, c);
    seg(L, 20.16, gv, 20.16, gv + dir * 16.5, c);
    seg(L, -9.16, gv + dir * 5.5, 9.16, gv + dir * 5.5, c);
    seg(L, -9.16, gv, -9.16, gv + dir * 5.5, c);
    seg(L, 9.16, gv, 9.16, gv + dir * 5.5, c);
    // the penalty spot and the arc outside the area
    const spot = at(0, gv + dir * 11);
    L.px(spot.x, spot.y, c);
    const a = Math.acos(5.5 / 9.15);
    if (dir > 0) arc(L, 0, gv + 11, 9.15, Math.PI / 2 - a, Math.PI / 2 + a, c);
    else arc(L, 0, gv - 11, 9.15, -Math.PI / 2 - a, -Math.PI / 2 + a, c);
  }
  const cs = at(0, mid);
  L.px(cs.x, cs.y, c);
  L.px(cs.x - 1, cs.y, c);
  if (S.snow) {
    // the footprints from the clubhouse to the centre spot, trodden blue in the snow
    const trodden = hex("#9aa8c4");
    for (let d = 0; d < 1; d += 0.02) {
      const p = at(-18 + d * 18, 392 + d * 56);
      L.px(p.x + (Math.round(d * 50) & 1), p.y, trodden);
    }
  }
  thick = 0;
  // the car park's bays, and the court's lines (the sand pit at its far end left out)
  if (!S.snow) {
    for (let v = CARPARK.v0 + 2; v <= CARPARK.v1 - 2; v += 3) seg(L, CARPARK.u0 + 1, v, CARPARK.u0 + 6, v, P.trim[3]);
    const { u0: a0, v0: b0, v1: b1 } = COURT;
    const a1 = COURT.u1 - 7;
    seg(L, a0 + 2, b0 + 2, a1 - 2, b0 + 2, P.trim[4]);
    seg(L, a0 + 2, b1 - 2, a1 - 2, b1 - 2, P.trim[4]);
    seg(L, a0 + 2, b0 + 2, a0 + 2, b1 - 2, P.trim[4]);
    seg(L, a1 - 2, b0 + 2, a1 - 2, b1 - 2, P.trim[4]);
    seg(L, (a0 + a1) / 2, b0 + 2, (a0 + a1) / 2, b1 - 2, P.trim[4]);
  }
}

// ── What stands on the ground.

/** A goal: white posts and crossbar, the net behind it as a grey mesh. facing 1: it opens away from the drone. */
function goalThing(u, v, facing, id, w = 7.32, h = 2.44, depth = 2) {
  const d = viewV(u, v);
  return {
    d: d - (facing > 0 ? depth : 0),
    kind: "goal",
    draw: (L) => {
      const s = scaleAt(u, v) * GL;
      const p = at(u, v);
      const hw = (w / 2) * s;
      const hh = Math.max(3, Math.round(h * s));
      const x0 = Math.round(p.x - hw);
      const x1 = Math.round(p.x + hw);
      const yb = Math.round(p.y);
      const back = at(u, v - facing * depth);
      const yk = Math.round(back.y); // the net's foot, behind the goal
      L.stamp({ depth: Math.round(d), foot: yb, flags: FLAG.EDGE, hit: HIT.GOAL, obj: id });
      const net = S.snow ? P.snow[2] : mix(P.trim[2], P.road[2], 0.3);
      const mesh = (x, y) => ((x + y) & 1 ? null : net);
      const frame = () => {
        L.vline(x0, yb - hh, yb - 1, toneAt(LINE, -0.35, x0, yb));
        L.vline(x1, yb - hh, yb - 1, LINE); // the post the sun is on
        L.hline(x0, x1, yb - hh, LINE);
        if (hw > 6) L.hline(x0, x1, yb - hh + 1, toneAt(LINE, -0.2, x0, yb));
      };
      // the net: its back hangs from the crossbar's height down to the ground behind the goal
      const netPx = () => {
        const top = Math.min(yb - hh, yk - Math.round(hh * 0.65));
        for (let y = top; y <= Math.max(yb, yk) - 1; y++) {
          for (let x = x0 + 1; x < x1; x++) {
            const c = mesh(x, y);
            if (c) L.px(x, y, c);
          }
        }
      };
      if (facing > 0) {
        // the near goal: we look at its net from behind, a light veil, and through it the frame
        const top = Math.min(yb - hh, yk - Math.round(hh * 0.65));
        for (let y = top; y <= Math.max(yb, yk) - 1; y++) for (let x = x0 + 1; x < x1; x++) if ((x + 2 * y) % 3 === 0) L.px(x, y, mix(net, L.get(x, y) || net, 0.4));
        frame();
      } else {
        netPx();
        frame();
      }
      SPOTS[`goal${id}`] = { x: Math.round(p.x), y: yb, w: x1 - x0, h: hh, d: Math.round(d) };
      hotspot(`goal-${id}`, HIT.GOAL, id === 1 ? "The near goal" : id === 2 ? "The far goal" : "A training goal", [x0 - 1, yb - hh - 1, x1 + 1, Math.max(yb, yk) + 1], { x: Math.round(p.x), y: yb - (hh >> 1) });
    },
  };
}

/** A corner flag: a thin pole and a small flag, lit. */
function flagThing(u, v) {
  const d = viewV(u, v);
  return {
    d,
    kind: "flag",
    draw: (L) => {
      const p = at(u, v);
      const s = scaleAt(u, v) * GL;
      const h = Math.max(3, Math.round(1.6 * s));
      L.stamp({ depth: Math.round(d), foot: Math.round(p.y), flags: FLAG.EDGE, hit: HIT.PITCH, obj: 1 });
      L.vline(Math.round(p.x), Math.round(p.y) - h, Math.round(p.y) - 1, P.trim[3]);
      L.rect(Math.round(p.x) + 1, Math.round(p.y) - h, 2, 2, hex("#f0b030"));
      L.px(Math.round(p.x) + 2, Math.round(p.y) - h + 1, hex("#d84a2a"));
    },
  };
}

/** A tall ball-stop net: dark poles and a rope along their tops, the mesh a dark veil between them, the pitch through it. */
function netThing(u0, v0, u1, v1, h, poles) {
  const d = viewV((u0 + u1) / 2, (v0 + v1) / 2);
  const MESH = hex("#3c4448");
  return {
    d: Math.min(viewV(u0, v0), viewV(u1, v1)),
    kind: "net",
    shape: null,
    draw: (L) => {
      const pole = P.road[0];
      const tops = [];
      for (let i = 0; i <= poles; i++) {
        const t = i / poles;
        const u = u0 + (u1 - u0) * t;
        const v = v0 + (v1 - v0) * t;
        const p = at(u, v);
        const s = scaleAt(u, v) * GL;
        tops.push([Math.round(p.x), Math.round(p.y - h * s), Math.round(p.y), Math.round(viewV(u, v))]);
      }
      // the mesh: every third pixel on a diagonal lattice, darkening what is behind it by half, filled row by row
      // between the rope and the foot (a net running away from the drone stands nearly upright on the screen), and
      // left open over a goal's frame so the goal shows through; the rope one unbroken line along the poles' tops
      L.stamp({ depth: Math.round(d), foot: tops[0][2], flags: FLAG.EDGE, hit: HIT.PITCH, obj: 4 });
      const veil = S.snow ? P.road[1] : MESH;
      const g = L.g;
      for (let i = 0; i + 1 < tops.length; i++) {
        const [xa, ya, fa] = tops[i];
        const [xb, yb, fb] = tops[i + 1];
        const edges = [[xa, ya, xb, yb], [xb, yb, xb, fb], [xb, fb, xa, fa], [xa, fa, xa, ya]];
        for (let y = Math.min(ya, yb) + 1; y < Math.max(fa, fb); y++) {
          let lo = Infinity;
          let hi = -Infinity;
          for (const [x0, y0, x1, y1] of edges) {
            if ((y < y0 && y < y1) || (y > y0 && y > y1)) continue;
            if (y0 === y1) {
              lo = Math.min(lo, x0, x1);
              hi = Math.max(hi, x0, x1);
              continue;
            }
            const x = x0 + ((x1 - x0) * (y - y0)) / (y1 - y0);
            lo = Math.min(lo, x);
            hi = Math.max(hi, x);
          }
          for (let x = Math.round(lo); x <= Math.round(hi); x++) {
            if ((x + y) % 3 !== 0 || x < 0 || x >= W || y < 0 || y >= H) continue;
            if (g.hit[y * W + x] === HIT.GOAL) continue;
            L.px(x, y, mix(L.get(x, y) || P.road[2], veil, 0.45));
          }
        }
      }
      for (let i = 0; i + 1 < tops.length; i++) L.line(tops[i][0], tops[i][1], tops[i + 1][0], tops[i + 1][1], (x, y) => mix(L.get(x, y) || P.road[2], MESH, 0.6));
      // the poles, over the mesh
      for (const [x, top, foot, dd] of tops) {
        L.stamp({ depth: dd, foot, flags: FLAG.EDGE, hit: HIT.PITCH, obj: 4 });
        L.vline(x, top, foot - 1, pole);
      }
      ROOSTS.push([tops[0][0], tops[0][1], tops[tops.length - 1][0]]);
    },
  };
}

/** A floodlight mast: a tall slim grey pole, a frame of lamps at its top turned to the pitch. */
function floodThing(u, v, id) {
  const d = viewV(u, v);
  const h = 18;
  return {
    d,
    kind: "flood",
    shape: { u, v, h: h * GL * 0.8, mast: true },
    draw: (L) => {
      const p = at(u, v);
      const s = scaleAt(u, v) * GL;
      const x = Math.round(p.x);
      const top = Math.round(p.y - h * s);
      L.stamp({ depth: Math.round(d), foot: Math.round(p.y), flags: FLAG.EDGE, hit: HIT.FLOODLIGHT, obj: id });
      L.vline(x, top, Math.round(p.y) - 1, toneAt(P.road[3], u > 0 ? -0.3 : 0.4, x, top));
      if (s > 2) L.vline(x + (u > 0 ? -1 : 1), Math.round(p.y) - Math.round(4 * s), Math.round(p.y) - 1, P.road[2]);
      // the lamp bank, three lamps by two in a dark frame, tilted towards the pitch, lit on its right
      const dir = u > 0 ? -1 : 1;
      const hx = x - 2;
      L.rect(hx, top - 3, 5, 4, P.road[0]);
      for (let k = 0; k < 3; k++) {
        L.px(hx + 1 + k + (dir > 0 ? 1 : 0), top - 2, LAMP);
        L.px(hx + 1 + k, top - 1, LAMP);
      }
      L.vline(hx + 4 + (dir > 0 ? 1 : 0), top - 3, top - 2, P.road[3]);
      L.px(hx + 4, top, P.road[3]);
      SPOTS[`flood${id}`] = { x, y: top - 1, d: Math.round(d) };
      ROOSTS.push([hx, top - 3, hx + 4]);
      hotspot(`floodlight-${id}`, HIT.FLOODLIGHT, "A floodlight", [hx - 1, top - 4, hx + 6, Math.round(p.y)], { x, y: top - 1 });
    },
  };
}

/** A team shelter beside the halfway line: a dark bench box under a clear roof. */
function shelterThing(u, v, id) {
  return {
    d: viewV(u, v),
    kind: "shelter",
    shape: { u, v, L: 5, S: 1.6, a: 90, h: 2.2, g: GL },
    draw: (L) => building(L, { u, v, L: 5, S: 1.6, a: 90, g: GL, wallH: 2.2, roof: "flat", wall: P.anthracite, tiles: P.fibre, windows: 0, seed: 90 + id, hit: HIT.PITCH, obj: 5 }),
  };
}

/** A parked car: a small box in its colour, the windows dark, the roof lit. */
function carThing(u, v, colour, a) {
  return {
    d: viewV(u, v),
    kind: "car",
    draw: (L) => {
      const ramp = [shade(colour, -0.5), shade(colour, -0.25), colour, shade(colour, 0.15), shade(colour, 0.3)];
      building(L, { u, v, L: 4.4, S: 1.9, a, g: GL * 0.9, wallH: 1.5, roof: "flat", wall: ramp, tiles: ramp, windows: 0, seed: Math.round(u * 13 + v), hit: HIT.PITCH, obj: 3 });
    },
  };
}

/** Everything of the football ground that stands on the ground, for world.js. */
export function pitchThings() {
  const { u0, u1, v0, v1 } = PITCH;
  const r = rng(9301);
  const things = [
    goalThing(0, v0, 1, 1),
    goalThing(0, v1, -1, 2),
    goalThing((TRAINING.u0 + TRAINING.u1) / 2, TRAINING.v0 + 1, 1, 3, 5, 2, 1.5),
    goalThing((TRAINING.u0 + TRAINING.u1) / 2, TRAINING.v1 - 1, -1, 4, 5, 2, 1.5),
    flagThing(u0, v0),
    flagThing(u1, v0),
    flagThing(u0, v1),
    flagThing(u1, v1),
    // the ball-stop nets: behind the near goal, and along the east side (on the left)
    netThing(-26, v0 - 8, 26, v0 - 8, 4.6, 4),
    netThing(-41, v0 + 2, -41, v1 - 2, 3, 6),
    floodThing(-43, 424, 1),
    floodThing(-43, 476, 2),
    floodThing(43, 424, 3),
    floodThing(43, 476, 4),
    shelterThing(39, 444, 1),
    shelterThing(39, 456, 2),
  ];
  // the clubhouse: boarded, under a low anthracite gable, a flagpole by its door
  const ch = CLUBHOUSE;
  things.push({
    d: viewV(ch.u, ch.v) - ch.S / 2,
    kind: "clubhouse",
    shape: { u: ch.u, v: ch.v, L: ch.L, S: ch.S, a: 0, h: 5, g: 1.4 },
    draw: (L) => {
      const res = building(L, { u: ch.u, v: ch.v, L: ch.L, S: ch.S, a: 0, g: 1.4, wallH: 3.6, roof: "gable", pitch: 22, ov: 1, wall: P.wood, tiles: P.anthracite, windows: 1, winGap: 2.4, solar: true, seed: 77, hit: HIT.CLUBHOUSE, obj: 1 });
      SPOTS.clubhouse = { x: Math.round((res.box[0] + res.box[2]) / 2), y: res.foot, d: res.d, box: res.box };
      hotspot("clubhouse", HIT.CLUBHOUSE, "The clubhouse", res.box, { x: Math.round((res.box[0] + res.box[2]) / 2), y: res.box[1] + 4 });
    },
  });
  things.push({
    d: viewV(ch.u + 10, ch.v - 8),
    kind: "flagpole",
    draw: (L) => {
      const p = at(ch.u + 10, ch.v - 8);
      const s = scaleAt(ch.u + 10, ch.v - 8) * GL;
      const top = Math.round(p.y - 9 * s);
      const x = Math.round(p.x);
      L.stamp({ depth: Math.round(viewV(ch.u + 10, ch.v - 8)), foot: Math.round(p.y), flags: FLAG.EDGE, hit: HIT.CLUBHOUSE, obj: 2 });
      L.vline(x, top, Math.round(p.y) - 1, P.trim[3]);
      // the Swiss flag, hanging in the still air: red, a white cross
      L.rect(x + 1, top, 5, 5, P.flagRed);
      L.hline(x + 2, x + 4, top + 2, P.flagWhite);
      L.vline(x + 3, top + 1, top + 3, P.flagWhite);
      SPOTS.flag = { x: x + 3, y: top + 2 };
    },
  });
  // cars in the car park
  const colours = [hex("#c8ccd0"), hex("#2c3242"), hex("#b8352a"), hex("#f2f1ea"), hex("#5a6e8a"), hex("#3a3a3a"), hex("#8a8f96")];
  for (let i = 0; i < 8; i++) {
    if (r() < 0.3) continue;
    const v = CARPARK.v0 + 3.5 + i * 3 + r.range(-0.2, 0.2);
    things.push(carThing(CARPARK.u0 + 3.5, v, colours[i % colours.length], 0));
  }
  // the school: the sports hall, flat-roofed with a band of high windows; the school house; the kindergarten
  things.push(schoolThing(GYM, { wallH: 8.5, roof: "flat", wall: P.grey, tiles: P.fibre, windows: 1, winGap: 2.2, solar: true }, "The sports hall", 1));
  things.push(schoolThing(SCHOOL, { wallH: 10, roof: "hip", pitch: 24, wall: P.white, tiles: P.redbrown, windows: 3, winGap: 2.6 }, "The school", 2));
  things.push(schoolThing(KINDERGARTEN, { wallH: 3.6, roof: "flat", wall: P.lemon, tiles: P.fibre, windows: 1, winGap: 2.4, solar: true }, "The kindergarten", 3));
  SPOTS.pitch = { centre: at(0, (v0 + v1) / 2), near: at(0, v0), far: at(0, v1), corners: [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)].map((p) => [Math.round(p.x), Math.round(p.y)]) };
  ROUTES.touchline = [at(u1 + 2, v0), at(u1 + 2, v1)].map((p) => [Math.round(p.x), Math.round(p.y)]);
  const c = SPOTS.pitch.corners;
  hotspot("pitch", HIT.PITCH, "The football pitch", [c[0][0], c[3][1], c[1][0], c[0][1]], { x: Math.round(SPOTS.pitch.centre.x), y: Math.round(SPOTS.pitch.centre.y) });
  return things;
}

function schoolThing(b, style, label, obj) {
  return {
    d: viewV(b.u, b.v) - b.S / 2,
    kind: "school",
    shape: { u: b.u, v: b.v, L: b.L, S: b.S, a: b.a, h: style.wallH, g: 1.3 },
    draw: (L) => {
      const res = building(L, { u: b.u, v: b.v, L: b.L, S: b.S, a: b.a, g: 1.3, seed: 120 + obj, hit: HIT.SCHOOL, obj, ...style });
      hotspot(`school-${obj}`, HIT.SCHOOL, label, res.box, { x: Math.round((res.box[0] + res.box[2]) / 2), y: res.box[1] + 3 });
    },
  };
}

