// The contact form has nowhere to go: Elfwerk is fictional. It checks what it can, then says so plainly.

export function wireForm() {
  const form = document.querySelector("[data-form]");
  if (!form) return;
  const note = form.querySelector("[data-form-note]");
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    let first = null;
    for (const el of form.querySelectorAll("[required]")) {
      const bad = !el.value.trim() || (el.type === "email" && !email.test(el.value.trim()));
      el.setAttribute("aria-invalid", bad ? "true" : "false");
      if (bad && !first) first = el;
    }
    if (first) {
      note.hidden = false;
      note.textContent = "Please fill in your name, a working email address and a few words about the project.";
      first.focus();
      return;
    }
    const name = form.elements.name.value.trim().split(" ")[0];
    note.hidden = false;
    note.textContent = `Thank you, ${name}. Elfwerk is a fictional studio, so this message went nowhere, but this is where we would answer within a working day.`;
    form.reset();
    for (const el of form.querySelectorAll("[aria-invalid]")) el.removeAttribute("aria-invalid");
  });
}
