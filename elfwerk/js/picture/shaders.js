/* The picture is made in four steps.

   1  The town is drawn into a buffer two or three times as fine as the picture. Nothing there is a colour yet: every sample says which
      ramp it wears, how much light it gets, how it wants to be treated (its look) and whose it is. The same again upside down for the
      mirror in the river.
   2  RESOLVE turns the samples of one pixel into one ramp, one step and one sheet of haze. The ramp most samples wear wins, so a
      window stays a window and no colour is ever an average. Edges, sky and river are made here.
   3  CLEAN takes out single pixels that belong to nothing, and looks the colours up.
   4  Sprites are laid on top, and the whole is magnified by a whole number.

   LOOKS  flat: the step is the whole part of the light. detail: the same, but small on purpose, so that CLEAN leaves it alone. The rest
          say what they are. */

import { R } from "./ramps.js";
import { NEAR } from "./figures.js";

export const LOOK = { flat: 0, glow: 1, water: 2, tree: 3, detail: 4 };

const HEAD = `#version 300 es
precision highp float; precision highp int;
precision highp sampler2D; precision highp usampler2D; precision highp sampler2DShadow;
const int B[16] = int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5);
float bayer(ivec2 p) { return (float(B[(p.x & 3) + 4 * (p.y & 3)]) + .5) / 16.; }
float hash(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
/* The same along a line, another one for every number of */
float line(float x, float of) { float i = floor(x), f = x - i; return mix(hash(vec2(i, of)), hash(vec2(i + 1., of)), f * f * (3. - 2. * f)); }
`;

// ---------------------------------------------------------------- the samples

/* What everything that is drawn into the fine buffer shares: the hour of this pixel, the light, the lamps */
const SURFACE = `${HEAD}
uniform vec3 eye, sun;
uniform ivec2 hours;      // the hour this picture has and the one it is turning into
uniform float dissolve;   // how many of its pixels have turned
uniform int S;            // samples along the side of a pixel
uniform float px;         // metres in one pixel, one metre away
uniform float flip;       // 1 for the mirror
uniform float evening;    // the lamps west of here are lit
uniform float awake;      // the share of the evening's windows that are lit by now
uniform mat4 sunView;
uniform sampler2DShadow shadows;
uniform sampler2D lampLight, lanes;      // see worker.js
uniform int ramps[128];
layout(location = 0) out uvec4 sample_;
int hour;

void begin(vec3 w) {
  if (flip > 0. && w.z < .05) discard;
  hour = bayer(ivec2(gl_FragCoord.xy) / S) < dissolve ? hours.y : hours.x;
}
bool dark() { return hour > 1; }

float open(vec3 w, vec3 n) {
  vec4 q = sunView * vec4(w + n * .5, 1);
  q.xyz = q.xyz * .5 + .5;
  if (any(lessThan(q.xyz, vec3(0))) || any(greaterThan(q.xyz, vec3(1)))) return 1.;
  return texture(shadows, vec3(q.xy, q.z - .0006));
}

/* 0 to 6; the whole part is the step of the ramp. 0 to 2 are out of the light, 3 to 5 in it. */
float light(vec3 w, vec3 n) {
  if (hour == 3) return clamp(.55 + 1.5 * max(dot(n, normalize(vec3(.35, -.62, .7))), 0.) + .2 * n.z, 0., 2.4);
  float d = dot(n, sun);
  if (d > .02 && open(w, n) > .5) return 3.02 + 1.9 * smoothstep(0., .92, d);
  return clamp((dark() ? 1.05 : 1.3) + .85 * n.z + .35 * dot(n.xy, normalize(vec2(-sun.y, sun.x))), 0., 2.2);
}

/* The light of the lamps: a round pool on the ground, on a wall a cone that is narrow at the lamp and wide at the foot, nothing over the lamp */
float lampAt(vec3 w, bool upright) {
  vec2 a = (w.xy - vec2(-660., 512.)) / vec2(1024., -1024.);
  if (any(lessThan(a, vec2(0))) || any(greaterThan(a, vec2(1))) || w.x > evening) return 0.;
  vec2 t = texture(lampLight, a).rg, way = texture(lanes, a).rg;
  float on = abs(w.z + (upright ? .9 : 2.5) - way.g * 60.) < 2.2 ? (upright ? .4 : .52) * smoothstep(.57, .735, way.r) : 0.; // the main lanes are lit from end to end
  float up = w.z + 2.5 - t.g * 60.;
  if (!upright) return max(on, t.r * (1. - smoothstep(1.5, 5., abs(up))));
  float away = 11. * (1. - sqrt(t.r)), cone = 1.2 + max(0., 4.8 - up) * 1.15;
  return up > 5.2 || up < -4. ? on : max(on, (.35 + .65 * t.r) * min(1., 1.1 + up * .28) * (1. - smoothstep(cone - .8, cone + .8, away)));
}
/* by: how much this kind of surface takes at dusk and at night */
float lamplit(float l, vec3 w, bool upright, vec2 by) { return dark() ? max(l, min(l + lampAt(w, upright) * (hour == 2 ? by.x : by.y), 4.6)) : l; }

/* What makes a street of a strip of paving in the sun: a gutter along both sides, and on the side of the sun the shade of its houses, one deep, the
   next not; less and less of it from nearby, where the real one is seen. On a bridge it is the shade of the railing. */
float street(vec3 w, float l, float pm, bool bridge) {
  vec2 a = (w.xy - vec2(-660., 512.)) / vec2(1024., -1024.);
  if (hour > 1 || pm > 1.2 || pm < .14 || any(lessThan(a, vec2(0))) || any(greaterThan(a, vec2(1)))) return l;
  float inside = texture(lanes, a).r * 16. - 12.;               // metres from the edge of the lane
  if (inside < -2.) return l;
  vec2 e = vec2(1.5 / 1024., 0), to = vec2(texture(lanes, a - e.xy).r - texture(lanes, a + e.xy).r, texture(lanes, a + e.yx).r - texture(lanes, a - e.yx).r);
  float steep = length(to), deep = .9;                          // to: across the lane, out of it; where it opens into a square there is no edge
  if (!bridge) deep = .6 + 2.6 * hash(vec2(floor(dot(w.xy, vec2(-to.y, to.x)) / max(steep, .01) / 7.), 5.));
  if (steep > .1 && steep < .2 && dot(to, normalize(sun.xy)) > .3 * steep && inside < max(deep * smoothstep(.14, .3, pm), pm) && l > 3.) return 2.4;
  float gutter = bridge ? .25 : .9;
  if (l > 3. && pm > .22 && inside > gutter && inside < gutter + max(.3, pm)) return l - .9;
  return l;
}

void put(int ramp, float l, int look, uint whose) { sample_ = uvec4(uint(ramp), uint(clamp(l, 0., 5.99) * 42.), uint(look), whose); }

/* Things on a wall are set on whole pixels, as a hand would set them. at: metres from here to the middle of the thing; size: its metres;
   du, dv: how the wall's own metres run across the picture. The answer is where in the thing this pixel lies, 0 to 1, and its size in pixels. */
bool set(vec2 at, vec2 size, vec2 du, vec2 dv, out vec2 inside, out ivec2 px2) {
  float det = du.x * dv.y - du.y * dv.x;
  vec2 here = floor(gl_FragCoord.xy / float(S));
  vec2 middle = gl_FragCoord.xy / float(S) + vec2(at.x * dv.y - at.y * du.y, at.y * du.x - at.x * dv.x) / (abs(det) < 1e-9 ? 1e-9 : det);
  vec2 many = max(vec2(1), floor(size / max(abs(vec2(du.x, dv.y)), 1e-6) + .5));
  vec2 first = floor(middle - many * .5 + .5), q = here - first;
  px2 = ivec2(many);
  inside = (q + .5) / many;
  if (du.x < 0.) inside.x = 1. - inside.x;
  if (dv.y < 0.) inside.y = 1. - inside.y;
  return all(greaterThanEqual(q, vec2(0))) && all(lessThan(q, many));
}
`;

const SOLID_VERTEX = `${HEAD}
layout(location = 0) in vec3 place;
layout(location = 1) in vec3 normal;
layout(location = 2) in uvec4 kind;     // material, part, kind of house, tone
layout(location = 3) in ivec4 wall;     // along, up, length, eaves in 1/20 m
layout(location = 4) in uvec2 house;    // number, storeys
uniform mat4 view;
uniform vec3 eye;
uniform float px;
uniform usampler2D houses;              // flags (1 floodlit, 4 only from the north, 2 flamed shutters), first front, number of fronts, ramp of the plaster + 1 if it is known
uniform sampler2D fronts;               // four texels a front: see atlas.js
out vec3 w, n;
out vec4 uv;
out vec2 onFront;
flat out uvec4 what;
flat out uvec2 whose;
flat out ivec2 mark;                    // flags and 256 * the plaster, front
flat out vec2 grain;                    // metres in a pixel, along this wall and up it
void main() {
  w = place; n = normal; what = kind; whose = house;
  uv = vec4(wall) / 20. + vec4(0, 0, .003, .003);               // no wall is just as long as a rule in here asks for: there it would crumble
  vec3 to = eye - place;
  // walls of two houses often lie in one plane: a few centimetres of depth decide which of them is seen
  vec4 nearer = view * vec4(place + normalize(to) * fract(sin(float(house.x) * 12.9898) * 437.585) * .12, 1);
  gl_Position = view * vec4(place, 1);
  gl_Position.z = nearer.z / nearer.w * gl_Position.w;
  float far = length(to) * px;
  grain = vec2(far / max(.22, abs(dot(normalize(normal.xy + 1e-6), normalize(to.xy)))), far);
  mark = ivec2(0, -1);
  onFront = vec2(0);
  if (house.x == 65535u) return;
  uvec4 h = texelFetch(houses, ivec2(house.x & 255u, house.x >> 8), 0);
  mark.x = int(h.r | h.a << 8);
  if (kind.y == 0u || kind.y == 1u || kind.y == 4u) for (uint i = 0u; i < h.b; i++) { // roofs, walls, towers
    int f = int(h.g + i);
    vec4 a = texelFetch(fronts, ivec2(0, f), 0), b = texelFetch(fronts, ivec2(1, f), 0), e = texelFetch(fronts, ivec2(3, f), 0);
    float away = distance(eye, vec3(a.zw, b.x));
    if (away < e.y || away >= e.z) continue;                    // another drawing of the same wall is for this distance
    vec2 d = place.xy - a.zw;
    float off = dot(d, a.xy);
    if (kind.y == 0u ? dot(normal.xy, a.xy) < .9 * length(normal.xy) || normal.z > .95 || off < b.y - 5. || off > b.z + 1. : dot(normal.xy, a.xy) < .94 || off < b.y || off > b.z) continue;
    float along = dot(d, vec2(-a.y, a.x));
    if (along < -1.5 || along > texelFetch(fronts, ivec2(2, f), 0).z / b.w + 1.5) continue;
    mark.y = f;
    onFront = vec2(along, place.z - b.x);
    break;
  }
}`;

const SOLID = `${SURFACE}
in vec3 w, n;
in vec4 uv;
in vec2 onFront;
flat in uvec4 what;
flat in uvec2 whose;
flat in ivec2 mark;
flat in vec2 grain;
uniform sampler2D fronts, boxes;
uniform usampler2D atlas;

int ramp, look;
float l;
bool lit;

/* A pane of glass: dark, or by night with somebody behind it. id: the same number for one window; up: how far up in it. */
void glass(vec2 id, float up, int tall) {
  float chance = hash(id + vec2(float(whose.x) * 1.7, floor(n.x * 7.) + floor(n.y * 9.)));
  ramp = ${R.pane}; look = ${LOOK.detail};
  l = lit ? 1.6 : .6;
  if (tall > 2 && up > .55) l += 1.3;
  // every second house is awake and has some windows lit, the others are dark; far away the light is amber
  if (dark() && (mark.x & 1) == 0 && fract(chance * 57.3) < awake && hash(vec2(float(whose.x), 21.)) > .5 && chance < .44) { ramp = ${R.glow}; look = ${LOOK.glow}; l = distance(w, eye) > 450. ? 1.6 + chance * 7. : 2.6 + chance * 8.; }
}

/* Somebody flies, and a wall is near: the drone sees its own shadow on it, with four rotors and two feet, the larger the nearer it comes */
uniform vec3 ahead;
uniform bool flies;
bool own(vec3 w) {
  vec3 to = w - eye, axis = normalize(ahead + vec3(0, 0, -.2)), side = normalize(cross(axis, vec3(0, 0, 1)));
  float far = dot(to, axis);
  if (!flies || far < 1. || far > 15.) return false;
  vec2 p = vec2(abs(dot(to, side)), dot(to, cross(side, axis))) / 1.7;
  return length(p / vec2(.3, .13)) < 1. || p.x < .66 && abs(p.y - .06 - p.x * .08) < .035 || length((p - vec2(.68, .17)) / vec2(.36, .045)) < 1.
    || length((p - vec2(.44, .22)) / vec2(.26, .03)) < 1. || abs(p.x - .17) < .025 && p.y < 0. && p.y > -.27;
}

/* From here on a pixel is as wide as half a room: a house is its roof and a front, without windows, tiles or chimneys */
const float FAR = .85;

/* A window right in front of the drone, no longer set on pixels but built: stone round it, a sill that throws a shadow, a frame with bars, leaves
   with louvres. p: metres from its middle */
const float CLOSE = .085;
void built(vec2 p, vec2 size, vec2 id, bool shop, bool leaves, int leaf) {
  vec2 h = size * .5, a = abs(p), fine = max(vec2(.05), grain * .9);
  bool shade = !lit;
  float top = h.y - (shop ? h.x * .55 * (1. - sqrt(max(0., 1. - min(1., a.x * a.x / (h.x * h.x))))) : 0.);
  if (a.x < h.x && p.y > -h.y && p.y < top) {                   // inside: the reveal, the frame, the glass
    look = ${LOOK.detail};
    if (p.y > top - max(.13, grain.y) || p.x * (dot(sun.xy, vec2(-n.y, n.x)) > 0. ? 1. : -1.) > h.x - max(.09, grain.x)) { ramp = ${R.ink}; l = shade ? .6 : 1.3; return; }
    glass(id, (p.y + h.y) / size.y, 9);
    if (shop && !dark()) { ramp = ${R.ink}; l = shade ? .8 : 1.7; if (a.x < fine.x * .7 || p.y > h.y - h.x * .62 && p.y < h.y - h.x * .62 + fine.y) l += 1.2; return; }
    bool frame = a.x > h.x - .09 - fine.x || p.y < -h.y + .07 + fine.y * .5, bars = a.x < fine.x || abs(p.y - h.y * .34) < fine.y * .8 || grain.y < .05 && abs(p.y + h.y * .33) < fine.y * .5;
    if (frame || bars) { if (ramp != ${R.glow} || frame) ramp = ${R.lime}; l = dark() ? min(l, 2.) : shade ? 2.4 : 4.4; }
    else if (!dark() && fract((p.x + p.y * .7) * .9 + id.x * .37) > .86) l += 1.;
    return;
  }
  if (leaves && a.x > h.x + .04 && a.x < h.x + .58 && a.y < h.y) {
    look = ${LOOK.detail}; ramp = leaf;
    l = shade ? 1.9 : 3.7;
    vec2 e = vec2(min(a.x - h.x - .04, h.x + .58 - a.x), h.y - a.y);
    if (min(e.x, e.y) > max(.07, grain.x) && fract((p.y + h.y) / max(.13, grain.y * 3.)) < .4) l -= .9;
    return;
  }
  if (!shop && a.x < h.x + .24 && p.y < -h.y && p.y > -h.y - .34) { // the sill, and the shadow under it
    if (p.y > -h.y - max(.14, grain.y)) { ramp = ${R.stone}; look = ${LOOK.detail}; l = shade ? 2.3 : 5.; } else l -= .9;
    return;
  }
  if (a.x < h.x + .17 && p.y < top + .2 && p.y > -h.y) { ramp = ${R.stone}; look = ${LOOK.detail}; l = shade ? 1.8 : 4.2; return; }
}

/* A wall without a front of its own gets the windows its length and its storeys call for. Seen from further away it shows every second
   one, then every fourth, never a finer pattern than the pixels can carry. */
void windows(vec2 du, vec2 dv) {
  float len = uv.z, high = uv.w - .4;
  float many = max(1., floor(len / 2.9)), floors = whose.y > 0u ? float(whose.y) : max(1., floor(high / 3.));
  many = max(1., floor(many / exp2(ceil(max(0., log2(3.6 * grain.x * many / len))))));
  floors = max(1., floor(floors / exp2(ceil(max(0., log2(2.9 * grain.y * floors / high))))));
  vec2 cell = vec2(len / many, high / floors), id = floor(uv.xy / cell), q = (id + .5) * cell - uv.xy;
  if (uv.y < .3 || uv.y > high || id.x < 0. || id.x >= many || id.y >= floors) return;
  bool shop = id.y == 0. && floors > 2. && grain.x < .6 && hash(vec2(float(whose.x), 3.)) < .6;
  vec2 size = shop ? vec2(min(1.9, cell.x * .62), 2.1) : vec2(1.05, min(1.6, cell.y * .56)), at;
  if (shop) q.y -= .25;
  ivec2 count;
  float style = hash(vec2(float(whose.x), 7.));
  bool flamed = (mark.x & 2) != 0, open_ = !shop && what.x != 36u && hash(vec2(float(whose.x), 4.)) < .8; // shutters red and white, shutters at all
  int leaf = flamed ? ${R.shutRed} : style < .42 ? ${R.shutGreen} : style < .7 ? ${R.shutRed} : ${R.shutGrey};
  if (grain.y < CLOSE && grain.x < .3) { built(-q, size, id, shop, open_ && cell.x > size.x + 1.2, leaf); return; }
  if (set(q, size, du, dv, at, count)) {
    float bare = l;
    glass(id, at.y, count.y);
    if (max(grain.x, grain.y) > FAR && ramp == ${R.pane}) { ramp = mark.x > 255 ? (mark.x >> 8) - 1 : ramps[what.x]; look = ${LOOK.flat}; l = bare; return; }
    if (shop && !dark()) { ramp = ${R.ink}; l = lit ? 1.6 : .6; }
    // from close by: a frame, a cross of bars
    ivec2 k = ivec2(at * vec2(count));
    if (ramp == ${R.pane} && count.x > 4) {
      if (k.x == 0 || k.x == count.x - 1 || k.y == count.y - 1 || k.x == count.x / 2 && count.x > 6 || k.y == count.y * 2 / 3 && count.y > 7) { ramp = ${R.lime}; l = lit ? 3.6 : 1.4; }
    }
    return;
  }
  bool shutters = open_ && grain.x < .72 && cell.x > size.x + max(1.1, 2. * abs(du.x)) + 1.5 * abs(du.x);
  if (shutters && set(q, size + vec2(max(1.1, 2. * abs(du.x)), 0), du, dv, at, count)) {
    look = ${LOOK.detail};
    if (lit) l = 3.5;
    ramp = leaf;
    if (flamed && (int(at.y * float(count.y)) & 1) == 0) ramp = ${R.lime};
  } else if (set(q - vec2(0, size.y * .5 + abs(dv.y) * .5), vec2(size.x, abs(dv.y)), du, dv, at, count) && grain.x < .3) l += .9; // the sill
}

/* From close by a drawing is read twice as fine, with its corners cut as in figures.js */
uvec4 finer(ivec2 k, vec2 part, uvec4 d) {
  ivec2 way = ivec2(sign(part - .5));
  uvec4 u = texelFetch(atlas, k + ivec2(way.x, 0), 0), v = texelFetch(atlas, k + ivec2(0, way.y), 0);
  return u.rg == v.rg && u.r != d.r && d.rg == texelFetch(atlas, k - ivec2(way.x, 0), 0).rg && d.rg == texelFetch(atlas, k - ivec2(0, way.y), 0).rg ? u : d;
}

/* A wall somebody has drawn. A window, a door or an arch of the drawing is a box: it is set on whole pixels, and the drawing is read
   through it. What spans the front (cornices, pillars) lies on the wall as it is. */
void front(vec2 at, vec2 du, vec2 dv) {
  vec4 a = texelFetch(fronts, ivec2(1, mark.y), 0), rect = texelFetch(fronts, ivec2(2, mark.y), 0);
  vec4 more = texelFetch(fronts, ivec2(3, mark.y), 0);
  vec2 fine = a.w * vec2(1, more.w), t = at * fine;
  ivec2 c = ivec2(floor(t)), size = ivec2(rect.zw), from = ivec2(rect.xy);
  if (more.y > 0.) c.x = clamp(c.x, 0, size.x - 1);             // drawn for far away: it reaches to the corners of the wall
  if (any(lessThan(c, ivec2(0))) || any(greaterThanEqual(c, size))) return;
  uvec4 d = texelFetch(atlas, from + c, 0);
  uint id = d.b | (d.a & 127u) << 8;
  if (id > 0u) {
    vec4 box = texelFetch(boxes, ivec2(id & 255u, id >> 8), 0);
    vec2 inside;
    ivec2 count;
    if (set(box.xy + box.zw * .5 - t, box.zw, du * fine.x, dv * fine.y, inside, count)) {
      vec2 cell = inside * box.zw;
      d = texelFetch(atlas, from + ivec2(box.xy + floor(cell)), 0);
      if (count.x > int(box.z * 1.7)) d = finer(from + ivec2(box.xy + floor(cell)), fract(cell), d);
      if (d.r == uint(${R.pane + 1})) { glass(vec2(float(id), 1.), inside.y, count.y); l += (float(d.g) - 128.) / 20.; return; }
    } else if (d.a < 128u) return;
  } else if (max(grain.x * fine.x, grain.y * fine.y) < .6) d = finer(from + c, fract(t), d);
  if (d.r == 0u || d.r == uint(${R.gold + 1}) && id == 0u && grain.y > .45) return; // letters are too fine to be seen from afar
  if (d.r != 255u) { ramp = int(d.r) - 1; look = ${LOOK.detail}; if (ramp == ${R.shutRed} && lit) l = 3.5; }
  l += (float(d.g) - 128.) / 20.;
  if (d.g < 128u && l < 3.) lit = false;
}

/* Courses of hewn stone, some blocks lighter or darker than the others; from close by one sees the joints */
void courses(vec3 m, float pm) {
  float along = abs(m.x) > abs(m.y) ? w.y : w.x, row = max(.7, pm * 2.), r = floor(w.z / row), block = hash(vec2(floor(along / (row * 2.6) + hash(vec2(r, 3.)) * 5.), r));
  l += block > .9 ? .7 : block < .1 ? -.7 : 0.;
  if (pm < .2 && block < .55 && fract(w.z / row) < .24) l -= .6;
}

/* The basin of a fountain: a rim, a panel in every side, a dark foot, and rings on the water */
void basin(vec3 m, float pm) {
  if (ramps[what.x] == ${R.aare}) {
    vec2 d = floor(w.xy * vec2(2.2, 4.5));
    if (pm < ${NEAR}) l += hash(d) > .82 ? 1.2 : hash(d + 9.) > .86 ? -1. : 0.;
  } else if (m.z < .3 && uv.z > .8 && pm < ${NEAR}) {
    float side = min(uv.x, uv.z - uv.x), up = uv.y - .6;
    if (up > .72) l += .4;
    else if (up > .72 - max(.09, pm) || up < .1) l -= .9;
    else if (side > .2 && up > .16 && up < .56) l -= side < .2 + max(.06, pm) || up > .56 - max(.06, pm) ? .9 : .25;
  }
}

/* Quay walls: a wet foot, and below the Palais Besenval a row of blind arches */
void quay(vec3 m, float pm) {
  if (m.z > .5) { l += .5; return; }
  courses(m, pm);
  if (w.z < max(.45, pm)) l -= 1.3;
  vec2 q = vec2(dot(w.xy - vec2(-21.2, -23.7), vec2(.891, .454)), w.z), at;
  ivec2 count;
  if (dot(m.xy, vec2(.454, -.891)) > .8 && q.x > .5 && q.x < 30.8) {
    float id = floor(q.x / 4.4);
    vec2 du = vec2(dFdx(q.x), dFdy(q.x)) * float(S), dv = vec2(dFdx(q.y), dFdy(q.y)) * float(S);
    if (set(vec2((id + .5) * 4.4, 1.5) - q, vec2(1.9, 2.2), du, dv, at, count) && (count.x < 3 || dot(vec2(at.x * 2. - 1., max(0., at.y - .55) * 2.2), vec2(at.x * 2. - 1., max(0., at.y - .55) * 2.2)) < 1.)) l -= 1.4;
  }
}

/* The stairs of St. Ursen, three times eleven steps with a landing after eleven and after twenty-two: those are the light bands. Where a
   step is not three pixels high, the edges of some of them stand for all. By night they have some of the light of the front above them. */
void stairs(float pm, bool landing) {
  if (hour == 3) l = max(l, 3.1);
  if (landing) { l = min(5., l + 1.); return; }
  float from = w.z < 11.91 ? 10.2 : w.z < 13.51 ? 11.9 : 13.5, up = clamp((w.z - from) / (from < 11. ? 1.7 : 1.6), 0., 1.), rise = abs(normalize(w - eye).z);
  float high = (.15 * sqrt(1. - rise * rise) + .37 * rise) / pm, lines = floor(11. * high / 3.);
  if (high > 2.5) return;
  float step_ = ceil(up * 11. - .02);
  ramp = ramps[11];
  l = hour == 3 ? 3.1 : min(light(w + vec3(0, 0, .3), vec3(0, 0, 1)), 4.4);
  if (lines > 0. && step_ > .5 && mod(step_ - 1., 11. / lines) < max(1., 1. / high)) l -= 1.;
}

/* Copper is round: three tones from the lit side to the other, as seen from here, and standing ribs, each a pixel wide */
void copper(vec3 m) {
  vec2 on = normalize(w.xy - eye.xy);
  if (lit) {
    l = 2.35 + 3.3 * max(0., dot(m, normalize(sun + vec3(-on.y, on.x, 0))));
    lit = l >= 3.;
  } else if (!dark()) l = 2.05 + 1.2 * max(0., dot(m, vec3(-on.y, on.x, 0)));
  float turn = atan(m.y, m.x) * 1.9099, wide = length(vec2(dFdx(turn), dFdy(turn))) * float(S); // twelve ribs
  vec2 off = (floor(gl_FragCoord.xy / float(S)) + .5) * float(S) - gl_FragCoord.xy;
  if (wide > .02 && wide < .45 && abs(fract(turn + dFdx(turn) * off.x + dFdy(turn) * off.y) - .5) < .5 * wide) l -= 1.;
}

void main() {
  vec2 du = vec2(dFdx(uv.x), dFdy(uv.x)) * float(S), dv = vec2(dFdx(uv.y), dFdy(uv.y)) * float(S), af = onFront;
  if (what.y == 0u && mark.y >= 0) {                            // on a roof: where the look at it crosses the plane of the wall
    vec4 a = texelFetch(fronts, ivec2(0, mark.y), 0);
    vec3 d = w - eye;
    vec3 p = eye + d * dot(a.zw - eye.xy, a.xy) / dot(d.xy, a.xy);
    af = vec2(dot(p.xy - a.zw, vec2(-a.y, a.x)), p.z - texelFetch(fronts, ivec2(1, mark.y), 0).x);
  }
  vec2 fu = vec2(dFdx(af.x), dFdy(af.x)) * float(S), fv = vec2(dFdx(af.y), dFdy(af.y)) * float(S);
  begin(w);
  uint material = what.x, part = what.y, kind = what.z;
  float tone = float(what.w), pm = length(w - eye) * px;
  vec3 m = normalize(n);
  ramp = ramps[material];
  look = ${LOOK.flat};
  l = light(w, m);
  lit = l > 2.5;
  bool far = pm > FAR;
  if (far && !dark() && (ramp == ${R.slate} || ramp == ${R.roofSlate} || ramp == ${R.glass} || ramp == ${R.ink})) ramp = ${R.flat}; // slate would be a dark hole there
  if (pm > 1.9 && part < 2u) ramp = part == 0u ? material < 4u ? ${R.tileBrown} : ${R.stone} : ${R.stone}; // a suburb in two colours
  if (far && (part == 2u || part == 3u) || part == 6u && uv.y > 1.41 && pm < ${NEAR}) discard; // small things on roofs; the column of a fountain, where figures.js draws it

  bool hewn = kind == 2u && (material == 36u || material == 45u); // gates and towers

  if (part == 0u) {                                             // roofs; they keep their deep colour even in full light
    if (lit) l = max(3., l - .5);
    float slope = max(.25, length(m.xy)), row = max(.36, pm * 2.), rise = w.z / slope, r = floor(rise / row);
    if (far && !dark()) l = lit ? 3.4 : pm > 1.9 ? 2.2 : 1.6;
    else if (material < 4u && m.z < .97) {
      float along = dot(w.xy, normalize(vec2(-m.y, m.x) + 1e-6)), wide = row * 4.5;
      float tile = hash(vec2(floor(along / wide + hash(vec2(r, float(whose.x))) * 7.), r + float(whose.x) * 3.));
      l += tone * .24 - .36 + (tile > .92 ? .9 : tile < .09 ? -.9 : 0.);
      if (pm < .3 && fract(rise / row) < .26) l -= .6;
    }
    if (mark.y >= 0 && af.y > texelFetch(fronts, ivec2(3, mark.y), 0).x) { // a gable of the drawing, in the light of its wall
      float roof = l, face = light(w, vec3(texelFetch(fronts, ivec2(0, mark.y), 0).xy, 0));
      l = face; lit = l > 2.5;
      front(af, fu, fv);
      if (l == face && look == ${LOOK.flat}) l = roof;
    }
    if (material == 4u) copper(m);
  } else if (part == 1u) {                                      // walls
    if (!lit && !dark()) l = min(2.7, l + .8); // light the street and the houses across it throw back
    if (mark.x > 255) ramp = (mark.x >> 8) - 1; else l += tone * .16 - .24;
    bool plain = kind == 5u || kind == 4u, church = kind == 1u || kind == 2u;
    if (hewn) courses(m, pm);
    if (mark.y >= 0) front(af, fu, fv);
    else if (church) {                                          // tall windows between pillars, until somebody draws them
      float many = max(1., floor(uv.z / 6.2)), bay = uv.z / many, id = floor(uv.x / bay);
      vec2 at; ivec2 count;
      if (uv.z > 4. && set(vec2((id + .5) * bay - uv.x, uv.w * .62 - uv.y), vec2(1.5, uv.w * .4), du, dv, at, count)) { ramp = ${R.pane}; look = ${LOOK.detail}; l = lit ? 1.6 : .7; }
      else if (uv.z > 4. && abs(fract(uv.x / bay + .5) - .5) * bay < max(.45, grain.x * .5)) l += .8;
    }
    else if (!plain && uv.z > 2.2 && uv.w > 2.4) windows(du, dv);
    if (look != ${LOOK.detail} && look != ${LOOK.glow}) {
      if (uv.w > 4. && uv.y > uv.w - max(.6, pm) && uv.y < uv.w + .2) l -= 1.;      // the shade of the eaves
      if (uv.y < max(.8, pm)) l -= .7;                          // and the foot of the wall
      if (pm < CLOSE) {                                         // right in front of the drone: joints in the foot, corner stones, strokes of the brush
        float corner = min(uv.x, uv.z - uv.x), r = floor(uv.y / .42), joint = max(.035, pm * .9);
        if (uv.y < .8) { if (uv.y > .8 - joint || abs(fract(uv.x / 1.3 + .5) - .5) * 1.3 < joint * .5) l += uv.y > .8 - joint ? 1. : -.8; }
        else if (!plain && mark.y < 0 && uv.z > 5. && hash(vec2(float(whose.x), 5.)) > .45 && corner < (mod(r, 2.) < 1. ? .75 : .45)) { ramp = ${R.stone}; if (fract(uv.y / .42) * .42 < joint) l -= .9; }
        else if (mark.y < 0) { vec2 d = floor(uv.xy * vec2(.9, 5.)); float c = hash(d + float(whose.x)); l += c > .965 ? .6 : c < .03 ? -.55 : 0.; }
      }
    }
  } else if (part == 2u) {                                      // dormers: a face with one window
    look = ${LOOK.detail};
    vec2 at; ivec2 count;
    if (m.z < .3 && uv.z > 1. && pm < 1. && set(vec2(uv.z * .5 - uv.x, uv.w * .42 - uv.y), vec2(uv.z * .5, .9), du, dv, at, count)) glass(vec2(floor(w.x), floor(w.y)), at.y, count.y);
  } else if (part == 3u) look = ${LOOK.detail};                 // chimneys
  else if (part == 4u || part == 6u) { look = ${LOOK.detail}; if (material == 4u) copper(m); if (part == 6u) basin(m, pm); if (hewn) courses(m, pm); if (mark.y >= 0) front(af, fu, fv); }
  else if (part == 5u && m.z > .5) l = street(w, l, pm, true);
  else if (part == 9u) quay(m, pm);
  else if (part == 8u) stairs(pm, false);
  else if (part == 7u) {                                        // dials: a gold rim, marks, two hands at eleven
    float q = length(uv.xy), a = atan(uv.x, uv.y);
    if (q > 1. || material == 97u) discard;                     // the great dial of the Zeitglockenturm is drawn in fronts.js
    look = ${LOOK.detail};
    float hand = min(q < .62 ? abs(sin(a + .5236)) * q + step(0., -cos(a + .5236)) : 9., q < .84 ? abs(sin(a)) * q + step(0., -cos(a)) : 9.);
    if (q > .82 || hand < .1 || q > .64 && abs(fract(a / 6.2832 * 12. + .5) - .5) < .17) { ramp = ${R.gold}; l = max(l, 3.6); }
  }

  if (part == 0u && material == 11u && w.z < 15.2 && length(w.xy - vec2(-9, 130)) < 19.) stairs(pm, true);
  if (part < 2u && own(w)) l = lit && !dark() ? 2.2 : max(0., l - 1.);
  if (part != 0u) l = lamplit(l, w, m.z < .5, vec2(1.6, 3.4));      // a roof lies over the lamps
  else if (hour == 3 && material != 11u) l = min(l, 2.9);
  bool lamps = (mark.x & 1) != 0 && ((mark.x & 4) == 0 || m.y > 0. || w.z > 34.);
  if (dark() && lamps && ramp != ${R.pane} && part != 0u && (material != 4u || hour == 3) && w.x < evening) { // floodlit from below
    float up = clamp((part == 1u ? uv.y : w.z - 15.) / 34., 0., 1.), relief = l - light(w, m);
    if (relief > -2.) l = max(l, max(3.05, (hour == 2 ? 3.9 : 4.25) - 1.1 * up + clamp(relief, -1., 1.) + .6 * dot(m, normalize(vec3(-.8, -.6, 0)))));
  }
  put(ramp, l, look, (whose.x * 37u + part * 11u) & 255u);
}`;

/* Railings and balustrades: flat strips with holes. From further away than a baluster is wide, every second column of pixels is one. */
const SEE = `${SURFACE}
in vec3 w, n;
in vec4 uv;
in vec2 onFront;
flat in uvec4 what;
flat in uvec2 whose;
flat in ivec2 mark;
flat in vec2 grain;
void main() {
  begin(w);
  bool stone = what.x == 104u;
  float pm = length(w - eye) * px;
  bool rail = uv.y > uv.w - max(.2, pm > .4 ? pm * 1.6 : pm) || stone && uv.y < max(.15, pm * .8), post = fract(uv.x / (stone ? 2.4 : 1.5)) < (stone ? .2 : .08);
  bool bar = pm > .16 ? ((int(gl_FragCoord.x) / S) & 1) == 0 && (stone || pm < .5) : fract(uv.x * (stone ? 2. : 4.)) < (stone ? .55 : .2);
  if (!(rail || post && pm < .4 || bar)) discard;
  vec3 m = normalize(n);
  if (dot(m, w - eye) > 0.) m = -m;
  put(ramps[what.x], lamplit(light(w, m) + (rail ? !stone && pm > .4 ? -1.4 : .9 : -.4), w, false, vec2(1.6, 3.4)), ${LOOK.detail}, 1u);
}`;

const GROUND_VERTEX = `${HEAD}
layout(location = 0) in vec3 place;
layout(location = 1) in vec3 normal;
layout(location = 2) in uint kind;
uniform mat4 view;
out vec3 w, n;
flat out uint k;
void main() { w = place; n = normal; k = kind; gl_Position = view * vec4(place, 1); }`;

const GROUND = `${SURFACE}
in vec3 w, n;
flat in uint k;
uniform usampler2D cover0, cover1, cover2;
uniform vec3 at0, at1, at2;             // west edge, north edge and width of each
uniform sampler2D folds;                // the hills, on the same square as cover2: see worker.js
vec2 on(vec3 at) { return vec2(w.x - at.x, at.y - w.y) / at.z; }
bool holds(vec2 q) { return all(greaterThan(q, vec2(0))) && all(lessThan(q, vec2(1))); }
void main() {
  if (k == 14u) discard;                                        // the Alps are drawn by hand: see sky()
  begin(w);
  float dist = length(w - eye), pm = dist * px;
  vec2 a = on(at0), b = on(at1), c = on(at2);
  float run = dot(w.xy, vec2(.95, .31));                        // along the Jura
  if (dist > 2500.) c.y += (line(run / 110., 4.) - .5) * 180. / at2.z; // clearings in the hills have ragged upper and lower edges
  uint kind = k != 255u ? k : holds(a) ? texture(cover0, a).r : holds(b) ? texture(cover1, b).r : texture(cover2, c).r;
  vec3 m = normalize(n);
  int r = ramps[64u + kind];
  float l = light(w, m);
  bool green = kind == 9u || kind == 7u || kind == 5u || kind == 6u || kind == 8u;
  if (dist > 900.) {                                            // hills: broad folds in the light of a low western sun, as on a good map
    vec2 q = on(at2);
    vec4 hill = k == 255u && holds(q) ? texture(folds, q) : vec4(m.xy * .7 + .5, 1, 0);
    float fold = dot(hill.xy * 2. - 1., vec2(-.9, -.44)), below = hill.z * 255.;
    // cliffs: a level band under the crest and here and there another one deeper down, with steps and gullies like stone, and the shade of each
    float block = (floor(run / 62.) + .5) * 62., some = line(block / 330., 7.) - .4, other = line(block / 280., 11.) - .56;
    float high = pm * (1.7 + 5. * some + hash(vec2(block, 1.))), low = pm * (1.4 + 4. * other + .8 * hash(vec2(block, 2.)));
    float band = below - 24. - 26. * line(run / 420., 3.) - 9. * hash(vec2(block, 3.)), second = below - 125. - 40. * line(run / 390., 5.);
    bool stony = hill.w > .3 && dist > 2500., first_ = stony && some > 0., deeper = stony && other > 0.;
    bool rock = first_ && band > 0. && band < high || deeper && second > 0. && second < low, gully = hash(vec2(floor(run / 31.), 9.)) > .84;
    bool shade = !rock && (first_ && band >= high && band < high + pm * 1.4 || deeper && second >= low && second < low + pm * 1.4);
    if (kind == 11u || rock) kind = rock ? 11u : 9u;
    r = ramps[64u + kind];
    bool wooded = kind == 9u;
    if (hour < 2) l = rock ? 4.35 + fold * 1.6 : wooded ? 2.6 + fold * 3.2 : 3.3 + fold * 1.8;
    else if (hour == 2) l = 1.35 + fold * 2.2 + (rock ? .9 : wooded ? 0. : .3); // the sun stands behind them
    else l = clamp(.9 + fold * 2.2 + (rock ? 1. : wooded ? 0. : .4), 0., 2.6);
    if (shade || rock && gully) l -= 1.;
    l = clamp(l, .2, 5.4);
  } else if (green) l += (noise(w.xy * .12 / max(1., pm * .5)) - .5) * 1.7;
  else if (pm < .5) {
    bool near = pm < .13;                                       // rows of slabs; from nearby finer ones, and only here and there somebody has drawn them
    float row = near ? .42 : max(.8, pm * 2.), r = floor((w.x * .454 - w.y * .891) / row), some = near ? 2.6 * noise(w.xy * .16) - .7 : 1.;
    float slab = hash(vec2(floor((w.x * .891 + w.y * .454) / (row * (near ? 2.2 : 3.2)) + hash(vec2(r, 9.)) * 7.), r));
    if (slab > 1. - .05 * max(1., near ? 3. * some : 1.) * step(0., some)) l += l > 3. ? .8 : .5; else if (slab < .05 * (near ? 3. : 1.) * some && l > 4.) l -= .8;
  }
  if (!green && dist < 900.) l = street(w, l, pm, false);
  put(r, lamplit(l, w, false, vec2(1.8, 3.8)), ${LOOK.flat}, 200u + kind);
}`;

const WATER_VERTEX = `${HEAD}
layout(location = 0) in vec3 place;
layout(location = 1) in vec4 stream;    // flow x, flow y, metres downstream, side
layout(location = 2) in float wide;
uniform mat4 view;
out vec3 w;
out vec2 bank;
void main() { w = place; bank = vec2(stream.w, wide); gl_Position = view * vec4(place, 1); }`;

/* whose: how far from the bank, in eighths of a metre */
const WATER = `${SURFACE}
in vec3 w;
in vec2 bank;
void main() {
  begin(w + vec3(0, 0, 1));
  put(${R.aare}, light(vec3(w.xy, .1), vec3(0, 0, 1)), ${LOOK.water}, uint(clamp((1. - abs(bank.x)) * bank.y * .5 * 8., 0., 255.)));
}`;

/* Trees are balls, or cones, with a ragged edge. Those further away are discs that look at the eye and are shaded like balls. */
const TREE_VERTEX = `${HEAD}
layout(location = 0) in vec3 ball;
layout(location = 1) in vec4 place;     // foot, height
layout(location = 2) in vec4 kind;      // radius, kind, tint, chance
uniform mat4 view;
uniform vec3 right, up, toward;         // the picture's axes; for a shadow, the sun's
uniform bool disc;
out vec3 w, n;
flat out vec4 about;
void main() {
  bool fir = kind.y == 3.;
  float trunk = place.w * (fir ? .1 : .24);
  vec3 middle = vec3(place.xy, place.z + (place.w + trunk) * .5), size = vec3(kind.x, kind.x, (place.w - trunk) * .5);
  vec3 q = disc ? right * ball.x + up * ball.y : ball;
  if (fir && !disc) size.xy *= (1. - q.z) * .7;
  w = middle + q * size;
  n = ball;
  about = kind;
  gl_Position = view * vec4(w, 1);
}`;

const TREE_SHAPE = `
/* The way the crown looks at this point; false where there is no crown */
bool crown(bool fir, bool disc, vec3 right, vec3 up, vec3 toward, inout vec3 n) {
  if (!disc) return true;
  vec2 q = n.xy;
  if (fir) {
    float wide = (1. - q.y) * .42;
    if (abs(q.x) > wide) return false;
    float x = q.x / max(wide, .01);
    n = normalize(right * x + toward * sqrt(max(0., 1. - x * x)) + vec3(0, 0, .5));
    return true;
  }
  float d = dot(q, q);
  if (d > 1.) return false;
  n = right * q.x + up * q.y + toward * sqrt(1. - d);
  return true;
}`;

const TREE = `${SURFACE}${TREE_SHAPE}
in vec3 w, n;
flat in vec4 about;
uniform bool disc;
uniform vec3 right, up, toward;
void main() {
  begin(w);
  vec3 m = n;
  bool fir = about.y == 3.;
  if (!crown(fir, disc, right, up, toward, m)) discard;
  m = normalize(m);
  float pm = length(w - eye) * px, size = max(.9, pm * 2.4);
  // clumps of leaves: cells that hang on the tree, seen from here
  vec2 cell = vec2(dot(w, right), dot(w, up)) / size + about.w * 50.;
  float leaves = noise(cell) * .65 + noise(cell * 2.1 + 7.) * .35;
  if (dot(m, toward) < .1 + .5 * leaves && pm < 1.4) discard;
  float l = light(w, m);
  if (hour != 3) { float d = dot(m, sun); l = l > 2.5 ? 2.5 + 2.6 * max(d, 0.) : 1.1 + 1.1 * max(m.z, 0.) + .8 * d; }
  l += (leaves - .5) * 2.;
  if (hour == 3) l = min(l, 1.9);
  if (pm > 1.) l = (hour < 2 ? 2.4 : hour == 2 ? 1.4 : .5) + step(.5, noise(w.xy * .075)) + (pm < 1.8 && hour < 2 ? step(.35, dot(m, sun)) : 0.); // far away they are clumps in two or three tones
  int r = about.z == 1. || fir ? ${R.conifer} : about.z == 2. ? ${R.tileBrown} : about.y == 2. || about.z == 3. ? ${R.lime2} : ${R.leaf};
  put(r, lamplit(clamp(l, 0., 5.), w, false, vec2(1.2, 2.4)), ${LOOK.tree}, uint(about.w * 250.));
}`;

/* The lamps, on whole pixels: a head of one to three pixels, and in the second drawing the dark post it stands on. Each is a small sheet of its
   own and not a point: points may not be as large as a post right in front of the drone. */
const LAMP_VERTEX = `${HEAD}
layout(location = 0) in vec4 place;     // foot or bracket, kind
uniform mat4 view;
uniform vec2 size;                      // of the picture
uniform float evening, px;
uniform bool post;
flat out vec2 wide;                     // pixels across and up
flat out uint level;
out vec2 at;                            // pixels from the middle, and from the top
void main() {
  gl_Position = view * vec4(place.xyz, 1);
  float pm = gl_Position.w * px;                                // metres a pixel
  bool wall = place.w == 1., near = pm < .16;                   // near ones have a lantern, and the light burns in it
  gl_Position = view * vec4(place.xyz + vec3(0, 0, wall ? -.4 : post ? 2. : near ? 3.8 : 4.2), 1);
  float far = gl_Position.w, many = post ? ceil(4.2 / pm) : near ? max(3., floor(.45 / pm)) : clamp(floor(120. / far + .8), 1., 3.);
  gl_Position.z -= .0004 * far;
  wide = vec2(post ? 2. * floor(many * .055) + 5. : many, many);
  level = far > 450. ? 160u : 245u;                             // far away it is amber, like the windows
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1), even = mod(wide, 2.) * .5;
  vec2 middle = floor((gl_Position.xy / far * .5 + .5) * size - even + .5) + even;
  gl_Position.xy = ((middle + (corner - .5) * wide) / size * 2. - 1.) * far;
  at = vec2(corner.x - .5, 1. - corner.y) * wide;
  if (post ? wall || many < 3. || far > 170. : place.x > evening) gl_Position = vec4(2, 2, 2, 1);
}`;
const LAMP = `${HEAD}
layout(location = 0) out uvec4 sample_;
uniform bool post;
flat in vec2 wide;
flat in uint level;
in vec2 at;
void main() {
  float side = abs(at.x), down = at.y;
  if (post) {
    float half_ = floor(wide.y * .055) + .5, glass = wide.y * .14;
    bool lantern = wide.y > 25. && down < glass;
    if (side > (lantern ? down < 1. ? half_ - 1. : half_ : wide.y > 50. && down > wide.y * .94 ? 1.5 : .5)) discard;
    bool pane = lantern && side < half_ - 1. && down > 2. && down < glass - 1.;
    sample_ = uvec4(pane ? ${R.glass} : ${R.ink}, pane ? 190 : 60, ${LOOK.detail}, 8);
  } else sample_ = uvec4(${R.glow}, wide.x > 2. && side + abs(down - wide.y * .5) > wide.x * .47 ? 160u : level, ${LOOK.glow}, 9);
}`;

const SHADOW_VERTEX = `${HEAD}
layout(location = 0) in vec3 place;
uniform mat4 view;
void main() { gl_Position = view * vec4(place, 1); }`;
const SHADOW = `${HEAD}
void main() {}`;
const TREE_SHADOW = `${HEAD}${TREE_SHAPE}
in vec3 w, n;
flat in vec4 about;
uniform vec3 right, up, toward;
void main() { vec3 m = n * 1.08; if (!crown(about.y == 3., true, right, up, toward, m)) discard; }`;

// ---------------------------------------------------------------- the pixels

/* What the fronts of houses are made of */
const FRONTS = `
const int WALLS[10] = int[10](${["lime", "stone", "cream", "ochre", "rose", "sage", "terra", "grey", "timber", "rubble"].map((name) => R[name]).join()});`;

const FULL = `${HEAD}
const vec2 P[3] = vec2[3](vec2(-1, -1), vec2(3, -1), vec2(-1, 3));
void main() { gl_Position = vec4(P[gl_VertexID], 0, 1); }`;

/* Out: ramp, step, sheet of haze and 8 for a pixel that CLEAN must leave alone or 16 for one far away, hour */
const RESOLVE = `${HEAD}${FRONTS}
uniform usampler2D town, mirror;
uniform sampler2D townDepth, mirrorDepth;
uniform ivec2 hours, bob;               // bob: whole pixels the picture is moved by while the drone hovers
uniform float dissolve, t, px;
uniform int S, M;                       // samples along the side of a pixel, in the town and in the mirror
uniform vec2 size;
uniform mat4 back;                      // from the picture into the town
uniform vec3 eye, ahead, disc;           // ahead: the way the camera looks
uniform vec4 calm[4];
uniform vec3 discAt, moonAt;            // pixel and radius
uniform vec3 spire;                     // the church tower: column, metres in a pixel there, metres from here (0: not in sight)
uniform float still;                    // 1: no mirror was drawn
uniform float evening;                  // the lamps west of here are lit
uniform sampler2D lanes, lampLight;     // see worker.js
uniform ivec2 grain;                    // where the pattern in the sky begins: at the same place of the town in every window
layout(location = 0) out uvec4 o;
int hour;
bool dark() { return hour > 1; }

float seam(float x, float b, float w) { return floor(x) + step(.5 + (b - .5) * w, fract(x)); }
vec3 ray(vec2 q) { vec4 a = back * vec4(q / size * 2. - 1., 1, 1); return normalize(a.xyz / a.w - eye); }
vec3 at(ivec2 p, float d) { vec4 a = back * vec4((vec2(p) + .5) / vec2(textureSize(townDepth, 0)) * 2. - 1., d * 2. - 1., 1); return a.xyz / a.w; }
void put(int ramp, int step_, int sheet, int keep) { o = uvec4(ramp, clamp(step_, 0, 5), sheet + keep * 8, hour); }

/* Clouds, each set by hand: bearing and height of its flat foot, half its width, how high it rises, all in degrees. By day they keep clear of
   the towers and of the upper edge of the picture at every stop; in the evening they lie in long banks beside the sun. */
const vec4 FAIR[32] = vec4[32](
  vec4(345, 7.2, 7.5, 3.3), vec4(5, 8.4, 3, 1.3), vec4(12, 12, 3.4, 1.4), vec4(39, 7.8, 6.4, 2.9), vec4(53, 6.4, 2.6, 1.1), vec4(68, 5.8, 5.4, 2.5), vec4(85, 8.4, 3, 1.3), vec4(103, 5.6, 5.8, 2.4),
  vec4(118, 7.4, 3, 1.3), vec4(134, 6.4, 5.6, 2.7), vec4(149, 8.6, 2.8, 1.2), vec4(161, 6.6, 5, 2.4), vec4(175, 8.8, 3, 1.2), vec4(189, 6.6, 6, 2.9), vec4(205, 13, 6.6, 2.9), vec4(212, 6.4, 3, 1.3),
  vec4(226, 9.6, 3.2, 1.4), vec4(244, 6.2, 6.4, 3), vec4(236, 15.6, 4, 1.6), vec4(261, 8.6, 2.6, 1.1), vec4(275, 6, 5, 2.4), vec4(296, 7.4, 6.2, 3), vec4(313, 9.4, 3.2, 1.3), vec4(326, 12.8, 6, 2.7),
  vec4(356, 12.4, 2.6, 1.1), vec4(28, 19.5, 7, 3), vec4(60, 18.5, 5, 2), vec4(96, 19.5, 7, 3), vec4(150, 19, 6, 2.6), vec4(186, 20.5, 5, 2.2), vec4(262, 19, 6, 2.6), vec4(338, 20, 6, 2.6));
const vec4 EVENING[8] = vec4[8](
  vec4(318, 8.6, 13, 2.9), vec4(333, 6.9, 7, 1.2), vec4(287, 10.6, 4.6, 1.1), vec4(346, 10.4, 5, 1.7), vec4(303, 12.6, 6, 1), vec4(276, 7.6, 4, 1), vec4(8, 8, 9, 2.4), vec4(255, 9, 9, 2.2));

/* The Alps as one sees them from here on a clear day, from the Titlis to the Diablerets: bearing and height over the horizon, in degrees, half as
   high again as they are, because the eye makes them so. Snow in the light from the west, pale blue away from it; at night in the light of the moon. */
const vec2 ALPS[23] = vec2[23](vec2(119.5, 1.7), vec2(125.3, 2.3), vec2(129, 2.32), vec2(133, 2.42), vec2(134.7, 2.2), vec2(139.4, 2.05), vec2(142.2, 2.3), vec2(145.1, 3.05), vec2(147.2, 3.3), vec2(149, 3.2), vec2(151.3, 3.1), vec2(153.1, 3.3),
  vec2(154.5, 3.45), vec2(156.7, 3.4), vec2(159.6, 2.7), vec2(162.2, 2.8), vec2(164.2, 2.65), vec2(167.3, 2.85), vec2(169.6, 2.7), vec2(172.2, 2.6), vec2(180.4, 2.15), vec2(188, 1.95), vec2(194.8, 1.75));
float peak(float az) {
  float off = (az - 153.) / 14., high = 1.1 + 1.25 * exp(-off * off) + .35 * line(az * .8, 31.);
  for (int i = 0; i < 23; i++) { float d = az - ALPS[i].x; high = max(high, ALPS[i].y - abs(d) * (.45 + .45 * hash(vec2(i, d > 0. ? 1. : 2.)))); }
  return high + .3 * (line(az * 2.3, 32.) - .5);
}
bool alps(float az, float e) {
  if (az < 108. || az > 208. || e < .2 || e > 3.8) return false;
  float high = peak(az) - 2.4 * smoothstep(22., 50., abs(az - 158.));
  if (e > high) return false;
  float ridge = az + (high - e) * .45;                          // the edges between light and shade run down slantwise
  put(${R.cloud}, high - e > 1.5 + .8 * line(az * 1.3, 33.) ? 2 : peak(ridge) > peak(ridge + .35) ? (hour == 3 ? 4 : 5) : 3, 0, 1);
  return true;
}

/* Bumps side by side, the highest somewhere near the middle. at: degrees from the middle of its foot */
bool puff(vec2 at, vec4 c) {
  if (at.y < 0. || at.y > c.w * 1.3) return false;
  if (at.y < .3) return abs(at.x) < c.z * 1.08;
  for (int i = 0; i < 7; i++) {
    float u = (float(i) - 3.) / 3.5, v = u - .7 * (hash(vec2(c.x, 5.)) - .5), high = c.w * max(.2, 1. - .85 * v * v) * (.55 + .75 * hash(vec2(i, c.x)));
    vec2 q = vec2(at.x - u * c.z, at.y) / vec2(max(high * .95, c.z * .23), high);
    if (dot(q, q) < 1.) return true;
  }
  return false;
}

/* Three clean steps: light above, a flat shade below */
bool cloud(float az, float e, vec4 c) {
  vec2 at = vec2(mod(az - c.x + 180., 360.) - 180., e - c.y);
  if (abs(at.x) > c.z * 1.3 || !puff(at, c)) return false;
  put(${R.cloud}, at.y < .3 + c.w * .06 ? 2 : !puff(at + vec2(-.5, .55), c) ? 5 : at.y < c.w * .3 ? 3 : 4, 0, 1);
  return true;
}

void sky(vec2 q, float b) {
  vec3 r = ray(q);
  float e = degrees(asin(clamp(r.z, -1., 1.))), k = hour == 0 ? (e - 2.) / 7.5 : hour == 1 ? (e + .5) / 4.6 : hour == 2 ? (e + .5) / 6. : (e - 1.) / 9.;
  bool halo = false;
  if (hour == 2) {
    float d = degrees(acos(clamp(dot(r, disc), -1., 1.)));
    k += clamp((d - 26.) / 26., -.9, 2.2);
    vec2 v = q - discAt.xy;
    if (dot(v, v) < discAt.z * discAt.z) { put(${R.glow}, 5, 0, 1); return; }
    halo = dot(v, v) < discAt.z * discAt.z * 2.7;
  }
  float az = degrees(atan(r.x, r.y));
  if (alps(az, e)) return;
  if (hour == 3) {
    vec2 v = q - moonAt.xy, u = v - vec2(-2.4, 1.4);
    if (dot(v, v) < moonAt.z * moonAt.z && dot(u, u) > moonAt.z * moonAt.z * .86) { put(${R.glow}, 5, 0, 1); return; }
    // stars stand in cells of the sky, one in some of them, and turn with it
    vec2 dir = radians(vec2(az * cos(radians(e)), e)) / px, cell = floor(dir / 13.);
    float some = hash(cell + 3.);
    vec2 star = (cell + .15 + .7 * vec2(hash(cell + 11.), hash(cell + 23.))) * 13.;
    if (e > 8. && some > .46 && all(lessThan(abs(dir - star), vec2(.5)))) { put(some > .93 ? ${R.glow} : ${R.cloud}, some > .93 ? 5 : some > .7 ? 5 : 4, 0, 1); return; }
  } else {
    az -= floor(t * .5) * degrees(px);                          // one pixel every two seconds
    if (hour < 2) { for (int i = 0; i < 32; i++) if (cloud(az, e, FAIR[i])) return; }
    else for (int i = 0; i < 8; i++) if (cloud(az, e, EVENING[i])) return;
  }
  float x = 4.5 - clamp(k, .3, 4.7);
  put(${R.sky}, halo ? min(5, int(floor(x + .5)) + 1) : int(seam(x, b, .17)), 0, 1);
}

/* The river: the town upside down in the river's own colours, cut into level strips that lie one or two pixels high and drift with the
   current. Every edge in it follows the strips, there is no dither. */
void river(ivec2 p, vec3 w, float dist, float l, float shore, int sheet) {
  vec3 rd = ray(vec2(p) + .5);
  vec2 fw = normalize(ahead.xy), rt = vec2(fw.y, -fw.x), from = eye.xy - vec2(.906, .423) * t * 1.6;
  float down = max(-rd.z, .02), far = max(dot(w.xy - eye.xy, fw), .01);           // how steeply the eye looks into it, metres ahead
  float pm = max(far, dist * .7) * px;                                             // metres in a pixel; straight down nothing lies ahead
  float high = exp2(ceil(log2(pm / down * 1.25))), wide = exp2(ceil(log2(pm))) * 14.;
  float strip = floor((far + dot(from, fw)) / high), middle = (strip + .5) * high - dot(from, fw);
  float x = (dot(w.xy - eye.xy, rt) / far * middle + dot(from, rt)) / wide + hash(vec2(strip, 1.)) * 64.;
  float long_ = line(x * .5, strip), mid = line(x, strip + .3), quick = line(x * 2.6 + t * .15, strip + .6), sway = noise(vec2(strip * .3, t * .5)) + .35 * line(t * .9 + hash(vec2(strip, 5.)) * 64., strip) - .67;
  float s = hour < 2 ? 1.35 + 2.2 * exp(-down * 8.) : hour == 2 ? 1.3 + 2.3 * exp(-down * 5.) : 1.2 + .9 * exp(-down * 7.);
  if (hash(vec2(strip, 8.)) > .62) s += mid > .74 ? .8 : mid < .2 ? -.8 : 0.;
  int r = ${R.aare};
  float calmness = 0.;
  for (int i = 0; i < 4; i++) { vec2 u = max(calm[i].xy - vec2(p), vec2(p) - calm[i].zw) / vec2(90., 26.); calmness = max(calmness, 1.15 - max(u.x, u.y)); }
  bool quiet = calmness > .05 + .95 * smoothstep(.2, .8, long_);

  if (hour == 2) {                                     // the sun's path
    float d = degrees(acos(clamp(dot(normalize(rd.xy), normalize(disc.xy)), -1., 1.))), path = 1. - smoothstep(2., 24., d);
    if (mid + quick * .4 > 1.15 - path * (quiet ? .72 : .95)) s += 1. + 2.2 * path;
  }
  if (hour < 2 && l < 2.5) s -= .8;
  if (still < .5) {
    float reach = 1. + 5. * smoothstep(0., 22., shore);
    sway += (hash(vec2(strip, 12.)) - .5) * 1.6 * smoothstep(5., 18., shore); // further out no two strips end at the same place
    int dash = 1 + int(3. * smoothstep(1., 8., shore)), slip = int(hash(vec2(strip, 7.)) * 4.); // read in dashes of up to four pixels
    ivec2 q = clamp((ivec2((p.x + slip) / dash * dash + dash / 2 - slip, p.y) + ivec2(round(sway * reach * 2.), 0)) * M + M / 2, ivec2(0), textureSize(mirror, 0) - 1);
    uvec4 g = texelFetch(mirror, q, 0);
    float ml = float(g.y) / 42.;
    bool glow = int(g.x) == ${R.glow} && g.w == 9u, there = texelFetch(mirrorDepth, q, 0).r < 1.;
    if (hour > 1 && !glow && calmness < 1.15) for (int i = 1; i < min(12, int(1900. / dist)); i++) { // lamps are drawn out towards the eye, the nearer the longer
      ivec2 lamp = (p + ivec2(round(sway * reach * .8), i * 3)) * M + M / 2;
      for (int j = 0; j < 2; j++) {
        uvec4 up = texelFetch(mirror, clamp(lamp - ivec2(j * M, 0), ivec2(0), textureSize(mirror, 0) - 1), 0);
        if (int(up.x) == ${R.glow} && up.w == 9u && quick > .1 + float(i) * .05) { glow = true; ml = 4.6 - float(i) * .2; }
      }
      if (glow) break;
    }
    if (glow && (!quiet || calmness < 1.15)) { r = ${R.glow}; s = ml - .3; }
    else if (there && !glow && !quiet && mid < (hour == 3 ? .84 : 1.12) - down * .5 - (hour == 3 ? .55 : .4) * smoothstep(3., 34., shore) + .25 * hash(vec2(strip, 2.))) {
      int mr = int(g.x);
      bool pale = mr == ${R.lime} || mr == ${R.stone} || mr == ${R.cream} || mr == ${R.ochre} || mr == ${R.rose} || mr == ${R.grey} || mr == ${R.pave} || mr == ${R.rubble} || mr == ${R.sage};
      bool red = mr == ${R.tile} || mr == ${R.tileBrown} || mr == ${R.tileDark} || mr == ${R.terra} || mr == ${R.shutRed};
      r = red ? ${R.wetTile} : pale ? ${R.wetStone} : ${R.wetLeaf};
      s = ml * .8 + .1;
      if (mr == ${R.ink} || mr == ${R.slate} || mr == ${R.roofSlate} || mr == ${R.timber} || mr == ${R.glow}) { r = ${R.aare}; s = .5; }
      if (mr == ${R.pane}) { r = ${R.wetStone}; s = 1.5; }
      else if (pale && hour < 3) s = s < 2.4 ? 1.6 : 2.6 + .7 * step(.72, mid);
      if (hour == 3 && ml > 2.8 && !red) { r = ${R.wetGlow}; s = ml * .7 - 1.8 + (hash(vec2(strip, 6.)) > .86 && mid > .35 ? 2.2 : 0.); } // a lit wall: deep amber, with a bright strip here and there
    }
    if (spire.z > 0. && calmness < .75 && r != ${R.glow}) {              // the church tower stands in the water as a few long strips, however far the waves draw it
      float up = spire.z * -rd.z / length(rd.xy) - eye.z, half_ = (up < 48. ? 7.5 : 4.5) / spire.y;
      if (up > 40. && up < 230. && abs(float(p.x) - spire.x + sway * 5. + (long_ - .5) * half_) < half_ * (.6 + mid) && hash(vec2(strip, 4.)) > .1 + up * .0026) { r = hour == 3 ? ${R.wetGlow} : ${R.wetStone}; s = hour < 2 ? 4.4 : 2.4; }
    }
    if (shore < 5. && r == ${R.aare}) s += .6;                  // lighter along the bank, with a broken line of foam at the wall
    if (shore < 1. && quick > .5 && hour < 3 && !quiet) { r = ${R.aare}; s = 4.4; }
    if (!quiet && r != ${R.glow} && quick > .9 && mid > .55 && hash(vec2(strip, 8.)) > .5) { r = ${R.aare}; s = hour < 2 ? 4.4 : s + 1.3; }   // glints
    if (hour == 3 && moonAt.z > 0. && abs(float(p.x) - moonAt.x + sway * 9.) < 2.5 + 3. * mid && quick > .42) { r = ${R.aare}; s = 4.5; }
  }
  if (quiet && r == ${R.aare}) s = clamp(s, .5, 2.4);
  put(r, int(floor(s)), sheet, 1);
}

/* The main lanes stay open from far away, as somebody would draw a plan of the town: where the look comes down on one, no gable that is lower than
   the church stands before it, and none is thinner than two pixels. The answer is its light, or 0 where there is none. */
float lane(ivec2 p, vec3 w, float dist, bool wall) {
  vec3 rd = ray(vec2(p) + .5);
  if (dist < 230. || dist > 1300. || rd.z > -.03) return 0.;
  float z = 8.;
  vec2 a, b;
  vec3 g;
  for (int i = 0; i < 3; i++) {
    g = eye + rd * (z + 2.5 - eye.z) / rd.z;
    a = (g.xy - vec2(-660., 512.)) / vec2(1024., -1024.);
    if (any(lessThan(a, vec2(0))) || any(greaterThan(a, vec2(1)))) return 0.;
    b = texture(lanes, a).rg;
    z = b.g * 60. - 2.5;
  }
  float behind = length(g - eye) - dist;
  if (b.r < .75 - clamp(dist * px * 1.5 - 1.2, .05, 3.) / 16. || w.z > z + (wall ? 7. : 15.) || behind > (dist < 400. ? 14. : 30.)) return 0.;
  return !dark() ? 4.4 : g.x < evening ? 3.1 + 1.8 * texture(lampLight, a).r : 1.2;
}

void main() {
  ivec2 p = clamp(ivec2(gl_FragCoord.xy) + bob, ivec2(0), ivec2(size) - 1);
  float b = bayer(p);
  hour = b < dissolve ? hours.y : hours.x;
  int n = S * S, best = 0, most = 0;
  uvec4 a[9];
  float d[9];
  for (int i = 0; i < n; i++) { ivec2 q = p * S + ivec2(i % S, i / S); a[i] = texelFetch(town, q, 0); d[i] = texelFetch(townDepth, q, 0).r; }
  for (int i = 0; i < n; i++) {
    int c = 0, one = a[i].x == uint(${R.gold}) || a[i].x == uint(${R.glow}) ? 2 : 1;
    for (int j = 0; j < n; j++) if (a[j].x == a[i].x) c += one;
    if (c > most) { most = c; best = i; }
  }
  if (a[best].x == 255u) { sky(vec2(p) + .5, bayer(p - grain)); return; }
  // Far away a house is smaller than a pixel, and a suburb would be confetti: there the pixels around vote as well, so that woods and roofs
  // draw together to patches. Only a lit window stays what it is: they are what one sees of a town at night
  if (int(a[best].z) != ${LOOK.water} && int(a[best].x) != ${R.glow} && length(at(p * S + S / 2, d[best]) - eye) > 450.) {
    uint own = a[best].x;
    int step_ = length(at(p * S + S / 2, d[best]) - eye) > 850. ? 2 : 1;
    for (int i = 0; i < 9; i++) { ivec2 q = clamp((p + step_ * ivec2(i % 3 - 1, i / 3 - 1)) * S + S / 2, ivec2(0), textureSize(townDepth, 0) - 1); a[i] = texelFetch(town, q, 0); d[i] = texelFetch(townDepth, q, 0).r; }
    n = 9; best = 4; most = 0;
    for (int i = 0; i < 9; i++) {
      if (a[i].x == 255u || int(a[i].z) == ${LOOK.water} || length(at(p * S + S / 2, d[i]) - eye) < 420.) continue;
      int c = 0;
      for (int j = 0; j < 9; j++) if (a[j].x == a[i].x) c += 2;
      if (step_ == 2 && (int(a[i].x) == ${R.leaf} || int(a[i].x) == ${R.wood} || int(a[i].x) == ${R.grass})) c += 3; // a suburb lies in its trees
      if (c > most || c == most && a[i].x == own) { most = c; best = i; }
    }
    if (a[4].x == a[best].x) best = 4;
  }
  float l = 0., k = 0.;
  for (int j = 0; j < n; j++) if (a[j].x == a[best].x) { l += float(a[j].y) / 42.; k++; }
  l /= k;
  int r = int(a[best].x), look = int(a[best].z);
  vec3 w = at(p * S + S / 2, d[best]);
  float dist = length(w - eye), h = hour < 2 ? 1. - exp(-max(dist - 420., 0.) * .0004) : 1. - exp(-max(dist - 500., 0.) * .00025);
  int sheet = clamp(int(floor(h * 4.4 + .5)), 0, 4);
  if (look == ${LOOK.water}) { river(p, w, dist, l, float(a[best].w) / 8., sheet); return; }
  bool wall = false;
  for (int i = 0; i < 10; i++) if (r == WALLS[i]) wall = true;
  float open = lane(p, w, dist, wall);
  if (open > 0.) { put(${R.pave}, int(open), sheet, 1); return; }

  // where the neighbours are much further away or much nearer there is an edge: the near thing's rim takes light, the far one a step of shade
  float e = 0., gap = max(2.2, dist * .02);
  for (int i = 0; i < 4; i++) {
    ivec2 to = i == 0 ? ivec2(0, 1) : i == 1 ? ivec2(1, 0) : i == 2 ? ivec2(-1, 0) : ivec2(0, -1), q = clamp((p + to) * S + S / 2, ivec2(0), textureSize(townDepth, 0) - 1);
    float dq = texelFetch(townDepth, q, 0).r, dn = dq >= 1. ? 1e5 : length(at(q, dq) - eye);
    uvec4 g = texelFetch(town, q, 0);
    if (i < 3 && dn - dist > gap && look != ${LOOK.tree}) e = max(e, i == 0 ? .95 : .35);
    if (i > 0 && dist - dn > gap) e = min(e, -.85);
    else if (i == 1 && abs(dn - dist) < gap && g.w != a[best].w && look == ${LOOK.flat} && g.x == a[best].x && dist < 900.) e = min(e, -.9);
  }
  if (dark() && r != ${R.glow}) for (int i = 0; i < 4; i++) {      // a lamp's halo
    ivec2 q = clamp((p + ivec2(i < 2 ? i * 4 - 2 : 0, i > 1 ? i * 4 - 10 : 0)) * S + S / 2, ivec2(0), textureSize(townDepth, 0) - 1);
    if (texelFetch(town, q, 0).xw == uvec2(${R.glow}, 9)) { l = max(l + 1., 3.2); break; }
  }
  if (hour == 3 && l > 2.65 && (r == ${R.pave} || r == ${R.road} || r == ${R.grass})) e = max(e, 0.); // no shade in the light of a lamp: it would fray along every wall
  if (r != ${R.pane} && r != ${R.glow} && dist < 2500.) {
    l += e * (hour == 3 && l < 2.6 ? .5 : 1.);
    if (hour == 2 && e > .9 && dist < 900.) l = max(l, 3.2);   // the last sun on the ridges
  }
  int s = int(floor(l));
  bool soft = dark() && l > 2.65 && l < 3.35 && (r == ${R.pave} || r == ${R.road} || r == ${R.grass}) && dist * px < .85;
  if (soft) s = (l - 2.65) / .7 > b ? 3 : 2;                   // the light of a lamp ends in a short seam
  else if (dark() && l < 2.99) s = min(s, 2);
  put(r, s, sheet, soft || r == ${R.glow} || look != ${LOOK.flat} && look != ${LOOK.tree} && dist * px < .85 ? 1 : dist * px < .85 || dist > 2500. ? 0 : 2);
}`;

/* A pixel that none of its four neighbours resembles is noise, unless it was meant: it takes the colour most of them wear. Far away more is
   asked of a colour: a front less than three pixels high becomes roof, and what is not at least four pixels in nine gives way. */
const CLEAN = `${HEAD}${FRONTS}
uniform usampler2D made;
uniform int dim;                        // steps the town is darker while something else is on
uniform sampler2D colours;
out vec4 o;
bool wall(uvec4 a) { for (int i = 0; i < 10; i++) if (int(a.x) == WALLS[i]) return true; return false; }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), edge = textureSize(made, 0) - 1;
  uvec4 a = texelFetch(made, p, 0);
  if (a.z >= 16u) {
    if (wall(a)) {
      uvec4 up = a, down = a;
      int high = 1, i = 1, j = 1;
      for (; i < 3; i++) { up = texelFetch(made, min(p + ivec2(0, i), edge), 0); if (!wall(up)) break; high++; }
      for (; j < 3; j++) { down = texelFetch(made, max(p - ivec2(0, j), ivec2(0)), 0); if (!wall(down)) break; high++; }
      if (high < 3) a = up.z >= 16u ? up : down.z >= 16u ? down : a;
    }
    uvec4 n[9], best = a;
    int own = 0, most = 0;
    for (int i = 0; i < 9; i++) { n[i] = texelFetch(made, clamp(p + ivec2(i % 3 - 1, i / 3 - 1), ivec2(0), edge), 0); if (n[i].x == a.x) own++; }
    for (int i = 0; i < 9; i++) {
      if (n[i].z < 16u) continue;
      int c = 0;
      for (int j = 0; j < 9; j++) if (n[j].xy == n[i].xy) c++;
      if (c > most || c == most && n[i].xy == a.xy) { most = c; best = n[i]; }
    }
    if (own < 4 || best.x == a.x) a = best;
  } else if (a.z < 8u) {
    uvec4 n[4];
    n[0] = texelFetch(made, min(p + ivec2(1, 0), edge), 0); n[1] = texelFetch(made, max(p - ivec2(1, 0), ivec2(0)), 0);
    n[2] = texelFetch(made, min(p + ivec2(0, 1), edge), 0); n[3] = texelFetch(made, max(p - ivec2(0, 1), ivec2(0)), 0);
    int like = 0, best = 0, most = 0;
    for (int i = 0; i < 4; i++) {
      if (n[i].xy == a.xy) like++;
      int c = 0;
      for (int j = 0; j < 4; j++) if (n[j].xy == n[i].xy) c++;
      if (n[i].z < 8u && c > most) { most = c; best = i; }
    }
    if (like == 0 && most > 1) a = n[best];
  }
  if (int(a.x) != ${R.sky} && int(a.x) != ${R.cloud}) a.y = uint(max(0, int(a.y) - dim));
  o = texelFetch(colours, ivec2(a.y + (a.z & 7u) * 6u, a.x + a.w * 48u), 0);
}`;

// ---------------------------------------------------------------- what lies on top

const SPRITE_VERTEX = `${HEAD}
const vec2 P[4] = vec2[4](vec2(0, 0), vec2(1, 0), vec2(0, 1), vec2(1, 1));
layout(location = 0) in vec4 box;       // left, bottom, width, height in pixels
layout(location = 1) in vec4 cut;       // where in the sheet: x, y, 1 if turned left to right and 2 more if it is lit by night, rows of a mirror image (0: none)
layout(location = 2) in vec2 more;      // depth, sheet of haze
uniform vec2 size;
out vec2 q;
flat out vec4 from;
flat out vec2 about;
flat out vec2 many;
void main() { vec2 c = P[gl_VertexID]; q = c * box.zw; from = cut; about = more; many = box.zw; gl_Position = vec4((box.xy + c * box.zw) / size * 2. - 1., 0, 1); }`;
const SPRITE = `${HEAD}
in vec2 q;
flat in vec4 from;
flat in vec2 about;
flat in vec2 many;
uniform usampler2D sprites;
uniform sampler2D colours, townDepth;
uniform ivec2 hours, bob;
uniform float dissolve;
uniform int S;
uniform int wet[48];
out vec4 o;
void main() {
  ivec2 c = ivec2(q), p = ivec2(gl_FragCoord.xy) + bob;
  if (texelFetch(townDepth, clamp(p * S + S / 2, ivec2(0), textureSize(townDepth, 0) - 1), 0).r < about.x) discard;
  if (int(from.z) % 2 == 1) c.x = int(many.x) - 1 - c.x;
  if (from.w > .5) c.y = int(from.w) - 1 - c.y;
  uvec4 a = texelFetch(sprites, ivec2(from.xy) + c, 0);
  if (a.r == 0u) discard;
  int hour = bayer(p) < dissolve ? hours.y : hours.x, r = int(a.r) - 1, s = int(a.g);
  if (from.w > .5) { r = wet[r]; s = max(0, s - 2); }
  else if (hour > 1 && from.z < 1.5 && r != ${R.glow} && r != ${R.gold}) s = min(s, 2);
  o = texelFetch(colours, ivec2(s + int(about.y) * 6, r + hour * 48), 0);
}`;

/* On the screen. turned: how many pixels show this picture; the others show the last one, or nothing, so the page behind comes through. */
const UP = `${HEAD}
uniform sampler2D picture, last;
uniform int k;
uniform float turned;
uniform bool from;
out vec4 o;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy) / k;
  if (bayer(p) < turned) o = texelFetch(picture, p, 0);
  else o = from ? texelFetch(last, p, 0) : vec4(0);
}`;

export const SOURCES = {
  solid: [SOLID_VERTEX, SOLID], see: [SOLID_VERTEX, SEE], ground: [GROUND_VERTEX, GROUND], water: [WATER_VERTEX, WATER], tree: [TREE_VERTEX, TREE],
  lamp: [LAMP_VERTEX, LAMP], shadow: [SHADOW_VERTEX, SHADOW], treeShadow: [TREE_VERTEX, TREE_SHADOW],
  resolve: [FULL, RESOLVE], clean: [FULL, CLEAN], sprite: [SPRITE_VERTEX, SPRITE], up: [FULL, UP],
};
