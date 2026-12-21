// The whole picture, from the map to a finished frame: paints the land, the woods, the village and the firm's barn once
// for a season, and then lights them for any minute of the day. Runs in the worker, and in Node for the tools.

import { Land } from "./data.js";
import { Camera, VILLAGE } from "./camera.js";
import { GBuf } from "./gbuf.js";
import { paintGround } from "./ground.js";
import { paintWood } from "./wood.js";
import { paintVillage, Roofs } from "./village.js";
import { paintLandmarks, railWay, corridor, skip } from "./landmarks.js";
import { paintFore, FORE, AT } from "./stadel.js";
import { Pen } from "./raster.js";
import { Relight } from "./relight.js";
import { ShadowGrid } from "./shadow.js";
import { albedo, M } from "./materials.js";
import { lightAt } from "./light.js";
import { sunAt } from "./sun.js";
import { paintSky } from "./sky.js";
import { Lamps } from "./lamps.js";
import { Way, STREET, RIDGE, STOPS } from "./lines.js";
import { hash, clamp } from "./noise.js";

export const SKY = 65535;

/** A line through the picture for the living layer: [column, row, metres away, metres along] for each step. */
const trace = (cam, pts, lift = 0) => Float32Array.from(pts.flatMap((p) => {
  const q = cam.project(p[0], p[1], p[2] + lift);
  return q ? [q[0], q[1], q[2], p[3]] : [];
}));

export class World {
  constructor(map, season) {
    this.map = map;
    this.season = season;
    this.snow = season === "winter";
    this.land = new Land(map);
    this.cam = new Camera(VILLAGE);
    this.G = new GBuf(VILLAGE.W, VILLAGE.H);
    this.far = new ShadowGrid(map.far);
    this.alb = albedo(season);
  }

  /** Paints in steps, so that the picture can be shown as it grows: yields the name of each finished step. */
  *paint() {
    const { G, cam, land, season, snow, map } = this;
    paintGround(G, cam, land, season);
    this.R = new Relight(G, this.alb, this.far, null);
    yield "land";
    const roofs = new Roofs(land), rail = railWay(land), pen = new Pen(G, cam), marks = {};
    paintWood(G, cam, land, snow, (e, n, z, h) => roofs.cone(e, n, 2.4, z, h), corridor(rail, cam));
    paintVillage(pen, land, map, roofs, season, marks, skip);
    const lm = paintLandmarks(pen, land, roofs, season, rail);
    this.near = new ShadowGrid(roofs);
    this.R = new Relight(G, this.alb, this.far, this.near);
    this.lamps = new Lamps(G, this.alb);
    const v = map.village;
    // a lamp about every sixteen metres along the roads
    for (let y = 6; y < v.h - 6; y += 8)
      for (let x = 6; x < v.w - 6; x += 8) {
        const i = x + ((hash(x, y, 61) * 8) | 0), j = y + ((hash(x, y, 62) * 8) | 0);
        if (v.a[j * v.w + i] !== 1) continue;
        const e = v.e0 + (i + 0.5) * v.step, n = v.n1 - (j + 0.5) * v.step;
        this.lamps.street(cam, e, n, land.z(e, n));
      }
    this.lamps.seal();
    yield "village";
    const F = (this.F = new GBuf(FORE.W, FORE.H)), fore = paintFore(F, season);
    this.FR = new Relight(F, this.alb, this.far, new ShadowGrid(fore.near));
    this.fl = new Lamps(F, this.alb);
    const [lx, ly] = fore.marks.lamp;
    this.fl.shine(lx, ly + 10, 34, 30, 44, 7, 0.9);
    const [gx, gy, gd] = fore.marks.sign;
    for (const k of [-15, 0, 15]) this.fl.shine(gx + k, gy, 16, 8, gd, 1, 0.5); // three small lamps light the sign
    this.fl.bulbs.push(ly * F.w + lx, ly * F.w + lx + 1);
    this.fl.seal();
    this.fore = fore.marks;
    this.routes = this.trace(lm, rail, marks);
    yield "all";
  }

  /** Where everything that moves runs through the picture. */
  trace(lm, rail, marks) {
    const { cam, land } = this, lift = {};
    for (const [k, w] of Object.entries(lm.lift)) lift[k] = { up: trace(cam, w.up.p), down: trace(cam, w.down.p) };
    // the ridge: from the hut to the top, along the highest line
    const ridge = [], [ax, ay] = RIDGE.hut, [bx, by] = RIDGE.top, L = Math.hypot(bx - ax, by - ay), nx = -(by - ay) / L, ny = (bx - ax) / L;
    for (let k = 0; k <= 60; k++) {
      const t = k / 60, w = 90 * Math.sin(Math.PI * t);
      let best = null;
      for (let o = -w; o <= w; o += 10) {
        const e = ax + (bx - ax) * t + nx * o, n = ay + (by - ay) * t + ny * o, z = land.z(e, n);
        if (!best || z > best[2]) best = [e, n, z, t * L];
      }
      ridge.push(best);
    }
    const smoke = marks.houses.filter((h) => h.chimney && h.chimney[2] < 1700 && hash(h.id, 91) < 0.13).map((h) => h.chimney);
    const spot = (e, n, up = 0) => cam.project(e, n, land.z(e, n) + up).map(Math.round);
    return {
      rail: { line: trace(cam, rail.p, 2), stops: STOPS.map(({ z }, i) => (i === STOPS.length - 1 ? rail.length : i ? rail.p.find((p) => p[2] >= z)?.[3] ?? 0 : 0)) },
      lift, ridge: trace(cam, ridge), street: trace(cam, new Way(STREET, (e, n) => land.z(e, n), 6).p, 0.5), smoke,
      tower: cam.project(...lm.tower).map(Math.round),
      summit: spot(2617040, 1091680), hut: spot(2618600, 1092400, 4), schwarzsee: spot(2620941, 1093431, 5),
      horizon: { xc: cam.xc, az: VILLAGE.az, fh: cam.at(cam.FH, 20000), fv: cam.at(cam.FV, 20000), yh: cam.at(cam.YH, 20000) },
    };
  }

  /** How far away everything in the window is, in quarter metres to 200 m and coarser beyond; SKY for the sky. */
  depth(X, Y, W, H, fx, fy) {
    const { G, F } = this, out = new Uint16Array(W * H).fill(SKY);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const f = F && x >= fx && y >= fy && x < fx + F.w && y < fy + F.h ? (y - fy) * F.w + x - fx : -1, i = (Y + y) * G.w + X + x;
        if (f >= 0 && F.mat[f]) out[y * W + x] = code(F.dep[f]);
        else if (Y + y >= 0 && Y + y < G.h && X + x >= 0 && X + x < G.w && G.mat[i]) out[y * W + x] = code(Math.max(202, G.dep[i]));
      }
    return out;
  }

  light(min) {
    const L = (this.L = lightAt(sunAt(this.season, min), { snow: this.snow }));
    this.min = min;
    this.R.light(L);
    this.FR?.light(L);
    // how much of the sun reaches the barn and the village street, for what moves there
    const { far, land } = this, sunlit = (e, n) => clamp((land.z(e, n) + 9 - far.s[Math.floor((far.n1 - n) / far.step) * far.w + Math.floor((e - far.e0) / far.step)]) * 0.03 + 0.5);
    L.here = sunlit(AT.e, AT.n);
    L.there = sunlit(...STREET[STREET.length >> 1]);
    return L;
  }

  /** A finished frame of the window (X, Y, W, H); the barn's knoll goes to (fx, fy) in it. */
  frame(out, X, Y, W, H, fx, fy) {
    const { L, min, routes } = this, h = this.horizon ?? (this.horizon = { xc: this.cam.xc, az: VILLAGE.az, fh: this.cam.at(this.cam.FH, 20000), fv: this.cam.at(this.cam.FV, 20000), yh: this.cam.at(this.cam.YH, 20000) });
    let sunX = null, sunY = 0;
    const da = ((L.az - h.az + 540) % 360) - 180;
    if (!L.moon && Math.abs(da) < 60 && L.el > -8) {
      sunX = h.xc + Math.tan((da * Math.PI) / 180) * h.fh;
      sunY = h.yh - Math.tan((L.el * Math.PI) / 180) * h.fv;
    }
    paintSky(out, X, Y, W, H, L, { sunX, sunY });
    this.R.draw(out, X, Y, W, H);
    this.lamps?.draw(out, X, Y, W, H, min, L.night);
    if (this.F) {
      this.FR.draw(out, -fx, -fy, W, H);
      this.fl.draw(out, -fx, -fy, W, H, min, L.night, () => true);
    }
    return { sunX, sunY };
  }

  /** What stands at a pixel of the world: the house's number and its pane, or the tag of a thing. */
  pick(x, y) {
    const { G } = this, i = y * G.w + x;
    return { own: G.own[i], win: G.win[i], mat: G.mat[i], z: Math.round(G.z[i]) };
  }
}

/** Metres to the 16-bit distance the living layer compares with, and back. */
export const code = (d) => Math.min(SKY - 1, d < 200 ? d * 4 : 800 + (d - 200) * 2.6);
