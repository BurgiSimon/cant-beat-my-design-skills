// The diorama: any of the five scenes staged in raw WebGL2, layer by layer, as planes in real depth.
//
//   const d = new Diorama(canvas, { base: "assets/scenes/" });
//   await d.show("astronaut");                 // load and show a scene (cut)
//   await d.go("valley", { duration: 1.6 });   // dissolve to another: back layers arrive first, the front last
//   d.set({ look: [x, y], push, explode, orbit: [yaw, pitch], light: [x, y, strength] });
//   d.render(t, dt);                           // once a frame (the caller decides when: loopWhileVisible)
//   d.pick(clientX, clientY)                   // → { scene, z, name } for the layer under that point, or null
//
// The camera rests 5 units in front of the plane z = 0, looking down -z; each plane is scaled about the camera so
// that from the rest position the layers compose exactly into the painting. So pointer parallax (the camera slides,
// still looking at the scene's subject), a push-in (the camera dollies forward) and an exploded view (the planes
// spread apart and the camera swings round them) all come out of one camera and are true to depth.
// Per-layer life (stars, a river, swaying foliage, flowers, a seigaiha shimmer, cranes, candle-light relief...) is
// drawn in the layer's fragment shader; particles (snow, petals, pollen, motes) are points in the gaps between planes.
// Without WebGL2 the constructor throws; callers keep their still image.

import { SCENES } from "./scenes.js";

const D = 5; // the camera's rest distance from the plane z = 0
const GRID = [12, 24]; // a layer's mesh (columns, rows): ground planes bend in depth, foliage bends in the vertex shader
const FX = { none: 0, stars: 1, planet: 2, billow: 3, float: 4, clouds: 5, river: 6, pines: 7, foliage: 8, moon: 9, cypress: 10, stairs: 11, flowers: 12, seigaiha: 13, snowfield: 14, cranes: 15, "pines-snow": 16, shaft: 17, relief: 18 };
const PARTICLE = { snow: 0, petals: 1, pollen: 2, motes: 3 };

// ── small mat4 kit (column-major, as GL wants) ──
const m4 = {
  perspective(fovy, aspect, near, far, sx = 0, sy = 0) {
    const f = 1 / Math.tan(fovy / 2);
    const nf = 1 / (near - far);
    // sx, sy: a lens shift in NDC (the window slides, the camera does not move: no parallax from framing)
    return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, sx, sy, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0]);
  },
  lookAt(e, c, u) {
    let zx = e[0] - c[0], zy = e[1] - c[1], zz = e[2] - c[2];
    let l = Math.hypot(zx, zy, zz) || 1;
    zx /= l; zy /= l; zz /= l;
    let xx = u[1] * zz - u[2] * zy, xy = u[2] * zx - u[0] * zz, xz = u[0] * zy - u[1] * zx;
    l = Math.hypot(xx, xy, xz) || 1;
    xx /= l; xy /= l; xz /= l;
    const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    return new Float32Array([
      xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0,
      -(xx * e[0] + xy * e[1] + xz * e[2]), -(yx * e[0] + yy * e[1] + yz * e[2]), -(zx * e[0] + zy * e[1] + zz * e[2]), 1,
    ]);
  },
  mul(a, b) {
    const o = new Float32Array(16);
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++) o[j * 4 + i] = a[i] * b[j * 4] + a[4 + i] * b[j * 4 + 1] + a[8 + i] * b[j * 4 + 2] + a[12 + i] * b[j * 4 + 3];
    return o;
  },
  invert(m) {
    const [a00, a01, a02, a03, a10, a11, a12, a13, a20, a21, a22, a23, a30, a31, a32, a33] = m;
    const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10, b03 = a01 * a12 - a02 * a11;
    const b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12, b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30;
    const b08 = a20 * a33 - a23 * a30, b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
    let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
    if (!det) return null;
    det = 1 / det;
    return new Float32Array([
      (a11 * b11 - a12 * b10 + a13 * b09) * det, (a02 * b10 - a01 * b11 - a03 * b09) * det, (a31 * b05 - a32 * b04 + a33 * b03) * det, (a22 * b04 - a21 * b05 - a23 * b03) * det,
      (a12 * b08 - a10 * b11 - a13 * b07) * det, (a00 * b11 - a02 * b08 + a03 * b07) * det, (a32 * b02 - a30 * b05 - a33 * b01) * det, (a20 * b05 - a22 * b02 + a23 * b01) * det,
      (a10 * b10 - a11 * b08 + a13 * b06) * det, (a01 * b08 - a00 * b10 - a03 * b06) * det, (a30 * b04 - a31 * b02 + a33 * b00) * det, (a21 * b02 - a20 * b04 - a23 * b00) * det,
      (a11 * b07 - a10 * b09 - a12 * b06) * det, (a00 * b09 - a01 * b07 + a02 * b06) * det, (a31 * b01 - a30 * b03 - a32 * b00) * det, (a20 * b03 - a21 * b01 + a22 * b00) * det,
    ]);
  },
  apply(m, v) {
    const [x, y, z, w = 1] = v;
    return [m[0] * x + m[4] * y + m[8] * z + m[12] * w, m[1] * x + m[5] * y + m[9] * z + m[13] * w, m[2] * x + m[6] * y + m[10] * z + m[14] * w, m[3] * x + m[7] * y + m[11] * z + m[15] * w];
  },
};

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// ── shaders ──
const LAYER_VS = `#version 300 es
in vec2 aUv;                 // 0..1 across the layer's crop, y down
uniform mat4 uVP;
uniform vec4 uBleed;         // how far past the frame's edges a layer touching them extends (crop uv): l, t, r, b
uniform vec4 uBox;           // the crop in the frame: x, y, w, h (fractions, y down)
uniform vec2 uFrame;         // the frame in world units: width (aspect), height (1)
uniform vec2 uZ;             // depth at the crop's top and bottom edge (ground recedes)
uniform vec2 uLayerZ;        // the depth this plane rests at (top, bottom) — sets its scale; uZ may differ (explode, arrive)
uniform vec3 uShift;         // a whole-plane move (world units): floating islands, gliding cranes
uniform vec4 uPose;          // a section's (or a change's) move: x (frame widths), y (frame heights, down), z (world), -
uniform vec2 uHinge;         // lift about an edge of the crop: edge (0 none, 1 top, 2 bottom, 3 left, 4 right), angle (rad)
uniform vec3 uRoll;          // a swing in the picture's plane: angle (rad), pivot (crop uv)
uniform float uTime;
uniform int uFx;
uniform vec4 uP;             // fx parameters
out vec2 vUv;
out vec2 vF;                 // frame uv (0..1, y down)
out float vDepth;
void main() {
  vec2 uv = vec2(mix(-uBleed.x, 1.0 + uBleed.z, aUv.x), mix(-uBleed.y, 1.0 + uBleed.w, aUv.y));
  vUv = uv;
  vec2 f = uBox.xy + uv * uBox.zw;
  vF = f;
  float frameY = f.y;
  float zRest = mix(uLayerZ.x, uLayerZ.y, uv.y);
  float z = mix(uZ.x, uZ.y, uv.y);
  float s = (${D.toFixed(1)} - zRest) / ${D.toFixed(1)};
  vec3 p = vec3((f.x - 0.5) * uFrame.x * s, (0.5 - frameY) * uFrame.y * s, z);
  // swing (a flown piece settling on its lines)
  if (uRoll.x != 0.0) {
    float pv = uBox.y + uRoll.z * uBox.w;
    float sp = (${D.toFixed(1)} - mix(uLayerZ.x, uLayerZ.y, uRoll.z)) / ${D.toFixed(1)};
    vec2 piv = vec2((uBox.x + uRoll.y * uBox.z - 0.5) * uFrame.x * sp, (0.5 - pv) * uFrame.y * sp);
    float c = cos(uRoll.x), sn = sin(uRoll.x);
    vec2 q = p.xy - piv;
    p.xy = piv + vec2(q.x * c - q.y * sn, q.x * sn + q.y * c);
  }
  // lift about an edge: the free edge comes toward you
  if (uHinge.x > 0.5) {
    if (uHinge.x < 2.5) {
      float ev = uHinge.x < 1.5 ? 0.0 : 1.0;
      float se = (${D.toFixed(1)} - mix(uLayerZ.x, uLayerZ.y, ev)) / ${D.toFixed(1)};
      vec2 piv = vec2((0.5 - (uBox.y + ev * uBox.w)) * uFrame.y * se, mix(uZ.x, uZ.y, ev));
      float an = uHinge.x < 1.5 ? -uHinge.y : uHinge.y;
      vec2 q = vec2(p.y, p.z) - piv;
      p.y = piv.x + q.x * cos(an) - q.y * sin(an);
      p.z = piv.y + q.x * sin(an) + q.y * cos(an);
    } else {
      float eu = uHinge.x < 3.5 ? 0.0 : 1.0;
      float px = (uBox.x + eu * uBox.z - 0.5) * uFrame.x * s;
      float an = uHinge.x < 3.5 ? uHinge.y : -uHinge.y;
      float qx = p.x - px;
      p.x = px + qx * cos(an);
      p.z = z + qx * sin(an);
    }
  }
  p += vec3(uPose.x * uFrame.x * s, -uPose.y * uFrame.y * s, uPose.z) + uShift;
  vDepth = p.z;
  gl_Position = uVP * vec4(p, 1.0);
}`;

const LAYER_FS = `#version 300 es
precision highp float;
precision highp int;
in vec2 vUv;
in vec2 vF;
in float vDepth;
uniform sampler2D uTex;
uniform vec2 uTexel;         // 1 / texture size
uniform vec4 uBox;
uniform float uAspect;       // frame width / height
uniform float uTime;
uniform int uFx;
uniform vec4 uP;             // fx parameters (see Diorama.#fxParams)
uniform vec4 uQ;             // more of them (shooting star: x, y, angle, progress)
uniform vec3 uLight;         // the pointer in frame uv (x, y) and how present it is (0..1)
uniform float uReveal;       // 0 hidden .. 1 shown (a dissolve with a soft, noisy edge)
uniform float uOpacity;
uniform vec4 uTint;          // rgb, amount: haze laid over the plane (exploded view, dimming)
uniform float uDetail;       // 1 full life, less on slow devices
uniform float uWind;         // extra wind (0 calm .. 1 a gale): sways foliage, pines, flowers harder
uniform sampler2D uNext;     // the plane in front of this one (shadows, contact shadows)
uniform vec4 uNextBox;       // its crop in the frame
uniform float uNextOn;       // 1 if there is one
uniform int uLayer;          // this plane's index (0 = back)
uniform int uLayers;         // how many planes the scene has
out vec4 o;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; } return v; }
float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

// sample the layer at a crop uv; returns straight (un-premultiplied) colour and alpha
vec4 tex(vec2 uv) {
  vec4 c = texture(uTex, uv);
  return vec4(c.a > 0.0001 ? c.rgb / c.a : vec3(0.0), c.a);
}
// a frame-uv offset → a crop-uv offset
vec2 toCrop(vec2 d) { return d / uBox.zw; }
// local contrast: how much brighter than its surroundings (stars, lines of a pattern, specks of snow)
float lift(vec2 uv, float r) {
  float c = luma(tex(uv).rgb);
  vec2 e = uTexel * r;
  float m = (luma(tex(uv + vec2(e.x, 0)).rgb) + luma(tex(uv - vec2(e.x, 0)).rgb) + luma(tex(uv + vec2(0, e.y)).rgb) + luma(tex(uv - vec2(0, e.y)).rgb)
    + luma(tex(uv + e).rgb) + luma(tex(uv - e).rgb) + luma(tex(uv + vec2(e.x, -e.y)).rgb) + luma(tex(uv + vec2(-e.x, e.y)).rgb)) / 8.0;
  return c - m;
}
// the plane in front: its alpha at a frame uv, blurred by a mip bias (0 sharp .. 6 very soft)
float nextAlpha(vec2 fr, float blur) {
  if (uNextOn < 0.5) return 0.0;
  vec2 q = (fr - uNextBox.xy) / uNextBox.zw;
  if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) return 0.0;
  return texture(uNext, q, blur).a;
}
// wind: a slow sway and gusts that roll across from the left
float gust(vec2 f, float t) { return smoothstep(0.45, 0.85, fbm(vec2(f.x * 1.6 - t * 0.22, f.y * 2.4 + t * 0.03))); }

uniform vec2 uPx;            // the size of one screen pixel in crop uv (for hairlines), roughly
uniform vec4 uPane;          // pane mode: rgb of the hairline, and how present the pane is (0 = draw the layer)

// a section's hook goes here. Besides its own uniforms and the helpers above it may read uTex (this plane's texture:
// texture, textureLod and textureSize all work), uBox (the plane's crop in the frame), uLayer, uLayers, uTime,
// uLight, uAspect and uWind. It must not depend on uFx: effect numbers are the engine's own and may change.
/*HOOK*/

void main() {
  if (uPane.a > 0.0) {
    // a pane of glass the size of the painting, with a hairline round it and tick marks at the corners
    vec2 d = min(vUv, 1.0 - vUv) / uPx;
    float edge = 1.0 - smoothstep(0.6, 1.6, min(d.x, d.y));
    vec2 c = min(vUv, 1.0 - vUv);
    float tick = (1.0 - smoothstep(0.6, 1.6, min(d.x, d.y) - 0.0)) ;
    float corner = step(c.x, 0.06) * step(c.y, 0.06);
    float a = (edge * (0.55 + 0.45 * corner) + 0.035) * uPane.a;
    o = vec4(uPane.rgb * a, a);
    return;
  }
  float t = uTime;
  vec2 uv = vUv;
  vec2 f = vF;
  vec3 add = vec3(0.0);
  float mulL = 1.0;

  // the pointer brushes near things aside (foliage, flowers, pines): uLight.xy is the pointer in frame uv
  vec2 toP = (f - uLight.xy) * vec2(uAspect, 1.0);
  float nearP = exp(-dot(toP, toP) / 0.012) * uLight.z;

  if (uFx == 8 || uFx == 7 || uFx == 16 || uFx == 10) {
    // foliage, pines, snowy pines, the cypress: anchored at their foot, they sway more toward their tips
    float h = 1.0 - vUv.y;
    float w = pow(clamp(h, 0.0, 1.0), uP.z);
    if (uFx == 10) w *= smoothstep(0.58, 0.72, vUv.x); // only the cypress, not the arch
    float g = gust(f, t);
    float sway = (sin(t * uP.y + f.y * 7.0 + noise(f * 6.0 + t * 0.3) * 3.0) * 0.55 + g * 1.3) * (1.0 + uWind * 2.2);
    vec2 d = vec2(sway * uP.x, -abs(sway) * uP.x * 0.25) * w;
    d += normalize(toP + 1e-4) * nearP * uP.w * w; // brushed
    uv -= toCrop(d) * uDetail;
  } else if (uFx == 12) {
    // the hillside: flower heads nod, gusts comb the grass
    vec4 c0 = tex(uv);
    float sat = max(c0.r, max(c0.g, c0.b)) - min(c0.r, min(c0.g, c0.b));
    float flower = smoothstep(0.35, 0.6, sat) * (1.0 - smoothstep(0.0, 0.15, c0.g - max(c0.r, c0.b)));
    float g = gust(f, t);
    float nod = (sin(t * 1.7 + f.x * 31.0 + f.y * 17.0) * (0.35 + flower * 0.9) + g * 0.9) * (1.0 + uWind * 2.2);
    vec2 d = vec2(nod * uP.x * (0.4 + 0.6 * vUv.y), 0.0);
    d += normalize(toP + 1e-4) * nearP * uP.w;
    uv -= toCrop(d) * uDetail;
    mulL *= 1.0 + g * 0.07 * uDetail;
  } else if (uFx == 15) {
    // cranes: each bird rides its own slow swell; the sine across x bends wings a little, like a wingbeat
    uv.y -= toCrop(vec2(0.0, sin(t * 1.15 + f.x * 52.0) * uP.x + sin(t * 2.6 + f.x * 140.0) * uP.y)).y * uDetail;
  } else if (uFx == 6) {
    // the river runs toward you and breaks the light
    vec4 c0 = tex(uv);
    float water = smoothstep(0.03, 0.12, c0.b - c0.g) * smoothstep(0.45, 0.7, luma(c0.rgb));
    vec2 q = vec2(f.x * 90.0, f.y * 260.0 - t * 1.8);
    uv += toCrop(vec2(noise(q) - 0.5, noise(q + 7.3) - 0.5) * vec2(0.0016, 0.0012)) * water * uDetail;
    vec2 gq = vec2(f.x * 700.0, f.y * 1500.0 - t * 6.0);
    float glint = smoothstep(0.86, 0.98, noise(gq)) * smoothstep(0.3, 0.8, noise(gq * 0.11 + 3.1));
    add += vec3(0.9, 0.97, 1.0) * glint * water * 0.6 * uDetail;
  } else if (uFx == 5) {
    // the cumulus billows (slowly), the sun's haze breathes
    vec4 c0 = tex(uv);
    float cloud = smoothstep(0.62, 0.86, luma(c0.rgb)) * (1.0 - smoothstep(0.55, 0.75, f.y));
    vec2 w = vec2(fbm(f * 5.0 + vec2(t * 0.025, 0.0)), fbm(f * 5.0 + vec2(3.7, -t * 0.02))) - 0.5;
    uv += toCrop(w * 0.006) * cloud * uDetail;
  } else if (uFx == 3) {
    // the sea of clouds breathes, a swell running toward you
    float sw = sin(t * 0.5 + f.y * 18.0 + fbm(f * 4.0) * 4.0);
    uv += toCrop(vec2(sw * 0.0009, sw * 0.0006)) * smoothstep(0.62, 0.9, f.y) * uDetail;
  }

  vec4 c = tex(uv);
  vec3 rgb = c.rgb;
  float a = c.a;

  if (uFx == 19) {
    // an inserted plane (the time, a wordmark): a contact shadow from the plane in front, and a little air
    float sh = nextAlpha(f + uP.zw, 3.5);
    rgb *= 1.0 - sh * uP.x;
  } else if (uFx == 1) {
    // stars twinkle; now and then a shooting star
    float s = clamp(lift(uv, 3.0) * 4.0, 0.0, 1.0);
    float tw = 0.5 + 0.5 * sin(t * (1.3 + hash(floor(f * 600.0)) * 2.5) + hash(floor(f * 600.0) + 3.0) * 6.28);
    rgb += vec3(0.85, 0.95, 1.0) * s * (tw * 0.9 - 0.25) * uDetail;
    if (uQ.w > 0.0 && uQ.w < 1.0) {
      vec2 dir = vec2(cos(uQ.z), sin(uQ.z));
      vec2 head = uQ.xy + dir * uQ.w * 0.32;
      vec2 rel = (f - head) * vec2(uAspect, 1.0);
      float along = dot(rel, vec2(dir.x * uAspect, dir.y) / length(vec2(dir.x * uAspect, dir.y)));
      float across = length(rel - along * vec2(dir.x * uAspect, dir.y) / length(vec2(dir.x * uAspect, dir.y)));
      float tail = smoothstep(-0.12, 0.0, along) * (1.0 - smoothstep(0.0, 0.004, along));
      float streak = tail * exp(-across * across / 0.0000035) * (1.0 + along * 7.0) * sin(uQ.w * 3.14159);
      rgb += vec3(0.9, 0.97, 1.0) * max(streak, 0.0) * 1.4;
    }
  } else if (uFx == 9) {
    // the moon's glow breathes; the flat blue has the weave of a canvas
    vec2 mr = (f - uP.xy) * vec2(uAspect, 1.0);
    float g = exp(-dot(mr, mr) / 0.0011) * (0.16 + 0.05 * sin(t * 0.6));
    rgb += vec3(0.55, 0.65, 1.0) * g;
  } else if (uFx == 11) {
    // the stairs: a slow band of light climbs them, step by step, every few seconds
    vec2 a0 = vec2(0.22, 1.0), a1 = vec2(0.81, 0.38);
    vec2 ax = a1 - a0;
    float p = clamp(dot(f - a0, ax) / dot(ax, ax), 0.0, 1.0);
    float band = fract(t / uP.x);
    float lit = exp(-pow((p - band * 1.25 + 0.1) / 0.035, 2.0)) * smoothstep(0.6, 0.85, luma(rgb));
    rgb += vec3(1.0, 0.98, 0.92) * lit * 0.14 * uDetail;
  } else if (uFx == 13) {
    // the seigaiha: moonlight runs over the wave-scales in a slow diagonal swell
    float l = clamp(lift(uv, 2.0) * 6.0, 0.0, 1.0);
    float wave = smoothstep(0.55, 1.0, sin((f.x * 1.1 + f.y * 0.7) * 7.0 - t * 0.55) * 0.5 + 0.5);
    rgb += vec3(0.75, 0.85, 1.0) * l * wave * 0.16 * uDetail;
  } else if (uFx == 14 || uFx == 16) {
    // snow glitters where the light catches it
    float snow = smoothstep(0.72, 0.85, luma(rgb));
    vec2 cell = floor(f * vec2(1400.0, 800.0));
    float sp = step(0.9975, hash(cell + floor(t * 2.5 + hash(cell) * 10.0)));
    rgb += vec3(1.0) * sp * snow * 0.55 * uDetail;
  } else if (uFx == 17) {
    // the shaft of light breathes; the pointer is a candle that warms the dark
    float shaft = smoothstep(0.08, 0.3, luma(rgb));
    mulL *= 1.0 + shaft * (0.10 * sin(t * 0.37) + 0.05 * sin(t * 1.13 + 1.7));
    vec2 lp = (f - uLight.xy) * vec2(uAspect, 1.0);
    rgb += vec3(1.0, 0.72, 0.42) * exp(-dot(lp, lp) / 0.05) * 0.09 * uLight.z;
  } else if (uFx == 18) {
    // the figure: relief lit by the pointer's candle. A normal from the paint's own light and shade.
    vec2 e = uTexel * 2.0;
    float lx = luma(tex(uv + vec2(e.x, 0)).rgb) - luma(tex(uv - vec2(e.x, 0)).rgb);
    float ly = luma(tex(uv + vec2(0, e.y)).rgb) - luma(tex(uv - vec2(0, e.y)).rgb);
    vec3 n = normalize(vec3(-lx * 6.0, ly * 6.0, 1.0));
    vec2 lp2 = mix(vec2(0.2, 0.05), uLight.xy, uLight.z); // at rest the painting's own light, high on the left
    vec3 L = normalize(vec3((lp2 - f) * vec2(uAspect, -1.0), 0.35));
    float lam = max(dot(n, L), 0.0);
    vec2 dp = (f - uLight.xy) * vec2(uAspect, 1.0);
    float fall = mix(1.0, exp(-dot(dp, dp) / 0.09), uLight.z);
    float k = mix(0.82, 0.55, uLight.z) + lam * mix(0.3, 0.95, uLight.z) * fall;
    rgb *= mix(1.0, k, uP.x);
    rgb += vec3(1.0, 0.75, 0.45) * pow(lam, 8.0) * fall * 0.12 * uLight.z * smoothstep(0.35, 0.7, luma(rgb));
  }

  rgb = rgb * mulL + add;
  { vec4 hk = hook(vec4(rgb, a), f, uv); rgb = hk.rgb; a = hk.a; }

  // haze over the plane (the exploded view lays air between planes; dims)
  rgb = mix(rgb, uTint.rgb, uTint.a);

  // a dissolve with a soft, painterly edge
  float n = fbm(f * vec2(uAspect, 1.0) * 4.0 + 3.0) * 0.9 + hash(f * 913.0) * 0.1;
  float r = uReveal * 1.25 - 0.125;
  float vis = smoothstep(r + 0.12, r - 0.02, n);
  a *= vis * uOpacity;
  rgb += vec3(1.0) * (1.0 - smoothstep(0.0, 0.06, abs(n - r - 0.05))) * step(0.001, uReveal) * step(uReveal, 0.999) * 0.15 * a;

  o = vec4(rgb * a, a);
}`;

const POINT_VS = `#version 300 es
in vec4 aP;                   // x, y (0..1 in the band), z (0..1 between its planes), seed
uniform mat4 uVP;
uniform vec2 uFrame;
uniform vec2 uZ;              // the band's depth range
uniform float uTime;
uniform int uKind;
uniform float uPx;            // px per world unit at distance 1 (for sizes)
uniform vec3 uEye;
out float vSeed;
out float vFade;
out float vSpin;
void main() {
  float s = aP.w;
  float t = uTime;
  vec2 q = aP.xy;
  float z = mix(uZ.x, uZ.y, aP.z);
  float size;
  if (uKind == 0) {          // snow: falls, wanders, drifts with the wind
    q.y = fract(q.y + t * (0.025 + s * 0.03));
    q.x = fract(q.x + t * 0.008 + sin(t * (0.4 + s) + s * 30.0) * 0.004);
    size = 0.0045 + s * 0.007;
  } else if (uKind == 1) {   // petals: carried on the wind, tumbling
    q.x = fract(q.x + t * (0.018 + s * 0.02));
    q.y = fract(q.y + t * 0.006 + sin(t * 0.8 + s * 20.0) * 0.01);
    size = 0.022 + s * 0.016;
  } else if (uKind == 2) {   // pollen in the sun: hangs, rises a little
    q.x = fract(q.x + t * 0.006 + sin(t * 0.3 + s * 40.0) * 0.01);
    q.y = fract(q.y - t * (0.004 + s * 0.006));
    size = 0.002 + s * 0.003;
  } else {                   // motes in the shaft: slow, rising, turning
    q.x = fract(q.x + sin(t * 0.2 + s * 50.0) * 0.015 + t * 0.002);
    q.y = fract(q.y - t * (0.006 + s * 0.008));
    size = 0.0016 + s * 0.0028;
  }
  float sc = (${D.toFixed(1)} - z) / ${D.toFixed(1)};
  vec3 p = vec3((q.x - 0.5) * uFrame.x * sc * 1.1, (0.5 - q.y) * uFrame.y * sc * 1.1, z);
  vec4 clip = uVP * vec4(p, 1.0);
  gl_Position = clip;
  float dist = max(0.3, distance(p, uEye));
  gl_PointSize = clamp(size * uPx / dist, 1.0, 64.0);
  vSeed = s;
  vFade = smoothstep(0.0, 0.06, q.y) * (1.0 - smoothstep(0.94, 1.0, q.y)) * smoothstep(0.0, 0.05, q.x) * (1.0 - smoothstep(0.95, 1.0, q.x));
  vSpin = t * (0.6 + s * 1.5) + s * 20.0;
}`;

const POINT_FS = `#version 300 es
precision highp float;
precision highp int;
in float vSeed;
in float vFade;
in float vSpin;
uniform int uKind;
uniform vec3 uColor;
uniform float uAlpha;
uniform float uTime;
uniform vec3 uLight;
out vec4 o;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float a;
  vec3 c = uColor;
  if (uKind == 1) {
    float cs = cos(vSpin), sn = sin(vSpin);
    p = mat2(cs, -sn, sn, cs) * p;
    p.y *= 1.0 + 0.8 * abs(sin(vSpin * 0.7));  // a petal turning edge-on
    a = 1.0 - smoothstep(0.55, 0.75, length(p * vec2(1.0, 1.7)));
    c *= 0.8 + 0.35 * (1.0 - length(p));
  } else {
    a = exp(-dot(p, p) * 3.0);
    if (uKind == 3) a *= 0.6 + 0.4 * sin(uTime * (1.0 + vSeed * 2.0) + vSeed * 40.0);
  }
  a *= vFade * uAlpha * (0.55 + 0.45 * vSeed);
  o = vec4(c * a, a);
}`;

const HOOK_DEFAULT = "vec4 hook(vec4 c, vec2 f, vec2 uv) { return c; }";

function compile(gl, vs, fs) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
  const u = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const info = gl.getActiveUniform(p, i);
    u[info.name] = gl.getUniformLocation(p, info.name);
  }
  return { p, u };
}

// images are shared by every diorama on the page (decoded once); each GL context makes its own textures
const images = new Map();
function loadImage(url) {
  if (!images.has(url)) {
    images.set(
      url,
      new Promise((resolve, reject) => {
        const img = new Image();
        img.decoding = "async";
        img.onload = () => (img.decode ? img.decode().catch(() => {}) : Promise.resolve()).then(() => resolve(img));
        img.onerror = () => reject(new Error(`could not load ${url}`));
        img.src = url;
      }),
    );
  }
  return images.get(url);
}
// alpha at low resolution, for picking which layer is under a point
const alphaMaps = new WeakMap();
function alphaMap(img) {
  if (alphaMaps.has(img)) return alphaMaps.get(img);
  const w = Math.max(1, Math.min(256, img.naturalWidth));
  const h = Math.max(1, Math.round((img.naturalHeight * w) / img.naturalWidth));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const x = c.getContext("2d", { willReadFrequently: true });
  x.drawImage(img, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data;
  const a = new Uint8Array(w * h);
  for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3];
  const map = { w, h, a };
  alphaMaps.set(img, map);
  return map;
}

const HINGES = { top: 1, bottom: 2, left: 3, right: 4 };
const outE = (p) => 1 - Math.pow(1 - p, 3);

/** How a plane leaves and enters in a strike-and-hang, read from where it sits in the frame (a scene may override it
 *  with `route` on the layer): a backcloth and small upper pieces fly (up), wide pieces on the floor trap (down),
 *  pieces against one side track into that wing, the rest track to the nearer wing. Returns the offset (frame
 *  widths / heights) that puts it just out of sight, and its kind. */
export function routeOf(L) {
  const [x, y, w, h] = L.box;
  const left = x < 0.02, right = x + w > 0.98, bottom = y + h > 0.95;
  const fly = { kind: "fly", x: 0, y: -(y + h) - 0.2 };
  const trap = { kind: "trap", x: 0, y: 1 - y + 0.2 };
  const track = (dir) => ({ kind: "track", x: dir < 0 ? -(x + w) - 0.2 : 1 - x + 0.2, y: 0 });
  const k = L.route;
  if (k === "fly") return fly;
  if (k === "trap") return trap;
  if (k === "left") return track(-1);
  if (k === "right") return track(1);
  if (w > 0.97 && h > 0.97) return fly;
  if (bottom && w >= 0.6) return trap;
  if (left && !right) return track(-1);
  if (right && !left) return track(1);
  if (y + h / 2 < 0.5) return fly;
  if (bottom) return trap;
  return track(x + w / 2 < 0.5 ? -1 : 1);
}
// the strike-and-hang's clock (seconds)
const CH = { exitStagger: 0.12, exitDur: 0.6, bare: 0.18, enterStagger: 0.15, enterDur: 0.8, settle: 0.45 };
function changeLength(nOut, nIn) {
  const exits = (nOut - 1) * CH.exitStagger + CH.exitDur;
  return exits + CH.bare + (nIn - 1) * CH.enterStagger + CH.enterDur + CH.settle;
}

/** Which size of the layers to load: `l` (2048-wide frame) on big or dense screens, `s` (1280) elsewhere.
 *  `?q=low|high` in the address pins it. */
export function pickTier() {
  const q = new URLSearchParams(location.search).get("q");
  if (q === "low") return "s";
  if (q === "high") return "l";
  const px = Math.max(innerWidth, innerHeight) * Math.min(devicePixelRatio || 1, 2);
  const slow = (navigator.hardwareConcurrency || 8) <= 4 || navigator.connection?.saveData;
  return px > 1800 && !slow ? "l" : "s";
}

// asked once: every room asks, and each test context made counts against the browser's few until it is collected
let SUPPORTED;
export function supported() {
  if (SUPPORTED !== undefined) return SUPPORTED;
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    SUPPORTED = !!gl;
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {
    SUPPORTED = false;
  }
  return SUPPORTED;
}

/** Fetch and decode scenes' layers ahead of time (shared with every diorama), reporting each layer as it lands:
 *  onLayer({ id, z, kb, done, total }), where kb comes from the manifest-sized files. Resolves when all are in. */
export function preload(ids, { base = "assets/scenes/", tier = pickTier(), onLayer } = {}) {
  const jobs = [];
  for (const id of [].concat(ids)) {
    const sc = SCENES[id];
    if (!sc) continue;
    sc.layers.forEach((L, z) => jobs.push({ id, z, kb: L.kb?.[tier] ?? 0, url: `${base}${id}-z${z}-${tier}.webp` }));
  }
  let done = 0;
  return Promise.all(
    jobs.map((j) =>
      loadImage(j.url).then((img) => {
        done++;
        onLayer?.({ id: j.id, z: j.z, kb: j.kb, done, total: jobs.length });
        return img;
      }),
    ),
  );
}

export class Diorama {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {object} o  base: URL of the layer files (with a trailing slash); tier: "l" | "s"; dpr: cap on the pixel
   *                    ratio (default 1.5); detail: 0..1 shader life (default 1); transparent: keep the canvas clear
   *                    behind the scene (default false: the scene's own colour); overscan: how much bigger than the
   *                    screen the painting is drawn, so parallax never shows an edge (default 1.08); particles:
   *                    false leaves a scene's particles (petals, snow, motes) out of this view only (default true);
   *                    air: [r, g, b] 0..1, the colour of the air between parted planes (default: the scene's own)
   */
  constructor(canvas, o = {}) {
    this.canvas = canvas;
    this.base = o.base ?? "assets/scenes/";
    this.tier = o.tier ?? pickTier();
    this.dprCap = o.dpr ?? 1.5;
    this.detail = o.detail ?? 1;
    this.particles = o.particles ?? true;
    this.air = o.air ?? null;
    this.transparent = !!o.transparent;
    this.overscan = o.overscan ?? 1.08;
    this.fitMode = o.fit ?? "cover";
    this.hook = o.hook ?? HOOK_DEFAULT; // a section's own GLSL: vec4 hook(vec4 c, vec2 f, vec2 uv) (see the brief)
    this.uniforms = o.uniforms ?? {}; // values for the hook's own uniforms, set every draw: { uName: number | [..] }
    this.poses = new Map(); // scene id → [pose per plane]
    this.insert = null; // { canvas, box, after, at, shadow, offset } a plane of your own between two of the scene's
    this.changing = null; // a strike-and-hang in progress
    this.pinned = o.tier != null || new URLSearchParams(location.search).has("q"); // a chosen tier: no governor
    const gl = canvas.getContext("webgl2", { alpha: this.transparent, premultipliedAlpha: true, antialias: false, powerPreference: "high-performance" });
    if (!gl) throw new Error("WebGL2 unavailable");
    this.gl = gl;
    this.lost = false;
    this.scene = null; // the id shown (or arriving)
    this.from = null; // the id leaving, during a transition
    this.mix = 1; // 0..1 progress of the transition
    this.textures = new Map(); // url → WebGLTexture (this context's)
    this.view = { look: [0, 0], push: 0, explode: 0, orbit: [0, 0], light: [0.5, 0.5, 0], wind: 0, spread: 1.6, zoom: 1, panes: 1, paneColor: [1, 1, 1], opacity: 1, dim: 0, tint: [0, 0, 0], dolly: 1, depth: 1, swing: 0 };
    this.target = { look: [0, 0], push: 0, explode: 0, orbit: [0, 0], light: [0.5, 0.5, 0], wind: 0 };
    this.reveal = null; // optional per-layer reveal override: [r0, r1, ...] (intros)
    this.time = 0;
    this.star = { next: 4, x: 0, y: 0, a: 0, p: -1 };
    this.#init();
    canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      this.lost = true;
    });
    canvas.addEventListener("webglcontextrestored", () => {
      this.lost = false;
      this.textures.clear();
      if (this.insert) this.insert.tex = null;
      this.extra = null;
      this.#init();
      for (const id of [this.from, this.scene]) if (id) this.load(id);
    });
    // the canvas is measured when its size changes (told by a ResizeObserver, or by the room's own d.resize()), never
    // in render(): a frame that read the layout would make the browser lay the page out again on the spot, after
    // whatever the other loops of that frame had already written
    this.stale = false;
    if (window.ResizeObserver) {
      this.ro = new ResizeObserver((entries) => {
        const r = entries[entries.length - 1].contentRect;
        if (Math.abs(r.width - this.cw) > 0.5 || Math.abs(r.height - this.ch) > 0.5) this.stale = true;
      });
      this.ro.observe(canvas);
    }
    this.resize();
  }

  #init() {
    const gl = this.gl;
    this.layer = compile(gl, LAYER_VS, LAYER_FS.replace("/*HOOK*/", this.hook));
    this.point = compile(gl, POINT_VS, POINT_FS);
    // the layer mesh: a grid in crop uv
    const [cx, cy] = GRID;
    const verts = [];
    for (let j = 0; j < cy; j++)
      for (let i = 0; i < cx; i++) {
        const u0 = i / cx, u1 = (i + 1) / cx, v0 = j / cy, v1 = (j + 1) / cy;
        verts.push(u0, v0, u1, v0, u0, v1, u0, v1, u1, v0, u1, v1);
      }
    this.gridCount = verts.length / 2;
    this.gridVao = gl.createVertexArray();
    gl.bindVertexArray(this.gridVao);
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(this.layer.p, "aUv");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    // particles: one buffer of seeds, drawn in slices per band
    const N = 600;
    const pts = new Float32Array(N * 4);
    for (let i = 0; i < N; i++) {
      const h = (k) => {
        let x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
        return x - Math.floor(x);
      };
      pts.set([h(1), h(2), h(3), h(4)], i * 4);
    }
    this.pointMax = N;
    this.pointVao = gl.createVertexArray();
    gl.bindVertexArray(this.pointVao);
    const pb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, pb);
    gl.bufferData(gl.ARRAY_BUFFER, pts, gl.STATIC_DRAW);
    const ploc = gl.getAttribLocation(this.point.p, "aP");
    gl.enableVertexAttribArray(ploc);
    gl.vertexAttribPointer(ploc, 4, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    this.aniso = gl.getExtension("EXT_texture_filter_anisotropic");
  }

  url(id, z) {
    return `${this.base}${id}-z${z}-${this.tier}.webp`;
  }

  /** Load a scene's layers into this context (decoded images are shared between dioramas). */
  async load(id) {
    const sc = SCENES[id];
    if (!sc) throw new Error(`no scene ${id}`);
    await Promise.all(
      sc.layers.map(async (_, z) => {
        const url = this.url(id, z);
        const img = await loadImage(url);
        if (this.textures.has(url) || this.lost) return;
        const gl = this.gl;
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
        gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        if (this.aniso) gl.texParameterf(gl.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4);
        this.textures.set(url, { tex, w: img.naturalWidth, h: img.naturalHeight, img });
      }),
    );
  }

  /** Free a scene's textures in this context (its decoded images stay cached for the page). */
  unload(id) {
    const sc = SCENES[id];
    if (!sc || id === this.scene || id === this.from) return;
    sc.layers.forEach((_, z) => {
      const url = this.url(id, z);
      const t = this.textures.get(url);
      if (t) {
        this.gl.deleteTexture(t.tex);
        this.textures.delete(url);
      }
    });
  }

  /** Show a scene at once. */
  async show(id) {
    await this.load(id);
    this.scene = id;
    this.from = null;
    this.mix = 1;
  }

  /** Go to another scene: the old one dissolves front to back while the new one arrives from the back forward. */
  go(id, { duration = 1.6 } = {}) {
    if (id === this.scene && !this.from) return Promise.resolve();
    const start = () => {
      if (!this.scene) {
        this.scene = id;
        return Promise.resolve();
      }
      this.onMixed?.(); // a transition cut short still resolves
      this.from = this.scene === id ? this.from : this.scene;
      this.scene = id;
      this.mix = 0;
      this.mixDur = duration;
      return new Promise((res) => (this.onMixed = res));
    };
    return this.loaded(id) ? start() : this.load(id).then(start);
  }

  /** A plane's pose, for a section to move by hand (or tween with GSAP): the live object for plane z of a scene (the
   *  one shown, by default). x: frame widths (right), y: frame heights (down), z: world units (toward you), hinge:
   *  "top" | "bottom" | "left" | "right" and angle (radians: the free edge comes toward you), roll (radians, a swing in
   *  the picture's plane about pivot, crop uv), alpha (0..1). */
  pose(z, id = this.scene) {
    const sc = SCENES[id];
    if (!sc) return null;
    if (!this.poses.has(id)) this.poses.set(id, sc.layers.map(() => ({ x: 0, y: 0, z: 0, hinge: null, angle: 0, roll: 0, pivot: [0.5, 0], alpha: 1 })));
    return this.poses.get(id)[z];
  }

  /** Strike the scene shown and hang another: its planes leave front first, each by its route (fly, trap, track), the
   *  stage stands bare for a beat, then the new planes come in back first and settle (flown pieces swing on their
   *  lines). About 2.4 s. Called again mid-change, it finishes the old one at once. `instant` swaps with no motion. */
  change(id, { instant = false } = {}) {
    if (!SCENES[id]) return Promise.reject(new Error(`no scene ${id}`));
    if (this.changing) this.#endChange();
    if (id === this.scene && !this.from) return Promise.resolve();
    const start = () => {
      if (instant || !this.scene) {
        this.onMixed?.();
        this.onMixed = null;
        this.from = null;
        this.scene = id;
        this.mix = 1;
        return Promise.resolve();
      }
      this.onMixed?.();
      this.onMixed = null;
      this.from = this.scene;
      this.scene = id;
      this.mix = 0;
      const nOut = SCENES[this.from].layers.length, nIn = SCENES[id].layers.length;
      this.changing = { el: 0, len: changeLength(nOut, nIn), nOut, nIn, exitEnd: (nOut - 1) * CH.exitStagger + CH.exitDur };
      return new Promise((res) => (this.changing.done = res));
    };
    return this.loaded(id) ? start() : this.load(id).then(start);
  }

  /** Whether a strike-and-hang is running. */
  get busy() {
    return !!this.changing || !!this.from;
  }

  #endChange() {
    const c = this.changing;
    if (!c) return;
    this.changing = null;
    this.from = null;
    this.mix = 1;
    c.done?.();
  }

  // the offset a change gives plane z of the scene leaving (out) or arriving (in) at this moment
  #routePose(id, z, out) {
    const c = this.changing;
    const L = SCENES[id].layers[z];
    const r = routeOf(L);
    const P = { x: 0, y: 0, roll: 0, alpha: 1 };
    if (out) {
      const k = c.nOut - 1 - z; // front first
      const p = clamp((c.el - k * CH.exitStagger) / CH.exitDur);
      P.x = r.x * p * p;
      P.y = r.y * p * p;
      if (p >= 1) P.alpha = 0;
      return P;
    }
    const t0 = c.exitEnd + CH.bare + z * CH.enterStagger; // back first
    const p = clamp((c.el - t0) / CH.enterDur);
    if (c.el < t0) {
      P.alpha = 0;
      return P;
    }
    const q = 1 - outE(p);
    P.x = r.x * q;
    P.y = r.y * q;
    if (p >= 1) {
      // settling: a flown piece swings on its lines, a tracked one clacks into its groove, a trapped one bumps up
      const tau = c.el - t0 - CH.enterDur;
      const k = Math.exp(-tau * 6) * Math.sin(tau * 15);
      const full = L.box[2] > 0.97 && L.box[3] > 0.97;
      if (r.kind === "fly") P.roll = (full ? 0.004 : 0.012) * Math.exp(-tau * 4.5) * Math.sin(tau * 10);
      else if (r.kind === "track") P.x = -Math.sign(r.x) * 0.01 * k;
      else P.y = -0.006 * k;
    }
    return P;
  }

  /** Free this context's textures (when it is far off screen); wake() brings the scene back. */
  sleep() {
    for (const t of this.textures.values()) this.gl.deleteTexture(t.tex);
    this.textures.clear();
    if (this.insert?.tex) {
      this.gl.deleteTexture(this.insert.tex);
      this.insert.tex = null;
    }
    for (const t of this.extra?.values() ?? []) this.gl.deleteTexture(t);
    this.extra = null;
    this.asleep = true;
  }

  wake() {
    if (!this.asleep) return Promise.resolve();
    this.asleep = false;
    return Promise.all([this.from, this.scene].filter(Boolean).map((id) => this.load(id)));
  }

  /** Whether a scene's layers are all in this context. */
  loaded(id) {
    return SCENES[id]?.layers.every((_, z) => this.textures.has(this.url(id, z)));
  }

  /** Set where the view is heading; it eases there (look: pointer -1..1; push 0..1; explode 0..1; orbit radians;
   *  light: [x, y] in frame uv and its strength 0..1). Pass `now: true` to jump. */
  set(v, now = false) {
    for (const k of ["look", "push", "explode", "orbit", "light", "wind"]) if (v[k] !== undefined) this.target[k] = Array.isArray(v[k]) ? [...v[k]] : v[k];
    for (const k of ["spread", "zoom", "panes", "paneColor", "opacity", "dim", "tint", "dolly", "depth", "swing"]) if (v[k] !== undefined) this.view[k] = v[k];
    if (now) for (const k of ["look", "push", "explode", "orbit", "light", "wind"]) this.view[k] = Array.isArray(this.target[k]) ? [...this.target[k]] : this.target[k];
  }

  /** Measure the canvas (its CSS size) and size its pixels to match. Call it from a ResizeObserver. */
  resize() {
    const r = this.canvas.getBoundingClientRect();
    this.stale = false;
    this.cw = Math.max(1, r.width);
    this.ch = Math.max(1, r.height);
    this.#fit();
  }

  // the canvas's pixels for its CSS size (cw × ch) at the pixel ratio (the screen's, capped, and the governor's cap)
  #fit() {
    const dpr = Math.min(devicePixelRatio || 1, this.dprCap);
    this.dpr = dpr;
    const w = Math.round(this.cw * dpr), h = Math.round(this.ch * dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  // ── the camera for a scene, from the eased view ──
  #camera(sc) {
    const A = sc.frame[0] / sc.frame[1];
    const aspect = this.cw / this.ch;
    const v = this.view;
    // cover: the painting fills the canvas (plus overscan); contain: it fits inside it
    const over = this.overscan;
    let visH = aspect > A ? A / aspect : 1;
    if (this.fitMode === "contain") visH = aspect > A ? 1 : A / aspect;
    visH /= over;
    const visW = visH * aspect;
    // narrower than the painting: slide the window (a lens shift, no parallax) to keep the scene's focus in view
    const fx = (sc.focus[0] - 0.5) * A, fy = (0.5 - sc.focus[1]);
    const mx = Math.max(0, (A - visW) / 2), my = Math.max(0, (1 - visH) / 2);
    const cx = this.fitMode === "cover" ? clamp(fx, -mx, mx) : 0;
    const cy = this.fitMode === "cover" ? clamp(fy, -my, my) : 0;
    // dolly zoom: the camera backs off by `dolly` while the lens narrows to match, so the subject's plane keeps its
    // size and everything behind it grows (and everything in front shrinks)
    const k = Math.max(0.2, v.dolly);
    const fov = 2 * Math.atan(visH / 2 / D / k);
    // the camera slides with the look while still aimed at the subject's depth (so nearer planes go one way, farther
    // ones the other), dollies in with the push, and backs off and swings round the planes with explode/orbit
    const zF = sc.focusZ;
    const amp = 0.12;
    const ex = v.explode;
    const n = sc.layers.length;
    const back = (1 + ex * (0.55 + n * 0.22)) * v.zoom;
    const yaw = v.orbit[0] - ex * 0.72 + v.look[0] * ex * 0.3;
    const pitch = v.orbit[1] + ex * 0.24 - v.look[1] * ex * 0.15;
    const target = [0, 0, zF];
    const lx = v.look[0] * amp * (1 - ex), ly = -v.look[1] * amp * 0.6 * (1 - ex);
    const r = (D - zF) * back * k - v.push * 1.9;
    const eye = [
      lx + Math.sin(yaw) * Math.cos(pitch) * r,
      ly + Math.sin(pitch) * r,
      zF + Math.cos(yaw) * Math.cos(pitch) * r,
    ];
    const view = m4.lookAt(eye, target, [0, 1, 0]);
    // framing a narrow screen is a lens shift (the window slides, the camera stays): the layers stay composed
    const sx = ((cx * (1 - ex)) / (visW / 2)), sy = ((cy * (1 - ex)) / (visH / 2));
    const proj = m4.perspective(fov, aspect, 0.05, 80, sx, sy);
    return { vp: m4.mul(proj, view), eye, A, fov, aspect };
  }

  /** Where a layer's plane is: depth at its top and bottom edge, and the depth that sets its scale (top, bottom).
   *  At rest the ground planes recede and every plane is scaled to compose into the painting; exploded, the planes
   *  become a stack of equal, flat cards spaced evenly through the subject's depth. */
  #plane(sc, z, ex) {
    const L = sc.layers[z];
    const n = sc.layers.length;
    const dk = this.view.depth;
    const zt = sc.focusZ + ((L.z ?? L.zTop) - sc.focusZ) * dk, zb = sc.focusZ + ((L.z ?? L.zBottom) - sc.focusZ) * dk;
    const card = sc.focusZ + (z - (n - 1) / 2) * this.view.spread;
    const top = zt + (card - zt) * ex, bottom = zb + (card - zb) * ex;
    // the scale: from the rest depth (composed) to 1 (cards of one size)
    const st = zt * (1 - ex), sb = zb * (1 - ex);
    return [top, bottom, st, sb];
  }

  #fxParams(sc, id, z, L) {
    const P = [0, 0, 0, 0];
    switch (L.fx) {
      case "foliage": return [0.0035, 1.1, 1.6, 0.012];
      case "pines": return [0.0009, 0.9, 2.0, 0.003];
      case "pines-snow": return [0.0012, 0.8, 1.8, 0.004];
      case "cypress": return [0.0016, 0.9, 1.3, 0.002];
      case "flowers": return [0.0011, 0, 0, 0.006];
      case "cranes": return [0.0035, 0.0007, 0, 0];
      case "stairs": return [7.5, 0, 0, 0];
      case "moon": return [0.2458, 0.206, 0, 0];
      case "relief": return [1, 0, 0, 0];
    }
    return P;
  }

  #shift(L) {
    // a floating island, a gliding flock: the whole plane moves on its own
    const t = this.time;
    if (L.fx === "float") return [Math.sin(t * 0.31) * 0.004, Math.sin(t * 0.7) * 0.008];
    if (L.fx === "cranes") return [Math.sin(t * 0.09) * 0.05, Math.sin(t * 0.13 + 1) * 0.012];
    if (L.fx === "planet") return [0, Math.sin(t * 0.11) * 0.006];
    return [0, 0];
  }

  // a section's pose plus a change's, for plane z of scene id
  #poseOf(id, z, out) {
    const P = this.poses.get(id)?.[z];
    const R = this.changing ? this.#routePose(id, z, out) : null;
    return {
      x: (P?.x ?? 0) + (R?.x ?? 0),
      y: (P?.y ?? 0) + (R?.y ?? 0),
      z: P?.z ?? 0,
      hinge: HINGES[P?.hinge] ?? 0,
      angle: P?.angle ?? 0,
      roll: (P?.roll ?? 0) + (R?.roll ?? 0) + (z > 0 ? this.view.swing * (0.5 + z / Math.max(1, SCENES[id].layers.length - 1)) : 0),
      pivot: R?.roll || (!P?.roll && this.view.swing) ? [0.5, 0] : (P?.pivot ?? [0.5, 0]),
      alpha: (P?.alpha ?? 1) * (R?.alpha ?? 1),
    };
  }

  #setUniforms() {
    const gl = this.gl;
    const { u } = this.layer;
    let unit = 2;
    for (const [k, val] of Object.entries(this.uniforms)) {
      const loc = u[k];
      if (!loc) continue;
      if (val && val.texture) {
        // a texture of the section's own (an image, a canvas): uploaded once, again when `dirty` is set
        if (!this.extra) this.extra = new Map();
        let tex = this.extra.get(val);
        if (!tex || val.dirty) {
          if (!tex) {
            tex = gl.createTexture();
            this.extra.set(val, tex);
          }
          gl.activeTexture(gl.TEXTURE0 + unit);
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, val.texture);
          gl.generateMipmap(gl.TEXTURE_2D);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          const wrap = val.repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
          val.dirty = false;
        }
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.uniform1i(loc, unit);
        unit++;
        gl.activeTexture(gl.TEXTURE0);
        continue;
      }
      if (typeof val === "number") gl.uniform1f(loc, val);
      else if (val && typeof val.i === "number") gl.uniform1i(loc, val.i);
      else if (Array.isArray(val)) gl[`uniform${val.length}fv`](loc, val);
    }
  }

  #bleed(L, ex, pose) {
    // of the frame; none where a plane's edges can be seen: exploded, orbited, lifted, or moved off its mark
    const o = this.view.orbit;
    const moved = pose ? Math.abs(pose.x) + Math.abs(pose.y) + Math.abs(pose.z) * 0.2 + (pose.hinge ? Math.abs(pose.angle) : 0) : 0;
    // (the margin comes back only in the last sliver of a release, when the planes are within a pixel or two of their
    // marks: a wider ramp let it grow while they were still apart, and the stretched edge pixels smeared for a frame)
    const e = 0.07 * Math.max(0, 1 - ex * 60) * Math.max(0, 1 - (Math.abs(o[0]) + Math.abs(o[1])) * 60) * Math.max(0, 1 - moved * 25);
    return [L.box[0] < 0.002 ? e / L.box[2] : 0, L.box[1] < 0.002 ? e / L.box[3] : 0, L.box[0] + L.box[2] > 0.998 ? e / L.box[2] : 0, L.box[1] + L.box[3] > 0.998 ? e / L.box[3] : 0];
  }

  #drawScene(id, sc, cam, revealFor, out = false) {
    const gl = this.gl;
    const v = this.view;
    const ex = v.explode;
    const { u } = this.layer;
    gl.useProgram(this.layer.p);
    gl.uniformMatrix4fv(u.uVP, false, cam.vp);
    gl.uniform2f(u.uFrame, cam.A, 1);
    gl.uniform1f(u.uAspect, cam.A);
    gl.uniform1f(u.uTime, this.time);
    gl.uniform3f(u.uLight, v.light[0], v.light[1], v.light[2]);
    gl.uniform1f(u.uDetail, this.detail);
    gl.uniform1f(u.uWind, v.wind);
    gl.uniform1i(u.uTex, 0);
    gl.uniform1i(u.uNext, 1);
    gl.uniform1i(u.uLayers, sc.layers.length);
    this.#setUniforms();
    const n = sc.layers.length;
    const bg = this.air ?? hex(sc.bg);
    sc.layers.forEach((L, z) => {
      const t = this.textures.get(this.url(id, z));
      if (!t) return;
      const r = revealFor(z, n);
      if (r <= 0) return;
      const pose = this.#poseOf(id, z, out);
      if (pose.alpha <= 0) return;
      const [zt, zb, rt, rb] = this.#plane(sc, z, ex);
      // arriving layers (in the dissolve) come from a little further back
      const arrive = (1 - r) * 0.5;
      gl.uniform2f(u.uZ, zt - arrive, zb - arrive);
      gl.uniform2f(u.uLayerZ, rt, rb);
      gl.uniform4f(u.uBox, L.box[0], L.box[1], L.box[2], L.box[3]);
      gl.uniform4fv(u.uBleed, this.#bleed(L, ex, pose));
      gl.uniform2f(u.uTexel, 1 / t.w, 1 / t.h);
      gl.uniform1i(u.uFx, FX[L.fx] ?? 0);
      gl.uniform1i(u.uLayer, z);
      const P = this.#fxParams(sc, id, z, L);
      gl.uniform4f(u.uP, P[0], P[1], P[2], P[3]);
      const s = this.star;
      gl.uniform4f(u.uQ, s.x, s.y, s.a, L.fx === "stars" ? s.p : -1);
      const [sx, sy] = this.#shift(L);
      gl.uniform3f(u.uShift, sx, sy, 0);
      gl.uniform4f(u.uPose, pose.x, pose.y, pose.z, 0);
      gl.uniform2f(u.uHinge, pose.hinge, pose.angle);
      gl.uniform3f(u.uRoll, pose.roll, pose.pivot[0], pose.pivot[1]);
      gl.uniform1f(u.uReveal, r);
      gl.uniform1f(u.uOpacity, v.opacity * pose.alpha);
      // the plane in front (contact shadows, cast shadows)
      const nt = z + 1 < n ? this.textures.get(this.url(id, z + 1)) : null;
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, nt ? nt.tex : null);
      gl.uniform1f(u.uNextOn, nt ? 1 : 0);
      if (nt) gl.uniform4fv(u.uNextBox, sc.layers[z + 1].box);
      gl.activeTexture(gl.TEXTURE0);
      // air between planes in the exploded view: farther planes take a little of the scene's colour
      const haze = ex * clamp((sc.focusZ - (L.z ?? L.zTop)) * 0.08, 0, 0.35) + v.dim;
      gl.uniform4f(u.uTint, v.dim > 0 ? v.tint[0] : bg[0], v.dim > 0 ? v.tint[1] : bg[1], v.dim > 0 ? v.tint[2] : bg[2], clamp(haze, 0, 1));
      gl.bindVertexArray(this.gridVao);
      if (ex > 0.02 && v.panes > 0) {
        // exploded: first the pane this layer is painted on (the whole frame, at the layer's depth)
        gl.uniform4f(u.uBox, 0, 0, 1, 1);
        gl.uniform4f(u.uBleed, 0, 0, 0, 0);
        gl.uniform2f(u.uPx, 1.6 / Math.max(1, this.cw * 0.45), 1.6 / Math.max(1, this.ch * 0.45));
        gl.uniform4f(u.uPane, v.paneColor[0], v.paneColor[1], v.paneColor[2], ex * v.panes * r * v.opacity * pose.alpha);
        gl.drawArrays(gl.TRIANGLES, 0, this.gridCount);
        gl.uniform4f(u.uPane, 0, 0, 0, 0);
        gl.uniform4f(u.uBox, L.box[0], L.box[1], L.box[2], L.box[3]);
        gl.uniform4fv(u.uBleed, this.#bleed(L, ex, pose));
      }
      gl.bindTexture(gl.TEXTURE_2D, t.tex);
      gl.drawArrays(gl.TRIANGLES, 0, this.gridCount);
      // particles in the gap behind the next plane
      const P2 = sc.particles;
      if (P2 && this.particles && (Array.isArray(P2.after) ? P2.after.includes(z) : P2.after === z) && this.detail > 0.3) this.#drawPoints(sc, cam, z, r * pose.alpha);
      gl.useProgram(this.layer.p);
      // a plane of the section's own (the time, a wordmark) in the gap after this one
      if (this.insert && !out && this.insert.after === z && this.insert.canvas) this.#drawInsert(id, sc, cam, z, r);
    });
  }

  // the depth (and resting depth, for its scale) of the gap after plane z, at frame height fv
  #gap(sc, z, fv, at, ex) {
    const at1 = (k) => {
      const L = sc.layers[k];
      const [zt, zb, rt, rb] = this.#plane(sc, k, ex);
      const q = clamp((fv - L.box[1]) / L.box[3]);
      return [zt + (zb - zt) * q, rt + (rb - rt) * q];
    };
    const a = at1(z);
    const b = z + 1 < sc.layers.length ? at1(z + 1) : [a[0] + 0.6, a[1] + 0.6];
    return [a[0] + (b[0] - a[0]) * at, a[1] + (b[1] - a[1]) * at];
  }

  #drawInsert(id, sc, cam, z, r) {
    const gl = this.gl;
    const I = this.insert;
    const { u } = this.layer;
    if (!I.tex || I.dirty) {
      if (!I.tex) I.tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, I.tex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, I.canvas);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      I.dirty = false;
    }
    const box = I.box ?? [0, 0, 1, 1];
    const [d, dr] = this.#gap(sc, z, box[1] + box[3] / 2, I.at ?? 0.5, this.view.explode);
    gl.uniform2f(u.uZ, d, d);
    gl.uniform2f(u.uLayerZ, dr, dr);
    gl.uniform4fv(u.uBox, box);
    gl.uniform4f(u.uBleed, 0, 0, 0, 0);
    gl.uniform2f(u.uTexel, 1 / I.canvas.width, 1 / I.canvas.height);
    gl.uniform1i(u.uFx, 19);
    gl.uniform1i(u.uLayer, z);
    const off = I.offset ?? [0.004, -0.006];
    gl.uniform4f(u.uP, I.shadow ?? 0.35, 0, off[0], off[1]);
    gl.uniform3f(u.uShift, 0, 0, 0);
    gl.uniform4f(u.uPose, 0, 0, 0, 0);
    gl.uniform2f(u.uHinge, 0, 0);
    gl.uniform3f(u.uRoll, 0, 0, 0);
    gl.uniform1f(u.uReveal, r);
    gl.uniform1f(u.uOpacity, this.view.opacity * (I.alpha ?? 1));
    const bg = this.air ?? hex(sc.bg);
    gl.uniform4f(u.uTint, bg[0], bg[1], bg[2], I.air ?? 0.08);
    const nt = z + 1 < sc.layers.length ? this.textures.get(this.url(id, z + 1)) : null;
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, nt ? nt.tex : null);
    gl.uniform1f(u.uNextOn, nt ? 1 : 0);
    if (nt) gl.uniform4fv(u.uNextBox, sc.layers[z + 1].box);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, I.tex);
    gl.bindVertexArray(this.gridVao);
    gl.drawArrays(gl.TRIANGLES, 0, this.gridCount);
  }

  #drawPoints(sc, cam, z, reveal) {
    const gl = this.gl;
    const P = sc.particles;
    const bands = Array.isArray(P.after) ? P.after : [P.after];
    const count = Math.min(this.pointMax, Math.round((P.count / bands.length) * Math.max(0.35, this.detail)));
    const ex = this.view.explode;
    const pA = this.#plane(sc, z, ex), pB = z + 1 < sc.layers.length ? this.#plane(sc, z + 1, ex) : null;
    const zA = (pA[0] + pA[1]) / 2;
    const zB = pB ? (pB[0] + pB[1]) / 2 : zA + 1.2;
    const { u } = this.point;
    gl.useProgram(this.point.p);
    gl.uniformMatrix4fv(u.uVP, false, cam.vp);
    gl.uniform2f(u.uFrame, cam.A, 1);
    gl.uniform2f(u.uZ, zA + 0.1, zB - 0.1);
    gl.uniform1f(u.uTime, this.time + z * 13.0);
    gl.uniform1i(u.uKind, PARTICLE[P.kind] ?? 0);
    gl.uniform1f(u.uPx, (this.canvas.height / 2) / Math.tan(cam.fov / 2));
    gl.uniform3f(u.uEye, cam.eye[0], cam.eye[1], cam.eye[2]);
    gl.uniform3f(u.uColor, P.color[0], P.color[1], P.color[2]);
    gl.uniform1f(u.uAlpha, reveal * this.view.opacity * (1 - this.view.dim));
    gl.bindVertexArray(this.pointVao);
    gl.drawArrays(gl.POINTS, (z * 97) % Math.max(1, this.pointMax - count), count);
  }

  /** Draw a frame. t: seconds; dt: seconds since the last frame. */
  render(t, dt) {
    if (this.lost || this.asleep || !this.scene) return;
    const gl = this.gl;
    this.time = t;
    // a governor: if frames run long for a while, draw fewer pixels and less life (once each, never back up)
    if (dt > 0 && dt < 0.25 && !this.pinned) {
      this.slow = (this.slow ?? 0) * 0.97 + (dt > 0.028 ? 1 : 0) * 0.03;
      this.frames = (this.frames ?? 0) + 1;
      if (this.frames > 90 && this.slow > 0.6) {
        if (this.dprCap > 1) this.dprCap = 1;
        else if (this.detail > 0.6) this.detail = 0.6;
        this.slow = 0;
        this.frames = 0;
      }
    }
    // ease the view toward its target
    const v = this.view, g = this.target;
    v.look[0] = damp(v.look[0], g.look[0], 4.5, dt);
    v.look[1] = damp(v.look[1], g.look[1], 4.5, dt);
    v.push = damp(v.push, g.push, 6, dt);
    v.explode = damp(v.explode, g.explode, 5, dt);
    v.orbit[0] = damp(v.orbit[0], g.orbit[0], 5, dt);
    v.orbit[1] = damp(v.orbit[1], g.orbit[1], 5, dt);
    v.light[0] = damp(v.light[0], g.light[0], 7, dt);
    v.light[1] = damp(v.light[1], g.light[1], 7, dt);
    v.light[2] = damp(v.light[2], g.light[2], 3, dt);
    v.wind = damp(v.wind, g.wind, 2.2, dt);
    // the shooting star's schedule
    const s = this.star;
    if (s.p >= 0) {
      s.p += dt / 0.9;
      if (s.p > 1) {
        s.p = -1;
        s.next = t + 6 + Math.random() * 9;
      }
    } else if (t > s.next) {
      s.p = 0;
      s.x = 0.15 + Math.random() * 0.45;
      s.y = 0.05 + Math.random() * 0.2;
      s.a = 0.35 + Math.random() * 0.35;
    }
    const ch = this.changing;
    if (ch) {
      ch.el += Math.min(dt, 0.1);
      this.mix = clamp((ch.el - ch.exitEnd) / CH.bare); // the bare beat: the colour behind goes over
      if (ch.el >= ch.len) this.#endChange();
    } else if (this.from) {
      this.mix = Math.min(1, this.mix + dt / this.mixDur);
      if (this.mix >= 1) {
        this.from = null;
        const done = this.onMixed;
        this.onMixed = null;
        done?.();
      }
    }
    // measured only when the canvas has changed size; the pixel ratio (a window moved to another screen, the governor)
    // costs nothing to look at
    if (this.stale || !window.ResizeObserver) this.resize();
    else if (Math.min(devicePixelRatio || 1, this.dprCap) !== this.dpr) this.#fit();
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    const sc = SCENES[this.scene];
    const bgA = hex(sc.bg);
    let bg = bgA;
    if (this.from) {
      const bgB = hex(SCENES[this.from].bg);
      const m = ease(this.mix);
      bg = bgB.map((c, i) => c + (bgA[i] - c) * m);
    }
    if (this.transparent) gl.clearColor(0, 0, 0, 0);
    else gl.clearColor(bg[0], bg[1], bg[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.DEPTH_TEST);
    const m = this.mix;
    const routed = !!this.changing;
    if (this.from) {
      // leaving: the front goes first, the back last
      const scB = SCENES[this.from];
      const camB = this.#camera(scB);
      if (routed) {
        if (this.changing.el < this.changing.exitEnd) this.#drawScene(this.from, scB, camB, () => 1, true);
      } else this.#drawScene(this.from, scB, camB, (z, n) => 1 - ease(clamp((m - ((n - 1 - z) / Math.max(1, n - 1)) * 0.25) / 0.45)));
    }
    const cam = this.#camera(sc);
    this.cam = cam;
    this.#drawScene(this.scene, sc, cam, (z, n) => {
      if (this.reveal) return this.reveal[z] ?? 1;
      if (!this.from || routed) return 1;
      // arriving: the back first, the front last
      return ease(clamp((m - 0.3 - (z / Math.max(1, n - 1)) * 0.25) / 0.45));
    });
  }

  /** The layer under a point on the screen (client px), front to back, or null. */
  pick(clientX, clientY) {
    if (!this.scene || !this.cam) return null;
    const sc = SCENES[this.scene];
    const r = this.canvas.getBoundingClientRect();
    const nx = ((clientX - r.left) / r.width) * 2 - 1;
    const ny = 1 - ((clientY - r.top) / r.height) * 2;
    const inv = m4.invert(this.cam.vp);
    if (!inv) return null;
    const unproject = (z) => {
      const p = m4.apply(inv, [nx, ny, z, 1]);
      return [p[0] / p[3], p[1] / p[3], p[2] / p[3]];
    };
    const a = unproject(-1), b = unproject(1);
    const dir = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const A = this.cam.A;
    for (let z = sc.layers.length - 1; z >= 0; z--) {
      const L = sc.layers[z];
      const [zt, zb, rt, rb] = this.#plane(sc, z, this.view.explode);
      // iterate: the depth of a receding plane depends on where along it the ray lands
      let fy = L.box[1] + L.box[3] / 2;
      let hit = null;
      for (let k = 0; k < 4; k++) {
        const vy = clamp((fy - L.box[1]) / L.box[3]);
        const zz = zt + (zb - zt) * vy;
        const zr = rt + (rb - rt) * vy;
        if (Math.abs(dir[2]) < 1e-6) break;
        const tt = (zz - a[2]) / dir[2];
        const p = [a[0] + dir[0] * tt, a[1] + dir[1] * tt];
        const s = (D - zr) / D;
        const f = [p[0] / (A * s) + 0.5, 0.5 - p[1] / s];
        fy = f[1];
        hit = f;
      }
      if (!hit) continue;
      const P = this.#poseOf(this.scene, z, false);
      if (P.alpha <= 0.05) continue;
      hit[0] -= P.x;
      hit[1] -= P.y;
      const cu = (hit[0] - L.box[0]) / L.box[2], cv = (hit[1] - L.box[1]) / L.box[3];
      if (cu < 0 || cu > 1 || cv < 0 || cv > 1) continue;
      const t = this.textures.get(this.url(this.scene, z));
      if (!t) continue;
      const am = alphaMap(t.img);
      const ax = Math.min(am.w - 1, Math.floor(cu * am.w)), ay = Math.min(am.h - 1, Math.floor(cv * am.h));
      if (am.a[ay * am.w + ax] > 110) return { scene: this.scene, z, name: L.name, u: hit[0], v: hit[1] };
    }
    return null;
  }

  /** Where a point of a layer lands on the screen: layer z of the scene shown, at frame uv (u, v in 0..1 of the
   *  whole painting). Returns client px { x, y } (and `behind: true` if it is behind the camera), or null before the
   *  first frame. Use it to pin labels and leader lines to the planes as they move. */
  project(z, u, v) {
    const sc = this.scene && SCENES[this.scene];
    if (!sc || !this.cam || !sc.layers[z]) return null;
    const p = m4.apply(this.cam.vp, [...this.#world(this.scene, sc, z, u, v), 1]);
    const r = this.canvas.getBoundingClientRect();
    return { x: r.left + ((p[0] / p[3] + 1) / 2) * r.width, y: r.top + ((1 - p[1] / p[3]) / 2) * r.height, behind: p[3] <= 0 };
  }

  // a point of plane z (at frame uv) in the world, as the vertex shader places it (pose, hinge, swing, drift)
  #world(id, sc, z, fu, fv) {
    const L = sc.layers[z];
    const A = this.cam.A;
    const [zt, zb, rt, rb] = this.#plane(sc, z, this.view.explode);
    const zAt = (q) => [zt + (zb - zt) * q, rt + (rb - rt) * q];
    const q = L.box[3] > 0 ? clamp((fv - L.box[1]) / L.box[3]) : 0;
    const [zz, zr] = zAt(q);
    const s = (D - zr) / D;
    const p = [(fu - 0.5) * A * s, (0.5 - fv) * s, zz];
    const P = this.#poseOf(id, z, false);
    if (P.roll) {
      const sp = (D - zAt(P.pivot[1])[1]) / D;
      const piv = [(L.box[0] + P.pivot[0] * L.box[2] - 0.5) * A * sp, (0.5 - (L.box[1] + P.pivot[1] * L.box[3])) * sp];
      const c = Math.cos(P.roll), sn = Math.sin(P.roll);
      const qx = p[0] - piv[0], qy = p[1] - piv[1];
      p[0] = piv[0] + qx * c - qy * sn;
      p[1] = piv[1] + qx * sn + qy * c;
    }
    if (P.hinge) {
      if (P.hinge < 3) {
        const ev = P.hinge === 1 ? 0 : 1;
        const [ze, zre] = zAt(ev);
        const se = (D - zre) / D;
        const piv = [(0.5 - (L.box[1] + ev * L.box[3])) * se, ze];
        const an = P.hinge === 1 ? -P.angle : P.angle;
        const qy = p[1] - piv[0], qz = p[2] - piv[1];
        p[1] = piv[0] + qy * Math.cos(an) - qz * Math.sin(an);
        p[2] = piv[1] + qy * Math.sin(an) + qz * Math.cos(an);
      } else {
        const eu = P.hinge === 3 ? 0 : 1;
        const px = (L.box[0] + eu * L.box[2] - 0.5) * A * s;
        const an = P.hinge === 3 ? P.angle : -P.angle;
        const qx = p[0] - px;
        p[0] = px + qx * Math.cos(an);
        p[2] = zz + qx * Math.sin(an);
      }
    }
    const [sx, sy] = this.#shift(L);
    p[0] += P.x * A * s + sx;
    p[1] += -P.y * s + sy;
    p[2] += P.z;
    return p;
  }

  /** Where a point of the screen (client px) lands on the painting, in frame uv (for the light). */
  toFrame(clientX, clientY) {
    const sc = this.scene && SCENES[this.scene];
    if (!sc || !this.cam) return [0.5, 0.5];
    const r = this.canvas.getBoundingClientRect();
    const nx = ((clientX - r.left) / r.width) * 2 - 1;
    const ny = 1 - ((clientY - r.top) / r.height) * 2;
    const inv = m4.invert(this.cam.vp);
    const un = (z) => {
      const p = m4.apply(inv, [nx, ny, z, 1]);
      return [p[0] / p[3], p[1] / p[3], p[2] / p[3]];
    };
    const a = un(-1), b = un(1);
    const zz = sc.focusZ;
    const tt = (zz - a[2]) / (b[2] - a[2]);
    const p = [a[0] + (b[0] - a[0]) * tt, a[1] + (b[1] - a[1]) * tt];
    const s = (D - zz) / D;
    return [p[0] / (this.cam.A * s) + 0.5, 0.5 - p[1] / s];
  }

  destroy() {
    this.ro?.disconnect();
    for (const t of this.extra?.values() ?? []) this.gl.deleteTexture(t);
    for (const t of this.textures.values()) this.gl.deleteTexture(t.tex);
    this.textures.clear();
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}

const hexCache = new Map();
function hex(h) {
  if (!hexCache.has(h)) {
    const n = parseInt(h.slice(1), 16);
    hexCache.set(h, [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]);
  }
  return hexCache.get(h);
}
