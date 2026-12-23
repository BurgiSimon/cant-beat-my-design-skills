// The list of all stops: a dialog on limestone, opened by the dial or by "Menu". Its links are the page's own anchors, so choosing
// one closes the dialog and the browser does the rest.

import { dial, upTo } from "./dial.js";
import { found, write } from "./keep.js";

export function startList(words) {
  const box = document.querySelector("#stops"), links = [...box.querySelectorAll("[data-to]")];
  const face = box.querySelector("[data-big-dial]"), count = box.querySelector("[data-found]"), forget = box.querySelector("[data-forget]");
  let stop = 1;

  const show = () => {
    const n = found().size;
    face.innerHTML = dial({ hour: stop, gold: upTo(stop) });
    count.textContent = words.found.replace("{n}", n);
    forget.hidden = n === 0;
    for (const a of links) +a.dataset.to === stop ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current");
  };

  for (const b of document.querySelectorAll("[data-list]")) {
    b.hidden = false;
    b.addEventListener("click", () => {
      show();
      box.showModal();
    });
  }
  box.addEventListener("click", (e) => {
    const r = box.getBoundingClientRect(), beside = e.target === box && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom);
    if (beside || e.target.closest("a, [data-close], [data-fly]")) box.close();
  });
  forget.addEventListener("click", () => {
    write("fountains", null);
    document.dispatchEvent(new CustomEvent("elfwerk:found", { detail: { id: null, n: 0 } }));
    box.querySelector("[data-close]").focus();
  });
  document.addEventListener("elfwerk:found", show);
  document.addEventListener("elfwerk:stop", ({ detail }) => { stop = detail.to; });
}
