// Loggia — Entrance: the threshold's own shader code, spliced into the engine's plane shader (see the brief, "hook").
//   plane 0, the sky:        a shade deeper after 22:00; the painted moon waits under the sky while the preloader's
//                            moon flies up to it (uMoonHide), so there are never two moons; on wide screens its top
//                            edge fades into the wall (uSkyFade), so that the stone, in front of it, can come on up
//                            past it as the visitor walks through the door
//   plane 1, arch, cypress:  the door is a portal: inside its opening (a rectangle up to the springing line and a
//                            half-disc on top, as a signed distance) another room's still, mapped into the doorway,
//                            with the door's own reveal shadowing its edge; peeked at, it glows and pushes in; as the
//                            visitor walks up to it the lights come on inside: the room brightens and the light fills
//                            the doorway from its middle out, until the opening is gesso. Drawn behind the stone of
//                            this plane, so the opening's painted edge stays exact and the room moves with the arch
//   planes 1–3, walked up to: the eye is on the lit room beyond the door, so the stone, the stair and the hill soften
//                            as they come up close to it (uNear), the way anything near does when you look past it
//   plane 3, the hillside:   the band of light that climbs the stair (the engine's own band climbs plane 2, which the
//                            hill hides): slow and faint on its own, chased up the treads from the foot to the door
//                            when the visitor is about to climb; and the light from the open door on the top step
import { SCENES } from "./scenes.js";

const ARCH = SCENES.arch;

export const HOOK = /* glsl */ `
uniform vec4 uDoor;        // the door: centre x, springing y, threshold y (frame uv), radius (frame heights)
uniform vec3 uMoon;        // the painted moon: centre (frame uv), radius (frame heights)
uniform sampler2D uRoomA;  // the room seen through the door ...
uniform sampler2D uRoomB;  // ... and the next one, crossfading in
uniform vec4 uCropA;       // where in each still the doorway looks: x, y, w, h (still uv)
uniform vec4 uCropB;
uniform float uRoomMix;    // 0: room A .. 1: room B
uniform float uPortal;     // 0: the painted sky through the door .. 1: the room
uniform float uPeek;       // the pointer is on the door
uniform float uLit;        // the lights are on inside: the opening is gesso
uniform vec2 uLook;        // the camera's look, for the room's own parallax behind the door
uniform vec3 uClimb;       // the chased band: position (0 foot .. 1 door), strength; and the idle band's strength
uniform float uLate;       // after 22:00
uniform float uMoonHide;   // 1 while the preloader's moon is in flight
uniform float uNear;       // the walk: how soft the near planes are as they come up to the eye (a radius, in texels)
uniform float uSkyFade;    // wide screens: the sky's top edge fades into the wall over this share of the frame

const vec3 GESSO = vec3(0.949, 0.937, 0.910);
const vec3 LAMP = vec3(1.0, 0.94, 0.80);

// this plane out of focus: a disc of taps on its (premultiplied) texture, so its edges soften with it
vec4 soft(vec2 uv, float r) {
  vec2 e = uTexel * r;
  vec4 s = texture(uTex, uv);
  for (int i = 0; i < 12; i++) {
    float an = float(i) * 2.399963;
    s += texture(uTex, uv + vec2(cos(an), sin(an)) * sqrt((float(i) + 0.5) / 12.0) * e);
  }
  s /= 13.0;
  return vec4(s.a > 1e-4 ? s.rgb / s.a : vec3(0.0), s.a);
}

// signed distance to the door's opening (frame heights, negative inside)
float doorSd(vec2 f) {
  vec2 p = vec2((f.x - uDoor.x) * uAspect, f.y);
  float r = uDoor.w;
  float mid = 0.5 * (uDoor.y + uDoor.z), hh = 0.5 * (uDoor.z - uDoor.y);
  vec2 q = abs(p - vec2(0.0, mid)) - vec2(r, hh);
  float box = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
  float disc = length(p - vec2(0.0, uDoor.y)) - r;
  return min(box, disc);
}

// the room behind the door, at a frame uv inside the opening
vec3 roomAt(vec2 f) {
  float r = uDoor.w;
  float top = uDoor.y - r;
  vec2 q = vec2((f.x - uDoor.x) * uAspect / (2.0 * r) + 0.5, (f.y - top) / (uDoor.z - top));
  // far away: the room slides against the door frame as the camera moves, and comes closer when peeked at
  q = (q - 0.5) * (1.0 - 0.12 * uPeek) + 0.5 - uLook * vec2(0.07, 0.04);
  q = clamp(q, 0.0, 1.0);
  vec3 a = texture(uRoomA, uCropA.xy + q * uCropA.zw).rgb;
  vec3 b = texture(uRoomB, uCropB.xy + q * uCropB.zw).rgb;
  return mix(a, b, uRoomMix);
}

vec4 hook(vec4 c, vec2 f, vec2 uv) {
  if (uLayer == 0) {
    if (uMoonHide > 0.0) {
      vec2 mr = (f - uMoon.xy) * vec2(uAspect, 1.0);
      // take the engine's breathing glow back off, then paint the disc out with the sky just beside it
      float g = exp(-dot(mr, mr) / 0.0011) * (0.16 + 0.05 * sin(uTime * 0.6));
      c.rgb -= vec3(0.55, 0.65, 1.0) * g * uMoonHide;
      float disc = 1.0 - smoothstep(uMoon.z * 1.2, uMoon.z * 1.8, length(mr));
      vec3 sky = tex(uv + vec2(uMoon.z * 3.4 / uAspect, 0.0)).rgb;
      c.rgb = mix(c.rgb, sky, disc * uMoonHide);
    }
    c.rgb *= 1.0 - 0.2 * uLate;
    if (uSkyFade > 0.0) c.a *= clamp(f.y / uSkyFade, 0.0, 1.0);
    return c;
  }
  // walked up to, the near planes go out of focus (the stone only round the opening: inside it there is none)
  float sd = doorSd(f);
  if (uNear > 0.05 && (uLayer != 1 || sd > -0.012)) c = mix(c, soft(uv, uNear), clamp(uNear, 0.0, 1.0));
  if (uLayer == 1) {
    float open = max(uPortal, uLit);
    if (open <= 0.0) return c;
    // the room's light on the stone of the jambs and the soffit (and on whatever of it the eye sees softly over the
    // opening's edge)
    float spill = exp(-max(sd, 0.0) / 0.006);
    // (lit stone comes up to a shade brighter than the gesso beyond, never to paper white)
    c.rgb = min(c.rgb + LAMP * spill * (0.16 * uPeek + 0.45 * uLit) * open, max(c.rgb, vec3(0.99, 0.975, 0.945)));
    // a hair beyond the painted edge (it lies under the stone; a little further while the stone is soft), and sharp at
    // any size: the arch comes right up to the eye as the visitor walks through
    float aa = max(fwidth(sd), 1e-5);
    float hair = 0.005 + 0.006 * uNear;
    float inside = 1.0 - smoothstep(-aa, aa, max(sd - hair, f.y - uDoor.z)); // (but not past the threshold)
    if (inside <= 0.0) return c;
    vec3 rm = roomAt(f);
    rm *= mix(0.62, 1.0, smoothstep(0.0, 0.016, -sd)); // the reveal: the door's depth shadows the room's edge
    rm = rm * (1.0 + 0.14 * uPeek) + 0.03 * uPeek;
    // the lights come on inside: the room brightens, then the light fills the doorway from its middle out to its edges
    float mid = 0.5 * (uDoor.y + uDoor.z);
    vec2 dq = vec2((f.x - uDoor.x) * uAspect / uDoor.w, (f.y - mid) / (0.5 * (uDoor.z - uDoor.y) + uDoor.w));
    float lit = max(smoothstep(0.0, 1.0, uLit * 2.6 - length(dq)), smoothstep(0.85, 1.0, uLit));
    rm = mix(rm, mix(rm, vec3(1.0), 0.45), smoothstep(0.0, 0.5, uLit));
    rm = mix(rm, GESSO, lit);
    float a = inside * open;
    float outA = c.a + a * (1.0 - c.a);
    return vec4((c.rgb * c.a + rm * a * (1.0 - c.a)) / max(outA, 1e-4), outA);
  }
  if (uLayer == 3) {
    // the painted stair on the hill: its centre line from the foot (bottom left) to the door, narrowing as it climbs
    vec2 a0 = vec2(0.2965, 1.0), a1 = vec2(0.808, 0.386);
    vec2 ax = (a1 - a0) * vec2(uAspect, 1.0);
    vec2 dv = (f - a0) * vec2(uAspect, 1.0);
    float s = clamp(dot(dv, ax) / dot(ax, ax), 0.0, 1.0);
    float off = length(dv - ax * s);
    float hw = mix(0.175, 0.03, s);
    float onStair = 1.0 - smoothstep(hw * 0.85, hw * 1.15, off);
    float hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b));
    float tread = smoothstep(0.55, 0.82, luma(c.rgb)) * (1.0 - smoothstep(0.1, 0.24, hi - lo)); // the marble
    float idle = fract(uTime / 7.5) * 1.3 - 0.15;
    float bi = exp(-pow((s - idle) / 0.045, 2.0)) * uClimb.z;
    float bc = exp(-pow((s - uClimb.x) / 0.05, 2.0)) * uClimb.y;
    c.rgb += LAMP * (bi * 0.1 + bc * 0.34) * tread * onStair;
    c.rgb += LAMP * bc * onStair * 0.035;
    // the threshold: light from the open door on the top step
    vec2 tp = (f - vec2(uDoor.x, uDoor.z)) * vec2(uAspect, 1.0) / vec2(0.05, 0.018);
    c.rgb += LAMP * exp(-dot(tp, tp)) * (0.1 * uPeek + 0.3 * uLit) * uPortal;
    return c;
  }
  return c;
}`;

// The rooms the door shows, in the order of the show, and where in each still the doorway looks (centre u, v and the
// share of the still's height it takes in): Noon's river under its cloud, the lookout on his rock, Fuji's snow, the
// figure's head in the dark.
export const ROOMS = [
  { id: "valley", room: "Room I", title: "Noon", href: "#noon", look: [0.6, 0.56, 0.86] },
  { id: "astronaut", room: "Room II", title: "Above", href: "#above", look: [0.232, 0.56, 0.86] },
  { id: "fuji", room: "Room III", title: "Winter Print", href: "#print", look: [0.226, 0.6, 0.8] },
  { id: "figure", room: "Room IV", title: "The Reach", href: "#reach", look: [0.44, 0.5, 0.9] },
];

const DOOR = ARCH.door;
// the opening's own aspect (width / height, from its crown to the threshold)
const DOOR_ASPECT = (2 * DOOR.r) / (DOOR.bottom - (DOOR.spring - DOOR.r));

/** The part of a room's still the doorway shows: [x, y, w, h] in the still's uv, at the opening's aspect. */
export function cropFor(room) {
  const [w, h] = SCENES[room.id].frame;
  const [cu, cv, ch] = room.look;
  const cw = (ch * DOOR_ASPECT) / (w / h);
  const x = Math.min(1 - cw, Math.max(0, cu - cw / 2));
  const y = Math.min(1 - ch, Math.max(0, cv - ch / 2));
  return [x, y, cw, ch];
}

/** The uniforms' starting values (the door, the moon; the rooms arrive as their stills load). */
export function uniforms({ late = false } = {}) {
  const blank = document.createElement("canvas");
  blank.width = blank.height = 2;
  return {
    uDoor: [DOOR.cx, DOOR.spring, DOOR.bottom, DOOR.r],
    uMoon: [ARCH.moon[0], ARCH.moon[1], 0.0112],
    uRoomA: { texture: blank, dirty: true },
    uRoomB: { texture: blank, dirty: true },
    uCropA: [0, 0, 1, 1],
    uCropB: [0, 0, 1, 1],
    uRoomMix: 0,
    uPortal: 0,
    uPeek: 0,
    uLit: 0,
    uLook: [0, 0],
    uClimb: [-1, 0, 1],
    uLate: late ? 1 : 0,
    uMoonHide: 0,
    uNear: 0,
    uSkyFade: 0,
  };
}
