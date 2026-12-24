/* The picture on the page: gets the town, keeps the clock, and tells the picture where the drone is (stops.js), what covers it, where
   words need calm water, and whether it is day or night. After every step it places the signs and moves the hand of the dial.

   It draws 15 pictures a second while the drone hovers and 20 while it flies, and none at all when nobody can see one: behind the house,
   behind the list of stops, in a tab that is not in front. Paused, it draws one for every movement of the page.

   At the first stop the picture is a part of the page: it goes up with its words, which so stay on their water. When the drone takes off,
   a copy of the last picture stays with them (data-moored on <html> is gone then), and the live one is behind the page from there on.

   `elfwerk:drone` {on} goes out when somebody can fly, and when that is over because the graphics chip gave up. Whoever flies takes the
   picture with take(pilot); a pilot is { busy, step(dt) -> view, drawn() }. take(null) gives it back to the page.

   Without WebGL2, or when the browser is asked to save data, there is a finished still for every stop and the same page around it. The
   stills also stand in while the town is long in coming, or somebody has gone on before it is there.
   On this machine only, ?shot=4.5 holds the picture at that point of the flight and ?hour=night sets the light. */

import { createPicture, fetchTown } from "./picture/index.js";
import { createStills } from "./picture/stills.js";
import { startSigns } from "./signs.js";
import { startStops, follow, arrive, FAR } from "./stops.js";
import { found } from "./keep.js";
import { MOUTH } from "./river.js";
import { stillWater, waterline } from "./picture/camera.js";

const HOVERING = 15, FLYING = 20;
const NEAR = 0.04;        // of a leg: here the drone counts as arrived
const MARGIN = 6;         // pixels of calm water round words that need more than the picture has
const START = 3;          // seconds: the moment the stills show, and so the first one of the live picture
const DISSOLVE = 0.8;     // seconds, a little more than the longest one takes
const EVENING = 9;        // seconds until all lamps are lit at the last stop
const PATIENCE = 2.5;     // seconds for the town to come before the stills step in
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
  const copy = document.querySelector(".hero__pic canvas");
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  let { grid } = river;
  if (query.has("hour")) html.dataset.theme = query.get("hour") === "night" ? "dark" : "light";

  let picture = null, live = null, stills = null, other = null, town = null, signs = null, pilot = null;
  let drone = { s: 1, v: 0 }, goal = 1, stop = 0, paused = html.hasAttribute("data-paused"), theme = html.dataset.theme;
  let frame = 0, before = 0, due = 0, clock = 1000, turning = 0, lit = false, placed = "", room = 1, tight = false, moored = false;

  const frozen = () => paused || still.matches || shot > 0;
  const cuts = () => still.matches || picture !== live;
  // The first picture goes up with its words, and right under them the next one has to be there: that cut comes at once, all others half way.
  const whole = () => (goal > 1.01 ? Math.max(2, Math.round(goal)) : 1);
  const target = () => shot || (cuts() ? whole() : goal);

  // ---------------------------------------------------------------- what lies over the picture

  let walls = [], banks = [], calm = [], bar = [];
  const boxes = (which) => [...document.querySelectorAll(which)].map((el) => el.getBoundingClientRect()).filter((r) => r.width).map((r) => [r.left, r.top, r.right, r.bottom]);
  const measure = () => {
    const at = (el) => { const r = el.getBoundingClientRect(); return [r.left, r.top + scrollY, r.right, r.bottom + scrollY]; };
    const tall = grid.layout === "tall", panels = [...document.querySelectorAll(".stop")];
    walls = [...document.querySelectorAll(".house, .ground, .end__foot")].map(at).map(([, t, , b]) => [t, b]);
    if (tall) walls.push(...panels.map(at).map(([, t, , b]) => [t + MOUTH, b - MOUTH]));
    walls.sort((a, b) => a[0] - b[0]);
    banks = [...panels.map((el) => at(tall ? el : el.querySelector(".river"))).map(([l, t, r, b]) => (tall ? [l, t + MOUTH, r, b - MOUTH] : [l, t, r, b])), ...[...document.querySelectorAll(".house, .ground")].map(at), ...river.banks()];
    bar = boxes(".bar > *");
    calm = [...document.querySelectorAll("[data-calm]")].map((el) => {
      const headline = document.createRange();
      headline.selectNodeContents(el.querySelector("h1, h2"));
      return { el, box: at(el), end: headline.getBoundingClientRect().right, stop: +el.closest("[data-stop]").dataset.stop };
    });
  };
  /* The links and the small print come up under the last picture. The live one makes room for them: the drone draws back until the town
     has its place above the words again. A still can only go up with the page. */
  const past = () => parseFloat(html.style.getPropertyValue("--lift")) || 0;
  const lift = () => (moored ? scrollY : picture === live ? 0 : past());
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

  // ---------------------------------------------------------------- at the first stop

  function moor() {
    if (moored === (drone.s === 1)) return;
    moored = !moored;
    html.toggleAttribute("data-moored", moored);
    placed = "";
  }
  /* A finished picture lies behind the copy (style sheet). It is there while a copy would be of another light or another window. */
  const blank = () => { copy.width = copy.height = 0; };
  function takeOff() {
    blank();
    if (picture !== live || turning) return;
    picture.visible = null;
    picture.step(clock); // what is on the screen can no longer be read, so once more the same
    copy.width = canvas.width;
    copy.height = canvas.height;
    copy.style.cssText = canvas.style.cssText;
    copy.getContext("2d").drawImage(canvas, 0, 0);
  }

  // ---------------------------------------------------------------- one step

  function fly(dt) {
    const to = target();
    if (moored && to !== 1) takeOff();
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
    moor();
  }

  function draw(dt) {
    clock += dt * 1000;
    picture.step(clock);
    turning = Math.max(0, turning - dt);
  }

  /* The words of the last picture bring their own water while the drone is still on its way there, or has no more room to give, or where
     the headline runs on to the quay (the style sheet draws it). */
  function float() {
    const { el, end } = calm.find(({ stop }) => stop === 11), quay = stillWater({ ...grid, room }, 11)[2] * grid.px;
    el.toggleAttribute("data-afloat", 11 - drone.s > NEAR || (tight && picture === live) || end > quay);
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
    signs.place({ s: drone.s, project: picture.project, layout: grid.layout, width: grid.width, height: grid.height, px: grid.px, cover: [...[...banks, ...words].map((b) => onView(b, by)), ...[...bar, ...boxes(".hud > *")].map((b) => onView(b, lift()))] });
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
    if (other && picture === live && !turning) other.hidden = true;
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
    if (!picture && whole() > 1) giveUp(); // the finished picture of the first stop is no answer to other words
    if (!picture || !wanted()) { // nobody sees it: it is simply there
      drone = { s: Math.round(target() * 1000) / 1000, v: 0 };
      moor();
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
    blank();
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
    blank();
    picture = next;
    canvas.hidden = picture !== live;
    if (other && picture !== live) other.hidden = false; // the live one comes up over it, and hides it when it covers all of it (step)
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

  function hang() {
    signs?.free();
    signs = startSigns(words, town ?? NO_TOWN);
    placed = "";
    wake();
  }

  /* The stills, for good or until the live picture is there */
  function giveUp() {
    if (!stills) {
      other = document.createElement("canvas"); // one that has had WebGL cannot be drawn on by hand
      canvas.before(other);
      stills = createStills({ canvas: other });
    }
    if (!signs) hang();
    drone = { s: whole(), v: 0 };
    put(stills);
  }

  async function begin() {
    if (navigator.connection?.saveData || !hasWebGL2()) return giveUp();
    const late = setTimeout(() => picture ?? giveUp(), PATIENCE * 1000);
    try {
      const coming = fetchTown().then((it) => { town = it; hang(); return it; });
      const made = await createPicture({ canvas, town: coming, onQuality: (q) => { if (!q) giveUp(); else if (picture !== live) put(live); else wake(); } });
      live = made;
      live.time = START;
      put(live);
    } catch (error) {
      console.warn("The town stays a still picture.", error);
      giveUp();
    } finally {
      clearTimeout(late);
    }
  }
  begin();

  return {
    /** The page has a new grid (river.js): the picture gets the same. */
    resize(next) {
      const same = Object.keys(next).every((name) => next[name] === grid[name]); // a phone's address bar that comes and goes changes nothing here
      grid = next;
      if (!same) {
        blank();
        picture?.resize(grid);
      }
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
