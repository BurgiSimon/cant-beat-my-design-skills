// The stylus field (SPEC 5.5): a ping-pong target at half the tray's CSS resolution holding two BACKWARD offsets in
// tray units: RG = D (permanent, pressed drags), BA = E (elastic, hover; relaxes with a half-life of 0.8 s towards a
// very slow curl drift, so idle water breathes). Screen point p shows recipe point q = p + E(p), then q + D(q).
// Texel (i, j) holds the tray-UV point ((i + .5) / w, (j + .5) / h), y down, exactly as the plate pass samples it.
//
// One sub-step (fixed 1/120 s) pushes along the pointer's segment ab:
//   delta(q) = (b - a) * depth * lambda / (dist + lambda) * (1 - smoothstep(.6R, R, dist)), |delta| <= .03
// and advects the pushed channel: X'(p) = X(p - delta) - delta. Where delta is 0 the texel is copied untouched, so
// nothing drifts or blurs outside the brush. A pressed drag carries E along with D (it moves everything you see);
// a hover moves only E, which is what keeps hovering elastic.
import { HEAD, MATH, NOISE } from "./common.js";

export const STYLUS_FRAG = /* glsl */ `${HEAD}
${MATH}
${NOISE}
uniform sampler2D uPrev;
uniform vec2 uSize;          // field size in texels
uniform float uAspect;       // tray aspect (w / h)
uniform vec4 uSeg;           // the sub-step's segment a.xy -> b.xy, tray units
uniform vec4 uBrush;         // lambda, R, depth, mode (0 none, 1 hover -> E, 2 pressed -> D)
uniform float uDecay;        // E's relaxation factor for this sub-step
uniform float uDrift;        // amplitude of the breathing drift (tray units), 0 under calm / low tier
uniform float uTime;
uniform vec4 uClear;         // x: clear D, y: clear E (1 = zero it)
out vec4 o;

// a divergence-free drift from a slowly moving noise potential: the size creeps, it never pools
vec2 curlDrift(vec2 q, float t) {
  vec2 uv = q * 0.55 + vec2(t * 0.0021, -t * 0.0017);
  float e = 1.0 / 256.0;
  float px = fbm(uv + vec2(e, 0.0)) - fbm(uv - vec2(e, 0.0));
  float py = fbm(uv + vec2(0.0, e)) - fbm(uv - vec2(0.0, e));
  return vec2(py, -px) / (2.0 * e) / 3.0;              // ~unit magnitude (the noise's gradient runs ~3 per uv)
}

void main() {
  ivec2 ip = ivec2(gl_FragCoord.xy);
  vec2 uv = gl_FragCoord.xy / uSize;
  vec2 q = uv * vec2(uAspect, 1.0);
  vec4 X = texelFetch(uPrev, ip, 0);

  float mode = uBrush.w;
  if (mode > 0.5) {
    vec2 a = uSeg.xy, b = uSeg.zw, ab = b - a;
    float L2 = dot(ab, ab);
    float t = L2 > 1e-12 ? clamp(dot(q - a, ab) / L2, 0.0, 1.0) : 0.0;
    float dist = length(q - (a + ab * t));
    float lambda = uBrush.x, R = uBrush.y;
    float fall = 1.0 - ss(0.6 * R, R, dist);
    if (fall > 0.0) {
      vec2 d = ab * uBrush.z * lambda / (dist + lambda) * fall;
      float m = length(d);
      if (m > 0.03) d *= 0.03 / m;
      vec4 Y = texture(uPrev, (q - d) / vec2(uAspect, 1.0));
      if (mode > 1.5) X = vec4(Y.rg - d, Y.ba);
      else X.ba = Y.ba - d;
    }
  }
  // E relaxes towards the breathing drift
  vec2 drift = uDrift > 0.0 ? curlDrift(q, uTime) * uDrift : vec2(0.0);
  X.ba = drift + (X.ba - drift) * uDecay;
  if (uClear.x > 0.5) X.rg = vec2(0.0);
  if (uClear.y > 0.5) X.ba = vec2(0.0);
  o = X;
}
`;

// copy D (RG) of a field into another target (YOURS keeps the permanent stirring at the Pull)
export const FIELD_COPY_FRAG = /* glsl */ `${HEAD}
uniform sampler2D uSrc;
out vec4 o;
void main() { o = vec4(texelFetch(uSrc, ivec2(gl_FragCoord.xy), 0).rg, 0.0, 0.0); }
`;

// D under a thrown drop, into a 5x1 float target (read back asynchronously): its centre, then +-h along x and y (the
// Jacobian of the stirring across the drop, so the drop can land round in stirred water)
export const FIELD_PROBE_FRAG = /* glsl */ `${HEAD}
uniform sampler2D uSrc;
uniform vec2 uUV;
uniform vec2 uH;             // the difference step, tray UV
out vec4 o;
void main() {
  int i = int(gl_FragCoord.x);
  vec2 off = i == 1 ? vec2(uH.x, 0.0) : i == 2 ? vec2(-uH.x, 0.0) : i == 3 ? vec2(0.0, uH.y) : i == 4 ? vec2(0.0, -uH.y) : vec2(0.0);
  o = texture(uSrc, uUV + off);
}
`;
