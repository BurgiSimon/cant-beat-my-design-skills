// Day and night. The script in the page's head sets the theme before the first paint: the visitor's own choice, else the system's.
// The button changes it, and as long as nobody has chosen, the page follows the system.
//
// `elfwerk:theme` {theme} goes out at once and the picture starts to dissolve; the page's own colours change when the picture is
// half way, five steps later.

import { read, write } from "./keep.js";

const html = document.documentElement;
const HALF_WAY = 5 * 1000 / 15;

export function startTheme() {
  const system = matchMedia("(prefers-color-scheme: dark)"), still = matchMedia("(prefers-reduced-motion: reduce)");
  const buttons = document.querySelectorAll("[data-theme-toggle]");
  let theme = html.dataset.theme, timer = 0;

  const show = () => {
    html.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]').content = theme === "dark" ? "#0a1638" : "#4283cd";
    for (const b of buttons) b.setAttribute("aria-pressed", String(theme === "dark"));
  };
  const set = (to) => {
    if (to === theme) return;
    theme = to;
    clearTimeout(timer);
    document.dispatchEvent(new CustomEvent("elfwerk:theme", { detail: { theme } }));
    if (html.dataset.picture === "live" && !still.matches) timer = setTimeout(show, HALF_WAY);
    else show();
  };

  for (const b of buttons) {
    b.hidden = false;
    b.addEventListener("click", () => {
      set(theme === "dark" ? "light" : "dark");
      write("theme", theme);
    });
  }
  system.addEventListener("change", () => read("theme") || set(system.matches ? "dark" : "light"));
  // back from the other language, a page the browser has kept does not know what was chosen there
  addEventListener("pageshow", ({ persisted }) => persisted && set(read("theme") ?? (system.matches ? "dark" : "light")));
  show();
}
