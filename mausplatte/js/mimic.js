// The grey screen: four plants on one instrument, run by the page's own clock and wind. Two lines go through all of it:
// the ground, from Furi down to Zermatt, up to the Gornergrat, down the penstock and up to the reservoir; and below it
// the line that joins the twelve pointers. Every scale is set so that the normal range has the same height, so when all
// is well that line is nearly flat, and whatever is wrong sticks out of it.
//
// Three buttons make trouble, an alarm list says what to do, and a switch shows the same screen the way such screens
// looked in the 1990s, in the sixteen colours of the time. All values are invented and come from the minute alone.

import { hhmm } from "./clock.js";
import { trainsAt, STOPS, UP, LIFT } from "./timetable.js";
import { LIFTS } from "./scene/lines.js";
import { BAYER, vnoise, hash, clamp, smooth } from "./scene/noise.js";
import { L, num } from "./lang.js";

const wrap = (m) => ((m % 1440) + 1440) % 1440;
const BLOW = 66, BUSY = 612; // the wind the button asks for; an hour when everything runs
const SCALE = { top: 14, hi: 41, lo: 67, foot: 91 }; // art pixels

// ── the values, all from the minute
const n = (m, len, seed) => vnoise(m / len, 0.5, seed) * 2 - 1;
const bump = (m, at, w) => Math.exp(-((Math.min(Math.abs(m - at), 1440 - Math.abs(m - at)) / w) ** 2));

/** What the village draws, in litres a second. */
const demand = (m) => 15 + 58 * bump(m, 455, 74) + 24 * bump(m, 735, 120) + 50 * bump(m, 1130, 96) + 1.6 * n(m, 9, 3);
/** The reservoir over the day: what the springs bring less what the village draws, added up; and the springs' mean. */
const [LEVEL, SPRINGS] = (() => {
  const d = Array.from({ length: 1440 }, (_, m) => demand(m)), mean = d.reduce((a, v) => a + v, 0) / 1440;
  let s = 0;
  const sum = d.map((v) => (s += mean - v)), lo = Math.min(...sum), hi = Math.max(...sum);
  return [sum.map((v) => 61 + (34 * (v - lo)) / (hi - lo)), mean];
})();
const level = (m) => LEVEL[Math.floor(wrap(m))];
const hertz = (m) => 50 + 0.026 * n(m, 11, 5) + 0.011 * n(m, 2.3, 6);
const megawatts = (m) => 3.3 + 0.75 * bump(m, 470, 130) + 0.6 * bump(m, 1125, 150) + 0.14 * n(m, 40, 8);
const airAt = (m, season) => ({ winter: -13.5, spring: -4.2, summer: 3.4, autumn: -1.8 })[season] + 3.2 * bump(m, 870, 260) + 0.7 * n(m, 50, 11);

/** The trains and their power: a train going up draws by the metres it climbs in a minute, one going down feeds half as much. */
const railway = (m) => {
  const list = trainsAt(m).map((t) => {
    const next = trainsAt(m + 0.3).find((o) => o.up === t.up && o.dep === t.dep), rate = next ? Math.abs(next.at - t.at) / 0.3 : 0;
    return { ...t, kw: t.up ? 45 + rate * 11.4 : rate * 7.2 };
  });
  // in tens already here, so that the three figures on the screen add up
  const sum = (up) => Math.round(list.reduce((a, t) => a + (t.up === up ? t.kw : 0), 0) / 10) * 10, draw = sum(true), feed = sum(false);
  return { list, up: list.filter((t) => t.up).length, down: list.filter((t) => !t.up).length, draw, feed, net: draw - feed };
};

// ── the four plants: names, and three scales each. lo to hi is the normal range, `marks` are limits beyond it
const DIALS = {
  wind: { name: L("Wind", "Wind"), unit: "km/h", lo: 0, hi: 40, marks: [60] },
  drive: { name: L("Drive", "Antrieb"), unit: "kW", lo: 200, hi: 400 },
  gear: { name: L("Gearbox", "Getriebe"), unit: "°C", lo: 45, hi: 75 },
  volts: { name: L("Line", "Fahrdraht"), unit: "V", lo: 690, hi: 760 },
  late: { name: L("Late", "Verspätung"), unit: "min", lo: 0, hi: 180, say: (v) => `${Math.floor(v / 60)}:${String(Math.floor(v % 60)).padStart(2, "0")}`, edge: (v) => String(v / 60) },
  brakes: { name: L("Brakes", "Bremsen"), unit: "°C", lo: 10, hi: 110 },
  needles: { name: L("Nozzles", "Düsen"), unit: "%", lo: 40, hi: 95 },
  press: { name: L("Pressure", "Druck"), unit: "bar", lo: 48.5, hi: 51.5, digits: 1 },
  hertz: { name: L("Grid", "Netz"), unit: "Hz", lo: 49.95, hi: 50.05, digits: 2 },
  springs: { name: L("Springs", "Quellen"), unit: "l/s", lo: 20, hi: 50 },
  demand: { name: L("Demand", "Verbrauch"), unit: "l/s", lo: 5, hi: 80 },
  air: { name: L("Air, top", "Luft oben"), unit: "°C", lo: -25, hi: 15, digits: 1 },
};
const PLANTS = [
  { id: "gondola", name: L("Gondola to Furi", "Gondelbahn nach Furi"), unit: L("m/s on the rope", "m/s am Seil"), dials: ["wind", "drive", "gear"], tags: [["Furi", "nw"], ["Zermatt", "se"]] },
  { id: "rail", name: L("Rack railway", "Zahnradbahn"), unit: L("kW from the grid", "kW aus dem Netz"), dials: ["volts", "late", "brakes"], tags: [["Gornergrat", "e"]] },
  { id: "power", name: L("Power station", "Kraftwerk"), unit: L("MW to the grid", "MW ins Netz"), dials: ["needles", "press", "hertz"], tags: [[L("Intake", "Fassung"), "w"], [L("Grid, 6 h", "Netz, 6 h"), "ne"]] },
  { id: "water", name: L("Waterworks", "Wasserversorgung"), unit: L("% in the reservoir", "% im Reservoir"), dials: ["springs", "demand", "air"], tags: [["0", "h0"], ["12", "h12"], ["24", "h24"]] },
];

/** The gondola's state in a line that fits under its name. */
const GONDOLA = {
  run: L("Runs as it should", "Fährt, wie sie soll"),
  warn: L("Wind warning. Runs slower", "Windwarnung. Fährt langsamer"),
  alarm: L("Wind alarm. Clearing the rope", "Windalarm. Wird leergefahren"),
  windstop: L("Stopped for wind. Nobody on it", "Steht wegen Wind. Niemand drin"),
  estop: L("Emergency stop", "Not-Halt"),
  held: L("Released. Nothing starts by itself", "Gelöst. Von selbst startet nichts"),
  closed: L(`Closed until ${hhmm(LIFT.from)}`, `Geschlossen bis ${hhmm(LIFT.from)}`),
};
const trainText = ({ up, down }, m) => {
  if (up || down) return L(`${up} going up, ${down} coming down`, `${up} bergwärts, ${down} talwärts`);
  const next = UP.find((d) => d > m) ?? UP[0];
  return L(`No trains until ${hhmm(next)}`, `Keine Züge bis ${hhmm(next)}`);
};
const waterText = (m, season) => {
  if (m < 371 || m >= 1350) return L("Filling. The village sleeps", "Füllt sich. Das Dorf schläft");
  if (m < 539) return L("Falling. The village showers", "Sinkt. Das Dorf duscht");
  if (m < 659) return season === "winter" ? L("Filling. The village is out skiing", "Füllt sich. Das Dorf fährt Ski") : L("Filling. The village is at work", "Füllt sich. Das Dorf arbeitet");
  if (m < 811) return L("Falling a little. Lunch", "Sinkt leicht. Zmittag");
  if (m < 1028) return L("Filling. The village is outdoors", "Füllt sich. Das Dorf ist draussen");
  if (m < 1232) return L("Falling. The village cooks", "Sinkt. Das Dorf kocht");
  return L("Filling. The dishes are done", "Füllt sich. Der Abwasch ist gemacht");
};

// ── the alarms. prio 1 is worst; each says what is wrong and what to do, and its first button does it
const ALARM = {
  stop: { prio: 1, tag: L("ES_1 TRIPPED GONDOLA", "NH_1 AUSGELOEST GONDELBAHN") },
  wind: { prio: 2, tag: L("ANEMO_1 HH 66.0 KM/H", "ANEMO_1 HH 66.0 KM/H") },
  knock: { prio: 2, tag: L("RAS REQ LINE 2 DRV", "RAS ANFR LINIE 2 ANTR") },
  wire: { prio: 3, tag: L("TT_3089 -40.0 DEGC", "TT_3089 -40.0 GRADC") },
};
/** A shape for each priority, told apart by its corners: two pixels to a unit. */
const SHAPE = {
  1: "M5 0h8v1h2v1h1v1h1v2h1v8h-1v2h-1v1h-1v1h-2v1H5v-1H3v-1H2v-1H1v-2H0V5h1V3h1V2h1V1h2z",
  2: "M8 0h2v2h1v2h1v2h1v2h1v2h1v2h1v2h1v2h1v2H0v-2h1v-2h1v-2h1v-2h1V8h1V6h1V4h1V2h1z",
  3: "M1 1h16v16H1z",
};
/** What the old screen wrote into its alarm list all day, with nothing wrong at all. */
const NOISE = L(
  "PUMP 3 RUNNING|DOOR B CLOSED|FAN 2 OK|TRAIN HAS LEFT|LEVEL NORMAL|PRINTER OUT OF PAPER|USER LOGGED ON|VALVE V12 OPEN OR CLOSED|FAN 2 STILL OK|TEST ALARM, IGNORE|PUMP 3 STOPPED|LEVEL VERY NORMAL|USER LOGGED ON AGAIN|TEST ALARM, DO NOT IGNORE|CABINET LIGHT ON|HORN OFF|TRAIN HAS ARRIVED|COM2 OK|COM2 NOT OK|COM2 OK",
  "PUMPE 3 LAEUFT|TUER B ZU|LUEFTER 2 OK|ZUG ABGEFAHREN|NIVEAU NORMAL|DRUCKER OHNE PAPIER|BENUTZER ANGEMELDET|VENTIL V12 OFFEN ODER ZU|LUEFTER 2 IMMER NOCH OK|TESTALARM, IGNORIEREN|PUMPE 3 STEHT|NIVEAU SEHR NORMAL|BENUTZER NOCHMALS ANGEMELDET|TESTALARM, NICHT IGNORIEREN|LICHT IM SCHRANK AN|HUPE AUS|ZUG ANGEKOMMEN|COM2 OK|COM2 NICHT OK|COM2 OK"
).split("|");
/** The row of the old list in which the one that matters stands. */
const HIDE = { wind: 3, wire: 6, knock: 7, stop: 4 };
const shape = (p) => `<svg viewBox="0 0 18 18" aria-hidden="true" shape-rendering="crispEdges"><path d="${SHAPE[p]}"/></svg>`;

/** Ida asleep: her head on her paws, her tail around her. */
const CAT = `
....k......k...............................
....kk....kk.........kkkkkkkkkkk...........
....kkk..kkk......kkkkkkkkkkkkkkkkk........
....kkkkkkkk....kkkkkkkkkkkkkkkkkkkkk......
...kkkkkkkkkk.kkkkkkkkkkkkkkkkkkkkkkkk.....
..kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkk...
..kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkk..
..kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkk..
..kggkwwkggkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkk.
..kkkwwwwkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkk.
...kwwggwwkkkkkkkkkkkkkkkkddddddddkkkkkkkkk
....wwwwwwkkkkkkkkkkkkkdddkkkkkkkkdddkkkkkk
..wwwwwwwwwwkkkkkkkdddkkkkkkkkkkkkkkkkkkkk.
.wwwwwwwwwwwwwwkkkkkkkkkkkkkkkkkkkkkkkkkk..
`.trim().split("\n");

const el = (tag, cls, ...kids) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  e.append(...kids);
  return e;
};
const put = (e, t) => e.textContent !== t && (e.textContent = t);

export function mount(app, root) {
  const { clock, plant, stage } = app;

  // ── the instrument as text; the drawings lie behind it
  const box = el("div", "mimic"), strip = el("div", "mimic__strip"), plants = el("div", "mimic__plants"), foot = el("div", "mimic__foot");
  box.dataset.look = "grey";
  const name = el("p", "mimic__name"), time = el("p", "mimic__time"), skip = el("button", "mimic__skip", L(`Skip to ${hhmm(BUSY)}`, `Vorspulen auf ${hhmm(BUSY)}`)), door = el("p", "mimic__door");
  skip.type = "button";
  const doorIs = el("b"), doorOf = el("span");
  door.append(doorOf, " ", doorIs);
  const look = el("fieldset", "look", el("legend", "sr", L("How the screen looks", "Aussehen des Bildschirms")));
  for (const [v, t] of [["grey", L("Grey", "Grau")], ["old", L("How it used to look", "Wie es früher aussah")]]) {
    const i = Object.assign(document.createElement("input"), { type: "radio", name: "look", value: v, checked: v === "grey" });
    look.append(el("label", "", i, el("span", "", t)));
  }
  strip.append(name, time, skip, door, look);

  const P = PLANTS.map((def) => {
    const art = el("article", "plant"), canvas = el("canvas"), big = el("b"), unit = el("span", "", def.unit), state = el("p", "plant__state"), draw = el("div", "plant__draw"), dl = el("dl", "plant__dials");
    art.dataset.plant = def.id;
    canvas.setAttribute("aria-hidden", "true");
    for (const [t, at] of def.tags) {
      const s = el("span", "", t);
      s.dataset.at = at;
      s.setAttribute("aria-hidden", "true");
      draw.append(s);
    }
    const dials = def.dials.map((id) => {
      const d = DIALS[id], dt = el("dt", "", d.name), v = el("b"), dd = el("dd", "", v, " ", el("small", "", d.unit)), last = el("span"), note = el("dd", "dial__note", el("span", "sr", L("Not to be believed: ", "Wert unplausibel: ")), last), div = el("div", "dial", dt, dd, note);
      const edge = d.edge ?? ((x) => num(x, d.digits === 2 ? 2 : Number.isInteger(x) ? 0 : 1));
      dd.append(el("span", "sr", L(`, normal from ${edge(d.lo)} to ${edge(d.hi)}`, `, normal von ${edge(d.lo)} bis ${edge(d.hi)}`) + (d.marks ? L(`, alarm at ${d.marks[0]}`, `, Alarm bei ${d.marks[0]}`) : "")));
      div.dataset.dial = id;
      for (const [x, y] of [[d.hi, SCALE.hi - 12], [d.lo, SCALE.lo + 1], ...(d.marks ?? []).map((m) => [m, yOf(d, m) - 12])]) {
        const s = el("span", "dial__edge", edge(x));
        s.style.setProperty("--y", y);
        s.setAttribute("aria-hidden", "true");
        dt.append(s);
      }
      dl.append(div);
      return { id, d, v, div, note, last };
    });
    art.append(canvas, el("h3", "", def.name), el("p", "plant__big", big, " ", unit), state, draw, dl);
    if (def.id === "rail") {
      const rows = ["up", "down"].map((k) => {
        const text = el("span"), kw = el("b"), bar = el("i");
        draw.append(el("p", `balance balance--${k}`, text, " ", kw, bar));
        return { text, kw, bar };
      });
      def.balance = rows;
    }
    if (def.id === "gondola") draw.append((def.people = el("p", "aboard")));
    plants.append(art);
    return { ...def, art, canvas, ctx: canvas.getContext("2d"), big, unit, state, draw, dl, dials, W: 0, H: 0, key: "" };
  });

  const trouble = el("div", "trouble", el("h3", "", L("Make trouble", "Störung auslösen")));
  const buttons = {};
  for (const [id, t] of [["wind", L("Let it blow", "Wind machen")], ["wire", L("Cut a wire", "Draht kappen")], ["knock", L("Knock from outside", "Von aussen anklopfen")]]) {
    const b = (buttons[id] = el("button", "", t));
    b.type = "button";
    b.setAttribute("aria-pressed", "false");
    b.addEventListener("click", () => make(id));
    trouble.append(b);
  }
  trouble.setAttribute("role", "group");
  trouble.setAttribute("aria-label", L("Make trouble", "Störung auslösen"));
  const list = el("ol", "alarms__list"), quiet = el("div", "alarms__quiet"), calm = el("p", "alarms__calm"), log = el("p", "alarms__log");
  const cat = el("canvas", "alarms__cat"), naps = cat.getContext("2d");
  cat.setAttribute("aria-hidden", "true");
  cat.width = CAT[0].length;
  cat.height = CAT.length;
  const title = el("h3"), alarms = el("div", "alarms", title, list, quiet, cat);
  quiet.append(calm, log);
  alarms.setAttribute("role", "group");
  alarms.setAttribute("aria-label", L("Alarm list", "Alarmliste"));
  alarms.tabIndex = -1;
  foot.append(trouble, alarms);
  box.append(strip, plants, foot);
  const under = el("p", "mimic__under");
  root.replaceChildren(box, under);

  // ── trouble
  const open = new Map(); // what is wrong now: id → { at, since, was }
  const jobs = []; // things under way until the clock has arrived
  const found = { grey: 0, old: 0 }; // seconds it took to do something about the last one, in either look
  let acked = 0;
  const lines = Array.from({ length: 8 }, (_, i) => i);
  let lastLog = "", until = -1, wire = null, going = "";
  const isOld = () => box.dataset.look === "old";
  let here = false; // whether the screen is in sight; else the desk under the picture does the talking
  const say = (text) => (here || box.contains(document.activeElement)) && app.say(text);
  /** Stopped by the wind, and the wind has dropped: it waits for somebody. */
  const waits = () => plant.state === "windstop" && plant.calm;

  const raise = (id, more = {}) => {
    if (open.has(id)) return;
    open.set(id, { at: hhmm(clock.min), since: performance.now(), ...more });
    going = "";
    showAlarms();
    const a = words(id);
    say(L(`Alarm, priority ${ALARM[id].prio}. ${a.what}. ${a.why}`, `Alarm, Priorität ${ALARM[id].prio}. ${a.what}. ${a.why}`));
  };
  const drop = (id, text) => {
    const a = open.get(id);
    if (!a) return;
    open.delete(id);
    if (text) {
      found[box.dataset.look] = Math.max(1, Math.round((performance.now() - a.since) / 1000));
      note(text, id !== "stop");
    }
    showAlarms();
  };
  /** The line under the list: what was done last, and how long it took to find. */
  const note = (text, timed = false) => {
    const { grey, old } = found, s = found[box.dataset.look];
    lastLog = `${hhmm(clock.min)} ${text}`;
    if (timed) lastLog += ` ${grey && old ? L(`Found after ${grey} s in grey, after ${old} s in colour.`, `Gefunden nach ${grey} s in Grau, nach ${old} s in Bunt.`) : L(`Found after ${s} s.`, `Gefunden nach ${s} s.`)}`;
    say(text);
  };

  /** The three buttons; a second press takes it back. */
  const make = (id) => {
    going = "";
    if (id === "wind") {
      if (plant.set === BLOW) plant.set = null;
      else {
        if (clock.min < LIFT.from || clock.min > LIFT.to - 60) app.goTo(BUSY, 2);
        plant.set = BLOW;
      }
    } else if (id === "wire") {
      if (wire) (wire = null), drop("wire");
      else {
        wire = { good: airAt(clock.min - 1, clock.season), at: hhmm(clock.min - 1) };
        raise("wire");
      }
    } else if (open.has("knock")) drop("knock");
    else if (until < 0) raise("knock");
    beat(0, true);
  };

  /** What an alarm says, and its buttons: [text, what it does]. */
  const words = (id) => {
    const start = [L("Start the gondola", "Gondelbahn starten"), () => (plant.start(), plant.tick(0, stage.t, clock.min))];
    if (id === "stop") {
      const held = plant.state === "held";
      return {
        what: L("Emergency stop on the gondola", "Not-Halt an der Gondelbahn"),
        why: held ? L("Released, and still standing: nothing starts by itself. Is the rope clear?", "Gelöst, und sie steht noch: Von selbst startet nichts. Ist die Strecke frei?") : L("Somebody pressed the red button. Look along the rope first, then release it.", "Jemand hat den roten Knopf gedrückt. Zuerst die Strecke kontrollieren, dann den Knopf lösen."),
        acts: [held ? start : [L("Release the button", "Knopf lösen"), () => (plant.release(), plant.tick(0, stage.t, clock.min))]],
      };
    }
    if (id === "wind") {
      const close = [L("Close the gondola for today", "Gondelbahn für heute schliessen"), () => {
        drop("wind", L("Gondola closed for today. It may blow now.", "Gondelbahn für heute geschlossen. Jetzt darf es winden."));
        app.goTo(LIFT.to + 3, 2.5);
        jobs.push(() => (plant.set = null));
      }];
      if (waits())
        return {
          what: L("The wind has dropped", "Der Wind hat nachgelassen"),
          why: L("The gondola stays where it is: nothing starts by itself. Is the rope clear?", "Die Bahn steht noch: Von selbst startet nichts. Ist die Strecke frei?"),
          acts: [start, close],
        };
      return {
        what: L("Wind above 60\u00a0km/h on the rope", "Wind über 60\u00a0km/h am Seil"),
        why: L("The gondola empties the rope and stops by itself. Whether it runs again today is up to a person.", "Die Bahn wird von selbst leergefahren und steht dann. Ob sie heute noch einmal fährt, entscheidet ein Mensch."),
        acts: [close],
      };
    }
    if (id === "wire") {
      const dep = UP.find((d) => d > clock.min + 1) ?? UP[0], up = dep + STOPS[STOPS.length - 1].up, t = num(wire.good, 1);
      return {
        what: L("The top station reads −40.0\u00a0°C", "Die Bergstation meldet −40.0\u00a0°C"),
        why: L(`At ${wire.at} it was still ${t}. That’s a broken wire, not the weather. We go on with the last good value.`, `Um ${wire.at} waren es noch ${t}. Das ist ein Drahtbruch, nicht das Wetter. Wir rechnen mit dem letzten guten Wert weiter.`),
        acts: [[L("Send somebody up with the ladder", "Jemanden mit der Leiter hochschicken"), () => {
          going = L(`Somebody is on the ${hhmm(dep)}, ladder and all.`, `Jemand nimmt den Zug um ${hhmm(dep)}, samt Leiter.`);
          drop("wire", going);
          app.goTo(up + 7, 4);
          jobs.push(() => {
            wire = null;
            going = "";
            note(L("Wire mended. The top station has its weather back.", "Draht geflickt. Die Bergstation hat ihr Wetter wieder."), true);
            showAlarms();
          });
        }]],
      };
    }
    return {
      what: L("Somebody wants to get at the gondola’s drive", "Jemand möchte an den Antrieb der Gondelbahn"),
      why: L("Says it’s the drive maker, for remote service. No visit was announced. Ring them back, on the number you know.", "Sagt, er sei vom Hersteller und wolle zur Fernwartung hinein. Angemeldet war nichts. Rufen Sie zurück, unter der Nummer, die Sie schon haben."),
      acts: [
        [L("Let them knock", "Klopfen lassen"), () => drop("knock", L("They knocked. We stayed seated.", "Es hat geklopft. Wir sind sitzen geblieben."))],
        [L("Ring back, then open for 30 minutes", "Zurückrufen, dann 30 Minuten öffnen"), () => {
          until = wrap(Math.floor(clock.min) + 30);
          drop("knock", L(`Rang back, it was them. The door is open until ${hhmm(until)}. Every step is recorded.`, `Zurückgerufen, sie sind es. Die Tür ist offen bis ${hhmm(until)}. Jeder Schritt wird aufgezeichnet.`));
        }],
      ],
    };
  };
  const shut = () => {
    until = -1;
    note(L("The door is shut again. We keep the recording.", "Die Tür ist wieder zu. Die Aufzeichnung behalten wir."));
    showAlarms();
  };

  const act = (fn) => {
    fn();
    beat(0, true);
  };
  /** Writes the list anew. The button that had the focus keeps it; if it is gone, the list has it, never another button. */
  const showAlarms = () => {
    const had = list.contains(document.activeElement) && document.activeElement.dataset.act;
    fillAlarms();
    if (had) ([...list.querySelectorAll("button")].find((b) => b.dataset.act === had) ?? alarms).focus({ preventScroll: true });
  };
  /** A button in the list; `act` tells it from the others when the list is written anew. */
  const button = (text, act, fn) => {
    const b = el("button", "", text);
    b.type = "button";
    b.dataset.act = act;
    b.addEventListener("click", fn);
    return b;
  };
  const fillAlarms = () => {
    const ids = [...open.keys()].sort((a, b) => ALARM[a].prio - ALARM[b].prio), old = isOld();
    put(title, old ? L(`Alarms (47), acknowledged ${acked}`, `Alarme (47), quittiert ${acked}`) : L("Alarms", "Alarme"));
    if (old) {
      showOld(ids);
      quiet.hidden = false;
      cat.hidden = true;
      put(calm, going || (ids.length ? L("Something is wrong. Find it.", "Etwas stimmt nicht. Suchen Sie es.") : L("Nothing needs you. Can you tell?", "Es braucht Sie gerade nicht. Sieht man das?")));
      put(log, going ? "" : lastLog);
      return;
    }
    const items = ids.map((id) => {
      const a = words(id), li = el("li", "alarm"), mark = el("span", "mark"), p = ALARM[id].prio;
      mark.innerHTML = shape(p);
      mark.append(el("b", "", String(p)));
      mark.prepend(el("span", "sr", L("Priority", "Priorität")));
      const acts = el("div", "alarm__acts", ...a.acts.map(([t, fn]) => button(t, `${id} ${t}`, () => act(fn))));
      li.append(mark, el("p", "alarm__time", open.get(id).at), el("div", "alarm__text", el("h4", "", a.what), el("p", "", a.why)), acts);
      return li;
    });
    if (until >= 0) {
      const b = button(L("Shut it now", "Jetzt schliessen"), "shut", () => act(shut));
      items.push(el("li", "alarm alarm--calm", el("div", "alarm__text", el("h4", "", L(`The door is open until ${hhmm(until)}`, `Die Tür ist offen bis ${hhmm(until)}`)), el("p", "", L("One visitor, every step recorded. It shuts by itself.", "Ein Besuch, jeder Schritt wird aufgezeichnet. Sie geht von selbst zu."))), el("div", "alarm__acts", b)));
    }
    list.replaceChildren(...items);
    list.hidden = !items.length;
    quiet.hidden = cat.hidden = !!items.length;
    put(calm, going || L("Nothing needs you.", "Es braucht Sie gerade nicht."));
    put(log, going ? "" : lastLog);
  };

  /** The old list: eight rows, all shouting, every one with the same button. */
  const showOld = (ids) => {
    const m = Math.floor(clock.min), rows = lines.map((i) => ({ text: NOISE[i % NOISE.length], fn: null }));
    for (const id of ids) rows[HIDE[id]] = { text: ALARM[id].tag, fn: words(id).acts[0] };
    list.hidden = false;
    list.replaceChildren(...rows.map((q, i) => {
      const text = el("span", "", q.text), b = button(L("ACK", "QUIT"), `${i} ${q.text}`, () => {
        acked++;
        if (q.fn) {
          act(q.fn[1]);
          return alarms.focus({ preventScroll: true });
        }
        // one is gone, the next one is there
        lines[i] = Math.max(...lines) + 1;
        showAlarms();
        list.querySelectorAll("button")[i].focus({ preventScroll: true });
      });
      b.setAttribute("aria-label", `${b.textContent} ${q.text}${q.fn ? `: ${q.fn[0]}` : ""}`);
      return el("li", "", el("time", "", hhmm(m - i * i - i)), text, b);
    }));
  };

  // ── the drawings
  let C = null, back = 0;
  const colours = () => {
    const c = getComputedStyle(box), v = (k) => c.getPropertyValue(k).trim();
    C = { ink: v("--ink"), soft: v("--soft"), line: v("--shade"), well: v("--band"), panel: v("--plate"), hand: v("--hand"), handInk: v("--hand-ink") };
    back++;
  };
  let k = 2, cols = 4;
  const size = () => {
    k = parseInt(getComputedStyle(box).getPropertyValue("--k")) || 2;
    cols = getComputedStyle(plants).gridTemplateColumns.split(" ").length;
    for (const p of P) {
      const W = Math.ceil(p.art.clientWidth / k), H = Math.ceil(p.art.clientHeight / k);
      p.top = Math.round(p.draw.offsetTop / k);
      p.low = Math.round(p.dl.offsetTop / k);
      if (W === p.W && H === p.H) continue;
      p.W = p.canvas.width = W;
      p.H = p.canvas.height = H;
      p.canvas.style.width = `${W * k}px`;
      p.canvas.style.height = `${H * k}px`;
      p.ground = GROUND[p.id](W);
      if (p.id === "water") for (const s of p.draw.querySelectorAll("[data-at^=h]")) s.style.left = `${(chart(p).x + (parseInt(s.textContent) / 24) * (chart(p).w - 1)) * k}px`;
    }
    back++;
  };

  // ── what it all reads now
  const read = () => {
    const m = clock.min, r = railway(m), st = plant.state, off = st === "closed", warm = smooth(500, 590, m) * (1 - smooth(1010, 1180, m)), mw = megawatts(m);
    return {
      m, r, st,
      wind: Math.max(0, plant.wind),
      drive: plant.v < 0.05 ? 0 : 52 + plant.v * (41 + 2.2 * n(m, 7, 21)),
      gear: 23 + 38 * warm + 1.2 * n(m, 17, 22),
      volts: 727 - r.net * 0.013 + 1.6 * n(m, 3, 23),
      late: 34 + 30 * n(m, 26, 24),
      brakes: 48 + 9 * r.down * (0.6 + 0.4 * n(m, 14, 25)) - 4 * r.up,
      needles: mw * 19.4, mw,
      press: 50.9 - mw * 0.26 + 0.12 * n(m, 5, 26),
      hertz: hertz(m),
      springs: SPRINGS + 1.7 * n(m, 90, 27),
      demand: demand(m),
      air: airAt(m, clock.season),
      level: level(m),
      idle: { drive: off, gear: off, volts: false, late: !r.list.length, brakes: !r.list.length },
    };
  };

  const alarmed = (id) => (id === "wind" && open.has("wind") && !waits() ? "wind" : id === "air" && wire && open.has("wire") ? "wire" : id === "drive" && (open.has("stop") || waits()) ? "stop" : null);
  let roll = 0, spin = 0, S = null;
  const showText = () => {
    put(time, hhmm(S.m));
    put(name, isOld() ? "SCADA 2.1 - [OVERVIEW.BMP]" : L("Level 1: the whole valley", "Ebene 1: das ganze Tal"));
    put(under, isOld()
      ? L("Same values, same minute. Somebody was proud of this once.", "Dieselben Werte, dieselbe Minute. Jemand war einmal stolz darauf.")
      : L("The band is what’s normal, and one line joins all twelve pointers. While it’s nearly flat, you can have a coffee. Every value here is made up.", "Das Band ist der Normalbereich, und eine Linie verbindet alle zwölf Zeiger. Solange sie fast flach ist, dürfen Sie sich einen Kaffee holen. Die Werte sind alle erfunden."));
    const busy = S.st === "closed" && !clock.lapse;
    if (skip.hidden === busy) skip.hidden = !busy;
    const knock = open.has("knock");
    door.toggleAttribute("data-hand", knock && !isOld());
    put(doorOf, isOld() ? L("Modem on COM2", "Modem an COM2") : L("Outer door", "Aussentür"));
    put(doorIs, isOld() ? (knock ? "RING" : until >= 0 ? "CONNECT 9600" : "OK") : knock ? L("somebody knocks", "jemand klopft") : until >= 0 ? L(`open until ${hhmm(until)}`, `offen bis ${hhmm(until)}`) : L("shut", "zu"));
    const [g, r, h, w] = P;
    put(g.big, plant.v.toFixed(1));
    put(g.state, waits() ? L("Wind has dropped. Ready to start", "Wind hat nachgelassen. Startbereit") : GONDOLA[S.st]);
    g.state.toggleAttribute("data-hand", open.has("stop") || waits());
    put(g.people, S.st === "closed" ? "" : L(`${aboard()} people on the way`, `${aboard()} Leute unterwegs`));
    put(r.big, num(Math.abs(S.r.net)));
    put(r.unit, S.r.net < 0 ? L("kW back to the grid", "kW zurück ins Netz") : PLANTS[1].unit);
    put(r.state, trainText(S.r, S.m));
    for (const [i, c, kw, t] of [[0, S.r.up, S.r.draw, L("Up, drawing", "Bergwärts, braucht")], [1, S.r.down, S.r.feed, L("Down, feeding", "Talwärts, liefert")]]) {
      const b = r.balance[i];
      put(b.text, t);
      put(b.kw, `${num(kw)} kW`);
      b.bar.style.width = `${Math.round(kw / 14) * k}px`;
      b.bar.style.visibility = c ? "" : "hidden";
    }
    put(h.big, S.mw.toFixed(1));
    put(h.state, L("Runs by itself, four nozzles", "Läuft von selbst, vier Düsen"));
    put(w.big, String(Math.round(S.level)));
    put(w.state, waterText(S.m, clock.season));
    for (const p of P)
      for (const q of p.dials) {
        const bad = q.id === "air" && wire, v = S[q.id], a = alarmed(q.id);
        put(q.v, bad ? "−40.0" : S.idle[q.id] && q.id === "late" ? "–" : q.d.say ? q.d.say(v) : num(v, q.d.digits ?? 0));
        q.div.toggleAttribute("data-idle", !!S.idle[q.id]);
        q.div.toggleAttribute("data-bad", !!bad);
        q.div.toggleAttribute("data-hand", !!a);
        q.note.hidden = !bad;
        put(q.last, bad ? L(`was ${num(wire.good, 1)}, ${wire.at}`, `war ${num(wire.good, 1)}, ${wire.at}`) : "");
      }
    for (const id in buttons) {
      const on = String(id === "wind" ? plant.set === BLOW && !jobs.length : id === "wire" ? !!wire : open.has("knock"));
      if (buttons[id].getAttribute("aria-pressed") !== on) buttons[id].setAttribute("aria-pressed", on);
    }
  };

  /** How full the gondola is: by the hour, and less and less while the rope is being cleared. */
  const load = () => {
    if (S.st === "closed" || S.st === "windstop") return 0;
    const day = 0.28 + 0.5 * bump(S.m, 570, 70) + 0.4 * bump(S.m, 930, 80);
    return S.st === "alarm" ? day * (1 - clamp(plant.clear / 7)) : day;
  };
  const aboard = () => Math.round(load() * 208);

  const env = () => ({ C, S, roll, spin, load: load(), wire, plant });
  const paint = (now) => {
    const ys = P.map((p) => p.dials.map((q) => (S.idle[q.id] ? null : Math.round(yOf(q.d, q.id === "air" && wire ? wire.good : S[q.id])))));
    const e = env();
    P.forEach((p, i) => {
      const key = [back, isOld() ? Math.floor(spin * 8) : "", ys.map((y) => y.join()).join(), LIVE[p.id].key(e, p), p.dials.map((q) => alarmed(q.id) ?? "").join(), wire ? 1 : 0].join("|");
      if (key === p.key) return;
      p.key = key;
      const near = (d) => cols > 1 && Math.floor((i + d) / cols) === Math.floor(i / cols) && P[i + d] ? ys[i + d] : null;
      if (isOld()) drawOld(p, e);
      else drawGrey(p, e, ys[i], near(-1), near(1), alarmed);
    });
  };

  /** Ida, while nothing needs anybody. She breathes. */
  let breath = "";
  const nap = () => {
    if (cat.hidden) return;
    const up = Math.sin(spin * 1.5) > 0.2 ? 1 : 0, key = `${up}|${back}`;
    if (key === breath) return;
    breath = key;
    naps.clearRect(0, 0, cat.width, cat.height);
    CAT.forEach((row, y) => [...row].forEach((c, x) => {
      if (c === ".") return;
      // the back sinks by a pixel; the head stays where it is
      const low = !up && y < 9 && x > 17 ? 1 : 0;
      naps.fillStyle = (app.theme === "dark" ? { k: C.well, d: C.line, w: C.ink, g: C.soft } : { k: C.ink, d: C.soft, w: C.well, g: C.line })[c];
      naps.fillRect(x, y + low, 1, 1);
    }));
  };

  // ── the beat
  let count = 0;
  const beat = (dt, now = false) => {
    const go = !app.paused;
    if (jobs.length && !clock.lapse) for (const j of jobs.splice(0)) j(), (now = true);
    if (until >= 0 && wrap(until - clock.min) > 40) shut(), (now = true);
    if (plant.set === BLOW && plant.state === "closed" && !clock.lapse) plant.set = null;
    S = read();
    if (go) (roll += plant.v * dt * 1.6), (spin += dt);
    if (now || ++count % 12 === 0) showText();
    paint();
    nap();
  };
  const watch = (was) => {
    const s = plant.state, runs = s === "run" || s === "warn";
    if (s === "estop" || s === "held") {
      if (open.has("stop")) showAlarms(), say(words("stop").why);
      else raise("stop");
    } else drop("stop", runs ? L("Emergency stop cleared. The gondola runs again.", "Not-Halt aufgehoben. Die Bahn fährt wieder.") : L("Emergency stop cleared.", "Not-Halt aufgehoben."));
    if (s === "alarm" || s === "windstop") {
      if (jobs.length) return; // it is being closed for today
      if (open.has("wind")) showAlarms(), say(waits() ? `${words("wind").what}. ${words("wind").why}` : GONDOLA[s]);
      else raise("wind");
    } else drop("wind", runs && was === "windstop" ? L("The gondola runs again.", "Die Bahn fährt wieder.") : "");
  };
  plant.addEventListener("state", ({ detail }) => {
    watch(detail.was);
    beat(0, true);
  });

  let raf = 0, last = 0;
  const loop = (now) => {
    raf = requestAnimationFrame(loop);
    if (now - last < 64) return;
    const dt = Math.min(0.2, (now - last) / 1000);
    last = now;
    beat(dt);
  };
  new IntersectionObserver((seen) => {
    here = seen.at(-1).isIntersecting;
    cancelAnimationFrame(raf);
    if (!here) return;
    last = performance.now();
    beat(0, true);
    raf = requestAnimationFrame(loop);
  }).observe(box);

  skip.addEventListener("click", () => {
    app.goTo(BUSY, 3);
    look.querySelector(":checked").focus({ preventScroll: true });
  });
  look.addEventListener("change", (e) => {
    box.dataset.look = e.target.value;
    size();
    showAlarms();
    beat(0, true);
  });
  app.addEventListener("theme", () => {
    colours();
    beat(0, true);
  });
  colours();
  new ResizeObserver(() => {
    size();
    beat(0, true);
  }).observe(plants);
  size();
  watch();
  showAlarms();
  beat(0, true);
  document.fonts?.ready.then(() => (size(), beat(0, true)));
}

// ── drawing, in art pixels ────────────────────────────────────────────────────────────────────────────────────────────

/** Where a value stands on its scale: the normal range always lies between the same two heights. */
function yOf(d, v) {
  return clamp(SCALE.lo - ((v - d.lo) / (d.hi - d.lo)) * (SCALE.lo - SCALE.hi), SCALE.top + 4, SCALE.foot - 4);
}
const seg = (g, x0, y0, x1, y1, on) => {
  const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  for (let e = dx - dy, i = 0; ; i++) {
    if (!on || on(i)) g.fillRect(x0, y0, 1, 1);
    if (x0 === x1 && y0 === y1) return;
    const f = 2 * e;
    if (f > -dy) (e -= dy), (x0 += sx);
    if (f < dx) (e += dx), (y0 += sy);
  }
};
/** A line through given points, as one height for each x. */
const line = (W, pts) => {
  const out = new Float32Array(W + 1);
  for (let x = 0, i = 0; x <= W; x++) {
    while (i < pts.length - 2 && x > pts[i + 1][0]) i++;
    const [a, b] = [pts[i], pts[i + 1]];
    out[x] = a[1] + (b[1] - a[1]) * clamp((x - a[0]) / (b[0] - a[0] || 1));
  }
  return out;
};
const rough = (y, seed, amp, keep) => y.map((v, x) => Math.round(v + (keep(x) ? 0 : 1) * amp * ((vnoise(x / 9, 1, seed) * 2 - 1) * 0.7 + (vnoise(x / 3.1, 2, seed) * 2 - 1) * 0.3)));
const Z = STOPS.map((s) => s.z), Z0 = Z[0], Z1 = Z[Z.length - 1];
const VALLEY = 90, SUMMIT = 16, FURI = 40, HILL = 50; // heights of the ground where the plants meet
const railX = (W) => STOPS.map((s) => 12 + (s.up / STOPS[STOPS.length - 1].up) * (W - 30));
const railY = (z) => VALLEY - ((z - Z0) / (Z1 - Z0)) * (VALLEY - SUMMIT);
/** The real spacing of the pylons between Zermatt and Furi, 0..1 from Furi. */
const PYLONS = (() => {
  const p = LIFTS.furi.toReversed(), s = [0];
  for (let i = 1; i < p.length; i++) s.push(s[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  return s.map((v) => v / s[s.length - 1]);
})();

/** The penstock from the intake to the wheel, in three straight runs. */
const pipe = (W) => [[18, SUMMIT - 3], [W * 0.26, 36], [W * 0.44, 66], [W - 62, VALLEY - 4]];

/** The ground under each plant, which meets its neighbours' at the edges. */
const GROUND = {
  gondola: (W) => rough(line(W, [[0, FURI], [22, FURI], [W * 0.3, 55], [W * 0.45, 60], [W * 0.62, 76], [W * 0.8, 85], [W - 26, VALLEY], [W, VALLEY]]), 41, 3, (x) => x < 24 || x > W - 28),
  rail: (W) => line(W, [[0, VALLEY], ...railX(W).map((x, i) => [x, railY(Z[i])]), [W, SUMMIT]]).map(Math.round),
  power: (W) => rough(line(W, [[0, SUMMIT], [18, SUMMIT], ...pipe(W).map(([x, y]) => [x, y + 4]), [W, VALLEY]]), 43, 3, (x) => x < 20 || x > W - 62),
  water: (W) => rough(line(W, [[0, VALLEY], [38, VALLEY], [W * 0.45, 78], [W * 0.62, 64], [W - 50, 55], [W - 45, HILL], [W, HILL]]), 44, 3, (x) => x < 40 || x > W - 52),
};

/** What stands still: the ground with its shade, the band of the normal range, the scales. */
const still = (p, C) => {
  const cv = document.createElement("canvas"), { W, H, top, low, ground } = p;
  cv.width = W;
  cv.height = H;
  const g = cv.getContext("2d");
  g.fillStyle = C.panel;
  g.fillRect(0, 0, W, H);
  g.fillStyle = C.line;
  for (let x = 0; x < W; x++) {
    const y0 = top + ground[x];
    const deep = Math.min(30, 107 - ground[x]);
    for (let d = 1; d < deep; d++) if (0.6 * (1 - d / deep) ** 1.4 > BAYER[(((y0 + d) & 3) << 2) | (x & 3)]) g.fillRect(x, y0 + d, 1, 1);
  }
  g.fillStyle = p.id === "rail" ? C.ink : C.soft;
  for (let x = 0; x < W; x++) {
    const a = ground[x], b = ground[x + 1] ?? a;
    g.fillRect(x, top + Math.min(a, b + (b < a ? 1 : 0)), 1, Math.max(1, Math.abs(b - a)));
  }
  STILL[p.id](g, p, C);
  // the band goes through all four plants at one height
  g.fillStyle = C.well;
  g.fillRect(0, low + SCALE.hi, W, SCALE.lo - SCALE.hi + 1);
  p.dials.forEach((q, i) => {
    const x = dialX(p, i), end = q.d.lo === 0 ? SCALE.lo : SCALE.foot;
    g.fillStyle = C.soft;
    g.fillRect(x, low + SCALE.top, 1, end - SCALE.top + 1);
    for (const y of [SCALE.hi, SCALE.lo]) g.fillRect(x, low + y, 9, 1);
    for (const m of q.d.marks ?? []) g.fillRect(x, low + Math.round(yOf(q.d, m)), 9, 1);
    for (let j = 1; j < 4; j++) g.fillRect(x, low + Math.round(SCALE.lo - (j / 4) * (SCALE.lo - SCALE.hi)), 2, 1);
  });
  return cv;
};
/** The three scales, with a little air to the right of the last one; the style sheet has the same six pixels. */
const dialX = (p, i) => 10 + Math.round((i * (p.W - 6)) / 3);

const box = (g, x, y, w, h, line, fill) => {
  g.fillStyle = line;
  g.fillRect(x, y, w, h);
  g.fillStyle = fill;
  g.fillRect(x + 1, y + 1, w - 2, h - 2);
};
const ropeAt = (W) => {
  const x0 = 14, x1 = W - 18, xs = PYLONS.map((s) => Math.round(x0 + s * (x1 - x0)));
  return { x0, x1, xs };
};
const ROPE = 8;
const STILL = {
  gondola(g, p, C) {
    const { top, ground, W } = p, { xs, x0, x1 } = ropeAt(W), last = xs.length - 1;
    // the rope runs over the heads of the pylons and hangs a little between them; it comes back eight pixels lower
    const base = line(W, [[x0, FURI - 12], [x0 + (x1 - x0) * 0.4, 42], [x1, VALLEY - 12]]), pts = [];
    for (let i = 0; i < last; i++) for (let x = xs[i]; x <= xs[i + 1]; x++) {
      const u = (x - xs[i]) / (xs[i + 1] - xs[i]);
      pts[x] = base[xs[i]] + (base[xs[i + 1]] - base[xs[i]]) * u + 5 * u * (1 - u);
    }
    p.rope = pts;
    g.fillStyle = C.soft;
    for (let i = 1; i < last; i++) {
      const y = Math.round(pts[xs[i]]);
      g.fillRect(xs[i], top + y, 1, ground[xs[i]] - y);
      for (const d of [0, ROPE]) g.fillRect(xs[i] - 2, top + y + d, 5, 1);
    }
    for (let x = x0; x <= x1; x++) for (const d of [0, ROPE]) if (top + pts[x] + d < top + ground[x]) g.fillRect(x, top + Math.round(pts[x] + d), 1, 1);
    for (const x of [x0, x1]) box(g, x - 7, top + ground[x] - 14, 15, 15, C.ink, C.panel);
  },
  rail(g, p, C) {
    const { top, W } = p;
    g.fillStyle = C.ink;
    railX(W).forEach((x, i) => g.fillRect(Math.round(x), top + Math.round(railY(Z[i])) + 1, 1, i === 0 || i === Z.length - 1 ? 5 : 3));
  },
  power(g, p, C) {
    const { top, ground, W } = p, run = pipe(W), at = line(W, [...run, [W - 36, VALLEY - 4]]);
    // the lake behind its little dam; the penstock, two lines on saddles
    g.fillStyle = C.ink;
    g.fillRect(15, top + SUMMIT - 7, 3, 8);
    for (let y = 0; y < 3; y++) g.fillRect(0, top + SUMMIT - 5 + y * 2, 15 - y * 3, 1);
    for (let x = 18; x < W - 50; x++) {
      const y = top + Math.round(at[x]), next = top + Math.round(at[x + 1]);
      g.fillStyle = C.panel;
      g.fillRect(x, y - 1, 1, 3);
      g.fillStyle = C.ink;
      if (x % 9 === 0) g.fillRect(x, y + 2, 1, Math.max(0, top + ground[x] - y - 2));
      g.fillRect(x, y - 2, 1, Math.max(1, next - y));
      g.fillRect(x, y + 1, 1, Math.max(1, next - y));
    }
  },
  water(g, p, C) {
    const { top, W, ground } = p;
    // the village
    for (const [x, w, h] of [[8, 7, 5], [18, 9, 8], [31, 7, 5]]) {
      const y = top + VALLEY;
      box(g, x, y - h, w, h + 1, C.ink, C.panel);
      g.fillStyle = C.ink;
      for (let i = 0; i <= w >> 1; i++) g.fillRect(x + i - 1, y - h - i, w - 2 * i + 2, 1);
      g.fillRect(x + (w >> 1), y - 3, 1, 3);
    }
    // the reservoir on its hill, with a scale of ten parts
    const { x, y, w, h } = tank(p);
    box(g, x, top + y, w, h + 1, C.ink, C.panel);
  },
};
/** The reservoir, and the day's curve beside it on the same scale of 0 to 100 %; the curve's foot is at 30 %. */
const tank = (p) => ({ x: p.W - 42, y: 4, w: 32, h: HILL - 4 });
const chart = (p) => ({ x: 10, w: p.W - 62, foot: 36 });

/** What moves: its key says whether it has to be drawn anew. */
const LIVE = {
  gondola: {
    key: (e) => [Math.floor(e.roll), Math.round(e.load * 20), e.S.st].join(),
    draw(g, p, { C, roll, load, S }) {
      if (S.st === "closed") return;
      const { x0, x1 } = ropeAt(p.W), a = x0 + 8, len = x1 - 8 - a, gap = 13, count = Math.floor((2 * len) / gap), step = (2 * len) / count;
      for (let i = 0; i < count; i++) {
        const s = (i * step + roll) % (2 * len), up = s < len, x = Math.round(up ? a + s : a + 2 * len - s), y = p.top + Math.round(p.rope[x] + (up ? 0 : 7));
        const full = hash(i, 3, 9) < load;
        g.fillStyle = C.ink;
        g.fillRect(x, y + 1, 1, 1);
        g.fillRect(x - 1, y + 2, 3, 4);
        if (!full) {
          g.fillStyle = C.panel;
          g.fillRect(x, y + 3, 1, 2);
        }
      }
    },
  },
  rail: {
    key: (e, p) => trainsAt(e.S.m, railX(p.W)).map((t) => Math.round(t.at)).join(),
    draw(g, p, { C, S }) {
      for (const t of trainsAt(S.m, railX(p.W))) {
        const n = 13, x0 = clamp(Math.round(t.at) - 6, 0, p.W - n);
        // drawn in full it draws power, drawn in outline it feeds some back
        for (let i = 0; i < n; i++) {
          const y = p.top + p.ground[x0 + i], end = i === 0 || i === n - 1;
          g.fillStyle = C.panel;
          g.fillRect(x0 + i, y - 7, 1, 7);
          g.fillStyle = C.ink;
          g.fillRect(x0 + i, y - 6, 1, 5);
          g.fillRect(x0 + i, y, 1, 1);
          if (t.up || end) continue;
          g.fillStyle = C.panel;
          g.fillRect(x0 + i, y - 5, 1, 3);
        }
      }
    },
  },
  power: {
    key: (e) => [Math.floor(e.S.m / 2), Math.round(e.S.needles / 3)].join(),
    draw(g, p, { C, S }) {
      wheel(g, p.W - 36, p.top + VALLEY - 26, C, S.needles);
      // the grid's last six hours on its normal range
      const x0 = Math.round(p.W * 0.44), w = p.W - 10 - x0, y0 = p.top + 13, h = 18, Y = (v) => Math.round(y0 + h / 2 - ((v - 50) / 0.05) * (h / 2));
      g.fillStyle = C.well;
      g.fillRect(x0, y0, w, h + 1);
      g.fillStyle = C.soft;
      for (let x = 0; x < w; x += 2) g.fillRect(x0 + x, y0 + h / 2, 1, 1);
      g.fillStyle = C.ink;
      let was = null;
      for (let x = 0; x < w; x++) {
        const y = Y(hertz(wrap(S.m - ((w - 1 - x) / w) * 360)));
        seg(g, x0 + x, was ?? y, x0 + x, y);
        was = y;
      }
      g.fillRect(x0 + w - 1, was - 2, 3, 5);
    },
  },
  water: {
    key: (e) => [Math.floor(e.S.m / 5), Math.round(e.S.level * 2)].join(),
    draw(g, p, { C, S }) {
      const c = chart(p), tk = tank(p), Y = (v) => p.top + tk.y + Math.round((1 - v / 100) * tk.h), xn = c.x + Math.round((S.m / 1440) * (c.w - 1)), yn = Y(S.level), foot = p.top + c.foot;
      const at = (x) => Y(level(((x - c.x) / (c.w - 1)) * 1439));
      g.fillStyle = C.well;
      for (let x = c.x; x < xn; x++) g.fillRect(x, at(x), 1, foot - at(x));
      // now: from the curve across to the water in the reservoir, behind the hours to come
      g.fillStyle = C.line;
      g.fillRect(xn, yn, tk.x - xn, 1);
      g.fillStyle = C.soft;
      g.fillRect(c.x, foot, c.w, 1);
      for (const h of [0, 6, 12, 18, 24]) g.fillRect(c.x + Math.round((h / 24) * (c.w - 1)), foot, 1, h % 12 ? 2 : 4);
      g.fillStyle = C.ink;
      for (let x = c.x, was = null; x < c.x + c.w; x++) {
        const y = at(x);
        if (x <= xn) seg(g, x, was ?? y, x, y);
        else if (x % 3 === 0) g.fillRect(x, y, 1, 1);
        was = y;
      }
      g.fillStyle = C.well;
      g.fillRect(tk.x + 1, yn, tk.w - 2, p.top + tk.y + tk.h - yn);
      g.fillStyle = C.ink;
      g.fillRect(tk.x + 1, yn, tk.w - 2, 1);
      g.fillRect(xn - 1, yn - 1, 3, 3);
      for (let i = 1; i < 10; i++) g.fillRect(tk.x + tk.w - (i === 5 ? 6 : 3), Y(i * 10), i === 5 ? 5 : 2, 1);
    },
  },
};

/** A Pelton wheel seen from above: fourteen buckets, the ring main around it, and four nozzles as open as they are. */
const wheel = (g, cx, cy, C, open) => {
  const disc = (r, c) => {
    g.fillStyle = c;
    for (let y = -r; y <= r; y++) {
      const w = Math.floor(Math.sqrt(r * r + r * 0.8 - y * y));
      g.fillRect(cx - w, cy + y, 2 * w + 1, 1);
    }
  };
  disc(26, C.ink);
  disc(25, C.panel);
  disc(23, C.ink);
  disc(22, C.panel);
  g.fillStyle = C.ink;
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2, x = Math.cos(a), y = Math.sin(a);
    g.fillRect(Math.round(cx + x * 11.6) - 1, Math.round(cy + y * 11.6) - 1, 3, 3);
  }
  disc(9, C.ink);
  disc(8, C.panel);
  disc(2, C.ink);
  // each nozzle reaches in from the ring and strikes past the wheel; it is filled as far as its needle is open
  const len = Math.round((open / 100) * 9);
  for (const [ax, ay] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) for (let i = 0; i < 13; i++)
    for (let v = 0; v < 5; v++) {
      const tip = i > 10, u = i - 14, w = 15 + v;
      if (tip && v !== 2) continue;
      g.fillStyle = tip || v === 0 || v === 4 || i === 0 || i === 10 || i <= len ? C.ink : C.panel;
      g.fillRect(cx + u * ax + w * ay, cy + u * ay - w * ax, 1, 1);
    }
};

/** One plant in grey: its ground and scales, what moves on it, the pointers and the line that joins them. */
const drawGrey = (p, e, ys, before, after, alarmed) => {
  const { C, wire } = e, g = p.ctx, tag = `${p.W}|${p.H}|${p.top}|${p.low}|${C.panel}`;
  if (p.tag !== tag) {
    p.tag = tag;
    p.still = still(p, C);
  }
  g.drawImage(p.still, 0, 0);
  LIVE[p.id].draw(g, p, e);
  // an idle dial has no pointer, and the line runs through it at its neighbour's height
  const pts = ys.map((y, i) => (y === null ? null : [dialX(p, i), p.low + y])), all = [];
  const some = pts.find(Boolean) ?? [0, p.low + (SCALE.hi + SCALE.lo) / 2];
  const left = before?.[2] != null ? [dialX(p, 2) - p.W, p.low + before[2]] : null, right = after?.[0] != null ? [p.W + dialX(p, 0), p.low + after[0]] : null;
  all.push(left ?? [0, some[1]], ...pts.filter(Boolean), right ?? [p.W, (pts.findLast(Boolean) ?? some)[1]]);
  g.fillStyle = C.ink;
  for (let i = 0; i < all.length - 1; i++) {
    const cut = wire && p.id === "water" && (i >= all.length - 3);
    seg(g, ...all[i], ...all[i + 1], cut ? (j) => j % 4 < 1 : null);
  }
  pts.forEach((q, i) => {
    if (!q) return;
    const id = p.dials[i].id, hand = alarmed(id), hollow = id === "air" && wire;
    arrow(g, q[0], q[1], C, hollow ? C.panel : hand ? C.hand : C.ink);
  });
};
const arrow = (g, x, y, C, fill) => {
  for (let i = 0; i <= 8; i++) {
    const h = Math.min(4, i), w = 1;
    g.fillStyle = C.ink;
    g.fillRect(x + 1 + i, y - h, w, 2 * h + 1);
    if (fill !== C.ink && i > 1 && i < 8) {
      g.fillStyle = fill;
      g.fillRect(x + 1 + i, y - h + 1, 1, 2 * h - 1);
    }
  }
};

// ── how it used to look: the same values, in the sixteen colours a VGA card had, with everything that could move moving ─
const V = { black: "#000000", navy: "#000080", green: "#008000", teal: "#008080", maroon: "#800000", purple: "#800080", olive: "#808000", silver: "#c0c0c0", grey: "#808080", blue: "#0000ff", lime: "#00ff00", cyan: "#00ffff", red: "#ff0000", pink: "#ff00ff", yellow: "#ffff00", white: "#ffffff" };
const TUBE = { silver: ["grey", "silver", "white", "silver", "grey", "black"], green: ["green", "lime", "white", "lime", "green", "black"], red: ["maroon", "red", "white", "red", "maroon", "black"], blue: ["navy", "blue", "cyan", "blue", "navy", "black"] };

const fill = (g, c, x, y, w, h) => {
  g.fillStyle = V[c];
  g.fillRect(x, y, w, h);
};
/** Pictures that take a pixel at a time are painted once and kept: key → canvas. */
const KEPT = new Map();
const kept = (g, key, x, y, w, h, paint) => {
  key = `${key}|${w}|${h}`;
  let cv = KEPT.get(key);
  if (!cv) {
    cv = Object.assign(document.createElement("canvas"), { width: Math.max(1, w), height: Math.max(1, h) });
    paint(cv.getContext("2d"));
    KEPT.set(key, cv);
  }
  g.drawImage(cv, x, y);
};
/** From one colour to another downwards, the only way there was: dithered. */
const fade = (g, a, b, x, y, w, h) =>
  kept(g, a + b, x, y, w, h, (c) => {
    fill(c, a, 0, 0, w, h);
    c.fillStyle = V[b];
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (j / h > BAYER[((j & 3) << 2) | (i & 3)]) c.fillRect(i, j, 1, 1);
  });
const bevel = (g, c, x, y, w, h, inward = false) => {
  fill(g, inward ? "grey" : "white", x, y, w, h);
  fill(g, inward ? "white" : "grey", x + 2, y + 2, w - 2, h - 2);
  fill(g, c, x + 2, y + 2, w - 4, h - 4);
};
const round = (g, c, cx, cy, r) => {
  g.fillStyle = V[c];
  for (let y = -r; y <= r; y++) {
    const w = Math.floor(Math.sqrt(r * r + r * 0.8 - y * y));
    g.fillRect(cx - w, cy + y, 2 * w + 1, 1);
  }
};
const tubeH = (g, c, x, y, w) => TUBE[c].forEach((k, i) => fill(g, k, x, y + i, w, 1));
const tubeV = (g, c, x, y, h) => TUBE[c].forEach((k, i) => fill(g, k, x + i, y, 1, h));
const joint = (g, x, y) => bevel(g, "silver", x - 1, y - 1, 9, 9);
/** Arrows that run along a pipe. */
const flow = (g, c, x, y, w, t, way = 1) => {
  g.fillStyle = V[c];
  for (let i = 0; i < w; i++) if (((i - way * Math.floor(t * 8)) % 9 + 9) % 9 < 3) g.fillRect(x + i, y + 1, 1, 3);
};
const flowV = (g, c, x, y, h, t) => {
  g.fillStyle = V[c];
  for (let i = 0; i < h; i++) if (((i - Math.floor(t * 8)) % 9 + 9) % 9 < 3) g.fillRect(x + 1, y + i, 3, 1);
};
const lamp = (g, x, y, on, off, lit) => {
  round(g, "black", x, y, 4);
  round(g, lit ? on : off, x, y, 3);
  fill(g, "white", x - 1, y - 2, 1, 1);
};
const fan = (g, cx, cy, r, t, a, b) => {
  round(g, "black", cx, cy, r + 2);
  round(g, "silver", cx, cy, r + 1);
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
    if (x * x + y * y > r * r) continue;
    const q = (((Math.atan2(y, x) / (Math.PI * 2)) * 6 + t + Math.hypot(x, y) / r / 2) % 2 + 2) % 2;
    g.fillStyle = V[q < 1 ? a : b];
    g.fillRect(cx + x, cy + y, 1, 1);
  }
  round(g, "yellow", cx, cy, 2);
};
const pump = (g, x, y, c, dark) => {
  fill(g, "grey", x - 9, y + 8, 19, 4);
  fill(g, dark, x, y - 9, 13, 7);
  fill(g, c, x, y - 8, 13, 4);
  round(g, "black", x, y, 10);
  round(g, dark, x, y, 9);
  round(g, c, x - 1, y - 1, 7);
  fill(g, "white", x - 5, y - 5, 3, 2);
  g.fillStyle = V.black;
  for (let i = 0; i < 6; i++) g.fillRect(x - 2 + i, y - 5 + i, 1, 11 - 2 * i);
};
const peak = (g, cx, y0, y1, w, c, dark, cap) => {
  for (let y = y0; y < y1; y++) {
    const h = Math.round(((y - y0) / (y1 - y0)) * w);
    fill(g, y - y0 < cap ? "white" : c, cx - h, y, h, 1);
    fill(g, y - y0 < cap ? "silver" : dark, cx, y, h, 1);
  }
};
const BOLT = ["..####", ".####.", "####..", "######", "..###.", ".###..", ".##...", "##....", "#....."];
const sprite = (g, rows, x, y, c) => {
  g.fillStyle = V[c];
  rows.forEach((r, j) => [...r].forEach((k, i) => k === "#" && g.fillRect(x + i, y + j, 1, 1)));
};

const OLD = {
  gondola: { back: "black", draw(g, p, { S, roll, load, plant }, t, on) {
    const { W, top } = p, y = top - 6, h = 118;
    fade(g, "blue", "cyan", 0, y, W, 90);
    round(g, "yellow", W - 18, y + 34, 9);
    round(g, "white", W - 20, y + 32, 3);
    peak(g, W * 0.62 | 0, y + 24, y + 80, 34, "silver", "grey", 20);
    peak(g, W * 0.3 | 0, y + 52, y + 90, 60, "lime", "green", 0);
    peak(g, W * 0.9 | 0, y + 58, y + 90, 50, "lime", "green", 0);
    fill(g, "green", 0, y + 88, W, h - 88);
    fade(g, "lime", "green", 0, y + 86, W, 14);
    const x0 = 24, x1 = W - 22, ya = y + 46, yb = y + 76, at = (x) => Math.round(ya + ((yb - ya) * (x - x0)) / (x1 - x0));
    for (const x of [W * 0.36 | 0, W * 0.64 | 0]) {
      tubeV(g, "red", x - 3, at(x) - 4, y + 96 - at(x));
      tubeH(g, "red", x - 9, at(x) - 6, 18);
    }
    for (const d of [-8, 8]) for (let x = x0; x <= x1; x++) fill(g, "yellow", x, at(x) + d, 1, 2);
    const len = x1 - x0 - 16, step = 38, C = ["red", "pink", "yellow", "lime"], D = ["maroon", "purple", "olive", "green"];
    if (S.st !== "closed") for (let i = 0; i < Math.floor((2 * len) / step); i++) {
      const s = (i * step + roll) % (2 * len), up = s < len, x = Math.round(x0 + 8 + (up ? s : 2 * len - s)), cy = at(x) + (up ? -8 : 8);
      fill(g, "white", x, cy + 1, 1, 3);
      fill(g, "black", x - 6, cy + 4, 13, 11);
      fill(g, C[i % 4], x - 5, cy + 5, 11, 9);
      fill(g, D[i % 4], x - 5, cy + 11, 11, 3);
      fill(g, "cyan", x - 4, cy + 6, 4, 4);
      fill(g, "cyan", x + 1, cy + 6, 4, 4);
      if (hash(i, 3, 9) < load) fill(g, "black", x - 3, cy + 7, 2, 3), fill(g, "black", x + 2, cy + 7, 2, 3);
    }
    fan(g, x0 - 6, ya + 1, 13, plant.v * t * 0.35, "red", "white");
    fan(g, x1 + 4, yb + 1, 13, plant.v * t * 0.35, "blue", "yellow");
    for (let i = 0; i < 9; i++) lamp(g, 12 + i * 17, y + h - 8, i % 3 ? "lime" : "red", i % 3 ? "green" : "maroon", (i + on) % 2);
  } },
  rail: { back: "teal", draw(g, p, { S }, t, on) {
    const { W, top } = p, y = top - 6, h = 118;
    fade(g, "navy", "purple", 0, y, W, 100);
    for (let i = 0; i < 16; i++) fill(g, "white", Math.round(hash(i, 1, 4) * W), y + Math.round(hash(i, 2, 4) * 54), 1, 1);
    const Yr = (x) => y + 98 - Math.round((x / W) * 62);
    kept(g, "hill", 0, y, W, h, (c) => {
      for (let x = 0; x < W; x++) {
        const a = Yr(x) + 6 - y;
        for (let v = a; v < h; v++) fill(c, (v - a) / 34 > BAYER[((v & 3) << 2) | (x & 3)] ? "green" : "lime", x, v, 1, 1);
        fill(c, x % 6 < 3 ? "maroon" : "black", x, a - 2, 1, 3);
        fill(c, "silver", x, a - 3, 1, 1);
      }
    });
    for (const q of trainsAt(S.m, STOPS.map((s) => s.up / 33))) {
      const n = 32, x0 = Math.round(q.at * (W - n)), lit = q.up ? "red" : "blue", dark = q.up ? "maroon" : "navy";
      for (let i = 0; i < n; i++) {
        const b = Yr(x0 + i) + 3, end = i === 0 || i === n - 1 || i === 15 || i === 16;
        fill(g, "black", x0 + i, b - 15, 1, 15);
        if (end) continue;
        fill(g, "silver", x0 + i, b - 14, 1, 2);
        fill(g, lit, x0 + i, b - 12, 1, 9);
        fill(g, dark, x0 + i, b - 4, 1, 2);
        fill(g, "yellow", x0 + i, b - 5, 1, 1);
        if (i % 5 > 1) fill(g, "cyan", x0 + i, b - 11, 1, 4);
      }
    }
    // a level crossing that has been closing since 1994
    fill(g, "white", W - 21, y + h - 40, 3, 40);
    bevel(g, "black", W - 32, y + h - 46, 26, 13);
    lamp(g, W - 25, y + h - 40, "red", "maroon", on);
    lamp(g, W - 13, y + h - 40, "red", "maroon", !on);
    for (let i = 0; i < 8; i++) fill(g, i % 2 ? "white" : "red", W - 24 - i * 6, y + h - 18, 6, 4);
    // power, as a row of lights
    for (const [i, kw] of [[0, S.r.draw], [1, S.r.feed]]) for (let j = 0; j < 14; j++) fill(g, kw / 100 > j ? (j < 5 ? "lime" : j < 9 ? "yellow" : "red") : "black", 10 + j * 6, y + (i ? 45 : 20), 5, 5);
    if (on) sprite(g, BOLT, W - 16, y + 8, "yellow");
  } },
  power: { back: "navy", draw(g, p, { S }, t, on) {
    const { W, top } = p, y = top - 6, h = 118;
    fill(g, "black", 0, y, W, h);
    for (let x = 0; x < W; x += 8) fill(g, "navy", x, y, 1, h);
    for (let v = 0; v < h; v += 8) fill(g, "navy", 0, y + v, W, 1);
    // the lake
    fade(g, "cyan", "blue", 4, y + 14, 38, 22);
    for (let x = 0; x < 38; x++) fill(g, "white", 4 + x, y + 14 + Math.round(Math.sin(x / 3 + t * 3)), 1, 1);
    fill(g, "grey", 2, y + 10, 2, 28);
    fill(g, "grey", 2, y + 36, 42, 3);
    bevel(g, "silver", 42, y + 8, 7, 31);
    // the pipe
    tubeV(g, "silver", 30, y + 39, 34);
    flowV(g, "blue", 31, y + 39, 34, t);
    tubeH(g, "silver", 30, y + 73, W - 82);
    flow(g, "blue", 38, y + 74, W - 92, t);
    joint(g, 29, y + 72);
    joint(g, 58, y + 72);
    for (const [x, c, d] of [[20, "red", "maroon"], [48, "lime", "green"]]) pump(g, x, y + 95, c, d);
    // turbine and generator
    bevel(g, "red", W - 58, y + 52, 52, 50);
    fan(g, W - 32, y + 77, 19, 1.5 * t, "lime", "blue");
    for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) lamp(g, W - 52 + i * 40, y + 58 + j * 38, "yellow", "olive", (i + j + on) % 2);
    bevel(g, "green", W - 42, y + 104, 36, 13);
    if (on) sprite(g, BOLT, W - 27, y + 106, "yellow");
    fill(g, "lime", W - 58, y + 108, 14, 3);
    // the grid's last six hours in three colours, on a scale from 0 to 60
    const x0 = Math.round(W * 0.42), w = W - 8 - x0;
    bevel(g, "black", x0 - 2, y + 18, w + 4, 28, true);
    for (let x = 0; x < w; x += 6) fill(g, "green", x0 + x, y + 20, 1, 24);
    for (let x = 0; x < w; x++) {
      fill(g, "red", x0 + x, y + 24 + Math.round(2 * (hertz(wrap(S.m - x * 4)) - 50) / 0.05), 1, 1);
      fill(g, "pink", x0 + x, y + 33 + Math.round(5 * Math.sin((S.m + x) / 7)), 1, 1);
      fill(g, "cyan", x0 + x, y + 40 - ((x + Math.floor(S.m)) % 14 >> 1), 1, 1);
    }
  } },
  water: { back: "purple", draw(g, p, { S }, t, on) {
    const { W, top } = p, y = top - 6, h = 118;
    kept(g, "weave", 0, y, W, h, (c) => {
      fill(c, "olive", 0, 0, W, h);
      for (let v = 0; v < h; v++) for (let x = v & 1; x < W; x += 2) fill(c, "teal", x, v, 1, 1);
    });
    // the tank: a cylinder with a window
    const x = W - 62, w = 54, a = y + 12, b = y + 72;
    for (let i = 0; i < w; i++) fill(g, i < 4 || i > w - 5 ? "grey" : i > 10 && i < 16 ? "white" : i < 30 ? "silver" : i % 2 ? "silver" : "grey", x + i, a - (i > 5 && i < w - 6 ? 3 : 0), 1, b - a + 6);
    fill(g, "black", x + 9, a + 4, w - 18, b - a - 6);
    const s = Math.round((1 - S.level / 100) * (b - a - 8));
    fade(g, "cyan", "blue", x + 10, a + 5 + s, w - 20, b - a - 8 - s);
    for (let i = 0; i < w - 20; i++) fill(g, "white", x + 10 + i, a + 5 + s + Math.round(1.4 * Math.sin(i / 3 + t * 4)), 1, 1);
    for (let i = 0; i < 5; i++) {
      const q = (t * 0.4 + hash(i, 8, 1)) % 1;
      fill(g, "white", x + 14 + i * 6, Math.round(b - 6 - q * (b - a - 14 - s)), 2, 2);
    }
    // pipes in every colour there is
    tubeH(g, "green", 0, y + 84, W - 34);
    flow(g, "yellow", 0, y + 85, W - 36, t, -1);
    tubeV(g, "green", W - 38, y + 76, 12);
    tubeV(g, "red", 60, y + 52, 32);
    tubeH(g, "red", 60, y + 52, W - 122);
    flow(g, "yellow", 66, y + 53, W - 130, t);
    joint(g, W - 39, y + 83);
    joint(g, 59, y + 51);
    joint(g, 59, y + 83);
    pump(g, 18, y + 86, "red", "maroon");
    pump(g, 48, y + 104, "lime", "green");
    pump(g, W - 20, y + 100, "red", "maroon");
    for (let i = 0; i < 4; i++) lamp(g, 72 + i * 11, y + 104, ["red", "yellow", "lime", "pink"][i], ["maroon", "olive", "green", "purple"][i], (i + on) % 2);
    // the day's curve
    const cw = W - 74;
    bevel(g, "black", 6, y + 8, cw, 38, true);
    for (let i = 4; i < cw - 4; i += 7) fill(g, "maroon", 6 + i, y + 10, 1, 34);
    for (let i = 2; i < cw - 3; i++) fill(g, "yellow", 6 + i, y + 43 - Math.round(level((i / cw) * 1440) * 0.31), 1, 2);
    fill(g, "pink", 6 + 2 + Math.round((S.m / 1440) * (cw - 5)), y + 10, 1, 34);
  } },
};
/** Every scale began at nought and ended a little above what was usual, so that all bars stood in the red all day. */
const FULL = { wind: 105, drive: 330, gear: 66, volts: 760, late: 90, brakes: 74, needles: 78, press: 53, hertz: 52, springs: 34, demand: 60, air: 30 };

const drawOld = (p, e) => {
  const { S, wire, spin: t } = e, g = p.ctx, { W, H, low } = p, on = Math.floor(t * 1.6) & 1, scene = OLD[p.id];
  p.tag = "";
  fill(g, scene.back, 0, 0, W, H);
  bevel(g, "navy", 4, 6, W - 8, 17);
  bevel(g, "black", 4, 24, W - 8, 34, true);
  scene.draw(g, p, e, t, on);
  fill(g, scene.back, 0, p.top + 112, W, H);
  p.dials.forEach((q, i) => {
    const x = dialX(p, i), w = Math.round(W / 3) - 16, y0 = low + 16, h = 70, v = q.id === "air" ? (wire ? 0 : 1 + S.air / 40 - 0.2) : S[q.id] / FULL[q.id], n = 14;
    bevel(g, "silver", x - 4, y0 - 4, w + 6, h + 8);
    fill(g, "black", x, y0, w - 2, h);
    for (let j = 0; j < n; j++) {
      const lit = v * n > j, c = j < 6 ? ["lime", "green"] : j < 10 ? ["yellow", "olive"] : ["red", "maroon"];
      fill(g, c[lit ? 0 : 1], x + 2, y0 + h - 5 - j * 5, w - 14, 4);
    }
    lamp(g, x + w - 7, y0 + 6, i % 2 ? "red" : "lime", i % 2 ? "maroon" : "green", (i + on) % 2);
    lamp(g, x + w - 7, y0 + 18, "yellow", "olive", !((i + on) % 2));
    fill(g, ["pink", "cyan", "white"][i], x + w - 9, y0 + 28, 5, h - 32);
    fill(g, "black", x + w - 8, y0 + 29 + ((Math.floor(t * 6) + i * 9) % (h - 40)), 3, 6);
    bevel(g, "black", x - 4, low + 94, w + 6, 19, true);
  });
};
