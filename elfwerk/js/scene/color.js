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

export function mix(a, b, t) {
  const u = 1 - t;
  return pack(
    Math.round(red(a) * u + red(b) * t),
    Math.round(green(a) * u + green(b) * t),
    Math.round(blue(a) * u + blue(b) * t),
    Math.round(alpha(a) * u + alpha(b) * t)
  );
}

/** Lighten (t > 0) towards a warm light, or darken (t < 0) towards a cool shadow: shadows in this scene lean blue,
 *  light leans to the late-afternoon sun. */
const LIGHT = hex("#fff3dc");
const SHADOW = hex("#1d2440");
export const shade = (c, t) => (t >= 0 ? mix(c, LIGHT, t) : mix(c, SHADOW, -t));

export const toCss = (c) => `rgb(${red(c)} ${green(c)} ${blue(c)})`;

// ── The palette. One late summer afternoon over the Aare: the sun low in the south-west, behind the drone's left
// shoulder, so south faces are lit warm, west faces lit full, east faces in a blue shade.
export const P = {
  // sky, zenith to horizon
  sky: ["#24509a", "#2b5ba5", "#3366b0", "#3c72ba", "#467fc4", "#528ccc", "#6099d3", "#70a7da", "#83b4df", "#98c2e3", "#afd0e6", "#c6dde6", "#dbe5e2", "#ebe8d8"].map(hex),
  cloudLit: hex("#fffaf0"),
  cloud: hex("#f1f2f2"),
  cloudMid: hex("#d9e2ec"),
  cloudShade: hex("#b8c8db"),
  cloudDeep: hex("#9fb3cc"),

  // the Jura
  juraFar: hex("#9db4cd"),
  juraFarShade: hex("#8ea7c3"),
  jura: hex("#6e8eab"),
  juraLit: hex("#82a1bb"),
  juraShade: hex("#5f7f9e"),
  juraDeep: hex("#537291"),
  juraRock: hex("#b9c8d5"),
  juraRockShade: hex("#a0b3c4"),
  juraFoot: hex("#5b7d8e"),
  juraFootDark: hex("#4f7083"),

  // the plain and suburbs
  haze: hex("#c9d8e2"),
  field: hex("#8fae7c"),
  fieldLit: hex("#a8bf86"),
  fieldGold: hex("#c1c28a"),
  fieldDark: hex("#6f9471"),
  treeFar: hex("#557f6e"),
  treeFarLit: hex("#6c9478"),

  // trees in town
  leafDeep: hex("#2f5a3f"),
  leafDark: hex("#3d6b45"),
  leaf: hex("#4f7f4c"),
  leafLit: hex("#6e9a55"),
  leafSun: hex("#97b867"),
  trunk: hex("#5a4636"),

  // roofs
  tile: hex("#a8503a"),
  tileLit: hex("#bf6448"),
  tileSun: hex("#d17a58"),
  tileDark: hex("#8a3f30"),
  tileDeep: hex("#6c3027"),
  tileOld: hex("#94583f"),
  tileOldLit: hex("#a96a4b"),
  slate: hex("#5c6576"),
  slateLit: hex("#737d8e"),
  slateDark: hex("#474f5f"),

  // stone and walls
  stone: hex("#ddd6c6"),
  stoneLit: hex("#ece6d8"),
  stoneSun: hex("#f7f2e6"),
  stoneShade: hex("#bdb5a5"),
  stoneDark: hex("#9a9384"),
  stoneDeep: hex("#7b7568"),
  wallWater: hex("#8c8778"),

  // facades
  facades: ["#efe2c6", "#e8cf9f", "#f1dfa4", "#ebbfa3", "#f4efe4", "#d7d9c2", "#ecc9bf", "#e5d4b8", "#dcc7a3", "#f0e7d2"].map(hex),
  window: hex("#2f3446"),
  windowSky: hex("#6f88a6"),
  windowLit: hex("#f6d58c"),
  shutters: ["#4e7a5b", "#5b8466", "#9c4a3b", "#7d8486", "#4b6c7a"].map(hex),

  // copper and gold
  copper: hex("#5f9e8a"),
  copperLit: hex("#7fbaa3"),
  copperSun: hex("#a6d3bf"),
  copperDark: hex("#467d6d"),
  copperDeep: hex("#335f55"),
  gold: hex("#e9c35b"),
  goldDark: hex("#b38a33"),

  // the Aare
  aareDeep: hex("#1d5059"),
  aare: hex("#2a6a6c"),
  aareMid: hex("#357d78"),
  aareLight: hex("#4b9488"),
  aareSky: hex("#7fb7c0"),
  aareGlint: hex("#d8f1e6"),
  aareFoam: hex("#b9e1d6"),

  // people, boats, flags
  white: hex("#fbf8f1"),
  ink: hex("#1f2433"),
  flagRed: hex("#d63a2f"),
};
