// Loggia — Entrance: The Threshold (arch), guide 101, cue Perspective.
//
// The first screen. On a first visit in a tab the preloader's moon waxes as the four planes arrive, then flies up to
// the painted moon and becomes it, while the wordmark goes up to the header, the hill rises from below with the arch
// and the stair standing on it, and the title rises out of its lines to meet its dot: on wide screens the title's i is
// dotless and the moon is its tittle (the CSS hangs the painting so they meet at rest; the sky is as far off as the
// moon, so it holds still while the pointer moves the camera, and the title with it). The door in the arch is a portal
// to the rooms of the show, one after another; "Climb the stairs" chases a light up the treads; the pointer (or a
// phone's tilt) moves the camera. Scrolling (pinned, ≥ 1000 px) walks up to the door and through it: the words go, the
// camera pushes in, the arch and the hill come on toward you and the door turns to face you; the lights come on inside
// and fill the doorway; the stone comes on past the edges of the screen, softening as it comes up to the eye (the eye
// is on the room beyond), the hill and the stair go under your feet, until the screen is the lit room. The
// Introduction has been hanging behind that light all along (the pin overlaps it): the entrance lifts off it, and its
// title is already on the wall. Under calm: one frame, everything in place.
import {
  $,
  $$,
  html,
  calm,
  fine,
  touch,
  gsap,
  ScrollTrigger,
  clamp,
  damp,
  smooth,
  loop,
  onScreen,
  pointer,
  tilt,
  requestTilt,
  scramble,
  emit,
  on,
  addStage,
  stopScroll,
  resumeScroll,
  scrollTo,
  glLife,
} from "./core.js";
import { Diorama, supported } from "./diorama.js";
import { SCENES } from "./scenes.js";
import { HOOK, ROOMS, cropFor, uniforms } from "./entrance-shader.js";
import { Preloader } from "./entrance-preloader.js";

const ARCH = SCENES.arch;
const A = ARCH.frame[0] / ARCH.frame[1];
const [MU, MV] = ARCH.moon;
const MOON_D = 0.0219; // the painted disc's diameter (frame heights)
const DOOR = ARCH.door;
// the door's box in frame uv: left, crown, right, threshold
const DOOR_BOX = [DOOR.cx - DOOR.r / A, DOOR.spring - DOOR.r, DOOR.cx + DOOR.r / A, DOOR.bottom];
const ATTIC = 0.176; // the top of the arch (frame v): the sign hangs over it
const PIVOT = DOOR.bottom - 0.6 * (DOOR.bottom - DOOR_BOX[1]); // the door at eye height: what the walk heads for (frame v)
const Z_ARCH = ARCH.layers[1].z; // the arch's depth (world units; the camera rests at z = 5); the hill's crest is as deep
const Z_SKY = ARCH.layers[0].z;
const GROUND = 0.388; // just under where the hill meets the arch's feet (frame v): the walk may lift it over them
const FOCUS_Z = ARCH.focusZ;
const LOOK_AMP = 0.12; // the engine's camera slide at look ±1 (world units; vertically 0.6 of it)
// the title in the sky (the CSS's wide layout), and the walk through the door (pinned)
const WIDE = "(min-width: 560px) and (min-aspect-ratio: 5/4), (min-width: 1000px) and (min-aspect-ratio: 1/1)";
const PIN = "(min-width: 1000px) and (min-aspect-ratio: 1/1)";
const CYCLE = 6; // s a room stays in the door
const FADE = 0.6; // s the next room takes to come through
const RISE = 0.72; // how far below its place the hill waits under the curtain (frame heights)
// the walk (scroll progress of the pin): from WALK[0] the arch comes on, by WALK[1] the screen is the room beyond; then
// (OUT) the entrance lifts off the Introduction, which the pin has hung behind it
const WALK = [0.36, 0.9];
const OUT = [0.9, 1];
const LIT = [0.3, 0.78]; // of the walk: the lights come on inside, from the middle of the doorway out
const EYE = 0.55; // the height the door turns to face you at (of the screen)
// how much wider and taller than the screen the opening ends: past the stone's soft inner edge
const MARGIN = 1.14;
// how soft the near planes go as they come up to the eye (texels of their own, at the most), by the arch's size
const NEAR = [2, 9, 3.2];
// with only the still, the lit opening is drawn a shade larger than its painted doorway, which is drawn in perspective
// (its far side shows past a true arch as the still grows)
const LIP = 1.05;

const seg = (p, a, b) => clamp((p - a) / (b - a));
const inOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const frame2 = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
const font = () => Promise.race([document.fonts?.load('300 100px "Cormorant"') ?? Promise.resolve(), wait(1500)]).catch(() => {});
// the page's own safety net (7 s): it stands down once the entrance has the page in hand
const standDown = () => clearTimeout(window.__loggiaFallback);

export default function init(root) {
  const entrance = new Entrance(root);
  try {
    entrance.start();
  } catch (err) {
    // whatever failed, the page is shown
    console.error("[loggia] entrance:", err);
    entrance.reveal();
  }
}

class Entrance {
  constructor(root) {
    this.root = root;
    this.hero = $(".entrance__hero", root);
    this.stage = $(".entrance__stage", root);
    this.frameEl = $(".entrance__frame", root); // the painting's own box (the canvas runs on past it, up and down)
    this.canvas = $(".entrance__canvas", root);
    this.still = $(".entrance__still", root);
    this.title = $(".entrance__title", root);
    this.words = $$(".entrance__word", root);
    this.probe = $(".entrance__tittle", root);
    this.iLess = $(".entrance__i-less", root);
    this.door = $("[data-entrance-door]", root);
    this.doorName = $("[data-entrance-door-name]", root);
    this.through = $(".entrance__through", root);
    this.throughRoom = $("[data-entrance-through]", root);
    this.iris = $(".entrance__iris", root);
    this.climbBtn = $("[data-entrance-climb]", root);
    this.tiltBtn = $("[data-entrance-tilt]", root);

    this.U = uniforms({ late: html.classList.contains("is-late") });
    this.gl = false; // WebGL2 to be had
    this.d = null;
    this.offStage = null; // registered with the shell (the plane names under the cursor, hold to part, the wires)
    this.live = false; // the canvas is drawn and showing over the still
    this.p = 0; // the walk through the door (the pinned scroll), 0..1
    this.hand = { y: 0, hide: 0 }; // the hill's rise (first visit) and the hidden moon
    this.posed = [0, 1, 2, 3].map(() => [0, 0, 0]); // what this section has added to each plane's pose
    this.look = [0, 0];
    this.gust = 0;
    this.peek = 0;
    this.peekOn = false;
    this.climb = { on: false, pos: 2, amp: 0 };
    this.rooms = ROOMS.map((r) => ({ ...r, crop: cropFor(r), tex: null }));
    this.cur = 0;
    this.next = -1;
    this.mixT = 0;
    this.since = 0;
    this.portal = 0;
    this.portalOn = false;
    this.tittle = false; // the title's i is dotless: the moon is its dot
    this.rest = null; // where the tittle sits with the title untransformed (px from the canvas's top left)
    this.applied = { x: 0, y: 0 };
    this.frozen = { x: 0, y: 0 }; // where the title hangs while the planes are parted
    this.rising = false;
    this.covered = false; // the lit room fills the screen: nothing of the painting shows
    this.wideMq = matchMedia(WIDE); // the title in the sky: the canvas runs on above the painting, its sky fades there
    this.capHalf = 80;
    this.capH = 34;
    this.headerH = 64;
    this.written = new Map();
    this.flags = new Map();
    this.seen = false; // the entrance is on the screen
    this.rested = false; // walked through and lifted off: its loop rests
    this.unloop = null;
  }

  start() {
    this.gl = supported();
    const first = !calm && !html.classList.contains("is-repeat") && !!$(".entrance__preloader");
    this.events();
    this.lifecycle();
    if (!calm) this.pin();
    this.label(this.rooms[0], false);
    const fail = (err) => {
      console.error("[loggia] entrance:", err);
      this.reveal();
    };
    if (first) this.intro().catch(fail);
    else if (!calm) this.enter().catch(fail);
    else this.calmEnter();
  }

  // ── the painting's life: made within ~1.5 screens of it, freed beyond 2.5 ──
  lifecycle() {
    if (this.gl) {
      glLife(this.root, () => this.create(), () => this.destroy()); // core: three live paintings at most
    }
    // the loop runs with or without WebGL (without it the still stays, but the words still leave and the iris opens),
    // while the entrance is on the screen
    onScreen(
      this.root,
      (vis) => {
        this.seen = vis;
        // off the screen, the entrance no longer says the visitor is through its door: the rooms below say where
        if (!vis) this.setThrough(false);
        this.wake();
      },
      "0px",
    );
  }

  // the loop, while something of the entrance shows. Walked through its door it has lifted off the Introduction, but
  // its pin overlaps that by a screen: for that screen it rests (nothing drawn, nothing measured) and the room it
  // hangs over has the frames. Whatever brings it back (the walk turned back, the screen resized, the entrance seen
  // again) wakes it for at least a frame, which puts it to rest again if nothing of it shows
  run() {
    const want = !calm && this.seen && !this.rested;
    if (want && !this.unloop) this.unloop = loop((t, dt) => this.frame(t, dt));
    else if (!want && this.unloop) {
      this.unloop();
      this.unloop = null;
    }
  }

  wake() {
    this.rested = false;
    this.run();
  }

  create() {
    if (this.d || this.failed || !this.gl) return this.ready;
    try {
      if (this.spent) {
        // a context once lost for good stays lost on its canvas: hang a fresh one
        const c = this.canvas.cloneNode(false);
        this.canvas.replaceWith(c);
        this.canvas = c;
        this.spent = false;
      }
      // the canvas is the painting's box, on wide screens run on above it (and as far below, to keep the painting in the
      // middle of it) up to the top of the screen: so "contain" hangs the painting exactly in its box, and the stone,
      // walked up to, can come on past the painting's top edge. Clear round the painting: the wall shows there
      const d = new Diorama(this.canvas, { base: "assets/scenes/", dpr: 1.5, overscan: 1, fit: "contain", transparent: true, hook: HOOK, uniforms: this.U });
      this.d = d;
      this.posed = [0, 1, 2, 3].map(() => [0, 0, 0]);
      this.detail0 = null;
      // lost, the still is shown (its door shows its own sky, so the sign over it goes too); given back, the engine
      // hangs the planes again and the rooms in the door go up again with them. The loop draws them as they arrive;
      // under calm there is no loop: a frame now, and one once they are in
      this.canvas.addEventListener("webglcontextlost", () => {
        this.unlive();
        if (calm) this.draw();
      });
      if (calm) this.canvas.addEventListener("webglcontextrestored", () => d.load("arch").then(() => this.d === d && this.draw(), () => {}));
      this.stageOn(seg(this.p, WALK[0], WALK[1]) <= 0);
      this.ready = d
        .show("arch")
        .then(() => {
          if (calm && this.d === d) this.draw();
          return d;
        })
        .catch((err) => {
          console.warn("[loggia] entrance: the planes did not load", err);
          return null;
        });
    } catch (err) {
      this.failed = true;
      this.d = null;
      console.warn("[loggia] entrance: no WebGL, the still stays", err);
      this.ready = Promise.resolve(null);
    }
    return this.ready;
  }

  destroy() {
    if (!this.d) return;
    this.stageOn(false);
    this.d.destroy();
    this.d = null;
    this.ready = null;
    this.spent = true;
    this.unlive();
  }

  unlive() {
    this.live = false;
    this.stage.classList.remove("is-live");
  }

  // registered with the shell while the painting is a painting; not once the walk through its door has begun
  stageOn(want) {
    if (want && !this.offStage && this.d) this.offStage = addStage(this.d, { hold: true });
    else if (!want && this.offStage) {
      this.offStage();
      this.offStage = null;
      // let go mid-part (a press held while the page scrolled on), the planes come back together
      this.d?.set({ explode: 0, orbit: [0, 0] });
    }
  }

  // ── first visit: the preloader, then the hand-off ──
  async intro() {
    const pre = new Preloader($(".entrance__preloader"));
    standDown();
    html.classList.add("is-handing");
    this.root.classList.add("is-hold", "is-shown");
    stopScroll();
    // under the curtain the hill waits below the stage with the arch and the stair standing on it, and the painted
    // moon waits under the sky
    this.hand = { y: RISE, hide: 1 };
    this.canvas.style.transition = "none";
    this.create();
    const fonts = font();
    const arrived = await pre.load();
    if (arrived && this.ready) await Promise.race([this.ready, wait(1200)]);
    await fonts;
    await frame2();
    const live = this.live;
    if (!live) this.hand = { y: 0, hide: 0 }; // the still is there: it is already in place
    this.measure();
    if (gsap) {
      gsap.set(this.words, { yPercent: 112, rotate: 2.5 });
      this.rising = true;
    }
    const ready = () => html.classList.add("is-ready");
    const done = pre.handOff({
      target: () => this.moonOnScreen(),
      onLand: (k) => (this.hand.hide = live ? 1 - k : 0),
      // the header's own wordmark, where this one lands: once it is there the header has it
      wordTo: () => {
        const r = $(".header__word")?.getBoundingClientRect();
        return r && r.width ? r : null;
      },
      onWordmark: (rect) => {
        emit("handover", { rect });
        ready();
      },
    });
    if (gsap) {
      const tl = gsap.timeline();
      // the hill rises from the trap with the arch and the stair standing on it (the arch's feet never show)
      if (live) tl.to(this.hand, { y: 0, duration: 1.5, ease: "power3.out" }, 0.12);
      // the title rises once the wordmark has gone up past it
      tl.call(() => this.rise(), null, 0.72);
      tl.call(() => this.root.classList.replace("is-hold", "is-entering"), null, 0.78);
      tl.call(ready, null, 1.3); // the header's own time, should the wordmark have had nowhere to go
      tl.call(() => this.openDoor(), null, 1.4);
      tl.call(() => this.root.classList.remove("is-entering"), null, 3.2);
    } else this.reveal();
    await done;
    pre.release();
    html.classList.remove("is-handing");
    resumeScroll();
    this.canvas.style.transition = "";
  }

  // the title rises out of its lines to meet its dot
  rise() {
    if (!gsap) return;
    this.rising = true;
    gsap.to(this.words, {
      yPercent: 0,
      rotate: 0,
      duration: 1.3,
      ease: "expo.out",
      stagger: 0.07,
      clearProps: "transform",
      onComplete: () => {
        this.rising = false;
        this.measure();
      },
    });
  }

  // a repeat visit (or a deep link): no curtain, the room is simply there (a 0.5 s fade)
  async enter() {
    await Promise.race([Promise.all([font(), this.still?.decode?.().catch(() => {})]), wait(1200)]);
    this.measure();
    this.root.classList.add("is-shown");
    standDown();
    html.classList.add("is-ready");
    setTimeout(() => this.openDoor(), 900);
  }

  calmEnter() {
    standDown();
    this.measure();
    font().then(() => {
      this.measure();
      this.draw();
    });
    this.openDoor();
  }

  // if anything above fails, the page is shown anyway
  reveal() {
    standDown();
    this.root.classList.remove("is-hold", "is-entering");
    this.root.classList.add("is-shown");
    if (gsap) gsap.set(this.words, { clearProps: "transform" });
    this.rising = false;
    this.hand = { y: 0, hide: 0 };
    html.classList.add("is-ready");
    html.classList.remove("is-handing");
    $(".entrance__preloader")?.remove();
    resumeScroll();
    this.canvas.style.transition = "";
    this.measure();
  }

  // ── the door: a portal to the rooms (only where the painting is live: the still's door shows its own sky) ──
  openDoor() {
    this.portalOn = true;
    if (this.loading || !this.gl) return;
    this.loading = true;
    const load = (i) =>
      new Promise((res) => {
        const img = new Image();
        img.decoding = "async";
        img.onload = () => {
          this.rooms[i].tex = { texture: img, dirty: true };
          res(true);
        };
        img.onerror = () => res(false);
        img.src = `assets/scenes/${this.rooms[i].id}-still-s.webp`;
      });
    load(0)
      .then(() => {
        const r = this.rooms[this.cur];
        if (r.tex) {
          this.U.uRoomA = r.tex;
          this.U.uCropA = r.crop;
        }
        if (calm) this.draw();
      })
      .then(() => wait(1200))
      .then(() => load(1))
      .then(() => load(2))
      .then(() => load(3));
  }

  // the next room comes through the door
  turn(n) {
    const r = this.rooms[n];
    this.next = n;
    this.mixT = 0;
    this.U.uRoomB = r.tex;
    this.U.uCropB = r.crop;
    this.label(r, true);
  }

  label(r, animate) {
    this.door.setAttribute("href", r.href);
    this.doorName.textContent = `Through the door: ${r.room}, ${r.title}`;
    const text = `${r.room}, ${r.title}`;
    if (animate) scramble(this.throughRoom, text, { duration: 0.7 });
    else this.throughRoom.textContent = text;
  }

  portalTick(dt) {
    const want = this.portalOn && this.rooms[this.cur].tex ? 1 : 0;
    this.portal = damp(this.portal, want, 2.4, dt);
    if (this.next >= 0) {
      this.mixT = Math.min(1, this.mixT + dt / FADE);
      if (this.mixT >= 1) {
        this.cur = this.next;
        this.next = -1;
        this.mixT = 0;
        this.U.uRoomA = this.U.uRoomB;
        this.U.uCropA = this.U.uCropB;
      }
    } else if (this.portal > 0.9 && !this.peekOn && this.peek < 0.05 && this.p < 0.02) {
      // a room stays while you look into it, and while you walk up to the door
      this.since += dt;
      if (this.since >= CYCLE) {
        const n = (this.cur + 1) % this.rooms.length;
        if (this.rooms[n].tex) {
          this.since = 0;
          this.turn(n);
        }
      }
    }
    this.U.uRoomMix = smooth(this.mixT);
  }

  // ── the climb: a band of light chased up the treads while the visitor is about to climb ──
  setClimb(on) {
    const c = this.climb;
    if (on && (c.pos > 1.15 || c.amp < 0.05)) c.pos = -0.15;
    c.on = on;
    if (calm) this.draw();
  }

  climbTick(dt) {
    const c = this.climb;
    c.amp = damp(c.amp, c.on ? 1 : 0, c.on ? 6 : 2.5, dt);
    if (c.pos <= 1.15) c.pos += (1.3 / 1.4) * dt;
    else if (c.on) c.pos = -0.15;
  }

  // ── input ──
  events() {
    const peek = (v) => () => {
      this.peekOn = v;
      if (calm) this.draw();
    };
    this.door.addEventListener("pointerenter", peek(true));
    this.door.addEventListener("pointerleave", peek(false));
    this.door.addEventListener("focus", peek(true));
    this.door.addEventListener("blur", peek(false));

    // the words and the links stay where a keyboard or a screen reader can find them after the walk has taken them off
    // the wall: reached that way, the visitor is walked back to the first screen to see them
    this.root.addEventListener("focusin", (e) => {
      if (this.p > 0.02 && e.target.matches?.(":focus-visible")) scrollTo(0);
    });

    const b = this.climbBtn;
    b.addEventListener("pointerenter", (e) => e.pointerType !== "touch" && this.setClimb(true));
    b.addEventListener("pointerleave", (e) => e.pointerType !== "touch" && this.setClimb(false));
    b.addEventListener("focus", () => this.setClimb(true));
    b.addEventListener("blur", () => this.setClimb(false));
    b.addEventListener(
      "touchstart",
      () => {
        this.setClimb(true);
        clearTimeout(this.climbT);
        this.climbT = setTimeout(() => this.setClimb(false), 1600);
      },
      { passive: true },
    );

    // phones that ask before they tell their tilt: a small square control. Asked once: granted, the tilt moves the
    // camera; refused, the camera drifts on its own as before, and the control goes either way
    if (this.tiltBtn && touch && tilt.needsPermission && !calm && this.gl) {
      this.tiltBtn.hidden = false;
      this.tiltBtn.addEventListener("click", async () => {
        await requestTilt().catch(() => false);
        this.tiltBtn.hidden = true;
      });
      on("tilt", () => (this.tiltBtn.hidden = true));
    }

    // sizes: the CSS composes the first screen; the tittle is measured again whenever it may have moved
    const re = () => {
      this.measure();
      if (calm) this.draw();
      else this.wake(); // (laid out anew, it is placed anew)
    };
    if (window.ResizeObserver) new ResizeObserver(re).observe(this.hero);
    else addEventListener("resize", re);
    matchMedia(WIDE).addEventListener?.("change", re);
    document.fonts?.ready.then(re);
  }

  inputs(t, dt) {
    let lx = 0;
    let ly = 0;
    if (fine) {
      if (pointer.active) {
        lx = pointer.nx * 0.8;
        ly = pointer.ny * 0.8;
      }
    } else if (tilt.on) {
      lx = tilt.x * 0.8;
      ly = tilt.y * 0.8;
    } else {
      // no tilt to be had: the camera drifts, as a visitor's eye does
      lx = Math.sin(t * 0.13) * 0.35;
      ly = Math.sin(t * 0.09 + 1) * 0.2;
    }
    this.look[0] = lx;
    this.look[1] = ly;
    // a fast move is a draught through the poppies
    const fresh = performance.now() - pointer.t < 80;
    const v = fresh ? Math.hypot(pointer.vx, pointer.vy) : 0;
    this.gust = Math.max(this.gust * Math.exp(-1.4 * dt), clamp((v - 0.6) / 2.4));
    this.peek = damp(this.peek, this.peekOn ? 1 : 0, 7, dt);
  }

  // ── the scroll: pinned 150vh on wide screens, scrubbed. The pin overlaps the Introduction by a screen (is-pinned: a
  // negative margin, which the pin's spacer takes over), so by the end of the pin it hangs behind the entrance exactly
  // where it begins: the lit room the door opens onto is the Introduction's own wall, with its title on it ──
  pin() {
    if (!gsap || !ScrollTrigger) return;
    gsap.matchMedia().add(PIN, () => {
      this.root.classList.add("is-pinned");
      gsap.to(this, {
        p: 1,
        ease: "none",
        scrollTrigger: { trigger: this.root, start: "top top", end: "+=150%", pin: true, scrub: 0.8, invalidateOnRefresh: true },
        onUpdate: () => this.rested && this.p < 1 && this.wake(),
      });
      return () => {
        this.root.classList.remove("is-pinned");
        this.p = 0;
        this.wake();
        if (calm) this.draw();
      };
    });
  }

  // ── each frame: inputs, the scene, then the words and the door that hang on it ──
  frame(t, dt) {
    this.inputs(t, dt);
    this.portalTick(dt);
    this.climbTick(dt);
    const d = this.d;
    // behind a screen of gesso nothing of the painting shows: it is not drawn until the visitor steps back out
    if (d && d.scene && !d.lost && !this.covered) {
      this.apply(dt);
      d.render(t, dt);
      if (!this.live) {
        this.live = true;
        this.stage.classList.add("is-live");
      }
    }
    this.place();
    // all the way through and lifted off: nothing of the entrance shows until the walk turns back
    if (this.p >= 1 && this.flags.get("is-out")) {
      this.rested = true;
      this.run();
    }
  }

  // calm: one frame, again whenever something changes
  draw() {
    if (this.drawing) return;
    this.drawing = true;
    requestAnimationFrame(() => {
      this.drawing = false;
      this.portal = this.portalOn && this.rooms[this.cur].tex ? 1 : 0;
      this.peek = this.peekOn ? 1 : 0;
      const d = this.d;
      if (d && d.scene && !d.lost) {
        d.set({ look: [0, 0], push: this.push(), wind: 0 }, true);
        this.apply(0);
        d.set({ look: [0, 0], push: this.push(), wind: 0 }, true);
        d.render(performance.now() / 1000, 0);
        if (!this.live) {
          this.live = true;
          this.stage.classList.add("is-live");
        }
      }
      this.place();
    });
  }

  push() {
    return 0.35 * inOut(seg(this.p, 0.06, 0.75));
  }

  // how far the lights have come on inside the door (0..1)
  lit(p) {
    return smooth(seg(seg(p, WALK[0], WALK[1]), LIT[0], LIT[1]));
  }

  /**
   * The walk through the door at scroll progress p. e: how far on (0..1); k: how near the arch, the stair and the hill
   * have come (times their size once the camera has pushed in); g: how far the still and the lit opening drawn in its
   * door (the iris) have grown, only where there is no live painting; f: how far the door has turned to face you (its
   * pivot drifting to the middle of the screen, at the eye's height). Together the door grows as a door does when you
   * walk up to it at an even pace (as 1 / distance), until its opening is wider and taller than the screen. With the
   * painting live the stone itself comes all the way, past the screen's edges (k); with only the still, the still does,
   * its doorway lit (g). `c` is the painting's rect and `kA` the arch's magnification by the push.
   */
  walk(p, c = this.crect, kA = 1, live = !!this.d) {
    const e = seg(p, WALK[0], WALK[1]);
    if (e <= 0 || !c) return { e: 0, k: 1, g: 1, f: 0 };
    const W = document.documentElement.clientWidth;
    const H = innerHeight;
    const ey = H * EYE;
    const h0 = DOOR.r * c.height * kA; // the opening's half width on the screen, before the walk
    const up = (PIVOT - DOOR.spring) * c.height * kA; // from its pivot up to where its arch springs
    const down = (DOOR.bottom - PIVOT) * c.height * kA; // and down to its threshold
    // how far the door must grow: until it is wider than the screen on both sides of where it ends up (doorX: it may
    // stop short of the middle), and taller than the screen above and below the eye, with the stone's soft inner edge
    // past the screen's edges too
    let most = 1;
    for (let i = 0, x = W / 2; i < 3; i++) {
      most = Math.max(1, x / h0, ey / up, (H - ey) / down) * MARGIN;
      x = live ? this.doorX(W / 2, kA * most, c, W) : W / 2;
    }
    const D = 1 / (1 - Math.pow(e, 1.15) * (1 - 1 / most));
    const f = smooth(seg(e, 0, 0.7));
    return live ? { e, k: D, g: 1, f, W, H, ey } : { e, k: 1, g: D, f, W, H, ey };
  }

  // where the door can stand on the screen (client px) when it would go to x with the arch magnified K times: it is
  // near the painting's right side, so it comes over only as far as the hill still runs off the screen's right edge
  doorX(x, K, c, W) {
    return Math.max(x, W + 2 - (1 - DOOR.cx) * c.width * K);
  }

  // the ground the arch stands on, as the walk brings it near. The hill is painted deeper at its crest than where it
  // meets the arch's feet, so it would grow faster than the arch and run on ahead of it, opening a slit of sky under
  // the stone. Instead the hill and the stair (posed at x, y with the arch, `dist` from the eye, brought k times
  // nearer) slide so that where they meet the arch they stay met: the arch keeps standing on its hill all the way in
  ground(x, y, dist, k) {
    const L = ARCH.layers[3];
    const zr = L.zTop + ((GROUND - L.box[1]) / L.box[3]) * (L.zBottom - L.zTop); // that row of the hill at rest
    const r = (((5 - Z_ARCH) * k) / dist) * (Math.max(0.06, dist / k - (zr - Z_ARCH)) / (5 - zr)); // arch : hill
    return [(DOOR.cx - 0.5 + x) * r - (DOOR.cx - 0.5), 0.5 - GROUND - (0.5 - GROUND - y) * r];
  }

  // the camera's slide with the look, taken back off the sky (pose units of plane 0), so that the sky stays put as the
  // moon would: it is as good as infinitely far. lv: the look as the engine draws it this frame; pv: the push
  skyHold(lv, pv) {
    const v = this.d.view;
    const n = ARCH.layers.length;
    const ex = v.explode;
    const r = (5 - FOCUS_Z) * (1 + ex * (0.55 + n * 0.22)) * v.zoom - 1.9 * pv; // the eye's distance to its aim
    const d0 = r + FOCUS_Z - Z_SKY; // and to the sky
    const s0 = (5 - Z_SKY) / 5; // the sky plane's own scale
    const lx = lv[0] * LOOK_AMP * (1 - ex);
    const ly = -lv[1] * LOOK_AMP * 0.6 * (1 - ex);
    const k = d0 / r - 1;
    return [(-lx * k) / (A * s0), (ly * k) / s0];
  }

  apply(dt) {
    const d = this.d;
    const U = this.U;
    const p = this.p;
    const push = this.push();
    const still = 1 - seg(p, 0, 0.25); // the visitor's eye settles as they set off
    const look = [this.look[0] * still, this.look[1] * still];
    d.set({ look, push, wind: this.gust });
    // the view as the engine will draw it this frame (it eases toward what it is given)
    const pv = dt > 0 ? damp(d.view.push, push, 6, dt) : d.view.push;
    const lv = dt > 0 ? [damp(d.view.look[0], look[0], 4.5, dt), damp(d.view.look[1], look[1], 4.5, dt)] : d.view.look;
    // the push: the camera dollies in, aimed at the focus; every plane is panned so that the door holds its place on
    // the screen while everything round it grows, each plane by its depth
    const dist = 5 - 1.9 * pv - Z_ARCH; // from the eye to the arch
    const kA = (5 - Z_ARCH) / dist;
    const px = (DOOR.cx - 0.5) * (1 / kA - 1);
    const py = (PIVOT - 0.5) * (1 / kA - 1);
    // then the walk: the arch, the stair and the hill come on toward you together, all three as deep as the arch at
    // the hill's crest, so the arch stays standing on the hill (its feet and the cypress's never show); the door turns
    // to face you and comes on until its opening is the screen: the jambs go out past its sides, the crown over its
    // top, and the hill and the stair, nearer still, go down under your feet
    const w = this.walk(p, this.crect, kA, true);
    let front = [px, py, 0];
    if (w.e > 0) {
      const c = this.crect;
      const K = kA * w.k;
      const x = this.doorX(c.left + (DOOR.cx + ((w.W / 2 - c.left) / c.width - DOOR.cx) * w.f) * c.width, K, c, w.W);
      const tu = (x - c.left) / c.width;
      const tv = PIVOT + ((w.ey - c.top) / c.height - PIVOT) * w.f;
      front = [(tu - 0.5) / K - (DOOR.cx - 0.5), (tv - 0.5) / K - (PIVOT - 0.5), dist * (1 - 1 / w.k)];
      d.view.swing *= 1 - seg(w.e, 0, 0.05); // no swinging on the wires at the door: the iris keeps to the opening
    }
    const sky = this.skyHold(lv, pv);
    this.pose(0, px + sky[0], py + sky[1], 0);
    const fy = front[1] + this.hand.y;
    const ground = w.e > 0 ? this.ground(front[0], fy, dist, w.k) : [front[0], fy];
    this.pose(1, front[0], fy, front[2]);
    for (let z = 2; z < 4; z++) this.pose(z, ground[0], ground[1], front[2]);
    U.uMoonHide = this.hand.hide;
    U.uPortal = this.portal;
    U.uPeek = this.peek;
    U.uLit = this.lit(p);
    // the eye is on the room beyond: what comes up close to it softens
    U.uNear = w.e > 0 ? NEAR[2] * smooth(seg(kA * w.k, NEAR[0], NEAR[1])) : 0;
    this.thin(w.e > 0 ? smooth(seg(kA * w.k, 2.5, 8)) : 0);
    U.uSkyFade = this.wideMq.matches ? 0.025 : 0;
    U.uLook = [d.view.look[0], d.view.look[1]];
    const cl = this.climb;
    U.uClimb = calm ? (cl.on ? [0.55, 1, 0] : [-1, 0, 0]) : [cl.pos, cl.amp, 1 - cl.amp];
    U.uLate = html.classList.contains("is-late") ? 1 : 0;
  }

  // up at the door the painting's life quietens (q 0..1), and the petals blowing over the hill thin out to the few that
  // come through the door with you (the engine draws fewer of them with less life). Whatever the engine itself has
  // settled on for a slow device is kept, and given back when the visitor steps back out
  thin(q) {
    const d = this.d;
    if (q > 0) {
      if (this.detail0 == null) this.detail0 = d.detail;
      else if (Math.abs(d.detail - this.detailSet) > 1e-6) this.detail0 = Math.min(this.detail0, d.detail);
      d.detail = this.detailSet = this.detail0 + (Math.min(this.detail0, 0.36) - this.detail0) * q;
    } else if (this.detail0 != null) {
      d.detail = Math.abs(d.detail - this.detailSet) > 1e-6 ? Math.min(this.detail0, d.detail) : this.detail0;
      this.detail0 = null;
    }
  }

  // this section's part of a plane's pose, as a change to what it set last: whatever the shell adds (the planes knocked
  // back into register after a hold) stays added
  pose(z, x, y, wz) {
    const P = this.d.pose(z);
    const was = this.posed[z];
    P.x += x - was[0];
    P.y += y - was[1];
    P.z += wz - was[2];
    this.posed[z] = [x, y, wz];
  }

  // where the preloader's moon goes (client px: its centre and its diameter): to the painted moon, which is the title's
  // tittle; on phones, where the painting is cropped to the arch and the moon is out of the frame, to the dot of the
  // title's i, which it becomes
  moonOnScreen() {
    if (!this.tittle) {
      const r = this.probe.getBoundingClientRect();
      return { x: r.left, y: r.top, d: 0.077 * parseFloat(getComputedStyle(this.title).fontSize) };
    }
    const c = this.frameEl.getBoundingClientRect();
    const m = (this.live && this.d?.cam && this.d.project(0, MU, MV)) || { x: c.left + MU * c.width, y: c.top + MV * c.height };
    return { x: m.x, y: m.y, d: MOON_D * c.height };
  }

  // where the tittle sits with the title untransformed, and whether there is one; the sign's size; the header's height
  measure() {
    this.tittle = !!this.iLess && getComputedStyle(this.iLess).display !== "none";
    this.capHalf = this.through.offsetWidth / 2;
    this.capH = this.through.offsetHeight;
    this.headerH = parseFloat(getComputedStyle(html).getPropertyValue("--header-h")) || 64;
    if (this.rising) return;
    const c = this.frameEl.getBoundingClientRect();
    const pr = this.probe.getBoundingClientRect();
    if (!c.width) return;
    this.rest = { x: pr.left - this.applied.x - c.left, y: pr.top - this.applied.y - c.top };
    if (calm) this.place();
  }

  // reads first (the painting's box, the projections), then writes
  place() {
    const c = this.frameEl.getBoundingClientRect();
    if (!c.width) return;
    this.crect = c;
    const d = this.live && this.d?.cam ? this.d : null;
    const proj = (z, u, v) => (d && d.project(z, u, v)) || { x: c.left + u * c.width, y: c.top + v * c.height };
    const p = this.p;
    const leave = seg(p, 0, 0.18);
    const kA = d ? (5 - Z_ARCH) / (5 - 1.9 * d.view.push - Z_ARCH) : 1;
    const w = this.walk(p, c, kA, !!d);
    const ex = d?.view.explode ?? 0;
    const moon = this.tittle && this.rest ? proj(0, MU, MV) : null;
    const [l, t, r, b] = DOOR_BOX;
    const d0 = proj(1, l, t);
    const d1 = proj(1, r, b);
    const at = proj(1, DOOR.cx, ATTIC);
    const s = this.stage.getBoundingClientRect();
    const W = document.documentElement.clientWidth;

    // the title: its dotless i under the moon. While the planes are parted it stays where it hangs.
    let tx = 0;
    let ty = 0;
    if (moon) {
      tx = moon.x - c.left - this.rest.x;
      ty = moon.y - c.top - this.rest.y;
      if (ex < 0.001) this.frozen = { x: tx, y: ty };
      else {
        const k = clamp(1 - ex / 0.06);
        tx = tx * k + this.frozen.x * (1 - k);
        ty = ty * k + this.frozen.y * (1 - k);
      }
    }
    ty -= leave * 28;
    this.applied = { x: tx, y: ty };
    this.write(this.title, "transform", `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0)`);
    this.write(this.title, "opacity", leave > 0 ? clamp(1 - leave * 1.6).toFixed(3) : "");

    // the door's link, laid over the opening as it moves
    const rw = (r - l) * c.width;
    const rh = (b - t) * c.height;
    const dx = d0.x - c.left - l * c.width;
    const dy = d0.y - c.top - t * c.height;
    this.write(this.door, "transform", `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0) scale(${((d1.x - d0.x) / rw).toFixed(4)}, ${((d1.y - d0.y) / rh).toFixed(4)})`);

    // the sign over the arch, kept on the screen (its hairline still points at the arch), and put away where the arch
    // is too near the header to hang it under
    const restX = c.left + DOOR.cx * c.width;
    const restY = c.top + ATTIC * c.height;
    const m = 14;
    const lo = m + this.capHalf;
    const hi = W - m - this.capHalf;
    const kx = lo > hi ? W / 2 : clamp(at.x, lo, hi);
    this.write(this.through, "transform", `translate3d(${(kx - restX).toFixed(2)}px, ${(at.y - restY).toFixed(2)}px, 0)`);
    this.write(this.through, "--lead", `${(at.x - kx).toFixed(1)}px`);

    // the states: the words leave, then they are gone; the room shows in the door; the planes are parted
    this.flag("is-leaving", p > 0.0005);
    this.flag("is-gone", leave >= 1);
    this.flag("is-portal", !!d && this.portal > 0.5);
    this.flag("is-parted", ex > 0.01);
    this.flag("is-cramped", at.y - 18 - this.capH < this.headerH + 24);
    this.write(this.root, "--leave", leave.toFixed(3));

    // the lit room. With the painting live, the stone itself comes past the screen's edges and the door's opening is
    // lit in the painting (the hook): this layer of gesso only stands in for the painting once the opening is the whole
    // screen, so it need not be drawn. With only the still, it is the still's doorway, lit as the lights come on, as
    // the still comes on with it (walkStill), until it is the screen
    const lit = this.lit(p);
    const shown = d ? w.e >= 1 : lit > 0;
    const to = !d && w.e > 0 ? this.stillTo(c, w) : null;
    this.flag("is-iris", shown);
    let through = w.e >= 1;
    if (shown) {
      const I = this.irisAt(d0, d1, s, w, to);
      this.write(this.iris, "clipPath", I.path);
      this.write(this.iris, "opacity", d ? "" : lit.toFixed(3));
      through ||= I.left <= 0 && I.right >= W && I.spring <= 0;
    }
    this.walkStill(c, w, to);
    this.covered = !!d && w.e >= 1;
    this.setThrough(through);
    // through the door the entrance lifts off the Introduction hung behind it (and lets the pointer through to it)
    const out = through ? seg(p, OUT[0], OUT[1]) : 0;
    this.write(this.root, "opacity", out > 0 ? (1 - out).toFixed(3) : "");
    this.flag("is-out", through);
    // the painting is not the shell's to name or part once the walk through its door has begun
    this.stageOn(w.e <= 0);
  }

  // with only the still, where its door's pivot goes as the door comes on and turns to face you (client px): toward
  // the middle of the screen at the eye's height, as far as the still's right edge stays off the screen
  stillTo(c, w) {
    const x = c.left + DOOR.cx * c.width;
    const y = c.top + PIVOT * c.height;
    return { x: this.doorX(x + (w.W / 2 - x) * w.f, w.g, c, w.W), y: y + (w.ey - y) * w.f };
  }

  // and the still comes on with the opening: drawn larger about the door's pivot as the iris grows and turns as it
  // does (`to`: where the pivot goes), so the iris is its doorway, lit, and the hill and the cypress go out past the
  // screen's edges
  walkStill(c, w, to) {
    const el = this.still;
    if (!el) return;
    if (!to) {
      this.write(el, "transform", "");
      this.write(el, "transformOrigin", "");
      return;
    }
    const ox = DOOR.cx * c.width;
    const oy = PIVOT * c.height;
    const tx = to.x - c.left - ox;
    const ty = to.y - c.top - oy;
    this.write(el, "transformOrigin", `${ox.toFixed(1)}px ${oy.toFixed(1)}px`);
    this.write(el, "transform", `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) scale(${w.g.toFixed(4)})`);
  }

  /**
   * The iris: the door's own shape (a rectangle with a half-disc on top), the projected opening grown by w.g about its
   * pivot, until it is wider and taller than the screen. With only the still, it is the still's doorway as the still
   * comes on (`to`: where its pivot goes, stillTo). Returns the clip path and where the shape's sides and its
   * springing line are on the screen.
   */
  irisAt(d0, d1, s, w, to) {
    if (w.e >= 1) return { path: "none", left: -Infinity, right: Infinity, spring: -Infinity };
    const L = d0.x - s.left;
    const T = d0.y - s.top;
    const R = d1.x - s.left;
    const B = d1.y - s.top;
    let cx = (L + R) / 2;
    let py = B - 0.6 * (B - T);
    const up = py - T; // from the pivot to the top of the opening, and down to its threshold
    const down = B - py;
    let g = w.g;
    if (to) {
      cx = to.x - s.left;
      py = to.y - s.top;
      g *= LIP;
    }
    const hw = (g * (R - L)) / 2;
    const top = py - g * up;
    const spr = top + hw;
    const bot = py + g * down;
    const n = (v) => v.toFixed(2);
    return {
      path: `path("M${n(cx - hw)},${n(bot)} L${n(cx - hw)},${n(spr)} A${n(hw)},${n(hw)} 0 0 1 ${n(cx + hw)},${n(spr)} L${n(cx + hw)},${n(bot)} Z")`,
      left: s.left + cx - hw,
      right: s.left + cx + hw,
      spring: s.top + spr,
    };
  }

  // through the door: the lit room (gesso) fills the header band from edge to edge. The shell reads html.is-through:
  // the visitor is in the Introduction (main.js) though its section is still a screen away
  setThrough(v) {
    if (this.flags.get("html:is-through") === v) return;
    this.flags.set("html:is-through", v);
    html.classList.toggle("is-through", v);
  }

  write(el, prop, val) {
    let w = this.written.get(el);
    if (!w) this.written.set(el, (w = {}));
    if (w[prop] === val) return;
    w[prop] = val;
    if (prop.startsWith("--")) el.style.setProperty(prop, val);
    else el.style[prop] = val;
  }

  flag(name, v) {
    if (this.flags.get(name) === v) return;
    this.flags.set(name, v);
    this.root.classList.toggle(name, v);
  }
}
