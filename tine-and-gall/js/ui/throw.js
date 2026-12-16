// Pl. II: the card counts the drops on the bath (the plate's own, then yours), so throwing feels like adding to it.
import { store } from "../core/store.js";
import { pad, qs, scheduledDrops } from "../core/util.js";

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
  // the chapter's own count: the engine's live figure on Pl. II, else the plate's throwing schedule
  store.on("frame", () => {
    if (st.section < 0 || Math.abs(st.plate - 2) > 1) return;
    const s = bath.stats;
    const live = st.plate === 2 && st.a === 2 && Number.isFinite(s.drops) && !bath.isNull;
    // the engine's figure counts every drop on the water: yours are listed after the plus, so take them out here
    if (live) yours = bath.userOps.filter((o) => o && o.type === 1).length;
    const n = live ? Math.max(0, s.drops - yours) : scheduledDrops(2, st.T[2]);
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
