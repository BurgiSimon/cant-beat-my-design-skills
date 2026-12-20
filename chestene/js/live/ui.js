import { isMuted, onChange as onSound, ring, setMuted } from "./bell.js";
import { L } from "../lang.js";

// The scene's hands and voice on the page: what the pointer is over (a hint by it, the cursor a hand), what a click or
// a tap sets going, the same through a toolbar of buttons for the keyboard and screen readers (one tab stop: the
// arrow keys move between them; hidden, but each shows its target in the picture with burr-gold brackets when it has
// the focus, and the orchard's trees are one button that reads them one after the other), the tags in VT323 that
// name what is asked about (the Alps' summits, the systems the orchard's trees stand for), the live region that says
// what happened, and the bell's mute button in the bar once it has rung.

/** Words to be spoken: the middle dots the screen shows between the almanac's parts read as commas. */
const spoken = (text) => String(text).replace(/ · /g, ", ");

const HINTS = {
  chestnut: L("Shake the tree", "Baum schütteln"),
  bell: L("Ring the bell", "Glocke läuten"),
  pitch: L("Kick off", "Anstoss"),
  barn: L("Fly the drone", "Drohne fliegen"),
  chapel: L("Walk to the chapel", "Zur Kapelle"),
  alps: L("Name the peaks", "Gipfel benennen"),
  parcel: L("Send the tractor", "Traktor schicken"),
  sky: L("Change the weather", "Wetter wechseln"),
};

/**
 * Wire the scene up. `api`: { live, view() (the window main.js framed, with px: CSS pixels per picture pixel),
 * weather() (the next weather, dissolved in), season() (the next season), canvas, hero }.
 */
export function makeUI(api) {
  const { live, hero, canvas } = api;
  const doc = document;
  const said = doc.createElement("p");
  said.className = "vh";
  said.setAttribute("aria-live", "polite");
  said.dataset.said = "";
  const controls = doc.createElement("div");
  controls.className = "scene-controls";
  controls.setAttribute("role", "toolbar");
  controls.setAttribute("aria-label", L("The picture: things to set going", "Das Bild: was sich anstossen lässt"));
  const how = doc.createElement("span");
  how.className = "vh";
  how.id = "scene-controls-how";
  how.textContent = L("The arrow keys move from one to the next.", "Mit den Pfeiltasten von einem zum nächsten.");
  how.hidden = true; // read only as the toolbar's description
  controls.setAttribute("aria-describedby", how.id);
  const tags = doc.createElement("div");
  tags.className = "scene-tags";
  tags.setAttribute("aria-hidden", "true");
  const hint = doc.createElement("div");
  hint.className = "scene-hint";
  hint.setAttribute("aria-hidden", "true");
  hint.hidden = true;
  hero.append(tags, hint, controls, how, said);

  // ── saying what happened (a new sentence each time, so the same act is read again)
  let sayTimer = 0;
  const say = (text) => {
    if (!text) return;
    said.textContent = "";
    clearTimeout(sayTimer);
    sayTimer = setTimeout(() => (said.textContent = spoken(text)), 60);
  };

  // ── world pixels and the page
  const toWorld = (clientX, clientY) => {
    const v = api.view();
    if (!v) return null;
    const r = canvas.getBoundingClientRect();
    return { x: v.x + (clientX - r.left) / v.px, y: v.y + (clientY - r.top) / v.px };
  };
  const toHero = (x, y) => {
    const v = api.view();
    const r = canvas.getBoundingClientRect();
    const h = hero.getBoundingClientRect();
    return { left: r.left - h.left + (x - v.x) * v.px, top: r.top - h.top + (y - v.y) * v.px };
  };

  // ── tags: placed over a point of the world (or under it), kept inside the hero, gone after a while
  let tagTimer = 0;
  function showTags(list, ms = 6000) {
    tags.textContent = "";
    clearTimeout(tagTimer);
    const width = hero.clientWidth;
    const placed = [];
    for (const t of list) {
      const el = doc.createElement("span");
      el.className = `scene-tag${t.below ? " scene-tag--below" : ""}`;
      el.textContent = t.text;
      tags.append(el);
      const p = toHero(t.x, t.y);
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      let left = Math.round(Math.max(8, Math.min(width - w - 8, p.left - w / 2)));
      let top;
      if (t.below) {
        // in rows under the point, the first row free of the tags already placed
        for (let row = 0; row < 6; row++) {
          top = Math.round(p.top + 12 + row * (h + 6));
          if (!placed.some((q) => left < q.right + 6 && left + w > q.left - 6 && top < q.bottom + 2 && top + h > q.top - 2)) break;
        }
      } else top = Math.round(Math.max(8, p.top - h - 8));
      el.style.left = `${left}px`;
      el.style.top = `${top}px`;
      el.style.setProperty("--notch", `${Math.round(Math.max(6, Math.min(w - 10, p.left - left)) - 4)}px`);
      placed.push({ left, right: left + w, top, bottom: top + h });
    }
    if (ms) tagTimer = setTimeout(() => (tags.textContent = ""), ms);
  }
  const clearTags = () => {
    clearTimeout(tagTimer);
    tags.textContent = "";
  };

  /** The summits in view, named under each in as many rows as they need, the highest first. */
  function alpsTags() {
    const v = api.view();
    const { peaks, hidden } = live.peaks(v);
    if (hidden || !peaks.length) {
      const sp = live.world.marks.spots.alps || [];
      const mid = sp.find((p) => p.id === "eiger") || sp[0];
      const x = mid ? Math.max(v.x + 40, Math.min(v.x + v.cols - 40, mid.x)) : v.x + v.cols / 2;
      showTags([{ x, y: 236, below: true, text: hidden ? L("The Alps are behind the grey today", "Die Alpen sind heute im Grau") : L("No summits in view here", "Hier ist kein Gipfel zu sehen") }]);
      return hidden ? L("The Alps are hidden behind the grey today.", "Die Alpen sind heute hinter dem Grau versteckt.") : L("No summits are in view in this window.", "In diesem Ausschnitt ist kein Gipfel zu sehen.");
    }
    const list = peaks.slice().sort((a, b) => b.m - a.m);
    showTags(list.map((p) => ({ x: p.x, y: p.y, text: `${p.name} ${p.m}`, below: true })), 8000);
    const named = peaks.slice().sort((a, b) => a.x - b.x).map((p) => `${p.name}, ${p.m} ${L("metres", "Meter")}`).join("; ");
    return `${L("In view, left to right", "Zu sehen, von links nach rechts")}: ${named}.`;
  }

  function orchardTag(id, ms = 0) {
    const o = live.rain.find((t) => t.id === id);
    if (!o) return;
    const text = live.orchardText(id).replace(/^[^:]+: /, "");
    showTags([{ x: o.crown.x, y: o.crown.y - o.crown.ry, text }], ms);
  }

  // ── acts, from wherever they are asked
  function act(kind, arg, from = "pointer") {
    if (kind === "sky") {
      api.weather();
      return;
    }
    if (kind === "alps") {
      say(alpsTags());
      return;
    }
    if (kind === "orchard") {
      orchardTag(arg, 7000);
      say(live.orchardText(arg));
      return;
    }
    const out = live.act(kind, arg);
    if (out.sound) ring();
    if (kind === "parcel") {
      const b = live.box("parcel", arg);
      if (b && from !== "pointer") live.effects.mark(b);
    }
    say(out.said);
  }

  // ── the pointer: the hint and the hand over a target, a click or a tap sets it going. Only where nothing else of the
  // page is under it (the words, the buttons, the almanac, the bar's links keep their own)
  const PASS = new Set([canvas, hero, canvas.parentElement, ...hero.querySelectorAll(".hero__copy, .hero__head, .hero__actions")]);
  const bar = doc.querySelector(".bar");
  if (bar) PASS.add(bar);
  const passes = (el) => PASS.has(el) || (el && el.classList && el.classList.contains("scene-tags"));
  let over = null;
  const setOver = (t, e) => {
    const same = over && t && over.kind === t.kind && over.arg === t.arg;
    over = t;
    hero.classList.toggle("is-pointing", !!t);
    if (bar) bar.classList.toggle("is-pointing", !!t);
    if (!t) {
      hint.hidden = true;
      if (!focusTarget) live.effects.mark(null);
      if (hoverTag) {
        hoverTag = false;
        clearTags();
      }
      live.stage.redraw();
      return;
    }
    const h = hero.getBoundingClientRect();
    if (t.kind === "orchard") {
      hint.hidden = true;
      if (!same) {
        hoverTag = true;
        orchardTag(t.arg);
      }
    } else {
      if (hoverTag) {
        hoverTag = false;
        clearTags();
      }
      hint.textContent = HINTS[t.kind] || "";
      hint.hidden = false;
      const x = Math.min(e.clientX - h.left + 16, h.width - hint.offsetWidth - 8);
      hint.style.left = `${Math.round(x)}px`;
      hint.style.top = `${Math.round(e.clientY - h.top + 18)}px`;
    }
  };
  let hoverTag = false;
  doc.addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerType !== "mouse" || !live.world) return;
      if (!passes(e.target)) {
        if (over) setOver(null, e);
        return;
      }
      const p = toWorld(e.clientX, e.clientY);
      setOver(p ? live.targetAt(p.x, p.y, 2) : null, e);
    },
    { passive: true },
  );
  hero.addEventListener("pointerleave", (e) => over && setOver(null, e));
  doc.addEventListener("click", (e) => {
    if (!live.world || !passes(e.target) || e.button !== 0) return;
    const p = toWorld(e.clientX, e.clientY);
    if (!p) return;
    const touch = e.pointerType && e.pointerType !== "mouse";
    const t = live.targetAt(p.x, p.y, touch ? 6 : 2);
    if (!t) return;
    act(t.kind, t.arg);
  });

  // ── the buttons for the keyboard and screen readers: one per target (the orchard's trees one for all), in a toolbar
  // that is a single tab stop (the arrow keys, Home and End move in it), hidden where its target is out of the window
  let focusTarget = null;
  let current = 0; // the button the toolbar's tab stop is on
  let tree = -1; // the orchard's tree read last
  const buttons = () => [...controls.querySelectorAll("button")];
  const shown = () => buttons().filter((b) => !b.hidden);
  /** The trees of the orchard the window shows, left to right. */
  const treesInView = () => {
    const v = api.view();
    return live.rain.filter((o) => !v || (o.crown.x >= v.x && o.crown.x < v.x + v.cols && o.crown.y >= v.y && o.crown.y < v.y + v.rows));
  };
  const orchardBox = (list) => [Math.min(...list.map((o) => o.crown.x - o.crown.rx - 1)), Math.min(...list.map((o) => o.crown.y - o.crown.ry - 1)), Math.max(...list.map((o) => o.crown.x + o.crown.rx + 1)), Math.max(...list.map((o) => o.y + 1))].map(Math.round);
  const orchardLabel = (n) => L(`Read the orchard on the Rain: ${n} trees, each a system in our care (one after the other)`, `Die Hostet am Rain lesen: ${n} Bäume, jeder ein System in unserer Pflege (einer nach dem anderen)`);
  function rove(to, focus = true) {
    const list = buttons();
    list.forEach((b, k) => (b.tabIndex = k === to ? 0 : -1));
    current = to;
    if (focus && list[to]) list[to].focus();
  }
  function buildControls() {
    const had = controls.contains(doc.activeElement) ? doc.activeElement.dataset.kind : null;
    controls.textContent = "";
    const list = [];
    let orchard = false;
    for (const t of live.targets()) {
      if (t.kind === "orchard") {
        if (orchard) continue;
        orchard = true;
        list.push({ kind: "orchard", label: orchardLabel(live.rain.length), box: orchardBox(live.rain), all: true });
      } else list.push(t);
    }
    for (const t of list) {
      const b = doc.createElement("button");
      b.type = "button";
      b.textContent = spoken(t.label);
      b.dataset.kind = t.kind;
      if (t.arg !== undefined) b.dataset.arg = t.arg;
      b._target = t;
      b.addEventListener("click", () => {
        if (t.all) {
          // the next tree of those in view, its tag and its brackets
          const trees = treesInView();
          if (!trees.length) return;
          const k = (trees.findIndex((o) => o.id === tree) + 1) % trees.length;
          tree = trees[k].id;
          const o = trees[k];
          live.effects.mark([Math.round(o.crown.x - o.crown.rx - 3), Math.round(o.crown.y - o.crown.ry - 3), Math.round(o.crown.x + o.crown.rx + 3), o.y + 3]);
          live.stage.redraw();
          act("orchard", tree, "keys");
          return;
        }
        act(t.kind, t.arg, "keys");
        if (t.kind === "sky") relabel();
      });
      b.addEventListener("focus", () => {
        focusTarget = t;
        current = buttons().indexOf(b);
        const box = t.all ? orchardBox(treesInView().length ? treesInView() : live.rain) : t.box;
        live.effects.mark(box.map((v, k) => (k < 2 ? v - 2 : v + 2)));
        live.stage.redraw();
      });
      b.addEventListener("blur", () => {
        focusTarget = null;
        live.effects.mark(null);
        if (t.kind === "orchard") clearTags();
        live.stage.redraw();
      });
      controls.append(b);
    }
    fit();
    const again = had ? buttons().findIndex((b) => b.dataset.kind === had) : -1;
    rove(again >= 0 ? again : Math.min(current, buttons().length - 1), again >= 0);
  }
  controls.addEventListener("keydown", (e) => {
    const list = shown();
    if (!list.length) return;
    const at = list.indexOf(doc.activeElement);
    let to = -1;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") to = (at + 1) % list.length;
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") to = (at - 1 + list.length) % list.length;
    else if (e.key === "Home") to = 0;
    else if (e.key === "End") to = list.length - 1;
    if (to < 0) return;
    e.preventDefault();
    rove(buttons().indexOf(list[to]));
  });
  /** The weather button names the weather now (after a change from the sky, the almanac, a link or the storm). */
  function relabel() {
    const b = controls.querySelector('[data-kind="sky"]');
    const t = live.targets().find((x) => x.kind === "sky");
    if (b && t) b.textContent = spoken(t.label);
  }
  /** Only the targets the window shows (half their box at least); the tab stop stays on one that shows. */
  function fit() {
    const v = api.view();
    if (!v) return;
    for (const b of buttons()) {
      const t = b._target;
      if (t.all) {
        const n = treesInView().length;
        b.hidden = !n;
        b.textContent = spoken(orchardLabel(n));
        continue;
      }
      const [x0, y0, x1, y1] = t.box;
      const w = Math.max(0, Math.min(x1, v.x + v.cols) - Math.max(x0, v.x));
      const h = Math.max(0, Math.min(y1, v.y + v.rows) - Math.max(y0, v.y));
      b.hidden = w * h < 0.3 * (x1 - x0) * (y1 - y0) && t.kind !== "sky";
    }
    const list = buttons();
    if (list[current] && list[current].hidden) rove(list.findIndex((b) => !b.hidden), false);
  }

  // ── the bell's mute button, in the bar, once the bell has rung
  const sound = doc.querySelector("[data-sound]");
  const showSound = () => {
    if (!sound) return;
    sound.hidden = false;
    const m = isMuted();
    // one name, its state in aria-pressed: pressed is muted
    sound.setAttribute("aria-pressed", String(m));
    sound.setAttribute("aria-label", L("Mute the bell", "Glocke stumm"));
    sound.classList.toggle("is-muted", m);
  };
  onSound((m, rang) => {
    if (rang || (sound && !sound.hidden)) showSound();
  });
  if (sound) {
    sound.addEventListener("click", () => {
      setMuted(!isMuted());
      say(isMuted() ? L("The bell's sound is off.", "Der Glockenton ist aus.") : L("The bell's sound is on.", "Der Glockenton ist an."));
    });
  }

  return {
    rebuild: buildControls,
    fit,
    relabel,
    say,
    clear: () => {
      clearTags();
      hint.hidden = true;
    },
    act,
  };
}
