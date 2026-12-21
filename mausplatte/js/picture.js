// The picture's place on the page: how it is framed, which ink its words need, the names on it, and what a click tells.

import { NAMES, TELL, TALLY } from "./words.js";
import { L } from "./lang.js";

const $ = (s, r = document) => r.querySelector(s);
const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const INK = 0.0108, PAPER = 0.91; // the two inks' luminance
const READS = 5; // the contrast that small text gets, with a little to spare for clouds

export function mountPicture(app) {
  const { stage } = app, hero = $("[data-hero]"), canvas = $("[data-view]"), text = $("[data-hero-text]"), desk = $("[data-desk]"), bar = $("[data-bar]");
  const tags = $("[data-tags]"), tell = $("[data-tell]"), count = $("[data-count]"), tools = $(".desk__tools"), names = $("[data-names]");
  const words = [...text.children].filter((el) => !el.matches(".hero__cta")), range = document.createRange();
  const lines = (el) => (range.selectNodeContents(el), [...range.getClientRects()].filter((r) => r.width > 1));
  const tone = { bar: 1, body: 1 }; // how much of its light the sky keeps behind them (see the ink)
  let seen = "";

  // ── the frame
  const fit = () => {
    const w = hero.clientWidth, h = hero.clientHeight, top = hero.getBoundingClientRect().top, over = desk.offsetHeight + (tools.offsetWidth > w - 4 ? 20 : 0);
    const foot = text.offsetTop + text.offsetHeight, rows = words.flatMap(lines), read = Math.round(Math.max(...rows.map((r) => r.bottom)) - top), right = Math.round(Math.max(...rows.map((r) => r.right)));
    hero.style.setProperty("--need", `${foot + desk.offsetHeight + tools.offsetHeight + 16}px`); // with enlarged text the picture grows, so that no word goes under the desk
    const key = [w, h, over, foot, read, right, devicePixelRatio].join();
    if (key === seen || !w) return;
    seen = key;
    tone.bar = tone.body = 1;
    stage.fit(w, h, over, { right, foot, read });
    if (!tags.hidden) showNames();
    hush();
  };
  const ro = new ResizeObserver(fit);
  for (const el of [hero, desk, text]) ro.observe(el);
  stage.addEventListener("frame", () => stage.dpr !== devicePixelRatio && fit()); // another screen may have other pixels, though no box changes its size
  fit();
  document.fonts?.ready.then(fit);
  new IntersectionObserver(([e]) => (stage.shown = e.isIntersecting)).observe(hero);
  stage.addEventListener("error", (e) => {
    console.error(e.detail);
    if (!stage.failed) return;
    hero.dataset.failed = "";
    count.hidden = false;
    count.textContent = L("No picture today. The rest works.", "Heute kein Bild. Der Rest läuft.");
  });

  // ── the ink: whichever of the two reads better on what is really behind the words. Between day and night neither reads
  // well enough for a while; then the sky itself gives way, row by row from side to side: a little deeper behind light
  // words, a little paler behind dark ones. The headline is large and can do with less; the text follows its ink
  const title = $("h1", text), body = words.find((el) => el !== title), parts = [".brand", ".nav", ".bar__end"].map((s) => $(s, bar));
  const onInk = (l) => (l + 0.05) / (INK + 0.05), onPaper = (l) => (PAPER + 0.05) / (l + 0.05);
  const DEEPEST = (PAPER + 0.05) / READS - 0.05, PALEST = READS * (INK + 0.05) - 0.05, LEAST = 0.36, MOST = 1.8;

  /** The darkest and the lightest the picture gets behind some boxes, but for a tenth at either end; y: where it begins. */
  const behind = (rects, y, kept = 1) => {
    const { out, W, H, k } = stage, ls = [];
    for (const r of rects) {
      const x0 = Math.max(0, Math.floor(r.left * k)), x1 = Math.min(W, Math.ceil(r.right * k)), y0 = Math.max(0, Math.floor((r.top - y) * k)), y1 = Math.min(H, Math.ceil((r.bottom - y) * k));
      const sx = Math.max(1, Math.floor((x1 - x0) / 24)), sy = Math.max(1, Math.floor((y1 - y0) / 6));
      for (let v = y0; v < y1; v += sy)
        for (let u = x0; u < x1; u += sx) {
          const p = out[v * W + u];
          ls.push((0.2126 * lin(p & 255) + 0.7152 * lin((p >> 8) & 255) + 0.0722 * lin((p >> 16) & 255)) / kept);
        }
    }
    ls.sort((a, b) => a - b);
    return { lo: ls[Math.floor(ls.length * 0.1)] ?? 0.3, hi: ls[Math.floor(ls.length * 0.9)] ?? 0.3 };
  };
  const better = (was, { lo, hi }) => (onPaper(hi) > onInk(lo) * (was === "dark" ? 0.97 : 1.03) ? "dark" : "light");
  const put = (el, sky) => el.dataset.sky !== sky && (el.dataset.sky = sky);
  const choose = () => {
    const y = canvas.getBoundingClientRect().top, rows = lines(body), top = rows[0].top - y, foot = rows.at(-1).bottom - y;
    // the bar is measured where it stands at the top of the page; further down it has a ground of its own
    const b = behind(parts.filter((e) => e.offsetWidth).map((e) => e.getBoundingClientRect()), 0, tone.bar), t = behind(rows, y, tone.body), h = behind(lines(title), y);
    put(bar, better(bar.dataset.sky, b));
    put(title, better(title.dataset.sky, h));
    const sky = title.dataset.sky;
    put(hero, (sky === "dark" ? DEEPEST / t.hi > LEAST : PALEST / t.lo < MOST) ? sky : better(hero.dataset.sky, t));
    let moved = false;
    for (const [id, el, q] of [["bar", bar, b], ["body", hero, t]]) {
      const to = el.dataset.sky === "dark" ? Math.max(LEAST, Math.min(1, DEEPEST / q.hi)) : Math.min(MOST, Math.max(1, PALEST / q.lo)), was = tone[id];
      tone[id] = Math.abs(to - was) < 0.01 ? to : was + (to - was) * 0.4;
      moved ||= tone[id] !== was;
    }
    if (moved) stage.shade([[0, bar.offsetHeight, tone.bar], [top, foot, tone.body]]);
  };
  let beat = 0;
  stage.addEventListener("frame", () => stage.shown && stage.out && beat++ % 8 === 0 && choose());

  // ── names, as buttons: the keyboard's way to what a click tells
  const css = (v) => v / stage.k;
  /** What no plate may stand on: the bar, the words and their buttons, the desk and its tools; and which of them cover the picture. */
  const taken = () => {
    const { left, top } = hero.getBoundingClientRect(), rect = (r, cover = false) => ({ l: r.left - left, r: r.right - left, t: r.top - top, b: r.bottom - top, cover });
    return [
      { l: 0, r: hero.clientWidth, t: 0, b: bar.offsetHeight, cover: false },
      ...words.flatMap(lines).map((r) => rect(r)),
      ...[...text.querySelectorAll(".btn"), ...tools.children, desk].filter((e) => e.offsetWidth).map((e) => rect(e.getBoundingClientRect(), !text.contains(e))),
    ];
  };
  function showNames() {
    const wall = taken(), W = hero.clientWidth, off = (x, y) => wall.some((t) => t.cover && x > t.l && x < t.r && y > t.t && y < t.b);
    const list = stage.ready ? [...stage.places(), { id: "barn", x: stage.fx + 74, y: stage.fy + 40, ru: 0 }].filter((p) => !off(css(p.x), css(p.y))) : [];
    tags.replaceChildren();
    for (const p of list) {
      const b = document.createElement("button"), [name, height] = NAMES[p.id], x = css(p.x), y = css(p.y - p.ru);
      b.type = "button";
      b.dataset.id = p.id;
      b.append(name);
      if (height) b.append(Object.assign(document.createElement("small"), { textContent: ` ${height} m` }));
      b.addEventListener("click", () => say(p.id, x, css(p.y), {}, true));
      tags.append(b);
      // each plate stands over its place, the summit's beside it; near an edge it moves in and its foot stays. Where it
      // would stand on something else it goes up a little, or beside its place
      const w = b.offsetWidth, h = b.offsetHeight, to = Math.max(w / 2 + 8, Math.min(W - w / 2 - 8, x));
      const over = [0, 4, 8, 12, 16, 20, 24, 28, 32, 36, 40].map((d) => ({ d, l: to - w / 2, t: y - 10 - d - h }));
      const beside = (way) => [0, 4, -4, 8, -8, 12, -12, 16, 20, 24, 28, 32, 36, 40].map((d) => ({ d, way, l: way > 0 ? x + 14 : x - 14 - w, t: y + 6 + d - h / 2 }));
      const tries = p.id === "matterhorn" ? [...beside(1), ...beside(-1)] : [...over, ...beside(1), ...beside(-1)];
      const at = tries.find((q) => q.l > 3 && q.l + w < W - 3 && !wall.some((t) => q.l < t.r + 4 && q.l + w > t.l - 4 && q.t + h > t.t - 4 && q.t < t.b + 4));
      if (!at) {
        b.remove();
        continue;
      }
      wall.push({ l: at.l, r: at.l + w, t: at.t, b: at.t + h });
      if (at.way) b.dataset.side = at.way > 0 ? "right" : "left";
      b.style.left = `${at.l}px`;
      b.style.top = `${at.t}px`;
      b.style.setProperty("--foot", at.way ? `${Math.max(3 - h / 2, Math.min(h / 2 - 3, -at.d))}px` : `${x - to}px`);
      b.style.setProperty("--len", `${at.way ? 12 : 12 + at.d}px`);
    }
  }
  names.addEventListener("click", () => {
    const on = tags.hidden;
    tags.hidden = !on;
    names.setAttribute("aria-pressed", String(on));
    if (!on) return hush();
    showNames();
    const n = tags.childElementCount;
    if (n) app.say(n > 1 ? L(`${n} places in the picture, as buttons before this one`, `${n} Orte im Bild, als Tasten vor dieser`) : L("One place in the picture, as a button before this one", "Ein Ort im Bild, als Taste vor dieser"));
  });
  stage.addEventListener("ready", () => !tags.hidden && showNames());

  // ── a click on the picture
  let timer = 0;
  function hush() {
    tell.hidden = true;
  }
  /** hold: it stays until the next click, Escape, or until the focus leaves its name; else it goes by itself. */
  function say(id, x, y, d = {}, hold = false) {
    const [title, body] = TELL[id](d), b = document.createElement("b");
    b.textContent = title;
    tell.replaceChildren(b, body);
    tell.hidden = false;
    const w = tell.offsetWidth, h = tell.offsetHeight, floor = hero.clientHeight - desk.offsetHeight - 52;
    tell.style.left = `${Math.max(16, Math.min(hero.clientWidth - w - 16, x - w / 2))}px`;
    tell.style.top = `${Math.max(72, Math.min(floor - h, y + 22 + h > floor ? y - h - 26 : y + 22))}px`;
    app.say(`${title}. ${body}`);
    clearTimeout(timer);
    if (!hold) timer = setTimeout(hush, 7000);
  }
  tags.addEventListener("focusout", hush);
  document.addEventListener("keydown", (e) => e.key === "Escape" && hush());
  canvas.addEventListener("click", async (e) => {
    const [x, y] = stage.at(e.clientX, e.clientY), t = stage.hit(x, y), r = hero.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
    if (!t?.id) {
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
    canvas.toggleAttribute("data-point", !!t?.id);
  });

  // ── the mice; how it went for the one that was sent is said aloud
  let sent = null;
  $("[data-mouse]").addEventListener("click", () => {
    if (!stage.ready) return;
    if (app.paused) app.setPaused(false);
    sent = stage.fore.send();
  });
  stage.addEventListener("life", ({ detail }) => {
    if (detail.id !== "mouse") return;
    count.hidden = false;
    count.textContent = TALLY(detail.tries);
    if (detail.mouse === sent) app.say(count.textContent);
  });
}
