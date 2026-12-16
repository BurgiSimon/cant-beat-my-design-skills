// The plate recipes as the bath sees them, for the page's own overlays (the rake in III, the ghost needle in IV).
// They come from the engine's plates module when it is there (the exact ops, at the tray's aspect); otherwise from
// the constants in SPEC 5.9, so the overlays still ride with the scroll in no-GL.
const OP_COMB = 4;
const OP_STROKE = 7;
let mod = null;
let tried = false;
const cache = new Map();

async function load() {
  if (tried) return mod;
  tried = true;
  try {
    mod = await import("../bath/plates.js");
    if (typeof mod.buildPlate !== "function") mod = null;
  } catch {
    mod = null;
  }
  return mod;
}

// SPEC fallbacks: Pl. III's two passes (gelgit across, nonpareil down)
const tipW = (alpha, alt, lambda, pitch) => Math.max(0.08, 1.5 * alpha * (alt ? 1 : 1 + lambda / (pitch + lambda)));
function fallback(id, A) {
  if (id === 3) {
    return [
      { type: OP_COMB, x: -0.05, y: 0.013, phi: 0, alpha: 0.1, lambda: 0.025, pitch: 0.06, alternate: 1, tip: 1, len: A + 0.1, tipW: tipW(0.1, 1, 0.025, 0.06), t0: 0.1, dur: 0.6 },
      { type: OP_COMB, x: 0.004, y: -0.05, phi: Math.PI / 2, alpha: 0.035, lambda: 0.0045, pitch: 0.011, alternate: 0, tip: 1, len: 1.1, tipW: tipW(0.035, 0, 0.0045, 0.011), t0: 0.8, dur: 0.6 },
    ];
  }
  if (id === 4) {
    // two tulips, each: a pull down through the centre, two petal tips, a stem and a leaf
    const s = A < 1 ? 0.8 : 1;
    const R = 0.085 * s;
    const tul = A < 1 ? [[A * 0.46, 0.25], [A * 0.5, 0.6]] : [[A * 0.24, 0.38], [A * 0.44, 0.54]];
    const ops = [];
    tul.forEach(([x, y], i) => {
      const t = 0.5 + i * 0.27;
      ops.push({ type: OP_STROKE, ax: x, ay: y - R * 1.1, bx: x, by: y + R * 0.95, t0: t + 0.08, dur: 0.07 });
      ops.push({ type: OP_STROKE, ax: x - R * 0.52, ay: y - R * 0.05, bx: x - R * 0.62, by: y - R * 0.9, t0: t + 0.15, dur: 0.04 });
      ops.push({ type: OP_STROKE, ax: x + R * 0.52, ay: y - R * 0.05, bx: x + R * 0.62, by: y - R * 0.9, t0: t + 0.18, dur: 0.04 });
      ops.push({ type: OP_STROKE, ax: x, ay: y + R * 1.2, bx: x + R * 0.12, by: y + R * 3.1, t0: t + 0.2, dur: 0.04 });
      ops.push({ type: OP_STROKE, ax: x + R * 0.3, ay: y + R * 2.2, bx: x + R * 1.25, by: y + R * 1.35, t0: t + 0.22, dur: 0.04 });
    });
    return ops;
  }
  return [];
}

// the ops of one kind for a plate, in tray units (x 0..aspect, y 0..1 down the tray)
export async function recipeOps(id, aspect, type) {
  const key = `${id}:${aspect.toFixed(3)}`;
  if (!cache.has(key)) {
    const m = await load();
    let ops = null;
    try {
      ops = m ? m.buildPlate(id, aspect).ops : null;
    } catch {
      ops = null;
    }
    cache.set(key, ops && ops.length ? ops : fallback(id, aspect));
  }
  return cache.get(key).filter((o) => o.type === type && !o.clock);
}
export const OP = { COMB: OP_COMB, STROKE: OP_STROKE };

// the finale's colour roles (plates.js finaleRoles) once the plates module is in, or null without it
export async function finaleRoles() {
  const m = await load();
  return typeof m?.finaleRoles === "function" ? m.finaleRoles : null;
}
