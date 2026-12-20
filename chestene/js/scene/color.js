// Colours are packed into one Uint32 per pixel, in the byte order ImageData uses on little-endian machines
// (0xAABBGGRR), so a Layer can hand its buffer straight to putImageData.

export const pack = (r, g, b, a = 255) => ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;
export const red = (c) => c & 255;
export const green = (c) => (c >>> 8) & 255;
export const blue = (c) => (c >>> 16) & 255;
export const alpha = (c) => c >>> 24;

export function hex(h) {
  const n = parseInt(h.slice(1), 16);
  return pack((n >> 16) & 255, (n >> 8) & 255, n & 255);
}

export const hexes = (list) => list.map(hex);

export function mix(a, b, t) {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const u = 1 - t;
  return pack(
    Math.round(red(a) * u + red(b) * t),
    Math.round(green(a) * u + green(b) * t),
    Math.round(blue(a) * u + blue(b) * t),
    Math.round(alpha(a) * u + alpha(b) * t)
  );
}

/** Lighten (t > 0) towards a warm light, or darken (t < 0) towards a cool shadow. */
const LIGHT = hex("#fff6e2");
const SHADOW = hex("#232a3c");
export const shade = (c, t) => (t >= 0 ? mix(c, LIGHT, t) : mix(c, SHADOW, -t));

/** Scale a colour's saturation by s (0 grey, 1 unchanged), keeping its brightness. */
export function saturate(c, s) {
  const r = red(c);
  const g = green(c);
  const b = blue(c);
  const l = r * 0.3 + g * 0.59 + b * 0.11;
  const f = (v) => Math.max(0, Math.min(255, Math.round(l + (v - l) * s)));
  return pack(f(r), f(g), f(b), alpha(c));
}

export const toCss = (c) => `rgb(${red(c)} ${green(c)} ${blue(c)})`;

// ── The building palette: what does not change with the seasons. The scene's light comes from the south-south-east,
// behind the drone's left shoulder, so every front that faces the camera is lit, left flanks catch the sun and right
// flanks stand in a cool shade.
export const P = {
  // plaster: white farmhouse fronts, cream and pale ochre
  white: hexes(["#8f897c", "#b7b0a1", "#d8d1c0", "#ebe5d6", "#f7f3ea"]),
  cream: hexes(["#8e8269", "#b5a684", "#d6c7a2", "#e9dcb9", "#f5ecd1"]),
  ochre: hexes(["#8c7652", "#b09a6c", "#cfb88a", "#e2cfa0", "#efe1b9"]),
  rose: hexes(["#94594a", "#b9786a", "#d6927e", "#e5a08a", "#f0b8a2"]),

  // tiles: terracotta, red-brown, and weathered brown with moss
  terracotta: hexes(["#5e281e", "#7e3527", "#9c4632", "#b5513a", "#c9684c"]),
  redbrown: hexes(["#4c261d", "#673426", "#7f4231", "#8c4a32", "#a2614a"]),
  mossbrown: hexes(["#3f2c25", "#57403a", "#6b4f45", "#7a5446", "#8e6b5a"]),
  darkbrown: hexes(["#2b1c15", "#3b281f", "#4a3226", "#5a3a2a", "#6d4a37"]),
  orange: hexes(["#6b2a1a", "#8f3a22", "#b04a2a", "#c4552f", "#d86e46"]),
  fibre: hexes(["#6f7270", "#878a87", "#9da09c", "#b2b4af", "#c6c7c1"]),

  // barn boarding, from the shade to the sun
  wood: hexes(["#2f1f16", "#432c1f", "#57392a", "#6b4a33", "#82603f"]),
  woodGrey: hexes(["#3b342e", "#4f463d", "#655a4e", "#7a6e5f", "#918471"]),

  // the church: butter-yellow render, white trim, verdigris and gold
  butter: hexes(["#8c7a45", "#b39f5e", "#d3bd74", "#e8d48a", "#f4e4a6"]),
  trim: hexes(["#a8a292", "#c9c3b2", "#e3dece", "#f3efe3", "#fbf7ec"]),
  verdigris: hexes(["#2f5446", "#44705e", "#5e8f7a", "#8db8a0", "#b4d6c1"]),
  copperDark: hexes(["#2a3430", "#38443f", "#4a5a50", "#5e6f63"]),
  gold: hex("#e9c35b"),
  goldDark: hex("#b38a33"),
  shingle: hexes(["#5e2117", "#7c2d20", "#96392a", "#a8432e", "#bd5a40"]),
  diamond: hex("#d9a440"),

  // stone: limestone troughs, walls, the bridges
  stone: hexes(["#6f6b62", "#8e897e", "#aca69a", "#c6c0b3", "#ddd8cc"]),

  // glass and openings
  glass: hex("#2c3242"),
  glassSky: hex("#7690ad"),
  glassWarm: hex("#ffd27a"),
  glassWarmLit: hex("#fff0c0"),
  door: hex("#5a3a24"),
  doorDark: hex("#3d2618"),

  // shutters
  shutterGreen: hexes(["#2b4a33", "#3f6b4a", "#5a8a62"]),
  shutterRed: hexes(["#6e231c", "#9c3a2e", "#b8574a"]),
  shutterBrown: hexes(["#3e2a1c", "#6a4a34", "#87654a"]),

  // asphalt and gravel
  road: hexes(["#5d5e5c", "#76777a", "#8b8d8e", "#9fa1a0", "#b9bbb8"]),
  gravel: hexes(["#8d8370", "#b0a68e", "#c8bfa6", "#d8cfb6", "#e6dfc9"]),
  track: hex("#d9cba6"),

  // solar panels
  solar: hexes(["#1d2633", "#2f3c4a", "#4a5e74", "#8aa2bc"]),

  // people, flags, cows
  ink: hex("#2e1e16"),
  cream0: hex("#f6efdf"),
  flagRed: hex("#d63a2f"),
  flagWhite: hex("#fbf8f1"),
  cowRed: hex("#a2502e"),
  cowRedDark: hex("#7c3a22"),
  cowWhite: hex("#f3eee4"),

  // snow, for the winter's roofs and fields
  snow: hexes(["#9aa9c2", "#bfcbde", "#d6dfeb", "#eaeff5", "#f8fafc"]),
};
