// The header's controls: the glassine CTA (an indigo dip with a sine meniscus, the label turning over), SOUND, the
// PULL pill (touch and keyboard) and, after an order, BATH NNNN BOOKED.
import { gsap } from "gsap";
import { store } from "../core/store.js";
import { hoverTl, rollLink, scramble } from "../core/motion.js";
import { qs, qsa, store_ } from "../core/util.js";

export function initChrome({ bath, gesture, pull }) {
  const st = store.state;
  const cta = qs(".cta");
  const wave = qs(".cta__wave path");
  const faceA = qs(".cta__face--a");
  const faceB = qs(".cta__face--b");
  const dipState = { v: 100, a: 0 };
  let waving = false;

  // the CTA: the fill rises with a living sine edge; the label rolls over to bone on indigo
  const drawWave = (t) => {
    let d = "M0 7 L0 3.5";
    for (let x = 0; x <= 200; x += 5) d += ` L${x} ${(3.5 + 1.8 * Math.sin(x * 0.07 + t * 3.2)).toFixed(2)}`;
    wave.setAttribute("d", `${d} L200 7 Z`);
  };
  drawWave(0);
  const tl = hoverTl(cta, (t) => {
    t.fromTo(dipState, { v: 100 }, { v: 0, duration: 0.6, onUpdate: () => cta.style.setProperty("--dip", `${dipState.v}%`) }, 0);
    t.fromTo(faceA, { rotationX: 0 }, { rotationX: 90, duration: 0.6 }, 0);
    t.fromTo(faceB, { rotationX: -90 }, { rotationX: 0, duration: 0.6 }, 0);
  });
  store.on("frame", ({ time }) => {
    const w = dipState.v < 99.5;
    if (w || waving) drawWave(time);
    waving = w;
  });

  // SOUND: off by default and remembered. A remembered "on" waits for the visitor's first gesture before anything is
  // heard, and under reduced motion it is not restored at all: there the bench is silent until switched on again.
  const sound = qs(".hdr__sound");
  const setSound = (on, remember = true) => {
    sound.setAttribute("aria-pressed", String(on));
    if (remember) store_.set("localStorage", "tg:sound", on ? "1" : "0");
    store.emit("sound", on);
  };
  sound.addEventListener("click", () => setSound(sound.getAttribute("aria-pressed") !== "true"));
  if (store_.get("localStorage", "tg:sound") === "1" && !st.calm) setSound(true, false);

  // PULL: the pill (touch, keyboard) and the hidden "Pull a sheet" button lay a sheet at the tray's centre
  const pill = qs(".hdr__pull");
  const key = qs(".pull-key");
  const pullNow = () => gesture.pullAtCentre();
  pill.addEventListener("click", pullNow);
  key.addEventListener("click", pullNow);
  // the key stands down (a short fade, 01-base) where a card covers its corner of the tray: a short window, no open
  // water to pull on there. On a phone of 400 px and under it sits on the bench's lip under the tray instead, where
  // nothing ever covers it, so there it simply stays (the one PULL on that phone, always within reach).
  let keyR = null;
  addEventListener("resize", () => { keyR = null; });
  store.on("measure", () => { keyR = null; });
  // (the night card is no sheet of the store's: it is read off the page while it is on screen)
  const night = qs(".night__card");
  let nightOn = false;
  if (night && "IntersectionObserver" in window) new IntersectionObserver((es) => { nightOn = es[es.length - 1].isIntersecting; }).observe(night);
  const over = (l, r, t, b) => l < keyR.r && r > keyR.l && t < keyR.b && b > keyR.t;
  store.on("frame", () => {
    if (!keyR) {
      const r = key.getBoundingClientRect();
      const t = st.tray;
      keyR = { l: r.left - 8, r: r.right + 8, t: r.top - 8, b: r.bottom + 8, rim: r.top >= t.y + t.h - 1 };
    }
    const hit = !keyR.rim && ((store.onScreen || []).some((o) => (o.lay ?? 1) > 0.02 && over(o.x, o.x + o.w, o.y, o.y + o.h))
      || (nightOn && ((r) => over(r.left, r.right, r.top, r.bottom))(night.getBoundingClientRect())));
    if (hit !== key.classList.contains("is-covered")) key.classList.toggle("is-covered", hit);
  });
  store.on("skin", (v) => {
    const label = v < 0.5 ? "Re-wet" : "Pull";
    qs(".roll", pill).textContent = label;
    // (the pill shows the verb alone; a screen reader hears all of it, as on the key)
    const more = qs(".hdr__pull-more", pill);
    if (more) more.textContent = v < 0.5 ? " the bath" : " a sheet";
    // (the verb alone shows where the key stands in the tray on a narrow phone)
    qs(".pull-key__verb", key).textContent = v < 0.5 ? "Re-wet" : "Pull";
    qs(".pull-key__more", key).textContent = v < 0.5 ? " the bath" : " a sheet";
  });

  // a booked bath, remembered from an earlier visit. The label is in two words, "Bath 6015" and "booked": on a narrow
  // header (06-header, 900 px and under) only the first shows by the rubric dot, and a screen reader hears both
  const booked = qs(".hdr__booked");
  const bookedParts = () => {
    let no = qs(".hdr__booked-no", booked), w = qs(".hdr__booked-w", booked);
    if (!no || !w) {
      const t = document.createElement("span");
      t.className = "hdr__booked-t";
      no = document.createElement("span");
      no.className = "hdr__booked-no";
      w = document.createElement("span");
      w.className = "hdr__booked-w";
      t.append(no, " ", w);
      booked.replaceChildren(t);
    }
    booked.hidden = false;
    return [no, w];
  };
  const showBooked = (no) => {
    const [a, b] = bookedParts();
    scramble(a, `Bath ${no}`);
    scramble(b, "booked");
  };
  try {
    const o = JSON.parse(store_.get("localStorage", "tg:order") || "null");
    if (o?.no) {
      const [a, b] = bookedParts();
      a.textContent = `Bath ${o.no}`;
      b.textContent = "booked";
    }
  } catch { /* nothing booked */ }

  store.on("booked", ({ no }) => showBooked(no));

  return { cta, showBooked, ctaTl: tl };
}
