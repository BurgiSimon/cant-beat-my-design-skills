// A section through the planes, drawn from the side, and the geometry of the front plane's lift that the bench needs.
//
// The geometry is diorama.js's own: each plane where it hangs in depth (world units toward you; your eye rests 5 in
// front of the picture plane) and as tall as it must be there to fill the frame. Ground recedes, so the hill and the
// pines slant, and they are not quite straight: a far part is drawn larger than a near one. Lifted about its top edge,
// the free edge comes toward you; a receding plane soon turns edge-on to your eye (the arch's hill at about ten
// degrees), and past that you would see it from underneath, so the bench works out each front plane's limit here.
//
// The drawing: one SVG, redrawn at its own pixel size (so its hairlines and figures stay true); heights are drawn twice
// their true size, as a section is when it is far longer than it is tall. The front plane's path is the only thing that
// changes while it lifts.
import { SCENES } from "./scenes.js";

const NS = "http://www.w3.org/2000/svg";
const EYE = 5; // the camera's rest distance (diorama.js D)
const Z0 = -4.95; // the drawing's depth range (the farthest plane hangs at −4.6)
const Z1 = EYE + 0.3;
const YR = 1.18; // half its height in world units (a far sky is ±0.96; a lifted hill rises above it)
const VX = 2; // vertical exaggeration
const STEPS = 24;
const DEG = Math.PI / 180;

/** The side view of plane z of a scene: points [depth, height] from its top edge to its bottom edge, lifted by
 *  `angle` (radians) about its top edge the way the engine's vertex shader does it (the free edge toward you). */
export function profile(sc, z, angle = 0, steps = STEPS) {
  const L = sc.layers[z];
  const y0 = L.box[1], h = L.box[3];
  const zt = L.z ?? L.zTop, zb = L.z ?? L.zBottom;
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const v = i / steps;
    const d = zt + (zb - zt) * v;
    pts.push([d, (0.5 - (y0 + v * h)) * ((EYE - d) / EYE)]);
  }
  if (angle) {
    const [pz, py] = pts[0];
    const c = Math.cos(-angle), s = Math.sin(-angle);
    for (const p of pts) {
      const qy = p[1] - py, qz = p[0] - pz;
      p[1] = py + qy * c - qz * s;
      p[0] = pz + qy * s + qz * c;
    }
  }
  return pts;
}

// where a point of the side view lands on the painting, seen from your eye (frame v, 0 at the top)
const frameV = ([d, y]) => 0.5 - (y / (EYE - d)) * EYE;

/** The lift (degrees) at which some part of a work's front plane first turns edge-on to your eye. An upright plane
 *  would need nearly ninety; the receding hill gets there in about ten. */
export function edgeOn(sc) {
  const z = sc.layers.length - 1;
  for (let a = 0; a < 90; a += 0.1) {
    const p = profile(sc, z, a * DEG, 48).map(frameV);
    for (let i = 1; i < p.length; i++) if (p[i] <= p[i - 1]) return a;
  }
  return 90;
}

/** Where the front plane's free edge hangs on the painting at this lift (frame v). */
export function edgeV(sc, angle) {
  const p = profile(sc, sc.layers.length - 1, angle, 1);
  return frameV(p[1]);
}

/** How much of the gallery's light (lamps high in front of the wall, about 40° up) the front plane's face takes at
 *  this lift, against hanging as painted. An upright board swung out at its foot turns its face up into the light;
 *  the hill, which already faces up, turns away from it. */
export function faceLight(sc, angle) {
  const lit = (a) => {
    const p = profile(sc, sc.layers.length - 1, a, 2);
    const ty = p[2][1] - p[0][1], tz = p[2][0] - p[0][0]; // down the plane, toward you
    const n = Math.hypot(ty, tz);
    // the face's normal (toward you and up), against the light's direction
    return Math.max(0.05, (tz / n) * Math.sin(40 * DEG) + (-ty / n) * Math.cos(40 * DEG));
  };
  return lit(angle) / lit(0);
}

export class Section {
  constructor(host) {
    this.host = host;
    this.svg = el("svg", { class: "behind__section-svg", "aria-hidden": "true", focusable: "false" });
    host.append(this.svg);
    this.id = null;
    this.angle = 0;
    this.w = 0;
    if (window.ResizeObserver) new ResizeObserver(() => this.#fit()).observe(host);
  }

  /** Draw a work's planes (at rest, or at the angle last set). */
  show(id) {
    this.id = id;
    this.#draw();
  }

  /** Turn the front plane to this angle (radians). Cheap: one path. */
  lift(angle) {
    if (Math.abs(angle - this.angle) < 1e-4) return;
    this.angle = angle;
    if (this.front) this.front.setAttribute("d", this.#path(SCENES[this.id], SCENES[this.id].layers.length - 1, angle));
  }

  #fit() {
    const w = Math.round(this.host.clientWidth);
    if (!w || w === this.w) return;
    this.w = w;
    this.#draw();
  }

  // world → svg px
  #x(z) {
    return this.left + ((z - Z0) / (Z1 - Z0)) * (this.w - this.left - this.right);
  }
  #y(y) {
    return this.pad + (YR - y) * this.k * VX;
  }
  #path(sc, z, angle) {
    return profile(sc, z, angle)
      .map(([d, y], i) => `${i ? "L" : "M"}${this.#x(d).toFixed(1)} ${this.#y(y).toFixed(1)}`)
      .join("");
  }

  #draw() {
    const sc = this.id && SCENES[this.id];
    if (!sc || !this.w) return;
    const w = this.w;
    this.left = 2;
    this.right = 26; // room for "you" beside the eye
    this.k = (w - this.left - this.right) / (Z1 - Z0); // px per world unit across
    this.pad = 6;
    const ph = Math.round(2 * YR * this.k * VX + this.pad * 2);
    const h = ph + 28; // and a depth scale under it
    this.svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    this.svg.setAttribute("width", w);
    this.svg.setAttribute("height", h);
    this.svg.replaceChildren();

    // the two lines from your eye: every plane's top and bottom edge lies on them (that is why they compose)
    const far = Z0 + 0.1;
    const half = (0.5 * (EYE - far)) / EYE;
    const ex = this.#x(EYE), ey = this.#y(0);
    for (const s of [1, -1]) this.svg.append(el("line", { class: "behind__sec-ray", x1: ex, y1: ey, x2: this.#x(far), y2: this.#y(s * half) }));

    // the planes, back to front; the front one in the conservator's blue, with its hinge marked. Each plane's number
    // hangs in a small square at its foot; one that would land on another steps aside (the arch's stair and hill end
    // together at the foot of the frame)
    const n = sc.layers.length;
    this.front = null;
    const placed = [];
    for (let z = 0; z < n; z++) {
      const isFront = z === n - 1;
      const p = el("path", { class: `behind__sec-plane${isFront ? " is-front" : ""}`, d: this.#path(sc, z, isFront ? this.angle : 0) });
      this.svg.append(p);
      const pts = profile(sc, z, 0);
      const [bz, by] = pts[pts.length - 1];
      let tx = this.#x(bz) - 6;
      const ty = Math.min(ph - 13, this.#y(by) + 5);
      while (placed.some(([px, py]) => Math.abs(px - tx) < 14 && Math.abs(py - ty) < 14)) tx += 15;
      placed.push([tx, ty]);
      this.svg.append(el("rect", { class: `behind__sec-box${isFront ? " is-front" : ""}`, x: tx + 0.5, y: ty + 0.5, width: 12, height: 12 }));
      const t = el("text", { class: `behind__sec-no${isFront ? " is-front" : ""}`, x: tx + 6.5, y: ty + 9.6, "text-anchor": "middle" });
      t.textContent = String(z);
      this.svg.append(t);
      if (isFront) {
        this.front = p;
        const [hz, hy] = pts[0];
        this.svg.append(el("rect", { class: "behind__sec-hinge", x: this.#x(hz) - 2.5, y: this.#y(hy) - 2.5, width: 5, height: 5 }));
      }
    }

    // you, and a depth scale in painting-heights (the picture plane at 0)
    this.svg.append(el("rect", { class: "behind__sec-eye", x: ex - 2.5, y: ey - 2.5, width: 5, height: 5 }));
    const you = el("text", { class: "behind__sec-fig", x: ex + 7, y: ey + 3.5, "text-anchor": "start" });
    you.textContent = "you";
    this.svg.append(you);
    const by = ph + 8;
    this.svg.append(el("line", { class: "behind__sec-axis", x1: this.#x(-4.6), y1: by, x2: ex, y2: by }));
    for (let z = -4; z <= EYE; z++) {
      const major = z === -4 || z === 0 || z === EYE;
      this.svg.append(el("line", { class: "behind__sec-tick", x1: this.#x(z), y1: by, x2: this.#x(z), y2: by + (major ? 5 : 3) }));
      if (!major) continue;
      const t = el("text", { class: "behind__sec-fig", x: this.#x(z), y: by + 17, "text-anchor": "middle" });
      t.textContent = z < 0 ? `−${-z}` : String(z);
      this.svg.append(t);
    }
  }
}

function el(tag, attrs) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, typeof v === "number" ? +v.toFixed(2) : v);
  return e;
}
