import { P, hex, mix } from "./color.js";
import { PITCH, ROADS, TRAINING, along, at, polyLength, scaleAt, viewV } from "./geometry.js";
import { hash2, rng } from "./noise.js";
import { S } from "./season.js";

// The living things on the scene, as small sprites: a list of [dx, dy, colour] pixels at a place and a distance.
// compose() hides each pixel behind anything nearer in the land. This is the still picture the worker paints (and the
// page shows until the stage takes over); on the page, js/live/actors.js makes the same people, dogs, tractor, cars
// and birds move, from the sprite makers exported here.
//
// A late afternoon: the club's evening training on the pitch (a small game in bibs, a keeper in the near goal, the
// coach on the touchline, every one of them with a long shadow to the left), walkers on the field road to the chapel,
// a tractor in the fields, cars on the Gäustrasse and the St. Peterstrasse, a red kite over the fields, swallows over
// the pitch in July, starlings over the far hills in September, jackdaws round the tower and smoke from the chimneys
// in January, and in winter, instead of the training, children sledging and a dog on the snowy pitch.

export const SKIN = [hex("#e2b48c"), hex("#c8946a"), hex("#a8724e")];
export const HAIR = [hex("#3a2a1e"), hex("#6a4a2a"), hex("#c8a060"), hex("#1e1a18")];
export const BIB = { a: hex("#f08a24"), b: hex("#2a4a8a"), keeper: hex("#c8e03a"), coach: hex("#2c3242") };
const KITE = { body: hex("#7a3a22"), wing: hex("#5a2c1c"), light: hex("#c27a4a"), tip: hex("#2a1c16") };
export const TRACTOR = { body: hex("#3e7a3a"), dark: hex("#285428"), cab: hex("#2c3242"), wheel: hex("#26211e"), rim: hex("#e0c040") };
export const SMOKE = [hex("#8a8f9c"), hex("#a0a5b2"), hex("#b8bdc8")];

/** A person standing, about four pixels tall: hair, a face, a shirt, shorts or trousers, legs; and a shadow to the left. */
export function person(r, shirt, { shorts = true, run = 0, shadow = 5, legs = hex("#2a2a30") } = {}) {
  const skin = SKIN[Math.floor(r() * SKIN.length)];
  const px = [];
  // the long afternoon shadow, on the ground to the left
  const sh = mix(S.snow ? hex("#8a9ac0") : hex("#2e4a24"), S.shadow, 0.3);
  for (let k = 1; k <= shadow; k++) px.push([-k, 0, sh]);
  px.push([0, -5, HAIR[Math.floor(r() * HAIR.length)]]);
  px.push([0, -4, skin]);
  px.push([0, -3, shirt], [1, -3, mix(shirt, P.ink, 0.25)]);
  px.push([0, -2, shorts ? mix(shirt, P.ink, 0.55) : legs], [1, -2, shorts ? mix(shirt, P.ink, 0.65) : legs]);
  if (run) px.push([run > 0 ? 1 : 0, -1, shorts ? skin : legs]);
  else px.push([0, -1, shorts ? skin : legs], [1, -1, shorts ? skin : legs]);
  return px;
}

export function kite() {
  return [
    [-5, 1, KITE.tip], [-4, 0, KITE.wing], [-3, 0, KITE.wing], [-2, 0, KITE.light], [-1, 0, KITE.body], [0, 0, KITE.body],
    [1, 0, KITE.body], [2, 0, KITE.light], [3, 0, KITE.wing], [4, 0, KITE.wing], [5, 1, KITE.tip], [0, -1, KITE.body],
    [0, 1, KITE.body], [-1, 2, KITE.light], [1, 2, KITE.light],
  ];
}

export const bird = (up, c) => (up ? [[-1, -1, c], [0, 0, c], [1, -1, c]] : [[-1, 0, c], [0, 0, c], [1, 0, c]]);

/** A tractor seen from behind and to the side, with its shadow to the left; a plough or a trailer behind. */
export function tractor(tool) {
  const t = TRACTOR;
  const px = [
    [0, -4, t.cab], [1, -4, t.cab], [2, -4, t.cab],
    [0, -3, t.cab], [1, -3, mix(t.cab, P.glassSky, 0.5)], [2, -3, t.body], [3, -3, t.body], [4, -3, t.body],
    [-1, -2, t.wheel], [0, -2, t.body], [1, -2, t.body], [2, -2, t.body], [3, -2, t.dark], [4, -2, t.dark],
    [-1, -1, t.wheel], [0, -1, t.wheel], [1, -1, t.rim], [3, -1, t.wheel], [4, -1, t.rim],
  ];
  if (tool === "plough") px.push([-2, -1, hex("#7a8288")], [-3, -1, hex("#5e666c")], [-4, -1, hex("#7a8288")]);
  if (tool === "trailer") for (let k = 2; k <= 7; k++) px.push([-k, -3, hex("#9a5a32")], [-k, -2, hex("#7a4426")], ...(k === 3 || k === 6 ? [[-k, -1, t.wheel]] : []));
  for (let k = 1; k <= 6; k++) px.push([-1 - k, 0, mix(hex("#4a3a2a"), S.shadow, 0.3)]);
  return px;
}

export function car(c) {
  return [[0, -1, c], [1, -1, mix(c, P.glass, 0.5)], [2, -1, c], [0, 0, mix(c, P.ink, 0.35)], [1, 0, mix(c, P.ink, 0.35)], [2, 0, mix(c, P.ink, 0.35)]];
}

/**
 * Chimney smoke: soft puffs, rising and drifting with the air (`lean` pixels sideways per row), each a little wider
 * than the last, a lit core and a ragged edge, thinning out towards the end.
 */
export function smoke(lean, h, seed) {
  const px = [];
  for (let k = 0; k < h; k += 2) {
    const t = k / h;
    const cx = lean * k + Math.sin(k * 0.5 + seed) * 0.6;
    const r = 0.8 + t * 2.2;
    for (let dy = -Math.ceil(r); dy <= Math.ceil(r); dy++) {
      for (let dx = -Math.ceil(r); dx <= Math.ceil(r); dx++) {
        const q = (dx * dx + dy * dy) / (r * r);
        if (q > 1) continue;
        const x = Math.round(cx + dx);
        const y = -k + dy;
        if ((q > 0.5 || t > 0.55) && hash2(x + seed * 13, y, 61) < 0.35 + t * 0.5) continue; // the ragged, thinning edge
        px.push([x, y, SMOKE[dx > 0 && dy < 0 ? 2 : q < 0.4 ? 1 : 0]]);
      }
    }
  }
  return px;
}

/** A sledge with a child on it, and a dog. */
export const sledge = (r) => [...person(r, hex("#c8352a"), { shorts: false, shadow: 4 }).map(([x, y, c]) => [x, y + 1, c]), [-1, 0, hex("#8a5a32")], [0, 0, hex("#8a5a32")], [1, 0, hex("#8a5a32")], [2, 0, hex("#5a3a22")]];
export const dog = [[0, -2, hex("#3a2a20")], [1, -1, hex("#5a4030")], [2, -1, hex("#5a4030")], [3, -1, hex("#5a4030")], [1, 0, hex("#3a2a20")], [3, 0, hex("#3a2a20")], [-1, 0, hex("#7a8aa8")], [-2, 0, hex("#7a8aa8")]];

export function lifeSprites(marks) {
  const list = [];
  const r = rng(4242);
  const put = (u, v, px) => {
    const p = at(u, v);
    list.push({ x: Math.round(p.x), y: Math.round(p.y), d: Math.round(viewV(u, v)) - 1, px });
  };
  const { u0, u1, v0, v1 } = PITCH;

  if (!S.snow) {
    // the evening training: a game across the far half in orange and blue bibs, a keeper in each goal, the coach
    for (let i = 0; i < 14; i++) {
      const u = u0 + 6 + r() * (u1 - u0 - 12);
      const v = (v0 + v1) / 2 + 4 + r() * ((v1 - v0) / 2 - 10);
      put(u, v, person(r, i % 2 ? BIB.a : BIB.b, { run: r() < 0.6 ? (r() < 0.5 ? 1 : -1) : 0, shadow: Math.round(4 + scaleAt(u, v) * 1.5) }));
    }
    put(0.5, v1 - 2, person(r, BIB.keeper, { shadow: 5 }));
    put(-1, v0 + 3, person(r, BIB.keeper, { shadow: 6 }));
    // a few at the near end, practising shots on the near goal, and the balls
    for (let i = 0; i < 4; i++) put(-10 + i * 6 + r() * 3, v0 + 14 + r() * 6, person(r, i % 2 ? BIB.a : BIB.b, { shadow: 6 }));
    for (let i = 0; i < 5; i++) put(u0 + 4 + r() * 50, v0 + 8 + r() * 80, [[0, 0, P.flagWhite]]);
    put(u1 + 2.5, 452, person(r, BIB.coach, { shorts: false, shadow: 6 }));
    put(u1 + 2.5, 446, person(r, BIB.coach, { shorts: false, shadow: 6 }));
    // and on the second field, a younger team running round cones
    for (let i = 0; i < 7; i++) put(TRAINING.u0 + 8 + i * 8, TRAINING.v0 + 30 + (i % 3) * 6, person(r, hex("#c8352a"), { run: 1, shadow: 4 }));
    for (let i = 0; i < 6; i++) put(TRAINING.u0 + 6 + i * 11, TRAINING.v0 + 22, [[0, 0, hex("#f08a24")]]);
  } else {
    // January: no training; children sledging on the bank by the clubhouse, a dog running across the pitch's snow
    for (let i = 0; i < 5; i++) put(-60 + i * 9 + r() * 4, 404 + r() * 10, sledge(r));
    put(4, 440, dog);
    put(-2, 436, person(r, hex("#2c3242"), { shorts: false, shadow: 9 }));
  }

  // walkers on the field road to the chapel, and a dog
  const road = (id) => ROADS.find((rd) => rd.id === id).pts;
  const on = (id, k) => along(road(id), polyLength(road(id)) * k);
  const w1 = on("chapelroad", 0.34);
  put(w1.u, w1.v, person(r, hex("#b8352a"), { shorts: false, shadow: 6 }));
  put(w1.u + 1.4, w1.v - 0.6, person(r, S.snow ? hex("#2c3242") : hex("#3f6b8a"), { shorts: false, shadow: 6 }));
  const w2 = on("chapelroad", 0.4);
  put(w2.u, w2.v, dog);

  // the tractor: ploughing beyond the pitch's right in September, drilling in April, with a trailer of straw in July
  if (S.key === "autumn") put(205, 468, tractor("plough"));
  else if (S.key === "spring") put(250, 470, tractor("plough"));
  else if (S.key === "summer") put(420, 480, tractor("trailer"));

  // cars on the Gäustrasse and the St. Peterstrasse
  const colours = [P.flagWhite, hex("#3a4a6a"), hex("#8a8f96"), hex("#b8352a"), hex("#2c3242"), hex("#c8ccd0")];
  [0.08, 0.2, 0.33, 0.55, 0.66].forEach((k, i) => {
    const c = on("gaeustrasse", k);
    put(c.u, c.v, car(colours[i % colours.length]));
  });
  const c = on("peterstrasse", 0.16);
  put(c.u, c.v, car(hex("#c8352a")));

  // smoke: from most chimneys in January, bent right by the Bise (from the north-east: behind the drone, on its
  // left); from a few in September, straight up in the still air
  const chimneys = marks.chimneys || [];
  chimneys.forEach((c, i) => {
    const h = hash2(c.x, c.y, 60);
    const on = S.snow ? h < 0.7 : S.key === "autumn" ? h < 0.08 : false;
    if (on) list.push({ x: c.x, y: c.y - 1, d: c.d - 1, px: smoke(S.snow ? 0.45 : 0.05, S.snow ? 9 + Math.round(h * 8) : 8, i) });
  });

  // a red kite over the fields, all year; swallows over the pitch in July; jackdaws round the tower in winter
  list.push({ x: 880, y: 330, d: 300, px: kite() });
  const ink = mix(P.ink, S.haze, 0.2);
  if (S.key === "summer") for (let i = 0; i < 6; i++) list.push({ x: 560 + Math.round(r() * 90), y: 420 + Math.round(r() * 30), d: 400, px: bird(r() < 0.5, ink) });
  if (S.key === "winter" && marks.spots.tower) {
    const t = marks.spots.tower;
    for (let i = 0; i < 7; i++) list.push({ x: t.x - 20 + Math.round(r() * 44), y: t.top + Math.round(r() * 30), d: 500, px: bird(r() < 0.5, ink) });
  }
  // a flock of starlings in September, wheeling low over the far hills left of the church, against the sky
  if (S.key === "autumn") for (let i = 0; i < 9; i++) list.push({ x: 438 + Math.round(r() * 56), y: 222 + Math.round(r() * 9), d: 3000, px: bird(r() < 0.5, ink) });

  return list;
}
