// The rider, in one fragment shader: a full-face helmet and the shoulders under it, modelled as signed distance
// fields and raymarched. Nothing here is a picture: the shell and its panels, the visor on its pivot plates with its
// lift tab, the gasket round the eye port, the chin grille, the crown scoops, the rear spoiler, the brake light in its
// groove, the rubber bead round the rim, the mark on the side, the carbon of the lower shell and the riding jacket
// under it (collar, armour, seams, the weave of the cloth) are all maths, so the camera can go round it, the visor can
// open and the paint can change.
//
// Helmet space: +x forward (out of the visor), +y up, +z to the rider's right. One unit is about 10 cm.
// World space: +y up, the camera starts on +z and the rider has his back to it, head turned to his left.
//
// Pass 1 (SCENE) draws the rider, tone-mapped, into a texture whose alpha is coverage; once the picture settles it is
// drawn a few more times, a fraction of a pixel to the side each time (uJitter), and averaged, for clean edges.
// Pass 2 (POST) puts it on the page: a glow round the highlights, the photograph's ghosting, the brake light's
// anamorphic streak, grain, a vignette, and an ASCII mode that the intro develops the picture out of.

export const VERT = `#version 300 es
in vec2 aPos;
void main(){ gl_Position = vec4(aPos, 0.0, 1.0); }`;

export const SCENE = `#version 300 es
precision highp float;
out vec4 fragColor;

uniform vec2 uRes;        // target size, px
uniform vec2 uJitter;     // sub-pixel offset of this sample, px
uniform vec2 uOrigin;     // where design (0,0) is in target px (from the top left)
uniform float uScale;     // target px per design px
uniform vec2 uPP;         // principal point, design px
uniform float uFocal;     // focal length, design px
uniform vec3 uCamPos;
uniform mat3 uCam;        // columns: right, up, forward
uniform mat3 uHeadInv;    // world → helmet
uniform vec3 uHeadPos;
uniform float uVisor;     // 0 shut … 1 open
uniform vec3 uPaint;      // shell colour (linear)
uniform vec3 uPaint2;     // the colour the scan is laying on
uniform float uScanY;     // design px: above it uPaint2, below uPaint; < -1e4 when idle
uniform float uBody;      // 1 with the rider's shoulders, 0 the helmet alone
uniform float uBodyDrop;  // how far the shoulders have sunk away (the helmet lifting off, between sections)
uniform vec3 uBodyOff;    // where the neck rises from, under the head (world x, z)
uniform vec3 uBg;         // background (linear)
uniform float uBgA;       // background alpha
uniform float uLed;       // brake light, 0 … 1+
uniform vec3 uKey;        // direction to the key light (world)
uniform float uRim;       // the yellow rim from behind
uniform float uQuality;   // 1 full, 0 fast

#define PI 3.14159265

vec2 gFC;                 // this sample's pixel (jittered), from the top left
float gPx;                // the size of a pixel one unit from the camera

float sdEllipsoid(vec3 p, vec3 r){ float k0 = length(p / r); float k1 = length(p / (r * r)); return k0 * (k0 - 1.0) / k1; }
float sdBox(vec3 p, vec3 b){ vec3 q = abs(p) - b; return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0); }
float sdRBox(vec3 p, vec3 b, float r){ return sdBox(p, b - r) - r; }
float sdCapsule(vec3 p, vec3 a, vec3 b, float r){ vec3 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h) - r; }
float smin(float a, float b, float k){ float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
float smax(float a, float b, float k){ return -smin(-a, -b, k); }
// intersection (and, with -b, difference) whose edge is rolled to radius r
float rcut(float a, float b, float r){ vec2 u = max(vec2(r + a, r + b), 0.0); return min(-r, max(a, b)) + length(u); }
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
float rbox2(vec2 q, float r){ return length(max(q + r, 0.0)) + min(max(q.x, q.y) + r, 0.0) - r; }
// a line drawn on a surface: 1 on it, 0 off it, its edge a pixel wide wherever the camera is
float ink(float d, float w, float fw){ return 1.0 - smoothstep(w - fw, w + fw, abs(d)); }

float hash31(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vnoise(vec3 x){
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash31(i), hash31(i + vec3(1, 0, 0)), f.x), mix(hash31(i + vec3(0, 1, 0)), hash31(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash31(i + vec3(0, 0, 1)), hash31(i + vec3(1, 0, 1)), f.x), mix(hash31(i + vec3(0, 1, 1)), hash31(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}

// ---------------------------------------------------------------- the helmet
// Three heights split the shell: above the brow line a glossy dome; under it the side panel, set in a little so the
// dome's rolled edge overhangs it; under a line that sweeps up toward the back, the dark lower shell, set in again.
// (Fitted to the shot in profile: 1 unit ≈ 151 design px.)
float yBrow(vec3 p){ return 0.53 - 0.072 * p.x; }
float yLow(vec3 p){ return -0.86 - 0.5 * p.x + 0.05 * p.x * p.x; }
float yRim(vec3 p){ return -1.19 - 0.264 * p.x; }

// The eye port's outline as a 2D distance in profile: a wedge, tall at the front, its bottom edge sloping to the chin.
float portMask(vec3 p){
  float top = yBrow(p) - 0.03;
  float bot = -0.08 - 0.46 * p.x;
  float xr = -0.13 + 0.21 * (0.44 - p.y);
  vec2 q = vec2(xr - p.x, max(bot - p.y, p.y - top));
  return rbox2(q, 0.09);
}

// The shell's outline before it is split and cut: a head's egg, narrowing to the jaw, with a rounded chin bar.
float shellOuter(vec3 p){
  float k = 1.0 + 0.07 * smoothstep(0.3, -1.5, p.y);
  vec3 q = vec3(p.x, p.y, p.z * k);
  float d = sdEllipsoid(q - vec3(-0.15, 0.0, 0.0), vec3(1.55, 1.35, 1.24));
  d = smin(d, sdEllipsoid(q - vec3(0.55, -0.70, 0.0), vec3(1.10, 0.98, 1.04)), 0.45);
  d = smin(d, sdEllipsoid(q - vec3(-0.75, -0.30, 0.0), vec3(0.95, 0.80, 1.10)), 0.36);
  d = smax(d, abs(q.z) - 1.16, 0.4);                                                   // the sides, eased flat
  d = smax(d, dot(q, normalize(vec3(1.0, 0.06, 0.0))) - 1.53, 0.16);                  // the chin bar's face
  d = smax(d, dot(q, normalize(vec3(0.25, -1.0, 0.0))) - 1.72, 0.14);                 // under the chin
  d = smax(d, dot(vec2(abs(q.z), q.x), normalize(vec2(1.0, 0.9))) - 1.72, 0.2);       // the chin's corners
  d /= k;
  d = smax(d, yRim(p) - p.y, 0.05);                                                     // the rim
  return d;
}

// The visor: a skin just under the shell's surface, filling the port and tucked under the brow, turning up on the
// pivot. A lift tab stands off its foot on his left.
float visorSd(vec3 p, float S0){
  vec3 v = p;
  float S = S0;                                   // shut, it sits where the shell is: no need to work that out again
  if (uVisor > 0.0005){
    v = p - vec3(-0.05, 0.3, 0.0);
    v.xy = rot(-uVisor * 1.05) * v.xy;
    v += vec3(-0.05, 0.3, 0.0);
    S = shellOuter(v);
  }
  float m = portMask(v) - 0.05;
  m = max(m, v.y - yBrow(v) + 0.008);
  float d = rcut(abs(S + 0.02) - 0.016, m, 0.012);
  float tab = rcut(sdRBox(v - vec3(0.97, -0.59, -0.95), vec3(0.09, 0.036, 0.24), 0.03), abs(S + 0.006) - 0.02, 0.008);
  return min(d, tab);
}

float helmet(vec3 p, out float mat){
  mat = 1.0;
  float S = shellOuter(p);
  float yb = yBrow(p), yl = yLow(p);
  // the dome, its edge rolled over the side panel
  float dome = rcut(S, yb - p.y, 0.022);
  // the spoiler: a blade rooted in the dome, narrowing to a tail cut square behind
  vec3 sp = p - vec3(-1.18, 0.97, 0.0); sp.xy = rot(-0.5) * sp.xy;
  float tk = 1.0 + 0.55 * clamp(-sp.x / 0.6, 0.0, 1.0);
  float wing = sdEllipsoid(vec3(sp.xy, sp.z * tk), vec3(0.7, 0.16, 0.47)) / tk;
  wing = smax(wing, -sp.y - 0.05, 0.025);                    // a flat underside
  wing = smax(wing, -sp.x - 0.6, 0.02);                      // the cut tail
  dome = smin(dome, wing, 0.17);
  float side = rcut(S + 0.032, max(p.y - yb, yl - p.y), 0.016);
  float low = rcut(S + 0.05, p.y - yl, 0.012);
  float d = min(min(dome, side), low);
  // two scoops on the crown: slim fins of dark plastic, their intakes facing the wind
  vec3 tv = vec3(p.x - 0.48, p.y - 1.15, abs(p.z) - 0.33); tv.xy = rot(0.4) * tv.xy;
  float scoop = rcut(sdEllipsoid(tv, vec3(0.34, 0.07, 0.062)), -tv.y - 0.02, 0.01);
  d = min(d, scoop);
  float intake = sdRBox(tv - vec3(0.3, 0.015, 0.0), vec3(0.08, 0.022, 0.036), 0.015);
  d = smax(d, -intake, 0.006);
  // the eye port: the outer 0.22 cut away inside its outline, the cut's edge rolled
  float m = portMask(p);
  d = rcut(d, -max(m, -(S + 0.22)), 0.014);
  // the neck opening
  d = smax(d, -sdEllipsoid(p - vec3(0.05, -1.25, 0.0), vec3(0.85, 0.42, 0.72)), 0.06);
  // the chin vent: a recess in the bar's face, slats across it
  float vent = max(rbox2(abs(vec2(p.y + 1.08, p.z)) - vec2(0.13, 0.22), 0.06), 1.0 - p.x);
  d = rcut(d, -max(vent, -(S + 0.09)), 0.012);
  float slat = abs(fract((p.y + 1.08) / 0.07 + 0.5) - 0.5) * 0.07 - 0.011;
  float grille = max(max(slat, vent + 0.015), abs(S + 0.05) - 0.018);
  // the exhaust under the spoiler's tail
  d = smax(d, -sdRBox(p - vec3(-1.62, 0.52, 0.0), vec3(0.2, 0.04, 0.3), 0.03), 0.02);
  // the brake light: a lens in a groove across the back
  d = smax(d, -sdCapsule(p, vec3(-1.64, 0.36, -0.29), vec3(-1.64, 0.36, 0.29), 0.055), 0.012);
  float led = sdCapsule(p, vec3(-1.625, 0.36, -0.27), vec3(-1.625, 0.36, 0.27), 0.032);
  // rubber: a bead along the rim and a gasket round the port
  float bead = length(vec2(S + 0.04, p.y - yRim(p) - 0.035)) - 0.042;
  float gasket = length(vec2(m + 0.012, S + 0.07)) - 0.036;
  // the visor's pivot plates
  float plate = rcut(length(vec2(p.x + 0.05, p.y - 0.3)) - 0.13, abs(S + 0.012) - 0.02, 0.012);
  plate = smax(plate, -(length(vec3(p.x + 0.05, p.y - 0.3, abs(p.z) - 1.19)) - 0.03), 0.008);   // its screw
  float vis = visorSd(p, S);
  float r = min(min(d, led), vis);
  r = min(r, min(min(bead, gasket), min(plate, grille)));
  if (r == vis) mat = 2.0;
  else if (r == led) mat = 6.0;
  else if (r == bead || r == gasket) mat = 5.0;
  else if (r == plate || r == grille) mat = 8.0;
  else {
    if (S < -0.1 || intake < 0.004) mat = 4.0;                  // inside: the lining, the vents
    else if (scoop < 0.002) mat = 8.0;                          // the scoops
    else if (S < -0.07) mat = 8.0;                              // the walls of the grooves and recesses
    else if (p.y < yl + 0.004) mat = 3.0;                       // the lower shell: carbon
  }
  return r;
}

float helmetD(vec3 p){
  float b = length(p - vec3(-0.05, 0.0, 0.0)) - 2.1;
  if (b > 0.5) return b;
  float m; return helmet(p, m);
}

// ---------------------------------------------------------------- the rider
// Body space: the origin on the neck's axis at the height of its base; x to his right, y up, z to his back.
vec3 bodySpace(vec3 p){ return p - vec3(uBodyOff.x, -2.25 - uBodyDrop, uBodyOff.z); }
// where the neck meets the helmet (the opening, under the head's centre), in body space
vec3 neckTop(){ return vec3(-uBodyOff.x - 0.02, 1.2, -uBodyOff.z); }

// The armour in the shoulders: the padded panel stands a little proud of the sleeve.
float padSd(vec3 b){ return sdEllipsoid(vec3(abs(b.x), b.y, b.z) - vec3(1.6, -0.9, -0.08), vec3(0.54, 0.62, 0.6)); }

// The collar's axis: from the base of the neck up into the helmet.
vec3 collarAxis(vec3 b, out float h){
  vec3 n0 = vec3(0.0, -0.3, 0.02);
  vec3 a = normalize(neckTop() - n0);
  h = dot(b - n0, a);
  return b - n0 - a * h;
}

float jacket(vec3 b, out float neck, out float rest){
  neck = sdCapsule(b, vec3(0.0, -0.3, 0.02), neckTop(), 0.55);
  float bb = sdBox(b - vec3(0.0, -2.4, -0.45), vec3(2.6, 3.8, 1.75));
  rest = bb;
  if (bb > 0.3) return bb;
  vec3 m = vec3(abs(b.x), b.y, b.z);
  float upper = sdEllipsoid(b - vec3(0.0, -1.55, -0.34), vec3(1.5, 1.8, 1.08));
  float lower = sdEllipsoid(b - vec3(0.0, -4.2, -0.48), vec3(1.36, 2.6, 0.98));
  float d = smin(upper, lower, 0.9);
  d = smin(d, sdCapsule(m, vec3(0.0, -0.72, -0.14), vec3(1.3, -0.74, -0.1), 0.44), 0.5);   // the shoulder line
  d = smin(d, sdCapsule(m, vec3(0.45, 0.08, 0.06), vec3(1.4, -0.56, -0.04), 0.3), 0.36);   // trapezius, sloping
  d = smin(d, sdEllipsoid(m - vec3(1.56, -0.96, -0.08), vec3(0.48, 0.6, 0.55)), 0.3);     // deltoid
  d = smin(d, sdCapsule(m, vec3(1.66, -1.15, -0.14), vec3(1.92, -5.6, -0.95), 0.45), 0.22); // arms, reaching for the bars
  rest = d;
  d = smin(d, padSd(b) - 0.012, 0.025);
  // the collar: a padded band round the neck, its top rolled
  float h;
  float rr = length(collarAxis(b, h));
  vec2 q = vec2(rr - (0.64 - 0.035 * h) + 0.08, abs(h - 0.32) - 0.78 + 0.08);
  float collar = min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - 0.08;
  d = smin(d, collar, 0.3);
  // folds: soft, where the cloth gathers at the armpits, hangs from the shoulder blades and rings the sleeves
  float w = smoothstep(-0.2, -1.0, b.y) * smoothstep(-5.0, -2.6, b.y);
  float nz = vnoise(b * 1.3);
  float f1 = sin(dot(vec2(m.x, b.y), vec2(0.9, 1.25)) * 5.0 + nz * 3.0);
  float mk1 = exp(-pow((m.x - 1.15) / 0.42, 2.0) - pow((b.y + 1.8) / 0.85, 2.0));
  float f2 = sin(b.x * 4.2 + nz * 2.5 + b.y * 0.6);
  float mk2 = smoothstep(-1.4, -2.2, b.y) * smoothstep(0.2, 0.7, b.z) * (1.0 - smoothstep(0.9, 1.3, m.x));
  float f3 = sin(b.y * 7.5 + b.z * 2.5 + nz * 2.4);
  float mk3 = smoothstep(1.4, 1.7, m.x) * smoothstep(-1.45, -1.95, b.y);
  d -= (0.024 * f1 * mk1 + 0.016 * f2 * mk2 + 0.02 * f3 * mk3) * w;
  d -= 0.03 * (vnoise(b * vec3(0.9, 0.6, 0.9) + 7.0) - 0.5) * w;
  d = max(d, -b.y - 6.6);
  return d * 0.8;
}

float map(vec3 p){
  float h = helmetD(uHeadInv * (p - uHeadPos));
  if (uBody > 0.5 && uBodyDrop < 9.0){ float nk, rs; float j = jacket(bodySpace(p), nk, rs); h = min(h, min(j, nk)); }
  return h;
}

vec3 calcNormal(vec3 p, float t){
  vec2 e = vec2(1.0, -1.0) * clamp(gPx * t * 0.4, 0.0004, 0.003);
  return normalize(e.xyy * map(p + e.xyy) + e.yyx * map(p + e.yyx) + e.yxy * map(p + e.yxy) + e.xxx * map(p + e.xxx));
}

// How much of the way toward a light (or along a reflection) the helmet leaves open. The penumbra is estimated from
// the closest approach between two samples, not the samples themselves, so it does not band; at full quality the
// start is dithered per sample, and the samples' average smooths what is left.
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float softShadow(vec3 ro, vec3 rd, float k, float tmax){
  float res = 1.0;
  float t = 0.02 + (uQuality > 0.5 ? 0.03 * hash12(gFC + uJitter * 17.0) : 0.0);
  float ph = -1.0, dt = 0.0;
  int n = uQuality > 0.5 ? 80 : 28;
  for (int i = 0; i < 80; i++){
    if (i >= n) break;
    float h = helmetD(uHeadInv * (ro + rd * t - uHeadPos));
    // the two spheres (the last sample's and this one's) meet on a circle: the nearest the surface can be between them
    float x = ph > 0.0 ? (ph * ph - h * h + dt * dt) / (2.0 * dt) : -1.0;
    bool between = x > 0.0 && x < min(ph, dt);
    float d = between ? sqrt(ph * ph - x * x) : h;
    res = min(res, k * d / max(1e-4, between ? t - dt + x : t));
    ph = h;
    dt = clamp(h, 0.01, uQuality > 0.5 ? 0.14 : 0.4);
    t += dt;
    if (res < 0.002 || t > tmax) break;
  }
  res = clamp(res, 0.0, 1.0);
  return res * res * (3.0 - 2.0 * res);
}

float calcAO(vec3 p, vec3 n){
  float occ = 0.0; float sca = 1.0;
  for (int i = 0; i < 6; i++){
    float h = 0.015 + 0.11 * float(i);
    occ += (h - map(p + n * h)) * sca;
    sca *= 0.75;
  }
  return clamp(1.0 - 1.5 * occ, 0.0, 1.0);
}

// ---------------------------------------------------------------- the studio
// Black, one big softbox up front-left (the key), one overhead, a long strip behind to the right (warm yellow), a
// small fill on the right. Seen in a reflection, a rougher surface sees the boxes blurred.
float softbox(vec3 r, vec3 c, vec2 size, float soft){
  vec3 cz = normalize(c); vec3 cx = normalize(cross(vec3(0.0, 1.0, 0.0), cz + vec3(0.0, 0.0, 1e-3))); vec3 cy = cross(cz, cx);
  float k = dot(r, cz); if (k <= 0.0) return 0.0;
  vec2 uv = vec2(dot(r, cx), dot(r, cy)) / k;
  vec2 q = abs(uv) - size;
  float dd = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
  return 1.0 - smoothstep(-soft, soft, dd);
}
vec3 studio(vec3 r, float rough){
  float s = rough * 1.2;
  vec3 c = vec3(0.004) + vec3(0.02) * smoothstep(-0.1, 1.0, r.y);
  c += vec3(3.4, 3.35, 3.25) * softbox(r, uKey, vec2(0.72, 0.44), 0.08 + s);
  c += vec3(1.5) * softbox(r, vec3(0.1, 1.0, 0.05), vec2(0.62, 0.34), 0.16 + s);
  c += vec3(2.8, 2.1, 0.25) * uRim * softbox(r, vec3(0.9, 0.12, -0.55), vec2(0.1, 0.95), 0.05 + s);
  c += vec3(0.55) * softbox(r, vec3(0.62, 0.3, 0.9), vec2(0.36, 0.5), 0.14 + s);
  return c;
}
// the same lights, as they light a diffuse surface
vec3 irradiance(vec3 n, float sh){
  vec3 key = normalize(uKey);
  float k = clamp((dot(n, key) + 0.3) / 1.3, 0.0, 1.0);
  vec3 e = vec3(1.0, 0.985, 0.96) * k * k * (0.12 + 0.88 * sh) * 2.3;
  float top = clamp(n.y * 0.6 + 0.4, 0.0, 1.0);
  e += vec3(0.32) * top * top;
  e += vec3(0.16) * clamp(dot(n, normalize(vec3(0.62, 0.3, 0.9))), 0.0, 1.0);
  e += vec3(1.0, 0.76, 0.1) * uRim * 0.45 * pow(clamp(dot(n, normalize(vec3(0.9, 0.12, -0.55))), 0.0, 1.0), 2.0);
  e += vec3(0.025);
  return e;
}
float fresnel(float ndv, float f0){ return f0 + (1.0 - f0) * pow(1.0 - ndv, 5.0); }

// ---------------------------------------------------------------- surfaces
// Carbon twill under clear coat: tows a few mm wide, two over two, each lighting along its own direction.
vec3 carbon(vec3 hp, vec3 hn, vec3 hh, float pw){
  vec3 an = abs(hn);
  vec2 uv; vec3 tu, tv;
  if (an.z > 0.55){ uv = hp.xy; tu = vec3(1, 0, 0); tv = vec3(0, 1, 0); }
  else if (an.x > an.y){ uv = hp.zy; tu = vec3(0, 0, 1); tv = vec3(0, 1, 0); }
  else { uv = hp.xz; tu = vec3(1, 0, 0); tv = vec3(0, 0, 1); }
  uv = rot(0.785) * uv;
  vec2 g = uv / 0.045;
  vec2 cell = floor(g); vec2 f = fract(g);
  bool warp = mod(cell.x + cell.y, 4.0) < 2.0;
  float across = warp ? f.x : f.y;
  vec3 dir = warp ? normalize(tu - tv) : normalize(tu + tv);
  float sheen = pow(1.0 - pow(dot(dir, hh), 2.0), 6.0);
  float tow = sqrt(max(sin(PI * across), 0.0));
  float v = (0.35 + 0.65 * tow) * (0.4 + 1.6 * sheen);
  float fade = smoothstep(2.0, 4.0, 0.045 / pw);
  return vec3(0.018, 0.019, 0.021) * mix(0.9, v, fade);
}

vec3 shade(vec3 p, vec3 rd, float t){
  vec3 n = calcNormal(p, t);
  float pw = gPx * t;
  vec3 hp = uHeadInv * (p - uHeadPos);
  float mat;
  float dh = helmet(hp, mat);
  vec3 b = bodySpace(p);
  bool onBody = false; float nk = 1e3, rest = 1e3;
  if (uBody > 0.5 && uBodyDrop < 9.0){
    float j = jacket(b, nk, rest);
    if (min(j, nk) < dh){ onBody = true; mat = nk < j ? 9.0 : 7.0; }
  }
  vec3 key = normalize(uKey);
  vec3 v = -rd;
  float sh = softShadow(p + n * 0.012, key, onBody ? 4.0 : 7.0, 7.0);
  float ao = calcAO(p, n);
  float rimTerm = pow(clamp(dot(n, normalize(vec3(0.85, 0.35, -0.6))), 0.0, 1.0), 2.0);
  vec3 rimCol = vec3(1.0, 0.78, 0.12) * uRim;

  vec3 col;
  if (onBody){
    // ------------------------------------------------ the jacket: textile, matte, a soft sheen at the edges
    vec3 m3 = vec3(abs(b.x), b.y, b.z);
    // how far the armour stands off the sleeve here: 0 at its outline, more inside it
    float pad = (padSd(b) - 0.012) < 0.02 ? -(rest * 1.25) : 1.0;
    float onPad = 1.0 - smoothstep(-0.012, 0.0, pad);
    bool back = b.z > 0.0;
    // the weave: a fine twill, in the light only (and only where the camera can resolve it)
    vec3 wn = n;
    float fine = smoothstep(1.5, 3.5, 0.02 / pw);
    if (uQuality > 0.5 && fine > 0.0 && mat < 8.5){
      vec2 wuv = abs(n.z) > 0.5 ? b.xy : vec2(b.z, b.y);
      float tw = sin((wuv.x + wuv.y) * (onPad > 0.5 ? 260.0 : 330.0));
      float gn = vnoise(vec3(wuv * 40.0, 1.0)) - 0.5;
      vec3 tx = abs(n.z) > 0.5 ? vec3(1, 0, 0) : vec3(0, 0, 1);
      wn = normalize(n + (tx + vec3(0, 1, 0)) * (tw * 0.025 + gn * 0.05) * fine);
    }
    vec3 alb = vec3(0.046, 0.044, 0.041);
    alb = mix(alb, vec3(0.03, 0.03, 0.03), onPad);
    float fw = pw * 1.2;
    float seam = 0.0;
    // the armour's outline, stitched
    seam = max(seam, ink(pad + 0.008, 0.005, fw));
    float stitch = ink(pad + 0.03, 0.003, fw) * step(0.45, fract(atan(b.y + 0.9, m3.x - 1.6) * 12.0));
    // the armour's face: ribbed across, a matte rubberised print
    float ribs = 0.0;
    if (onPad > 0.0){
      float ry = (b.y + 0.9) / 0.075;
      float rp = abs(fract(ry) - 0.5);
      ribs = (1.0 - smoothstep(0.08, 0.2, rp)) * onPad * smoothstep(0.045, 0.06, -pad) * fine;
      wn = normalize(wn + vec3(0.0, 1.0, 0.0) * (fract(ry) - 0.5) * 0.5 * ribs);
    }
    // a reflective piping down the back of each sleeve, and the seam over the top of the shoulder
    vec3 ax = normalize(vec3(0.26, -4.45, -0.81));
    float pd = dot(m3 - vec3(1.66, -1.15, -0.14), normalize(cross(ax, vec3(0.0, 0.0, 1.0))));
    float onArm = 1.0 - smoothstep(0.0, 0.05, sdCapsule(m3, vec3(1.66, -1.15, -0.14), vec3(1.92, -5.6, -0.95), 0.45));
    float piping = ink(pd, 0.016, fw) * step(0.0, b.z + 0.1) * smoothstep(-1.5, -1.7, b.y) * onArm;
    float topSeam = b.z - (-0.1 + 0.05 * (m3.x - 0.5));
    seam = max(seam, ink(topSeam, 0.006, fw) * smoothstep(0.55, 0.75, m3.x) * (1.0 - onPad) * step(-1.0, b.y));
    // down the middle of the back, and the yoke across the shoulder blades
    seam = max(seam, ink(b.x, 0.006, fw) * step(b.y, -0.75) * smoothstep(0.2, 0.5, b.z));
    float yoke = b.y - (-1.1 - 0.12 * b.x * b.x);
    seam = max(seam, ink(yoke, 0.006, fw) * smoothstep(0.1, 0.4, b.z) * step(m3.x, 1.25));
    alb = mix(alb, vec3(0.058, 0.055, 0.05), step(0.0, yoke) * (1.0 - onPad) * smoothstep(0.1, 0.4, b.z));
    // the zip up the front, to the top of the collar
    float zip = ink(b.x, 0.014, fw) * smoothstep(-0.3, -0.6, b.z) * step(b.y, 0.95);
    seam = max(seam, ink(abs(b.x) - 0.022, 0.004, fw) * smoothstep(-0.3, -0.6, b.z) * step(b.y, 0.95));
    // the collar's piping
    float hc; collarAxis(b, hc);
    float pipe = smoothstep(0.98, 1.02, hc) * (1.0 - smoothstep(1.05, 1.09, hc));
    if (mat > 8.5){
      // the neck, in a balaclava: dark, close-knit
      alb = vec3(0.014);
      seam = 0.0; stitch = 0.0; pipe = 0.0; piping = 0.0; ribs = 0.0;
    }
    float ndv = clamp(dot(wn, v), 0.0, 1.0);
    vec3 e = irradiance(wn, sh);
    col = alb * e * ao;
    float sheen = pow(1.0 - ndv, 3.0) * (0.25 + 0.75 * clamp(dot(wn, key) * 0.5 + 0.5, 0.0, 1.0));
    col += vec3(0.055) * sheen * ao * mix(1.0, 1.5, onPad);
    col += rimCol * rimTerm * pow(1.0 - ndv, 1.5) * 0.08;
    col += vec3(0.11) * pipe * clamp(dot(n, key), 0.0, 1.0) * sh;
    col *= 1.0 - 0.55 * seam;
    col *= 1.0 - 0.35 * ribs;
    // the piping: retroreflective, it sends the light back the way it came (and the yellow strip's along the edge)
    col = mix(col, vec3(0.16, 0.16, 0.155) * (0.25 + 0.75 * clamp(dot(n, key), 0.0, 1.0) * sh) + rimCol * rimTerm * 0.5, piping * 0.85);
    col += vec3(0.06) * stitch * clamp(dot(n, key), 0.0, 1.0) * fine;
    col = mix(col, vec3(0.012) * e + studio(reflect(rd, n), 0.25) * 0.06, zip);
    // the light falls away down the body
    col *= mix(0.0, 1.0, smoothstep(-6.0, -2.7, p.y + uBodyDrop)) * mix(1.0, 0.55, smoothstep(0.8, 2.4, b.x));
    return col;
  }

  vec3 hn = uHeadInv * n;                     // normal in helmet space
  vec3 hv = uHeadInv * v;
  vec3 hk = uHeadInv * key;
  float ndv = clamp(dot(n, v), 1e-3, 1.0);
  vec3 ref = reflect(rd, n);
  // what the reflection sees of the helmet itself (the brow over the visor, the spoiler over the light)
  float rocc = uQuality > 0.5 ? mix(0.15, 1.0, softShadow(p + n * 0.012, ref, 10.0, 2.5)) : mix(0.4, 1.0, ao);
  rocc *= clamp(ao * 1.3, 0.0, 1.0);
  float F = fresnel(ndv, 0.04);
  float spot = pow(clamp(dot(ref, key), 0.0, 1.0), 900.0) * 6.0 * sh;

  if (mat < 1.5){
    // ------------------------------------------------ painted shell under clear coat
    vec3 alb = uPaint;
    float scan = 0.0;
    if (uScanY > -1e4){
      float dy = (gFC.y - uOrigin.y) / uScale;
      alb = mix(uPaint2, uPaint, smoothstep(uScanY - 2.0, uScanY + 2.0, dy));
      scan = exp(-pow((dy - uScanY) / 2.5, 2.0));
    }
    float sideW = smoothstep(0.55, 0.8, abs(hn.z));
    float fw = pw * 1.1;
    // the mark on the side: three slanted bars, joined at the front like a 3
    vec2 sd = vec2(hp.x + 0.98, hp.y - 0.31);
    sd.x += sd.y * 0.75;
    float bars = 1e3;
    for (int i = 0; i < 3; i++){
      float y0 = 0.15 - 0.15 * float(i);
      bars = min(bars, rbox2(abs(sd - vec2(0.0, y0)) - vec2(0.27, 0.042), 0.008));
    }
    bars = min(bars, rbox2(abs(sd - vec2(-0.24, 0.0)) - vec2(0.05, 0.19), 0.008));
    float mark = (1.0 - smoothstep(-fw, fw, bars)) * sideW * step(hp.y, yBrow(hp) - 0.04);
    alb = mix(alb, vec3(0.025), mark);
    // a panel line from the foot of the visor down to the chin
    float ln = dot(hp - vec3(-0.02, -0.08, 0.0), normalize(vec3(1.07, 0.32, 0.0)));
    float crease = ink(ln, 0.004, fw) * step(hp.y, -0.1) * sideW;
    vec3 diff = alb * irradiance(n, sh) * ao;
    diff += alb * rimCol * rimTerm * pow(1.0 - ndv, 1.2) * 1.4;
    // the coat: a sharp reflection of the studio; the paint under it, a broad soft one
    vec3 coat = studio(ref, mix(0.012, 0.06, mark)) * F * rocc;
    vec3 base = studio(ref, 0.45) * 0.035 * (1.0 - mark) * rocc;
    col = diff * (1.0 - F) + coat + base + vec3(spot) * (1.0 - 0.5 * mark);
    col *= 1.0 - 0.6 * crease;
    col += vec3(1.0, 0.92, 0.35) * scan * 1.6;
  } else if (mat < 2.5){
    // ------------------------------------------------ the visor: smoked glass, mirror-dark
    float Fv = fresnel(ndv, 0.05);
    // its inside (seen when it is up) is coated against fog and reflects far less
    float outside = dot(hn, normalize(hp - vec3(0.0, -0.2, 0.0))) > 0.0 ? 1.0 : 0.22;
    vec3 inner = vec3(0.005, 0.0055, 0.0065) * (0.4 + 0.6 * smoothstep(-0.5, 0.4, hp.y)) * ao;
    col = inner * (1.0 - Fv) + (studio(ref, 0.008) * Fv * rocc * 1.1 + vec3(spot) * 1.4) * outside;
    col += rimCol * rimTerm * pow(1.0 - ndv, 2.0) * 0.25;
  } else if (mat < 3.5){
    // ------------------------------------------------ the lower shell: carbon under clear coat
    vec3 hh = normalize(hk + hv);
    vec3 alb = carbon(hp, hn, hh, pw);
    vec3 diff = alb * irradiance(n, sh) * ao * 1.6;
    col = diff * (1.0 - F) + studio(ref, 0.015) * F * rocc + vec3(spot);
    col += rimCol * rimTerm * pow(1.0 - ndv, 1.5) * 0.12;
  } else if (mat < 4.5){
    // ------------------------------------------------ the lining: quilted, almost black
    float q1 = sin(hp.y * 38.0) * sin(atan(hp.z, hp.x) * 30.0);
    float quilt = 0.5 + 0.5 * mix(0.0, q1, smoothstep(1.5, 4.0, 0.08 / pw));
    col = vec3(0.01 + 0.012 * quilt) * irradiance(n, sh) * ao * 0.6 + rimCol * rimTerm * 0.03;
  } else if (mat < 5.5){
    // ------------------------------------------------ rubber
    col = vec3(0.012) * irradiance(n, sh) * ao + studio(ref, 0.5) * fresnel(ndv, 0.03) * 0.5 * rocc;
  } else if (mat < 6.5){
    // ------------------------------------------------ the brake light
    float ribs = 0.75 + 0.25 * sin(hp.z * 90.0);
    col = vec3(3.0, 2.3, 0.35) * (0.22 + uLed) * mix(1.0, ribs, 0.5) + studio(ref, 0.02) * F;
  } else {
    // ------------------------------------------------ dark plastic: the scoops, the plates, the grille
    col = vec3(0.016) * irradiance(n, sh) * ao + studio(ref, 0.22) * fresnel(ndv, 0.045) * rocc * 0.9 + vec3(spot) * 0.3;
    col += rimCol * rimTerm * pow(1.0 - ndv, 1.5) * 0.1;
  }
  return col;
}

void main(){
  gFC = vec2(gl_FragCoord.x + uJitter.x, uRes.y - gl_FragCoord.y - uJitter.y);
  vec2 d = (gFC - uOrigin) / uScale;
  vec3 rd = normalize(uCam * vec3(d.x - uPP.x, uPP.y - d.y, uFocal));
  vec3 ro = uCamPos;
  gPx = 1.0 / (uFocal * uScale);

  // where the rays can hit at all: a sphere round the helmet, and one round the shoulders
  float tmin = 1e9, tmax = -1.0;
  vec3 cs[2]; float rs[2];
  cs[0] = uHeadPos; rs[0] = 2.4;
  cs[1] = vec3(uBodyOff.x, -4.3 - uBodyDrop, uBodyOff.z - 0.45); rs[1] = uBody > 0.5 && uBodyDrop < 9.0 ? 4.9 : 0.0;
  for (int i = 0; i < 2; i++){
    vec3 oc = ro - cs[i]; float b = dot(oc, rd); float c = dot(oc, oc) - rs[i] * rs[i]; float h = b * b - c;
    if (h > 0.0 && rs[i] > 0.0){ h = sqrt(h); tmin = min(tmin, -b - h); tmax = max(tmax, -b + h); }
  }
  vec3 col = uBg; float alpha = uBgA;
  if (tmax > 0.0){
    float t = max(tmin, 0.01);
    bool hit = false;
    float eps = gPx * (uQuality > 0.5 ? 0.2 : 0.5);
    for (int i = 0; i < 220; i++){
      vec3 p = ro + rd * t;
      float h = map(p);
      if (h < eps * t){ hit = true; break; }
      t += h * 0.9;
      if (t > tmax) break;
    }
    if (hit){
      for (int i = 0; i < 2; i++) t += map(ro + rd * t);   // settle onto the surface
      col = shade(ro + rd * t, rd, t);
      alpha = 1.0;
    }
  }
  // filmic tone map, then gamma
  if (alpha > 0.99 || uBgA < 0.5){
    col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
  }
  col = pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2));
  fragColor = vec4(col, alpha);
}`;

export const POST = `#version 300 es
precision highp float;
out vec4 fragColor;
uniform sampler2D uScene;   // with mips, when the format allows: the glow reads them
uniform sampler2D uGlyphs;  // a row of glyphs, darkest to brightest
uniform vec2 uRes;
uniform float uTime;
uniform vec3 uLed;          // brake light on screen: x, y (px from the bottom left), visibility
uniform float uFlare;       // its brightness
uniform float uGhost;       // the photograph's ghosting, 0 … 1
uniform float uBloom;       // the glow round the highlights, 0 … 1
uniform float uSmear;       // extra motion smear while turning (signed px)
uniform float uGrain;
uniform float uAscii;       // 0 the picture … 1 type
uniform float uSweep;       // where the type gives way to the picture, 0 (top) … 1 (bottom)
uniform float uCell;        // ASCII cell, px
uniform float uGlyphN;
uniform float uFade;        // overall exposure, for the intro
uniform vec4 uLens;         // x, y (px from the bottom left), radius px, strength — type under the pointer

float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec4 scene(vec2 uv){ return textureLod(uScene, uv, 0.0); }

vec3 ascii(vec2 fc){
  vec2 cell = floor(fc / uCell);
  vec2 cuv = (cell + 0.5) * uCell / uRes;
  vec4 s = scene(cuv);
  float l = dot(s.rgb, vec3(0.299, 0.587, 0.114));
  float gi = floor(clamp(l * 1.15, 0.0, 0.999) * uGlyphN);
  vec2 inCell = fract(fc / uCell);
  vec2 guv = vec2((gi + inCell.x) / uGlyphN, 1.0 - inCell.y);
  float g = textureLod(uGlyphs, guv, 0.0).r;
  vec3 tint = mix(vec3(0.85), s.rgb * 1.2 + 0.05, 0.5);
  return tint * g * (0.35 + 0.9 * l);
}

void main(){
  vec2 fc = gl_FragCoord.xy;
  vec2 uv = fc / uRes;
  vec4 s = scene(uv);
  vec3 c = s.rgb;
  float lum = dot(c, vec3(0.333));

  // the glow round the highlights: the reflections of the softboxes bleed a little into the dark, as through a lens
  if (uBloom > 0.0){
    float k = log2(max(uRes.x, uRes.y) / 1440.0);
    vec3 b1 = textureLod(uScene, uv, 3.0 + k).rgb;
    vec3 b2 = textureLod(uScene, uv, 4.5 + k).rgb;
    vec3 b3 = textureLod(uScene, uv, 6.0 + k).rgb;
    vec3 bl = b1 * 0.5 + b2 * 0.32 + b3 * 0.22;
    float bm = max(bl.r, max(bl.g, bl.b));
    c += bl * smoothstep(0.32, 0.95, bm) * 0.16 * uBloom * (1.0 - 0.6 * lum);
  }

  // ghosting: faint copies trailing to the left, as in the photograph; more while the rider turns
  vec3 g = vec3(0.0);
  float px = 1.0 / uRes.x;
  for (int i = 1; i <= 6; i++){
    float fi = float(i);
    vec2 o = vec2((fi * 7.0 * uGhost + fi * uSmear) * px * (uRes.x / 1440.0), 0.0);
    g += scene(uv + o).rgb * (0.16 / fi);
  }
  c += g * (1.0 - smoothstep(0.02, 0.22, lum)) * 0.42 * uGhost;
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.2);            // a little more bite, as the photograph has
  c = mix(c, (c + g) / 1.37, clamp(abs(uSmear) * 0.04, 0.0, 0.6));

  // the brake light's anamorphic streak and the haze it throws into the dark
  vec2 d = (fc - uLed.xy) / uRes.y;
  float streak = exp(-abs(d.y) * 160.0) * exp(-abs(d.x) * 2.6);
  float core = exp(-dot(d * vec2(14.0, 50.0), d * vec2(14.0, 50.0)));
  float haze = exp(-length(d * vec2(0.9, 2.6)) * 3.2);
  float side = mix(0.35, 1.0, smoothstep(-0.02, 0.06, d.x));
  vec3 yel = vec3(1.0, 0.86, 0.16);
  c += uLed.z * uFlare * yel * (streak * 0.9 * side + core * 1.2 + haze * 0.3 * side) * (1.0 - 0.4 * s.a * (1.0 - core));

  // type: the intro's ASCII, and a lens of it under the pointer
  float a = uAscii;
  float sweep = smoothstep(uSweep - 0.06, uSweep + 0.06, 1.0 - uv.y);
  a = max(a * sweep, 0.0);
  if (uLens.w > 0.0){
    float ld = length(fc - uLens.xy) / uLens.z;
    a = max(a, uLens.w * (1.0 - smoothstep(0.75, 1.0, ld)));
  }
  if (a > 0.001){
    vec3 t = ascii(fc);
    // a bright line where the picture develops
    float edge = exp(-pow((1.0 - uv.y - uSweep) * 60.0, 2.0)) * step(0.001, uAscii) * step(uSweep, 0.999);
    c = mix(c, t, a) + vec3(1.0, 0.9, 0.3) * edge * 0.25 * s.a;
  }

  // vignette, grain
  vec2 q = uv - vec2(0.5, 0.42);
  c *= 1.0 - 0.55 * smoothstep(0.35, 0.95, length(q * vec2(1.0, 1.25)));
  float gr = hash(fc + fract(uTime * 7.31) * 113.0) - 0.5;
  c += gr * uGrain * (0.25 + 0.75 * (1.0 - lum));
  c *= uFade;
  fragColor = vec4(c, 1.0);
}`;
