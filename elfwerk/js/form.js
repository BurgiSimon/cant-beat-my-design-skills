// The form. Its messages appear when it is sent, and from then on while typing; the first wrong field gets the focus. Nothing is
// sent or kept: Elfwerk is invented, and the answer says so. Without this script the form opens the visitor's own mail program.

import { icon } from "./icons.js";

export function startForm(words) {
  const form = document.querySelector("[data-form]"), done = document.querySelector("[data-sent]");
  const fields = [...form.querySelectorAll("[data-check]")];
  let sent = false;

  const wrong = (el) => (el.dataset.check === "email" ? !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(el.value.trim()) : !el.value.trim());
  const check = (el) => {
    const bad = wrong(el), note = document.getElementById(`${el.id}-error`);
    el.setAttribute("aria-invalid", String(bad));
    note.innerHTML = bad ? icon("alert") : "";
    if (bad) note.append(words.errors[el.name]);
    note.hidden = !bad;
    return !bad;
  };

  form.noValidate = true;
  form.addEventListener("input", ({ target }) => sent && fields.includes(target) && check(target));
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    sent = true;
    const first = fields.filter((el) => !check(el))[0];
    if (first) return first.focus();
    const name = form.elements.name.value.trim();
    done.querySelector("[data-sent-thanks]").textContent = words.thanks.replace("{name}", () => name);
    done.querySelector("[data-sent-text]").textContent = words.sent;
    form.hidden = true;
    done.hidden = false;
    done.focus();
  });
}
