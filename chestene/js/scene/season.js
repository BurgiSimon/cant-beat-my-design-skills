import { hex, hexes, mix } from "./color.js";

// The four seasons the world can be painted in. Each is one afternoon, with its sun low between the south-west and the
// west (on the right of the view; see light.js), its sky and light, and the colours of everything that grows: the
// meadows and the forest, the orchards, the chestnut tree, the crops and the pitch. The painters read the current
// season from S, which paintWorld() sets. sun.az and sun.alt are the sun's bearing and height in degrees; light is
// the colour the sun lends what it falls on, shadow the colour of the sky in the shade.
//
// Autumn is the default: late September, chestnut season, the light long and golden.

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
    sun: { az: 253, alt: 33 },
    light: hex("#fff2d4"),
    shadow: hex("#3c4a6e"),
    almanac: {
      when: "Late April · Week 17 · 17:10",
      night: "Late April · Week 17 · 21:40", // the same day, after dark (scene/night.js)
      short: "Late Apr",
      nuts: "bud",
      weather: "Showers east · Bise 0 · 16 °C",
      de: { when: "Ende April · KW 17 · 17:10", night: "Ende April · KW 17 · 21:40", short: "Ende Apr", weather: "Schauer im Osten · Bise 0 · 16 °C" }, // the German page's lines
    },
    sky: ramp([[0, "#3c78bd"], [0.3, "#4a86c8"], [0.62, "#80aedb"], [0.84, "#b2cfe6"], [1, "#d6e6ee"]], 16),
    glow: hex("#fbecc8"), // the sky towards the sun, low on the right
    haze: hex("#d4e3ea"),
    hazeK: 0.9,
    cloud: hexes(["#8f9cae", "#b3c0cf", "#d5dde6", "#eef2f5", "#ffffff"]),
    meadow: hexes(["#3c6a27", "#4b7f2e", "#5e9536", "#73aa41", "#8cc152", "#a6d066"]),
    leaf: hexes(["#355a26", "#46742e", "#5d8f38", "#7aa846", "#98c05a", "#b4d276"]),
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
    sun: { az: 265, alt: 35 },
    light: hex("#fff4d8"),
    shadow: hex("#3e4c6c"),
    almanac: {
      when: "Mid July · Week 28 · 17:40",
      night: "Mid July · Week 28 · 22:30", // the same day, after dark (scene/night.js)
      short: "Mid July",
      nuts: "burr",
      weather: "Fog none · Bise 0 · 28 °C",
      de: { when: "Mitte Juli · KW 28 · 17:40", night: "Mitte Juli · KW 28 · 22:30", short: "Mitte Juli", weather: "Nebel keiner · Bise 0 · 28 °C" }, // the German page's lines
    },
    sky: ramp([[0, "#285fab"], [0.3, "#2f6db8"], [0.6, "#6c9ed0"], [0.82, "#afc8d9"], [1, "#dce4e2"]], 16),
    glow: hex("#fdf1d0"), // the sky towards the sun, low on the right
    haze: hex("#d9e2e2"),
    hazeK: 1.4,
    cloud: hexes(["#8e9aab", "#aeb8c6", "#d2d9e2", "#eef1f4", "#ffffff"]),
    meadow: hexes(["#55692b", "#667c33", "#78903c", "#8aa247", "#9db45a", "#b2c46e"]),
    leaf: hexes(["#1f3419", "#2a4521", "#365a28", "#4a7632", "#5f8c3c", "#7ca44c"]),
    hedge: hex("#2f4b26"),
    forest: { low: hexes(["#263a21", "#30482a", "#3b5732", "#47663b", "#557545"]), conifer: hexes(["#1a2a1e", "#233829", "#2d4633"]) },
    snow: false,
  },
  autumn: {
    key: "autumn",
    name: "Autumn",
    day: 270, // 27 September
    sun: { az: 238, alt: 24 },
    light: hex("#ffe2a8"),
    shadow: hex("#3a4670"),
    almanac: {
      when: "Late September · Week 39 · 16:45",
      night: "Late September · Week 39 · 21:10", // the same day, after dark (scene/night.js)
      short: "Late Sept",
      nuts: "ripe",
      weather: "Fog none · Bise 0 · 17 °C",
      de: { when: "Ende September · KW 39 · 16:45", night: "Ende September · KW 39 · 21:10", short: "Ende Sept", weather: "Nebel keiner · Bise 0 · 17 °C" }, // the German page's lines
    },
    sky: ramp([[0, "#2f63ab"], [0.28, "#3d73b8"], [0.6, "#77a5d2"], [0.84, "#b4cddc"], [1, "#dbe4e0"]], 16),
    glow: hex("#fbd99e"), // the sky towards the sun, low on the right
    haze: hex("#d8e1dd"),
    hazeK: 1,
    cloud: hexes(["#929eae", "#b6c1cd", "#d8dfe5", "#f1f2f0", "#fffdf6"]),
    meadow: hexes(["#3b6127", "#49732e", "#578435", "#6a983f", "#82aa4c", "#9abc5c"]),
    leaf: hexes(["#294020", "#365326", "#44672e", "#557d35", "#6b913d", "#87a446"]),
    hedge: hex("#4a5e2a"),
    forest: { low: hexes(["#2a3f25", "#364f2c", "#425f34", "#526f3e", "#62804a"]), rust: hexes(["#6a3a22", "#874a2a", "#a8572e", "#bd7040"]), gold: hexes(["#80622a", "#a17a32", "#c48b3a", "#d6a556"]), conifer: hexes(["#1c2d22", "#263d2c", "#314e37"]) },
    snow: false,
  },
  winter: {
    key: "winter",
    name: "Winter",
    day: 15, // 15 January
    sun: { az: 220, alt: 11 },
    light: hex("#ffd6b0"),
    shadow: hex("#4a5a8e"),
    almanac: {
      when: "Mid January · Week 3 · 15:30",
      night: "Mid January · Week 3 · 18:30", // the same day, after dark (scene/night.js)
      short: "Mid Jan",
      nuts: "empty",
      weather: "Snow 20 cm · Bise 1 · −2 °C",
      de: { when: "Mitte Januar · KW 3 · 15:30", night: "Mitte Januar · KW 3 · 18:30", short: "Mitte Jan", weather: "Schnee 20 cm · Bise 1 · −2 °C" }, // the German page's lines
    },
    sky: ramp([[0, "#4f7cb2"], [0.3, "#5b86b8"], [0.62, "#93afcf"], [0.85, "#cbd3e2"], [1, "#e8e4ec"]], 16),
    glow: hex("#f7cdb0"), // the sky towards the sun, low on the right
    haze: hex("#e2e2ea"),
    hazeK: 0.8,
    cloud: hexes(["#9da6b8", "#bcc3d1", "#d7dce6", "#eceef3", "#fbfbfd"]),
    meadow: hexes(["#8e9fbc", "#aebcd3", "#c8d4e6", "#dde5ef", "#eef1f5", "#f8fafc"]),
    leaf: hexes(["#4e443e", "#5e534b", "#6e625a", "#857868", "#9a8c7a", "#b0a290"]),
    hedge: hex("#5a4a3e"),
    forest: { low: hexes(["#4a4248", "#585056", "#665d63", "#746a6e", "#83797c"]), conifer: hexes(["#1c2a20", "#243828", "#2e4234"]), snowLine: 720 },
    snow: true,
  },
};

/** The season the painters are working in. */
export let S = SEASONS.autumn;

export function setSeason(key) {
  S = Object.hasOwn(SEASONS, key) ? SEASONS[key] : SEASONS.autumn;
  return S;
}

/**
 * Distance haze, 0 … ~0.6, for a thing d metres away (looked up, every 4 m, for the season), in steps of 1/24 so the
 * village reuses a few tones per material rather than a new one for every house: rounded, or where the caller gives a
 * threshold t (a Bayer value), dithered between two steps.
 */
let hazeTable = null;
let hazeKey = null;
export function hazeAt(d, t = 0.5) {
  if (hazeKey !== S.key) {
    hazeTable = new Float32Array(16385);
    for (let i = 0; i < hazeTable.length; i++) hazeTable[i] = Math.min(0.62, Math.max(0, (i * 4 - 250) / 9000) ** 0.8 * 0.9 * S.hazeK) * 24;
    hazeKey = S.key;
  }
  return Math.floor(hazeTable[Math.min(16384, Math.max(0, Math.round(d / 4)))] + t) / 24;
}
