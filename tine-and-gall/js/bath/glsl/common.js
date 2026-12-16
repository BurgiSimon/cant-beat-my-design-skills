// Shared GLSL: the fullscreen vertex shader, the fragment header, coordinates, noise lookups, the one front()
// every sheet uses (SPEC 5.8), and the default plate-change theta. All shaders are GLSL ES 3.00 (RawShaderMaterial,
// THREE.GLSL3 adds the #version line).

export const VERT = /* glsl */ `
in vec3 position;
void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

export const HEAD = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2D;
`;

// Coordinates. p: CSS px, origin top-left. q: tray units, (p - tray.xy) / tray.h, y down.
export const COORDS = /* glsl */ `
uniform vec2 uRes;      // target size in device px
uniform float uScale;   // target px per CSS px
uniform vec4 uTray;     // CSS px x, y, w, h
uniform float uTime;    // seconds (frozen under calm)

vec2 cssPx() { return vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uScale; }
vec2 trayQ(vec2 p) { return (p - uTray.xy) / uTray.w; }
float trayAspect() { return uTray.z / uTray.w; }
// tray-normalised 0..1 on both axes (y down): the space the fronts are authored in
vec2 trayUV(vec2 p) { return (p - uTray.xy) / uTray.zw; }
// one CSS px in tray units
float pxQ() { return 1.0 / uTray.w; }
`;

// Robust smoothstep that also accepts reversed edges (GLSL leaves edge0 >= edge1 undefined).
export const MATH = /* glsl */ `
const float PI = 3.14159265;
float ss(float a, float b, float x) { float t = clamp((x - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 hash22(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
`;

// Support textures, generated once at load (glsl/support.js): uNoise RGBA tileable fbm (256), uFibre R fibre / G angle
// / B sparse strands (512, mirrored), uBlue (64) dither.
export const NOISE = /* glsl */ `
uniform sampler2D uNoise;
uniform sampler2D uFibre;
uniform sampler2D uBlue;
float fbm(vec2 uv) { return texture(uNoise, uv).r; }
vec4 fbm4(vec2 uv) { return texture(uNoise, uv); }
float fibre(vec2 uv) { return texture(uFibre, uv).r; }
vec4 fibre4(vec2 uv) { return texture(uFibre, uv); }
`;

// The sheet front: mask 0..1 behind it (anti-aliased), rim 0..1 on it, and e (signed, > 0 behind).
// Computed before any non-uniform branch (fwidth).
export const FRONT = /* glsl */ `
vec3 front(float theta, float p, float w) {
  float e = p * (1.0 + 2.0 * w) - w - theta;
  float aa = max(fwidth(e) * 1.5, 1e-5);
  float k = e / (w * 0.18);                          // x * x, never pow(): pow of a negative base is undefined
  return vec3(ss(-aa, aa, e), exp(-k * k), e);
}
// the default plate-change theta: laid from the tray's left edge, crawling slowly even when scroll is parked.
// A sheet's edge is a soft deckle, not a tear: the large sweep comes from a slow noise, the wobble along it stays a
// few px (fine noise at a larger share combs the front into jagged hairs that read as a glitch).
// The peel line where the sheet leaves the water is a fold, not an edge: it follows the smooth sweep alone.
float plateThetaSmooth(vec2 uv, float t) {
  vec2 iso = vec2(uv.x * trayAspect(), uv.y);
  return dot(uv, normalize(vec2(0.88, 0.12))) * 0.86 + 0.06 * (uv.y - 0.5) * (uv.y - 0.5)
       + 0.16 * (fbm(iso * 0.42 + t * 0.03) - 0.5);
}
float plateTheta(vec2 uv, float t) {
  vec2 iso = vec2(uv.x * trayAspect(), uv.y);
  return plateThetaSmooth(uv, t) + 0.012 * (fbm(iso * 1.6 + 3.7) - 0.5) + 0.0016 * (fibre(iso * 0.35) - 0.5);
}
const float PLATE_W = 0.12;
`;

export const COLOR = /* glsl */ `
vec3 toLinear(vec3 c) { c = max(c, 0.0); return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
vec3 toSRGB(vec3 c) { c = max(c, 0.0); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
`;
