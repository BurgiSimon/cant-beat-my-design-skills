import { hex } from "../scene/color.js";
import { FLAG, Layer } from "../scene/layer.js";
import { HIT } from "../scene/marks.js";
import { W, along, at, polyLength } from "../scene/geometry.js";
import { S, setSeason } from "../scene/season.js";
import { cropOf } from "../scene/fields.js";
import { airFor, cloudShadows, cloudsFor, fits, fogWisps, gradeLand, lightning, lineFor, NAMES, nextWeather, precipitation, puddleRings, rainShaft, skyFor, snowSettling, sunny, windOf } from "./weather.js";
import { OUTING, makeActors } from "./actors.js";
import { makeEffects, systemOf } from "./acts.js";
import { nightPost } from "../scene/night.js";
import { lightsPass, nightAir, nightClouds, nightLine, nightOpts, nightSkyFor, skyPass, starry } from "./night.js";
import { DE, L } from "../lang.js";

// The living scene: one painted world on the stage, in one weather, with everything that moves on it and everything
// the visitor can set going. main.js frames the window and turns the seasons (a new paint, in the worker); this
// changes the weather (no paint: the land is graded again from its planes), knows what lies under a point of the
// picture, and acts. What it says it did goes to `onChange`, for the page's live region and the almanac.
//
// At night (`night`: the lights and the clear night the worker made, scene/night.js) every weather goes on: its grade
// is followed by the night's (moonlight, the lamps, the windows, the floodlights), its sky and clouds are the night's,
// the stars and the moon come out where the sky is clear, and the small lights live (js/live/night.js).
//
// Hooks: `stage.passes` is a plain list, each pass (t, rect) drawing into the frame; `world` keeps every painted layer
// and the land's planes; `truth` is the land as painted (with the tower's top and the flag lifted out, as sprites of
// their own), `landNow` the land as the weather (and the night) shows it.

const STORM_STRIKES = 26; // seconds the storm strikes for
const STORM_CLEARS = 32; // and when it has passed over

const PRIORITY = { chestnut: 0, bell: 1, chapel: 2, barn: 3, orchard: 4, pitch: 5, alps: 6, parcel: 7, sky: 8 };

// the parcels, where they lie, for the words: the field … (on the screen as the drone sees them)
const PLACES = DE
  ? {
      1: "vorne links in der Ecke",
      2: "links vom Platz, unter dem Dorf",
      3: "vor dem Platz",
      4: "rund um den Kastanienbaum",
      5: "rechts vom Kastanienbaum",
      6: "draussen gegen die Kapelle",
      7: "neben dem Trainingsplatz",
      8: "ganz rechts, hinter der Kapelle",
    }
  : {
      1: "in the near left corner",
      2: "left of the pitch, under the village",
      3: "in front of the pitch",
      4: "round the chestnut tree",
      5: "right of the chestnut tree",
      6: "out towards the chapel",
      7: "beside the training field",
      8: "on the far right, past the chapel",
    };
const CROPS = DE
  ? { plough: "Acker", meadow: "Wiese", mown: "gemähte Wiese", pasture: "Weide", maize: "Maisfeld", beet: "Rübenfeld", wheat: "Weizenfeld", potatoes: "Kartoffelacker", stubble: "Stoppelfeld" }
  : { plough: "ploughed field", meadow: "meadow", mown: "mown meadow", pasture: "pasture", maize: "maize field", beet: "beet field", wheat: "wheat field", potatoes: "potato field", stubble: "stubble field" };
// (German: where the tractor goes, the parcel in the dative)
const TO_DE = { plough: "zum Acker", meadow: "zur Wiese", mown: "zur gemähten Wiese", pasture: "zur Weide", maize: "zum Maisfeld", beet: "zum Rübenfeld", wheat: "zum Weizenfeld", potatoes: "zum Kartoffelacker", stubble: "zum Stoppelfeld" };
const SPECIES_DE = { apple: "Apfelbaum", pear: "Birnbaum", cherry: "Kirschbaum", plum: "Zwetschgenbaum", walnut: "Nussbaum" };

export class Live {
  constructor(stage, { still = false, onChange = () => {} } = {}) {
    this.stage = stage;
    this.still = still;
    this.onChange = onChange;
    this.world = null;
    this.key = "clear";
    this.wind = windOf("autumn", "clear");
    this.air = () => this.airFn;
    this.airFn = null;
    this.collected = 0;
    this.started = 0; // when the weather came (stage seconds)
    this.names = NAMES;
    this.night = null; // the night of this world, when it is dark
    this.moon = null; // where main.js has put the moon: { x, y } in world pixels
  }

  /** Whether the sun reaches the ground. */
  sunny() {
    return !this.night && sunny(this.key);
  }

  /** A newly painted world: lift the sprites out of the land, cast the actors, and show it in `key`'s weather (at night, if `night` is its night). */
  setWorld(world, key = this.key, night = null) {
    setSeason(world.season);
    this.world = world;
    this.night = night;
    this.truth = lift(world);
    world.softShadow = softEdge(world);
    const env = { weather: () => this.key, wind: () => this.wind, sunny: () => this.sunny(), night: () => !!this.night, air: () => this.airFn, lights: () => this.night };
    this.actors = makeActors(this.stage, world, env);
    const scene = this;
    this.effects = makeEffects(this.stage, world, this.actors, {
      get truth() {
        return scene.truth;
      },
      get landNow() {
        return scene.landNow;
      },
      get grade() {
        return scene.grade;
      },
      air: () => this.airFn,
      sunny: () => this.sunny(),
      night: () => !!this.night,
      crownChanged: () => this.gradeCrown(),
      onCollected: (n) => {
        this.collected = n;
        this.onChange({ type: "collected", n });
      },
    });
    this.effects.collected = this.collected;
    this.rain = (world.marks.orchard || []).filter((o) => o.where === "rain").sort((a, b) => a.x - b.x);
    this.hedge = new Set((world.marks.orchard || []).filter((o) => o.where === "hedge" || o.where === "chapel").map((o) => o.id));
    this.way = wayOut(world);
    this.setWeather(fits(S.key, key) ? key : "clear");
  }

  /** Day or night, for the same world: `night` its night, or null for the day. The weather stays. */
  setNight(night) {
    this.night = night;
    this.setWeather(this.key);
  }

  /** The weather now: the land graded again, the sky and the clouds, and the passes that move with it. */
  setWeather(key) {
    const world = this.world;
    const stage = this.stage;
    const night = this.night;
    this.key = key;
    this.wind = windOf(S.key, key);
    this.started = stage.now();
    let { land, grade, fogA } = gradeLand(world, key, this.truth);
    let post = null;
    if (night) {
      // the night over the weather: the land in moonlight and lamplight (on a clear night as the worker made it, but
      // for what is not as painted: the tower's top and the flag lifted out, the tractor's work)
      post = nightPost(world, night, nightOpts(key, fogA));
      const day = grade;
      grade = day ? (c, i, D, fl, shd, y, ft, ht) => post(day(c, i, D, fl, shd, y, ft, ht), i, D, fl, shd, y, ft, ht) : post;
      const { depth, flags, hit } = world.land.g;
      if (key === "clear" && night.land.length === land.length) {
        const painted = world.land.d;
        const truth = this.truth;
        const out = night.land.slice();
        for (let i = 0; i < out.length; i++) if (truth[i] !== painted[i] && truth[i] >>> 24) out[i] = post(truth[i], i);
        land = out;
      } else {
        for (let i = 0; i < land.length; i++) if (land[i] >>> 24) land[i] = post(land[i], i, depth[i], flags[i], 0, 0, 0, hit[i]);
      }
    }
    this.landNow = land;
    this.grade = grade;
    this.airFn = night ? nightAir(world, night, key, fogA, airFor(key, fogA)) : airFor(key, fogA);
    const clouds = cloudsFor(world, key, this.wind);
    stage.set(night ? { sky: nightSkyFor(world, night, key), land, clouds: nightClouds(clouds, key) } : { sky: skyFor(world, key), land, clouds });
    // the sprites, in the weather's light
    // (named apart from L(), the page's words, which the snow's line below needs)
    const t = world.tower;
    const top = new Layer(t.L.w, t.L.h);
    for (let y = 0; y < t.L.h; y++) {
      for (let x = 0; x < t.L.w; x++) {
        const c = t.L.d[y * t.L.w + x];
        if (c >>> 24) top.d[y * t.L.w + x] = grade ? grade(c, (t.y + y) * W + t.x + x) : c;
      }
    }
    this.actors.setTower({ L: top, x: t.x, y: t.y });
    this.gradeCrown();

    const a = this.actors.passes;
    const passes = [];
    const t0 = this.started;
    const line = (l) => (night ? nightLine(S.key, key, l) : l);
    if (night && starry(key)) passes.push(skyPass(stage, world, night, () => this.moon));
    if (night) passes.push(lightsPass(stage, night, land));
    if (key === "snow") {
      const amount = this.still ? () => 0.45 : (t) => Math.min(1, Math.max(0, (t - t0) / 150));
      passes.push(snowSettling(stage, world, land, amount, post ? (c, i) => post(c, i) : null));
      let cm = -1;
      passes.push((tt) => {
        const now = 20 + Math.round(amount(tt) * 4);
        if (now !== cm) {
          cm = now;
          this.onChange({ type: "line", line: line(L(`Snow ${now} cm · Falling · −3 °C`, `Schnee ${now} cm · Es schneit · −3 °C`)) });
        }
      });
    }
    if (!night && ["clear", "bise", "foehn", "after", "storm"].includes(key)) passes.push(cloudShadows(stage, world, this.wind));
    if (fogA) passes.push(fogWisps(stage, fogA, post ? (i) => post(hex("#eef1f0"), i) : null));
    if (key === "rain") passes.push(puddleRings(stage, world, night ? hex("#707d8a") : undefined));
    passes.push(a.ground, a.smoke, a.flag, a.tower, a.birds, a.crown, this.effects.pass);
    if (key === "storm") {
      passes.push(rainShaft(stage, world, night ? hex("#262e3a") : undefined));
      if (!this.still) {
        passes.push(lightning(stage, t0, t0 + STORM_STRIKES, !!night));
        let asked = false;
        passes.push((tt) => {
          if (asked || tt < t0 + STORM_CLEARS) return;
          asked = true;
          setTimeout(() => this.onChange({ type: "auto", key: "after" }), 0);
        });
      }
    }
    if (key === "rain" || key === "snow") passes.push(precipitation(stage, world, key, this.wind, night ? night.halo : null));
    passes.push(this.effects.markPass);
    stage.passes = passes;
    if (key !== "snow") this.onChange({ type: "line", line: line(lineFor(S.key, key)) });
    this.onChange({ type: "weather", key });
  }

  /** The chestnut's crown in the weather's light (graded as leaves standing at the tree's place). */
  gradeCrown() {
    const c = this.world.crown;
    const tree = this.world.marks.spots.chestnut;
    const foot = tree && tree.trunk ? tree.trunk[3] : c.y + c.L.h;
    const d = tree ? tree.d : 340;
    const crown = new Layer(c.L.w, c.L.h);
    const g = this.grade;
    for (let y = 0; y < c.L.h; y++) {
      for (let x = 0; x < c.L.w; x++) {
        const v = c.L.d[y * c.L.w + x];
        if (!(v >>> 24)) continue;
        crown.d[y * c.L.w + x] = g ? g(v, (c.y + y) * W + c.x + x, d, FLAG.LEAF | FLAG.UP, 0, c.y + y, foot, HIT.CHESTNUT) : v;
      }
    }
    this.actors.setCrown({ L: crown, x: c.x, y: c.y });
  }

  /** The next weather the season offers, after the one now (the storm's clearing counts as the storm). */
  nextWeather() {
    return nextWeather(S.key, this.key);
  }

  // ── what lies where

  /** What the visitor would set going at world pixel (x, y): the best target within r pixels, or null. */
  targetAt(x, y, r = 2) {
    let best = null;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > r * r + 1) continue;
        const k = this.kindAt(Math.round(x + dx), Math.round(y + dy));
        if (!k) continue;
        // what is right under the point first, then by what matters most, then the nearest
        const d2 = dx * dx + dy * dy;
        const rank = (d2 ? 10000 : 0) + PRIORITY[k.kind] * 100 + d2;
        if (!best || rank < best.rank) best = { ...k, rank };
      }
    }
    return best;
  }

  kindAt(x, y) {
    const world = this.world;
    if (!world || x < 0 || x >= W) return null;
    if (y < 0) return { kind: "sky" };
    if (y >= world.land.h) return null;
    const c = world.crown;
    const cx = x - c.x;
    const cy = y - c.y;
    if (cx >= 0 && cy >= 0 && cx < c.L.w && cy < c.L.h && c.L.d[cy * c.L.w + cx] >>> 24) return { kind: "chestnut" };
    const i = y * W + x;
    const g = world.land.g;
    const obj = g.obj[i];
    switch (g.hit[i]) {
      case HIT.CHESTNUT:
        return { kind: "chestnut" };
      case HIT.TOWER:
      case HIT.CHURCH:
        return { kind: "bell" };
      case HIT.CHAPEL:
        return { kind: "chapel" };
      case HIT.BARN:
        return { kind: "barn" };
      case HIT.ORCHARD:
        if (this.hedge.has(obj)) return { kind: "chapel" };
        return this.rain.some((o) => o.id === obj) ? { kind: "orchard", arg: obj } : null;
      case HIT.PITCH:
        return obj === 3 ? null : { kind: "pitch" };
      case HIT.GOAL:
      case HIT.FLOODLIGHT:
      case HIT.CLUBHOUSE:
        return { kind: "pitch" };
      case HIT.ALPS:
        return obj > 0 && obj < 99 ? { kind: "alps" } : null;
      case HIT.PARCEL:
        return obj > 0 ? { kind: "parcel", arg: obj } : null;
      default:
        if (this.way.mask[i]) return { kind: "chapel" }; // the field road the walkers take
        return world.land.d[i] >>> 24 ? null : { kind: "sky" };
    }
  }

  /** Everything the visitor can set going, with its words and its box in the world (for the list of buttons). */
  targets() {
    const m = this.world.marks;
    const spots = m.spots;
    const hot = (id) => (m.hotspots.find((h) => h.id === id) || {}).box;
    const list = [];
    const add = (kind, label, box, arg) => box && list.push({ kind, arg, label, box });
    add("chestnut", L("Shake the chestnut tree", "Den Kastanienbaum schütteln"), spots.chestnut && spots.chestnut.box);
    add("bell", L("Ring the church bell", "Die Kirchenglocke läuten"), hot("tower"));
    add("pitch", L("Kick off on the football pitch", "Anstoss auf dem Fussballplatz"), hot("pitch"));
    add("barn", L("Fly the studio's drone from the barn", "Die Drohne des Studios von der Scheune fliegen lassen"), spots.barn && spots.barn.box);
    const cb = spots.chapel && spots.chapel.box;
    const wb = this.way.box; // the chapel or the road to it: a frame may show the walkers' way and not the chapel
    add("chapel", L("Send walkers out to the chapel", "Spaziergänger zur Kapelle schicken"), cb ? [Math.min(cb[0], wb[0]), Math.min(cb[1], wb[1]), Math.max(cb[2], wb[2]), Math.max(cb[3], wb[3])] : wb);
    const peaks = (spots.alps || []).filter((p) => p.m > 2500);
    if (peaks.length) add("alps", L("Name the Alps", "Die Alpen benennen"), [Math.min(...peaks.map((p) => p.x)) - 6, Math.min(...peaks.map((p) => p.y)) - 6, Math.max(...peaks.map((p) => p.x)) + 6, Math.max(...peaks.map((p) => p.y)) + 6]);
    for (const p of m.parcels || []) {
      const xs = p.quad.map((q) => q[0]);
      const ys = p.quad.map((q) => q[1]);
      add("parcel", L(`Send the tractor to the ${this.parcelName(p.id)}`, `Den Traktor ${this.parcelTo(p.id)} schicken`), [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], p.id);
    }
    this.rain.forEach((o) => add("orchard", this.orchardText(o.id), [Math.round(o.crown.x - o.crown.rx - 1), Math.round(o.crown.y - o.crown.ry - 1), Math.round(o.crown.x + o.crown.rx + 1), o.y + 1], o.id));
    add("sky", L(`Change the weather (now ${NAMES[this.key] || this.key})`, `Das Wetter wechseln (jetzt ${NAMES[this.key] || this.key})`), [0, 0, W, 200]);
    return list;
  }

  parcelName(id) {
    const crop = cropOf(id);
    const what = S.key === "winter" ? L("field under the snow", "Feld unter dem Schnee") : CROPS[crop] || L("field", "Feld");
    return `${what} ${PLACES[id] || ""}`.trim();
  }

  /** German: to the parcel, in the dative (»zum Acker vorne links in der Ecke«). */
  parcelTo(id) {
    const crop = cropOf(id);
    const to = S.key === "winter" ? "zum Feld unter dem Schnee" : TO_DE[crop] || "zum Feld";
    return `${to} ${PLACES[id] || ""}`.trim();
  }

  orchardText(id) {
    const k = this.rain.findIndex((o) => o.id === id);
    const o = this.rain[k];
    const kind = DE ? (o && SPECIES_DE[o.species]) || "Baum" : o ? `${o.species[0].toUpperCase()}${o.species.slice(1)} tree` : "Tree";
    return `${kind}: ${systemOf(o, k)}`;
  }

  /** The summits in a window of the world ({ x, cols, y, rows }), and whether the weather lets them show. */
  peaks(view) {
    const all = (this.world.marks.spots.alps || []).filter((p) => p.x >= view.x + 4 && p.x < view.x + view.cols - 4 && p.y >= view.y && p.y < view.y + view.rows);
    const hidden = ["hochnebel", "rain", "snow"].includes(this.key);
    return { peaks: all, hidden };
  }

  /** Where a box of the world is, for the tags (its anchor: the top's middle). */
  box(kind, arg) {
    const t = this.targets().find((x) => x.kind === kind && (arg === undefined || x.arg === arg));
    return t ? t.box : null;
  }

  // ── acts: each returns what it did, in words, for the live region; with reduced motion the end of it shows at once

  act(kind, arg) {
    const t = this.stage.now();
    const still = this.still;
    const a = this.actors;
    const e = this.effects;
    let out = { said: "" };
    switch (kind) {
      case "chestnut":
        out = e.shake(t, still);
        break;
      case "bell":
        out = e.bell(still ? t - 3 : t, still);
        out.sound = true;
        break;
      case "pitch":
        a.kickoff(still ? t - 6 : t);
        out = DE
          ? { said: `${S.snow ? "Anstoss im Schnee" : "Anstoss"}${this.night ? " unter dem Flutlicht" : ""}: ${S.snow ? "Die Kinder jagen den Ball über den Platz und treffen. Tor!" : "Die Blauen spielen den Ball links hinunter, flanken und treffen am hechtenden Torhüter vorbei. Tor!"}` }
          : { said: `${S.snow ? "Kick-off on the snow" : "Kick-off"}${this.night ? " under the floodlights" : ""}: ${S.snow ? "the children chase the ball down the pitch and score. Goal!" : "the blues work the ball down the left, cross it, and score past the diving keeper. Goal!"}` };
        break;
      case "barn":
        out = e.drone(t, still);
        break;
      case "parcel":
        out = e.tractor(arg, t, still);
        if (out.said) out.said = out.said.replace("{parcel}", DE ? this.parcelTo(arg) : this.parcelName(arg));
        break;
      case "chapel":
        a.walkersOut(t, still);
        out = {
          said: this.night
            ? L("Four walkers set out from the village with torches, along the dark field road to the chapel of St. Peter und Paul.", "Vier Spaziergänger gehen mit Taschenlampen vom Dorf los, den dunklen Feldweg entlang zur Kapelle St. Peter und Paul.")
            : L("Four walkers set out from the village along the field road to the chapel of St. Peter und Paul.", "Vier Spaziergänger gehen vom Dorf los, den Feldweg entlang zur Kapelle St. Peter und Paul."),
        };
        break;
      case "orchard":
        out = { said: this.orchardText(arg) };
        break;
      default:
        break;
    }
    this.stage.redraw();
    return out;
  }
}

/**
 * The edge of the chestnut's shadow, which scene/chestnut.js leaves a little lighter than the rest (a leafy crown's
 * shadow is soft at its rim): the weather lifts it by its own measure.
 */
function softEdge(world) {
  const tree = world.marks.spots.chestnut;
  if (!tree || !(S.key === "summer" || S.key === "autumn")) return null;
  const { shadow } = world.land.g;
  const out = new Uint8Array(shadow.length);
  const x0 = Math.max(1, tree.x - 320);
  const x1 = Math.min(W - 2, tree.x + 80);
  const y0 = Math.max(1, tree.y - 20);
  const y1 = Math.min(world.land.h - 2, tree.y + 120);
  const C = 1; // SHADE.CAST
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const i = y * W + x;
      if (shadow[i] !== C) continue;
      if (shadow[i - 1] !== C || shadow[i + 1] !== C || shadow[i - W] !== C || shadow[i + W] !== C) out[i] = 1;
    }
  }
  return out;
}

/**
 * The land as painted, with the tower's top and the flag taken out of it (each pixel filled from the land beside it,
 * mirrored), so that the tower can sway and the flag fly as sprites of their own over it.
 */
function lift(world) {
  const land = world.land;
  const src = land.d;
  const out = src.slice();
  const hit = land.g.hit;
  const t = world.tower;
  for (let yy = 0; yy < t.L.h; yy++) {
    const y = t.y + yy;
    const row = y * W;
    for (let xx = 0; xx < t.L.w; xx++) {
      if (!(t.L.d[yy * t.L.w + xx] >>> 24)) continue;
      const x = t.x + xx;
      let a = x;
      let b = x;
      while (a > 0 && hit[row + a - 1] === HIT.TOWER) a--;
      while (b < W - 1 && hit[row + b + 1] === HIT.TOWER) b++;
      const s = x - a <= b - x ? a - 1 - (x - a) : b + 1 + (b - x);
      const ok = (k) => k >= 0 && k < W && hit[row + k] !== HIT.TOWER;
      out[row + x] = src[row + (ok(s) ? s : x - a <= b - x ? Math.max(0, a - 1) : Math.min(W - 1, b + 1))];
    }
  }
  const f = world.marks.spots.flag;
  if (f) {
    const pole = f.x - 3;
    const top = f.y - 2;
    for (let y = top; y < top + 5; y++) {
      for (let x = pole + 1; x <= pole + 5; x++) out[y * W + x] = src[y * W + pole + 6 + (pole + 5 - x)];
    }
  }
  return out;
}

/** The walkers' field road in the picture: the pixels within two of its line (no hit of their own), and its box. */
function wayOut(world) {
  const mask = new Uint8Array(W * world.land.h);
  const box = [W, world.land.h, 0, 0];
  const len = polyLength(OUTING);
  for (let d = 0; d <= len; d += 0.5) {
    const p = along(OUTING, d);
    const q = at(p.u, p.v);
    const cx = Math.round(q.x);
    const cy = Math.round(q.y);
    for (let dy = -2; dy <= 2; dy++)
      for (let dx = -3; dx <= 3; dx++) {
        const x = cx + dx;
        const y = cy + dy;
        if (x < 0 || y < 0 || x >= W || y >= world.land.h) continue;
        mask[y * W + x] = 1;
      }
    box[0] = Math.min(box[0], cx - 3);
    box[1] = Math.min(box[1], cy - 2);
    box[2] = Math.max(box[2], cx + 3);
    box[3] = Math.max(box[3], cy + 2);
  }
  return { mask, box };
}
