// Focus marks: four corner marks, like the crop marks on a proof, that glide (160 ms) to whichever control has
// :focus-visible. They take the focused control's own room accent (the room's mark colour; in Room II, where the suit
// orange is too faint to mark anything, its ink). Under calm they jump. Without this module, the base outline stays.
import { $, html, calm } from "./core.js";

const PAD = 5; // px outside the control
// section roots focused by an in-page link are not controls: no marks round a whole room. The skip link keeps its own
// ring: it arrives from above the screen, on no room's wall, and is gone again at the next Tab.
const SKIP = '[tabindex="-1"]:not(a, button, input, select, textarea, [role]), .skip';

export function focusMarks() {
  const el = $(".focus-marks");
  if (!el) return;
  html.classList.add("has-marks");
  if (calm) el.classList.add("is-calm");
  let target = null;
  let raf = 0;

  // what to frame: a radio or checkbox hidden inside its label is framed by the label
  const box = (t) => {
    const r = t.getBoundingClientRect();
    // a radio or a checkbox is framed by its label whatever its own size (a 13 px native box inside a .tab is not
    // the control the eye sees); anything else hidden away (under 4 px) also falls back to its label
    const choice = t.matches?.('input[type="radio"], input[type="checkbox"]');
    if (choice || r.width < 4 || r.height < 4) return t.closest("label")?.getBoundingClientRect() ?? r;
    return r;
  };
  const colour = (t) => {
    const cs = getComputedStyle(t);
    const room = t.closest("[data-room]")?.dataset.room;
    // Room II's suit orange is the lens's alone, and the gesso rooms' red is the red dot's: there, the marks are ink
    return (/^(above|hang|take)$/.test(room) ? cs.getPropertyValue("--ink") : cs.getPropertyValue("--accent")).trim() || "currentColor";
  };
  let last = "";
  const place = (glide) => {
    raf = 0;
    if (!target || !target.isConnected) return hide();
    const r = box(target);
    if (!r.width && !r.height) return hide();
    const at = [r.left - PAD, r.top - PAD, r.width + PAD * 2, r.height + PAD * 2].map(Math.round);
    // a follow that changes nothing (the ResizeObserver's first call) must not end a glide that is under way
    if (!glide && at.join() === last) return;
    last = at.join();
    el.classList.toggle("is-gliding", glide && el.classList.contains("is-on"));
    el.style.translate = `${at[0]}px ${at[1]}px`;
    el.style.width = `${at[2]}px`;
    el.style.height = `${at[3]}px`;
    el.classList.add("is-on");
  };
  const hide = () => {
    target = null;
    last = "";
    el.classList.remove("is-on", "is-gliding");
  };

  // a control that arrives by moving (the skip link slides down from above the screen; a revealed control rises into
  // its line) is followed for as long as it moves: every frame until its box has held still for a few frames, or half
  // a second has passed; and once more when its own transition ends
  let watch = 0;
  const settle = () => {
    cancelAnimationFrame(watch);
    const t0 = performance.now();
    let still = 0;
    let prev = "";
    const step = () => {
      if (!target) return;
      place(false);
      still = last === prev ? still + 1 : 0;
      prev = last;
      if (still < 4 && performance.now() - t0 < 500) watch = requestAnimationFrame(step);
    };
    watch = requestAnimationFrame(step);
  };
  document.addEventListener("focusin", (e) => {
    const t = e.target;
    if (!(t instanceof Element) || t.matches(SKIP) || !t.matches(":focus-visible")) return hide();
    target = t;
    el.style.setProperty("--mark", colour(t));
    // the dialog that holds the control may be in the top layer: the marks go where they can be seen
    const top = t.closest("dialog[open]") ?? document.body;
    if (el.parentElement !== top) top.append(el);
    place(true);
    settle();
  });
  document.addEventListener("transitionend", (e) => target && e.target instanceof Element && e.target.contains(target) && follow(), true);
  // a control that arrives by an animation outlasting that half second (the Plan's rooms rise into place as it opens,
  // one after another, the focused one among them) is met where it comes to rest: the marks glide the last few px
  document.addEventListener("animationend", (e) => target && e.target instanceof Element && e.target.contains(target) && place(true), true);
  document.addEventListener("focusout", (e) => {
    if (!e.relatedTarget) hide();
  });
  // the control moves with the page (a scroll, a pin, a resize): follow it at once, no glide. Any scroll, not only the
  // page's: a dialog that scrolls on a short screen, a row of tabs that scrolls sideways (a scroll does not bubble, so
  // it is heard on its way down)
  const follow = () => {
    if (target && !raf) raf = requestAnimationFrame(() => place(false));
  };
  document.addEventListener("scroll", follow, { capture: true, passive: true });
  addEventListener("resize", follow);
  // a control that grows or reflows under focus (a label that changes: "Hang it back")
  if (window.ResizeObserver) {
    const ro = new ResizeObserver(follow);
    document.addEventListener("focusin", () => {
      ro.disconnect();
      if (target) ro.observe(target);
    });
  }
}
