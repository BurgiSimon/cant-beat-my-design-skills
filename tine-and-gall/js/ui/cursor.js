// The stylus cursor: a needle over the water that leans as it is dragged, a hairline ring over anything pressable
// with a dot of the next drop's pigment, a closing ring while a sheet charges, and a loupe in the printed book.
// After 1.4 s idle the helper words STIR, DROP, HOLD scramble in around it (retired after the first Pull).
import { gsap } from "gsap";
import { store } from "../core/store.js";
import { scramble } from "../core/motion.js";
import { PIGMENTS, qs, qsa, env } from "../core/util.js";

const PRESSABLE = 'a, button, input, select, textarea, label, summary, [role="button"], .swatch, .index__row, .pin__a';
const TEXTY = 'input:not([type="radio"]):not([type="checkbox"]), textarea, select';
const SHEET = "[data-sheet], .glassine, .hdr, .readouts";

export function initCursor({ bath }) {
  const html = document.documentElement;
  const st = store.state;
  const root = qs(".cursor");
  const needle = qs(".cursor__needle", root);
  const ring = qs(".cursor__ring", root);
  const dot = qs(".cursor__dot", root);
  const charge = qs(".cursor__charge", root);
  const arc = qs(".cursor__charge-arc", root);
  const laying = qs(".cursor__laying", root);
  const layingN = qs(".cursor__laying b", root);
  const loupe = qs(".cursor__loupe", root);
  const help = qs(".cursor__help", root);
  const words = qsa(".cursor__word", root);
  const say = qs(".cursor__say", root);
  const api = { armed: false, retired: false };
  if (!matchMedia("(pointer: fine)").matches) return api;
  html.classList.add("has-cursor");

  const pos = { x: -100, y: -100, tx: -100, ty: -100, ang: 0, tAng: 0, vx: 0 };
  const vis = { needle: 1, ring: 0, dot: 1, loupe: 0, charge: 0 };
  let zone = "water";
  let down = false;
  let lastMove = performance.now();
  let helping = false;
  let seen = false;
  let chargeAt = null;

  addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse" && e.pointerType !== "pen") return;
    pos.tx = e.clientX;
    pos.ty = e.clientY;
    if (!seen) {
      seen = true;
      pos.x = pos.tx;
      pos.y = pos.ty;
      html.classList.add("cursor-on");
    }
    const t = e.target instanceof Element ? e.target : null;
    const next = !t ? "water" : t.closest(TEXTY) ? "text" : t.closest(PRESSABLE) ? "ui" : t.closest(SHEET) ? "paper" : st.pointer.inside ? "water" : "paper";
    zone = next;
    html.classList.toggle("cursor-gone", zone === "text");
    lastMove = performance.now();
    if (helping) hideHelp();
  }, { passive: true });
  addEventListener("pointerdown", () => (down = true), { passive: true });
  addEventListener("pointerup", () => (down = false), { passive: true });
  document.addEventListener("pointerleave", () => html.classList.add("cursor-gone"));
  document.addEventListener("pointerenter", () => html.classList.remove("cursor-gone"));

  store.on("charge", (c) => {
    chargeAt = c.on ? c : null;
  });
  store.on("pull", () => {
    api.retired = true;
    hideHelp();
  });
  store.on("say", ({ text }) => {
    gsap.killTweensOf(say);
    say.textContent = "";
    scramble(say, text.toUpperCase(), { duration: 0.8 });
    gsap.delayedCall(2.4, () => scramble(say, "", { duration: 0.4 }));
  });

  const k = (base, dt) => 1 - Math.pow(1 - base, dt * 60);
  let lastPig = -1;
  store.on("frame", ({ dt }) => {
    const print = st.skin < 0.5;
    const charging = st.charge > 0.001 || (chargeAt && chargeAt.pending);
    // position lerp 0.35, angle lerp 0.15, frame-rate independent
    const kp = st.calm ? 1 : k(0.35, dt);
    const dx = pos.tx - pos.x;
    pos.x += dx * kp;
    pos.y += (pos.ty - pos.y) * kp;
    pos.vx += (dx - pos.vx) * k(0.2, dt);
    // the needle leans back against its motion, as if dragged through size; further while pressed
    pos.tAng = Math.max(-38, Math.min(38, -pos.vx * 1.1)) + (down && zone === "water" ? 8 : 0);
    pos.ang += (pos.tAng - pos.ang) * (st.calm ? 1 : k(0.15, dt));

    const water = zone === "water" && !print;
    const target = {
      needle: water && !charging ? 1 : 0,
      ring: (zone === "ui" || (zone === "paper" && !print)) && !charging ? 1 : 0,
      dot: water && !charging ? 1 : 0,
      // the loupe reads the print only: not over the slate rim around it
      loupe: print && st.pointer.inTray && (zone === "water" || zone === "paper") && !charging ? 1 : 0,
      charge: charging ? 1 : 0,
    };
    if (print && (zone === "ui" || (!st.pointer.inTray && !charging))) target.ring = 1;
    const ke = st.calm ? 1 : k(0.22, dt);
    for (const key in vis) vis[key] += (target[key] - vis[key]) * ke;

    const tr = `translate3d(${pos.x.toFixed(1)}px, ${pos.y.toFixed(1)}px, 0)`;
    needle.style.transform = `${tr} rotate(${pos.ang.toFixed(2)}deg) scaleY(${vis.needle.toFixed(3)})`;
    ring.style.transform = `${tr} scale(${vis.ring.toFixed(3)})`;
    dot.style.transform = `${tr} scale(${(vis.dot * 1).toFixed(3)})`;
    loupe.style.transform = `${tr} scale(${vis.loupe.toFixed(3)})`;
    help.style.transform = tr;
    say.style.transform = tr;
    // charging: the ring closes from 64 px to 10 px around the press, LAYING counts up
    const cx = chargeAt?.x ?? pos.x;
    const cy = chargeAt?.y ?? pos.y;
    const s = 1 - (1 - 10 / 64) * st.charge;
    charge.style.transform = `translate3d(${cx}px, ${cy}px, 0) scale(${(s * vis.charge).toFixed(3)})`;
    arc.style.strokeDashoffset = (1 - st.charge).toFixed(3);
    laying.style.transform = `translate3d(${cx}px, ${cy}px, 0)`;
    laying.style.visibility = vis.charge > 0.5 ? "visible" : "hidden";
    const n = String(Math.round(Math.min(1, st.charge / 0.72) * 100));
    if (layingN.textContent !== n) layingN.textContent = n;
    if (st.nextPig !== lastPig) {
      lastPig = st.nextPig;
      root.style.setProperty("--dot", PIGMENTS[(st.nextPig || 4) - 1].hex);
    }
    // the loupe, in the printed book
    bath.setLoupe({ x: pos.x, y: pos.y, r: 45, on: vis.loupe > 0.5 });

    // the idle helper
    if (!helping && api.armed && !api.retired && !st.calm && !print && zone === "water" && seen && performance.now() - lastMove > 1400) showHelp();
  });

  function showHelp() {
    helping = true;
    const W = ["Stir", "Drop", "Hold"];
    words.forEach((w, i) => {
      gsap.killTweensOf(w);
      w.textContent = "";
      gsap.set(w, { clipPath: "inset(-20% -10% -20% -10%)" });
      scramble(w, W[i].toUpperCase(), { duration: 0.7, delay: i * 0.22, speed: [0.6, 0.4, 0.5][i] });
    });
  }
  function hideHelp() {
    helping = false;
    words.forEach((w) => {
      gsap.killTweensOf(w);
      // never faded: the words are wiped away to the right
      gsap.to(w, { clipPath: "inset(-20% -10% -20% 110%)", duration: 0.2, ease: "power2.in", onComplete: () => (w.textContent = "") });
    });
  }
  api.arm = () => (api.armed = true);
  return api;
}
