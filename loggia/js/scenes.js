// The five scenes, as the engine stages them. Each layer is a plane in depth: `z` (or `zTop` → `zBottom` for ground
// that recedes) in world units, where the camera rests 5 units in front of the plane z = 0 and every plane is scaled so
// that, from there, the layers compose exactly into the painting. Moving the camera then gives true parallax; pushing it
// in dollies through the planes; spreading them and swinging round gives an exploded view.
//
// box: the layer's crop in the frame (x, y, w, h as fractions of the frame, y down) — from assets/scenes/manifest.json
// fx: the layer's own life, drawn in its fragment shader (see diorama.js)
// focus: the point of the painting kept in view when the screen is narrower than the painting (phones)
// focusZ: the depth that holds still while the pointer moves (the subject); things nearer slide one way, farther the other
// label: the plane's name on the wall (the cursor, labels); hidden: % of the plane never seen from the front, measured
// from the alphas; route: how it leaves in a strike-and-hang, where the default (read from its box) would not suit
// room, title, guide, cue: the show's names for the work (guide = audio-guide number, keys 1–5)
// particles: drawn as points in the gaps between layers, so they have depth too (`after`: the layer index they follow)

export const SCENES = {
  astronaut: {
    room: "Room II", title: "Above", guide: 103, cue: "Scale",
    frame: [2048, 1143],
    bg: "#2d4b62",
    focus: [0.28, 0.62],
    focusZ: -0.5,
    layers: [
      { label: "Sky", hidden: 47.7, name: "Teal starry sky", box: [0, 0, 1, 1], z: -4.2, fx: "stars", kb: { l: 15, s: 7 } },
      { label: "Planet", hidden: 0.0, route: "fly", name: "Cratered ringed planet", box: [0.33545, 0, 0.66455, 0.58968], z: -2.8, fx: "planet", kb: { l: 184, s: 91 } },
      { label: "Cloud sea", hidden: 6.3, name: "Sea of clouds", box: [0, 0.5993, 1, 0.4007], zTop: -2.6, zBottom: 0.35, fx: "billow", kb: { l: 168, s: 89 } },
      { label: "Lookout", hidden: 0.0, name: "Astronaut on island", box: [0.12744, 0.53106, 0.16699, 0.39983], z: -0.5, fx: "float", kb: { l: 40, s: 20 } },
    ],
    particles: null,
  },
  valley: {
    room: "Room I", title: "Noon", guide: 102, cue: "Air",
    frame: [2048, 1143],
    bg: "#5f93b5",
    focus: [0.56, 0.6],
    focusZ: -1.4,
    layers: [
      { label: "Sky and ridges", hidden: 39.2, name: "Sky and mountains", box: [0, 0, 1, 1], zTop: -4.6, zBottom: -2.6, fx: "clouds", kb: { l: 121, s: 64 } },
      { label: "Valley floor", hidden: 30.1, route: "trap", name: "Valley and river", box: [0.1333, 0.5818, 0.7749, 0.3762], zTop: -2.5, zBottom: -1.1, fx: "river", kb: { l: 94, s: 49 } },
      { label: "Pines", hidden: 9.1, name: "Midground pines", box: [0, 0.51619, 1, 0.48381], zTop: -1.7, zBottom: -0.3, fx: "pines", kb: { l: 233, s: 116 } },
      { label: "Branch", hidden: 0.0, name: "Front-left foliage", box: [0, 0.25284, 0.61523, 0.74716], z: 0.45, fx: "foliage", kb: { l: 153, s: 80 } },
    ],
    particles: { kind: "pollen", count: 90, after: 2, color: [1, 0.97, 0.82] },
  },
  arch: {
    room: "Entrance", title: "The Threshold", guide: 101, cue: "Perspective",
    frame: [2048, 1143],
    bg: "#0430b4",
    focus: [0.62, 0.55],
    focusZ: -1.4,
    // the doorway in the arch (frame uv; r and the edges in frame heights): an arch-topped opening, its springing line
    // at y = spring, open down to the hill at y = bottom. Transparent in plane 1, so plane 0 shows through it.
    door: { cx: 0.8252, spring: 0.2537, bottom: 0.385, r: 0.035 },
    moon: [0.2458, 0.206], // the painted crescent's centre (frame uv); about 16 px across at 1440
    layers: [
      { label: "Sky and moon", hidden: 42.4, name: "Deep blue sky", box: [0, 0, 1, 1], z: -4.4, fx: "moon", kb: { l: 25, s: 6 } },
      { label: "Arch and cypress", hidden: 1.0, name: "Arch and cypress", box: [0.77295, 0.01137, 0.19824, 0.3867], z: -1.7, fx: "cypress", kb: { l: 37, s: 18 } },
      { label: "Stair", hidden: 99.9, name: "White marble staircase", box: [0.19189, 0.37358, 0.64062, 0.62642], zTop: -1.6, zBottom: 0.45, fx: "stairs", kb: { l: 49, s: 23 } },
      { label: "Hillside", hidden: 0.0, name: "Wildflower hillside", box: [0, 0.33508, 1, 0.66492], zTop: -1.7, zBottom: 0.5, fx: "flowers", kb: { l: 354, s: 148 } },
    ],
    particles: { kind: "petals", count: 16, after: 3, color: [0.86, 0.1, 0.06] },
  },
  fuji: {
    room: "Room III", title: "Winter Print", guide: 104, cue: "Order",
    frame: [2048, 1143],
    bg: "#2f587b",
    focus: [0.42, 0.66],
    focusZ: -1.6,
    layers: [
      { label: "Seigaiha sky", hidden: 26.5, name: "Seigaiha sky", box: [0, 0, 1, 1], z: -4.6, fx: "seigaiha", kb: { l: 537, s: 244 } },
      { label: "Fuji", hidden: 14.7, route: "trap", name: "Mount Fuji and snowy hills", box: [0, 0.54506, 0.77539, 0.36658], z: -3.0, fx: "snowfield", kb: { l: 94, s: 41 } },
      { label: "Cranes", hidden: 0.0, name: "Cranes in flight", box: [0.3916, 0.58005, 0.40234, 0.14961], z: -1.6, fx: "cranes", kb: { l: 25, s: 12 } },
      { label: "Pines", hidden: 0.0, name: "Snowy pines and branches", box: [0, 0.48644, 1, 0.51356], zTop: -1.0, zBottom: 0.4, fx: "pines-snow", kb: { l: 291, s: 138 } },
    ],
    particles: { kind: "snow", count: 420, after: [1, 2, 3], color: [0.96, 0.95, 0.9] },
  },
  figure: {
    room: "Room IV", title: "The Reach", guide: 105, cue: "Light",
    frame: [1344, 756],
    bg: "#22211f",
    focus: [0.45, 0.5],
    focusZ: 0,
    layers: [
      { label: "Wall", hidden: 22.0, name: "Dark shadowy backdrop", box: [0, 0, 1, 1], z: -2.6, fx: "shaft", kb: { l: 42, s: 36 } },
      { label: "Figure", hidden: 0.0, name: "Skeletal draped figure", box: [0.22991, 0.17593, 0.50521, 0.82407], z: 0, fx: "relief", kb: { l: 20, s: 25 } },
    ],
    particles: { kind: "motes", count: 140, after: 0, color: [1, 0.86, 0.62] },
  },
};

// the show's order: the entrance, then rooms I–IV
export const ORDER = ["arch", "valley", "astronaut", "fuji", "figure"];
