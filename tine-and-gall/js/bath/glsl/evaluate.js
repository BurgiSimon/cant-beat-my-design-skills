// The walk (SPEC 5.3): inverse Jaffer & Lu maps from the newest op to the oldest; the first drop disc that holds the
// point wins. Mirrored on the CPU by ops.js walk() (keep the two in step).
//
//   Hit walk(vec2 q, int urow, int ucount, int row, int count, float T, float clk, int ground)
//     user ops (row urow, wall clock) are walked first, then the plate row; T drives clock-0 ops, clk clock-1 ops.
//   Hit: idx = pigment slot (0-7 palette, 15 clear size, 16-24 house), rho = depth inside the hit disc (tray units,
//   0 at its rim), fresh = 0..1 how recently it finished growing, near = how far outside the newest drop that pushed
//   this point it lies (tray units, in that drop's frame; 1 = none: a later drop presses the colour into a ring),
//   under = for a translucent drop (a spirit or gall eye, t2.x = veil), the slot that lay where it landed (-1: none
//   found yet), veil = how much of it shows through; tone = 0..1, the hit drop's own film (each stone a shade apart
//   from its neighbours, mottled faintly inside); stone = 1 for a sprinkle's stone (its rims pool less).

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

// SPRINKLE cells (ops.js sprinkleSite / sprinkleAt, exactly: integer hashes, so CPU and GPU agree)
uint spHash(ivec2 c, uint s) {
  uint h = (uint(c.x + 4096) * 0x8da6b343u) ^ (uint(c.y + 4096) * 0xd8163841u) ^ (s * 0xcb1ab31fu);
  h ^= h >> 16u; h *= 0x7feb352du;
  h ^= h >> 15u; h *= 0x846ca68bu;
  h ^= h >> 16u;
  return h;
}
float spHashF(ivec2 c, uint s) { return float(spHash(c, s) >> 8u) / 16777216.0; }
vec2 spSite(ivec2 c, uint sd, float cs, float ph) {
  float x = float(c.x) + 0.5 + 0.86 * (spHashF(c, sd) - 0.5);
  float y = float(c.y) + 0.5 + 0.86 * (spHashF(c, sd + 1u) - 0.5);
  return vec2(x + 0.25 * sin(0.83 * y + 0.31 * x + ph), y + 0.25 * sin(0.97 * x - 0.27 * y + ph * 1.7)) * cs;
}

struct Hit { int idx; float rho; float fresh; float near; int under; float veil; float halo; float tone; float stone; };
Hit hit0(int ground) { return Hit(ground, 1.0, 0.0, 1.0, -1, 0.0, 0.0, 0.5, 0.0); }

// A spirit eye's colour: the gall pushed the colour it opened in aside, leaving a thin film of it (Beer-Lambert: the
// host's transmittance to a fraction of its density, so a tint keeps its hue: indigo goes pale blue, never grey) on
// the eye's own pale pigment; band 1 at its edge, where the pushed film lies a little denser. veil: how much of the
// host shows (0.6 on the stones: a third of its density)
vec3 eyeTint(vec3 eye, vec3 host, float veil, float band) {
  vec3 warm = mix(vec3(1.0), eye / max(max(eye.r, eye.g), max(eye.b, 1e-4)), 0.25);
  float k = veil * mix(0.55, 1.1, band);
  return pow(max(host, vec3(1e-4)), vec3(k)) * warm * mix(0.97, 1.0, band);
}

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
      // a spirit (gall-heavy) drop is flagged by slot + 64
      bool eye = type == 1 && t1.w > 63.5;
      if (L2 < r2) {
        int idx = type == 2 ? 15 : int(t1.w + 0.5) & 63;
        // looking under a translucent eye: the first disc below it is what shows through
        if (h.veil > 0.0) { h.under = idx; return true; }
        h.idx = idx;
        h.rho = r - sqrt(L2);
        h.fresh = 1.0 - ss(0.6, 1.8, age);
        h.tone = spHashF(ivec2(i, row), 0x5eedu);
        float veil = type == 1 ? texelFetch(uOps, ivec2(x + 2, row), 0).x : 0.0;
        if (veil <= 0.0) return true;
        h.tone = 0.5;                                           // an eye is one flat film
        // a translucent drop: carry on from where it landed (its centre, before it spread) to find what lay there
        h.veil = veil;
        q = t1.xy;
        continue;
      }
      // a spirit eye leaves nothing outside its rim (no pressed ring, no shadow): its denser band lies just inside it
      if (h.veil <= 0.0 && !eye) h.near = min(h.near, sqrt(L2) - r);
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

    } else if (type == 8) {                                     // SPRINKLE: a stone of cells, thrown at once
      vec4 t2 = texelFetch(uOps, ivec2(x + 2, row), 0);         // slots
      vec4 t3 = texelFetch(uOps, ivec2(x + 3, row), 0);         // cumulative weights, rounding
      float cs = t1.x;
      uint sd = uint(t1.z + 0.5) * 4u;
      float ph = t1.z * 0.618;
      ivec2 g = ivec2(floor(q / cs));
      vec2 S[25];
      float best = 1e9;
      int bi = 0;
      for (int k = 0; k < 25; k++) {
        ivec2 c = g + ivec2(k % 5 - 2, k / 5 - 2);
        S[k] = spSite(c, sd, cs, ph);
        vec2 dv = q - S[k];
        float dd = dot(dv, dv);
        if (dd < best) { best = dd; bi = k; }
      }
      ivec2 oc = g + ivec2(bi % 5 - 2, bi / 5 - 2);
      float hs = spHashF(oc, sd + 2u);
      float sl = hs < t3.x ? t2.x : (hs < t3.y ? t2.y : (hs < t3.z ? t2.z : t2.w));
      int slot = int(sl + 0.5);
      if (slot == 14) continue;
      float hc = spHashF(oc, sd + 3u);
      float sp = t1.w;
      float cellAge = (age - sp * hc) / max(1.0 - sp, 1e-3);
      if (cellAge <= 0.0) continue;
      vec2 c0 = S[bi];
      float rho = sqrt(best);
      vec2 u = rho > 1e-9 ? (q - c0) / rho : vec2(1.0, 0.0);
      float tmin = 1e9;
      for (int k = 0; k < 25; k++) {
        if (k == bi) continue;
        vec2 dk = S[k] - c0;
        float dd = dot(dk, dk);
        float den = dot(u, dk);
        if (den > 1e-9) tmin = min(tmin, 0.5 * dd / den);
      }
      float kk = t3.w * cs;
      float sum = 0.0;
      for (int k = 0; k < 25; k++) {
        if (k == bi) continue;
        vec2 dk = S[k] - c0;
        float den = dot(u, dk);
        if (den > 1e-9) sum += exp(-(0.5 * dot(dk, dk) / den - tmin) / kk);
      }
      float bs = tmin - kk * log(max(sum, 1.0));
      float ac = min(cellAge, 1.0);
      float kg = 1.0 - ac;
      float gr = 1.0 - kg * kg * kg;
      // a drop lands round and grows as a disc until it meets its cell's edges, then flattens against them and fills
      // the corners last (every corner by the end): round where it has room, pressed into a polygon where its
      // neighbours are (ops.js: the same). The later a drop lands, the less room it finds (a shower that fills its
      // cells finds all it needs)
      float Sr = t1.y * (1.0 - min(0.03, (1.0 - t1.y) * 0.8) * hc) * min(bs, cs * (0.9 * gr + 2.0 * pow(gr, 8.0)));
      if (rho < Sr) {
        if (h.veil > 0.0) { h.under = slot; return true; }
        h.idx = slot;
        h.rho = Sr - rho;
        h.fresh = 1.0 - ss(0.6, 1.8, cellAge);
        // the stone's film: its own shade (a hash of its cell), mottled at about a third of its size
        h.tone = 0.62 * spHashF(oc, sd + 5u) + 0.38 * fbm((q - c0) / cs * 0.55 + vec2(hs, hc) * 7.0);
        h.stone = 1.0;
        // a shower that fills its cells (the first colour, thrown over everything) closes into one film as its drops
        // meet: one tone, and no rim where two of its own drops touch (ops.js sprinkleAt: the same)
        if (t1.y > 0.999) { h.tone = 0.5; h.rho += cs * ss(0.95, 1.0, gr); }
        return true;
      }
      if (h.veil <= 0.0) h.near = min(h.near, rho - Sr);
      float r0 = rho >= tmin ? rho : tmin * sqrt(max(0.0, (rho * rho - Sr * Sr) / max(tmin * tmin - Sr * Sr, 1e-12)));
      q = c0 + u * r0;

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

// the walk ran off the end of its rows: the ground (or, under a translucent eye, the ground shows through it)
Hit groundHit(Hit h, int ground) {
  if (h.veil > 0.0) { h.under = ground; return h; }
  Hit g = hit0(ground);
  g.near = h.near;
  g.halo = h.halo;
  return g;
}
Hit walk(vec2 q, int urow, int ucount, int row, int count, float T, float clk, int ground) {
  Hit h = hit0(ground);
  if (ucount > 0 && walkRow(q, urow, ucount, T, clk, h)) return h;
  if (walkRow(q, row, count, T, clk, h)) return h;
  return groundHit(h, ground);
}
`;
