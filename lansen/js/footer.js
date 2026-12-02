// Footer: the live line ("It’s 11:42 p.m. where you are. A good hour to build.": the visitor's own time, each new
// minute rolling in digit by digit, the second sentence following the hour), and the giant wordmark: its letters rise
// one by one as it enters, the pixel mark gathers as their full stop, and the letters lean, very slightly, toward the
// pointer, like stalks toward the light (a shear on their feet, so the baseline stays true). Under calm: the time still keeps up (no roll), the wordmark simply stands.
import { $, $$, calm, fine, gsap, clamp, damp, loopWhileVisible, once, pointer } from "./core.js";

export default function init(root) {
  liveLine($("[data-footer-now]", root));
  wordmark($("[data-footer-word]", root));
}

// ── the visitor's hour ──
const MOODS = [
  [5, "A good hour to build."], // late night, before 5 a.m.
  [12, "Catch the idea before the day does."], // morning
  [17, "Steal an hour for yourself."], // afternoon
  [22, "The quiet part of the day begins."], // evening
  [24, "A good hour to build."], // late night
];
const mood = (h) => MOODS.find(([until]) => h < until)[1];
// written as the page's prose writes the hour ("a 2 a.m. note", "At 8 a.m."); PM is for the mono labels of the mock UIs
const clockText = (d) => {
  const h = d.getHours();
  return `${h % 12 || 12}:${String(d.getMinutes()).padStart(2, "0")} ${h < 12 ? "a.m." : "p.m."}`;
};

function liveLine(p) {
  if (!p) return;
  p.innerHTML =
    'It’s <time class="footer__time tnum" data-footer-time><span class="visually-hidden" data-footer-said></span><span class="footer__digits" aria-hidden="true" data-footer-digits></span></time> where you are. <em class="footer__mood" data-footer-mood></em>';
  const time = $("[data-footer-time]", p);
  const said = $("[data-footer-said]", p);
  const digits = $("[data-footer-digits]", p);
  const moodEl = $("[data-footer-mood]", p);
  let shown = "";
  let shownMood = "";

  const slot = (ch) => `<span class="footer__slot"><span>${ch}</span></span>`;
  const set = (animate) => {
    const now = new Date();
    const text = clockText(now);
    const m = mood(now.getHours());
    time.dateTime = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    said.textContent = text;
    if (text !== shown) {
      const roll = animate && !calm && gsap && shown.length === text.length;
      if (!roll) digits.innerHTML = [...text].map(slot).join("");
      else {
        // only the figures that changed roll: the old one up and out, the new one up from below
        $$(".footer__slot", digits).forEach((s, i) => {
          if (shown[i] === text[i]) return;
          const old = s.firstElementChild;
          const next = document.createElement("span");
          next.textContent = text[i];
          s.appendChild(next);
          gsap.fromTo(next, { yPercent: 100 }, { yPercent: 0, duration: 0.9, ease: "expo.out", delay: i * 0.04 });
          gsap.to(old, {
            yPercent: -100,
            opacity: 0,
            duration: 0.7,
            ease: "power3.in",
            delay: i * 0.04,
            onComplete: () => {
              old.remove();
              next.style.cssText = "";
            },
          });
        });
      }
      shown = text;
    }
    if (m !== shownMood) {
      if (animate && !calm && gsap && shownMood) {
        gsap.to(moodEl, {
          opacity: 0,
          y: -6,
          duration: 0.5,
          ease: "power2.in",
          onComplete: () => {
            moodEl.textContent = m;
            gsap.fromTo(moodEl, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 1, ease: "expo.out" });
          },
        });
      } else moodEl.textContent = m;
      shownMood = m;
    }
  };

  // on the minute, every minute (and at once when the tab comes back)
  let timer;
  const schedule = () => {
    clearTimeout(timer);
    const now = new Date();
    timer = setTimeout(() => {
      set(true);
      schedule();
    }, 60000 - (now.getSeconds() * 1000 + now.getMilliseconds()) + 40);
  };
  set(false);
  schedule();
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) return clearTimeout(timer);
    set(false);
    schedule();
  });
}

// ── the wordmark ──
function wordmark(word) {
  if (!word) return;
  const chars = $$(".footer__char", word);
  const pix = $$(".footer__mark i", word);
  if (calm) return;

  // the mark's pixels gather in a scattered order once the letters have risen
  const order = [5, 0, 10, 15, 2, 13, 7, 8, 1, 14, 6, 9, 3, 12, 4, 11];
  pix.forEach((el, i) => el.style.setProperty("--j", String(order.indexOf(i) >> 1)));
  word.classList.add("is-armed");
  once(word, () => requestAnimationFrame(() => word.classList.add("is-in")), "0px 0px -6% 0px");

  if (!fine) return;
  // lean toward the pointer: each letter's top goes its way, more the farther it is, only while the pointer is near
  const MAX = 2.6; // degrees of shear
  const centres = new Float32Array(chars.length); // each letter's middle, from the wordmark's left (layout, not transforms)
  const lean = new Float32Array(chars.length);
  let measured = false;
  const measure = () => {
    chars.forEach((c, i) => (centres[i] = c.offsetLeft - word.offsetLeft + c.offsetWidth / 2));
    measured = true;
  };
  addEventListener("resize", () => (measured = false));
  document.fonts?.ready.then(() => (measured = false));
  let rest = true;
  loopWhileVisible(
    word,
    (t, dt) => {
      if (!measured) measure();
      const r = word.getBoundingClientRect();
      // how near: full over the wordmark and just above it, gone a few hundred px higher up
      const above = r.top - pointer.y;
      const near = pointer.active ? 1 - clamp((above - 100) / 280) : 0;
      let moving = false;
      for (let i = 0; i < chars.length; i++) {
        const dx = pointer.x - (r.left + centres[i]);
        const target = near > 0 ? MAX * near * (dx / (Math.abs(dx) + r.width * 0.16)) : 0;
        const v = damp(lean[i], target, 3.6, dt);
        if (Math.abs(v - lean[i]) > 0.0004) moving = true;
        lean[i] = v;
      }
      if (!moving && rest) return;
      rest = !moving;
      for (let i = 0; i < chars.length; i++) chars[i].style.transform = `skewX(${(-lean[i]).toFixed(3)}deg)`;
    },
    "40px 0px",
  );
}
