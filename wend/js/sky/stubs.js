// Wend — stubs (foundation; read-only). Every leg renders its planes (and its type plane, if its layout has one) at
// rest; every seam is a cross-fade; every documented param exists and is ignored. js/legs/<leg>.js and
// js/seams/<seam>.js re-export these until their owners replace them.

// the documented cross-owner params (defaults = the leg's own rest)
export const PARAMS = {
  valley: { altitude: 0, tilt: 0 },
  astronaut: { emerge: 1 },
  rome: {},
  fuji: {},
  verdigris: { descend: 0 },
  arch: {},
  figure: {},
  dawn: {},
};

// the seams: id → [from leg, to leg]
export const SEAMS = {
  white: ["valley", "astronaut"],
  obscura: ["astronaut", "rome"],
  skein: ["rome", "fuji"],
  whip: ["fuji", "verdigris"],
  groundrush: ["verdigris", "arch"],
  nightfall: ["arch", "figure"],
  blind: ["figure", "dawn"],
};

export function stubLeg(id) {
  return {
    id,
    planes: null,                       // null: every plane legs.json lists for this leg
    extras: [],
    params: { ...(PARAMS[id] || {}) },
    lite: false,
    stub: true,
    build(ctx) { ctx.buildRest(id); },
    layout(ctx) {},
    update(ctx, p, info) {},
    dispose(ctx) {},
  };
}

// the reference for the seam dialect: GLSL ES 3.00, texture(), uv 0..1 y up, premultiplied rgba out
export const CROSSFADE = /* glsl */ `
vec4 seam(vec2 uv) {
  return mix(texture(tFrom, uv), texture(tTo, uv), smoothstep(0.0, 1.0, uS));
}`;

export function stubSeam(id) {
  const [from, to] = SEAMS[id] || [null, null];
  return {
    id, from, to,
    uniforms: {},
    fragment: CROSSFADE,
    stub: true,
    build(ctx) {},
    update(ctx, s, info) {},
  };
}
