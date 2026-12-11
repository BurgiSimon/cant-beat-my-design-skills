// Loggia — Entrance — the threshold (the arch). Placeholder: the entrance agent replaces this file (it owns the
// preloader and so the page's is-ready moment).
export default function init() {
  clearTimeout(window.__loggiaFallback);
  document.documentElement.classList.add("is-ready");
}
