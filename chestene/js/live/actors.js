import { P, hex, mix } from "../scene/color.js";
import { HG as HGT, PITCH, ROADS, TRAINING, W, along, at, polyLength, viewV } from "../scene/geometry.js";
import { hash2, noise1, rng } from "../scene/noise.js";
import { S } from "../scene/season.js";
import { BIB, HAIR, SKIN, SMOKE, car, kite, sledge, tractor } from "../scene/life.js";
import { F0 } from "../stage.js";

// Everything on the scene that moves on its own, each a function of the stage's time t, so any moment can be drawn
// on its own and a still picture is only t held: the club's evening training on the pitch (a game in bibs over the
// far half, shots on the near goal, the coach on the touchline, the young ones running round cones on the second
// field), or in January children sledging by the clubhouse and a dog on the snow; walkers on the field roads; the
// tractor at work in its field; cars and a plain bus on the Gäustrasse; a red kite over the fields, jackdaws round
// the tower, starlings or swallows by season; smoke from the chimneys, leaning with the wind; the flag at the
// clubhouse; the chestnut's crown swaying a pixel in the gusts. Each is hidden behind whatever stands nearer.
//
// What the visitor sets going (js/live/acts.js) is kept here as a moment it began: a kick-off, walkers setting out
// for the chapel, the tractor sent to a field, the bell (the jackdaws lift off and the tower sways), a shake of the
// tree.
//
// After dark the training goes on under the floodlights, but the young ones have gone home; fewer cars pass, their
// headlights and tail lights on; one walker with a dog and a head torch on the field road, two on the village street;
// the tractor works on with its lights and its amber beacon; the jackdaws sleep on the roofs (until the bell); bats
// hunt round the lamps from April to September, a barn owl glides over the meadows, and a fox crosses the second field.

const INK = P.ink;
const R = Math.round;
const mod = (a, n) => ((a % n) + n) % n;
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const ease = (t) => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;

/**
 * The actors for one world: returns the passes the stage runs (ground: people, tractor, cars; smoke; tower; birds;
 * crown) and what the acts can set going. `env` tells the weather: { weather(), wind(), sunny(), air() }, air()
 * giving the weather's light and air for what moves (a function (colour, pixel, distance) → colour, or null).
 */
/** The walkers' way out, from the village's foot under the chestnut along the field road to the chapel (map u, v). */
export const OUTING = [[60, 383], [134, 389], [144, 372], [148, 352], [156, 348]];

export function makeActors(stage, world, env) {
  const F = stage.F;
  const { depth } = world.land.g;
  const marks = world.marks;
  const spots = marks.spots;
  const winter = S.snow;
  const lang = document.documentElement.lang || "en";
  const night = () => !!(env.night && env.night());
  let rect = null;
  let air = null; // the weather's light and air, for this pass

  // ── drawing, hidden behind nearer land, in the weather's light
  const put = (x, y, c, d) => {
    if (x < rect.x0 || x >= rect.x1 || y < rect.y0 || y >= rect.y1) return;
    if (d && y >= 0) {
      const b = depth[y * W + x];
      if (b !== 0 && b < d) return;
    }
    F[F0 + y * W + x] = air && y >= 0 ? air(c, y * W + x, d) : c;
  };
  /** A light: as it is, not in the weather's light (a headlight, a torch); `k` < 1 mixes it into what is there. */
  const shine = (x, y, c, d, k = 1) => {
    if (x < rect.x0 || x >= rect.x1 || y < rect.y0 || y >= rect.y1) return;
    if (d && y >= 0) {
      const b = depth[y * W + x];
      if (b !== 0 && b < d) return;
    }
    const i = F0 + y * W + x;
    F[i] = k >= 1 ? c : mix(F[i], c, k);
  };
  const LAMP = hex("#fff4d6");
  const TAIL = hex("#ff3b2a");
  const BEAM = hex("#ffe9b0");
  /** A beam on the ground: from (x, y) `n` pixels one way, fading. */
  const beam = (x, y, dir, n, d, k = 0.5) => {
    for (let j = 1; j <= n; j++) shine(x + dir * j, y, BEAM, d, k * (1 - (j - 1) / n));
  };
  const darken = (x, y, d, k) => {
    if (x < rect.x0 || x >= rect.x1 || y < rect.y0 || y >= rect.y1 || y < 0) return;
    const b = depth[y * W + x];
    if (b !== 0 && b < d - 2) return;
    F[F0 + y * W + x] = mix(F[F0 + y * W + x], S.shadow, k);
  };
  const sprite = (x, y, px, d, flip = false) => {
    for (const [dx, dy, c] of px) put(x + (flip ? -dx : dx), y + dy, c, d);
  };
  /** A map point on the screen: x, y (rounded) and its distance. */
  const spot = (u, v) => {
    const p = at(u, v);
    return { x: R(p.x), y: R(p.y), d: R(viewV(u, v)) - 1, s: p.s };
  };

  // ── people: hair, a face, a shirt, shorts or trousers, legs; standing, or in one of two strides
  const people = rng(4242);
  function figure(shirt, { shorts = true, legs = hex("#2a2a30"), r = people } = {}) {
    const skin = SKIN[Math.floor(r() * SKIN.length)];
    const hair = HAIR[Math.floor(r() * HAIR.length)];
    const low = shorts ? mix(shirt, INK, 0.55) : legs;
    return { hair, skin, shirt, side: mix(shirt, INK, 0.25), low, low2: shorts ? mix(shirt, INK, 0.65) : legs, leg: shorts ? skin : legs };
  }
  const SH = () => (env.sunny() ? (winter ? 8 : 5) : 0);
  /** pose: 0 standing, 1 and 2 the strides, 3 jumping (a goal!), 4 lying (the keeper's dive). */
  function drawFigure(f, x, y, d, pose = 0, extra = null) {
    const sh = SH();
    for (let k = 1; k <= sh; k++) darken(x - k, y, d, 0.3);
    if (pose === 4) {
      put(x - 2, y, f.hair, d);
      put(x - 1, y, f.skin, d);
      put(x, y, f.shirt, d);
      put(x + 1, y, f.low, d);
      put(x + 2, y, f.leg, d);
      return;
    }
    const j = pose === 3 ? -1 : 0;
    put(x, y - 5 + j, f.hair, d);
    put(x, y - 4 + j, f.skin, d);
    put(x, y - 3 + j, f.shirt, d);
    put(x + 1, y - 3 + j, f.side, d);
    put(x, y - 2 + j, f.low, d);
    put(x + 1, y - 2 + j, f.low2, d);
    if (pose === 0 || pose === 3) {
      put(x, y - 1 + j, f.leg, d);
      put(x + 1, y - 1 + j, f.leg, d);
    } else put(pose === 1 ? x : x + 1, y - 1, f.leg, d);
    if (extra === "umbrella") {
      const u = hex("#2c3242");
      put(x - 1, y - 6, u, d);
      put(x, y - 7, u, d);
      put(x + 1, y - 6, u, d);
      put(x, y - 6, mix(u, P.flagRed, 0.4), d);
    }
  }
  const stride = (t, k, moving) => (moving ? 1 + (Math.floor(t * 6 + k) & 1) : 0);

  // ── the pitch: the evening training, or children on the snow
  const { u0, u1, v0, v1 } = PITCH;
  const mid = (v0 + v1) / 2;
  const free = (t) => ({ u: 17 * Math.sin(0.29 * t) + 6 * Math.sin(0.83 * t + 1.3), v: 474 + 11 * Math.sin(0.21 * t + 2) + 5 * Math.sin(0.67 * t + 0.4) });
  const homes = [];
  for (const v of [458, 471, 485]) for (const u of [-21, -8, 7, 20]) homes.push({ u, v });
  const kids = winter;
  const team = homes.map((h, i) => {
    const a = i % 2 === 0;
    const r = rng(900 + i);
    const shirt = kids ? [hex("#c8352a"), hex("#2a4a8a"), hex("#3f7a3a")][i % 3] : a ? BIB.a : BIB.b;
    const chaser = i === 5 || i === 6 || i === 9 || i === 2;
    return { ...h, a, f: figure(shirt, { shorts: !kids, r }), k: chaser ? 0.88 : 0.22 + r() * 0.36, lag: chaser ? 0.35 + r() * 0.25 : 0.6 + r() * 0.9, ph: r() * 6 };
  });
  const keeperFar = figure(BIB.keeper);
  const keeperNear = figure(BIB.keeper);
  const shooters = [0, 1, 2, 3].map((k) => figure(k % 2 ? BIB.a : BIB.b));
  const coach = figure(BIB.coach, { shorts: false });
  const coach2 = figure(BIB.coach, { shorts: false });
  const young = Array.from({ length: 7 }, () => figure(hex("#c8352a")));
  const sledgers = Array.from({ length: 5 }, (_, i) => ({ r: rng(70 + i), f: figure(hex(["#c8352a", "#2a4a8a", "#e0b04a", "#3f7a3a", "#8a6fb0"][i]), { shorts: false }) }));
  const sledgePx = sledge(rng(71)).filter(([, dy]) => dy >= -1 && dy <= 0); // the sledge itself, without its child
  const walkerOnSnow = figure(hex("#2c3242"), { shorts: false });

  let kick = null; // { t0 }
  let kidsGame = !winter;
  const KICK = [
    [0, 0, 450],
    [1.2, 0, 450],
    [2.3, -12, 462],
    [3.5, -16, 478],
    [4.5, 6, 489],
    [5.1, 1.5, 501.2],
    [8, 1.5, 501.2],
  ];
  const scripted = (a) => {
    for (let k = 0; k + 1 < KICK.length; k++) {
      const [ta, ua, va] = KICK[k];
      const [tb, ub, vb] = KICK[k + 1];
      if (a <= tb) {
        const s = clamp01((a - ta) / (tb - ta));
        return { u: lerp(ua, ub, s), v: lerp(va, vb, s) };
      }
    }
    return { u: 1.5, v: 501.2 };
  };
  const ball = (t) => {
    if (kick) {
      const a = t - kick.t0;
      if (a >= 0 && a < 8) return scripted(a);
      if (a >= 8 && a < 10) {
        const s = ease((a - 8) / 2);
        const f = free(t);
        return { u: lerp(1.5, f.u, s), v: lerp(501.2, f.v, s) };
      }
    }
    return free(t);
  };
  const goalUntil = () => (kick ? kick.t0 + 8.4 : -1);
  function playerAt(p, t) {
    const b = ball(t - p.lag);
    const a = kick ? t - kick.t0 : 99;
    let k = p.k;
    if (a >= 0 && a < 8.5) k = p.a ? Math.max(k, 0.45) : Math.min(0.95, k + 0.35); // the blues attack
    return {
      u: Math.max(u0 + 1, Math.min(u1 - 1, p.u + (b.u - p.u) * k + Math.sin(t * 0.9 + p.ph) * 1.2)),
      v: Math.max(mid + 1, Math.min(v1 - 1, p.v + (b.v - p.v) * k + Math.cos(t * 0.7 + p.ph * 2) * 0.8)),
    };
  }

  function drawPitch(t) {
    const showGame = kidsGame || kick;
    if (showGame) {
      const a = kick ? t - kick.t0 : 99;
      const party = a > 5.2 && a < 8.4;
      for (const p of team) {
        const q = playerAt(p, t);
        const q2 = playerAt(p, t - 0.2);
        const moving = Math.hypot(q.u - q2.u, q.v - q2.v) > 0.25;
        const s = spot(q.u, q.v);
        const pose = party && !p.a ? (Math.floor(t * 5 + p.ph) & 1 ? 3 : 0) : stride(t, p.ph, moving);
        drawFigure(p.f, s.x, s.y, s.d, pose);
      }
      const b = ball(t);
      const bs = spot(b.u, b.v);
      put(bs.x, bs.y, P.flagWhite, bs.d - 1);
      if (env.sunny()) darken(bs.x - 1, bs.y, bs.d, 0.25);
      // the far keeper follows the ball, and dives (too late) at the shot
      if (!kids || kick) {
        const dive = a > 4.85 && a < 6.5;
        const ku = dive ? -2.5 : Math.max(-3, Math.min(3, b.u * 0.25));
        const k = spot(ku, v1 - 1.5);
        drawFigure(keeperFar, k.x, k.y, k.d, dive ? 4 : 0);
      }
      if (party) goalText(t);
    }
    if (winter) return;
    // shots on the near goal: four take turns; the keeper saves one in three
    const period = 3.2;
    const n = Math.floor(t / period);
    const ph = mod(t, period) / period;
    const who = n % 4;
    const target = (hash2(n, 1, 91) - 0.5) * 6;
    const save = hash2(n, 2, 92) < 0.34;
    shooters.forEach((f, k) => {
      const base = { u: -6 + k * 4, v: 419 + (k & 1) * 2 };
      let pos = base;
      if (k === who && ph < 0.25) pos = { u: base.u, v: base.v - ph * 4 };
      const s = spot(pos.u, pos.v);
      drawFigure(f, s.x, s.y, s.d, k === who && ph < 0.25 ? stride(t, k, true) : 0);
    });
    const from = { u: -6 + who * 4, v: 418 };
    let bp;
    if (ph < 0.25) bp = { u: from.u + 0.6, v: from.v - 1 - ph * 4 };
    else if (ph < 0.45) {
      const s = (ph - 0.25) / 0.2;
      bp = { u: lerp(from.u + 0.6, save ? target * 0.8 : target, s), v: lerp(from.v - 2, save ? 402 : 400.4, s) };
    } else if (ph < 0.8) bp = save ? { u: target * 0.8, v: 402.4 } : { u: target, v: 400.2 };
    else {
      const s = (ph - 0.8) / 0.2;
      const next = { u: -6 + ((who + 1) % 4) * 4 + 0.6, v: 417 };
      bp = { u: lerp(save ? target * 0.8 : target, next.u, s), v: lerp(save ? 402.4 : 400.2, next.v, s) };
    }
    const keeperU = ph < 0.3 ? 0 : lerp(0, target * (save ? 0.9 : 0.4), clamp01((ph - 0.3) / 0.12));
    const ks = spot(keeperU, v0 + 1.6);
    drawFigure(keeperNear, ks.x, ks.y, ks.d, save && ph > 0.38 && ph < 0.7 ? 4 : 0);
    const bs = spot(bp.u, bp.v);
    put(bs.x, bs.y, P.flagWhite, bs.d - 1);
    // the coaches on the touchline
    const c1 = spot(u1 + 2.5, 446 + 7 * Math.sin(t * 0.16));
    drawFigure(coach, c1.x, c1.y, c1.d, stride(t, 0, Math.abs(Math.cos(t * 0.16)) > 0.3));
    const c2 = spot(u1 + 2.5, 452);
    drawFigure(coach2, c2.x, c2.y, c2.d, 0);
    // the young ones round the cones on the second field (at night they have gone home)
    if (night()) return;
    for (let i = 0; i < 6; i++) {
      const c = spot(TRAINING.u0 + 6 + i * 11, TRAINING.v0 + 22);
      put(c.x, c.y, hex("#f08a24"), c.d);
    }
    young.forEach((f, i) => {
      const a = t * 0.22 + i * 0.85;
      const s = spot(86 + 24 * Math.cos(a), 446 + 28 * Math.sin(a));
      drawFigure(f, s.x, s.y, s.d, stride(t, i, true));
    });
  }

  function drawSnowPitch(t) {
    // children sledging down the bank by the clubhouse, and walking back up with their sledges
    sledgers.forEach((k, i) => {
      const c = mod(t + i * 1.9, 9);
      const u = -60 + i * 8;
      if (c < 2.4) {
        const s = ease(c / 2.4);
        const p = spot(u + s * 2, lerp(417, 404, s));
        sprite(p.x, p.y, sledgePx, p.d);
        drawFigure(k.f, p.x, p.y, p.d, 0);
      } else {
        const s = (c - 2.4) / 6.6;
        const p = spot(u + 2 - s * 2, lerp(404, 417, s));
        drawFigure(k.f, p.x, p.y, p.d, stride(t, i, true));
        const q = spot(u + 2 - s * 2 - 0.6, lerp(404, 417, s) + 1.2);
        sprite(q.x, q.y, sledgePx, q.d);
      }
    });
    // a dog racing across the snow, its owner walking the footprints' line
    const dp = mod(t / 6, 2);
    const du = dp < 1 ? lerp(-24, 24, ease(dp)) : lerp(24, -24, ease(dp - 1));
    const ds = spot(du, 441 + Math.sin(t) * 2);
    const left = dp >= 1;
    const dog = [[0, -2], [1, -1], [2, -1], [3, -1]];
    for (const [dx, dy] of dog) put(left ? ds.x - dx : ds.x + dx, ds.y + dy, dx === 0 ? hex("#3a2a20") : hex("#5a4030"), ds.d);
    put(left ? ds.x - 1 : ds.x + 1, ds.y, hex("#3a2a20"), ds.d);
    put(left ? ds.x - 3 : ds.x + 3, ds.y - (Math.floor(t * 8) & 1), hex("#3a2a20"), ds.d);
    const wp = mod(t / 40, 1);
    const ws = spot(-14 + wp * 12, 398 + wp * 40);
    drawFigure(walkerOnSnow, ws.x, ws.y, ws.d, stride(t, 3, true));
  }

  // "GOAL!" or "TOR!", in a tiny pixel face over the far goal, bobbing
  const GLYPHS = {
    G: ["0110", "1000", "1011", "1001", "0111"],
    O: ["0110", "1001", "1001", "1001", "0110"],
    A: ["0110", "1001", "1111", "1001", "1001"],
    L: ["1000", "1000", "1000", "1000", "1111"],
    T: ["111", "010", "010", "010", "010"],
    R: ["1110", "1001", "1110", "1010", "1001"],
    "!": ["1", "1", "1", "0", "1"],
  };
  function goalText(t) {
    const word = lang.startsWith("de") ? "TOR!" : "GOAL!";
    const g = spots.goal2 || { x: 590, y: 449 };
    const widths = [...word].map((ch) => GLYPHS[ch][0].length);
    const total = widths.reduce((a, b) => a + b + 1, -1);
    let x = g.x - (total >> 1);
    const y = g.y - 16 - (Math.floor(t * 4) & 1);
    const fill = hex("#fff6cf");
    [...word].forEach((ch, k) => {
      GLYPHS[ch].forEach((row, j) => {
        [...row].forEach((b, i) => {
          if (b !== "1") return;
          for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1]]) {
            const X = x + i + ox;
            const Y = y + j + oy;
            const glyph = GLYPHS[ch];
            const inside = glyph[j + oy]?.[i + ox] === "1";
            if (!inside) put(X, Y, INK, 0);
          }
        });
      });
      GLYPHS[ch].forEach((row, j) => [...row].forEach((b, i) => b === "1" && put(x + i, y + j, fill, 0)));
      x += widths[k] + 1;
    });
  }

  // ── walkers on the field roads; and, when the visitor asks, a group setting out for the chapel
  const road = (id) => ROADS.find((r) => r.id === id).pts;
  const walkers = [
    { route: road("chapelroad"), a: 0.12, b: 0.86, v: 1.6, ph: 30, people: [figure(hex("#b8352a"), { shorts: false }), figure(winter ? hex("#2c3242") : hex("#3f6b8a"), { shorts: false })], dog: true },
    { route: road("schoolroad"), a: 0.05, b: 0.95, v: 1.7, ph: 300, people: [figure(hex("#5a7a3a"), { shorts: false })] },
    { route: road("peterstrasse"), a: 0.3, b: 0.62, v: 1.4, ph: 90, people: [figure(hex("#e0b04a"), { shorts: false }), figure(hex("#2c3242"), { shorts: false })] },
  ];
  const lens = walkers.map((w) => polyLength(w.route));
  const outing = { pts: OUTING, people: [figure(hex("#8a6fb0"), { shorts: false }), figure(hex("#c8352a"), { shorts: false }), figure(hex("#3f6b8a"), { shorts: false }), figure(hex("#e0b04a"), { shorts: false })], t0: null, v: 3.2 };
  const outLen = polyLength(outing.pts);
  function drawWalkers(t) {
    const brolly = env.weather() === "rain" ? "umbrella" : null;
    const dark = night();
    walkers.forEach((w, n) => {
      if (dark && n === 1) return; // at night nobody on the school road
      const L = lens[n];
      const span = (w.b - w.a) * L;
      const u = mod(w.ph + w.v * t, span * 2);
      const back = u > span;
      const d = w.a * L + (back ? span * 2 - u : u);
      w.people.forEach((f, k) => {
        if (dark && n === 0 && k === 1) return; // one walker with the dog
        const p = along(w.route, d - k * 1.4 * (back ? -1 : 1));
        const s = spot(p.u + p.dv * 0.8 * k, p.v - p.du * 0.8 * k);
        drawFigure(f, s.x, s.y, s.d, stride(t, k + n, true), brolly);
        if (dark && n === 0) {
          // a head torch, its light on the road ahead
          const q = along(w.route, d + (back ? -2 : 2));
          const dir = at(q.u, q.v).x < s.x ? -1 : 1;
          shine(s.x + (dir > 0 ? 1 : 0), s.y - 5, LAMP, s.d);
          beam(s.x, s.y, dir, 3, s.d, 0.35);
        }
      });
      if (w.dog) {
        const p = along(w.route, d + (back ? -3 : 3));
        const s = spot(p.u, p.v);
        const c = hex("#5a4030");
        put(s.x, s.y - 2, hex("#3a2a20"), s.d);
        put(s.x + 1, s.y - 1, c, s.d);
        put(s.x + 2, s.y - 1, c, s.d);
        put(s.x + (Math.floor(t * 8) & 1), s.y, hex("#3a2a20"), s.d);
      }
    });
    if (outing.t0 !== null) {
      const d = Math.min(outLen, (t - outing.t0) * outing.v);
      const there = d >= outLen;
      outing.people.forEach((f, k) => {
        const p = along(outing.pts, Math.max(0, d - k * 2.2));
        const s = spot(p.u + (k & 1) * 1.1, p.v);
        drawFigure(f, s.x, s.y, s.d, there ? 0 : stride(t, k, true), brolly);
        if (dark && !(k & 1)) {
          // every other one with a torch
          shine(s.x + 2, s.y - 3, LAMP, s.d);
          shine(s.x + 3, s.y, BEAM, s.d, 0.4);
          shine(s.x + 4, s.y, BEAM, s.d, 0.25);
        }
      });
    }
  }

  // ── the tractor: at work in its field, or sent to another by the field roads
  const tractorPx = {};
  const toolFor = () => (S.key === "summer" ? "trailer" : S.key === "winter" ? null : "plough");
  const tractorSprite = (tool) => (tractorPx[tool] ??= tractor(tool).filter(([, dy]) => dy < 0));
  const HOME = { spring: { u: [210, 300], v: [420, 520] }, summer: { u: [400, 470], v: [440, 540] }, autumn: { u: [180, 260], v: [420, 520] }, winter: null }[S.key];
  const trac = { legs: null, t0: 0, total: 0, done: null, at: winter ? { u: 128, v: 395, du: 1, dv: 0 } : null, onWork: null, job: null };
  /** Where the tractor is at time t: its place on the map, which way it goes, and whether it is working. */
  function tractorAt(t) {
    if (trac.legs) {
      let a = (t - trac.t0) * 1;
      for (const leg of trac.legs) {
        if (a <= leg.time) {
          const p = along(leg.pts, (a / leg.time) * leg.len);
          return { ...p, leg, a };
        }
        a -= leg.time;
      }
      const last = trac.legs[trac.legs.length - 1];
      const p = along(last.pts, last.len);
      return { ...p, leg: null, parked: true };
    }
    if (trac.at) return { ...trac.at, parked: true };
    if (!HOME) return null;
    // at home: up and down its rows
    const rows = 7;
    const len = HOME.v[1] - HOME.v[0];
    const speed = 3.2;
    const cycle = (len / speed) * rows * 2;
    const a = mod(t, cycle) / (len / speed);
    const row = Math.floor(a);
    const f = a - row;
    const k = row < rows ? row : rows * 2 - 1 - row;
    const u = HOME.u[0] + ((HOME.u[1] - HOME.u[0]) * k) / (rows - 1);
    const up = row % 2 === 0;
    return { u, v: up ? HOME.v[0] + len * f : HOME.v[1] - len * f, du: 0, dv: up ? 1 : -1 };
  }
  let lastWork = null;
  function drawTractor(t) {
    const q = tractorAt(t);
    if (!q) return;
    // the work done since the last frame, handed to the acts to paint into the parcel
    if (q.leg && q.leg.work && trac.onWork) {
      const k = lastWork && lastWork.leg === q.leg ? lastWork.v : q.leg.pts[0][1];
      trac.onWork(q.leg.work, q.u, Math.min(k, q.v), Math.max(k, q.v));
      lastWork = { leg: q.leg, v: q.v };
    } else if (q.parked && trac.job && !trac.job.done) {
      trac.job.done = true;
    }
    const s = spot(q.u, q.v);
    const p0 = at(q.u, q.v);
    const p1 = at(q.u + (q.du || 0), q.v + (q.dv || 0));
    if (Math.abs(p1.x - p0.x) > 0.05) trac.flip = p1.x < p0.x;
    const tool = toolFor();
    const sh = env.sunny() ? 6 : 0;
    for (let k = 1; k <= sh; k++) darken(s.x - 1 - k, s.y, s.d, 0.3);
    const bump = q.parked ? 0 : Math.floor(t * 5) & 1 ? 0 : 0;
    sprite(s.x, s.y + bump, tractorSprite(tool), s.d, !!trac.flip);
    if (night() && !q.parked) {
      // its headlights, and the amber beacon on the cab's roof
      const dir = trac.flip ? -1 : 1;
      shine(s.x + dir * 4, s.y - 3, LAMP, s.d);
      shine(s.x + dir * 5, s.y - 3, BEAM, s.d, 0.45);
      beam(s.x + dir * 4, s.y, dir, 6, s.d, 0.4);
      if (Math.floor(t * 3) % 2) shine(s.x + dir, s.y - 5, hex("#ffae2a"), s.d);
    }
  }
  /** Send the tractor to a parcel: by the field roads, then up and down it in rows. */
  function sendTractor(job, t) {
    const from = tractorAt(t) || { u: 128, v: 395 };
    const route = routeTo(from, job.entry);
    const legs = [];
    const addLeg = (pts, speed, work = null) => {
      const len = polyLength(pts);
      if (len < 0.5) return;
      legs.push({ pts, len, time: len / speed, work });
    };
    addLeg(route, Math.max(9, polyLength(route) / 8)); // there in eight seconds at most (it is in a hurry)
    let prev = route[route.length - 1];
    for (const row of job.rows) {
      addLeg([prev, row[0]], 10);
      addLeg(row, job.speed, job);
      prev = row[1];
    }
    trac.legs = legs;
    trac.t0 = t;
    trac.job = job;
    lastWork = null;
    return legs.reduce((s, l) => s + l.time, 0);
  }

  // ── traffic on the Gäustrasse: cars both ways, and now and then a plain bus; a car on the St. Peterstrasse
  const gaeu = road("gaeustrasse");
  const gLen = polyLength(gaeu);
  const peter = road("peterstrasse");
  const pLen = polyLength(peter);
  const colours = [P.flagWhite, hex("#3a4a6a"), hex("#8a8f96"), hex("#b8352a"), hex("#2c3242"), hex("#c8ccd0"), hex("#5a6e8a")];
  const cars = colours.map((c, i) => ({ px: car(c), dir: i % 2 ? -1 : 1, v: 11 + (i % 3) * 2, ph: i * 190 + hash2(i, 0, 51) * 100 }));
  const BUS = (() => {
    const body = hex("#dfe2e0");
    const glass = hex("#2c3242");
    const px = [];
    for (let x = 0; x < 8; x++) {
      px.push([x, -2, body], [x, -1, x % 2 ? glass : mix(glass, P.glassSky, 0.4)], [x, 0, mix(body, INK, 0.3)]);
    }
    px.push([1, 1, hex("#26211e")], [6, 1, hex("#26211e")], [7, -1, mix(body, INK, 0.15)]);
    return px;
  })();
  const vehicles = [...cars, { px: BUS, dir: 1, v: 10, ph: 520, bus: true }];
  /** A car or the bus at night: its headlights and their beam ahead, its tail lights. */
  const lights = (x, y, d, flip, len) => {
    const dir = flip ? -1 : 1;
    const front = x + dir * (len - 1);
    shine(front, y, LAMP, d);
    shine(front, y - 1, LAMP, d, 0.5);
    beam(front, y, dir, 5, d, 0.55);
    shine(x, y, TAIL, d);
  };
  function drawTraffic(t) {
    const dark = night();
    vehicles.forEach((c, n) => {
      if (dark && !c.bus && n % 2) return; // fewer cars at night
      const span = gLen + (c.bus ? 1400 : 260);
      const d = mod(c.ph + c.v * t, span) - 120;
      if (d < 0 || d > gLen) return;
      const p = along(gaeu, c.dir > 0 ? d : gLen - d);
      const lane = 1.6 * c.dir;
      const s = spot(p.u - p.dv * lane, p.v + p.du * lane);
      const left = at(p.u + p.du, p.v + p.dv).x < at(p.u, p.v).x;
      const flip = c.dir > 0 ? left : !left;
      sprite(s.x, s.y, c.px, s.d, flip);
      if (dark) lights(s.x, s.y, s.d, flip, c.bus ? 8 : 3);
    });
    const d = mod(40 + 12 * t, pLen + 900);
    if (d < pLen) {
      const p = along(peter, d);
      const s = spot(p.u, p.v);
      const flip = at(p.u + p.du, p.v + p.dv).x < at(p.u, p.v).x;
      sprite(s.x, s.y, car(hex("#c8352a")), s.d, flip);
      if (dark) lights(s.x, s.y, s.d, flip, 3);
    }
  }

  // ── the ground pass: everything that walks, drives or plays
  const ground = (t, r) => {
    rect = r;
    air = env.air();
    drawTraffic(t);
    if (winter) drawSnowPitch(t);
    drawPitch(t);
    drawWalkers(t);
    drawTractor(t);
  };

  // ── smoke from the chimneys
  // which chimneys smoke: most in January, more on a grey day than a fine one, none in July
  let chimneys = [];
  let chimneysFor = null;
  const smoking = () => {
    const key = env.weather();
    if (key === chimneysFor) return chimneys;
    chimneysFor = key;
    const grey = ["hochnebel", "rain", "fog", "snow"].includes(key);
    chimneys = (marks.chimneys || []).filter((c) => {
      const h = hash2(c.x, c.y, 60);
      if (S.key === "winter") return h < 0.7;
      if (S.key === "autumn") return h < (grey ? 0.25 : 0.08);
      if (S.key === "spring") return h < (grey ? 0.12 : 0.03);
      return false;
    });
    return chimneys;
  };
  const smokePass = (t, r) => {
    rect = r;
    air = env.air();
    const chimneys = smoking();
    const lean = env.wind().lean;
    const gust = env.wind().gust;
    for (let n = 0; n < chimneys.length; n++) {
      const c = chimneys[n];
      if (c.x < r.x0 - 20 || c.x > r.x1 + 20 || c.y < r.y0 || c.y > r.y1 + 20) continue;
      const h = hash2(c.x, c.y, 60);
      const tall = (winter ? 11 : 8) + h * 7;
      for (let k = 0; k < 5; k++) {
        const age = mod(t * 0.2 + k / 5 + h * 3, 1);
        const g = 1 + gust * (noise1(t * 0.5 + n, 71) - 0.5);
        const cx = c.x + lean * g * age * tall + Math.sin(age * 6 + h * 9) * 0.6 * age;
        const cy = c.y - 1 - age * tall * (1 - Math.min(0.6, Math.abs(lean) * 0.4));
        const rad = 0.6 + age * 2.1;
        const ri = Math.ceil(rad);
        for (let dy = -ri; dy <= ri; dy++) {
          for (let dx = -ri; dx <= ri; dx++) {
            const q = (dx * dx + dy * dy) / (rad * rad);
            if (q > 1) continue;
            const X = R(cx + dx);
            const Y = R(cy + dy);
            if ((q > 0.5 || age > 0.55) && hash2(X + k * 13, Y, 61) < 0.35 + age * 0.55) continue;
            put(X, Y, SMOKE[dx > 0 && dy < 0 ? 2 : q < 0.4 ? 1 : 0], c.d - 1);
          }
        }
      }
    }
  };

  // ── birds
  const ink = mix(INK, S.haze, 0.2);
  const tower = spots.tower;
  const birdAt = (x, y, up, d, c = ink) => {
    put(x, y, c, d);
    put(x - 1, y - (up ? 1 : 0), c, d);
    put(x + 1, y - (up ? 1 : 0), c, d);
  };
  const KITE = kite();
  const roosts = tower ? (marks.roosts || []).filter(([x0, y, x1]) => Math.abs((x0 + x1) / 2 - tower.x) < 70 && y > tower.top && y < tower.top + 120).slice(0, 14) : [];
  let bell = null; // { t0 }
  function birdsPass(t, r) {
    rect = r;
    air = env.air();
    const sun = env.sunny();
    const dark = night();
    if (dark) nightLife(t);
    // a red kite, circling slowly over the fields right of the pitch, its wings now and then tilting
    if (!dark && (sun || env.weather() === "hochnebel")) {
      const a = t * 0.16;
      const x = R(760 + 52 * Math.cos(a));
      const y = R(336 + 15 * Math.sin(a));
      const flip = Math.sin(a) > 0;
      for (const [dx, dy, c] of KITE) put(flip ? x - dx : x + dx, y + dy + (Math.abs(dx) > 3 && Math.floor(t * 0.8) % 5 === 0 ? 1 : 0), c, 300);
    }
    // jackdaws round the tower, more in winter (at night they sleep on the roofs)
    if (tower) {
      const n = dark ? 0 : winter ? 8 : 4;
      for (let i = 0; i < n; i++) {
        const a = t * (0.7 + (i % 3) * 0.12) + i * 1.7;
        const rx = 20 + (i % 4) * 5;
        const x = R(tower.x + rx * Math.cos(a));
        const y = R(tower.top + 14 + 7 * Math.sin(a) + (i % 3) * 3);
        birdAt(x, y, Math.floor(t * 7 + i) & 1, tower.d + R(30 * Math.sin(a)));
      }
      // and those on the ridges round the church: lifted off by the bell, round the tower, then back
      const b = bell ? t - bell.t0 : 99;
      roosts.forEach(([x0, y, x1], i) => {
        const rx = R(lerp(x0, x1, hash2(i, 0, 93)));
        let x = rx;
        let yy = y;
        let flying = false;
        if (b >= 0 && b < 13) {
          const a = t * 0.9 + i * 0.45;
          const ox = tower.x + (34 + (i % 4) * 6) * Math.cos(a);
          const oy = tower.top + 6 + 12 * Math.sin(a) - (i % 3) * 4;
          const s = b < 1.6 ? ease(b / 1.6) : b > 10 ? 1 - ease((b - 10) / 3) : 1;
          x = R(lerp(rx, ox, s));
          yy = R(lerp(y, oy, s));
          flying = s > 0.02;
        }
        if (flying) birdAt(x, yy, Math.floor(t * 8 + i) & 1, 500);
        else put(x, yy - 1, ink, tower.d + 80);
      });
    }
    // starlings in September, wheeling as one over the far hills left of the church
    if (S.key === "autumn" && sun) {
      const cx = 466 + 30 * Math.sin(t * 0.11);
      const cy = 221 + 4 * Math.sin(t * 0.23);
      const th = 0.5 * Math.sin(t * 0.4);
      const sx = 1 + 0.55 * Math.sin(t * 0.53);
      const sy = 1 + 0.45 * Math.cos(t * 0.47);
      for (let i = 0; i < 34; i++) {
        const a = hash2(i, 1, 95) * Math.PI * 2;
        const q = Math.sqrt(hash2(i, 2, 96));
        const ox = Math.cos(a) * q * 26 * sx;
        const oy = Math.sin(a) * q * 6 * sy;
        put(R(cx + ox * Math.cos(th) - oy * Math.sin(th)), R(cy + ox * Math.sin(th) + oy * Math.cos(th)), ink, 3000);
      }
    }
    // swallows low over the pitch in April and July, fast
    if ((S.key === "summer" || S.key === "spring") && sun) {
      for (let i = 0; i < 6; i++) {
        const x = R(590 + 70 * Math.sin(t * 0.9 + i * 1.3) + 20 * Math.sin(t * 2.1 + i));
        const y = R(436 + 14 * Math.sin(t * 1.7 + i * 2));
        birdAt(x, y, Math.floor(t * 9 + i) & 1, 420);
      }
    }
  }

  // ── the night's own: bats round the lamps (April to September, not in the rain), a barn owl gliding over the
  // meadows now and then, a fox crossing the second field and stopping to look up at us, its eyes catching the light
  const BAT = hex("#120f18");
  const OWL = [hex("#efe3c8"), hex("#d9c49a"), hex("#b89a6a")];
  const FOX = [hex("#b5602a"), hex("#8a4420"), hex("#f2eadc"), hex("#2a1a12")];
  const FOX_WAY = [[150, 470], [118, 446], [84, 418], [56, 396], [40, 388]];
  const foxLen = polyLength(FOX_WAY);
  let bats = null;
  function nightLife(t) {
    const key = env.weather();
    const lit = env.lights && env.lights();
    if (!bats && lit) {
      // the floodlights and the nearest lamps, where the moths are
      const heads = [...lit.heads].sort((a, b) => (b.flood ? 1 : 0) - (a.flood ? 1 : 0) || a.d - b.d);
      bats = heads.slice(0, 6);
    }
    if (bats && !winter && key !== "rain" && key !== "snow" && key !== "storm") {
      bats.forEach((h, k) => {
        const a = t * (1.7 + (k % 3) * 0.3) + k * 2.1;
        const rx = h.flood ? 9 : 6;
        const x = R(h.x + rx * Math.sin(a) + 3 * Math.sin(a * 2.7 + k));
        const y = R(h.y + 3 + (h.flood ? 5 : 3) * Math.cos(a * 1.3) + 2 * Math.sin(a * 3.1));
        const up = Math.floor(t * 12 + k) & 1;
        shine(x, y, BAT, 0);
        shine(x - 1, y - up, BAT, 0, 0.85);
        shine(x + 1, y - up, BAT, 0, 0.85);
      });
    }
    // the owl: across the meadows from the right, every forty seconds, gliding with a beat now and then
    {
      const c = mod(t + 12, 40);
      if (c < 14) {
        const s = c / 14;
        const u = lerp(230, -20, s);
        const v = lerp(430, 392, s) + 6 * Math.sin(s * 5);
        const p = at(u, v);
        const lift = R(5 * HGT * p.s);
        const x = R(p.x);
        const y = R(p.y) - lift;
        const d = R(viewV(u, v)) - 2;
        const beat = Math.floor(c * 3) % 5 === 0 ? 1 : 0;
        put(x, y, OWL[0], d);
        put(x - 1, y, OWL[1], d);
        put(x + 1, y, OWL[1], d);
        put(x - 2, y - beat, OWL[2], d);
        put(x + 2, y - beat, OWL[2], d);
        put(x - 1, y - 1, OWL[0], d);
      }
    }
    // the fox: out of the hedge, across the second field, a pause to look at us, and on into the dark by the road
    if (key !== "storm") {
      const c = mod(t + 25, 55);
      const trot = 22;
      if (c < trot + 3) {
        const pause = c > 9 && c < 12;
        const a = c < 9 ? c : c < 12 ? 9 : c - 3;
        const dist = Math.min(foxLen, (a / trot) * foxLen);
        const p = along(FOX_WAY, dist);
        const s = spot(p.u, p.v);
        const dir = at(p.u + p.du, p.v + p.dv).x < s.x ? -1 : 1;
        const step = pause ? 0 : Math.floor(t * 8) & 1;
        put(s.x, s.y - 1, FOX[0], s.d);
        put(s.x - dir, s.y - 1, FOX[0], s.d);
        put(s.x + dir, s.y - 2, FOX[0], s.d); // the head
        put(s.x + dir * 2, s.y - 2, FOX[3], s.d); // the nose
        put(s.x - dir * 2, s.y - 1, FOX[1], s.d); // the brush
        put(s.x - dir * 3, s.y - 1 + step, FOX[2], s.d); // its white tip
        put(s.x + (step ? dir : 0), s.y, FOX[3], s.d);
        put(s.x - dir, s.y, FOX[3], s.d);
        if (pause) shine(s.x + dir, s.y - 2, hex("#d8ff8a"), s.d); // its eyes, catching the light
      }
    }
  }

  // ── the flag at the clubhouse: hanging in still air, flying with the wind, its free end rippling
  const flag = spots.flag ? { x: spots.flag.x - 3, top: spots.flag.y - 2 } : null;
  function flagPass(t, r) {
    rect = r;
    air = env.air();
    if (!flag) return;
    const w = env.wind();
    const s = Math.abs(w.flag) * (0.75 + 0.5 * w.gust * (noise1(t * 0.7, 81) - 0.5));
    const dir = w.flag < 0 ? -1 : 1;
    const red = P.flagRed;
    const white = P.flagWhite;
    const d = (spots.clubhouse?.d || 380) - 9;
    if (s < 0.25) {
      // hanging: a strip down the pole
      for (let y = 0; y < 5; y++) for (let x = 1; x <= 2; x++) put(flag.x + x * dir, flag.top + y, y === 2 && x === 1 ? white : mix(red, INK, x === 2 ? 0.15 : 0), d);
      return;
    }
    const len = s > 0.7 ? 6 : 5;
    const ripple = Math.floor(t * (4 + s * 6)) & 1;
    for (let x = 1; x <= len; x++) {
      const drop = x >= len - 1 && ripple ? 1 : 0;
      for (let y = 0; y < 5; y++) {
        const yy = flag.top + y + drop;
        const cross = (x === 3 && y >= 1 && y <= 3) || (y === 2 && x >= 2 && x <= 4);
        put(flag.x + x * dir, yy, cross ? white : x === len && ripple ? mix(red, INK, 0.2) : red, d);
      }
    }
  }

  // ── the tower's top, swaying a pixel when the bell rings
  let towerSprite = null; // set by the live scene: { L, x, y } graded
  const towerPass = (t, r) => {
    if (!towerSprite) return;
    rect = r;
    air = null; // graded already
    const b = bell ? t - bell.t0 : 99;
    const sway = b >= 0 && b < 3.6 ? R(Math.sin(b * 7.5) * clamp01(1 - b / 3.6) * 1.2) : 0;
    const { L, x, y } = towerSprite;
    const pivot = tower ? tower.cornice - y + 2 : L.h;
    for (let j = 0; j < L.h; j++) {
      const dx = j < pivot - 8 ? sway : 0;
      for (let i = 0; i < L.w; i++) {
        const c = L.d[j * L.w + i];
        if (c >>> 24) put(x + i + dx, y + j, c, 0);
      }
    }
  };

  // ── the chestnut's crown: a pixel of sway in the gusts, a jiggle when shaken
  let crownSprite = null; // set by the live scene (graded, its burrs maybe taken)
  let shake = null; // { t0 }
  const crownPass = (t, r) => {
    if (!crownSprite) return;
    rect = r;
    air = null; // graded already
    const { L, x, y } = crownSprite;
    const w = env.wind();
    const g = w.gust * (noise1(t * 0.9, 83) - 0.5) * 2.4 + (w.lean > 0.3 ? 0.4 : w.lean < -0.3 ? -0.4 : 0);
    let sway = Math.abs(g) > 0.62 ? Math.sign(g) : 0;
    const s = shake ? t - shake.t0 : 99;
    const jiggle = s >= 0 && s < 0.6 ? [1, -1, 1, -1, 1, 0, -1, 0, 1][Math.floor(s * 15)] || 0 : 0;
    const bend = Math.round(L.h * 0.55);
    for (let j = 0; j < L.h; j++) {
      const dx = jiggle + (j < bend ? sway : 0);
      const row = j * L.w;
      for (let i = 0; i < L.w; i++) {
        const c = L.d[row + i];
        if (c >>> 24) put(x + i + dx, y + j, c, 0);
      }
    }
  };

  return {
    passes: { ground, smoke: smokePass, flag: flagPass, tower: towerPass, birds: birdsPass, crown: crownPass },
    setTower: (s) => (towerSprite = s),
    setCrown: (s) => (crownSprite = s),
    kickoff(t) {
      kick = { t0: t };
      kidsGame = true;
      return 8.4;
    },
    goalAt: () => goalUntil(),
    walkersOut(t, still) {
      outing.t0 = still ? t - outLen / outing.v - 1 : t;
      return outLen / outing.v;
    },
    bell(t) {
      bell = { t0: t };
    },
    shake(t) {
      shake = { t0: t };
    },
    tractor: trac,
    tractorAt,
    sendTractor,
  };
}

// ── the field roads, as a graph the tractor can find its way through
const GRAPH = (() => {
  const ids = ["peterstrasse", "chapelroad", "schoolroad"];
  const nodes = [];
  const edges = [];
  for (const id of ids) {
    const pts = ROADS.find((r) => r.id === id).pts;
    pts.forEach((p, k) => {
      nodes.push(p);
      if (k) edges.push([nodes.length - 2, nodes.length - 1]);
    });
  }
  // where two roads meet (or nearly), a way across
  for (let a = 0; a < nodes.length; a++) {
    for (let b = a + 1; b < nodes.length; b++) {
      const d = Math.hypot(nodes[a][0] - nodes[b][0], nodes[a][1] - nodes[b][1]);
      if (d < 130 && !edges.some(([x, y]) => (x === a && y === b) || (x === b && y === a))) edges.push([a, b]);
    }
  }
  const adj = nodes.map(() => []);
  for (const [a, b] of edges) {
    const d = Math.hypot(nodes[a][0] - nodes[b][0], nodes[a][1] - nodes[b][1]);
    adj[a].push([b, d]);
    adj[b].push([a, d]);
  }
  return { nodes, adj };
})();

/** A way from one map point to another by the field roads: a polyline of [u, v]. */
export function routeTo(from, to) {
  const { nodes, adj } = GRAPH;
  const near = (p) => {
    let best = 0;
    let bd = Infinity;
    nodes.forEach((n, k) => {
      const d = Math.hypot(n[0] - p.u, n[1] - p.v);
      if (d < bd) {
        bd = d;
        best = k;
      }
    });
    return best;
  };
  const a = near(from);
  const b = near({ u: to[0], v: to[1] });
  const dist = nodes.map(() => Infinity);
  const prev = nodes.map(() => -1);
  const done = nodes.map(() => false);
  dist[a] = 0;
  for (;;) {
    let k = -1;
    for (let i = 0; i < nodes.length; i++) if (!done[i] && dist[i] < Infinity && (k < 0 || dist[i] < dist[k])) k = i;
    if (k < 0 || k === b) break;
    done[k] = true;
    for (const [n, d] of adj[k]) {
      if (dist[k] + d < dist[n]) {
        dist[n] = dist[k] + d;
        prev[n] = k;
      }
    }
  }
  const path = [];
  for (let k = b; k >= 0; k = prev[k]) path.unshift(nodes[k]);
  return [[from.u, from.v], ...path, to];
}
