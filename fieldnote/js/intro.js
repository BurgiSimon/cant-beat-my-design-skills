// The intro, first visit in a tab. While the real field is planted underneath (80,000 blades on a desktop, 30,000 on
// a phone), the cover is drawn in type: wind streaks across a sky of characters, the low sun's glare where the sun
// stands in the photograph, grass in strokes that lean as the wind's waves pass, the seven flowers already standing,
// and the word in rust and amber, exactly where the steel word will stand, filling in as the field is counted. Then
// a gust: the cover's own gust is sent across the meadow, and a front of wind sweeps the type off the screen from the
// left, the word blowing away like seed, and the photograph is there under it.
// Repeat visits, deep links and reduced motion skip it (the inline script in page.html decides; CSS hides it).
import { $, html, calm, fine, loop, emit, stopScroll, resumeScroll, rnd, clamp, damp, lerp, smooth, WIND } from "./core.js";
import { hero, onProgress, hold } from "./hero.js";
import { D, CAP, SUN_SEEN, START, PETALS, CURVE } from "./meadow/config.js";
import { META } from "./meadow/glyphs.js";

// While it plays, the page under it is out of reach (it is under an opaque sheet): no focus, no screen-reader swipe.
const under = () => [...document.querySelectorAll(".skip, [data-header], main, body > footer")];
const release = () => under().forEach((el) => (el.inert = false));
const done = () => {
  release();
  hold("intro", false);
  html.classList.remove("is-intro");
  html.classList.add("is-ready");
  try {
    sessionStorage.setItem("fieldnote:seen", "1");
  } catch {}
  emit("intro:done");
};

export default async function init() {
  clearTimeout(window.__fieldnoteFallback);
  const el = $(".intro");
  const skip = calm || !el || html.classList.contains("is-repeat") || scrollY > innerHeight * 0.5 || getComputedStyle(el).display === "none";
  if (skip) {
    el?.remove();
    done();
    return;
  }
  try {
    await play(el);
  } catch (err) {
    console.error("[fieldnote] intro:", err);
    el.remove();
    resumeScroll();
    done();
  }
}

// ── the type: characters on a grid, drawn from an atlas (one drawImage per cell) ──
const INK = {
  paper: "#f4f2ec",
  grass: "#9aa65c",
  grassDeep: "#5f6d31",
  sun: "#f0b56a",
  rust: "#c96a3b",
  rustDeep: "#a2532e",
  poppy: "#e0472a",
  marigold: "#f0a531",
  scabious: "#a585c4",
  cornflower: "#6f95e0",
};
const COLORS = Object.keys(INK);
const GLYPHS = " .,'`-~:;=+*|/\\()#%@&o";
const WORD_RAMP = ".:-=+*#%@";
const SKY_RAMP = " .-~=";
const SPECIES = ["poppy", "cornflower", "scabious", "marigold"]; // the scene's species numbers, 0..3

async function play(el) {
  html.classList.add("is-intro");
  under().forEach((n) => (n.inert = true));
  stopScroll();
  // A key, a click or a touch is a visitor who has seen enough: the gust comes at once (the photograph stands in for
  // the field if it is not drawn yet).
  let hurry = false;
  let rush;
  const rushed = new Promise((r) => (rush = r));
  const skip = () => {
    hurry = true;
    rush();
  };
  const INPUT = ["keydown", "pointerdown", "wheel", "touchstart"];
  for (const type of INPUT) addEventListener(type, skip, { passive: true });
  const canvas = $("[data-intro-canvas]", el);
  const ctx = canvas.getContext("2d");
  const countEl = $("[data-intro-count]", el);
  const whatEl = $("[data-intro-what]", el);
  const totalEl = $("[data-intro-total]", el);
  const bar = $("[data-intro-bar]", el);
  const q = new URLSearchParams(location.search).get("q");
  const blades = q === "low" || (q !== "high" && !fine) ? 30000 : 80000;
  totalEl.textContent = blades.toLocaleString("en-GB");

  await Promise.race([
    Promise.all([document.fonts.load('500 14px "JetBrains Mono Variable"'), document.fonts.load('600 100px "Bodoni Moda"')]),
    new Promise((r) => setTimeout(r, 1500)),
    rushed,
  ]);

  // ── the grid and what each cell is ──
  let W, H, dpr, cw, ch, fs, cols, rows, atlas, aw, ah;
  let word = null; // per cell: coverage of the word 0..1
  let wordTop = 0;
  let wordBottom = 1;
  let groundY = 0.53;
  let sun = { x: 0.06, y: 0.24 };
  let flowers = [];
  const stage = $("[data-scene]");

  const build = () => {
    W = innerWidth;
    H = innerHeight;
    dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ch = clamp(Math.round(H / 58), 11, 16);
    fs = Math.round(ch * 0.84);
    cw = fs * 0.6;
    cols = Math.ceil(W / cw);
    rows = Math.ceil(H / ch);

    // atlas: every glyph in every colour, once
    aw = Math.ceil(cw * dpr) + 2;
    ah = Math.ceil(ch * dpr) + 2;
    atlas = document.createElement("canvas");
    atlas.width = aw * GLYPHS.length;
    atlas.height = ah * COLORS.length;
    const a = atlas.getContext("2d");
    a.font = `500 ${fs * dpr}px "JetBrains Mono Variable", ui-monospace, monospace`;
    a.textBaseline = "middle";
    a.textAlign = "center";
    COLORS.forEach((c, j) => {
      a.fillStyle = INK[c];
      for (let i = 0; i < GLYPHS.length; i++) a.fillText(GLYPHS[i], i * aw + aw / 2, j * ah + ah / 2 + 0.5);
    });

    // where the steel word will stand: the scene measures it (--title-top, --title-size on its root); before it has,
    // the same rule from the frame's shape
    const cs = stage ? getComputedStyle(stage) : null;
    const size = parseFloat(cs?.getPropertyValue("--title-size")) || W * 0.2;
    const top = parseFloat(cs?.getPropertyValue("--title-top")) || H * 0.3;
    groundY = (parseFloat(cs?.getPropertyValue("--ground")) || 53) / 100;
    const base = top + 0.7625 * size; // the feet of the word (see place() in the scene)

    // the lens, from the word's size: the sun's place in the frame, and the field's depth rows
    const EM = CAP / META.cap;
    const tanH = (EM * W) / (2 * size * D);
    const aspect = W / H;
    const tanV = tanH / aspect;
    const hz = lerp(0.47, 0.53, smooth(clamp((aspect - 0.6) / 0.7))) + 0.03 * smooth(clamp((aspect - 1.9) / 0.5));
    const tanTop = 2 * tanV * hz;
    sun = { x: (SUN_SEEN[0] / -SUN_SEEN[2] / tanH + 1) / 2, y: (tanTop - SUN_SEEN[1] / -SUN_SEEN[2]) / (2 * tanV) };
    const foot = (H + 24) / H;
    flowers = START.map(([u, p], n) => ({
      x: u * W,
      y: (hz + (foot - hz) * p ** CURVE) * H - ch * 1.4,
      color: SPECIES[PETALS.mixed[n % PETALS.mixed.length]],
    }));

    // the word's mask, one pixel per cell
    const m = document.createElement("canvas");
    m.width = cols;
    m.height = rows;
    const mc = m.getContext("2d", { willReadFrequently: true });
    mc.scale(1 / cw, 1 / ch);
    mc.font = `600 ${size}px "Bodoni Moda", serif`;
    if ("letterSpacing" in mc) mc.letterSpacing = `${(-0.03 * size).toFixed(2)}px`;
    mc.textAlign = "center";
    mc.textBaseline = "alphabetic";
    mc.fillStyle = "#fff";
    mc.fillText("Weather", W / 2, base);
    const data = mc.getImageData(0, 0, cols, rows).data;
    word = new Float32Array(cols * rows);
    wordTop = rows;
    wordBottom = 0;
    for (let i = 0; i < cols * rows; i++) {
      word[i] = data[i * 4] / 255;
      if (word[i] > 0.08) {
        const r = (i / cols) | 0;
        wordTop = Math.min(wordTop, r);
        wordBottom = Math.max(wordBottom, r);
      }
    }
  };
  build();
  // the scene sets its measures on the first layout: draw the word again from them once they are there
  let measured = !!(stage && getComputedStyle(stage).getPropertyValue("--title-size"));
  const onResize = () => build();
  addEventListener("resize", onResize);

  const glyph = (g, color, x, y, alpha) => {
    if (alpha <= 0.01) return;
    const gi = GLYPHS.indexOf(g);
    if (gi <= 0) return;
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.drawImage(atlas, gi * aw, COLORS.indexOf(color) * ah, aw, ah, x * dpr - 1, y * dpr - 1, aw, ah);
  };

  // ── progress: the field's own, shown eased; never backwards ──
  let target = 0;
  let shown = 0;
  let stage_ = "start";
  const off = onProgress((p, what) => {
    target = p;
    if (what) stage_ = what;
    // The field is built and its first frame drawn, under the sheet, where nobody sees it: it waits there, still,
    // until the gust (and leaves the machine to the count and the type meanwhile).
    if (what === "live" && !el.classList.contains("is-leaving")) hold("intro");
  });
  const born = performance.now();
  let leaving = null; // the moment the gust began
  const particles = [];
  let finished = false;
  let wall = born; // the count runs on the clock on the wall: a slow device's clamped frames must not stretch it

  await new Promise((resolve) => {
    const cap = setTimeout(() => (target = 1), 11000); // a field that never comes: the photograph will do
    const stop = loop((t, dt) => {
      const nowMs = performance.now();
      const age = (nowMs - born) / 1000;
      const real = Math.min(0.25, (nowMs - wall) / 1000);
      wall = nowMs;
      if (!measured && stage && getComputedStyle(stage).getPropertyValue("--title-size")) {
        measured = true;
        build();
      }
      // shown follows the field, but takes at least a moment to fill, so a fast load still reads as a count
      if (hurry) target = 1;
      shown = hurry ? 1 : Math.min(damp(shown, target, 3.2, real), age / 1.6, 1);
      if (shown > 0.996 && target >= 1) shown = 1;
      countEl.textContent = Math.round(shown * blades).toLocaleString("en-GB");
      bar.style.setProperty("--p", shown.toFixed(4));
      whatEl.textContent = shown >= 1 ? "The field is planted" : stage_ === "compile" || target >= 0.78 ? "Waiting for the light" : "Planting the field";

      if (!leaving && shown >= 1 && (hero.state !== "loading" || target >= 1 || hurry)) {
        leaving = t + (hurry ? 0 : 0.35); // a breath on the finished cover, then the gust
        clearTimeout(cap);
      }
      const lt = leaving ? t - leaving : -1; // seconds since the gust began

      if (lt >= 0 && !el.classList.contains("is-leaving")) {
        el.classList.add("is-leaving");
        el.style.background = "transparent";
        hold("intro", false);
        if (hero.state === "live") hero.scene?.action("gust");
        // the masthead and the cover's furniture arrive as the front clears the screen
        setTimeout(() => {
          release();
          html.classList.remove("is-intro");
          html.classList.add("is-ready");
        }, 450);
      }

      draw(t, lt, dt);

      if (lt > 1.9 && !finished) {
        finished = true;
        stop();
        resolve();
      }
    });

    function draw(t, lt, dt) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      // the front of the gust, left to right across the screen; behind it the page is clear
      const front = lt < 0 ? -1e9 : -0.15 * W + lt * W * 1.25;
      const edge = W * 0.22;
      if (lt >= 0) {
        // the dark ground the type stands on, ahead of the front, feathered into it
        const g = ctx.createLinearGradient(front * dpr, 0, (front + edge) * dpr, 0);
        g.addColorStop(0, "rgba(11,13,12,0)");
        g.addColorStop(1, "rgba(11,13,12,1)");
        ctx.fillStyle = g;
        ctx.fillRect(Math.max(0, front) * dpr, 0, canvas.width, canvas.height);
      }
      const gy = groundY * rows;
      for (let r = 0; r < rows; r++) {
        const y = r * ch;
        for (let c = 0; c < cols; c++) {
          const x = c * cw;
          const i = r * cols + c;
          // what the front has already passed is gone (the word's cells take off instead)
          const behind = x < front;
          const nearFront = clamp((front + edge - x) / edge); // 0 ahead … 1 at the front
          const fade = lt < 0 ? 1 : behind ? 0 : 1 - nearFront * 0.85;
          const cov = word ? word[i] : 0;
          if (cov > 0.1) {
            if (behind) continue; // airborne now (see the particles)
            const k = rnd(i * 3 + 1);
            const on = k < shown * 1.08;
            if (!on) continue;
            // a cell that has just come in flickers through the ramp before it settles, as a teleprinter would
            const since = shown * 1.08 - k;
            const settle = since < 0.05;
            const ramp = WORD_RAMP;
            // the edges in light strokes, the body in a weave of heavy ones (all @ would read as a block)
            const ci = settle ? (Math.random() * ramp.length) | 0 : cov > 0.9 ? ramp.length - 1 - ((rnd(i + 5) * 3) | 0) : Math.min(ramp.length - 1, Math.floor(cov * ramp.length));
            const lit = (r - wordTop) / Math.max(1, wordBottom - wordTop); // amber at the top, rust at the feet
            const color = lit < 0.28 ? "sun" : lit < 0.7 ? "rust" : "rustDeep";
            glyph(ramp[ci], color, x, y, (0.55 + 0.45 * cov) * fade);
            continue;
          }
          if (r < gy - 0.5) {
            // the sky: streaks of wind, running with it; the storm heavier above, the low sun's glare at its place
            const u = x * WIND.x + y * WIND.y;
            const w = -x * WIND.y + y * WIND.x;
            const band = Math.sin(w * 0.11 + Math.sin(u * 0.004 + t * 0.3) * 1.6);
            const streak = Math.max(0, Math.sin(u * 0.022 - t * 3.1 + w * 0.05 + rnd(Math.floor(w / ch)) * 6.28));
            let v = Math.pow(streak, 10) * smooth(clamp(band * 0.5 + 0.5)) * (0.4 + 0.6 * (r / gy));
            const sx = x / W - sun.x;
            const sy = (y / H - sun.y) * (H / W);
            const glare = Math.exp(-(sx * sx + sy * sy) * 190);
            // the glare thins out toward its rim: a cell lights only as often as the glare is strong there
            if (glare > 0.05 && rnd(i * 5 + 3) < 0.25 + glare) {
              const g = glare * (0.8 + 0.2 * Math.sin(t * 1.3 + rnd(i) * 6.28));
              const gi = Math.min(4, 1 + Math.floor(g * 4));
              glyph(" .:+*"[gi], "sun", x, y, (0.18 + 0.75 * g) * fade);
              continue;
            }
            // the horizon glows a little under the storm
            const near = clamp(1 - (gy - r) / 4);
            v = Math.max(v, near * 0.22 * (0.6 + 0.4 * Math.sin(c * 0.7 + t)));
            if (v < 0.08) continue;
            const si = Math.min(SKY_RAMP.length - 1, Math.floor(v * SKY_RAMP.length));
            glyph(SKY_RAMP[si], near > 0.5 ? "sun" : "paper", x, y, (0.18 + 0.4 * v) * fade);
          } else {
            // the field: far rows fine, near rows tall strokes; each blade leans as the wind's waves pass
            const depth = clamp((r - gy) / (rows - gy));
            const wave = Math.sin(c * 0.09 - t * 1.7 + depth * 2) + 0.6 * Math.sin(c * 0.023 - t * 0.6);
            const lean = wave + (lt >= 0 ? 2.4 * nearFront : 0);
            let g;
            if (depth < 0.12) g = rnd(i) < 0.5 ? "." : ",";
            else if (depth < 0.35) g = lean > 0.9 ? "/" : rnd(i) < 0.4 ? "'" : rnd(i + 7) < 0.5 ? ":" : ";";
            else g = lean > 0.6 ? "/" : lean < -1.1 ? "\\" : rnd(i + 3) < 0.15 ? "(" : "|";
            const lit = Math.exp(-Math.pow((x / W - sun.x) * 1.6, 2)) * (1 - depth); // rim light toward the sun
            const color = depth < 0.2 || lit > 0.35 ? "grass" : "grassDeep";
            const a = (0.22 + 0.5 * (1 - depth * 0.6)) * (0.6 + 0.4 * rnd(i + 11)) * fade;
            glyph(g, color, x, y, a);
          }
        }
      }
      // the seven flowers already standing in the field
      for (const f of flowers) {
        if (f.x < front) continue;
        glyph("*", f.color, f.x, f.y, 0.95 * (lt < 0 ? 1 : 1 - clamp((front + edge - f.x) / edge) * 0.8));
        glyph("|", "grass", f.x, f.y + ch, 0.7);
      }

      // the word's cells, taken by the front: off with the wind, lifting, tumbling through the ramp, fading
      if (lt >= 0 && word) {
        for (let r = wordTop; r <= wordBottom; r++) {
          for (let c = 0; c < cols; c++) {
            const i = r * cols + c;
            if (word[i] <= 0.1 || word[i] < 0) continue;
            const x = c * cw;
            if (x >= front) continue;
            word[i] = -1; // gone from the cover, now in the air
            const k = rnd(i * 7 + 5);
            particles.push({
              x,
              y: r * ch,
              vx: (520 + 680 * k) * WIND.x,
              vy: -40 - 160 * rnd(i * 7 + 6) + WIND.y * 300,
              life: 0.9 + 0.8 * rnd(i * 7 + 2),
              age: 0,
              seed: k * 100,
              color: rnd(i + 2) < 0.3 ? "sun" : "rust",
            });
          }
        }
      }
      for (let p = particles.length; p--; ) {
        const q = particles[p];
        q.age += dt;
        if (q.age > q.life) {
          particles.splice(p, 1);
          continue;
        }
        // a little turbulence: the seed curls as it goes
        q.vx += Math.sin(q.seed + q.age * 7) * 220 * dt;
        q.vy += (Math.cos(q.seed * 1.3 + q.age * 5) * 160 - 30) * dt;
        q.x += q.vx * dt;
        q.y += q.vy * dt;
        const life = 1 - q.age / q.life;
        const ci = Math.min(WORD_RAMP.length - 1, Math.floor(life * WORD_RAMP.length));
        glyph(WORD_RAMP[ci], q.color, q.x, q.y, life * 0.95);
      }
      ctx.globalAlpha = 1;
    }
  });

  off();
  for (const type of INPUT) removeEventListener(type, skip);
  removeEventListener("resize", onResize);
  el.remove();
  resumeScroll();
  done();
}
