// Loggia — the header. A fixed bar in the colours of the room you are standing in (transparent on the entrance's
// blue), with a hairline under it. The wordmark (handed over by the entrance's preloader); a mini floor plan of the
// five rooms with the one you are in lit, and the guide number of its work rolling like an odometer; then Room tone,
// the Plan and Take one home, with a red dot and a count for every work taken. After 22:00 it minds your step.
import { $, $$, html, calm, on, taken, isLate, ROOMS } from "./core.js";

// the guide number shown in each room. In the passages (the introduction, and everything after Room IV) there is no
// work to number: the room's own name stands in its place, and on the mini plan the introduction lights its doorway
// and the rooms after Room IV light the open-ended room beyond it. The odometer keeps the last work's number under
// the name, so it rolls on from there when you come back to a work.
const GUIDE = { entrance: 101, hang: 101, noon: 102, above: 103, print: 104, reach: 105, behind: 105, take: 105, edition: 105, visit: 105 };
const AT = { hang: "hang", behind: "beyond", take: "beyond", edition: "beyond", visit: "beyond" };
// and where a passage stands in the walk, for those who hear the header rather than see it: the introduction lies
// between two works; every room after Room IV is beyond it (as the mini plan's last room says)
const PASSAGE = { hang: "between the Entrance and Room I" };

export default function init() {
  const header = $("[data-header]");
  if (!header) return;
  rooms(header);
  takenCount(header);
  late();
  scrolled();
  handover(header);
}

function rooms(header) {
  const plan = $(".miniplan", header);
  const links = $$("[data-nav]", header);
  const guide = $("[data-guide]", header);
  const cols = $$(".odo__col", header);
  const passage = $("[data-passage]", header);
  const said = $("[data-guide-text]", header);
  const set = (room) => {
    const n = GUIDE[room] ?? 101;
    const R = ROOMS[room];
    const work = !!R?.guide;
    const at = AT[room] ?? room;
    plan?.setAttribute("data-at", at);
    for (const a of links) {
      if (a.dataset.nav === at) a.setAttribute("aria-current", "location");
      else a.removeAttribute("aria-current");
    }
    String(n)
      .split("")
      .forEach((d, i) => cols[i]?.style.setProperty("--n", d));
    guide?.classList.toggle("is-between", !work);
    if (passage && !work) passage.textContent = R?.name ?? "";
    if (said) said.textContent = work ? `Guide ${n}: ${R.name}, ${R.title}` : R ? `${R.name}, ${PASSAGE[room] ?? "beyond Room IV"}` : "The gallery";
  };
  set(html.dataset.room || "entrance");
  on("room", set);
}

function takenCount(header) {
  const box = $("[data-taken]", header);
  const count = $("[data-taken-count]", header);
  const said = $("[data-taken-text]", header);
  if (!box || !count) return;
  const set = (pop) => {
    const n = taken.size;
    box.hidden = !n;
    count.textContent = String(n);
    // the link's name: "Take one home — 2 works taken" (the figure and the dot are for the eye)
    if (said) said.textContent = n ? ` — ${n} ${n === 1 ? "work" : "works"} taken` : "";
    if (pop && !calm) {
      box.classList.remove("is-pop");
      void box.offsetWidth; // the red dot's pop, again
      box.classList.add("is-pop");
    }
  };
  set(false);
  on("taken", () => set(true));
}

// over the entrance the bar is clear on the blue; once you start walking, the painting moves under it (the arch's white
// stone comes up behind the words), so the bar takes the entrance's wall. A class at a threshold, nothing measured.
function scrolled() {
  let was = null;
  const check = () => {
    const now = scrollY > 40;
    if (now !== was) html.classList.toggle("is-scrolled", (was = now));
  };
  addEventListener("scroll", check, { passive: true });
  check();
}

// late opening: from 22:00 a note beside the mini plan, and on the Plan (where narrower screens see it); re-checked
// once a minute, on the minute
function late() {
  const notes = $$("[data-late]");
  const check = () => {
    const v = isLate();
    for (const note of notes) note.hidden = !v;
    html.classList.toggle("is-late", v);
    setTimeout(check, 60000 - (Date.now() % 60000) + 50);
  };
  check();
}

// the entrance's preloader hands its wordmark over: emit("handover", { el }) (or { rect }) as its own word goes, and the
// header's word flies from there into its place (a FLIP). Without a handover the header simply fades in when ready.
function handover(header) {
  const word = $(".header__word", header);
  on("handover", (d) => {
    header.classList.add("is-handed");
    const from = d?.rect ?? d?.el?.getBoundingClientRect?.();
    if (!word || !from || !from.width || calm) return;
    const to = word.getBoundingClientRect();
    if (!to.width) return;
    const s = from.width / to.width;
    word.animate(
      [
        { transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${s})` },
        { transform: "none" },
      ],
      { duration: 1100, easing: "cubic-bezier(0.65, 0, 0.35, 1)" },
    );
  });
}
