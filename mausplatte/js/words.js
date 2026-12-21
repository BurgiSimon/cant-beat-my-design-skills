// What the desk and the picture say, in English and in German. Facts first; where there is a joke, it is a short one.

import { L } from "./lang.js";
import { hhmm, sunTimes } from "./clock.js";
import { LIFT, UP } from "./timetable.js";

/** The minute the summit gets the sun, the minute the village does, and the minute the village loses it again (all
 *  measured on the terrain model). */
export const FIRST = { spring: 365, summer: 345, autumn: 453, winter: 476 };
export const VILLAGE_SUN = { spring: 504, summer: 488, autumn: 639, winter: 666 };
export const VILLAGE_SHADE = { spring: 1086, summer: 1120, autumn: 1030, winter: 946 };

/** A line for the hour. */
export const nowText = (season, m) => {
  const f = FIRST[season], v = VILLAGE_SUN[season], lost = VILLAGE_SHADE[season], set = sunTimes(season).set;
  if (season === "summer" && m >= 240 && m < 285) return L("Lamps leave the Hörnli hut", "Lampen verlassen die Hörnlihütte");
  if (m < Math.min(f - 45, 371)) return L("The village sleeps. One of us doesn’t", "Das Dorf schläft. Jemand von uns nicht");
  if (m < Math.min(f - 45, UP[0])) return L(`The village gets up. First train at ${hhmm(UP[0])}`, `Das Dorf steht auf. Erster Zug um ${hhmm(UP[0])}`);
  if (m < f) return L("The ridge shows against the sky", "Der Grat hebt sich vom Himmel ab");
  if (m < f + 30) return L("First light on the summit", "Erstes Licht auf dem Gipfel");
  if (m < v) return L("The sun walks down the mountain", "Die Sonne kommt den Berg herunter");
  if (m < v + 40) return L("The sun has reached the village", "Die Sonne ist im Dorf angekommen");
  if (m < 690) return L("A train up every 24 minutes", "Alle 24 Minuten ein Zug bergauf");
  if (m < 790) return L("Lunch. The plant runs on", "Zmittag. Die Anlage läuft weiter");
  if (m < lost - 50) return L("Afternoon, the wind gets up", "Nachmittag, der Wind zieht an");
  if (m < lost) return L("Long shadows in the valley", "Lange Schatten im Tal");
  if (m < set - 25) return L("The sun has gone behind the ridge", "Die Sonne ist hinter dem Grat");
  if (m < set + 8) return L("Last light on the summit", "Letztes Licht auf dem Gipfel");
  if (m < set + 55) return L("Blue hour. The windows light up", "Blaue Stunde. Die Lichter gehen an");
  if (m >= 1213 && m < 1257) return L("The last train is on its way down", "Der letzte Zug ist auf Talfahrt");
  if (m >= 1370) return L("Quiet. One of us is up", "Ruhe. Jemand von uns ist wach");
  return L("Evening in the village", "Abend im Dorf");
};

/** The gondola's state in words. */
export const liftText = (plant) =>
  ({
    run: () => L(`Gondola runs, ${plant.v.toFixed(1)} m/s`, `Gondelbahn fährt, ${plant.v.toFixed(1)} m/s`),
    warn: () => L("Wind warning. Gondola slowed", "Windwarnung. Bahn fährt langsamer"),
    alarm: () => L("Wind alarm. Clearing the rope", "Windalarm. Die Bahn wird leergefahren"),
    windstop: () => (plant.calm ? L("The wind is down. A person has to start it", "Der Wind lässt nach. Starten muss ein Mensch") : L("Stopped for wind. Nobody on it", "Steht wegen Wind. Niemand mehr drin")),
    estop: () => L("Emergency stop. Release it first", "Not-Halt. Zuerst Knopf lösen"),
    held: () => L("Released. Nothing starts by itself", "Gelöst. Von selbst startet nichts"),
    closed: () => L(`Gondola closed until ${hhmm(LIFT.from)}`, `Gondelbahn geschlossen bis ${hhmm(LIFT.from)}`),
  })[plant.state]();
/** Said when somebody has just started it, before it has any speed to speak of. */
export const STARTS = L("The gondola starts", "Die Gondelbahn fährt an");

/** The emergency stop's button: what stands on it, and its whole name, which begins with that. */
export const STOP = {
  press: [L("Stop", "Halt"), L("Stop, emergency stop of the gondola", "Halt, Not-Halt der Gondelbahn")],
  release: [L("Release", "Lösen"), L("Release the emergency stop", "Lösen, Knopf des Not-Halts")],
  start: [L("Start", "Start"), L("Start the gondola", "Start, Gondelbahn anfahren")],
};

/** Names on the picture, with their height above the sea. */
export const NAMES = {
  matterhorn: ["Matterhorn", 4478],
  hut: [L("Hörnli hut", "Hörnlihütte"), 3260],
  schwarzsee: ["Schwarzsee", 2583],
  church: ["St. Mauritius"],
  barn: [L("Our barn", "Unser Stadel")],
};

const CLIMB = L("First climbed on 14 July 1865. In Zermatt it is simply “ds Hore”, the Horn.", "Erstmals bestiegen am 14. Juli 1865. In Zermatt heisst es einfach «ds Hore».");
/** What a click tells: [title, text]. */
export const TELL = {
  matterhorn: () => ["Matterhorn, 4478 m", CLIMB],
  hut: () => [L("Hörnli hut, 3260 m", "Hörnlihütte, 3260 m"), L("In summer the climbers leave here around four in the morning, lamps on.", "Im Sommer brechen hier die Seilschaften gegen vier Uhr früh auf, mit Lampe.")],
  schwarzsee: () => ["Schwarzsee, 2583 m", L("A small lake, a chapel, a lift station. Too much for one network.", "Ein kleiner See, eine Kapelle, eine Station. Zu viel für ein einziges Netz.")],
  church: () => ["St. Mauritius", L("The parish church, built in 1913. Its tower clock has run since 1925.", "Die Pfarrkirche, gebaut 1913. Ihre Turmuhr läuft seit 1925.")],
  barn: () => [L("A barn on stone plates", "Ein Stadel auf Steinplatten"), L("Rye was dried and threshed in here. The stones kept the mice out, and still do.", "Hier wurde Roggen getrocknet und gedroschen. Die Platten hielten die Mäuse fern. Tun sie heute noch.")],
  mouse: (d) => [L(`Attempt no. ${d.tries}`, `Versuch Nr. ${d.tries}`), L("Up the leg, under the stone, down again.", "Das Bein hoch, unter die Platte, wieder runter.")],
  cat: () => ["Ida", L("Intrusion detection. Paid in cream, works nights.", "Angriffserkennung. Lohn in Rahm, arbeitet nachts.")],
  goat: () => [L("Goats", "Geissen"), L("In summer a herd walks through the village in the morning and home again in the afternoon.", "Im Sommer zieht eine Herde am Morgen durchs Dorf und am Nachmittag wieder heim.")],
  snowman: () => [L("Night watch, winter", "Nachtwache, Winter"), L("Needs no updates until March.", "Braucht bis im März keine Updates.")],
  hand: () => [L("One of us", "Jemand von uns"), L("Orange jacket, tablet, own ladder. Goes away when nothing is wrong.", "Orange Jacke, Tablet, eigene Leiter. Geht wieder, wenn alles stimmt.")],
  bigtrain: () => [L("The rack railway", "Die Zahnradbahn"), L("Up to 3089 m since 1898. Three trains going down supply the power for one to two going up.", "Seit 1898 hinauf auf 3089 m. Drei Züge talwärts liefern den Strom für ein bis zwei bergwärts.")],
  train: () => [L("The rack railway", "Die Zahnradbahn"), L("33 minutes up, 44 down. Downhill is slower: that’s the brakes, and they feed the line.", "33 Minuten hinauf, 44 hinunter. Talwärts geht es langsamer: Das machen die Bremsen, und die liefern Strom ins Netz zurück.")],
  gondola: () => [L("The gondola to Furi", "Die Gondelbahn nach Furi"), L("Turn up the wind on the desk below. The gondola slows down by itself, then empties the rope.", "Drehen Sie unten am Pult den Wind auf. Die Bahn wird von selbst langsamer und fährt sich dann leer.")],
  heli: () => [L("Helicopter", "Helikopter"), L("Up here it is ambulance, crane and delivery van.", "Hier oben ist er Ambulanz, Kran und Lieferwagen.")],
  glider: () => [L("Paraglider", "Gleitschirm"), L("No network connection. Lands anyway.", "Ohne Netzverbindung. Landet trotzdem.")],
  house: () => [L("Somebody’s at home", "Jemand ist zu Hause"), L("Every house stands where it really stands, and lights its windows when it likes.", "Jedes Haus steht, wo es wirklich steht, und macht Licht, wann es will.")],
};
export const TALLY = (n) => (n === 1 ? L("1 mouse tried. 0 got in.", "1 Maus hat’s versucht. 0 kamen rein.") : L(`${n} mice tried. 0 got in.`, `${n} Mäuse haben’s versucht. 0 kamen rein.`));
