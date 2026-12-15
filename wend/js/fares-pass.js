// #fares: the boarding pass. It feeds out of the slot at the foot of the counter the way a thermal printer does: down
// in fourteen steps over 0.7 s (the site's only stepped motion; under calm it is simply there). Cloud paper, indigo
// ink: WEND⬬ · Unhurried · MEANDER → MEANDER, then 07:10 · PIER 3 · BOARDS 06:40 · the date · the berth · the name.
// Its "barcode" is honest decoration: seven bars as wide as the seven legs between the stops, in minutes (they add up
// to the loop, 23 h 05 min), with the minutes printed underneath as barcodes do.
//   The tray it lands in keeps its room in live mode, invisible, from the first layout: printing (and holding) never
//   changes the section's length, so nothing the stage measures from it moves.
//   The stub: drag it down along the perforation (a fine pointer), or press Tear off the stub. It comes away at the
//   top first, then turns 3° and drops 40 px, fading.
//   Hold this berth: the honest answer, said in the polite live region and laid on a night slip below.
import { STOPS, LOOP } from "./route.js";
import { minutes, clamp, calm, mode, sound } from "./core.js";

const STEPS = "steps(14)";
const PRINTED = (day, b, name) => `Printed: your boarding pass for ${day.long}, 07:10 from Pier 3, boarding at 06:40, berth ${b}, ${name}.`;
const HELD = (b) => `Held, in spirit. Wend is a design study and no ship leaves. If one did, berth ${b} would be yours.`;

export function passDesk(root, env, first) {
  const out = root.querySelector(".fares__out");
  const pass = out?.querySelector(".fares__pass");
  const said = root.querySelector(".fares__said");
  if (!pass || !said) return { print() {} };
  const stub = pass.querySelector(".fares__stub");
  const then = out.querySelector(".fares__then");
  const tearBtn = out.querySelector(".fares__tear");
  const holdBtn = out.querySelector(".fares__hold-btn");
  const still = () => calm || mode !== "live" || env.mode !== "live";
  let berth = "", feed = null, run = 0;

  barcode(pass);
  const fill = (sel, text) => out.querySelectorAll(`[data-f="${sel}"]`).forEach((e) => (e.textContent = text));
  // the empty tray holds a pass as it would print by default, so its room is exactly a pass's
  if (first) fill("date", first.label);
  out.inert = true;   // (and .is-empty, from the markup: invisible in live mode, not there in the poster book)

  // a line for the live region; a beat later, so a repeat is announced too
  const say = (text) => { said.textContent = ""; setTimeout(() => (said.textContent = text), 80); };

  function print({ day, berth: b, name }) {
    berth = b;
    fill("date", day.label);
    fill("berth", b);
    fill("name", name);
    // a fresh pass: the stub back on, nothing held yet
    pass.classList.remove("is-torn", "is-pulling");
    pass.style.setProperty("--tear", "0");
    stub.inert = false; stub.removeAttribute("aria-hidden");
    tearBtn.hidden = false; then.style.minHeight = "";
    out.classList.remove("is-held", "is-empty");
    out.inert = false;
    feed?.cancel();
    const mine = ++run;
    if (still()) { then.classList.remove("is-waiting"); then.inert = false; }
    else {
      // the actions wait until the paper is out
      then.classList.add("is-waiting"); then.inert = true;
      feed = pass.animate([{ translate: "0 -100%" }, { translate: "0 0" }], { duration: 700, easing: STEPS });
      feed.finished.then(() => { if (mine === run) { then.classList.remove("is-waiting"); then.inert = false; } }, () => {});
    }
    say(PRINTED(day, b, name));
  }

  function tear() {
    if (pass.classList.contains("is-torn")) return;
    pass.classList.remove("is-pulling");
    pass.classList.add("is-torn");
    stub.inert = true; stub.setAttribute("aria-hidden", "true");
    if (!still()) sound.punch?.();
    const had = document.activeElement === tearBtn;
    // keep the row's height: where the two buttons wrap, losing one must not shorten the section
    then.style.minHeight = then.offsetHeight + "px";
    tearBtn.hidden = true;
    if (had) holdBtn.focus();
  }

  tearBtn.addEventListener("click", tear);
  holdBtn.addEventListener("click", () => {
    if (!berth) return;
    out.classList.add("is-held");
    say(HELD(berth));
  });

  // drag the stub down along the perforation: it comes away from the top as you pull; let go short and it settles
  // back. Fine pointers only (on touch the page scrolls; the button tears).
  let drag = null;
  stub.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "touch" || e.button !== 0 || pass.classList.contains("is-torn")) return;
    drag = { y: e.clientY, h: Math.max(80, pass.offsetHeight * 0.55), id: e.pointerId };
    stub.setPointerCapture(e.pointerId);
    pass.classList.add("is-pulling");
    e.preventDefault();
  });
  stub.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const t = clamp((e.clientY - drag.y) / drag.h);
    pass.style.setProperty("--tear", t.toFixed(3));
    if (t >= 1) { drag = null; tear(); }
  });
  const letGo = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    drag = null;
    pass.classList.remove("is-pulling");
    pass.style.setProperty("--tear", "0");
  };
  stub.addEventListener("pointerup", letGo);
  stub.addEventListener("pointercancel", letGo);

  return { print };
}

// seven bars, one per leg between the stops, as wide as its minutes; and the minutes, printed under them
function barcode(pass) {
  const bars = pass.querySelector(".fares__bars"), digits = pass.querySelector(".fares__digits");
  if (!bars) return;
  const at = STOPS.map((s) => minutes(s.arrives || s.departs));
  const legs = at.slice(1).map((m, i) => (m - at[i] + 1440) % 1440);
  if (legs.reduce((a, b) => a + b, 0) !== LOOP) console.warn("[wend] fares: the legs do not add up to the loop");
  bars.replaceChildren(...legs.map((m) => { const b = document.createElement("span"); b.style.flex = `${m} 1 0`; return b; }));
  digits.textContent = legs.join(" ");
}
