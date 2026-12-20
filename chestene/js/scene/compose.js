import { Layer } from "./layer.js";

// Put the painted layers back together into one picture, back to front:
//
//   sky      the bare sky, then each cloud sprite at its place
//   land     everything from the Alps to the fields under the drone, transparent where the sky shows
//   fog      low mist along the village's foot (an overlay the weather can bring; there is none this afternoon)
//   life     the players, walkers, a tractor, cars, smoke and birds, each hidden behind whatever stands nearer
//   tower    the top of the church tower, a sprite of its own so it can sway when the bell rings
//   crown    the chestnut's crown, a sprite of its own so it can be shaken
//
// The stage will call this on every frame once the scene moves; for now it runs once.

export function compose(world, out = new Layer(world.land.w, world.land.h), t = 0) {
  const { sky, clouds, land, fog, tower, crown, life } = world;
  out.d.set(sky.d);
  for (const c of clouds) out.draw(c.L, Math.round(c.x + c.speed * t), c.y);
  out.draw(land);
  if (fog && world.weather && world.weather.fog > 0) veil(out, fog); // painted, kept for the weather; off by default
  if (life) drawLife(out, land, life, t);
  out.draw(tower.L, tower.x, tower.y);
  out.draw(crown.L, crown.x, crown.y);
  return out;
}

/** Lay a translucent layer over the picture: its alpha says how much of it shows. */
function veil(out, layer) {
  const o = out.d;
  const v = layer.d;
  for (let i = 0; i < v.length; i++) {
    const c = v[i];
    const a = c >>> 24;
    if (a === 0) continue;
    const t = a / 255;
    const u = 1 - t;
    const b = o[i];
    const r = (b & 255) * u + (c & 255) * t;
    const g = ((b >>> 8) & 255) * u + ((c >>> 8) & 255) * t;
    const bl = ((b >>> 16) & 255) * u + ((c >>> 16) & 255) * t;
    o[i] = ((255 << 24) | (Math.round(bl) << 16) | (Math.round(g) << 8) | Math.round(r)) >>> 0;
  }
}

/** Each sprite is a list of [dx, dy, colour] at a place and a distance; nearer things already in the land hide it. */
function drawLife(out, land, life, t) {
  const depth = land.g.depth;
  const W = out.w;
  for (const thing of life) {
    const { x, y, d, px } = thing.at ? thing.at(t) : thing;
    for (const [dx, dy, c] of px) {
      const X = Math.round(x + dx);
      const Y = Math.round(y + dy);
      if (X < 0 || Y < 0 || X >= W || Y >= out.h) continue;
      const i = Y * W + X;
      const behind = depth[i];
      if (behind !== 0 && behind < d) continue;
      out.d[i] = c;
    }
  }
}
