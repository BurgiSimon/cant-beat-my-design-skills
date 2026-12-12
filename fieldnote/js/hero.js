// The cover (p. 001): Lifelike Heroes' Meadow, mounted live. The photograph of it stands until the field is drawn
// (and for good without WebGL). The cover's foot sows a flower and sends a gust; the masthead's Sound switch is the
// wind's. As the contents page turns over the cover, the cover is held still under it and goes into its shadow.
// A deep link far down the page leaves the field unbuilt until the reader comes back up to it.
import mount from "./meadow/index.js";
import { $, html, calm, gsap, ScrollTrigger, emit, on, onScreen, sound } from "./core.js";

// what the intro waits on: progress 0..1 (textures, then compiling), and ready (resolves "live" or "static"). state is
// "deferred" while a deep link keeps the field unbuilt; ready waits on until it is built.
const listeners = new Set();
let resolveReady;
export const hero = { scene: null, progress: 0, state: "loading", ready: new Promise((r) => (resolveReady = r)) };

// What holds the field still (it draws nothing then, and its wind is not heard): the contents lying over it ("under"),
// the intro's sheet over it ("intro"). It runs again when nothing holds it, so one never lets go of another's hold.
const holds = new Set();
export const hold = (why, held = true) => {
  const was = holds.size > 0;
  if (held) holds.add(why);
  else holds.delete(why);
  if ((holds.size > 0) !== was) hero.scene?.update({ paused: !was });
};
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
  const build = () => {
    hero.state = "loading";
    try {
      hero.scene = mount(stage, { sound: sound.on, onProgress: report });
    } catch (err) {
      console.error("[fieldnote] the cover could not start; the photograph stands.", err);
      report(1, "static");
      return;
    }
    if (holds.size) hero.scene.update({ paused: true });
  };
  // A page that opens far below the cover (a deep link to #clouds, a reload far down) does not load, compile and draw
  // the field first, ahead of the pages in view: the photograph stands until the reader comes within a screen of it.
  // Where the reader lands is measured from the link's target (the browser may not have gone there yet), and from
  // the page's own place otherwise.
  let target = null;
  if (html.classList.contains("is-deep")) {
    try {
      target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    } catch {}
  }
  const base = stage.getBoundingClientRect().bottom;
  const away = target && !root.contains(target) ? target.getBoundingClientRect().top - base : -base;
  if (away > innerHeight) {
    hero.state = "deferred";
    const off = onScreen(stage, (near) => near && (off(), build()), "100% 0px");
  } else {
    build();
    if (!hero.scene) return;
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
  const cover = (st) => hold("under", st.progress >= 1);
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
