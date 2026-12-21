// Every material in the picture, with its own colour (before any light falls on it) in each season.
// A string holds for the whole year; an array is spring, summer, autumn, winter.

const LIST = {
  sky: "#000000",
  rock: "#8f8176", // the Matterhorn's gneiss, warm
  rockDark: "#6d6163",
  rockPale: "#a89a86",
  scree: "#928e8a",
  cliff: "#8c8579", // the valley's own walls
  snow: "#f1f3fa",
  ice: "#cfdfec",
  alp: ["#9b9465", "#98a05f", "#b48a4a", "#a99a78"],
  meadow: ["#86a658", "#7f9b57", "#98a04f", "#a39a70"],
  garden: ["#7b9c52", "#739352", "#8f9a4d", "#99946e"],
  floor: ["#6b6a40", "#58703a", "#9c7a3c", "#77694f"], // under the larches
  road: "#aaa49c",
  paved: "#a19a92",
  path: "#b9a888",
  gravel: "#a59d92",
  water: ["#8fb8b4", "#93b9b2", "#6fa9ad", "#5f8f9c"], // glacier milk
  waterLight: ["#cfe4e0", "#d3e6e0", "#b9d8d8", "#a9c6cf"],
  larch: ["#93b552", "#6b8f45", "#e0a02c", "#86694c"],
  larchDark: ["#6f9440", "#4b7038", "#b9741f", "#634d3c"],
  arve: ["#38604a", "#37614a", "#355a45", "#2f5244"],
  arveDark: ["#27483a", "#264a3a", "#254536", "#223f36"],
  leaf: ["#8cb850", "#5f9244", "#c98a30", "#7b6a5a"],
  leafDark: ["#6a9640", "#467536", "#a0641f", "#5c4e45"],
  trunk: "#5b4636",
  woodOld: "#5a3a26", // larch, five centuries in the sun
  woodDark: "#3c281d",
  wood: "#94603a",
  woodNew: "#c78c52",
  plaster: "#ece5d6",
  cream: "#e4d2ac",
  rose: "#d9b49c",
  grey: "#b5b0a8",
  stone: "#9d968c",
  slab: "#93908a", // gneiss slabs on the roofs
  slabDark: "#6b696b",
  slabWarm: "#957d68",
  tin: "#7d868d",
  copper: "#7f9f8c",
  flat: "#98948f",
  glass: "#3a4660",
  shutter: "#4d6a4c",
  shutterRed: "#8c3b30",
  flower: ["#b9b05a", "#d2453a", "#a8543a", "#7a6a58"], // geraniums
  iron: "#4b4d52",
  steel: "#9aa3aa",
  concrete: "#b3afa7",
  rail: "#8a7d72",
  ballast: "#8d8278",
  white: "#fbfaf4",
  red: "#c8352c",
  yellow: "#e2b13c",
  gold: "#d9a53a",
  black: "#26242a",
  plate: "#a9aeb0", // the mouse plates
  straw: "#cdb06a",
};

export const M = Object.fromEntries(Object.keys(LIST).map((k, i) => [k, i]));
export const COUNT = Object.keys(LIST).length;

const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16) / 255);
const lin = (v) => v ** 2.2;

/** The materials' colours of a season, in linear light, three floats each. */
export const albedo = (season) => {
  const k = ["spring", "summer", "autumn", "winter"].indexOf(season);
  return Float32Array.from(Object.values(LIST).flatMap((c) => hex(Array.isArray(c) ? c[k] : c).map(lin)));
};
