// The eleven rules. Every row is a <details> and works without this script, which adds the picture of the fountain, marks the ones
// already found, and ties the rows to the numbers in the picture: `elfwerk:rule` {id} says which row is open or under the pointer.

import { fountain } from "./faces.js";
import { icon } from "./icons.js";
import { found } from "./keep.js";

export function startRules() {
  const rows = [...document.querySelectorAll("[data-rule]")];
  const say = (id) => document.dispatchEvent(new CustomEvent("elfwerk:rule", { detail: { id } }));
  const open = () => +(rows.find((r) => r.open)?.dataset.rule ?? 0);

  for (const row of rows) {
    const id = +row.dataset.rule;
    row.addEventListener("toggle", () => {
      if (row.open) row.querySelector("[data-fountain-picture]").innerHTML = fountain(id);
      say(open());
    });
    row.addEventListener("pointerenter", () => say(id));
    row.addEventListener("pointerleave", () => say(open()));
  }

  const mark = () => {
    const have = found();
    for (const row of rows) {
      const el = row.querySelector("[data-found-mark]");
      el.hidden = !have.has(+row.dataset.rule);
      if (!el.hidden && !el.firstElementChild) el.insertAdjacentHTML("afterbegin", icon("running"));
    }
  };
  document.addEventListener("elfwerk:found", mark);
  mark();

  // a number in the picture opens its row
  document.querySelector(".signs").addEventListener("click", ({ target }) => {
    const row = rows.find((r) => r.dataset.rule === target.closest("[data-fountain]")?.dataset.fountain);
    if (!row) return;
    row.open = true;
    row.querySelector("summary").focus();
  });
}
