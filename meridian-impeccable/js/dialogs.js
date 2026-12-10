// Get a ticket / Sign in: native <dialog>s opened by [data-open="ticket|signin"], with a soft entrance, a fare picked
// from the button that opened it (data-plan on it or around it), a checked email, a busy state and an answer. There
// is no backend: the answer, a pass that prints out of a slot, is the end of the demo.
import { $, $$, calm, gsap, scrollTo, stopScroll, resumeScroll } from "./core.js";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
// what an address still lacks, said as the piece to add; anything else keeps the general line
function emailGap(v) {
  if (!v) return "We’ll need an email to send your boarding link to.";
  if (EMAIL.test(v)) return "";
  const at = v.indexOf("@");
  if (/\s/.test(v) || at === 0 || at !== v.lastIndexOf("@")) return "That doesn’t look like an email address yet.";
  if (at < 0) return "Add the @ and your company’s domain.";
  const domain = v.slice(at + 1);
  if (!domain || domain.startsWith(".")) return "Add the domain after the @, like crew.studio.";
  const dot = domain.lastIndexOf(".");
  if (dot < 0 || domain.length - dot - 1 < 2) return "Add the ending, like .com.";
  return "That doesn’t look like an email address yet.";
}
const PLANS = {
  single: {
    lede: "Single is free for up to three people, for as long as you like. No card, so nothing to cancel.",
    done: "Single is free for up to three of you; invite the other two from the platform.",
  },
  season: {
    lede: "Season is $12 a seat a month ($10 paid yearly), and the first 14 days are on us.",
    done: "Your 14 days of Season start when you first open it.",
  },
  charter: {
    lede: "Charter is a train of your own: your SSO, your audit trail, someone from our depot on call. We’ll reply within a working day.",
    done: "On a real line, someone from the depot in Leeds or Lisbon would write within a working day.",
  },
};
const FARE = { single: "Single", season: "Season", charter: "Charter" };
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
    if (!calm && gsap) {
      const panel = $(".sheet__panel", d);
      gsap.fromTo(panel, { y: 28, rotateX: -8, opacity: 0, transformPerspective: 900, transformOrigin: "50% 0%" }, { y: 0, rotateX: 0, opacity: 1, duration: 0.8, ease: "expo.out", clearProps: "transform" });
      gsap.fromTo($$('[data-step="form"] > *', d), { y: 10, opacity: 0 }, { y: 0, opacity: 1, duration: 0.6, ease: "expo.out", stagger: 0.035, delay: 0.08 });
    }
    setTimeout(() => $('input[type="email"]', d)?.focus(), 60);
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
      return;
    }
    // "Show me a line": the slip goes, then the page glides on to the Platform (once it is free to move again)
    const goto = e.target.closest("[data-goto]");
    const from = goto?.closest("dialog");
    if (from) {
      from._then = goto.dataset.goto;
      from.close();
    }
  });

  for (const d of Object.values(dialogs)) {
    d.addEventListener("click", (e) => {
      if (e.target === d) d.close();
    });
    d.addEventListener("close", () => {
      resumeScroll(d);
      const then = d._then && document.getElementById(d._then);
      d._then = null;
      if (then) land(then);
      else back(d._opener)?.focus({ preventScroll: true });
    });
    // opened through its command before this module ran: the page holds still for it from now until it closes
    if (d.matches(":modal")) stopScroll(d);
    const form = $("form", d);
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      submit(d, form);
    });
    // picking a fare re-words the lede to say what it gives
    form.addEventListener("change", (e) => {
      if (e.target.name === "plan") lede(d, e.target.value);
    });
    const note = $("[data-sso-note]", d);
    // SSO needs the address too: checked first, the way the submit checks it (the field says what is missing, and
    // takes focus), and only a whole address goes looking for its company's line
    $("[data-sso]", d)?.addEventListener("click", (e) => {
      const b = e.currentTarget;
      if (b.getAttribute("aria-busy") === "true") return;
      if (note) note.textContent = "";
      const email = check(form);
      if (email == null) return;
      b.setAttribute("aria-busy", "true");
      setTimeout(() => {
        b.removeAttribute("aria-busy");
        if (note) note.textContent = `${email.split("@")[1]} hasn’t set up SSO with us yet. Use the boarding link above, or ask your admin about Charter.`;
      }, 900);
    });
  }
}

// a place on the page, reached the way the page's own anchors reach one (ui.js): a glide there, and focus on it as a
// place to read from, not a control
function land(target) {
  scrollTo(target);
  if (!target.hasAttribute("tabindex") && !target.matches("a, button, input, select, textarea")) {
    target.setAttribute("tabindex", "-1");
    target.setAttribute("data-landing", "");
  }
  target.focus({ preventScroll: true });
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
  // a send still on its way when the slip was closed is called off
  clearTimeout(d._sending);
  d._then = null;
  for (const b of $$("[aria-busy]", d)) idle(b);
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

// while a slip is sending, its button says so and takes no second press (a click, or Enter in a field)
function busy(b) {
  b.setAttribute("aria-busy", "true");
  b.setAttribute("aria-disabled", "true");
}
function idle(b) {
  b.removeAttribute("aria-busy");
  b.removeAttribute("aria-disabled");
}

// the slip's email, checked: a field that says what it still lacks (and takes focus) and null, or the address
function check(form) {
  const email = form.elements.email;
  const err = $(`#${email.getAttribute("aria-describedby")}`);
  const value = email.value.trim();
  const gap = emailGap(value);
  if (gap) {
    email.setAttribute("aria-invalid", "true");
    err.textContent = gap;
    email.focus();
    if (!calm && gsap) gsap.fromTo(email, { x: -6 }, { x: 0, duration: 0.6, ease: "elastic.out(1, 0.3)" });
    return null;
  }
  email.removeAttribute("aria-invalid");
  err.textContent = "";
  return value;
}

function submit(d, form) {
  const btn = $('button[type="submit"]', form);
  if (btn.getAttribute("aria-busy") === "true") return;
  const value = check(form);
  if (value == null) return;
  busy(btn);
  d._sending = setTimeout(() => {
    idle(btn);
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
      const lineEl = $("[data-pass-line]", pass);
      lineEl.textContent = line || "To be named";
      // a name that would wrap in its cell takes the pass's whole width instead (two lines at most), never cut short
      pass.classList.remove("is-long");
      const lines = document.createRange();
      lines.selectNodeContents(lineEl);
      pass.classList.toggle("is-long", lines.getClientRects().length > 1);
      $("[data-pass-no]", pass).textContent = String(h % 1000000).padStart(6, "0");
      bars($("[data-pass-bars]", pass), h);
      pass.classList.remove("is-punched");
    }
    $(".sheet__title", done).focus();
    if (!calm && gsap) {
      const tl = gsap.timeline();
      if (pass) {
        // the pass feeds out of the slot in two pushes, the way a ticket machine prints, then the punch lands
        tl.fromTo(pass, { clipPath: "inset(0 0 100% 0 round 6px)", y: -40 }, { clipPath: "inset(0 0 55% 0 round 6px)", y: -18, duration: 0.45, ease: "power2.out" })
          .to(pass, { clipPath: "inset(0 0 0% 0 round 6px)", y: 0, duration: 0.55, ease: "power2.out", delay: 0.12 })
          .fromTo(pass, { rotate: 0 }, { rotate: -1.2, duration: 0.5, ease: "back.out(3)" })
          .add(() => pass.classList.add("is-punched"), "-=0.25");
      }
      tl.from($$(".sheet__title, .sheet__lede, .sheet__actions", done), { y: 12, opacity: 0, duration: 0.7, ease: "expo.out", stagger: 0.06 }, pass ? 0.5 : 0);
    } else pass?.classList.add("is-punched");
  }, 1100);
}
