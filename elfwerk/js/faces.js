// Eleven portraits, twelve pixels square, in the same light as the town: lit from the left, shaded on the right.
// Each is drawn into a 12 × 12 canvas that the stylesheet magnifies without smoothing.

const SKIN = ["#f1cba8", "#e2b48c", "#c68e64", "#93603f"];
const HAIR = { brown: "#5a3a26", dark: "#2b2321", blond: "#d6b06a", auburn: "#93472d", grey: "#a9a7a1", red: "#c8642f", black: "#1c1a1f" };
const SHIRT = ["#1d5059", "#bf6448", "#e9c35b", "#2f5aa0", "#6a8f5e", "#3d3d4a", "#8a6fb0", "#d63a2f"];
const BG = ["#d9e6ef", "#e6eddc", "#f1e3c9", "#efdcd5"];

// Sabine, Marco, Lea, Jonas, Nadia, Reto, Chiara, Luca, Mirjam, Samuel, Ursula
const PEOPLE = [
  { skin: 0, hair: "blond", style: "long", glasses: true, shirt: 0, bg: 0 },
  { skin: 1, hair: "dark", style: "short", beard: true, shirt: 5, bg: 1 },
  { skin: 0, hair: "auburn", style: "bun", shirt: 1, bg: 2 },
  { skin: 0, hair: "blond", style: "short", shirt: 3, bg: 3 },
  { skin: 2, hair: "black", style: "long", shirt: 2, bg: 0 },
  { skin: 1, hair: "grey", style: "bald", beard: true, glasses: true, shirt: 4, bg: 2 },
  { skin: 1, hair: "brown", style: "curly", shirt: 6, bg: 1 },
  { skin: 0, hair: "black", style: "short", glasses: true, shirt: 7, bg: 3 },
  { skin: 0, hair: "red", style: "tail", shirt: 0, bg: 2 },
  { skin: 3, hair: "black", style: "curly", shirt: 2, bg: 0 },
  { skin: 0, hair: "grey", style: "bob", glasses: true, shirt: 1, bg: 1 },
];

function shade(hex, t) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.round(Math.max(0, Math.min(255, v * (1 + t))));
  return `rgb(${f(n >> 16)} ${f((n >> 8) & 255)} ${f(n & 255)})`;
}

function face(ctx, p) {
  const px = (x, y, c) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, 1, 1);
  };
  const rect = (x, y, w, h, c) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  };
  const skin = SKIN[p.skin];
  const hair = HAIR[p.hair];
  rect(0, 0, 12, 12, BG[p.bg]);
  // hair that falls behind the shoulders
  if (p.style === "long") rect(2, 3, 8, 7, hair);
  if (p.style === "tail") rect(9, 4, 2, 4, hair);
  // shoulders and neck
  rect(1, 10, 10, 2, SHIRT[p.shirt]);
  rect(2, 9, 8, 1, SHIRT[p.shirt]);
  px(10, 10, shade(SHIRT[p.shirt].slice(0, 7), -0.25));
  rect(5, 8, 2, 2, shade(skin, -0.12));
  // the head, lit from the left
  rect(3, 2, 6, 7, skin);
  rect(4, 1, 4, 1, skin);
  rect(8, 3, 1, 6, shade(skin, -0.12));
  px(3, 8, BG[p.bg]);
  px(8, 8, BG[p.bg]);
  rect(4, 8, 4, 1, skin);
  px(7, 8, shade(skin, -0.12));
  // eyes and mouth
  px(4, 5, "#1f2433");
  px(7, 5, "#1f2433");
  rect(5, 7, 2, 1, shade(skin, -0.28));
  // hair on top
  switch (p.style) {
    case "short":
      rect(3, 1, 6, 2, hair);
      px(3, 3, hair);
      px(8, 3, hair);
      rect(4, 0, 4, 1, hair);
      break;
    case "long":
    case "bob":
      rect(3, 1, 6, 2, hair);
      rect(4, 0, 4, 1, hair);
      rect(2, 2, 1, p.style === "bob" ? 5 : 7, hair);
      rect(9, 2, 1, p.style === "bob" ? 5 : 7, hair);
      px(3, 3, hair);
      break;
    case "bun":
    case "tail":
      rect(3, 1, 6, 2, hair);
      rect(4, 0, 4, 1, hair);
      px(8, 3, hair);
      if (p.style === "bun") rect(9, 0, 2, 2, shade(hair, -0.15));
      break;
    case "curly":
      rect(2, 1, 8, 2, hair);
      rect(3, 0, 6, 1, hair);
      px(2, 3, hair);
      px(9, 3, hair);
      px(2, 4, hair);
      px(9, 4, hair);
      px(4, 0, BG[p.bg]);
      px(7, 0, BG[p.bg]);
      break;
    case "bald":
      rect(4, 1, 4, 1, shade(skin, 0.1));
      px(3, 4, hair);
      px(8, 4, hair);
      break;
  }
  if (p.beard) {
    rect(3, 6, 6, 3, hair);
    rect(4, 8, 4, 1, hair);
    rect(5, 7, 2, 1, shade(hair, 0.4));
    px(3, 8, BG[p.bg]);
    px(8, 8, BG[p.bg]);
  }
  if (p.glasses) {
    rect(3, 5, 6, 1, "#1f2433");
    px(4, 5, "#cfe0ea");
    px(7, 5, "#cfe0ea");
  }
  // a highlight on the lit cheek
  px(3, 6, shade(skin, 0.08));
}

export function drawFaces() {
  for (const c of document.querySelectorAll("canvas[data-face]")) {
    const p = PEOPLE[(Number(c.dataset.face) - 1) % PEOPLE.length];
    c.width = 12;
    c.height = 12;
    face(c.getContext("2d"), p);
  }
}
