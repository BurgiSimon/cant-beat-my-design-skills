// What moves out in the picture: the trains on the clock, the cabins on their ropes, the taxis and people in the
// street, smoke, a helicopter, paragliders, and at night the lamps of the climbers and of the snow groomers.

import { on, pack } from "./brush.js";
import { HELI, GLIDER, GLIDER2, CHOUGH } from "./sprites.js";
import { trainsAt } from "../timetable.js";
import { hash, clamp, smooth } from "../scene/noise.js";

const GAP = 128; // metres of rope between two cabins (in truth they hang closer, but then you would see a chain)
const TRAIN = 46; // metres
const PEOPLE = ["#c8352c", "#2f5c9a", "#e8e2d2", "#3b3a40", "#d9a53a", "#4d7a4e"];

export class Far {
  constructor(season, routes) {
    Object.assign(this, { season, r: routes, rope: 0, spots: [] });
    this.p = [0, 0, 0];
    this.q = [0, 0, 0];
  }

  draw(b, v, s) {
    this.spots.length = 0;
    const day = 1 - s.L.night;
    this.trains(b, v, s, day);
    this.cabins(b, v, s, day);
    this.street(b, v, s, day);
    this.smoke(b, v, s);
    if (day > 0.6) this.air(b, v, s);
    if (s.L.night > 0.4) this.lamps(b, v, s);
  }

  /** Where a thing was drawn, for clicks: id, box. */
  mark(id, x, y, w, h) {
    this.spots.push({ id, x, y, w, h });
  }

  trains(b, v, s, day) {
    const { line, stops } = this.r.rail;
    for (const t of trainsAt(s.min, stops)) {
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      const p = this.p;
      on(line, clamp(t.at, TRAIN / 2, stops[stops.length - 1] - TRAIN / 2), p);
      const d0 = p[2], hh = Math.max(2, Math.round((3.6 * 640) / d0)), n = Math.max(3, Math.round(TRAIN / 2));
      for (let k = 0; k <= n; k++) {
        on(line, clamp(t.at + (k / n - 0.5) * TRAIN, 0, stops[stops.length - 1]), p);
        const x = Math.round(p[0] - v.X), y = Math.round(p[1] - v.Y), gap = Math.abs(k / n - 0.5) < 0.03;
        for (let j = 0; j < hh; j++) {
          const roof = j === hh - 1, win = hh > 3 ? j === hh - 2 : j === 1;
          b.px(x, y - j, day < 0.4 && win && !gap ? 0xff8ed6ff : b.tint(gap ? "#33323a" : roof ? "#c9c4ba" : win && k % 3 ? "#26303f" : "#a32a22", 0.6), p[2], 60);
        }
        if (day < 0.5 && (k === 0 || k === n) && (k === n) === t.up) b.px(x, y - 1, 0xffd8f4ff, p[2], 60);
        x0 = Math.min(x0, x), x1 = Math.max(x1, x), y0 = Math.min(y0, y - hh), y1 = Math.max(y1, y);
      }
      this.mark("train", x0 - 3, y0 - 3, x1 - x0 + 7, y1 - y0 + 6);
    }
  }

  cabins(b, v, s, day) {
    if (s.plant.state === "closed" && s.plant.v < 0.05) return;
    this.rope += s.plant.v * s.dt * 2.4; // a little faster than life
    for (const id of ["furi", "schwarzsee"])
      for (const dir of ["up", "down"]) {
        const line = this.r.lift[id][dir], len = line[line.length - 1], off = dir === "up" ? this.rope % GAP : GAP - (this.rope % GAP);
        for (let m = off; m < len; m += GAP) {
          const [x0, y0, d] = on(line, m, this.p), x = Math.round(x0 - v.X), y = Math.round(y0 - v.Y), w = d < 2000 ? 3 : 2, h = d < 2600 ? 3 : 2;
          for (let j = 0; j <= h; j++) for (let i = 0; i < w; i++) b.px(x + i - 1, y + j + 1, j === 0 ? b.tint("#3c3e45", 0.6) : day < 0.35 ? 0xff9ad8ff : j === 1 && d < 2600 ? b.tint("#2b3646", 0.5) : b.tint(i ? "#d23a2c" : "#e25a40", 0.75), d, 130);
          if (id === "furi") this.mark("gondola", x - 5, y - 4, 11, 12);
        }
      }
  }

  street(b, v, s, day) {
    const line = this.r.street, len = line[line.length - 1], h = s.min / 60, busy = h < 5.5 ? 0.04 : h < 8 ? 0.4 : h < 22 ? 1 : 0.35;
    for (let i = 0; i < 46; i++) {
      if (hash(i, 7, 3) > busy) continue;
      const taxi = i % 5 === 0, sp = (taxi ? 13 : 3.2) * (0.7 + 0.6 * hash(i, 2)), back = i & 1, m = (hash(i, 1) * len + s.t * sp) % len, [x0, y0, d] = on(line, back ? len - m : m, this.p), x = Math.round(x0 - v.X), y = Math.round(y0 - v.Y);
      if (taxi) {
        // the electric taxis: small upright boxes
        for (let j = 0; j < 3; j++) for (let k = 0; k < 4; k++) b.px(x + k, y - 1 - j, b.tint(j === 1 && k ? "#2b3646" : ["#f2efe6", "#3d6f9e", "#c8352c"][i % 3], 0.6 * (s.L.there ?? 1)), d, 7);
        if (day < 0.4) b.px(x + (back ? -1 : 4), y - 1, 0xffb8ecff, d, 7);
      } else {
        const c = b.tint(PEOPLE[i % PEOPLE.length], 0.6 * (s.L.there ?? 1));
        b.px(x, y - 1, c, d, 5);
        b.px(x, y - 2, c, d, 5);
        b.px(x, y - 3, b.tint("#c79a7a", 0.6 * (s.L.there ?? 1)), d, 5);
      }
    }
  }

  smoke(b, v, s) {
    const cold = this.season === "winter" ? 1 : this.season === "summer" ? 0.12 : 0.55, eve = s.min < 560 || s.min > 1010 ? 1 : 0.55, L = s.L;
    const c = pack([0, 1, 2].map((i) => 255 * clamp(L.amb[i] * 1.35 + L.sun[i] * 0.55) ** 0.4545)), lean = -(0.2 + s.wind * 0.03);
    this.r.smoke.forEach(([cx, cy, d], n) => {
      if (hash(n, 4, 4) > cold * eve) return;
      const k = 640 / d, tall = 15 * k * clamp(1.6 - s.wind / 60, 0.45, 1.6);
      for (let p = 0; p < 9; p++) {
        const a = (s.t * 0.13 + p / 9 + hash(n, 8)) % 1, x = cx - v.X + (lean * a * a * 15 + Math.sin(a * 6 + n) * a * 1.5) * k, y = cy - v.Y - a * tall, r = (0.7 + a * 2.4) * k;
        for (let j = Math.floor(y - r); j <= y + r; j++) for (let i = Math.floor(x - r); i <= x + r; i++) if ((i - x) ** 2 + (j - y) ** 2 <= r * r + 0.3) b.mix(i, j, c, 0.5 * (1 - a), d, 60);
      }
    });
  }

  air(b, v, s) {
    // a helicopter every minute and a half, up to the hut or down again
    const T = 96, c = (s.t + (this.call ?? 40)) % T, u = c / 26;
    if (u < 1 && s.wind < 70) {
      const e = u, x = 1010 - 520 * e, y = 330 - 150 * Math.sin(e * 1.45) - 14 * Math.sin(e * 9), d = 900 + 5200 * e;
      if (d < 2600) {
        const k = b.sprite(HELI[(s.t * 15) & 1], x - v.X, y - v.Y, d, { lit: 0.7, flip: true });
        this.mark("heli", ...k);
      } else {
        const X = Math.round(x - v.X), Y = Math.round(y - v.Y);
        for (let i = 0; i < 4; i++) b.px(X + i, Y, b.tint("#c8352c", 0.8), d);
        b.px(X + 1, Y - 1, b.tint("#26303f", 0.5), d);
        if ((s.t * 15) & 1) for (let i = -1; i < 4; i++) b.px(X + i, Y - 2, b.tint("#33323a", 0.4), d);
        this.mark("heli", X - 4, Y - 5, 12, 10);
      }
    }
    // paragliders in the thermals of a warm afternoon
    if (this.season !== "winter" && s.min > 600 && s.min < 1090 && s.wind < 30)
      [[GLIDER, 760, 215, 0], [GLIDER2, 690, 190, 2.4]].forEach(([S, x0, y0, f]) => {
        const a = s.t * 0.16 + f, x = x0 + Math.cos(a) * 62 - v.X, y = y0 + Math.sin(a * 0.7) * 20 + Math.sin(a * 2) * 5 - v.Y;
        this.mark("glider", ...b.sprite(S[0], x, y, 2100, { lit: 0.8, flip: Math.sin(a) > 0 }));
      });
    // choughs over the barn, but never behind the words, where they would look like accents
    const cx = 160 - v.Y < v.words.y ? Math.max(455 - v.X, v.words.x + 94) : 455 - v.X;
    for (let i = 0; i < 5; i++) {
      const a = s.t * (0.34 + i * 0.03) + i * 1.3, x = cx + Math.cos(a) * (48 + i * 10), y = 190 + Math.sin(a) * 26 + i * 7 - v.Y;
      b.sprite(CHOUGH[(s.t * 6 + i) & 1 && Math.sin(a * 1.7) > -0.2 ? 1 : 0], x, y, 230, { lit: 0.3 });
    }
  }

  lamps(b, v, s) {
    const k = smooth(0.4, 0.75, s.L.night), dot = (x, y, c, a, d, slack = 200) => b.mix(x - v.X, y - v.Y, c, a * k, d, slack);
    // the hut, lit all night, and the emergency hut high on the ridge, dark
    const [hx, hy, hd] = this.r.hut;
    for (const i of [0, 1, 2]) dot(hx - 1 + i, hy, 0xff8ad4ff, i === 1 ? 1 : 0.55, hd);
    // the lamps on the ridge: the guides leave first, everybody else after them
    if (this.season !== "winter" && s.min > 236 && s.min < 420) {
      const line = this.r.ridge;
      for (let i = 0; i < 38; i++) {
        const m = (s.min - 240 - i * 1.5 - hash(i, 3, 5) * 3) * 6.6;
        if (m < 0 || m > 1640) continue;
        const [x, y, d] = on(line, m, this.p);
        dot(x + (hash(i, 6) - 0.5) * 3, y + (hash(i, 8) - 0.5) * 2, 0xffd4f4ff, 0.72 + 0.28 * hash((s.t * 3) | 0, i), d);
      }
    }
    // groomers on the pistes above Furi, one with a winch
    if (this.season === "winter" && (s.min > 1040 || s.min < 400)) {
      const line = this.r.lift.schwarzsee.up, len = line[line.length - 1];
      for (let i = 0; i < 3; i++) {
        const a = (s.t * 0.012 * (1 + i * 0.3) + i * 0.37) % 2, m = (a < 1 ? a : 2 - a) * len, [x, y, d] = on(line, m, this.p), X = x + [14, -10, 26][i] + Math.sin(m / 60) * 4, Y = y + [9, 6, 15][i];
        dot(X, Y, 0xffffffff, 1, 0);
        dot(X + 1, Y, 0xffb0e6ff, 0.9, 0);
        for (let q = 1; q < 6; q++) dot(X + (a < 1 ? -q : q), Y + 1, 0xffb0e6ff, 0.4 - q * 0.06, 0);
        if ((s.t * 2) & 1) dot(X, Y - 1, 0xff2a9aff, 0.9, 0);
      }
    }
  }
}
