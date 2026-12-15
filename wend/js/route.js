// Wend — the route (foundation; read-only). The single source for the header, the timetable and the pass.
//
//   STOPS                       the route table, in order
//   nextDeparture(now)          { date, label: "today" | "tomorrow" | "Thursday", boardsIn: "14 h 22 min", berthsLeft }
//   departures(now, 14)         the next 14 days from the next departure: { date, iso, label, long, tuesday, berthsLeft }
//   whereIsShe(now, locate?)    { text, section, p, flying } from the visitor's clock (locate(clockMinutes) → {id, p,
//                               alt?}: her altitude there; without it, the stop's)
import { hash, fmt, minutes } from "./core.js";

export const STOPS = [
  { label: "MEANDER", name: "Meander", section: "departure", leg: "valley", arrives: null, departs: "07:10", alt: 186, altText: "186 m", moored: false, manner: "painted wet, in gouache", rhymes: null },
  { label: "CLEARLINE", name: "Clearline", section: "clearline", leg: "astronaut", arrives: "09:40", departs: "10:00", alt: 2400, altText: "2,400 m", moored: false, manner: "drawn in ink", rhymes: "the Verdigris: both skies" },
  { label: "ROME", name: "Rome", section: "rome", leg: "rome", arrives: "12:10", departs: "13:40", alt: 52, altText: "52 m, moored", moored: true, manner: "painted in oil, as a view to take home", rhymes: "the Stair: both arches" },
  { label: "SNOW COAST", name: "the Snow Coast", section: "snow-coast", leg: "fuji", arrives: "15:05", departs: null, alt: 1100, altText: "1,100 m", moored: false, manner: "printed in four blocks", rhymes: null },
  { label: "VERDIGRIS", name: "the Verdigris", section: "verdigris", leg: "verdigris", arrives: "17:40", departs: null, alt: 1800, altText: "1,800 m", moored: false, manner: "screen-printed in five inks", rhymes: "Clearline: both skies" },
  { label: "THE STAIR", name: "the Stair", section: "stair", leg: "arch", arrives: "18:20", departs: "19:30", alt: 690, altText: "690 m, moored", moored: true, manner: "painted flat, in acrylic", rhymes: "Rome: both arches" },
  { label: "THE UMBER", name: "the Umber", section: "umber", leg: "figure", arrives: "23:50", departs: null, alt: 300, altText: "300 m", moored: false, manner: "oil on a dark ground", rhymes: null },
  { label: "MEANDER", name: "Meander", section: "arrival", leg: "dawn", arrives: "06:15", departs: "07:10", alt: 186, altText: "186 m", moored: false, manner: "painted wet, in gouache", rhymes: null },
];
export const DEPART = minutes("07:10"), BOARD = minutes("06:40"), BACK = minutes("06:15"), LOOP = 23 * 60 + 5;

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const atTime = (d, m) => { const x = new Date(d); x.setHours(Math.floor(m / 60), m % 60, 0, 0); return x; };
const dayKey = (d) => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
const sameDay = (a, b) => dayKey(a) === dayKey(b);
export const berthsLeft = (d) => 2 + (Math.floor(hash(dayKey(d)) * 1e6) % 10);

export function nextDeparture(now = new Date()) {
  let d = atTime(now, DEPART);
  while (d <= now || d.getDay() === 2) { d.setDate(d.getDate() + 1); d = atTime(d, DEPART); }
  const ms = atTime(d, BOARD) - now;
  const mins = Math.max(0, Math.floor(ms / 60000));
  const tomorrow = new Date(now); tomorrow.setDate(tomorrow.getDate() + 1);
  return {
    date: d,
    label: sameDay(d, now) ? "today" : sameDay(d, tomorrow) ? "tomorrow" : DAYS[d.getDay()],
    boardsIn: ms <= 0 ? "boarding now" : `${Math.floor(mins / 60)} h ${String(mins % 60).padStart(2, "0")} min`,
    berthsLeft: berthsLeft(d),
  };
}

export function departures(now = new Date(), n = 14) {
  const first = nextDeparture(now).date;
  const out = [];
  for (let i = 0; i < n; i++) {
    const d = atTime(first, DEPART); d.setDate(first.getDate() + i);
    out.push({
      date: d,
      iso: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`,
      label: `${DAYS[d.getDay()].slice(0, 3)} ${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`,
      long: `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`,
      tuesday: d.getDay() === 2,
      berthsLeft: berthsLeft(d),
    });
  }
  return out;
}

// where each section is, in the loop's own minutes (0 = 07:10); used when the journey can't be asked
const ROUGH = [["departure", 0, 8], ["climb", 8, 42], ["clearline", 42, 270], ["rome", 270, 390], ["snow-coast", 390, 600], ["verdigris", 600, 655], ["stair", 655, 740], ["umber", 740, 1040], ["fares", 1040, 1070], ["arrival", 1070, 1385]];
const roughLocate = (clock) => {
  const t = (clock - DEPART + 1440) % 1440;
  const r = ROUGH.find(([, a, b]) => t >= a && t < b) || ROUGH[ROUGH.length - 1];
  return { id: r[0], p: (t - r[1]) / (r[2] - r[1]) };
};
const PHRASE = {
  departure: () => "casting off from Pier 3, Meander",
  climb: () => "climbing through the cloud base",
  clearline: (c) => (c >= minutes("09:40") && c < minutes("10:00") ? "stopped at the Lookout, above the weather" : "above the weather, over Clearline"),
  rome: (c) => (c >= minutes("12:10") ? "moored in Rome; the passengers are ashore for lunch" : "coming down into Rome"),
  "snow-coast": () => "over the Snow Coast, where tea is served",
  verdigris: () => "over the Verdigris, turning for home",
  stair: (c) => (c >= minutes("18:20") ? "moored at the Stair" : "coming down at the Stair"),
  umber: () => "low over the Umber with the lamp on",
  fares: () => "over the Umber, in the quiet hours",
  gangway: () => "over the Umber, in the quiet hours",
  arrival: () => "on the way home to Meander",
};

export function whereIsShe(now = new Date(), locate = null) {
  const m = now.getHours() * 60 + now.getMinutes();
  const yesterday = new Date(now); yesterday.setDate(yesterday.getDate() - 1);
  let elapsed = null;
  if (m >= DEPART && now.getDay() !== 2) elapsed = m - DEPART;
  else if (m < BACK && yesterday.getDay() !== 2) elapsed = m + 1440 - DEPART;
  if (elapsed == null) {
    // Tuesday: the washing day. Wednesday before 07:10: she has been in since Tuesday, so she is not turning round
    const boards = m >= BOARD ? "Boarding now; she casts off at 07:10." : "She boards at 06:40 and casts off at 07:10.";
    return {
      flying: false, section: "departure", p: 0,
      text: now.getDay() === 2
        ? "At Pier 3, Meander. Tuesdays she’s washed. She leaves again on Wednesday at 07:10."
        : now.getDay() === 3 ? `At Pier 3, Meander. ${boards}` : `At Pier 3, Meander, turning round. ${boards}`,
    };
  }
  const clock = (DEPART + elapsed) % 1440;
  const at = (locate && locate(clock)) || roughLocate(clock);
  const stop = STOPS.find((s) => s.section === at.id);
  const alt = at.alt ?? (stop ? stop.alt : null);
  const phrase = (PHRASE[at.id] || (() => "on the loop"))(clock);
  return { flying: true, section: at.id, p: at.p, text: `It’s ${fmt.time(m)}. She’s ${phrase}${alt ? `, at ${fmt.alt(alt)}` : ""}.` };
}
