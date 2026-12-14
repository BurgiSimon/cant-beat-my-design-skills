// Wend — instanced quads and full-screen procedural layers (foundation; read-only).
//
// ctx.instances({ count, map, fragment, uniforms, order })
//   → { set(i, [x, y, w, h], a = [0,0,0,0], b = [0,0,0,0], rot = 0), commit(), count (get/set: how many draw),
//       uniforms, mesh, dispose() }
//   [x, y, w, h] in CSS px (y down; the quad rotates by rot radians about its centre).
//   `fragment` defines  vec4 shade(vec2 uv, vec4 a, vec4 b)  returning PREMULTIPLIED rgba; uv is 0..1 over the quad,
//   y up (so texture(map, uv) shows a whole image upright). Available: uniform sampler2D map; vec2 uTexel;
//   vec2 uRes (CSS px); float uTime; and every uniform in `uniforms` (declared for you unless you declare it).
//   No fragment → the map drawn whole, premultiplied, times a.x as alpha when a.x > 0.
//
// ctx.quad({ fragment, uniforms, order })
//   → { uniforms, mesh, visible, dispose() }: a full-screen layer between planes.
//   `fragment` defines  vec4 shade(vec2 px, vec2 f)  returning PREMULTIPLIED rgba; px in CSS px (y down), f the
//   leg's frame uv (y down; outside 0..1 beyond the frame). Available: vec2 uRes; vec4 uFrame (origin x, y, frame
//   w, h in CSS px); float uTime; plus your uniforms.
import * as THREE from "three";
import { declare } from "./plane.js";

const BLEND = {
  transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
};

const IVERT = /* glsl */ `
in vec3 position;
in vec4 iRect;
in vec4 iA;
in vec4 iB;
in float iRot;
uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;
out vec2 vUv;
out vec4 vA;
out vec4 vB;
void main() {
  vUv = vec2(position.x, 1.0 - position.y);
  vA = iA; vB = iB;
  vec2 c = iRect.xy + 0.5 * iRect.zw;
  vec2 q = (position.xy - 0.5) * iRect.zw;
  float cs = cos(iRot), sn = sin(iRot);
  q = vec2(cs * q.x - sn * q.y, sn * q.x + cs * q.y);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(c + q, 0.0, 1.0);
}`;

const DEFAULT_SHADE = /* glsl */ `
vec4 shade(vec2 uv, vec4 a, vec4 b) {
  vec4 c = texture(map, uv);
  return a.x > 0.0 ? c * a.x : c;
}`;

export function makeInstances({ count = 1, map = null, fragment = DEFAULT_SHADE, uniforms = {}, order = 0 } = {}) {
  const base = new THREE.BufferGeometry();
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0], 3));
  geo.setIndex([0, 2, 1, 1, 2, 3]);
  base.dispose();
  const rect = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
  const A = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
  const B = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
  const R = new THREE.InstancedBufferAttribute(new Float32Array(count), 1);
  for (const a of [rect, A, B, R]) a.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute("iRect", rect); geo.setAttribute("iA", A); geo.setAttribute("iB", B); geo.setAttribute("iRot", R);
  geo.instanceCount = count;
  const all = {
    map: { value: map, type: "sampler2D" }, uTexel: { value: new THREE.Vector2(1 / (map?.image?.width || 1), 1 / (map?.image?.height || 1)) },
    uRes: { value: new THREE.Vector2(1, 1) }, uTime: { value: 0 },
    ...uniforms,
  };
  const frag = /* glsl */ `
precision highp float;
${declare(all, fragment)}
in vec2 vUv;
in vec4 vA;
in vec4 vB;
out vec4 outColor;
${fragment}
void main() { outColor = shade(vUv, vA, vB); }`;
  const material = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: IVERT, fragmentShader: frag, uniforms: all, ...BLEND });
  material.name = "wend-instances";
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = order;
  let n = count;
  return {
    mesh, uniforms: all, material,
    get count() { return n; },
    set count(v) { n = Math.max(0, Math.min(count, v | 0)); geo.instanceCount = n; },
    get order() { return mesh.renderOrder; },
    set order(o) { mesh.renderOrder = o; },
    get visible() { return mesh.visible; },
    set visible(v) { mesh.visible = !!v; },
    set(i, r, a, b, rot = 0) {
      rect.array.set(r, i * 4);
      A.array.set(a || [0, 0, 0, 0], i * 4);
      B.array.set(b || [0, 0, 0, 0], i * 4);
      R.array[i] = rot;
    },
    commit() { rect.needsUpdate = A.needsUpdate = B.needsUpdate = R.needsUpdate = true; },
    dispose() { mesh.parent?.remove(mesh); geo.dispose(); material.dispose(); },
  };
}

const QVERT = /* glsl */ `
in vec3 position;
uniform vec2 uRes;
out vec2 vPx;
void main() {
  vPx = vec2(position.x * 0.5 + 0.5, 0.5 - position.y * 0.5) * uRes;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

export function makeQuad({ fragment, uniforms = {}, order = 0 } = {}) {
  const all = { uRes: { value: new THREE.Vector2(1, 1) }, uFrame: { value: new THREE.Vector4(0, 0, 1, 1) }, uTime: { value: 0 }, ...uniforms };
  const frag = /* glsl */ `
precision highp float;
${declare(all, fragment)}
in vec2 vPx;
out vec4 outColor;
${fragment}
void main() { outColor = shade(vPx, (vPx - uFrame.xy) / uFrame.zw); }`;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const material = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: QVERT, fragmentShader: frag, uniforms: all, ...BLEND });
  material.name = "wend-quad";
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = order;
  return {
    mesh, uniforms: all, material,
    get order() { return mesh.renderOrder; },
    set order(o) { mesh.renderOrder = o; },
    get visible() { return mesh.visible; },
    set visible(v) { mesh.visible = !!v; },
    dispose() { mesh.parent?.remove(mesh); geo.dispose(); material.dispose(); },
  };
}
