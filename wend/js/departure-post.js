// #departure: the morning post's clock, shared by departure.js (which knows when the board lifted and when the page
// went round) and the valley leg (which draws the contrail). Times are performance.now() seconds.
export const POST = { delay: 8, draw: 6, t0: Infinity };

// the post leaves `delay` seconds from now (after the board lifts; again after each loop). Until then: undrawn.
export function schedulePost(now = performance.now() / 1000) { POST.t0 = now + POST.delay; }
// 0 → 1 as the contrail draws itself; 0 before it leaves
export function postHead(now) { return Math.min(1, Math.max(0, (now - POST.t0) / POST.draw)); }
