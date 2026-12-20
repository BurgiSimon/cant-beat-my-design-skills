import { hex, hexes, mix } from "./color.js";

// The four seasons the world can be painted in. Each is one day at a quarter past noon, with its sun, its sky and
// light, and the colours of everything that grows: the meadows and the forest, the orchards, the chestnut tree and
// every crop on the plain. The painters read the current season from S, which paintWorld() sets.
//
// Autumn is the default: late September, chestnut season, the plain at its richest.

const ramp = (stops, n) => {
  // n bands between colour stops [[t, "#hex"], …], t from 0 (zenith) to 1 (horizon)
  const out = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    let k = 0;
    while (k < stops.length - 2 && t > stops[k + 1][0]) k++;
    const [t0, c0] = stops[k];
    const [t1, c1] = stops[k + 1];
    out.push(mix(hex(c0), hex(c1), Math.max(0, Math.min(1, (t - t0) / (t1 - t0)))));
  }
  return out;
};

export const SEASONS = {
  spring: {
    key: "spring",
    name: "Spring",
    day: 115, // 25 April
    sun: { az: 150, alt: 55 },
    almanac: {
      when: "Late April · Week 17 · 12:15",
      short: "Late Apr",
      nuts: "bud",
      weather: "Showers west · Bise 0 · 14 °C",
    },
    sky: ramp([[0, "#3c78bd"], [0.3, "#4a86c8"], [0.62, "#80aedb"], [0.84, "#b2cfe6"], [1, "#d6e6ee"]], 16),
    haze: hex("#d4e3ea"),
    hazeK: 0.9,
    cloud: hexes(["#8f9cae", "#b3c0cf", "#d5dde6", "#eef2f5", "#ffffff"]),
    meadow: hexes(["#3c6a27", "#4b7f2e", "#5e9536", "#73aa41", "#8cc152", "#a6d066"]),
    pasture: hexes(["#5a8a3a", "#73a347", "#8cbc56"]),
    leaf: hexes(["#355a26", "#46742e", "#5d8f38", "#7aa846", "#98c05a", "#b4d276"]),
    gallery: hexes(["#33502a", "#466b33", "#5f8a3f", "#7aa44c"]),
    hedge: hex("#466b33"),
    forest: {
      low: hexes(["#3d5a2c", "#527239", "#688c43", "#7fa64e", "#97bd5a"]),
      // the beech still bare above the green: violet-brown twigs, warm where the sun is on them
      high: hexes(["#4e4048", "#5a4a52", "#6c5a5c", "#836e68", "#9a8478"]),
      buds: hexes(["#55504a", "#625b52", "#766a5c", "#8a7c66", "#a08f72"]),
      lime: hex("#b8cf7a"),
      conifer: hexes(["#1d3124", "#284232", "#34533e"]),
      greenUp: 750,
    },
    snow: false,
  },
  summer: {
    key: "summer",
    name: "Summer",
    day: 193, // 12 July
    sun: { az: 145, alt: 62 },
    almanac: {
      when: "Mid July · Week 28 · 12:15",
      short: "Mid July",
      nuts: "burr",
      weather: "Fog none · Bise 0 · 27 °C",
    },
    sky: ramp([[0, "#285fab"], [0.3, "#2f6db8"], [0.6, "#6c9ed0"], [0.82, "#afc8d9"], [1, "#dce4e2"]], 16),
    haze: hex("#d9e2e2"),
    hazeK: 1.4,
    cloud: hexes(["#8e9aab", "#aeb8c6", "#d2d9e2", "#eef1f4", "#ffffff"]),
    meadow: hexes(["#55692b", "#667c33", "#78903c", "#8aa247", "#9db45a", "#b2c46e"]),
    pasture: hexes(["#6b8236", "#84993f", "#9db152"]),
    leaf: hexes(["#1f3419", "#2a4521", "#365a28", "#4a7632", "#5f8c3c", "#7ca44c"]),
    gallery: hexes(["#243a1e", "#304c26", "#3f6230", "#527a3c"]),
    hedge: hex("#2f4b26"),
    forest: { low: hexes(["#263a21", "#30482a", "#3b5732", "#47663b", "#557545"]), conifer: hexes(["#1a2a1e", "#233829", "#2d4633"]) },
    snow: false,
  },
  autumn: {
    key: "autumn",
    name: "Autumn",
    day: 270, // 27 September
    sun: { az: 158, alt: 40 },
    almanac: {
      when: "Late September · Week 39 · 12:15",
      short: "Late Sept",
      nuts: "ripe",
      weather: "Fog none · Bise 0 · 15 °C",
    },
    sky: ramp([[0, "#2f63ab"], [0.28, "#3d73b8"], [0.6, "#77a5d2"], [0.84, "#b4cddc"], [1, "#dbe4e0"]], 16),
    haze: hex("#d8e1dd"),
    hazeK: 1,
    cloud: hexes(["#929eae", "#b6c1cd", "#d8dfe5", "#f1f2f0", "#fffdf6"]),
    meadow: hexes(["#3b6127", "#49732e", "#578435", "#6a983f", "#82aa4c", "#9abc5c"]),
    pasture: hexes(["#5a8336", "#6f9a42", "#88ae50"]),
    leaf: hexes(["#294020", "#365326", "#44672e", "#557d35", "#6b913d", "#87a446"]),
    gallery: hexes(["#3a4a22", "#566a2c", "#86883a", "#b8a446"]),
    hedge: hex("#4a5e2a"),
    forest: { low: hexes(["#2a3f25", "#364f2c", "#425f34", "#526f3e", "#62804a"]), rust: hexes(["#6a3a22", "#874a2a", "#a8572e", "#bd7040"]), gold: hexes(["#80622a", "#a17a32", "#c48b3a", "#d6a556"]), conifer: hexes(["#1c2d22", "#263d2c", "#314e37"]) },
    snow: false,
  },
  winter: {
    key: "winter",
    name: "Winter",
    day: 15, // 15 January
    sun: { az: 174, alt: 21 },
    almanac: {
      when: "Mid January · Week 3 · 12:15",
      short: "Mid Jan",
      nuts: "empty",
      weather: "Snow 3 cm · Bise 1 · −3 °C",
    },
    sky: ramp([[0, "#4f7cb2"], [0.3, "#5b86b8"], [0.62, "#93afcf"], [0.85, "#cbd3e2"], [1, "#e8e4ec"]], 16),
    haze: hex("#e2e2ea"),
    hazeK: 0.8,
    cloud: hexes(["#9da6b8", "#bcc3d1", "#d7dce6", "#eceef3", "#fbfbfd"]),
    meadow: hexes(["#8e9fbc", "#aebcd3", "#c8d4e6", "#dde5ef", "#eef1f5", "#f8fafc"]),
    pasture: hexes(["#c8d4e6", "#dde5ef", "#eef1f5"]),
    leaf: hexes(["#4e443e", "#5e534b", "#6e625a", "#857868", "#9a8c7a", "#b0a290"]),
    gallery: hexes(["#4a4038", "#5d5148", "#716459", "#8a7c70"]),
    hedge: hex("#5a4a3e"),
    forest: { low: hexes(["#4a4248", "#585056", "#665d63", "#746a6e", "#83797c"]), conifer: hexes(["#1c2a20", "#243828", "#2e4234"]), snowLine: 720 },
    snow: true,
  },
};

SEASONS.default = SEASONS.autumn;

/** The season the painters are working in. */
export let S = SEASONS.autumn;

export function setSeason(key) {
  S = SEASONS[key] && key !== "default" ? SEASONS[key] : SEASONS.autumn;
  return S;
}

/** Distance haze, 0 … ~0.6, for a thing d metres away. */
export const hazeAt = (d) => Math.min(0.62, Math.max(0, (d - 250) / 9000) ** 0.8 * 0.9 * S.hazeK);
