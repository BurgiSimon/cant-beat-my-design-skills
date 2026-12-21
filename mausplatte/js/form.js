// The contact form has nowhere to go: Mausplatte is fictional. It checks what it can, then says so plainly, in the
// page's own language: the form carries both messages (data-missing with {list} in it, data-sent with {name}), and
// each required field what it needs (data-need). The note names only what is wrong, every wrong field points to it
// (aria-describedby), and it is said anew each time, also when it says the same again.

export function wireForm() {
  const form = document.querySelector("[data-form]");
  if (!form) return;
  const note = form.querySelector("[data-form-note]");
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const wrong = (el) => !el.value.trim() || (el.type === "email" && !email.test(el.value.trim()));
  const and = form.dataset.and || "and";
  const list = (items) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} ${and} ${items[items.length - 1]}`);
  let timer = 0;
  const tell = (text) => {
    note.hidden = false;
    note.textContent = "";
    clearTimeout(timer);
    timer = setTimeout(() => (note.textContent = text), 60);
  };
  const mark = (el, bad) => {
    el.setAttribute("aria-invalid", bad ? "true" : "false");
    if (bad) el.setAttribute("aria-describedby", note.id);
    else el.removeAttribute("aria-describedby");
  };
  // a field marked wrong loses its mark as soon as it holds a good value, not only at the next send
  form.addEventListener("input", (e) => {
    const el = e.target;
    if (el.getAttribute("aria-invalid") === "true" && !wrong(el)) mark(el, false);
  });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const bad = [];
    for (const el of form.querySelectorAll("[required]")) {
      const b = wrong(el);
      mark(el, b);
      if (b) bad.push(el);
    }
    if (bad.length) {
      tell(form.dataset.missing.replace("{list}", () => list(bad.map((el) => el.dataset.need || el.name))));
      bad[0].focus();
      return;
    }
    const name = form.elements.name.value.trim().split(/\s+/)[0];
    // the name is handed over by a function, so a "$" in it is taken as it is and not as a replacement pattern
    tell(form.dataset.sent.replace("{name}", () => name));
    form.reset();
    for (const el of form.querySelectorAll("[aria-invalid]")) {
      el.removeAttribute("aria-invalid");
      el.removeAttribute("aria-describedby");
    }
  });
}
