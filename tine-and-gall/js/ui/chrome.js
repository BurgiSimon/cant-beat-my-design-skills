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

  // SOUND: off by default, remembered for the tab
  const sound = qs(".hdr__sound");
  const setSound = (on) => {
    sound.setAttribute("aria-pressed", String(on));
    store_.set("sessionStorage", "tg:sound", on ? "1" : "0");
    store.emit("sound", on);
  };
  sound.addEventListener("click", () => setSound(sound.getAttribute("aria-pressed") !== "true"));
  if (store_.get("sessionStorage", "tg:sound") === "1") setSound(true);

  // PULL: the pill (touch, keyboard) and the hidden "Pull a sheet" button lay a sheet at the tray's centre
  const pill = qs(".hdr__pull");
  const key = qs(".pull-key");
  const pullNow = () => gesture.pullAtCentre();
  pill.addEventListener("click", pullNow);
  key.addEventListener("click", pullNow);
  store.on("skin", (v) => {
    const label = v < 0.5 ? "Re-wet" : "Pull";
    qs(".roll", pill).textContent = label;
    key.textContent = v < 0.5 ? "Re-wet the bath" : "Pull a sheet";
  });

  // a booked bath, remembered from an earlier visit
  const booked = qs(".hdr__booked");
  const showBooked = (no) => {
    booked.hidden = false;
    scramble(booked, `Bath ${no} booked`);
  };
  try {
    const o = JSON.parse(store_.get("localStorage", "tg:order") || "null");
    if (o?.no) {
      booked.hidden = false;
      booked.textContent = `Bath ${o.no} booked`;
    }
  } catch { /* nothing booked */ }

  store.on("booked", ({ no }) => showBooked(no));

  return { cta, showBooked, ctaTl: tl };
}
