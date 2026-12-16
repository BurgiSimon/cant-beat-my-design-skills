// The composite to the screen: HDR display + bloom, clamp (no tone curve: pigments never exceed 0.98, so clamping
// only trims the deliberate rims, which the bloom has already spread), sRGB encode, blue-noise dither.
import { HEAD, COLOR } from "./common.js";

export const COMPOSITE_FRAG = /* glsl */ `${HEAD}
${COLOR}
uniform sampler2D uHdr;
uniform sampler2D uBloom;
uniform sampler2D uBlue;
uniform vec2 uRes;
uniform float uBloomGain;   // 0 when bloom is off
out vec4 o;
void main() {
  ivec2 ip = ivec2(gl_FragCoord.xy);
  vec3 c = texelFetch(uHdr, ip, 0).rgb;
  if (uBloomGain > 0.0) c += texture(uBloom, gl_FragCoord.xy / uRes).rgb * uBloomGain;
  c = toSRGB(clamp(c, 0.0, 1.0));
  float d = texelFetch(uBlue, ip & 63, 0).r - 0.5;
  o = vec4(c + d / 255.0, 1.0);
}
`;
