// Loggia — Visit (99): the footer, the arch at night.
//
// The Threshold again, after dark (its night grade is js/visit-shader.js): the lamp is on inside the door, and the
// wordmark is cut from board and hung on two wires between the sky and the arch, so the arch and the hill stand in
// front of it and it moves between them as the visitor's eye moves (the pointer, a phone's tilt, or the eye's own
// drift). The moon has waxed 1% for every minute the visitor has spent inside, counted from the page's own clock
// (performance.now() is 0 when the page opened): its lit part is drawn on plane 0, at the painted moon, a callout
// beside it says how full it is, and a small moon at the foot shows the same phase at a size a phone can see.
// The band above is the colour of the painting's sky, and lightens with it.
// The painting is hung a little larger than the stage and offset (99-visit.css chooses the window: the arch and the
// moon well inside, and enough of the painting beyond every edge that no plane's edge comes into view as the eye
// moves). The canvas and the planes-as-images share that one box, and the word is drawn where the CSS has hung the
// HTML word, so with or without WebGL it is the same word in the same place.
// The shell's cursor names the plane under it (d.pick); the engine's pick knows only the painting's own planes, so this
// Diorama's pick looks for the board first, where the engine hangs it, and names it (pickFor).
// Under calm: one frame (again when the moon has moved on a minute, on resize, and when a lost context is back).
import { $, $$, calm, fine, clamp, damp, loopWhileVisible, onScreen, once, pointer, tilt, addStage, glLife } from "./core.js";
import { Diorama, supported } from "./diorama.js";
import { SCENES } from "./scenes.js";
import { HOOK, BASE, NIGHT, moonPath, skyColour, uniforms } from "./visit-shader.js";

const ARCH = SCENES.arch;
const [MU, MV] = ARCH.moon;
const WORD = "Loggia";
// where the board hangs: in the gap after plane 0 (the sky), 55% of the way to plane 1 (the arch)
const HUNG = { after: 0, at: 0.55 };
const D = 5; // the engine's camera rests 5 units from z = 0 (js/diorama.js)
// how far the eye may move (the engine's look, −1..1). The margins of the painting beyond the stage set these: past
// the cypress only 1.5% of the painting is left, and the hill's corner must stay beyond it even at the far reach
const REACH = { pointer: 0.5, tilt: 0.3, drift: [0.24, 0.14] };
const PHONE = matchMedia("(max-width: 759px)");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Minutes since the page opened. */
const inside = () => performance.now() / 60000;
/** How full the moon is: as the visitor found it, and 1% more for every minute inside. */
const phase = () => Math.min(1, BASE + inside() / 100);

export default function init(root) {
  new Visit(root).start();
}

class Visit {
  constructor(root) {
    this.root = root;
    this.stage = $("[data-visit-stage]", root);
    this.canvas = $("[data-visit-canvas]", root);
    this.frame = $("[data-visit-frame]", root);
    this.word = $("[data-visit-word]", root);
    this.callout = $("[data-visit-callout]", root);
    this.pcts = $$("[data-visit-pct]", root);
    this.phases = $$("[data-visit-phase]", root);
    this.time = $("[data-visit-time]", root);
    this.planes = $$("img", this.frame);
    this.U = uniforms();
    this.d = null;
    this.live = false;
    this.look = [0, 0];
    this.gust = 0;
    this.lamp = calm ? 1 : 0; // the lamp comes up as the visitor arrives
    this.lampOn = calm;
    this.pct = -1;
    this.min = -1;
    this.board = document.createElement("canvas"); // the wordmark, cut from board
    this.box = null;
    this.alpha = null; // the board's alpha, small, for the cursor (pickFor)
    this.at = { x: NaN, y: NaN };
    this.seen = [NaN, NaN, NaN, NaN]; // the view the callout was last placed for
    this.size = { w: 0, h: 0, x: 0, y: 0 }; // the stage, and where the canvas sits in it
  }

  start() {
    this.read();
    this.clock();
    this.events();
    if (!supported()) return; // the planes as images stay
    this.defer();
    glLife(this.root, () => this.create(), () => this.destroy()); // core: three live paintings at most
    if (!calm) loopWhileVisible(this.stage, (t, dt) => this.frameTick(t, dt), "0px");
    once(this.stage, () => (this.lampOn = true), "0px 0px -30% 0px");
  }

  // ── the moon's reading: in the callout, at the foot (figures and a small moon), and in the band's colour ──
  read() {
    const k = phase();
    this.U.uPhase = k;
    const p = Math.floor(k * 100 + 1e-6);
    if (p !== this.pct) {
      this.pct = p;
      for (const el of this.pcts) el.textContent = `${p}%`;
      const path = moonPath(k);
      for (const el of this.phases) el.setAttribute("d", path);
      this.root.style.setProperty("--visit-night", skyColour(k));
    }
    const m = Math.floor(inside());
    if (m !== this.min) {
      this.min = m;
      const t = m < 1 ? "under a minute" : m === 1 ? "1 minute" : `${m} minutes`;
      this.time.textContent = k >= 1 ? `Full, after ${t} inside` : `Inside ${t}, waxing 1% a minute`;
    }
  }

  // once a minute, while the footer is in view (the loop reads the moon every frame; this keeps the words and, under
  // calm, the one frame up to date)
  clock() {
    let timer = 0;
    const tick = () => {
      this.read();
      if (calm) this.draw();
      timer = setTimeout(tick, 60000 - (performance.now() % 60000) + 40);
    };
    onScreen(
      this.root,
      (vis) => {
        clearTimeout(timer);
        if (vis) tick();
      },
      "0px",
    );
  }

  // ── the planes as images are the painting for a page without WebGL. Where the engine will draw it they are not
  // fetched at all (the engine fetches its own, at its own size), and they come back only if it cannot ──
  defer() {
    for (const img of this.planes) {
      img.dataset.src = img.getAttribute("src") ?? "";
      img.dataset.srcset = img.getAttribute("srcset") ?? "";
      img.removeAttribute("srcset");
      img.removeAttribute("src");
    }
    this.stage.classList.add("is-gl");
  }
  fallback() {
    if (!this.stage.classList.contains("is-gl")) return;
    for (const img of this.planes) {
      if (img.dataset.srcset) img.setAttribute("srcset", img.dataset.srcset);
      if (img.dataset.src) img.setAttribute("src", img.dataset.src);
    }
    this.stage.classList.remove("is-gl");
  }

  // ── the painting's life: made within ~1.5 screens, freed beyond 2.5 ──
  create() {
    if (this.d || this.failed) return;
    try {
      if (this.spent) {
        // a context lost for good stays lost on its canvas: hang a fresh one
        const c = this.canvas.cloneNode(false);
        this.canvas.replaceWith(c);
        this.canvas = c;
        this.spent = false;
      }
      // the canvas is the painting's own shape (the CSS sizes it), so it simply holds the whole painting
      const d = new Diorama(this.canvas, { base: "assets/scenes/", dpr: 1.5, overscan: 1, fit: "contain", hook: HOOK, uniforms: this.U, transparent: true, particles: false, air: NIGHT });
      this.d = d;
      d.pick = this.pickFor(d);
      this.canvas.addEventListener("webglcontextlost", () => {
        this.unlive();
        this.fallback();
      });
      // the context back: the engine loads the planes into it again, and nothing is drawn until they are in (a frame
      // without them would hang an empty canvas over the planes as images). Under calm nothing draws by itself: the
      // one frame is drawn again as soon as they are
      this.canvas.addEventListener("webglcontextrestored", () => {
        if (this.d !== d) return;
        d.load("arch").then(
          () => {
            if (this.d !== d || d.lost) return;
            this.seen.fill(NaN);
            if (calm) this.draw();
          },
          () => {},
        );
      });
      this.offStage = addStage(d, { hold: true });
      if (this.box) d.insert = this.insert();
      this.seen.fill(NaN);
      d.show("arch")
        .then(() => {
          if (calm && this.d === d) this.draw();
        })
        .catch((err) => {
          console.warn("[loggia] visit: the planes did not load", err);
          this.fallback();
        });
    } catch (err) {
      this.failed = true;
      this.d = null;
      this.fallback();
      console.warn("[loggia] visit: no WebGL, the planes stay as images", err);
    }
  }

  destroy() {
    if (!this.d) return;
    this.offStage?.();
    this.d.destroy();
    this.d = null;
    this.spent = true;
    this.unlive();
  }

  unlive() {
    this.live = false;
    this.stage.classList.remove("is-live");
  }

  // ── the word: drawn on a board where the CSS has hung the HTML word, with an edge, a lit rim and two wires ──
  cut() {
    const fr = this.frame.getBoundingClientRect();
    const wr = this.word.getBoundingClientRect();
    if (!fr.width || !wr.width) return false;
    const cs = getComputedStyle(this.word);
    const fs = parseFloat(cs.fontSize);
    const lh = parseFloat(cs.lineHeight) || fs;
    const ls = parseFloat(cs.letterSpacing) || 0;
    // the board's box: the word with room for its edge, and up past the frame's top into the flies for the wires
    const x0 = wr.left - 0.04 * fs;
    const x1 = wr.right + 0.05 * fs;
    const y0 = fr.top - 0.1 * fr.height;
    const s = Math.min(1.5, 2600 / (x1 - x0));
    const c = this.board;
    const g = c.getContext("2d");
    const font = `${cs.fontWeight} ${fs * s}px ${cs.fontFamily}`;
    g.font = font;
    if ("letterSpacing" in g) g.letterSpacing = `${ls * s}px`;
    const m = g.measureText(WORD);
    const asc = m.fontBoundingBoxAscent / s;
    const desc = m.fontBoundingBoxDescent / s;
    const base = wr.top + (lh - (asc + desc)) / 2 + asc; // the CSS baseline (client px)
    const y1 = base + 0.34 * fs;
    const W = Math.round((x1 - x0) * s);
    const H = Math.round((y1 - y0) * s);
    if (c.width !== W || c.height !== H) {
      c.width = W;
      c.height = H;
    } else g.clearRect(0, 0, W, H);
    g.font = font; // (resizing a canvas resets its state)
    if ("letterSpacing" in g) g.letterSpacing = `${ls * s}px`;
    g.textBaseline = "alphabetic";
    const bx = (wr.left - x0) * s;
    const by = (base - y0) * s;
    const em = fs * s;

    // two wires up into the flies: from the L's stem and from the i's dot, each with a small clamp
    const mL = g.measureText("L");
    const mi = g.measureText("i");
    const wi = g.measureText("Logg").width;
    const wires = [
      [bx - mL.actualBoundingBoxLeft + 0.104 * em, by - mL.actualBoundingBoxAscent],
      [bx + wi + (mi.actualBoundingBoxRight - mi.actualBoundingBoxLeft) / 2, by - mi.actualBoundingBoxAscent],
    ];
    g.lineCap = "butt";
    for (const [x, y] of wires) {
      g.strokeStyle = "rgba(196, 204, 228, 0.5)";
      g.lineWidth = Math.max(1, 0.0028 * em);
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, y + 0.01 * em);
      g.stroke();
      g.fillStyle = "rgb(60, 66, 92)";
      g.fillRect(x - 0.008 * em, y - 0.006 * em, 0.016 * em, 0.026 * em);
    }

    // the board's edge, in its own shadow (the moon is up to the left), built up back to front
    const e = 0.0075 * em;
    g.fillStyle = "rgb(58, 64, 92)";
    for (let i = 4; i >= 1; i--) g.fillText(WORD, bx + (e * 0.8 * i) / 4, by + (e * 1.15 * i) / 4);
    // a rim where the moonlight catches its upper left edges, then the face
    g.fillStyle = "rgb(255, 255, 255)";
    g.fillText(WORD, bx - e * 0.28, by - e * 0.36);
    g.fillStyle = "rgb(208, 213, 228)";
    g.fillText(WORD, bx, by);

    this.box = [(x0 - fr.left) / fr.width, (y0 - fr.top) / fr.height, (x1 - x0) / fr.width, (y1 - y0) / fr.height];
    this.alpha = null; // the board's shape, for the cursor, is read again when next asked
    if (this.d) this.d.insert = this.insert();
    return true;
  }

  insert() {
    return { canvas: this.board, box: this.box, after: HUNG.after, at: HUNG.at, shadow: 0.35, offset: [-0.012, -0.016], air: 0, alpha: 1, dirty: true };
  }

  // ── the cursor over the word: the shell names the plane under the pointer with d.pick, and the engine's pick knows
  // only the painting's own planes, so over the word it would name the sky behind it. Here the planes in front (the
  // arch, the stair, the hill) answer first; then the board, found where the engine hangs it; then the sky ──
  pickFor(d) {
    const pick = d.pick.bind(d);
    return (x, y) => {
      const hit = pick(x, y);
      if (hit && hit.z > HUNG.after) return hit;
      let board = null;
      try {
        board = this.boardAt(d, x, y);
      } catch {}
      return board ?? hit;
    };
  }

  // where a point of the screen lands on the board, and whether the board is there (its face, its edge, a wire)
  boardAt(d, x, y) {
    const I = d.insert;
    const cam = d.cam;
    if (!I?.box || !cam?.vp || d.scene !== "arch") return null;
    const [bx, by, bw, bh] = I.box;
    // the gap's depth at the board's middle, and the depth that sets its scale, as the engine reckons them: each plane
    // at its depth (or, parted, on its card), the board `at` of the way from the one behind to the one in front
    const v = d.view;
    const ex = v.explode ?? 0;
    const dk = v.depth ?? 1;
    const n = ARCH.layers.length;
    const fy = by + bh / 2;
    const plane = (k) => {
      const L = ARCH.layers[k];
      const zt = ARCH.focusZ + ((L.z ?? L.zTop) - ARCH.focusZ) * dk;
      const zb = ARCH.focusZ + ((L.z ?? L.zBottom) - ARCH.focusZ) * dk;
      const z = zt + (zb - zt) * clamp((fy - L.box[1]) / L.box[3]);
      const card = ARCH.focusZ + (k - (n - 1) / 2) * (v.spread ?? 1.6);
      return [z + (card - z) * ex, z * (1 - ex)];
    };
    const [a, ar] = plane(I.after);
    const [b, br] = plane(I.after + 1);
    const at = I.at ?? 0.5;
    const z = a + (b - a) * at;
    const zr = ar + (br - ar) * at;
    // the point of that flat plane (X, Y, z) that the camera sees at this point of the canvas: two equations in X, Y
    const r = d.canvas.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    const nx = ((x - r.left) / r.width) * 2 - 1;
    const ny = 1 - ((y - r.top) / r.height) * 2;
    const m = cam.vp;
    const a11 = m[0] - nx * m[3];
    const a12 = m[4] - nx * m[7];
    const c1 = nx * (m[11] * z + m[15]) - (m[8] * z + m[12]);
    const a21 = m[1] - ny * m[3];
    const a22 = m[5] - ny * m[7];
    const c2 = ny * (m[11] * z + m[15]) - (m[9] * z + m[13]);
    const det = a11 * a22 - a12 * a21;
    if (Math.abs(det) < 1e-12) return null;
    const X = (c1 * a22 - a12 * c2) / det;
    const Y = (a11 * c2 - c1 * a21) / det;
    const s = (D - zr) / D;
    const fu = X / (cam.A * s) + 0.5;
    const fv = 0.5 - Y / s;
    const cu = (fu - bx) / bw;
    const cv = (fv - by) / bh;
    if (cu < 0 || cu > 1 || cv < 0 || cv > 1 || !this.opaque(cu, cv)) return null;
    // not one of the painting's planes: it hangs between plane 0 and plane 1, and says what it is
    return { scene: "arch", z: HUNG.after + HUNG.at, insert: true, name: "Wordmark", label: `${WORD} · Board on two wires`, u: fu, v: fv };
  }

  // the board's alpha at a uv, from a small copy read once per cut
  opaque(cu, cv) {
    if (!this.alpha) {
      const b = this.board;
      if (!b.width || !b.height) return false;
      const w = Math.min(480, b.width);
      const h = Math.max(1, Math.round((b.height * w) / b.width));
      const c = (this.alphaCanvas ??= document.createElement("canvas"));
      c.width = w;
      c.height = h;
      const g = c.getContext("2d", { willReadFrequently: true });
      g.drawImage(b, 0, 0, w, h);
      this.alpha = { w, h, a: g.getImageData(0, 0, w, h).data };
    }
    const { w, h, a } = this.alpha;
    return a[(Math.min(h - 1, Math.floor(cv * h)) * w + Math.min(w - 1, Math.floor(cu * w))) * 4 + 3] > 96;
  }

  // ── input, and sizes ──
  events() {
    const font = Promise.race([document.fonts?.load('400 100px "Cormorant"') ?? Promise.resolve(), wait(2000)]).catch(() => {});
    let ready = false;
    font.then(() => {
      ready = true;
      this.cut();
      if (calm) this.draw();
    });
    let pending = false;
    const re = () => {
      if (pending) return;
      pending = true;
      requestAnimationFrame(() => {
        pending = false;
        this.measure();
        this.d?.resize();
        if (ready) this.cut();
        this.seen.fill(NaN); // the callout is placed again at the next frame
        if (calm) this.draw();
      });
    };
    this.measure();
    if (window.ResizeObserver) new ResizeObserver(re).observe(this.stage);
    else addEventListener("resize", re);
  }

  // the stage's size and the canvas's place in it, read once per resize (the callout is placed from these)
  measure() {
    this.size = { w: this.stage.clientWidth, h: this.stage.clientHeight, x: this.canvas.offsetLeft, y: this.canvas.offsetTop };
  }

  inputs(t, dt) {
    let lx = 0;
    let ly = 0;
    if (fine) {
      if (pointer.active) {
        lx = pointer.nx * REACH.pointer;
        ly = pointer.ny * REACH.pointer;
      }
    } else if (tilt.on) {
      lx = clamp(tilt.x, -1, 1) * REACH.tilt;
      ly = clamp(tilt.y, -1, 1) * REACH.tilt;
    } else {
      // no tilt to be had: the eye drifts, as a visitor's does
      lx = Math.sin(t * 0.13) * REACH.drift[0];
      ly = Math.sin(t * 0.09 + 1) * REACH.drift[1];
    }
    this.look[0] = lx;
    this.look[1] = ly;
    // a fast move is a draught through the poppies
    const fresh = performance.now() - pointer.t < 80;
    const v = fresh ? Math.hypot(pointer.vx, pointer.vy) : 0;
    this.gust = Math.max(this.gust * Math.exp(-1.4 * dt), clamp((v - 0.6) / 2.4));
  }

  // ── each frame: the moon, the lamp, the eye; then the callout that hangs on the painting ──
  frameTick(t, dt) {
    this.inputs(t, dt);
    this.read();
    this.lamp = damp(this.lamp, this.lampOn ? 1 : 0, 1.4, dt);
    this.U.uLamp = this.lamp;
    const d = this.d;
    if (!this.ready(d)) return;
    d.set({ look: this.look, wind: this.gust });
    d.render(t, dt);
    this.shown();
    this.place();
  }

  // calm: one frame, again whenever something changes
  draw() {
    if (this.drawing) return;
    this.drawing = true;
    requestAnimationFrame(() => {
      this.drawing = false;
      this.read();
      this.U.uLamp = 1;
      const d = this.d;
      if (!this.ready(d)) return;
      d.set({ look: [0, 0], wind: 0 }, true);
      d.render(performance.now() / 1000, 0);
      this.shown();
      this.place();
    });
  }

  // a painting to draw: hung, its context not lost, and its planes in that context (after a restore they load again)
  ready(d) {
    return !!d && !!d.scene && !d.lost && d.loaded(d.scene);
  }

  shown() {
    if (this.live) return;
    this.live = true;
    this.stage.classList.add("is-live");
  }

  // the callout, pinned to the moon: beside it on a wide screen, standing over it on a phone (where the word is close
  // on its right). The moon only moves on the screen when the view does (the eye, the wires, the hold), so it is placed
  // again only then: a still painting reads nothing from the page.
  place() {
    const d = this.d;
    if (!d?.cam) return;
    const v = d.view;
    const now = [v.look[0], v.look[1], v.swing + v.explode * 7 + v.orbit[0] * 3, v.orbit[1]];
    if (now.every((x, i) => Math.abs(x - this.seen[i]) < 1e-4)) return;
    this.seen = now;
    const m = d.project(0, MU, MV);
    const e = d.project(0, MU, MV - this.U.uMoon[2]);
    if (!m || !e) return;
    const c = this.canvas.getBoundingClientRect();
    const r = Math.abs(m.y - e.y);
    const over = PHONE.matches;
    const x = m.x - c.left + this.size.x + (over ? -0.5 : r + 7);
    const y = m.y - c.top + this.size.y - (over ? r + 5 : 0);
    const on = x > 8 && x < this.size.w - 60 && y > (over ? 36 : 8) && y < this.size.h - 24;
    this.callout.classList.toggle("is-on", on);
    if (Math.abs(x - this.at.x) < 0.05 && Math.abs(y - this.at.y) < 0.05) return;
    this.at = { x, y };
    this.callout.style.translate = `${x.toFixed(2)}px ${y.toFixed(2)}px`;
  }
}
