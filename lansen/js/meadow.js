// The meadow: the shot's painting drawn live in raw WebGL. One quad, one fragment shader:
//   - the painting fitted so its horizon lies where the page asks (the hero puts it just under the button)
//   - 2.5D: a depth map (tools/plate.py) moves near things more than far ones, with the pointer and the scroll
//   - wind: grass, irises and leaves sway, and gusts roll across the meadow as travelling bands of lighter green
//   - the pointer brushes the grass aside and lights the irises it passes
//   - the river runs: its surface drifts toward you, glints slide down it
//   - cloud shadows cross the meadow, haze breathes on the horizon, pollen drifts in the light
//   - fog: `reveal` lifts the morning mist off the painting (the intro), `fog` lays it back (scroll, transitions)
//   - night: `night` takes the same meadow to after-hours (stars, a moon, fireflies over the irises, moonlit river)
// Used by the hero and by the after-hours section; each makes its own Meadow on its own canvas.

const VERT = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const FRAG = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uImg;
uniform sampler2D uData;
uniform vec2 uRes;        // canvas size, px
uniform vec2 uImgSize;    // painting size, its own px (2000 x 1155)
uniform float uScale;     // canvas px per painting px
uniform vec2 uOffset;     // where the painting's top-left lands, canvas px
uniform float uTime;
uniform vec2 uParallax;   // eased pointer, -1..1
uniform vec2 uPointer;    // pointer in canvas px (y down); far away when off
uniform vec2 uPointerVel; // its speed, canvas px per frame-ish, eased
uniform float uPush;      // scroll push-in, 0..1
uniform float uReveal;    // 0 all mist .. 1 clear
uniform float uFog;       // 0 clear .. 1 white
uniform float uNight;     // 0 day .. 1 night
uniform float uWind;      // wind strength, ~1
uniform float uDetail;    // 1 full effects, lower on slow devices

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0; float a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; }
  return v;
}
float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

const float HORIZON = 0.534;           // 617 / 1155: the far edge of the meadow behind the button
const vec2 VANISH = vec2(0.5, 0.545);  // where the river comes from

vec3 sampleImg(vec2 uv) {
  // above the painting the white fog simply carries on; the sides and foot clamp
  vec3 c = texture2D(uImg, clamp(uv, vec2(0.0005), vec2(0.9995))).rgb;
  float above = smoothstep(0.0, -0.02, uv.y);
  return mix(c, vec3(1.0), above);
}
vec3 sampleData(vec2 uv) { return texture2D(uData, clamp(uv, vec2(0.001), vec2(0.999))).rgb; }

void main() {
  vec2 frag = vec2(vUv.x, 1.0 - vUv.y) * uRes;           // canvas px, y down
  vec2 uv = (frag - uOffset) / (uScale * uImgSize);       // painting uv, y down
  vec2 uv0 = uv;
  float t = uTime;

  vec3 d0 = sampleData(uv);
  float depth = d0.r;

  // ── push-in with the scroll: near things grow faster than far ones ──
  float push = uPush * (0.10 + 0.22 * depth);
  uv = VANISH + (uv - VANISH) / (1.0 + push);

  // ── pointer parallax (2.5D): the foreground slides against the horizon ──
  vec2 par = uParallax * vec2(0.010, 0.006);
  uv -= par * (depth - 0.25);

  vec3 d = sampleData(uv);
  depth = d.r;
  float water = d.g;
  float sway = d.b;
  float ground = smoothstep(HORIZON - 0.01, HORIZON + 0.04, uv.y);

  // ── wind: a slow sway plus gusts that roll across the meadow from the left ──
  float gustField = fbm(vec2(uv.x * 2.2 - t * 0.16, uv.y * 3.5 + t * 0.03));
  float gust = smoothstep(0.48, 0.78, gustField) * uWind;
  float swayAmt = sway * (0.35 + 0.65 * depth);
  float wave = sin(t * 1.7 + uv.y * 46.0 + noise(uv * 9.0 + t * 0.4) * 5.0);
  vec2 wind = vec2(wave * 0.0011 + gust * 0.0034, -gust * 0.0008 * depth) * swayAmt * uWind;

  // the pointer brushes the grass aside where it passes
  vec2 toP = frag - uPointer;
  float pr = 150.0 * uScale + 40.0;
  float near = exp(-dot(toP, toP) / (pr * pr));
  vec2 brush = (normalize(toP + 0.0001) * 0.004 + uPointerVel * 0.00009) * near * swayAmt;
  brush.y *= 0.35;
  uv += (wind + brush) * uDetail;

  // ── the river: its surface drifts toward you, its light breaks up ──
  if (water > 0.01) {
    float sp = 0.35 + depth * 1.2;
    vec2 q = vec2(uv.x * (18.0 + 30.0 * (1.0 - depth)), uv.y * 70.0 - t * sp * 1.6);
    vec2 flow = vec2(noise(q) - 0.5, noise(q + 7.3) - 0.5);
    uv += flow * vec2(0.0035, 0.0022) * water * (0.4 + depth) * uDetail;
  }

  vec3 col = sampleImg(uv);

  // the river's glints: small bright specks sliding downstream
  if (water > 0.01) {
    vec2 g = vec2(uv.x * (260.0 - depth * 120.0), uv.y * (520.0 - depth * 260.0) - t * (2.5 + depth * 5.0));
    float glint = smoothstep(0.86, 0.98, noise(g)) * smoothstep(0.35, 0.8, noise(g * 0.13 + 3.1));
    col += vec3(0.9, 0.97, 1.0) * glint * water * 0.55 * uDetail;
    col = mix(col, col * vec3(0.96, 1.0, 1.04) + 0.02, water * (0.5 + 0.5 * sin(t * 0.7 + uv.y * 30.0)) * 0.12);
  }

  // ── gusts read as lighter bands rolling over the grass ──
  float greenish = clamp((col.g - max(col.r, col.b)) * 4.0, 0.0, 1.0);
  col += vec3(0.06, 0.07, 0.02) * gust * greenish * ground * (0.5 + depth) * uDetail;

  // ── irises: lit where the pointer passes ──
  float violet = clamp((col.b - col.g - 0.12) * 4.0, 0.0, 1.0) * step(col.g - 0.04, col.r) * ground;
  col += vec3(0.16, 0.1, 0.28) * violet * near * 1.2;

  // ── cloud shadows crossing the meadow, very slowly ──
  float cloud = fbm(vec2(uv.x * 1.4 + t * 0.018, uv.y * 3.2 - t * 0.004) + 3.0);
  float shade = smoothstep(0.5, 0.72, cloud);
  col *= 1.0 - shade * 0.1 * ground * uDetail;

  // ── haze breathing on the horizon ──
  float band = exp(-pow((uv.y - HORIZON + 0.01) / 0.045, 2.0));
  float haze = band * (0.16 + 0.14 * fbm(vec2(uv.x * 3.0 + t * 0.025, t * 0.05)));
  col = mix(col, vec3(0.95, 0.97, 1.0), haze * (1.0 - uNight));

  // ── pollen drifting in the light ──
  {
    vec2 pp = frag / max(uRes.y, 1.0) * vec2(9.0, 9.0);
    pp += vec2(t * 0.05, -t * 0.03);
    vec2 cell = floor(pp); vec2 f = fract(pp) - 0.5;
    float h = hash(cell);
    vec2 o = vec2(hash(cell + 1.7), hash(cell + 9.2)) - 0.5;
    o += 0.18 * vec2(sin(t * (0.6 + h) + h * 6.0), cos(t * (0.5 + h) + h * 4.0));
    float r = length(f - o * 0.7);
    float mote = smoothstep(0.035, 0.0, r) * step(0.78, h) * (0.5 + 0.5 * sin(t * 1.3 + h * 20.0));
    float inLight = smoothstep(HORIZON - 0.25, HORIZON + 0.25, uv0.y) * (1.0 - uNight);
    col += vec3(1.0, 0.98, 0.86) * mote * 0.45 * inLight * uDetail;
  }

  // ── night: the same meadow after hours ──
  if (uNight > 0.001) {
    float sky = (1.0 - ground) * smoothstep(0.82, 0.97, luma(col)) * (1.0 - clamp((col.g - col.b) * 6.0, 0.0, 1.0));
    float skyGrad = clamp(uv.y / HORIZON, 0.0, 1.0);
    vec3 nightSky = mix(vec3(0.02, 0.025, 0.08), vec3(0.11, 0.12, 0.28), skyGrad * skyGrad);
    // moonlight on the land: dark, blue, the brightest things keep a little of their colour
    vec3 land = col * vec3(0.16, 0.19, 0.36) + vec3(0.0, 0.004, 0.02);
    land += vec3(0.06, 0.05, 0.14) * violet;              // the irises hold the moonlight
    vec3 n = mix(land, nightSky, sky);
    // the moon and its halo
    vec2 moon = vec2(0.71, 0.17);
    vec2 mv = (uv - moon) * vec2(uImgSize.x / uImgSize.y, 1.0);
    float md = length(mv);
    n += vec3(0.75, 0.78, 1.0) * smoothstep(0.028, 0.024, md) * sky;
    n += vec3(0.2, 0.22, 0.45) * exp(-md * 9.0) * 0.6 * sky;
    // stars
    vec2 sp = frag / max(uRes.y, 1.0) * 140.0;
    vec2 sc = floor(sp);
    float sh = hash(sc);
    float star = step(0.985, sh) * smoothstep(0.35, 0.0, length(fract(sp) - 0.5)) * (0.55 + 0.45 * sin(t * (1.0 + sh * 3.0) + sh * 40.0));
    n += vec3(0.85, 0.88, 1.0) * star * sky * (1.0 - skyGrad * 0.6);
    // the river carries the moon
    n += vec3(0.5, 0.55, 0.9) * water * (0.12 + 0.25 * smoothstep(0.6, 0.95, noise(vec2(uv.x * 90.0, uv.y * 180.0 - t * 2.0))));
    // fireflies over the meadow, thickest by the irises
    {
      vec2 fp = frag / max(uRes.y, 1.0) * 11.0;
      fp += vec2(sin(t * 0.21) * 0.6, t * 0.05);
      vec2 fc = floor(fp); vec2 ff = fract(fp) - 0.5;
      float fh = hash(fc + 3.3);
      vec2 fo = vec2(hash(fc + 5.1), hash(fc + 8.7)) - 0.5;
      fo += 0.22 * vec2(sin(t * (0.5 + fh) + fh * 9.0), cos(t * (0.7 + fh * 0.5) + fh * 3.0));
      float fr = length(ff - fo * 0.6);
      float blink = smoothstep(0.55, 1.0, sin(t * (0.9 + fh * 1.4) + fh * 30.0));
      float fly = (smoothstep(0.09, 0.0, fr) * 0.4 + smoothstep(0.025, 0.0, fr)) * blink * step(0.62, fh);
      float zone = smoothstep(HORIZON - 0.02, HORIZON + 0.12, uv0.y);
      n += vec3(1.0, 0.95, 0.55) * fly * zone * 0.9;
    }
    col = mix(col, n, uNight);
  }

  // ── mist: the intro lifts it from the foot of the painting up; uFog lays it back over everything ──
  float rise = 1.0 - uv0.y + (fbm(uv0 * vec2(3.0, 5.0) + t * 0.05) - 0.5) * 0.35;
  float lift = smoothstep(uReveal * 1.5 - 0.5, uReveal * 1.5 - 0.05, rise);
  float mist = max(lift, uFog);
  vec3 mistCol = mix(vec3(1.0), vec3(0.05, 0.06, 0.15), uNight);
  col = mix(col, mistCol, mist);

  // a breath of grain, so the painting reads as paint at any size
  col += (hash(frag + fract(t) * 91.0) - 0.5) * 0.018;
  gl_FragColor = vec4(col, 1.0);
}`;

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

export class Meadow {
  /** canvas: where to draw; opts.image / opts.data: urls; opts.maxDpr caps the resolution. */
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.opts = { image: "assets/img/meadow.webp", data: "assets/img/meadow-data.png", maxDpr: 1.5, ...opts };
    this.u = {
      time: 0,
      parallax: [0, 0],
      pointer: [-1e5, -1e5],
      pointerVel: [0, 0],
      push: 0,
      reveal: 1,
      fog: 0,
      night: 0,
      wind: 1,
      detail: 1,
    };
    this.horizon = null; // canvas css px where the painting's horizon should lie (null: cover, foot aligned)
    this.focusX = 0.5; // which part of the painting to keep in view on narrow screens (0..1 of its width)
    this.imgSize = [2000, 1155];
    this.ready = false;
  }

  async init() {
    const gl = this.canvas.getContext("webgl", { antialias: false, alpha: false, premultipliedAlpha: false, powerPreference: "high-performance" });
    if (!gl) throw new Error("no WebGL");
    this.gl = gl;
    const sh = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    const prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    this.prog = prog;

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "aPos");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    this.loc = {};
    for (const n of ["uImg", "uData", "uRes", "uImgSize", "uScale", "uOffset", "uTime", "uParallax", "uPointer", "uPointerVel", "uPush", "uReveal", "uFog", "uNight", "uWind", "uDetail"])
      this.loc[n] = gl.getUniformLocation(prog, n);

    const [img, data] = await Promise.all([loadImage(this.opts.image), loadImage(this.opts.data)]);
    this.imgSize = [img.naturalWidth, img.naturalHeight];
    this.texture(0, img, true);
    this.texture(1, data, false);
    gl.uniform1i(this.loc.uImg, 0);
    gl.uniform1i(this.loc.uData, 1);
    this.ready = true;
    this.resize();
    return this;
  }

  texture(unit, img, color) {
    const gl = this.gl;
    const tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, color ? gl.BROWSER_DEFAULT_WEBGL : gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  /** Size the canvas to its box and fit the painting. Call on resize. */
  resize(scaleFactor = this.quality ?? 1) {
    if (!this.ready) return;
    const r = this.canvas.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio || 1, this.opts.maxDpr) * scaleFactor;
    const w = Math.max(1, Math.round(r.width * dpr));
    const h = Math.max(1, Math.round(r.height * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.cssW = r.width;
    this.cssH = r.height;
    this.dpr = dpr;
    this.fit();
  }

  /** Fit the painting: wide enough to cover, tall enough to reach the foot, its horizon at this.horizon if given. */
  fit() {
    const [iw, ih] = this.imgSize;
    const W = this.cssW;
    const H = this.cssH;
    const HZ = 617; // the horizon behind the button, painting px
    let s;
    let oy;
    if (this.horizon != null) {
      s = Math.max(W / iw, (H - this.horizon) / (ih - HZ), 0.0001);
      oy = this.horizon - HZ * s;
    } else {
      s = Math.max(W / iw, H / ih);
      oy = H - ih * s;
    }
    // horizontally: keep focusX in the middle, but never show past an edge
    let ox = W / 2 - this.focusX * iw * s;
    ox = Math.min(0, Math.max(W - iw * s, ox));
    this.scale = s;
    this.offset = [ox, oy];
  }

  /** Painting px → css px on the canvas (for placing things over the painting, e.g. butterflies by the irises). */
  toCanvas(x, y) {
    return [this.offset[0] + x * this.scale, this.offset[1] + y * this.scale];
  }

  render(time) {
    if (!this.ready) return;
    const gl = this.gl;
    const u = this.u;
    const k = this.dpr;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.uniform2f(this.loc.uRes, this.canvas.width, this.canvas.height);
    gl.uniform2f(this.loc.uImgSize, this.imgSize[0], this.imgSize[1]);
    gl.uniform1f(this.loc.uScale, this.scale * k);
    gl.uniform2f(this.loc.uOffset, this.offset[0] * k, this.offset[1] * k);
    gl.uniform1f(this.loc.uTime, time ?? u.time);
    gl.uniform2f(this.loc.uParallax, u.parallax[0], u.parallax[1]);
    gl.uniform2f(this.loc.uPointer, u.pointer[0] * k, u.pointer[1] * k);
    gl.uniform2f(this.loc.uPointerVel, u.pointerVel[0], u.pointerVel[1]);
    gl.uniform1f(this.loc.uPush, u.push);
    gl.uniform1f(this.loc.uReveal, u.reveal);
    gl.uniform1f(this.loc.uFog, u.fog);
    gl.uniform1f(this.loc.uNight, u.night);
    gl.uniform1f(this.loc.uWind, u.wind);
    gl.uniform1f(this.loc.uDetail, u.detail);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  /** Watch frame times; if the device struggles, draw at a lower resolution (the painting is soft; it holds up). */
  adapt(dt) {
    this._acc = (this._acc || 0) + dt;
    this._n = (this._n || 0) + 1;
    if (this._acc < 2) return;
    const avg = this._acc / this._n;
    this._acc = 0;
    this._n = 0;
    const q = this.quality ?? 1;
    if (avg > 1 / 40 && q > 0.5) {
      this.quality = Math.max(0.5, q - 0.2);
      this.resize(this.quality);
    }
  }

  destroy() {
    this.gl?.getExtension("WEBGL_lose_context")?.loseContext();
    this.ready = false;
  }
}
