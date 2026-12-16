// Ripples (SPEC 5.6): a damped wave equation on a quarter-resolution ping-pong target, R = h, G = h_prev.
//   h' = (2h - h_prev + 0.18 lap(h)) * damping          (0.986; 0.95 while a sheet is charging: the water stills)
// Sources: the stylus wake (a dip along the pointer's path, -0.015 * speed * gauss(6 px)), each landing drop (a ring
// impulse of 0.08 at its radius, for 2 frames), and pulses (the Pull, gall rings, the settling after a lift: a point
// blob, or a line along x when its radius is negative). Ripples never move pigment: the display only reads their
// slope, to bend the window, refract the floor through clear size and catch glints.
import { HEAD, MATH } from "./common.js";

export const RIPPLE_FRAG = /* glsl */ `${HEAD}
${MATH}
uniform sampler2D uPrev;
uniform vec2 uSize;          // texels
uniform vec2 uPx;            // CSS px per texel (x, y)
uniform float uDamp;
uniform vec4 uWake;          // segment a.xy -> b.xy in CSS px (tray-relative)
uniform float uWakeAmt;      // -0.015 * speed (0: none)
uniform vec4 uRings[8];      // centre (CSS px, tray-relative), radius (CSS px), strength
uniform int uRingN;
uniform vec4 uPulses[4];     // centre (CSS px, tray-relative), radius (CSS px; < 0: a line at x), strength
uniform int uPulseN;
out vec4 o;

float h(ivec2 ip) { return texelFetch(uPrev, clamp(ip, ivec2(0), ivec2(uSize) - 1), 0).r; }

void main() {
  ivec2 ip = ivec2(gl_FragCoord.xy);
  vec2 hv = texelFetch(uPrev, ip, 0).rg;
  float lap = h(ip + ivec2(1, 0)) + h(ip - ivec2(1, 0)) + h(ip + ivec2(0, 1)) + h(ip - ivec2(0, 1)) - 4.0 * hv.r;
  float n = (2.0 * hv.r - hv.g + 0.18 * lap) * uDamp;

  vec2 p = gl_FragCoord.xy * uPx;              // CSS px from the tray's top-left (rows run down, like the field)
  // a source narrower than ~1.5 texels only feeds the grid's own jagged short waves: widen it to what the grid holds
  float s2 = 2.0 * pow(max(6.0, 1.5 * max(uPx.x, uPx.y)), 2.0);
  if (uWakeAmt != 0.0) {
    vec2 a = uWake.xy, ab = uWake.zw - uWake.xy;
    float L2 = dot(ab, ab);
    float t = L2 > 1e-6 ? clamp(dot(p - a, ab) / L2, 0.0, 1.0) : 0.0;
    vec2 d = p - (a + ab * t);
    n += uWakeAmt * exp(-dot(d, d) / s2);     // gauss, sigma 6 px
  }
  for (int i = 0; i < 8; i++) {
    if (i >= uRingN) break;
    vec4 r = uRings[i];
    float d = length(p - r.xy) - r.z;
    n += r.w * exp(-d * d / (s2 * 0.5));
  }
  for (int i = 0; i < 4; i++) {
    if (i >= uPulseN) break;
    vec4 u = uPulses[i];
    float d = u.z < 0.0 ? abs(p.x - u.x) : length(p - u.xy);
    float w = abs(u.z);
    n += u.w * exp(-d * d / (w * w));
  }
  o = vec4(n, hv.r, 0.0, 1.0);
}
`;
