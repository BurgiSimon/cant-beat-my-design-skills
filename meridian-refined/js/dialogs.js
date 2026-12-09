// Get a ticket / Sign in: native <dialog>s opened by [data-open="ticket|signin"] (their short entrance is CSS), with a
// fare picked from the button that opened it (data-plan on it or around it), a checked email whose error clears once
// it is put right, a busy state and an answer. There is no backend, and the answer says so: a pass that prints out of a
// slot is the end of the demo.
import { $, $$, calm, gsap, stopScroll, resumeScroll } from "./core.js";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PLANS = {
  single: {
    lede: "Single is free for up to three people, for as long as you like. No card, so nothing to cancel.",
    done: "No account was made, either: a real Single is free for up to three people and takes no card.",
  },
  season: {
    lede: "Season is $12 a seat a month ($10 paid yearly), and the first 14 days are on us.",
    done: "No trial has started, either: a real Season is $12 a seat a month, after 14 days free.",
  },
  charter: {
    lede: "Charter is a train of your own: your SSO, your audit trail, someone from our depot on call.",
    done: "Nobody will write, either: a real Charter starts with a call.",
  },
};
const FARE = { single: "Single", season: "Season", charter: "Charter" };
// what an empty address is told, slip by slip: neither promises to send anything (the page is a demo)
const NEED = {
  ticket: "We’ll need an email: the ticket’s number is drawn from it.",
  signin: "We’ll need the email a boarding link would go to.",
};
const planOf = (opener) => opener?.closest?.("[data-plan]")?.dataset.plan || null;

export default function init() {
  const dialogs = Object.fromEntries($$("[data-dialog]").map((d) => [d.dataset.dialog, d]));
  // the submits are authored disabled for the page without scripts, where Enter in a field would close the slip unsent
  for (const b of $$('[data-dialog] button[type="submit"][disabled]')) b.disabled = false;

  const open = (name, opener) => {
    const d = dialogs[name];
    if (!d || d.open) return;
    for (const other of Object.values(dialogs)) if (other.open) other.close();
    d._opener = opener;
    reset(d, planOf(opener));
    d.showModal();
    stopScroll(d);
    $('input[type="email"]', d)?.focus();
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
    d.addEventListener("click", (e) => {
      if (e.target === d) d.close();
    });
    d.addEventListener("close", () => {
      resumeScroll(d);
      back(d._opener)?.focus({ preventScroll: true });
    });
    // opened through its command before this module ran: the page holds still for it from now until it closes
    if (d.matches(":modal")) stopScroll(d);
    const form = $("form", d);
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      submit(d, form);
    });
    // an address put right loses its error as soon as it is right (a still-wrong one keeps its message)
    const email = form.elements.email;
    email?.addEventListener("input", () => {
      if (email.getAttribute("aria-invalid") !== "true" || !EMAIL.test(email.value.trim())) return;
      email.removeAttribute("aria-invalid");
      $(`#${email.getAttribute("aria-describedby")}`).textContent = "";
    });
    // picking a fare re-words the lede to say what it gives
    form.addEventListener("change", (e) => {
      if (e.target.name === "plan") lede(d, e.target.value);
    });
    const note = $("[data-sso-note]", d);
    $("[data-sso]", d)?.addEventListener("click", (e) => {
      const b = e.currentTarget;
      if (note) note.textContent = "";
      b.setAttribute("aria-busy", "true");
      setTimeout(() => {
        b.removeAttribute("aria-busy");
        if (!note) return;
        // no lookup ran, so the note claims nothing about the visitor's company
        note.textContent = "This page is a demo, so there is no SSO to hand you to. Signing in for real would take you to your company’s own login.";
      }, 900);
    });
  }
}

// where focus goes back to: the opener, or, when the opener has gone (a button in the menu, which closed as the dialog
// opened), the control that opened the menu
const shown = (el) => el?.isConnected && (el.checkVisibility?.() ?? el.getClientRects().length > 0);
function back(opener) {
  if (shown(opener)) return opener;
  const menu = opener?.closest?.("[data-menu-panel]") && $("[data-menu]");
  return shown(menu) ? menu : null;
}

function lede(d, plan) {
  const el = $("[data-plan-lede]", d);
  if (!el) return;
  el._default ??= el.textContent;
  el.textContent = PLANS[plan]?.lede ?? el._default;
}

function reset(d, plan) {
  $('[data-step="form"]', d).hidden = false;
  $('[data-step="done"]', d).hidden = true;
  for (const i of $$("input", d)) i.removeAttribute("aria-invalid");
  for (const e of $$(".field__error", d)) e.textContent = "";
  const note = $("[data-sso-note]", d);
  if (note) note.textContent = "";
  const radios = $$('input[name="plan"]', d);
  if (radios.length) {
    const pick = radios.find((r) => r.value === plan) || radios[0];
    pick.checked = true;
    lede(d, plan ? pick.value : null);
  }
}

// a number that is the same for the same email, and a barcode drawn from it
function hash(s) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}
function bars(el, seed) {
  el.textContent = "";
  let s = seed || 1;
  for (let i = 0; i < 22; i++) {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    const b = document.createElement("i");
    b.style.setProperty("--w", `${1 + ((s >>> 16) % 3)}px`);
    if ((s >>> 8) % 5 === 0) b.style.opacity = "0";
    el.append(b);
  }
}

function submit(d, form) {
  const email = form.elements.email;
  const err = $(`#${email.getAttribute("aria-describedby")}`);
  const value = email.value.trim();
  if (!EMAIL.test(value)) {
    email.setAttribute("aria-invalid", "true");
    err.textContent = value ? "That doesn’t look like an email address yet." : NEED[d.dataset.dialog];
    email.focus();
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
    const plan = form.elements.plan?.value;
    const planLine = $("[data-plan-done]", done);
    if (planLine) planLine.textContent = PLANS[plan]?.done ?? "";
    const pass = $("[data-pass]", done);
    if (pass) {
      const h = hash(value.toLowerCase());
      $("[data-pass-fare]", pass).textContent = FARE[plan] || "Single";
      const line = form.elements.line?.value.trim();
      $("[data-pass-line]", pass).textContent = line || "To be named";
      $("[data-pass-no]", pass).textContent = String(h % 1000000).padStart(6, "0");
      bars($("[data-pass-bars]", pass), h);
      pass.classList.remove("is-punched");
    }
    $(".sheet__title", done).focus();
    if (pass && !calm && gsap) {
      // the pass feeds out of the slot in two pushes, the way a ticket machine prints, then the punch lands: a rare,
      // first-time moment, so it gets its second; everything around it is simply there
      gsap
        .timeline()
        .fromTo(pass, { clipPath: "inset(0 0 100% 0)", y: -40 }, { clipPath: "inset(0 0 55% 0)", y: -18, duration: 0.45, ease: "power2.out" })
        .to(pass, { clipPath: "inset(0 0 0% 0)", y: 0, duration: 0.55, ease: "power2.out", delay: 0.12 })
        .add(() => pass.classList.add("is-punched"));
    } else pass?.classList.add("is-punched");
  }, 1100);
}
