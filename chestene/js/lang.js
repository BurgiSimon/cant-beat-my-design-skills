// The page's language: English at /chestene/, Swiss Standard German at /chestene/de/ (lang="de" on <html>). The scene's
// words (the hints, the buttons for the keyboard, what the live region says, the almanac's lines) come in both, and
// L(en, de) picks the page's. Not for the worker, which has no page and paints no words.

export const DE = typeof document !== "undefined" && /^de\b/i.test(document.documentElement.lang);
export const L = (en, de) => (DE ? de : en);
