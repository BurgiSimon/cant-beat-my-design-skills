// Fares: the billing switch slides its thumb and flips every price on its split-flap cards; the Season ticket is
// stamped "Most travelled" as it arrives (the ticket gives under the stamp); the tickets lean toward the pointer and
// catch the light. Without scripts the switch still works (CSS :has picks the price); under reduced motion it jumps.
// A change of billing is announced in one polite status line.
import { $, $$, calm, fine, gsap, once } from "./core.js";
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

  // every price changes at once, so one polite line says which prices are now shown (only on a change, never on load)
  const status = $("[data-billing-status]", root);
  const update = () => {
    measure();
    const p = period();
    flaps.forEach(({ flap, m, y }, i) => flap.set(p === "yearly" ? y : m, { delay: i * 0.08, stagger: 0.05, speed: 0.07 }));
    if (status) status.textContent = p === "yearly" ? "Showing yearly prices" : "Showing monthly prices";
  };
  radios.forEach((r) => r.addEventListener("change", update));

  // ── the stamp ──
  const stamp = $("[data-stamp]", root);
  if (stamp && !calm) {
    once(stamp, () => {
      setTimeout(() => {
        stamp.classList.add("is-stamped");
        const ticket = stamp.closest(".ticket");
        if (gsap && ticket) {
          // the ticket gives a little under the stamp, then settles
          gsap.fromTo(
            ticket,
            { y: 0, scale: 1 },
            { keyframes: [{ y: 3, scale: 0.992, duration: 0.09, ease: "power2.in" }, { y: 0, scale: 1, duration: 0.7, ease: "elastic.out(1, 0.45)" }], delay: 0.3 },
          );
        }
      }, 650);
    }, "0px 0px -25% 0px");
  }

  // ── the tickets lean toward the pointer, and a sheen follows it ──
  if (!calm && fine && gsap) {
    for (const item of $$(".fares__item", root)) {
      const t = $(".ticket", item);
      const rx = gsap.quickTo(t, "rotationX", { duration: 0.8, ease: "power3.out" });
      const ry = gsap.quickTo(t, "rotationY", { duration: 0.8, ease: "power3.out" });
      const lift = gsap.quickTo(t, "z", { duration: 0.8, ease: "power3.out" });
      item.addEventListener("pointermove", (e) => {
        const r = item.getBoundingClientRect();
        const nx = (e.clientX - r.left) / r.width - 0.5;
        const ny = (e.clientY - r.top) / r.height - 0.5;
        rx(-ny * 6);
        ry(nx * 7);
        lift(18);
        t.style.setProperty("--gx", `${((nx + 0.5) * 100).toFixed(1)}%`);
        t.style.setProperty("--gy", `${((ny + 0.5) * 100).toFixed(1)}%`);
      });
      item.addEventListener("pointerleave", () => {
        rx(0);
        ry(0);
        lift(0);
      });
    }
  }
}
