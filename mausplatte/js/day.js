// One day on the mountain, drawn as railways draw it: the graphic timetable of the rack railway. Time runs one way,
// height the other, every thin line is a train. Behind them lies the light of the day, height by height, and on it
// stand the eleven moments of the last day, each on a plate and a leg. On a wide page time runs across and one moment
// is read below the chart; on a narrow one time runs down and the moments stand beside it. The playhead is the page's
// clock: whoever moves it moves the picture.

import { hhmm, DAYS } from "./clock.js";
import { sunAt } from "./scene/sun.js";
import { UP, DOWN, LIFT, STOPS, trainsAt } from "./timetable.js";
import { BAYER, clamp } from "./scene/noise.js";
import { NAMES, FIRST, VILLAGE_SUN } from "./words.js";
import { L, DE } from "./lang.js";

const S = 2; // CSS pixels to one of the chart's
const HOUSE = ["...#...", "..###..", ".#####.", "#######", ".#.###.", ".#.###."];
const MOUSE = ["...........##..", ".....#####.##..", "...###########.", "..#########k###", "#.############.", ".##.##....##..."];
const STATIONS = { zermatt: "Zermatt", findelbach: "Findelbach", riffelalp: "Riffelalp", riffelberg: "Riffelberg", rotenboden: "Rotenboden", gornergrat: "Gornergrat" };
const Z0 = STOPS[0].z, Z1 = STOPS[STOPS.length - 1].z, TOP = NAMES.matterhorn[1], HUT = NAMES.hut[1];
const GUST = 43; // km/h, the wind of moment 8

// When the sun comes to each height and when it leaves, every 48 m from Zermatt up: along the track as far as the
// Gornergrat, and on the Matterhorn above it. Measured on the terrain model (assets/zermatt.bin.gz) with js/scene/
// shadow.js; two characters to a value, base 36, in steps of two minutes.
const SUN = {
  spring: ["727s7s7u7z7u7o736w6w6t6p636363636u6u6u6s626060606060605t5t5s5r5e5e5d5d5d5c5c5c5c5c5c5c5b5b5a585757575656565656555554545454", "f3fffifofyg7gagcgdgegfgfgfgfghgigjglgmgngpgpgrgtgtgugugvgwgwgwgwgxgygzgzh0h3h4h4h5h8h8hbhchchchchchchchchchchchchchchchchc"],
  summer: ["6t7c7c7c7b756u6u6l6k6j675v5u5u5u666868685n5l5l5l5l5l5k5j5j5i5f565656555555555454545454535352525150504z4z4y4y4x4t4t4t4t4t4t", "fkfpfvg1g5gcghglgngogqgqgrgugwgxh0h1h2h2h2h2h2h2h5h7hchdhehehehehfhhhihjhlhmhohphrhshthuhuhuhuhuhuhuhuhuhuhuhuhuhuhuhuhuhu"],
  autumn: ["8p939j9nababab8s8k8h8f8e8d8d8d8e8k8u8u8u7n7i7g7g7e7e7e7e7e7b6x6t6t6t6s6r6r6q6q6p6p6o6n6m6m6l6k6j6j6i6h6h6g6f6e6e6e6d6d6d6c", "ebebebebebebeceeefehehejejekeoeqeseweyezf2f5f8f9fbfbfcfdfefefedrdrdpdpdldgd8d5d5d5d5d5czczczcvcvcvcucucucvd1ejflfsfsfsfsfs"],
  winter: ["9i9ta7awawawaoaeaeae9e9a98949494999999827x7x7x7t7k7k7k7n7n7n7n7h7h7g7d7c7c7c79787775747272706y6y6w6u6t6s6s6r6q6q6q6p6p6o6o", "d5d5d5d4d1czczczczd4dbdcdedgdjdkdkdkdkdndpdpdqdqdrdtdxdze1e1e1d9d9d4d0cycochccc9c9c9c8c7c7c7c3c3c3c3c3c3c3checegegegegegeg"],
};
/** The minute the summit loses it, from the same measuring. */
const LAST = { spring: 1253, summer: 1290, autumn: 1134, winter: 1046 };
const read = {}, sunOf = (season) => (read[season] ??= SUN[season].map((s) => s.match(/../g).map((v) => parseInt(v, 36) * 2)));

// The moments: the minute, the height its leg stands at, the title and the text.
const MOMENTS = [
  [160, 1740, L("A clock runs wrong", "Eine Uhr geht falsch"),
    L("According to the reservoir it is only 02:29. We set its clock from the desk, write a line in the log, and that is all.", "Laut Reservoir ist es erst 02:29. Wir richten die Uhr vom Pult aus, schreiben eine Zeile ins Journal, und das wars.")],
  [250, HUT, L("Lamps on the ridge", "Lampen am Grat"),
    L("In summer the door of the Hörnli hut opens about now and a chain of lamps starts up the ridge. Nothing for us to do. We look anyway.", "Im Sommer geht um diese Zeit die Tür der Hörnlihütte auf, und eine Kette von Lampen steigt den Grat hoch. Für uns gibt es nichts zu tun. Wir schauen trotzdem.")],
  [390, Z1, L("Minus 40, supposedly", "Angeblich minus 40"),
    L("The gauge at the top station reads −40 °C. That is the lowest figure it knows, so it means: broken wire. The ladder goes up on the first train.", "Der Fühler an der Bergstation zeigt −40 °C. Das ist der tiefste Wert, den er kennt, also heisst das: Drahtbruch. Die Leiter fährt mit dem ersten Zug hinauf.")],
  [420, Z0, L("The first train", "Der erste Zug"),
    L("Until nine tonight there is nearly always one on the line. Going down they brake with their motors: three of them supply the power for one to two going up.", "Bis neun Uhr abends ist jetzt fast immer einer auf der Strecke. Talwärts bremsen sie mit den Motoren: Drei liefern den Strom für ein bis zwei bergwärts.")],
  [525, Z1, L("A knock at the door", "Es klopft"),
    L("The maker of a lift drive wants to look at its settings from afar. Samira opens for thirty minutes, watches, closes. All of it is recorded.", "Der Hersteller eines Seilbahnantriebs möchte aus der Ferne die Einstellungen ansehen. Samira macht für dreissig Minuten auf, schaut zu, macht zu. Alles wird aufgezeichnet.")],
  [620, Z1, L("The stick in the airlock", "Der Stick in der Schleuse"),
    L("A technician brings an update on a USB stick. Before it goes near a controller it goes through our airlock, a computer that is connected to nothing. Clean. This time too.", "Eine Technikerin bringt ein Update auf einem USB-Stick. Bevor er in die Nähe einer Steuerung kommt, geht er durch unsere Schleuse, einen Rechner, der mit nichts verbunden ist. Sauber. Auch diesmal.")],
  [785, Z1, L("Somebody rings the modem", "Jemand ruft das Modem an"),
    L("The old maintenance number of a pumping station rings. There has been no modem on it since 2019. We kept the number to see who still tries.", "Es klingelt auf der alten Wartungsnummer eines Pumpwerks. Seit 2019 hängt dort kein Modem mehr. Die Nummer haben wir behalten, um zu sehen, wer es noch versucht.")],
  [910, Z1, L("43 km/h", "43 km/h"),
    L("The wind crosses the warning mark and the gondola slows down by itself. At 60 it would empty the rope and stop. Starting it again is up to a person in the control room, not to us and not to a computer.", "Der Wind überschreitet die Warngrenze, und die Gondelbahn wird von selbst langsamer. Bei 60 würde sie leergefahren und bliebe stehen. Wieder anfahren lässt sie dann ein Mensch in der Leitstelle, nicht wir und kein Computer.")],
  [1050, Z1, L("Screens off", "Bildschirme aus"),
    L("A drill at a small power station: we switch the screens off and the crew runs the turbine by hand. Steady after fourteen minutes. In spring it took forty.", "Übung in einem kleinen Kraftwerk: Wir schalten die Bildschirme aus, die Leute fahren die Turbine von Hand. Nach vierzehn Minuten läuft sie ruhig. Im Frühling waren es vierzig.")],
  [1213, Z1, L("The last train down", "Der letzte Zug talwärts"),
    L("It leaves the Gornergrat for Zermatt now. One more goes up at half past eight. After that, anything that moves on the line deserves a question.", "Er verlässt jetzt den Gornergrat Richtung Zermatt. Um halb neun fährt noch einer hinauf. Danach ist jede Bewegung auf der Strecke eine Frage wert.")],
  [1370, Z0, L("A real mouse", "Eine echte Maus"),
    L("Movement in the cable duct under our own barn. No data packet, four legs. Ida was informed.", "Bewegung im Kabelkanal unter unserem eigenen Stadel. Kein Datenpaket, vier Beine. Ida wurde informiert.")],
].map(([min, z, title, text]) => ({ min, z, title, text }));
const WINDY = 7, NARROW = matchMedia("(max-width: 999px)");

/** The last moment before `min`; before the first one it is still last night's. */
const passed = (min) => {
  let i = MOMENTS.length - 1;
  for (let k = 0; k < MOMENTS.length; k++) if (MOMENTS[k].min <= Math.floor(min)) i = k;
  return i;
};
/** Minutes after its departure at which a train is at the height z. */
const timeAt = (z, up) => {
  const n = STOPS.length;
  let i = 1;
  while (i < n - 1 && z > STOPS[i].z) i++;
  const a = STOPS[i - 1], b = STOPS[i], f = (z - a.z) / (b.z - a.z);
  return up ? a.up + (b.up - a.up) * f : a.down + (b.down - a.down) * f;
};
const TRAINS = [...UP.map((dep) => ({ dep, up: true })), ...DOWN.map((dep) => ({ dep, up: false }))];

const make = (tag, cls, text) => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined) el.textContent = text;
  return el;
};
const pack = (hex) => (0xff000000 | (parseInt(hex.slice(5, 7), 16) << 16) | (parseInt(hex.slice(3, 5), 16) << 8) | parseInt(hex.slice(1, 3), 16)) >>> 0;

export function mount(app, el) {
  const { clock, plant } = app;

  // ── what stands on the page
  const sheet = make("canvas", "day__sheet"), ctx = sheet.getContext("2d");
  const words = make("div", "day__names"), grip = make("div", "day__grip"), flag = make("div", "day__flag"), scrub = make("input", "day__scrub"), list = make("ol", "day__moments"), steps = make("div", "day__steps"), key = make("p", "day__key");
  const date = () => {
    const d = DAYS[clock.season];
    return new Intl.DateTimeFormat(DE ? "de-CH" : "en-GB", { day: "numeric", month: "long" }).format(new Date(2026, d.month - 1, d.day));
  };
  sheet.setAttribute("role", "img");
  sheet.setAttribute("aria-label", L(
    `Graphic timetable of the rack railway: ${STOPS.length} stations from Zermatt, ${Z0} m, to the Gornergrat, ${Z1} m. ${UP.length} trains go up between ${hhmm(UP[0])} and ${hhmm(UP.at(-1))}, ${DOWN.length} come down between ${hhmm(DOWN[0])} and ${hhmm(DOWN.at(-1))}, by day one every 24 minutes. The gondola runs from ${hhmm(LIFT.from)} to ${hhmm(LIFT.to)}.`,
    `Grafischer Fahrplan der Zahnradbahn: ${STOPS.length} Stationen von Zermatt, ${Z0} m, bis Gornergrat, ${Z1} m. ${UP.length} Züge fahren zwischen ${hhmm(UP[0])} und ${hhmm(UP.at(-1))} hinauf, ${DOWN.length} zwischen ${hhmm(DOWN[0])} und ${hhmm(DOWN.at(-1))} hinunter, tagsüber alle 24 Minuten einer. Die Gondelbahn fährt von ${hhmm(LIFT.from)} bis ${hhmm(LIFT.to)}.`));
  words.setAttribute("aria-hidden", "true");
  flag.setAttribute("aria-hidden", "true");
  grip.append(scrub, flag);
  const flagTime = flag.appendChild(make("b"));
  Object.assign(scrub, { type: "range", min: 0, max: 1439, step: 1, value: Math.floor(clock.min) });
  scrub.setAttribute("aria-label", L("Time of day in the timetable", "Tageszeit im Fahrplan"));
  const items = MOMENTS.map((m, i) => {
    const li = make("li"), b = make("button", "day__mark"), tale = make("div", "day__tale"), time = make("time", "day__time", hhmm(m.min));
    b.type = "button";
    b.append(make("span", "", String(i + 1)));
    b.setAttribute("aria-label", `${i + 1}, ${hhmm(m.min)}, ${m.title}`);
    tale.id = `moment-${i + 1}`;
    tale.append(time, make("h3", "", m.title), make("p", "", m.text));
    li.append(b, tale);
    list.append(li);
    return { ...m, li, b, tale };
  });
  const [back, on] = [["←", L("Earlier", "Früher")], ["→", L("Later", "Später")]].map(([arrow, text], i) => {
    const b = make("button", "day__step"), a = make("i", "", arrow);
    b.type = "button";
    a.setAttribute("aria-hidden", "true");
    b.append(...(i ? [make("span", "", text), a] : [a, make("span", "", text)]));
    steps.append(b);
    return b;
  });
  list.setAttribute("role", "list"); // without its bullets Safari would not call it one
  el.append(sheet, words, grip, list, steps, key);

  // ── the geometry: `T` pixels along the time, `A` along the height; the painter below knows nothing else
  let g = null, base = null, near = false, now = -1;
  const layout = () => {
    const css = getComputedStyle(el), gut = parseFloat(css.getPropertyValue("--gut")), cw = el.clientWidth;
    if (!cw) return;
    const narrow = NARROW.matches;
    el.classList.toggle("is-tall", narrow);
    el.classList.toggle("is-wide", !narrow);
    g = narrow ? tall(cw, gut) : wide(cw, gut);
    sheet.width = g.W;
    sheet.height = g.H;
    sheet.style.width = `${g.W * S}px`;
    sheet.style.height = `${g.H * S}px`;
    base = null;
    for (const it of items) {
      if (narrow) it.b.removeAttribute("aria-expanded"), it.b.removeAttribute("aria-controls"); // everything is open there
      else it.b.setAttribute("aria-expanded", String(it === items[now])), it.b.setAttribute("aria-controls", it.tale.id);
    }
    label();
    was = "";
    draw();
  };

  const wide = (cw, gut) => {
    for (const it of items) it.li.style.minHeight = "";
    // the names of the stations stand in the night before the first moment; where that is too short the day starts later
    const x1 = cw - Math.max(gut, 60), need = 124, k0 = (x1 - gut) / 1440, x0 = gut + Math.max(0, (need - 160 * k0) / (1 - 160 / 1440)), k = (x1 - x0) / 1440 / S;
    const A = clamp(Math.round(innerHeight * 0.235) - 7, 189, 231), head = 14, T = Math.ceil(cw / S), foot = 34;
    const ka = (A - head) / (TOP - Z0), tOf = (m) => x0 / S + m * k, aOf = (z) => 1 + (z - Z0) * ka;
    for (const [k, v] of [["--h", (A + foot) * S], ["--x0", x0], ["--x1", x1]]) el.style.setProperty(k, `${v}px`);
    return {
      narrow: false, T, A, W: T, H: A + foot, x0, x1, gut, tOf, aOf, top: TOP,
      mOf: (t) => (t - x0 / S) / k, zOf: (a) => Z0 + (a - 1) / ka,
      at: (t, a) => [t, A - 1 - a], index: (t, a) => (A - 1 - a) * T + t,
      rope: (t, d) => [t, A + 23 + d], // the gondola's rope, d pixels below it
    };
  };

  const tall = (cw) => {
    const strip = cw < 380 ? 108 : cw < 600 ? 120 : 220, hours = 34, ka = (strip - hours - 4) / S / (Z1 - Z0);
    el.style.setProperty("--strip", `${strip}px`);
    // While the trains run every hour is as long as the next; the night is as short as its texts allow. Where the texts
    // of the morning are longer than the time between them they may stand up to `slack` beside their minute, half of
    // that above it and half below, and the leg makes a bend.
    for (const it of items) it.li.style.minHeight = "";
    const need = items.map((it) => it.li.offsetHeight), FROM = 3, TO = 9, START = UP[0], END = UP.at(-1) + STOPS.at(-1).up, slack = 88;
    const lags = (k) => {
      const out = [0];
      for (let i = FROM; i < TO; i++) out.push(Math.max(0, out.at(-1) + need[i] - (MOMENTS[i + 1].min - MOMENTS[i].min) * k));
      return out;
    };
    let k = 1.35;
    while (Math.max(...lags(k)) > slack) k += 0.05;
    const lag = lags(k), up = Math.round(Math.max(...lag) / 2);
    for (let i = FROM; i < TO; i++) items[i].li.style.minHeight = `${(MOMENTS[i + 1].min - MOMENTS[i].min) * k + lag[i - FROM + 1] - lag[i - FROM]}px`;
    items[TO].li.style.minHeight = `${(END - MOMENTS[TO].min) * k - lag.at(-1) + up + 56}px`;
    const y0 = list.offsetTop, total = list.offsetHeight;
    for (const it of items) it.y = it.li.offsetTop - y0 + 16; // the middle of its number
    const y1 = items[FROM].y + up, day = (m) => y1 + (m - START) * k;
    const knots = [[0, 0], ...items.slice(0, FROM).map((it) => [it.min, it.y]), [START, y1], [END, day(END)], [items[10].min, items[10].y], [1440, total]];
    const run = (p, from, to) => {
      let i = 1;
      while (i < knots.length - 1 && p > knots[i][from]) i++;
      const a = knots[i - 1], b = knots[i];
      return a[to] + ((b[to] - a[to]) * (p - a[from])) / (b[from] - a[from] || 1);
    };
    const A = strip / S, T = Math.ceil(total / S), aOf = (z) => hours / S + (z - Z0) * ka;
    return {
      narrow: true, T, A, W: A + 14, H: T, strip, hours, y0, total, top: Z1,
      tOf: (m) => run(m, 0, 1) / S, mOf: (t) => run(t * S, 1, 0), aOf, zOf: (a) => Z0 + (a - hours / S) / ka,
      at: (t, a) => [a, t], index: (t, a) => t * (A + 14) + a,
      rope: (t, d) => [A + 4 - d, t],
    };
  };

  // ── the light: 0 is night, 2 the day before the sun is there, 3 full sun
  const high = (m) => sunAt(clock.season, clamp(m, 0, 1439)).el;
  const shade = (el) => clamp((el + 14) / 14) * 2.15 + clamp(el / 30) * 0.35;
  /** The first and the last minute of sun at the height z. */
  const sunny = (z) => {
    const p = clamp((z - Z0) / 48, 0, 59.99), i = Math.floor(p), f = p - i;
    return sunOf(clock.season).map((v) => v[i] * (1 - f) + v[i + 1] * f);
  };

  // ── the sheet: everything that stays while the clock runs
  const colours = () => {
    const c = getComputedStyle(el), v = (n) => c.getPropertyValue(n).trim();
    return { tone: ["--d0", "--d1", "--d2", "--d3"].map(v), day: v("--on-day"), night: v("--on-night"), hand: v("--hand"), edge: v("--hand-ink"), soft: v("--soft"), ink: v("--ink"), panel: v("--panel") };
  };
  const FLIP = 1.5; // darker than this and the lines are light
  const paint = () => {
    const { T, A, W, H, tOf, aOf, mOf, zOf, index } = g, c = colours(), cv = make("canvas");
    cv.width = W;
    cv.height = H;
    const x = cv.getContext("2d"), img = x.createImageData(W, H), px = new Uint32Array(img.data.buffer);
    const tone = c.tone.map(pack), day = pack(c.day), night = pack(c.night);
    const ms = Float32Array.from({ length: T }, (_, t) => mOf(t)), dim = ms.map((m) => shade(high(m))), rise = new Float32Array(A), set = new Float32Array(A);
    for (let a = 0; a < A; a++) [rise[a], set[a]] = sunny(zOf(a));
    const lit = (t, a) => (ms[t] >= rise[a] && ms[t] < set[a] ? 3 : dim[t]);
    const put = (t, a, v) => {
      if (t >= 0 && a >= 0 && t < T && a < A) px[index(t, a)] = v;
    };
    for (let t = 0; t < T; t++)
      for (let a = 0; a < A; a++) {
        const v = lit(t, a), i = v < 1 ? 0 : v < 2 ? 1 : 2;
        px[index(t, a)] = tone[v - i > BAYER[((a & 3) << 2) | (t & 3)] ? i + 1 : i];
      }
    // the squared paper: the hours, the heights of the stations, and ten-minute ticks along the first and the last
    const thin = (t, a) => t >= 0 && t < T && put(t, a, lit(t, a) < FLIP ? tone[1] : tone[2]);
    const a0 = Math.round(aOf(Z0)), a1 = Math.round(aOf(Z1)), aTop = Math.round(aOf(g.top));
    for (let h = 0; h <= 24; h++) for (let a = a0; a <= aTop; a++) if (h % 6 === 0 || a <= a1) thin(Math.round(tOf(h * 60)), a);
    for (const s of STOPS) for (let t = 0; t < T; t++) thin(t, Math.round(aOf(s.z)));
    if (!g.narrow) for (const z of [HUT, TOP]) for (let t = 0; t < T; t += 3) thin(t, Math.round(aOf(z)));
    const inked = (t, a, halo) => {
      if (t < 0 || t >= T) return;
      const v = lit(t, a), dark = v < FLIP;
      if (halo) for (const d of [-1, 1]) put(t + d, a, tone[dark ? Math.min(1, Math.floor(v)) : Math.min(3, Math.ceil(v))]);
      else put(t, a, dark ? night : day);
    };
    // the trains
    for (const halo of [true, false]) for (const tr of TRAINS) trace(tr, (t, a) => inked(t, a, halo));
    for (let q = 0; q <= 144; q++) for (let i = 1; i <= (q % 6 ? 1 : 3); i++) inked(Math.round(tOf(q * 10)), a1 - i, false);
    for (let t = Math.round(tOf(0)); t <= tOf(1440); t++) inked(t, a0, false), inked(t, a1, false);
    if (!g.narrow) climb((t, a) => inked(t, a, false));
    x.putImageData(img, 0, 0);
    base = { cv, c, lit, season: clock.season };
    if (!g.narrow) {
      x.fillStyle = c.ink;
      for (let q = 0; q <= 144; q++) x.fillRect(Math.round(tOf(q * 10)), A, 1, q % 6 ? 2 : 4);
    }
    legs(x, c);
  };

  /** Every pixel of a train's line. */
  const trace = ({ dep, up }, each) => {
    const { tOf, aOf, zOf } = g, a0 = Math.round(aOf(Z0)), a1 = Math.round(aOf(Z1));
    let last = null;
    for (let a = a0; a <= a1; a++) {
      const t = Math.round(tOf(dep + timeAt(clamp(zOf(a), Z0, Z1), up)));
      if (last === null || Math.abs(t - last) < 2) each(t, a);
      else for (let q = last + Math.sign(t - last); q !== t + Math.sign(t - last); q += Math.sign(t - last)) each(q, a);
      last = t;
    }
  };

  // in summer the ropes that leave the hut at ten past four: each lamp a dot, some 1200 m of height in under five hours
  const climb = (each) => {
    if (clock.season !== "summer") return;
    for (let i = 0; i < 5; i++)
      for (let m = MOMENTS[1].min + i * 9, q = 0; ; m += 9, q++) {
        const z = HUT + (m - MOMENTS[1].min - i * 9) * (4.3 - i * 0.12);
        if (z > TOP) break;
        each(Math.round(g.tOf(m)), Math.round(g.aOf(z)));
      }
  };

  /** Fills blocks on a canvas: from (t, a), w along the time, h along the height. */
  const blocks = (x) => (t, a, w, h, col) => {
    const [i, j] = g.at(t, a);
    x.fillStyle = col;
    if (g.narrow) x.fillRect(i, j, h, w);
    else x.fillRect(i, j - h + 1, w, h);
  };

  // the moments' legs and plates, the brand's own mark
  const legs = (x, c) => {
    const { tOf, aOf, narrow, A } = g, { lit } = base;
    const box = blocks(x);
    const small = (rows, i, j, col) => rows.forEach((row, v) => [...row].forEach((k, u) => k !== "." && ((x.fillStyle = k === "k" ? c.tone[0] : col), x.fillRect(i + u, j + v, 1, 1))));
    for (const it of items) {
      const to = narrow ? Math.round(it.y / S) : 0, straight = narrow && Math.abs(to - tOf(it.min)) < 4; // a bend of a few pixels is none
      const t = straight ? to : Math.round(tOf(it.min)), a0 = Math.round(aOf(Math.min(it.z, g.top))), a1 = it.level, on = Math.min(a1, A);
      const dark = lit(clamp(t, 0, g.T - 1), clamp(a0 + 8, 0, A - 1)) < FLIP, ink = dark ? c.night : c.day, gap = dark ? c.tone[0] : c.tone[3];
      box(t - 2, a0, 4, on - a0, gap);
      box(t - 1, a0, 2, on - a0, ink);
      box(t - 3, a0, 6, 1, ink);
      if (narrow) {
        // from the strip to its text it stands on the page
        box(t - 1, A, 2, 9, c.ink);
        box(Math.min(t, to) - 1, A + 7, Math.abs(to - t) + 2, 2, c.ink);
        box(to - 1, A + 7, 2, a1 - A - 7, c.ink);
        box(to - 11, a1, 22, 3, c.ink);
      } else {
        box(t - 12, a1 - 1, 24, 5, gap);
        box(t - 11, a1, 22, 3, ink);
      }
      // the hut the lamps leave, and the mouse of ten to eleven
      if (it === items[1] && !narrow) small(HOUSE, t - 12, A - 1 - a0 - 5, ink);
      if (it === items[10]) small(MOUSE, narrow ? a0 + 8 : t - 19, narrow ? t - 7 : A - 1 - a0 - 6, ink);
    }
  };

  // ── the words on the sheet
  const label = () => {
    const { tOf, aOf, A, narrow } = g, out = [];
    const put = (cls, text, left, top) => {
      const s = make("span", cls, text);
      s.style.left = `${left}px`;
      s.style.top = `${top}px`;
      out.push(s);
    };
    if (!narrow) {
      const y = (z) => (A - 1 - Math.round(aOf(z))) * S;
      for (const [text, z] of [...STOPS.map((s) => [STATIONS[s.id], s.z]), NAMES.hut, NAMES.matterhorn]) {
        put("is-name", text, g.gut, y(z) - 23);
        put("is-metres", String(z), g.x1 + 10, y(z) - 23);
      }
      for (let h = 0; h <= 24; h++) put("is-hour", String(h), Math.round(tOf(h * 60)) * S + 1, A * S + 11);
      for (const it of items) {
        it.level = Math.round(aOf(Z1)) + (it === items[3] ? 56 : 32);
        it.b.style.left = `${Math.round(tOf(it.min)) * S}px`;
        it.b.style.top = `${(A - 1 - it.level - 3) * S + 2}px`;
      }
      put("is-note", `${hhmm(FIRST[clock.season])} ${L("first light", "erstes Licht")}`, Math.round(tOf(FIRST[clock.season])) * S + 10, y(TOP) - 24);
      if (tOf(LAST[clock.season]) - tOf(FIRST[clock.season]) > 200) put("is-note is-last", `${hhmm(LAST[clock.season])} ${L("last light", "letztes Licht")}`, Math.round(tOf(LAST[clock.season])) * S - 14, y(TOP) - 24);
      put("is-rope", L(`Gondola ${hhmm(LIFT.from)} to ${hhmm(LIFT.to)}`, `Gondelbahn ${hhmm(LIFT.from)} bis ${hhmm(LIFT.to)}`), tOf(LIFT.from) * S - 14, (A + 23) * S - 11);
    } else {
      // the hours in the margin of the strip, on the tone of their minute
      const [rise, set] = sunny(Z0), tint = (m) => (m >= rise && m < set ? 3 : shade(high(m)));
      for (let h = 1; h < 24; h++) put(tint(h * 60) < FLIP ? "is-hour is-night" : "is-hour", String(h), 6, g.y0 + Math.round(tOf(h * 60)) * S);
      put("is-foot", `${STATIONS.zermatt} ${Z0} m`, Math.round(aOf(Z0)) * S, g.y0 - 48);
      put("is-end", `${STATIONS.gornergrat} ${Z1} m`, Math.round(aOf(Z1)) * S, g.y0 - 24);
      for (const it of items) {
        it.level = g.A + 11;
        it.b.style.left = it.b.style.top = "";
      }
    }
    words.replaceChildren(...out);
    const dots = !narrow && clock.season === "summer";
    key.textContent = L(
      `${UP.length} trains up, ${DOWN.length} down. It has to come out even. ${dots ? "The dots above them are climbers, who keep no timetable. " : ""}The light is that of ${date()}, height by height: it touches the summit at ${hhmm(FIRST[clock.season])} and reaches the village at ${hhmm(VILLAGE_SUN[clock.season])}.${narrow ? ` The beads along the edge are the gondola, ${hhmm(LIFT.from)} to ${hhmm(LIFT.to)}.` : ""}`,
      `${UP.length} Züge hinauf, ${DOWN.length} hinunter. Das muss aufgehen. ${dots ? "Die Punkte darüber sind Seilschaften, die haben keinen Fahrplan. " : ""}Das Licht ist das vom ${date()}, Höhe um Höhe: Um ${hhmm(FIRST[clock.season])} trifft es den Gipfel, um ${hhmm(VILLAGE_SUN[clock.season])} ist es im Dorf.${narrow ? ` Die Perlen am Rand sind die Kabinen der Gondelbahn, ${hhmm(LIFT.from)} bis ${hhmm(LIFT.to)}.` : ""}`);
  };

  // ── the playhead, and the trains on the line now
  let was = "", shown = "";
  const draw = () => {
    if (!g || !near) return;
    if (base && base.season !== clock.season) (base = null), label();
    const min = clock.min, t = Math.round(g.tOf(min)), live = trainsAt(min), k = [t, ...live.map((v) => Math.round(g.aOf(v.at)))].join();
    const text = hhmm(min);
    if (text !== shown) {
      flagTime.textContent = shown = text;
      const m = Math.floor(min);
      if (document.activeElement !== scrub) scrub.value = m;
    }
    if (k === was && base) return;
    was = k;
    if (!base) paint();
    const { aOf, A, narrow } = g, { cv, c, lit } = base;
    ctx.clearRect(0, 0, g.W, g.H);
    ctx.drawImage(cv, 0, 0);
    const box = blocks(ctx);
    // the lines of the trains that are out, twice as strong
    for (const { dep, up } of live) trace({ dep, up }, (q, a) => box(q, a, 2, 1, lit(clamp(q, 0, g.T - 1), a) < FLIP ? c.night : c.day));
    // the rope of the gondola with its cabins; they move with the clock
    const [r0, r1] = [LIFT.from, LIFT.to].map((m) => Math.round(g.tOf(m)));
    const rope = (q, d, w, h, col) => {
      const [i, j] = g.rope(q, d);
      ctx.fillStyle = col;
      if (narrow) ctx.fillRect(i - h + 1, j, h, w);
      else ctx.fillRect(i, j, w, h);
    };
    rope(r0, 0, r1 - r0, 1, c.soft);
    for (const q of [r0 - 1, r1 - 1]) rope(q, -3, 3, 8, c.ink);
    const gap = 14, open = min >= LIFT.from && min < LIFT.to;
    for (let q = r0 + 6 + (open ? Math.floor(min * 4) % gap : 0); q < r1 - 6; q += gap) rope(q, 1, 1, 1, c.soft), rope(q - 1, 2, 3, 3, c.ink);
    // the playhead
    box(t - 2, 0, 5, A, c.edge);
    box(t - 1, 0, 3, A, c.hand);
    for (const { at: z, up } of live) {
      const a = Math.round(aOf(z));
      for (const [grow, col] of [[1, c.panel], [0, c.ink]])
        for (let i = -grow; i < 5 + grow; i++) {
          const w = Math.min(9, 9 - 2 * i) + 2 * grow, d = up ? i - 2 : 2 - i;
          box(t - (w >> 1), a + d, w, 1, col);
        }
    }
    if (narrow) {
      grip.style.transform = `translate(0, ${g.y0 + t * S + 1}px)`;
      flag.style.transform = "";
    } else {
      grip.style.transform = "";
      const half = flag.offsetWidth / 2 || 38;
      flag.style.transform = `translate(${Math.round(clamp(t * S + 1, half, g.W * S - half) - half)}px, 0)`;
    }
  };

  // ── which moment is read
  const pick = (i, chosen) => {
    // the gust comes when the visitor chooses its moment, and goes with it
    if (chosen && i === WINDY) plant.set = GUST;
    else if (i !== WINDY && plant.set === GUST) plant.set = null;
    if (i === now) return;
    const old = items[now];
    now = i;
    for (const it of [old, items[i]]) {
      if (!it) continue;
      const yes = it === items[i];
      it.li.classList.toggle("is-on", yes);
      if (it.b.hasAttribute("aria-expanded")) it.b.setAttribute("aria-expanded", String(yes));
      if (yes) it.b.setAttribute("aria-current", "true");
      else it.b.removeAttribute("aria-current");
    }
  };
  const go = (i) => {
    pick((i + items.length) % items.length, true);
    const it = items[now];
    app.goTo(it.min);
    app.say(`${hhmm(it.min)}. ${it.title}. ${it.text}`);
    if (!g?.narrow) it.li.scrollIntoView({ block: "nearest" }); // in a low window the text lies below its edge
  };
  items.forEach((it, i) => it.b.addEventListener("click", () => go(i)));
  back.addEventListener("click", () => go(now - 1));
  on.addEventListener("click", () => go(now + 1));

  const set = (min) => {
    clock.set(clamp(min, 0, 1439));
    pick(passed(clock.min), true);
    say();
    app.nudge();
  };
  const say = () => scrub.setAttribute("aria-valuetext", `${hhmm(clock.min)}. ${L("Last moment", "Letzter Moment")}: ${items[passed(clock.min)].title}`);
  scrub.addEventListener("focus", () => ((scrub.value = Math.floor(clock.min)), say()));
  scrub.addEventListener("input", () => set(+scrub.value));
  scrub.addEventListener("keydown", (e) => {
    // the arrows move a minute from where the clock is now, Page up and down an hour
    const d = { PageUp: 60, PageDown: -60 }[e.key];
    if (d) {
      e.preventDefault();
      set(clock.min + d);
      scrub.value = Math.floor(clock.min);
    } else if (e.key.startsWith("Arrow")) scrub.value = Math.floor(clock.min);
  });

  // a finger that wants to scroll sets the time before the browser takes the gesture for itself: then all is put back
  let touched = null;
  scrub.addEventListener("pointerdown", () => (touched = { min: clock.min, lapse: clock.lapse, moment: now, wind: plant.set }));
  scrub.addEventListener("pointercancel", () => {
    if (!touched) return;
    clock.set(touched.min);
    clock.lapse = touched.lapse;
    pick(touched.moment);
    plant.set = touched.wind;
    scrub.value = Math.floor(clock.min);
    say();
    app.nudge();
  });

  // the strip on a narrow page: the playhead is held by its flag, so that a finger anywhere else still scrolls; a tap
  // sends the clock there
  const pointed = (e) => clamp(g.mOf((e.clientY - sheet.getBoundingClientRect().top) / S), 0, 1439);
  let held = null;
  grip.addEventListener("pointerdown", (e) => {
    if (!g?.narrow || e.button) return;
    held = clock.min - pointed(e);
    grip.setPointerCapture(e.pointerId);
  });
  grip.addEventListener("pointermove", (e) => held !== null && set(pointed(e) + held));
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) grip.addEventListener(type, () => (held = null));
  sheet.addEventListener("click", (e) => {
    if (!g?.narrow) return;
    const min = pointed(e);
    pick(passed(min), true);
    app.goTo(min, 1.2);
  });

  // ── the clock
  clock.addEventListener("tick", () => {
    if (plant.set === GUST && now === WINDY && clock.min >= LIFT.to && !clock.lapse) plant.set = null; // the gondola has closed, the gust is over
    draw();
  });
  app.addEventListener("theme", () => {
    base = null;
    draw();
  });
  new IntersectionObserver((seen) => {
    near = seen.at(-1).isIntersecting;
    if (!near) return;
    if (!clock.lapse) pick(passed(clock.min)); // nobody was reading: the text catches up with the clock
    draw();
  }, { rootMargin: "200px 0px" }).observe(el);
  pick(passed(clock.min));
  let size = "";
  const fit = () => {
    const k = [el.clientWidth, NARROW.matches, NARROW.matches ? list.offsetHeight : innerHeight].join();
    if (k === size) return;
    layout();
    size = [el.clientWidth, NARROW.matches, NARROW.matches ? list.offsetHeight : innerHeight].join();
  };
  new ResizeObserver(fit).observe(el);
  addEventListener("resize", fit);
  document.fonts?.ready.then(layout);
}
