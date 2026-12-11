// The cover (p. 001): Lifelike Heroes' Meadow, mounted live. The photograph of it stands until the field is drawn
// (and for good without WebGL). The cover's foot sows a flower and sends a gust; the masthead's Sound switch is the
// wind's. As the contents page turns over the cover, the cover is held still under it and goes into its shadow.
import mount from "./meadow/index.js";
import { $, calm, gsap, ScrollTrigger, emit, on, sound } from "./core.js";

// what the intro waits on: progress 0..1 (textures, then compiling), and ready (resolves "live" or "static")
const listeners = new Set();
let resolveReady;
export const hero = { scene: null, progress: 0, state: "loading", ready: new Promise((r) => (resolveReady = r)) };
export const onProgress = (fn) => {
  listeners.add(fn);
  fn(hero.progress, hero.state);
  return () => listeners.delete(fn);
};

export default function init(root) {
  const stage = $("[data-scene]", root);
  const frame = $("[data-cover-frame]", root);
  if (!stage) return;

  const report = (p, what) => {
    hero.progress = Math.max(hero.progress, p);
    if (what === "live" || what === "static") {
      hero.state = what;
      root.classList.toggle("is-drawn", what === "live");
      root.classList.toggle("is-still", what === "static");
      resolveReady(what);
    }
    listeners.forEach((fn) => fn(hero.progress, what));
  };
  try {
    hero.scene = mount(stage, { sound: sound.on, onProgress: report });
  } catch (err) {
    console.error("[fieldnote] the cover could not start; the photograph stands.", err);
    report(1, "static");
    return;
  }
  // the word on the photograph stands where the scene says the steel one does
  const word = $(".cover__word", root);
  if (word && frame && window.ResizeObserver) {
    const measure = () => {
      const cs = getComputedStyle(stage);
      for (const k of ["--title-size", "--title-top"]) {
        const v = cs.getPropertyValue(k).trim();
        if (v) frame.style.setProperty(k, v);
      }
    };
    measure();
    new ResizeObserver(measure).observe(stage);
  }
  // a context lost later (or restored) is the scene's to show; the cover follows its classes
  new MutationObserver(() => {
    const live = stage.classList.contains("is-live");
    root.classList.toggle("is-drawn", live);
    root.classList.toggle("is-still", stage.classList.contains("is-static"));
  }).observe(stage, { attributes: true, attributeFilter: ["class"] });

  // ── the cover's foot ──
  const sow = $("[data-hero-sow]", root);
  const gust = $("[data-hero-gust]", root);
  sow?.addEventListener("click", () => {
    hero.scene?.action("sow");
    emit("hero:sow");
  });
  let blowing = 0;
  gust?.addEventListener("click", () => {
    hero.scene?.action("gust");
    emit("hero:gust");
    if (calm) return;
    // the button stays lit while the front crosses the field (about as long as it takes)
    gust.classList.add("is-blowing");
    clearTimeout(blowing);
    blowing = setTimeout(() => gust.classList.remove("is-blowing"), 4200);
  });
  on("sound", (v) => hero.scene?.update({ sound: v }));

  // the cursor names what a click does: one flower, or (once a drag has begun) a row
  let down = null;
  stage.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" && e.button === 0) down = { x: e.clientX, y: e.clientY };
  });
  addEventListener("pointermove", (e) => {
    if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 30) stage.dataset.cursor = "Sowing a row";
  });
  addEventListener("pointerup", () => {
    down = null;
    stage.dataset.cursor = "Sow";
  });

  // ── the page turns over the cover: hold it, and let it fall into the next page's shadow ──
  if (calm || !gsap || !ScrollTrigger) return;
  const veil = $(".cover__veil", root);
  const foot = [$(".cover__foot", root), $(".cover__lines", root)].filter(Boolean);
  // once the contents lie over all of it, the cover is out of sight: the field stops drawing and its wind goes quiet
  // until the page comes back down to it
  const cover = (st) => hero.scene?.update({ paused: st.progress >= 1 });
  ScrollTrigger.create({
    trigger: root,
    start: "top top",
    end: "bottom top",
    pin: true,
    pinSpacing: false,
    anticipatePin: 1,
    onLeave: cover,
    onEnterBack: cover,
    onRefresh: cover,
  });
  const tl = gsap.timeline({
    defaults: { ease: "none" },
    scrollTrigger: { trigger: root, start: "top top", end: "bottom top", scrub: true },
  });
  // translate only (never scale): the scene measures its own box to frame the lens
  tl.to(frame, { yPercent: -9 }, 0).to(veil, { opacity: 0.72 }, 0).to(foot, { opacity: 0, y: -24, duration: 0.35 }, 0);
}
