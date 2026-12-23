// The picker: a line of cards, one per site, each with a still of its hero. Where the cards fit the screen they stand
// in the middle; where they do not, the line is endless: it drifts by itself when the page is left alone, and the
// wheel, a drag or the arrow keys move it. The card under the pointer (or the one with the keyboard's focus) is lit
// and gets a trace in its site's own manner: mist that drifts and parts, a hole torn through the clouds onto a night
// of ASCII, an orbit of light with a streak along its horizon, a halo of coloured cells, a vault dial over rippling
// water, a fan of light streaming back, a drone's viewfinder that steps after the pointer and locks onto it, a
// chestnut burr that follows it in steps and, held still, splits and drops its nut, a skier who follows it down the
// mountain. A chosen card opens into its site: it grows to fill the screen and gives way to the colour the site paints first, so the
// site's own entrance carries on from there. On a phone the cards are a strip that a swipe moves from one to the next.
// Without this script the page is still a row of links.

const list = document.querySelector('.list');
const rows = [...list.querySelectorAll('a')];            // one card per site, as the page has them
const ids = rows.map((a) => a.dataset.id);
const cards = [...rows];                                 // every card in the line; the endless line adds copies
const phone = matchMedia('(max-width: 640px)');          // the phone layout: a strip that scrolls and snaps by itself
const calm = new URLSearchParams(location.search).has('reduced') || matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = () => matchMedia('(hover: hover) and (pointer: fine)').matches;
const mod = (a, m) => ((a % m) + m) % m;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const inside = (r, p) => p && p.x >= r.left && p.x <= r.right && p.y >= r.top && p.y <= r.bottom;
// Hash of an index, 0..1: the same traces on every load.
const rnd = (i) => {
  let t = Math.imul(i + 1, 0x9e3779b9);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// the line: x is where it stands and want where it is going (in cards: 1 is the second card in the middle), v what
// a drag has left it (px a second). spin: see lay(). loop: whether it is endless (the cards do not fit the screen).
const DRIFT = 28;                                        // px a second, when the page is left alone
let loop = false;
let step = 0; let mid = 0; let base = []; let x = Math.min(1, rows.length - 1); let want = x; let v = 0; let spin = 0;
let drifting = false; let down = null; let dragged = false;
let lit = null; let was = -1; let ptr = null; let keys = false;
// the traces (drawn at the foot of this file)
const cv = document.querySelector('.trace'); const g = cv.getContext('2d');
const INK = '244 242 236';
let raf = 0; let last = 0; let clock = 0; let inked = false;
const spot = ids.map(() => null);                        // the card each site's trace is on
const out = ids.map(() => 0);                            // how far each trace has come out, 0 to 1

// ---- the lit card: the one under the pointer or the one with the keyboard's focus, whichever spoke last. On a
// phone it is the card in the middle.
function set(el) {
  if (el === lit) return;
  lit = el; if (el) was = ids.indexOf(el.dataset.id);
  for (const a of cards) a.classList.toggle('is-on', a === el);
  list.classList.toggle('has-on', !!el);
  kick();
}
const under = () => (ptr && document.elementFromPoint(ptr.x, ptr.y)?.closest('.list a')) || null;
const keyed = () => (rows.includes(document.activeElement) && document.activeElement.matches(':focus-visible') ? document.activeElement : null);
const light = () => { if (!phone.matches) set(keys ? keyed() || under() : under() || keyed()); };
const middle = new IntersectionObserver((seen) => { if (phone.matches) for (const e of seen) if (e.isIntersecting) set(e.target); }, { root: list, threshold: 0.6 });
rows.forEach((a) => middle.observe(a));

// ---- the line. While the cards fit the screen they keep their place in the page. When they do not, the line is
// endless: the cards are moved from their place, and copies of them are added until a card can go round from one
// end of the line to the other behind the screen's edges.
function fit() {
  const w = rows[0].offsetWidth; const gap = parseFloat(getComputedStyle(list).columnGap) || 0;
  step = w + gap;
  const wasLoop = loop;
  loop = !phone.matches && rows.length * step - gap > list.clientWidth - 64;
  list.classList.toggle('is-loop', loop);
  if (!loop) {
    for (const a of cards) a.style.transform = '';
    if (wasLoop) { drifting = false; v = 0; }
    return;
  }
  mid = (list.clientWidth - w) / 2;
  while (cards.length < 2 * rows.length || cards.length * step < list.clientWidth + w + step) {
    for (const a of rows) {
      const c = a.cloneNode(true); c.classList.remove('is-on'); c.classList.add('is-copy'); c.tabIndex = -1; c.setAttribute('aria-hidden', 'true');
      c.addEventListener('click', (e) => open(e, c)); list.append(c); cards.push(c);
    }
  }
  base = cards.map((a) => a.offsetLeft);
  lay();
}
// Card i stands in the slots i + spin, modulo the number of cards: in the one of them nearest the middle. spin
// moves every card on by whole sets, which nobody can see; it is how the card that takes the keyboard's focus can
// always be one of the page's own and never a copy.
function lay() {
  const n = cards.length;
  cards.forEach((a, i) => { a.style.transform = `translateX(${(mid + (mod(i + spin - x + n / 2, n) - n / 2) * step - base[i]).toFixed(1)}px)`; });
}

function frame(now) {
  if (phone.matches) { raf = 0; return; }
  const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now; clock += dt;
  if (loop) {
    if (!down) {
      if (drifting && !lit) want += DRIFT * dt / step;                                 // a lit card holds the line still
      if (Math.abs(v) > 4) { want += v * dt / step; v *= Math.exp(-dt * 3.2); } else v = 0;
      x = calm || Math.abs(want - x) < 0.0005 ? want : x + (want - x) * (1 - Math.exp(-dt * 9));
    }
    lay();
  }
  light();
  raf = draw(dt) || (loop && (down || drifting || v || x !== want)) ? requestAnimationFrame(frame) : 0;
}
function kick() { if (!raf && !phone.matches) { last = performance.now(); raf = requestAnimationFrame(frame); } }

// The wheel moves an endless line: sideways always, up and down too unless the page itself has somewhere to scroll.
list.addEventListener('wheel', (e) => {
  if (!loop || e.ctrlKey) return;
  const flat = Math.abs(e.deltaX) > Math.abs(e.deltaY);
  if (!flat && document.documentElement.scrollHeight > innerHeight + 1) return;
  e.preventDefault(); want += (flat ? e.deltaX : e.deltaY) * (e.deltaMode ? 32 : 1) / step; v = 0; kick();
}, { passive: false });

// A drag moves it and lets it run on. (No pointer capture: the click that follows has to reach the card, where a
// click that ends a drag is dropped. A second finger is a pinch, not the drag: the line keeps pinch-zoom.)
list.addEventListener('pointerdown', (e) => { if (!loop || e.button || !e.isPrimary) return; down = { id: e.pointerId, x: e.clientX, t: e.timeStamp }; dragged = false; v = 0; want = x; });
list.addEventListener('dragstart', (e) => e.preventDefault());
const drop = (e) => { if (down?.id !== e.pointerId) return; if (e.timeStamp - down.t > 90) v = 0; down = null; list.classList.remove('is-dragging'); kick(); };
addEventListener('pointermove', (e) => {
  ptr = e.pointerType === 'touch' ? null : { x: e.clientX, y: e.clientY }; keys = false;
  if (down?.id === e.pointerId) {
    const dx = e.clientX - down.x;
    if (e.pointerType === 'mouse' && !e.buttons) drop(e);                              // let go outside the window
    else if (dragged || Math.abs(dx) > 6) {
      dragged = true; list.classList.add('is-dragging');
      x = want = x - dx / step; v = 0.6 * v - 0.4 * dx / Math.max(0.004, (e.timeStamp - down.t) / 1000); down.x = e.clientX; down.t = e.timeStamp;
    }
  }
  light(); kick();
}, { passive: true });
addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
document.documentElement.addEventListener('pointerleave', () => { ptr = null; light(); });

// The arrow keys go from card to card (Enter is the link's own), and on an endless line a card that takes the
// keyboard's focus comes to the middle. Up and down only while the page has nowhere to scroll.
addEventListener('keydown', (e) => {
  const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
  if (!d || e.metaKey || e.ctrlKey || e.altKey) return;
  if (/Up|Down/.test(e.key) && document.documentElement.scrollHeight > innerHeight + 1) return;
  e.preventDefault();
  let k = rows.indexOf(document.activeElement);
  if (!loop) k = k < 0 ? (d > 0 ? 0 : rows.length - 1) : mod(k + d, rows.length);
  else { const slot = Math.round(want) + d; k = mod(slot, rows.length); spin = slot - k; want = slot; v = 0; }
  rows[k].focus({ preventScroll: !phone.matches });
});
rows.forEach((a, i) => {
  a.addEventListener('focus', () => {
    if (loop && a.matches(':focus-visible')) { const n = cards.length; want = i + spin + n * Math.round((want - i - spin) / n); v = 0; }
    if (a.matches(':focus-visible')) keys = true;
    light(); kick();
  });
  a.addEventListener('blur', light);
  a.addEventListener('click', (e) => open(e, a));
});

// ---- left alone for a few seconds, an endless line drifts (on a phone: the strip goes on by a card, once, to show
// that it can: a strip that kept turning would carry the card a screen reader is reading out from under it); any
// input hands it back, and so does focus, which VoiceOver moves as it reads
let idle = 0;
const turn = () => rows[(was + 1) % rows.length].scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
const wake = () => {
  clearTimeout(idle); drifting = false;
  if (!calm) idle = setTimeout(() => {
    if (loop) { drifting = true; kick(); } else if (phone.matches && !list.contains(document.activeElement)) turn();
  }, 4000);
};
for (const type of ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart', 'focusin']) addEventListener(type, wake, { passive: true });

// ---- a chosen card opens into its site: a copy of it grows from where the card is until it is the screen, and on
// the way its still gives way to what the site paints first. A click meant for a new tab stays a plain link.
function open(e, a) {
  if (dragged && e.detail) { e.preventDefault(); return; }   // the click that ends a drag (a key's click has no detail)
  if (calm || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  clearTimeout(idle); drifting = false; v = 0; want = x;
  const r = a.getBoundingClientRect(); const page = document.documentElement;
  const o = document.createElement('div'); o.className = 'opener'; o.dataset.id = a.dataset.id;
  // A site that keeps a visitor's own choice of day or night (Elfwerk does, as elfwerk-theme, on this same origin)
  // paints that one first, whatever the system's colour scheme: the opener ends on it too.
  try { const t = localStorage.getItem(`${a.dataset.id}-theme`); if (t === 'light' || t === 'dark') o.dataset.theme = t; } catch {}
  // And a site whose picture follows the visitor's calendar (Chestene's hero: December to February is winter) opens on
  // that season's colours.
  o.dataset.season = ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'][new Date().getMonth()];
  Object.assign(o.style, { inset: `${r.top}px ${page.clientWidth - r.right}px ${page.clientHeight - r.bottom}px ${r.left}px`, borderRadius: getComputedStyle(a).borderRadius });
  document.body.append(o); o.getBoundingClientRect();   // laid out where it starts
  Object.assign(o.style, { inset: '0px', borderRadius: '0px' }); o.classList.add('is-grown');
  document.body.classList.add('is-opening');
  setTimeout(() => { location.href = a.href; }, 640);
}

// Shown, or shown again on the way back from a site: the page closed up again, and a card that was only clicked
// let go of.
addEventListener('pageshow', () => {
  document.querySelector('.opener')?.remove(); document.body.classList.remove('is-opening');
  const f = document.activeElement; if (cards.includes(f) && !f.matches(':focus-visible')) f.blur();
  wake(); kick();
});
addEventListener('resize', fit);
// A phone turned from upright to sideways (or back) changes the line's whole manner: what was lit and the idle
// timer belong to the old one, so both start again.
phone.addEventListener('change', () => { set(null); wake(); });
fit();

// ---- traces: what the pointer leaves on the lit card, drawn on one canvas over the line (in the colour of the
// type, so they read as lying under it). For a mouse or a pen; a card lit from the keyboard gets a quiet version
// of its own. Each site's trace draws on the card it is on and says whether it has anything left to draw; a site
// without one simply has none.
const TRACES = {
  // Mist: wisps of mist drift across the foot of the card and part around the pointer as it moves through them.
  mist: (() => {
    const at = { x: 0, y: 0, on: false, part: 0 };
    return {
      reset() { at.on = false; at.part = 0; },
      draw(r, o, on, dt) {
        if (o < 0.01) return false;
        const want_ = on && inside(r, ptr) ? ptr : { x: r.left + r.width * (0.5 + 0.32 * Math.sin(clock * 0.37)), y: r.top + r.height * (0.72 + 0.1 * Math.sin(clock * 0.61)) };
        if (!at.on) { at.x = want_.x; at.y = want_.y; at.on = true; }
        const ease = 1 - Math.exp(-dt * 6);
        at.x += (want_.x - at.x) * ease; at.y += (want_.y - at.y) * ease; at.part += ((on ? 1 : 0) - at.part) * ease;
        within(r);
        const N = 16; const top = r.top + r.height * 0.4; const span = r.bottom - top - 4;
        for (let j = 0; j < N; j++) {
          const f = (j + 0.6 * rnd(j + 20)) / N;                   // 0: the highest wisp, 1: the ones along the foot
          const y0 = top + span * f ** 0.75 + (1 - o) * 22;        // they settle into place as they come out
          const amp = 2 + 5 * f; const sp = 0.3 + 0.4 * rnd(j + 40); const ph = rnd(j + 80) * 6.2832;
          // a wisp is a short run of mist, thickest in its middle, and it drifts on with the air (in card widths)
          const len = 0.14 + 0.24 * rnd(j + 200); const c = mod(rnd(j + 120) * 1.8 + clock * (0.02 + 0.03 * rnd(j + 160)), 1.8) - 0.4;
          if (c + len < 0 || c - len > 1) continue;
          const a = (0.1 + 0.42 * f) * o;
          for (const [lift, k] of [[0, 1], [3.5 + 2 * rnd(j + 240), 0.45]]) {   // two strands, the upper one fainter
            const fade = g.createLinearGradient(r.left, 0, r.right, 0);
            for (const [s, m] of [[c - len, 0], [c - len * 0.3, 1], [c + len * 0.3, 1], [c + len, 0]]) fade.addColorStop(clamp(s, 0, 1), `rgb(${INK} / ${a * k * m})`);
            g.beginPath();
            const from = Math.max(-6, Math.floor((c - len) * r.width / 6) * 6); const to = Math.min(r.width + 6, (c + len) * r.width + 6);
            for (let px = from; px <= to; px += 6) {
              const X = r.left + px;
              let Y = y0 - lift + amp * (0.6 * Math.sin(px * 0.017 + clock * sp + ph) + 0.4 * Math.sin(px * 0.043 - clock * sp * 1.7 + ph * 2));
              const dy = Y - at.y; const d = Math.hypot((X - at.x) * 0.8, dy);
              if (d < 130) Y += Math.sign(dy || 1) * (1 - d / 130) ** 2 * 40 * at.part;   // a hand through mist: it opens round it
              if (px === from) g.moveTo(X, Y); else g.lineTo(X, Y);
            }
            g.strokeStyle = fade; g.stroke();
          }
        }
        g.restore();
        return true;
      },
    };
  })(),

  // Nelson: a hole tears open in the clouds where the pointer is, as the page's own hero tears its paper, and behind
  // it is a night of drifting ASCII cloud, the field the page sets behind "How it works". Its rim scrambles as it
  // goes, the way that field decodes; lit with no pointer on it, the hole wanders.
  nelson: (() => {
    const at = { x: 0, y: 0, on: false };
    const EDGE = Array.from({ length: 44 }, (_, i) => rnd(i + 300));
    const RAMP = [' ', ' ', '·', '.', ':', '-', '~', '=', '+', '*', '#', '%'];
    const SCRAMBLE = [...':-~=+*#%/\\|<>^'];
    const smooth = (t) => t * t * (3 - 2 * t);
    const hash = (i, j) => rnd(Math.imul(i, 73856093) ^ Math.imul(j, 19349663));
    const noise = (px, py) => {
      const i = Math.floor(px); const j = Math.floor(py); const u = smooth(px - i); const w = smooth(py - j);
      const a = hash(i, j); const b = hash(i + 1, j); const c = hash(i, j + 1); const d = hash(i + 1, j + 1);
      return a + (b - a) * u + (c - a) * w + (a - b - c + d) * u * w;
    };
    const cloud = (px, py) => 0.6 * noise(px, py) + 0.28 * noise(px * 2.1 + 5.2, py * 2.1 - 1.3) + 0.12 * noise(px * 4.3 - 2.7, py * 4.3 + 8.1);
    const CW = 8; const CH = 14;                                   // a glyph's cell, px
    return {
      reset() { at.on = false; },
      draw(r, o, on, dt) {
        if (o < 0.01) return false;
        const want_ = on && inside(r, ptr) ? ptr : { x: r.left + r.width * (0.5 + 0.24 * Math.sin(clock * 0.43)), y: r.top + r.height * (0.46 + 0.16 * Math.sin(clock * 0.71)) };
        if (!at.on) { at.x = want_.x; at.y = want_.y; at.on = true; }
        const ease = 1 - Math.exp(-dt * 7);
        at.x += (want_.x - at.x) * ease; at.y += (want_.y - at.y) * ease;
        const R = Math.min(118, r.width * 0.27) * o ** 1.5;         // it tears open as the card lights, and closes after
        if (R < 2) return true;
        within(r);
        g.beginPath();
        for (let i = 0; i <= EDGE.length; i++) {
          const a = (i / EDGE.length) * 6.2832; const k = R * (0.9 + 0.13 * EDGE[i % EDGE.length] + 0.04 * Math.sin(a * 3 + 1));
          if (i) g.lineTo(at.x + k * Math.cos(a), at.y + k * Math.sin(a)); else g.moveTo(at.x + k, at.y);
        }
        g.closePath();
        g.fillStyle = `rgb(8 11 18 / ${0.9 * Math.min(1, o * 1.4)})`; g.fill();
        g.save(); g.clip();
        g.font = '500 11px "JetBrains Mono Variable", ui-monospace, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
        const tick = Math.floor(clock * 14);
        for (let cy = Math.floor((at.y - R - r.top) / CH); cy <= Math.ceil((at.y + R - r.top) / CH); cy++) {
          for (let cx = Math.floor((at.x - R - r.left) / CW); cx <= Math.ceil((at.x + R - r.left) / CW); cx++) {
            const X = r.left + cx * CW + CW / 2; const Y = r.top + cy * CH + CH / 2;
            const d = Math.hypot(X - at.x, Y - at.y) / R;
            if (d > 1.05) continue;
            const lv = Math.floor(clamp((cloud(cx * 0.16 + clock * 0.22, cy * 0.27 + clock * 0.05) - 0.3) / 0.46, 0, 0.999) * RAMP.length);
            let ch = RAMP[lv]; let t = lv / (RAMP.length - 1); let alpha = 0.3 + 0.6 * t;
            if (d > 0.74 && rnd(cx * 131 + cy * 977 + tick * 7) < 0.45) { ch = SCRAMBLE[Math.floor(rnd(cx * 31 + cy * 17 + tick) * SCRAMBLE.length)]; alpha = 0.55; t = 0.2; }
            else if (ch === ' ' && rnd(cx * 7 + cy * 1301) < 0.05) { ch = rnd(cx + cy * 3) < 0.5 ? '+' : '·'; t = 0.9; alpha = 0.35 + 0.45 * Math.sin(clock * 3 + rnd(cx * 5 + cy) * 6.28) ** 2; }   // a star in the clear
            if (ch === ' ') continue;
            g.fillStyle = `rgb(${Math.round(244 - 104 * t)} ${Math.round(242 - 46 * t)} ${Math.round(236 + 15 * t)} / ${alpha * o})`;   // from the type's white to Nelson's light blue
            g.fillText(ch, X, Y);
          }
        }
        g.restore();
        g.strokeStyle = `rgb(250 248 242 / ${0.85 * o})`; g.lineWidth = 2; g.stroke(); g.lineWidth = 1;   // the paper's torn edge
        g.restore();
        return true;
      },
    };
  })(),

  // AsterPay: an orbit closes round the pointer from its top, the way the hero's rings draw themselves, with two
  // lights going round it and a tilted orbit through it; along that orbit's horizon a streak of light sweeps in
  // from the right and dims at the left, as the hero's does. Lit with no pointer on it, the orbit wanders.
  asterpay: (() => {
    const at = { x: 0, y: 0, on: false };
    const WARM = '255 190 165';
    return {
      reset() { at.on = false; },
      draw(r, o, on, dt) {
        if (o < 0.01) return false;
        const want_ = on && inside(r, ptr) ? ptr : { x: r.left + r.width * (0.5 + 0.2 * Math.sin(clock * 0.41)), y: r.top + r.height * (0.48 + 0.14 * Math.sin(clock * 0.67)) };
        if (!at.on) { at.x = want_.x; at.y = want_.y; at.on = true; }
        const ease = 1 - Math.exp(-dt * 6);
        at.x += (want_.x - at.x) * ease; at.y += (want_.y - at.y) * ease;
        const R = Math.min(100, r.width * 0.22) * (0.85 + 0.15 * o);
        within(r);
        // the ring, closing from its top both ways as the card lights
        const top = -Math.PI / 2; const span = Math.PI * Math.min(1, o * 1.15);
        g.strokeStyle = `rgb(${WARM} / ${0.6 * o})`; g.lineWidth = 1;
        g.beginPath(); g.arc(at.x, at.y, R, top - span, top + span); g.stroke();
        // the tilted orbit through it
        g.strokeStyle = `rgb(${WARM} / ${0.32 * o})`;
        g.beginPath(); g.ellipse(at.x, at.y + R * 0.18, R * 1.6, R * 0.4, -0.1, 0, Math.PI * 2 * Math.min(1, o * 1.15)); g.stroke();
        // two lights going round
        for (const [phase, speed] of [[0.3, 0.9], [2.6, -0.55]]) {
          const a = phase + clock * speed; const x = at.x + Math.cos(a) * R; const y = at.y + Math.sin(a) * R;
          const halo = g.createRadialGradient(x, y, 0, x, y, 10);
          halo.addColorStop(0, `rgb(255 244 236 / ${o})`); halo.addColorStop(0.35, `rgb(255 150 118 / ${0.55 * o})`); halo.addColorStop(1, 'rgb(255 90 54 / 0)');
          g.fillStyle = halo; g.beginPath(); g.arc(x, y, 10, 0, Math.PI * 2); g.fill();
        }
        // the streak, on the orbit's horizon: in from the right edge, easing out, then dimming where it rests
        const k = (clock * 0.32) % 1; const run = Math.min(1, k / 0.55); const e = 1 - (1 - run) ** 3;
        const hx = r.right + 20 - (r.width + 10) * e; const hy = at.y + R * 0.18; const fade = o * (k < 0.55 ? Math.min(1, k * 8) : 1 - (k - 0.55) / 0.45);
        const tail = g.createLinearGradient(hx, 0, hx + 170, 0);
        tail.addColorStop(0, `rgb(255 232 220 / ${0.95 * fade})`); tail.addColorStop(0.25, `rgb(255 150 110 / ${0.5 * fade})`); tail.addColorStop(1, 'rgb(255 90 54 / 0)');
        g.strokeStyle = tail; g.lineWidth = 1.6; g.beginPath(); g.moveTo(hx, hy); g.lineTo(hx + 170, hy); g.stroke();
        g.restore();
        return true;
      },
    };
  })(),

  // OQURO: the vault dial of its preloader closes round the pointer, its long ticks catching up one by one, and the
  // pointer drops rings into the water under it, as the light sections of the page do. Lit with no pointer on it,
  // the dial wanders.
  oquro: (() => {
    const at = { x: 0, y: 0, on: false, px: 0, py: 0, turn: 0 };
    const DARK = '34 34 34';   // its still is pale water, so this one is drawn in OQURO's ink, not the picker's white
    const rings = [];
    return {
      reset() { at.on = false; rings.length = 0; },
      draw(r, o, on, dt) {
        if (o < 0.01 && !rings.length) return false;
        const want_ = on && inside(r, ptr) ? ptr : { x: r.left + r.width * (0.5 + 0.22 * Math.sin(clock * 0.39)), y: r.top + r.height * (0.3 + 0.1 * Math.sin(clock * 0.63)) };
        if (!at.on) { at.x = at.px = want_.x; at.y = at.py = want_.y; at.on = true; }
        const ease = 1 - Math.exp(-dt * 6);
        at.x += (want_.x - at.x) * ease; at.y += (want_.y - at.y) * ease;
        // a ring wherever the pointer has travelled far enough, and a slow one now and then
        if (o > 0.5 && (Math.hypot(at.x - at.px, at.y - at.py) > 46 || rnd(Math.floor(clock * 2)) < dt * 1.2)) { rings.push({ x: at.x, y: at.y, t: 0 }); at.px = at.x; at.py = at.y; }
        within(r);
        for (let i = rings.length - 1; i >= 0; i--) {
          const q = rings[i]; q.t += dt;
          if (q.t > 1.8) { rings.splice(i, 1); continue; }
          const k = q.t / 1.8;
          g.strokeStyle = `rgb(${DARK} / ${0.32 * (1 - k) ** 2})`;
          g.beginPath(); g.ellipse(q.x, q.y, 14 + k * 120, (14 + k * 120) * 0.42, 0, 0, Math.PI * 2); g.stroke();
        }
        // the dial: sixty ticks, every fifth long, closing round from the top as the card lights, turning slowly
        const R = Math.min(64, r.width * 0.16);
        at.turn += dt * (0.25 + 0.6 * (on ? 1 : 0));
        const shown = Math.floor(60 * Math.min(1, o * 1.1));
        for (let i = 0; i < shown; i++) {
          const long = i % 5 === 0; const a = -Math.PI / 2 + (i / 60) * Math.PI * 2 + at.turn;
          const r0 = R - (long ? 13 : 7); const r1 = R;
          g.strokeStyle = `rgb(${DARK} / ${(long ? 0.9 : 0.45) * o})`;
          g.beginPath(); g.moveTo(at.x + Math.cos(a) * r0, at.y + Math.sin(a) * r0); g.lineTo(at.x + Math.cos(a) * r1, at.y + Math.sin(a) * r1); g.stroke();
        }
        // and the mark in its middle: a hub with eight knobs
        g.fillStyle = `rgb(${DARK} / ${0.9 * o})`;
        g.beginPath(); g.arc(at.x, at.y, 5.5, 0, Math.PI * 2); g.fill();
        for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 - at.turn * 2; g.beginPath(); g.arc(at.x + Math.cos(a) * 11, at.y + Math.sin(a) * 11, 2, 0, Math.PI * 2); g.fill(); }
        g.restore();
        return true;
      },
    };
  })(),

  // OFFFORM: the hero's lines meet at the pointer, a rule down and a rule across, and the hero's ring closes round
  // that point from its top with a light running it; move fast and speed lines stream off behind the pointer, the
  // way the sprinter smears. Lit with no pointer on it, the point wanders.
  offform: (() => {
    const at = { x: 0, y: 0, on: false, vx: 0, a: -0.7 };
    const LINE = '255 226 210';
    return {
      reset() { at.on = false; at.vx = 0; },
      draw(r, o, on, dt) {
        if (o < 0.01) return false;
        const want_ = on && inside(r, ptr) ? ptr : { x: r.left + r.width * (0.5 + 0.22 * Math.sin(clock * 0.47)), y: r.top + r.height * (0.5 + 0.14 * Math.sin(clock * 0.73)) };
        if (!at.on) { at.x = want_.x; at.y = want_.y; at.on = true; }
        const ease = 1 - Math.exp(-dt * 7);
        const nx = at.x + (want_.x - at.x) * ease;
        at.vx += ((nx - at.x) / Math.max(dt, 0.001) - at.vx) * Math.min(1, dt * 10);
        at.x = nx; at.y += (want_.y - at.y) * ease;
        within(r);
        // the two rules, drawn out from the point as the card lights
        const span = Math.min(1, o * 1.2);
        g.strokeStyle = `rgb(${LINE} / ${0.45 * o})`; g.lineWidth = 1;
        g.beginPath();
        g.moveTo(at.x, at.y - r.height * span); g.lineTo(at.x, at.y + r.height * span);
        g.moveTo(at.x - r.width * span, at.y); g.lineTo(at.x + r.width * span, at.y);
        g.stroke();
        // the ring, closing from its top both ways, and the light that runs it (quicker while the pointer moves)
        const R = Math.min(120, r.width * 0.26) * (0.9 + 0.1 * o);
        const top = -Math.PI / 2; const arc = Math.PI * span;
        g.strokeStyle = `rgb(${LINE} / ${0.7 * o})`;
        g.beginPath(); g.arc(at.x, at.y, R, top - arc, top + arc); g.stroke();
        at.a += dt * (0.6 + Math.min(6, Math.abs(at.vx) / 120));
        const lx = at.x + Math.cos(at.a) * R; const ly = at.y + Math.sin(at.a) * R;
        g.fillStyle = `rgb(255 255 255 / ${o})`; g.beginPath(); g.arc(lx, ly, 3.5, 0, Math.PI * 2); g.fill();
        g.fillStyle = `rgb(255 255 255 / ${0.18 * o})`; g.beginPath(); g.arc(lx, ly, 8, 0, Math.PI * 2); g.fill();
        // speed lines, streaming back from the point
        const sp = Math.min(1, Math.abs(at.vx) / 900);
        if (sp > 0.02) {
          const dir = at.vx > 0 ? -1 : 1;
          for (let i = 0; i < 7; i++) {
            const y = at.y + (i - 3) * 9 + (rnd(i + 500) - 0.5) * 6;
            const len = (60 + 140 * rnd(i + 520)) * sp;
            const x0 = at.x + dir * (8 + 20 * rnd(i + 540));
            const grad = g.createLinearGradient(x0, 0, x0 + dir * len, 0);
            grad.addColorStop(0, `rgb(255 255 255 / ${0.75 * sp * o})`); grad.addColorStop(1, 'rgb(255 255 255 / 0)');
            g.strokeStyle = grad; g.lineWidth = 1.4;
            g.beginPath(); g.moveTo(x0, y); g.lineTo(x0 + dir * len, y); g.stroke();
          }
        }
        g.restore();
        return true;
      },
    };
  })(),
};

// UnoRouter: the pointer is a halo of cells on the site's 8 px grid, in rings that step yellow → orange → pink →
// magenta outwards as its hero's art does, thinning to scattered pixels at the edge. Lit with no pointer on it, the
// halo wanders.
TRACES.unorouter = (() => {
  const at = { x: 0, y: 0, on: false };
  const HOT = ['255 203 0', '255 117 0', '255 34 131', '232 36 255'];
  const C = 8;
  return {
    reset() { at.on = false; },
    draw(r, o, on, dt) {
      if (o < 0.01) return false;
      const want_ = on && inside(r, ptr) ? ptr : { x: r.left + r.width * (0.5 + 0.22 * Math.sin(clock * 0.47)), y: r.top + r.height * (0.45 + 0.15 * Math.sin(clock * 0.73)) };
      if (!at.on) { at.x = want_.x; at.y = want_.y; at.on = true; }
      const ease = 1 - Math.exp(-dt * 7);
      at.x += (want_.x - at.x) * ease; at.y += (want_.y - at.y) * ease;
      const R = Math.min(120, r.width * 0.28) * o;
      if (R < 4) return true;
      within(r);
      const tick = Math.floor(clock * 9);
      for (let cy = Math.floor((at.y - R) / C); cy <= Math.ceil((at.y + R) / C); cy++) {
        for (let cx = Math.floor((at.x - R) / C); cx <= Math.ceil((at.x + R) / C); cx++) {
          const X = cx * C; const Y = cy * C; const d = Math.hypot(X + C / 2 - at.x, Y + C / 2 - at.y) / R;
          if (d > 1) continue;
          if (rnd(cx * 977 + cy * 131 + tick * 3) < d * d * 0.9) continue;      // scattered towards the edge
          const k = mod(Math.floor(d * 4.5 - clock * 1.6), 4);
          g.fillStyle = `rgb(${HOT[k]} / ${(0.95 * (1 - d * d) * o).toFixed(3)})`;
          g.fillRect(X + 0.5, Y + 0.5, C - 1, C - 1);
        }
      }
      g.restore();
      return true;
    },
  };
})();

// Crestora: the pointer is the car. A fan of lanes in the road's spectrum streams back from it to the card's right
// edge, opening as it goes, with dashes running along them the way the road's light runs past the car. Lit with
// no pointer on it, the car wanders.
TRACES.crestora = (() => {
  const at = { x: 0, y: 0, on: false };
  const BANDS = ['58 109 255', '35 211 255', '32 214 155', '255 177 61', '255 59 59', '255 122 217'];
  return {
    reset() { at.on = false; },
    draw(r, o, on, dt) {
      if (o < 0.01) return false;
      const want_ = on && inside(r, ptr) ? ptr : { x: r.left + r.width * (0.36 + 0.14 * Math.sin(clock * 0.47)), y: r.top + r.height * (0.56 + 0.12 * Math.sin(clock * 0.73)) };
      if (!at.on) { at.x = want_.x; at.y = want_.y; at.on = true; }
      const ease = 1 - Math.exp(-dt * 6);
      at.x += (want_.x - at.x) * ease; at.y += (want_.y - at.y) * ease;
      within(r);
      const N = 30; const len = r.right + 12 - at.x; const spread = r.height * 0.5 * o;
      for (let i = 0; i < N; i++) {
        const f = i / (N - 1) - 0.5;                                    // across the fan, top to bottom
        const c = BANDS[Math.min(BANDS.length - 1, Math.floor((f + 0.5) * BANDS.length))];
        const y1 = at.y + f * spread; const bend = f * spread * 0.35;
        // a lane: from the car, easing out to its place at the card's edge
        const path = (t) => [at.x + len * t, at.y + (y1 - at.y) * (1 - (1 - t) ** 2) - bend * t * (1 - t)];
        const fade = g.createLinearGradient(at.x, 0, r.right, 0);
        fade.addColorStop(0, `rgb(${c} / 0)`); fade.addColorStop(0.12, `rgb(${c} / ${0.55 * o})`); fade.addColorStop(1, `rgb(${c} / ${0.25 * o})`);
        g.strokeStyle = fade; g.lineWidth = 1; g.beginPath();
        for (let k = 0; k <= 24; k++) { const [x, y] = path(k / 24); if (k) g.lineTo(x, y); else g.moveTo(x, y); }
        g.stroke();
        // its dashes, running back and growing as they go (as if coming nearer)
        for (let d = 0; d < 3; d++) {
          const t = mod(clock * (0.35 + 0.25 * rnd(i + 400)) + rnd(i * 3 + d + 500) , 1);
          const [x, y] = path(t); const [x2, y2] = path(Math.min(1, t + 0.02 + 0.06 * t));
          g.strokeStyle = `rgb(255 255 255 / ${0.85 * o * Math.min(1, t * 6)})`; g.lineWidth = 1.2;
          g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke();
        }
      }
      g.lineWidth = 1;
      g.restore();
      return true;
    },
  };
})();

// Lansen: the pointer walks through its meadow. Iris petals (square pixels, the logo's own) lift off round it and
// drift away on the breeze, and the logo's 4 × 4 checker glows faintly under it. Lit with no pointer on it, the walker
// wanders along the river.
TRACES.lansen = (() => {
  const at = { x: 0, y: 0, on: false, px: 0, py: 0 };
  const PETALS = ['95 95 228', '125 92 242', '185 168 255', '255 255 255'];
  const live = [];
  let seed = 0;
  return {
    reset() { at.on = false; live.length = 0; },
    draw(r, o, on, dt) {
      if (o < 0.01 && !live.length) return false;
      const want_ = on && inside(r, ptr) ? ptr : { x: r.left + r.width * (0.5 + 0.2 * Math.sin(clock * 0.41)), y: r.top + r.height * (0.68 + 0.1 * Math.sin(clock * 0.67)) };
      if (!at.on) { at.x = at.px = want_.x; at.y = at.py = want_.y; at.on = true; }
      const ease = 1 - Math.exp(-dt * 7);
      at.x += (want_.x - at.x) * ease; at.y += (want_.y - at.y) * ease;
      // petals: more when the walker moves, a few always
      const moved = Math.hypot(at.x - at.px, at.y - at.py);
      at.px = at.x; at.py = at.y;
      let n = o * (moved * 0.35 + dt * 10);
      while (n > 0 && live.length < 160) {
        if (n < 1 && rnd(seed * 7.3 + 11) > n) break;
        seed++;
        const a = rnd(seed * 3.1) * 6.2832; const d = 6 + 26 * rnd(seed * 5.7);
        live.push({ x: at.x + Math.cos(a) * d, y: at.y + Math.sin(a) * d * 0.6, vx: 10 + 30 * rnd(seed * 1.9), vy: -12 - 26 * rnd(seed * 2.3),
          s: [3, 4, 4, 5][Math.floor(rnd(seed * 4.1) * 4)], c: PETALS[Math.floor(rnd(seed * 6.7) * PETALS.length)], life: 0, max: 1.4 + 1.6 * rnd(seed * 8.9), ph: rnd(seed) * 6.2832 });
        n -= 1;
      }
      within(r);
      // the logo's checker, faint, under the walker
      const C = 7; const R = 3;
      for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
        if ((i + j) & 1) continue;
        const dd = Math.hypot(i, j) / (R + 0.5);
        if (dd > 1) continue;
        g.fillStyle = `rgb(95 95 228 / ${(0.32 * (1 - dd) * o).toFixed(3)})`;
        g.fillRect(Math.round(at.x / C + i) * C, Math.round(at.y / C + j) * C, C - 1, C - 1);
      }
      for (let k = live.length - 1; k >= 0; k--) {
        const p = live[k];
        p.life += dt;
        if (p.life > p.max) { live.splice(k, 1); continue; }
        // the breeze carries them right and up, with a flutter
        p.vx += (24 - p.vx) * dt * 0.8; p.vy += (-8 - p.vy) * dt * 0.6;
        p.x += (p.vx + Math.sin(clock * 3 + p.ph) * 14) * dt; p.y += (p.vy + Math.cos(clock * 2.4 + p.ph) * 8) * dt;
        const f = p.life / p.max; const alpha = Math.min(1, p.life * 6) * (1 - f) ** 1.4 * Math.max(o, 0.25);
        g.fillStyle = `rgb(${p.c} / ${(0.9 * alpha).toFixed(3)})`;
        g.fillRect(Math.round(p.x), Math.round(p.y), p.s, p.s);
      }
      g.restore();
      return true;
    },
  };
})();

// Meridian: a short length of track runs under the pointer, sleepers going by, and the pointer chuffs: puffs of
// engraved steam (lumpy outlines with a crescent of hatching) that billow, rise and drift back as it moves on.
TRACES.meridian = (() => {
  const at = { x: 0, y: 0, on: false, px: 0, run: 0, beat: 0 };
  const puffs = [];
  let seed = 0;
  const lobe = (x, y, rad, ph, a) => {
    g.beginPath();
    for (let k = 0; k <= 28; k++) {
      const t = (k / 28) * 6.2832;
      const q = rad * (1 + 0.07 * Math.sin(t * 3 + ph) + 0.05 * Math.sin(t * 5 - ph * 2));
      const X = x + Math.cos(t) * q; const Y = y + Math.sin(t) * q;
      if (k) g.lineTo(X, Y); else g.moveTo(X, Y);
    }
    g.strokeStyle = `rgb(243 232 210 / ${(0.8 * a).toFixed(3)})`; g.stroke();
    // its shadow side: a few arcs inside the lower right
    const n = Math.min(5, 1 + Math.round(rad * 0.12));
    g.strokeStyle = `rgb(243 232 210 / ${(0.38 * a).toFixed(3)})`;
    for (let i = 1; i <= n; i++) { g.beginPath(); g.arc(x - rad * 0.08 * i, y - rad * 0.06 * i, rad * (1 - 0.13 * i), 0.15, 1.75); g.stroke(); }
  };
  return {
    reset() { at.on = false; puffs.length = 0; },
    draw(r, o, on, dt) {
      if (o < 0.01 && !puffs.length) return false;
      const want_ = on && inside(r, ptr) ? ptr : { x: r.left + r.width * (0.5 + 0.3 * Math.sin(clock * 0.33)), y: r.top + r.height * (0.66 + 0.06 * Math.sin(clock * 0.57)) };
      if (!at.on) { at.x = at.px = want_.x; at.y = want_.y; at.on = true; }
      const ease = 1 - Math.exp(-dt * 6);
      at.x += (want_.x - at.x) * ease; at.y += (want_.y - at.y) * ease;
      const speed = (at.x - at.px) / Math.max(dt, 1e-3); at.px = at.x;
      at.run += speed * dt;
      // a chuff every so many px travelled, and a slow one standing still
      at.beat += dt * 1.6 + Math.abs(speed) * dt * 0.035;
      while (at.beat >= 1 && o > 0.05 && puffs.length < 40) {
        at.beat -= 1; seed++;
        puffs.push({ x: at.x + 4, y: at.y - 14, vx: -speed * 0.25 - 10 - 14 * rnd(seed * 3.3), vy: -26 - 22 * rnd(seed * 1.7), r: 3, grow: 13 + 12 * rnd(seed * 5.1), life: 0, max: 1.6 + 1.2 * rnd(seed * 7.9), ph: rnd(seed) * 6.28 });
      }
      at.beat = Math.min(at.beat, 1);
      within(r);
      // the track: two rails and their sleepers, fading out either side of the pointer
      const half = 120; const ty = at.y + 6;
      const fade = g.createLinearGradient(at.x - half, 0, at.x + half, 0);
      fade.addColorStop(0, 'rgb(243 232 210 / 0)'); fade.addColorStop(0.5, `rgb(243 232 210 / ${(0.55 * o).toFixed(3)})`); fade.addColorStop(1, 'rgb(243 232 210 / 0)');
      g.strokeStyle = fade; g.beginPath(); g.moveTo(at.x - half, ty); g.lineTo(at.x + half, ty); g.moveTo(at.x - half, ty + 5); g.lineTo(at.x + half, ty + 5);
      for (let sx = mod(-at.run, 9) - half; sx <= half; sx += 9) { g.moveTo(at.x + sx, ty - 1); g.lineTo(at.x + sx - 2, ty + 7); }
      g.stroke();
      for (let k = puffs.length - 1; k >= 0; k--) {
        const p = puffs[k];
        p.life += dt;
        if (p.life > p.max) { puffs.splice(k, 1); continue; }
        p.vx *= 1 - dt * 1.2; p.vy *= 1 - dt * 0.9;
        p.x += (p.vx - 8) * dt; p.y += (p.vy - 6) * dt;
        const f = p.life / p.max;
        const rad = p.r + p.grow * (1 - (1 - Math.min(1, p.life * 1.4)) ** 3);
        lobe(p.x, p.y, rad, p.ph + p.life * 0.6, Math.min(1, p.life * 8) * (1 - f) ** 1.3 * Math.max(o, 0.3));
      }
      g.restore();
      return true;
    },
  };
})();

// Fieldnote: the pointer sows its cover's meadow. Blades of grass spring up in its wake and lean with the wind (from
// the left, as on the cover), bending away from the pointer as it passes; now and then one flowers in the issue's own
// colours (poppy, marigold, scabious, cornflower), and seed heads let go of their down, which blows off to the right.
// Lit with no pointer on it, the sower walks the field.
TRACES.fieldnote = (() => {
  const at = { x: 0, y: 0, on: false };
  const FLOWERS = ['201 58 32', '227 155 45', '140 107 168', '76 116 198'];
  const blades = []; const down = [];
  let seed = 0; let tick = 0;
  return {
    reset() { at.on = false; blades.length = 0; down.length = 0; },
    draw(r, o, on, dt) {
      if (o < 0.01 && !blades.length && !down.length) return false;
      tick++;
      const want_ = on && inside(r, ptr) ? ptr : { x: r.left + r.width * (0.5 + 0.3 * Math.sin(clock * 0.29)), y: r.top + r.height * (0.7 + 0.08 * Math.sin(clock * 0.53)) };
      if (!at.on) { at.x = want_.x; at.y = want_.y; at.on = true; }
      const fx = at.x; const fy = at.y;
      const ease = 1 - Math.exp(-dt * 7);
      at.x += (want_.x - at.x) * ease; at.y += (want_.y - at.y) * ease;
      // a row is sown along the way it came: more as it moves, a few always
      let n = o * (Math.hypot(at.x - fx, at.y - fy) * 0.3 + dt * 8);
      while (n > 0 && blades.length < 180) {
        if (n < 1 && rnd(tick * 13 + 5) > n) break;
        seed++;
        const t = rnd(seed * 3 + 1);
        const flower = rnd(seed * 5 + 2) < 0.1;
        blades.push({ x: fx + (at.x - fx) * t + (rnd(seed * 7 + 3) - 0.5) * 22, y: fy + (at.y - fy) * t + 8 + (rnd(seed * 11 + 4) - 0.5) * 10,
          h: (flower ? 18 : 9) + 16 * rnd(seed * 13 + 5), lean: 0.18 + 0.3 * rnd(seed * 17 + 6), ph: rnd(seed * 19 + 7) * 6.2832,
          c: flower ? FLOWERS[Math.floor(rnd(seed * 23 + 8) * FLOWERS.length)] : null, shed: !flower && rnd(seed * 29 + 9) < 0.16,
          life: 0, max: 1.8 + 1.4 * rnd(seed * 31 + 10) });
        n -= 1;
      }
      within(r);
      for (let k = blades.length - 1; k >= 0; k--) {
        const b = blades[k];
        b.life += dt;
        if (b.life > b.max) { blades.splice(k, 1); continue; }
        const grow = 1 - (1 - Math.min(1, b.life * 3.2)) ** 3;   // it springs up, then stands
        const f = b.life / b.max; const a = (1 - f) ** 1.2 * Math.max(o, 0.25);
        // the wind leans it right and the gusts sway it; close by, the pointer pushes it away
        const near = Math.max(0, 1 - Math.hypot(b.x - at.x, b.y - at.y) / 60);
        const ang = b.lean + 0.14 * Math.sin(clock * 2.3 + b.ph + b.x * 0.02) + near * 0.5 * Math.sign(b.x - at.x || 1);
        const h = b.h * grow; const tx = b.x + Math.sin(ang) * h; const ty = b.y - Math.cos(ang) * h;
        g.beginPath(); g.moveTo(b.x, b.y); g.quadraticCurveTo(b.x + Math.sin(ang * 0.4) * h * 0.5, b.y - h * 0.55, tx, ty);
        g.strokeStyle = `rgb(${INK} / ${(0.75 * a).toFixed(3)})`; g.stroke();
        if (b.c && grow > 0.6) { g.fillStyle = `rgb(${b.c} / ${(0.95 * a).toFixed(3)})`; g.beginPath(); g.arc(tx, ty, 2.6 * grow, 0, 6.2832); g.fill(); }
        if (b.shed && f > 0.35 && down.length < 50) {   // a seed head lets go of its down, once
          b.shed = false; seed++;
          down.push({ x: tx, y: ty, vx: 22 + 26 * rnd(seed * 37 + 11), vy: -10 - 14 * rnd(seed * 41 + 12), ph: rnd(seed * 43 + 13) * 6.2832, life: 0, max: 1.8 + 1.4 * rnd(seed * 47 + 14) });
        }
      }
      // thistledown: a speck with its fine hairs, carried right and up on the wind with a flutter
      for (let k = down.length - 1; k >= 0; k--) {
        const p = down[k];
        p.life += dt;
        if (p.life > p.max) { down.splice(k, 1); continue; }
        p.vx += (34 - p.vx) * dt * 0.7; p.vy += (-6 - p.vy) * dt * 0.5;
        p.x += (p.vx + Math.sin(clock * 2.6 + p.ph) * 8) * dt; p.y += (p.vy + Math.cos(clock * 3.1 + p.ph) * 6) * dt;
        const a = Math.min(1, p.life * 5) * (1 - p.life / p.max) ** 1.3 * Math.max(o, 0.25);
        g.strokeStyle = `rgb(${INK} / ${(0.6 * a).toFixed(3)})`; g.beginPath();
        for (let i = 0; i < 6; i++) { const q = i * 1.0472 + p.life * 1.5 + p.ph; g.moveTo(p.x, p.y); g.lineTo(p.x + Math.cos(q) * 3.2, p.y + Math.sin(q) * 3.2); }
        g.stroke();
      }
      g.restore();
      return true;
    },
  };
})();

// Loggia: five rooms deep at the pointer. An enfilade of doorways in the shape of its arch's opening, each one a room
// further back, smaller and fainter, the far ones lagging behind a move the way far planes do; the floor's two lines
// run back through them to the last door, where the lights are on. Lit with no pointer on it, the visitor wanders.
TRACES.loggia = (() => {
  const at = { x: 0, y: 0, on: false, vx: 0, vy: 0 };
  const rooms = [];
  const N = 5;
  // an arch-topped opening: x the centre, y the floor, w its width, h its height to the crown
  const door = (x, y, w, h) => {
    const sp = y - h + w / 2;
    g.moveTo(x - w / 2, y); g.lineTo(x - w / 2, sp); g.arc(x, sp, w / 2, Math.PI, 0); g.lineTo(x + w / 2, y);
  };
  return {
    reset() { at.on = false; rooms.length = 0; },
    draw(r, o, on, dt) {
      if (o < 0.01) return false;
      const want_ = on && inside(r, ptr) ? ptr : { x: r.left + r.width * (0.5 + 0.26 * Math.sin(clock * 0.31)), y: r.top + r.height * (0.56 + 0.1 * Math.sin(clock * 0.49)) };
      if (!at.on) { at.x = want_.x; at.y = want_.y; at.on = true; for (let k = 0; k < N; k++) rooms[k] = { x: at.x, y: at.y }; }
      const ease = 1 - Math.exp(-dt * 7);
      at.x += (want_.x - at.x) * ease; at.y += (want_.y - at.y) * ease;
      // each room further back follows more slowly: true parallax, the near door with the hand, the far one behind
      rooms.forEach((p, k) => { const e = 1 - Math.exp(-dt * (9 - k * 1.5)); p.x += (at.x - p.x) * e; p.y += (at.y - p.y) * e; });
      within(r);
      const W0 = Math.min(r.width, r.height) * 0.3; const H0 = W0 * 1.7;
      const shapes = rooms.map((p, k) => {
        const s = 0.7 ** k; const cx = r.left + r.width / 2;
        // the far rooms drift toward the card's middle as well: the vanishing point
        const x = p.x + (cx - p.x) * k * 0.06; const y = p.y + H0 * 0.42 - (H0 * (1 - s)) * 0.42;
        return { x, y, w: W0 * s, h: H0 * s, a: (1 - k * 0.16) * o };
      });
      // the floor: two lines from the near door's feet back through every door to the last
      g.beginPath();
      for (const side of [-1, 1]) shapes.forEach((d, k) => (k ? g.lineTo : g.moveTo).call(g, d.x + (side * d.w) / 2, d.y));
      g.strokeStyle = `rgb(${INK} / ${(0.22 * o).toFixed(3)})`; g.stroke();
      // the last room is lit: a soft gesso glow fills its door
      const last = shapes[N - 1];
      g.beginPath(); door(last.x, last.y, last.w, last.h); g.closePath();
      g.fillStyle = `rgb(242 239 232 / ${(0.5 * o).toFixed(3)})`; g.fill();
      for (let k = N - 1; k >= 0; k--) {
        const d = shapes[k];
        g.beginPath(); door(d.x, d.y, d.w, d.h);
        g.strokeStyle = `rgb(${INK} / ${(0.85 * d.a).toFixed(3)})`; g.stroke();
      }
      g.restore();
      return true;
    },
  };
})();

// Shortwave: the tower sends a pulse out from wherever the pointer was on each beat.
TRACES.shortwave = (() => {
  const waves = [];
  let beat = 0;
  return {
    reset() { waves.length = 0; beat = 0; },
    draw(r, o, on, dt) {
      if (o < 0.01) return false;
      const p = on && inside(r, ptr) ? ptr : { x: r.left + r.width * 0.76, y: r.top + r.height * 0.19 };
      beat -= dt;
      if (beat <= 0) {
        waves.push({ x: p.x - r.left, y: p.y - r.top, age: 0 });
        beat = 60 / 78;
      }
      within(r);
      for (const wave of waves) {
        wave.age += dt;
        const t = Math.min(1, wave.age / 2.4);
        g.strokeStyle = `rgba(255,242,190,${o * (1 - t) ** 2})`;
        g.lineWidth = 1.5 - t;
        g.beginPath();
        g.arc(r.left + wave.x, r.top + wave.y, 3 + t * r.width * 0.55, 0, Math.PI * 2);
        g.stroke();
      }
      if (waves[0].age >= 2.4) waves.shift();
      g.fillStyle = `rgba(255,248,216,${o})`;
      g.beginPath(); g.arc(p.x, p.y, 2 + beat, 0, Math.PI * 2); g.fill();
      g.restore();
      return true;
    },
  };
})();

// Elfwerk: the pointer is in the drone's viewfinder. Its corner brackets step after the pointer at the hero's game
// pace, 15 frames a second, a crosshair at their middle and, beside them, where they are looking in the figures of
// the hero's readout; a quick move leaves them behind, wider. Let the pointer rest and they close in on it a pixel at
// a time, blink and lock, in the gold the site marks its focus with, and name what they hold if it is a landmark.
// The brackets are drawn in the picture's own pixels as the card shows them, outlined a pixel wide in the deep of the
// Aare; the readout in a finer cell, as the hero's own readouts are set finer than its picture, with their hard shadow
// and on a plate of that same deep, so that both read on the white of Palais Besenval as well as on the sky; and the
// readout keeps between the card's two lines of type, never over them.
// Lit with no pointer on it, the drone looks from one landmark to the next.
TRACES.elfwerk = (() => {
  const PAPER = 'rgb(251 248 241)'; const GOLD = 'rgb(233 195 91)'; const SHADE = 'rgb(18 59 68 / 0.5)';
  // the readout's type, 3 × 5 cells (N is 4 wide, W 5), drawn from its rows; each glyph keeps its lit cells as runs
  // along a row, [x, y, length, ...], so a line of figures is a few dozen rectangles
  const FONT = {};
  for (const [ch, rows] of Object.entries({
    0: '111|101|101|101|111', 1: '010|110|010|010|111', 2: '111|001|111|100|111', 3: '111|001|011|001|111', 4: '101|101|111|001|001',
    5: '111|100|111|001|111', 6: '111|100|111|101|111', 7: '111|001|001|010|010', 8: '111|101|111|101|111', 9: '111|101|111|001|111',
    '.': '0|0|0|0|1', ' ': '0|0|0|0|0', A: '010|101|111|101|101', B: '110|101|110|101|110', C: '011|100|100|100|011',
    E: '111|100|110|100|111', G: '011|100|101|101|011', I: '111|010|010|010|111', K: '101|101|110|101|101', L: '100|100|100|100|111',
    N: '1001|1101|1011|1001|1001', O: '010|101|101|101|010', R: '110|101|110|101|101', S: '011|100|010|001|110',
    T: '111|010|010|010|010', U: '101|101|101|101|111', V: '101|101|101|101|010', W: '10001|10001|10101|10101|01010',
    Y: '101|101|010|010|010', Z: '111|001|010|100|111',
  })) {
    const runs = [];
    rows.split('|').forEach((row, y) => {
      for (let x = 0; x < row.length; x++) if (row[x] === '1') { let n = 1; while (row[x + n] === '1') n++; runs.push(x, y, n); x += n - 1; }
    });
    FONT[ch] = { w: rows.indexOf('|'), runs };
  }
  const span = (s) => { let w = -1; for (let i = 0; i < s.length; i++) w += FONT[s[i]].w + 1; return w; };   // in cells
  const LINE = 7;                                    // a line of the readout, in cells: five for the type, two apart
  // The card's still as tools/stills.mjs cuts it, a window on the hero's picture, in the picture's own pixels (left,
  // top, width, height), wide for a screen held sideways and tall for one held upright; and the hero's camera, from
  // elfwerk/'s geometry: the horizon's row, the quay's, the drone's distance from the quay and the column straight
  // ahead of it. A pixel below the horizon is ground as far off as the camera puts it; above it is the Jura, some
  // five kilometres north. M is the metres to a unit of depth.
  const STILL = { wide: [326, 250, 400, 250], tall: [444, 249, 180, 320] };
  const HY = 326; const GROUND = 420; const DIST = 300; const VPX = 512; const M = 0.3; const FAR = 5200 / M - DIST;
  // what the drone knows by name, as boxes in the picture's pixels (left, top, right, bottom) with the depth each
  // stands at behind the quay: a tower rises far above its ground, which would put it out on the Jura; a swan sits
  // on the water, where the ground is right (no depth of its own)
  const NAMES = [
    ['ST. URSEN', 466, 332, 592, 382, 120], ['ST. URSEN', 528, 288, 558, 332, 120], ['ST. URSEN', 574, 264, 592, 332, 120],
    ['ZYTGLOGGE', 416, 304, 434, 384, 78], ['BESENVAL', 436, 380, 509, 420, 0], ['WEISSENSTEIN', 488, 280, 516, 298, FAR],
    ['SWAN', 505, 427, 518, 438, null], ['SWAN', 595, 431, 608, 442, null],
  ];
  // and where it looks with no pointer to follow: St. Ursen's dome, Palais Besenval, the inn on the Weissenstein, a
  // swan, the bell tower, the Zytglogge (whichever of them the card shows: the tall still leaves out the Zytglogge)
  const TOUR = [[542, 314], [472, 398], [500, 292], [511, 432], [582, 318], [425, 358]];
  // half the brackets' width, in cells, while they move and once locked (still wide enough round the pointer's arrow)
  const OPEN = 16; const LOCK = 10;
  const upright = matchMedia('(orientation: portrait)');
  // The card as it stands: which still it shows, how large one of the picture's pixels is on it (s, in CSS px) and
  // where the picture's corner lies from the card's (ox, oy), and how far its subtitle reaches down from its top and
  // its name up from its foot. Measured once for each size of card: the line only ever moves it sideways.
  const card = { w: 0, h: 0, tall: false, win: STILL.wide, s: 1, ox: 0, oy: 0, top: 0, foot: 0 };
  const name = document.createRange();
  document.fonts?.ready.then(() => { card.w = 0; });   // the type's own font takes a little more or less room
  const measure = (r) => {
    const tall = upright.matches;
    if (r.width === card.w && r.height === card.h && tall === card.tall) return;
    const a = spot[ids.indexOf('elfwerk')]; const win = tall ? STILL.tall : STILL.wide;
    const [ax, ay] = getComputedStyle(a).backgroundPosition.split(' ').map((v) => parseFloat(v) / 100);
    const s = Math.max(r.width / win[2], r.height / win[3]);   // the still covers the card
    name.selectNode(a.firstChild);
    card.w = r.width; card.h = r.height; card.tall = tall; card.win = win; card.s = s;
    card.ox = (r.width - win[2] * s) * ax; card.oy = (r.height - win[3] * s) * ay;
    card.top = a.lastElementChild.getBoundingClientRect().bottom - r.top; card.foot = r.bottom - name.getBoundingClientRect().top;
  };
  // cx, cy: the cell in the middle of the brackets; ax, ay: where the pointer came to rest; h: half their width; rest:
  // steps the pointer has kept still for; lock: the step it locked on (or -1); a: how far it has come out, in steps of
  // a fifth; lat, lon, what: the readout's lines
  const at = { on: false, P: 0, tick: 0, cx: 0, cy: 0, ax: 0, ay: 0, h: 0, rest: 0, lock: -1, a: 0, lat: '', lon: '', what: 'LOCK', w: 0 };
  // the frame being drawn: a cell of the brackets and one of the readout, the brackets' middle and half width (px),
  // their arms, where the readout starts, and whether the brackets are shown (they blink as they lock)
  let P = 2; let Q = 2; let X = 0; let Y = 0; let H = 0; let ARM = 0; let RX = 0; let RY = 0; let show = true;
  const text = (s, x, y) => {
    for (let i = 0; i < s.length; i++) {
      const f = FONT[s[i]];
      for (let k = 0; k < f.runs.length; k += 3) g.rect(x + f.runs[k] * Q, y + f.runs[k + 1] * Q, f.runs[k + 2] * Q, Q);
      x += (f.w + 1) * Q;
    }
  };
  // the brackets (while shown) and the crosshair, as rectangles in the current path, each grown by e on every side
  // (a cell, for their outline)
  let E = 0; const cell = (x, y, w, h) => g.rect(x - E, y - E, w + 2 * E, h + 2 * E);
  const sight = (e) => {
    E = e;
    if (show) {
      const l = X - H; const t = Y - H; const rr = X + H; const b = Y + H;   // the cells of the four edges
      cell(l, t, ARM, P); cell(l, t, P, ARM);
      cell(rr + P - ARM, t, ARM, P); cell(rr, t, P, ARM);
      cell(l, b, ARM, P); cell(l, b + P - ARM, P, ARM);
      cell(rr + P - ARM, b, ARM, P); cell(rr, b + P - ARM, P, ARM);
    }
    cell(X - 3 * P, Y, 2 * P, P); cell(X + 2 * P, Y, 2 * P, P); cell(X, Y - 3 * P, P, 2 * P); cell(X, Y + 2 * P, P, 2 * P);
  };
  return {
    reset() { at.on = false; },
    draw(r, o, on, dt) {
      if (o < 0.01) return false;
      measure(r);
      const dpr = Math.min(devicePixelRatio || 1, 2);
      // a cell of the brackets is one of the picture's pixels on the card, to the nearest pixel of the screen and never
      // under two CSS px; one of the readout's is two CSS px, to the nearest pixel of the screen
      P = Math.max(Math.round(2 * dpr), Math.round(card.s * dpr)) / dpr; Q = Math.max(1, Math.round(2 * dpr)) / dpr;
      const left = r.left + card.ox; const top = r.top + card.oy; const wx = card.win[0]; const wy = card.win[1]; const s = card.s;
      // the drone works in steps, as the hero does: a new frame only fifteen times a second
      const tick = Math.floor(clock * 15);
      if (!at.on || at.P !== P || tick !== at.tick) {
        let px; let py;
        if (on && inside(r, ptr)) { px = ptr.x; py = ptr.y; } else {
          // the next landmark on the card (the clock can start a hair below zero)
          for (let i = 0, k = Math.floor(clock / 2.4); i < TOUR.length; i++, k++) {
            const [lx, ly] = TOUR[mod(k, TOUR.length)];
            px = left + (lx - wx) * s; py = top + (ly - wy) * s;
            if (px > r.left + 24 && px < r.right - 24 && py > r.top + card.top && py < r.bottom - card.foot) break;
          }
        }
        let tx = Math.round((px - P / 2) / P); let ty = Math.round((py - P / 2) / P);
        if (!at.on || at.P !== P) { at.on = true; at.P = P; at.cx = at.ax = tx; at.cy = at.ay = ty; at.h = OPEN + 10; at.rest = 0; at.lock = -1; }
        if (!on) { tx = at.cx; ty = at.cy; }                        // let go: it holds where it is and opens as it fades
        // a resting hand still trembles by a pixel: the pointer counts as still while it keeps within a cell of where
        // it came to rest, and the brackets keep to that spot
        if (Math.abs(tx - at.ax) > 1 || Math.abs(ty - at.ay) > 1) { at.ax = tx; at.ay = ty; at.rest = 0; } else at.rest++;
        // a step after it, half the way there and never less than a cell
        const dx = at.ax - at.cx; const dy = at.ay - at.cy;
        at.cx += Math.sign(dx) * Math.round(Math.abs(dx) / 2 + 0.01); at.cy += Math.sign(dy) * Math.round(Math.abs(dy) / 2 + 0.01);
        // on it and still for a third of a second, they close in a cell a step and lock; left behind, they open
        const settled = on && at.rest >= 5 && at.cx === at.ax && at.cy === at.ay;
        const goal = (settled ? LOCK : OPEN + Math.min(6, Math.floor(Math.hypot(dx, dy) / 6))) + Math.round((1 - o) * 10);
        at.h += clamp(goal - at.h, -1, 2);
        if (!settled) at.lock = -1; else if (at.lock < 0 && at.h === goal) at.lock = tick;
        at.a = Math.round(o * 5) / 5;
        // what is in the middle of the brackets, in the picture's pixels, and how far off: a landmark's own depth,
        // the ground's as the camera sees it, or the Jura's
        const x = wx + ((at.cx + 0.5) * P - left) / s; const y = wy + ((at.cy + 0.5) * P - top) / s;
        let z = y > HY ? DIST * (GROUND - HY) / (y - HY) - DIST : FAR; at.what = 'LOCK';
        for (const n of NAMES) if (x >= n[1] && x < n[3] && y >= n[2] && y < n[4]) { at.what = n[0]; z = n[5] ?? z; break; }
        // in the figures of the hero's readout, from the drone's own place: north straight ahead, east across
        const d = (DIST + Math.min(z, FAR)) * M;
        at.lat = `${(47.2063 + d / 111200).toFixed(4)} N`; at.lon = `${(7.5371 + (x - VPX) * d / DIST / 75600).toFixed(4)} E`;
        at.w = Math.max(span(at.lat), span(at.lon), at.lock >= 0 ? span(at.what) : 0);
        at.tick = tick;
      }
      if (!at.a) return true;
      within(r);
      g.globalAlpha = at.a;
      const since = tick - at.lock; show = at.lock < 0 || since >= 4 || since % 2 === 1;   // it blinks twice as it locks
      X = at.cx * P; Y = at.cy * P; H = at.h * P; ARM = (3 + Math.floor(at.h / 6)) * P;
      // the readout beside the brackets, three cells clear of them, on their right where there is room; its plate
      // reaches two cells round the type and its shadow, and keeps between the subtitle and the name (with room for
      // the lock's line from the start, so that it does not jump), or is left out where they leave it none
      const PW = (at.w + 5) * Q; const PH = (3 * LINE + 3) * Q;
      const high = r.top + card.top + 2 * Q; const low = r.bottom - card.foot - 2 * Q;
      const read = low - high >= PH;
      RX = Math.round((X + H + 4 * P + 2 * Q) / Q) * Q;
      if (RX + PW - 2 * Q > r.right) RX = Math.round((X - H - 3 * P - PW + 2 * Q) / Q) * Q;
      RY = Math.round(clamp(Y - H, high + 2 * Q, low - PH + 2 * Q) / Q) * Q;
      const lines = at.lock >= 0 ? 3 : 2;
      if (read) { g.fillStyle = SHADE; g.fillRect(RX - 2 * Q, RY - 2 * Q, PW, (lines * LINE + 3) * Q); }
      // the deep of the Aare first (the outline round the brackets, the readout's shadow a cell down and right), then
      // paper, then gold for what is locked
      g.fillStyle = SHADE; g.beginPath(); sight(P);
      if (read) { text(at.lat, RX + Q, RY + Q); text(at.lon, RX + Q, RY + Q + LINE * Q); if (at.lock >= 0 && show) text(at.what, RX + Q, RY + Q + 2 * LINE * Q); }
      g.fill();
      g.fillStyle = PAPER; g.beginPath();
      if (at.lock < 0) sight(0);
      if (read) { text(at.lat, RX, RY); text(at.lon, RX, RY + LINE * Q); }
      g.fill();
      if (at.lock >= 0) {
        g.fillStyle = GOLD; g.beginPath(); sight(0);
        if (read && show) text(at.what, RX, RY + 2 * LINE * Q);
        g.fill();
      }
      g.restore();
      return true;
    },
  };
})();

TRACES.chestene = (() => {
  // A ripe chestnut burr in the picture's own pixels: it steps after the pointer fifteen times a second, as the
  // hero does; held still on a spot it splits, and its nut drops out onto the card, bounces once and rolls to rest
  // (five at most lie there, the oldest going first). With no pointer to follow it tours the church tower, the
  // pitch, the barn on the Rain, the Titlis and the church's transept, whichever the card shows.
  // The card's still as tools/stills.mjs cuts it from the hero (left, top, width, height in the picture's pixels).
  const STILL = { wide: [400, 232, 400, 250], tall: [500, 226, 180, 320] };
  const TOUR = [[549, 300], [590, 468], [646, 238], [486, 246], [604, 360]];
  const C = { k: '#2e1e16', d: '#4a6a28', g: '#6e8f3a', G: '#9ccb4a', s: '#d6e08a', m: '#6b3418', h: '#a0582a', b: '#e8d7b0', n: '#4a2410' };
  // the burr, 9 × 9, its spines pale; split, its four quarters part and the nut shows in the husk
  const BURR = ['..s.s.s..', '.sGGggs..', 'sGGgggggs', '.Gggggggd', 'sggggggds', '.gggggddd', 'sgggggdds', '..dgdddd.', '..s.s.s..'];
  const NUT = ['.mhm.', 'mhmmm', 'mmmmn', 'mmmmn', '.bbb.'];
  const cells = (rows) => { const out = []; rows.forEach((row, y) => { for (let x = 0; x < row.length; x++) if (row[x] !== '.') out.push(x, y, row[x]); }); return out; };
  const burr = cells(BURR); const nut = cells(NUT);
  const upright = matchMedia('(orientation: portrait)');
  const card = { w: 0, h: 0, tall: false, win: STILL.wide, s: 1, ox: 0, oy: 0, top: 0, foot: 0 };
  const name = document.createRange();
  document.fonts?.ready.then(() => { card.w = 0; });
  const measure = (r) => {
    const tall = upright.matches;
    if (r.width === card.w && r.height === card.h && tall === card.tall) return;
    const a = spot[ids.indexOf('chestene')]; const win = tall ? STILL.tall : STILL.wide;
    const [ax, ay] = getComputedStyle(a).backgroundPosition.split(' ').map((v) => parseFloat(v) / 100);
    const s = Math.max(r.width / win[2], r.height / win[3]);
    name.selectNode(a.firstChild);
    card.w = r.width; card.h = r.height; card.tall = tall; card.win = win; card.s = s;
    card.ox = (r.width - win[2] * s) * ax; card.oy = (r.height - win[3] * s) * ay;
    card.top = a.lastElementChild.getBoundingClientRect().bottom - r.top; card.foot = r.bottom - name.getBoundingClientRect().top;
  };
  // cx, cy: the burr's middle, in cells of the card (P px); ax, ay: where the pointer rests; rest: steps it has kept
  // still; split: how far the quarters have parted (0 to 2); dropped: this rest's nut has fallen; nuts: the fallen
  // ones, each { x, y, vx, vy, ground, turn, age }
  const at = { on: false, P: 0, tick: 0, cx: 0, cy: 0, ax: 0, ay: 0, rest: 0, split: 0, dropped: false, nuts: [] };
  let P = 2;
  const put = (list, x, y, dx = 0, dy = 0, turn = 0, part = null) => {
    for (let i = 0; i < list.length; i += 3) {
      let cx = list[i]; let cy = list[i + 1];
      if (part && !part(cx, cy)) continue;
      // a rolling nut turns a quarter at a time
      for (let t = 0; t < turn; t++) { const ox = cx; cx = 4 - cy; cy = ox; }
      g.fillStyle = C[list[i + 2]];
      g.fillRect(x + (cx + dx) * P, y + (cy + dy) * P, P, P);
    }
  };
  // the ink outline round a sprite: its cells grown by one on every side, drawn first
  const outline = (list, x, y, dx = 0, dy = 0, turn = 0, part = null) => {
    g.fillStyle = C.k;
    for (let i = 0; i < list.length; i += 3) {
      let cx = list[i]; let cy = list[i + 1];
      if (part && !part(cx, cy)) continue;
      for (let t = 0; t < turn; t++) { const ox = cx; cx = 4 - cy; cy = ox; }
      g.fillRect(x + (cx + dx - 1) * P, y + (cy + dy - 1) * P, 3 * P, 3 * P);
    }
  };
  const QUARTERS = [[(x, y) => x < 5 && y < 5, -1, -1], [(x, y) => x >= 5 && y < 5, 1, -1], [(x, y) => x < 5 && y >= 5, -1, 1], [(x, y) => x >= 5 && y >= 5, 1, 1]];
  return {
    reset() { at.on = false; at.nuts.length = 0; },
    draw(r, o, on, dt) {
      if (o < 0.01) return false;
      measure(r);
      const dpr = Math.min(devicePixelRatio || 1, 2);
      // a cell is one of the picture's pixels on the card, to the nearest pixel of the screen, never under two CSS px
      P = Math.max(Math.round(2 * dpr), Math.round(card.s * dpr)) / dpr;
      const left = r.left + card.ox; const top = r.top + card.oy; const [wx, wy] = card.win; const s = card.s;
      const tick = Math.floor(clock * 15);
      if (!at.on || at.P !== P || tick !== at.tick) {
        let px; let py;
        if (on && inside(r, ptr)) { px = ptr.x; py = ptr.y; } else {
          for (let i = 0, k = Math.floor(clock / 2.6); i < TOUR.length; i++, k++) {
            const [lx, ly] = TOUR[mod(k, TOUR.length)];
            px = left + (lx - wx) * s; py = top + (ly - wy) * s;
            if (px > r.left + 28 && px < r.right - 28 && py > r.top + card.top + 16 && py < r.bottom - card.foot - 24) break;
          }
        }
        let tx = Math.round(px / P); let ty = Math.round(py / P);
        if (!at.on || at.P !== P) { at.on = true; at.P = P; at.cx = at.ax = tx; at.cy = at.ay = ty; at.rest = 0; at.split = 0; at.dropped = false; at.nuts.length = 0; }
        if (!on) { tx = at.cx; ty = at.cy; }
        if (Math.abs(tx - at.ax) > 1 || Math.abs(ty - at.ay) > 1) { at.ax = tx; at.ay = ty; at.rest = 0; } else at.rest++;
        const dx = at.ax - at.cx; const dy = at.ay - at.cy;
        at.cx += Math.sign(dx) * Math.round(Math.abs(dx) / 2 + 0.01); at.cy += Math.sign(dy) * Math.round(Math.abs(dy) / 2 + 0.01);
        // still for half a second, it splits a cell every other step; moving again, it closes
        const settled = at.rest >= 7 && at.cx === at.ax && at.cy === at.ay;
        if (settled && at.rest % 2 === 0) at.split = Math.min(2, at.split + 1);
        if (!settled) { at.split = Math.max(0, at.split - 1); if (!at.split) at.dropped = false; }
        if (at.split === 2 && !at.dropped && at.rest >= 13) {
          at.dropped = true;
          const floor = Math.floor((r.bottom - card.foot) / P) - 6;
          at.nuts.push({ x: at.cx - 2, y: at.cy - 2, vx: 0, vy: 0, ground: Math.min(at.cy + 10 + Math.floor(rnd(tick) * 5), floor), turn: 0, age: 0, side: rnd(tick + 7) < 0.5 ? -1 : 1 });
          if (at.nuts.length > 5) at.nuts.shift();
        }
        // the nuts fall, bounce once and roll, a quarter turn for each cell, then lie still
        for (const n of at.nuts) {
          n.age++;
          if (n.y < n.ground || n.vy < 0) {
            n.vy += 1; n.y = Math.min(n.ground, n.y + n.vy);
            if (n.y === n.ground && n.vy > 0) { n.vy = n.vy > 3 ? -Math.floor(n.vy / 3) : 0; if (!n.vy && !n.vx) n.vx = 4 * n.side; }
          } else if (n.vx) {
            if (n.age % 2 === 0) { n.x += Math.sign(n.vx); n.turn = (n.turn + 1) % 4; n.vx -= Math.sign(n.vx); }
          }
        }
        at.nuts = at.nuts.filter((n) => n.age < 15 * 9);
        at.tick = tick;
      }
      within(r);
      g.globalAlpha = Math.round(o * 5) / 5;
      for (const n of at.nuts) {
        if (n.age > 15 * 8 && (n.age >> 1) % 2) continue;   // a nut left lying blinks out
        outline(nut, n.x * P, n.y * P, 0, 0, n.turn); put(nut, n.x * P, n.y * P, 0, 0, n.turn);
      }
      const bx = (at.cx - 4) * P; const by = (at.cy - 4) * P;
      if (at.split && !at.dropped) { outline(nut, bx, by, 2, 2); put(nut, bx, by, 2, 2); }
      for (const [part, sx, sy] of QUARTERS) outline(burr, bx, by, sx * at.split, sy * at.split, 0, part);
      for (const [part, sx, sy] of QUARTERS) put(burr, bx, by, sx * at.split, sy * at.split, 0, part);
      g.restore();
      return true;
    },
  };
})();

TRACES.mausplatte = (() => {
  // The barn's own trick, in the picture's pixels and fifteen steps a second: a leg stands on the name of the card and
  // reaches up to the pointer, a round stone on its top. A mouse runs in, climbs the leg, meets the stone, tries it
  // left and right, falls off and runs away; then the next one. With no pointer to follow the leg stands by itself.
  const C = { k: '#161b26', w: '#6b4530', W: '#8a5c3c', d: '#472c1f', s: '#aeb6bd', S: '#d3d9dd', D: '#7c858e', g: '#9a959b', G: '#bdb7ba', p: '#e0a09c', e: '#1c1a20' };
  const RUN = [['....pG..', '..gggGe.', 'pggggggk', '.pg..gp.'], ['....pG..', '..gggGe.', 'pggggggk', '..pggp..']];
  const STONE = ['.SSSSSSSSSSSSS.', 'SsssssssssssssD', '.DDDDDDDDDDDDD.'];
  const cells = (rows) => { const out = []; rows.forEach((row, y) => { for (let x = 0; x < row.length; x++) if (row[x] !== '.') out.push(x, y, row[x]); }); return out; };
  const run = RUN.map(cells); const stone = cells(STONE);
  let P = 2;
  // turn: 0 on its feet, 1 head up on the leg, 3 head down; flip: looking left. (x, y): the middle of its feet
  const mouse = (frame, x, y, turn, flip, grow) => {
    const list = run[frame];
    for (let i = 0; i < list.length; i += 3) {
      const a = (flip ? 7 - list[i] : list[i]) - 4; const b = list[i + 1] - 4;
      const [cx, cy] = turn === 1 ? [b + 1, -a - 1] : turn === 3 ? [-b, a] : [a, b];
      g.fillStyle = grow ? C.k : C[list[i + 2]];
      g.fillRect((x + cx - grow) * P, (y + cy - grow) * P, (1 + 2 * grow) * P, (1 + 2 * grow) * P);
    }
  };
  const at = { on: false, P: 0, tick: 0, x: 0, y: 0, floor: 0, m: null };
  const name = document.createRange(); const card = { w: 0, h: 0, foot: 0 };   // foot: from the top of the name's letters to the card's
  document.fonts?.ready.then(() => { card.w = 0; });
  const send = (r) => { const left = rnd(at.tick) < 0.5; at.m = { s: 'run', x: left ? -6 : Math.round(r.width / P) + 6, y: at.floor, dir: left ? 1 : -1, vy: 0, t: 0 }; };
  return {
    reset() { at.on = false; at.m = null; },
    draw(r, o, on) {
      if (o < 0.01) return false;
      const dpr = Math.min(devicePixelRatio || 1, 2);
      P = Math.max(2, Math.round((r.width / 150) * dpr) / dpr);
      if (r.width !== card.w || r.height !== card.h) {
        name.selectNode(spot[ids.indexOf('mausplatte')].firstChild);
        const n = name.getBoundingClientRect(); Object.assign(card, { w: r.width, h: r.height, foot: r.bottom - n.top - n.height * 0.22 });
      }
      const tick = Math.floor(clock * 15);
      if (!at.on || at.P !== P || tick !== at.tick) {
        const follow = on && inside(r, ptr); const lowest = Math.floor((r.bottom - card.foot) / P);
        const px = follow ? ptr.x : r.left + r.width * 0.68; const py = follow ? ptr.y : r.top + r.height * 0.5;
        const tx = Math.round(clamp(px - r.left, 9 * P, r.width - 9 * P) / P); const ty = Math.min(Math.round(py / P) + 4, lowest - 15);
        if (!at.on || at.P !== P) { Object.assign(at, { on: true, P, x: tx, y: lowest, m: null }); }
        at.floor = lowest; at.tick = tick;
        // the leg follows a step behind, half the way at a time
        const dx = tx - at.x; const dy = ty - at.y;
        at.x += Math.sign(dx) * Math.ceil(Math.abs(dx) / 2); at.y += Math.sign(dy) * Math.ceil(Math.abs(dy) / 2);
        if (!at.m && on) send(r);
        const m = at.m;
        if (m) {
          m.t++;
          const shaken = Math.abs(dx) > 5 && (m.s === 'climb' || m.s === 'try');
          if (shaken) Object.assign(m, { s: 'fall', vy: -2, dir: dx > 0 ? -1 : 1 });
          if (m.s === 'run') {
            m.y = at.floor; m.dir = Math.sign(at.x - m.x) || m.dir;
            if (Math.abs(at.x - m.x) <= 3) Object.assign(m, { s: 'climb', x: at.x, t: 0 }); else m.x += 3 * m.dir;
          } else if (m.s === 'climb') {
            m.x = at.x; m.y -= 2;
            if (m.y <= at.y + 8) Object.assign(m, { s: 'try', t: 0 });
          } else if (m.s === 'try') {
            m.y = at.y + 8; m.x = at.x + [0, 1, 2, 3, 3, 2, 0, -1, -2, -3, -3, -2, 0][m.t % 13];
            if (m.t > 18) Object.assign(m, { s: 'fall', vy: -2, dir: rnd(tick) < 0.5 ? -1 : 1 });
          } else if (m.s === 'fall') {
            m.vy += 1; m.x += m.dir; m.y = Math.min(at.floor, m.y + m.vy);
            if (m.y === at.floor) Object.assign(m, { s: 'off', t: 0 });
          } else if (m.t > 6) {
            m.x += 4 * m.dir;
            if (m.x < -8 || m.x * P > r.width + 8 * P) at.m = null;
          }
        }
      }
      within(r);
      g.globalAlpha = Math.round(o * 5) / 5;
      g.translate(r.left, 0);   // across, everything is counted from the card's edge: the line of cards may be moving
      const X = at.x * P; const Y = at.y * P; const foot = (at.floor + 1) * P - Y;
      g.fillStyle = C.k; g.fillRect(X - 3 * P, Y, 6 * P, foot);
      for (const [i, c] of [[-2, C.d], [-1, C.w], [0, C.W], [1, C.w]]) { g.fillStyle = c; g.fillRect(X + i * P, Y, P, foot); }
      const m = at.m;
      if (m) for (const grow of [1, 0]) mouse(m.s === 'try' || (m.s === 'off' && m.t < 7) ? 0 : tick & 1, m.x, m.y, m.s === 'climb' || m.s === 'try' ? 1 : m.s === 'fall' ? 3 : 0, m.dir < 0 && (m.s === 'run' || m.s === 'off'), grow);
      for (const grow of [1, 0]) for (let i = 0; i < stone.length; i += 3) {
        g.fillStyle = grow ? C.k : C[stone[i + 2]];
        g.fillRect(X + (stone[i] - 7.5 - grow) * P, Y + (stone[i + 1] - 1 - grow) * P, (1 + 2 * grow) * P, (1 + 2 * grow) * P);
      }
      g.restore();
      return true;
    },
  };
})();

TRACES.skiclub = (() => {
  // The pointer goes skiing, as in the club's own game: the club's skier follows it down the card, throws snow in the
  // turns and leaves two tracks that the wind fills in, and an LED altimeter beside it counts the page's descent, from
  // the summit at the card's top (2255 m) to the village at its foot (450 m). Going up again it hangs on a drag lift.
  // Held still it swings round and stands. With no pointer to follow it skis a run of its own, top to bottom.
  const TOP = 2255; const FOOT = 450; const FADE = 3.4;             // metres; the seconds a track lasts
  const C = { ski: '#e1231a', tip: '#fff', boot: '#12151c', pants: '#b98552', shade: '#946642', jacket: '#202a44', light: '#38466b', yoke: '#a9b2c6', pole: '#5f6a85', goggles: '#ff6a2b', glass: '#ffcf1a' };
  // a figure of the altimeter is 5 × 7 lamps, a row to a number, its first lamp the highest bit
  const LED = { 0: [14, 17, 17, 17, 17, 17, 14], 1: [4, 12, 4, 4, 4, 4, 14], 2: [14, 17, 1, 2, 4, 8, 31], 3: [14, 17, 1, 6, 1, 17, 14], 4: [2, 6, 10, 18, 31, 2, 2], 5: [31, 16, 30, 1, 1, 17, 14], 6: [6, 8, 16, 30, 17, 17, 14], 7: [31, 1, 2, 4, 8, 8, 8], 8: [14, 17, 17, 14, 17, 17, 14], 9: [14, 17, 17, 15, 1, 2, 12], M: [17, 27, 21, 21, 17, 17, 17], ' ': [0, 0, 0, 0, 0, 0, 0] };
  // x, y: where the skis are, from the card's corner (the line of cards may be moving); a: where they point (0 is
  // straight down); turn: how hard they turn; side: the way it stands when it stops; up: how much it is on the lift
  const at = { on: false, x: 0, y: 0, a: 0, turn: 0, side: 1, up: 0, run: 0, tracks: [], snow: [], n: 0 };
  const reset = () => { at.on = false; at.run = 0; at.tracks.length = 0; at.snow.length = 0; };
  // how far the card's label reaches down from its top, and where its name begins: the altimeter keeps between the two
  const card = { w: 0, h: 0, top: 0, foot: 0 };
  const name = document.createRange();
  document.fonts?.ready.then(() => { card.w = 0; });
  const measure = (r) => {
    if (r.width === card.w && r.height === card.h) return;
    const a = spot[ids.indexOf('skiclub')]; name.selectNode(a.firstChild);
    card.w = r.width; card.h = r.height;
    card.top = a.lastElementChild.getBoundingClientRect().bottom - r.top; card.foot = name.getBoundingClientRect().top - r.top;
  };
  const seg = (colour, w, x1, y1, x2, y2) => { g.strokeStyle = colour; g.lineWidth = w; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); };
  const dot = (colour, x, y, rx, ry = rx) => { g.fillStyle = colour; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 6.2832); g.fill(); };

  // The skier, 52 units tall. f is the way the skis point and s the way across them; P puts a point that is `f` ahead,
  // `s` to the side and `h` above the snow on the card, seen from above the slope.
  const skier = (a, turn, up) => {
    const fx = Math.sin(a); const fy = Math.cos(a); const lean = turn * 14; const low = Math.abs(turn) * 5;
    const P = (f, s, h) => [f * fx + s * fy, (f * fy - s * fx) * 0.62 - h];
    const near = fx > 0 ? -1 : 1;                                   // the side nearer to us, lower on the card, is drawn last
    const back = fy < -0.2;                                         // seen from behind, both hands are in front of the body
    for (const s of [-near, near]) { seg(C.ski, 4.8, ...P(-19, s * 6.5, 0), ...P(27, s * 6.5, 0)); seg(C.tip, 4.8, ...P(24, s * 6.5, 0), ...P(27.5, s * 6.5, 0)); }
    const hip = P(-3, lean * 0.55, 20 - low * 0.5); const chest = P(4, lean, 33 - low); const head = P(6, lean * 1.15, 44.5 - low * 1.3);
    for (const s of [-near, near]) {
      const cloth = s === near ? C.pants : C.shade; const knee = P(5, s * 6.5 + lean * 0.3, 12);
      seg(C.boot, 7, ...P(0, s * 6.5, 2), ...P(1, s * 6.5, 6)); seg(cloth, 7, ...P(1, s * 6.5, 7), ...knee); seg(cloth, 7.4, ...knee, hip[0] + fy * s * 3, hip[1] - fx * s * 2);
    }
    const arm = (s) => {
      const hand = up > 0.5 ? P(12, s * 5, 27) : P(13, s * 14 + lean * 0.7, 23 - low * 0.8);
      seg(C.pole, 1.8, ...hand, ...(up > 0.5 ? P(-10, s * 13, 14) : P(-6, s * 19, 0)));
      seg(s === near ? C.light : C.jacket, 5.6, chest[0] + fy * s * 7.6, chest[1] - fx * s * 4.6 - 1, ...hand); dot(C.boot, ...hand, 3.2);
    };
    arm(-near); if (back) arm(near);
    seg(C.jacket, 16, hip[0], hip[1] - 3, ...chest); seg(C.light, 6, hip[0] - 4.6, hip[1] - 3, chest[0] - 4.6, chest[1]);
    seg(C.yoke, 16.4, chest[0] - (chest[0] - hip[0]) * 0.14, chest[1] + 2, chest[0], chest[1] - 1);
    if (!back) arm(near);
    dot(C.boot, ...head, 7.6, 7.4); dot('#454f6b', head[0] - 2.6, head[1] - 3, 3.4, 2.6);
    if (fy > -0.15) { const w = 5.6 * Math.max(0.35, fy * 0.5 + 0.5); dot(C.goggles, head[0] + fx * 4.2, head[1] + 1.6, w, 3); dot(C.glass, head[0] + fx * 4.2 - w * 0.35, head[1] + 0.9, w * 0.4, 1.4); }
  };

  return {
    reset,
    draw(r, o, on, dt) {
      if (o < 0.01) { reset(); return false; }                       // the next run starts on fresh snow
      measure(r);
      const follow = on && inside(r, ptr);
      let tx = at.x; let ty = at.y;
      if (follow) { tx = ptr.x - r.left; ty = ptr.y - r.top; at.run = 0; } else if (on) {
        // its own run: seven turns down, out at the foot, and from the top again
        at.run += dt / 7;
        if (at.run > 1) { at.run = 0; at.on = false; at.tracks.push(null); }
        tx = r.width * (0.5 + 0.27 * Math.sin(at.run * 22)); ty = 24 + (r.height + 40) * at.run;
      }
      if (!at.on) { Object.assign(at, { on: true, x: tx, y: ty, a: 0, turn: 0, up: 0 }); }
      const k = 1 - Math.exp(-dt * 10); const ox = at.x; const oy = at.y;
      at.x += (tx - at.x) * k; at.y += (ty - at.y) * k;
      const vx = (at.x - ox) / (dt || 1); const vy = (at.y - oy) / (dt || 1); const speed = Math.hypot(vx, vy);
      if (speed > 24 && Math.abs(vx) > 6) at.side = Math.sign(vx);
      const wish = speed > 24 ? Math.atan2(vx, vy) : at.side * 1.2;
      const off = mod(wish - at.a + Math.PI, 2 * Math.PI) - Math.PI; const bend = off * (1 - Math.exp(-dt * 9));
      at.a = mod(at.a + bend + Math.PI, 2 * Math.PI) - Math.PI;
      at.turn += (clamp(off * 1.1, -1, 1) - at.turn) * (1 - Math.exp(-dt * 8));
      at.up += ((vy < -40 && -vy > Math.abs(vx) * 0.7 ? 1 : 0) - at.up) * (1 - Math.exp(-dt * 7));

      // the tracks: a point every few pixels, with the way across them there
      const last_ = at.tracks[at.tracks.length - 1];
      if (speed > 8 && (!last_ || Math.hypot(at.x - last_.x, at.y - last_.y) > 4)) {
        const nx = -vy / speed; const ny = (vx / speed) * 0.62;
        if (last_ && nx * last_.nx + ny * last_.ny < 0) at.tracks.push(null);   // turned straight back: left is right now, a new pair
        at.tracks.push({ x: at.x, y: at.y, nx, ny, t: clock });
      }
      while (at.tracks.length && (!at.tracks[0] || clock - at.tracks[0].t > FADE)) at.tracks.shift();
      // the snow a hard turn throws, away from the turn
      if (Math.abs(at.turn) > 0.25 && speed > 90 && at.up < 0.3) for (let i = 0; i < 2 && at.snow.length < 70; i++) {
        const q = at.n++; const across = -Math.sign(at.turn); const f = speed * (0.12 + 0.3 * rnd(q));
        at.snow.push({ x: at.x + Math.sin(at.a) * 12 * (rnd(q + 900) - 0.3), y: at.y + 3, vx: Math.cos(at.a) * across * f + vx * 0.3, vy: -Math.sin(at.a) * across * f * 0.6 - 40 - 50 * rnd(q + 300), t: 0, s: 0.8 + 1.9 * rnd(q + 600) ** 2 });
      }
      for (const p of at.snow) { p.t += dt; p.vy += 320 * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
      at.snow = at.snow.filter((p) => p.t < 0.6);

      within(r);
      g.translate(r.left, r.top);
      // both tracks, in bands of age: the shaded edge of the groove first, then the lit one
      g.lineCap = 'butt';
      const BANDS = 8;
      for (let b = 0; b < BANDS; b++) {
        const alpha = ((b + 0.6) / BANDS) * o;
        g.beginPath();
        for (const s of [-3.6, 3.6]) {
          let pen = false;
          for (let i = 1; i < at.tracks.length; i++) {
            const p = at.tracks[i - 1]; const q = at.tracks[i];
            if (!p || !q || Math.floor((1 - (clock - q.t) / FADE) * BANDS) !== b) { pen = false; continue; }
            if (!pen) g.moveTo(p.x + p.nx * s, p.y + p.ny * s);
            g.lineTo(q.x + q.nx * s, q.y + q.ny * s); pen = true;
          }
        }
        g.save(); g.translate(0.8, 1.2); g.strokeStyle = `rgb(16 39 90 / ${0.75 * alpha})`; g.lineWidth = 2.6; g.stroke(); g.restore();
        g.strokeStyle = `rgb(244 248 252 / ${0.95 * alpha})`; g.lineWidth = 1.7; g.stroke();
      }
      g.lineCap = 'round';
      g.fillStyle = `rgb(244 248 252 / ${0.95 * o})`; g.beginPath();
      for (const p of at.snow) { const s = p.s * Math.min(1, (0.6 - p.t) * 5); g.moveTo(p.x + s, p.y); g.arc(p.x, p.y, s, 0, 6.2832); }
      g.fill();

      g.globalAlpha = Math.min(1, o * 1.2);
      const S = clamp(r.width / 620, 0.58, 0.8);                     // the skier's units on the card
      if (at.up > 0.02) {                                            // the lift: its rope from above, its bar behind the legs
        g.save(); g.globalAlpha *= at.up; seg('#0d0f13', 3, at.x, -4, at.x, at.y - 18 * S); seg('#f4f8fc', 1.2, at.x, -4, at.x, at.y - 18 * S);
        seg('#ffcf1a', 3.4, at.x - 11 * S, at.y - 17 * S, at.x + 11 * S, at.y - 17 * S); g.restore();
      }
      g.save(); g.translate(at.x, at.y); g.scale(S, S); skier(at.a, at.turn, at.up); g.restore();

      // the altimeter: the metres to the nearest ten and never above the summit, as the site's own board shows them,
      // counted from where the skier stands whole on the card; on the side with room for it, clear of the card's type
      const dpr = Math.min(devicePixelRatio || 1, 2); const Q = Math.max(2, Math.round(r.width / 230 * dpr) / dpr); const snap = (v) => Math.round(v * dpr) / dpr;
      const down = clamp((at.y - 52 * S) / (r.height - 52 * S), 0, 1); const metres = Math.min(TOP, Math.round((TOP - (TOP - FOOT) * down) / 10) * 10); const text = `${String(metres).padStart(4)} M`;
      const w = (text.length * 6 - 1) * Q + 5 * Q; const h = 12 * Q; const gap = 34 * S;
      const X = snap(at.x + gap + w > r.width - 10 ? at.x - gap - w : at.x + gap); const Y = snap(clamp(at.y - 24 * S - h / 2, card.top + 8, Math.max(card.top + 8, card.foot - h - 6)));
      g.fillStyle = 'rgb(13 15 19 / 0.94)'; g.beginPath(); g.roundRect(X, Y, w, h, 2 * Q); g.fill();
      for (const lit_ of [false, true]) {
        g.fillStyle = lit_ ? '#ffb52e' : 'rgb(255 181 46 / 0.14)'; g.beginPath();
        [...text].forEach((ch, i) => LED[ch].forEach((row, y) => { for (let x = 0; x < 5; x++) if (!!(row >> (4 - x) & 1) === lit_) { const cx = X + (3 + i * 6 + x) * Q; const cy = Y + (3 + y) * Q; g.moveTo(cx + Q * 0.5, cy); g.arc(cx, cy, Q * 0.5, 0, 6.2832); } }));
        g.fill();
      }
      g.restore();
      return true;
    },
  };
})();

function within(r) { g.save(); g.beginPath(); g.roundRect(r.left, r.top, r.width, r.height, 14); g.clip(); }

function draw(dt) {
  const dpr = Math.min(devicePixelRatio || 1, 2); const W = cv.clientWidth; const H = cv.clientHeight;
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = 1;
  if (inked) g.clearRect(0, 0, W, H);   // only a canvas that was drawn on: a line that just drifts repaints nothing here
  inked = false;
  if (calm || !finePointer()) return false;
  const k = lit ? ids.indexOf(lit.dataset.id) : -1;
  if (k >= 0 && spot[k] !== lit) { spot[k] = lit; out[k] = 0; TRACES[ids[k]]?.reset(); }   // on another card of its site it starts over
  out.forEach((o, i) => { out[i] = o + ((k === i ? 1 : 0) - o) * (1 - Math.exp(-dt * 5)); });
  let busy = false;
  ids.forEach((id, i) => {
    const t = TRACES[id];
    if (t && spot[i] && t.draw(spot[i].getBoundingClientRect(), out[i], k === i, dt)) busy = true;
  });
  inked = k >= 0 || busy;
  return inked;
}
