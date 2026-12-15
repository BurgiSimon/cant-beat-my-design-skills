// Wend — #clearline's cloud slips: the beats and the rules that js/clearline.js (the paperwork) and the astronaut leg
// (js/legs/astronaut.js: the word that steps back, the Lookout's nudge) both read. Apart from the leg, so that the
// paperwork's module, which starts with the page, never pulls the leg into the first view.

// the cloud slips' beats in #clearline's p: the crew line is up from the start and out by 0.37; On board comes in at
// the stop where it lies along the foot, else at the pass (in 0.62–0.66), and is out by 0.89
export const SLIPS = { lineOut: [0.33, 0.37], boardIn: { foot: 0.41, sky: 0.62 }, fadeIn: 0.04, boardOut: [0.85, 0.89] };
// a short screen in landscape (CSS px; a phone on its side): the slips are laid over the word
export const crowded = (w, h) => w > 0.8 * h && h <= 460;
// a squarish window crops the landscape frame hard and would leave him off the left of the screen: his rock (at rest,
// rect R) is brought in by this many px, to 2% of the width w. Anywhere else it is 0 and he is exactly as painted
export const nudge = (R, w) => Math.max(0, 0.02 * w - R.x);
