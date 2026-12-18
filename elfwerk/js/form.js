// The contact form has nowhere to go: Elfwerk is fictional. It checks what it can, then says so plainly, in the
// page's own language: the form carries both messages (data-missing, and data-sent with {name} in it).

export function wireForm() {
  const form = document.querySelector("[data-form]");
  if (!form) return;
  const note = form.querySelector("[data-form-note]");
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const wrong = (el) => !el.value.trim() || (el.type === "email" && !email.test(el.value.trim()));
  // a field marked wrong loses its mark as soon as it holds a good value, not only at the next send
  form.addEventListener("input", (e) => {
    const el = e.target;
    if (el.getAttribute("aria-invalid") === "true" && !wrong(el)) el.setAttribute("aria-invalid", "false");
  });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    let first = null;
    for (const el of form.querySelectorAll("[required]")) {
      const bad = wrong(el);
      el.setAttribute("aria-invalid", bad ? "true" : "false");
      if (bad && !first) first = el;
    }
    if (first) {
      note.hidden = false;
      note.textContent = form.dataset.missing;
      first.focus();
      return;
    }
    const name = form.elements.name.value.trim().split(" ")[0];
    note.hidden = false;
    // the name is handed over by a function, so a "$" in it is taken as it is and not as a replacement pattern
    note.textContent = form.dataset.sent.replace("{name}", () => name);
    form.reset();
    for (const el of form.querySelectorAll("[aria-invalid]")) el.removeAttribute("aria-invalid");
  });
}
