// A lean dual-filter bloom (SPEC 5.1): threshold 1.0 into half resolution, four more downsampled mips, then back up
// adding each level. Only deliberate HDR (meniscus rims, fresh-drop glints, beads) exceeds 1.0, because every pigment
// is clamped to 0.98 in the display pass. HalfFloat targets, bilinear taps between texels.
import { HEAD } from "./common.js";

export const PREFILTER_FRAG = /* glsl */ `${HEAD}
uniform sampler2D uSrc;
uniform vec2 uSrcTexel;   // 1 / source size
uniform vec2 uDstSize;
out vec4 o;
vec3 knee(vec3 c) {
  float l = max(c.r, max(c.g, c.b));
  // threshold 1.0 with a narrow quadratic knee (0.98 .. 1.18): pigment (<= 0.98) never blooms
  float soft = clamp(l - 0.98, 0.0, 0.2);
  soft = soft * soft / 0.4;
  float w = max(soft, l - 1.08) / max(l, 1e-4);
  return c * max(w, 0.0);
}
void main() {
  vec2 uv = gl_FragCoord.xy / uDstSize;
  vec3 c = knee(texture(uSrc, uv + uSrcTexel * vec2(-0.5, -0.5)).rgb)
         + knee(texture(uSrc, uv + uSrcTexel * vec2(0.5, -0.5)).rgb)
         + knee(texture(uSrc, uv + uSrcTexel * vec2(-0.5, 0.5)).rgb)
         + knee(texture(uSrc, uv + uSrcTexel * vec2(0.5, 0.5)).rgb);
  o = vec4(min(c * 0.25, vec3(64.0)), 1.0);
}
`;

export const DOWN_FRAG = /* glsl */ `${HEAD}
uniform sampler2D uSrc;
uniform vec2 uSrcTexel;
uniform vec2 uDstSize;
out vec4 o;
void main() {
  vec2 uv = gl_FragCoord.xy / uDstSize;
  vec3 c = texture(uSrc, uv).rgb * 4.0;
  c += texture(uSrc, uv + uSrcTexel * vec2(-1.0, -1.0)).rgb;
  c += texture(uSrc, uv + uSrcTexel * vec2(1.0, -1.0)).rgb;
  c += texture(uSrc, uv + uSrcTexel * vec2(-1.0, 1.0)).rgb;
  c += texture(uSrc, uv + uSrcTexel * vec2(1.0, 1.0)).rgb;
  o = vec4(c / 8.0, 1.0);
}
`;

export const UP_FRAG = /* glsl */ `${HEAD}
uniform sampler2D uSrc;      // the smaller level, already summed
uniform sampler2D uAdd;      // this level's own downsample
uniform vec2 uSrcTexel;
uniform vec2 uDstSize;
uniform float uAddGain;
out vec4 o;
void main() {
  vec2 uv = gl_FragCoord.xy / uDstSize;
  vec2 t = uSrcTexel;
  vec3 c = texture(uSrc, uv + t * vec2(-2.0, 0.0)).rgb + texture(uSrc, uv + t * vec2(2.0, 0.0)).rgb
         + texture(uSrc, uv + t * vec2(0.0, -2.0)).rgb + texture(uSrc, uv + t * vec2(0.0, 2.0)).rgb;
  c += 2.0 * (texture(uSrc, uv + t * vec2(-1.0, -1.0)).rgb + texture(uSrc, uv + t * vec2(1.0, -1.0)).rgb
            + texture(uSrc, uv + t * vec2(-1.0, 1.0)).rgb + texture(uSrc, uv + t * vec2(1.0, 1.0)).rgb);
  o = vec4(c / 12.0 + texture(uAdd, uv).rgb * uAddGain, 1.0);
}
`;
