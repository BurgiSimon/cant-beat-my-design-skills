// The cover: the pasted label's contents list cascades in, then, in the first scroll of the page, its numerals fly up
// to the drying line's pins as a staircase (Flip-style, 20 ms stagger, 0.6 s tg.stair) and tag them. Scrolling back to
// the top sends them home again.
import { gsap } from "gsap";
import { store } from "../core/store.js";
import { env, qs, qsa } from "../core/util.js";

export function initCover({ dryline }) {
  const html = document.documentElement;
  const st = store.state;
  const items = qsa(".contents__item");
  const nums = qsa(".contents__num");
  const leads = qsa(".contents__lead");
  const names = qsa(".contents__name");
  const hint = qs(".cover__hint");
  const cue = qs(".cover__cue");
  const pinFor = (n) => dryline.pins.find((p) => String(p.plate) === n.dataset.pin);
  let flown = false;
  let busy = null;
  let live = false;
  let revealed = false; // the contents cascade has been started (by the intro): never popped into place after
  let cued = false;

  // tag the pins without flight (reduced motion, deep links, phones where the line is dots)
  function tagAll(v) {
    dryline.pins.forEach((p) => p.plate !== "yours" && p.el.classList.toggle("is-tagged", v));
  }

  function fly(dir) {
    if (dir === flown) return;
    flown = dir;
    busy?.kill();
    qsa(".stair-num").forEach((c) => c.remove());
    if (st.calm || !html.classList.contains("is-live")) {
      nums.forEach((n) => n.classList.toggle("is-flown", dir));
      // a leader with no numeral at its end points at nothing: it goes with the numeral
      gsap.set(leads, { scaleX: dir ? 0 : 1, transformOrigin: "0 50%" });
      tagAll(dir);
      return;
    }
    const tl = (busy = gsap.timeline({ onComplete: () => qsa(".stair-num").forEach((c) => c.remove()) }));
    const order = dir ? nums : [...nums].reverse();
    order.forEach((n, i) => {
      const pin = pinFor(n);
      if (!pin) return;
      // the dotted leader is drawn back from its right end as its numeral leaves, and out again as it returns
      const lead = leads[nums.indexOf(n)];
      if (lead) tl.to(lead, { scaleX: dir ? 0 : 1, transformOrigin: "0 50%", duration: dir ? 0.45 : 0.6, ease: dir ? "expo.in" : "expo.out" }, i * 0.02 + (dir ? 0 : 0.25));
      const target = pin.el.querySelector(".pin__num");
      const a = n.getBoundingClientRect();
      const b = target.getBoundingClientRect();
      const from = dir ? a : b;
      const to = dir ? b : a;
      if (!from.width || !to.width) return;
      // a clone flies above everything; the real numerals swap at the ends of its flight
      const c = document.createElement("span");
      c.className = "stair-num";
      c.textContent = n.textContent;
      c.style.cssText = `left:${a.left}px;top:${a.top}px;height:${a.height}px;line-height:${a.height}px`;
      document.body.append(c);
      const sFrom = dir ? 1 : b.height / a.height;
      const sTo = dir ? Math.max(0.5, (b.height / a.height) * 1.1) : 1;
      gsap.set(c, { x: from.left - a.left, y: from.top - a.top, scale: sFrom, transformOrigin: "0 0" });
      if (dir) n.classList.add("is-flown");
      else pin.el.classList.remove("is-tagged");
      tl.to(c, {
        x: to.left - a.left + (dir ? (to.width - a.width * sTo) / 2 : 0),
        y: to.top - a.top + (dir ? (to.height - a.height * sTo) / 2 : 0),
        scale: sTo,
        duration: 0.6,
        ease: "tg.stair",
        onComplete: () => {
          c.remove();
          if (dir) pin.el.classList.add("is-tagged");
          else n.classList.remove("is-flown");
        },
      }, i * 0.02);
    });
  }

  // the staircase fires once the page is a little way down, and returns near the top
  store.on("frame", () => {
    if (!live) return;
    const s = st.scroll;
    if (!flown && s > 0.06 * st.vh) fly(true);
    else if (flown && s < 0.02 * st.vh && !st.jump) fly(false);
  });

  // The hint and the cue under the label, placed from the real geometry (the fonts, the window, the frame's labels),
  // never on the label's foot. Desktop: they keep the tray's foot (09-cover) and stand down (is-tight) when the label
  // comes within 12 px of them. Phones: a foot is kept under the label for them, so label, hint and cue sit centred as
  // one group, the hint hung 12 px under the label and the cue 2 px under the hint; too short for the cue, the hint
  // stays alone (is-short); too short for that, the label has the stage to itself (is-tight) and the cursor's helper
  // words still say what the water does. Whatever of the frame stands in the tray under them (the caption, on a phone
  // over 400 px) keeps them above it.
  const sec = qs("#cover");
  const stage = qs(".cover__stage");
  const label = qs(".label", stage);
  const frameBits = [qs(".caption"), qs(".pull-key")].filter(Boolean);
  const GAP = 12;
  const LINK = 2;
  const topIn = (el) => {
    let y = 0;
    for (let e = el; e && e !== sec; e = e.offsetParent) y += e.offsetTop;
    return y;
  };
  const shown = (el) => !!el && getComputedStyle(el).display !== "none";
  function fitDesk(hintOn) {
    const first = hintOn ? hint : cue;
    if (topIn(label) + label.offsetHeight + GAP > topIn(first)) sec.classList.add("is-tight");
  }
  function fitPhone(hintOn, cueOn) {
    const L = label.offsetHeight;
    const hH = hintOn ? hint.offsetHeight : 0;
    const cH = cueOn ? cue.offsetHeight : 0;
    const t = st.tray;
    const trayB = t.y + t.h;
    const sr = sec.getBoundingClientRect();
    const cx = sr.left + sec.clientWidth / 2;
    const half = Math.max(hint.offsetWidth, cue.offsetWidth) / 2 + 8;
    let floor = 16;
    for (const el of frameBits) {
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.clipPath.startsWith("inset(50%")) continue;
      const r = el.getBoundingClientRect();
      if (!r.height || r.top >= trayB - 1 || r.right < cx - half || r.left > cx + half) continue;
      floor = Math.max(floor, Math.ceil(trayB - r.top) + 8);
    }
    const room = stage.clientHeight - (parseFloat(getComputedStyle(stage).paddingTop) || 0) - floor;
    const both = GAP + hH + (hintOn && cueOn ? LINK : 0) + cH;
    let foot = both;
    if (L + both > room) {
      if (hintOn && cueOn && L + GAP + hH <= room) {
        foot = GAP + hH;
        sec.classList.add("is-short");
      } else {
        sec.classList.add("is-tight");
        return;
      }
    }
    sec.style.setProperty("--cover-foot", `${floor + foot}px`);
    const hintTop = topIn(label) + L + GAP;
    sec.style.setProperty("--hint-top", `${hintTop}px`);
    sec.style.setProperty("--cue-top", `${hintOn ? hintTop + hH + LINK : hintTop}px`);
  }
  let placed = "";
  const fit = () => {
    sec.classList.remove("is-tight", "is-short");
    for (const k of ["--cover-foot", "--hint-top", "--cue-top"]) sec.style.removeProperty(k);
    const hintOn = shown(hint);
    const cueOn = shown(cue);
    if (hintOn || cueOn) {
      if (env.phone) fitPhone(hintOn, cueOn);
      else fitDesk(hintOn);
    }
    // the label is a sheet the bath paints: if it moved, the page is measured again (once: the next fit agrees)
    const now = ["is-tight", "is-short"].map((c) => sec.classList.contains(c)).join() + ["--cover-foot", "--hint-top", "--cue-top"].map((k) => sec.style.getPropertyValue(k)).join();
    if (now !== placed) {
      placed = now;
      requestAnimationFrame(() => store.measure());
    }
  };
  fit();
  store.on("measure", fit);

  // the hint and cue leave once the water has been touched or the page has moved
  let hintGone = false;
  function dropHint() {
    if (hintGone) return;
    hintGone = true;
    if (st.calm) hint.style.visibility = "hidden";
    else gsap.to(hint, { clipPath: "inset(0 0 0 100%)", duration: 0.5, ease: "expo.out", onComplete: () => (hint.style.visibility = "hidden") });
  }
  store.on("drop", dropHint);
  store.on("charge", dropHint);

  return {
    // before the intro: the list is hidden in its slots, ready to cascade
    prepare() {
      if (st.calm) return;
      gsap.set(names, { yPercent: 110, clipPath: "inset(-20% -2% 120% -2%)" });
      gsap.set(leads, { scaleX: 0 });
      gsap.set(nums, { visibility: "hidden" });
    },
    // the contents cascade (75 ms stagger); dotted leaders draw to the numerals
    reveal(delay = 0, instant = false) {
      if (revealed) return;
      revealed = true;
      if (st.calm || instant) {
        gsap.set([...names, ...leads, ...nums], { clearProps: "transform,clipPath,visibility" });
        return;
      }
      items.forEach((it, i) => {
        const d = delay + 0.35 + i * 0.075;
        gsap.to(names[i], { yPercent: 0, clipPath: "inset(-20% -2% 0% -2%)", duration: 1.0, ease: "expo.out", delay: d });
        gsap.to(leads[i], { scaleX: 1, duration: 0.8, ease: "expo.inOut", delay: d + 0.15 });
        gsap.set(nums[i], { visibility: "visible", delay: d + 0.7 });
      });
    },
    cue() {
      live = true;
      if (st.calm || cued) return;
      cued = true;
      const line = qs(".cover__tine-line", cue);
      gsap.fromTo(line, { strokeDasharray: 1, strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 1.2, ease: "expo.inOut" });
      // a slow breath down the tine, so the cue reads as "scroll" without bouncing
      gsap.to(cue, { y: 6, duration: 1.6, ease: "sine.inOut", yoyo: true, repeat: -1, delay: 1.2 });
    },
    // no intro: the cover is simply there, and the pins are tagged if the page is already down
    settle() {
      live = true;
      if (st.scroll > 0.06 * st.vh || location.hash.length > 1) fly(true);
    },
    fly,
    tagAll,
  };
}
