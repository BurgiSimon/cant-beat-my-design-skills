// The entrance. First visit in a tab: the logo's sixteen pixels gather on white while the meadow loads, counting up;
// the mark then flies to its place in the header and the morning mist lifts off the painting from the foot up while
// the headline rises letter by letter. A repeat visit (or a deep link) skips the count and only lifts the mist.
import { $, $$, html, calm, gsap, split, stopScroll, resumeScroll, emit } from "./core.js";
import { hero } from "./hero.js";

export default async function init() {
  const title = $("[data-hero-title]");
  const sub = $("[data-hero-sub]");
  const cta = $("[data-hero-cta]");
  const header = $("[data-header]");
  const loader = $(".loader");

  const done = () => {
    html.classList.add("is-ready");
    try {
      sessionStorage.setItem("lansen:seen", "1");
    } catch {}
    emit("intro:done");
  };

  if (calm || !gsap || !title) {
    hero.meadow && (hero.meadow.u.reveal = 1);
    done();
    return;
  }

  const deep = html.classList.contains("is-deep") || scrollY > innerHeight * 0.5;
  const first = !html.classList.contains("is-repeat") && !deep;
  const ready = html.classList.contains("is-ready"); // the 6s fallback already showed everything

  // split the headline into characters (the hero's "beautifully." ripple uses them too)
  const lines = $$(".hero__line", title);
  const chars = lines.map((l) => split(l, "chars")?.chars ?? []);
  title.style.visibility = "visible";

  if (ready) {
    hero.ready.then((m) => m && (m.u.reveal = 1));
    done();
    return;
  }

  // ── the count, first visit only ──
  if (first && loader) {
    stopScroll();
    const pix = $$("i", $(".loader__mark", loader));
    const pct = $("[data-loader-pct]", loader);
    // the pixels pop in on a diagonal wave
    gsap.to(pix, {
      scale: 1,
      duration: 0.5,
      ease: "back.out(2.4)",
      stagger: { each: 0.045, grid: [4, 4], from: "start", axis: null },
    });
    const progress = { v: 0 };
    let loaded = false;
    hero.ready.then(() => (loaded = true));
    document.fonts?.ready.then(() => {});
    await new Promise((resolve) => {
      const tick = () => {
        // ease toward 90% while loading, then run to 100
        const target = loaded ? 100 : 90;
        progress.v += (target - progress.v) * (loaded ? 0.12 : 0.03);
        pct.textContent = String(Math.min(100, Math.round(progress.v)));
        if (loaded && progress.v > 99.4) {
          pct.textContent = "100";
          resolve();
        } else requestAnimationFrame(tick);
      };
      // never shorter than a breath, never longer than five seconds
      setTimeout(() => requestAnimationFrame(tick), 350);
      setTimeout(() => {
        loaded = true;
      }, 5000);
    });

    // the mark flies to the header
    const from = $(".loader__mark", loader).getBoundingClientRect();
    const to = $("[data-mark]", header).getBoundingClientRect();
    const mark = $(".loader__mark", loader);
    const line = $(".loader__line", loader);
    const headerMark = $("[data-mark]", header);
    gsap.set(headerMark, { opacity: 0 });
    gsap.set($(".header__word", header), { opacity: 0, x: -6 });
    gsap.set($(".header__signin", header), { opacity: 0, y: -6 });
    await gsap
      .timeline()
      .to(line, { opacity: 0, y: 6, duration: 0.35, ease: "power2.in" })
      .to(
        mark,
        {
          x: to.left + to.width / 2 - (from.left + from.width / 2),
          y: to.top + to.height / 2 - (from.top + from.height / 2),
          scale: to.width / from.width,
          duration: 1.0,
          ease: "expo.inOut",
        },
        0.15,
      )
      .then();
    gsap.set(headerMark, { opacity: 1 });
    loader.style.display = "none";
    resumeScroll();
  } else if (loader) {
    loader.style.display = "none";
  }

  // ── the meadow clears and the type rises ──
  const meadow = await Promise.race([hero.ready, new Promise((r) => setTimeout(() => r(null), 2500))]);
  html.classList.add("is-ready");
  const tl = gsap.timeline({ onComplete: done });
  if (meadow) {
    meadow.u.reveal = first ? 0 : 0.35;
    tl.to(meadow.u, { reveal: 1, duration: first ? 3.2 : 1.8, ease: "power2.inOut" }, 0);
  } else {
    // the painting is late (slow network): lift its mist whenever it arrives
    hero.ready.then((m) => m && gsap.to(m.u, { reveal: 1, duration: 2, ease: "power2.inOut" }));
  }
  const allChars = chars.flat();
  if (allChars.length) {
    tl.from(
      chars[0],
      { yPercent: 70, opacity: 0, filter: "blur(10px)", duration: 1.3, ease: "expo.out", stagger: 0.028 },
      first ? 0.35 : 0.1,
    );
    tl.from(
      chars[1] || [],
      { yPercent: 70, opacity: 0, filter: "blur(10px)", duration: 1.4, ease: "expo.out", stagger: 0.026 },
      first ? 0.62 : 0.25,
    );
    tl.set(allChars, { clearProps: "filter" });
  }
  tl.fromTo(sub, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 1.1, ease: "power3.out" }, first ? 1.0 : 0.45);
  tl.fromTo(
    cta,
    { opacity: 0, y: 14, scale: 0.96 },
    { opacity: 1, y: 0, scale: 1, duration: 1.1, ease: "power3.out", clearProps: "transform" },
    first ? 1.15 : 0.55,
  );
  if (first) {
    tl.to($(".header__word", header), { opacity: 1, x: 0, duration: 0.8, ease: "power3.out" }, 0.1);
    tl.to($(".header__signin", header), { opacity: 1, y: 0, duration: 0.8, ease: "power3.out", clearProps: "transform,opacity" }, 0.3);
  }
}
