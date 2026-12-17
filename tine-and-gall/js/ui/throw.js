// Pl. II: the card counts the drops on the bath (the plate's own, then yours), so throwing feels like adding to it;
// the order of throwing counts each colour's drops in the same bath.
import { store } from "../core/store.js";
import { pad, qs, qsa, scheduledDrops, PLATES } from "../core/util.js";
import { plateDrops } from "./recipes.js";

export function initThrow({ bath }) {
  const st = store.state;
  const dropsEl = qs('[data-throw="drops"]');
  const yoursEl = qs('[data-throw="yours"]');
  if (!dropsEl) return {};
  let yours = 0;
  let shown = "";
  let shownYours = -1;

  store.on("drop", () => {
    if (st.plate === 2) yours++;
  });

  // The order of throwing: each colour's drops as this bath throws them, read from the engine's own recipe for its
  // tray (a phone's narrow tray throws fewer, smaller stones than a desktop's), so the rows add up to the DROPS
  // counter above once the plate is thrown. Without the bath the card keeps the shares written in the markup.
  const SCHEDULED = scheduledDrops(2, PLATES[2].tEnd + 1) || 1;
  const rows = qsa(".throworder__row")
    .map((row) => ({ no: parseInt(qs(".throworder__no", row)?.textContent || "", 10), el: qs(".throworder__n", row) }))
    .filter((r) => r.el && r.no > 0);
  rows.forEach((r) => (r.text = r.el.textContent));
  let counted = null;
  let asked = 0;
  const unCount = () => {
    asked++;
    counted = null;
    rows.forEach((r) => (r.el.textContent = r.text));
  };
  const write = (res) => {
    counted = res;
    for (const r of rows) {
      const n = res.byPigment.get(r.no - 1);
      r.el.textContent = `${n} drop${n === 1 ? "" : "s"}`;
    }
  };
  const fits = (res) => !!res && rows.every((r) => res.byPigment.has(r.no - 1));
  // the tray the engine threw its recipes for, as engine.js keeps it: a provisional tray from the canvas's size when it
  // is made (createBath), then the tray 150 ms after each change of width (setTray); a change of height alone keeps
  // them. Should the engine ever keep them otherwise, the check below finds the tray it used.
  const canvas = qs("canvas.bath");
  let recipeTray = null;
  let lastW = 0;
  let regen = 0;
  const seen = [];
  async function count() {
    if (bath.isNull || !recipeTray) return;
    const ask = ++asked;
    const res = await plateDrops(2, recipeTray, bath.stats.tier || "high");
    if (ask !== asked || bath.isNull) return;
    if (fits(res)) write(res);
    else unCount();
  }
  const idle = (fn) => ("requestIdleCallback" in window ? requestIdleCallback(fn, { timeout: 1500 }) : setTimeout(fn, 0));
  // the check: at rest on Pl. II the engine's own count is the recipe's whole. Should the two differ for a second (a
  // tray this page did not see the engine take), the other trays of this width it has seen are tried, once
  let healedAt = -1;
  let offSince = 0;
  async function heal(total) {
    healedAt = recipeTray.w;
    const ask = ++asked;
    for (const t of seen.filter((q) => Math.abs(q.w - recipeTray.w) <= 0.5 && q.h !== recipeTray.h).reverse()) {
      const res = await plateDrops(2, t, bath.stats.tier || "high");
      if (ask !== asked || bath.isNull) return;
      if (fits(res) && res.total === total) {
        recipeTray = t;
        return write(res);
      }
    }
  }
  store.on("frame", () => {
    if (bath.isNull) {
      recipeTray = null;
      return;
    }
    const t = st.tray;
    const see = (q) => {
      if (seen.some((o) => o.w === q.w && o.h === q.h)) return;
      seen.push({ w: q.w, h: q.h });
      if (seen.length > 24) seen.shift();
    };
    if (!recipeTray) {
      const W = canvas?.clientWidth || innerWidth;
      const H = canvas?.clientHeight || innerHeight;
      recipeTray = { w: W - 40, h: Math.max(1, H - 56 - 28) };
      lastW = recipeTray.w;
      see(recipeTray);
      idle(count);
    }
    see(t);
    if (Math.abs(t.w - lastW) > 0.5) {
      lastW = t.w;
      clearTimeout(regen);
      if (Math.abs(t.w - recipeTray.w) > 0.5) {
        regen = setTimeout(() => {
          recipeTray = { w: st.tray.w, h: st.tray.h };
          idle(count);
        }, 150);
      }
    }
  });
  store.on("nogl", unCount);
  // the chapter's own count: the engine's live figure on Pl. II, else the plate's throwing schedule
  store.on("frame", () => {
    if (st.section < 0 || Math.abs(st.plate - 2) > 1) return;
    const s = bath.stats;
    const live = st.plate === 2 && st.a === 2 && Number.isFinite(s.drops) && !bath.isNull;
    // the engine's figure counts every drop on the water: yours are listed after the plus, so take them out here
    if (live) yours = bath.userOps.filter((o) => o && o.type === 1).length;
    // (without the engine's figure: the throwing schedule, brought to this bath's own total once that is known)
    const n = live ? Math.max(0, s.drops - yours) : Math.round(scheduledDrops(2, st.T[2]) * (counted ? counted.total / SCHEDULED : 1));
    const off = live && counted && n !== counted.total && healedAt !== recipeTray?.w && st.T[2] >= PLATES[2].tEnd - 1e-3 && !s.pending;
    if (!off) offSince = 0;
    else if (!offSince) offSince = performance.now();
    else if (performance.now() - offSince > 1000) heal(n);
    const txt = pad(n, 4);
    if (txt !== shown) dropsEl.textContent = shown = txt;
    if (yours !== shownYours) yoursEl.textContent = String((shownYours = yours));
  });
  // a lift clears the user's drops: the count follows the water
  store.on("section", ({ plate }) => {
    if (plate !== 2) yours = 0;
  });
  return {};
}
