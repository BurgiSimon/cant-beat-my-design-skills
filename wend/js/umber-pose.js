// #umber → #fares: the figure's pose in the fares look, the one place it is written down. js/legs/figure.js draws him
// so; js/fares.js sets "Fares, please." beside where his palm comes to rest by it, before he has got there.
// - dx: his plane (z1) steps this far, in frame widths (negative: left);
// - s: and grows this much, about pivot (frame uv: his feet, so the cut at the frame's foot stays below the screen);
// - dim: the look's tint toward umber #16130F, on z0 and z1 (the gangway's look deepens it to 0.75).
// dx and s apply only on landscape screens (at least 700 px wide, aspect 4:5 or wider); on phones and portrait
// screens he stays in his place and only the dim applies. The step is eased in over the Umber's p 0.94–1 and holds
// from fares p 0; over the fares' last 60% of a screen he goes back to his place (the gangway's look).
export const FARES_POSE = Object.freeze({ dx: -0.12, s: 1.08, pivot: Object.freeze([0.48, 1]), dim: 0.5 });
