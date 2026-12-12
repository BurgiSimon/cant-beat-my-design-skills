// Header: clear over the cover; past it, a printed bar in the stock of the page under it (paper over paper pages, field
// over the field, slate over the sky), and it changes stock exactly where the page does: the next page wipes up into
// the bar from below as it arrives (the paper with its deckled edge). Tucked away while reading down and back on the
// way up; the current section marked in the nav; a folio that rolls to the page of the issue you are on, and on
// through the pages of a long feature; the Sound switch; the menu on a phone. The browser's own chrome (theme-color,
// the scrollbar) takes the same stock.
import { $, $$, html, calm, ScrollTrigger, on, emit, sound, stopScroll, resumeScroll, clamp, whenOut } from "./core.js";

// The last page of each feature in the printed issue (the contents gives the ranges); a section may say its own with
// data-folio-end.
const FOLIO_END = { contents: 7, letter: 13, beaufort: 29, clouds: 51, barograph: 69, sky: 175, subscribe: 176 };
// the browser's chrome, per stock
const THEME = { field: "#0b0d0c", paper: "#f4f2ec", sky: "#27323d" };

export default function init() {
  const header = $("[data-header]");
  if (!header) return;
  const links = $$("[data-nav]", header);
  let lastY = scrollY;
  let tucked = false;
  let dir = 0;
  let travel = 0;
  let engaged = false;
  for (const type of ["wheel", "touchstart", "keydown", "pointerdown"]) addEventListener(type, () => (engaged = true), { once: true, passive: true });
  // A jump or a glide the page makes (a link, a deep link, Back, the place kept after a measure) is not reading: the
  // masthead does not tuck away on the way, and an arrival brings it back, so the nav, the folio and the menu are
  // there where you land. Only the reader moving the page again (a wheel, a touch, a scrolling key) lets it go. A key
  // that a control has already taken for itself (an index's Home or End, a scale's Page Down) does not scroll the page:
  // the glide the control starts with it says scroll:jump before this listener (on the window, last) hears the key.
  let held = false;
  const READ_KEYS = new Set([" ", "Spacebar", "PageDown", "PageUp", "ArrowDown", "ArrowUp", "End", "Home"]);
  const reading = () => (held = false);
  addEventListener("wheel", reading, { passive: true });
  addEventListener("touchstart", reading, { passive: true });
  addEventListener("keydown", (e) => !e.defaultPrevented && READ_KEYS.has(e.key) && reading(), { passive: true });

  const update = () => {
    const y = scrollY;
    const max = document.documentElement.scrollHeight - innerHeight;
    header.style.setProperty("--progress", max > 0 ? (y / max).toFixed(4) : "0");
    const dy = y - lastY;
    lastY = y;
    if (calm) return;
    if (Math.abs(dy) > innerHeight) {
      dir = 0;
      travel = 0;
    } else if (dy) {
      const d = Math.sign(dy);
      if (d !== dir) {
        dir = d;
        travel = 0;
      }
      travel += Math.abs(dy);
    }
    if (y < innerHeight || (dir < 0 && travel > 10)) tucked = false;
    else if (engaged && !held && dir > 0 && travel > 24 && y > innerHeight * 1.2 && !header.contains(document.activeElement) && !header.classList.contains("is-menu")) tucked = true;
    header.classList.toggle("is-tucked", tucked);
  };
  update();
  addEventListener("scroll", update, { passive: true });
  const untuck = () => {
    tucked = false;
    header.classList.remove("is-tucked");
  };
  header.addEventListener("focusin", untuck);
  // { arrive: true }: an in-page link on its way to its target
  on("scroll:jump", (jump) => {
    lastY = scrollY;
    dir = 0;
    travel = 0;
    held = true;
    if (jump?.arrive) untuck();
  });
  // Back and Forward between the places the links have been to are arrivals too
  addEventListener("popstate", () => {
    held = true;
    untuck();
  });

  // ── the folio: the page of the issue you are on, rolled digit by digit ──
  const folio = $("[data-folio-out]", header);
  const digits = folio ? $$("[data-digit]", folio) : [];
  const pages = $$("[data-folio]").filter((el) => !header.contains(el));
  let shown = "";
  const setFolio = (value) => {
    if (value === shown || !folio) return;
    shown = value;
    value.split("").forEach((d, i) => digits[i]?.style.setProperty("--n", d));
  };
  const box = (el) => (el.parentElement?.classList.contains("pin-spacer") ? el.parentElement : el);

  // ── what is under the bar ──
  const targets = links.map((a) => document.getElementById(a.dataset.nav)).filter(Boolean);
  const tones = $$("[data-tone]").filter((el) => !header.contains(el) && el.closest("main, footer"));
  const theme = $('meta[name="theme-color"]');
  const deckled = new Map(); // does this page arrive with a deckled edge (contents, and any .sheet-edge)?
  const hasDeckle = (el) => {
    if (!deckled.has(el)) deckled.set(el, !!el.querySelector(":scope > .sheet-edge, :scope > .contents__edge"));
    return deckled.get(el);
  };
  const isCover = (el) => el?.id === "top";
  // the bar's colour for a page: its --header-bg (each tone has one, the cover's is clear, a section may set its own)
  const barOf = (el) => (el ? getComputedStyle(el).getPropertyValue("--header-bg").trim() : "") || "transparent";
  const set = (k, v) => {
    if (header.style.getPropertyValue(k) !== v) header.style.setProperty(k, v);
  };
  let barH = header.offsetHeight || 72;
  let lastTone = "";

  const check = () => {
    const H = barH;
    // the innermost page at a line of the screen (the last in page order that spans it)
    const rects = tones.map((s) => box(s).getBoundingClientRect());
    const at = (y) => {
      let hit = -1;
      for (let i = 0; i < tones.length; i++) if (rects[i].top <= y && rects[i].bottom > y) hit = i;
      return hit;
    };
    const ti = at(0.5);
    const bi = at(H - 0.5);
    const mi = at(H / 2);
    const top = tones[ti];
    const bottom = tones[bi];
    const mid = tones[mi];

    // the bar: the stock at its top, and, from the line where the next page begins, the stock at its foot
    let cut = H;
    if (bi >= 0 && bi !== ti) cut = rects[bi].top > 0 ? rects[bi].top : ti >= 0 ? rects[ti].bottom : 0;
    set("--hb-top", barOf(top));
    set("--hb-bot", barOf(bottom));
    set("--hb-cut", `${clamp(cut, 0, H).toFixed(1)}px`);
    // a sheet of paper arriving over a darker page keeps its deckle up into the bar
    header.classList.toggle("is-deckle", cut < H && !!bottom && bottom.dataset.tone === "paper" && top?.dataset.tone !== "paper" && hasDeckle(bottom));

    // the type takes the stock under the bar's middle line; over the cover it is clear, with a little shade
    const tone = mid?.dataset.tone || "field";
    header.dataset.under = tone;
    header.classList.toggle("is-clear", isCover(mid));
    header.classList.toggle("is-scrolled", ti >= 0 && !isCover(top) && !isCover(bottom));
    if (tone !== lastTone) {
      lastTone = tone;
      html.dataset.under = tone;
      if (theme) theme.content = THEME[tone] || THEME.field;
    }

    // the section you are reading marks its link: the one under the line just below the bar
    const line = H + 8;
    let current = null;
    for (const s of targets) {
      const r = box(s).getBoundingClientRect();
      if (r.top <= line && r.bottom > line) current = s.id;
    }
    for (const a of links) {
      if (a.dataset.nav === current) a.setAttribute("aria-current", "true");
      else a.removeAttribute("aria-current");
    }

    // the folio: the page of the section you are reading, turning on through a long feature as you go
    const read = innerHeight * 0.45;
    let page = null;
    for (const s of pages) {
      const r = box(s).getBoundingClientRect();
      if (r.top <= read) page = { s, r };
    }
    let n = 1;
    if (page) {
      const first = parseInt(page.s.dataset.folio, 10) || 1;
      const last = Math.max(first, parseInt(page.s.dataset.folioEnd, 10) || FOLIO_END[page.s.id] || first);
      // from its first page where it lands to its last as it hands over to the next (at the same reading line)
      const through = clamp(-page.r.top / Math.max(1, page.r.height - read), 0, 0.9999);
      n = Math.min(last, first + Math.floor(through * (last - first + 1)));
    }
    setFolio(String(n).padStart(3, "0"));
  };
  let queued = 0;
  const soon = () => {
    if (!queued) queued = requestAnimationFrame(() => ((queued = 0), check()));
  };
  check();
  addEventListener("scroll", check, { passive: true });
  addEventListener("resize", () => {
    barH = header.offsetHeight || 72;
    soon();
  });
  ScrollTrigger?.addEventListener?.("refresh", soon);
  on("scroll:jump", soon);

  // ── the masthead's one action: "Pre-order" until the issue is out (and without scripts), "Order" from 09:00 in
  // London on the solstice; a page left open over that minute turns over with it ──
  const cta = $(".header__cta", header);
  if (cta) {
    whenOut(() => {
      for (const s of $$(".roll > span", cta)) s.textContent = "Order";
      if (cta.hasAttribute("aria-label")) cta.setAttribute("aria-label", "Order Issue 14, Weather");
    });
  }

  // ── sound: one switch for the page (the cover's wind, and anything else that makes a sound). Its name is "Sound";
  // aria-pressed says whether it is on, and the word after it (on, off) is for the eye only ──
  for (const b of $$("[data-sound]")) {
    const show = () => {
      b.setAttribute("aria-pressed", String(sound.on));
      const t = $("[data-sound-text]", b);
      if (t) t.textContent = sound.on ? "on" : "off";
    };
    show();
    b.addEventListener("click", () => sound.set(!sound.on));
    on("sound", show);
  }

  // ── the menu (phones, narrow windows): the contents page of the site, over the issue ──
  const menuBtn = $("[data-menu]", header);
  const menu = $("#site-menu");
  if (menuBtn && menu) {
    // what lies under the sheet is out of reach while it is open (focus, a screen reader's swipe); the masthead stays
    const behind = $$("main, body > footer, .skip");
    let closing = 0;
    const open = (v) => {
      if (v === header.classList.contains("is-menu")) return;
      header.classList.toggle("is-menu", v);
      menuBtn.setAttribute("aria-expanded", String(v));
      menuBtn.setAttribute("aria-label", v ? "Close the menu" : "Open the menu");
      menu.inert = !v;
      for (const el of behind) el.inert = v;
      html.classList.toggle("is-menu-open", v);
      // the masthead is the sheet's own top while it is open, and until the sheet has drawn back up past it
      clearTimeout(closing);
      if (v) header.classList.add("is-sheet");
      else closing = setTimeout(() => header.classList.remove("is-sheet"), calm ? 0 : 300);
      if (v) {
        stopScroll();
        tucked = false;
        header.classList.remove("is-tucked");
        $("a", menu)?.focus({ preventScroll: true });
      } else resumeScroll();
    };
    menu.inert = true;
    menuBtn.addEventListener("click", () => open(!header.classList.contains("is-menu")));
    // a link in the menu, or the masthead's own (the cover, the order button), closes it on the way
    for (const el of [menu, header]) el.addEventListener("click", (e) => e.target.closest('a[href^="#"]') && open(false));
    addEventListener("keydown", (e) => {
      if (e.key === "Escape" && header.classList.contains("is-menu")) {
        open(false);
        menuBtn.focus();
      }
    });
    // a window widened past the menu's breakpoint closes it
    matchMedia("(min-width: 1001px)").addEventListener("change", (e) => e.matches && open(false));
  }
  emit("header:ready");
}
