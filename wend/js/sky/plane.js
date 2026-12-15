// Wend — Plane and the house PlaneMaterial (foundation; read-only).
//
// A Plane is a textured quad placed at its rest box (CSS px, from the leg's layout). Everything is set through
// pl.set({...}); every key left out returns to rest:
//   x, y          offset in CSS px from rest
//   dx, dy        offset in frame units (fractions of the drawn frame's width / height)
//   s, sx, sy     scale about pl.pivot (frame uv; default: the plane's box centre)
//   rot, shear    radians, in the screen plane (shear is CSS skewX: the top moves right for a negative angle)
//   alpha         0..1
//   tint          mix toward a colour by an amount: [r, g, b, a] (rgb 0..1), ["#hex", a], { color, amount } or
//                 "#RRGGBBAA" (no amount given → no tint)
//   haze          the same forms, but kept off the brightest pixels (air)
//   lod           focus blur 0..3.5 (mip bias + a 4-tap rotated grid; phones, touch screens and lite: one tap at
//                 the footprint's mip + lod; from 2 it mixes toward the "-soft" copy if any, which is all at 3.5)
//   smear         [lengthPx, angleRad]  a trailing blur ≤ 6 taps (3 lite); the angle is the trail's direction
//   shadow        { c:[u,v], r:[ru,rv], soft, k }   an ellipse in frame uv darkening this plane by k
//   light         { c:[u,v], r:[ru,rv], rot, soft, ambient, tint? }   lit inside an ellipse, `ambient` outside
//   scroll        [du, dv]  uv offset (tiles and wrapped planes repeat; mirrored when made with mirror)
//   visible
// A layout may mirror a plane in u ({ flip: true }): its texture, frame uv (f), holes and shadow mirror with it.
// pl.pivot = [u, v]; pl.hook = { glsl, uniforms } (set once, before the first frame); pl.project(u, v) → {x, y}.
//
// The hook (GLSL ES 3.00) defines  vec4 shade(vec4 c, vec2 uv, vec2 f)  and may declare its own uniforms above it
// (any uniform in `uniforms` it doesn't declare is declared for it). c is the straight (un-premultiplied) colour after
// the built-ins, uv the plane's texture uv (0..1, y up), f the frame uv (0..1, y down). Return straight rgba.
// Available in the hook: uniform sampler2D map; float uAlpha; vec2 uTexel (1 / texture size); float uAspect (frame).
// (uAlpha, uLod and uCheap are #defines into one vec4, uPack: read them, never declare them.)
import * as THREE from "three";

// ── GLSL helpers ─────────────────────────────────────────────────────────────────────────────────────────────────
export function glslType(u) {
  const v = u.value;
  if (u.type) return u.type;
  if (typeof v === "number") return "float";
  if (typeof v === "boolean") return "bool";
  if (v?.isTexture) return "sampler2D";
  if (v?.isVector2) return "vec2";
  if (v?.isVector3 || v?.isColor) return "vec3";
  if (v?.isVector4) return "vec4";
  if (v?.isMatrix3) return "mat3";
  if (v?.isMatrix4) return "mat4";
  if (Array.isArray(v)) {
    if (typeof v[0] === "number") return v.length <= 4 && v.length >= 2 ? `vec${v.length}` : "float";
    return glslType({ value: v[0] });
  }
  return "float";
}
// the names `code` declares as uniforms (every name of a list: "uniform float a, b[2];"), comments ignored
export function declaredUniforms(code) {
  const names = new Set();
  const src = String(code || "").replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, " ");
  for (const m of src.matchAll(/\buniform\s+(?:(?:lowp|mediump|highp)\s+)?\w+\s+([^;{]+);/g)) {
    for (const part of m[1].split(",")) { const n = part.trim().match(/^\w+/); if (n) names.add(n[0]); }
  }
  return names;
}
// declares every uniform in `uniforms` that `code` doesn't declare itself
export function declare(uniforms, code, skip = []) {
  let out = "";
  const own = declaredUniforms(code);
  for (const [k, u] of Object.entries(uniforms || {})) {
    if (skip.includes(k) || own.has(k)) continue;
    const v = u.value;
    const arr = Array.isArray(v) && (typeof v[0] !== "number" || v.length > 4) ? `[${v.length}]` : "";
    out += `uniform ${glslType(u)} ${k}${arr};\n`;
  }
  return out;
}
// a colour and an amount: [r, g, b, a] (0..1), ["#hex", a], { color: "#hex" | [r, g, b], amount }, or "#RRGGBBAA";
// `a` is the amount when the value carries none. setVec4 writes it into a Vector4 (per frame: no arrays made; a hex
// string is parsed once), toVec4 returns it as an array.
const hexes = new Map();
function setVec4(v, c, a) {
  if (!c) return v.set(1, 1, 1, 0);
  if (typeof c === "string") {
    let x = hexes.get(c);
    if (!x) {
      let s = c.trim().replace("#", "");
      if (s.length === 3 || s.length === 4) s = [...s].map((x) => x + x).join("");
      x = [0, 2, 4, 6].map((i) => (i < 6 || s.length === 8 ? parseInt(s.slice(i, i + 2), 16) / 255 : NaN));
      if (hexes.size > 256) hexes.clear();
      hexes.set(c, x);
    }
    return v.set(x[0], x[1], x[2], Number.isNaN(x[3]) ? a ?? 1 : x[3]);
  }
  if (Array.isArray(c)) return typeof c[0] === "string" ? setVec4(v, c[0], c[1] ?? a) : v.set(c[0], c[1], c[2], c[3] ?? a ?? 1);
  if (typeof c === "object" && "color" in c) {
    const k = c.color;
    return typeof k === "string" ? setVec4(v, k, c.amount ?? a) : v.set(k[0], k[1], k[2], c.amount ?? a ?? 1);
  }
  return v.set(c[0], c[1], c[2], c[3] ?? a ?? 1);
}
export const toVec4 = (c, a) => setVec4(new THREE.Vector4(), c, a).toArray();

// ── the material ─────────────────────────────────────────────────────────────────────────────────────────────────
const VERT = /* glsl */ `
in vec3 position;
uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;
uniform vec4 uBox;
uniform vec2 uRepeat;
uniform float uFlip;
out vec2 vUv;
out vec2 vF;
void main() {
  float px = mix(position.x, 1.0 - position.x, uFlip);
  vUv = vec2(px, 1.0 - position.y) * uRepeat;
  vF = uBox.xy + vec2(px, position.y) * uBox.zw;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position.xy, 0.0, 1.0);
}`;

// uCheap (phones, touch screens, lite): the focus blur is one tap at the level the pixel's own footprint picks (footLod,
// set in main in uniform flow) plus lod: as soft as the four taps where the frame is magnified (a phone's crop of
// it), a little firmer where it is minified. (Comments in the GLSL ship: keep them out of it.)
function fragment(hook) {
  return /* glsl */ `
precision highp float;
uniform sampler2D map;
uniform sampler2D softMap;
uniform sampler2D holesMap;
uniform float uSoftOn, uHolesOn, uAspect;
uniform vec4 uPack;
#define uAlpha uPack.x
#define uLod uPack.y
#define uCheap uPack.z
uniform vec4 uTint, uHaze;
uniform vec2 uTexel, uScroll;
uniform vec3 uSmear;
uniform vec4 uShadow;
uniform vec2 uShadowK;
uniform vec4 uLight, uLight2, uLightTint;
uniform vec4 uHoleEdge;   // (holes test) the mask's frame-edge band in u and v, and how near the viewport edge (device px) it is ignored
uniform vec4 uFadeEdges;  // (holes test) the frame edges a hook dissolves (left, top, right, bottom: 1 = faded): their band is ignored
uniform vec2 uView;       // the render target, device px
in vec2 vUv;
in vec2 vF;
out vec4 outColor;
${hook ? `${hook.decl}\n${hook.glsl}` : ""}
float footLod;
vec4 samp(vec2 uv) {
  if (uLod < 0.01) return texture(map, uv);
  if (uSoftOn > 0.5 && uLod >= 3.5) return texture(softMap, uv);
  vec4 c;
  if (uCheap > 0.5) {
    c = textureLod(map, uv, max(footLod, 0.0) + uLod);
  } else {
    float r = 0.5 * exp2(uLod);
    vec2 t = uTexel * r;
    c = (texture(map, uv + t * vec2(0.25, 0.75), uLod) + texture(map, uv + t * vec2(0.75, -0.25), uLod)
       + texture(map, uv + t * vec2(-0.25, -0.75), uLod) + texture(map, uv + t * vec2(-0.75, 0.25), uLod)) * 0.25;
  }
  if (uSoftOn > 0.5 && uLod > 2.0) c = mix(c, texture(softMap, uv), smoothstep(2.0, 3.5, uLod));
  return c;
}
void main() {
  vec2 uv = vUv + uScroll;
  footLod = 0.0;
  if (uCheap > 0.5 && uLod >= 0.01) {
    vec2 q = uv / uTexel, qx = dFdx(q), qy = dFdy(q);
    footLod = 0.5 * log2(max(max(dot(qx, qx), dot(qy, qy)), 1e-8));
  }
  vec4 c;
  if (uSmear.z > 0.5) {
    c = vec4(0.0);
    float n = uSmear.z;
    for (int i = 0; i < 6; i++) {
      if (float(i) >= n) break;
      c += samp(uv - uSmear.xy * (float(i) / max(n - 1.0, 1.0)));
    }
    c /= n;
  } else c = samp(uv);
  if (uHolesOn > 0.5 && texture(holesMap, vec2(vF.x, 1.0 - vF.y)).r > 0.5) {
    // the band along a frame edge the plane is cut by only counts once it has moved in from the viewport's edge
    bvec4 side = bvec4(vF.x < uHoleEdge.x, vF.y < uHoleEdge.y, vF.x > 1.0 - uHoleEdge.x, vF.y > 1.0 - uHoleEdge.y);
    bool band = any(side);
    bool faded = (side.x && uFadeEdges.x > 0.5) || (side.y && uFadeEdges.y > 0.5) || (side.z && uFadeEdges.z > 0.5) || (side.w && uFadeEdges.w > 0.5);
    vec2 g = gl_FragCoord.xy;
    bool atEdge = g.x < uHoleEdge.z || g.y < uHoleEdge.z || g.x > uView.x - uHoleEdge.z || g.y > uView.y - uHoleEdge.z;
    if (!(band && (atEdge || faded))) { outColor = vec4(1.0, 0.0, 1.0, 1.0); return; }
  }
  float a = c.a;
  vec3 rgb = a > 0.0 ? c.rgb / a : vec3(0.0);
  rgb = mix(rgb, uTint.rgb, uTint.a);
  float lum = dot(rgb, vec3(0.2126, 0.7152, 0.0722));
  rgb = mix(rgb, uHaze.rgb, uHaze.a * (1.0 - smoothstep(0.72, 1.0, lum)));
  if (uShadowK.y > 0.0) {
    float d = length((vF - uShadow.xy) / max(uShadow.zw, vec2(1e-5)));
    rgb *= 1.0 - uShadowK.y * (1.0 - smoothstep(1.0 - uShadowK.x, 1.0, d));
  }
  if (uLight2.w > 0.5) {
    vec2 q = (vF - uLight.xy) * vec2(uAspect, 1.0);
    float cs = cos(uLight2.x), sn = sin(uLight2.x);
    q = vec2(cs * q.x + sn * q.y, -sn * q.x + cs * q.y);
    float d = length(q / max(uLight.zw * vec2(uAspect, 1.0), vec2(1e-5)));
    float m = 1.0 - smoothstep(1.0 - uLight2.y, 1.0, d);
    rgb = mix(rgb, uLightTint.rgb, uLightTint.a * m);
    rgb *= mix(uLight2.z, 1.0, m);
  }
  vec4 o = vec4(rgb, a);
  ${hook ? "o = shade(o, uv, vF);" : ""}
  outColor = vec4(o.rgb * o.a, o.a) * uAlpha;
}`;
}

const blank = new THREE.Texture();
export function planeMaterial(tex, hook = null, extraUniforms = {}) {
  const uniforms = {
    map: { value: tex || blank }, softMap: { value: blank }, holesMap: { value: blank },
    uPack: { value: new Float32Array([1, 0, 0, 0]) }, uSoftOn: { value: 0 }, uHolesOn: { value: 0 }, uAspect: { value: 16 / 9 },
    uTint: { value: new THREE.Vector4(1, 1, 1, 0) }, uHaze: { value: new THREE.Vector4(1, 1, 1, 0) },
    uTexel: { value: new THREE.Vector2(1 / 1024, 1 / 1024) }, uScroll: { value: new THREE.Vector2() },
    uSmear: { value: new THREE.Vector3() },
    uShadow: { value: new THREE.Vector4(0.5, 0.5, 0.1, 0.1) }, uShadowK: { value: new THREE.Vector2() },
    uLight: { value: new THREE.Vector4(0.5, 0.5, 0.2, 0.2) }, uLight2: { value: new THREE.Vector4() }, uLightTint: { value: new THREE.Vector4() },
    uBox: { value: new THREE.Vector4(0, 0, 1, 1) }, uRepeat: { value: new THREE.Vector2(1, 1) }, uFlip: { value: 0 },
    uHoleEdge: { value: new THREE.Vector4(0, 0, 0, 0) }, uView: { value: new THREE.Vector2(1, 1) }, uFadeEdges: { value: new THREE.Vector4(0, 0, 0, 0) },
    ...extraUniforms,
  };
  const h = hook ? { glsl: hook.glsl, decl: declare(hook.uniforms, hook.glsl) } : null;
  const m = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: fragment(h), uniforms,
    transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  });
  m.name = "wend-plane";
  return m;
}

// the unit quad, y down: (0,0) top-left … (1,1) bottom-right
let quadGeo = null;
export function unitQuad() {
  if (quadGeo) return quadGeo;
  quadGeo = new THREE.BufferGeometry();
  quadGeo.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0], 3));
  quadGeo.setIndex([0, 2, 1, 1, 2, 3]);
  return quadGeo;
}

// a plane's state: one fixed shape, filled from the keys given, then the plane's defaults, then the rest values. Its
// fields start null so V8 keeps them tagged: a number set() is handed is kept as it is, never boxed again
class State {
  constructor() {
    this.x = this.y = this.dx = this.dy = this.s = this.sx = this.sy = this.rot = this.shear = this.alpha = this.lod = null;
    this.tint = this.haze = this.smear = this.shadow = this.light = this.scroll = this.visible = null;
  }
}
const NONE = Object.freeze({});
const pick = (a, b, c) => (a !== undefined ? a : b !== undefined ? b : c);
function fill(st, o, d) {
  st.x = pick(o.x, d.x, 0); st.y = pick(o.y, d.y, 0); st.dx = pick(o.dx, d.dx, 0); st.dy = pick(o.dy, d.dy, 0);
  st.s = pick(o.s, d.s, 1); st.sx = pick(o.sx, d.sx, 1); st.sy = pick(o.sy, d.sy, 1);
  st.rot = pick(o.rot, d.rot, 0); st.shear = pick(o.shear, d.shear, 0);
  st.alpha = pick(o.alpha, d.alpha, 1); st.lod = pick(o.lod, d.lod, 0);
  st.tint = pick(o.tint, d.tint, null); st.haze = pick(o.haze, d.haze, null); st.smear = pick(o.smear, d.smear, null);
  st.shadow = pick(o.shadow, d.shadow, null); st.light = pick(o.light, d.light, null); st.scroll = pick(o.scroll, d.scroll, null);
  st.visible = pick(o.visible, d.visible, true);
}
// the built-in uniforms _sync writes every frame, held in one fixed shape (a hook's own uniforms give each hooked
// material's uniforms object a shape of its own); alpha, lod and cheap share one vec4 held in a Float32Array, so
// writing them makes no garbage
const builtins = (m) => {
  const u = m.uniforms;
  return { uPack: u.uPack.value, uTint: u.uTint, uHaze: u.uHaze, uSmear: u.uSmear, uShadow: u.uShadow,
    uShadowK: u.uShadowK, uLight: u.uLight, uLight2: u.uLight2, uLightTint: u.uLightTint, uScroll: u.uScroll };
};

export class Plane {
  // sys: { lite(), cheap(), aspect } · opts: { tex, box, rest: () => {x,y,w,h,hidden?}, order, repeat, soft, holesTex, name }
  constructor(sys, opts) {
    // every field is made here, in one order, whatever the options (the stage's own too): all planes share one
    // shape, so the per-frame _sync and _affine stay optimised and make no garbage
    this.sys = sys;
    this.name = opts.name || "plane";
    this.box = opts.box || [0, 0, 1, 1];
    this._restFn = opts.rest;
    this._rest = null;
    this.defaults = { ...(opts.defaults || {}) };
    this.state = new State();
    fill(this.state, NONE, this.defaults);
    this._pivot = null;
    this._hook = null;
    this._m = { m00: NaN, m01: NaN, m10: NaN, m11: NaN, P0x: NaN, P0y: NaN, Tx: NaN, Ty: NaN, fx: NaN, fy: NaN };   // _affine's (reused)
    this._a = null;
    this._fade = null;
    this.texture = null;
    this.leg = null;
    this.z = NaN;
    this.isType = false;
    this.material = planeMaterial(opts.tex);
    this._u = builtins(this.material);
    this.mesh = new THREE.Mesh(unitQuad(), this.material);
    this.mesh.matrixAutoUpdate = false;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = opts.order ?? 0;
    this.repeat = opts.repeat || [1, 1];
    this.material.uniforms.uRepeat.value.set(this.repeat[0], this.repeat[1]);
    if (opts.tex) this.setTexture(opts.tex);
    if (opts.soft) this.setSoft(opts.soft);
    if (opts.holesTex) { this.material.uniforms.holesMap.value = opts.holesTex; this.material.uniforms.uHolesOn.value = 1; }
    if (opts.fadeEdges) this.fadeEdges = opts.fadeEdges;
    this.relayout();
  }
  // the frame edges this plane's hook dissolves to alpha 0 ({ left, top, right, bottom }: true), in the painting's
  // own frame uv (before a layout's flip); the ?holes test then ignores the mask's edge band along them
  get fadeEdges() { return this._fade; }
  set fadeEdges(e) {
    this._fade = e ? { left: !!e.left, top: !!e.top, right: !!e.right, bottom: !!e.bottom } : null;
    const f = this._fade || {};
    this.material.uniforms.uFadeEdges.value.set(f.left ? 1 : 0, f.top ? 1 : 0, f.right ? 1 : 0, f.bottom ? 1 : 0);
  }
  get order() { return this.mesh.renderOrder; }
  set order(o) { this.mesh.renderOrder = o; }
  get pivot() { return this._pivot || [this.box[0] + this.box[2] / 2, this.box[1] + this.box[3] / 2]; }
  set pivot(p) { this._pivot = p ? [p[0], p[1]] : null; }
  get rest() { return this._rest; }
  get visible() { return this.mesh.visible; }
  set visible(v) { this.state.visible = !!v; this.mesh.visible = !!v && !this._rest?.hidden; }
  get uniforms() { return this.material.uniforms; }

  setTexture(tex) {
    this.material.uniforms.map.value = tex;
    const im = tex?.image;
    if (im?.width) this.material.uniforms.uTexel.value.set(1 / im.width, 1 / im.height);
    this.texture = tex;
  }
  setSoft(tex) { this.material.uniforms.softMap.value = tex; this.material.uniforms.uSoftOn.value = tex ? 1 : 0; }

  set hook(h) {
    if (!h) return;
    this._hook = h;
    const old = this.material;
    const extra = {};
    for (const [k, u] of Object.entries(h.uniforms || {})) extra[k] = u;
    const m = planeMaterial(null, h, extra);
    for (const k of Object.keys(old.uniforms)) if (!(k in extra)) m.uniforms[k] = old.uniforms[k];
    this.material = m;
    this._u = builtins(m);
    this.mesh.material = m;
    old.dispose();
  }
  get hook() { return this._hook; }

  relayout() {
    this._rest = this._restFn ? this._restFn() : { x: 0, y: 0, w: 1, h: 1 };
    this.material.uniforms.uBox.value.set(...this.box);
    this.material.uniforms.uAspect.value = this.sys.aspect || 16 / 9;
    this.material.uniforms.uFlip.value = this._rest.flip ? 1 : 0;
    this.mesh.visible = this.state.visible && !this._rest.hidden;
  }

  set(o = NONE) {
    const st = this.state;
    fill(st, o, this.defaults);
    this.mesh.visible = !!st.visible && !this._rest?.hidden;
    return this;
  }

  // the 2×2 matrix and translation from state, written into this._m (one object per plane, reused every frame);
  // the stage calls _sync() before each draw
  _affine(extraShear = 0) {
    const R = this._rest, B = this.box, st = this.state, pv = this._pivot, m = this._m;
    const fx = R.w / B[2], fy = R.h / B[3];
    const pu = pv ? pv[0] : B[0] + B[2] / 2, pw = pv ? pv[1] : B[1] + B[3] / 2;
    m.fx = fx; m.fy = fy;
    m.P0x = R.x + (pu - B[0]) * fx; m.P0y = R.y + (pw - B[1]) * fy;
    m.Tx = st.x + st.dx * fx; m.Ty = st.y + st.dy * fy;
    const sx = st.s * st.sx, sy = st.s * st.sy;
    const c = Math.cos(st.rot), s = Math.sin(st.rot), k = Math.tan(st.shear + extraShear);
    // M = Rot · SkewX · Scale
    m.m00 = c * sx; m.m01 = (c * k - s) * sy; m.m10 = s * sx; m.m11 = (s * k + c) * sy;
    return m;
  }
  _sync(extraShear = 0) {
    // never draw a plane before its texture is there (an unbound sampler reads opaque black)
    this.mesh.visible = !!this.state.visible && !this._rest?.hidden && !!this.texture;
    if (!this.mesh.visible) return;
    const R = this._rest, st = this.state, u = this._u;
    const a = (this._a = this._affine(extraShear));
    const A00 = a.m00 * R.w, A01 = a.m01 * R.h, A10 = a.m10 * R.w, A11 = a.m11 * R.h;
    const tx = a.P0x + a.Tx + a.m00 * (R.x - a.P0x) + a.m01 * (R.y - a.P0y);
    const ty = a.P0y + a.Ty + a.m10 * (R.x - a.P0x) + a.m11 * (R.y - a.P0y);
    const e = this.mesh.matrix.elements;
    e[0] = A00; e[1] = A10; e[2] = 0; e[3] = 0;
    e[4] = A01; e[5] = A11; e[6] = 0; e[7] = 0;
    e[8] = 0; e[9] = 0; e[10] = 1; e[11] = 0;
    e[12] = tx; e[13] = ty; e[14] = 0; e[15] = 1;
    this.mesh.matrixWorld.copy(this.mesh.matrix);
    const pk = u.uPack;
    pk[0] = st.alpha;
    setVec4(u.uTint.value, st.tint, 0);
    setVec4(u.uHaze.value, st.haze, 0);
    if (!st.tint) u.uTint.value.w = 0;
    if (!st.haze) u.uHaze.value.w = 0;
    pk[1] = Math.max(0, Math.min(3.5, st.lod || 0));
    pk[2] = this.sys.cheap?.() ? 1 : 0;
    if (st.smear && st.smear[0] > 0.01) {
      const L = st.smear[0], ang = st.smear[1] || 0;
      const w = Math.hypot(A00, A10) || 1, h = Math.hypot(A01, A11) || 1;
      u.uSmear.value.set((Math.cos(ang) * L) / w * this.repeat[0], (-Math.sin(ang) * L) / h * this.repeat[1], this.sys.lite?.() ? 3 : 6);
    } else u.uSmear.value.set(0, 0, 0);
    const sh = st.shadow;
    if (sh && sh.k > 0) { u.uShadow.value.set(sh.c[0], sh.c[1], sh.r[0], sh.r[1]); u.uShadowK.value.set(sh.soft ?? 0.35, sh.k); }
    else u.uShadowK.value.set(0, 0);
    const li = st.light;
    if (li) {
      u.uLight.value.set(li.c[0], li.c[1], li.r[0], li.r[1]);
      u.uLight2.value.set(li.rot || 0, li.soft ?? 0.015, li.ambient ?? 0.06, 1);
      setVec4(u.uLightTint.value, li.tint, li.tint ? undefined : 0);
      if (!li.tint) u.uLightTint.value.w = 0;
    } else u.uLight2.value.w = 0;
    if (st.scroll) u.uScroll.value.set(st.scroll[0], st.scroll[1]); else u.uScroll.value.set(0, 0);
  }

  // frame uv (u, v) on this plane, as currently drawn → viewport px
  project(u, v) {
    const R = this._rest, B = this.box;
    const a = this._a || this._affine();
    const qx = R.x + (R.flip ? B[0] + B[2] - u : u - B[0]) * a.fx, qy = R.y + (v - B[1]) * a.fy;
    const dx = qx - a.P0x, dy = qy - a.P0y;
    return { x: a.P0x + a.Tx + a.m00 * dx + a.m01 * dy, y: a.P0y + a.Ty + a.m10 * dx + a.m11 * dy };
  }

  dispose() {
    this.mesh.parent?.remove(this.mesh);
    this.material.dispose();
  }
}
