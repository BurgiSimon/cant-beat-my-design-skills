/* At the controls. Every [data-fly] button opens the layer #flight over the live picture and the visitor flies the drone from where it
   hovers: by pointing at a place, or with keys, mouse and thumbs. drone.js holds the movement and its promise never to touch anything,
   fountains.js the game. Landing leads back to the same stop, the same line of the page and the same button.

   The layer is a modal dialog, so the page behind is out of reach by itself and keeps its place. It has a pilot (see show.js) for the
   picture's clock: every step either follows a route (`trip`) or what is held down at the moment. */

import { arrival, viewAt, axesOf, lens } from "../picture/camera.js";
import { BOUNDS, FAST, camera, field, floorAt, hop, hover, land, round, route, sight, step } from "./drone.js";
import { overview, startFountains } from "./fountains.js";

const html = document.documentElement, rad = Math.PI / 180;
const LENS = { wide: 54, tall: 78 };              // degrees, over the height of the picture
const LOOK = { mouse: 0.15, touch: 0.2 };         // degrees a pixel
const NOD = 40, NODS = 0.25;                      // degrees a second with the keys; without motion one press is so many seconds of it
const SLOP = { mouse: 6, touch: 12 };             // pixels until a tap is a drag
const TELL = 3000;                                // milliseconds a message stays
const HOME = 0.9, FAR = 150;                      // seconds the glide back takes; metres from which it does not fly there first
const LAST = { wide: [-80, -430, 180], tall: [-80, -420, 180] }, RISE = 5, BEAT = 900; // the view of all eleven, seconds to get there, a moment before
const TWELFTH = 11000;                            // milliseconds the dial has a twelfth mark

const KEYS = { KeyW: "on", ArrowUp: "on", KeyS: "back", ArrowDown: "back", KeyA: "left", KeyD: "right", ArrowLeft: "turnLeft", ArrowRight: "turnRight", KeyE: "up", KeyQ: "down", KeyR: "lookUp", KeyV: "lookDown" };

/* Safari has checkVisibility() only since 17.4 */
const visible = (el) => (el?.checkVisibility ? el.checkVisibility({ visibilityProperty: true }) : !!el?.getClientRects().length && getComputedStyle(el).visibility === "visible");

/** A stop as somebody sees it who flies by hand: the same picture, but with the place in its middle straight ahead. */
function poseAt(s, frame) {
  const view = viewAt(s, frame), { right, up, forward } = axesOf(view), x = view.shift[0] * view.T * frame.width / frame.height, y = view.shift[1] * view.T;
  const way = forward.map((v, i) => v + right[i] * x + up[i] * y);
  return { eye: view.eye, ...sight([0, 0, 0], way), fov: 2 * Math.atan(view.T / lens(90, frame)) / rad };
}

export function startFlight(show, words, dial) {
  const layer = document.querySelector("#flight"), part = (name) => layer.querySelector(`[data-${name}]`), all = part("find-all"), plate = part("find");
  const pad = part("pad"), hint = part("hint"), message = part("tell"), said = document.querySelector("[data-tries-said]");
  let ready = false, heightAt = null, hunt = null, opener = null, tries = 0, warned = false;
  let open = false, busy = "";                          // "landing" or "last" while the controls are not the visitor's
  let drone = null, trip = null, lensNow = 54;
  let zoom = null, level = null;                        // the lens and the pitch it is on the way to by itself
  let held = new Set(), fast = false, thumb = [0, 0], look = [0, 0], mouse = null;
  let still = 0, timer = 0, later = 0, twelfth = 0;     // seconds since the last picture without a route; timeouts

  layer.tabIndex = -1;

  // ---------------------------------------------------------------- the pilot

  const input = (dt = 0) => {
    const on = (a, b) => (held.has(a) ? 1 : 0) - (held.has(b) ? 1 : 0), now = [look[0], look[1] + on("lookUp", "lookDown") * NOD * dt];
    look = [0, 0];
    return { ahead: on("on", "back") - thumb[1], side: on("right", "left") + thumb[0], turn: on("turnRight", "turnLeft"), up: on("up", "down"), fast, look: now };
  };
  const lensGoal = () => zoom ?? LENS[show.grid.layout]; // a view of its own keeps its lens until somebody steers
  const steering = () => held.size > 0 || thumb[0] !== 0 || thumb[1] !== 0 || look[0] !== 0 || look[1] !== 0;

  const pilot = {
    get busy() {
      return !!trip || steering() || Math.hypot(...drone.speed) > 0.02 || Math.abs(drone.spin) > 0.5 || drone.nose > 0 || !!drone.drift || level !== null || lensNow !== lensGoal() || hunt.waiting;
    },
    step(dt) {
      if (trip) {
        const from = drone, u = Math.min(1, (trip.t += dt) / trip.route.time), p = trip.route.at(u);
        drone = { ...hover(p.eye, p.bearing, p.pitch), mark: drone.mark, speed: p.eye.map((v, i) => (v - from.eye[i]) / dt) };
        if (u === 1) {
          const { then } = trip;
          drone.speed = [0, 0, 0];
          trip = null;
          then?.();
          if (!open) return null;
        }
      } else {
        const now = input(dt);
        drone = busy ? step(drone, { ahead: 0, side: 0, up: 0, turn: 0 }, dt, heightAt) : step(drone, now, dt, heightAt);
        if (now.look[1]) level = null;
        report(drone);
      }
      if (level !== null) {
        const off = level - drone.pitch;
        drone.pitch += off * (1 - Math.exp(-dt / 0.4));
        if (Math.abs(off) < 0.3) level = null;
      }
      const away = lensGoal() - lensNow;
      lensNow = Math.abs(away) < 0.2 ? lensGoal() : lensNow + away * (1 - Math.exp(-dt / 0.35));
      still = trip ? 0 : dt;
      return { ...camera(drone), fov: lensNow };
    },
    drawn() {
      hunt.look(still, camera(drone), !trip && !busy);
      if (mouse) {
        // the pointer says what a click would do
        if (hunt.under(...mouse)) layer.dataset.aim = "sign";
        else if (!busy && show.picture.pick(...mouse)) layer.dataset.aim = "place";
        else delete layer.dataset.aim;
        mouse = null;
      }
      // the hand of the dial shows the way to the next fountain: up is straight on
      const way = round(drone.bearing, sight(drone.eye, hunt.place(hunt.next(drone.eye))).bearing);
      dial.point(((way + 360) % 360) / 360 * 11 || 11);
    },
  };

  const inside = ([x, y]) => x > BOUNDS.x[0] && x < BOUNDS.x[1] && y > BOUNDS.y[0] && y < BOUNDS.y[1];

  // ---------------------------------------------------------------- what it says

  function tell(text, brake = false) {
    clearTimeout(timer);
    part("tell-text").textContent = text;
    part("tell-brake").hidden = !brake;
    message.hidden = false;
    timer = setTimeout(() => { message.hidden = true; }, TELL);
  }
  function report({ tried, edge }) {
    if (tried) {
      tries++;
      part("tries").textContent = tries;
      if (said) said.textContent = words.flight.tries.replace("{n}", tries);
      tell(words.flight[`brake${tries}`] ?? words.flight.brake, true);
      held.clear(); // whoever wants to go there again presses again
      show.picture.once("pigeons");
    }
    if (edge && !warned) {
      warned = true;
      tell(words.flight.edge);
    }
  }

  // ---------------------------------------------------------------- to a place

  /** Off on a route. Without motion the drone is simply there. */
  function go(to, options, then, fov = null) {
    level = null;
    zoom = fov;
    hint.hidden = true;
    const way = route(drone, to, heightAt, options);
    if (show.still) {
      const p = way.at(1);
      drone = { ...hover(p.eye, p.bearing, p.pitch), mark: drone.mark };
      if (fov) lensNow = fov;
      then?.();
    } else trip = { route: way, t: 0, then };
    show.wake();
  }
  function flyTo(place) {
    const at = [Math.min(BOUNDS.x[1], Math.max(BOUNDS.x[0], place[0])), Math.min(BOUNDS.y[1], Math.max(BOUNDS.y[0], place[1])), place[2]];
    hunt.close();
    go(land(at, drone, heightAt), {});
    if (!inside(place)) report({ edge: true });
  }
  /** To a fountain, and a little past it with the look, so that it stands beside its plate, or on a phone over it and under the counters. */
  function visit(no) {
    if (busy || trip?.no === no) return;
    hunt.close();
    const { grid } = show, T = lens(LENS[grid.layout], grid), wide = grid.layout === "wide";
    const aside = wide ? [Math.atan(Math.min(0.5, 440 / grid.width) * T * grid.width / grid.height) / rad, 0] : [0, -Math.atan(0.3 * T) / rad];
    go(arrival(no, hunt.place(no)), { aside }, () => hunt.find(no));
    if (trip) trip.no = no;
  }
  /** To the next one, unless it is on the way there already: the nearest would be another one by now. */
  function onward() {
    if (!trip?.no) visit(hunt.next(drone.eye));
  }
  function point(x, y) {
    if (busy) return;
    const no = hunt.under(x, y);
    if (no) return visit(no);
    const at = show.picture.pick(x, y);
    if (at) flyTo(at);
  }

  /** All eleven are found: the drone rises by itself until it has all of them in sight. */
  function last() {
    busy = "last";
    letGo();
    clearTimeout(later);
    later = setTimeout(() => {
      const { grid } = show, { layout, width, height } = grid;
      // on a wide screen the plate stands at the lower left: the town finds room beside it or over it, whichever shows more of it; on an
      // upright one it lies between that plate and those at the top, with the signs of the far fountains under them
      const rooms = layout === "wide" ? [[-1 + 2 * 480 / width, -0.72, 0.93, 0.68], [-0.88, -1 + 2 * 320 / height, 0.88, 0.68]] : [[-0.86, -1 + 2 * 240 / height, 0.86, 1 - 2 * 190 / height]];
      const { fov, ...view } = rooms.map((room) => overview(hunt.places, LAST[layout], grid, room)).sort((a, b) => a.fov - b.fov)[0];
      go(view, { time: RISE }, () => {
        busy = "";
        level = null;
        show.picture.once("eleven");
        hunt.jump();
        dial.twelve(true);
        clearTimeout(twelfth);
        twelfth = setTimeout(() => dial.twelve(false), TWELFTH);
        all.hidden = false;
        all.focus();
      }, fov);
    }, show.still ? 0 : BEAT);
  }

  // ---------------------------------------------------------------- hands

  function letGo() {
    held.clear();
    thumb = [0, 0];
    look = [0, 0];
    fast = false;
    pad.style.removeProperty("--x");
    pad.style.removeProperty("--y");
  }
  /** Somebody takes over from a route: the drone goes on at the pace of a drone. */
  function takeOver() {
    hint.hidden = true;
    zoom = null;
    if (!trip) return;
    trip = null;
    const pace = Math.hypot(...drone.speed);
    if (pace > FAST) drone.speed = drone.speed.map((v) => v * FAST / pace);
  }
  function hold(name, on) {
    if (busy) return;
    if (!on) held.delete(name);
    else if (show.still) {
      held = new Set([name]);
      const now = input(NODS);
      held.clear();
      takeOver();
      if (now.up || now.ahead || now.side || now.turn || now.look[1]) drone = hop(drone, now, heightAt);
      report(drone);
    } else {
      takeOver();
      held.add(name);
    }
    show.wake();
  }

  layer.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      e.preventDefault(); // else the browser closes the layer by itself
      if (!e.repeat) back();
      return;
    }
    if (e.key === "Meta") letGo(); // a Mac does not tell which keys are let go while this one is down
    if (e.ctrlKey || e.metaKey || e.altKey || busy) return;
    if (e.key.startsWith("Arrow") && e.target.closest("[data-find]")) return; // they scroll its text
    fast = e.shiftKey;
    if (KEYS[e.code]) {
      e.preventDefault();
      if (!e.repeat || show.still) hold(KEYS[e.code], true);
    } else if (e.code === "KeyF" && !e.repeat) onward();
    else if (e.key === "Enter" && e.target === layer) reading() ? shut() : point(show.grid.width / 2, innerHeight / 2);
    else return;
    layer.toggleAttribute("data-keys", true); // the place Enter means is marked
  });
  layer.addEventListener("keyup", (e) => {
    fast = e.shiftKey;
    if (KEYS[e.code]) hold(KEYS[e.code], false);
  });
  addEventListener("blur", letGo);

  // one finger or the mouse on the open picture: a tap is a place, a drag looks round
  let drag = null;
  layer.addEventListener("pointerdown", (e) => {
    if (e.button || drag || e.target.closest("button, .plate, [data-pad]")) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, kind: e.pointerType === "mouse" ? "mouse" : "touch", far: false };
    layer.setPointerCapture(e.pointerId);
  });
  layer.addEventListener("pointermove", (e) => {
    if (e.pointerType === "mouse" && !e.buttons) {
      mouse = [e.clientX, e.clientY];
      layer.removeAttribute("data-keys");
      show.wake();
    }
    if (e.pointerId !== drag?.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.far && Math.hypot(dx, dy) < SLOP[drag.kind]) return;
    if (!drag.far) takeOver();
    Object.assign(drag, { far: true, x: e.clientX, y: e.clientY });
    if (busy) return;
    look = [look[0] - dx * LOOK[drag.kind], look[1] + dy * LOOK[drag.kind]];
    if (show.still) drone = step(drone, input(), 0, heightAt);
    show.wake();
  });
  const lifted = (e) => {
    if (e.pointerId !== drag?.id) return;
    if (e.type === "pointerup" && !drag.far) point(e.clientX, e.clientY);
    drag = null;
  };
  layer.addEventListener("pointerup", lifted);
  layer.addEventListener("pointercancel", lifted);

  // the thumbs
  const push = (e) => {
    if (e.type === "pointerdown") pad.setPointerCapture(e.pointerId);
    else if (!pad.hasPointerCapture(e.pointerId)) return;
    const r = pad.getBoundingClientRect(), reach = r.width * 0.27, x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2, l = Math.max(reach, Math.hypot(x, y));
    const px = show.grid.px, snap = (v) => `${Math.round(v / l * reach / px) * px}px`;
    if (busy) return;
    takeOver();
    if (show.still) { // one push, one step
      if (e.type !== "pointerdown") return;
      return hold(Math.abs(x) > Math.abs(y) ? (x > 0 ? "right" : "left") : y > 0 ? "back" : "on", true);
    }
    thumb = [x / l, y / l].map((v) => (Math.abs(v) < 0.12 ? 0 : v));
    pad.style.setProperty("--x", snap(x));
    pad.style.setProperty("--y", snap(y));
    show.wake();
  };
  const release = () => {
    thumb = [0, 0];
    pad.style.removeProperty("--x");
    pad.style.removeProperty("--y");
  };
  pad.addEventListener("pointerdown", push);
  pad.addEventListener("pointermove", push);
  for (const name of ["pointerup", "pointercancel"]) pad.addEventListener(name, release);
  for (const name of ["up", "down"]) {
    const button = part(name);
    button.addEventListener("pointerdown", (e) => {
      button.setPointerCapture(e.pointerId);
      hold(name, true);
    });
    for (const end of ["pointerup", "pointercancel"]) button.addEventListener(end, () => hold(name, false));
    button.addEventListener("click", (e) => { // without a finger: half a second of it
      if (e.detail) return;
      hold(name, true);
      setTimeout(() => hold(name, false), 500);
    });
  }
  layer.addEventListener("contextmenu", (e) => { if (drag || e.target.closest(".flight__touch, [data-pad]")) e.preventDefault(); });
  layer.addEventListener("click", ({ target }) => {
    const button = target.closest("button");
    if (!button) return;
    if (button.matches("[data-land]")) leave();
    else if (button.matches("[data-next]")) onward();
    else if (button.matches("[data-fly-on]")) shut();
  });

  // ---------------------------------------------------------------- in and out

  function takeOff(button) {
    if (!ready || open) return;
    const { grid } = show, { fov, ...pose } = poseAt(show.s, show.picture.frame), no = +button.dataset.fly;
    // from the list of stops, which closes now, the way back leads to what opened it
    const within = button.closest("dialog");
    opener = within ? [...document.querySelectorAll("[data-list]")].find(visible) : button;
    within?.close();
    heightAt ??= field(show.town);
    hunt ??= startFountains({ show, words, layer, heightAt, last });
    drone = hover(pose.eye, pose.bearing, pose.pitch);
    drone.eye[2] = Math.max(drone.eye[2], floorAt(drone.eye[0], drone.eye[1], heightAt));
    lensNow = fov;
    // from a stop that looks far down, the horizon comes into the picture
    level = Math.min(-6, Math.max(-14, pose.pitch));
    open = true;
    busy = "";
    trip = null;
    hunt.tally();
    html.toggleAttribute("data-flying", true);
    layer.removeAttribute("data-leaving");
    layer.showModal();
    layer.focus();
    show.take(pilot);
    document.dispatchEvent(new CustomEvent("elfwerk:fly", { detail: { on: true } }));
    if (show.still) {
      lensNow = LENS[grid.layout];
      drone.pitch = level;
      level = null;
    }
    if (no) visit(no);
  }

  const reading = () => !plate.hidden || !all.hidden;
  /** Escape: first the plate, then the ground. */
  function back() {
    if (reading()) shut();
    else leave();
  }
  function shut() {
    if (all.contains(document.activeElement)) layer.focus();
    all.hidden = true;
    hunt.close();
    show.wake();
  }
  function leave() {
    if (busy === "landing") return done(); // twice means at once
    clearTimeout(later);
    shut();
    letGo();
    busy = "landing";
    trip = null;
    layer.toggleAttribute("data-leaving", true);
    message.hidden = true;
    const { fov, ...pose } = poseAt(show.s, show.picture.frame);
    if (Math.hypot(...pose.eye.map((v, i) => v - drone.eye[i])) > FAR && !show.still) {
      const { forward } = axesOf(pose), [x, y, z] = pose.eye.map((v, i) => v - forward[i] * 16);
      show.picture.cut();
      drone = hover([x, y, Math.max(z + 3, floorAt(x, y, heightAt))], pose.bearing, pose.pitch);
      lensNow = fov;
    }
    const far = Math.hypot(...pose.eye.map((v, i) => v - drone.eye[i]));
    go(pose, { time: Math.min(1.6, HOME + far / 200) }, done, fov);
  }
  function done() {
    if (!open) return;
    open = false;
    trip = null;
    busy = "";
    letGo();
    hunt.end();
    all.hidden = true;
    clearTimeout(later);
    clearTimeout(twelfth);
    dial.twelve(false);
    show.take(null);
    html.toggleAttribute("data-flying", false);
    if (layer.open) layer.close();
    document.dispatchEvent(new CustomEvent("elfwerk:fly", { detail: { on: false } }));
    const to = visible(opener) ? opener : document.querySelector("#main");
    to.focus({ preventScroll: true });
  }
  layer.addEventListener("cancel", (e) => { e.preventDefault(); back(); }); // the back gesture of a phone
  layer.addEventListener("close", done);

  for (const button of document.querySelectorAll("button[data-fly]")) button.addEventListener("click", () => takeOff(button));
  document.addEventListener("elfwerk:drone", ({ detail }) => {
    ready = detail.on;
    // Taken away while the page is there or past it, a plate leaves its room: whatever stands under it would jump otherwise.
    const parts = [...document.querySelectorAll("[data-fly]")];
    const stays = parts.map((el) => !ready && visible(el) && el.getBoundingClientRect().top < innerHeight);
    parts.forEach((el, i) => { el.hidden = !ready && !stays[i]; el.style.visibility = stays[i] ? "hidden" : ""; });
    if (!ready) done();
  });
}
