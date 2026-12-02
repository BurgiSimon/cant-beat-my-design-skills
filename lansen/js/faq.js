// FAQ: an accordion of buttons (aria-expanded / aria-controls), one answer open at a time. Arrow keys, Home and End move
// between the questions. The row of eight pixels beside the title marks which one is open. Without this file every
// answer is simply shown; under reduced motion everything opens and closes instantly (CSS).
import { $, $$ } from "./core.js";

export default function init(root) {
  const items = $$("[data-faq-item]", root);
  if (!items.length) return;
  const buttons = items.map((it) => $(".faq__btn", it));
  const cells = $$("[data-faq-cells] i", root);
  const count = $("[data-faq-count]", root);
  const pad = (n) => String(n).padStart(2, "0");

  const mark = () => {
    const open = items.findIndex((it) => it.classList.contains("is-open"));
    cells.forEach((c, i) => c.classList.toggle("is-on", i === open));
    if (count) count.textContent = open >= 0 ? `${pad(open + 1)} / ${pad(items.length)}` : `${items.length} questions`;
  };
  const set = (i, open) => {
    items[i].classList.toggle("is-open", open);
    buttons[i].setAttribute("aria-expanded", String(open));
  };

  // collapse what isn't open (the markup rests with every answer shown) at once, not with the 720 ms transition:
  // the page below must have its final height before the scroll triggers measure it
  root.classList.add("is-still", "is-enhanced");
  items.forEach((it, i) => set(i, it.classList.contains("is-open")));
  mark();
  root.offsetHeight;
  requestAnimationFrame(() => root.classList.remove("is-still"));

  buttons.forEach((btn, i) => {
    btn.addEventListener("click", () => {
      const open = btn.getAttribute("aria-expanded") !== "true";
      if (open) items.forEach((_, j) => j !== i && set(j, false));
      set(i, open);
      mark();
    });
    btn.addEventListener("keydown", (e) => {
      const last = buttons.length - 1;
      const to = { ArrowDown: i === last ? 0 : i + 1, ArrowUp: i === 0 ? last : i - 1, Home: 0, End: last }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      buttons[to].focus();
    });
  });
}
