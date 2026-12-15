// Wend — the stage (foundation; read-only). One WebGL2 context on #sky; every leg is a scene of painted planes,
// every seam a full-screen composite of two legs, then one grade pass to the screen.
//
//   const sky = await createSky({ journey });       (main.js; throws when WebGL2 is missing → poster)
//   sky.ready                  Promise: the first frame of the current leg drawn with its textures
//   sky.assets.onProgress(fn)  fn({ loaded, total, label, bytes, totalBytes }) for the critical set → off (called at once)
//   sky.project(leg, k, u, v)  → { x, y } viewport px of frame-uv (u, v) on plane k as last drawn (or at rest), or null
//   sky.scrim(key, rect | null, k)    a soft local scrim under DOM text ({x, y, w, h} viewport px; k 0..1; ≤ 6)
//   sky.quality, sky.tier      "full" | "lite"; "l" | "s"
//   sky.wake(ms)               keep drawing for ms
//   sky.legReady(leg)          Promise: that leg's planes are built (or it failed and shows its still)
//   sky.idle()                 true when nothing is loading, no wake is running and the last change was drawn
//   sky.state                  { legs: resident ids, scale, dpr, gpuMB, w, h, drawn (frames drawn so far) }
//   sky.layout(leg), sky.data(leg)   the leg's computed layout (as ctx.layout) and its legs.json entry
//   sky.start(), sky.stop(), sky.renderer, sky.debug { insts, seams, rt, renderer() }   (main.js and tools only)
//
// THE LEG CONTRACT (js/legs/<leg>.js, default export):
//   { id, planes: [z…] | null (all), extras: [extra…], params: { … }, lite,
//     build(ctx) (may be async), layout(ctx), update(ctx, p, info), dispose(ctx) }
//   An extra is a file under assets/ loaded with the leg's planes (and counted in its readiness): "sprites/x-{tier}.webp"
//   ({tier} → l | s), { l, s } (one per tier), or { file, data, wrap } (data: straight alpha, no mips; wrap: "mirror" |
//   "repeat" | "repeat-x"). lines/ files default to data, tiles/ files to wrap "mirror". ctx.extra(x) hands it back.
//   The leg is ready (its still gives way) once build() has resolved and every texture it asked for has arrived.
//   info = { sec, role: "main" | "from" | "to", s, V, t, dt, params }. `this` is the leg object; this.params is reset
//   to its defaults at the start of every frame, then the seam (if any) sets it, then update() runs.
//   A leg that throws at build or update (or whose shaders fail) shows its still for the rest of the session.
//
// THE SEAM CONTRACT (js/seams/<seam>.js, default export):
//   { id, from, to, uniforms, fragment, build(ctx) (may be async), layout(ctx)?, update(ctx, s, info), needs(s)?, lite }
//   layout(ctx) runs once right after build and again on every resize. needs(s) → { from, to } (booleans): a side the
//   fragment does not read at this s is not rendered that frame (its target keeps an older frame).
//   `fragment` defines  vec4 seam(vec2 uv)  (GLSL ES 3.00; uv 0..1, y up; return premultiplied rgba). The stage wraps it:
//
//     precision highp float;
//     uniform sampler2D tFrom;   // the from-leg at its section's p = 1   (no mipmaps)
//     uniform sampler2D tTo;     // the to-leg at the current p           (no mipmaps)
//     uniform sampler2D tHalf;   // a half-resolution copy of tTo, once you read ctx.rt.half
//     uniform float uS;          // the seam's progress 0..1
//     uniform vec2  uRes;        // the viewport in CSS px
//     uniform float uV;          // scroll speed, px/s (signed)
//     uniform float uTime;       // seconds since the seam began drawing (for one-shots only)
//     uniform float uPortrait;   // 1 when the viewport aspect < 0.8
//     uniform float uPr;         // device px per CSS px in the composite
//     <every uniform in seam.uniforms that your fragment does not declare itself>
//     in vec2 vUv;
//     out vec4 outColor;
//     <your fragment>
//     void main() { outColor = seam(vUv); }
//
//   info = { s, p, V, t, dt, from, to, params: { [leg]: params } }; ctx.params(leg) is the same object (both legs
//   always have one; while a leg is still loading it is a throwaway). update() runs before both legs' updates.
//   Until the seam is built (and every texture its build asked for has arrived) the stage shows tFrom below s 0.5
//   and tTo from 0.5 (a cut).
//   A seam that throws (or whose shader fails) falls back to the cross-fade for the session.
//
// ctx (legs and seams):
//   THREE, w, h, dpr, portrait, phone, quality, lite, tier, time
//   data(leg), layout(leg), plane(leg, k, { order, defaults, wrap, fadeEdges }), tile(file, { order, mirror, box, repeat }),
//   typePlane({ leg, text, lines, weight, colors, alpha, haze, order, … }), instances({…}), quad({…}),
//   texture(file, { data, wrap }) → Promise<Texture>, extra(x) → Texture | null (a preloaded extra),
//   buildRest(leg) → { planes: { z: Plane }, type }, grade(g | null), wake(ms),
//   scene (this leg's), camera; seams also: overlay (a Scene drawn over the composite), rt { from, to, half },
//   params(leg), leg(id) (that leg's object).
import * as THREE from "three";
import * as core from "../core.js";
import { frame } from "../frame.js";
import { createAssets } from "./assets.js";
import { Plane, declare } from "./plane.js";
import { TypePlane, hexRGB } from "./type.js";
import { makeInstances, makeQuad } from "./instances.js";
import { gradePass, fullScreen, normGrade, mixGrade, IDENTITY } from "./grade.js";
import { CROSSFADE, SEAMS } from "./stubs.js";

const ORDER = ["valley", "astronaut", "rome", "fuji", "verdigris", "arch", "figure", "dawn"];
// the page's indigo as the bytes the pipeline passes through (a hex would be linearised to rgb 2, 4, 12)
const CLEAR = new THREE.Color().setRGB(20 / 255, 33 / 255, 61 / 255, THREE.LinearSRGBColorSpace);
const MAGENTA = new THREE.Color(0xff00ff);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const once = new Set();
const logOnce = (k, ...a) => { if (!once.has(k)) { once.add(k); console.error(...a); } };

// a module import that survives the dev server's rebuilds (a failed import is retried, then given up)
async function importRetry(url, tries = 4) {
  for (let i = 0; ; i++) {
    try { return await import(i ? `${url}?retry=${i}` : url); }
    catch (e) { if (i >= tries - 1) throw e; await new Promise((r) => setTimeout(r, 400 * (i + 1))); }
  }
}

// ── layout: the active composition of a leg ─────────────────────────────────────────────────────────────────────
export function computeLayout(leg, data, json, w, h) {
  const portrait = w / h < 0.8;
  const land = json?.land || {};
  const comp = (portrait ? json?.port : land) || land;
  const [W, H] = data.frame.l;
  const A = W / H;
  const zoom = comp.zoom ?? 1;
  const focus = comp.focus || [0.5, 0.5];
  const fw = Math.max(w, h * A) * zoom, fh = fw / A;
  const lo = (a, b) => [Math.min(a, b), Math.max(a, b)];
  const [xa, xb] = lo(w - fw, 0), [ya, yb] = lo(h - fh, 0);
  // the focus goes to the viewport centre, then the frame is clamped to cover it (tools/stills.py does the same)
  const ox = clamp(w / 2 - focus[0] * fw, xa, xb);
  const oy = clamp(h / 2 - focus[1] * fh, ya, yb);
  const planes = comp.planes || {};
  const landT = land.type || {}, compT = comp.type || {};
  // the port type block inherits text, weight, colours, alpha and haze from the landscape one (not its placement)
  let type = { ...landT };
  if (comp !== land && comp.type) { for (const k of ["x0", "x1", "baseline", "cap", "view"]) delete type[k]; Object.assign(type, compT); }
  const lay = {
    leg, portrait, comp, zoom, focus, fw, fh, w, h,
    origin: [ox, oy],
    scale: fw / W,
    type: type.text || type.lines ? type : null,
    toScreen: (u, v) => [ox + u * fw, oy + v * fh],
    fromScreen: (x, y) => [(x - ox) / fw, (y - oy) / fh],
    rest(k) {
      const p = data.planes.find((q) => q.z === +k);
      const b = p ? p.box : [0, 0, 1, 1];
      const e = planes[k] || planes[String(k)] || {};
      const r0 = { x: ox + b[0] * fw, y: oy + b[1] * fh, w: b[2] * fw, h: b[3] * fh };
      if (e.view) {
        const v = e.view, at = v.at || [0.5, 0.5], an = v.anchor || [0.5, 0.5];
        let pw = r0.w, ph = r0.h;
        if (v.w != null) { pw = v.w * w; ph = pw * (r0.h / r0.w); }
        else if (v.h != null) { ph = v.h * h; pw = ph * (r0.w / r0.h); }
        return { x: at[0] * w - an[0] * pw, y: at[1] * h - an[1] * ph, w: pw, h: ph, hidden: !!e.hide, flip: !!e.flip };
      }
      const sx = e.sx ?? e.s ?? 1, sy = e.sy ?? e.s ?? 1;
      const pv = e.pivot || [b[0] + b[2] / 2, b[1] + b[3] / 2];
      const P = [ox + pv[0] * fw, oy + pv[1] * fh];
      return {
        x: P[0] + (r0.x - P[0]) * sx + (e.dx || 0) * fw,
        y: P[1] + (r0.y - P[1]) * sy + (e.dy || 0) * fh,
        w: r0.w * sx, h: r0.h * sy, hidden: !!e.hide, flip: !!e.flip,
      };
    },
  };
  return lay;
}

// ── the sky ──────────────────────────────────────────────────────────────────────────────────────────────────────
export async function createSky({ journey, canvas = document.querySelector(".sky__canvas"), still = document.getElementById("sky-still") } = {}) {
  const qs = new URLSearchParams(location.search);
  const forcedQ = qs.get("q");
  const holes = qs.has("holes");
  const debug = qs.get("sky") === "debug";
  const ua = { phone: innerWidth < 700 };
  const dprCap = () => (ua.phone ? 2 : 1.5);
  const tier = ["l", "s"].includes(qs.get("tier")) ? qs.get("tier") : innerWidth * Math.min(devicePixelRatio || 1, dprCap()) >= 1600 && !ua.phone ? "l" : "s";
  let quality = forcedQ === "lite" ? "lite" : "full";
  const measuring = !forcedQ;

  // The page's one WebGL context, made here with exactly the attributes three asks for (three always asks for alpha:
  // true and keeps `alpha: false` for its own clears), so three's getContext on this canvas returns this same context.
  // A browser that has WebGL2 but can't make a context fails quietly here (main.js falls back to the poster book).
  const GL_ATTRS = { alpha: true, depth: false, stencil: false, antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: "high-performance", failIfMajorPerformanceCaveat: false };
  if (!canvas.getContext("webgl2", GL_ATTRS)) throw Object.assign(new Error("no WebGL2 context"), { quiet: true });
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: "high-performance" });
  if (!renderer.capabilities.isWebGL2) throw new Error("WebGL2 unavailable");
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.sortObjects = true;
  renderer.setClearColor(holes ? MAGENTA : CLEAR, 1);

  const camera = new THREE.OrthographicCamera(0, 1, 0, 1, -1, 1);
  const assets = createAssets({ tier });
  const [manifest] = await Promise.all([assets.manifest()]);
  const layoutJSON = {};
  await Promise.all(Object.keys(manifest).map(async (id) => { layoutJSON[id] = await assets.layout(manifest[id].uses || id); }));
  for (const id of ORDER) if (!manifest[id]) console.warn(`[wend] legs.json has no "${id}" yet: it will show its still, if any`);

  // ── sizes ──
  let w = 1, h = 1, dpr = 1, scale = 1, dyn = 1, seamScale = 1, rtW = 1, rtH = 1, sharp = false;
  const rtOpts = { depthBuffer: false, stencilBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, type: THREE.UnsignedByteType, colorSpace: THREE.NoColorSpace };
  const rt = { main: new THREE.WebGLRenderTarget(1, 1, rtOpts), from: new THREE.WebGLRenderTarget(1, 1, rtOpts), to: new THREE.WebGLRenderTarget(1, 1, rtOpts), half: null };
  const grade = gradePass();
  const layouts = new Map();   // leg → computed layout (cleared on resize)

  function measure() {
    w = Math.max(1, canvas.clientWidth || innerWidth);
    h = Math.max(1, canvas.clientHeight || innerHeight);
    ua.phone = innerWidth < 700;
    dpr = quality === "lite" ? 1 : Math.min(devicePixelRatio || 1, dprCap());
    layouts.clear();
  }
  // Render scale: phones draw at 0.8 (× 0.75 in a seam) while anything moves, and the one frame the canvas comes to
  // rest on at full scale (`sharp`), so painted type is crisp once it holds still (the DPR cap of 2 stays). Only the
  // main target and the canvas grow for it; the seam targets keep the moving size (a resting frame never seams).
  // Lite draws at 0.75 instead (at DPR 1, on a phone too: 0.75 × 0.75 in a seam). Dynamic resolution (dyn) never
  // takes the scale under 0.6, and never lifts one that is under it already.
  const baseScale = () => (quality === "lite" ? 0.75 : ua.phone ? 0.8 : 1);
  const dynMin = () => Math.min(1, 0.6 / baseScale());
  function applySize() {
    const nominal = baseScale() * seamScale;
    const moving = Math.max(Math.min(nominal, 0.6), nominal * dyn);
    scale = sharp ? (quality === "lite" ? 0.75 : 1) : moving;
    const pr = dpr * scale, mpr = dpr * moving;
    renderer.setPixelRatio(pr);
    renderer.setSize(w, h, false);
    rtW = Math.max(1, Math.round(w * pr)); rtH = Math.max(1, Math.round(h * pr));
    const mW = Math.max(1, Math.round(w * mpr)), mH = Math.max(1, Math.round(h * mpr));
    rt.main.setSize(rtW, rtH);
    rt.from.setSize(mW, mH); rt.to.setSize(mW, mH);
    rt.half?.setSize(Math.max(1, mW >> 1), Math.max(1, mH >> 1));
    camera.left = 0; camera.right = w; camera.top = 0; camera.bottom = h;
    camera.updateProjectionMatrix();
    grade.uniforms.uRes.value.set(w, h);
    grade.uniforms.uPr.value = pr;
    dirty = true;
  }
  const layoutOf = (leg) => {
    if (!manifest[leg]) return null;
    if (!layouts.has(leg)) layouts.set(leg, computeLayout(leg, manifest[leg], layoutJSON[leg], w, h));
    return layouts.get(leg);
  };

  // ── state ──
  let dirty = true, wakeUntil = 0, lost = false, stopped = false, lastJ = -1, lastV = 0, lastSeam = null, seamT0 = 0;
  const insts = new Map();     // leg → LegInst
  const seams = new Map();     // seam id → SeamInst
  const scrims = new Map();
  let readyResolve;
  const ready = new Promise((r) => (readyResolve = r));
  let readyDone = false;
  // fn once the main thread is quiet (Safari has no requestIdleCallback: a short timeout there)
  const onIdle = (fn, timeout = 1500) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout }) : setTimeout(fn, 300));
  let owner = null;            // who is drawing (for shader errors)

  renderer.debug.onShaderError = (gl, program, vs, fs) => {
    const log = gl.getProgramInfoLog(program) + "\n" + gl.getShaderInfoLog(fs) + "\n" + gl.getShaderInfoLog(vs);
    if (owner?.kind === "leg") failLeg(owner.inst, new Error("shader: " + log));
    else if (owner?.kind === "seam") failSeam(owner.inst, new Error("shader: " + log));
    else logOnce("shader", "[wend] shader error:", log);
  };

  // ── leg instances ──
  // A leg module is a singleton that lives for the session, and build() may write anything on it (this.planes = …).
  // What the stage needs to (re)build the leg — its `planes`, `extras` and `params` defaults — is copied once, when
  // the module registers, so a rebuild after eviction or a lost context never reads the leg's own state.
  const defs = new Map();
  const specs = new Map();     // leg → { planes: [z…] | null, extras: [extra…], params: {…} } as first declared
  const clone = (o) => JSON.parse(JSON.stringify(o ?? {}));
  const specOf = (def) => ({
    planes: Array.isArray(def.planes) ? def.planes.map(Number) : null,
    extras: Array.isArray(def.extras) ? def.extras.map((x) => (x && typeof x === "object" ? { ...x } : x)) : [],
    params: clone(def.params),
  });
  const loadDef = (leg) => {
    if (!defs.has(leg)) {
      defs.set(leg, importRetry(`../legs/${leg}.js`).then((m) => {
        const def = m.default;
        if (def && !specs.has(leg)) specs.set(leg, specOf(def));
        return def;
      }).catch((e) => { logOnce("def" + leg, `[wend] legs/${leg}.js:`, e); return null; }));
    }
    return defs.get(leg);
  };

  // an extras entry: "lines/rome-lines.webp", "sprites/cranes-{tier}.webp", { l, s } (picked by tier), or
  // { file, data, wrap }. lines/ files load as data (straight alpha, no mips); tiles/ files are mirror-wrapped in u.
  function extraSpec(x) {
    if (!x) return null;
    let o = typeof x === "string" ? { file: x } : { ...x };
    if (!o.file && (o.l || o.s)) o.file = assets.pick(o);
    if (!o.file) return null;
    o.file = o.file.replace("{tier}", tier);
    if (o.data == null) o.data = o.file.startsWith("lines/");
    if (o.wrap === undefined) o.wrap = o.file.startsWith("tiles/") ? "mirror" : null;
    o.key = o.file + (o.data ? "|data" : "") + (o.wrap ? `|${o.wrap}` : "");
    return o;
  }

  function newInst(leg) {
    const inst = {
      leg, def: null, spec: null, data: manifest[leg], state: "idle", scene: new THREE.Scene(), objects: [], planes: [], byZ: new Map(),
      types: [], quads: [], insts: [], texFiles: [], preloaded: new Map(), stillPlane: null, stillTex: null, defaults: {},
      gradeOverride: null, pending: new Set(), readyP: null, readyR: null, used: 0, failed: false,
    };
    inst.readyP = new Promise((r) => (inst.readyR = r));
    inst.ctx = makeCtx(inst);
    return inst;
  }

  async function holdTex(inst, file, opts) {
    const t = await assets.texture(file, opts);
    inst.texFiles.push(t);
    return t;
  }

  async function loadLeg(inst) {
    const { leg, data } = inst;
    inst.state = "loading";
    if (!data) { inst.state = "failed"; inst.readyR(); return; }
    // 1. the still, as a cover plane, so nothing ever waits on a blank screen
    const stillFile = assets.pick(data.stills?.[layoutOf(leg).portrait ? "port" : "land"]);
    const stillP = stillFile && !holes ? holdTex(inst, stillFile).then((t) => { if (inst.state !== "ready" && inst.state !== "disposed") showStill(inst, t); }).catch(() => {}) : Promise.resolve();
    const def = await loadDef(leg);
    inst.def = def;
    inst.spec = def ? specs.get(leg) : null;
    if (def) inst.defaults = clone(inst.spec.params);
    // 2. the planes, the extras, soft copies, holes masks (from the copies made when the leg registered)
    const want = inst.spec?.planes || data.planes.map((p) => p.z);
    const jobs = [];
    const first = !readyDone && leg === journey.state.leg;
    const crit = [];
    for (const p of data.planes) {
      if (!want.includes(p.z)) continue;
      const f = assets.pick(p.files);
      if (f) { jobs.push(holdTex(inst, f).then((t) => inst.preloaded.set(f, t))); crit.push(f); }
      if (p.soft) jobs.push(holdTex(inst, p.soft).then((t) => inst.preloaded.set(p.soft, t)).catch(() => {}));
      if (holes && p.holes) jobs.push(holdTex(inst, p.holes, { data: true }).then((t) => inst.preloaded.set(p.holes, t)).catch(() => {}));
    }
    for (const x of inst.spec?.extras || []) {
      const e = extraSpec(x);
      if (!e) continue;
      jobs.push(holdTex(inst, e.file, { data: e.data, wrap: e.wrap }).then((t) => inst.preloaded.set(e.key, t)).catch((err) => logOnce("x" + e.file, `[wend] ${leg}: extra ${e.file}:`, err)));
      crit.push(e.file);
    }
    if (first) {
      for (const f of crit) assets.blob(f);
      // expected bytes from legs.json; the engine (three, the stage, the three preloaded fonts) has loaded already
      const est = {};
      for (const p of data.planes) { const f = assets.pick(p.files), kb = p.kb?.[tier] ?? p.kb?.l; if (f && kb) est[f] = Math.round(kb * 1024); }
      let engine = 0;
      for (const r of performance.getEntriesByType?.("resource") || []) {
        if (/\/vendor\/three\/|\/js\/sky\/|\/assets\/fonts\/(archivo-latin|brygada-1918-latin-wght-normal|martian-mono)/.test(r.name)) engine += r.decodedBodySize || r.encodedBodySize || 0;
      }
      assets.critical(crit, LABELS[leg] || leg, { est, engine });
    }
    try {
      await Promise.all(jobs);
    } catch (e) {
      await stillP;
      failLeg(inst, e);
      return;
    }
    if (inst.state === "disposed") return;
    if (!def) { failLeg(inst, new Error("no leg module")); return; }
    // 3. build (it may be async: the leg is drawn once it and every texture it asked for are ready)
    try {
      owner = { kind: "leg", inst };
      const b = def.build?.call(def, inst.ctx);
      owner = null;
      if (b && typeof b.then === "function") await b;
      if (inst.state === "disposed") return;
      owner = { kind: "leg", inst };
      def.layout?.call(def, inst.ctx);
      owner = null;
      while (inst.pending.size) await Promise.all([...inst.pending]);
    } catch (e) {
      owner = null;
      failLeg(inst, e);
      return;
    }
    if (inst.state === "disposed" || inst.state === "failed") return;
    inst.state = "ready";
    hideStill(inst);
    inst.readyR();
    dirty = true;
    frame.wake(100);
    warm("leg", inst);
  }

  function showStill(inst, tex) {
    if (inst.stillPlane) return;
    const pl = new Plane(sys, { tex, name: "still", order: -1, rest: () => stillRest(inst, tex) });
    inst.stillPlane = pl;
    inst.scene.add(pl.mesh);
    dirty = true;
    frame.wake(50);
  }
  function stillRest(inst, tex) {
    const lay = layoutOf(inst.leg);
    const im = tex.image;
    if (lay.portrait && im && im.height > im.width) {
      const a = im.width / im.height, cw = Math.max(w, h * a), ch = cw / a;
      return { x: (w - cw) / 2, y: (h - ch) / 2, w: cw, h: ch };
    }
    // the landscape still is the land composition at the frame's own size: place the frame-uv window it shows
    // (the whole frame unless the layout zooms) where the live composition puts those frame coordinates
    const d = manifest[inst.leg], [W, H] = d.frame.l;
    const L0 = computeLayout(inst.leg, d, layoutJSON[inst.leg], W, H);
    const u0 = -L0.origin[0] / L0.fw, v0 = -L0.origin[1] / L0.fh;
    return { x: lay.origin[0] + u0 * lay.fw, y: lay.origin[1] + v0 * lay.fh, w: (W / L0.fw) * lay.fw, h: (H / L0.fh) * lay.fh };
  }
  function hideStill(inst) {
    if (!inst.stillPlane) return;
    inst.stillPlane.dispose();
    inst.stillPlane = null;
  }

  function failLeg(inst, e) {
    logOnce("leg" + inst.leg, `[wend] the ${inst.leg} leg failed; showing its still for this session:`, e);
    inst.failed = true;
    inst.state = "failed";
    for (const o of [...inst.planes, ...inst.types, ...inst.quads, ...inst.insts]) { try { o.dispose(); } catch {} }
    inst.planes.length = inst.types.length = inst.quads.length = inst.insts.length = 0;
    inst.byZ.clear();
    if (!inst.stillPlane) {
      const f = assets.pick(inst.data?.stills?.[layoutOf(inst.leg)?.portrait ? "port" : "land"]);
      if (f) holdTex(inst, f).then((t) => showStill(inst, t)).catch(() => {});
    } else inst.stillPlane.mesh.visible = true;
    inst.readyR();
    dirty = true;
  }

  function disposeInst(inst) {
    try { inst.def?.dispose?.call(inst.def, inst.ctx); } catch (e) { console.error(e); }
    for (const o of [...inst.planes, ...inst.types, ...inst.quads, ...inst.insts]) { try { o.dispose(); } catch {} }
    hideStill(inst);
    for (const t of inst.texFiles) assets.release(t);
    inst.texFiles.length = 0;
    inst.state = "disposed";
    inst.readyR();
    insts.delete(inst.leg);
  }

  function inst(leg) {
    if (!leg || !manifest[leg]) return null;
    let i = insts.get(leg);
    if (!i) { i = newInst(leg); insts.set(leg, i); }
    return i;
  }

  // ── ctx ──
  // cheap(): phones, touch screens and lite draw a plane's focus blur in one tap (plane.js)
  const isLite = () => quality === "lite", isCheap = () => quality === "lite" || ua.phone || !core.fine;
  const sys = { lite: isLite, cheap: isCheap, get aspect() { return 16 / 9; } };
  function sysFor(leg) {
    const d = manifest[leg];
    const a = d ? d.frame.l[0] / d.frame.l[1] : 16 / 9;
    return { lite: isLite, cheap: isCheap, aspect: a };
  }

  function makeCtx(I) {
    const track = (arr, o, mesh) => { arr.push(o); I.scene.add(mesh); return o; };
    const ctx = {
      THREE,
      get w() { return w; }, get h() { return h; }, get dpr() { return dpr * scale; },
      get portrait() { return w / h < 0.8; }, get phone() { return ua.phone; },
      get quality() { return quality; }, get lite() { return quality === "lite"; }, get tier() { return tier; },
      get time() { return performance.now() / 1000; },
      get scene() { return I.scene; }, camera,
      data: (leg = I.leg) => manifest[leg] || null,
      layout: (leg = I.leg) => layoutOf(leg),
      wake: (ms) => sky.wake(ms),
      grade(g) { I.gradeOverride = g ? normGrade(g) : null; },
      // any file under assets/ → Promise<Texture> (data: true → straight alpha, no mips; wrap: "mirror" | "repeat" |
      // "repeat-x"); while it loads, the leg is not yet ready (so its still shows)
      texture(file, opts = {}) {
        const job = holdTex(I, file, opts);
        const t = job.catch(() => {});
        I.pending.add(t); t.finally(() => I.pending.delete(t));
        return job;
      },
      // a file the leg listed in `extras`, already decoded: → Texture (or null if it failed)
      extra(x) { const e = extraSpec(x); return (e && I.preloaded.get(e.key)) || null; },

      // wrap: "mirror" | "repeat" | "repeat-x" gives the plane a wrapped texture (for set({ scroll })); list the plane
      // in extras as { file: "planes/<leg>-z<k>-{tier}.webp", wrap } (and leave it out of `planes`) to preload it
      // fadeEdges: { left, top, right, bottom } the frame edges this plane's hook dissolves (the ?holes test ignores
      // their edge band); also settable later as pl.fadeEdges
      plane(leg = I.leg, k = 0, { order, defaults, wrap = null, fadeEdges = null } = {}) {
        const d = manifest[leg];
        const p = d?.planes.find((q) => q.z === +k);
        if (!p) throw new Error(`[wend] ${leg} has no plane z${k}`);
        const f = assets.pick(p.files);
        let tex = I.preloaded.get(wrap ? `${f}|${wrap}` : f) || null;
        const pl = new Plane(sysFor(leg), {
          tex, box: p.box, name: `${leg} z${k}`, order: order ?? 10 * (+k + 1), defaults,
          rest: () => layoutOf(leg).rest(k),
          soft: p.soft ? I.preloaded.get(p.soft) : null,
          holesTex: holes && p.holes ? I.preloaded.get(p.holes) : null, fadeEdges,
        });
        if (!tex) { const job = holdTex(I, f, { wrap }).then((t) => { pl.setTexture(t); dirty = true; }); I.pending.add(job); job.finally(() => I.pending.delete(job)); }
        pl.leg = leg; pl.z = +k;
        if (!I.byZ.has(`${leg}:${k}`)) I.byZ.set(`${leg}:${k}`, pl);
        return track(I.planes, pl, pl.mesh);
      },

      tile(file, { order = 0, mirror = true, box = [0, 0, 1, 1], repeat = [1, 1], leg = I.leg, defaults } = {}) {
        file = file.replace("{tier}", tier);
        const key = file + (mirror ? "|mirror" : "|repeat-x");
        const tex = I.preloaded.get(key) || null;
        const pl = new Plane(sysFor(leg), {
          tex, box, name: `tile ${file}`, order, repeat, defaults,
          rest: () => { const L = layoutOf(leg); return { x: L.origin[0] + box[0] * L.fw, y: L.origin[1] + box[1] * L.fh, w: box[2] * L.fw, h: box[3] * L.fh }; },
        });
        if (!tex) {
          const job = holdTex(I, file, { wrap: mirror ? "mirror" : "repeat-x" }).then((t) => { pl.setTexture(t); dirty = true; });
          I.pending.add(job); job.finally(() => I.pending.delete(job));
        }
        return track(I.planes, pl, pl.mesh);
      },

      typePlane(opts = {}) {
        const leg = opts.leg || I.leg;
        const L = layoutOf(leg);
        const block = { ...(L.type || {}), ...opts };
        delete block.leg;
        if (!opts.view && (opts.x0 != null || opts.baseline != null)) delete block.view;   // the caller placed it in frame space
        const after = block.after ?? 0;
        const d = manifest[leg];
        const avg = hexRGB(block.hazeColor || "#FFFFFF");
        const pl = new Plane(sysFor(leg), { tex: null, box: [0, 0, 1, 1], name: `type ${block.text || block.lines}`, order: opts.order ?? 10 * (after + 1) + 5, rest: () => layoutOf(leg).rest(-1) });
        const tp = new TypePlane({ plane: pl, block, sky: avg, dpr: dpr * scale });
        // the plane's rest is its own text block, not a legs.json box
        pl._restFn = () => { const r = tp.geo?.rect || { x: 0, y: 0, w: 1, h: 1 }; return { x: r.x, y: r.y, w: r.w, h: r.h }; };
        pl.defaults = tp.rest;
        pl.set({});
        pl.mesh.visible = false;
        pl.isType = true;
        pl.leg = leg;
        tp.leg = leg;
        tp._layout = () => { const job = tp.relayout(layoutOf(leg), w, h, dpr).then(() => { pl.visible = pl.state.visible; dirty = true; frame.wake(30); }); I.pending.add(job); job.finally(() => I.pending.delete(job)); return job; };
        tp._layout();
        I.types.push(tp);
        I.scene.add(pl.mesh);
        return tp;
      },

      instances(opts = {}) {
        const o = makeInstances(opts);
        return track(I.insts, o, o.mesh);
      },
      quad(opts = {}) {
        const o = makeQuad(opts);
        o.leg = opts.leg || I.leg;
        return track(I.quads, o, o.mesh);
      },

      // every plane of the leg at its rest, and its type plane if the layout has one
      buildRest(leg = I.leg) {
        const d = manifest[leg];
        const want = I.spec?.planes || d.planes.map((p) => p.z);
        const planes = {};
        for (const p of d.planes) if (want.includes(p.z)) planes[p.z] = ctx.plane(leg, p.z);
        const anchors = d.anchors || {};
        if (anchors.shadow) {
          for (const z of anchors.shadow.on || []) if (planes[z]) planes[z].defaults.shadow = { c: anchors.shadow.c, r: anchors.shadow.r, soft: anchors.shadow.soft, k: anchors.shadow.k };
          for (const z of anchors.shadow.on || []) planes[z]?.set({});
        }
        const type = layoutOf(leg).type ? ctx.typePlane({ leg }) : null;
        return { planes, type };
      },
    };
    return ctx;
  }

  // ── seams ──
  const STD = ["tFrom", "tTo", "tHalf", "uS", "uRes", "uV", "uTime", "uPortrait", "uPr"];
  function seamMaterial(def, fragmentOverride) {
    const own = def.uniforms || {};
    const uniforms = {
      tFrom: { value: rt.from.texture }, tTo: { value: rt.to.texture }, tHalf: { value: rt.to.texture },
      uS: { value: 0 }, uRes: { value: new THREE.Vector2(w, h) }, uV: { value: 0 }, uTime: { value: 0 }, uPortrait: { value: 0 }, uPr: { value: 1 },
      ...own,
    };
    const frag = fragmentOverride || def.fragment || CROSSFADE;
    const src = `precision highp float;
uniform sampler2D tFrom;
uniform sampler2D tTo;
uniform sampler2D tHalf;
uniform float uS;
uniform vec2 uRes;
uniform float uV;
uniform float uTime;
uniform float uPortrait;
uniform float uPr;
${declare(own, frag, STD)}
in vec2 vUv;
out vec4 outColor;
${frag}
void main() { outColor = seam(vUv); }`;
    return fullScreen(src, uniforms, `wend-seam-${def.id}`);
  }

  async function seamInst(id) {
    if (seams.has(id)) return seams.get(id);
    const S = { id, def: null, fs: null, overlay: new THREE.Scene(), failed: false, built: false, wantHalf: false };
    seams.set(id, S);
    try {
      S.def = (await importRetry(`../seams/${id}.js`)).default;
    } catch (e) {
      logOnce("seam" + id, `[wend] seams/${id}.js:`, e);
      S.def = { id, from: SEAMS[id]?.[0], to: SEAMS[id]?.[1], fragment: CROSSFADE, uniforms: {} };
      S.failed = true;
    }
    S.fs = seamMaterial(S.def, S.failed ? CROSSFADE : null);
    S.ctx = makeSeamCtx(S);
    if (!S.failed) {
      // build may be async; until it (and every ctx.texture it asked for) is done, the stage cross-fades by hand
      try {
        owner = { kind: "seam", inst: S };
        const b = S.def.build?.call(S.def, S.ctx);
        owner = null;
        if (b && typeof b.then === "function") await b;
        // once after build (as a leg's), then again on every resize
        owner = { kind: "seam", inst: S };
        S.def.layout?.call(S.def, S.ctx);
        owner = null;
        while (S.I.pending.size) await Promise.all([...S.I.pending]);
        S.built = true;
        warm("seam", S);
      } catch (e) { owner = null; failSeam(S, e); }
    }
    dirty = true;
    frame.wake(50);
    return S;
  }

  function failSeam(S, e) {
    if (S.failed) return;
    logOnce("seamf" + S.id, `[wend] the ${S.id} seam failed; cross-fading for this session:`, e);
    S.failed = true;
    S.fs = seamMaterial({ id: S.id, uniforms: {} }, CROSSFADE);
    S.overlay.clear();
    dirty = true;
  }

  function makeSeamCtx(S) {
    S.I = { leg: S.def.to, scene: S.overlay, planes: [], types: [], quads: [], insts: [], texFiles: [], preloaded: new Map(), byZ: new Map(), pending: new Set(), def: null };
    const base = makeCtx(S.I);
    const ctx = Object.create(base, Object.getOwnPropertyDescriptors(base));
    Object.defineProperty(ctx, "overlay", { get: () => S.overlay });
    Object.defineProperty(ctx, "scene", { get: () => S.overlay });
    ctx.rt = {
      get from() { return rt.from; },
      get to() { return rt.to; },
      get half() {
        if (!rt.half) rt.half = new THREE.WebGLRenderTarget(Math.max(1, rt.to.width >> 1), Math.max(1, rt.to.height >> 1), rtOpts);
        S.wantHalf = true;
        if (S.fs) S.fs.uniforms.tHalf.value = rt.half.texture;
        return rt.half;
      },
    };
    ctx.params = (leg) => insts.get(leg)?.def?.params || {};
    ctx.leg = (leg) => insts.get(leg)?.def || null;
    return ctx;
  }

  const copy = fullScreen(`precision highp float;
uniform sampler2D tSrc;
in vec2 vUv;
out vec4 outColor;
void main() { outColor = texture(tSrc, vUv); }`, { tSrc: { value: null } }, "wend-copy");

  // ── warming ahead ──
  // A program's first use links it (three asks for its status then, which waits for the link), drivers finish
  // compiling it at its first draw, and a texture uploads at its first use: on a seam's first frame that was a stall
  // at the moment the transition is meant to be watched. So a seam once built and a leg once ready are warmed ahead,
  // one small step at a time, and only while the reader is at rest (the journey settled, nothing animating the sky):
  // each program compiled on its own (or all of them at once with compileAsync, off the main thread, where the
  // browser has KHR_parallel_shader_compile), each texture uploaded, each program drawn once into a 1×1 target
  // (hidden objects too). After each step a fence waits until the GPU has done it, so a step lands on a frame only if
  // the reader starts to scroll during that one step. Seams go first. A reader who never pauses between a seam's
  // build and the seam meets it unwarmed, as before; the next seam is therefore built at the first rest in a leg.
  const gl = renderer.getContext();
  const warmRT = new THREE.WebGLRenderTarget(1, 1, rtOpts);
  const parallel = !!gl.getExtension("KHR_parallel_shader_compile");
  const warmQ = [], warmed = new Set();   // the jobs; the programs (by source) already drawn once
  let warming = false;
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));
  const alive = ({ kind, it }) => !lost && !stopped && (kind === "seam"
    ? it.built && !it.failed && seams.get(it.id) === it
    : it.state === "ready" && !it.failed && insts.get(it.leg) === it);
  // the reader is at rest: settled, or the scroll still for 250 ms with the ship within half a pixel of it and its
  // speed under 40 px/s (the lean left is under 0.1°)
  let restY = NaN, restT = 0;
  function resting() {
    const now = performance.now(), st = journey.state, y = journey.scrollY;
    if (y !== restY) { restY = y; restT = now; }
    return st.settled || (now - restT > 250 && Math.abs(st.V) < 40 && Math.abs(st.y - y) < 0.5);
  }
  // → true once the reader is at rest and nothing animates the sky (a sky kept awake gets its turn after 4 s);
  // false if the sky stopped
  const atRest = () => new Promise((res) => {
    const t0 = performance.now();
    const look = () => {
      const now = performance.now();
      if (lost || stopped) res(false);
      else if (resting() && (now >= wakeUntil || now - t0 > 4000)) res(true);
      else setTimeout(() => onIdle(look, 1000), 100);
    };
    onIdle(look, 1000);
  });
  // → once the GPU has done everything asked of it so far (a fence, polled: nothing waits on it)
  function gpuDone() {
    let f = null;
    try { f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); } catch {}
    if (!f) return pause(100);
    const t0 = performance.now();
    return new Promise((res) => {
      const poll = () => {
        let done = true;
        try { done = gl.isContextLost() || gl.getSyncParameter(f, gl.SYNC_STATUS) === gl.SIGNALED || performance.now() - t0 > 3000; } catch {}
        if (!done) return void setTimeout(poll, 20);
        try { gl.deleteSync(f); } catch {}
        res();
      };
      setTimeout(poll, 20);
    });
  }
  function warm(kind, it) {
    const job = { kind, it, steps: null, scenes: kind === "seam" ? [it.fs.scene, it.overlay, copy.scene] : [it.scene], compiled: null };
    // off the main thread, so at once (compileAsync asks three for the extension, which warns where it is missing)
    if (parallel) job.compiled = Promise.all(job.scenes.map((sc) => renderer.compileAsync(sc, camera))).catch(() => {});
    if (kind === "seam") warmQ.unshift(job); else warmQ.push(job);
    if (!warming) warmNext();
  }
  async function warmNext() {
    warming = true;
    while (warmQ.length) {
      if (!(await atRest())) break;
      const job = warmQ[0];   // a seam queued meanwhile comes first
      job.steps ||= warmSteps(job);
      const n = alive(job) ? job.steps.next() : { done: true };
      if (n.done) { warmQ.shift(); continue; }
      // a shader that fails is reported (and its leg or seam failed) through onShaderError, as at a real draw
      try { await n.value(); await gpuDone(); }
      catch (e) { owner = null; warmQ.shift(); logOnce("warm" + (job.it.id || job.it.leg), "[wend] warming:", e); }
    }
    warming = false;
  }
  function* warmSteps(job) {
    const texs = new Set(), draws = new Map();
    for (const sc of job.scenes) {
      sc.traverse((o) => {
        const m = o.material, u = m?.uniforms;
        if (u) for (const k in u) { const v = u[k]?.value; if (v?.isTexture && v.image && !v.isRenderTargetTexture) texs.add(v); }
        const key = o.isMesh && m && !Array.isArray(m) && m.vertexShader + "\u0000" + m.fragmentShader + JSON.stringify(m.defines || 0);
        if (key && !warmed.has(key) && !draws.has(key)) draws.set(key, [o, sc]);
      });
    }
    if (parallel) yield () => job.compiled;
    else for (const [o, sc] of draws.values()) yield () => renderer.compile(o, camera, sc);
    for (const t of texs) {
      const p = renderer.properties.get(t);
      if (!(p.__webglTexture && p.__version === t.version)) yield () => renderer.initTexture(t);
    }
    for (const [key, [o]] of draws) {
      yield () => {
        if (warmed.has(key)) return;
        syncObjects(job.kind === "seam" ? job.it.I : job.it);
        const vis = o.visible, cull = o.frustumCulled;
        o.visible = true; o.frustumCulled = false;
        owner = { kind: job.kind, inst: job.it };
        try { renderer.setRenderTarget(warmRT); renderer.render(o, camera); warmed.add(key); }
        finally { o.visible = vis; o.frustumCulled = cull; owner = null; renderer.setRenderTarget(null); }
      };
    }
  }

  // ── drawing ──
  function resetParams(I) {
    if (!I?.def?.params) return;
    const p = I.def.params, d = I.defaults;
    for (const k of Object.keys(p)) if (!(k in d)) delete p[k];
    for (const k of Object.keys(d)) p[k] = typeof d[k] === "object" && d[k] !== null ? JSON.parse(JSON.stringify(d[k])) : d[k];
  }

  function renderLeg(I, p, info, target) {
    const lean = (core.leanOf(journey.state.V) * Math.PI) / 180;
    renderer.setRenderTarget(target);
    renderer.clear();
    if (!I) return;
    I.used = performance.now();
    if (I.state === "ready" && !I.failed) {
      owner = { kind: "leg", inst: I };
      try {
        I.def.update?.call(I.def, I.ctx, p, { ...info, params: I.def.params });
      } catch (e) {
        owner = null;
        failLeg(I, e);
      }
    }
    syncObjects(I, lean);
    if (I.stillPlane) I.stillPlane._sync();
    owner = { kind: "leg", inst: I };
    renderer.render(I.scene, camera);
    owner = null;
  }

  // every object made through ctx: matrices and the stage's own uniforms, just before a draw
  function syncObjects(I, lean = 0) {
    for (const pl of I.planes) {
      pl._sync();
      if (holes && pl.material.uniforms.uHolesOn.value > 0.5) {
        const L = layoutOf(pl.leg || I.leg), A = sysFor(pl.leg || I.leg).aspect;
        pl.material.uniforms.uHoleEdge.value.set(2.5 / 512, (2.5 * A) / 512, (3 * L.fw * dpr * scale) / 512, 0);
        pl.material.uniforms.uView.value.set(rtW, rtH);
      }
    }
    for (const tp of I.types) tp.plane._sync(lean);
    for (const q of I.quads) {
      const L = layoutOf(q.leg);
      q.uniforms.uRes.value.set(w, h);
      if (L) q.uniforms.uFrame.value.set(L.origin[0], L.origin[1], L.fw, L.fh);
      q.uniforms.uTime.value = performance.now() / 1000;
    }
    for (const o of I.insts) { o.uniforms.uRes.value.set(w, h); o.uniforms.uTime.value = performance.now() / 1000; }
  }

  function legGrade(I) {
    if (!I || holes) return IDENTITY;
    if (I.state !== "ready" || I.failed) return I.data?.stills?.graded === false ? normGrade(I.data?.grade) : { ...IDENTITY, vignette: normGrade(I.data?.grade).vignette };
    return I.gradeOverride || (I._grade ||= normGrade(I.data?.grade));
  }

  function draw(t, dt) {
    if (stopped || lost || document.hidden) return false;
    const st = journey.state;
    manage(st);
    const moving = st.J !== lastJ || Math.abs(st.V - lastV) > 0.5;
    const woke = t < wakeUntil;
    // phones: the frame the canvas idles on (one leg, no seam, the ship settled, no one-shot running) is drawn sharp
    const rest = ua.phone && !st.seam && st.settled && !moving && !woke;
    if (rest !== sharp) { sharp = rest; applySize(); }
    if (!dirty && !moving && !woke) { idleFrames++; return false; }
    // covered: a fully opaque section is on screen and no seam runs
    const sec = journey.sec(st.id);
    if (!st.seam && sec?.el.hasAttribute("data-covers") && !dirty && !woke) { lastJ = st.J; lastV = st.V; return false; }
    idleFrames = 0;
    dirty = false;
    lastJ = st.J; lastV = st.V;
    const want = st.seam && ua.phone ? 0.75 : 1;
    if (want !== seamScale) { seamScale = want; applySize(); }
    const info = { sec: st.id, role: "main", s: st.s, V: st.V, t: t / 1000, dt };
    let g;
    if (st.seam) {
      let S = seams.get(st.seam);
      if (!S?.def || !S.fs || !(S.built || S.failed)) S = null;   // its module is still loading or building
      const A = insts.get(st.from), B = insts.get(st.to);
      if (st.seam !== lastSeam) { lastSeam = st.seam; seamT0 = t; }
      resetParams(A); resetParams(B);
      if (S && !S.failed) {
        owner = { kind: "seam", inst: S };
        try {
          // both legs always have an object (a throwaway one while a leg is still loading), so a seam can write
          // info.params[leg].x on any frame
          const params = { [st.from]: A?.def?.params || {}, [st.to]: B?.def?.params || {} };
          S.def.update?.call(S.def, S.ctx, st.s, { s: st.s, p: st.p, V: st.V, t: t / 1000, dt, from: st.from, to: st.to, params });
        } catch (e) { failSeam(S, e); }
        owner = null;
      }
      // a seam may say which sides it reads this frame (needs(s) → { from, to }); a side it doesn't read is not drawn
      // (its target keeps an older frame, which the seam promises not to sample)
      let need = { from: true, to: true };
      if (S && !S.failed && typeof S.def.needs === "function") {
        try { const n = S.def.needs.call(S.def, st.s); if (n) need = { from: n.from !== false, to: n.to !== false }; }
        catch (e) { failSeam(S, e); }
      }
      if (need.from || !S || S.failed) renderLeg(A, 1, { ...info, sec: st.prev, role: "from" }, rt.from);
      else if (A) A.used = performance.now();
      if (need.to || !S || S.failed) renderLeg(B, st.p, { ...info, role: "to" }, rt.to);
      else if (B) B.used = performance.now();
      if (S?.wantHalf && rt.half && (need.to || S.failed)) {
        copy.uniforms.tSrc.value = rt.to.texture;
        renderer.setRenderTarget(rt.half);
        renderer.render(copy.scene, camera);
      }
      renderer.setRenderTarget(rt.main);
      renderer.clear();
      if (S) {
        const u = S.fs.uniforms;
        u.tFrom.value = rt.from.texture; u.tTo.value = rt.to.texture;
        if (!S.wantHalf) u.tHalf.value = rt.to.texture;
        u.uS.value = st.s; u.uRes.value.set(w, h); u.uV.value = st.V; u.uTime.value = (t - seamT0) / 1000;
        u.uPortrait.value = w / h < 0.8 ? 1 : 0; u.uPr.value = dpr * scale;
        owner = { kind: "seam", inst: S };
        renderer.render(S.fs.scene, camera);
        if (!S.failed && S.overlay.children.length) {
          syncObjects(S.I, (core.leanOf(st.V) * Math.PI) / 180);
          renderer.autoClear = false;
          renderer.render(S.overlay, camera);
          renderer.autoClear = true;
        }
        owner = null;
      } else {
        // the seam's module is still loading: cross-fade by hand
        copy.uniforms.tSrc.value = (st.s < 0.5 ? rt.from : rt.to).texture;
        renderer.render(copy.scene, camera);
      }
      g = mixGrade(legGrade(A), legGrade(B), st.s);
    } else {
      lastSeam = null;
      const I = insts.get(st.leg);
      if (I) resetParams(I);
      renderLeg(I, st.p, info, rt.main);
      g = legGrade(I);
    }
    // the grade, to the screen
    grade.set(g);
    grade.uniforms.tMain.value = rt.main.texture;
    grade.uniforms.uOff.value = holes ? 1 : 0;
    grade.uniforms.uGrain.value = 0.035;
    // the grain's seed changes only as you scroll, and the loop's two ends share it
    const Je = journey.Jend || 1;
    grade.uniforms.uSeed.value = Math.floor((((st.J % Je) + Je) % Je) * 400);
    let i = 0;
    for (const s of scrims.values()) { if (i >= 6) break; grade.uniforms.uScrim.value[i].set(s.x, s.y, s.w, s.h); grade.uniforms.uScrimK.value[i] = s.k; i++; }
    for (; i < 6; i++) grade.uniforms.uScrimK.value[i] = 0;
    renderer.setRenderTarget(null);
    renderer.render(grade.scene, camera);
    drawn++;
    tierMeasure(t, dt);
    if (debug) debugDraw(st, t);
    // the first frame of the current leg with its textures
    if (!readyDone) {
      const done = (l) => { const I = insts.get(l); return !manifest[l] || (I && (I.state === "ready" || I.state === "failed")); };
      if (st.seam ? done(st.from) && done(st.to) : done(st.leg)) { readyDone = true; readyResolve(); }
    }
    return woke;
  }

  // ── loading by journey order; at most three legs resident ──
  let idleFrames = 0, drawn = 0, loading = null;
  // the first view is the current leg alone: the next one is fetched once the visitor has boarded and the page has
  // gone quiet (or once they are a third of the way through this leg, whichever comes first)
  let nextOK = document.documentElement.classList.contains("is-boarded");
  if (!nextOK) { const off = core.on("boarded", () => { off(); onIdle(() => { nextOK = true; frame.wake(30); }); }); }
  const secLegs = () => journey.sections.map((s) => s.leg);
  function wanted(st) {
    const legs = secLegs();
    const i = st.index;
    const cur = st.seam ? [st.from, st.to] : [st.leg];
    let next = null, prev = null;
    // the next leg wraps past the end of the page (the footer goes round to the hero, so the valley is resident
    // before the loop lands on it); the previous one does not (the hero never preloads the footer's dawn)
    for (let j = 1; j < legs.length; j++) { const l = legs[(i + j) % legs.length]; if (l !== st.leg && !cur.includes(l)) { next = l; break; } }
    for (let k = i - 1; k >= 0; k--) if (legs[k] !== st.leg && !cur.includes(legs[k])) { prev = legs[k]; break; }
    const out = [...cur];
    if (next && (st.p > 0.4 || st.seam)) out.push(next);
    if (prev) out.push(prev);
    if (next && !out.includes(next) && (nextOK || st.p > 0.3)) out.push(next);
    return [...new Set(out)].filter((l) => manifest[l]);
  }
  function manage(st) {
    if (!st.leg) return;
    const W = wanted(st);
    const keep = new Set(W.slice(0, 3));
    if (st.seam && !seams.has(st.seam)) seamInst(st.seam);
    // pre-load the next seam's module once we're near it, or at the reader's first rest in this leg (once it is
    // drawn), so it can be warmed at rest (above)
    const nxt = journey.sections[st.index + 1];
    if (nxt?.seam && st.p > 0.4 && !seams.has(nxt.seam)) seamInst(nxt.seam);
    if (nextOK && !st.seam && insts.get(st.leg)?.state === "ready" && resting()) {
      const ahead = journey.sections.slice(st.index + 1).find((s) => s.seam);
      if (ahead && !seams.has(ahead.seam)) seamInst(ahead.seam);
    }
    if (!loading) {
      for (const leg of W.slice(0, 3)) {
        const I = inst(leg);
        if (I && I.state === "idle") { loading = loadLeg(I).catch((e) => failLeg(I, e)).finally(() => { loading = null; frame.wake(30); }); break; }
      }
    }
    // evict anything not wanted when over three, the least recently used first
    if (insts.size > 3) {
      const extra = [...insts.values()].filter((I) => !keep.has(I.leg) && I.state !== "loading").sort((a, b) => a.used - b.used);
      while (insts.size > 3 && extra.length) disposeInst(extra.shift());
    }
    // the budget
    const cap = (ua.phone ? 90 : 180) * 1048576;
    if (assets.gpuBytes() > cap) {
      const extra = [...insts.values()].filter((I) => !W.slice(0, 2).includes(I.leg) && I.state !== "loading").sort((a, b) => a.used - b.used);
      if (extra.length) disposeInst(extra[0]);
    }
  }

  // ── the quality tier (frames 10–90) and dynamic resolution ──
  const tm = { n: 0, sum: 0, win: [], winT: 0, good: 0 };
  function tierMeasure(t, dt) {
    if (!measuring || dt <= 0 || dt > 0.25) return;
    const ms = dt * 1000;
    tm.n++;
    if (tm.n > 10 && tm.n <= 90) tm.sum += ms;
    if (tm.n === 90) {
      const mean = tm.sum / 80;
      if (mean > 40) { toPoster("slow"); return; }
      if (mean > 22 && quality !== "lite") { quality = "lite"; measure(); applySize(); relayoutAll(); }
    }
    if (tm.n <= 90) return;
    tm.win.push(ms);
    if (t - tm.winT >= 1000) {
      const mean = tm.win.reduce((a, b) => a + b, 0) / tm.win.length;
      tm.win.length = 0; tm.winT = t;
      if (mean > 20 && dyn > dynMin() + 1e-6) { dyn = Math.max(dynMin(), dyn - 0.1); tm.good = 0; applySize(); }
      else if (mean < 12) { if (++tm.good >= 3 && dyn < 1) { dyn = Math.min(1, dyn + 0.1); tm.good = 0; applySize(); } }
      else tm.good = 0;
    }
  }

  function toPoster(why) {
    console.info(`[wend] switching to the poster (${why})`);
    try {
      const st = journey.state;
      sessionStorage.setItem("wend:poster", "1");
      sessionStorage.setItem("wend:restore", `${st.id}:${st.p.toFixed(4)}`);
    } catch {}
    stopped = true;
    location.reload();
  }

  // ── resize ──
  function relayoutAll() {
    layouts.clear();
    for (const I of insts.values()) {
      for (const pl of I.planes) pl.relayout();
      I.stillPlane?.relayout();
      for (const tp of I.types) tp._layout();
      if (I.state === "ready") { try { I.def.layout?.call(I.def, I.ctx); } catch (e) { failLeg(I, e); } }
    }
    // a seam's overlay objects follow the layout too, and its optional layout(ctx) runs again
    for (const S of seams.values()) {
      if (!S.I || S.failed) continue;
      for (const pl of S.I.planes) pl.relayout();
      for (const tp of S.I.types) tp._layout();
      if (S.built) { try { S.def.layout?.call(S.def, S.ctx); } catch (e) { failSeam(S, e); } }
    }
    dirty = true;
  }
  core.on("resize", () => { measure(); applySize(); relayoutAll(); frame.wake(100); });

  // ── lost context ──
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    lost = true;
    let n = 0;
    try { n = +(sessionStorage.getItem("wend:lost") || 0) + 1; sessionStorage.setItem("wend:lost", String(n)); } catch {}
    const I = insts.get(journey.state.leg);
    const f = I && assets.pick(I.data?.stills?.[layoutOf(I.leg)?.portrait ? "port" : "land"]);
    if (f && still) { still.src = assets.base + f; still.hidden = false; }
    // free everything now, while the old context's objects can be deleted quietly; the legs rebuild on restore
    for (const J of [...insts.values()]) disposeInst(J);
    assets.dropTextures();
    for (const r of Object.values(rt)) r?.dispose();
    if (n >= 2) toPoster("second lost context");
  });
  canvas.addEventListener("webglcontextrestored", () => {
    for (const S of seams.values()) S.fs = seamMaterial(S.def, S.failed ? CROSSFADE : null);
    lost = false;
    if (still) still.hidden = true;
    dirty = true;
    frame.wake(200);
  });

  // ── debug ──
  let dbg = null, fpsT = 0, fpsN = 0, fps = 0;
  function debugDraw(st, t) {
    fpsN++;
    if (t - fpsT > 500) { fps = Math.round((fpsN * 1000) / (t - fpsT)); fpsN = 0; fpsT = t; }
    if (!dbg) {
      dbg = document.createElement("div");
      dbg.className = "skydebug";
      dbg.innerHTML = '<pre class="skydebug__panel"></pre><svg class="skydebug__boxes" aria-hidden="true"></svg>';
      document.body.appendChild(dbg);
    }
    const I = insts.get(st.leg);
    dbg.firstChild.textContent = [
      `leg ${st.leg}${I ? ` (${I.state}${I.def?.stub ? ", stub" : ""})` : ""}  sec ${st.id}`,
      `p ${st.p.toFixed(3)}  J ${st.J.toFixed(3)}`,
      `seam ${st.seam || "—"}  s ${st.s.toFixed(3)}`,
      `V ${Math.round(st.V)} px/s`,
      `fps ${fps}  ${quality}  tier ${tier}`,
      `dpr ${dpr}  scale ${scale.toFixed(2)}  ${rtW}×${rtH}`,
      `gpu ≈ ${(assets.gpuBytes() / 1048576).toFixed(1)} MB`,
      `resident ${[...insts.keys()].join(" ")}`,
    ].join("\n");
    const svg = dbg.lastChild;
    svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    let html = "";
    if (I) {
      for (const pl of [...I.planes, ...I.types.map((tp) => tp.plane)]) {
        if (!pl.mesh.visible) continue;
        const b = pl.box;
        const c = [[b[0], b[1]], [b[0] + b[2], b[1]], [b[0] + b[2], b[1] + b[3]], [b[0], b[1] + b[3]]].map(([u, v]) => pl.project(u, v));
        const pts = c.map((q) => `${q.x.toFixed(1)},${q.y.toFixed(1)}`).join(" ");
        html += `<polygon points="${pts}"/><text x="${c[0].x + 4}" y="${c[0].y + 14}">${pl.name}</text>`;
      }
    }
    svg.innerHTML = html;
  }

  // ── the API ──
  const sky = {
    ready,
    assets: { onProgress: assets.onProgress },
    get quality() { return quality; },
    get tier() { return tier; },
    get renderer() { return renderer; },
    state: {
      get legs() { return [...insts.keys()]; }, get scale() { return scale; }, get dpr() { return dpr; },
      get gpuMB() { return assets.gpuBytes() / 1048576; }, get w() { return w; }, get h() { return h; }, get drawn() { return drawn; },
    },
    project(leg, k, u, v) {
      const I = insts.get(leg);
      const pl = I?.byZ.get(`${leg}:${k}`) || [...insts.values()].map((J) => J.byZ.get(`${leg}:${k}`)).find(Boolean);
      if (pl && pl.mesh.visible && pl._a) return pl.project(u, v);
      const L = layoutOf(leg);
      if (!L) return null;
      const r = L.rest(k), d = manifest[leg].planes.find((q) => q.z === +k);
      if (!d) { const [x, y] = L.toScreen(u, v); return { x, y }; }
      const b = d.box;
      return { x: r.x + ((u - b[0]) / b[2]) * r.w, y: r.y + ((v - b[1]) / b[3]) * r.h };
    },
    scrim(key, rect, k = 0.5) {
      if (!rect) scrims.delete(key);
      else scrims.set(key, { x: rect.x, y: rect.y, w: rect.w, h: rect.h, k: clamp(k, 0, 1) });
      dirty = true;
      frame.wake(30);
    },
    wake(ms = 0) { wakeUntil = Math.max(wakeUntil, performance.now() + ms); frame.wake(ms); },
    legReady(leg) {
      const I = inst(leg);
      return I ? I.readyP : Promise.resolve();
    },
    idle() {
      if (loading || dirty || performance.now() < wakeUntil) return false;
      const st = journey.state;
      for (const l of st.seam ? [st.from, st.to] : [st.leg]) {
        const I = insts.get(l);
        if (manifest[l] && (!I || I.state === "idle" || I.state === "loading" || I.pending.size)) return false;
      }
      const S = st.seam && seams.get(st.seam);
      if (st.seam && !(S?.def && S.fs && (S.built || S.failed))) return false;
      return true;
    },
    layout: layoutOf,
    data: (leg) => manifest[leg] || null,
    start() {
      measure();
      applySize();
      frame.add(draw, 10);
      frame.wake(200);
    },
    stop() { stopped = true; },
    // for tools and debugging only: the resident legs and loaded seams
    debug: { insts, seams, rt, renderer: () => renderer },
  };
  return sky;
}

const LABELS = { valley: "the valley", astronaut: "the clear line", rome: "Rome", fuji: "the Snow Coast", verdigris: "the Verdigris", arch: "the Stair", figure: "the Umber", dawn: "the valley at dawn" };
