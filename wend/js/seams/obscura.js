// Wend — the obscura seam (astronaut → rome, s over rome's p 0–0.22): the descent, watched in the camera obscura on
// C deck. Clearline, in ink, turns into Rome, in oil, the way view painters made their pictures: a lens image, traced,
// then painted. Its beats, all functions of s (scrolling back replays them exactly):
//   s 0    → 0.20  the dark: Clearline's light leaves from the corners in, closing on the table's centre, to the dark
//                  of the room; the slab of travertine is only just there in the dark
//   s 0.20 → 0.40  upside down: on the slab Rome comes up inverted, soft (the leg holds every plane at lod 3 while
//                  lens is 0), a little barrel-distorted (its soft edge fading into the stone in the corners), warm at
//                  its edges, with 0.6 px of colour fringe; the stone round it lights with it. The table is seen from
//                  its near edge (the leg's keystone): the picture is inverted flat, then drawn on the table so
//   s 0.40 → 0.62  the mirror: a hard line with a thin cream glint sweeps down the picture; above it Rome is upright,
//                  below it still upside down
//   s 0.62 → 0.80  traced: ink outlines draw on over the soft image, plane by plane from the farthest, each as a hand
//                  working across the table from the left (the line map's strokes, cleaned into a pen line of 1.2 to
//                  1.5 px at any size, kept off the picture's soft edge)
//   s 0.76 → 1     painted: lens 0 → 1 brings the colour into focus far to near, and the ink lifts off each plane as it
//                  sharpens. At s 1 every effect is spent and the frame is the leg's own (tTo) exactly.
// The inversion and the mirror are drawn here, on tTo; the leg's `lens` param is set here.
// The designed fallback (kept outside the repo; the stage cross-fades if this fails): the dark closes in and Rome
// comes up the right way round on the table, soft to sharp.
import { ease, span, smoothstep } from "../core.js";
import { table, keyOf, SOFT, sharp } from "../rome-room.js";

// The line map cleaned into ink, once, as the seam is built: per plane (channel), the strokes thinned to one pixel, a
// stroke's end bridged to another it points at (up to 3 px roughly ahead, 7 px straight ahead), fragments still under
// 8 px dropped; stored as nearness to the segments joining the strokes' pixels (255 on a stroke, 0 three texels away),
// so the fragment can draw a pen line of a set width at any scale. The raw map (straight alpha: four separate maps) is
// read back through a scratch WebGL2 context; the work pauses between steps so no task runs long.
const pause = () => new Promise((r) => setTimeout(r, 0));
async function inked(bmp, THREE) {
  const W = bmp.width, H = bmp.height, N = W * H;
  const cv = typeof OffscreenCanvas === "function" ? new OffscreenCanvas(W, H) : Object.assign(document.createElement("canvas"), { width: W, height: H });
  const gl = cv.getContext("webgl2");
  const src = new Uint8Array(N * 4);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, bmp);
  gl.bindFramebuffer(gl.FRAMEBUFFER, gl.createFramebuffer());
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, gl.getParameter(gl.TEXTURE_BINDING_2D), 0);
  gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, src);
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  if (!src.some((v) => v)) throw new Error("empty line map");
  const out = new Uint8Array(N * 4), b = new Uint8Array(N), lab = new Int32Array(N), st = new Int32Array(N), p = new Uint8Array(8);
  const NX = [0, 1, 1, 1, 0, -1, -1, -1], NY = [-1, -1, 0, 1, 1, 1, 0, -1], NB = NX.map((x, k) => NY[k] * W + x);
  const label = (ink) => {
    lab.fill(0);
    const size = [0];
    for (const i of ink) {
      if (!b[i] || lab[i]) continue;
      const id = size.length;
      let top = 0, n = 0;
      st[top++] = i; lab[i] = id;
      while (top) { const j = st[--top]; n++; for (let k = 0; k < 8; k++) { const q = j + NB[k]; if (b[q] && !lab[q]) { lab[q] = id; st[top++] = q; } } }
      size.push(n);
    }
    return size;
  };
  for (let c = 0; c < 4; c++) {
    let ink = [];
    for (let y = 1; y < H - 1; y++) for (let x = 1, i = y * W + 1; x < W - 1; x++, i++) if ((b[i] = src[4 * i + c] > 96 ? 1 : 0)) ink.push(i);
    // thinned (Zhang–Suen)
    for (let gone = 1; gone; ) {
      gone = 0;
      for (let s = 0; s < 2; s++) {
        const del = [];
        for (const i of ink) {
          let n = 0, t = 0;
          for (let k = 0; k < 8; k++) n += p[k] = b[i + NB[k]];
          if (n < 2 || n > 6) continue;
          for (let k = 0; k < 8; k++) if (!p[k] && p[(k + 1) & 7]) t++;
          if (t !== 1 || (s ? (p[0] & p[2] & p[6]) | (p[0] & p[4] & p[6]) : (p[0] & p[2] & p[4]) | (p[2] & p[4] & p[6]))) continue;
          del.push(i);
        }
        for (const i of del) b[i] = 0;
        gone += del.length;
      }
      ink = ink.filter((i) => b[i]);
    }
    await pause();
    // bridged: a stroke's end (its direction taken over its last 4 px) to another stroke ahead of it
    label(ink);
    for (const i of ink) {
      let n = 0, kb = 0;
      for (let k = 0; k < 8; k++) if (b[i + NB[k]]) { n++; kb = k; }
      if (n !== 1) continue;
      let j = i + NB[kb], prev = i;
      for (let s = 0; s < 3; s++) {
        let nx = -1;
        for (let k = 0; k < 8; k++) { const q = j + NB[k]; if (b[q] && q !== prev && q !== i) { nx = q; break; } }
        if (nx < 0) break;
        prev = j; j = nx;
      }
      const x0 = i % W, y0 = (i - x0) / W, jx = j % W;
      let dx = x0 - jx, dy = y0 - (j - jx) / W, best = -1, bd = 50;
      const dl = Math.hypot(dx, dy) || 1;
      dx /= dl; dy /= dl;
      for (let oy = -7; oy <= 7; oy++) for (let ox = -7; ox <= 7; ox++) {
        const d = ox * ox + oy * oy, x = x0 + ox, y = y0 + oy, q = y * W + x;
        if (d >= bd || x < 1 || y < 1 || x >= W - 1 || y >= H - 1 || !b[q] || lab[q] === lab[i] || (ox * dx + oy * dy) / Math.sqrt(d) < (d <= 9 ? 0.3 : 0.9)) continue;
        best = q; bd = d;
      }
      if (best < 0) continue;
      const x1 = best % W, y1 = (best - x1) / W, m = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
      for (let k = 1; k < m; k++) { const q = Math.round(y0 + ((y1 - y0) * k) / m) * W + Math.round(x0 + ((x1 - x0) * k) / m); if (!b[q]) { b[q] = 1; ink.push(q); } }
    }
    await pause();
    // the nearness field of what is 8 px or longer
    const size = label(ink);
    for (const i of ink) {
      if (size[lab[i]] < 8) continue;
      const x0 = i % W, y0 = (i - x0) / W;
      for (let k = 2; k < 6; k++) {
        const ex = NX[k], ey = NY[k], L = ex * ex + ey * ey;
        if (!b[i + NB[k]]) continue;
        for (let y = Math.max(0, y0 - 3), y1 = Math.min(H - 1, y0 + ey + 3); y <= y1; y++)
          for (let x = Math.max(0, x0 + Math.min(0, ex) - 3), x1 = Math.min(W - 1, x0 + Math.max(0, ex) + 3); x <= x1; x++) {
            const px = x - x0, py = y - y0, t = Math.min(1, Math.max(0, (px * ex + py * ey) / L)), qx = px - t * ex, qy = py - t * ey, d2 = qx * qx + qy * qy;
            if (d2 < 9) { const o = 4 * (y * W + x) + c, v = 255 - Math.round(85 * Math.sqrt(d2)); if (v > out[o]) out[o] = v; }
          }
      }
    }
    for (const i of ink) b[i] = 0;
    await pause();
  }
  const tex = new THREE.DataTexture(out, W, H, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export default {
  id: "obscura",
  from: "astronaut",
  to: "rome",
  uniforms: {
    uTable: { value: null }, uSlab: { value: null }, uKey: { value: null }, uIris: { value: 1 }, uUp: { value: 0 },
    uMirror: { value: -1 }, uGlint: { value: 0 }, uFx: { value: 1 }, uDraw: { value: null }, uInk: { value: null },
    tLines: { value: null },
  },
  fragment: /* glsl */ `
uniform vec4 uTable;      // the picture on the table, flat (before the keystone): x, y, w, h (CSS px, y down)
uniform vec4 uSlab;       // the slab round it, with room for its ragged edge and near face
uniform vec4 uKey;        // the keystone: the centre line's x, per px above the near edge, the near edge's y; the
                          // picture's soft edge (px)
uniform float uIris;      // how much of Clearline's light is left (1.22 → 0)
uniform float uUp;        // the picture coming up on the slab (0 → 1)
uniform float uMirror;    // the mirror's line, from the picture's top (< 0: all upside down; > 1: all upright)
uniform float uGlint;     // the cream glint on that line
uniform float uFx;        // the lens's faults: barrel, fringe, the warm fall-off (1 → 0 as it comes into focus)
uniform vec4 uDraw;       // each plane's trace drawn so far (z1 … z4)
uniform vec4 uInk;        // the ink left on z1 … z4 (each lifts as its plane sharpens)
uniform sampler2D tLines; // the line map, cleaned (inked): nearness to the strokes of z1 … z4 in r, g, b, a (y up)
const vec3 ROOM = vec3(0.0863, 0.0745, 0.0588);
const vec3 SLAB = vec3(0.773, 0.753, 0.561);
const vec3 INK = vec3(0.180, 0.227, 0.271);
const vec3 CREAM = vec3(0.965, 0.918, 0.827);

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
vec3 at(vec2 px) { return texture(tTo, vec2(px.x, uRes.y - px.y) / uRes).rgb; }
bool within(vec2 px, vec4 r) { return all(greaterThanEqual(px, r.xy)) && all(lessThanEqual(px, r.xy + r.zw)); }
float keyS(float y) { return 1.0 - uKey.y * (uKey.z - y); }

// the strokes as a pen line 1.2 to 1.5 px wide, its width wandering a little along the stroke, anti-aliased
vec4 lines(vec2 q) {
  vec4 d = 3.0 * (1.0 - texture(tLines, vec2(q.x, 1.0 - q.y))) * uTable.z * uPr / 960.0;
  float r = (0.6 + 0.15 * vnoise(q * vec2(40.0, 24.0))) * uPr;
  return 1.0 - smoothstep(vec4(r - 0.5), vec4(r + 0.5), d);
}

vec4 seam(vec2 uv) {
  vec2 px = vec2(uv.x, 1.0 - uv.y) * uRes;
  vec3 col = texture(tTo, uv).rgb;
  if (within(px, uSlab)) {
    // where this point of the table lies on the flat picture (the keystone undone)
    vec2 tl = (vec2(uKey.x + (px.x - uKey.x) / keyS(px.y), px.y) - uTable.xy) / uTable.zw;
    vec2 e0 = min(tl, 1.0 - tl) * uTable.zw;
    float win = smoothstep(0.0, uKey.w, min(e0.x, e0.y));
    // the lens's light: a warm cast, falling off warm toward the edges; the stone just round the picture, lit by it,
    // takes the same fall-off
    vec3 warm = mix(vec3(1.0), vec3(1.0, 0.975, 0.88) * mix(vec3(1.0), vec3(0.86, 0.78, 0.66), smoothstep(0.6, 1.5, length(tl * 2.0 - 1.0))), uFx);
    col *= mix(vec3(1.0), warm, 1.0 - smoothstep(0.0, 2.0 * uKey.w, -min(e0.x, e0.y)));
    // the slab only just there in the dark (the leg's own stone, dimmed; flat where the picture will come)
    vec3 dim = mix(mix(ROOM, col, 0.22), mix(ROOM, SLAB, 0.16), win);
    if (min(e0.x, e0.y) > 0.0) {
      // the mirror: above its line the picture is upright, below it still upside down
      float v = tl.y < uMirror ? tl.y : 1.0 - tl.y;
      // the lens: a little barrel (k 0.04, the edges' midpoints held), and a 3-tap colour fringe, 0.6 px at the edges;
      // the leg's own soft edge comes with the picture, so it fades into the stone where the barrel pulls it in (held
      // to the picture's edge: the stone beyond it is lit for where it lies, not for where the mirror would put it)
      vec2 c = vec2(tl.x, v) * 2.0 - 1.0;
      float k = 0.04 * uFx;
      vec2 cb = c * (1.0 + k * dot(c, c)) / (1.0 + k);
      vec2 h = 2.0 * step(0.0001, uFx) / uTable.zw, q = clamp(cb * 0.5 + 0.5, h, 1.0 - h), fr = 0.6 * uFx * cb;
      vec2 sp = uTable.xy + q * uTable.zw;
      sp.x = uKey.x + (sp.x - uKey.x) * keyS(sp.y);
      vec3 pic = vec3(at(sp + fr).r, at(sp).g, at(sp - fr).b);
      pic *= warm;
      // the trace: each plane's lines drawn on behind a front moving across from the left (a little ragged, as a hand
      // works), lifting as that plane sharpens; kept off the picture's soft edge
      vec2 e = min(q, 1.0 - q) * uTable.zw;
      float g = 0.8 * q.x + 0.2 * q.y + 0.09 * (vnoise(q * vec2(13.0, 9.0)) - 0.5) + 0.05 * (vnoise(q * vec2(41.0, 29.0)) - 0.5);
      vec4 shown = smoothstep(vec4(-0.04), vec4(0.0), uDraw * 1.16 - 0.08 - g);
      vec4 ink = lines(q) * vec4(1.0, 1.0, 0.7, 1.0) * shown * uInk * smoothstep(0.3 * uKey.w, uKey.w, min(e.x, e.y));
      // (a small picture holds as many strokes in less room: they go a little lighter there)
      pic = mix(pic, INK, (0.51 + 0.34 * smoothstep(320.0, 800.0, uTable.z)) * max(max(ink.r, ink.g), max(ink.b, ink.a)));
      // the glint: a thin cream line on the mirror's edge, and a little bloom off it
      float d = abs(px.y - (uTable.y + uMirror * uTable.w));
      float ends = smoothstep(0.0, 0.06, tl.x) * smoothstep(0.0, 0.06, 1.0 - tl.x);
      pic = mix(pic, CREAM, clamp(uGlint * ends * (exp(-d * d / 0.9) + 0.22 * exp(-d / 6.0)), 0.0, 1.0));
      // (the picture's soft edge is the leg's, turned with it; the stone outside is lit as the turned picture lights it)
      col = pic;
    }
    col = mix(dim, col, uUp);
  }
  // Clearline's light, leaving from the corners in: a squarish distance from the table's centre, the farthest corner
  // at 1. It has closed before the picture comes up, so the two never lie over each other.
  vec2 m = uTable.xy + 0.5 * uTable.zw;
  vec2 qd = abs(px - m) / max(m, uRes - m);
  float r = pow(pow(qd.x, 4.0) + pow(qd.y, 4.0), 0.25) / pow(2.0, 0.25);
  float lit = (1.0 - smoothstep(uIris - 0.22, uIris, r)) * smoothstep(0.0, 0.08, uIris);
  return vec4(mix(col, texture(tFrom, uv).rgb, lit), 1.0);
}`,

  async build(ctx) {
    const V = ctx.THREE.Vector4;
    for (const k of ["uTable", "uSlab", "uKey", "uDraw"]) this.uniforms[k].value = new V();
    this.uniforms.uInk.value = new V(1, 1, 1, 1);
    const raw = await ctx.texture("lines/rome-lines.webp", { data: true });
    // the raw map if it can't be read back (its strokes then come out thicker and rougher)
    this.uniforms.tLines.value = await inked(raw.image, ctx.THREE).catch(() => raw);
  },
  update(ctx, s, info) {
    const u = this.uniforms, T = table(ctx.w, ctx.h), S = T.slab, g = span(s, 0.4, 0.62), [kx, kp, kb] = keyOf(T);
    u.uTable.value.set(T.x, T.y, T.w, T.h);
    u.uSlab.value.set(S.x - 0.6 * T.m, S.y - 0.6 * T.m, S.w + 1.2 * T.m, S.h + T.m);
    u.uKey.value.set(kx, kp, kb, SOFT * T.w);
    u.uIris.value = 1.22 * (1 - ease.trim(span(s, 0, 0.2)));
    u.uUp.value = ease.buoy(span(s, 0.2, 0.4));
    u.uMirror.value = s < 0.4 ? -1 : s >= 0.62 ? 2 : -0.01 + 1.02 * ease.trim(g);
    u.uGlint.value = smoothstep(0, 0.06, g) * (1 - smoothstep(0.9, 1, g));
    // the trace, plane by plane from the farthest (the amphitheatre) to the nearest (the travellers)
    const d = span(s, 0.62, 0.8), draw = (a) => ease.trim(span(d, a, a + 0.55));
    u.uDraw.value.set(draw(0), draw(0.15), draw(0.3), draw(0.45));
    const lens = ease.buoy(span(s, 0.76, 1));
    u.uFx.value = 1 - lens;
    u.uInk.value.set(1 - sharp(lens, 1), 1 - sharp(lens, 2), 1 - sharp(lens, 3), 1 - sharp(lens, 4));
    info.params.rome.lens = lens;
    info.params.rome.mirror = u.uMirror.value;
  },
};
