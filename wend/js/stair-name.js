// Wend — #stair: where the painted name may sit. Its cap top stays --s4 under the header (the header never covers key
// text): on a screen where the layout's baseline would put the name under the header, it comes down by the
// difference. js/legs/arch.js moves the type plane by that much, and js/stair.js starts the copy under it.
export function nameLift(capTop) {
  const header = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--header")) || 64;
  return Math.max(0, Math.ceil(header + 16 - capTop));
}
