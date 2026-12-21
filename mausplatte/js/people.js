// Who has the watch: the duty board of the seven and the cat. One row for each, the 24 hours across, and a line for now,
// in Zermatt's own time and not the picture's. Whoever is on duty stands large beside it, in the one orange jacket.
//
//   ?watch=2026-12-24T03:10   the board at another day and hour, for a link
//
// The faces are at the end of the file, pixel by pixel; everything around them is painted by rules.

import { L, DE } from "./lang.js";
import { hhmm, sunTimes } from "./clock.js";
import { seasonOf } from "./scene/sun.js";
import { BAYER, hash } from "./scene/noise.js";

// ── the seven and the cat
const STAFF = [
  {
    id: "noelle", name: ["Noëlle", "Biner"], role: L("Founder", "Gründerin"),
    text: L("Founded the firm. Learned cable car mechatronics first and networks second, and still looks at the rope before the router.", "Hat die Firma gegründet. Zuerst Seilbahn-Mechatronikerin EFZ, dann Netzwerke. Schaut bis heute zuerst aufs Seil und dann auf den Router."),
    look: L("chestnut hair in a knot with one grey strand, freckles, a patterned wool jumper", "kastanienbraunes Haar im Knoten mit einer grauen Strähne, Sommersprossen, gemusterter Wollpullover"),
  },
  {
    id: "dragan", name: ["Dragan", "Ilić"], role: L("Networks", "Netze"),
    text: L("Takes networks apart, so that nothing meets that shouldn’t. Owns four label printers and trusts one.", "Nimmt Netze auseinander, damit sich nichts trifft, was sich nicht treffen soll. Besitzt vier Etikettendrucker und traut einem."),
    look: L("a full beard, dark square glasses, a cardigan, a patch cable round his neck like a tailor’s tape", "Vollbart, dunkle eckige Brille, Strickjacke, ein Patchkabel um den Hals wie ein Massband"),
  },
  {
    id: "ruth", name: ["Ruth", "Kalbermatten"], role: L("Water", "Wasser"),
    text: L("Thirty years in waterworks. Knows every valve by its sound, and tells you on the phone which one you’re standing next to.", "Dreissig Jahre Brunnenmeisterin. Kennt jeden Schieber am Klang und sagt Ihnen am Telefon, neben welchem Sie stehen."),
    look: L("white curls, blue eyes, a wide smile, dungarees over a checked shirt", "weisse Locken, blaue Augen, breites Lachen, Latzhose über kariertem Hemd"),
  },
  {
    id: "tenzin", name: ["Tenzin", "Lhamo"], role: L("Listening", "Zuhören"),
    text: L("Listens to the control networks at night, when they have the least to say and mean all of it. Taught Ida nothing.", "Hört nachts den Steuerungsnetzen zu. Dann sagen sie am wenigsten und meinen jedes Wort ernst. Hat Ida nichts beigebracht."),
    look: L("black hair, headphones with a small green light, a plum fleece", "schwarzes Haar, Kopfhörer mit grünem Lämpchen, pflaumenblaue Fleecejacke"),
  },
  {
    id: "fabrice", name: ["Fabrice", "Rey"], role: L("Power", "Strom"),
    text: L("Power for the railway and for small hydro plants. Comes up from Sion, stays over when he’s on duty, and brings apricots in July.", "Strom für die Bahn und für kleine Wasserkraftwerke. Kommt von Sitten herauf, übernachtet hier, wenn er Pikett hat, und bringt im Juli Aprikosen mit."),
    look: L("short hair going grey, thin gold glasses, a moustache, a green quilted waistcoat", "kurzes, grau werdendes Haar, dünne Goldbrille, Schnauz, grünes Steppgilet"),
  },
  {
    id: "samira", name: ["Samira", "Zumtaugwald"], role: L("The door", "Die Tür"),
    text: L("Nobody gets in from afar without her. She asks who, what for and until when, and writes it down.", "Aus der Ferne kommt niemand ohne sie hinein. Sie fragt wer, wozu und bis wann, und schreibt es auf."),
    look: L("a great head of dark curls, one eyebrow raised, a key on a chain", "eine Menge dunkler Locken, eine Augenbraue oben, ein Schlüssel an der Kette"),
  },
  {
    id: "joel", name: ["Joel", "Schnydrig"], role: L("The ladder", "Die Leiter"),
    text: L("Apprentice, third year. Holds the ladder and asks the best questions. The last one was “Why is that plugged in?”", "Lernender Automatiker EFZ, drittes Lehrjahr. Hält die Leiter und stellt die besten Fragen. Die letzte war: «Wieso ist das eingesteckt?»"),
    look: L("fair hair under the firm’s cap, freckles, a grin, a blue hoodie", "blondes Haar unter der Firmenkappe, Sommersprossen, ein Grinsen, blauer Kapuzenpulli"),
  },
  {
    id: "ida", name: ["Ida"], role: L("The cat", "Die Katze"),
    text: L("Intrusion detection. Works nights in fits and starts, and reports in person. No e-mail address.", "Angriffserkennung. Arbeitet nachts, mit Unterbrüchen, und rapportiert persönlich. Keine E-Mail-Adresse."),
    look: L("a black and white cat with green eyes and a petrol collar, not impressed", "eine schwarzweisse Katze mit grünen Augen und petrolfarbenem Halsband, unbeeindruckt"),
  },
];
const BY = Object.fromEntries(STAFF.map((p) => [p.id, p]));

// ── the plan: who takes over at 6, 12, 17 and 22, from Monday on. Nobody comes back within eleven hours.
const TURN = [360, 720, 1020, 1320], DAY = 1440, WEEK = 7 * DAY;
const PLAN = [
  ["ruth", "dragan", "samira", "tenzin"],
  ["fabrice", "ruth", "noelle", "tenzin"],
  ["ruth", "samira", "dragan", "tenzin"],
  ["noelle", "fabrice", "ruth", "tenzin"],
  ["samira", "ruth", "fabrice", "dragan"],
  ["noelle", "samira", "fabrice", "dragan"],
  ["samira", "noelle", "fabrice", "tenzin"],
];
const SHIFTS = PLAN.flatMap((day, d) => day.map((who, i) => ({ who, from: d * DAY + TURN[i], to: i < 3 ? d * DAY + TURN[i + 1] : (d + 1) * DAY + TURN[0] })));
/** Joel is there by day when Ruth is; on Thursday he is at trade school. Ida works every night. */
const SPANS = {
  ...Object.fromEntries(STAFF.map((p) => [p.id, SHIFTS.filter((s) => s.who === p.id)])),
  joel: SHIFTS.filter((s) => s.who === "ruth" && s.from % DAY < TURN[2]),
  ida: PLAN.map((_, d) => ({ from: d * DAY + TURN[3], to: (d + 1) * DAY + TURN[0] })),
};
const holds = (s, t) => (t >= s.from && t < s.to) || (t + WEEK >= s.from && t + WEEK < s.to);

/** Zermatt's wall clock: the day, its number from Monday, a number for the date, and the minute. */
const wallClock = () => {
  const ask = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)$/.exec(new URLSearchParams(location.search).get("watch") || "");
  let v = ask && ask.slice(1).map(Number);
  if (!v) {
    const f = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Zurich", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
    const p = Object.fromEntries(f.formatToParts(new Date()).map((x) => [x.type, +x.value]));
    v = [p.year, p.month, p.day, p.hour, p.minute];
  }
  const date = new Date(Date.UTC(v[0], v[1] - 1, v[2])), day = (date.getUTCDay() + 6) % 7, min = v[3] * 60 + v[4];
  return { date, day, n: Math.round(date / 864e5), min, t: day * DAY + min };
};
const say = (date, o) => new Intl.DateTimeFormat(DE ? "de-CH" : "en-GB", { ...o, timeZone: "UTC" }).format(date);

/** What the board says about somebody at this hour: whether they are on, and the line for it. */
const stateOf = (p, now) => {
  const on = SPANS[p.id].find((s) => holds(s, now.t));
  if (on) {
    const h = hhmm(on.to);
    if (p.id === "ida") return { on, text: L(`Up until ${h}, in fits and starts`, `Wach bis ${h}, mit Unterbrüchen`) };
    if (p.id === "joel") return { on, text: L(`Here until ${h}, together with Ruth`, `Da bis ${h}, zusammen mit Ruth`) };
    return { on, duty: true, text: L(`On duty until ${h}`, `Hat Pikett bis ${h}`) };
  }
  const wait = Math.min(...SPANS[p.id].map((s) => (s.from - now.t + WEEK) % WEEK)), days = Math.floor((now.min + wait) / DAY), h = hhmm(now.min + wait);
  const date = new Date(+now.date + days * 864e5), long = days === 0 ? L("today", "heute") : days === 1 ? L("tomorrow", "morgen") : say(date, { weekday: "long" });
  const short = days === 0 ? h : `${say(date, { weekday: "short" }).replace(".", "")} ${h}`;
  if (p.id === "ida") return { short, text: L(`Asleep until ${h}`, `Schläft bis ${h}`) };
  if (p.id === "joel") return { short, text: L(`Back at the ladder: ${long}, ${h}`, `Wieder an der Leiter: ${long}, ${h}`) };
  return { short, text: L(`Next on duty: ${long}, ${h}`, `Nächstes Pikett: ${long}, ${h}`) };
};

/** The bars of a day, in minutes after midnight, with the hours of the whole shift. */
const barsOf = (p, now) =>
  SPANS[p.id].flatMap((s) => [s, { from: s.from - WEEK, to: s.to - WEEK }]).filter((s) => s.to > now.day * DAY && s.from < (now.day + 1) * DAY)
    .map((s) => ({ from: Math.max(0, s.from - now.day * DAY), to: Math.min(DAY, s.to - now.day * DAY), on: holds(s, now.t) || holds(s, now.t - WEEK), text: `${hhmm(s.from).slice(0, 2)}–${hhmm(s.to).slice(0, 2)}` }))
    .sort((a, b) => a.from - b.from);

/** Ida's rounds in one night, in minutes after 22:00: other ones every night, the same for everybody. */
const rounds = (n) => {
  const out = [];
  for (let t = 6 + hash(n, 0, 3) * 30, i = 1; t < 470; i += 2) {
    const len = 9 + hash(n, i, 5) ** 2 * 50;
    out.push([t, Math.min(480, t + len)]);
    t += len + 14 + hash(n, i + 1, 7) * 62;
  }
  return out;
};

// ── painting
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const pack = ([r, g, b]) => (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
/** A colour by the lamp on the night desk: what is dark turns blue, what is light stays warm. */
const lamp = (c) => {
  const l = c.map((v) => (v / 255) ** 2.2), k = Math.min(1, (0.3 * l[0] + 0.6 * l[1] + 0.1 * l[2]) * 1.9);
  return l.map((v, i) => Math.round(255 * Math.min(1, v * ([0.4, 0.48, 0.72][i] * (1 - k) + [0.96, 0.86, 0.72][i] * k) + [0.0015, 0.002, 0.004][i]) ** 0.4545));
};
const inks = new Map();
const ink = (hex, dark) => {
  const key = hex + dark;
  if (!inks.has(key)) inks.set(key, pack(dark ? lamp(rgb(hex)) : rgb(hex)));
  return inks.get(key);
};

const FW = 56, FH = 64; // a figure
/** Lays a drawing into a figure. "." leaves what is there, "_" takes it away. */
const lay = (out, s, pal, dark, dx = 0) => {
  s.rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      const k = row[i], x = s.x + i + dx;
      if (k !== "." && x >= 0 && x < FW) out[(s.y + j) * FW + x] = k === "_" ? 0 : ink(pal[k], dark);
    }
  });
};
/** Somebody, in the jacket or not. pose: { shut } the eyes, and for Ida { look: -2 … 2, ear } */
const figure = (id, { coat = false, shut = false, look = 0, ear = false } = {}, dark = false) => {
  const a = ART[id], out = new Uint32Array(FW * FH);
  lay(out, a.body, a.pal, dark);
  if (coat) lay(out, JACKET.body, JACKET.pal, dark);
  lay(out, a.head, a.pal, dark);
  if (ear && a.ear) lay(out, a.ear, a.pal, dark);
  if (a.face) lay(out, a.face, a.pal, dark, look);
  if (shut) lay(out, a.lids, a.pal, dark, look);
  else if (a.pupils) lay(out, a.pupils, a.pal, dark, look + Math.sign(look));
  return out;
};

// What stands behind each of them, in two greys: their trade, from memory. d has { W, H, cx, put, box, ring, line }.
const BEHIND = {
  noelle: (d) => { // the big wheel in the valley station, and the rope
    const x = d.cx - 13, y = 48;
    d.ring(x, y, 31, 28, 2), d.ring(x, y, 28, 26, 1), d.ring(x, y, 6, 0, 2);
    for (let k = 0; k < 10; k++) { const a = (k / 10) * 2 * Math.PI + 0.3; d.line(x + Math.cos(a) * 6, y + Math.sin(a) * 6, x + Math.cos(a) * 27, y + Math.sin(a) * 27, 1, 2); }
    d.box(x, 17, d.W, 1, 3), d.box(x, 18, d.W, 1, 2);
  },
  dragan: (d) => { // two racks that do not touch
    for (const x0 of [d.cx - 39, d.cx + 13]) {
      d.box(x0, 17, 26, 55, 1);
      for (let y = 20; y < 70; y += 7) {
        d.box(x0 + 2, y, 22, 5, 2);
        for (let x = x0 + 4; x < x0 + 23; x += 3) d.box(x, y + 1, 2, 2, hash(x, y) > 0.3 ? 0 : 3);
      }
    }
  },
  ruth: (d) => { // a pipe, a valve with its hand wheel, a gauge
    const x = d.cx - 34;
    d.box(x, 14, 7, 58, 1), d.box(x + 1, 14, 2, 58, 0), d.box(x + 6, 14, 1, 58, 2);
    for (const y of [22, 48]) d.box(x - 2, y, 11, 4, 2), d.box(x - 2, y, 11, 1, 1);
    d.box(x + 3, 33, 2, 6, 3), d.ring(x + 3.5, 36, 8, 6, 3), d.line(x - 3, 36, x + 10, 36, 3, 1);
    d.box(d.cx + 22, 52, 40, 7, 1), d.box(d.cx + 22, 53, 40, 2, 0), d.box(d.cx + 22, 58, 40, 1, 2), d.box(d.cx + 33, 36, 2, 16, 2);
    d.ring(d.cx + 34, 30, 7, 0, 0), d.ring(d.cx + 34, 30, 8, 6.4, 2), d.line(d.cx + 34, 30, d.cx + 37, 26, 3, 1);
  },
  tenzin: (d) => { // the network as it sounds: the same beat, line after line, and once somebody knocks
    for (let r = 0; r < 6; r++) {
      const y = 23 + r * 9;
      for (let x = 0; x < d.W; x++) {
        const p = (x + r * 5) % 13, k = x - Math.floor(d.cx) - 25, odd = r === 2 && k >= 0 && k < 9, h = odd ? (k % 4 ? 0 : 6) : p === 0 ? 5 : p === 1 ? 3 : p === 6 ? 2 : 0;
        d.box(x, y - h, 1, h + 1, h ? (odd ? 3 : 2) : 1);
      }
    }
  },
  fabrice: (d) => { // a pylon and its lines
    const x = d.cx - 29, y0 = 17;
    for (const [y, w] of [[25, 9], [34, 12]]) {
      d.line(x - w, y, x + w, y, 2, 1), d.line(x - w, y, x, y - 5, 2, 1), d.line(x + w, y, x, y - 5, 2, 1);
      for (const s of [-1, 1]) {
        d.box(x + s * w, y + 1, 1, 3, 3);
        let px = x + s * w, py = y + 4;
        for (let k = 1; k <= 12; k++) { const qx = x + s * w + k * 8, qy = y + 4 + 7 * Math.sin((Math.min(1, k / 11) * Math.PI) / 1.25); d.line(px, py, qx, qy, 1, 1), (px = qx), (py = qy); }
      }
    }
    d.line(x, y0, x - 7, 72, 2, 1), d.line(x, y0, x + 7, 72, 2, 1);
    for (let y = 40; y < 72; y += 7) { const a = ((y - y0) / 55) * 7, b = ((y + 7 - y0) / 55) * 7; d.line(x - a, y, x + b, y + 7, 2, 1), d.line(x + a, y, x - b, y + 7, 2, 1); }
  },
  samira: (d) => { // the door, shut
    const x = Math.floor(d.cx - 36);
    d.box(x - 3, 15, 78, 57, 2), d.box(x, 18, 72, 54, 1);
    for (let i = 0; i < 9; i++) { d.box(x + i * 8, 18, 1, 54, 2); for (let y = 20; y < 72; y += 1) if (hash(i, y >> 2, 4) > 0.8) d.box(x + i * 8 + 3 + (i % 3), y, 1, 1, 2); }
    d.box(x, 25, 20, 3, 3), d.box(x, 60, 20, 3, 3), d.box(x + 62, 42, 7, 10, 3), d.box(x + 64, 44, 3, 3, 0), d.box(x + 65, 47, 1, 3, 0);
  },
  joel: (d) => { // the ladder
    const at = (y) => d.cx + 34 - (y - 14) * 0.16;
    for (let y = 14; y < 72; y++) d.box(at(y) - 9, y, 2, 1, 2), d.box(at(y) - 9, y, 1, 1, 3), d.box(at(y) + 7, y, 2, 1, 2);
    for (let y = 19; y < 72; y += 8) d.box(at(y) - 7, y, 14, 2, 2), d.box(at(y) - 7, y, 14, 1, 1);
    d.box(d.cx - 40, 20, 14, 18, 1), d.box(d.cx - 39, 21, 12, 16, 0), d.box(d.cx - 37, 24, 8, 1, 2), d.box(d.cx - 37, 27, 6, 1, 2), d.box(d.cx - 37, 30, 7, 1, 2); // his list of questions
  },
  ida: (d) => { // a leg of the barn, the plate on it, and the floor she guards
    const x = Math.floor(d.cx) - 35;
    d.box(0, 14, d.W, 9, 1), d.box(0, 22, d.W, 1, 2);
    for (let i = 0; i < d.W; i += 23) d.box(i + 9, 14, 1, 8, 2);
    for (const c of [x, x + 70]) d.box(c - 9, 25, 18, 4, 2), d.box(c - 8, 24, 16, 1, 1), d.box(c - 8, 29, 16, 1, 3), d.box(c - 3, 30, 6, 42, 1), d.box(c + 2, 30, 1, 42, 2);
  },
};
const TOP = 14, HIGH = 72, LEDGE = 3; // where the wall begins, how high the picture is, the desk in front

/** The wall behind somebody, W wide. tones: the wall, two greys to draw with, a dark one, the light on it, the desk's edge. */
const wall = (id, W, tones) => {
  const out = new Uint32Array(W * HIGH), t = tones.map(pack), cx = W / 2;
  const box = (x, y, w, h, c) => {
    for (let j = Math.max(TOP, Math.floor(y)); j < Math.min(HIGH, Math.floor(y) + h); j++) for (let i = Math.max(0, Math.floor(x)); i < Math.min(W, Math.floor(x) + w); i++) out[j * W + i] = t[c];
  };
  for (let y = TOP; y < HIGH; y++)
    for (let x = 0; x < W; x++) {
      const light = 0.95 - Math.hypot((x - W * 0.12) / 62, (y - 10) / 44);
      out[y * W + x] = light > BAYER[((y & 3) << 2) | (x & 3)] ? t[4] : t[0];
    }
  BEHIND[id]({
    W, H: HIGH, cx, box,
    ring: (x, y, r, q, c) => {
      for (let j = Math.floor(y - r); j <= y + r; j++) for (let i = Math.floor(x - r); i <= x + r; i++) { const d = Math.hypot(i + 0.5 - x, j + 0.5 - y); if (d < r && d >= q) box(i, j, 1, 1, c); }
    },
    line: (x0, y0, x1, y1, c, w) => {
      const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))) || 1;
      for (let k = 0; k <= n; k++) box(x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n, w, w, c);
    },
  });
  return out;
};

/** Somebody before their wall: the shadow first, then the figure, then the edge of the desk they stand at. */
const portrait = (back, fig, W, tones) => {
  const out = back.slice(), t = tones.map(pack), x0 = Math.round((W - FW) / 2), y0 = HIGH - FH;
  for (let y = 0; y < FH; y++)
    for (let x = 0; x < FW; x++)
      if (fig[y * FW + x]) {
        const i = x + x0 + 5, j = y + y0 + 4;
        if (j >= TOP && j < HIGH && i < W && ((i + j) & 1 || out[j * W + i] === t[2])) out[j * W + i] = t[3];
      }
  for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) if (fig[y * FW + x]) out[(y + y0) * W + x + x0] = fig[y * FW + x];
  for (let x = 0; x < W; x++) for (let j = 0; j < LEDGE; j++) out[(HIGH - LEDGE + j) * W + x] = t[j ? 6 : 5];
  return out;
};

// ── on the page
const make = (tag, cls, text) => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined) el.textContent = text;
  return el;
};
const put = (el, t) => el.textContent !== t && (el.textContent = t);
const PHONE = ["+41\u00a027 000 44\u00a078", "tel:+41270004478"]; // with enlarged text it may break, but only at the plain spaces

export function mount(app, root) {
  if (root.childElementCount) return;
  let now = wallClock(), chosen = null, shown = null, seen = false, narrow = false;
  const pose = Object.fromEntries(STAFF.map((p) => [p.id, {}]));
  const css = getComputedStyle(root), v = (n) => rgb(css.getPropertyValue(n).trim());
  const onDuty = () => BY[SHIFTS.find((s) => holds(s, now.t)).who];

  // the large one
  const one = make("div", "watch"), pic = make("div", "watch__pic"), cv = make("canvas"), g = cv.getContext("2d");
  const words = make("div", "watch__words"), name = make("h3"), first = make("span"), last = make("span");
  const state = make("p", "watch__state"), stateText = make("span"), text = make("p", "watch__text");
  const call = make("p", "watch__call"), whose = make("span"), tel = make("a", "", PHONE[0]);
  cv.setAttribute("role", "img");
  tel.href = PHONE[1];
  pic.append(cv);
  name.append(first, " ", last);
  state.append(make("i"), stateText);
  call.append(whose, tel);
  words.append(name, state, text, call);
  one.append(pic, words);

  // the board
  const board = make("div", "duty"), head = make("div", "duty__head"), title = make("h3"), axis = make("div", "duty__axis"), flag = make("b", "duty__now");
  axis.setAttribute("aria-hidden", "true");
  head.append(title, axis);
  const list = make("ol", "duty__rows");
  const rows = STAFF.map((p) => {
    const li = make("li"), b = make("button"), face = make("canvas"), n = make("span", "duty__name", p.name.join(" ")), r = make("span", "duty__role"), trade = make("span", "duty__trade", p.role), when = make("span", "duty__when");
    const lane = make("span", "duty__lane"), bar = make("canvas");
    b.type = "button";
    face.width = 56;
    face.height = 54;
    face.setAttribute("aria-hidden", "true");
    lane.setAttribute("aria-hidden", "true");
    when.setAttribute("aria-hidden", "true");
    r.append(make("i"), trade, make("span", "duty__on", L("on duty", "hat Pikett")), when);
    const who = make("span", "duty__who");
    who.append(n, r);
    b.append(face, who);
    lane.append(bar);
    li.append(b, lane);
    b.addEventListener("click", () => choose(p));
    list.append(li);
    return { p, li, b, face, when, lane, bar, fg: face.getContext("2d"), bg: bar.getContext("2d"), notes: [] };
  });
  board.append(head, list, make("p", "duty__foot", L("There is one phone and one jacket. At the handover, both move on.", "Es gibt ein Telefon und eine Jacke. Bei der Ablösung gehen beide weiter.")));
  root.append(one, board);

  // ── the picture of the large one
  let W = 0, tones = [], back = {}, image = null, melt = 0;
  const colours = () => {
    const dark = app.theme === "dark", well = v("--well"), panel = v("--panel"), line = v("--line"), soft = v("--soft"), inkC = v("--ink");
    tones = dark
      ? [mix(panel, line, 0.55), mix(panel, line, 0.95), mix(line, soft, 0.16), mix(panel, line, 0.1), mix(panel, line, 0.85), soft, line]
      : [well, mix(well, line, 0.42), mix(well, line, 0.85), mix(line, soft, 0.18), panel, soft, inkC];
    back = {};
  };
  const paint = (px) => {
    const d = new ImageData(new Uint8ClampedArray(px.buffer.slice(0)), W, HIGH);
    g.putImageData(d, 0, 0);
  };
  const still = () => app.paused;
  const drawBig = (change = false) => {
    if (!W || !shown) return;
    const key = shown.id, dark = app.theme === "dark";
    back[key] ??= wall(key, W, tones);
    const to = portrait(back[key], figure(key, { ...pose[key], coat: onDuty() === shown }, dark), W, tones), from = image;
    cancelAnimationFrame(melt);
    image = to;
    if (!change || still() || !seen || !from || from.length !== to.length) return paint(to);
    // from one to the next through the dither, in six steps
    const t0 = performance.now();
    let was = -1;
    const step = (t) => {
      const k = Math.min(6, Math.floor((t - t0) / 55));
      if (k !== was) {
        was = k;
        const mid = to.slice();
        if (k < 6) for (let i = 0; i < mid.length; i++) if (BAYER[((((i / W) | 0) & 3) << 2) | ((i % W) & 3)] > (k + 0.5) / 6) mid[i] = from[i];
        paint(mid);
      }
      if (k < 6) melt = requestAnimationFrame(step);
    };
    melt = requestAnimationFrame(step);
  };
  const drawFace = (r) => {
    const f = figure(r.p.id, { ...pose[r.p.id], coat: onDuty() === r.p }, app.theme === "dark");
    r.fg.putImageData(new ImageData(new Uint8ClampedArray(f.buffer), FW, FH), 0, 0);
  };
  const draw = (id) => {
    drawFace(rows.find((r) => r.p.id === id));
    if (shown?.id === id) drawBig();
  };

  // ── the lanes: two CSS pixels to one of theirs, night and day behind the bars as on the desk's strip
  const LABEL = '20px "Platte Label"';
  const drawLanes = () => {
    const dark = app.theme === "dark", { rise, set } = sunTimes(seasonOf(now.date.getUTCMonth()));
    const c = Object.fromEntries(["ink", "soft", "line", "page", "hand"].map((k) => [k, css.getPropertyValue(`--${k}`).trim()]));
    const depth = (m) => Math.max(0, Math.min(1, (m < 720 ? rise + 15 - m : m - set + 15) / 60));
    const w = rows[0].lane.clientWidth, w2 = Math.floor(w / 2);
    if (!w2) return;
    const X = (m) => Math.round((m / DAY) * w2), nx = Math.max(1, Math.min(w2 - 2, X(now.min)));
    let night = null;
    for (const r of rows) {
      const h2 = Math.floor(r.lane.clientHeight / 2), { bar, bg: b, p } = r;
      if (bar.width !== w2 || bar.height !== h2) (bar.width = w2), (bar.height = h2), (bar.style.width = `${w2 * 2}px`), (bar.style.height = `${h2 * 2}px`);
      if (!night || night.height !== h2) {
        night = make("canvas");
        night.width = w2;
        night.height = h2;
        const n = night.getContext("2d");
        n.fillStyle = dark ? "#3c4860" : "#f6f8f9";
        n.fillRect(0, 0, w2, h2);
        n.fillStyle = dark ? "#0c0f16" : "#aeb7be";
        for (let x = 0; x < w2; x++) {
          const d = depth((x / w2) * DAY);
          if (d >= 1) n.fillRect(x, 0, 1, h2);
          else if (d > 0) for (let y = 0; y < h2; y++) if (d > BAYER[((y & 3) << 2) | (x & 3)]) n.fillRect(x, y, 1, 1);
        }
        n.fillStyle = dark ? "#5f6d87" : "#8d979f";
        for (let h = 1; h < 24; h++) if (h % 6 === 0) n.fillRect(X(h * 60), 0, 1, h2);
          else n.fillRect(X(h * 60), h2 - 2, 1, 2);
      }
      b.drawImage(night, 0, 0);
      const bars = barsOf(p, now), inset = narrow ? 1 : Math.round(h2 * 0.24), notes = [];
      if (p.id === "ida") {
        const on = !!stateOf(p, now).on;
        b.fillStyle = on ? c.ink : c.soft;
        for (const [n, base] of [[now.n - 1, -120], [now.n, TURN[3]]])
          for (const [f, t] of rounds(n)) {
            const x0 = X(Math.max(0, base + f)), x1 = X(Math.min(DAY, base + t));
            if (base + t > 0 && base + f < DAY) b.fillRect(x0, inset + 2, Math.max(1, x1 - x0), h2 - inset * 2 - 4);
          }
      }
      for (const s of p.id === "ida" ? [] : bars) {
        const x0 = X(s.from), x1 = X(s.to), y1 = h2 - inset, solid = s.on && p.id !== "joel";
        b.fillStyle = solid ? c.ink : c.soft;
        if (p.id === "joel") {
          for (let y = inset; y < y1; y++) for (let x = x0; x < x1; x++) if (((x + y) & 3) < 2 || y === inset || y === y1 - 1 || x === x0 || x === x1 - 1) b.fillRect(x, y, 1, 1);
        } else b.fillRect(x0, inset, x1 - x0 - (s.to < DAY ? 1 : 0), y1 - inset);
        notes.push({ text: s.text, x0: x0 * 2, x1: x1 * 2, cls: p.id === "joel" ? "on on--joel" : solid ? "on on--now" : "on" });
      }
      if (p.id === "joel" && bars.length) notes.push({ text: L("with Ruth", "mit Ruth"), beside: true });
      const st = stateOf(p, now);
      if (!bars.length && p.id !== "ida") notes.push({ text: p.id === "joel" && now.day === 3 ? L("trade school", "Berufsschule") : st.short, free: true });
      // the line for now, over everything
      b.fillStyle = c.ink;
      b.fillRect(nx - 1, 0, 3, h2);
      b.fillStyle = c.hand;
      b.fillRect(nx, 0, 1, h2);
      // on a phone there is no room for words in the lanes: the hours stand after the name
      put(r.when, bars.length ? bars[0].text : st.short || "");
      place(r, narrow ? [] : notes, w2 * 2, nx * 2 + 1);
    }
    // hours along the top, and the time
    const px = (w2 * 2) / 24, step = px >= 34 ? 2 : px >= 13 ? 3 : 6, x = nx * 2 + 1, fw = flag.offsetWidth || 72, fx = Math.max(0, Math.min(w2 * 2 - fw, x - fw / 2));
    axis.replaceChildren(
      ...Array.from({ length: 24 / step + 1 }, (_, i) => i * step).map((h) => {
        const s = make("span", "", String(h)), at = Math.round(h * px);
        s.style.left = `${at}px`;
        if (h === 0) s.dataset.end = "a";
        if (h === 24) s.dataset.end = "z";
        const a = h === 0 ? at : h === 24 ? at - 26 : at - 13;
        s.hidden = a + 26 > fx - 2 && a < fx + fw + 2;
        return s;
      }),
      flag
    );
    put(flag, hhmm(now.min));
    flag.style.left = `${Math.round(fx)}px`;
  };
  const ruler = make("canvas").getContext("2d");
  const wide = (t) => {
    ruler.font = LABEL;
    return Math.ceil(ruler.measureText(t).width);
  };
  /** Sets the words in a lane where neither the bars nor the line for now run through them. */
  const place = (r, notes, w, x) => {
    const taken = notes.filter((n) => n.x1).map((n) => [n.x0, n.x1]), free = (a, b) => a >= 0 && b <= w && (x < a - 4 || x > b + 4);
    const clear = (a, b) => free(a, b) && !taken.some(([p, q]) => a < q && b > p);
    const els = notes.map((n) => {
      const len = wide(n.text) + (n.x1 ? 4 : 12), s = make("span", n.cls || "", n.text);
      let at;
      if (n.x1) {
        const inside = [n.x0 + 8, n.x1 - len - 6].find((a) => len + 12 <= n.x1 - n.x0 && free(a, a + len));
        at = inside ?? [n.x1 + 6, n.x0 - len - 6].find((a) => clear(a, a + len));
        if (at === undefined) return null;
        if (inside === undefined) s.className = "";
      } else if (n.beside) {
        const [p, q] = [Math.min(...taken.map((t) => t[0])), Math.max(...taken.map((t) => t[1]))];
        at = [q + 10, p - len - 10].find((a) => clear(a, a + len));
        if (at === undefined) return null;
      } else at = [8, w - len - 8].find((a) => clear(a, a + len)) ?? 8;
      taken.push([at, at + len]);
      s.style.left = `${Math.round(at)}px`;
      return s;
    });
    for (const s of r.notes) s.remove();
    r.lane.append(...(r.notes = els.filter(Boolean)));
  };

  // ── what is said
  const show = (change) => {
    const p = chosen || onDuty(), d = onDuty(), st = stateOf(p, now), other = p !== shown;
    shown = p;
    put(first, p.name[0]);
    put(last, p.name[1] || "");
    last.hidden = !p.name[1];
    state.toggleAttribute("data-hand", !!st.duty);
    state.toggleAttribute("data-on", !!st.on);
    put(stateText, st.text);
    put(text, p.text);
    put(whose, p === d ? L("The phone is in this jacket.", "Das Telefon steckt in dieser Jacke.") : L(`The phone is with ${d.name[0]} just now.`, `Das Telefon hat gerade ${d.name[0]}.`));
    cv.setAttribute("aria-label", L(`Portrait of ${p.name[0]}: ${p.look}${p === d ? "; over it the orange jacket" : ""}.`, `Porträt von ${p.name[0]}: ${p.look}${p === d ? "; darüber die orange Jacke" : ""}.`));
    put(title, `${L("Duty board", "Pikettplan")}, ${say(now.date, { weekday: "long", day: "numeric", month: "long" })}`);
    for (const r of rows) {
      const s = stateOf(r.p, now);
      r.b.setAttribute("aria-pressed", String(r.p === p));
      r.li.toggleAttribute("data-hand", !!s.duty);
      r.b.setAttribute("aria-label", `${r.p.name.join(" ")}, ${r.p.role}. ${s.text}.`);
    }
    drawBig(change && other);
  };
  const choose = (p) => {
    // whoever picks the one on duty follows the duty again
    chosen = p === onDuty() ? null : p;
    show(true);
    app.say(`${p.name.join(" ")}. ${stateText.textContent}.`);
    // on a phone the large one is above the board: go there, but only if it is out of sight
    const r = one.getBoundingClientRect(), bar = 72;
    if (r.top < bar && r.bottom - bar < innerHeight * 0.55) one.scrollIntoView({ behavior: app.reduced ? "instant" : "smooth", block: "start" });
  };

  // ── the clock: once a minute, and only while the board is on screen
  let minute = 0;
  const tick = (force = false) => {
    clearTimeout(minute);
    const was = now, d = onDuty();
    now = wallClock();
    // whoever is just reading about the last one, or about to ring, keeps them
    if (!chosen && d !== onDuty() && (one.matches(":hover") || one.contains(document.activeElement))) chosen = shown;
    if (force || was.t !== now.t || was.n !== now.n) {
      drawLanes();
      if (force || was.n !== now.n || Math.floor(was.min / 60) !== Math.floor(now.min / 60)) {
        show(true);
        if (d !== onDuty()) rows.forEach(drawFace);
      }
    }
    if (seen) minute = setTimeout(tick, 60050 - (Date.now() % 60000));
  };

  // ── they blink; Ida looks round
  const timers = new Set();
  let idle = 0;
  const play = (id, [[f, ms], ...rest]) => {
    Object.assign(pose[id], f);
    draw(id);
    if (!rest.length) return;
    const t = setTimeout(() => (timers.delete(t), play(id, rest)), ms);
    timers.add(t);
  };
  const live = () => {
    idle = setTimeout(() => {
      const p = Math.random() < 0.4 ? shown : STAFF[Math.floor(Math.random() * STAFF.length)], q = pose[p.id];
      if (!q.busy) {
        if (p.id !== "ida") play(p.id, [[{ shut: true, busy: true }, 130], [{ shut: false, busy: false }]]);
        else if (Math.random() < 0.3) play("ida", [[{ shut: true, busy: true }, 220], [{ shut: false, busy: false }]]);
        else if (Math.random() < 0.3) play("ida", [[{ ear: true, busy: true }, 160], [{ ear: false }, 120], [{ ear: true }, 110], [{ ear: false, busy: false }]]);
        else {
          const to = q.look ? 0 : Math.random() < 0.5 ? -2 : 2, mid = ((q.look || 0) + to) / 2;
          play("ida", [[{ look: mid, busy: true }, 80], [{ look: to, busy: false }]]);
        }
      }
      live();
    }, 450 + Math.random() * 1300);
  };
  const rest = () => {
    clearTimeout(idle);
    for (const t of timers) clearTimeout(t);
    timers.clear();
    for (const r of rows) if (pose[r.p.id].shut || pose[r.p.id].busy) (pose[r.p.id] = {}), draw(r.p.id);
  };
  const wake = () => {
    rest();
    if (seen && !still()) live();
  };

  const see = (on) => {
    if (on === seen) return;
    seen = on;
    if (seen) tick();
    else clearTimeout(minute);
    wake();
  };
  let near = false;
  new IntersectionObserver(([e]) => see((near = e.isIntersecting) && !document.hidden)).observe(root);
  document.addEventListener("visibilitychange", () => see(near && !document.hidden));

  // ── sizes
  const size = () => {
    const w = pic.clientWidth, k = w >= 400 && w < 480 ? 5 : 4, n = Math.min(120, Math.ceil(w / k));
    narrow = matchMedia("(max-width: 699px)").matches;
    if (n !== W || cv.dataset.k !== String(k)) {
      W = cv.width = n;
      cv.height = HIGH;
      cv.dataset.k = k;
      cv.style.width = `${n * k}px`;
      cv.style.height = `${HIGH * k}px`;
      back = {};
      image = null;
      drawBig();
    }
    drawLanes();
  };
  colours();
  show();
  rows.forEach(drawFace);
  size(); // at once, so that the section has its full height when mount() returns
  new ResizeObserver(size).observe(root);
  document.fonts?.ready.then(() => drawLanes());
  app.addEventListener("theme", () => {
    colours();
    drawBig();
    rows.forEach(drawFace);
    drawLanes();
  });
  app.addEventListener("pause", wake);
}

// ── the faces. Every letter is a colour of the palette above it; S(x, y, rows) says where on the 56 × 64 figure it goes.
// body: their own clothes. head: goes over the jacket. lids: the eyes shut.
const S = (x, y, art) => ({ x, y, rows: art.slice(1).split("\n") });

/** The orange work jacket: stand-up collar, reflective tape, the phone in the chest pocket. There is only one. */
const JACKET = {
  pal: { 1: "#7c2f12", 2: "#b04410", 3: "#df5710", 4: "#ff6a13", 5: "#ff9348", 6: "#1d2536", 7: "#2f3b52", 8: "#8f979c", 9: "#c9cfcf", 0: "#f1f3ec", A: "#11141c", B: "#3b4356", C: "#56c98a" },
  body: S(0, 42, `
..................7..................6
................7744................1166
...............77444................11166
..............775555................111166
.............4775555................3221661
............48775555................33336682
..........4480775555................33336688211
.......4455580775555................4333669822211
.....4455555580775552..............1443669832222111
....45555555580775555..............44436698332222111
...4455555555800775552............1444669983322222111
...4555555555800877555............4446689983322222111
..4455555555580084775555........4444663899833222221111
.444455555555800844775555......4444664389983A2222221111
.4444455555558008444775555....44446644389983A2222221111
444444445554480084444775555..444466443389983ABBA22211111
44444444444428008444442755421444614443389982BCAA22211111
44444444444248008444444477421466444433389983BAAA22211111
44444444444248008444444442221114444433389981111112211111
444444444424480084444444444..444444433389982333222211111
44444444424448008444444444499444444333389982333222211111
44444444424448008444444444477444444333389982222222211111`),
};

/** The seven and the cat. Ida's face moves over her head when she looks round. */
const ART = {
  noelle: {
    pal: { 2: "#9b5c4d", 3: "#c08268", 4: "#dba382", 5: "#eebe9d", 6: "#fbdbbd", a: "#2f1d1c", b: "#4b2c25", c: "#6d4030", d: "#93583c", e: "#b98058", s: "#c9c3bd", S: "#8f8580", K: "#2a1a1e", w: "#fbf6ef", W: "#d6c6c1", i: "#6f7f3f", n: "#9a4a4c", N: "#cb7b74", f: "#cf8f70", u: "#8d8478", v: "#b9ae9d", x: "#d9d0bf", y: "#efe9dc", z: "#fbf8f0", q: "#22334f", r: "#3a5276", g: "#9c2f38" },
    body: S(0, 40, `
.......................yzyzyyyyvvv
..................yyyyzyzyzyyyyxxvvuuu
..................zyzyzyzyzyyyyxyxxvvuu
.................yzyzyzyzyzyyyyxyxxvvuu
.................yzyzyzyzyzyyyyxyxxvvuu
.................uzyzyzyzyzyyyyxyxxvvuu
..................vvvvvvvvvvvvvvvvvvvuu
..................zyzyzyzyzyyyyxyxxvvuu
..............yrryyyzyzyzyyyyyyxyvxvvuuvqqu
...........zrrzzzruyzyzyzyyyyxyxxvxvvuuqvvvqq
.........yyzrrrrzyyuuyzyzyyyyxyxxvxuvuxvvqvuuuu
.......zzgzzrzrzrrzzzuuyzyyyyxyxxvvuuxxqxqqvvvuuu
.....yrrzgzzzzzzrrrryyyuuuuuyxuuuuuxxrxqqqqvvugguqq
....yzzrrzzggzzzrrrzrryryryyuuyyryyrrrrxxxxvgvvvqquu
....yyyyrrzzzzzyyyyyyrrryryyryrrrryrrrxxxvvvgvuqquuuu
..yyzzzzzzrrzzgzgzzyyryyyyrrryrrryyyyyxxxxgvvqqvvuuuuu
.yyyyyyyyyzrrryygyyyyyyyyyrryyyyyyyxxxxggvvqqqvuuuuuuuu
yyyyyzzzzzzzzrrrzzygyygyyyyyyyyyyggyggxxxqqqvvvvvvvuuuuu
yyyyyyyyyyyyyyyyrrryyyyyggyggyggyyxxxxqqqvvvvvvuuuuuuuuu
yyyyyyzzzzzzzzzyyyyrrrrryyyyyyyyyrrrrrxxxxxvvvvvvvvuuuuu
yyyyyyyyyyyyyyyyyyyyyyyyrrrrrrrrryxxxxxxxvvvvvvuuuuuuuuu
yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyxxxxxxvvvvvvvvuuuuu
yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyxxxxxxxxvvvvvvvuuuuuuuu
yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyxxxxxxxvvvvvvvvuuuuu`),
    head: S(5, 3, `
.......................cbbc
.................dddccdcbbccab
...............cddddccdbbccbacc
.............eecdedccdcccScccccc
............dedceedcssccSSccSscb
...........ddeddeesSssccSSccssbbb
..........dddecdessSsscccbbcccbbb
.........ccdeeczssSssbcc5555444bb
.........ccdeedzsSSscb655555444.b
........eccdedzzsSScc66655555444
........eccdeszsSScc666655555444
........eccdeszSScc66666555554444
.......eeccdszSSbcc66665555554444
.......ddcccszcbcc666655555554444
.......ddcccsscccc5655555555544443
.......ddccSscbcc55555555555544443
.......cdccSscccb555ccc555555cc443
.......cdccSSbcbb5cccccc5555cccc4
.......cdcSScccbb5c5555555354444c
.......ccbSSccbc55555555553533333
.......ccbSSbbbc555KKKKK6535KKKK3
.......cccSS4cccc5KwiiKw653KwiKK3
.......bccSS43c4c35WWiiW6653WiW33
..ddddccccSc4434c5553335665533343
.dddddccccSc4434c3555555566543443
ddcccccKaccc4344c53555555666434433
ccdddccKadccd44c55666f553566434433
cddcddcKbbccb44c556f6555343643243
bddccbcKbbbcc44c556665f5552222433
bddcbbabbbacayac55f55555555444433
ccdccbaabbacbvbc55553555555444433
.bbbbaaaaaabbbccc553555555444443
.bbaaaaaaa.ccccbc5555n55554444n3
..aaa.......bccb255555nnnnnnnn33
............bbbb2555555NNNNN443
.............bb2225555555544433
..............33333555553333432
...............3333355555544422
...............333333555544442
................33333225444222
..................3332222222`),
    lids: S(24, 23, `
44444....4444
KKK.K....KK
53335....433`),
  },
  dragan: {
    pal: { 2: "#8a5244", 3: "#b0745a", 4: "#cc9271", 5: "#e2ae8a", 6: "#f3caa6", a: "#1d191f", b: "#2f2728", c: "#4a3a35", d: "#6b5546", e: "#93806f", K: "#1f181c", w: "#f6efe6", W: "#c9b8b2", i: "#5c4030", h: "#ffffff", n: "#7e3a38", N: "#b56a5e", G: "#15161c", g: "#3a3d49", p: "#3a3230", q: "#54483f", r: "#756455", s: "#97836d", t: "#b9a78c", u: "#8f9296", v: "#bfc3c4", x: "#e4e6e4", y: "#f7f7f3", m: "#2e7d74", M: "#4fb0a0" },
    body: S(0, 35, `
....................3333333333333222
..................33333333333333322222
..................33333333333333322222
..................33333333333333322222
..................33333333333333322222
..................33333333333333322222
..................33333333333333322222
...................333333333333332222
...................333333333333332222
...................333333333333332222
..................q333333333333332222p
................ttq4Mm44333333333222Mmpp
..............stttqMm444333333333222Mmqppp
...........sssstttqMm4443333333332222Mmrrpppp
.........ttsstttttqMm444333333333222Mmrrrqqpppp
.......tttttttttttMm4444333333333222Mmsrrqqqqppppp
.....ssttttttsstttqMm44433333333322Mmpsrrqqqqpppppp
....ttttttttttttttqMmv443333333332vMmpsrsrrqqqqppppp
...ttttttttttttttttMmyv4333333333vggmrsrsrrrqqqpppppp
..tttttttttttssttttqMmyvv33333vvvgGGgrsrrqqqqppppppppp
..sssttttttttttstttqMmyyyvvvvvxxxvyxvrsrrrrqqqqppppppp
.ssttttttttttttttttsMmyyyyyyyxxxxvyxvrsrrrrrqqqqppppppp
sssttssttssttssttstsqMmyyyyyxxxxxyMmxrsrrqqqqqpppppppppp
sssssttssttssttssstsqMmyyyyyxxxxxyxxvrsrrrrqqqqppppppppp
sssttstttttttssttststMmyyyyyxxxxxuprursrrrrrqqqqpppppppp
sssssssssssssssssstsMmyyyyyxxxxxxxprsrsrrqqqqppppppppppp
sssssttssttssssssstsMmyyyyyxxxxxxxprsrrrrrrqqqqppppppppp
sssssssssssssssssstsMmqyyyxxxxxxxpsrsrrrrrqqqqqqpppppppp
sssssssssssssssssstsMmqyyyxxxxxxxpsrsrrrrqqqqppppppppppp`),
    head: S(13, 2, `
..........dddddddcccb
........ddddccccccbaaab
......dddccccbbbbbaaabccb
.....dddcbbbaaaaaaaabbccaa
....dddcbbaaaaaaaaabbccaaa
...dddcbaaabbbaaabbcccbaaaa
...ddcbaabbbcbbbbccccbaaaab
..ddcbbbbccccccccccbbaaaabbb
..dcbbbbccccccccccbaaaaabbba
..bbabcc666665bbbbaa44bbbaaa
..baabc6666665555555444baaaa
..caacc6666665555555444bbaaa
..cccc566666555555554444baaa
..ccdc556655555555554444bbba
..ccd55555555555555544444bbb
..ccc55555555555555544444bbb
..ccc55555555555555544444bbb
.cbdc5cbbbb555555bbbbbb44bbab
.cbdcbbbbbbb5555bbbbbbbb4bbab
.cbdcGGGGGGGG5555GGGGGGGGbbab
.ccdch555555GGGGGGh544444bbbb
.cddc5555555GG55GG5444444bbbb
.4ddG55KKKK5G5535G5KKKK44Gbb2
4455G5wiKwW5G5535GwiKwW44G3332
43ccG5533335G6535G5333344Gbb32
43ccGG55555GG6535GG44444GGab32
.4dddGGGGGGG565435GGGGGGGaaa3
.4eed55665555665435444444bba2
..eed55555555365354444443bba
..edd5555555c2332a4444443bbb
..dddc5555cccbcccaab4443bbba
..dddcceecccdddccddccaaaaaaa
..ddcceeccddccccbccccbbaaaaa
...ddeedccccccccccaabbbbaaa
...deedddddKnnnnnnnnKaaaaaa
...deddeecccNNNNNnnbaaaaaaa
...ddddedcccbNNNNnbcbaaaaaa
...ddddddcccbbbbbbdccbbaaaa
....dddeeccccbcccccccbbbaa
....dddeeccccccccccbcbbbba
.....ddddcccccccccbbcbbbb
......ccccdddccccccbbbbb
.......ccdddddddccccbbb
........cdddeeddccccbb
..........dddddccbbb
.............dccc`),
    lids: S(19, 24, `
.4444........4444
KK.KK.......KK.KK`),
  },
  ruth: {
    pal: { 2: "#9a584b", 3: "#c27f68", 4: "#dc9f82", 5: "#efbd9d", 6: "#fbd9bd", a: "#6d7280", b: "#949aa6", c: "#b9bec5", d: "#d9dcdd", e: "#f6f5f1", K: "#2e2128", w: "#fbf6ef", W: "#d3c4c2", i: "#4a86b4", n: "#a34c50", N: "#cf7a72", p: "#1f2d47", q: "#2d4263", r: "#3f5a80", s: "#577aa3", t: "#86a1bf", u: "#8f8b88", v: "#b9b5ae", x: "#dad6cc", y: "#f2eee3", g: "#a03a44", G: "#c9656a" },
    body: S(0, 35, `
......................322222222222
.....................332222222222222
....................3332222222222222
....................3332222222222222
....................3332222222222222
....................3332222222222222
....................3332222222222222
....................3332222222222222
.....................44222222222222
.....................44444433333222
....................y44444433333222v
................Gxxyyy444443333322xvvuug
.............yyGyyyyyyy4444333332yxxxxuuguu
..........tttttGyyyyyyy4444333332yyxxxvvgttttt
.........Gssssstyyyyyyyy44433333yyyyxxvvtqqpppg
.......yyGysssssyyyyyyyyy443333yyyyyyxvvqqqqppguu
.....yyyyGyssssstGuyyyyyy443333yyyyyyxutqqqqquguuuu
....yyyyyGyysssssyyuyyyyyy4333yyyyyyuuvrqqqquuguuuuu
....yyyyGyGGssssstyyuuyyyyu33uyyyyyuxxtrqqqqgguguuuuu
...yyyGGgGyyyssssstyGyuyyu....uyyuuGxtrrqqqvvugggguuu
..GGGGyyGyyyyssssssyGyyuuGG..GGuuxxGxrrrqqqvvuuguugggg
.GgyyyyyGyyyyyssssstgGGyyyGyxGxxxGGgtrrrqqvvvuuguuuuugg
yyGyyyyyGyyyyyGsssssttttttttttttttttrrrrqqvvvuuguuuuuguu
yGyyyyyGyyyyygGssedssssssrrrrrrrrrrrredrqggvvvuuguuuuugu
yGyyyyyGyyGGGGyyscbqqqqqqqqqqqqqqqqqqcbqvvgggguuguuuuugu
yGyyyyGgGGyyyGyysssssssrrrrrrrrrrrrrrrrrtvgvvvgggguuuugu
yGyGGGyGyyyyyGytssssssrrrrrrrrrrrrrrrrrqqvgvvvuugugggugu
GgGyyyyGyyyyyGysssssssrrrrrrrrrrrrrrrrrqqvgvvvuuguuuuggg
yGyyyyyGyyyyyGysssssrrrrrrrrrrrrrrrrrrrqqvgvvvuuguuuuugu`),
    head: S(11, 1, `
...............eedc
..........eeddeeedcbddcc
.........eeeeeeeddcbaddcb
........eeeedeeedccbadccba
........eeeedddddcbaadcbba
....eeeeeeeddddccbbaaccbaadcb
...eeeeedddddeedcbcdccbaaadcbb
...eeeeecccceeedceedcbaaaaccbaa
...eeeeddeedeeddceddcbddccccbaa
...eeeddeeeddddddddcbaddcccbaaa
.eedddddeeeddcceedcbbadcbaaaaaab
.eeecccdeedcbbbedcbaaaccbaaaaacba
eeeeeeeeddcbaa5ccbb55abbaadcbccbaa
eeeeeeeedbbaa555aa555aaaaddcbabbaa
eeeeeeeddb55555555555544ddcbaabaaa
.ddcceddcb54444444444444ccbbaaaaa
.edbbccccb55555555555544bbaaaaaaa
eeeeecbb55555444444433444aaabccbaa
eeeedcb55555555555555544443ccccbaa
eeedcbb55dcdd55555555ddcc43ccbbaaa
.ddccc55edd555555555544ddc33bbaaaa
..dcccc555555555555554444433daaaa
..eeecc55KKKK55555555KKKK43ddbaa
..eedcc5KwiKwK555355KwiKwK3ccbaa
..dcccc35WiiW53563535WiiW43bbaaa
...4c55533333355635533333333aaa
...4355355445555633544334433333
...4455555555556643544444433333
....45555665555666434444443323
....45555665553566324444443323
.....555555555523324444444332
......5555535555555444344333
......5555355555554444433332
......555535n55555444n433322
.......55555nnnnnnnnnn43332
........55553nwwwwwwn333322
........555555NNNNNN443322
.........5555554444443322
..........55555533443322
............5555544333
..............555443`),
    lids: S(20, 23, `
4444........4444
KK.K........KK.K
5335........4334`),
  },
  tenzin: {
    pal: { 2: "#8a5440", 3: "#b57a59", 4: "#d29a72", 5: "#e8b98f", 6: "#f7d6ae", a: "#100f16", b: "#1b1a24", c: "#2a2a38", d: "#414457", K: "#17121a", w: "#f8f1e6", W: "#cfbdb0", i: "#33221c", n: "#8c4243", N: "#bd6d62", p: "#33263f", q: "#4b3a5c", r: "#67527b", s: "#86709a", t: "#a893b8", u: "#1f5f63", v: "#36898a", x: "#62b3ae", G: "#1c1f29", g: "#39404f", h: "#6b7686", H: "#a3aeb9", m: "#4fc27a" },
    body: S(0, 33, `
.....................2222222222222
....................222222222222222
...................22222222222222222
...................22222222222222222
...................22222222222222222
...................22222222222222222
...................22222222222222222
...................22222222222222222
....................222222222222222
....................222222222222222
..................vv222222222222222.uu
................vvvvv33333333332222uuuuu
...............qvvvvv33333333332222uuuuup
..............qxxxxxx33333333332222uuuuuup
..............qxxxxxx33333333332222uuuuuup
.............qqxxxxxx33333333332222vvuuuupp
...........ssqqxxxxxx33333333332222vvvvvupppp
.........sssttqxxxxxxx333333333222vvvvvvvpqpppp
.......sssttttqqxxxxxx333333333222vvvvvvppqqppppp
.....sssstttttqqxxxxxxx3333333322vvvvvvvppqqqqppppp
....ssttsstttstqqxxxxxxx..3333..vvvvvvvpprrqqppppppp
....tttttttttsttqqxxxxxxx......vvvvvvvpprrrqqqqpppppp
..ttstttttttstttsqqxxxxxxx....vvvvvvvpprrqqqqqqppppppp
.sssssstttttssttssqqxxxxxxxssvvvvvvvpprrrqrrqqqqppppppp
ssstttsttttttsttssssqqxxxxxhhvvvvvpprrrrrrqqqqqqpppppppp
ssssttstttsttstssssssqqqxxvHHvvvppprrrrrrqqqqqqqpppppppp
ssssststttssttsssssssssqqxvhHvvppsrrrrrrrrqqqqqppppppppp
ssssstsssssttssssssssssssqsGHsprrrrssrrrqqqqqqqppppppppp
ssssssssssssssssssssssssssshhsssrrsssrrrqrqqqqpppppppppp
sssssssssssssssssssssssssssGGsrrsssrrrrqqrrqqppqpppppppp
ssssssssssssssssssssssssssshhssrrrrrrrqqqqqqpppqqppppppp`),
    head: S(9, 1, `
...............ggggggggg
............gggggggggggggg
..........hhggggcbbbbbbgggGG
.........hhhhcccccbbbbbbagGGGG
.......hhhhcbbcccccccbbbbaaGGGG
.......hhhdccbccccccccbbbbbaGGGG
......hhhdddcccccccbcccbaabbaaGGG
.....hhhddddccbbcccbbcdbaaabbaaGG
.....hhccccccbbbbbbbaadbaaabbbaGGG
....hhhbcccc555aabbaaabbbaaabbaaGG
....hhbbbcc555555bbaaaaccaaabbbaGGG
...hhhbbbcc5555555bbaaabcbaaabbaaGG
...hhhbbbc55555555555aaacbaaaaaaaGG
...hhcbbbc55555555555554bbaaaaaaaGG
...hhcbbb5555555555555544baaaaaaaGG
...hhcbbb555555555555554444aaaaaaGG
...hhbbb55555555555555554444aaaaaGG
...hhbbb555555555555555544443aaaaGG
...hhhbb555555555555555444443aaaaGG
...hhggG555bbbb5555555bbbb4443aaggg
.hhhhgGGG5bbbbbb55555bbbbbbb43agggggG
.hhhhgGGG555555555555554444443aggggGG
.hhhhgGGG533333555555533333443gggggGGG
hhhhhgGGGGKKKKK555555KKKKKKK33gggggGGG
hhhhggGGGGKwiiwK55545KwiiwK433ggggGGGG
hhhhggGGGG5WiiW5565355WiiW4433ggggGGGG
hhhgggGGGG55444556535544444433ggggGGGG
hhggggGGGG56655556654554444443gggGGGGG
.hgmgGGGGG66665555664555444443gggGGGGG
.ggggGGGG556655553564344444433aggGGGG
.ggggGGGG555555552333244444433agGGGGG
...gGGGG5555555555555444444333aaGGG
....ccbcb55555555555444444333aaabaa
....ccbcc55555355555443443333aaabaa
....ccbbcb55555n55554nn44333baaaaaa
....ccbbcba55555nnnnnn44333abaaaaaa
....cdbbcbac55555NNNN44333aabaabaaa
....cdbbcbabc555523324333aaabaabaaa
.....cbbcbabcc5555544433aaaabaabaaa
......bb.......c555444baaaaabbaaaaa
.......................aaaaaabaaaaa
..........................aaabaaaa
...........................aabaaaa
............................abaa`),
    lids: S(19, 24, `
44444......4444444
.KKKK.......KKKK.K
.3333.......3333`),
  },
  fabrice: {
    pal: { 1: "#2f1a18", 2: "#4d2c25", 3: "#6d4233", 4: "#8d5a44", 5: "#ab7559", 6: "#cc9878", a: "#1b181b", b: "#2f2b2d", c: "#4a4646", d: "#757170", e: "#a7a4a2", K: "#150e10", w: "#f4ebe0", W: "#bfa99c", i: "#2c1a14", n: "#5a2c2a", N: "#8d5148", G: "#f0e2b0", g: "#c2a266", p: "#1d3329", q: "#2c4a3b", r: "#3f6550", t: "#5a8268", u: "#83a58a", v: "#8f8a80", x: "#bdb6a8", y: "#dfd9cb", z: "#f7f3e8" },
    body: S(0, 40, `
......................zzzzzyzyyxx
..................zyzzzzzyzyzyyxyxxvvv
.................yzyzzzzzyzyzyyyyxxvvvv
.................yzzzzzzzyzyzyyyyxyxxvv
.................yzzzzzyzyzyzyyyyxyxxvv
...............tttzyzzzyzyzyyyyyyxxvxpppp
..............ttttxxxxxxxxxxxxxxxxxxxppppp
..............ttttzyzyzyzyzyyyyxyxxvvvpppp
.............tttuuzyzyzyzyzyyyyxyxxvvvppppp
...........zpuuuuuzyzyzyzyyyyyyxxvxvvrrqqqppv
.........zzzppuuuuuyzyzyzyyyyyyxxvvvvrrrqqppvvv
.......zzzzpruuuuuuyzyzyzyyyyxyvxvvyrrrrqqqppvvvv
.....zzzzzpuuupuuuuutyzyzyyyyxxvvyyrrrrrqpqqppvvvvv
....zzzzzzpttttuuuuuuuzzzyyyyxyyyttrrrrrrqqpppvvvvvv
....zzzzzptttttpuuuuuuuzzyyyyyyttttrrrrrpqqppppvvvvvv
..zzzzzzzptttrrrpuuuuuuutyyyyttttttrrrrppppppppvvvvvvv
.zzzzzzzzprrruuuuppuuuuuttyytttttttrrpprrrqppppvvvvvvvv
yyzzzzzzpuuuuuuuuttpuuutttyttttttttpprrrrrqqqqppvvvvvvvv
yzyyzzzzptttttttttttpptttttttttttpprrrrrqqqqppppvvvvvvvv
zzzzzzzpttttttttttttttppttpttttpprrrrrrrqqqqpppppvvvvvvv
yyzzzzzptttttrrrrrrrrrrtppxppppttqqqqqpppppqpppppvvvvvvv
yyyyzyyprrrrruuuuuuuuuttttpptttttttrrrrrrrqppppppvvvvvvv
yyzzzzzptuuuuuuuutttttttttxxttrrrrrrrrrrrrqqqqqppvvvvvvv
yyyyyzzpttttttttttttttttttpptrrrrrrrrrrqqqqqpppppvvvvvvv`),
    head: S(17, 4, `
.........cccccbbbb
.......cccccccccbbbb
......ddccccbcccbbbbb
.....cdddcccbbcbbbbaaa
....ccdccccbbbbbbbbbaaa
...bbcccbcbbbbbbbaabbaa
...bbbbbbbbbbbbbbaabbaaa
...b6665555bbbbaabbaaaaa
..66666655554baabbbaaaaa
.5666666655544aaaaaaaaaa
.56666665555444aaaaaaaaaa
.566666655554443aaaaaaaaa
5556665555554444aaaaaaaaa
55555555555544443eeedaaaa
55555555555544443eedddaaa
55ccc55555ccccc43eddddaa
5ccccc555cccccccceddddda
.555555555554444cedeedda
.5ggg565ggggg4443eeeeeaa
.gKKKg6g555KKgK43ee3333b
g5wKw2g555wwKwgggggg333b
g5WKW2g545WiKwg43dd3333
g55226g5455422g43dd1223
5g552g6g54544g423dd1233
55ggG566gggGG4443332233
5555125543244444333333
5555511221554444333333
555555555554444433333
.5555555554444433222b
.555ddeddcdcc43332221
.55dedddccddccc322211
.52dcc55542cbbb222111
.555KnnnnnnnnK3221111
..555NNNNNNn333231111
..55555NNN4433221111
...55552244433221111
...5eeddcc4332221111
...eeecdccb332211111
...2eccccbbb3211111
....2ccddbb32211111
......cccb`),
    lids: S(19, 23, `
333......44.4
K.K.....KK.K
555.....5443`),
  },
  samira: {
    pal: { 2: "#7b4836", 3: "#a2674a", 4: "#c08360", 5: "#d89f78", 6: "#ecbf98", a: "#16131a", b: "#251d24", c: "#3a2a2c", d: "#553b36", e: "#7a5646", K: "#17111a", w: "#f8f0e6", W: "#cdb9ae", i: "#4a2f20", n: "#8e2d3e", Q: "#561724", N: "#ad4351", O: "#cf6d72", p: "#2c1620", q: "#48202f", r: "#672f41", s: "#874356", u: "#1d222d", v: "#2f3745", x: "#454f60", y: "#64707f", z: "#8a95a2", G: "#e8c768", g: "#a88235" },
    body: S(0, 41, `
.........................ssrsrr
...................rsssssssrsrrqqpppp
..................srsssssssrsrrqrqqppp
..................sssssssssrsrrrrqqpqp
..................sssssssrsrsrrrrqqpqp
..................sssssssrsrsrrrrqqpqp
...............yyyursssssrsrsrrqrqqpquuuu
.............yyyzzursssrsrsrsrrqrqqppuvvuuu
...........yyyzzzzursrsrsrsrrrrqrqqppuxvvvuuu
.........yyyyzzzzzupsgsrsrsrrrrqqpggpuxxxvvuuuu
......yyyyyyyzzzzzzuppgrsrsrrqrqqgppuxxxxxvuuuuuuu
.....yyyyyyyyzzzzzzusspgppppppppgpqquxxxxxxvuuuuuuu
....yyyyyyyyyzzzzzzzusssgsrrrrrgrqquxxxxxxxvvuuuuuuu
...yyyyyyyyyyyzzzzzzzusssggGGrgrrquyxxxxxxvvvuuuuuuuu
..yyyyyyyyyyyyyyzzzzzussssGgrgrrqquyxxxxvvvvvuuuuuuuuu
..yyyyyyyyyyyyyyzzzzyyussrGrrgrrquyyxxxxxvvvvuuuuuuuuu
.yyyyyyyyyyyyyyzzzzyyyussrrGgrrrquyyxxxxxvvvvuuuuuuuuuu
yyyyyyyyyyyyyyyyzzyyyyyusrrGgrrruyyyxxxxvvvvvuuuuuuuuuuu
yyyyyyyyyyyyyyyyyyyyyyyyurrGggrquyyyxxvvvvvvvuuuuuuuuuuu
xyyyyyyyyyyyyyyyyyyyyyyyurrGgrruyyyxxxvvvvvvvuuuuuuuuuuu
xyyyyyyyyyyyyyyyyyyyryyyyurGgguyyyyxxvvvvvvvvuuuuuuuuuuu
xxyyyyyyyyyyyyyyyyyyrryyyurrrruyyyppxvvvvvvvvuuuuuuuuuuu
xxxyyyyyyyyyyyyyyyxxxrryyyurruyyyppxxvvvvvvvvuuuuuuuuuuu`),
    head: S(4, 0, `
......................eddd
....................eeeeddcc
.............eeddd.eeddedccca.dddbb
............eeeedddedddddcbbaddddccb
...........eeeeedcdeeeddcbbbadddcccaa
...........eeeeddccdddddccddccddccbaa
.......eeeeededddcddddddcccdccbcbbbaaacba
......eeeeeeddddcddddddddcbabbaabaaaaacbaa
.....eeeeeddddddddddcccccbaacbaaabaaaabbbaa
.....eeedddcddddddcdccccbaaacaaaccbaaabaaaa
.....eeeeddcedddddcccbbbaaaaaaaabcbaabbaaaa
.....eeeeddceddddcbcbbaaaabbaaacbbaaaaaaaaa
...eedddddcbddddccbbaaa555aaaaccbaaaaaaaaaaaa
..eeedddddcbddddedcb665555554ccbbaaaaaaaaaaaaa
..eeeeccdceeecceedcb665555554ccbaaaaaaaaaaaaaa
.deeeedccbeeedcddcbb665555554bbaaaabaaaaabaaaaa
.deeeeddceedddcbbbb55555555544aabccbaabbbbaaaaa
.deeddcddddddccbb55555555555bbbbcbbaaaabbaaaaaa
..ddddccbaddcbaa5555555555bbbbbbcbaaaaaaaaaaaa
..ddcccbbadbbbaabbbb555555bb4444bbaaaaaaaaaaaa
.eeccbbadeeedd5bbbbbbb55555544444aacbbaaaaaaaaa
.eeeeaaadeeeddcb5555bb55555544444cccbaaaaaaaaaa
eeeedddeddddccc555555555555544444cccbaaaaaaaaaaa
eeedccceeedcccc5KKKKK5553555KKKKKbbbaaaaaaaaaaaa
.dddcccdeddbbbKKwiKwK555355KwiKwKaaaaaaaaaaaaaa
.ddcbbbcccccc55K5WiiW565355WiiW4K33aaaaaaaaaaaa
..dbbbaacccbb5555333356535533334433aaaaaaaaaaa
.eebbaaacbbba5555555556535544444433aaaaaaaaaaaa
.eeeeddccbaaa5556665556543544444433aaabbbbaaaaa
.edddddcbbddd5556665556654344444433bbabaaaaaaaa
.dddddcbbceedc55555555365324444433bbbaaaaaaaaaa
..cdccbbbeeddc55555555522544444433bbaaaaaaaaaa
..cbbbbbbddddd55555555555544444333bbaaaaaaaaaa
...baaaaccccGbb555555555544344333aaagaaaaaaaa
...dddcccccGcgb5555555n55n4434333aagagaaaaaaa
....dcccdbbGbgaa55555nnnnnnn4333aaagagaaaaaa
....ccbdddaagaaa2555QQQQQQQ43332aaaagaaaaaaa
.....bbeedccbb..25555NOONNn43332..abbaaaaaa
.......cccccaa..225555NNNn433322..aaaaaaa
.......ccbbbaa...22555233243322...aaaaaaa
.......bbbaaaa...22255554443222...aaaaaaa
........bbaaa....22222554422222....aaaaa
.................22222222222222
................3333333333322222
...............333333333333222222`),
    lids: S(20, 23, `
44444.......44444
KK.K........KK.K
.5335......5334`),
  },
  joel: {
    pal: { 2: "#b8705f", 3: "#dc9a81", 4: "#f0b89b", 5: "#fbd3b6", 6: "#ffe7cf", a: "#7a4a24", b: "#a76d33", c: "#cf9546", d: "#e9bd6c", e: "#f8dc9c", K: "#3a2424", w: "#fdf9f2", W: "#d9c8c4", i: "#4c86a8", h: "#ffffff", n: "#a5484c", N: "#d98279", f: "#d88e6c", p: "#161f33", q: "#24324d", r: "#35486a", s: "#4d6489", t: "#7389aa", u: "#3c5468", v: "#55738a", x: "#7192a8", y: "#92b2c4", z: "#b6cfdb", m: "#f3f4f2", M: "#c3c8cc" },
    body: S(0, 35, `
.......................3222222222
......................332222222222
.....................33322222222222
.....................33322222222222
.....................33322222222222
.....................33322222222222
......................332222222222
......................333333333333
......................333333333333
......................444444444433
.................yyy..444444444433..uuu
...............yyyyyy.444444444433.uuuuuu
..............yyyyyyy44444444444333uuuuuuu
.............yyyyyyyy44444444444333uuuuuuuu
.............yyyyzzzz44444444444333xvvuuuuu
............uyzzzzzzzy444444444433xxxxvvvuuu
..........yyyyzzzzzzzy444444444433xxxxxxvvvuuu
.........yyyyuzzzzzzzz444444444433yxxxxxxvuuuuu
.......yyyyyzzzzzzzzzzz4444444443yyyyxxxxxvvuuuuu
......yyyyyyzzuzzzzzyyzy..4444..yyyyxxxxxuvvuuuuuu
......yyyyyyzzyuuzzzzzyyy......yyyyyxxxuuvvvuuuuuu
.....yyyyyyyyyyyzuzzzyyyyyyyyyyyyyyyxxuxvvvvuuuuuuu
...yyyyyyyyyyyyyyyuuzyymMyyyyyyymMyyuuxxvvvvuuuuuuuuu
..yyyyyyyyyyyyyyyyyyuuymMyyyyyyymMuuxxxxxvvvvuuuuuuuuu
..yyyyyyyyyyyyyyyyyyyyumMyyuuyyymMxxxxxxvvvvuuuuuuuuuu
.yyyyyyyyyyyyyyyyyyyyyymMuuyyuuumMxxxxxxvvvvvvvuuuuuuuu
yyyyyyyyyyyyyyyyyyyyyyyyMyyyyyyxMMxxxxxvvvvvvuuuuuuuuuuu
yyyyyyyyyyyyyyyyyyyyyyyhhyyyyxxxmMxxxxxxvvvvvvvuuuuuuuuu
yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyhhxxxxxxvvvvvuuuuuuuuuuu`),
    head: S(12, 1, `
...............rq
...........sssssrrrrq
........sssssmmmmmmrqppp
.......ssssmmmmmmmmmmqqpp
......ssssmmmqqqqqqmmmqqpp
.....ssssmmmmqqqqqqmmmmqqpp
....sssssmmttttttttttmmqqqpp
....ssssmmmssssssssssmmmqqpp
...sssssmmmmmmmqqmmmmmmmqqqpp
...ssssmmmmmmmmqqmmmmmmmMqqpp
..sssssmmmmmmmmqqmmmmmmmMqqppp
..sssssmmmmmmmmmmmmmmmmmMqqppp
..ssssmtttsssssssssrrrrrrMqppp
.sstttsssssssssrrrrrrrrrrqqqqpp
..sssssssssppppppppppqqqqqqqpp
..sssssppppecedcdddbbppppppppp
.ppppppddeeecedcddcbcccbcpppppp
...eedddde55ddd55cccc5bbcccbb
...eddddde55dd5555cc5544ccbbb
..eededdbbbb5555555bbbb44cbbaa
..eeeeddbbbb5555555bbbbb4cbbab
.5eeeed555555555555555444ccbab3
55eeedd5KKKK55555555KKKK4dcbbb33
53e5eddKwiiKK555555KwiiKKdcb3b23
5543ed5KwKKw55555555wKKwK4cc3233
.543ed55WiiW5565455WiiiW44cc323
.553555553335565455533344433233
.533555555555566545555444433223
.55555566f6f55566455555f4433333
..555556f6655535635555f4443333
...5555566f5f55232555f44f3333
....555555555555555544444333
......55555555555554444433
.......555355555555443433
.......5555n55555544n4433
........5555nnnnnnnn4433
.........5555wwwwwW4433
.........55555NNNN44433
..........555553354443
............55555444
.............555444`),
    lids: S(19, 23, `
.5555........4444
555555......544444
.K..KK......KK..K
.5335.......55334`),
  },
  ida: {
    pal: { a: "#0f0f15", b: "#1b1b23", c: "#2b2c37", d: "#444757", e: "#666c80", u: "#9aa0ad", v: "#c4c7cd", x: "#e4e2de", y: "#faf7f0", g: "#86ad48", j: "#bcd468", J: "#e6f0a2", K: "#0b0a10", h: "#ffffff", p: "#a8646a", P: "#d99a96", Q: "#efbfb8", q: "#7a4550", m: "#1f5f63", M: "#36898a", o: "#62b3ae", s: "#c9ced2", t: "#7c868f" },
    body: S(2, 36, `
.......................dccccb
....................ddddccccbbaa
..................ccddddccccbbbaaa
................ccdddyyyyyyxvvvbaaaa
..............cccyxxyyyyyyyxxxxvuuuaaa
.............dddyyyyyyyyyyyxxxxvvuuuaaa
...........dddddyyyyyyyyyyyyxxxvvvuuaaaa
..........ddddoooyyyyyyyyyyyxxvxxxummmaaa
.........ddddddoooyyyyyyyyyyxxvxxvmmmmaaaa
.........ddddddoooooyyyyyyyyyxxxMMmmmaaaaaa
........dddeddedyooooooyyyyyyMMMMMmubabaaaa
.......ddddeddedyyoooooMMMMMMMMMMMuubabaaaaa
......dddeeeddedyyyyoMMMMttMMMMMuvuubabaaaaa
......deeeeeddedyyyyyyyytsstxxxxuvvuaaaaaaaaa
.....cdeeeeeddeddyyyyyyytsstxxxxuvvubabbaaaaa
.....cdeeeeeddeddyyyyyyyyttxxxxxvvvubabbaaaaa
.....ceedddeeeecdyyyyyyyyyyyxxxvvvvubabaaaaaaa
....ccedddeeeedcddyyyyyyyyyyxxvvvuvbbabaaaaaaa
....ccdeddedddddddyyyyyyyyyxxxxvvuubbabaaaaaaa
...cccdeddddccdccddxyyyyxyyxxxxvvubbabbaabaaaaa
..dcccdedddcccdccddxyyyyxyyxxxxvuubbabbaabaaaaa
..dccdddddddccdccdddyyyyxyxxxxvvuubbbbbaabaaaaaa
.dccdddedddddcccccccyyyyyyxvxxvvubbbbbbaaaaaaaaaa
.dccdddedddddcccccccyyyyyxxvxvvuubbbbbaaaaaaaaaaa
ccccdddddddddcccccccyyyyyxxxxvvuuubbbbbaaaaaaaaaaa
ccccdddcdddcdddccdccyyyyyxxxxvvvuubbbbbaaaaaaaaaaa
cccddddccdccdddccdcdyyyyyxxyxvvvvubbbbbaaaaaaaaaaa
.ccddddccdccddcccdcdyyyyyxxyxvvvuubbbbbaaaaaaaaaaa`),
    head: S(12, 3, `
.d............................a
.ddd........................baa
.dddd......................bbaa
.dddd......................baaa
ddddddd..................bbbaaaa
dddPPddd................cbbqqaaa
dddPPPddcc....cdcc....cccbqqqaaa
dddPPPPdcdcccccdcccbaacbbqqqqbaa
dddPPPPcccdddcddcccbbaaaaqqqqbbb
dddPPPdddcdddcddcccbbaaaaaqqqbbb
dddPcdddddddddddcccbbbbaaaaaqbba
dddPcdddddddddddccccbbbbaaaaqbba
dddcccddddddddddccccbbcbabbaabba
ddccccddddddcdddccccbbcbabbaaaba
.dddudddddddcdcdcccbbbcbbbbauab
.cddudcdddddcdcdccbcbbbbbbbbuaa
.cddcucdccdccdcdccbcbbbbbbbuaaa
cccdducdccccccccccccccbbbbauaaaa
cccddcccccccccccccccccbbbbaaaaaa
ccdddcccccccccccccccccbbbaaaaaaa
ccddcccccccccccccccccbbcbbaaaaaa
ddddcccdddcccccbcccccbccabaaaaaa
cdddcccdddcccccbcccccbccabaaaaaa
ccdddcccddddcccccccbbbbbaaaaaaaa
ccdddcccddddccdcccbbbbbaaaabaaaa
ccdddcccdddccddcccbbbbbaaaabaaaa
ccdddcccdddccccccbbbbbbbaaabaaaa
ccddcccdddddccccbbbbbbbbbbabaaaa
.ccccccdddcdccccbbbbbbbbbbbaaaa
.ccccccddcccccccbbbbbbbbbaaaaaa
..cccdcdcccccccbbbbbbbbbaaaaaa
..cbcdcccccccccbbbcbbbbbaaaaaa
...bcdcccccccccbbbcbbbbaaaaaa
....cccccccccbcccbcbbbaaaaaa
.....ccccdcccbbccbcbbaaaaaa
......cccdcccccccbbbbaaaaa
........cccccccccbbaaaaa
..........ccccbcbbbaaa
..............bcbb`),
    face: S(5, 13, `
.......................y
......................yyy
......................yyy
......................yyy
.....................yyyy
.....................yyyy
.....................yyyy
.....................yyyyy
.....................yyyyy
............KKKK....yyyyyy...KKKK
...........KjjjjKK..yyyyyy..KjjjjKK
..........KJjjjjjgK.yyyyyy.KJjjjjjgK
..........KjjjjjjgKyyyyyyyyKjjjjjjgK
...........KgjjjgKyyyyyyyyyxKgjjjgK
............KgggKyyyyyyyyyyxxKgggK
..............yyyyyyyyyyyyxxyxxx
.............yyyyyyyyyyyyyyxyxxxx
............yyyyyyyyPPQPPpyxyxxxxx
.......x....yyyyyyyyyPPPpxyxxxxxxx.....x
..xxxxx.xxxxxxyyyyyyyyppyxyxxxxxxvxxxxx.xxxxx
xx..........yyxyuyyyyyqqyxxxxxxuvx...........xxx
............yyyyyyuyyqyyqxxxxuxvvv
......xxxxxxxxxyuyyyqyyyyqxxxxvuvxxxxxxxx
...xxx.......yyyyyyyyyyxyxxxxvvvv........xxx
..x...........yyyyyyyyyxyxxxvvuu............xx
.x.............yyyyyyyyxxxxxvuu...............x
.................yyyyyyxxvvvv
...................yyyyxvvv`),
    pupils: S(18, 23, `
KK...............KK
hK...............hK
KK...............KK
KK...............KK
KK...............KK`),
    lids: S(15, 22, `
..bbbb.............bbbb
.cbbbbbb..........cbbbbbb
cbbbbbbbb........cbbbbbbbb
cKKbbbbbb........cbbbbbbKK
.bbKKKKK..........bKKKKKb
..bbbbb............bbbbb`),
    ear: S(34, 3, `
........_
......___
.....____..a
.....___.aaaa
...___....aaa
..__.ba...ba
_...bbb.q.ba
...bbb.qq.aa
.......qq.a
.......qq.a
.......qq.a
.......q..a
.......q..a

.........b
.........b
.........b`),
  },
};
