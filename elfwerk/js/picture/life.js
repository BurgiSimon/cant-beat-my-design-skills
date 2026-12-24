/* What moves in the town. The picture asks once a step for everything there is, and draws it: this file knows no pixels and no WebGL.

     const life = createLife(town);
     life.once("pigeons");
     life.things({ t, s, hour, fountains, eye, bearing }) -> [{ sprite, frame, at, to, wet }, ...]
     life.dim(t) -> how many steps darker the town is at that moment, 0 to 2

   t             seconds; stands still while the picture is paused, so everything here follows from it
   s             the stop, 1 to 11, or 0 while somebody flies by hand
   hour          "day", "late", "dusk" or "night"
   fountains     Set of the ids that are found
   eye, bearing  where the drone is and which way it looks
   sprite        a name in sprites.js;  frame  which of its pictures;  at  [x, y, z] of the middle of its foot, in the town's metres
   to            a place it is heading for: the picture turns it so that it looks there;  wet  it lies on the water and gets a mirror
                 image, of three rows or of as many as the number says;  lit  it stands in the light of the lamps by night

   once("arrive")   the drone has reached a stop: what waits for it begins
   once("pigeons")  the drone has braked in front of something: birds go up there
   once("eleven")   all fountains are found: they jump over the roofs, one after the other */

/* A way through points at an even speed: along(d) is the place d metres from the start, and stays at the ends */
export function way(points) {
  const at = [0];
  for (let i = 1; i < points.length; i++) at.push(at[i - 1] + Math.hypot(...points[i].map((v, k) => v - points[i - 1][k])));
  const length = at.at(-1);
  return { length, along(d) {
    const far = Math.min(length, Math.max(0, d)), i = Math.max(1, at.findIndex((v) => v >= far)), t = (far - at[i - 1]) / (at[i] - at[i - 1]);
    return points[i - 1].map((v, k) => v + (points[i][k] - v) * t);
  } };
}

/* There and back again on a way d metres long: how far along, and +1 on the way there, -1 on the way back */
const thereAndBack = (d, length) => { const m = d % (2 * length); return m < length ? [m, 1] : [2 * length - m, -1]; };
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
/* The same number between 0 and 1 for the same i, another one for every i */
const luck = (i) => { const v = Math.sin(i * 127.1 + 3.7) * 43758.5453; return v - Math.floor(v); };

const PEOPLE = ["walker1", "walker2", "walker3", "walker5", "walker4", "walker6", "walker7", "walker8"];

// ---------------------------------------------------------------- on foot

/* Over the Kreuzackerbrücke, from the park on the other bank into the lane beside the Palais Besenval, where the houses hide them */
const BRIDGE = way([[44, -128], [41, -118], [10.5, -12], [8, 0], [6, 12], [0, 24]]);
/* Along the balustrade between the Landhaus and the Palais */
const TERRACE = way([[-80, -24], [-70, -34], [-62, -37], [-50, -32.5], [-40, -26.5], [-30, -22.5], [-20, -18.5], [-10, -13], [6, -8], [7, 6], [0, 24]]);
const RITTERQUAI = way([[37, -2.5], [50, 1.5], [70, 9.5], [90, 15.5], [110, 21.5], [130, 27.5], [150, 31.5], [172, 37]]);
/* Up the stairs of St. Ursen: height included, the ground under them knows nothing of steps */
const STAIRS = way([[-36, 126, 9.9], [-22, 128.5, 9.9], [-17, 131, 11.4], [-14, 134.5, 12.4], [-12, 136, 13.3], [-10, 137, 13.5], [-6, 138.5, 14.9], [-4.5, 139, 15.1], [4, 141, 15.1]]);
const PARK = [[[-70, -152], [-30, -146], [20, -136]], [[-60, -178], [-10, -172], [22, -190]], [[-40, -146], [-34, -178], [-46, -212]], [[24, -134], [8, -168], [14, -214]]].map(way);
const MARKET = [[[-163, 95], [-158, 84], [-146, 80]], [[-150, 92], [-155, 88], [-160, 98]], [[-162, 82], [-153, 80], [-140, 86]], [[-166, 90], [-157, 92], [-147, 88]]].map(way);
/* Lanes with people in them: metres for one of them */
const LANES = { Hauptgasse: 17, Marktplatz: 9, Gurzelngasse: 22, Kronengasse: 30, Landhausquai: 16, Klosterplatz: 40, Schmiedengasse: 40, Friedhofplatz: 32, Judengasse: 40, Goldgasse: 45, Theatergasse: 40,
  Rathausgasse: 45, Barfüssergasse: 50, "St. Urbangasse": 50, Löwengasse: 45, Schaalgasse: 45, Kreuzackerquai: 26, Hauptbahnhofstrasse: 24, Wengistrasse: 45, Riedholzplatz: 45, Zeughausplatz: 45 };

// ---------------------------------------------------------------- on the water

/* A few boat lengths off the quay and under the footbridge, there and back; and in the evening home to the arches beside the bridge */
const ROWING = way([[-52, -49.5, 0], [-30, -39, 0], [-10, -31, 0], [10, -25.5, 0], [30, -21, 0], [55, -14, 0]]);
const HOME = way([[118, 9, 0], [80, -6, 0], [55, -14, 0], [30, -21, 0], [12, -23, 0]]);
const BATHING = way([[-250, -150, 0], [-190, -112, 0], [-140, -92, 0], [-80, -84, 0], [-20, -72, 0], [40, -56, 0]]);
const LANDING = way([[-66, -88, 0], [-100, -84, 0], [-132, -76, 0], [-151, -72, 0]]);
const FAMILY = way([[12, -49, 0], [-10, -52.5, 0], [-30, -55, 0], [-46, -58, 0]]);

// ---------------------------------------------------------------- on rails and wheels

const LINE = way([[-634, 59, 6.6], [-466, -100, 6.7], [-375, -181, 7.1], [-249, -300, 7], [-185, -348, 7], [-115, -374, 6.8], [-60, -382, 6.4], [-6, -378, 6], [36, -375, 5.8], [124, -363, 5.8], [280, -330, 6.1], [751, -230, 5.6], [928, -189, 5.4]]);
const ROETIBRUECKE = way([[205, 88], [215, 45], [245, -82], [251, -108]]);

// ---------------------------------------------------------------- in the air

const TOWER = [52.8, 164, 70];                       // the bells of St. Ursen
const HALL = [-66.8, 181, 39.3], OURS = [-124.2, 77.8, 26]; // the pole on the old tower of the Rathaus, and the end of our ridge
const LEDGE = [-154.4, 72.3, 26.2];                  // under the dial of the Zeitglockenturm
const RIDGE = way([[-142.4, 68.1, 27.7], [-132.2, 72.5, 27.7]]);
const CHIMNEYS = [[-222.5, 50, 29], [-146.4, 50.2, 31], [-182.5, 11.2, 28]];
/* The tables and awnings on the north side of the Gurzelngasse */
const TABLES = [[-176, 114], [-190, 116], [-197, 117], [-214, 119], [-232, 121], [-239, 122], [-256, 124]];
const FLAP = [0, 1, 2, 1];

/* The fountains with geraniums on them */
const FLOWERS = ["fischbrunnen", "gerechtigkeitsbrunnen", "simsonbrunnen", "mauritiusbrunnen", "georgsbrunnen", "st-urbangass-brunnen"];

export function createLife(town) {
  const ground = (x, y) => town.deckAt(x, y) ?? town.groundAt(x, y);
  const stand = ([x, y, z]) => [x, y, z ?? ground(x, y)];

  // who walks where: a way, metres a second, where on it at the start, a step aside, clothes
  const walkers = [];
  const people = (on, n, more = {}) => {
    for (let i = 0; i < n; i++) {
      const k = walkers.length, speed = 1.05 + 0.5 * luck(k);
      walkers.push({ on, speed, from: (i + 0.6 * luck(k + 0.5)) / n * 2 * on.length, aside: [1.6 * luck(k + 0.2) - 0.8, 1.6 * luck(k + 0.3) - 0.8], who: PEOPLE[(k * 3 + (k >> 3)) % 8], ...more });
    }
  };
  people(BRIDGE, 18, { aside: [1, 0] });
  people(TERRACE, 6);
  walkers.push({ on: TERRACE, speed: 1.1, from: 74, aside: [0, 0], who: "walker6", dog: true });
  people(RITTERQUAI, 7);
  people(STAIRS, 5, { aside: [0, 0] });
  for (const lane of MARKET) people(lane, 3, { near: 4 });
  for (const path of PARK) people(path, 3, { near: 8 });
  for (const { name, points } of town.streets) {
    if (!LANES[name]) continue;
    const on = way(Array.from({ length: points.length / 2 }, (_, i) => [points[i * 2], points[i * 2 + 1]]));
    people(on, Math.max(1, Math.round(on.length / LANES[name])));
  }

  let begin = false, from = 0, reached = null, scared = null, fright = false, spring = null, jump = false;

  return {
    once(name) {
      if (name === "arrive") begin = true;
      else if (name === "pigeons") fright = true;
      else if (name === "eleven") jump = true;
    },

    things({ t, s, hour, fountains, eye, bearing }) {
      const out = [], late = hour === "night" || hour === "dusk", night = hour === "night";
      const put = (sprite, at, frame = 0, more) => out.push({ sprite, at, frame, ...more });
      const near = (stop) => !s || Math.abs(s - stop) < 0.5; // by hand one may be anywhere
      if (begin) { from = t; reached = Math.round(s); begin = false; }
      if (t < from) from = 0; // the clock has been set back, to freeze a picture
      if (fright) { scared = { t, at: ahead(eye, bearing) }; fright = false; }
      if (jump) { spring = t; jump = false; }
      const since = s && reached !== null && reached !== Math.round(s) ? 0 : t - from; // on the way to a stop everything there still waits

      // ---------------------------------------------------------------- people
      walkers.forEach((w, i) => {
        if (w.near && !near(w.near) || night && i % 2) return;
        const [d, dir] = thereAndBack(w.from + t * w.speed, w.on.length), here = w.on.along(d), next = w.on.along(d + dir * 3), step = Math.floor(t * 4 + i * 0.37) % 2;
        const beside = ([x, y, z]) => stand([x + w.aside[0], y + w.aside[1], z]);
        put(w.who, beside(here), step, { to: beside(next) });
        if (w.dog) put("dog", stand(w.on.along(thereAndBack(w.from + t * w.speed + 1.8, w.on.length)[0])), Math.floor(t * 6) % 2, { to: beside(next) });
      });
      if (near(2)) {
        put("sitter1", [-11.8, 138.2, 13.5], 0, { to: [-30, 130, 10] });
        put("sitter2", [-12.6, 139.4, 13.3], 0, { to: [-30, 130, 10] });
      }

      // ---------------------------------------------------------------- the river
      {
        const home = s && near(11), [d, dir] = home ? [14 + since * 1.7, 1] : thereAndBack(24 + t * 1.7, ROWING.length), on = home ? HOME : ROWING, at = on.along(d), to = on.along(d + dir * 4);
        const rows = d < on.length;
        if (rows) put("wake", at, Math.floor(t * 3) % 3, { to });
        put("boat", at, rows ? Math.floor(t * 1.8) % 4 : 3, { to, wet: true });
        if (late) {
          put("glimmer", mix(at, [eye[0], eye[1], 0], Math.min(0.3, 2.8 / eye[2])), Math.floor(t * 2) % 2); // so much nearer that the light lies right under the boat
          put("lantern", at);
        }
      }
      for (const [x, y, r, k] of [[-17, -27.5, 2.2, 0], [9, -63, 3.4, 1], [120, 2, 3, 2]]) for (const i of [0, 1]) {
        const a = t * 0.13 + k * 2 + i * 2.4, dip = Math.sin(t * 0.7 + i * 2.1 + k) > 0.72;
        put("swan", [x + Math.cos(a) * r, y + Math.sin(a) * r * 0.7, 0], +dip, { to: [x + Math.cos(a + 0.5) * r, y + Math.sin(a + 0.5) * r * 0.7, 0], wet: 2 });
      }
      if (fountains.size === 11) for (let i = 0; i < 12; i++) { // a swan, and eleven who follow
        const [d, dir] = thereAndBack(30 + t * 0.7 - (i && 1 + i * 1.15), FAMILY.length);
        put(i ? "cygnet" : "swan", FAMILY.along(d), Math.floor(t * 2 + i) % 2, { to: FAMILY.along(d + dir * 9), wet: 2 });
      }
      if (near(3) && !late) {
        [[0, 0], [5, 2], [11, -1], [64, 1], [70, -2]].forEach(([d, side], i) => {
          const at = BATHING.along((130 + d + t * 1.2) % BATHING.length);
          put("bather", [at[0], at[1] + side, 0], Math.floor(t * 2 + i) % 2, { to: [at[0] + 9, at[1] + 4, 0] });
        });
        [[-184, -77.5], [-176, -73.5], [-168, -67.5], [-160, -62], [-152, -58], [-143, -55.5], [-135, -51.5]].forEach(([x, y], i) => {
          put("parasol", stand([x, y]));
          put(["sitter1", "sitter2", "sitter3"][i % 3], stand([x - 1.7, y - 0.8]), 0, { to: [x, y, 2] });
          if (i % 2) put(["sitter3", "sitter1", "sitter2"][i % 3], stand([x + 1.7, y - 0.4]), 0, { to: [x, y, 2] });
        });
      }
      if (near(3)) { // the white boat comes in and leaves a crate
        const far = 1 - Math.max(0, 1 - since / 11) ** 2, at = LANDING.along(far * LANDING.length);
        if (far < 0.97) put("wake", at, Math.floor(t * 3) % 3, { to: LANDING.along(LANDING.length + 9) });
        put("ferry", at, 0, { to: far < 1 ? LANDING.along(far * LANDING.length + 6) : [-170, -76, 0], wet: true });
        if (since > 12) put("crate", stand([-164.5, -70.5]));
        put("walker3", since > 12 ? stand([-163, -69.5]) : [at[0], at[1], 1.2]);
      }

      // ---------------------------------------------------------------- flags and birds
      put("flagTown", HALL, Math.floor(t * 5) % 4, { to: [0, 181, 37] });
      put("flagOurs", OURS, Math.floor(t * 5 + 1) % 4); // there is a number on it, which must not be mirrored
      if (!late) for (let i = 0; i < 7; i++) {
        const a = t * (0.42 + 0.06 * luck(i)) + i * 0.9 + Math.sin(t * 0.3 + i) * 0.4, r = 15 + 11 * luck(i + 0.5), at = (a) => [TOWER[0] + Math.cos(a) * r, TOWER[1] + Math.sin(a) * r, TOWER[2] - 6 + 19 * luck(i + 0.7) + Math.sin(t * 0.8 + i * 2) * 2.5];
        put("jackdaw", at(a), Math.sin(t * 0.9 + i * 1.7) > 0.45 ? 1 : FLAP[Math.floor(t * 9 + i * 1.3) % 4], { to: at(a + 0.2) }); // now and then they glide
      }
      if (night) for (const i of [0, 1]) {
        const at = (t) => [TOWER[0] + Math.sin(t * 1.3 + i * 2) * 17 + Math.sin(t * 3.1) * 4, TOWER[1] - 8 + Math.cos(t * 1.1 + i) * 10, TOWER[2] - 4 + Math.sin(t * 2.3 + i * 3) * 8];
        put("bat", at(t), Math.floor(t * 12) % 2, { to: at(t + 0.2) });
      }
      const flock = (n, homes, begun, sprite = "pigeon") => { // pigeons sit until something begins, then they are off, and later they are back
        const back = 16;
        for (let i = 0; i < n; i++) {
          const home = homes(i), go = begun - 0.5 - 0.7 * luck(i), a = i * 0.7 + go * 0.9, r = 2 + go * 3.2;
          if (go < 0 || go > back) put("pigeonSits", home, 0, { to: [home[0] + (Math.sin(t * 0.7 + i * 3) > 0 ? 3 : -3), home[1], home[2]] });
          else if (go < 9) put(sprite, [home[0] + Math.cos(a) * r - 2, home[1] + Math.sin(a) * r, home[2] + go * 4.2 - go * go * 0.14], Math.floor(t * 9 + i) % 2, { to: [home[0] + Math.cos(a + 0.3) * r * 2, home[1] + Math.sin(a + 0.3) * r * 2, home[2]] });
        }
      };
      if (near(2) && !late) flock(13, (i) => stand([-31 + 6 * luck(i), 125 + 9 * luck(i + 0.4)]), since);
      if (near(4) && !late) flock(8, (i) => [LEDGE[0] + (i - 3.5) * 0.62, LEDGE[1] + (i - 3.5) * 0.42, LEDGE[2]], since, "pigeonLight");
      if (scared && t >= scared.t && t - scared.t < 9) flock(9, (i) => [scared.at[0] + 5 * luck(i) - 2.5, scared.at[1] + 5 * luck(i + 0.4) - 2.5, scared.at[2]], t - scared.t + 0.8);

      // ---------------------------------------------------------------- the town
      if ((near(4) || near(5)) && !late) for (const [sprite, x, y] of [["stallRed", -156.5, 86], ["stallGreen", -161.5, 91.5], ["stallRed", -150, 82.5], ["stallGreen", -165, 97.5]]) {
        put(sprite, stand([x, y]));
        put("walker7", stand([x + 0.8, y + 1.6]));
      }
      if (near(5)) {
        for (const [x, y, z] of CHIMNEYS) for (let i = 0; i < 5; i++) { // one puff after the other, further and further apart
          const a = (t * 0.12 + i / 5 - x) % 1;
          put("smoke", [x + a * a * 6, y - a * 2, z + 0.4 + a * 14], Math.floor(a * 5));
        }
        if (!late) TABLES.forEach(([x, y], i) => {
          put(["stallGreen", "parasol", "parasol", "stallRed", "parasol", "parasol"][i % 6], stand([x, y]));
          put(["sitter1", "sitter2", "sitter3"][i % 3], stand([x + 1.8, y]), 0, { to: stand([x, y]) });
        });
      }
      { // a train every minute; at the stop above the railway bridge it comes when the drone has come
        const d = 130 + ((s && near(5) ? since : t + 20) % 60) * 26;
        for (let i = 0; i < 20; i++) put("train", LINE.along(d - i * 4.2), i ? 0 : 1, { to: LINE.along(d - i * 4.2 + 8) });
      }
      if (near(7)) { const [d, dir] = thereAndBack(60 + t * 9, ROETIBRUECKE.length); put("bus", stand(ROETIBRUECKE.along(d)), 0, { to: stand(ROETIBRUECKE.along(d + dir * 6)) }); }
      if (near(10)) { const [d, dir] = thereAndBack(Math.max(0, since - 1) * 0.8, RIDGE.length); put("cat", RIDGE.along(d), Math.floor(t * 4) % 2, { to: RIDGE.along(d + dir * 2) }); }

      // ---------------------------------------------------------------- fountains
      town.fountains.forEach(({ id, x, y, z, a, b, rot, kind }, i) => {
        const go = spring === null ? -1 : t - spring - i * 0.15, high = go > 0 && go < 9, frame = Math.floor(t * 8 + i), lit = late ? 3 : 0;
        if (high) {
          put(go < 0.2 || go > 8.7 ? "jetHigh" : "jetTop", [x, y, z + 1], frame % 3 + lit);
          const ring = go % 3 / 1.5; // three rings of gold, one after the other: they open round the top and sink over the roofs
          if (ring < 1) put("ring", [x, y, z + 20 - ring * ring * 9], Math.floor(ring * 6));
          return;
        }
        const far = Math.hypot(x - eye[0], y - eye[1]), aside = [(y - eye[1]) / far, (eye[0] - x) / far]; // to the right, as one sees it from here
        const has = fountains.has(id), spout = kind === 1 ? 0.8 : 0.4, reach = has ? 1.8 : 1;
        put(id, [x, y, z + 1], 0, { lit: true });
        if (far < 60 && FLOWERS.includes(id)) for (let k = 0; k < 8; k++) { // on the corners of the basin
          const q = (k + 0.5) * Math.PI / 4, u = Math.cos(q) * a, v = Math.sin(q) * b, turn = rot * Math.PI / 180;
          put("geranium", [x + u * Math.cos(turn) - v * Math.sin(turn), y + u * Math.sin(turn) + v * Math.cos(turn), z + 0.8], 0, { lit: true });
        }
        for (const side of [-1, 1]) {
          const on = (d) => [x + aside[0] * d * side, y + aside[1] * d * side, z + 0.65];
          put(has ? "bowHigh" : "bow", on(spout + reach / 2), (frame + (side > 0)) % 3 + lit, { to: on(99) });
        }
      });
      return out;
    },

    dim(t) {
      const since = spring === null ? -1 : t - spring;
      return since <= 0 || since > 4.6 ? 0 : since < 0.3 || since > 4.3 ? 1 : 2;
    },
  };

  /* A place in front of the drone, a little lower */
  function ahead([x, y, z], bearing) {
    const a = bearing * Math.PI / 180;
    return mix([x, y, z], [x + Math.sin(a) * 60, y + Math.cos(a) * 60, z - 24], 0.5);
  }
}
