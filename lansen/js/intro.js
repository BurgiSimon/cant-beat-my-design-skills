// The entrance. First visit in a tab: the logo's sixteen pixels gather on white while the meadow loads, counting up;
// the mark then flies to its place in the header and the morning mist lifts off the painting from the foot up while
// the headline rises letter by letter. A repeat visit (or a deep link) skips the count and only lifts the mist.
import { $, $$, html, calm, gsap, split, stopScroll, resumeScroll, emit } from "./core.js";
import { hero } from "./hero.js";

export default async function init() {
  // from here the intro owns the timing: the page's 6 s fallback (page.html) must not show everything mid-count and
  // have the entrance blank it again. Its own caps end it within seconds; if it ever fails, the page shows anyway.
  clearTimeout(window.__lansenFallback);
  try {
    await play();
  } catch (err) {
    $(".loader")?.style.setProperty("display", "none");
    if (gsap) gsap.set([$("[data-mark]"), $(".header__word"), $(".header__signin")].filter(Boolean), { clearProps: "opacity,transform" });
    resumeScroll();
    hero.ready.then((m) => m && (m.u.reveal = 1));
    html.classList.add("is-ready");
    throw err;
  }
}

async function play() {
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
    // what the count waits for: the type and the painting itself (its WebGL can finish while the mark flies)
    const progress = { v: 0 };
    let loaded = false;
    const still = $(".hero__still img");
    Promise.all([document.fonts?.ready, still?.decode?.().catch(() => {})]).then(() => (loaded = true));
    const started = performance.now();
    await new Promise((resolve) => {
      let prev = null;
      const tick = (now) => {
        // a frame's stamp can be older than the last one seen after a long task: never step backwards
        const dt = prev === null ? 0 : Math.max(0, Math.min(0.05, (now - prev) / 1000));
        prev = now;
        // ease toward 88% while loading, then run to 100 — never shorter than a breath (1.1 s)
        const ok = loaded && now - started > 1100;
        const target = ok ? 100 : 88;
        progress.v += (target - progress.v) * (1 - Math.exp(-dt * (ok ? 7 : 1.6)));
        pct.textContent = String(Math.max(0, Math.min(100, Math.round(progress.v))));
        if (ok && progress.v > 99.4) {
          pct.textContent = "100";
          resolve();
        } else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      // never longer than four seconds
      setTimeout(() => (loaded = true), 4000);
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
  // the headline shows only as its letters start to rise (not in the wait above, or it would sit there whole and
  // then vanish into the entrance)
  html.classList.add("is-ready");
  title.style.visibility = "visible";
  const tl = gsap.timeline({ onComplete: done });
  if (meadow) {
    meadow.u.reveal = first ? 0 : 0.35;
    tl.to(meadow.u, { reveal: 1, duration: first ? 3.2 : 1.8, ease: "power2.inOut" }, 0);
  } else {
    // WebGL is late (or absent): the still picture comes up out of the white instead, and when the live painting
    // arrives it takes over already clear, so nothing flashes back to white
    const still = $(".hero__still");
    if (still) tl.fromTo(still, { opacity: 0 }, { opacity: 1, duration: first ? 2.4 : 1.4, ease: "power2.inOut", clearProps: "opacity" }, 0);
    hero.ready.then((m) => m && (m.u.reveal = 1));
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
