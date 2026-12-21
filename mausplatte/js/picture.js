// The picture's place on the page: how it is framed, which ink its words need, the names on it, and what a click tells.

import { NAMES, TELL, TALLY } from "./words.js";

const $ = (s, r = document) => r.querySelector(s);
const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const INK = 0.0108, PAPER = 0.91; // the two inks' luminance

export function mountPicture(app) {
  const { stage } = app, hero = $("[data-hero]"), canvas = $("[data-view]"), text = $("[data-hero-text]"), desk = $("[data-desk]"), bar = $("[data-bar]");
  const tags = $("[data-tags]"), tell = $("[data-tell]"), count = $("[data-count]"), tools = $(".desk__tools"), names = $("[data-names]");
  let seen = "";

  // ── the frame
  const fit = () => {
    const w = hero.clientWidth, h = hero.clientHeight, foot = desk.offsetHeight + (tools.offsetWidth > w - 4 ? 20 : 0), head = text.offsetTop + text.offsetHeight, key = [w, h, foot, head, devicePixelRatio].join();
    if (key === seen || !w) return;
    seen = key;
    stage.fit(w, h, foot, head);
    if (!tags.hidden) showNames();
    hush();
  };
  const ro = new ResizeObserver(fit);
  for (const el of [hero, desk, text]) ro.observe(el);
  fit();
  document.fonts?.ready.then(fit);
  new IntersectionObserver(([e]) => (stage.shown = e.isIntersecting)).observe(hero);
  stage.addEventListener("error", (e) => {
    console.error(e.detail);
    hero.dataset.failed = "";
  });

  // ── the ink: whichever of the two reads better on what is really behind the words
  const worst = (el) => {
    const r = el.getBoundingClientRect(), c = canvas.getBoundingClientRect(), { out, W, H, k } = stage;
    const x0 = Math.max(0, Math.floor((r.left - c.left) * k)), x1 = Math.min(W, Math.ceil((r.right - c.left) * k)), y0 = Math.max(0, Math.floor((r.top - c.top) * k)), y1 = Math.min(H, Math.ceil((r.bottom - c.top) * k));
    const ls = [], sx = Math.max(1, Math.floor((x1 - x0) / 24)), sy = Math.max(1, Math.floor((y1 - y0) / 12));
    for (let y = y0; y < y1; y += sy)
      for (let x = x0; x < x1; x += sx) {
        const p = out[y * W + x];
        ls.push(0.2126 * lin(p & 255) + 0.7152 * lin((p >> 8) & 255) + 0.0722 * lin((p >> 16) & 255));
      }
    ls.sort((a, b) => a - b);
    const lo = ls[Math.floor(ls.length * 0.12)] ?? 0.3, hi = ls[Math.floor(ls.length * 0.88)] ?? 0.3;
    return { ink: (lo + 0.05) / (INK + 0.05), paper: (PAPER + 0.05) / (hi + 0.05) };
  };
  const inks = [
    [hero, [...text.children].filter((el) => !el.matches(".hero__cta"))],
    [bar, [$(".brand", bar), $(".bar__end", bar), $(".nav", bar)].filter(Boolean)],
  ];
  let beat = 0;
  const choose = () => {
    if (!stage.out) return;
    for (const [el, on] of inks) {
      const c = on.filter((e) => e.offsetWidth).map(worst), ink = Math.min(...c.map((v) => v.ink)), paper = Math.min(...c.map((v) => v.paper)), was = el.dataset.sky;
      const next = was === "dark" ? (ink > paper * 1.12 ? "light" : "dark") : paper > ink * 1.12 ? "dark" : "light";
      if (next !== was) el.dataset.sky = next;
    }
  };
  stage.addEventListener("frame", () => stage.shown && beat++ % 8 === 0 && scrollY < innerHeight * 0.6 && choose());

  // ── names, as buttons: the keyboard's way to what a click tells
  const css = (v) => v / stage.k;
  function showNames() {
    const list = stage.ready ? [...stage.places(), { id: "barn", x: stage.fx + 74, y: stage.fy + 40, ru: 0 }] : [];
    tags.replaceChildren(
      ...list.map((p) => {
        const b = document.createElement("button"), [name, height] = NAMES[p.id], x = css(p.x), y = css(p.y - p.ru);
        b.type = "button";
        b.dataset.id = p.id;
        b.append(name);
        if (height) b.append(Object.assign(document.createElement("small"), { textContent: ` ${height} m` }));
        b.addEventListener("click", () => say(p.id, x, css(p.y)));
        return b;
      })
    );
    // each plate stands over its place; the summit's beside it; near an edge it moves in and its foot stays; and none
    // stands on another
    const taken = [];
    [...tags.children].forEach((b, i) => {
      const p = list[i], x = css(p.x), side = p.id === "matterhorn", w = b.offsetWidth, h = b.offsetHeight;
      let y = css(p.y - p.ru) + (side ? 6 : -10);
      b.toggleAttribute("data-side", side);
      const to = side ? x : Math.max(w / 2 + 8, Math.min(hero.clientWidth - w / 2 - 8, x)), l = side ? x + 14 : to - w / 2;
      while (!side && taken.some((t) => l < t.r + 4 && l + w > t.l - 4 && y > t.t - 4 && y - h < t.b + 4)) y -= 4;
      taken.push(side ? { l, r: l + w, t: y - h / 2, b: y + h / 2 } : { l, r: l + w, t: y - h, b: y });
      b.style.left = `${to}px`;
      b.style.top = `${y}px`;
      b.style.setProperty("--foot", `${x - to}px`);
    });
  }
  names.addEventListener("click", () => {
    const on = tags.hidden;
    tags.hidden = !on;
    names.setAttribute("aria-pressed", String(on));
    if (on) showNames();
    else hush();
  });
  stage.addEventListener("ready", () => !tags.hidden && showNames());

  // ── a click on the picture
  let timer = 0;
  function hush() {
    tell.hidden = true;
  }
  function say(id, x, y, d = {}) {
    const [title, body] = TELL[id](d), b = document.createElement("b");
    b.textContent = title;
    tell.replaceChildren(b, body);
    tell.hidden = false;
    const w = tell.offsetWidth, h = tell.offsetHeight, floor = hero.clientHeight - desk.offsetHeight - 52;
    tell.style.left = `${Math.max(16, Math.min(hero.clientWidth - w - 16, x - w / 2))}px`;
    tell.style.top = `${Math.max(72, Math.min(floor - h, y + 22 + h > floor ? y - h - 26 : y + 22))}px`;
    app.say(`${title}. ${body}`);
    clearTimeout(timer);
    timer = setTimeout(hush, 7000);
  }
  canvas.addEventListener("click", async (e) => {
    const [x, y] = stage.at(e.clientX, e.clientY), t = stage.hit(x, y), r = hero.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
    if (!t || t.id === "sky") {
      if (!t && stage.ready && (await stage.house(x, y)).own) return say("house", px, py);
      return hush();
    }
    if (t.id === "mouse") {
      stage.fore.drop(t.ref);
      return say("mouse", px, py, { tries: stage.fore.tries });
    }
    if (t.id === "cat") stage.fore.cat.meow = stage.t + 1.2;
    if (t.id === "goat") stage.fore.bleat = stage.t + 2;
    if (TELL[t.id]) say(t.id, px, py);
    app.dispatchEvent(new CustomEvent("touch", { detail: t.id }));
    app.nudge();
  });
  let hover = 0;
  canvas.addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch" || e.timeStamp - hover < 80) return;
    hover = e.timeStamp;
    const t = stage.hit(...stage.at(e.clientX, e.clientY));
    canvas.toggleAttribute("data-point", !!t && t.id !== "sky");
  });

  // ── the mice
  $("[data-mouse]").addEventListener("click", () => {
    if (!stage.ready) return;
    if (app.paused) app.setPaused(false);
    stage.fore.send();
  });
  stage.addEventListener("life", ({ detail }) => {
    if (detail.id !== "mouse") return;
    count.hidden = false;
    count.textContent = TALLY(detail.tries);
  });
}
