// Lansen — entry. The page-wide modules run first; then each [data-module="name"] gets js/<name>.js (default export
// init(root)), in page order. The intro runs last so it can play what the hero has set up.
import { $$, run, startScroll, ScrollTrigger, calm, html } from "./core.js";

const GLOBAL = ["ui", "header", "dialogs", "reveals"];

async function boot() {
  startScroll();
  for (const name of GLOBAL) await run(name, document);

  const sections = $$("[data-module]");
  // the hero first (the intro waits on it), the rest without holding each other up
  const hero = sections.find((el) => el.dataset.module === "hero");
  if (hero) await run("hero", hero);
  await Promise.all(
    sections
      .filter((el) => el !== hero)
      .flatMap((el) => el.dataset.module.split(/\s+/).map((name) => run(name, el))),
  );
  await run("intro", document);

  if (ScrollTrigger) {
    // fonts and late images change heights: measure again once they are in. The sections start in parallel, so a
    // pin is not guaranteed to be made before the triggers below it: sort them into page order first.
    const refresh = () => {
      ScrollTrigger.sort();
      ScrollTrigger.refresh();
    };
    refresh();
    document.fonts?.ready.then(refresh);
    addEventListener("load", refresh, { once: true });
  }
  if (calm) html.classList.add("is-ready");
}

boot();
