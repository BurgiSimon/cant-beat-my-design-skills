// Room I — the air. A painter makes far things far by mixing the sky into them: the farther, the more of a thing's
// colour is the colour of the air in front of it (aerial perspective). This is the arithmetic of that, as a light
// meter would put it (the transmittance T of the air between you and a point: c = J·T + A·(1 − T), J the thing's own
// colour, A the colour the air glows with), and the hook that turns it up and down in the engine's plane shader.
//
// The dial is "km of air", where 24 is as painted. Turning it is the same air made thicker or thinner, so every
// transmittance goes to the power of the dial over 24:  c' = A + (c − A) · T^(k/24 − 1)  — one line for any setting:
// at 24 it is the painting, above it the sky closes in, below it the haze comes off (the colour is pushed away from
// the air by 1/T). Where the painter mixed in so much sky that nothing is left to recover (the far ridge is nearly the
// colour of the sky), taking the air out also gives the land back its own green: the near pines' value.
//
// How much air each plane wears as painted:
//   sky and ridges  read from the paint itself: the dark channel (the darkest of r, g, b against the air's colour) is
//                   how much sky is mixed in — land with no air in front of it always has one dark channel. The sky
//                   above the ridgeline (traced from the plane) is the air itself, and only deepens a little.
//   valley floor    recedes from 16 km at its far edge to 2.2 km at its near one (the river, mid-plane: 6 km)
//   pines           7 km (the forest on the far slopes, at the top of the plane) to 220 m (the trees at your feet)
//   branch          2 m. No air at all: the hook leaves it alone.
import { SCENES } from "./scenes.js";

/** The dial: km of air, as painted, and how far it turns. */
export const PAINTED = 24;
export const MOST = 80;

/** The colour the air glows with (the pale blue at the horizon) and the near land's own green (the pines' value). */
const AIRLIGHT = [0.78, 0.88, 0.93];
const LAND = [0.17, 0.33, 0.27];

// The ridgeline of the back plane (frame y at 129 even steps of x), traced from valley-z0 itself: the edge between
// sky and ridges, searched for near a hand-drawn line where the far ridges are nearly the sky's own colour.
// prettier-ignore
const RIDGE = [
  .5271,.5251,.5227,.5199,.5156,.5126,.5119,.5184,.5227,.5224,.5194,.5135,.5104,.5066,.5097,.5162,.5235,.5324,.5332,
  .5434,.5500,.5519,.5526,.5495,.5483,.5503,.5471,.5447,.5443,.5438,.5472,.5548,.5608,.5621,.5676,.5726,.5726,.5720,
  .5707,.5691,.5687,.5668,.5705,.5755,.5800,.5831,.5787,.5771,.5801,.5831,.5874,.5907,.5918,.5898,.5865,.5816,.5796,
  .5787,.5775,.5725,.5732,.5759,.5779,.5730,.5650,.5639,.5639,.5639,.5607,.5526,.5447,.5432,.5349,.5290,.5297,.5305,
  .5315,.5283,.5219,.5131,.5229,.5091,.4987,.5030,.5073,.5095,.5087,.5114,.5123,.5117,.5017,.4877,.4792,.4814,.4800,
  .4729,.4591,.4598,.4490,.4328,.4301,.4347,.4433,.4470,.4534,.4390,.4500,.4589,.4593,.4518,.4602,.4663,.4651,.4648,
  .4592,.4536,.4554,.4569,.4156,.4123,.4041,.4052,.4083,.4116,.4092,.4074,.4023,.3967,.3917,
];

// the receding planes: their far and near distances (km), along the plane from its top edge to its bottom one
const RECEDE = { 1: [16, 2.2], 2: [7, 0.22] };
// the air's falloff with distance, softened (a painter's air, not a physicist's: near things keep a little haze, so
// that thick air reaches the pines too): haze = 1 − exp(−(d / L)^0.6)
const FALL = { 1: 14, 2: 6 };

/** The haze a receding plane wears as painted at a distance (km). */
export const hazeAt = (z, km) => 1 - Math.exp(-Math.pow(km / FALL[z], 0.6));

/** Where a point of a receding plane is (km), at crop v (0 its top edge, 1 its bottom one). */
export const distanceAt = (z, v) => {
  const [far, near] = RECEDE[z];
  return Math.exp(Math.log(far) + v * (Math.log(near) - Math.log(far)));
};

/** The dial's setting for the shader: how many times the painted air (0 none, 1 as painted, 3.33 at 80 km). */
export const airOf = (km) => km / PAINTED;

const glsl = (n) => (Number.isInteger(n) ? n.toFixed(1) : String(n));
const vec3 = (v) => `vec3(${v.map(glsl).join(", ")})`;

const BRANCH = SCENES.valley.layers.length - 1;
const BOX = SCENES.valley.layers[BRANCH].box;

// GLSL, spliced in at the top level of the plane shader (see the brief: c is the plane's straight colour after its
// own life, f the frame uv, uv the plane's crop uv). uAir is the dial over the painted air; uRise how far the branch
// has been hauled up (frame heights).
export const HOOK = /* glsl */ `
uniform float uAir;
uniform float uRise;

const vec3 AIRLIGHT = ${vec3(AIRLIGHT)};
const vec3 LAND = ${vec3(LAND)};
const vec4 BRANCH_BOX = vec4(${BOX.map(glsl).join(", ")});
const float RIDGE[${RIDGE.length}] = float[${RIDGE.length}](${RIDGE.map(glsl).join(", ")});

// the ridgeline's height at frame x
float ridge(float x) {
  float s = clamp(x, 0.0, 1.0) * ${glsl(RIDGE.length - 1)};
  int i = int(min(floor(s), ${glsl(RIDGE.length - 2)}));
  return mix(RIDGE[i], RIDGE[i + 1], s - float(i));
}
// this plane over a patch round uv, about an 80th of the painting's width whatever the tier (a mip of its own
// texture): what the eye takes as one area. Straight colour, and how much of the patch the plane covers.
vec4 areaAt(vec2 uv) {
  float lod = log2(max(float(textureSize(uTex, 0).x) / max(uBox.z, 0.01) / 80.0, 1.0));
  vec4 t = textureLod(uTex, uv, lod);
  return vec4(t.a > 0.002 ? t.rgb / t.a : vec3(0.0), t.a);
}
// a soft floor: a colour pushed below the knee is drawn in toward the floor rather than cut off at it, so the woods
// keep their modelling (no flat blots where the haze came off) and nothing goes black
vec3 toe(vec3 x, vec3 lo) {
  vec3 knee = lo * 2.0;
  vec3 soft = lo + (knee - lo) * exp(min(x - knee, vec3(0.0)) / (knee - lo));
  return mix(soft, x, step(knee, x));
}
// how much of a colour is air: the dark channel against the air's colour (land with no air on it has one dark channel)
float darkChannel(vec3 c) {
  vec3 q = c / AIRLIGHT;
  return min(q.r, min(q.g, q.b));
}

// the branch hauled up out of the frame: its foot, which the frame cut straight, is cut out along the grass instead,
// like a flat's profile. It is cut only as deep as the branch has risen, so at rest it is the painting to the pixel.
vec4 cutOut(vec4 c, vec2 uv) {
  float rise = uRise / BRANCH_BOX.w; // in the plane's own heights
  if (rise <= 0.0) return c;
  float depth = min(rise * 1.15, 0.15);
  // tufts (slow) with blades in them (quick, sharp-pointed)
  float tuft = noise(vec2(uv.x * 19.0, 3.1));
  float blade = abs(noise(vec2(uv.x * 170.0, 7.3)) - 0.5) * 2.0;
  float edge = 1.0 - depth * (0.3 + 0.45 * tuft + 0.25 * blade);
  float aa = fwidth(uv.y) * 1.2;
  return vec4(c.rgb, c.a * (1.0 - smoothstep(edge - aa, edge + aa, uv.y)));
}

vec4 hook(vec4 c, vec2 f, vec2 uv) {
  if (uLayer >= ${BRANCH}) return cutOut(c, uv);
  // the chalk outline hangs in the gap before the branch (it is drawn as plane ${BRANCH - 1}'s neighbour, in the
  // branch's own box): chalk on the glass at 2 m, with no air in front of it
  if (uLayer == ${BRANCH - 1} && all(lessThan(abs(uBox - BRANCH_BOX), vec4(1e-4)))) return c;
  // at 24 km the painting is exactly as painted
  if (abs(uAir - 1.0) < 0.0005) return c;
  vec4 spot = areaAt(uv);
  vec3 area = spot.rgb;
  float h;       // how much of the colour is air, as painted (0 none .. 1 all)
  float gain;    // how hard the haze may be taken off: the most the colour is pushed away from the air
  float land;    // how far, with the air gone, a hazed colour is given back the land's own green
  if (uLayer == 0) {
    // above the ridgeline the sky is the air itself: it only deepens a little with the air gone, and closes in
    // nearer the horizon first
    float sky = smoothstep(-0.004, 0.004, ridge(f.x) - f.y);
    float hl = max(clamp((min(darkChannel(c.rgb), darkChannel(area)) - 0.12) / 0.83, 0.0, 1.0) * 0.85, 0.3);
    float hs = 0.55 + 0.2 * clamp(f.y / 0.55, 0.0, 1.0);
    h = mix(hl, hs, sky);
    gain = mix(2.6, 1.25, sky);
    land = 0.75 * (1.0 - sky);
  } else {
    // the valley floor and the pines recede: their distance from the far edge to the near one, softened into haze
    bool floor_ = uLayer == 1;
    vec2 dk = floor_ ? vec2(${glsl(RECEDE[1][0])}, ${glsl(RECEDE[1][1])}) : vec2(${glsl(RECEDE[2][0])}, ${glsl(RECEDE[2][1])});
    float d = exp(mix(log(dk.x), log(dk.y), clamp(uv.y, 0.0, 1.0)));
    h = 1.0 - exp(-pow(d / (floor_ ? ${glsl(FALL[1])} : ${glsl(FALL[2])}), 0.6));
    gain = floor_ ? 2.0 : 1.6;
    // where the painter mixed in so much sky that the floor is nearly the air's colour (the valley's far end), there
    // is nothing to push away from the air: the land's own green is given back instead, as on the far ridge
    float lost = floor_ ? 1.0 - smoothstep(0.1, 0.34, distance(area, AIRLIGHT)) : 0.0;
    land = mix(floor_ ? 0.25 : 0.2, 0.8, lost);
  }
  float T = clamp(1.0 - h, 0.05, 1.0);
  vec3 rgb;
  if (uAir >= 1.0) {
    // more air than painted: the same air again, on top of what the painter put in
    rgb = AIRLIGHT + (c.rgb - AIRLIGHT) * pow(T, uAir - 1.0);
  } else {
    // less: the thing's own colour J under the haze (the area pushed away from the air, given back some of the
    // land's green; the detail sharpened as much), then seen through what air is left. What the model can't
    // account for in the paint (r) is kept in proportion, so 24 km is the painting to the last bit.
    // At a plane's soft edge (and where its patch is half empty) the paint is the painter's dark fringe, not
    // detail: there only the area is cleared, or the fringe would be sharpened into a black seam where two planes meet.
    float cov = smoothstep(0.55, 0.95, min(c.a, spot.a));
    float g = min(1.0 / T, gain);
    vec3 J = AIRLIGHT + (area - AIRLIGHT) * g;
    J += (LAND - J) * h * land;
    // and nothing is pushed much darker than the shadow side of the near pines
    J = clamp(toe(J + (c.rgb - area) * g * cov, LAND * 0.45), 0.0, 1.0);
    vec3 r = c.rgb - (J * T + AIRLIGHT * (1.0 - T));
    float Ta = pow(T, uAir);
    rgb = J * Ta + AIRLIGHT * (1.0 - Ta) + r * uAir;
  }
  return vec4(clamp(rgb, 0.0, 1.0), c.a);
}
`;

/** How the gauge reads a setting: "24 km of air · as painted". */
export function reading(km) {
  if (km === PAINTED) return "as painted";
  if (km === 0) return "none at all";
  const k = km / PAINTED;
  // a tenth is fine enough, except where it would round to a misleading "1×" (next to the mark) or "0×" (next to none)
  const places = [0, 10].includes(Math.round(k * 10)) ? 100 : 10;
  return `${(Math.round(k * places) / places).toLocaleString("en-GB")}× as painted`;
}

/** The wall's one line for where the dial stands (read out politely, only when it changes). */
export function note(km) {
  if (km === 0) return "No air at all. The far ridge comes as dark and green as the pines, and the valley stands up against the glass.";
  if (km < PAINTED) return "Less air than painted: the ridges darken and step forward.";
  if (km === PAINTED) return "As painted. The farther away a thing is, the more of its colour is borrowed from the sky.";
  if (km < MOST) return "More air than painted: the valley sinks back into the sky.";
  return "As much air as the gauge holds. Everything but the branch has gone to sky.";
}

/** The CSS stand-in for the air where there is no WebGL2: the planes as <img> sheets, filtered and veiled. */
export function paperAir(k) {
  if (k >= 1) return { veil: 1 - Math.pow(0.32, k - 1), filter: "" };
  const t = 1 - k;
  return { veil: 0, filter: `saturate(${(1 + t * 0.55).toFixed(3)}) contrast(${(1 + t * 0.22).toFixed(3)}) brightness(${(1 - t * 0.16).toFixed(3)})` };
}
