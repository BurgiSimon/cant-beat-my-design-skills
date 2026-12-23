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
uniform sampler2D lampLight;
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
  return clamp(1.05 + .85 * n.z + .35 * dot(n.xy, normalize(vec2(-sun.y, sun.x))), 0., 2.2);
}

float lampAt(vec3 w) {
  vec2 a = (w.xy - vec2(-660., 512.)) / vec2(1024., -1024.);
  if (any(lessThan(a, vec2(0))) || any(greaterThan(a, vec2(1))) || w.x > evening) return 0.;
  vec2 t = texture(lampLight, a).rg;
  return t.r * (1. - smoothstep(1., 7.5, abs(w.z + 2.5 - t.g * 60.)));
}
/* by: how much this kind of surface takes at dusk and at night */
float lamplit(float l, vec3 w, vec2 by) { return dark() ? max(l, min(l + lampAt(w) * (hour == 2 ? by.x : by.y), 4.6)) : l; }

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
  uv = vec4(wall) / 20.;
  vec3 to = eye - place;
  // walls of two houses often lie in one plane: a few centimetres decide which of them is seen
  gl_Position = view * vec4(place + normalize(to) * fract(float(house.x) * .618) * .05, 1);
  float far = length(to) * px;
  grain = vec2(far / max(.22, abs(dot(normalize(normal.xy + 1e-6), normalize(to.xy)))), far);
  mark = ivec2(0, -1);
  onFront = vec2(0);
  if (house.x == 65535u) return;
  uvec4 h = texelFetch(houses, ivec2(house.x & 255u, house.x >> 8), 0);
  mark.x = int(h.r | h.a << 8);
  if (kind.y == 0u || kind.y == 1u || kind.y == 4u) for (uint i = 0u; i < h.b; i++) { // roofs, walls, towers
    int f = int(h.g + i);
    vec4 a = texelFetch(fronts, ivec2(0, f), 0), b = texelFetch(fronts, ivec2(1, f), 0);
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
  if (dark() && (mark.x & 1) == 0 && fract(chance * 57.3) < awake && chance < (hour == 2 ? .1 : .18) + .55 * pow(hash(vec2(float(whose.x), 21.)), 2.)) { ramp = ${R.glow}; look = ${LOOK.glow}; l = 2.6 + chance * 9.; }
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
  if (set(q, size, du, dv, at, count)) {
    glass(id, at.y, count.y);
    if (shop && !dark()) { ramp = ${R.ink}; l = lit ? 1.6 : .6; }
    // from close by: a frame, a cross of bars
    ivec2 k = ivec2(at * vec2(count));
    if (ramp == ${R.pane} && count.x > 4) {
      if (k.x == 0 || k.x == count.x - 1 || k.y == count.y - 1 || k.x == count.x / 2 && count.x > 6 || k.y == count.y * 2 / 3 && count.y > 7) { ramp = ${R.lime}; l = lit ? 3.6 : 1.4; }
    }
    return;
  }
  bool shutters = !shop && grain.x < .72 && cell.x > size.x + max(1.1, 2. * abs(du.x)) + 1.5 * abs(du.x) && what.x != 36u && hash(vec2(float(whose.x), 4.)) < .8;
  if (shutters && set(q, size + vec2(max(1.1, 2. * abs(du.x)), 0), du, dv, at, count)) {
    look = ${LOOK.detail};
    if (lit) l = 3.5;
    ramp = (mark.x & 2) != 0 ? ${R.shutRed} : style < .42 ? ${R.shutGreen} : style < .7 ? ${R.shutRed} : ${R.shutGrey};
    if ((mark.x & 2) != 0 && (int(at.y * float(count.y)) & 1) == 0) ramp = ${R.lime};
  } else if (set(q - vec2(0, size.y * .5 + abs(dv.y) * .5), vec2(size.x, abs(dv.y)), du, dv, at, count) && grain.x < .3) l += .9; // the sill
}

/* A wall somebody has drawn. A window, a door or an arch of the drawing is a box: it is set on whole pixels, and the drawing is read
   through it. What spans the front (cornices, pillars) lies on the wall as it is. */
void front(vec2 at, vec2 du, vec2 dv) {
  vec4 a = texelFetch(fronts, ivec2(1, mark.y), 0), rect = texelFetch(fronts, ivec2(2, mark.y), 0);
  vec2 t = at * a.w;
  ivec2 c = ivec2(floor(t)), size = ivec2(rect.zw), from = ivec2(rect.xy);
  if (any(lessThan(c, ivec2(0))) || any(greaterThanEqual(c, size))) return;
  uvec4 d = texelFetch(atlas, from + c, 0);
  uint id = d.b | (d.a & 127u) << 8;
  if (id > 0u) {
    vec4 box = texelFetch(boxes, ivec2(id & 255u, id >> 8), 0);
    vec2 inside;
    ivec2 count;
    if (set(box.xy + box.zw * .5 - t, box.zw, du * a.w, dv * a.w, inside, count)) {
      d = texelFetch(atlas, from + ivec2(box.xy + floor(inside * box.zw)), 0);
      if (d.r == uint(${R.pane + 1})) { glass(vec2(float(id), 1.), inside.y, count.y); l += (float(d.g) - 128.) / 20.; return; }
    } else if (d.a < 128u) return;
  }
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

  bool hewn = kind == 2u && (material == 36u || material == 45u); // gates and towers

  if (part == 0u) {                                             // roofs; they keep their deep colour even in full light
    if (lit) l = max(3., l - .5);
    float slope = max(.25, length(m.xy)), row = max(.36, pm * 2.), rise = w.z / slope, r = floor(rise / row);
    if (material < 4u && m.z < .97) {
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
    if (material == 4u) { if (pm < .5 && fract(atan(m.y, m.x) * 5.) < .14) l -= .9; }
  } else if (part == 1u) {                                      // walls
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
    }
  } else if (part == 2u) {                                      // dormers: a face with one window
    look = ${LOOK.detail};
    vec2 at; ivec2 count;
    if (m.z < .3 && uv.z > 1. && pm < 1. && set(vec2(uv.z * .5 - uv.x, uv.w * .42 - uv.y), vec2(uv.z * .5, .9), du, dv, at, count)) glass(vec2(floor(w.x), floor(w.y)), at.y, count.y);
  } else if (part == 3u) look = ${LOOK.detail};                 // chimneys
  else if (part == 4u || part == 6u) { look = ${LOOK.detail}; if (hewn) courses(m, pm); if (mark.y >= 0) front(af, fu, fv); }
  else if (part == 9u) quay(m, pm);
  else if (part == 7u) {                                        // dials: a gold rim, marks, two hands at eleven
    float q = length(uv.xy), a = atan(uv.x, uv.y);
    if (q > 1. || material == 97u) discard;                     // the great dial of the Zeitglockenturm is drawn in fronts.js
    look = ${LOOK.detail};
    float hand = min(q < .62 ? abs(sin(a + .5236)) * q + step(0., -cos(a + .5236)) : 9., q < .84 ? abs(sin(a)) * q + step(0., -cos(a)) : 9.);
    if (q > .82 || hand < .1 || q > .64 && abs(fract(a / 6.2832 * 12. + .5) - .5) < .17) { ramp = ${R.gold}; l = max(l, 3.6); }
  }

  l = lamplit(l, w, vec2(1.6, 3.4));
  bool lamps = (mark.x & 1) != 0 && ((mark.x & 4) == 0 || m.y > 0. || w.z > 34.);
  if (dark() && lamps && ramp != ${R.pane} && part != 0u && (material != 4u || hour == 3) && w.x < evening) { // floodlit from below
    float up = clamp((part == 1u ? uv.y : w.z - 15.) / 34., 0., 1.), relief = l - light(w, m);
    if (relief > -1.1) l = max(l, max(3.05, (hour == 2 ? 3.9 : 4.25) - 1.1 * up + clamp(relief, -1., 1.) + .6 * dot(m, normalize(vec3(-.8, -.6, 0)))));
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
  bool rail = uv.y > uv.w - max(.2, pm) || stone && uv.y < max(.15, pm * .8), post = fract(uv.x / (stone ? 2.4 : 1.5)) < (stone ? .2 : .08);
  bool bar = pm > .16 ? ((int(gl_FragCoord.x) / S) & 1) == 0 && (stone || pm < .5) : fract(uv.x * (stone ? 2. : 4.)) < (stone ? .55 : .2);
  if (!(rail || post && pm < .4 || bar)) discard;
  vec3 m = normalize(n);
  if (dot(m, w - eye) > 0.) m = -m;
  put(ramps[what.x], lamplit(light(w, m) + (rail ? .9 : -.4), w, vec2(1.6, 3.4)), ${LOOK.detail}, 1u);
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
uniform sampler2D folds;                // the slopes of the hills, smoothed, on the same square as cover2
vec2 on(vec3 at) { return vec2(w.x - at.x, at.y - w.y) / at.z; }
bool holds(vec2 q) { return all(greaterThan(q, vec2(0))) && all(lessThan(q, vec2(1))); }
void main() {
  begin(w);
  float dist = length(w - eye), pm = dist * px;
  vec2 a = on(at0), b = on(at1), c = on(at2);
  // cliffs and clearings in the hills have ragged upper and lower edges: what is looked up lies a little higher or lower
  vec2 away = normalize(w.xy - eye.xy);
  float across = dot(w.xy, vec2(away.y, -away.x));
  if (dist > 2500.) c += away * vec2(1, -1) / at2.z * ((hash(vec2(floor(across / 24.), 3.)) - .5) * 120. + (line(across / 90., 4.) - .5) * 160.);
  uint kind = k != 255u ? k : holds(a) ? texture(cover0, a).r : holds(b) ? texture(cover1, b).r : texture(cover2, c).r;
  vec3 m = normalize(n);
  int r = ramps[64u + kind];
  float l = light(w, m);
  bool green = kind == 9u || kind == 7u || kind == 5u || kind == 6u || kind == 8u;
  if (dist > 900.) {                                            // hills: broad folds in the light of a low western sun, as on a good map
    vec2 slope = k == 255u && holds(c) ? texture(folds, c).rg * 2. - 1. : m.xy * 1.4;
    float fold = dot(slope, vec2(-.9, -.44));
    bool rock = kind == 11u, wooded = kind == 9u, cleft = rock && line(across / 46., 7.) > .56;
    if (hour < 2) l = rock ? 4.35 + fold * 1.6 - (cleft ? 1.1 : 0.) : wooded ? 2.6 + fold * 3.2 : 3.3 + fold * 1.8;
    else if (hour == 2) l = 1.35 + fold * 2.2 + (rock && !cleft ? .9 : wooded ? 0. : .3); // the sun stands behind them
    else l = clamp(.9 + fold * 2.2 + (rock && !cleft ? 1. : wooded ? 0. : .4), 0., 2.6);
    l = clamp(l, .2, 5.4);
  } else if (green) l += (noise(w.xy * .12 / max(1., pm * .5)) - .5) * 1.7;
  else if (pm < .5) {
    float row = max(.8, pm * 2.), r = floor((w.x * .454 - w.y * .891) / row), slab = hash(vec2(floor((w.x * .891 + w.y * .454) / (row * 3.2) + hash(vec2(r, 9.)) * 7.), r));
    if (slab > .95) l += l > 3. ? .8 : .5; else if (slab < .05 && l > 4.) l -= .8;
  }
  put(r, lamplit(l, w, vec2(1.8, 3.8)), ${LOOK.flat}, 200u + kind);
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
  int r = about.z == 1. || fir ? ${R.conifer} : about.z == 2. ? ${R.tileBrown} : about.y == 2. || about.z == 3. ? ${R.lime2} : ${R.leaf};
  put(r, lamplit(clamp(l, 0., 5.), w, vec2(1.2, 2.4)), ${LOOK.tree}, uint(about.w * 250.));
}`;

/* The lamps themselves: at least a pixel each */
const LAMP_VERTEX = `${HEAD}
layout(location = 0) in vec4 place;     // foot or bracket, kind
uniform mat4 view;
uniform float size, evening;
void main() {
  gl_Position = view * vec4(place.xyz + vec3(0, 0, place.w == 1. ? -.4 : 4.2), 1);
  gl_Position.z -= .0004 * gl_Position.w;
  gl_PointSize = clamp(size * 170. / gl_Position.w, size * .8, size * 1.8);
  if (place.x > evening) gl_Position = vec4(2, 2, 2, 1);
}`;
const LAMP = `${HEAD}
layout(location = 0) out uvec4 sample_;
void main() { vec2 q = gl_PointCoord * 2. - 1.; if (dot(q, q) > 1.1) discard; sample_ = uvec4(${R.glow}, 245, ${LOOK.glow}, 9); }`;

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

const FULL = `${HEAD}
const vec2 P[3] = vec2[3](vec2(-1, -1), vec2(3, -1), vec2(-1, 3));
void main() { gl_Position = vec4(P[gl_VertexID], 0, 1); }`;

/* Out: ramp, step, sheet of haze and 8 for a pixel that CLEAN must leave alone, hour */
const RESOLVE = `${HEAD}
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
uniform float still;                    // 1: no mirror was drawn
uniform ivec2 grain;                    // where the pattern in the sky begins: at the same place of the town in every window
layout(location = 0) out uvec4 o;
int hour;
bool dark() { return hour > 1; }

float seam(float x, float b, float w) { return floor(x) + step(.5 + (b - .5) * w, fract(x)); }
vec3 ray(vec2 q) { vec4 a = back * vec4(q / size * 2. - 1., 1, 1); return normalize(a.xyz / a.w - eye); }
vec3 at(ivec2 p, float d) { vec4 a = back * vec4((vec2(p) + .5) / vec2(textureSize(townDepth, 0)) * 2. - 1., d * 2. - 1., 1); return a.xyz / a.w; }
void put(int ramp, int step_, int sheet, int keep) { o = uvec4(ramp, clamp(step_, 0, 5), sheet + keep * 8, hour); }

/* The same as line(), closed to a ring: u from 0 to 1, once round the horizon in n parts */
float ring(float u, float n, float of) { float x = fract(u) * n, i = floor(x), f = x - i; return mix(hash(vec2(i, of)), hash(vec2(mod(i + 1., n), of)), f * f * (3. - 2. * f)); }

void sky(vec2 q, float b) {
  vec3 r = ray(q);
  float e = degrees(asin(clamp(r.z, -1., 1.))), k = hour == 0 ? (e + 1.) / 7.5 : hour == 1 ? (e + .5) / 4.6 : hour == 2 ? (e + .5) / 6. : (e + 2.) / 9.;
  ivec2 p = ivec2(q);
  if (hour == 2) {
    float d = degrees(acos(clamp(dot(r, disc), -1., 1.)));
    k += clamp((d - 26.) / 26., -.9, 2.2);
    vec2 v = q - discAt.xy;
    if (dot(v, v) < discAt.z * discAt.z) { put(${R.glow}, 5, 0, 1); return; }
    if (d < 4.2) k -= 1.;
  }
  if (hour == 3) {
    vec2 v = q - moonAt.xy, u = v - vec2(-2.4, 1.4);
    if (dot(v, v) < moonAt.z * moonAt.z && dot(u, u) > moonAt.z * moonAt.z * .86) { put(${R.glow}, 5, 0, 1); return; }
    // stars stand in cells of the sky, one in some of them, and turn with it
    vec2 dir = vec2(atan(r.x, r.y) * cos(radians(e)), radians(e)) / px, cell = floor(dir / 13.);
    float some = hash(cell + 3.);
    vec2 star = (cell + .15 + .7 * vec2(hash(cell + 11.), hash(cell + 23.))) * 13.;
    if (e > 8. && some > .46 && all(lessThan(abs(dir - star), vec2(.5)))) { put(some > .93 ? ${R.glow} : ${R.cloud}, some > .93 ? 5 : some > .7 ? 5 : 4, 0, 1); return; }
  }
  if (hour < 3 && e > 6.) {                                     // clouds: flat below, round above, three clean steps
    float az = atan(r.x, r.y) - floor(t * .5) * px - (hour < 2 ? 3.914 : .745); // one pixel every two seconds; they start where the towers have clear sky
    float level = floor(e / 6.5), up = fract(e / 6.5);
    float body = ring(az / 6.2832, 35., level) * .7 + ring(az / 6.2832, 101., level + .5) * .3;
    float high = min(.72, (body - .52) * 3.);
    float edge = up - .12 + (noise(vec2(az * 60., e * 1.1)) - .5) * .22 + (noise(vec2(az * 24., e * .5)) - .5) * .25;
    if (up > .12 && edge < high) {
      float shade = high - edge;
      put(${R.cloud}, up < .2 ? 2 : shade < .16 || up > .5 ? 5 : up < .32 ? 3 : 4, 0, 1);
      return;
    }
  }
  put(${R.sky}, int(seam(4.5 - clamp(k, 0., 4.99), b, .34)), 0, 1);
}

/* The river: the town upside down in the river's own colours, cut into level strips that lie one or two pixels high and drift with the
   current. Every edge in it follows the strips, there is no dither. */
void river(ivec2 p, vec3 w, float dist, float l, float shore, int sheet) {
  vec3 rd = ray(vec2(p) + .5);
  vec2 fw = normalize(ahead.xy), rt = vec2(fw.y, -fw.x), from = eye.xy - vec2(.906, .423) * t * 1.6;
  float down = max(-rd.z, .02), far = dot(w.xy - eye.xy, fw), pm = far * px;      // how steeply the eye looks into it, metres in a pixel
  float high = exp2(ceil(log2(pm / down * .9))), wide = exp2(ceil(log2(pm))) * 14.;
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
    ivec2 q = clamp((p + ivec2(round(sway * reach * 2.), 0)) * M + M / 2, ivec2(0), textureSize(mirror, 0) - 1);
    uvec4 g = texelFetch(mirror, q, 0);
    float ml = float(g.y) / 42.;
    bool glow = int(g.x) == ${R.glow} && g.w == 9u, there = texelFetch(mirrorDepth, q, 0).r < 1.;
    if (hour > 1 && !glow && calmness < 1.15) for (int i = 1; i < min(12, int(1900. / dist)); i++) { // lamps are drawn out towards the eye, the nearer the longer
      uvec4 up = texelFetch(mirror, clamp(q + ivec2(0, i * 3 * M), ivec2(0), textureSize(mirror, 0) - 1), 0);
      if (int(up.x) == ${R.glow} && up.w == 9u && quick > .16 + float(i) * .05) { glow = true; ml = 4.4 - float(i) * .22; break; }
    }
    if (glow && (!quiet || calmness < 1.15)) { r = ${R.glow}; s = ml - .3; }
    else if (there && !glow && (hash(vec2(strip, 2.)) < .55 || mid < 1. - down * .6 - .25 * smoothstep(4., 30., shore))) {
      int mr = int(g.x);
      bool pale = mr == ${R.lime} || mr == ${R.stone} || mr == ${R.cream} || mr == ${R.ochre} || mr == ${R.rose} || mr == ${R.grey} || mr == ${R.pave} || mr == ${R.rubble} || mr == ${R.sage};
      bool red = mr == ${R.tile} || mr == ${R.tileBrown} || mr == ${R.tileDark} || mr == ${R.terra} || mr == ${R.shutRed};
      r = red ? ${R.wetTile} : pale ? ${R.wetStone} : ${R.wetLeaf};
      s = ml * .8 + .1;
      if (mr == ${R.ink} || mr == ${R.slate} || mr == ${R.roofSlate} || mr == ${R.timber} || mr == ${R.glow}) { r = ${R.aare}; s = .5; }
      if (mr == ${R.pane}) { r = ${R.wetStone}; s = 1.5; }
      if (hour == 3 && ml > 2.8 && !red) r = ${R.wetGlow};
    }
    if (shore < 5. && r == ${R.aare}) s += .6;                  // lighter along the bank, with a broken line of foam at the wall
    if (shore < 1. && quick > .5 && hour < 3 && !quiet) { r = ${R.aare}; s = 4.4; }
    if (!quiet && r != ${R.glow} && quick > .9 && mid > .55 && hash(vec2(strip, 8.)) > .5) { r = ${R.aare}; s = hour < 2 ? 4.4 : s + 1.3; }   // glints
    if (quiet && r != ${R.aare} && r != ${R.glow}) { s = r == ${R.wetStone} && hour < 3 ? s * .5 + .7 : .6; r = ${R.aare}; }  // under words the mirror goes on, as a shade of the water
    if (hour == 3 && moonAt.z > 0. && abs(float(p.x) - moonAt.x + sway * 9.) < 2.5 + 3. * mid && quick > .42) { r = ${R.aare}; s = 4.5; }
  }
  if (quiet && r == ${R.aare}) s = clamp(s, .5, 2.4);
  put(r, int(floor(s)), sheet, 1);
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
  // draw together to patches
  if (int(a[best].z) != ${LOOK.water} && length(at(p * S + S / 2, d[best]) - eye) > 450.) {
    uint own = a[best].x;
    for (int i = 0; i < 9; i++) { ivec2 q = clamp((p + ivec2(i % 3 - 1, i / 3 - 1)) * S + S / 2, ivec2(0), textureSize(townDepth, 0) - 1); a[i] = texelFetch(town, q, 0); d[i] = texelFetch(townDepth, q, 0).r; }
    n = 9; best = 4; most = 0;
    for (int i = 0; i < 9; i++) {
      if (a[i].x == 255u || int(a[i].z) == ${LOOK.water} || length(at(p * S + S / 2, d[i]) - eye) < 420.) continue;
      int c = 0;
      for (int j = 0; j < 9; j++) if (a[j].x == a[i].x) c++;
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
  if (r != ${R.pane} && r != ${R.glow} && dist < 2500.) {
    l += e * (hour == 3 && l < 2.6 ? .5 : 1.);
    if (hour == 2 && e > .9 && dist < 900.) l = max(l, 3.2);   // the last sun on the ridges
  }
  int s = int(floor(l));
  if (dark() && l < 2.99) s = min(s, 2);
  put(r, s, sheet, look == ${LOOK.flat} || look == ${LOOK.tree} ? 0 : 1);
}`;

/* A pixel that none of its four neighbours resembles is noise, unless it was meant: it takes the colour most of them wear. */
const CLEAN = `${HEAD}
uniform usampler2D made;
uniform sampler2D colours;
out vec4 o;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), edge = textureSize(made, 0) - 1;
  uvec4 a = texelFetch(made, p, 0);
  if (a.z < 8u) {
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
  o = texelFetch(colours, ivec2(a.y + (a.z & 7u) * 6u, a.x + a.w * 48u), 0);
}`;

// ---------------------------------------------------------------- what lies on top

const SPRITE_VERTEX = `${HEAD}
const vec2 P[4] = vec2[4](vec2(0, 0), vec2(1, 0), vec2(0, 1), vec2(1, 1));
layout(location = 0) in vec4 box;       // left, bottom, width, height in pixels
layout(location = 1) in vec4 cut;       // where in the sheet: x, y, 1 if turned left to right, rows of a mirror image (0: none)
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
  if (from.z > .5) c.x = int(many.x) - 1 - c.x;
  if (from.w > .5) c.y = int(from.w) - 1 - c.y;
  uvec4 a = texelFetch(sprites, ivec2(from.xy) + c, 0);
  if (a.r == 0u) discard;
  int hour = bayer(p) < dissolve ? hours.y : hours.x, r = int(a.r) - 1, s = int(a.g);
  if (from.w > .5) { r = wet[r]; s = max(0, s - 2); }
  else if (hour > 1 && r != ${R.glow} && r != ${R.gold}) s = min(s, 2);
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
