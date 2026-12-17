// The plate recipes as the bath sees them, for the page's own overlays (the rake in III, the ghost needle in IV) and
// for the cards that count a plate's drops by colour (II's order of throwing).
// They come from the engine's plates module when it is there (the exact ops, at the tray's aspect); otherwise from
// the constants in SPEC 5.9, so the overlays still ride with the scroll in no-GL.
const OP_COMB = 4;
const OP_STROKE = 7;
const cache = new Map();

// the import is shared, not its result: every caller waits for the one import (the rake, the ghost needle, the
// docket's roles and II's counts all ask at once while the page starts), and none is handed null while it is on its way
let modP = null;
const load = () =>
  (modP ??= import("../bath/plates.js").then((m) => (typeof m.buildPlate === "function" ? m : null)).catch(() => null));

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

// the ops of one kind for a plate, in tray units (x 0..aspect, y 0..1 down the tray). opts (optional): the tray's
// height in CSS px (px) and the engine's tier, so the recipe is built as engine.js builds it (its op budget and
// stone size follow them); without them, a desktop tray at the high tier
export async function recipeOps(id, aspect, type, { px = 0, tier = "high" } = {}) {
  const t = tier === "low" || tier === "medium" ? tier : "high";
  const key = `${id}:${aspect.toFixed(3)}:${Math.round(px)}:${t}`;
  if (!cache.has(key)) {
    if (cache.size > 24) cache.clear(); // (a window dragged through many sizes keeps only the recent ones)
    // (the promise is cached, so callers that ask at once share one build)
    cache.set(key, load().then((m) => {
      let ops = null;
      try {
        const budget = typeof m?.budgetFor === "function" ? m.budgetFor(t) : 120;
        ops = m ? m.buildPlate(id, aspect, { budget, tier: t, px: px > 0 ? px : 0 }).ops : null;
      } catch {
        ops = null;
      }
      return ops && ops.length ? ops : fallback(id, aspect);
    }));
  }
  return (await cache.get(key)).filter((o) => o.type === type && !o.clock);
}
export const OP = { COMB: OP_COMB, STROKE: OP_STROKE };

// A plate's drops by pigment, as the bath throws them on this tray: the engine's own recipe, built as engine.js builds
// it (the tray's aspect and height in CSS px, the tier's op budget), each sprinkle's landed cells and each drop
// tallied by its colour. So a card that counts a plate's colours adds up to the live DROPS counter once the plate is
// thrown, on a phone's narrow tray as on a desktop's. → { total, byPigment: Map(house index → drops) }, or null
// without the plates module (or with a recipe it cannot read).
let opsMod = null;
async function loadOps() {
  if (opsMod) return opsMod;
  try {
    opsMod = await import("../bath/ops.js");
    if (typeof opsMod.sprinkleSlot !== "function" || !opsMod.OP) opsMod = null;
  } catch {
    opsMod = null;
  }
  return opsMod;
}
export async function plateDrops(id, tray, tier = "high") {
  const m = await load();
  const o = m ? await loadOps() : null;
  if (!m || !o || !(tray?.w > 0) || !(tray?.h > 0)) return null;
  try {
    const budget = typeof m.budgetFor === "function" ? m.budgetFor(tier) : 120;
    const r = m.buildPlate(id, tray.w / tray.h, { budget, tier, px: tray.h });
    const A = Math.max(0.3, tray.w / tray.h);
    const pal = r.palette || [];
    const byPigment = new Map();
    const add = (pig, n) => n > 0 && byPigment.set(pig, (byPigment.get(pig) || 0) + n);
    let total = 0;
    for (const op of r.ops) {
      if (op.type === o.OP.SPRINKLE) {
        // the cells that throw a drop, as plates.js sprinkleCount walks them, split by the colour each one throws
        const per = new Map();
        let n = 0;
        const x1 = Math.ceil(A / op.cell);
        const y1 = Math.ceil(1 / op.cell);
        for (let j = 0; j < y1; j++) for (let i = 0; i < x1; i++) {
          const s = o.sprinkleSlot(op, i, j);
          if (s === o.NONE) continue;
          per.set(s, (per.get(s) || 0) + 1);
          n++;
        }
        // the engine counts the sprinkle by its own op.count: should the two ever differ, the split keeps its shares
        const want = Number.isFinite(op.count) ? op.count : n;
        let left = want;
        const slots = [...per.entries()];
        slots.forEach(([s, k], i) => {
          const share = i === slots.length - 1 ? left : Math.round((k * want) / Math.max(1, n));
          left -= share;
          add(pal[s] ?? s, share);
        });
        total += want;
      } else if (op.type === o.OP.DROP) {
        add(pal[op.slot] ?? op.slot, 1);
        total++;
      } else if (op.type === o.OP.CLEAR) {
        add("clear", 1);
        total++;
      }
    }
    return { total, byPigment };
  } catch {
    return null;
  }
}

// the finale's colour roles (plates.js finaleRoles) once the plates module is in, or null without it
export async function finaleRoles() {
  const m = await load();
  return typeof m?.finaleRoles === "function" ? m.finaleRoles : null;
}

// The finale's deal, as plates.js buildFinale makes it: which chosen pigments each of the base plate's colour slots
// takes. Its layers are the base recipe's own (built as buildFinale builds it: the tray's aspect and height, the
// tier, the band between the order's cards and the scale): the ground first, where it has one, then each slot in the
// order it is first thrown (a stone's spirit eyes are no layer); finaleRoles deals the pigments over them, and on a
// stone Bone thrown between the first and the last colour goes to the eyes, and the ground takes the veins' colour.
// So the docket can say what each colour draws on this plate, from the recipe the bath throws. Resolves to
// deal(base, pigments (house indices, in throwing order), { aspect, px, tier, safe ([x0, x1] tray units), scale })
// → { bySlot: Map(base slot → [index into pigments]), ground: slot | null, eyes: [index], throws: Map(base slot →
// [t0 of each of its drops that the budget kept, in order]) } | null; or null without the plates module. (throws
// says which parts survive: on a small budget the smallest drops, a hatip's heart dot or a tulip's stem, are cut.)
export async function finaleDealer() {
  const m = await load();
  const o = m ? await loadOps() : null;
  if (!m || !o || typeof m.finaleRoles !== "function" || !Array.isArray(m.PLATES)) return null;
  const BONE = 0;
  const layers = new Map();
  function layersOf(base, aspect, { px = 0, tier = "high", safe = null, scale = 1 } = {}) {
    const t = tier === "low" || tier === "medium" ? tier : "high";
    const k = Math.max(0.5, +scale || 1);
    const band = safe || (aspect >= 1 ? [aspect * 0.49, aspect * 0.66] : null);
    const key = `${base}:${aspect.toFixed(3)}:${Math.round(px)}:${t}:${k}:${band ? band.map((v) => v.toFixed(2)).join() : "-"}`;
    if (!layers.has(key)) {
      if (layers.size > 24) layers.clear();
      let v = null;
      try {
        const budget = typeof m.budgetFor === "function" ? m.budgetFor(t) : 120;
        const src = m.buildPlate(base, aspect / k, { budget, tier: t, px, safe: band && [band[0] / k, band[1] / k], height: 1 / k, finale: true });
        const ls = [], throws = new Map();
        if (src.ground !== o.CLEAR) ls.push(src.ground);
        for (const op of src.ops) {
          if (op.type === o.OP.DROP && !op.eye) {
            if (!ls.includes(op.slot)) ls.push(op.slot);
            throws.set(op.slot, [...(throws.get(op.slot) || []), op.t0]);
          }
          if (op.type === o.OP.SPRINKLE) for (const sl of op.slots) if (sl !== o.NONE && !ls.includes(sl)) ls.push(sl);
        }
        v = { slots: ls, clear: src.ground === o.CLEAR, throws };
      } catch {
        v = null;
      }
      layers.set(key, v);
    }
    return layers.get(key);
  }
  return (base, pigments, opts = {}) => {
    const L = layersOf(base, opts.aspect > 0 ? opts.aspect : 1.6, opts);
    if (!L || !L.slots.length || !pigments.length) return null;
    const key = m.PLATES[base]?.key;
    const stone = key === "cover" || key === "throw";
    const pig = pigments.slice(0, 7);
    const roleIx = pig.map((_, i) => i).filter((i) => !(stone && pig[i] === BONE && i > 0 && i < pig.length - 1));
    const hidden = stone && !L.clear && L.slots.length > 1;
    const dealt = m.finaleRoles(roleIx.length, Math.max(1, L.slots.length - (hidden ? 1 : 0))).map((g) => g.map((j) => roleIx[j]));
    const groups = hidden ? [dealt[0], ...dealt] : dealt;
    return {
      bySlot: new Map(L.slots.map((s, i) => [s, [...new Set(groups[i] || [])]])),
      ground: L.clear ? null : L.slots[0],
      eyes: pig.map((_, i) => i).filter((i) => !roleIx.includes(i)),
      throws: new Map([...L.throws].map(([s, ts]) => [s, ts.slice()])),
    };
  };
}
