// Support textures, rendered once on the GPU at load (no image files):
//   NOISE  256², RGBA: four independent tileable fbm fields (4 octaves of periodic value noise), 0..1
//   FIBRE  512², R: paper fibre (line-integral convolution of white noise along an fbm angle field), G: the angle / pi,
//          B: sparse long strands (LIC of sparse noise), A: coarse cloud (for cockle and fibre density)
//   BLUE   64², R: dither (R2 low-discrepancy sequence, lightly scrambled; blue-ish spectrum, uniform histogram)
import { HEAD, MATH } from "./common.js";

const PERIODIC = /* glsl */ `
// value noise on a lattice that wraps every 'period' cells, so the texture tiles
float vnoise(vec2 x, float period, float seed) {
  vec2 i = floor(x), f = fract(x);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = hash12(mod(i, period) + seed);
  float b = hash12(mod(i + vec2(1.0, 0.0), period) + seed);
  float c = hash12(mod(i + vec2(0.0, 1.0), period) + seed);
  float d = hash12(mod(i + vec2(1.0, 1.0), period) + seed);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float pfbm(vec2 uv, float base, float seed) {
  float s = 0.0, g = 0.5, n = 0.0;
  for (int o = 0; o < 4; o++) {
    float per = base * pow(2.0, float(o));
    s += g * vnoise(uv * per, per, seed + float(o) * 17.0);
    n += g; g *= 0.5;
  }
  return s / n;
}
`;

export const NOISE_FRAG = /* glsl */ `${HEAD}
${MATH}
${PERIODIC}
uniform vec2 uSize;
out vec4 o;
void main() {
  vec2 uv = gl_FragCoord.xy / uSize;
  vec4 n = vec4(pfbm(uv, 4.0, 11.0), pfbm(uv, 4.0, 47.0), pfbm(uv, 8.0, 83.0), pfbm(uv, 2.0, 131.0));
  // stretch the fbm's narrow histogram back towards 0..1
  o = clamp((n - 0.5) * 1.9 + 0.5, 0.0, 1.0);
}
`;

export const FIBRE_FRAG = /* glsl */ `${HEAD}
${MATH}
${PERIODIC}
uniform vec2 uSize;
out vec4 o;
// fibres lie along a slowly turning field, mostly with the paper's grain (horizontal)
float angleAt(vec2 px) {
  vec2 uv = px / uSize;
  return (pfbm(uv, 3.0, 5.0) - 0.5) * 2.4 + (pfbm(uv, 12.0, 9.0) - 0.5) * 0.9;
}
float white(vec2 px) { return hash12(mod(floor(px), uSize) + 0.5); }
float sparse(vec2 px) { return step(0.985, hash12(mod(floor(px), uSize) * 1.37 + 7.0)); }
void main() {
  vec2 p0 = gl_FragCoord.xy;
  float a0 = angleAt(p0);
  float acc = 0.0, accS = 0.0, w = 0.0;
  for (int dir = -1; dir <= 1; dir += 2) {
    vec2 p = p0;
    float a = a0;
    for (int k = 0; k < 14; k++) {
      p += float(dir) * vec2(cos(a), sin(a)) * 1.25;
      a = angleAt(p);
      float wk = 1.0 - float(k) / 14.0;
      acc += white(p) * wk;
      accS += sparse(p) * wk;
      w += wk;
    }
  }
  float f = acc / w;
  float strands = accS / w;
  // LIC flattens the noise towards its mean: restore contrast
  f = clamp((f - 0.5) * 3.4 + 0.5, 0.0, 1.0);
  strands = clamp(strands * 9.0, 0.0, 1.0);
  o = vec4(f, fract(a0 / PI + 8.0), strands, pfbm(p0 / uSize, 2.0, 21.0));
}
`;

export const BLUE_FRAG = /* glsl */ `${HEAD}
${MATH}
out vec4 o;
void main() {
  vec2 p = floor(gl_FragCoord.xy);
  float r2 = fract(0.7548776662 * p.x + 0.5698402910 * p.y);
  float n = fract(r2 + 0.12 * (hash12(p) - 0.5));
  o = vec4(n, n, n, 1.0);
}
`;
