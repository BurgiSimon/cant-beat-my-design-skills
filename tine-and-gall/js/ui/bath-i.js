// Pl. I, the swatches: pointing at a colour outlines it in the bath (a 1 px rubric line around every region of that
// pigment); clicking isolates it (a radial front from the swatch turns every other pigment into an engraving).
import { gsap } from "gsap";
import { store } from "../core/store.js";
import { hoverTl } from "../core/motion.js";
import { PIGMENTS, PLATES, qsa } from "../core/util.js";

export function initBathI({ bath, frame }) {
  const st = store.state;
  const swatches = qsa(".swatch");
  const iso = { pigment: -1, x: 0, y: 0, progress: 0 };
  let open = null; // the swatch whose pigment is isolated
  let hovered = null;
  const outline = { v: 0 };

  const pushIso = () => bath.setIsolate({ pigment: iso.pigment, x: iso.x, y: iso.y, progress: iso.progress });
  const pushOutline = () => bath.setOutline({ pigment: hovered ? +hovered.dataset.pigment - 1 : -1, pulse: outline.v });

  swatches.forEach((sw) => {
    const chip = sw.querySelector(".swatch__chip");
    const tl = hoverTl(sw, (t) => {
      t.fromTo(chip, { scale: 1 }, { scale: 1.35, duration: 0.6 }, 0);
    });
    // the outline follows the hover timeline, so an interrupted hover fades its line out from where it is
    const on = () => {
      hovered = sw;
      gsap.to(outline, { v: 1, duration: st.calm ? 0 : 0.3, ease: "expo.out", overwrite: true, onUpdate: pushOutline });
      pushOutline();
    };
    const off = () => {
      gsap.to(outline, {
        v: 0,
        duration: st.calm ? 0 : 0.3,
        ease: "expo.out",
        overwrite: true,
        onUpdate: pushOutline,
        onComplete: () => {
          if (hovered === sw) hovered = null;
          pushOutline();
        },
      });
    };
    sw.addEventListener("pointerenter", (e) => e.pointerType !== "touch" && on());
    sw.addEventListener("pointerleave", (e) => e.pointerType !== "touch" && off());
    sw.addEventListener("focus", () => sw.matches(":focus-visible") && on());
    sw.addEventListener("blur", off);
    sw.addEventListener("click", () => toggle(sw, tl));
  });

  function toggle(sw, tl) {
    if (open === sw) return close();
    if (open) close(true);
    open = sw;
    const n = +sw.dataset.pigment;
    const p = PIGMENTS[n - 1];
    const r = sw.querySelector(".swatch__chip").getBoundingClientRect();
    iso.pigment = n - 1;
    iso.x = r.left + r.width / 2;
    iso.y = r.top + r.height / 2;
    sw.setAttribute("aria-pressed", "true");
    gsap.killTweensOf(iso);
    const spec = sw.querySelector(".swatch__spec")?.textContent || "";
    // a colour this bath was not thrown with: nothing to isolate, so nothing is engraved; the caption says so
    if (!(PLATES[st.plate]?.pigs || []).includes(n)) {
      iso.pigment = -1;
      iso.progress = 0;
      pushIso();
      frame?.captionOverride({ a: `${p.no} ${p.name} — not in this bath`, b: spec, c: "Nothing isolated", plate: `${p.no} ${p.short}` });
      tl?.on?.();
      return;
    }
    if (st.calm) {
      iso.progress = 1;
      pushIso();
    } else gsap.fromTo(iso, { progress: 0 }, { progress: 1, duration: 0.8, ease: "none", onUpdate: pushIso });
    frame?.captionOverride({ a: `Isolated — ${p.no} ${p.name}`, b: spec, c: "Every other colour engraved", plate: `${p.no} ${p.short}` });
    tl?.on?.();
  }

  function close(instant = false) {
    if (!open) return;
    open.setAttribute("aria-pressed", "false");
    open = null;
    gsap.killTweensOf(iso);
    const done = () => {
      iso.pigment = -1;
      iso.progress = 0;
      pushIso();
    };
    if (instant || st.calm) done();
    else gsap.to(iso, { progress: 0, duration: 0.5, ease: "none", onUpdate: pushIso, onComplete: done });
    frame?.captionOverride(null);
  }

  // leaving the chapter (or a Pull) puts the bath back as it was
  store.on("section", ({ plate }) => plate !== 1 && close(true));
  store.on("pull", () => close(true));
  addEventListener("keydown", (e) => e.key === "Escape" && open && close());

  return { close };
}
