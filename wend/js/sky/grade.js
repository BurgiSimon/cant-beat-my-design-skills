// Wend — the grade pass (foundation; read-only). One day of light and one surface, drawn to the screen last:
// the per-leg grade (mixed by s across seams), one fine monochrome grain, a vignette, up to six text scrims, then
// the holes test's magenta (left untouched).
//
// The grade, on sRGB-encoded values (straight colour; the composite is opaque):
//   c = pow(max(c × gain + lift × (1 − c), 0), 1 / gamma);  c = mix(c, tint.rgb, tint.a)   (per channel; the same
//   formula legs.json records and tools/stills.py bakes into the stills)
// then the vignette c ×= 1 − v × smoothstep(0.45, 1.0, d) (d: 0 at the centre, 1 at the corners), then the grain
// c += (n − 0.5) × 0.035 (n: a hash of the device pixel and the seed, uniform 0..1).
// legs.json "grade" may give lift, gamma, gain as numbers or [r, g, b]; tint as [r, g, b, a], "#hex" with "amount",
// or { color, amount }; vignette 0..0.12 (default 0.06). Values over 1 in a colour are read as 0..255.
import * as THREE from "three";

const hexRGB = (h) => { const s = h.replace("#", ""); return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16) / 255); };
const vec3 = (v, d) => {
  if (v == null) return [d, d, d];
  if (typeof v === "number") return [v, v, v];
  if (typeof v === "string") return hexRGB(v);
  const a = v.slice(0, 3).map(Number);
  return a.some((x) => x > 1.5) ? a.map((x) => x / 255) : a;
};
export function normGrade(g = {}) {
  g = g || {};
  let tint = [1, 1, 1, 0];
  const t = g.tint;
  if (Array.isArray(t)) { const c = vec3(t, 1); tint = [...c, t[3] ?? g.amount ?? g.tintAmount ?? g.tint_amount ?? 0]; }
  else if (typeof t === "string") tint = [...hexRGB(t), g.amount ?? g.tintAmount ?? g.tint_amount ?? 0.05];
  else if (t && typeof t === "object") tint = [...vec3(t.color || t.colour || t.rgb, 1), t.amount ?? t.a ?? 0];
  return {
    lift: vec3(g.lift, 0), gamma: vec3(g.gamma, 1), gain: vec3(g.gain, 1), tint,
    vignette: Math.min(0.12, g.vignette ?? 0.06),
  };
}
export const IDENTITY = normGrade({});
export function mixGrade(a, b, k) {
  const m = (x, y) => x.map((v, i) => v + (y[i] - v) * k);
  return { lift: m(a.lift, b.lift), gamma: m(a.gamma, b.gamma), gain: m(a.gain, b.gain), tint: m(a.tint, b.tint), vignette: a.vignette + (b.vignette - a.vignette) * k };
}

const VERT = /* glsl */ `
in vec3 position;
out vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tMain;
uniform vec3 uLift, uGamma, uGain;
uniform vec4 uTint;
uniform float uVignette, uGrain, uSeed, uOff;
uniform vec2 uRes;           // CSS px
uniform float uPr;           // device px per CSS px
uniform vec4 uScrim[6];      // x, y, w, h in CSS px (y down)
uniform float uScrimK[6];
in vec2 vUv;
out vec4 outColor;
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
void main() {
  vec4 src = texture(tMain, vUv);
  vec3 c = src.rgb;
  if (uOff > 0.5) { outColor = vec4(c, 1.0); return; }
  c = pow(max(c * uGain + uLift * (1.0 - c), 0.0), 1.0 / max(uGamma, vec3(0.01)));
  c = mix(c, uTint.rgb, uTint.a);
  vec2 px = vec2(vUv.x, 1.0 - vUv.y) * uRes;
  for (int i = 0; i < 6; i++) {
    float k = uScrimK[i];
    if (k <= 0.0) continue;
    vec4 r = uScrim[i];
    float f = clamp(min(r.z, r.w) * 0.25, 24.0, 96.0);
    vec2 d = max(max(r.xy - px, px - (r.xy + r.zw)), 0.0);
    float m = (1.0 - smoothstep(0.0, f, length(d))) * k;
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = mix(c, mix(c, vec3(l), 0.25) * 0.55 + 0.02, m);
  }
  vec2 q = (vUv - 0.5) * 2.0;
  float d = length(q) / 1.41421356;
  c *= 1.0 - uVignette * smoothstep(0.45, 1.0, d);
  float n = hash12(floor(gl_FragCoord.xy) + vec2(mod(uSeed * 37.0, 997.0), mod(uSeed * 61.0, 991.0)));
  c += (n - 0.5) * uGrain;
  outColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;

export function gradePass() {
  const uniforms = {
    tMain: { value: null },
    uLift: { value: new THREE.Vector3() }, uGamma: { value: new THREE.Vector3(1, 1, 1) }, uGain: { value: new THREE.Vector3(1, 1, 1) },
    uTint: { value: new THREE.Vector4(1, 1, 1, 0) },
    uVignette: { value: 0.06 }, uGrain: { value: 0.035 }, uSeed: { value: 0 }, uOff: { value: 0 },
    uRes: { value: new THREE.Vector2(1, 1) }, uPr: { value: 1 },
    uScrim: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) },
    uScrimK: { value: new Array(6).fill(0) },
  };
  const material = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, uniforms, depthTest: false, depthWrite: false });
  material.name = "wend-grade";
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(mesh);
  return {
    scene, uniforms,
    set(g) {
      uniforms.uLift.value.set(...g.lift); uniforms.uGamma.value.set(...g.gamma); uniforms.uGain.value.set(...g.gain);
      uniforms.uTint.value.set(...g.tint); uniforms.uVignette.value = g.vignette;
    },
  };
}

// a full-screen triangle with any fragment (copies, the seam's composite)
export function fullScreen(fragmentShader, uniforms, name) {
  const material = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
  material.name = name;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(mesh);
  return { scene, mesh, material, uniforms };
}
