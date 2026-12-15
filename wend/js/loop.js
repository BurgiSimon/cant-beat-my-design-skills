// Wend — the turnaround and the loop.
// From p 0.72 (a fine pointer only; later where the footer's slips are long, so that their foot has been on screen
// first: shared.turn, js/arrival.js) the clock runs on to 07:10, the light warms to the hero's morning
// (js/legs/dawn.js), and from q 0.85 of the turnaround the hero's own text comes back over it: an inert copy at the
// hero's exact place. At the very bottom a deliberate push down (240 px of wheel within 1.2 s, after a pause) goes
// round: a snap to #departure p 0, which is the same picture, then "loop". "Go round again" runs the turnaround as a
// 2.4 s time-lapse from anywhere, on every device, then does the same. No history entries.
//
// The jump is invisible because both ends draw the same frame. The valley leg is kept resident at the footer (the
// stage's next leg wraps round to it); if it is ever not ready, the jump waits for it (the dawn holds meanwhile).
import { journey } from "./journey.js";
import { shell } from "./shell.js";
import { frame } from "./frame.js";
import * as core from "./core.js";
import { gsap, emit, clamp, smoothstep, fmt } from "./core.js";
import { shared } from "./arrival-blind.js";

export const TURN = 0.72;
const PUSH = 240, PUSH_MS = 1200, PAUSE = 450, DWELL = 700, HOLD_MAX = 2500;
const SIX15 = 6 * 60 + 15;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// resolves once the stage has drawn `n` frames from now (or after `ms`)
function drawn(sky, n, ms) {
  return new Promise((done) => {
    const d0 = sky.state.drawn;
    const off = frame.add(() => {
      if (sky.state.drawn - d0 < n) return true;
      queueMicrotask(off);
      done();
      return false;
    }, 15);
    sky.wake(ms);
    setTimeout(() => { off(); done(); }, ms);
  });
}

export function startLoop(root, env) {
  const sec = journey.sec("arrival"), dep = journey.sec("departure");
  if (!sec || !dep) return;
  const slip = root.querySelector(".arrival__turn"), countv = root.querySelector(".arrival__countv");
  const again = root.querySelector(".arrival__again");
  const clock = document.getElementById("hdr-clock");
  const sky = env.sky;
  const long = () => sec.P === 1 && shared.zone;   // the turnaround zone exists (a fine pointer, and room for it)
  const start = () => (long() ? shared.turn : sec.P);   // where the turnaround (or the time-lapse) begins
  const last = { a: -1, h: -1, slip: -1, left: -1, clone: -1, gone: false, minute: -1 };
  let clone = null, going = false, lapse = null, bottomSince = 0;

  // ── the inert copy of the hero's text (only the beats that are on screen at its p 0) ──
  function makeClone() {
    if (clone) return;
    clone = document.createElement("div");
    clone.className = `${dep.el.className} arrival__clone`;
    clone.dataset.ink = dep.el.dataset.ink || "day";
    clone.setAttribute("aria-hidden", "true");
    clone.inert = true;
    for (const b of dep.beats) {
      if (b.at > 0.001) continue;
      const c = b.el.cloneNode(true);
      for (const el of [c, ...c.querySelectorAll("*")]) {
        el.removeAttribute("id");
        el.removeAttribute("style");
        for (const k of [...el.classList]) if (k.startsWith("is-")) el.classList.remove(k);
      }
      c.classList.add("is-on");
      clone.append(c);
    }
    document.body.append(clone);
    last.clone = -1;
  }
  function dropClone() { clone?.remove(); clone = null; last.clone = -1; }

  // ── the turnaround's picture for k (0 at its start … 1 at the end) ──
  // The lost property and the stub make way first; the head (and its "fifty-five minutes") holds until the hero's
  // text is about to come back over it. The slip with the count comes in where the stub was.
  function show(k) {
    const a = Math.round(1000 * (1 - smoothstep(0, 0.25, k))) / 1000;
    if (a !== last.a) { last.a = a; root.style.setProperty("--turn-a", a); }
    const h = Math.round(1000 * (1 - smoothstep(0.3, 0.45, k))) / 1000;
    if (h !== last.h) {
      last.h = h;
      root.style.setProperty("--turn-h", h);
      // once nothing of the footer is left under the header, the header drops its backing band, as at the hero
      // (js/shell.js reads data-hdr-band)
      root.toggleAttribute("data-hdr-band", h > 0);
    }
    const gone = k > 0.12;     // the slips stop taking clicks while they are still half there
    if (gone !== last.gone) { last.gone = gone; root.classList.toggle("is-gone", gone); }
    const sk = Math.round(1000 * smoothstep(0.06, 0.22, k) * (1 - smoothstep(0.42, 0.58, k))) / 1000;
    if (sk !== last.slip) {
      last.slip = sk;
      slip.style.opacity = sk;
      slip.style.visibility = sk === 0 ? "hidden" : "visible";
      slip.style.translate = `0 ${((1 - smoothstep(0.06, 0.22, k)) * 14).toFixed(1)}px`;
    }
    const left = Math.max(0, Math.ceil(55 * (1 - k) - 0.001));
    if (left !== last.left) { last.left = left; countv.textContent = left > 0 ? `in ${left} min` : "now"; }
    // the hero's text, from q 0.85 (k 0.464) to whole by q 0.92 (k 0.714): never half there for long
    const ck = smoothstep(0.464, 0.714, k);
    if (ck > 0) makeClone();
    else if (clone && !going) dropClone();
    if (clone) {
      const o = going ? 1 : Math.round(1000 * ck) / 1000;
      if (o !== last.clone) { last.clone = o; clone.style.opacity = o; }
    }
  }
  function reset() {
    if (last.a !== 1) { last.a = 1; root.style.removeProperty("--turn-a"); }
    if (last.h !== 1) { last.h = 1; root.style.removeProperty("--turn-h"); root.setAttribute("data-hdr-band", ""); }
    if (last.gone) { last.gone = false; root.classList.remove("is-gone"); }
    if (last.slip !== 0) { last.slip = 0; slip.style.opacity = "0"; slip.style.visibility = "hidden"; }
    if (!going) dropClone();
  }

  function sync(st) {
    if (going) return;
    if (st.id !== "arrival") { reset(); return; }
    const t0 = shared.turn, zone = long() ? clamp((st.p - t0) / (1 - t0)) : 0;
    if (st.p < 0.998) bottomSince = 0;
    else if (!bottomSince) bottomSince = performance.now();
    const k = Math.max(zone, lapse ? shared.lapse : 0);
    if (k <= 0 && !lapse) { reset(); return; }
    show(k);
    if (lapse) {
      const m = Math.floor(SIX15 + 55 * k + 0.1);
      if (m !== last.minute) { last.minute = m; clock.textContent = fmt.time(m); }
    }
    // a scroll away during the time-lapse stops it
    if (lapse?.running && st.p < start() - 0.03) stopLapse(true);
  }
  journey.onFrame(sync);
  sync(journey.state);

  // the rest of a push (a trackpad's momentum) after the jump is absorbed: the loop lands on the hero at rest.
  // Everything is absorbed while the jump is under way and for 0.7 s after the landing (the page is busy, so the
  // push's own events come late and bunched); then only while the stream keeps coming (gaps under 220 ms), to 1.5 s.
  let landed = 0, lastSwallow = 0;
  function swallow(e) {
    const now = e.timeStamp || performance.now();
    const hold = going || now < landed + 700 || (now < landed + 1500 && now - lastSwallow <= 220);
    if (!hold) { removeEventListener("wheel", swallow, { capture: true }); return; }
    lastSwallow = now;
    e.preventDefault();
    e.stopImmediatePropagation();
  }

  // ── going round ──
  async function goRound(byWheel = false) {
    if (going) return;
    going = true;
    makeClone();
    clone.style.opacity = "1";
    last.clone = 1;
    if (lapse) { lapse.tween.kill(); lapse = null; }
    // the push's own wheel events go nowhere from here (they come faster than the frame below is held)
    if (byWheel) addEventListener("wheel", swallow, { capture: true, passive: false });
    // the valley must be there to draw the same picture at the top (it is, at the footer; if not, wait for it)
    if (sky) await Promise.race([sky.legReady("valley"), wait(HOLD_MAX)]);
    shared.lapse = 0;
    journey.go("departure", 0, { snap: true });
    emit("loop");
    shell.say("loop");
    shared.loopAt = performance.now();
    last.minute = -1;
    // the copy stays until the valley has drawn there (the hero's own text is under it, in the same place)
    if (sky) await drawn(sky, 2, 600);
    else await wait(300);
    // the reader goes on from the top: focus where the shell's cut puts it. Only now, once the hero has had a frame
    // at p 0: its parts are whole there, so the focus is no cue for its keyboard glide (which reads them per frame)
    const title = document.getElementById("departure-title");
    if (title && journey.state.id === "departure") {
      if (!title.hasAttribute("tabindex")) title.setAttribute("tabindex", "-1");
      title.focus({ preventScroll: true });
    }
    going = false;
    if (byWheel) landed = lastSwallow = performance.now();
    dropClone();
    reset();
  }

  // ── the push at the bottom (the turnaround zone only) ──
  let lastWheel = 0, armed = false, pushes = [];
  addEventListener("wheel", (e) => {
    const now = e.timeStamp || performance.now(), gap = now - lastWheel;
    lastWheel = now;
    if (!long() || going || env.calm) return;
    const st = journey.state;
    const atEnd = st.id === "arrival" && st.p >= 0.998 && (core.lenis ? core.lenis.scroll >= core.lenis.limit - 2 : innerHeight + scrollY >= document.documentElement.scrollHeight - 2);
    if (!atEnd) { armed = false; pushes = []; bottomSince = 0; return; }
    // a push is a new gesture, begun after a pause, a while after reaching the bottom: never the tail of the scroll
    // that arrived here (a trackpad's momentum keeps sending wheel events after the page has stopped)
    if (!bottomSince) bottomSince = now;
    if (!armed) { if (gap < PAUSE || now - bottomSince < DWELL) return; armed = true; pushes = []; }
    const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1);
    if (dy <= 0) { pushes = []; return; }
    pushes.push([now, dy]);
    pushes = pushes.filter(([t]) => now - t <= PUSH_MS);
    if (pushes.reduce((a, [, d]) => a + d, 0) >= PUSH) { armed = false; pushes = []; goRound(true); }
  }, { passive: true });

  // ── "Go round again": the turnaround as a time-lapse, then round ──
  function stopLapse(restore) {
    if (!lapse) return;
    lapse.tween.kill();
    lapse = null;
    shared.lapse = 0;
    sky?.wake?.(300);
    if (restore) { last.minute = -1; clock.textContent = fmt.time(journey.state.time); }
    sync(journey.state);
  }
  async function runLapse() {
    if (lapse || going) return;
    const to = start();
    const here = () => (journey.state.id === "arrival" ? journey.state.p : -1);
    lapse = { tween: { kill() {} } };
    shared.lapse = 0;
    if (here() < to - 0.003) {
      const from = here();
      const dist = from < 0 ? 1 : clamp((to - from) / to);
      journey.go("arrival", to, { smooth: true, duration: 0.9 + 0.9 * dist });
      // wait for the ship to get there (or for 3 s)
      const t0 = performance.now();
      await new Promise((res) => {
        const off = journey.onFrame(() => {
          if (!lapse || Math.abs(here() - to) < 0.004 || performance.now() - t0 > 3000) { off(); res(); }
        });
      });
      if (!lapse) return;
    }
    const k0 = long() ? clamp((here() - shared.turn) / (1 - shared.turn)) : 0;
    const o = { k: k0 };
    lapse.running = true;
    lapse.tween = gsap.to(o, {
      k: 1, duration: 2.4 * (1 - k0) + 0.01, ease: "trim",
      onUpdate() { shared.lapse = o.k; sky?.wake?.(200); sync(journey.state); },
      onComplete() { goRound(); },
    });
  }
  again.addEventListener("click", (e) => {
    if (env.mode !== "live" || env.calm || core.calm) return;   // the poster book: a plain link to the top
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    runLapse();
  });
}
