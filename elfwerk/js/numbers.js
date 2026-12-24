// The big numbers count up once, in eleven steps, when they first come into view. The number in the page is always the real one;
// what counts is a second copy that only eyes see.

const STEPS = 11, LONG = 500;

export function startNumbers() {
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const seen = new IntersectionObserver((list) => {
    for (const { target, isIntersecting } of list) {
      if (!isIntersecting) continue;
      seen.unobserve(target);
      if (!still.matches) count(target);
    }
  }, { threshold: 1 });
  for (const el of document.querySelectorAll("[data-count]")) seen.observe(el);
}

function count(el) {
  const text = el.textContent, [figure] = text.match(/\d+(?:[.,]\d+)?/), mark = figure.match(/[.,]/)?.[0], digits = mark ? figure.split(mark)[1].length : 0;
  const to = parseFloat(figure.replace(",", ".")), copy = Object.assign(document.createElement("span"), { className: "count" });
  copy.setAttribute("aria-hidden", "true");
  el.classList.add("is-counting");
  el.append(copy);
  const start = performance.now();
  const timer = setInterval(() => {
    const step = Math.min(STEPS, Math.ceil(((performance.now() - start) / LONG) * STEPS));
    copy.textContent = text.replace(figure, ((to * step) / STEPS).toFixed(digits).replace(".", mark ?? "."));
    if (step < STEPS) return;
    clearInterval(timer);
    copy.remove();
    el.classList.remove("is-counting");
  }, LONG / STEPS);
  copy.textContent = text.replace(figure, (0).toFixed(digits).replace(".", mark ?? "."));
}
