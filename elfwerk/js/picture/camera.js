/* Where the drone hovers, how it flies from stop to stop, and through which lens it looks. Plain numbers and pure functions: no
   DOM, no WebGL, so tools and checks can use this file in Node.

     viewAt(3.4, { width: 1440, height: 900, layout: "wide" })
       -> { eye, bearing, pitch, T, shift, sun, disc, hour, next, dissolve }

   FRAME     metres as in js/town/data.js: x east, y north, z up, 0 at the level of the Aare. Bearings in degrees clockwise from
             north, pitch in degrees over the horizon. sun and disc: [bearing, height over the horizon].
   LENS      T is the tangent of half the picture's height. shift moves the picture off its axis, in half widths and half heights:
             plus x moves it to the left, plus y moves it down.
   ROWS      A frame may say how many pixels its picture has: cols, rows. The first and the last picture need it: they show the same
             town at the same size as their stills do, with more of everything around it where the window has room (see MASTER).
   ROOM      frame.room, 1 or less: the upper part of the window that the last picture has for itself once the page's last lines
             have come up. The drone draws back so far that all of it finds room there.
   ARRIVALS  arrival(no, place) -> { eye, at }: where somebody stands who has the drone fly to one of the eleven fountains.
   HOURS     "day", "late", "dusk", "night". A picture between two hours shows `next` in `dissolve` (0 to 1) of its pixels. */

const rad = Math.PI / 180;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;

/* side: where the words stand, so the subject moves out of their way ("water": below, nothing moves). tall: what a phone does differently.
   In a tall window only the first and the last stop fill the whole height; for the others fov is that of the free part at the top.
   back: where the eye moves while the last picture draws back (ROOM), out over the river, or the near bank would come up under the words. */
export const STOPS = [
  { id: "top", eye: [-52, -130, 28], at: [5.7, 58.2, -12.8], fov: 54, side: "water", sun: [196, 46], hour: "day",
    tall: { at: [3.2, 58.4, -9.6], fov: 56 } },
  { id: "design", eye: [-96, 106, 54], at: [16, 144, 30.5], fov: 48, side: "right", sun: [212, 46], hour: "day",
    tall: { at: [16, 144, 31], fov: 50 } },
  { id: "build", eye: [-70, -124, 27], at: [-106, -40, 12], fov: 56, side: "left", sun: [214, 46], hour: "day",
    tall: { at: [-98, -40, 16], fov: 50 } },
  { id: "run", eye: [-136, 125, 47], at: [-160, 69, 35.4], fov: 56, side: "right", sun: [216, 45], hour: "day" },
  { id: "work", eye: [-50, 90, 92], at: [-400, 20, 14], fov: 50, side: "left", sun: [218, 44], hour: "day",
    tall: { at: [-300, 40, 20], fov: 52 } },
  { id: "work-north", eye: [-50, 90, 92], at: [-96, 440, 40], fov: 50, side: "right", sun: [222, 42], hour: "day",
    tall: { fov: 46 } },
  { id: "work-east", eye: [-50, 90, 92], at: [300, 40, 14], fov: 50, side: "left", sun: [230, 40], hour: "day",
    tall: { at: [300, 0, 14] } },
  { id: "work-south", eye: [-50, 90, 92], at: [-4, -260, 14], fov: 50, side: "right", sun: [250, 36], hour: "day",
    tall: { fov: 48 } },
  { id: "rules", eye: [-80, -460, 180], at: [-150, -40, 0], fov: 46, side: "left", sun: [256, 32], hour: "late",
    tall: { eye: [-80, -420, 180] } },
  { id: "people", eye: [-166, 122, 52], at: [-112, 60, 30], fov: 54, side: "house", sun: [262, 30], hour: "late",
    tall: { at: [-118, 66, 32], fov: 58 } },
  { id: "end", eye: [185, -104, 40], at: [0, 60, 2], fov: 45, side: "water", sun: [290, 14], hour: "dusk", back: [-20, 40, 0],
    tall: { eye: [215, -70, 46], at: [66.4, 63.8, -22.9], fov: 70, back: null } },
];

/* LEGS[0] leads from stop 1 to stop 2. via: points between the two eyes. turn: which way round it looks, 1 clockwise, 0 the shorter way.
   It is written down where the shorter way is not the one to take, or too close to a half turn to leave to chance. */
export const LEGS = [
  { via: [[-40, -60, 54], [-100, 24, 74]], turn: 0 },
  { via: [[-108, 30, 70], [-90, -60, 48]], turn: 0 },
  { via: [[-62, -70, 50], [-70, 20, 72]], turn: 0 },
  { via: [[-64, 98, 74]], turn: 1 },
  { via: [], turn: 1 },
  { via: [], turn: 1 },
  { via: [], turn: 1 },
  { via: [[-20, -60, 120], [-20, -260, 155]], turn: 1 },
  { via: [[-210, -260, 150], [-260, 20, 100]], turn: 1 },
  { via: [[-110, 90, 82], [60, -20, 86]], turn: 1 },
];

/* The sun's disc as the last stop sees it, just over the Jura */
export const DISC = [299.5, 7.4];

/* The part of a tall window that shows the town at the stops between the first and the last */
const STRIP = 0.45;
/* CSS px that a tower or a ridge comes down there, out from under the bar. The last two look down on the town and have no need of it. */
const BAR = 23;
/* How much of the look is spent on the roofs below while the drone crosses them, in degrees */
const DIP = 5;
const SUN_STEP = 1.5;

/* From one hour to the next while u runs from .35 to .75 */
const turnOver = (u) => clamp((u - 0.35) / 0.4, 0, 1);

/* Width of the river of text over the width of the window: how far the picture has to move aside */
const river = (width) => Math.min(0.6, clamp(width * 0.43, 480, 660) / width);

export const directionOf = (bearing, pitch) =>
  [Math.sin(bearing * rad) * Math.cos(pitch * rad), Math.cos(bearing * rad) * Math.cos(pitch * rad), Math.sin(pitch * rad)];

export function lookAt(eye, at) {
  const x = at[0] - eye[0], y = at[1] - eye[1], z = at[2] - eye[2];
  return { bearing: (Math.atan2(x, y) / rad + 360) % 360, pitch: Math.atan2(z, Math.hypot(x, y)) / rad };
}

/* The tangent for a field of view over the whole picture. Narrow windows see a little more up and down, so that less is cut at the sides. */
export function lens(fov, { width, height, layout }) {
  const t = Math.tan(fov / 2 * rad), aspect = width / height;
  return layout === "tall" ? t : t * clamp(1.6 / aspect, 1, 1.25);
}

/* The first and the last picture were composed for a window of so many pixels, with their words on the water below: `water` rows of it at
   the first and at the last stop, over the columns up to `words`. Where a window has more rows, some of them are more water under the
   picture, up to `below`, and the others more sky. `spare` rows of sky may be missing; in a window lower than that the same picture gets
   smaller. More columns come to the right, up to `aside`, and only then to both sides: on the left the quay runs down to the words.
   `drop` rows are what the last picture comes down while it gets smaller (ROOM), or its sky would end up behind the bar.
   A still is the picture for a window of w x h pixels, which holds all that is needed for this, and css/elfwerk.css does the same sum for
   the first of them. */
export const MASTER = {
  wide: { cols: 480, rows: 300, spare: 10, below: 40, water: [90, 90], words: 372, aside: 152, drop: 0, w: 704, h: 400 },
  tall: { cols: 195, rows: 422, spare: 30, below: 70, water: [164, 160], words: 999, aside: 0, drop: 44, w: 312, h: 480 },
};

/** How many pixels of the picture cover so many CSS px. What a division leaves over makes no pixel more. */
export const cells = (css, px) => Math.ceil(css / px - 1e-6);

/** How the picture stands in a window: `below` rows of water under it, its left edge at column `left`, one of its pixels `scale` pixels large.
    low: rows at the foot that a phone's address bar takes from the page, but not from the picture behind it. Without a window (rows) it is
    the composition itself. */
export function standing({ layout, cols, rows, low = 0 }) {
  if (!rows) return { below: 0, scale: 1, left: 0 };
  const m = MASTER[layout], higher = layout === "wide" ? (rows - m.rows) * 0.47 : rows - m.h + m.below;
  const below = Math.max(0, Math.min(m.below, Math.floor(Math.max(higher, low) + 0.01)));
  const scale = Math.min(1, (rows - below) / (m.rows - m.spare)), more = cols - m.cols * scale;
  return { below, scale, left: layout === "wide" ? Math.ceil(Math.min(more / 2, Math.max(0, (more - m.aside) / 2)) - 1e-6) : Math.floor(more / 2) };
}

/** Where the calm water begins at the first or the last stop: rows from the foot of the window. */
export function waterline(frame, stop) {
  const { below, scale } = standing(frame);
  return below + MASTER[frame.layout].water[stop === 1 ? 0 : 1] * scale;
}

/** How high words may stand there at the left edge of the window. The quay of the first picture runs down to the left, a row in four columns. */
export function headroom(frame, stop) {
  return waterline(frame, stop) - (stop === 1 ? Math.max(0, standing(frame).left) / 4 : 0);
}

/** That water as a box in the picture's pixels, [left, top, right, bottom] from its upper left corner. It is the same in every window and for
    every language, so that a still and the live picture that follows it are the same. */
export function stillWater(frame, stop) {
  const { rows, layout, room = 1 } = frame, { cols: usual, words } = MASTER[layout], { left, scale } = standing(frame), last = stop === 1 ? 1 : room;
  return [-99, last * (rows - waterline(frame, stop)), left + (usual / 2 + (words - usual / 2) * last) * scale, rows + 99];
}

/** The lower left corner of the usual picture in a window. */
export function corner(frame) {
  const { left, below } = standing(frame);
  return [left, below];
}

function overWater(fov, frame) {
  const { layout, cols = MASTER[layout].cols, rows = MASTER[layout].rows, room = 1 } = frame, m = MASTER[layout], { below, scale, left } = standing(frame);
  const shown = rows / scale / m.rows;
  return { T: Math.tan(fov / 2 * rad) * shown / room, shift: [1 - (2 * left + m.cols * scale) / cols, room * (2 - 1 / shown - 2 * below / rows) - 1 + 2 * m.drop * (1 - room) / rows] };
}

/* Stop i (1 to 11) in a window: where the eye is, where it looks, through what */
function stopView(i, frame) {
  const tall = frame.layout === "tall", stop = STOPS[i - 1], s = tall ? { ...stop, ...stop.tall } : stop;
  let T = lens(s.fov, frame), shift = [0, 0];
  if (s.side === "water") ({ T, shift } = overWater(s.fov, i === 1 ? { ...frame, room: 1 } : frame));
  else if (tall) { T /= STRIP; shift = [0, STRIP - 1 + (i < 9 ? 2 * BAR / frame.height : 0)]; }
  else if (s.side !== "house") shift = [(s.side === "right" ? 1 : -1) * river(frame.width), 0];
  const eye = s.back ? s.eye.map((v, k) => v + s.back[k] * (1 / (frame.room ?? 1) - 1)) : s.eye;
  return { eye, ...lookAt(s.eye, s.at), T, shift, sun: s.sun, hour: s.hour };
}

/* A smooth line through points (Catmull and Rom); every piece takes the same share of u */
export function along(points, u) {
  const n = points.length - 1, k = Math.min(n - 1, Math.floor(u * n)), t = u * n - k, at = (i) => points[clamp(i, 0, n)];
  const [a, b, c, d] = [at(k - 1), at(k), at(k + 1), at(k + 2)];
  return b.map((_, i) => 0.5 * (2 * b[i] + (c[i] - a[i]) * t + (2 * a[i] - 5 * b[i] + 4 * c[i] - d[i]) * t * t + (3 * b[i] - a[i] - 3 * c[i] + d[i]) * t ** 3));
}

const stepped = (v) => Math.round(v / SUN_STEP) * SUN_STEP;

/* Everything about the picture at s, from 1 to 11. theme: "day" or "night"; by night the light goes on to the same dusk. */
export function viewAt(s, frame, theme = "day") {
  const p = clamp(s, 1, STOPS.length), i = Math.min(STOPS.length - 1, Math.floor(p)), u = p - i;
  const a = stopView(i, frame), b = stopView(i + 1, frame), { via, turn } = LEGS[i - 1], w = u * u * (3 - 2 * u);
  let round = ((b.bearing - a.bearing) % 360 + 540) % 360 - 180;
  if (turn && round * turn < 0) round += 360 * turn;
  const hour = theme === "night" ? "night" : a.hour, last = i === STOPS.length - 1, next = theme === "night" ? (last ? "dusk" : "night") : b.hour;
  const m = hour === next ? 0 : turnOver(u), done = m === 1;
  return {
    eye: along([a.eye, ...via, b.eye], u),
    bearing: (a.bearing + round * w + 360) % 360,
    pitch: lerp(a.pitch, b.pitch, w) - (u ? DIP * Math.sin(Math.PI * u) : 0),
    T: lerp(a.T, b.T, w),
    shift: [lerp(a.shift[0], b.shift[0], w), lerp(a.shift[1], b.shift[1], w)],
    sun: [stepped(lerp(a.sun[0], b.sun[0], w)), stepped(lerp(a.sun[1], b.sun[1], w))],
    disc: DISC,
    hour: done ? next : hour, next, dissolve: done ? 0 : m,
  };
}

/* The view of somebody who flies by hand, in the light the flight had when it began */
export function freeView({ eye, bearing, pitch, fov = 54 }, frame, light) {
  return { ...light, eye, bearing, pitch, T: lens(fov, frame), shift: [0, 0] };
}

// ---------------------------------------------------------------- matrices, column by column as WebGL reads them

export const NEAR = 1.5, FAR = 160000;

export const mul = (a, b) => {
  const o = new Float32Array(16);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) o[j * 4 + i] = a[i] * b[j * 4] + a[4 + i] * b[j * 4 + 1] + a[8 + i] * b[j * 4 + 2] + a[12 + i] * b[j * 4 + 3];
  return o;
};

/* Turned and moved so that the eye is at 0 and looks along -z. right, up and forward are the picture's axes in the town. */
export function axesOf({ bearing, pitch }) {
  const sb = Math.sin(bearing * rad), cb = Math.cos(bearing * rad), sp = Math.sin(pitch * rad), cp = Math.cos(pitch * rad);
  return { right: [cb, -sb, 0], up: [-sb * sp, -cb * sp, cp], forward: [sb * cp, cb * cp, sp] };
}

export function sceneMatrix(eye, { right: r, up: u, forward: f }) {
  const d = (v) => -(v[0] * eye[0] + v[1] * eye[1] + v[2] * eye[2]);
  return new Float32Array([r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, d(r), d(u), -d(f), 1]);
}

export function lensMatrix({ T, shift }, aspect) {
  const n = NEAR, f = FAR;
  return new Float32Array([1 / T / aspect, 0, 0, 0, 0, 1 / T, 0, 0, shift[0], shift[1], (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]);
}

/* Where somebody stands who has flown to one of the eleven fountains, in their order: the bearing of the look, metres away, metres above
   its foot, and how far over the foot it goes where there is no way back and the figure would run out at the top. Each was looked for by
   hand: nothing stands in between, and something that belongs to the place stands behind it. */
const ARRIVALS = [[80, 18, 8], [230, 20, 15], [10, 16, 15], [100, 18, 7], [120, 12, 8, 1.8], [50, 20, 8], [350, 18, 7], [40, 10, 7, 2.2], [40, 18, 8], [90, 16, 15], [290, 12, 8, 1.8]];

/** { eye, at } for fountain `no`, 1 to 11, whose foot is at [x, y, z]. */
export function arrival(no, [x, y, z]) {
  const [bearing, away, above, aim = 0] = ARRIVALS[no - 1], a = bearing * rad;
  return { eye: [x - Math.sin(a) * away, y - Math.cos(a) * away, z + above], at: [x, y, z + aim] };
}
