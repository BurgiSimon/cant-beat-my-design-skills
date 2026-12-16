// The two surface simulations under the bath, driven by engine.js:
//   the STYLUS field (SPEC 5.5): half the tray's CSS resolution, RG = D (permanent, pressed drags: the plate pass walks
//     it), BA = E (elastic, hover, half-life 0.8 s: the display warps the finished plate by it, so a hover never
//     re-walks); fixed 1/120 s sub-steps (<= 4 a frame), run only while something moves or relaxes, with the
//     pointer's path since the last frame split evenly over them;
//   RIPPLES (SPEC 5.6): a quarter-resolution damped wave equation fed by the stylus wake, landing drops and pulses.
// Plus the YOURS copy of D (frozen at the Pull) and an async probe that reads D and its Jacobian under a thrown drop.
import * as THREE from "three";
import { STYLUS_FRAG, FIELD_COPY_FRAG, FIELD_PROBE_FRAG } from "./glsl/stylus.js";
import { RIPPLE_FRAG } from "./glsl/ripple.js";

const STEP = 1 / 120;
const HALF_LIFE = 0.8;
const HOVER = { lambda: 0.010, R: 0.09, depth: 0.55 };
const PRESS = { lambda: 0.016, R: 0.14, depth: 1.0 };
const E_TINY = 0.00025;               // below this the elastic layer counts as relaxed (about 0.2 px)
const RIPPLE_LIFE = 5;                // seconds after the last source until the ripples are cleared and parked

export function createField({ renderer, pass, material, noise, calm, tier }) {
  const gl = renderer.getContext();
  const ext = renderer.extensions;
  // offsets in RGBA32F when float targets can be rendered and filtered linearly, else RGBA16F (SPEC 5.5)
  const floatOK = ext.has("EXT_color_buffer_float");
  const fieldType = floatOK && ext.has("OES_texture_float_linear") ? THREE.FloatType : THREE.HalfFloatType;
  const target = (w, h, type = fieldType, filter = THREE.LinearFilter) => new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), {
    type, format: THREE.RGBAFormat, depthBuffer: false, minFilter: filter, magFilter: filter, generateMipmaps: false,
    wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping,
  });

  const stylusMat = material(STYLUS_FRAG, {
    uPrev: { value: null }, uSize: { value: new THREE.Vector2() }, uAspect: { value: 1 },
    uSeg: { value: new THREE.Vector4() }, uBrush: { value: new THREE.Vector4() }, uDecay: { value: 1 },
    uDrift: { value: 0 }, uTime: { value: 0 }, uClear: { value: new THREE.Vector4() },
    uNoise: { value: noise }, uFibre: { value: noise }, uBlue: { value: noise },
  });
  const rippleMat = material(RIPPLE_FRAG, {
    uPrev: { value: null }, uSize: { value: new THREE.Vector2() }, uPx: { value: new THREE.Vector2(4, 4) },
    uDamp: { value: 0.986 }, uWake: { value: new THREE.Vector4() }, uWakeAmt: { value: 0 },
    uRings: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }, uRingN: { value: 0 },
    uPulses: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }, uPulseN: { value: 0 },
  });
  const copyMat = material(FIELD_COPY_FRAG, { uSrc: { value: null } });
  const probeMat = material(FIELD_PROBE_FRAG, { uSrc: { value: null }, uUV: { value: new THREE.Vector2() }, uH: { value: new THREE.Vector2() } });
  let probeRT = floatOK ? target(5, 1, THREE.FloatType, THREE.NearestFilter) : null;

  const st = {
    tray: { x: 0, y: 0, w: 1, h: 1 }, fw: 0, fh: 0, rw: 0, rh: 0,
    field: [null, null], cur: 0, ripple: [null, null], rcur: 0,
    path: [],                 // pointer points since the last frame: { x, y (tray units), mode }
    last: null,               // the last point the sim consumed
    eMag: 0,                  // an upper bound on |E| above the drift (for the dirty flag)
    dirty: true,              // the field changed this frame (the plate must re-walk)
    // the idle breathing is off: at ~0.5 px it could not be seen, yet it kept every frame busy (and resampled the plate)
    drift: 0,
    rippleUntil: -1, rippleLive: false,
    wake: null, rings: [], pulses: [],
    charge: 0, clearD: false, clearE: false, clearRipples: false,
    yours: null, yoursAspect: 1, lost: false,
  };

  function alloc(tray, keepD) {
    const fw = Math.max(8, Math.min(tier === "low" ? 640 : 1280, Math.round(tray.w / 2)));
    const fh = Math.max(8, Math.round(fw * tray.h / tray.w));
    const rw = Math.max(8, Math.round(tray.w / 4)), rh = Math.max(8, Math.round(tray.h / 4));
    const old = st.field[st.cur];
    const next = [target(fw, fh), target(fw, fh)];
    // a height-only change (a phone's URL bar) keeps the permanent stirring: resample D into the new size
    if (old && keepD) {
      pass(resampleMat(old.texture, fw, fh), next[0]);
    } else {
      clearTarget(next[0]);
    }
    for (const t of st.field) t?.dispose();
    st.field = next; st.cur = 0;
    for (const t of st.ripple) t?.dispose();
    st.ripple = [target(rw, rh, THREE.HalfFloatType), target(rw, rh, THREE.HalfFloatType)];
    clearTarget(st.ripple[0]); clearTarget(st.ripple[1]);
    st.fw = fw; st.fh = fh; st.rw = rw; st.rh = rh;
    st.eMag = 0; st.rippleLive = false; st.path = []; st.last = null;
    st.dirty = true;
  }
  // linear resample of D by tray UV (used only when the field changes size but not width)
  let resample = null;
  function resampleMat(tex, w, h) {
    if (!resample) {
      resample = material(/* glsl */ `precision highp float; precision highp sampler2D;
uniform sampler2D uSrc; uniform vec2 uSize; out vec4 o;
void main() { o = vec4(texture(uSrc, gl_FragCoord.xy / uSize).rg, 0.0, 0.0); }`, { uSrc: { value: null }, uSize: { value: new THREE.Vector2() } });
    }
    resample.uniforms.uSrc.value = tex;
    resample.uniforms.uSize.value.set(w, h);
    return resample;
  }
  const clearColor = new THREE.Color(0, 0, 0);
  function clearTarget(t) {
    renderer.setRenderTarget(t);
    renderer.setClearColor(clearColor, 0);
    renderer.clear(true, false, false);
  }

  function setTray(tray) {
    const o = st.tray;
    const widthChanged = Math.abs(o.w - tray.w) > 0.5;
    const sizeChanged = widthChanged || Math.abs(o.h - tray.h) > 0.5;
    st.tray = { ...tray };
    if (!st.field[0]) { alloc(tray, false); return; }
    if (!sizeChanged) return;
    // SPEC 5.2: a resize clears the stylus field and ripples (only E when just the height moved)
    alloc(tray, !widthChanged);
  }

  // pointer events (CSS px) between frames: hover moves E, a pressed drag moves D; leaving the water breaks the path
  function pointer(e) {
    if (calm || !e) return;
    const t = st.tray;
    const x = (e.x - t.x) / t.h, y = (e.y - t.y) / t.h;
    const mode = e.inside === false ? 0 : e.down ? 2 : 1;
    const prev = st.path.length ? st.path[st.path.length - 1] : st.last;
    if (!mode || !prev || prev.mode !== mode) {
      // a new run starts here: no segment from wherever the last run ended
      st.path.push({ x, y, mode, start: true });
    } else st.path.push({ x, y, mode });
  }

  // one frame of both sims. dt in seconds; returns what changed (the engine decides what to re-render)
  function step(time, dt, { wet = true } = {}) {
    if (st.lost || !st.field[0]) return { moved: false, pressed: false, relaxing: false, drifting: false };
    const n = Math.max(1, Math.min(4, Math.round(dt / STEP)));
    const sub = Math.max(dt, STEP) / n;
    const decay = Math.exp(-sub * Math.LN2 / HALF_LIFE);

    // the pointer's path this frame, as straight runs of one mode; each sub-step takes an even share of its length
    const segs = [];
    let prev = st.last;
    for (const pt of st.path) {
      if (prev && !pt.start && pt.mode && pt.mode === prev.mode) segs.push({ ax: prev.x, ay: prev.y, bx: pt.x, by: pt.y, mode: pt.mode });
      prev = pt;
    }
    st.last = prev;
    st.path = [];
    let total = 0;
    for (const s of segs) { s.len = Math.hypot(s.bx - s.ax, s.by - s.ay); total += s.len; }
    const minLen = 0.5 / st.tray.h;
    const pushes = [];
    if (wet && total * st.tray.h >= 0.5) {
      // walk the polyline in n equal pieces (chords), each tagged with the mode where it ends
      const pts = [];
      let acc = 0, si = 0, sAcc = 0;
      const at = (d) => {
        while (si < segs.length - 1 && sAcc + segs[si].len < d) { sAcc += segs[si].len; si++; }
        const s = segs[si], k = s.len > 0 ? Math.min(1, (d - sAcc) / s.len) : 1;
        return { x: s.ax + (s.bx - s.ax) * k, y: s.ay + (s.by - s.ay) * k, mode: s.mode };
      };
      for (let k = 0; k <= n; k++) { acc = (total * k) / n; pts.push(at(acc)); }
      for (let k = 0; k < n; k++) {
        const a = pts[k], b = pts[k + 1];
        if (Math.hypot(b.x - a.x, b.y - a.y) < minLen * 0.5) { pushes.push(null); continue; }
        pushes.push({ a, b, mode: b.mode });
      }
    }
    const moved = pushes.some(Boolean);
    const pressed = pushes.some((p) => p && p.mode === 2);
    const idle = !moved && st.eMag < E_TINY && !st.drift && !st.clearD && !st.clearE;

    if (!idle) {
      const u = stylusMat.uniforms;
      u.uSize.value.set(st.fw, st.fh);
      u.uAspect.value = st.tray.w / st.tray.h;
      u.uDecay.value = decay;
      u.uDrift.value = st.drift;
      for (let k = 0; k < n; k++) {
        const p = pushes[k];
        const b = p ? (p.mode === 2 ? PRESS : HOVER) : null;
        u.uPrev.value = st.field[st.cur].texture;
        u.uTime.value = time - (n - 1 - k) * sub;
        if (p) { u.uSeg.value.set(p.a.x, p.a.y, p.b.x, p.b.y); u.uBrush.value.set(b.lambda, b.R, b.depth, p.mode); }
        else u.uBrush.value.set(0, 0, 0, 0);
        u.uClear.value.set(st.clearD ? 1 : 0, st.clearE ? 1 : 0, 0, 0);
        st.clearD = st.clearE = false;
        st.cur = 1 - st.cur;
        pass(stylusMat, st.field[st.cur]);
        st.eMag *= decay;
        if (p && p.mode === 1) st.eMag = Math.max(st.eMag, Math.min(0.03, Math.hypot(p.b.x - p.a.x, p.b.y - p.a.y) * b.depth));
      }
    }
    if (st.eMag < E_TINY * 0.5) st.eMag = 0;

    // ripples: the wake of this frame's movement (a dip along the path, deeper the faster), drops, pulses
    if (!calm) {
      if (moved && wet) {
        const a = pushes.find(Boolean).a, b = [...pushes].reverse().find(Boolean).b;
        const px = total * st.tray.h * (1 / 60) / Math.max(dt, 1 / 240);       // CSS px per 60 Hz frame
        st.wake = { ax: a.x * st.tray.h, ay: a.y * st.tray.h, bx: b.x * st.tray.h, by: b.y * st.tray.h, amt: -0.015 * Math.min(px, 40) * 0.12 };
        st.rippleUntil = time + RIPPLE_LIFE;
      }
      if (st.rings.length || st.pulses.length) st.rippleUntil = time + RIPPLE_LIFE;
      if (st.clearRipples) {
        clearTarget(st.ripple[0]); clearTarget(st.ripple[1]);
        st.clearRipples = false;
        st.rippleLive = false;
      }
      if (time < st.rippleUntil) {
        st.rippleLive = true;
        const steps = dt > 1 / 45 ? 2 : 1;
        const r = rippleMat.uniforms;
        r.uSize.value.set(st.rw, st.rh);
        r.uPx.value.set(st.tray.w / st.rw, st.tray.h / st.rh);
        r.uDamp.value = 0.986 + (0.95 - 0.986) * st.charge;
        for (let k = 0; k < steps; k++) {
          const first = k === 0;
          if (first && st.wake) { r.uWake.value.set(st.wake.ax, st.wake.ay, st.wake.bx, st.wake.by); r.uWakeAmt.value = st.wake.amt; }
          else r.uWakeAmt.value = 0;
          const rings = first ? st.rings.slice(0, 8) : [];
          rings.forEach((g, i) => r.uRings.value[i].set(g.x, g.y, g.r, g.s));
          r.uRingN.value = rings.length;
          const pulses = first ? st.pulses.slice(0, 4) : [];
          pulses.forEach((g, i) => r.uPulses.value[i].set(g.x, g.y, g.r, g.s));
          r.uPulseN.value = pulses.length;
          r.uPrev.value = st.ripple[st.rcur].texture;
          st.rcur = 1 - st.rcur;
          pass(rippleMat, st.ripple[st.rcur]);
        }
        st.wake = null;
        for (const g of st.rings) g.frames--;
        for (const g of st.pulses) g.frames--;
        st.rings = st.rings.filter((g) => g.frames > 0);
        st.pulses = st.pulses.filter((g) => g.frames > 0);
      } else if (st.rippleLive) {
        st.clearRipples = true;           // parked: zero it once, then skip the sim
      }
    }
    const relaxing = st.eMag > E_TINY;
    return { moved, pressed, relaxing, drifting: st.drift > 0 && !calm };
  }

  // sources in viewport CSS px
  const local = (x, y) => [x - st.tray.x, y - st.tray.y];
  function ring(x, y, r, s = 0.08) {
    if (calm) return;
    const [lx, ly] = local(x, y);
    st.rings.push({ x: lx, y: ly, r: Math.max(3, r), s, frames: 2 });
    if (st.rings.length > 8) st.rings.shift();
  }
  // a point pulse (radius CSS px) or, with line: true, a line along x (the settling after a lift)
  function pulse(x, y, radius, s, { line = false } = {}) {
    if (calm) return;
    const [lx, ly] = local(x, y);
    st.pulses.push({ x: lx, y: ly, r: line ? -Math.abs(radius) : Math.abs(radius), s, frames: 2 });
    if (st.pulses.length > 4) st.pulses.shift();
  }
  function clear({ D = true, E = true, ripples = true } = {}) {
    if (D) st.clearD = true;
    if (E) { st.clearE = true; st.eMag = 0; }
    if (ripples) st.clearRipples = true;
    st.path = []; st.last = null;
    // a clear must reach the target even when nothing else moves this frame
    if (D || E) {
      const u = stylusMat.uniforms;
      u.uPrev.value = st.field[st.cur].texture;
      u.uSize.value.set(st.fw, st.fh);
      u.uBrush.value.set(0, 0, 0, 0);
      u.uDecay.value = 1; u.uDrift.value = 0;
      u.uClear.value.set(D ? 1 : 0, E ? 1 : 0, 0, 0);
      st.cur = 1 - st.cur;
      pass(stylusMat, st.field[st.cur]);
      st.clearD = st.clearE = false;
    }
  }

  // D under a viewport point and its Jacobian over +-h CSS px, read back asynchronously (never stalls a frame):
  // { d: [dx, dy], J: [dDx/dx, dDy/dx, dDx/dy, dDy/dy] } in tray units, or null when it cannot be read
  async function probe(x, y, h = 8) {
    if (!probeRT || calm || st.lost) return null;
    const t = st.tray;
    const u = probeMat.uniforms;
    u.uSrc.value = st.field[st.cur].texture;
    u.uUV.value.set((x - t.x) / t.w, (y - t.y) / t.h);
    u.uH.value.set(h / t.w, h / t.h);
    pass(probeMat, probeRT);
    const buf = new Float32Array(20);
    try {
      await renderer.readRenderTargetPixelsAsync(probeRT, 0, 0, 5, 1, buf);
    } catch {
      return null;
    }
    if (!buf.every(isFinite)) return null;
    const k = t.h / (2 * h);                   // per tray unit
    return { d: [buf[0], buf[1]], J: [(buf[4] - buf[8]) * k, (buf[5] - buf[9]) * k, (buf[12] - buf[16]) * k, (buf[13] - buf[17]) * k] };
  }

  // YOURS: a copy of D at the Pull (it survives later stirring, lifts and resizes)
  function saveYours() {
    if (!st.yours || st.yours.width !== st.fw || st.yours.height !== st.fh) {
      st.yours?.dispose();
      st.yours = target(st.fw, st.fh);
    }
    copyMat.uniforms.uSrc.value = st.field[st.cur].texture;
    pass(copyMat, st.yours);
    st.yoursAspect = st.tray.w / st.tray.h;
  }

  function restore() {
    // after a restored context the old targets belong to the lost one: new ones, still water (YOURS is gone)
    st.field = [null, null]; st.ripple = [null, null]; st.yours = null;
    alloc(st.tray, false);
    if (probeRT) probeRT = target(5, 1, THREE.FloatType, THREE.NearestFilter);
  }

  function dispose() {
    for (const t of [...st.field, ...st.ripple, st.yours, probeRT]) t?.dispose();
    for (const m of [stylusMat, rippleMat, copyMat, probeMat, resample]) m?.dispose();
  }

  return {
    setTray, pointer, step, ring, pulse, clear, probe, saveYours, restore, dispose,
    // every material and the kind of target it draws into, for the engine's compile at boot
    get materials() { return [[stylusMat, "half"], [rippleMat, "half"], [copyMat, "half"], [probeMat, "float"]]; },
    set charge(v) { st.charge = Math.max(0, Math.min(1, v)); },
    set lost(v) { st.lost = v; },
    get texture() { return st.field[st.cur]?.texture || null; },
    get rippleTexture() { return st.ripple[st.rcur]?.texture || null; },
    get rippleLive() { return st.rippleLive; },
    get yours() { return st.yours ? { texture: st.yours.texture, aspect: st.yoursAspect } : null; },
    get floatType() { return fieldType === THREE.FloatType; },
    get gl() { return gl; },
  };
}
