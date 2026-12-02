// Start building / Sign in: native <dialog>s opened by [data-open="start|signin"], with a soft entrance, a checked
// email, a busy state and an answer. There is no backend: the answer is the end of the demo.
import { $, $$, calm, gsap, stopScroll, resumeScroll } from "./core.js";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
// Start building from a plan's button says what that plan gives (data-plan on the opener or around it; the pricing
// cards are also known by their plan-<name> title)
const PLANS = {
  maker: {
    lede: "Maker is yours for 14 days: Wren, Focus fields, your own domain. No card, so nothing is charged when it ends.",
    done: "Your 14 days of Maker begin when you open it.",
  },
  studio: {
    lede: "Studio is for up to 5 people. Start your space, then invite the others from inside it.",
    done: "Once you’re in, invite the others to your space.",
  },
};
const planOf = (opener) =>
  opener?.closest?.("[data-plan]")?.dataset.plan ||
  opener?.closest?.('[aria-labelledby^="plan-"]')?.getAttribute("aria-labelledby").slice(5) ||
  null;

export default function init() {
  const dialogs = Object.fromEntries($$("[data-dialog]").map((d) => [d.dataset.dialog, d]));

  const open = (name, opener) => {
    const d = dialogs[name];
    if (!d || d.open) return;
    for (const other of Object.values(dialogs)) if (other.open) other.close();
    d._opener = opener;
    d._plan = PLANS[planOf(opener)] || null;
    reset(d);
    d.showModal();
    stopScroll();
    if (!calm && gsap) {
      gsap.fromTo($(".sheet__panel", d), { y: 24, scale: 0.97, opacity: 0 }, { y: 0, scale: 1, opacity: 1, duration: 0.7, ease: "expo.out" });
      gsap.fromTo($$(".sheet__art .mark i", d), { scale: 0 }, { scale: 1, duration: 0.5, ease: "back.out(2.6)", stagger: { each: 0.03, grid: [4, 4], from: "center" } });
    }
    setTimeout(() => $("input", d)?.focus(), 60);
  };

  document.addEventListener("click", (e) => {
    const opener = e.target.closest("[data-open]");
    // (preventDefault also stands in for the buttons' declarative command="show-modal|close", the no-script path)
    if (opener) {
      e.preventDefault();
      open(opener.dataset.open, opener);
      return;
    }
    const swap = e.target.closest("[data-swap]");
    if (swap) {
      e.preventDefault();
      open(swap.dataset.swap, swap.closest("dialog")?._opener);
      return;
    }
    const closer = e.target.closest("[data-close]");
    if (closer) {
      e.preventDefault();
      closer.closest("dialog")?.close();
    }
  });

  for (const d of Object.values(dialogs)) {
    // a click on the backdrop closes
    d.addEventListener("click", (e) => {
      if (e.target === d) d.close();
    });
    d.addEventListener("close", () => {
      resumeScroll();
      d._opener?.focus?.({ preventScroll: true });
    });
    const form = $("form", d);
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      submit(d, form);
    });
    // the passkey's answer goes in a status line under it (announced, and it wraps); the button keeps its name
    const note = $("[data-passkey-note]", d);
    $("[data-passkey]", d)?.addEventListener("click", (e) => {
      const b = e.currentTarget;
      if (note) note.textContent = "";
      b.setAttribute("aria-busy", "true");
      setTimeout(() => {
        b.removeAttribute("aria-busy");
        if (note) note.textContent = "No passkey on this device yet. Use the email link above.";
      }, 900);
    });
  }
}

function reset(d) {
  $('[data-step="form"]', d).hidden = false;
  $('[data-step="done"]', d).hidden = true;
  for (const i of $$("input", d)) i.removeAttribute("aria-invalid");
  for (const e of $$(".field__error", d)) e.textContent = "";
  const note = $("[data-passkey-note]", d);
  if (note) note.textContent = "";
  const lede = $("[data-plan-lede]", d);
  if (lede) {
    lede._default ??= lede.textContent;
    lede.textContent = d._plan?.lede ?? lede._default;
  }
}

function submit(d, form) {
  const email = form.elements.email;
  const err = $(`#${email.getAttribute("aria-describedby")}`);
  const value = email.value.trim();
  if (!EMAIL.test(value)) {
    email.setAttribute("aria-invalid", "true");
    err.textContent = value ? "That doesn’t look like an email address yet." : "We’ll need an email to send your link to.";
    email.focus();
    if (!calm && gsap) gsap.fromTo(email, { x: -6 }, { x: 0, duration: 0.6, ease: "elastic.out(1, 0.3)" });
    return;
  }
  email.removeAttribute("aria-invalid");
  err.textContent = "";
  const btn = $('button[type="submit"]', form);
  btn.setAttribute("aria-busy", "true");
  setTimeout(() => {
    btn.removeAttribute("aria-busy");
    $('[data-step="form"]', d).hidden = true;
    const done = $('[data-step="done"]', d);
    done.hidden = false;
    $("[data-email]", done).textContent = value;
    const idea = form.elements.idea?.value.trim();
    const ideaLine = $("[data-idea-line]", done);
    if (ideaLine) {
      ideaLine.hidden = !idea;
      // echoed mid-sentence: "A tiny app…" reads "a tiny app…" (names keep their capitals)
      if (idea) $("[data-idea]", done).textContent = idea.replace(/^(A|An|The|My|Our|One|Some)\b/, (w) => w.toLowerCase());
    }
    const planLine = $("[data-plan-done]", done);
    if (planLine) {
      planLine.hidden = !d._plan;
      planLine.textContent = d._plan?.done ?? "";
    }
    $(".sheet__title", done).focus();
    if (!calm && gsap) gsap.from(done.children, { y: 12, opacity: 0, duration: 0.7, ease: "expo.out", stagger: 0.06 });
  }, 1100);
}
