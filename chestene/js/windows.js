import { H, W } from "./scene/geometry.js";
import { ABOVE } from "./stage.js";
import { dissolve } from "./dissolve.js";
import { night as nightColour } from "./sprites.js";

// The windows below the hero look into the same painted world, magnified by whole device pixels like the hero.
// Each is a `.window` holding a canvas, with data-window="x,y,span": the world pixel it centres on, and about how many
// world pixels it should show across (the magnification is the whole number nearest to that).
//
// Most windows show the world as it is in the hero, alive: the Stage (js/stage.js) calls them on each of its frames
// after the hero, and each puts its own small rectangle together with the same passes, so the players run, the
// clouds' shadows cross and the night's windows are lit in them as in the hero. They run only while on screen.
// A window with data-window-season shows that season: alive while it is the hero's season, otherwise a still piece
// of it, painted for it by the worker (by day and by night) when the section comes near.
//
// data-mark draws a small thing of ours into the picture (the handcart at the Tenn gate, a ladder against a walnut
// of the hedge by the chestnut, a fresh graft on a tree by the chapel), and data-pin a pin over the barn. With reduced motion the windows hold the
// moment the hero holds.

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const parse = (s) => s.split(",").map(Number);

/**
 * The rectangle of the world a box of this size shows: whole device pixels per world pixel, about `span` world pixels
 * across, but never less than two CSS pixels a pixel or more than four (the hero's own range), and what fits. `pin`
 * ([x, y], its tip): a pin the window must hold whole, with a little room round it, however narrow it is.
 */
export function windowFraming(fx, fy, span, pin = null) {
  return (box, dpr) => {
    const dw = Math.round(box.width * dpr);
    const dh = Math.round(box.height * dpr);
    const scale = Math.max(1, Math.round(clamp(box.width / span, 2, 4) * dpr));
    const cols = Math.min(W, Math.ceil(dw / scale));
    const rows = Math.min(H, Math.ceil(dh / scale));
    let left = Math.round(fx - cols / 2);
    let top = Math.round(fy - rows / 2);
    if (pin) {
      left = clamp(left, pin[0] + 10 - cols, pin[0] - 10);
      top = Math.min(top, pin[1] - PIN.length - 5);
    }
    return { left: clamp(left, 0, W - cols), top: clamp(top, 0, H - rows), cols, rows, scale };
  };
}

/** The colours a season's still piece shows while the worker paints it: its field and, dithered into it, its shade. */
const WAITING = {
  spring: ["#86c052", "#6e9a48"],
  summer: ["#9cb45a", "#7c8a4a"],
  autumn: ["#74a646", "#5e7f3a"],
  winter: ["#e4e9f1", "#c4ccd8"],
  night: ["#1b2232", "#232c40"],
};
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

// ── what we draw into the picture: in world pixels, by day (and graded for the night by sprites.js's night())

/** A map pin, its tip at (0, 0): chestnut red with a cream eye. */
const PIN = ["..xxx..", ".xrrrx.", "xrrwrrx", "xrwwwrx", "xrrwrrx", ".xrrrx.", "..xrx..", "..xrx..", "...x..."];
const PIN_KEYS = { x: "#2e1e16", r: "#b5471f", w: "#fbf3df" };

/** The handcart at the Tenn gate, with the crate of a system we have just adopted; and one of us beside it. */
const CART = [
  "......h.......",
  ".....hhh......",
  ".....sss......",
  ".....ccc.kkkk.",
  ".....ccc.kbbk.",
  ".....ccckkkkkk",
  ".....ccc.wwww.",
  ".....p.p.o..o.",
];
const CART_KEYS = { h: "#3a2418", s: "#e8c4a0", c: "#3f6aa8", p: "#2e2a36", k: "#7a4a26", b: "#c9a23e", w: "#5a3a22", o: "#2e1e16" };

/** A ladder leaning on a tree, and the picker on it with a basket. */
const LADDER = [
  "....l.l",
  "...h.lll",
  "..sss.l.l",
  "..ccc.lll",
  "..cbb.l.l",
  "..p..lll.",
  "....l.l..",
  "....lll..",
  "...l.l...",
  "...lll...",
  "..l.l....",
];
const LADDER_KEYS = { l: "#d9b77a", h: "#7a4a26", s: "#e8c4a0", c: "#b5471f", b: "#c9a23e", p: "#2e2a36" };

/** A fresh graft: the scion's young leaves (in winter its buds) on a cut branch, bound with pale raffia. */
const GRAFT = ["..gG..", ".gGgG.", "..gg..", "...r..", "..rr..", ".dd...", "dd...."];
const GRAFT_KEYS = {
  spring: { g: "#7fb83a", G: "#b5e05a", r: "#f2e6c4", d: "#5a3a22" },
  summer: { g: "#5e9a32", G: "#8ec84a", r: "#f2e6c4", d: "#5a3a22" },
  autumn: { g: "#c8a030", G: "#e8c850", r: "#f2e6c4", d: "#5a3a22" },
  winter: { g: "#a8845a", G: "#d4b486", r: "#fbf3df", d: "#5a3a22" }, // plump buds, paler than the bare wood
};

function sprite(ctx, rows, keys, x, y, v, dark) {
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      const ch = row[i];
      if (ch === ".") continue;
      ctx.fillStyle = dark ? nightColour(keys[ch], 0.8) : keys[ch];
      ctx.fillRect((x + i - v.left) * v.scale, (y + j - v.top) * v.scale, v.scale, v.scale);
    }
  });
}

export class Windows {
  /**
   * stage: the hero's Stage. still: reduced motion. dark(), season(): the theme and the hero's season now.
   * crops(key, rect): a Promise of { day, night } (Uint32Arrays of the rect) for a season the hero is not showing.
   * marks: the painted world's marks (to find the trees). onWant(): the windows on screen have changed.
   */
  constructor({ stage, still, dark, season, crops, marks, onWant, live = null }) {
    this.stage = stage;
    this.live = live; // the living scene: its moon is left out of a window that would cut it in two
    this.still = still;
    this.dark = dark;
    this.season = season;
    this.cropsFor = crops;
    this.onWant = onWant;
    this.list = [];
    this.pieces = new Map(); // season → { rect, day, night } (canvases), or a Promise of it
    this.setMarks(marks);
    for (const el of document.querySelectorAll("[data-window]")) {
      const c = el.querySelector("canvas");
      if (!c) continue;
      const [fx, fy, span] = parse(el.dataset.window);
      this.list.push({
        el,
        c,
        ctx: c.getContext("2d", { alpha: false }),
        framing: windowFraming(fx, fy, span, el.dataset.pin ? parse(el.dataset.pin) : null),
        fx,
        fy,
        span,
        key: el.dataset.windowSeason || null,
        mark: el.dataset.mark || null,
        pin: el.dataset.pin ? parse(el.dataset.pin) : null,
        v: null,
        seen: false,
      });
    }
    // the season windows' pieces: a rectangle around their centre, enough for any magnification they get
    const s = this.list.find((w) => w.key);
    if (s) {
      const x = clamp(s.fx - s.span, 0, W - 1);
      const y = clamp(s.fy - s.span, 0, H - 1);
      this.rect = [x, y, Math.min(W - x, 2 * s.span), Math.min(H - y, 2 * s.span)];
    }
    this.show = (t) => {
      for (const w of this.list) if (w.seen && this.isLive(w)) this.paint(w, t);
    };
    stage.viewers.add(this.show);
    if ("IntersectionObserver" in window) {
      const io = new IntersectionObserver((entries) => {
        for (const e of entries) {
          const w = this.list.find((x) => x.el === e.target);
          if (!w) continue;
          w.seen = e.isIntersecting;
          if (w.seen) this.paint(w, stage.now());
        }
        this.onWant();
      });
      for (const w of this.list) io.observe(w.el);
      // the other seasons' pieces are painted when the year comes near
      const year = this.list.find((w) => w.key);
      if (year) {
        const near = new IntersectionObserver(
          (entries) => {
            if (!entries.some((e) => e.isIntersecting)) return;
            near.disconnect();
            this.fetchPieces();
          },
          { rootMargin: "1200px 0px" }
        );
        near.observe(year.el);
      }
    } else {
      for (const w of this.list) w.seen = true;
      this.fetchPieces();
    }
    this.layout();
  }

  setMarks(marks) {
    this.trees = ((marks && marks.orchard) || []).filter((o) => o.where !== "village");
    this.barn = marks && marks.spots ? marks.spots.barn : null;
  }

  /** A window shows the hero's world, alive, unless it is a season the hero is not showing. */
  isLive(w) {
    return !w.key || w.key === this.season();
  }

  /** Some window that runs with the stage is on screen. */
  wanted() {
    return this.list.some((w) => w.seen && this.isLive(w));
  }

  /** Size every canvas for its box, and draw it. */
  layout() {
    const dpr = window.devicePixelRatio || 1;
    for (const w of this.list) {
      const box = w.c.parentElement.getBoundingClientRect();
      if (!box.width || !box.height) continue;
      const v = w.framing(box, dpr);
      w.v = v;
      w.c.width = v.cols * v.scale;
      w.c.height = v.rows * v.scale;
      w.c.style.width = `${w.c.width / dpr}px`;
      w.c.style.height = `${w.c.height / dpr}px`;
      this.paint(w, this.stage.now());
    }
  }

  /** Draw one window: from the stage's frame at time t, or from its season's piece. */
  paint(w, t) {
    const v = w.v;
    if (!v) return;
    const { ctx } = w;
    ctx.imageSmoothingEnabled = false;
    if (this.isLive(w)) {
      const s = this.stage;
      if (!s.sky) return;
      // the moon (its disc and the nearest of its halo) whole in the window, or not at all
      const live = this.live;
      const m = live && live.moon;
      const cut = m && (m.x - 8 < v.left || m.x + 8 >= v.left + v.cols || m.y - 8 < v.top || m.y + 8 >= v.top + v.rows);
      if (cut) live.moon = null;
      s.render(t, v.left, v.top, v.cols, v.rows);
      if (cut) live.moon = m;
      s.pctx.putImageData(s.image, 0, 0, v.left, v.top + ABOVE, v.cols, v.rows);
      ctx.drawImage(s.pic, v.left, v.top + ABOVE, v.cols, v.rows, 0, 0, v.cols * v.scale, v.rows * v.scale);
    } else {
      const piece = this.pieces.get(w.key);
      if (!piece || piece.then) {
        // on its way: the season's field, quietly dithered (an opaque canvas would otherwise be black)
        this.waiting(w);
        return;
      }
      const src = this.dark() ? piece.night : piece.day;
      const [x0, y0] = piece.rect;
      ctx.fillStyle = this.dark() ? "#1b2232" : "#7d9a5a";
      ctx.fillRect(0, 0, w.c.width, w.c.height);
      ctx.drawImage(src, v.left - x0, v.top - y0, v.cols, v.rows, 0, 0, v.cols * v.scale, v.rows * v.scale);
    }
    this.marks(w);
  }

  /** A season's piece not painted yet: its colours, in the window's own pixels, dithered darker towards the foot. */
  waiting(w) {
    const { ctx, v } = w;
    const [a, b] = WAITING[this.dark() ? "night" : w.key] || WAITING.autumn;
    ctx.fillStyle = a;
    ctx.fillRect(0, 0, w.c.width, w.c.height);
    ctx.fillStyle = b;
    for (let y = 0; y < v.rows; y++) {
      const level = 2 + Math.floor((y / v.rows) * 7); // of 16: a little more shade low down
      for (let x = 0; x < v.cols; x++) if (BAYER[((y & 3) << 2) | (x & 3)] < level) ctx.fillRect(x * v.scale, y * v.scale, v.scale, v.scale);
    }
  }

  /** What we draw into the picture: the cart, the ladder, the graft, the pin. */
  marks(w) {
    const { ctx, v } = w;
    const dark = this.dark();
    if (w.mark === "gate" && this.barn) {
      const g = this.barn.gate;
      sprite(ctx, CART, CART_KEYS, g.x - 13, g.y - 7, v, dark);
    } else if (w.mark === "ladder" && this.trees.length) {
      const t = nearest(this.trees, w.fx, w.fy);
      sprite(ctx, LADDER, LADDER_KEYS, Math.round(t.x + t.crown.rx) - 6, t.y - 10, v, dark);
    } else if (w.mark === "graft" && this.trees.length) {
      const g = this.graftOn(w);
      if (g) {
        const keys = GRAFT_KEYS[(w.key || this.season())] || GRAFT_KEYS.spring;
        sprite(ctx, GRAFT, keys, g.x, g.y, v, dark);
      }
    }
    if (w.pin) {
      const [px, py] = w.pin;
      PIN.forEach((row, j) => {
        [...row].forEach((ch, i) => {
          if (ch === ".") return;
          ctx.fillStyle = dark && ch === "r" ? "#d8622f" : PIN_KEYS[ch];
          ctx.fillRect((px + i - 3 - v.left) * v.scale, (py + j - PIN.length + 1 - v.top) * v.scale, v.scale, v.scale);
        });
      });
    }
  }

  /**
   * Where the fresh graft goes: on the crown of a fruit or nut tree (not the chapel's planes, not the hedge's shrubs)
   * the window shows whole, in front of whatever stands there, nearest the window's middle.
   */
  graftOn(w) {
    const { v } = w;
    const depth = this.live && this.live.world ? this.live.world.land.g.depth : null;
    const at = (t) => ({ x: Math.round(t.crown.x + t.crown.rx * 0.6) - 2, y: Math.round(t.crown.y - t.crown.ry * 0.8) - 5 });
    let best = null;
    for (const t of this.trees) {
      if (!["apple", "pear", "cherry", "plum", "walnut"].includes(t.species)) continue;
      const g = at(t);
      if (g.x < v.left + 2 || g.y < v.top + 2 || g.x + GRAFT[0].length > v.left + v.cols - 2 || g.y + GRAFT.length > v.top + v.rows - 2) continue;
      // the scion's foot, where it sits on the crown, must not be behind something nearer (the chapel, a roof)
      const foot = (g.y + GRAFT.length) * W + g.x + 1;
      if (depth && t.d && depth[foot] && depth[foot] < t.d - 6) continue;
      const d = (t.crown.x - (v.left + v.cols / 2)) ** 2 + (t.crown.y - (v.top + v.rows / 2)) ** 2;
      if (!best || d < best.d) best = { ...g, d };
    }
    return best;
  }

  /** The other seasons' pieces, painted by the worker one after the other. */
  async fetchPieces() {
    if (!this.rect) return;
    const keys = [...new Set(this.list.filter((w) => w.key).map((w) => w.key))];
    for (const key of keys) if (key !== this.season()) await this.piece(key);
  }

  piece(key) {
    if (this.pieces.has(key)) return this.pieces.get(key);
    const [x, y, w, h] = this.rect;
    const job = this.cropsFor(key, this.rect).then((got) => {
      if (!got) {
        this.pieces.delete(key);
        return null;
      }
      const canvas = (px) => {
        const c = document.createElement("canvas");
        c.width = w;
        c.height = h;
        c.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(px.buffer, px.byteOffset, px.byteLength), w, h), 0, 0);
        return c;
      };
      const done = { rect: [x, y], day: canvas(got.day), night: canvas(got.night) };
      this.pieces.set(key, done);
      for (const win of this.list) if (win.key === key && !this.isLive(win)) this.paint(win, 0);
      return done;
    });
    this.pieces.set(key, job);
    return job;
  }

  /**
   * The theme, the weather or the season changes: the windows on screen dissolve into it, as the hero does. Call
   * before the change; the live ones are drawn anew underneath by the stage, the stills here, once it is made.
   */
  dissolveAll() {
    const after = [];
    for (const w of this.list) {
      if (!w.seen || !w.v) continue;
      dissolve(w.c, w.v.scale, () => after.push(w), this.still);
    }
    return () => {
      for (const w of after) this.paint(w, this.stage.now());
    };
  }

  /** The hero's season has turned: the window that was live holds its piece now, and the new one lives. */
  seasonTurned() {
    // (the gold frame of the season now is main.js's markSeason())
    const was = this.list.find((w) => w.key && !this.isLive(w) && !this.pieces.has(w.key));
    if (was && this.rect) this.piece(was.key);
    this.layout(); // the frame of the season now is thicker
    this.onWant();
  }
}

function nearest(list, x, y) {
  let best = null;
  let bd = Infinity;
  for (const o of list) {
    const d = (o.x - x) ** 2 + (o.y - y) ** 2;
    if (d < bd) {
      bd = d;
      best = o;
    }
  }
  return best;
}
