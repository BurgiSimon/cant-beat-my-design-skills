// The contact form has nowhere to go: Mausplatte is fictional. It checks what it can, then says so plainly, in the
// page's own language: the form carries both messages (data-missing with {list} in it, data-sent with {name}), and
// each required field what it needs (data-need). Every wrong field says so right below itself and points to that line
// (aria-describedby); the note at the end names them all and is said anew each time, also when it says the same again.
// data-name="full" thanks by the full name, where the first name alone would be too familiar.

export function wireForm() {
  const form = document.querySelector("[data-form]");
  if (!form) return;
  form.noValidate = true; // the browser checks the fields only while this script does not
  const note = form.querySelector("[data-form-note]");
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const wrong = (el) => !el.value.trim() || (el.type === "email" && !email.test(el.value.trim()));
  const and = form.dataset.and || "and";
  const list = (items) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} ${and} ${items[items.length - 1]}`);
  let timer = 0;
  const missing = (els) => form.dataset.missing.replace("{list}", () => list(els.map((el) => el.dataset.need || el.name)));
  const tell = (text, show = false) => {
    note.hidden = false;
    note.textContent = "";
    clearTimeout(timer);
    timer = setTimeout(() => {
      note.textContent = text;
      if (show) note.scrollIntoView({ block: "nearest" });
    }, 60);
  };
  const mark = (el, bad) => {
    const id = `${el.id}-why`;
    document.getElementById(id)?.remove();
    el.setAttribute("aria-invalid", String(bad));
    if (!bad) return el.removeAttribute("aria-describedby");
    el.setAttribute("aria-describedby", id);
    el.after(Object.assign(document.createElement("span"), { id, className: "field__why", textContent: missing([el]) }));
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
      tell(missing(bad));
      bad[0].focus();
      return;
    }
    const full = form.elements.name.value.trim(), name = form.dataset.name === "full" ? full : full.split(/\s+/)[0];
    // the name is handed over by a function, so a "$" in it is taken as it is and not as a replacement pattern
    tell(form.dataset.sent.replace("{name}", () => name), true);
    form.reset();
    for (const el of form.querySelectorAll("[aria-invalid]")) el.removeAttribute("aria-invalid");
  });
}
