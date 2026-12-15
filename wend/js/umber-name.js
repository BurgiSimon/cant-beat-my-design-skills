// #umber: where the painted name may sit. Its cap top stays 16 px under the header (the header never covers key
// text): on a short screen where the layout would put the name under the header, it comes down by the difference.
// js/legs/figure.js moves the type plane by that much and reports where its baseline is drawn (place(y), viewport
// px, on every relayout); js/umber.js starts the copy under it (onPlaced).
export const placed = { y: 0, v: 0 };
const subs = new Set();

export function nameLift(capTop) {
  const header = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--header")) || 64;
  return Math.max(0, Math.ceil(header + 16 - capTop));
}
export function place(y) { placed.y = y; placed.v++; for (const f of subs) f(placed); }
export const onPlaced = (f) => { subs.add(f); return () => subs.delete(f); };
