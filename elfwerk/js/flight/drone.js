/* How the drone moves when somebody flies it. Pure functions: no DOM, no picture, so checks can fly it in Node.

     let drone = hover([x, y, z], bearing, pitch);
     drone = step(drone, { ahead: 1, side: 0, up: 0, turn: 0, fast: false, look: [0, 0] }, dt, heightAt);
     if (drone.tried) …            // somebody flew at a wall, and this is the moment it stood still; it drifts back by itself then
     const way = route(drone, land(place, drone, heightAt), heightAt);   way.at(t) -> { eye, bearing, pitch }, way.time

   heightAt(x, y) is the highest thing on that square metre, houses and trees included: field(town).

   THE PROMISE   Whatever is higher than the belly of the drone stays four metres away on every side, and whatever is lower stays
   four metres below. Nothing in here can break that: every small step is made only if it holds afterwards as well. */

import { FIELD } from "../town/worker.js";

export const SPEED = 18, FAST = 36, CLIMB = 10, TURN = 70;   // metres and degrees a second
export const GAP = 4, BELLY = 1.5, CEILING = 190;
export const BOUNDS = { x: [-560, 300], y: [-480, 420] };
const BAND = 40;                                             // metres before the edge of the model where it turns back
const HOME = [-130, 20];
const BRAKE = 30;                                            // metres a second, lost every second in front of a wall
const HURDLE = 4.5;                                          // what reaches above its eyes is a wall, over the rest it flies
const TRY = 8, AGAIN = 10;                                   // metres a second that must be taken away; metres until the next try counts
const MOMENT = 1 / 60;
const PITCH = [-60, 15];
const NOSE = 0.4;                                            // seconds it stays up after a try
const BACK = { after: 0.5, far: 5, speed: 7, most: 2.2 };    // then it drifts back, or one could not see what it stopped at: seconds, metres

const rad = Math.PI / 180;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);
const towards = (v, to, by) => v + clamp(to - v, -by, by);
/** The shorter way round from one bearing to another, -180 to 180. */
export const round = (from, to) => ((to - from) % 360 + 540) % 360 - 180;

/** The height field of the town as a function. Outside of it there is only the ground, with room for a tree. */
export const field = ({ heights, groundAt }) => (x, y) => {
  const i = Math.floor(x - FIELD.x0), j = Math.floor(FIELD.y1 - y);
  return i < 0 || j < 0 || i >= FIELD.size || j >= FIELD.size ? groundAt(x, y) + 25 : heights[j * FIELD.size + i] / 2;
};

/** How high the drone has to be at a place to keep its promise there. */
export function floorAt(x, y, heightAt) {
  let floor = heightAt(x, y) + GAP;
  for (let i = Math.floor(x - GAP); i <= x + GAP; i++) for (let j = Math.floor(y - GAP); j <= y + GAP; j++) {
    const dx = Math.max(i - x, 0, x - i - 1), dy = Math.max(j - y, 0, y - j - 1);
    if (dx * dx + dy * dy < GAP * GAP) floor = Math.max(floor, heightAt(i + 0.5, j + 0.5) + BELLY);
  }
  return floor;
}

/** Is the line from one place to another free? The last few metres do not count: that is the thing itself. */
export function free(from, to, heightAt, spare = 5) {
  const way = to.map((v, i) => v - from[i]), far = Math.hypot(...way);
  for (let d = 2; d < far - spare; d += 0.7) {
    const [x, y, z] = from.map((v, i) => v + way[i] * d / far);
    if (heightAt(x, y) > z + 0.3) return false;
  }
  return true;
}

// ---------------------------------------------------------------- by hand

export const hover = (eye, bearing, pitch) => ({
  eye: [...eye], bearing, pitch: clamp(pitch, ...PITCH), speed: [0, 0, 0], spin: 0,
  rush: 0, mark: null, nose: 0, back: false, // how fast it came at the wall; where the last try was; seconds the nose stays up; turning back
  drift: null, // after a try: the way back from the wall, where it began, and for how long already
  tried: false, stopped: false, edge: false,
});

/* What the drone meets on its way, as a circle of four metres that is pushed along `dir`: the wall it will touch first with
   { left, n, top } (metres until then, the direction into the wall, the wall's height), and how fast it should climb for the rest */
function ahead([x, y, z], dir, speed, heightAt) {
  const sight = GAP + 1 + Math.max(speed * speed / 2 / BRAKE, speed * 1.1), reach = Math.ceil(sight);
  let wall = null, hurdles = [];
  for (let i = Math.floor(x) - reach; i <= x + reach; i++) for (let j = Math.floor(y) - reach; j <= y + reach; j++) {
    const cx = i + 0.5 - x, cy = j + 0.5 - y, along = cx * dir[0] + cy * dir[1], beside = cx * dir[1] - cy * dir[0], r = GAP + 0.6;
    if (along < 0 || along > sight + 1 || Math.abs(beside) >= r) continue;
    const top = heightAt(i + 0.5, j + 0.5), under = Math.abs(beside) < 1, need = top - z + (under ? GAP : BELLY);
    if (need <= 0) continue;
    const high = top > z - BELLY, deep = high ? Math.sqrt(r * r - beside * beside) : 0.6, left = Math.max(0, along - deep);
    if (high && (!wall || left < wall.left)) wall = { left, n: [(cx - dir[0] * (along - deep)) / r, (cy - dir[1] * (along - deep)) / r], top };
    if (high || under) hurdles.push([left, need + 0.4]);
  }
  // the wall is as high as what stands right behind its edge: a roof that rises can be flown over, a tower cannot
  const first = Math.min(1e9, ...hurdles.filter(([, need]) => need > HURDLE).map(([left]) => left));
  let climb = 0;
  for (const [left, need] of hurdles) if (left < first - 6) climb = Math.max(climb, need / Math.max(0.15, left / Math.max(speed, 1)));
  if (wall) wall.solid = first < wall.left + 8;
  return { wall, climb };
}

function moment(d, input, dt, heightAt) {
  const a = d.bearing * rad, sin = Math.sin(a), cos = Math.cos(a), top = input.fast ? FAST : SPEED;
  let push = [sin * input.ahead + cos * input.side, cos * input.ahead - sin * input.side];
  let l = Math.hypot(...push);
  push = push.map((v) => v * top / Math.max(1, l));
  if (d.drift) {
    const { way, from, time } = d.drift, stands = time < BACK.after, gone = stands ? 0 : Math.hypot(d.eye[0] - from[0], d.eye[1] - from[1]);
    push = way.map((v) => (stands ? 0 : v * BACK.speed * Math.min(1, (time - BACK.after) / 0.4, (BACK.far - gone) / 2 + 0.1)));
    l = Math.hypot(...push);
    d.drift = gone < BACK.far && time < BACK.most ? { way, from: stands ? [...d.eye] : from, time: time + dt } : null;
  }

  // what it would like to do: full speed after half a second, stop after .4
  let [vx, vy, vz] = d.speed;
  const rate = (l > 0.01 ? Math.max(top, Math.hypot(vx, vy)) / 0.5 : Math.max(SPEED, Math.hypot(vx, vy)) / 0.4) * dt, dx = push[0] - vx, dy = push[1] - vy, gap = Math.hypot(dx, dy);
  if (gap > 0) { vx += dx * Math.min(1, rate / gap); vy += dy * Math.min(1, rate / gap); }

  // towards the edge of the model it gets slower, and turns round
  let swing = 0;
  const side = (at, [low, high], v) => (v > 0 ? high - at : at - low);
  const room = [side(d.eye[0], BOUNDS.x, vx), side(d.eye[1], BOUNDS.y, vy)];
  [vx, vy] = [vx, vy].map((v, i) => clamp(v, -Math.max(0, room[i]) / BAND * FAST, Math.max(0, room[i]) / BAND * FAST));
  const out = [push[0] || vx, push[1] || vy], way = Math.hypot(...out);
  const hx = HOME[0] - d.eye[0], hy = HOME[1] - d.eye[1], off = Math.atan2(out[1] * hx - out[0] * hy, out[0] * hx + out[1] * hy) / rad;
  if (way < 1 || Math.abs(off) < 40) d.back = false;
  else if (out.some((v, i) => Math.abs(v) > way * 0.2 && side(d.eye[i], i ? BOUNDS.y : BOUNDS.x, v) < BAND * 0.75)) d.edge = d.back = true;
  if (d.back) swing = Math.sign(off) * TURN;

  // the brake
  let climb = 0, braking = false;
  for (let turn = 0; turn < 3; turn++) {
    const speed = Math.hypot(vx, vy);
    if (speed < 0.05) break;
    const dir = [vx / speed, vy / speed], see = ahead(d.eye, dir, speed, heightAt), { wall } = see;
    if (!turn) climb = see.climb;
    if (!wall) break;
    const slope = dir[0] * wall.n[0] + dir[1] * wall.n[1], into = speed * slope, may = Math.min(Math.sqrt(2 * BRAKE * wall.left), wall.left / dt) * slope;
    if (into <= may) break;
    braking = true;
    vx -= wall.n[0] * (into - may);
    vy -= wall.n[1] * (into - may);
    d.rush = Math.max(d.rush, into);
    if (wall.left > 1.7) continue;
    // nearly there. Who flies straight at a wall stands in front of it, who comes from the side slides along
    const straight = push[0] * wall.n[0] + push[1] * wall.n[1], along = clamp((Math.sqrt(Math.max(0, 1 - (straight / (Math.hypot(...push) || 1)) ** 2)) - 0.3) * 3, 0, 1);
    const left = vx * wall.n[0] + vy * wall.n[1];
    vx = lerp(wall.n[0] * left, vx, along);
    vy = lerp(wall.n[1] * left, vy, along);
    if (Math.max(d.rush, straight) - may > TRY && wall.solid && !d.mark) {
      d.tried = true;
      d.nose = NOSE;
      d.drift = { way: wall.n.map((v) => -v), from: d.eye, time: 0 };
    }
    if (d.tried || d.mark) d.mark = [...d.eye];
  }
  if (!braking) d.rush = 0;
  if (d.mark && Math.hypot(...d.eye.map((v, i) => v - d.mark[i])) > AGAIN) d.mark = null;

  // up and down; over roofs in its way it rises by itself
  const wish = input.up * CLIMB * (input.fast ? 1.6 : 1), rise = climb > Math.max(wish, 0);
  vz = towards(vz, rise ? Math.max(wish, Math.min(climb, 14)) : wish, (rise ? 60 : 30) * dt);
  let [x, y, z] = d.eye;
  const low = floorAt(x, y, heightAt);
  vz = clamp(vz, -Math.sqrt(2 * BRAKE * Math.max(0, z - low)), Math.sqrt(2 * BRAKE * Math.max(0, CEILING - z)));
  z = clamp(z + vz * dt, low, CEILING);

  // the promise: straight on, or along the wall, or not at all
  const fits = (px, py) => floorAt(px, py, heightAt) <= z;
  const ways = [[vx, vy], [vx, 0], [0, vy]].sort((p, q) => Math.hypot(...q) - Math.hypot(...p));
  [vx, vy] = ways.find(([p, q]) => fits(x + p * dt, y + q * dt)) ?? [0, 0];

  d.eye = [x + vx * dt, y + vy * dt, z];
  d.speed = [vx, vy, vz];
  d.stopped = l > 0.01 && d.mark !== null && Math.hypot(vx, vy) < 1;
  d.spin = towards(d.spin, input.turn * TURN + swing, 400 * dt);
  d.bearing = (d.bearing + d.spin * dt + 360) % 360;
  d.nose = Math.max(0, d.nose - dt);
}

/** The drone a little later. tried: it was flown at a wall; stopped: it stands in front of one; edge: it turns back into the model. */
export function step(drone, input, dt, heightAt) {
  const d = { ...drone, tried: false, stopped: false, edge: false }, [look, nod] = input.look ?? [0, 0];
  d.bearing = (d.bearing + look + 360) % 360;
  d.pitch = clamp(d.pitch + nod, ...PITCH);
  for (let left = dt; left > 1e-6; left -= MOMENT) moment(d, input, Math.min(left, MOMENT), heightAt);
  return d;
}

/** What the camera shows: it leans a little into the flight, and in front of a wall the nose comes up. */
export function camera({ eye, bearing, pitch, speed, nose }) {
  const a = bearing * rad, on = speed[0] * Math.sin(a) + speed[1] * Math.cos(a);
  return { eye, bearing, pitch: clamp(pitch - 2 * on / SPEED + 9 * Math.sin(Math.PI * nose / NOSE), -75, 25) };
}

/** For those who want no motion: six metres, fifteen degrees or a look up or down at once, with the same brake. */
export function hop(drone, input, heightAt) {
  const d = { ...hover(drone.eye, drone.bearing + input.turn * 15, drone.pitch + input.look[1]), mark: drone.mark }, a = d.bearing * rad;
  if (d.mark && Math.hypot(...d.eye.map((v, i) => v - d.mark[i])) > AGAIN) d.mark = null;
  d.bearing = (d.bearing + 360) % 360;
  const way = [Math.sin(a) * input.ahead + Math.cos(a) * input.side, Math.cos(a) * input.ahead - Math.sin(a) * input.side, input.up], l = Math.hypot(...way);
  for (let m = 0; l && m < 6; m += 0.5) {
    const [x, y, z] = d.eye.map((v, i) => v + way[i] / l * 0.5);
    const inside = x > BOUNDS.x[0] && x < BOUNDS.x[1] && y > BOUNDS.y[0] && y < BOUNDS.y[1];
    if (inside && z <= CEILING && floorAt(x, y, heightAt) <= z) { d.eye = [x, y, z]; continue; }
    if (!inside) d.edge = true;
    else if (!input.up) {
      d.stopped = true;
      d.tried = !d.mark;
      d.mark ??= [...d.eye];
    }
    break;
  }
  return d;
}

// ---------------------------------------------------------------- to a place

/* Where to stand: metres away, metres above. The usual one first; the others are for lanes and yards. */
const STANDS = [[22, 9], [20, 14], [26, 13], [16, 17], [13, 21], [28, 24]];

/** The place from which the drone looks at another: { eye, at }. It comes from where it is, if it can see the place from there. */
export function land(at, { eye }, heightAt) {
  const from = Math.atan2(at[0] - eye[0], at[1] - eye[1]), look = [at[0], at[1], at[2] + 1.5];
  let best = null;
  STANDS.forEach(([far, high], i) => {
    for (let k = -11; k <= 12; k++) {
      const a = from + k * 15 * rad, x = clamp(at[0] - Math.sin(a) * far, BOUNDS.x[0] + 15, BOUNDS.x[1] - 15), y = clamp(at[1] - Math.cos(a) * far, BOUNDS.y[0] + 15, BOUNDS.y[1] - 15);
      const z = Math.min(CEILING, Math.max(at[2] + high, floorAt(x, y, heightAt) + 1)), over = z - at[2] - high;
      const cost = Math.abs(k) * 0.5 + i + Math.max(0, over) * 0.3 + (free([x, y, z], look, heightAt) ? 0 : 60);
      if (!best || cost < best.cost) best = { cost, eye: [x, y, z], at };
    }
  });
  return best;
}

/* A smooth line through three points, u from 0 to 1 */
const bow = (a, b, c, u) => {
  const t = u < 0.5 ? u * 2 : u * 2 - 1, [p, q, r, s] = u < 0.5 ? [a, a, b, c] : [a, b, c, c];
  return 0.5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - s) * t * t + (3 * q - p - 3 * r + s) * t ** 3);
};

/** The way there, over everything that stands in between. `to` is { eye, at }, or { eye, bearing, pitch } for a view of its own;
    aside turns the last look away from the place, in degrees [right, up], so that it is not hidden behind a plate. */
export function route(drone, to, heightAt, { time, aside = [0, 0] } = {}) {
  const from = drone.eye, far = Math.hypot(to.eye[0] - from[0], to.eye[1] - from[1]), n = Math.max(24, Math.ceil(far / 2.5));
  const spot = (u) => [lerp(from[0], to.eye[0], u), lerp(from[1], to.eye[1], u)];
  const need = Array.from({ length: n + 1 }, (_, i) => floorAt(...spot(i / n), heightAt) + (i === n ? 0 : 1.5));
  const middle = far < 30 ? (from[2] + to.eye[2]) / 2 : Math.max(...need) - GAP - 1.5 + 14, down = far / n * 1.4;

  // the bow, and where a tower stands too near for it, a steeper way over that
  let z = need.map((_, i) => Math.max(bow(from[2], middle, to.eye[2], i / n), ...need.map((h, j) => h - Math.abs(i - j) * down)));
  for (let k = 0; k < 6; k++) z = z.map((v, i) => Math.max(need[i], (z[Math.max(0, i - 1)] + 2 * v + z[Math.min(n, i + 1)]) / 4));
  const points = [from, ...z.map((h, i) => [...spot(i / n), Math.min(CEILING, h)]), to.eye], at = [0];
  points[1][2] = Math.max(points[1][2], from[2]);
  for (let i = 1; i < points.length; i++) at.push(at[i - 1] + Math.hypot(...points[i].map((v, k) => v - points[i - 1][k])));
  const length = at.at(-1);
  const place = (d) => {
    const i = Math.max(1, at.findIndex((v) => v >= d - 1e-9)), t = at[i] > at[i - 1] ? clamp((d - at[i - 1]) / (at[i] - at[i - 1]), 0, 1) : 1;
    return points[i - 1].map((v, k) => lerp(v, points[i][k], t));
  };

  // where it looks: more and more at the place, and never round in a jerk
  const M = 60, looks = [];
  for (let i = 0; i <= M; i++) {
    const eye = place(length * ease(i / M)), w = ease(clamp(i / M / 0.75, 0, 1));
    const see = to.at ? sight(eye, to.at) : to, b = (to.at ? see.bearing : to.bearing) + aside[0], last = looks.at(-1)?.[0] ?? drone.bearing;
    const full = last + round(last, b);
    looks.push([drone.bearing + (full - drone.bearing) * w, lerp(drone.pitch, clamp((to.at ? Math.max(-50, see.pitch) : to.pitch) + aside[1], ...PITCH), w)]);
  }
  const mean = (i, k) => { const r = Math.min(9, i, M - i); let sum = 0; for (let j = i - r; j <= i + r; j++) sum += looks[j][k]; return sum / (2 * r + 1); };
  const smooth = looks.map((_, i) => [mean(i, 0), mean(i, 1)]);

  return {
    time: time ?? clamp(Math.max(length / 36, Math.abs(looks.at(-1)[0] - drone.bearing) / 45), 1.6, 7),
    at(u) {
      const v = clamp(u, 0, 1), i = Math.min(M - 1, Math.floor(v * M)), t = v * M - i;
      return { eye: place(length * ease(v)), bearing: (lerp(smooth[i][0], smooth[i + 1][0], t) + 720) % 360, pitch: lerp(smooth[i][1], smooth[i + 1][1], t) };
    },
  };
}

/** Bearing and pitch from an eye to a place. */
export function sight(eye, at) {
  const x = at[0] - eye[0], y = at[1] - eye[1];
  return { bearing: (Math.atan2(x, y) / rad + 360) % 360, pitch: Math.atan2(at[2] - eye[2], Math.hypot(x, y)) / rad };
}
