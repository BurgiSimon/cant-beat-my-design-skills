// Landmarks below are in the coordinate system of the original prints.
// A stable distribution keeps stars and glints in place across resizes.
const tau = 2 * Math.PI;
const { sin, cos } = Math;
const unit = v => Math.min(1, Math.max(0, v));
const cycle = v => v - Math.floor(v);
export const seed = i => cycle(sin(i * 734.932 + 14.159) * 8312.197);

function glow(g, x, y, radius, color, power) {
  const halo = g.createRadialGradient(x, y, 0, x, y, radius);
  halo.addColorStop(0, color);
  halo.addColorStop(.32, color + "66");
  halo.addColorStop(1, color + "00");
  g.fillStyle = halo;
  g.globalAlpha = unit(power);
  g.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
}

function star(g, x, y, size, brightness, color) {
  const r = Math.max(size * .14, .65);
  g.globalAlpha = unit(brightness);
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(x, y - size);
  g.quadraticCurveTo(x + r, y - r, x + size, y);
  g.quadraticCurveTo(x + r, y + r, x, y + size);
  g.quadraticCurveTo(x - r, y + r, x - size, y);
  g.quadraticCurveTo(x - r, y - r, x, y - size);
  g.fill();
}

// Build wispy banks once. Hundreds of soft, flattened wisps can then drift as one.
function makeMist() {
  const atlas = document.createElement("canvas");
  atlas.width = 640;
  atlas.height = 100;
  const g = atlas.getContext("2d");
  for (let i = 0; i < 180; i++) {
    const x = 90 + 460 * seed(i);
    const y = 50 + sin(x / 45) * 6 + (seed(i + 263) - .5) * 31;
    g.save();
    g.translate(x, y);
    g.scale(1, .08 + seed(i + 100) * .26);
    glow(g, 0, 0, 22 + seed(i + 782) * 68, "#fff6d4", .28 * sin((x - 90) / 460 * Math.PI));
    g.restore();
  }
  return atlas;
}
const mist = makeMist();

function drift(v, height, width, thickness, speed, opacity) {
  const { ctx, w, time, scale, dx, y } = v;
  const span = width * scale;
  for (let i = 0; i < 4; i++) {
    const f = cycle(i / 4 + time * speed / (w + span) + seed(height) * .4);
    ctx.globalAlpha = opacity * (.75 + .25 * sin(time * .42 + i));
    ctx.drawImage(mist, f * (w + span) - span - dx * .48,
      y(height + sin(time * .2 + i) * 10) - thickness * scale * .5, span, thickness * scale);
  }
}

// In a glide the wings hold a dihedral. On a downstroke the wrist leads the wingtips.
function flock(v, coast) {
  const { ctx: g, time: t, x, y, scale } = v;
  const p = cycle(.27 + t / (coast ? 38 : 50));
  const cx = x(1550 - p * 910), cy = y(280 - 100 * sin(p * 4) + (coast ? 128 : 22));
  const birds = coast ? 3 : 6;
  for (let i = 0; i < birds; i++) {
    const phase = t * (9 + seed(i) * 2) + i * 4;
    const flap = unit(3 * sin(t * 1.2 + i * 1.7));
    const shoulder = .15 + .67 * flap * sin(phase);
    const tip = .15 + .68 * flap * sin(phase - .9);
    const wing = scale * (coast ? 14 : 9) * (.58 + .42 * seed(i + 1));
    const bx = cx + (i * 27 + cos(i * 6 + t * .6) * 8) * scale;
    const by = cy + (sin(t * .38 + i) * 8 + (i % 2 ? -i : i) * 8) * scale;
    g.save();
    g.translate(bx, by);
    g.rotate(.22 * sin(t * .48 + i * 2.3));
    g.scale(wing, wing);
    g.globalAlpha = .88 * unit(Math.min(p, 1 - p) * 6);
    g.fillStyle = coast ? "#26536a" : "#542519";
    for (const side of [-1, 1]) {
      g.save();
      g.scale(side, 1);
      g.beginPath();
      g.moveTo(0, 0);
      g.quadraticCurveTo(.35, -.18 - shoulder * .6, .53, -.15 - shoulder * .56);
      g.lineTo(1.06, -shoulder * .56 - tip * .46);
      g.lineTo(.55, -.02 - shoulder * .56);
      g.quadraticCurveTo(.24, -.1 - shoulder * .48, 0, .15);
      g.fill();
      g.restore();
    }
    g.fillStyle = coast ? "#fffaec" : "#431b14";
    g.beginPath();
    g.ellipse(0, .04, .25, .09, -.2, 0, tau);
    g.fill();
    g.restore();
  }
}

// Travel more slowly in screen space as the road winds away from us.
const road = [
  [185,852],[225,835],[314,818],[412,804],[465,797],[496,791],[502,788],
  [496,785],[479,782],[476,780],[481,778],[499,775],[536,770],[552,767],
  [549,765],[537,762],[517,759],[511,757],[517,755],[538,752],[585,747],
];
function desert(v) {
  const { ctx: g, time: t, scale, x, y } = v;
  glow(g, x(1166), y(450), 355 * scale, "#fff09d", .12 + .055 * sin(t * .53));
  drift(v, 558, 745, 45, -9, .22);
  drift(v, 757, 522, 34, 16, .17);
  flock(v, false);
  for (let i = 0; i < 3; i++) {
    const p = cycle(t / 28 + .13 + i / 3);
    const index = (i === 1 ? 1 - p : p) * (road.length - 1);
    const n = Math.min(road.length - 2, Math.floor(index));
    const a = road[n], b = road[n + 1];
    const cx = x(a[0] + (b[0] - a[0]) * (index - n));
    const cy = y(a[1] + (b[1] - a[1]) * (index - n));
    const size = (1 - index / 29) * scale;
    const power = unit(Math.min(p, 1 - p) * 12);
    const color = i === 1 ? "#fffbc6" : "#ffb45c";
    glow(g, cx, cy, 13 * size, color, .86 * power);
    g.globalAlpha = power;
    g.fillStyle = "#fffbd6";
    for (const side of [-1, 1]) g.fillRect(cx + size * side * 1.7, cy - size, size * 1.7, size * 1.7);
  }
}

function pacific(v) {
  const { ctx: g, time: t, x, y, scale } = v;
  const angle = t * tau / 14;
  const length = 610 * scale * cos(angle);
  const reach = Math.abs(cos(angle));
  const lamp = x(1268), glass = y(365);
  // Project a rotating cone from the lantern. It foreshortens as it faces the viewer.
  g.save();
  g.translate(lamp, glass);
  g.rotate(.18 * sin(angle));
  const beam = g.createLinearGradient(0, 0, length, 0);
  beam.addColorStop(0, "#fffac8");
  beam.addColorStop(1, "#fffac800");
  g.fillStyle = beam;
  g.globalAlpha = .42 * reach;
  g.beginPath();
  g.moveTo(0, -3);
  g.lineTo(length, -length * .095);
  g.lineTo(length, length * .095);
  g.lineTo(0, 3);
  g.fill();
  g.restore();
  glow(g, lamp, glass, scale * (29 + 42 * (1 - reach)), "#fffac8", .82 - .5 * reach);
  drift(v, 635, 680, 72, 8, .16);
  // Sun glitter travels in overlapping bands on the ocean, stopping at the rocky shore.
  for (let i = 0; i < 390; i++) {
    const sx = 745 * seed(i), sy = 677 + 103 * seed(491 + i);
    const wave = sin(sy * .27 + t * 1.8 + cos(sx * .02));
    const spark = sin(i * 813 + t * 3.3);
    const b = (wave + spark + .18) / 2;
    if (b < .3) continue;
    const px = x(sx + wave * 3), py = y(sy + wave);
    g.globalAlpha = .86 * unit(b);
    g.fillStyle = "#fffad2";
    g.fillRect(px, py, scale * (2 + b * 12), scale * 1.35);
    if (b > .79) star(g, px, py, scale * (b - .79) * 24, b, "#ffffff");
  }
  flock(v, true);
}

function metro(v) {
  const { ctx: g, time: t, x, y, scale } = v;
  drift(v, 536, 520, 42, 8, .23);
  // A six-car commuter train crossing the viaduct behind the near rooftops.
  g.save();
  g.translate(x(439), y(716));
  g.scale((x(835) - x(439)) / 396, scale);
  g.rotate(.045);
  g.beginPath();
  g.rect(0, -15, 396, 16);
  g.clip();
  const cab = cycle(t / 24 + .36) * 730 - 70;
  for (let i = 0; i < 6; i++) {
    const left = cab - 24 * (i + 1);
    g.globalAlpha = .76;
    g.fillStyle = "#743059";
    g.fillRect(left, -6, 23, 6);
    g.fillStyle = "#f8a399";
    g.fillRect(left, -6, 23, 1);
    g.fillStyle = "#ffe4b4";
    for (let j = 0; j < 5; j++) g.fillRect(left + 2 + j * 4, -4.5, 2.8, 2);
  }
  glow(g, cab, -3, 12, "#fff6b3", 1);
  g.restore();
  for (let i = 0; i < 124; i++) {
    const px = x(260 + seed(i) * 1020);
    const py = y(703 + 67 * seed(i + 290));
    const lit = unit(.6 + 1.75 * sin(t * (.3 + .68 * seed(i)) + i));
    if (lit > 0) {
      glow(g, px, py, 6 * scale, "#ff97ac", lit * .44);
      g.fillStyle = i % 3 ? "#ffefc2" : "#ff5997";
      g.globalAlpha = lit;
      g.fillRect(px, py, 2 * scale, 1.65 * scale);
    }
  }
  glow(g, x(1208), y(653), 76 * scale, "#ffc598", .3 + .13 * sin(t * .9));
  // The jet leaves a pair of fine, evaporating trails high above the skyline.
  const p = cycle(.67 + t / 90);
  const jet = x(2260 * p - 250), altitude = y(398 - 250 * p);
  g.save();
  g.translate(jet, altitude);
  g.scale(scale, scale);
  g.rotate(-.11);
  const line = g.createLinearGradient(-365, 0, -6, 0);
  line.addColorStop(0, "#ffefdf00");
  line.addColorStop(1, "#ffefdfee");
  g.fillStyle = line;
  g.globalAlpha = .7;
  for (const offset of [-1, 1]) {
    g.beginPath();
    g.moveTo(-8, offset * 2);
    g.lineTo(-365, offset * 6);
    g.lineTo(-365, offset * 2);
    g.lineTo(-8, offset * .8);
    g.fill();
  }
  g.fillStyle = "#fff5d6";
  g.fillRect(-6,-1,12,2);
  g.fillRect(-1,-4,2,8);
  g.restore();
}

function alpine(v) {
  const { ctx: g, time: t, x, y, scale } = v;
  drift(v, 665, 800, 112, -8, .27);
  drift(v, 725, 600, 94, 14, .41);
  drift(v, 773, 420, 70, 10, .26);
  const light = unit(sin(.57 * t) * 3 - 1.85);
  glow(g, x(1270), y(426), 47 * scale, "#fff7c6", light * .64);
  star(g, x(1270), y(426), 10 * scale, light, "#fffde8");
  // Small sulphur butterflies skim the treetops. The wing plane turns edge-on each stroke.
  for (let i = 0; i < 4; i++) {
    const f = cycle(.55 + i * .264 - t * .019);
    const bx = x(960 + f * 722), by = y(671 + sin(t * .82 + i) * 42 + cos(i * 23 + t * .35) * 82);
    const wing = .12 + .88 * Math.abs(cos(t * 10 + i * 2.1));
    g.save();
    g.translate(bx, by);
    g.scale(scale, scale);
    g.rotate(sin(t * 1.4 + i) * .42);
    g.fillStyle = i % 2 ? "#fffad7" : "#ffcd58";
    g.globalAlpha = unit(Math.min(f, 1 - f) * 12);
    for (const side of [-1, 1]) {
      g.beginPath();
      g.ellipse(3 * side * wing, -1, 3 * wing, 5, side * .67 * wing, 0, tau);
      g.ellipse(2 * side * wing, 3, 2.4 * wing, 2.8, 0, 0, tau);
      g.fill();
    }
    g.restore();
  }
}

function midnight(v) {
  const { ctx: g, time: t, w, h, x, y, pointer, dx } = v;
  const sky = Math.min(y(598), h * .75);
  const chain = [];
  for (let i = 0; i < 315; i++) {
    const sx = seed(i) * w - dx * .23, sy = seed(363 + i) * sky;
    const proximity = pointer ? unit(1 - Math.hypot(pointer.x - sx, pointer.y - sy) / 125) : 0;
    const intensity = .5 + .5 * sin(t * (1 + seed(793 + i)) + 6 * seed(i));
    const size = i % 9 ? .66 : 1 + intensity * 2;
    star(g, sx, sy, size + proximity * 4, intensity * .8 + proximity, "#fffaff");
    if (proximity > .25 && i % 2) chain.push([sx, sy, proximity]);
  }
  // The hand joins nearby stars into a small constellation.
  g.lineWidth = .85;
  g.strokeStyle = "#dbe2ff";
  for (let n = 1; n < chain.length; n++) {
    const a = chain[n - 1], b = chain[n];
    g.globalAlpha = .6 * Math.min(a[2], b[2]) * unit(2 - Math.hypot(a[0] - b[0], a[1] - b[1]) / 75);
    g.beginPath();
    g.moveTo(a[0], a[1]);
    g.lineTo(b[0], b[1]);
    g.stroke();
  }
  glow(g, x(1387), y(159), 110 * v.scale, "#f6cfde", .12 + .04 * sin(t * .64));
  const age = (t + .4) % 13;
  if (age < 1.9) {
    const offset = seed(Math.floor((t + .4) / 13));
    const mx = w * (.64 + .28 * offset) - age * w * .18;
    const my = sky * (.09 + offset * .23) + age * w * .079;
    const trail = g.createLinearGradient(mx, my, mx + 140, my - 62);
    trail.addColorStop(0, "#ffedff");
    trail.addColorStop(1, "#917dfc00");
    const light = sin(age / 1.9 * Math.PI);
    g.globalAlpha = light;
    g.strokeStyle = trail;
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(mx, my);
    g.lineTo(mx + 140, my - 62);
    g.stroke();
    glow(g, mx, my, 11, "#cdc2ff", .82 * light);
    star(g, mx, my, 4.5, light, "#fffdfc");
  }
}

const painters = { desert, pacific, metro, alpine, midnight };

export function drawLandscape(view) {
  view.ctx.save();
  painters[view.id](view);
  view.ctx.restore();
}
