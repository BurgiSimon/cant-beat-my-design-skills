/* The picture on the page: gets the town, keeps the clock, and tells the picture where the drone is (stops.js), what covers it, where
   words need calm water, and whether it is day or night. After every step it places the signs and moves the hand of the dial.

   It draws 15 pictures a second while the drone hovers and 20 while it flies, and none at all when nobody can see one: behind the house,
   behind the list of stops, in a tab that is not in front. Paused, it draws one for every movement of the page.

   `elfwerk:drone` {on} goes out when somebody can fly, and when that is over because the graphics chip gave up. Whoever flies takes the
   picture with take(pilot); a pilot is { busy, step(dt) -> view, drawn() }. take(null) gives it back to the page.

   Without WebGL2, or when the browser is asked to save data, there is a finished still for every stop and the same page around it.
   On this machine only, ?shot=4.5 holds the picture at that point of the flight and ?hour=night sets the light. */

import { createPicture, fetchTown } from "./picture/index.js";
import { createStills } from "./picture/stills.js";
import { startSigns } from "./signs.js";
import { startStops, follow, arrive, FAR } from "./stops.js";
import { found } from "./keep.js";
import { stillWater, waterline } from "./picture/camera.js";

const HOVERING = 15, FLYING = 20;
const NEAR = 0.04;        // of a leg: here the drone counts as arrived
const MARGIN = 6;         // pixels of calm water round words that need more than the picture has
const START = 3;          // seconds: the moment the stills show, and so the first one of the live picture
const DISSOLVE = 0.8;     // seconds, a little more than the longest one takes
const EVENING = 9;        // seconds until all lamps are lit at the last stop
const LEAST = 0.5;        // of the window: smaller the last picture does not get
const BRIDGE = 30;        // rows it comes down on the left if the last picture gets no room at all
const NO_TOWN = { fountains: [], ground: { data: new ArrayBuffer(0), stride: 0, vertices: 0, index: [] } }; // enough for the signs that know their place

const html = document.documentElement;
const query = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? new URLSearchParams(location.search) : new URLSearchParams();
const shot = query.has("shot") ? Math.min(11, Math.max(1, +query.get("shot") || 1)) : 0;

function hasWebGL2() {
  const gl = document.createElement("canvas").getContext("webgl2");
  gl?.getExtension("WEBGL_lose_context")?.loseContext();
  return !!gl;
}

export function startShow(words, dial, river) {
  const box = document.querySelector(".view"), canvas = box.querySelector("canvas"), list = document.querySelector("#stops");
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  let { grid } = river;
  if (query.has("hour")) html.dataset.theme = query.get("hour") === "night" ? "dark" : "light";

  let picture = null, live = null, stills = null, other = null, town = null, signs = null, pilot = null;
  let drone = { s: 1, v: 0 }, goal = 1, stop = 0, paused = html.hasAttribute("data-paused"), theme = html.dataset.theme;
  let frame = 0, before = 0, due = 0, clock = 1000, turning = 0, lit = false, placed = "", room = 1, tight = false;

  const frozen = () => paused || still.matches || shot > 0;
  const cuts = () => still.matches || picture !== live;
  const target = () => shot || (cuts() ? Math.round(goal) : goal);

  // ---------------------------------------------------------------- what lies over the picture

  let walls = [], banks = [], calm = [], bar = [];
  const measure = () => {
    const at = (el) => { const r = el.getBoundingClientRect(); return [r.left, r.top + scrollY, r.right, r.bottom + scrollY]; };
    const tall = grid.layout === "tall", panels = [...document.querySelectorAll(".stop")], mouth = 96;
    walls = [...document.querySelectorAll(".house, .ground, .end__foot")].map(at).map(([, t, , b]) => [t, b]);
    if (tall) walls.push(...panels.map(at).map(([, t, , b]) => [t + mouth, b - mouth]));
    walls.sort((a, b) => a[0] - b[0]);
    banks = [...panels.map((el) => at(tall ? el : el.querySelector(".river"))), ...[...document.querySelectorAll(".house, .ground")].map(at), ...river.banks()];
    bar = [...document.querySelectorAll(".bar > *")].map((el) => el.getBoundingClientRect()).filter((r) => r.width).map((r) => [r.left, r.top, r.right, r.bottom]);
    calm = [...document.querySelectorAll("[data-calm]")].map((el) => ({ el, box: at(el), stop: +el.closest("[data-stop]").dataset.stop }));
  };
  /* The links and the small print come up under the last picture. The live one makes room for them: the drone draws back until the town
     has its place above the words again. A still can only go up with the page. */
  const past = () => parseFloat(html.style.getPropertyValue("--lift")) || 0;
  const lift = () => (picture === live ? 0 : past());
  function left() {
    const top = calm.find(({ stop }) => stop === 11).box[1] - (still.matches && past() ? html.scrollHeight - innerHeight : scrollY);
    const down = grid.layout === "wide" ? BRIDGE : 0, need = (top / grid.px - 6 - down) / (grid.rows - waterline(grid, 11) - down);
    tight = need < LEAST - 0.02;
    return Math.min(1, Math.max(LEAST, need));
  }
  const onView = ([l, t, r, b], by = lift() - scrollY) => [l, t + by, r, b + by];

  /** From where to where the picture is open, from its own top; null when nothing of it is. */
  function gap() {
    let top = 0, bottom = grid.height;
    const by = lift() - scrollY;
    for (const [t, b] of walls) if (t + by <= top && b + by > top) top = b + by;
    for (const [t, b] of walls.toReversed()) if (b + by >= bottom && t + by < bottom) bottom = t + by;
    return bottom - top < 1 ? null : [top, bottom];
  }

  /* While the drone flies, only the open part is drawn. When it stands, the town is not drawn anew for every line the page moves on:
     then it stays as it is until something is missing. */
  function trim([top, bottom], flying) {
    const e = grid.height / 8, now = picture.visible;
    if (flying) picture.visible = [0, Math.floor(top / e) * e, grid.width, Math.ceil(bottom / e) * e];
    else if (now && (top < now[1] || bottom > now[3])) picture.visible = null;
  }

  // ---------------------------------------------------------------- one step

  function fly(dt) {
    const to = target();
    if (cuts() || shot) drone = { s: to, v: 0 };
    else if (Math.abs(to - drone.s) > FAR) {
      picture.cut();
      turning = DISSOLVE;
      drone = arrive(to);
    } else drone = follow(drone, to, dt);
    const goal = left(), off = goal - room;
    room = cuts() || drone.s < 10 || Math.abs(off) < 0.003 ? goal : room + off * (1 - Math.exp(-dt * 7));
    picture.room = room;
    picture.view = { s: drone.s };
  }

  function draw(dt) {
    clock += dt * 1000;
    picture.step(clock);
    turning = Math.max(0, turning - dt);
  }

  /* Words that have left their calm water, or come before it, bring their own (the style sheet draws it). */
  function float() {
    for (const { el, stop } of calm) el.toggleAttribute("data-afloat", Math.abs(drone.s - stop) > NEAR || (stop === 1 ? scrollY > 2 : tight && picture === live));
  }

  function mark() {
    const near = Math.round(drone.s), there = Math.abs(drone.s - near) <= NEAR;
    if (there && near !== stop && picture === live) picture.once("arrive");
    if (there) stop = near;
    else if (Math.abs(drone.s - stop) > 0.5) stop = 0;
    dial.point(drone.s);
    float();
    if (!signs) return;
    if (!there) {
      if (placed) signs.clear();
      placed = "";
      return;
    }
    // the hover moves the picture by whole pixels, and most steps not at all
    const { x, y } = picture.project([-124, 78, 26]), key = `${drone.s} ${x} ${y} ${scrollY} ${grid.width} ${grid.height}`;
    if (key === placed) return;
    placed = key;
    const by = lift() - scrollY, words = calm.map(({ box }) => box);
    signs.place({ s: drone.s, project: picture.project, layout: grid.layout, width: grid.width, height: grid.height, px: grid.px, cover: [...[...banks, ...words].map((b) => onView(b, by)), ...bar.map((b) => onView(b, lift()))] });
  }

  const moving = () => (pilot ? pilot.busy : drone.v !== 0 || drone.s !== target() || (drone.s > 10 && picture === live && room !== left()));

  function step(dt) {
    const at = pilot ? null : gap(), flying = moving();
    if (pilot) {
      const view = pilot.step(Math.min(dt, 0.1));
      if (pilot) picture.view = view;
    } else fly(dt);
    if (!pilot) {
      trim(at ?? [0, grid.height], flying);
      const m = MARGIN * grid.px, water = drone.s < 1.5 ? 1 : drone.s > 10.5 ? 11 : 0;
      picture.calm = [
        ...(water ? [stillWater({ ...grid, room }, water).map((v) => v * grid.px)] : []),
        ...calm.map(({ box }) => onView(box)).filter(([, t, , b]) => b > 0 && t < grid.height).map(([l, t, r, b]) => [l - m, t - m, r + m, b + m]),
      ];
    }
    draw(dt);
    // a picture that stands still has no evening in which the lamps could come on, so it goes straight to its end
    if (drone.s < 10.2) lit = false;
    else if (frozen() && !lit && drone.s > 10.97 && picture === live) {
      lit = true;
      picture.time += EVENING;
      draw(dt);
    }
    if (still.matches || shot) while (turning) draw(0.2);
    if (html.dataset.picture === "poster" && !turning) html.dataset.picture = picture === live ? "live" : "still";
    pilot ? pilot.drawn() : mark();
  }

  // ---------------------------------------------------------------- the clock

  const wanted = () => picture && !document.hidden && (pilot || (!list.open && gap()));

  function tick(now) {
    frame = 0;
    if (!wanted()) { before = 0; return; }
    if (now < due - 4) { frame = requestAnimationFrame(tick); return; } // a little early is on time
    const every = 1000 / (moving() ? FLYING : HOVERING), dt = before ? Math.min(0.15, (now - before) / 1000) : 1 / HOVERING;
    due = now - due > every ? now + every : due + every;
    before = now;
    step(dt);
    if (!frozen() || moving() || turning) frame ||= requestAnimationFrame(tick);
    else before = 0;
  }
  function wake() {
    if (!frame && wanted()) frame = requestAnimationFrame(tick);
  }

  // ---------------------------------------------------------------- the page moves

  measure();
  const stops = startStops((to) => {
    goal = to;
    if (pilot) return;
    if (!picture || !wanted()) { // nobody sees it: it is simply there
      drone = { s: Math.round(target() * 1000) / 1000, v: 0 };
      signs?.clear();
      placed = "";
      float();
      dial.point(drone.s);
    }
    wake();
  });

  const watch = new ResizeObserver(() => {
    measure();
    placed = "";
    wake();
  });
  for (const el of document.querySelectorAll("main, .end, [data-calm]")) watch.observe(el);

  for (const [name, on] of [["visibilitychange", wake], ["elfwerk:pause", ({ detail }) => { paused = detail.on; if (picture) picture.paused = frozen(); wake(); }], ["elfwerk:theme", ({ detail }) => {
    theme = detail.theme;
    if (!picture) return;
    picture.hour = theme === "dark" ? "night" : "day";
    turning = DISSOLVE;
    wake();
  }], ["elfwerk:found", () => { placed = ""; know(); wake(); }]]) document.addEventListener(name, on);
  list.addEventListener("close", wake);
  still.addEventListener("change", () => { if (picture) picture.paused = frozen(); wake(); });

  // ---------------------------------------------------------------- the picture itself

  const know = () => { if (live && town) live.fountains = new Set([...found()].map((n) => town.fountains[n - 1].id)); };

  function put(next) {
    picture = next;
    canvas.hidden = picture !== live;
    if (other) other.hidden = picture === live;
    picture.hour = theme === "dark" ? "night" : "day";
    picture.paused = frozen();
    if (picture === live) {
      know();
      if (frozen()) live.time = START;
    }
    picture.resize(grid);
    placed = "";
    turning = DISSOLVE;
    if (html.dataset.picture !== "poster") html.dataset.picture = picture === live ? "live" : "still";
    document.dispatchEvent(new CustomEvent("elfwerk:drone", { detail: { on: picture === live } }));
    wake();
  }

  function giveUp() {
    if (!stills) {
      other = document.createElement("canvas"); // one that has had WebGL cannot be drawn on by hand
      box.append(other);
      stills = createStills({ canvas: other });
      signs ??= startSigns(words, town ?? NO_TOWN);
    }
    drone = { s: Math.round(goal), v: 0 };
    put(stills);
  }

  async function begin() {
    if (navigator.connection?.saveData || !hasWebGL2()) return giveUp();
    try {
      town = await fetchTown();
      const made = await createPicture({ canvas, town, onQuality: (q) => { if (!q) giveUp(); else if (picture !== live) put(live); } });
      signs ??= startSigns(words, town);
      live = made;
      live.time = START;
      drone = goal > 1.2 && !frozen() ? arrive(goal) : { s: goal, v: 0 };
      put(live);
    } catch (error) {
      console.warn("The town stays a still picture.", error);
      giveUp();
    }
  }
  begin();

  return {
    /** The page has a new grid (river.js): the picture gets the same. */
    resize(next) {
      const same = Object.keys(next).every((name) => next[name] === grid[name]); // a phone's address bar that comes and goes changes nothing here
      grid = next;
      if (!same) picture?.resize(grid);
      measure();
      stops.measure();
      placed = "";
      wake();
    },
    take(next) {
      pilot = next;
      if (pilot) {
        signs.clear();
        placed = "";
        picture.calm = [];
        picture.visible = null;
      } else drone = { s: drone.s, v: 0 };
      wake();
    },
    wake,
    get picture() { return live; },
    get town() { return town; },
    get grid() { return grid; },
    get s() { return drone.s; },
    get still() { return still.matches; },
  };
}
