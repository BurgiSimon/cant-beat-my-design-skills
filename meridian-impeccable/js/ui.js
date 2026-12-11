// Page-wide small things: a cursor that says what a click will do, magnetic buttons, anchors that glide (and open
// the tab they point at), the header's wheel turning with the page, a note in the console.
import { $, $$, calm, fine, gsap, pointer, scrollTo, upTo, on, emit, onScreen } from "./core.js";

export default function init() {
  anchors();
  if (!calm && fine) {
    cursor();
    magnetic();
  }
  wheels();
  liveDots();
  scrollRegions();
  console.log(
    "%c❂ meridian%c\nAll aboard. The 18:04 to Shipped leaves from platform 1 — and if you're reading the source, you're already on it.",
    "font: 600 15px Newsreader, Georgia, serif; color: #111",
    "font: 12px Inter, sans-serif; color: #6b6b6b",
  );
}

// in-page links glide (Lenis) and move focus to their target for keyboard and screen-reader users. A link to a
// journey (#teams, #studios, #agencies) glides to its section and asks it to open that tab.
function anchors() {
  document.addEventListener("click", (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a) return;
    const id = a.getAttribute("href").slice(1);
    if (!id) return;
    let target = document.getElementById(id);
    if (!target) return;
    e.preventDefault();
    history.replaceState(null, "", `#${id}`);
    // (the sections on the way start first, so the journeys' tabs are there to hear which one to open: core.upTo)
    const go = () => {
      const tab = target.closest("[data-tab-target]") ? target : null;
      if (tab) {
        emit("journey", id);
        target = target.closest("section") || target;
      }
      // a link that names a view ("See the timetable") lands on the window that shows it, not on the section's head
      const views = a.hasAttribute("data-view") && target.querySelector("[data-views]");
      // a landing inside a reveal still to come lands it now, without its slide (as a deep link does, main.js): measured
      // mid-slide, the glide would end short of where it should
      for (let el = (views || target).closest("[data-reveal]"); el; el = el.parentElement?.closest("[data-reveal]")) {
        if (el.classList.contains("is-in")) continue;
        el.style.transition = "none";
        el.classList.add("is-in");
        void el.offsetHeight;
        el.style.transition = "";
      }
      scrollTo(views || target); // lands where the browser would, and where a deep link to it lands
      const focusTo = tab ? document.querySelector(`[aria-controls="${id}"]`) || target : target;
      if (!focusTo.hasAttribute("tabindex") && !focusTo.matches("a, button, input, select, textarea")) {
        focusTo.setAttribute("tabindex", "-1");
        focusTo.setAttribute("data-landing", ""); // a place to read from, not a control: no focus ring (01-base)
      }
      focusTo.focus({ preventScroll: true });
    };
    const wait = upTo(target);
    if (wait) wait.then(go);
    else go();
  });
}

// a dot on the pointer and, over something that says what a click does ([data-cursor]), that word in a label below
// and to the right of it. Both sit exactly where the pointer is, never trailing it, so the label can never pass over
// the point being clicked; they move only when the pointer does (a frame at most), with no loop running at rest.
function cursor() {
  const el = $(".cursor");
  if (!el) return;
  const dot = $(".cursor__dot", el);
  const label = $(".cursor__label", el);
  document.documentElement.classList.add("has-cursor");
  el.classList.add("is-hidden");
  addEventListener("pointermove", () => el.classList.remove("is-hidden"), { once: true });
  let queued = false;
  const place = () => {
    queued = false;
    const at = `${pointer.x}px ${pointer.y}px`;
    dot.style.translate = at;
    label.style.translate = at;
  };
  place();
  addEventListener(
    "pointermove",
    () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(place);
    },
    { passive: true },
  );
  const INTERACTIVE = 'a, button, [role="tab"], [role="switch"], summary, label, input, select, textarea, [data-cursor]';
  let forced = null; // a label a module asks for (the footer's engine)
  let hovered = null;
  const show = () => {
    const text = forced || hovered;
    el.classList.toggle("has-label", !!text);
    if (text) label.textContent = text;
  };
  document.addEventListener("pointerover", (e) => {
    const t = e.target.closest?.(INTERACTIVE);
    el.classList.toggle("is-link", !!t || !!forced);
    hovered = t?.closest("[data-cursor]")?.dataset.cursor || null;
    show();
    el.classList.toggle("is-hidden", !!e.target.closest?.("input, textarea, select, [data-cursor-hide]"));
    el.classList.toggle("on-dark", !!e.target.closest?.("[data-cursor-dark]"));
  });
  on("cursor", (text) => {
    forced = text || null;
    el.classList.toggle("is-link", !!forced);
    show();
  });
  document.addEventListener("pointerleave", () => el.classList.add("is-hidden"));
  document.addEventListener("pointerenter", () => el.classList.remove("is-hidden"));
}

// [data-magnetic] leans toward the pointer within a short reach and settles back with a spring
function magnetic() {
  if (!gsap) return;
  for (const el of $$("[data-magnetic]")) {
    const strength = parseFloat(el.dataset.magnetic) || 0.26;
    const xTo = gsap.quickTo(el, "x", { duration: 0.6, ease: "elastic.out(1, 0.5)" });
    const yTo = gsap.quickTo(el, "y", { duration: 0.6, ease: "elastic.out(1, 0.5)" });
    el.addEventListener("pointermove", (e) => {
      const r = el.getBoundingClientRect();
      xTo((e.clientX - (r.left + r.width / 2)) * strength);
      yTo((e.clientY - (r.top + r.height / 2)) * strength);
    });
    el.addEventListener("pointerleave", () => {
      xTo(0);
      yTo(0);
    });
  }
}

// the header's wheel turns as the page runs, like a wheel on a rail: one turn per ~1500px of scroll
function wheels() {
  if (calm) return;
  const marks = $$("[data-wheel-scroll]");
  if (!marks.length) return;
  let last = -1;
  const update = () => {
    const y = scrollY;
    if (y === last) return;
    last = y;
    for (const m of marks) m.style.rotate = `${(y * 0.24).toFixed(1)}deg`;
  };
  addEventListener("scroll", update, { passive: true });
  update();
}

// a live dot pulses only while it can be seen
function liveDots() {
  if (calm) return;
  for (const dot of $$(".dot--live")) onScreen(dot, (seen) => dot.classList.toggle("is-away", !seen), "0px");
}

// a box that scrolls sideways ([data-scroll-region="its name"]) is a place a keyboard can reach and a screen reader can
// name, but only while it overflows: Safari never makes a scroller focusable on its own. A ResizeObserver on the box
// and on what it holds adds tabindex, role=region and the label when the content outgrows the box, and takes them
// away when it fits again, so a wide window gains no tab stop. The ring is the page's sepia one (01-base).
function scrollRegions() {
  const boxes = $$("[data-scroll-region]");
  if (!boxes.length || !("ResizeObserver" in window)) return;
  const set = (box) => {
    const over = box.scrollWidth > box.clientWidth + 1;
    if (over === box.hasAttribute("tabindex")) return;
    if (over) {
      box.tabIndex = 0;
      box.setAttribute("role", "region");
      box.setAttribute("aria-label", box.dataset.scrollRegion);
    } else {
      if (box === document.activeElement) box.blur();
      for (const a of ["tabindex", "role", "aria-label"]) box.removeAttribute(a);
    }
  };
  const ro = new ResizeObserver((entries) => {
    for (const e of entries) set(e.target.closest("[data-scroll-region]"));
  });
  for (const box of boxes) {
    ro.observe(box);
    if (box.firstElementChild) ro.observe(box.firstElementChild);
    set(box);
  }
}
