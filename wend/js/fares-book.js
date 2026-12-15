// #fares: the booking form (the paperwork itself). It sends nothing (method="dialog" outside a dialog submits nowhere,
// and submit is handled here). Works in every mode with JS: live, and the poster book (calm books with no feed).
//   1 · the date: the next fourteen departures from route.departures(), a native radio group (arrow keys move
//       through it and skip the disabled Tuesdays, which are struck through: washing day)
//   2 · the berth: three radios; the chosen one's punched hole lights (CSS), the plan lights its class at 15% and
//       rings the assigned cabin in signal, and the berth line under the plan says where it is (aria-live). On a
//       phone the plan is a strip that scrolls sideways: it is brought round to the chosen cabin.
//   3 · the name: optional, PASSENGER if left
//   4 · print: the pass feeds out of the slot (js/fares-pass.js)
import { departures } from "./route.js";
import { on } from "./core.js";
import { passDesk } from "./fares-pass.js";

const PORT = (berth) => `Berth ${berth}, B deck, on the port side.`;
// where each assigned cabin sits along the plan (its middle, as a fraction of the drawing's width)
const AT = { "14C": 0.216, "24A": 0.468, "32A": 0.72 };

export function booking(root, env) {
  const form = root.querySelector(".fares__grid");
  const strip = root.querySelector(".fares__dates");
  const plan = root.querySelector(".fares__plan");
  const deck = root.querySelector(".fares__strip");
  const where = root.querySelector(".fares__where");
  if (!form || !strip) return;
  const days = departures(new Date(), 14);
  const first = days.find((d) => !d.tuesday);
  const desk = passDesk(root, env, first);

  // 1 · the strip of dates
  strip.replaceChildren(...days.map((d) => dateCell(d, d === first)));

  // 2 · the berth lights the plan
  const radios = [...form.querySelectorAll('input[name="berth"]')];
  const light = (bring) => {
    const r = radios.find((x) => x.checked);
    if (!r) return;
    plan?.setAttribute("data-lit", r.value);
    if (where) { where.textContent = PORT(r.dataset.berth); where.classList.add("is-lit"); }
    if (bring) toCabin(deck, AT[r.dataset.berth], env);
  };
  form.addEventListener("change", (e) => { if (e.target.name === "berth") light(true); });
  light(false);   // a reload can keep a choice

  // a phone's plan scrolls sideways: then (only then) it is a stop for the keyboard, so its arrows can move it
  const focusable = () => {
    if (!deck) return;
    const scrolls = deck.scrollWidth > deck.clientWidth + 1;
    if (scrolls) { deck.tabIndex = 0; deck.setAttribute("role", "group"); deck.setAttribute("aria-label", "Plan of B deck, scrolls sideways"); }
    else { deck.removeAttribute("tabindex"); deck.removeAttribute("role"); deck.removeAttribute("aria-label"); }
  };
  focusable();
  on("resize", focusable);

  // 4 · print
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const r = radios.find((x) => x.checked);
    if (!r) {
      if (where) { where.classList.remove("is-lit"); where.textContent = "Choose a berth first: Bunk, Cabin or Stateroom."; }
      radios[0]?.focus();
      return;
    }
    const iso = form.querySelector('input[name="date"]:checked')?.value;
    const day = days.find((d) => d.iso === iso) || first;
    const name = (form.elements.name?.value || "").trim().replace(/\s+/g, " ") || "Passenger";
    desk.print({ day, berth: r.dataset.berth, name });
  });
}

// bring the plan round so the chosen cabin is in the middle of the strip (a phone; elsewhere the plan fits)
function toCabin(deck, u, env) {
  if (!deck || u == null || deck.scrollWidth <= deck.clientWidth + 1) return;
  const d = deck.querySelector(".fares__draw").getBoundingClientRect(), s = deck.getBoundingClientRect();
  const left = deck.scrollLeft + d.left - s.left + u * d.width - deck.clientWidth / 2;
  deck.scrollTo({ left: Math.max(0, left), behavior: env.mode === "live" ? "smooth" : "auto" });
}

// one departure: WED / 16 / DEC, or, on a Tuesday, struck through and disabled ("washing day")
function dateCell(d, checked) {
  const [dow, , mon] = d.label.split(" ");
  const label = el("label", "fares__date" + (d.tuesday ? " is-wash" : ""));
  const input = el("input");
  Object.assign(input, { type: "radio", name: "date", value: d.iso, checked, disabled: d.tuesday });
  input.setAttribute("aria-label", d.tuesday ? `${d.long}: washing day, no departure` : d.long);
  const day = el("span", "fares__day");
  day.setAttribute("aria-hidden", "true");
  day.append(el("span", "fares__dow", dow), el("span", "fares__dnum", String(d.date.getDate())), d.tuesday ? el("span", "fares__wash", "washing day") : el("span", "fares__mon", mon));
  label.append(input, day);
  return label;
}

function el(tag, cls = "", text = "") {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}
