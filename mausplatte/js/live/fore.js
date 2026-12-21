// Life at the barn: the mice that try the stones, Ida the cat, the goats, the train that passes behind, the wind gauge
// on the roof, and the person who comes when a hand is needed.

import { MOUSE, CAT_SIT, CAT_WALK, GOAT_STAND, HAND, SNOWMAN } from "./sprites.js";
import { hash, clamp } from "../scene/noise.js";

const BARN = 43, FRONT = 40; // metres from us
const pick = (a) => a[Math.floor(Math.random() * a.length)];

export class Fore {
  constructor(season, marks, tell) {
    Object.assign(this, { season, m: marks, tell, mice: [], next: 2.5, tries: 0, spots: [], pass: null });
    this.cat = { x: 178, y: 192, dir: -1, walk: 0, until: 8, to: 178 };
    this.floor = 191; // the row the mice run along
  }

  draw(b, o, s) {
    this.spots.length = 0;
    const { fx, fy } = o;
    this.train(b, fx, fy, s);
    this.gauge(b, fx, fy, s);
    this.goats(b, fx, fy, s);
    this.hand(b, fx, fy, s);
    this.ida(b, fx, fy, s);
    this.mouse(b, fx, fy, s);
  }

  mark(id, box, ref) {
    this.spots.push({ id, x: box[0] - 2, y: box[1] - 2, w: box[2] + 4, h: box[3] + 4, ref });
  }

  /** Sends another mouse. */
  send() {
    const leg = pick(this.m.legs.filter((l) => l.front)), side = Math.random() < 0.5 ? -1 : 1;
    const m = { leg, s: "run", x: side < 0 ? -8 : 236, y: this.floor + Math.random() * 6, dir: -side, t: 0, sp: 34 + Math.random() * 16 };
    this.mice.push(m);
    return m;
  }

  mouse(b, fx, fy, s) {
    this.next -= s.dt;
    if (this.next < 0 && this.mice.length < 3) {
      this.send();
      this.next = s.L.night > 0.5 ? 4 + Math.random() * 5 : 7 + Math.random() * 9;
    }
    for (const m of this.mice) {
      m.t += s.dt;
      const f = MOUSE[(m.t * 12) & 1];
      let turn = 0, flip = m.dir < 0, d = FRONT;
      if (m.s === "run") {
        m.x += m.dir * m.sp * s.dt;
        if ((m.leg.x - m.x) * m.dir <= 0) {
          m.x = m.leg.x;
          m.s = "climb";
          m.t = 0;
        }
      } else if (m.s === "climb") {
        turn = 1;
        d = BARN - 1.2;
        m.y -= 16 * s.dt;
        if (m.y < m.leg.y1 + 8) {
          m.s = "try";
          m.t = 0;
        }
      } else if (m.s === "try") {
        // under the stone: left, right, nothing to hold on to
        turn = 1;
        d = BARN - 1.2;
        m.x = m.leg.x + Math.round(Math.sin(m.t * 7) * Math.min(m.t * 2.4, 3.4));
        if (m.t > 1.7) this.drop(m);
      } else if (m.s === "fall") {
        turn = 3;
        d = BARN - 1.6;
        m.vy += 190 * s.dt;
        m.x += m.dir * 13 * s.dt;
        m.y += m.vy * s.dt;
        if (m.y >= this.floor + 2) {
          m.y = this.floor + 2;
          m.s = "sit";
          m.t = 0;
        }
      } else if (m.s === "sit") {
        if (m.t > 0.7) {
          m.s = "off";
          m.t = 0;
        }
      } else if (m.s === "off") {
        m.x += m.dir * (m.sp + 18) * s.dt;
        if (m.x < -14 || m.x > 250) m.gone = true;
      }
      this.mark("mouse", b.sprite(m.s === "sit" ? MOUSE[0] : f, fx + m.x, fy + m.y, d, { flip, turn, slack: 0.6, lit: 0.6 * (s.L.here ?? 1) }), m);
    }
    this.mice = this.mice.filter((m) => !m.gone);
  }

  drop(m) {
    if (m.s === "fall" || m.s === "off") return false;
    m.s = "fall";
    m.vy = -26;
    m.t = 0;
    m.dir = Math.random() < 0.5 ? -1 : 1;
    this.tries++;
    this.tell("mouse", { tries: this.tries, mouse: m });
    return true;
  }

  ida(b, fx, fy, s) {
    const c = this.cat;
    if (c.walk) {
      c.x += c.dir * 11 * s.dt;
      if ((c.to - c.x) * c.dir <= 0) (c.walk = 0), (c.until = s.t + 14 + Math.random() * 20);
    } else if (s.t > c.until) {
      c.to = pick([178, 199, 150, 22]);
      c.dir = Math.sign(c.to - c.x) || 1;
      c.walk = c.to === Math.round(c.x) ? 0 : 1;
      if (!c.walk) c.until = s.t + 10;
    }
    const f = c.walk ? CAT_WALK[(s.t * 5) & 1] : c.meow > s.t ? CAT_SIT[0] : CAT_SIT[s.t % 7 < 0.2 ? 2 : (s.t * 0.7) & 1];
    this.mark("cat", b.sprite(f, fx + c.x, fy + 194, FRONT - 0.5, { flip: c.walk ? c.dir < 0 : c.x > 100, lit: 0.6 * (s.L.here ?? 1) }));
  }

  goats(b, fx, fy, s) {
    if (s.L.night > 0.6) return;
    if (this.season === "winter") {
      const [x, y, d] = this.m.meadow[2];
      this.mark("snowman", b.sprite(SNOWMAN[0], fx + x, fy + y + 1, d, { lit: 0.7 * (s.L.here ?? 1) }));
      return;
    }
    [0, 1, 3].forEach((k, i) => {
      const [x, y, d] = this.m.meadow[k], up = this.bleat > s.t ? 0 : hash((s.t / 4 + i * 0.37) | 0, i, 6) < 0.3 ? 0 : 1;
      this.mark("goat", b.sprite(GOAT_STAND[up], fx + x + Math.sin(s.t * 0.05 + i) * 5, fy + y + 1, d, { flip: i === 1, lit: 0.7 * (s.L.here ?? 1) }));
    });
  }

  /** Orange, with a tablet, at the cabinet: only there when something needs a hand. */
  hand(b, fx, fy, s) {
    this.here = clamp((this.here ?? 0) + (s.plant.needsHand ? s.dt / 1.6 : -s.dt / 2.2));
    if (this.here <= 0) return;
    const [lx] = this.m.led, x = lx - 34 + 22 * this.here;
    this.mark("hand", b.sprite(HAND[this.here < 1 ? (s.t * 6) & 1 : s.t % 1.4 < 0.2 ? 1 : 0], fx + x, fy + 189, FRONT + 0.5, { flip: false, lit: 0.7 * (s.L.here ?? 1) }));
  }

  gauge(b, fx, fy, s) {
    // three cups, a tail, and the diode on the cabinet
    const [x, y] = this.m.cups, a = (this.spin = (this.spin ?? 0) + s.dt * (0.8 + s.wind * 0.42));
    for (let k = 0; k < 3; k++) {
      const p = a + (k * 2.094), dx = Math.cos(p) * 4.4, front = Math.sin(p) > 0;
      b.px(fx + x + dx, fy + y, b.tint(front ? "#c8352c" : "#7c2a24", 0.7 * (s.L.here ?? 1)), 30);
      b.px(fx + x + dx * 0.5, fy + y, b.tint("#4b4d52", 0.6 * (s.L.here ?? 1)), 30);
      if (front) b.px(fx + x + dx, fy + y + 1, b.tint("#c8352c", 0.4 * (s.L.here ?? 1)), 30);
    }
    const w = clamp(s.wind / 55), n = 9;
    for (let i = 1; i <= n; i++) {
      // the wind sock
      const sag = (1 - w) * i * 0.9 + Math.sin(s.t * (4 + s.wind * 0.1) - i * 0.8) * 0.8 * w, c = b.tint(((i - 1) / 3) & 1 ? "#f2efe6" : "#c8352c", 0.7 * (s.L.here ?? 1));
      for (let j = 0; j < (i < 6 ? 3 : 2); j++) b.px(fx + x - 1 - i * (0.35 + 0.65 * w), fy + y + 7 + j + sag, c, 30);
    }
    const [lx, ly] = this.m.led, bad = s.plant.needsHand, on1 = bad ? (s.t * 3) & 1 : s.t % 2 < 1.7;
    const c = on1 ? (bad ? 0xff1c7aff : 0xff7be05a) : 0xff2c3a2c;
    b.px(fx + lx, fy + ly, c, 30);
    b.px(fx + lx + 1, fy + ly, c, 30);
    if (on1 && s.L.night > 0.3) for (const [i, j] of [[-1, 0], [2, 0], [0, -1], [1, -1], [0, 1], [1, 1]]) b.mix(fx + lx + i, fy + ly + j, c, 0.4);
  }

  /** The train behind the barn, large: two cars, from right to left and uphill. */
  train(b, fx, fy, s) {
    const R = this.m.rail;
    if (!this.pass) return;
    const p = this.pass;
    p.x -= p.v * s.dt;
    const L = 116, n = 2, h = 28, total = n * L + 4;
    if (p.x + total < -20) {
      this.pass = null;
      return;
    }
    const dark = s.L.night > 0.35;
    for (let i = 0; i < total; i++) {
      const X = Math.round(p.x) + i;
      if (X < -4 || X > 330) continue;
      const base = Math.round(R.y + R.dx * (X - R.x)) - 2, car = Math.floor(i / (L + 4)), u = i - car * (L + 4), join = u >= L;
      for (let j = 0; j < h + 4; j++) {
        let c = null;
        if (join) c = j > 4 && j < 20 ? "#2a2a30" : null;
        else {
          const nose = car === 0 ? Math.max(0, 7 - u) : car === n - 1 ? Math.max(0, u - (L - 8)) : 0, top = h - 3 - (nose > 0 ? nose * 0.7 : 0);
          if (j < 3) c = u % 42 > 6 && u % 42 < 26 ? (j < 2 ? "#26262b" : "#4b4d52") : null; // the bogies
          else if (j < 5) c = "#4a201c";
          else if (j <= top) {
            const w = (u - 12) % 15, win = j > 12 && j < 21 && u > 11 && u < L - 10, door = u > 52 && u < 63;
            if (win && w > 1 && !door) c = dark ? "!#ffd98a" : j > 18 ? "#5f7488" : "#2c3848";
            else if (door) c = j > 12 && j < 21 && u !== 57 ? (dark ? "!#ffd98a" : "#33414f") : u === 53 || u === 62 || u === 57 ? "#6d1c17" : "#b8362b";
            else if (nose > 0 && j > 12 && j < 20) c = "#26303f";
            else c = j === 11 || j === 22 ? "#efe6d0" : j > 22 ? "#8c2620" : "#a92e25";
          } else if (j <= top + 2 && nose < 3) c = "#b9b4aa";
          else if (j < h + 4 && u > 34 && u < 46 && car === 0) c = Math.abs(u - 40) === h + 4 - j ? "#3a3b42" : null; // the current collector
        }
        if (c) b.px(fx + X, fy + base - j, b.tint(c, 0.7 * (s.L.here ?? 1)), R.d - 1, 0);
      }
    }
    if (dark) for (const j of [8, 9]) for (const i of [0, 1]) b.px(fx + p.x + i, fy + R.y + R.dx * (p.x - R.x) - j, 0xffd8f4ff, R.d - 2);
    this.mark("bigtrain", [fx + Math.max(-4, p.x), fy + R.y + R.dx * (p.x + 60 - R.x) - 34, Math.min(total, 330 - p.x), 40]);
  }

  /** Lets a train through behind the barn. */
  call() {
    if (!this.pass) this.pass = { x: 262, v: 46 };
  }
}
