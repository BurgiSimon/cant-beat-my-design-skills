import { seed } from "./landscapes.js";

const { sin, cos, PI } = Math;
const tau = PI * 2;
const cycle = n => n - Math.floor(n);
const ink = {
  desert: ["#391c1b", "#211819", "#e87b40"],
  midnight: ["#161632", "#0b0b1a", "#837be1"],
  alpine: ["#12352f", "#0e2422", "#d9e98d"],
  pacific: ["#14405a", "#071e31", "#ffc449"],
  metro: ["#451f40", "#231729", "#ffc2be"],
};

// The travelling disturbance reaches the near grasses before it dies out.
function wind(view, x, y, phase) {
  const { pointer, time: t, waves } = view;
  let push = sin(t * 1.12 - x * .008 + phase) * .48 + sin(t * 1.93 + x * .013) * .21;
  if (pointer) {
    const dx = x - pointer.x;
    const r = Math.hypot(dx, y - pointer.y);
    if (r < 160) push += 1.8 * Math.tanh(dx / 30) * (1 - r / 160);
  }
  for (const pulse of waves) {
    const age = t - pulse.time;
    const front = (Math.hypot(x - pulse.x, y - pulse.y) - age * 420) / 78;
    if (Math.abs(front) < 1) push += Math.sign(x - pulse.x) * cos(front * PI / 2) * Math.exp(-age);
  }
  return push;
}

// One tapered blade or needle following the arc of its midrib.
function leaf(g, x, y, endX, endY, width, bend) {
  const mx = (x + endX) / 2 + bend;
  const my = (y + endY) / 2 - Math.abs(endX - x) * .19;
  g.moveTo(x - width, y);
  g.quadraticCurveTo(mx - width * .45, my, endX, endY);
  g.quadraticCurveTo(mx + width * .68, my + width, x + width, y);
}

function grass(v, side, layer, color, rim) {
  const { ctx: g, time, id, unit: u, dx, dy, w, h } = v;
  const coast = id === "pacific";
  const near = layer === 1;
  const depth = near ? 4.8 : 2.6;
  const count = coast ? 48 : 57;
  const base = h * (near ? .92 : .9) - dy * depth;
  // Bring the foot of each clump down into the near hillside.
  const slope = side < 0 ? 75 : 24;
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(side < 0 ? w : 0, h);
  for (let i = -10; i <= 64; i++) {
    const f = i / 64;
    const x = (side < 0 ? w : 0) + (f - .12) * u * 330 * side - dx * depth;
    g.lineTo(x, base - ((1 - f) * slope + 15 * seed(i)) * u);
  }
  g.lineTo((side < 0 ? w : 0) + 310 * side * u - dx * depth, h);
  g.fill();
  for (let i = 0; i < count; i++) {
    const k = i + layer * 500 + side * 200;
    const density = seed(k);
    const x = (side < 0 ? w : 0) + (density - .12) * u * 330 * side - dx * depth;
    const y = base - (1 - density) * u * slope;
    if (x < -145 * u || x > w + 145 * u) continue;
    const tuft = (1.2 - density * .86) * u * (near ? 1 : .76);
    const length = (56 + seed(k + 112) * 96) * tuft;
    const force = wind(v, x, y - length, layer + seed(k + 9) * .4);
    const lean = (seed(k + 32) - .31) * side * .9 + force * .19;
    const tipX = x + length * lean, tipY = y - length * (1 - Math.abs(lean) * .15);
    g.fillStyle = color;
    g.beginPath();
    leaf(g, x, y + 12, tipX, tipY, tuft * 1.8, -lean * length * .38);
    for (let n = 1; n <= 4; n++) {
      const s = n * 329 + k;
      const spread = (seed(s) - .5) * 1.62;
      const l = length * (.18 + .7 * seed(s + 77));
      leaf(g, x, y + 6, x + l * (lean + spread), y - l, tuft * (1.2 + seed(s + 113) * 3), -spread * l * .27);
    }
    g.fill();
    if (i % 3 !== 0 || density > .76) continue;
    // Flower heads and oat awns turn with the tangent of the stalk.
    g.save();
    g.translate(tipX, tipY);
    g.rotate(Math.atan(lean * 1.6) + sin(time * 1.6 + i) * .06);
    g.scale(tuft, tuft);
    if (coast) {
      for (let n = -1; n <= 1; n++) {
        g.fillStyle = ["#b75428", "#ea8138", "#ffbf56"][n + 1];
        g.beginPath();
        g.ellipse(n * 4, -5, 4, 6.8, n * .69, 0, tau);
        g.fill();
      }
    } else {
      g.beginPath();
      leaf(g, 0, 0, 0, -32, .75, 0);
      for (let j = 0; j < 11; j++) {
        const sign = j % 2 ? 1 : -1;
        leaf(g, 0, -j * 2.2, sign * (6 - j * .36), -j * 2.2 - 9, 1, .3);
      }
      g.fill();
      g.globalAlpha = .56;
      g.fillStyle = rim;
      g.fillRect(-1, -32, .8, 15);
    }
    g.restore();
  }
}

// Paint the irregular, overlapping sprays once. The trunk bends about its root.
const firs = new Map();
function fir(v, baseX, baseY, height, phase, color) {
  const key = color + phase;
  if (!firs.has(key)) {
    const fir = document.createElement("canvas");
    fir.width = 380;
    fir.height = 640;
    const g = fir.getContext("2d");
    g.translate(190, 0);
    g.fillStyle = g.strokeStyle = color;
    g.beginPath();
    leaf(g, 0, 640, 0, 0, 10, 0);
    g.fill();
    for (let j = 1; j < 100; j++) {
      const f = j / 100;
      const k = j + phase * 101;
      const y = f * 585;
      const span = (10 + f * 171) * (.38 + .62 * seed(k));
      const side = j % 2 ? -1 : 1;
      const droop = .24 + .54 * seed(k + 125);
      g.lineWidth = 1 + f * 3;
      g.beginPath();
      g.moveTo(0, y);
      g.quadraticCurveTo(side * span / 2, y + span * droop, side * span, y + span * droop);
      g.stroke();
      g.beginPath();
      for (let n = 0; n < 36; n++) {
        const p = n / 36;
        const x = p * span * side, py = y + span * p * (2 - p) * droop;
        const tip = (9 + span * .29) * (.3 + seed(k * 36 + n)) * (1 - p * .6);
        leaf(g, x, py, x + tip * side * .62, py + (n % 2 ? -.65 : .83) * tip, 1.2 + f * 5, 1);
      }
      g.fill();
    }
    firs.set(key, fir);
  }
  const g = v.ctx;
  const flex = wind(v, baseX, baseY - height, phase);
  g.save();
  g.translate(baseX, baseY);
  g.transform(1, 0, -.027 * flex, 1, 0, 0);
  g.drawImage(firs.get(key), -height * 190 / 640, -height, height * 380 / 640, height);
  g.restore();
}

function bough(v, side, color) {
  const { ctx: g, time, w, h, unit: u, dx, dy } = v;
  const gust = wind(v, side < 0 ? w : 0, h * .76, side);
  g.save();
  g.translate((side < 0 ? w : 0) - dx * 4, h * .87 - dy * 4);
  g.scale(side * u, u);
  g.rotate(.016 * gust);
  g.strokeStyle = color;
  g.lineCap = "round";
  for (let i = 0; i < 7; i++) {
    const endX = 24 + seed(i + side * 80) * 155;
    const y = -36 - seed(i + 190) * (side > 0 ? 83 : 147) + 3 * sin(time + i * .3) + gust * 4;
    g.lineWidth = 2.7;
    g.beginPath();
    g.moveTo(-60, 24);
    g.quadraticCurveTo(endX * .23, y * .75, endX, y);
    g.stroke();
    for (let j = 0; j < 9; j++) {
      const k = i * 196 + j;
      const p = .42 + .58 * seed(k + 155);
      const x = -60 * (1 - p) ** 2 + endX * p * (.46 + .54 * p);
      const py = y * p * (1.5 - .5 * p) + 24 * (1 - p) ** 2;
      const a = x + 7 + 43 * seed(k);
      const b = py - 39 * seed(k + 46) + 10 + gust * 3;
      g.lineWidth = 1.4;
      g.beginPath();
      g.moveTo(x, py);
      g.quadraticCurveTo(a - 7, py, a, b);
      g.stroke();
      for (let n = 0; n < 20; n++) {
        const index = 20 * k + n;
        const cx = a + 31 * seed(index) - 16;
        const cy = b + 18 * seed(index + 728) - 9;
        g.beginPath();
        if (n % 5) {
          g.fillStyle = color;
          g.ellipse(cx, cy, 5, 2.1, sin(index) + gust * .22, 0, tau);
        } else {
          g.fillStyle = n % 10 ? "#ca748a" : "#843c66";
          for (let m = 0; m < 5; m++) {
            const angle = m * tau / 5;
            g.moveTo(cx, cy);
            g.ellipse(cx + 1.45 * cos(angle), cy + 1.45 * sin(angle), 2, 1.26, angle, 0, tau);
          }
        }
        g.fill();
      }
    }
  }
  g.restore();
}

function air(v) {
  const { ctx: g, w, h, time, id, dx, dy, pointer, waves } = v;
  const petals = id === "metro";
  const count = petals ? 42 : 94;
  const color = id === "alpine" ? "#fff5ad" : id === "pacific" ? "#fffdf2" : "#ffe6a3";
  for (let i = 0; i < count; i++) {
    const d = .24 + seed(i + 233) * .96;
    const t = time * d;
    const p = cycle(seed(i + 12) + t * .046);
    let x = cycle(seed(i + 568) + t * .012) * (w + 140) - 70;
    let y = h * (petals ? .08 + p * .84 : .92 - p * .57);
    x += sin(t + i * 71) * (petals ? 26 : 12) - dx * d * 4;
    y += cos(t * .84 + i) * 14 - dy * d * 3;
    if (pointer) {
      const reach = Math.max(0, 1 - Math.hypot(pointer.x - x, pointer.y - y) / 125);
      x += (x - pointer.x) * reach;
      y += (y - pointer.y) * reach;
    }
    for (const pulse of waves) {
      const age = time - pulse.time;
      const r = Math.hypot(x - pulse.x, y - pulse.y);
      const strength = Math.max(0, 1 - Math.abs(r - age * 196) / 114) * Math.exp(-age);
      x += (x - pulse.x) * strength * .66;
      y += (y - pulse.y) * strength * .66;
    }
    g.globalAlpha = sin(p * PI) * d * (.48 + .23 * sin(t * 2.2 + i));
    g.beginPath();
    if (petals) {
      const angle = t * 2.5 + i;
      g.fillStyle = i % 4 ? "#fff2dd" : "#a13558";
      g.ellipse(x, y, 5.4 * d, 3 * d * Math.abs(cos(angle)), sin(angle * .71), 0, tau);
    } else {
      g.fillStyle = color;
      g.arc(x, y, 1.8 * d ** 2, 0, tau);
    }
    g.fill();
  }
}

export function drawForeground(v) {
  const { ctx: g, id, w, h, unit: u, dx, dy } = v;
  const [far, near, rim] = ink[id];
  g.save();
  for (const side of [-1, 1]) {
    if (id === "alpine") {
      for (let i = 0; i < 6; i++) {
        const layer = 3.2 + i % 2 * 2;
        const x = (side === -1 ? w : 0) + (i * 49 - 21) * side * u - dx * layer;
        const height = (250 + 51 * sin(i * 21 + side) - i * 28) * u;
        fir(v, x, .91 * h - dy * layer, height, i + side, i % 2 ? near : far);
      }
    } else if (id === "metro") {
      bough(v, side, near);
    } else {
      grass(v, side, 0, far, rim);
      grass(v, side, 1, near, rim);
    }
  }
  if (id !== "midnight") air(v);
  g.restore();
}
