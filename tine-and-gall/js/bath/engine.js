// Tine & Gall: the bath engine (SPEC 5). One fixed WebGL2 canvas; three.js is only a thin wrapper (raw GLSL3
// materials on one fullscreen triangle, render targets). Per frame: the stylus field and ripples (field.js) ->
// plate passes (only when dirty) -> display (HDR) -> lean bloom -> composite with dither.
//
//   const bath = createBath(canvas, { tier: "high" | "medium" | "low", calm: false })
//   the API is SPEC 5.11. Extensions (also listed there): setScroll({ snap: true }) changes plate without the lift
//   (deep links, __tg.goto); runFront('gall', { r }) takes a radius in CSS px; stats.pending says a plate re-render
//   or a front is still in flight (for __tg.settled). Pl. V's own pull is scrubbed from its T here (demoPull).
//   setFinale({ ..., safe, recompose }): safe is the open band between the order's cards (CSS px); recompose: true
//   re-lays the same bath into a new band on its own clock (a resize) instead of throwing it again; a throw starts
//   at the next frame's time. safe.night (optional, { x, y, w } CSS px, and h and rise when known): the night card
//   where it will stand (rise: how much taller booking may make it, upwards), so Pl. IV's booked bath keeps clear of
//   its edges.
//   runFront('rewet', { wet: true, duration }): the plate re-blooms behind a radial front over water that is still
//   wet (the egg's rest after the gall), not over a print.
//   hand('lale', { x, y, side, heart }) -> { ids, steps, end, ... } | null: the master's hand finishes the visitor's
//   drops at (x, y) into a tulip (user ops on the wall clock); steps is the ghost needle's script.
//   undo(ids, { duration }) -> Promise: user ops run backwards to nothing (exact) and are forgotten.
//   capture({ region: { x, y, w, h } }): a 1:1 crop of the tray (CSS px) at the screen's pixel ratio, for thumbnails.
//   The finale's ops held under the order's form card (Pl. IV's twin column: plates.js lale4, op.underCard) are thrown
//   as that card's top passes above them, read from setSheets (finaleCard); a print and captures show them whole.
import * as THREE from "three";
import { gsap } from "gsap";
import { createOpStore, ROW, ROWS, MAX_OPS, TEXELS, HOUSE_LINEAR, CLEAR, NONE, HOUSE_SLOT, walk, activation, OP, drop, stroke, forward, clear as clearOp, sprinkleSite, sprinkleSlot, sprinkleLand } from "./ops.js";
import { buildPlate, buildFinale, budgetFor, finalePalette, PLATES } from "./plates.js";
import { createField } from "./field.js";
import { createCapturer } from "./capture.js";
import { VERT } from "./glsl/common.js";
import { PLATE_FRAG, STRIP_FRAG } from "./glsl/plate.js";
import { DISPLAY_FRAG } from "./glsl/display.js";
import { PREFILTER_FRAG, DOWN_FRAG, UP_FRAG } from "./glsl/bloom.js";
import { COMPOSITE_FRAG } from "./glsl/composite.js";
import { NOISE_FRAG, FIBRE_FRAG, BLUE_FRAG } from "./glsl/support.js";

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// never under one CSS px a plate pixel: lower, a phone's plates (and a sheet lifting off them) read soft and stair-step
const SCALE = { high: 1.5, medium: 1.0, low: 1.0 };
const BLOOM_GAIN = 0.42;
const PLATE_COUNT = 8;
const USER_MAX = 40;                   // user ops per plate (SPEC 5.3); the oldest is forgotten past it
const YOURS = 9;                       // the YOURS plate id (row 9, the palette texture's row 9)
const STRIP_CSS = 14;                  // the fore-edge strip's height (CSS px)
const FAR = 1e5;                       // a wall clock beyond every op: captures show plates complete
const PIXEL_BUDGET = 2.6e6;            // device px the bath draws at most (before the FPS ladder)

export function createBath(canvas, { tier = "high", calm = false, monitor = true } = {}) {
  // ── renderer ─────────────────────────────────────────────────────────────────────────────────────────────────
  let shaderFailed = false;
  const renderer = new THREE.WebGLRenderer({
    canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: "high-performance",
  });
  renderer.autoClear = false;
  renderer.debug.onShaderError = (gl, program, vs, fs) => {
    shaderFailed = true;
    const log = (s) => gl.getShaderInfoLog(s);
    console.warn("tine-and-gall: bath shader failed\n", log(vs), log(fs), gl.getProgramInfoLog(program));
  };
  // every bath target is half float: without a renderable float colour buffer nothing would draw (a black page)
  const floatColour = renderer.extensions.has("EXT_color_buffer_float") || renderer.extensions.has("EXT_color_buffer_half_float");
  let targetsFailed = !floatColour;
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const mesh = new THREE.Mesh(geo);
  mesh.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(mesh);
  const pass = (mat, target) => { mesh.material = mat; renderer.setRenderTarget(target); renderer.render(scene, camera); };
  const material = (frag, uniforms) => new THREE.RawShaderMaterial({
    vertexShader: VERT, fragmentShader: frag, uniforms, glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false,
  });

  // ── support textures: generated once on the GPU (again after a lost context) ─────────────────────────────────
  const supportTarget = (size, wrap, mips) => new THREE.WebGLRenderTarget(size, size, {
    type: THREE.UnsignedByteType, format: THREE.RGBAFormat, depthBuffer: false,
    wrapS: wrap, wrapT: wrap, magFilter: THREE.LinearFilter,
    minFilter: mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, generateMipmaps: mips,
  });
  const noiseRT = supportTarget(256, THREE.RepeatWrapping, true);
  const fibreRT = supportTarget(512, THREE.MirroredRepeatWrapping, true);
  const blueRT = supportTarget(64, THREE.RepeatWrapping, false);
  blueRT.texture.minFilter = blueRT.texture.magFilter = THREE.NearestFilter;
  const supportMats = [
    [material(NOISE_FRAG, { uSize: { value: new THREE.Vector2(256, 256) } }), noiseRT],
    [material(FIBRE_FRAG, { uSize: { value: new THREE.Vector2(512, 512) } }), fibreRT],
    [material(BLUE_FRAG, {}), blueRT],
  ];
  const drawSupport = () => { for (const [m, t] of supportMats) pass(m, t); };
  drawSupport();

  const zeroTex = new THREE.DataTexture(new Float32Array(4), 1, 1, THREE.RGBAFormat, THREE.FloatType);
  zeroTex.needsUpdate = true;

  // ── the op texture ──────────────────────────────────────────────────────────────────────────────────────────
  const store = createOpStore();
  const opsTex = new THREE.DataTexture(store.data, MAX_OPS * TEXELS, ROWS, THREE.RGBAFormat, THREE.FloatType);
  opsTex.minFilter = opsTex.magFilter = THREE.NearestFilter;
  opsTex.needsUpdate = true;

  // palettes as a texture too, for the edge strips (8 slots x 16 rows: rgb linear, a = house index)
  const palData = new Float32Array(8 * 16 * 4);
  const palTex = new THREE.DataTexture(palData, 8, 16, THREE.RGBAFormat, THREE.FloatType);
  palTex.minFilter = palTex.magFilter = THREE.NearestFilter;
  // each sheet's bottom-edge stain reach along its width (64 bins x 8 sheets), linear between bins
  const wickData = new Uint8Array(64 * 8 * 4);
  const wickTex = new THREE.DataTexture(wickData, 64, 8, THREE.RGBAFormat, THREE.UnsignedByteType);
  wickTex.minFilter = wickTex.magFilter = THREE.LinearFilter;
  wickTex.needsUpdate = true;

  // ── state ──────────────────────────────────────────────────────────────────────────────────────────────────
  const st = {
    W: 1, H: 1, tw: 1, th: 1, scale: SCALE[tier] ?? 1,
    tray: { x: 20, y: 56, w: 1, h: 1 }, recipeW: 0, recipes: [], regenTimer: 0,
    scroll: { a: 0, Ta: 0, b: null, Tb: 0, P: 0, dialect: 0, cut: false },
    shown: 0, shownT: 0, wet: 1, time: 0, lastT: -1, fpsEMA: 60, fpsAge: 0, level: 0,
    bloom: true, aa: true, lost: false, ready: false, dirty: true,
    window: [0, 0], windowTo: [0, 0],
    intro: { outline: 1, pour: 1, clock: null },
    fronts: [],                                           // running front animations
    pull: null, rewet: null, skim: null, label: null, flash: null, jump: null, fade: null,
    sheets: [], rows: [],
    palettes: [],                                         // per plate: { from: [rgb], to: [rgb], idx: [], t0, dur }
    platesVersion: 0,
    // the user's water: ops in row 8 on the live plate, the stylus field over it
    user: [], userPlate: 0, userVersion: 0, fieldVersion: 0, opId: 0, pigCycle: 0, lastDrift: 0,
    yours: null,                                          // { plate, T, palette } once a Pull froze YOURS
    finale: { base: 2, pigments: null, scale: 1, yours: false },
    hand: null, charge: 0,
    isolate: { pigment: -1, x: 0, y: 0, progress: 0 }, outline: { pigment: -1, pulse: 0 },
    night: 0, loupe: { x: 0, y: 0, r: 45, on: false },
    gall: null,                                           // { x, y (screen q), r, t0, dur }
    ringT: { id: -1, T: 0, clock: 0 },                    // the recipe's drops that landed since the last frame
    planDone: null, lastLift: 0, pending: false, rendered: 0,
  };
  for (let i = 0; i < PLATE_COUNT; i++) {
    const pal = (PLATES[i].palette || []).slice(0, 8);
    const rgb = Array.from({ length: 8 }, (_, k) => (HOUSE_LINEAR[pal[k] ?? 0] || [0, 0, 0]).slice());
    st.palettes.push({ from: rgb.map((c) => c.slice()), to: rgb.map((c) => c.slice()), cur: rgb, idx: Array.from({ length: 8 }, (_, k) => pal[k] ?? 0), t0: 0, dur: 0 });
  }
  function writePalTex() {
    for (let id = 0; id < 16; id++) {
      const pal = id < PLATE_COUNT ? st.palettes[id] : id === YOURS && st.yours ? st.yours.palette : st.palettes[0];
      for (let k = 0; k < 8; k++) {
        const o = (id * 8 + k) * 4;
        palData[o] = pal.cur[k][0]; palData[o + 1] = pal.cur[k][1]; palData[o + 2] = pal.cur[k][2]; palData[o + 3] = pal.idx[k];
      }
    }
    palTex.needsUpdate = true;
  }
  writePalTex();

  // ── targets ────────────────────────────────────────────────────────────────────────────────────────────────
  const plateTargets = [0, 1].map(() => ({ rt: null, key: "" }));
  let hdrRT = null;
  let bloomDown = [], bloomUp = [];
  let stripRT = null, stripKey = "";
  const halfTarget = (w, h, filter = THREE.LinearFilter) => new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), {
    type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false,
    minFilter: filter, magFilter: filter, generateMipmaps: false,
  });
  // fresh: after a restored context the old targets belong to the lost one (nothing to free, nothing to delete)
  function allocTargets(fresh = false) {
    if (!fresh) {
      for (const p of plateTargets) p.rt?.dispose();
      hdrRT?.dispose();
      for (const t of [...bloomDown, ...bloomUp]) t.dispose();
    }
    for (const p of plateTargets) p.key = "";
    // linear: the display reads them exactly (texelFetch) except where it must resample (the hover wake, the curl,
    // the sheet's soft read of what it lies on)
    for (const p of plateTargets) {
      p.rt = new THREE.WebGLRenderTarget(st.tw, st.th, {
        count: 2, type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false,
        minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false,
      });
    }
    hdrRT = halfTarget(st.tw, st.th);
    bloomDown = []; bloomUp = [];
    let w = st.tw, h = st.th;
    for (let i = 0; i < 5; i++) { w = Math.max(1, w >> 1); h = Math.max(1, h >> 1); bloomDown.push(halfTarget(w, h)); }
    for (let i = 0; i < 4; i++) bloomUp.push(halfTarget(bloomDown[i].width, bloomDown[i].height));
    stripKey = "";
    // a driver may still refuse the two-attachment half-float target: check once, so ready rejects and the page
    // falls back instead of showing a black tray
    if (!st.fbChecked && floatColour) {
      st.fbChecked = true;
      const gl = renderer.getContext();
      renderer.setRenderTarget(plateTargets[0].rt);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) targetsFailed = true;
      renderer.setRenderTarget(null);
    }
  }

  // ── materials ──────────────────────────────────────────────────────────────────────────────────────────────
  const common = () => ({
    uRes: { value: new THREE.Vector2(1, 1) }, uScale: { value: 1 }, uTray: { value: new THREE.Vector4(0, 0, 1, 1) },
    uTime: { value: 0 }, uNoise: { value: noiseRT.texture }, uFibre: { value: fibreRT.texture }, uBlue: { value: blueRT.texture },
  });
  const vec4s = (n) => Array.from({ length: n }, () => new THREE.Vector4());
  const houseVecs = () => HOUSE_LINEAR.map((c) => new THREE.Vector3(...c));
  const plateMat = material(PLATE_FRAG, {
    ...common(), uOps: { value: opsTex },
    uRow: { value: 0 }, uCount: { value: 0 }, uURow: { value: ROW.USER }, uUCount: { value: 0 },
    uU2Row: { value: ROW.SCRATCH }, uU2Count: { value: 0 },
    uT: { value: 0 }, uClock: { value: 0 }, uGround: { value: 0 },
    uPal: { value: Array.from({ length: 8 }, () => new THREE.Vector3()) }, uPalIdx: { value: new Array(8).fill(0) },
    uHouse: { value: houseVecs() },
    uAA: { value: 1 }, uMask: { value: new THREE.Vector4(-1, 0, 0, 0) }, uZoom: { value: new THREE.Vector3(0, 0.5, 1) },
    uStylus: { value: zeroTex }, uStylusOn: { value: 0 },
    uField2: { value: zeroTex }, uField2On: { value: new THREE.Vector4(0, 1, 1, 1) }, uLoupe: { value: new THREE.Vector4(0, 0, 0, 1) },
  });
  const stripMat = material(STRIP_FRAG, {
    ...common(), uOps: { value: opsTex },
    uStrip: { value: vec4s(8) }, uStripB: { value: vec4s(8) }, uStripH: { value: 14 }, uStripCss: { value: STRIP_CSS },
    uPalTex: { value: palTex }, uHouse: { value: houseVecs() },
    uField2: { value: zeroTex }, uField2On: { value: new THREE.Vector4(0, 1, 1, 0) }, uURowY: { value: ROW.YOURS },
  });
  const displayMat = material(DISPLAY_FRAG, {
    ...common(),
    uA0: { value: null }, uA1: { value: null }, uB0: { value: null }, uB1: { value: null },
    uWet: { value: 1 }, uWindow: { value: new THREE.Vector2() }, uWinC: { value: new THREE.Vector2(-0.25, -0.2) }, uWinBox: { value: new THREE.Vector2(0.2, 0.12) },
    uCm: { value: 0.025 }, uSwell: { value: calm ? 0 : 1 }, uBloomOn: { value: 1 },
    uTrans: { value: new THREE.Vector4() }, uCut: { value: new THREE.Vector2() }, uPour: { value: new THREE.Vector4(1, 1, 0, 0) },
    uPull: { value: new THREE.Vector4() }, uPeel: { value: new THREE.Vector4(1, 0, 0, 1) }, uPullOn: { value: 0 },
    uRewet: { value: new THREE.Vector4() }, uSkim: { value: new THREE.Vector2() },
    uLabel: { value: new THREE.Vector4() }, uLabelLay: { value: new THREE.Vector2() },
    uFlash: { value: new THREE.Vector4() }, uZoomA: { value: new THREE.Vector3(0, 0, 1) },
    uRipple: { value: zeroTex }, uRippleOn: { value: 0 }, uStylus: { value: zeroTex }, uStylusOn: { value: 0 },
    uCharge: { value: new THREE.Vector4() },
    uSheets: { value: vec4s(8) }, uSheetB: { value: vec4s(8) }, uSheetN: { value: 0 }, uWickTex: { value: wickTex },
    uRows: { value: vec4s(8) }, uRowDip: { value: vec4s(8) }, uRowN: { value: 0 }, uStripTex: { value: zeroTex }, uStripH: { value: 14 },
    uIsolate: { value: new THREE.Vector4(-1, 0, 0, 0) }, uOutline: { value: new THREE.Vector2(-1, 0) },
    uNight: { value: 0 }, uLoupeD: { value: new THREE.Vector4() }, uGall: { value: new THREE.Vector4() },
    uMirrorOn: { value: 1 }, uCapture: { value: 0 }, uPullDry: { value: 0 },
  });
  const prefilterMat = material(PREFILTER_FRAG, { uSrc: { value: null }, uSrcTexel: { value: new THREE.Vector2() }, uDstSize: { value: new THREE.Vector2() } });
  const downMat = material(DOWN_FRAG, { uSrc: { value: null }, uSrcTexel: { value: new THREE.Vector2() }, uDstSize: { value: new THREE.Vector2() } });
  const upMat = material(UP_FRAG, { uSrc: { value: null }, uAdd: { value: null }, uSrcTexel: { value: new THREE.Vector2() }, uDstSize: { value: new THREE.Vector2() }, uAddGain: { value: 1 } });
  const compositeMat = material(COMPOSITE_FRAG, {
    uHdr: { value: null }, uBloom: { value: null }, uBlue: { value: blueRT.texture }, uRes: { value: new THREE.Vector2() }, uBloomGain: { value: BLOOM_GAIN },
  });
  const allMats = [plateMat, stripMat, displayMat, prefilterMat, downMat, upMat, compositeMat, ...supportMats.map((m) => m[0])];

  // the stylus field and ripples
  const field = createField({ renderer, pass, material, noise: noiseRT.texture, calm, tier });

  // every program is built at boot, behind the loader: one draw of each into a 1 px target of its kind. Left to its
  // first use, a compile lands mid-visit (the first bloom, Pl. VI's strips, the first stroke) as a visible hitch
  function precompile() {
    const px = (o = {}) => new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, type: THREE.HalfFloatType, format: THREE.RGBAFormat, ...o });
    const mrt = px({ count: 2 }), half = px(), flt = px({ type: field.floatType ? THREE.FloatType : THREE.HalfFloatType });
    const list = [[plateMat, mrt], [stripMat, half], [displayMat, half], [prefilterMat, half], [downMat, half], [upMat, half],
      [compositeMat, half], ...field.materials.map(([m, kind]) => [m, kind === "float" ? flt : half])];
    for (const [m, t] of list) pass(m, t);
    renderer.setRenderTarget(null);
    for (const t of [mrt, half, flt]) t.dispose();
  }
  precompile();

  // ── recipes ────────────────────────────────────────────────────────────────────────────────────────────────
  const budget = () => budgetFor(tier);
  function buildRecipes() {
    const aspect = st.tray.w / st.tray.h;
    for (let id = 0; id < 7; id++) {
      const r = buildPlate(id, aspect, { budget: budget(), tier, px: st.tray.h });
      st.recipes[id] = r;
      store.setRow(id, r.ops);
    }
    if (!st.recipes[7]) { st.recipes[7] = { id: 7, ops: [], ground: 0, tMin: 0, tEnd: 0, stats: { ops: 0, drops: 0 } }; store.setRow(ROW.FINALE, []); }
    opsTex.needsUpdate = true;
    st.recipeW = st.tray.w;
    st.platesVersion++;
  }

  // effective T: below the first op nothing is thrown, past the last op nothing changes (keeps the cache key still)
  // whole: the plate as it is made, for captures (the finale's ops held under the form card all thrown)
  function effT(id, T, whole = false) {
    const r = st.recipes[id];
    if (!r || !isFinite(r.tMin)) return 0;
    // the finale runs on the wall clock, but for the ops held under the order's form card (Pl. IV's twin column,
    // r.underCard): they run on its T, the card's place (st.cardX, finaleCard)
    if (id === 7) {
      const V = r.underCard;
      return V ? Math.round(clamp(whole ? Infinity : st.cardX ?? Infinity, V.lo, V.hi) * 1e4) / 1e4 : 0;
    }
    return Math.round(clamp(T, r.tMin - 0.001, r.tEnd) * 1e5) / 1e5;
  }
  // Pl. IV's twin column lies under the order's form card, mirrored, for the print; thrown with the rest it would show
  // cut by the card's top edge as the visitor arrives (the card stands 0.45 of the screen down). So its head and
  // tulip wait under the card (plates.js lale4): each is thrown as the card's top passes above it, keyed to how far
  // that top stands above the tray's top (tray units; the card is the sheet whose right edge is the finale band's
  // left and that covers the column). Off screen, all of it is thrown once the card has gone up past the tray's
  // middle, none while the card is below it. A print (any dry skin) shows it whole
  function finaleCard() {
    const r = st.recipes[7], V = r && r.underCard, sf = st.finale.safe, t = st.tray;
    if (!V || !sf) return Infinity;
    if (st.wet < 0.999 || st.pull || st.rewet) return Infinity;
    const left = t.x + V.x0 * t.h;
    const card = st.sheets.find((s) => Math.abs(s.x + s.w - sf.x) <= 2 && s.x <= left + 1);
    if (card) { st.cardTop = card.y; return (t.y - card.y) / t.h; }
    return st.cardTop != null && st.cardTop > t.y + t.h / 2 ? -Infinity : Infinity;
  }
  function rowHasClock(row) {
    for (const op of store.lists[row]) if (op.clock && st.time < op.t0 + Math.abs(op.dur) * 1.8) return true;
    return false;
  }
  const recipeRow = (id) => (id === YOURS ? (st.yours ? st.yours.plate : 0) : id);

  // ── sizing ─────────────────────────────────────────────────────────────────────────────────────────────────
  function resize() {
    // the canvas's own CSS box, so the drawing buffer matches what is shown (a page may keep the canvas at the large
    // viewport while a phone's URL bar slides); the window's size before the canvas is laid out
    const W = Math.max(1, canvas.clientWidth || window.innerWidth), H = Math.max(1, canvas.clientHeight || window.innerHeight);
    const dpr = window.devicePixelRatio || 1;
    const base = tier === "high" ? Math.min(dpr, 1.5) : SCALE[tier] ?? 1;
    // a pixel budget: past ~2.6 M device px (a 1440 x 900 screen at 1.4x) the scale comes down, never below CSS px
    const capped = Math.max(Math.min(base, Math.sqrt(PIXEL_BUDGET / (W * H))), Math.min(base, 1));
    const scale = capped * (st.level >= 3 ? 0.7 : 1);             // the FPS ladder's last step
    st.W = W; st.H = H; st.scale = scale;
    // a phone (the page's own test, env.phone): its chapters are short, so a plate change runs in a narrower window
    st.phone = W <= 720 || (!!window.matchMedia?.("(pointer: coarse)").matches && H <= 520);
    renderer.setPixelRatio(scale);
    renderer.setSize(W, H, false);
    const v = new THREE.Vector2();
    renderer.getDrawingBufferSize(v);
    // the same buffer as before (a resize event that changed nothing here): keep the targets and their plates
    const same = v.x === st.tw && v.y === st.th && !!plateTargets[0].rt;
    st.tw = v.x; st.th = v.y;
    if (!same) allocTargets();
    st.dirty = true;
  }

  function setTray(r) {
    if (!r) return;
    const o = st.tray;
    if (st.recipes.length && o.x === r.x && o.y === r.y && o.w === r.w && o.h === r.h) return;
    const prevW = st.tray.w;
    st.tray = { x: r.x, y: r.y, w: Math.max(1, r.w), h: Math.max(1, r.h) };
    st.dirty = true;
    for (const p of plateTargets) p.key = "";
    stripKey = "";
    field.setTray(st.tray);
    st.fieldVersion++;
    if (!st.recipes.length) buildRecipes();
    else if (Math.abs(st.tray.w - st.recipeW) > 0.5 && Math.abs(st.tray.w - prevW) > 0.5) {
      clearTimeout(st.regenTimer);
      st.regenTimer = setTimeout(() => { buildRecipes(); rebuildFinale(); st.dirty = true; }, 150);
    }
  }

  // ── uniforms shared by every pass ──────────────────────────────────────────────────────────────────────────
  function setCommon(u) {
    u.uRes.value.set(st.tw, st.th);
    u.uScale.value = st.tw / st.W;
    u.uTray.value.set(st.tray.x, st.tray.y, st.tray.w, st.tray.h);
    u.uTime.value = calm ? 12.0 : st.time;
  }

  // ── plate passes ───────────────────────────────────────────────────────────────────────────────────────────
  function palFor(id) { return id === YOURS && st.yours ? st.yours.palette : st.palettes[id] || st.palettes[0]; }
  // the user's water on a plate render: the live user row + stylus, or YOURS (row 9 + its saved field)
  function setUserUniforms(u, mode, id, cap = false) {
    u.uURow.value = ROW.USER; u.uUCount.value = 0; u.uU2Count.value = 0; u.uStylusOn.value = 0; u.uField2On.value.set(0, 1, 1, 1);
    // the finale on YOURS: YOURS's drops (retimed, in the scratch row) behind its saved stirring, which comes in as
    // they are thrown
    if (id === 7 && st.finale.yours && field.yours && store.counts[ROW.SCRATCH] > 0) {
      const f = st.finale;
      u.uU2Count.value = store.counts[ROW.SCRATCH];
      u.uField2.value = field.yours.texture;
      u.uField2On.value.set(2, field.yours.aspect, 1, smooth(f.t0 + 2.4, f.t0 + 3.2, st.time + (cap ? FAR : 0)));
    }
    if (mode === "live") {
      u.uUCount.value = store.counts[ROW.USER];
      u.uStylus.value = field.texture || zeroTex;
      u.uStylusOn.value = calm || !field.texture ? 0 : 1;
    } else if (mode === "yours" && st.yours) {
      u.uURow.value = ROW.YOURS; u.uUCount.value = store.counts[ROW.YOURS];
      if (field.yours) { u.uField2.value = field.yours.texture; u.uField2On.value.set(1, field.yours.aspect, 1, 1); }
    }
  }
  function renderPlate(slot, id, T, { mask = -1, maskMirror = 0, zoom = 1, user = false, frozen = false, loupe = null } = {}) {
    const tgt = plateTargets[slot];
    const Te = effT(id, T);
    if (frozen && tgt.key.startsWith(`${id}|${Te}|-|`)) return false;
    const row = id;
    const live = user && id === st.userPlate;
    const clockLive = rowHasClock(row) || (live && store.counts[ROW.USER] > 0 && rowHasClock(ROW.USER)) || (id === 7 && st.finale.yours && rowHasClock(ROW.SCRATCH));
    const pal = palFor(id);
    const lerping = pal.dur > 0 && st.time < pal.t0 + pal.dur;
    const uKey = live ? `u${st.userVersion}.${st.fieldVersion}` : "-";
    const lKey = loupe ? `${loupe.x.toFixed(1)},${loupe.y.toFixed(1)},${loupe.r}` : "-";
    // while the plate is being scrubbed (it changed last frame too) or a drop is still growing, the edge AA's extra
    // walks are skipped; the frame after it settles draws it once more with AA (st.aaDebt keeps stats.pending up)
    // a palette step or a re-thrown finale leaves id and T alone, so both are in the key too: without them a calm
    // (reduced-motion) page, which draws only on a key change, never showed a recolour or a new finale
    const head = `${id}|${Te}|${mask < 0 ? "-" : mask.toFixed(4)}|${maskMirror}|${zoom.toFixed(4)}|${st.platesVersion}|${pal.v || 0}|${id === 7 ? st.finaleVersion || 0 : 0}`;
    const tail = `${st.tw}x${st.th}|${uKey}|${lKey}`;
    const changed = `${head}|${tail}` !== tgt.base;
    const scrub = changed && st.time - (tgt.changedAt ?? -1) < 0.25;
    if (changed) { tgt.base = `${head}|${tail}`; tgt.changedAt = st.time; }
    const aa = st.aa && (calm || !(scrub || clockLive));
    const key = `${head}|${aa ? 1 : 0}|${tail}`;
    if (tgt.key === key && !clockLive && !lerping && !(mask >= 0 && mask < 1 && !calm)) return false;
    const u = plateMat.uniforms;
    setCommon(u);
    u.uRow.value = row;
    u.uCount.value = store.counts[row];
    setUserUniforms(u, live ? "live" : "none", id);
    u.uT.value = Te;
    u.uClock.value = st.time;
    u.uGround.value = st.recipes[id]?.ground ?? 0;
    for (let k = 0; k < 8; k++) { u.uPal.value[k].set(...pal.cur[k]); u.uPalIdx.value[k] = pal.idx[k]; }
    u.uAA.value = aa ? 1 : 0;
    st.aaDebt = st.aa && !aa;
    u.uMask.value.set(mask, st.time * (calm ? 0 : 1), maskMirror, 0);
    u.uZoom.value.set(0, 0.5, zoom);                       // about the left edge, where the sheet leaves from
    // the loupe is drawn where the print reads it: at the mirror image of the cursor
    if (loupe) u.uLoupe.value.set(2 * st.tray.x + st.tray.w - loupe.x, loupe.y, loupe.r, 2.5);
    else u.uLoupe.value.set(0, 0, 0, 1);
    pass(plateMat, tgt.rt);
    tgt.key = key;
    st.rendered++;
    return true;
  }

  // ── fronts (animated on the frame clock, so the lab can pin any moment) ────────────────────────────────────
  const ease = (name, fallback = "expo.out") => gsap.parseEase(name || fallback) || ((x) => x);
  function startFront(kind, opts, dur, easeName, onTick, onDone) {
    return new Promise((resolve) => {
      const f = { kind, t0: null, dur: Math.max(1e-3, dur), ease: ease(easeName), onTick, resolve, onDone, opts };
      st.fronts = st.fronts.filter((g) => { if (g.kind === kind) { g.onDone?.(true); g.resolve(); return false; } return true; });
      st.fronts.push(f);
      st.dirty = true;
    });
  }
  function tickFronts() {
    const keep = [];
    for (const f of st.fronts) {
      if (f.t0 === null) f.t0 = st.time;
      const k = clamp((st.time - f.t0) / f.dur, 0, 1);
      f.onTick(f.ease(k), k);
      if (k >= 1) { f.onDone?.(false); f.resolve(); } else keep.push(f);
    }
    st.fronts = keep;
  }

  function trayCorners() { const t = st.tray; return [[t.x, t.y], [t.x + t.w, t.y], [t.x, t.y + t.h], [t.x + t.w, t.y + t.h]]; }
  // the peel starts at the tray edge farthest from the press point and runs to the opposite edge
  function peelFrom(cx, cy) {
    const t = st.tray;
    const c = [
      { dist: t.x + t.w - cx, dir: [-1, 0], start: -(t.x + t.w), len: t.w, end: [t.x, cy] },
      { dist: cx - t.x, dir: [1, 0], start: t.x, len: t.w, end: [t.x + t.w, cy] },
      { dist: t.y + t.h - cy, dir: [0, -1], start: -(t.y + t.h), len: t.h, end: [cx, t.y] },
      { dist: cy - t.y, dir: [0, 1], start: t.y, len: t.h, end: [cx, t.y + t.h] },
    ].sort((a, b) => b.dist - a.dist)[0];
    return c;
  }

  function runFront(kind, opts = {}) {
    // a lost bath draws no frames, so a front started now would never finish: nothing the page awaits may hang
    if (st.lost) return Promise.resolve();
    const t = st.tray;
    const cx = opts.x ?? t.x + t.w / 2, cy = opts.y ?? t.y + t.h / 2;
    switch (kind) {
      case "pour": {
        if (calm) { st.intro.pour = 1; st.dirty = true; return Promise.resolve(); }
        return startFront(kind, opts, opts.duration ?? 1.0, opts.ease ?? "power2.inOut", (e) => {
          // a wide ripple follows the rising size
          if (e > 0.02 && e < 0.98 && Math.random() < 0.35) field.pulse(t.x + t.w * Math.random(), t.y + t.h * (1 - e), 30, 0.05);
          st.intro.pour = e;
        }, () => { st.intro.pour = 1; });
      }
      case "skim": {
        if (calm) { st.skim = { p: 1, hold: holdKey() }; afterSkim(); st.dirty = true; return Promise.resolve(); }
        st.skim = { p: 0, hold: null };
        return startFront(kind, opts, opts.duration ?? 0.6, opts.ease ?? "power2.inOut", (e) => { st.skim.p = e; }, () => {
          st.skim.p = 1; st.skim.hold = holdKey(); afterSkim();
        });
      }
      case "pull":
      case "proof": {
        // the Pull lays a sheet wet and lifts the print; a proof does the same on a print already dry (a leaf)
        const dry = kind === "proof" || st.wet < 0.5;
        if (calm) return kind === "pull" ? fadeSkin(0, 0.3) : Promise.resolve();
        const far = peelFrom(cx, cy);
        st.pull = { x: cx, y: cy, lay: 0, peel: 0, dir: far.dir, start: far.start, len: far.len, end: far.end, dry };
        if (!dry) field.pulse(cx, cy, 16, 0.3);
        return startFront("pull-lay", opts, opts.duration ?? 0.55, opts.ease ?? "expo.out", (e) => { st.pull.lay = e; })
          .then(() => startFront("pull-peel", opts, opts.peelDuration ?? 0.7, "power2.inOut", (e) => { st.pull.peel = e; }))
          .then(() => {
            if (!dry) {
              const corner = nearestCorner(st.pull.end);
              st.flash = { x: corner[0], y: corner[1], t0: st.time };
            }
            st.pull = null;
            if (kind === "pull") st.wet = 0;
            st.dirty = true;
          });
      }
      case "rewet": {
        // wet: true re-blooms a bath that is still wet (the egg's rest after the gall): the water ahead of the front
        // stays wet instead of reading as a print
        if (calm) return fadeSkin(1, 0.3).then(() => resetUser());
        const wetA = !!opts.wet && st.wet > 0.5;
        const dur = Math.max(0.6, opts.duration ?? 0.9);
        st.rewet = { x: cx, y: cy, p: 0, bloom: -0.4, wet: wetA };
        field.pulse(cx, cy, 16, 0.2);
        const bloom = ease("expo.out");
        return startFront("rewet", opts, dur, "none", (e, k) => {
          st.rewet.p = ease(opts.ease ?? "expo.out")(clamp(k / (0.55 / 0.9), 0, 1));
          st.rewet.bloom = -0.4 * (1 - bloom(k));
        }, () => { st.rewet = null; st.wet = 1; resetUser(); st.dirty = true; });
      }
      case "label": {
        st.label = { rect: opts.w ? { x: opts.x, y: opts.y, w: opts.w, h: opts.h } : null, index: opts.sheetIndex ?? 0, lay: calm ? 1 : 0 };
        if (calm) { st.dirty = true; return Promise.resolve(); }
        return startFront(kind, opts, opts.duration ?? 0.6, opts.ease ?? "expo.out", (e) => { st.label.lay = e; });
      }
      case "gall": {
        // a CLEAR op with a fibrous rim, in the user row: it shoves every colour out of its disc and stays
        const r = (opts.r ?? 0.42 * t.h) / t.h;
        const dur = calm ? 1e-3 : opts.duration ?? 1.4;
        const op = addUserOp(clearOp((cx - t.x) / t.h, (cy - t.y) / t.h, r, st.time, dur, 1, 1), cx, cy);
        if (!op) return Promise.resolve();
        st.gall = { x: op.x, y: op.y, r, t0: st.time, dur };
        field.pulse(cx, cy, 10, 0.25);
        return calm ? Promise.resolve() : startFront("gall", opts, dur, "none", () => {}, () => { st.gall = null; });
      }
      case "isolate": {
        // open from (x, y) for a pigment, or close (pigment < 0) back to the plain bath
        const iso = st.isolate;
        const open = opts.pigment != null && opts.pigment >= 0;
        if (open) { iso.pigment = opts.pigment; iso.x = cx; iso.y = cy; }
        const from = iso.progress, to = open ? 1 : 0;
        if (calm) { iso.progress = to; if (!open) iso.pigment = -1; st.dirty = true; return Promise.resolve(); }
        return startFront(kind, opts, opts.duration ?? (open ? 0.8 : 0.5), opts.ease ?? "none", (e) => {
          iso.progress = from + (to - from) * e;
        }, (cut) => { if (!cut && !open) iso.pigment = -1; });
      }
      default:
        return Promise.resolve();
    }
  }
  function nearestCorner(pt) {
    let best = null, bd = Infinity;
    for (const c of trayCorners()) { const d = Math.hypot(c[0] - pt[0], c[1] - pt[1]); if (d < bd) { bd = d; best = c; } }
    return [best[0] + (best[0] > st.tray.x + 1 ? -6 : 6), best[1] + (best[1] > st.tray.y + 1 ? -6 : 6)];
  }
  // Pl. V performs a pull by itself, scrubbed by its T, inside the tray only (the page's skin stays wet): a radial
  // wet lay from the tray's centre, then the peel from the far edge; past it the tray holds the dry, mirrored print
  // until the next plate's sheet lifts it away. Scrolling back lays the print down again. Not under calm.
  const DEMO = { plate: 5, lay: [0.95, 1.2], peel: [1.2, 1.48] };
  function demoPull(pl) {
    if (calm || st.pull || st.rewet || st.wet < 0.5 || pl.a !== DEMO.plate || pl.mode === "cut") return null;
    const lay = smooth(DEMO.lay[0], DEMO.lay[1], pl.Ta);
    if (lay <= 0) return null;
    const t = st.tray, cx = t.x + t.w / 2, cy = t.y + t.h / 2;
    const far = peelFrom(cx, cy);
    return { x: cx, y: cy, lay, peel: smooth(DEMO.peel[0], DEMO.peel[1], pl.Ta), dir: far.dir, start: far.start, len: far.len, dry: false };
  }
  function fadeSkin(to, dur) {
    const from = st.wet;
    return startFront("skin", {}, dur, "none", (e) => { st.wet = from + (to - from) * e; }, () => { st.wet = to; });
  }
  // the skim holds the bath clean until the live plate or its T changes; it takes the user's colour with it
  function holdKey() { return `${st.shown}|${st.shown === 7 ? 0 : effT(st.shown, currentT())}|${st.platesVersion}|${st.finaleVersion || 0}`; }
  function currentT() { const s = st.scroll; return s.b != null && s.P >= 1 ? s.Tb : s.Ta; }
  function afterSkim() { resetUser(); }

  // ── which plates are on the bath this frame ────────────────────────────────────────────────────────────────
  function coverT(T) {
    const c = st.intro.clock;
    return c != null && c < 4.9 ? Math.min(c - 3.2, 1.7) : T;
  }
  function plan() {
    const s = st.scroll;
    const Ta = s.a === 0 ? coverT(s.Ta) : s.Ta;
    const Tb = s.b === 0 ? coverT(s.Tb) : s.Tb;
    const inTrans = s.b != null && s.b !== s.a && s.P > 0 && s.P < 1;
    const plateNow = s.b != null && s.P >= (s.cut ? 0.5 : 1) ? s.b : s.a;
    const Tnow = plateNow === s.b && s.b != null && plateNow !== s.a ? Tb : Ta;

    // a programmatic jump / reduced-motion change: the new plate arrives behind a lift (or a crossfade under calm)
    if ((s.cut || !inTrans) && plateNow !== st.shown && st.ready && !s.snap) {
      st.jump = { from: st.shown, fromT: st.shownT ?? Tnow, t0: st.time, dur: calm ? 0.4 : 0.6 };
    }
    s.snap = false;
    // the sheet's window in P: laid over 0.08-0.46, lifted over 0.54-0.92. On a phone a change would cover most of a
    // short chapter that way (the plates read through a veil), so the sheet goes down later and comes up sooner.
    const [l0, l1, k0, k1] = st.phone ? [0.24, 0.47, 0.53, 0.76] : [0.08, 0.46, 0.54, 0.92];
    // the plate the bath shows once this frame's fronts settle (behind a lift past half, the incoming one)
    const liftNow = inTrans && !s.cut ? smooth(k0, k1, s.P) : 0;
    st.shown = liftNow >= 0.5 ? s.b : plateNow;
    st.shownT = liftNow >= 0.5 ? Tb : Tnow;

    if (st.jump) {
      const k = clamp((st.time - st.jump.t0) / st.jump.dur, 0, 1);
      if (k >= 1) st.jump = null;
      else if (calm) return { mode: "cut", a: st.jump.from, Ta: st.jump.fromT, b: plateNow, Tb: Tnow, mix: k };
      else return { mode: "trans", a: st.jump.from, Ta: st.jump.fromT, b: plateNow, Tb: Tnow, lay: 1, lift: ease("power2.inOut")(k), jump: true };
    }
    if (inTrans && !s.cut) {
      const lay = smooth(l0, l1, s.P), lift = smooth(k0, k1, s.P);
      if (lay <= 0) return { mode: "one", a: s.a, Ta };
      if (lift >= 1) return { mode: "one", a: s.b, Ta: Tb };
      return { mode: "trans", a: s.a, Ta, b: s.b, Tb, lay, lift };
    }
    return { mode: "one", a: plateNow, Ta: Tnow };
  }

  // a plate change has completed: the lifted sheet took the user's colour and stirring with it; the water settles
  function onPlateChanged(id) {
    st.userPlate = id;
    if (st.user.length) { st.user = []; store.setRow(ROW.USER, []); opsTex.needsUpdate = true; st.userVersion++; }
    st.gall = null;
    field.clear({ D: true, E: true, ripples: true });
    st.fieldVersion++;
    if (st.ready && !calm) field.pulse(st.tray.x + 2, st.tray.y + st.tray.h / 2, 10, 0.12, { line: true });
  }

  // the recipe's drops that landed since the last frame launch ripple rings (the intro's shower, Pl. II's bursts)
  function recipeRings(id, Te) {
    const r = st.recipes[id];
    const R = st.ringT;
    if (calm || !r || R.id !== id) { st.ringT = { id, T: Te, clock: st.time }; return; }
    if (Te > R.T || st.time > R.clock) {
      const landed = [];
      for (const op of r.ops) {
        const prev = op.clock ? R.clock : R.T, now = op.clock ? st.time : Te;
        if (op.type === OP.SPRINKLE) {
          // a sprinkle's cells, each at its own moment (a few of them ring: the shower, not every drop)
          if (op.t0 + op.dur * op.spread < prev || op.t0 > now) continue;
          const A = st.tray.w / st.tray.h, nx = Math.ceil(A / op.cell), ny = Math.ceil(1 / op.cell);
          for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
            const tl = op.t0 + op.dur * op.spread * sprinkleLand(op, i, j);
            if (tl > prev && tl <= now && (i * 7 + j * 3) % 4 === 0 && sprinkleSlot(op, i, j) !== NONE) {
              const [x, y] = sprinkleSite(op, i, j);
              landed.push({ x, y, r: op.cell * 0.45 });
            }
          }
          continue;
        }
        // a drop held under the form card lands unseen: no rings out from under it
        if (op.type !== OP.DROP || op.underCard) continue;
        if (op.t0 > prev && op.t0 <= now) landed.push(op);
      }
      landed.sort((a, b) => b.r - a.r);
      const t = st.tray;
      for (const op of landed.slice(0, 6)) field.ring(t.x + op.x * t.h, t.y + op.y * t.h, op.r * t.h * 0.45, 0.05);
    }
    st.ringT = { id, T: Te, clock: st.time };
  }

  // ── the edge-dip atlas (Pl. VI): rendered only when the rows, their plates or the tray change ──────────────
  function updateStrips() {
    const rows = st.rows;
    if (!rows.length) return;
    const scale = st.tw / st.W;
    const maxW = Math.max(...rows.map((r) => r.w));
    const sh = Math.ceil(STRIP_CSS * scale);
    const key = `${rows.map((r) => `${r.plate}|${Math.round(r.x)}|${Math.round(r.w)}`).join(",")}|${st.platesVersion}|${st.yoursVersion || 0}|${st.tw}|${st.tray.x},${st.tray.h}`;
    if (key === stripKey && stripRT) return;
    const w = Math.max(1, Math.ceil(maxW * scale)), h = sh * 8;
    if (!stripRT || stripRT.width !== w || stripRT.height !== h) {
      stripRT?.dispose();
      stripRT = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
    }
    const u = stripMat.uniforms;
    setCommon(u);
    u.uRes.value.set(w, h);
    u.uStripH.value = sh;
    u.uField2On.value.set(0, field.yours ? field.yours.aspect : 1, 1, 0);
    if (field.yours) u.uField2.value = field.yours.texture;
    rows.forEach((r, i) => {
      const yours = r.plate === YOURS;
      const id = yours ? recipeRow(YOURS) : clamp(r.plate | 0, 0, 7);
      const rec = st.recipes[id];
      const T = yours && st.yours ? st.yours.T : rec ? rec.tEnd : 0;
      const n = yours && !st.yours ? 0 : store.counts[id];
      u.uStrip.value[i].set(r.x, id, n, yours ? store.counts[ROW.YOURS] : 0);
      u.uStripB.value[i].set(effT(id, T, true), rec?.ground ?? 0, yours ? YOURS : id, yours && field.yours ? 1 : 0);
    });
    pass(stripMat, stripRT);
    stripKey = key;
  }

  // ── sheets: the persisting bottom-edge stain of each card (keyed by the store's per-sheet object) ───────────
  const wick = new WeakMap();
  function updateWick(dt) {
    let changed = false;
    const k = 1 - Math.exp(-Math.max(dt, 0) * 2.2);
    st.sheets.forEach((s, i) => {
      let w = wick.get(s);
      if (!w) { w = { bins: new Float32Array(64), target: new Float32Array(64), slot: -1 }; wick.set(s, w); }
      // (the stain no longer drinks deeper under the cursor: a card's wick is a fixed 2-4 px hairline, the
      // display's; the per-sheet profile stays at zero)
      let moved = w.slot !== i;
      for (let b = 0; b < 64; b++) {
        const d = w.target[b] - w.bins[b];
        if (d > 0.002) { w.bins[b] += d * k; moved = true; }
      }
      if (moved) {
        for (let b = 0; b < 64; b++) { const o = (i * 64 + b) * 4; wickData[o] = Math.round(clamp(w.bins[b], 0, 1) * 255); }
        w.slot = i;
        changed = true;
      }
    });
    if (changed) wickTex.needsUpdate = true;
    return changed;
  }

  // ── one frame ──────────────────────────────────────────────────────────────────────────────────────────────
  let readyResolve, readyReject;
  const ready = new Promise((res, rej) => { readyResolve = res; readyReject = rej; });
  let lastPlan = "", lastInputs = "";

  function frame(t, dt) {
    if (st.lost || !plateTargets[0].rt) return;
    st.time = t;
    if (st.finaleStart) startFinale(t);
    if (dt > 0 && dt < 1) monitorFps(dt);
    tickFronts();
    st.cardX = finaleCard();
    let palMoved = false;
    for (const pal of st.palettes) {
      if (pal.dur > 0) {
        const k = clamp((st.time - pal.t0) / pal.dur, 0, 1);
        for (let i = 0; i < 8; i++) for (let c = 0; c < 3; c++) pal.cur[i][c] = pal.from[i][c] + (pal.to[i][c] - pal.from[i][c]) * k;
        if (k >= 1) pal.dur = 0;
        pal.v = (pal.v || 0) + 1;
        palMoved = true;
      }
    }
    if (palMoved) { writePalTex(); stripKey = ""; }
    // the window follows the pointer (parallax), eased; still under calm
    const kw = calm ? 0 : 1 - Math.exp(-Math.max(dt, 0) * 3.5);
    st.window[0] += (st.windowTo[0] - st.window[0]) * kw;
    st.window[1] += (st.windowTo[1] - st.window[1]) * kw;

    // the surface: the stylus field and ripples (nothing moves on a print)
    const fs = field.step(t, Math.max(dt, 0), { wet: st.wet > 0.5 && !(st.pull && st.pull.peel > 0) && !(st.demo && st.demo.lay > 0) });
    // only the permanent stirring (a pressed drag) re-walks the plate; the hover wake is warped in the display
    if (fs.pressed) st.fieldVersion++;

    const pl = plan();
    st.demo = demoPull(pl);
    // the bath under the user: a completed plate change (or a cut) gives fresh water
    if (pl.mode === "one" && pl.a !== st.userPlate) onPlateChanged(pl.a);
    if (pl.mode === "one") recipeRings(pl.a, effT(pl.a, pl.Ta));
    // the moment the outgoing sheet leaves the water: one bead pushed to x30 at its last corner
    if (pl.mode === "trans" && !calm) {
      if (pl.lift >= 0.965 && st.lastLift < 0.965 && st.wet > 0.5) st.flash = { x: st.tray.x + st.tray.w - 6, y: st.tray.y + st.tray.h - 6, t0: st.time };
      st.lastLift = pl.lift;
    } else st.lastLift = 0;

    if (st.skim && st.skim.hold && st.skim.hold !== holdKey()) st.skim = null;
    const wickMoved = updateWick(dt);
    const animating = st.fronts.length > 0 || !!st.jump || !!st.flash;
    // what a frame shows, as plain values (the page's row and sheet objects carry tween state)
    const planKey = JSON.stringify(pl);
    const dipOf = (d) => (d ? [d.x0, d.rise, d.spread, d.settled] : 0);
    const inputs = JSON.stringify([st.sheets.map((s) => [s.x, s.y, s.w, s.h, s.lay, s.wick]), st.rows.map((r) => [r.x, r.y, r.w, r.plate, dipOf(r.dip)]),
      st.isolate, st.outline, st.night, st.loupe, st.charge, st.wet, st.userVersion, st.intro.pour, st.intro.outline]);
    const still = !st.dirty && !animating && !wickMoved && !palMoved && planKey === lastPlan && inputs === lastInputs;
    lastPlan = planKey; lastInputs = inputs;
    if (calm) {
      // render on demand: a calm frame is drawn only when something it shows has changed
      if (still) { st.pending = false; return; }
    } else {
      // idle water (nothing moved for 2 s but the slow swell) is drawn at half rate: the swell cannot tell, the GPU can
      const settled = Math.abs(st.windowTo[0] - st.window[0]) + Math.abs(st.windowTo[1] - st.window[1]) < 1e-4;
      const quiet = still && settled && !fs.moved && !fs.relaxing && !field.rippleLive && !st.charge
        && !rowHasClock(pl.a) && !rowHasClock(ROW.USER) && !st.aaDebt;
      st.quietSince = quiet ? st.quietSince ?? t : null;
      if (quiet && t - st.quietSince > 2 && (st.skipFrame = !st.skipFrame)) { st.pending = false; return; }
    }
    const rendered0 = st.rendered;

    // plates
    const dryAnywhere = st.wet < 0.999 || !!st.pull || !!st.rewet;
    // the loupe reads the paper, never a card laid over it
    const overCard = st.sheets.some((r) => (r.lay ?? 1) > 0.5 && st.loupe.x > r.x && st.loupe.x < r.x + r.w && st.loupe.y > r.y && st.loupe.y < r.y + r.h);
    const loupe = st.loupe.on && !overCard && st.wet < 0.5 && !st.pull && !st.rewet && pl.mode === "one" ? st.loupe : null;
    const findA = (id, T) => plateTargets.findIndex((p) => p.key.startsWith(`${id}|${effT(id, T)}|-|`));
    let slotA = 0, slotB = 1;
    if (pl.mode === "trans" || pl.mode === "cut") {
      // the outgoing plate is frozen: reuse the target that already holds it
      const kA = findA(pl.a, pl.Ta);
      slotA = kA >= 0 ? kA : 0; slotB = 1 - slotA;
      renderPlate(slotA, pl.a, pl.Ta, { user: true, frozen: kA >= 0 });
      if (pl.mode === "cut") renderPlate(slotB, pl.b, pl.Tb);
      else if (pl.lift > 0) renderPlate(slotB, pl.b, pl.Tb, { mask: pl.lift, maskMirror: dryAnywhere ? 1 : 0, zoom: 1.03 - 0.03 * pl.lift });
    } else if (st.rewet) {
      // the print (A, frozen with whatever the user made) dissolves into the plate re-blooming clean (B)
      const kA = findA(pl.a, pl.Ta);
      slotA = kA >= 0 ? kA : 0; slotB = 1 - slotA;
      renderPlate(slotA, pl.a, pl.Ta, { user: true, frozen: kA >= 0 });
      renderPlate(slotB, pl.a, pl.Ta + st.rewet.bloom);
    } else {
      const kA = findA(pl.a, pl.Ta);
      slotA = kA >= 0 ? kA : 0;
      renderPlate(slotA, pl.a, pl.Ta, { user: true, loupe });
    }
    const A = plateTargets[slotA].rt, B = plateTargets[slotB].rt;
    updateStrips();

    // display
    const u = displayMat.uniforms;
    setCommon(u);
    u.uA0.value = A.textures[0]; u.uA1.value = A.textures[1];
    u.uB0.value = B.textures[0]; u.uB1.value = B.textures[1];
    u.uWet.value = st.wet;
    u.uWindow.value.set(st.window[0], st.window[1]);
    const aspect = st.tray.w / st.tray.h;
    const wc = windowCentre(aspect);
    u.uWinC.value.set(wc[0], wc[1]);
    u.uWinBox.value.set(wc[2], wc[3]);
    u.uCm.value = aspect / 70;
    u.uSwell.value = calm ? 0 : 1;
    u.uBloomOn.value = st.bloom && !calm ? 1 : 0;
    u.uMirrorOn.value = 1; u.uCapture.value = 0;
    u.uTrans.value.set(pl.lay ?? 0, pl.lift ?? 0, pl.mode === "trans" ? 1 : 0, st.wet < 0.5 ? 1 : 0);
    u.uCut.value.set(pl.mix ?? 0, pl.mode === "cut" ? 1 : 0);
    const pourOn = st.intro.pour < 1;
    u.uPour.value.set(st.intro.pour, st.intro.outline, pourOn ? 1 : 0, 0);
    const pull = st.pull || st.demo;
    if (pull) {
      u.uPullOn.value = 1;
      u.uPull.value.set(pull.x, pull.y, pull.lay, pull.peel);
      u.uPeel.value.set(pull.dir[0], pull.dir[1], pull.start, pull.len);
      u.uPullDry.value = pull.dry ? 1 : 0;
    } else { u.uPullOn.value = 0; u.uPullDry.value = 0; }
    if (st.rewet) u.uRewet.value.set(st.rewet.x, st.rewet.y, st.rewet.p, st.rewet.wet ? 2 : 1); else u.uRewet.value.w = 0;
    u.uSkim.value.set(st.skim ? st.skim.p : 0, st.skim ? 1 : 0);
    const lr = st.label ? (st.label.rect || st.sheets[st.label.index]) : null;
    if (lr) { u.uLabel.value.set(lr.x, lr.y, lr.w, lr.h); u.uLabelLay.value.set(st.label.lay, 1); } else u.uLabelLay.value.set(0, 0);
    if (st.flash) {
      const age = st.time - st.flash.t0;
      if (age > 0.3 || calm) st.flash = null;
      else u.uFlash.value.set(st.flash.x, st.flash.y, age, 1);
    }
    if (!st.flash) u.uFlash.value.w = 0;
    // the outgoing sheet's counter-zoom (0.97) about the edge it leaves from
    u.uZoomA.value.set(st.tray.x * st.tw / st.W, st.th - (st.tray.y + st.tray.h / 2) * st.tw / st.W, 1 - 0.03 * (pl.lift ?? 0));
    // ripples bend the window and refract the floor: only on the wet bath
    const ripTex = field.rippleTexture;
    u.uRipple.value = ripTex || zeroTex;
    u.uRippleOn.value = !calm && ripTex && field.rippleLive ? 1 : 0;
    u.uStylus.value = field.texture || zeroTex;
    u.uStylusOn.value = !calm && field.texture && (fs.relaxing || fs.moved) ? 1 : 0;
    // the charge: the shadow contracts to the hand (the last point the pointer touched the water, else the centre)
    const hand = st.hand || { x: st.tray.x + st.tray.w / 2, y: st.tray.y + st.tray.h / 2 };
    u.uCharge.value.set(hand.x, hand.y, 0, calm ? 0 : st.charge);
    // sheets and rows
    const ns = Math.min(8, st.sheets.length);
    for (let i = 0; i < ns; i++) {
      const s = st.sheets[i];
      u.uSheets.value[i].set(s.x, s.y, s.w, s.h);
      u.uSheetB.value[i].set(calm ? (s.lay > 0 ? 1 : 0) : clamp(s.lay ?? 1, 0, 1), clamp(s.wick ?? 0, 0, 1), i, 0);
    }
    u.uSheetN.value = ns;
    const nr = Math.min(8, st.rows.length);
    for (let i = 0; i < nr; i++) {
      const r = st.rows[i], d = r.dip || {};
      u.uRows.value[i].set(r.x, r.y, r.w, r.h);
      u.uRowDip.value[i].set(d.x0 ?? r.x, clamp(d.rise ?? 0, 0, 1), clamp(d.spread ?? 0, 0, 1), clamp(d.settled ?? 0, 0, 1));
    }
    u.uRowN.value = stripRT ? nr : 0;
    u.uStripTex.value = stripRT ? stripRT.texture : zeroTex;
    u.uStripH.value = Math.ceil(STRIP_CSS * st.tw / st.W);
    // isolate, outline, night, loupe, gall
    const iso = st.isolate;
    u.uIsolate.value.set(iso.pigment >= 0 && iso.progress > 0 ? iso.pigment : -1, iso.x, iso.y, smooth(0, 1, iso.progress));
    u.uOutline.value.set(st.outline.pigment >= 0 ? st.outline.pigment : -1, clamp(st.outline.pulse, 0, 1));
    u.uNight.value = st.night;
    u.uLoupeD.value.set(st.loupe.x, st.loupe.y, st.loupe.r, loupe ? 1 : 0);
    if (st.gall && !calm) {
      const a = clamp((st.time - st.gall.t0) / st.gall.dur, 0, 1);
      const r = st.gall.r * (1 - (1 - a) ** 3);
      u.uGall.value.set(st.gall.x, st.gall.y, r, (1 - smooth(0.7, 1, a)) * smooth(0, 0.04, a));
    } else u.uGall.value.w = 0;
    pass(displayMat, hdrRT);

    // bloom: only the leaving bead exceeds 1.0 (glsl/display.js), so the bloom runs only while it shines
    const bloomOn = st.bloom && !calm && u.uFlash.value.w > 0.5;
    if (bloomOn) {
      let src = hdrRT;
      prefilterMat.uniforms.uSrc.value = src.texture;
      prefilterMat.uniforms.uSrcTexel.value.set(1 / src.width, 1 / src.height);
      prefilterMat.uniforms.uDstSize.value.set(bloomDown[0].width, bloomDown[0].height);
      pass(prefilterMat, bloomDown[0]);
      for (let i = 1; i < 5; i++) {
        downMat.uniforms.uSrc.value = bloomDown[i - 1].texture;
        downMat.uniforms.uSrcTexel.value.set(1 / bloomDown[i - 1].width, 1 / bloomDown[i - 1].height);
        downMat.uniforms.uDstSize.value.set(bloomDown[i].width, bloomDown[i].height);
        pass(downMat, bloomDown[i]);
      }
      src = bloomDown[4];
      for (let i = 3; i >= 0; i--) {
        upMat.uniforms.uSrc.value = src.texture;
        upMat.uniforms.uAdd.value = bloomDown[i].texture;
        upMat.uniforms.uSrcTexel.value.set(1 / src.width, 1 / src.height);
        upMat.uniforms.uDstSize.value.set(bloomUp[i].width, bloomUp[i].height);
        upMat.uniforms.uAddGain.value = 1;
        pass(upMat, bloomUp[i]);
        src = bloomUp[i];
      }
    }
    const cu = compositeMat.uniforms;
    cu.uHdr.value = hdrRT.texture;
    cu.uBloom.value = bloomUp[0].texture;
    cu.uRes.value.set(st.tw, st.th);
    cu.uBloomGain.value = bloomOn ? BLOOM_GAIN : 0;
    pass(compositeMat, null);
    st.dirty = false;
    // pending: a plate is still being re-walked for something other than the idle breathing, or a front runs
    st.pending = animating || fs.relaxing || !!st.aaDebt || (st.rendered > rendered0 && (fs.pressed || rowHasClock(pl.a) || rowHasClock(ROW.USER)));

    if (!st.ready) {
      if (targetsFailed) { st.lost = true; readyReject(new Error("tine-and-gall: float render targets are not supported")); return; }
      if (shaderFailed || renderer.getContext().isContextLost()) { st.lost = true; readyReject(new Error("tine-and-gall: bath shaders failed")); return; }
      st.ready = true;
      readyResolve();
    }
  }

  // where the north window sits in reflection space (centre, half size): over the upper left of the tray at rest,
  // about a fifth of the tray across (narrower on portrait trays)
  // the north window's reflection: a narrow pane near the tray's top-left corner (its half size in reflection space,
  // about 0.76 x tray units: some 30 x 45 CSS px on a desktop tray)
  function windowCentre(aspect) {
    const portrait = aspect < 1;
    const sx = ((portrait ? 0.16 : 0.075) - 0.5) * aspect, sy = (portrait ? 0.07 : 0.11) - 0.5;
    const l = Math.hypot(sx * 0.95, sy * 0.95, 1);
    const k = 0.95 * 1.6 / (1 + 1 / l) / l;
    return [sx * k, sy * k, 0.022, 0.034];
  }

  // FPS ladder (SPEC 5.1): EMA alpha 0.02, checked after 3 s. Under 45 fps it steps down once per level, cheapest
  // loss first: edge AA off, then bloom off, then the render scale (x0.7). After 5 s back at 57 fps or more it steps
  // up again. A steady 33.3 ms is a display or browser capped at 30 Hz, not a slow GPU, and frames within a second of
  // something that hitches on purpose (a shader compile, a resize, a Pull, the tab coming back) are not counted.
  function holdFps(sec = 1) { st.fpsHold = Math.max(st.fpsHold || 0, st.time + sec); st.fpsAge = 0; st.fpsEMA = 60; }
  function applyLevel(prev) {
    st.aa = st.level < 1;
    st.bloom = st.level < 2;
    if ((prev >= 3) !== (st.level >= 3)) resize();
    stripKey = "";
    holdFps();
  }
  function monitorFps(dt) {
    if (!monitor || calm) return;
    if (st.holdNext) { st.holdNext = false; holdFps(); }
    if (st.time < (st.fpsHold || 0)) return;
    st.fpsEMA += (1 / dt - st.fpsEMA) * 0.02;
    st.dtJitter = (st.dtJitter ?? 0.01) + (Math.abs(dt - (st.dtLast ?? dt)) - (st.dtJitter ?? 0.01)) * 0.05;
    st.dtLast = dt;
    st.fpsAge += dt;
    if (st.fpsAge < 3) return;
    const capped30 = Math.abs(st.fpsEMA - 30) < 1.5 && st.dtJitter < 0.002;
    if (st.fpsEMA < 45 && !capped30 && st.level < 3) { const prev = st.level++; applyLevel(prev); }
    else if (st.fpsEMA >= 57 && st.level > 0 && st.fpsAge >= 5) { const prev = st.level--; applyLevel(prev); }
  }
  document.addEventListener("visibilitychange", () => { st.holdNext = true; });

  // ── the user's water ───────────────────────────────────────────────────────────────────────────────────────
  // add an op to the live plate's user row at a viewport point. Its centre moves to the recipe point under it
  // (c + D(c)) and its disc takes the stirring's local frame there (so it lands round on screen and deforms only with
  // stirring that comes after), as soon as the asynchronous read of the field lands, while the drop is still tiny
  function addUserOp(op, x, y, { probe = true } = {}) {
    if (st.lost) return null;
    if (st.user.length >= USER_MAX) st.user.shift();          // the water forgets the first drop
    op.id = ++st.opId;
    op.plate = st.userPlate;
    st.user.push(op);
    store.setRow(ROW.USER, st.user);
    opsTex.needsUpdate = true;
    st.userVersion++;
    st.dirty = true;
    const qx = op.x, qy = op.y;
    if (!calm && probe) {
      field.probe(x, y, clamp(op.r * st.tray.h, 6, 40)).then((pr) => {
        if (!pr || !st.user.includes(op)) return;
        const [dx, dy] = pr.d, J = pr.J;
        const a00 = 1 + J[0], a01 = J[2], a10 = J[1], a11 = 1 + J[3];
        const det = a00 * a11 - a01 * a10;
        if (dx === 0 && dy === 0 && Math.abs(det - 1) < 1e-4) return;
        op.x = qx + dx; op.y = qy + dy;
        // a folded or crushed patch (det far from 1) is not a frame to measure a disc in: keep it round in recipe space
        if (det > 0.2 && det < 5) op.m = [a11 / det - 1, -a10 / det, -a01 / det, a00 / det - 1];
        if (st.gall && op.type === OP.CLEAR && st.gall.t0 === op.t0) { st.gall.x = op.x; st.gall.y = op.y; }
        store.setRow(ROW.USER, st.user);
        opsTex.needsUpdate = true;
        st.userVersion++;
      });
    }
    return op;
  }
  function throwDrop(x, y, opts = {}) {
    const t = st.tray;
    if (st.lost || st.wet < 0.5 || st.pull || st.rewet) return -1;          // a dry sheet cannot be drawn on
    if (st.demo && st.demo.lay > 0.05) return -1;                           // nor can Pl. V's own sheet
    if (x < t.x || x > t.x + t.w || y < t.y || y > t.y + t.h) return -1;
    let pig = opts.pigment;
    if (!(pig >= 0 && pig <= 8)) {
      // cycle through the live plate's own pigments
      const pal = palFor(st.userPlate);
      const used = PLATES[st.userPlate]?.palette?.length || 4;
      pig = pal.idx[st.pigCycle++ % used];
    }
    const r = clamp((opts.r ?? 0.034 * t.h) / t.h, 0.004, 0.4);
    const grow = calm ? 0 : Math.max(0, opts.grow ?? 0.45);
    const op = addUserOp(drop((x - t.x) / t.h, (y - t.y) / t.h, r, HOUSE_SLOT + Math.round(pig), st.time, Math.max(grow, 1e-3), 1), x, y);
    if (!op) return -1;
    op.pigment = Math.round(pig);
    field.ring(x, y, r * t.h * 0.35, 0.08);
    return op.id;
  }
  function resetUser() {
    if (st.user.length) { st.user = []; store.setRow(ROW.USER, []); opsTex.needsUpdate = true; }
    st.gall = null;
    st.userVersion++;
    field.clear({ D: true, E: true, ripples: false });
    st.fieldVersion++;
    st.dirty = true;
  }
  // ── the master's hand (the egg, SPEC 1 stretch): authored user ops on the wall clock ─────────────────────────
  // hand('lale', { x, y, side, heart }) finishes the visitor's last drops at (x, y) (CSS px) into a tulip, with Pl. IV's
  // proportions: two more drops in the cup (Bone, then the heart: a house pigment index), one wide pull drawing the
  // cup up to a point, two notches parting its crown, a Verdigris stem pulled from a drop beneath it and a leaf
  // beside it. They are ordinary user ops (exact, stirred, printed and lifted like anything else on the water).
  // Returns the needle's script (CSS px; seconds from now) and the op ids, or null where nothing can be drawn.
  function hand(kind, opts = {}) {
    const t = st.tray;
    if (st.lost || kind !== "lale" || st.wet < 0.5 || st.pull || st.rewet || (st.demo && st.demo.lay > 0.05)) return null;
    const cx = opts.x ?? t.x + t.w / 2, cy = opts.y ?? t.y + t.h / 2;
    const x = (cx - t.x) / t.h, y = (cy - t.y) / t.h;
    // the cup the visitor threw: their drops within reach of the centre, as one disc of the same area
    let r2 = 0;
    for (const op of st.user) if (op.type === OP.DROP && Math.hypot(op.x - x, op.y - y) < 0.09) r2 += op.r * op.r;
    const cup = Math.sqrt(r2) || 0.045;
    // a master's tulip, not a blip: its cup about a tenth of the tray's height across, whatever the visitor threw
    const R = clamp(1.9 * cup, 0.085, 0.15);
    const side = opts.side === 1 ? 1 : -1;
    const H = (p) => HOUSE_SLOT + clamp(p | 0, 0, 8);
    const heart = opts.heart ?? 2, BONE = 0, VERD = 5;
    // the cup's colour: the visitor's own (their nearest drop's pigment), Turkey red if they threw none here
    let outer = 2, best = 1e9;
    for (const op of st.user) {
      if (op.type !== OP.DROP || op.pigment == null) continue;
      const d = Math.hypot(op.x - x, op.y - y);
      if (d < best) { best = d; outer = op.pigment; }
    }
    // the stem first, a Verdigris drop drawn down from under where the cup will land, and a leaf at its foot swept
    // out and up from it; then the cup thrown onto the stem's head (so they stay joined), drawn up by one wide pull
    // into a tall cup and pointed by three needles: the side petals from the shoulders, the middle one longest
    const gy = y + R * 0.35, gr = R * 0.14;
    const stem = stroke(x, gy - gr, x + side * R * 0.15, y + R * 2.2, 0.9 * R, 0.07 * R, 0, 0, 1);
    const [fx, fy] = forward(stem, 1, x, gy + gr * 0.6);
    const lr = 0.17 * R, lx = fx, ly = fy - 0.05 * R;
    // [seconds after the first step, growth or pull time, op]; calm: complete at once, with no hand
    const plan = [
      [0.0, 0.2, drop(x, gy, gr, H(VERD), 0, 0, 1)],
      [0.16, 0.36, stem],
      [0.56, 0.18, drop(lx, ly, lr, H(VERD), 0, 0, 1)],
      [0.7, 0.3, stroke(lx - side * lr * 0.3, ly, lx - side * 0.9 * R, ly - 0.75 * R, 0.62 * R, 0.4 * lr, 0, 0, 1)],
      [1.04, 0.3, drop(x, y, R * 0.5, H(outer), 0, 0, 1)],
      [1.3, 0.26, drop(x, y, R * 0.34, H(BONE), 0, 0, 1)],
      [1.52, 0.24, drop(x, y, R * 0.18, H(heart), 0, 0, 1)],
      [1.8, 0.4, stroke(x, y + R * 0.7, x, y - R * 1.1, 0.6 * R, 0.32 * R, 0, 0, 1)],
      [2.24, 0.22, stroke(x - R * 0.34, y - R * 0.1, x - R * 0.44, y - R * 1.2, 0.36 * R, 0.06 * R, 0, 0, 1)],
      [2.5, 0.22, stroke(x + R * 0.34, y - R * 0.1, x + R * 0.44, y - R * 1.2, 0.36 * R, 0.06 * R, 0, 0, 1)],
      [2.76, 0.3, stroke(x, y + R * 0.1, x, y - R * 1.6, 0.55 * R, 0.07 * R, 0, 0, 1)],
    ];
    const t0 = st.time + (calm ? -20 : Math.max(0, opts.delay ?? 0));
    const added = [];
    for (const [at, dur, op] of plan) {
      op.t0 = t0 + at;
      op.dur = dur;
      if (op.type === OP.DROP) op.pigment = op.slot - HOUSE_SLOT;
      const o = addUserOp(op, cx, cy, { probe: false });
      if (o) added.push(o);
    }
    if (!added.length) return null;
    // one probe for the whole flower: it sits on the recipe point under the visitor's drops (c + D(c))
    if (!calm) {
      field.probe(cx, cy, 24).then((pr) => {
        if (!pr || (pr.d[0] === 0 && pr.d[1] === 0)) return;
        const [dx, dy] = pr.d;
        for (const op of added) {
          if (!st.user.includes(op)) continue;
          if (op.type === OP.STROKE) { op.ax += dx; op.ay += dy; op.bx += dx; op.by += dy; } else { op.x += dx; op.y += dy; }
        }
        store.setRow(ROW.USER, st.user);
        opsTex.needsUpdate = true;
        st.userVersion++;
      });
    }
    const px = (u, v) => [t.x + u * t.h, t.y + v * t.h];
    const steps = added.map((op) => (op.type === OP.STROKE
      ? { kind: "stroke", at: op.t0 - st.time, dur: op.dur, a: px(op.ax, op.ay), b: px(op.bx, op.by) }
      : { kind: "drop", at: op.t0 - st.time, dur: op.dur, a: px(op.x, op.y), r: op.r * t.h, pigment: op.pigment }));
    const last = steps[steps.length - 1];
    return { ids: added.map((o) => o.id), x: cx, y: cy, R: R * t.h, side, steps, end: Math.max(0, last.at + last.dur) };
  }
  // take user ops back exactly: each runs backwards (a falls to 0: un-marbled, the way scrolling back un-throws a
  // plate), the newest first, and is forgotten once it is gone. A gall being taken back takes its ring with it.
  function undo(ids, { duration = 0.5, stagger = 0.09 } = {}) {
    if (st.lost) return Promise.resolve();
    const want = new Set(ids);
    const ops = st.user.filter((op) => want.has(op.id)).sort((a, b) => b.t0 - a.t0 || b.id - a.id);
    if (!ops.length) return Promise.resolve();
    if (st.gall && ops.some((op) => op.type === OP.CLEAR && op.t0 === st.gall.t0)) {
      st.gall = null;
      st.fronts = st.fronts.filter((f) => (f.kind === "gall" ? (f.resolve(), false) : true));
    }
    let end = st.time, j = 0;
    for (const op of ops) {
      const a = activation(op, 0, st.time);
      if (calm || a <= 0) { op.t0 = st.time; op.dur = -1e-4; continue; }
      // a pull still being drawn goes back at once; finished ones follow, newest first
      const t1 = st.time + (a < 1 ? 0 : stagger * j++);
      const D = Math.max(0.12, duration * a);
      op.t0 = t1 + D;
      op.dur = -D / a;
      end = Math.max(end, op.t0);
    }
    store.setRow(ROW.USER, st.user);
    opsTex.needsUpdate = true;
    st.userVersion++;
    st.dirty = true;
    const forget = () => {
      st.user = st.user.filter((op) => !want.has(op.id));
      store.setRow(ROW.USER, st.user);
      opsTex.needsUpdate = true;
      st.userVersion++;
      st.dirty = true;
    };
    if (end <= st.time) { forget(); return Promise.resolve(); }
    return startFront(`undo-${ops[0].id}`, {}, end - st.time + 0.02, "none", () => {}, forget);
  }
  function freezeYours() {
    const plate = st.userPlate;
    const pal = palFor(plate);
    st.yours = {
      plate, T: effT(plate, st.shownT ?? 0),
      palette: { cur: pal.cur.map((c) => c.slice()), idx: pal.idx.slice() },
    };
    store.setRow(ROW.YOURS, st.user.map((op) => ({ ...op })));
    opsTex.needsUpdate = true;
    field.saveYours();
    st.yoursVersion = (st.yoursVersion || 0) + 1;
    writePalTex();
    if (st.finale.yours) rebuildFinale();
  }

  // ── the finale (row 7): the configured recipe, thrown on the wall clock in 2.4 s ────────────────────────────
  // the finale's band between the order's cards (CSS px rect from setFinale) as tray units [x0, x1], or null
  function finaleBand() {
    const sf = st.finale.safe;
    if (!sf || !(sf.w > 0)) return null;
    return [(sf.x - st.tray.x) / st.tray.h, (sf.x + sf.w - st.tray.x) / st.tray.h];
  }
  // the night card's edges and sides (safe.night, CSS px as they stand when the footer is on screen) as tray units
  // { y, x0, x1, y1, rise }, or null: Pl. IV's finale keeps its motifs clear of the card's top edge (anywhere from y
  // up to y - rise: booking the bath may make the card taller) and, given its height h, of its foot y1, or under it
  function finaleNight() {
    const n = st.finale.safe && st.finale.safe.night;
    if (!n || !(n.w > 0) || !Number.isFinite(n.y)) return null;
    const t = st.tray;
    const out = { y: (n.y - t.y) / t.h, x0: (n.x - t.x) / t.h, x1: (n.x + n.w - t.x) / t.h };
    if (n.h > 0) out.y1 = (n.y + n.h - t.y) / t.h;
    if (n.rise > 0) out.rise = n.rise / t.h;
    return out;
  }
  function rebuildFinale(t0 = null) {
    const f = st.finale;
    if (!f.pigments) return;
    const yours = f.yours && st.yours;
    const base = yours ? st.yours.plate : f.base;
    const start = t0 ?? f.t0 ?? st.time;
    f.t0 = start;
    const r = buildFinale({ base, pigments: f.pigments, scale: yours ? 1 : f.scale, safe: finaleBand(), night: finaleNight() }, st.tray.w / st.tray.h, { budget: budget(), t0: start, tier, px: st.tray.h });
    // YOURS: the plate it was pulled from, then the user's own drops thrown last (the scratch row, walked as a second
    // user row), with the saved stirring coming in behind them (uField2)
    const extra = yours ? store.lists[ROW.YOURS].map((op, i) => ({ ...op, clock: 1, t0: start + 2.4 + i * 0.04, dur: 0.3 })) : [];
    store.setRow(ROW.SCRATCH, extra);
    if (yours) r.tEnd = start + 2.4 + extra.length * 0.04 + 0.8;
    st.recipes[7] = r;
    store.setRow(ROW.FINALE, r.ops);
    opsTex.needsUpdate = true;
    st.finaleVersion = (st.finaleVersion || 0) + 1;
    const pal = st.palettes[7];
    const slots = finalePalette(f.pigments);
    for (let k = 0; k < 8; k++) { pal.idx[k] = slots[k]; pal.cur[k] = HOUSE_LINEAR[slots[k]].slice(); pal.from[k] = pal.cur[k].slice(); pal.to[k] = pal.cur[k].slice(); }
    pal.dur = 0;
    pal.v = (pal.v || 0) + 1;
    writePalTex();
    st.dirty = true;
  }
  // safe (optional): the free rect between the order's cards, CSS px { x, y, w, h }; the base plate's motifs keep to it.
  // safe.night (optional): the night card's { x, y, w } (CSS px, where it will stand when the footer is on screen), and
  // h (its height) and rise (how far booking may grow it upwards) when the page knows them; the booked bath sinks under
  // that card, so Pl. IV's motifs keep clear of its top edge (and its foot), or wholly under it
  // recompose: true (the page re-measured its cards after a resize): the same bath is recomposed in place on its own
  // clock, so it is not thrown again; anything else in the configuration still re-throws
  function setFinale({ base = 2, pigments, scale = 1, safe = null, recompose = false } = {}) {
    const pigs = (Array.isArray(pigments) && pigments.length ? pigments : PLATES[base === YOURS ? 0 : base]?.palette || [0, 3, 6, 2]).map((n) => clamp(n | 0, 0, 8));
    const next = { base: base === YOURS ? 0 : clamp(base | 0, 0, 6), pigments: pigs, scale: clamp(+scale || 1, 0.5, 2), yours: base === YOURS && !!st.yours, safe: safe && safe.w > 0 ? { ...safe } : null };
    const f = st.finale;
    const same = f.pigments && f.t0 != null && f.base === next.base && f.scale === next.scale && f.yours === next.yours && f.pigments.join() === pigs.join();
    st.finale = { ...next, t0: f.t0 };
    if (recompose && same) {
      const band = (s) => (s ? `${Math.round(s.x)},${Math.round(s.w)},${s.night ? `${Math.round(s.night.x)},${Math.round(s.night.y)},${Math.round(s.night.w)},${Math.round(s.night.h || 0)},${Math.round(s.night.rise || 0)}` : "-"}` : "-");
      if (band(f.safe) !== band(next.safe)) rebuildFinale(f.t0);
      return;
    }
    rebuildFinale(calm ? st.time - 10 : st.time);
    // a throw starts at the next frame's time, not the last one's (startFinale)
    st.finaleStart = !calm;
  }
  // st.time is the last drawn frame's: a stall on the main thread between that frame and the next would eat into the
  // throw's 2.4 s, or end it before it was ever drawn. So the frame after setFinale moves the whole throw (its ops,
  // YOURS's drops after it, the clock its stirring keys on) on to its own time. A recompose or a rebuild before that
  // frame keeps the provisional clock and is moved with it; one after it keeps the throw's clock, so it never re-throws
  function startFinale(t) {
    st.finaleStart = false;
    const f = st.finale, r = st.recipes[7];
    const d = t - (f.t0 ?? t);
    if (!f.pigments || !r || !(d > 0)) return;
    f.t0 += d;
    for (const op of r.ops) if (op.clock) op.t0 += d;
    for (const op of store.lists[ROW.SCRATCH]) if (op.clock) op.t0 += d;
    r.tMin += d;
    r.tEnd += d;
    store.setRow(ROW.FINALE, r.ops);
    store.setRow(ROW.SCRATCH, store.lists[ROW.SCRATCH]);
    opsTex.needsUpdate = true;
    st.finaleVersion = (st.finaleVersion || 0) + 1;
    st.dirty = true;
  }

  // ── captures (SPEC 5.10) ───────────────────────────────────────────────────────────────────────────────────
  // a virtual tray, cover-fitted and centred in the capture, so the mirror is exact and the field maps across
  function virtualTray(w, h) {
    const A = st.tray.w / st.tray.h, a = w / h;
    return A >= a ? { x: -(A * h - w) / 2, y: 0, w: A * h, h, scale: 1 } : { x: 0, y: -(w / A - h) / 2, w, h: w / A, scale: 1 };
  }
  // the tray as a capture's passes see it: the whole tray fitted into w x h, or with o.region the tray in CSS px about
  // that rect at w / region.w device px per CSS px (as the screen draws it). A print is the bath mirrored about the
  // tray's centre, so its plate pass draws the mirror rect, and the display's mirror axis is the capture's own centre.
  function captureTray(o, w, h, pass) {
    const R = o.region;
    if (!R) return virtualTray(w, h);
    const t = st.tray, k = w / R.w;
    const flip = o.dry !== false && o.mirrored !== false;
    const x = !flip ? t.x - R.x : pass === "plate" ? R.x + R.w - t.x - t.w : (R.w - t.w) / 2;
    return { x, y: t.y - R.y, w: t.w, h: t.h, scale: k };
  }
  const capturer = createCapturer({
    renderer,
    drawPlate(target, o, w, h) {
      let id = o.plate ?? st.shown;
      const wantYours = id === YOURS || (o.withUser && st.yours && (o.plate == null || o.plate === st.yours.plate) && id !== st.userPlate);
      if (id === YOURS) id = recipeRow(YOURS);
      id = clamp(id | 0, 0, 7);
      const T = o.T ?? (wantYours ? st.yours.T : id === st.shown ? st.shownT : st.recipes[id]?.tEnd ?? 0);
      const vt = captureTray(o, w, h, "plate");
      const u = plateMat.uniforms;
      u.uRes.value.set(w, h); u.uScale.value = vt.scale; u.uTray.value.set(vt.x, vt.y, vt.w, vt.h); u.uTime.value = st.time;
      u.uRow.value = id; u.uCount.value = store.counts[id];
      setUserUniforms(u, wantYours ? "yours" : o.withUser && id === st.userPlate ? "live" : "none", id, true);
      u.uT.value = effT(id, T, true); u.uClock.value = st.time + FAR; u.uGround.value = st.recipes[id]?.ground ?? 0;
      const pal = wantYours ? st.yours.palette : palFor(id);
      for (let k = 0; k < 8; k++) { u.uPal.value[k].set(...(pal.to || pal.cur)[k]); u.uPalIdx.value[k] = pal.idx[k]; }
      u.uAA.value = 1; u.uMask.value.set(-1, 0, 0, 0); u.uZoom.value.set(0, 0.5, 1); u.uLoupe.value.set(0, 0, 0, 1);
      pass(plateMat, target);
      for (const p of plateTargets) if (p.rt === target) p.key = "";
    },
    drawDisplay(target, plate, o, w, h) {
      const vt = captureTray(o, w, h, "display");
      const u = displayMat.uniforms;
      u.uRes.value.set(w, h); u.uScale.value = vt.scale; u.uTray.value.set(vt.x, vt.y, vt.w, vt.h); u.uTime.value = 12;
      u.uA0.value = plate.textures[0]; u.uA1.value = plate.textures[1]; u.uB0.value = plate.textures[0]; u.uB1.value = plate.textures[1];
      u.uWet.value = o.dry === false ? 1 : 0; u.uMirrorOn.value = o.mirrored === false ? 0 : 1; u.uCapture.value = 1;
      u.uSwell.value = 0; u.uBloomOn.value = 0; u.uCm.value = (st.tray.w / st.tray.h) / 70;
      u.uTrans.value.set(0, 0, 0, 0); u.uCut.value.set(0, 0); u.uPour.value.set(1, 1, 0, 0); u.uPullOn.value = 0; u.uPullDry.value = 0;
      u.uRewet.value.w = 0; u.uSkim.value.set(0, 0); u.uLabelLay.value.set(0, 0); u.uFlash.value.w = 0; u.uRippleOn.value = 0;
      u.uCharge.value.w = 0; u.uSheetN.value = 0; u.uRowN.value = 0; u.uIsolate.value.x = -1; u.uOutline.value.x = -1;
      u.uNight.value = 0; u.uLoupeD.value.w = 0; u.uGall.value.w = 0; u.uWindow.value.set(0, 0); u.uStylusOn.value = 0;
      pass(displayMat, target);
      st.dirty = true;                                  // the next frame sets every display uniform again
    },
    drawComposite(target, hdr, w, h) {
      const cu = compositeMat.uniforms;
      cu.uHdr.value = hdr.texture; cu.uBloom.value = hdr.texture; cu.uRes.value.set(w, h); cu.uBloomGain.value = 0;
      pass(compositeMat, target);
    },
  });
  // region (optional): a rect of the tray in CSS px { x, y, w, h }, captured 1:1 as the tray shows it, at the screen's
  // pixel ratio (2 at most) unless width says otherwise; height follows the rect's shape
  function capture(opts = {}) {
    if (st.lost) return Promise.reject(new Error("tine-and-gall: the bath is lost; nothing to capture"));
    // asked for before the first frame (the drying line fills early): wait for the bath rather than fail
    if (!st.ready) return ready.then(() => capture(opts));
    const R = opts.region;
    if (R) {
      if (!(R.w > 0 && R.h > 0)) return Promise.reject(new Error("tine-and-gall: capture region needs a size"));
      const k = Math.min(opts.width ? opts.width / R.w : Math.min(2, window.devicePixelRatio || 1), 4096 / Math.max(R.w, R.h));
      opts = { ...opts, region: { x: +R.x || 0, y: +R.y || 0, w: +R.w, h: +R.h }, width: Math.round(R.w * k), height: Math.round(R.h * k) };
    }
    return capturer.capture(opts);
  }

  // ── API ────────────────────────────────────────────────────────────────────────────────────────────────────
  function setScroll(s) {
    if (!s) return;
    const o = st.scroll;
    o.a = s.a ?? o.a; o.Ta = s.Ta ?? o.Ta; o.b = s.b ?? null; o.Tb = s.Tb ?? 0;
    // reduced motion never runs the sheet: a plate change is the 400 ms crossfade at P 0.5 whatever the caller says
    o.P = s.P ?? 0; o.dialect = s.dialect ?? 0; o.cut = !!s.cut || calm;
    // snap: a deep link or __tg.goto lands on the plate as it is, with no lift
    if (s.snap) { o.snap = true; st.jump = null; }
  }
  function setSkin(v) { st.wet = clamp(+v, 0, 1); st.dirty = true; }
  function setIntro(o = {}) {
    if (o.outline != null) st.intro.outline = clamp(o.outline, 0, 1);
    if (o.pour != null) st.intro.pour = clamp(o.pour, 0, 1);
    if (o.clock !== undefined) st.intro.clock = o.clock;
    st.dirty = true;
  }
  function setPalette(plateId, pigments = [], lerpSec = 0.4) {
    const pal = st.palettes[plateId];
    if (!pal) return;
    // the finale fills its slots by role (plates.js finalePalette); a different number of pigments re-deals the roles,
    // so its recipe is rebuilt in place (same clock: nothing is thrown again) and the colours still lerp
    const pigs = plateId === 7 && pigments.length ? finalePalette(pigments) : pigments;
    if (plateId === 7 && pigments.length) {
      const f = st.finale, recount = !!f.pigments && f.pigments.length !== pigments.length;
      f.pigments = pigments.slice();
      if (recount) { const keep = pal.cur.map((c) => c.slice()); rebuildFinale(f.t0); for (let k = 0; k < 8; k++) pal.cur[k] = keep[k]; }
    }
    pal.from = pal.cur.map((c) => c.slice());
    for (let k = 0; k < 8; k++) {
      const h = pigs[k] ?? pal.idx[k];
      pal.idx[k] = h;
      pal.to[k] = (HOUSE_LINEAR[h] || [0, 0, 0]).slice();
    }
    pal.t0 = st.time; pal.dur = calm ? 1e-3 : Math.max(1e-3, lerpSec);
    pal.v = (pal.v || 0) + 1;
    st.dirty = true;
  }
  function pointer(e) {
    if (!e) return;
    const t = st.tray;
    const inTray = e.x >= t.x && e.x <= t.x + t.w && e.y >= t.y && e.y <= t.y + t.h;
    if (e.inside !== false && inTray) st.hand = { x: e.x, y: e.y };
    if (calm) return;
    // the window parallax (+-0.04) follows the pointer; the stylus follows it over the water
    st.windowTo = [((e.x / st.W) - 0.5) * 0.08, ((e.y / st.H) - 0.5) * 0.08];
    field.pointer({ ...e, inside: e.inside !== false && inTray && st.wet > 0.5 });
  }
  function charge(v) {
    st.charge = clamp(+v || 0, 0, 1);
    field.charge = st.charge;
    st.dirty = true;
  }
  function setSheets(list) {
    st.sheets = Array.isArray(list) ? list.slice(0, 8).filter((s) => s && s.w > 0 && s.h > 0) : [];
  }
  function setRows(list) {
    st.rows = Array.isArray(list) ? list.slice(0, 8).filter((r) => r && r.w > 0) : [];
  }
  function setLoupe(o = {}) {
    const l = st.loupe;
    l.x = +o.x || 0; l.y = +o.y || 0; l.r = clamp(+o.r || 45, 8, 400); l.on = !!o.on;
  }
  function setIsolate(o = {}) {
    const i = st.isolate;
    i.pigment = o.pigment != null && o.pigment >= 0 ? Math.round(o.pigment) : -1;
    if (o.x != null) i.x = +o.x;
    if (o.y != null) i.y = +o.y;
    i.progress = clamp(+o.progress || 0, 0, 1);
  }
  function setOutline(o = {}) {
    st.outline.pigment = o.pigment != null && o.pigment >= 0 ? Math.round(o.pigment) : -1;
    st.outline.pulse = clamp(o.pulse ?? 1, 0, 1);
  }
  function setNight(v) { st.night = clamp(+v || 0, 0, 1); }
  function pigmentAt(x, y) {
    const t = st.tray;
    let qx = (x - t.x) / t.h;
    const qy = (y - t.y) / t.h;
    let wet = st.wet;
    if ((st.pull && st.pull.peel > 0.5) || (st.demo && st.demo.peel > 0.5)) wet = 0;
    if (wet < 0.5) qx = t.w / t.h - qx;                  // the print is mirrored
    const pl = plan();
    const id = pl.mode === "trans" && pl.lift > 0.5 ? pl.b : pl.a;
    const T = pl.mode === "trans" && pl.lift > 0.5 ? pl.Tb : pl.Ta;
    const r = st.recipes[id];
    if (!r) return CLEAR;
    const rows = [{ ops: r.ops, T: effT(id, T), clock: st.time }];
    if (id === st.userPlate) rows.unshift({ ops: st.user, T, clock: st.time });
    const hit = walk(qx, qy, rows, r.ground);
    if (hit.slot === CLEAR) return CLEAR;
    if (hit.slot >= HOUSE_SLOT) return hit.slot - HOUSE_SLOT;
    return palFor(id).idx[hit.slot] ?? 0;
  }
  // every running front settles at once (its promise resolves as if cut), so nothing the page awaits hangs
  function settleFronts() {
    const fronts = st.fronts;
    st.fronts = [];
    for (const f of fronts) { try { f.onDone?.(true); } catch { /* the page's own callback */ } f.resolve(); }
  }
  function dispose() {
    clearTimeout(st.regenTimer);
    settleFronts();
    for (const p of plateTargets) p.rt?.dispose();
    hdrRT?.dispose(); stripRT?.dispose();
    for (const t of [...bloomDown, ...bloomUp, noiseRT, fibreRT, blueRT]) t.dispose();
    for (const m of allMats) m.dispose();
    field.dispose(); capturer.dispose();
    opsTex.dispose(); palTex.dispose(); wickTex.dispose(); zeroTex.dispose(); geo.dispose();
    canvas.removeEventListener("webglcontextlost", onLost);
    canvas.removeEventListener("webglcontextrestored", onRestored);
    renderer.dispose();
    st.lost = true;
  }

  // a lost context: stop drawing, tell the page (it drops html.gl-live and may fall back); if the browser gives the
  // context back, rebuild every GPU resource and carry on from still water
  function onLost(e) {
    e.preventDefault();
    st.lost = true;
    field.lost = true;
    settleFronts();
    capturer.abort();
    document.documentElement.classList.remove("gl-live");
    window.dispatchEvent(new CustomEvent("bathlost"));
    if (!st.ready) readyReject(new Error("tine-and-gall: the WebGL context was lost"));
  }
  function onRestored() {
    st.lost = false;
    field.lost = false;
    drawSupport();
    opsTex.needsUpdate = palTex.needsUpdate = wickTex.needsUpdate = zeroTex.needsUpdate = true;
    allocTargets(true);
    stripRT = null;
    capturer.reset();
    field.restore();
    st.dirty = true;
    const html = document.documentElement;
    if (!html.classList.contains("no-gl")) html.classList.add("gl-live");
    window.dispatchEvent(new CustomEvent("bathrestored"));
  }
  canvas.addEventListener("webglcontextlost", onLost);
  canvas.addEventListener("webglcontextrestored", onRestored);

  // first sizing: a provisional tray until the frame module publishes the real one
  resize();
  setTray({ x: 20, y: 56, w: st.W - 40, h: Math.max(1, st.H - 56 - 28) });

  const bath = {
    ready,
    frame, resize, setTray, setScroll, setSkin, runFront, setIntro, setPalette, pigmentAt, dispose, pointer,
    throwDrop, charge, setSheets, setRows, setLoupe, setIsolate, setOutline, setNight, setFinale,
    resetUser, freezeYours, capture, hand, undo,
    get userOps() {
      return st.user.map((op) => ({ id: op.id, type: op.type, x: op.x, y: op.y, r: op.r, pigment: op.type === OP.CLEAR ? CLEAR : op.pigment ?? op.slot - HOUSE_SLOT, t0: op.t0, plate: op.plate }));
    },
    get stats() {
      const id = st.shown, r = st.recipes[id];
      let drops = 0;
      if (r) for (const op of r.ops) {
        const a = activation(op, effT(id, st.shownT ?? 0), st.time);
        if ((op.type === OP.DROP || op.type === OP.CLEAR) && a > 0) drops++;
        // a sprinkle's cells land through the first `spread` of its time
        else if (op.type === OP.SPRINKLE && a > 0) drops += Math.round((op.count || 0) * clamp(a / Math.max(op.spread, 1e-3), 0, 1));
      }
      if (id === st.userPlate) drops += st.user.filter((op) => op.type === OP.DROP).length;
      return { fps: Math.round(st.fpsEMA), tier, drops, ops: r ? r.ops.length : 0, level: st.level, pending: st.pending };
    },
  };
  return bath;
}
