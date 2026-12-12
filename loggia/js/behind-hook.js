// Conservation — what the bench draws on the planes themselves (a hook spliced into diorama.js's plane shader), so it
// moves with a plane as it is lifted, struck or swung on its wires. Two kinds of thing:
//
// the light, always (it is physics, not a mark)
//   the lifted board   its face takes more or less of the gallery's light as it turns (uShade, worked out in
//                      behind-section.js); under it, on the planes it covered, a soft shade that is deepest just under
//                      its free edge and thins away from it, so it reads as a board held off the wall, not a picture
//                      squashed. A lifted board has no margin past its crop (its edges are the point); seen from
//                      behind, which Teodor's limits never allow, it would show its raw back, never mirrored paint
//   the margin         the engine paints a margin of clamped texels past a plane's crop where it meets the frame's edge,
//                      so a plane swung on its wires never shows a gap; mirrored here, the margin reads as more of the
//                      same paint instead of streaks
//
// the conservator's marks, at uCut (0..1; at 0 the paint is untouched)
//   hidden paint       every part of a plane that the planes in front of it cover is washed toward the lab's white and
//                      hatched in ultramarine hairlines, the direction alternating plane by plane, as a conservator
//                      tells one layer from the next. Laid in the plane's own frame uv, so the hatch foreshortens with a
//                      lifted plane like ink on a sheet; spaced in screen pixels (uHatch)
//   the cut            the front plane's silhouette as an ultramarine hairline cased in white (it must read on the
//                      arch's sky, almost exactly the conservator's blue), traced on a softened alpha, so it goes round
//                      the paint the way the scissors did, not round every blade of grass; lifted, its straight edges too
//   the hinge          dashes along the front plane's top edge, only where the cut-out has paint (uSpan), with a knuckle
//                      at each end: a hinge is screwed to the board, not to the air beside it
import { preload } from "./diorama.js";
import { SCENES } from "./scenes.js";

export const HOOK = /* glsl */ `
uniform sampler2D uCov;     // the work's covers, frame-aligned: r what hides plane 0, g plane 1, b plane 2
uniform float uCut;         // 0..1: the marks
uniform float uHatch;       // hatch lines per frame height (about one every 5 px on screen)
uniform float uAngle;       // the front plane's lift (radians)
uniform float uShade;       // the light on its face against hanging as painted (1 at rest)
uniform float uShadow;      // how deep the shade under it is (0 at rest)
uniform float uEdge;        // where its free edge hangs now (frame v)
uniform vec2 uSpan;         // the painted part of its top edge (crop u): where the hinge is screwed on
uniform vec3 uInk;          // ultramarine
uniform vec3 uWash;         // the lab's white
uniform vec3 uBoard;        // the raw board on the back of a plane

// what covers this plane here, as it hangs (0 for the front plane)
float covered(vec2 f) {
  vec3 c = texture(uCov, clamp(f, 0.0, 1.0)).rgb;
  return uLayer == 0 ? c.r : uLayer == 1 ? c.g : uLayer == 2 ? c.b : 0.0;
}
// the front plane's own silhouette as it hangs (what covers the plane just behind it), softened by a mip bias
float frontAt(vec2 f, float blur) {
  vec3 c = texture(uCov, clamp(f, 0.0, 1.0), blur).rgb;
  return uLayers == 2 ? c.r : uLayers == 3 ? c.g : c.b;
}
// a hairline about w device pixels wide round the zero of x (its width from x's own screen derivative)
float hair(float x, float w) {
  float d = abs(x) / max(fwidth(x), 1e-5);
  return 1.0 - smoothstep(w * 0.5, w * 0.5 + 1.0, d);
}

vec4 hook(vec4 c, vec2 f, vec2 uv) {
  bool front = uLayer == uLayers - 1;
  bool lifted = front && uAngle > 0.0002;

  // every derivative and every implicit-lod fetch first, while all four fragments of each quad are still here
  // (the plane seen from behind: its uv runs the other way up the screen)
  float back = step(0.0, dFdx(uv.x) * dFdy(uv.y) - dFdx(uv.y) * dFdy(uv.x));
  float side = (uLayer % 2) == 0 ? 1.0 : -1.0;
  float h = (f.x * uAspect + side * f.y) * uHatch * 0.70711;
  float hatch = 1.0 - smoothstep(0.4, 1.4, abs(fract(h) - 0.5) / max(fwidth(h), 1e-5));
  float soft = texture(uTex, uv, 2.2).a;
  float rim = soft - 0.5;
  float cutCore = hair(rim, 1.1);
  float cutCase = hair(rim, 2.8);
  float edgeOn = step(0.004, fwidth(soft));
  float ex = min(uv.x, 1.0 - uv.x), ey = min(uv.y, 1.0 - uv.y);
  float sheet = max(hair(ex, 1.1) * step(0.0, ey), hair(1.0 - uv.y, 1.1) * step(0.0, ex));
  float rimFree = hair(1.0 - uv.y, 1.0) * step(0.0, ex);
  vec2 px = 1.0 / max(fwidth(uv), vec2(1e-6)); // screen pixels per unit of crop uv
  float alongPx = uv.x * px.x, downPx = uv.y * px.y;
  float cov = covered(f);
  float under = frontAt(f, 2.5);

  vec3 rgb = c.rgb;
  float a = c.a;
  float keep = 1.0;

  // past the crop
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) {
    vec4 t = textureLod(uTex, 1.0 - abs(1.0 - abs(uv)), 0.0); // mirrored back into the crop
    rgb = t.a > 0.0001 ? t.rgb / t.a : vec3(0.0);
    a = t.a;
    if (lifted) keep = 0.0;
  }

  // the light
  if (lifted) {
    rgb *= uShade;
    rgb = mix(rgb, vec3(1.0), rimFree * step(0.5, a) * 0.22); // the board's edge catches the lamps
    rgb = mix(rgb, uBoard * uShade, back);
  } else if (!front && uShadow > 0.001) {
    float below = max(f.y - uEdge, 0.0);
    rgb *= 1.0 - uShadow * under * mix(0.3, 1.0, exp(-below / 0.14));
  }

  if (uCut < 0.002) return vec4(rgb, a * keep);

  if (!front) {
    // the hidden paint
    float hid = smoothstep(0.88, 0.99, cov) * uCut; // wholly hidden only: where the plane in front is feathered, this one shows through
    rgb = mix(rgb, uWash, hid * 0.48);
    rgb = mix(rgb, uInk, hid * hatch * 0.92);
    return vec4(rgb, a);
  }

  // the cut: where the front plane's paint ends (its straight edges too once it is off its mark)
  if (uLayer > 0) {
    float cs = cutCase * edgeOn * uCut * 0.55, cc = cutCore * edgeOn * uCut * 0.95;
    rgb = mix(rgb, uWash, cs * (1.0 - cc));
    rgb = mix(rgb, uInk, cc);
    a = max(a, max(cs, cc));
  }
  if (lifted) rgb = mix(rgb, uInk, sheet * step(0.5, a) * uCut * 0.95);

  // the hinge, along the painted part of the top edge: dashes 9 px on and 5 off, an 8 px knuckle at each end
  float x0 = uSpan.x * px.x, x1 = uSpan.y * px.x;
  float dash = step(5.0, mod(alongPx - x0, 14.0)) * step(x0, alongPx) * step(alongPx, x1);
  float kd = min(abs(alongPx - x0 - 4.0), abs(alongPx - x1 + 4.0));
  float core = max(dash * (1.0 - smoothstep(1.0, 1.8, downPx)), step(kd, 4.0) * (1.0 - smoothstep(3.0, 3.8, downPx)));
  float casing = max(dash * (1.0 - smoothstep(2.6, 3.4, downPx)), step(kd, 5.5) * (1.0 - smoothstep(4.6, 5.4, downPx)));
  float hk = casing * uCut * 0.85, hc = core * uCut;
  rgb = mix(rgb, uWash, hk * (1.0 - hc));
  rgb = mix(rgb, uInk, hc);
  a = max(a, max(hk, hc));
  return vec4(rgb, a * keep);
}`;

// ── the covers: for each plane, where the planes in front of it hide it, as the scene hangs. Built here from the
// planes' own alphas (the same images the Diorama holds, from the shared cache) at 1024 wide, packed one plane to a
// channel, rather than from the 512-wide cover masks, which blur the edges and close the gaps in foliage: hatch there
// would mark paint you can see. A plane whose own life moves it is shrunk by how far it travels, so its hatch never
// peeps out from under it; the cranes cross half the sky and hide nothing for long, so they hide nothing here. ──

// how far a plane's own life carries its paint, in frame heights (diorama.js: the sway of its fx, its #shift)
const TRAVEL = { foliage: 0.0068, pines: 0.0018, "pines-snow": 0.0023, cypress: 0.003, flowers: 0.0025, float: 0.0075, planet: 0.004, cranes: Infinity };
const W = 1024;
const built = new Map(); // "<id>-<tier>" → Promise<{ cov: { texture }, span: [u0, u1] }>

function canvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

// plane L as a white silhouette on black, in the frame (w × h), shrunk by r px if it moves
function silhouette(img, L, w, h, r) {
  const shape = canvas(w, h);
  const x = shape.getContext("2d");
  x.drawImage(img, L.box[0] * w, L.box[1] * h, L.box[2] * w, L.box[3] * h);
  x.globalCompositeOperation = "source-in";
  x.fillStyle = "#fff";
  x.fillRect(0, 0, w, h);
  const out = canvas(w, h);
  const o = out.getContext("2d");
  o.fillStyle = "#000";
  o.fillRect(0, 0, w, h);
  o.drawImage(shape, 0, 0);
  if (r < 0.75) return out;
  // erode: the darkest of the shape shifted every way it can travel (covered whatever it is doing)
  const er = canvas(w, h);
  const e = er.getContext("2d");
  e.fillStyle = "#fff";
  e.fillRect(0, 0, w, h);
  e.globalCompositeOperation = "darken";
  for (let i = 0; i < 8; i++) {
    const t = (i / 8) * Math.PI * 2;
    e.drawImage(out, Math.cos(t) * r, Math.sin(t) * r);
  }
  return er;
}

// where along its top edge the front plane has paint (crop u): the topmost 4% of its paint (a board whose top rows are
// air, like the valley's branch, is hinged where its paint begins)
function spanOf(img) {
  const w = 256;
  const h = Math.max(8, Math.round((img.naturalHeight * w) / img.naturalWidth));
  const c = canvas(w, h);
  const x = c.getContext("2d", { willReadFrequently: true });
  x.drawImage(img, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data;
  const band = Math.max(2, Math.round(h * 0.04));
  let u0 = w, u1 = -1, top = -1;
  for (let y = 0; y < h && (top < 0 || y < top + band); y++)
    for (let i = 0; i < w; i++)
      if (d[(y * w + i) * 4 + 3] > 140) {
        if (top < 0) top = y;
        u0 = Math.min(u0, i);
        u1 = Math.max(u1, i);
      }
  return u1 < 0 ? [0, 1] : [u0 / w, (u1 + 1) / w];
}

/** A work's covers (packed: r, g, b = what hides planes 0, 1, 2) and the painted span of its front plane's top edge.
 *  Uses the planes the Diorama has loaded (preload shares its decoded images). Cached per work and tier. */
export function covers(id, { tier, base = "assets/scenes/" } = {}) {
  const key = `${id}-${tier}`;
  if (!built.has(key)) {
    const sc = SCENES[id];
    built.set(
      key,
      preload([id], { tier, base }).then((imgs) => {
        const n = sc.layers.length;
        const h = Math.round((W * sc.frame[1]) / sc.frame[0]);
        const still = (z) => TRAVEL[sc.layers[z].fx] !== Infinity;
        const sil = imgs.map((img, z) => (z && still(z) ? silhouette(img, sc.layers[z], W, h, (TRAVEL[sc.layers[z].fx] ?? 0) * h) : null));
        // what hides plane k: everything in front of it that stays put, front to back
        const acc = canvas(W, h);
        const a = acc.getContext("2d", { willReadFrequently: true });
        a.fillStyle = "#000";
        a.fillRect(0, 0, W, h);
        a.globalCompositeOperation = "lighten";
        const layers = [];
        for (let k = n - 2; k >= 0; k--) {
          if (sil[k + 1]) a.drawImage(sil[k + 1], 0, 0);
          layers[k] = a.getImageData(0, 0, W, h).data;
        }
        const out = canvas(W, h);
        const o = out.getContext("2d");
        const px = o.createImageData(W, h);
        const p = px.data;
        for (let i = 0; i < p.length; i += 4) {
          p[i] = layers[0]?.[i] ?? 0;
          p[i + 1] = layers[1]?.[i] ?? 0;
          p[i + 2] = layers[2]?.[i] ?? 0;
          p[i + 3] = 255; // opaque: the engine premultiplies on upload
        }
        o.putImageData(px, 0, 0);
        return { cov: { texture: out }, span: spanOf(imgs[n - 1]) };
      }),
    );
  }
  return built.get(key);
}

/** Nothing covers anything: bound until a work's covers are in. */
export const NONE = (() => {
  const c = canvas(1, 1);
  const x = c.getContext("2d");
  x.fillStyle = "#000";
  x.fillRect(0, 0, 1, 1);
  return { texture: c };
})();
