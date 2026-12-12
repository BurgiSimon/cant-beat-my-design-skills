// A paper diorama: the no-WebGL2 (and context-lost) fallback. The same layers as <img> sheets in a frame, each placed
// by its box and shifted by the pointer in proportion to its depth, so the parallax still reads. No shaders, no life.
import { SCENES } from "./scenes.js";

const D = 5; // the camera's resting distance, as in diorama.js

export class Paper {
  /**
   * @param {HTMLElement} host  an element to fill (it gets the frame as its only child)
   * @param {object} o  base: URL of the layer files; tier: "l" | "s"; overscan (1.08)
   */
  constructor(host, o = {}) {
    this.host = host;
    this.base = o.base ?? "assets/scenes/";
    this.tier = o.tier ?? "s";
    this.overscan = o.overscan ?? 1.08;
    this.look = [0, 0];
    this.frame = document.createElement("div");
    this.frame.className = "paper";
    this.frame.setAttribute("aria-hidden", "true");
    Object.assign(this.frame.style, { position: "absolute", inset: "0", overflow: "hidden" });
    host.append(this.frame);
    this.ro = new ResizeObserver(() => this.#fit());
    this.ro.observe(host);
  }

  show(id) {
    const sc = SCENES[id];
    if (!sc) return;
    this.scene = id;
    this.frame.style.background = sc.bg;
    this.frame.replaceChildren();
    this.inner = document.createElement("div");
    Object.assign(this.inner.style, { position: "absolute", left: "50%", top: "50%" });
    this.frame.append(this.inner);
    this.sheets = sc.layers.map((L, z) => {
      const img = new Image();
      img.alt = "";
      img.decoding = "async";
      img.src = `${this.base}${id}-z${z}-${this.tier}.webp`;
      const [x, y, w, h] = L.box;
      Object.assign(img.style, { position: "absolute", left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${h * 100}%`, willChange: "transform" });
      // how far this sheet moves for a full look: nearer than the subject one way, farther the other
      const zz = L.z ?? (L.zTop + L.zBottom) / 2;
      img.dataset.k = String((zz - sc.focusZ) / (D - sc.focusZ));
      this.inner.append(img);
      return img;
    });
    this.#fit();
    this.set(this.look);
  }

  #fit() {
    const sc = this.scene && SCENES[this.scene];
    if (!sc || !this.inner) return;
    const r = this.host.getBoundingClientRect();
    const A = sc.frame[0] / sc.frame[1];
    let w = r.width, h = r.width / A;
    if (h < r.height) (h = r.height), (w = h * A);
    w *= this.overscan;
    h *= this.overscan;
    // keep the scene's focus in view on narrow screens
    const fx = (0.5 - sc.focus[0]) * w, fy = (0.5 - sc.focus[1]) * h;
    const mx = Math.max(0, (w - r.width) / 2), my = Math.max(0, (h - r.height) / 2);
    const ox = Math.max(-mx, Math.min(mx, fx)), oy = Math.max(-my, Math.min(my, fy));
    Object.assign(this.inner.style, { width: `${w}px`, height: `${h}px`, transform: `translate(calc(-50% + ${ox}px), calc(-50% + ${oy}px))` });
    this.w = w;
  }

  /** look: the pointer, -1..1 on each axis */
  set(look) {
    this.look = look;
    if (!this.sheets) return;
    const amp = (this.w || 1000) * 0.012;
    for (const img of this.sheets) {
      const k = +img.dataset.k;
      img.style.transform = `translate3d(${-look[0] * k * amp * 3}px, ${-look[1] * k * amp * 1.8}px, 0)`;
    }
  }

  destroy() {
    this.ro.disconnect();
    this.frame.remove();
  }
}
