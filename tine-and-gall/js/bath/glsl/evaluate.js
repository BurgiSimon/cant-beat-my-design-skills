// The walk (SPEC 5.3): inverse Jaffer & Lu maps from the newest op to the oldest; the first drop disc that holds the
// point wins. Mirrored on the CPU by ops.js walk() (keep the two in step).
//
//   Hit walk(vec2 q, int urow, int ucount, int row, int count, float T, float clk, int ground)
//     user ops (row urow, wall clock) are walked first, then the plate row; T drives clock-0 ops, clk clock-1 ops.
//   Hit: idx = pigment slot (0-7 palette, 15 clear size, 16-24 house), rho = depth inside the hit disc (tray units,
//   0 at its rim), fresh = 0..1 how recently it finished growing.

// the gall's frayed rim (a radius scale near 1): a coarse tear and fine fibre, shared with the display's meniscus ring
export const GALL_FRAY = /* glsl */ `
// lobes, a crinkle and a few fibre snags, all >= ~8 px at 1x (the rim's map passes r's detail straight to the bands
// outside it, so anything finer only aliases)
float gallFray(vec2 q) {
  return 1.0 - 0.03 * (2.0 * fbm4(q * 1.6).a - 1.0) - 0.018 * (2.0 * fbm(q * 2.5) - 1.0) - 0.014 * (2.0 * fibre(q * 0.1) - 1.0);
}
`;

export const EVALUATE = /* glsl */ `${GALL_FRAY}
uniform highp sampler2D uOps;

struct Hit { int idx; float rho; float fresh; };

float dss(float a, float b, float x) { float t = (x - a) / (b - a); return (t <= 0.0 || t >= 1.0) ? 0.0 : 6.0 * t * (1.0 - t) / (b - a); }

// periodic tines across N: the two nearest, so an alternating (gelgit) rake stays continuous between tines
float combProfile(float n, float pitch, float lambda, float alt) {
  float u = n / pitch;
  float k0 = floor(u);
  float f = u - k0;
  float d0 = f * pitch, d1 = (1.0 - f) * pitch;
  float odd = mod(k0, 2.0);
  float s0 = (alt > 0.5 && odd > 0.5) ? -1.0 : 1.0;
  float s1 = (alt > 0.5 && odd < 0.5) ? -1.0 : 1.0;
  return s0 * lambda / (d0 + lambda) + s1 * lambda / (d1 + lambda);
}

// needle shift along its pull at (s along, n across): a capsule around the travelled part, both caps stretched
// along the pull (slope <= 0.6, so the map never folds and Newton converges in two steps)
// (the distance is rounded by 0.35 lambda so the shift has no kink at the needle's line or its tip)
float strokeShift(float s, float n, float tip, float amp, float lambda, float st) {
  float e = (s < 0.0 ? s : (s > tip ? s - tip : 0.0)) / st;
  float rr = 0.35 * lambda;
  return amp * lambda / (length(vec3(e, n, rr)) - rr + lambda);
}
float strokeShiftDs(float s, float n, float tip, float amp, float lambda, float st) {
  if (s >= 0.0 && s <= tip) return 0.0;
  float e = (s < 0.0 ? s : s - tip) / st;
  float rr = 0.35 * lambda;
  float D = length(vec3(e, n, rr));
  float g = D - rr + lambda;
  return -amp * lambda / (g * g) * (e / st) / D;
}

bool walkRow(inout vec2 q, int row, int count, float T, float clk, inout Hit h) {
  for (int i = count - 1; i >= 0; --i) {
    int x = i * 4;
    vec4 t0 = texelFetch(uOps, ivec2(x, row), 0);
    float now = t0.w > 0.5 ? clk : T;
    float age = (now - t0.y) / t0.z;
    if (age <= 0.0) continue;
    float a = min(age, 1.0);
    int type = int(t0.x + 0.5);
    vec4 t1 = texelFetch(uOps, ivec2(x + 1, row), 0);

    if (type <= 2) {                                            // DROP, CLEAR
      float k = 1.0 - a;
      float r = t1.z * (1.0 - k * k * k);
      vec2 v = q - t1.xy;
      // a user drop thrown into stirred water lands round: its disc is measured in the frame the stirring had at the
      // throw (t3 = that frame's inverse Jacobian minus I, flagged by clock >= 2). Conjugating by a linear map keeps
      // the drop exactly area-preserving, and its inverse is still a radial scaling of v.
      vec2 w = v;
      if (t0.w > 1.5) { vec4 t3 = texelFetch(uOps, ivec2(x + 3, row), 0); w += mat2(t3.xy, t3.zw) * v; }
      float L2 = dot(w, w);
      // gall: the radius itself frays near the rim, so the hit test and the push outside it agree (no seam between
      // them) while boundaries further out, pushed by the same op, stay crisp
      if (type == 2 && texelFetch(uOps, ivec2(x + 2, row), 0).x > 0.5) {
        float near = (sqrt(L2) - r) / (0.08 * r + 1e-5);
        r /= mix(1.0, gallFray(q), exp(-near * near));
      }
      float r2 = r * r;
      if (L2 < r2) {
        h.idx = type == 2 ? 15 : int(t1.w + 0.5);
        h.rho = r - sqrt(L2);
        h.fresh = 1.0 - ss(0.6, 1.8, age);
        return true;
      }
      q = t1.xy + v * sqrt(max(0.0, 1.0 - r2 / L2));

    } else if (type == 3) {                                     // TINE (exact: d is invariant)
      vec4 t2 = texelFetch(uOps, ivec2(x + 2, row), 0);
      vec2 M = t2.yz;
      float d = abs(dot(q - t1.xy, vec2(-M.y, M.x)));
      q -= M * (t1.z * a * t1.w / (d + t1.w));

    } else if (type == 4) {                                     // COMB
      vec4 t2 = texelFetch(uOps, ivec2(x + 2, row), 0);
      vec4 t3 = texelFetch(uOps, ivec2(x + 3, row), 0);
      vec2 M = t3.zw;
      vec2 v = q - t1.xy;
      float prof = t1.z * combProfile(dot(v, vec2(-M.y, M.x)), t2.y, t1.w, t2.z);
      if (t2.w < 0.5) {
        q -= M * prof * a;                                      // exact: n is invariant
      } else {
        // moving rake tip: the shift depends on s too; invert along M (n stays put) with two Newton steps
        float tw = t3.y;
        float tp = -(tw + 0.12) + a * (t3.x + 2.0 * (tw + 0.12));
        float sp = dot(v, M);
        float s = sp - prof * (1.0 - ss(tp - tw, tp + tw, sp));
        for (int k = 0; k < 2; k++) {
          float g = prof * (1.0 - ss(tp - tw, tp + tw, s));
          float dg = -prof * dss(tp - tw, tp + tw, s);
          s -= (s + g - sp) / (1.0 + dg);
        }
        q += M * (s - sp);
      }

    } else if (type == 5) {                                     // WAVE (exact)
      vec4 t2 = texelFetch(uOps, ivec2(x + 2, row), 0);
      vec2 M = t2.zw;
      float n = dot(q - t1.xy, vec2(-M.y, M.x));
      q -= M * (t1.z * a * sin(t1.w * n + t2.y));

    } else if (type == 6) {                                     // VORTEX (exact: |v| is invariant)
      vec2 v = q - t1.xy;
      float ang = -t1.z * a * exp(-dot(v, v) / (t1.w * t1.w));
      float c = cos(ang), sn = sin(ang);
      q = t1.xy + vec2(c * v.x - sn * v.y, sn * v.x + c * v.y);

    } else if (type == 7) {                                     // STROKE: a finite needle pull A -> B
      vec4 t2 = texelFetch(uOps, ivec2(x + 2, row), 0);         // alpha, lambda, stretch, length
      vec2 M = texelFetch(uOps, ivec2(x + 3, row), 0).xy;
      vec2 v = q - t1.xy;
      float sp = dot(v, M);
      float n = dot(v, vec2(-M.y, M.x));
      float tip = a * t2.w;
      float amp = t2.x * (1.0 - exp(-tip / max(t2.x, 1e-5)));
      float s = sp - strokeShift(sp, n, tip, amp, t2.y, t2.z);
      for (int k = 0; k < 2; k++) {
        float g = strokeShift(s, n, tip, amp, t2.y, t2.z);
        float dg = strokeShiftDs(s, n, tip, amp, t2.y, t2.z);
        s -= (s + g - sp) / (1.0 + dg);
      }
      q += M * (s - sp);
    }
  }
  return false;
}

Hit walk(vec2 q, int urow, int ucount, int row, int count, float T, float clk, int ground) {
  Hit h = Hit(ground, 1.0, 0.0);
  if (ucount > 0 && walkRow(q, urow, ucount, T, clk, h)) return h;
  if (walkRow(q, row, count, T, clk, h)) return h;
  return Hit(ground, 1.0, 0.0);
}
`;
