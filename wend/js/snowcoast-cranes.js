// Wend: the Snow Coast's cranes, shared by the fuji leg (the eight painted ones, overtaking us along the handscroll)
// and the skein seam (the long V that brings the print in).
//
// The cranes are the seven sprites cut from the painting's crane plane (legs.json fuji.sprites; sprite 3 is two cranes
// that touch). They face left, which is the way the ship is going, so they are never mirrored.
//
// They beat as they travel: a flipbook of the painted poses (up, level, down, level) that turns one page for every
// PAGE px of flight (in the atlas's own L px, so the rhythm is the same at every size). No clock: when the scroll
// stops, every crane holds the pose it has reached. A crane is placed by its beak, so its head flies a clean line
// while the drawing behind it changes.
import { hash } from "./core.js";

export const ATLAS = "sprites/cranes-{tier}.webp";
export const PAGE = 50;

// each sprite's beak, in L px inside its atlas rect (measured from the alpha: the leftmost painted pixel)
const BEAK = [[8, 45.5], [8, 26.5], [8, 19.5], [8, 41], [8, 37], [8, 44.5], [8, 53]];
// sprite 3 is a pair: its leader (pose up) is drawn by the pair's own beak; the second crane (pose down) has its
// beak here, inside the same rect. Once they fly, each is a crane of its own.
export const PAIR_SECOND = [58, 44];

// three flipbooks of four pages: up → level → down → level
export const BOOKS = [[6, 4, 2, 1], [0, 1, 2, 4], [5, 4, 2, 1]];

// one instance per crane: the atlas rect is in b (uv, y up), its alpha in a.x and a wash toward the paper in a.y
// (the skein's cranes are a touch lighter as they come out of the oil painting's warm light)
export const CRANE = /* glsl */ `
vec4 shade(vec2 uv, vec4 a, vec4 b) {
  vec4 c = texture(map, b.xy + uv * b.zw);
  c.rgb = mix(c.rgb, vec3(0.945, 0.929, 0.878) * c.a, a.y);
  return c * a.x;
}`;

// the uv rect of sprite i (the S atlas is the L one scaled, so the same uv serves both tiers)
export function uvOf(d, i) {
  const [AW, AH] = d.atlas.px.l, [x, y, w, h] = d.sprites[i].rect;
  return [x / AW, 1 - (y + h) / AH, w / AW, h / AH];
}

// the sprite a crane shows: book `b` at page `phase + floor(dist / PAGE)` (dist in L px flown)
export const pageOf = (book, phase, dist) => BOOKS[book][(((phase + Math.floor(dist / PAGE)) % 4) + 4) % 4];

// draws sprite i with its beak at (bx, by) CSS px, k CSS px per L px; beak overrides the sprite's own
export function putCrane(inst, n, d, i, bx, by, k, alpha = 1, wash = 0, beak = BEAK[i]) {
  const [, , w, h] = d.sprites[i].rect;
  inst.set(n, [bx - beak[0] * k, by - beak[1] * k, w * k, h * k], [alpha, wash, 0, 0], uvOf(d, i));
}

// the beak of sprite i at its painted place (frame uv), as a point on screen
export function paintedBeak(L, d, i, beak = BEAK[i]) {
  const [u, v] = d.sprites[i].box;
  const [x, y] = L.toScreen(u, v);
  return [x + beak[0] * L.scale, y + beak[1] * L.scale];
}

// the skein: n cranes in a long, shallow V whose point leads left. Each: its arm (−1 upper, 0 the point, 1 lower),
// its place back along the arm (0..1), a small offset off the line, a size (0.8–1.3), a flipbook and a page.
export function skein(n) {
  const out = [{ arm: 0, r: 0, off: 0, lag: 0, k: 1.15, book: 0, phase: 0 }];
  const upper = Math.floor((n - 1) / 2), lower = n - 1 - upper;   // the lower arm one crane longer, as skeins are
  for (const [arm, m] of [[-1, upper], [1, lower]]) {
    for (let j = 1; j <= m; j++) {
      const s = arm * 31 + j * 7.7;
      out.push({
        arm, r: j / Math.max(upper, lower),
        off: (hash(s + 0.13) - 0.5) * 0.9,          // across the line, in crane heights
        lag: (hash(s + 0.71) - 0.5) * 0.5,          // along it, in crane lengths
        k: 0.8 + 0.5 * hash(s + 0.37),
        book: Math.floor(hash(s + 0.53) * 3),
        phase: Math.floor(hash(s + 0.91) * 4),
      });
    }
  }
  return out;
}
