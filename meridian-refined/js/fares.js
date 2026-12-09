// Fares: the billing switch slides its thumb and flips every price on its split-flap cards. Without scripts the
// switch still works (CSS :has picks the price); under reduced motion it jumps.
import { $, $$ } from "./core.js";
import { Flap } from "./flap.js";

export default function init(root) {
  const billing = $(".fares__billing", root);
  const radios = $$('input[name="fares-billing"]', root);
  const period = () => (radios.find((r) => r.checked)?.value === "yearly" ? "yearly" : "monthly");

  // ── the thumb: sized and placed on the checked label ──
  const measure = () => {
    if (!billing) return;
    const labels = $$("label", billing);
    const i = period() === "yearly" ? 1 : 0;
    const l = labels[i];
    if (!l) return;
    billing.style.setProperty("--thumb-w", `${l.offsetWidth}px`);
    billing.style.setProperty("--thumb-x", `${l.offsetLeft - 4}px`);
    billing.classList.add("is-measured");
  };
  measure();
  document.fonts?.ready.then(measure);
  addEventListener("resize", measure);

  // ── prices on flaps ──
  const flaps = $$(".ticket__amount[data-monthly]", root).map((el) => {
    const m = el.dataset.monthly;
    const y = el.dataset.yearly;
    const holder = document.createElement("span");
    holder.className = "flap--paper";
    holder.textContent = period() === "yearly" ? y : m;
    el.append(holder);
    el.classList.add("is-flap");
    const flap = new Flap(holder, { length: Math.max(m.length, y.length), align: "right" });
    return { el, flap, m, y };
  });

  // A price turns through digits only, counting the short way to the new figure (up when it rises, down when it
  // falls, at most three cards), so either way the switch reads the same and lands in about a third of a second. A
  // character off the digits (the "$", a blank) turns over in one card.
  const UP = "0123456789";
  const DOWN = [...UP].reverse().join("");
  const amount = (s) => parseFloat(String(s).replace(/[^\d.]/g, "")) || 0;
  const update = () => {
    measure();
    const p = period();
    flaps.forEach(({ flap, m, y }, i) => {
      const to = p === "yearly" ? y : m;
      flap.spindle = amount(to) < amount(flap.text) ? DOWN : UP;
      flap.set(to, { delay: i * 0.06, stagger: 0.04, speed: 0.08, maxSteps: 3 });
    });
  };
  radios.forEach((r) => r.addEventListener("change", update));
}
