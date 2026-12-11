// Loggia — Entrance: the preloader (first visit in a tab). A new moon in the middle of the blue waxes as the
// threshold's four planes arrive: its lit part is in proportion to the bytes in (real ones: each plane's file, as it
// lands), up to the very crescent painted in the sky, so that when it flies up to the painted moon and shrinks onto
// it, the two are one. Meanwhile a line in mono counts the planes and the kilobytes; the wordmark waits above the moon
// and, at the hand-off, flies up to the header's and is handed to it (emit("handover")).
import { $, clamp, damp, lerp, loop, gsap } from "./core.js";
import { preload, pickTier } from "./diorama.js";
import { SCENES } from "./scenes.js";

const LIT = 0.32; // the painted crescent's lit share of the disc (its terminator crosses 0.36 r left of the centre)
const R = 19.5; // the disc in the SVG's units (a 40 × 40 box)

/** The lit part of a moon whose lit limb faces left: k is the lit share of the disc (0 new .. 1 full). */
export function moonPath(k, r = R) {
  const rx = Math.abs(1 - 2 * k) * r;
  const sweep = k < 0.5 ? 1 : 0; // a crescent's terminator bulges toward the lit side, a gibbous moon's away from it
  return `M0,${-r} A${r},${r} 0 0 0 0,${r} A${rx.toFixed(3)},${r} 0 0 ${sweep} 0,${-r} Z`;
}

export class Preloader {
  constructor(el) {
    this.el = el;
    this.moon = $(".entrance__moon", el);
    this.lit = $(".entrance__moon-lit", el);
    this.veil = $(".entrance__veil", el);
    this.word = $(".entrance__wordmark", el);
    this.statusEl = $("[data-entrance-status]", el);
    this.status = $(".entrance__status", el);
    this.lit.setAttribute("transform", "rotate(18)"); // the painted crescent leans: its upper horn to the right
    this.shown = 0; // the lit share shown, eased toward the bytes
    this.target = 0;
    this.kb = 0;
    this.kbShown = 0;
    this.planes = 0;
    this.total = SCENES.arch.layers.length;
    this.draw();
    // the wordmark only once its own face is in (it is set in the header's Cormorant 400)
    const ready = document.fonts?.load('400 40px "Cormorant"') ?? Promise.resolve();
    Promise.race([ready, new Promise((r) => setTimeout(r, 900))]).then(() => this.word.classList.add("is-in"));
    // nothing scrolls under the curtain
    el.addEventListener("wheel", (e) => e.preventDefault(), { passive: false });
    el.addEventListener("touchmove", (e) => e.preventDefault(), { passive: false });
  }

  draw() {
    this.lit.setAttribute("d", moonPath(this.shown * LIT));
    const kb = Math.round(this.kbShown);
    this.statusEl.textContent = `Hanging the threshold · plane ${this.planes} of ${this.total} · ${kb.toLocaleString("en-GB")} kB`;
  }

  /** Fetch the threshold's planes, waxing as they land. Resolves once they are all in and the moon is the painted
   *  crescent, after at least `min` s and at most `max` s (then regardless: the still is there), with whether the
   *  planes arrived. */
  load({ tier = pickTier(), min = 0.9, max = 6 } = {}) {
    const layers = SCENES.arch.layers;
    const bytes = layers.reduce((s, L) => s + (L.kb?.[tier] ?? 0), 0) || 1;
    const born = performance.now();
    let arrived = false;
    let failed = false;
    preload(["arch"], {
      tier,
      onLayer: ({ kb, done }) => {
        this.planes = done;
        this.kb += kb;
        this.target = this.kb / bytes;
      },
    }).then(
      () => (arrived = true),
      () => (failed = true),
    );
    return new Promise((resolve) => {
      let stop = null;
      const finish = () => {
        stop?.();
        clearTimeout(cap);
        if (arrived) {
          this.shown = 1;
          this.kbShown = this.kb;
        }
        this.draw();
        resolve(arrived);
      };
      const cap = setTimeout(finish, max * 1000);
      // the moon and the count follow the bytes smoothly, and take at least `min` to fill (a fast load still reads
      // as a count); they never run ahead of what has landed
      stop = loop((t, dt) => {
        const age = (performance.now() - born) / 1000;
        this.shown = Math.min(damp(this.shown, this.target, 5, dt), age / min, this.target);
        this.kbShown = Math.min(damp(this.kbShown, this.kb, 7, dt), this.kb);
        if (this.target - this.shown < 0.004 && age >= min) this.shown = this.target;
        if (this.kb - this.kbShown < 0.5) this.kbShown = this.kb;
        this.draw();
        if ((arrived && this.shown >= 1 && this.kbShown >= this.kb) || (failed && age >= min)) finish();
      });
    });
  }

  /**
   * The hand-off. The curtain lifts (it is the sky's own blue: the cut is invisible), the moon flies up along a low
   * arc to the painted moon and shrinks onto it. `target()` is asked every frame for the painted moon: { x, y, d } in
   * client px (its centre and diameter); `onLand(k)` follows the last stretch (0..1), as the two become one.
   * Meanwhile the wordmark goes to the header: straight up first, clear of the middle of the screen before the title
   * rises there, then along to the header's own word (`wordTo()`: its client rect), shrinking to its size; there it is
   * handed over (`onWordmark(rect)`) and this one goes, so the header's takes its place without a move. With nowhere to
   * go it is handed over where it is at `wordAt` s, and the header flies its own from there. Resolves when the moon is
   * down.
   */
  handOff({ target, onLand, wordTo, onWordmark, duration = 1.05, wordAt = 0.06, wordFor = 0.95 }) {
    const box = this.moon.getBoundingClientRect();
    const from = { x: box.left + box.width / 2, y: box.top + box.height / 2, d: (box.width * (2 * R)) / 40 };
    const word = this.word;
    const give = (rect) => {
      word.style.transition = "none";
      word.style.opacity = "0";
      onWordmark?.(rect);
    };
    return new Promise((resolve) => {
      if (!gsap) {
        give(word.getBoundingClientRect());
        onLand?.(1);
        resolve();
        return;
      }
      const tl = gsap.timeline({ onComplete: resolve });
      const s = { t: 0, land: 0 };
      tl.to(this.status, { opacity: 0, y: -6, duration: 0.3, ease: "power2.out" }, 0);
      tl.to(this.veil, { opacity: 0, duration: 0.38, ease: "power1.inOut" }, 0.08);
      tl.to(
        s,
        {
          t: 1,
          duration,
          ease: "power2.inOut",
          onUpdate: () => {
            const to = target();
            if (!to) return;
            const e = s.t;
            // a low arc, as a moon crosses a sky
            const x = lerp(from.x, to.x, e);
            const y = lerp(from.y, to.y, e) - Math.sin(Math.PI * e) * Math.min(90, Math.abs(to.y - from.y) * 0.35);
            const k = lerp(1, to.d / from.d, Math.pow(e, 0.8));
            this.moon.style.transform = `translate(${x - from.x}px, ${y - from.y}px) scale(${k})`;
            // the last stretch: the painted moon comes out from under the sky as this one goes
            const land = clamp((e - 0.86) / 0.14);
            this.moon.style.opacity = String(1 - land);
            if (land !== s.land) onLand?.((s.land = land));
          },
        },
        0.04,
      );
      tl.call(
        () => {
          const a = word.getBoundingClientRect();
          const b = wordTo?.();
          if (!b) return give(a);
          // up (an ease-out) faster than along (an ease-in-out): the two arrive together, from above the title
          const w = { t: 0 };
          const up = (t) => 1 - Math.pow(1 - t, 3);
          const along = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
          const k = b.width / a.width;
          gsap.to(w, {
            t: 1,
            duration: wordFor,
            ease: "none",
            onUpdate: () => {
              const ax = along(w.t);
              const sc = lerp(1, k, ax);
              word.style.transform = `translate(${(b.left - a.left) * ax}px, ${(b.top - a.top) * up(w.t)}px) scale(${sc})`;
            },
            onComplete: () => give(b),
          });
        },
        null,
        wordAt,
      );
    });
  }

  /** Done: the curtain comes down for good. */
  release() {
    this.el.remove();
  }
}
