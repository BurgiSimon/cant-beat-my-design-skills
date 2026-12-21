// The page's language: English at /mausplatte/, Swiss Standard German at /mausplatte/de/ (lang="de" on <html>).
// Words that the scripts put on the page come in both, and L(en, de) picks the page's.

export const DE = typeof document !== "undefined" && /^de\b/i.test(document.documentElement.lang);
export const L = (en, de) => (DE ? de : en);

/** Numbers as Switzerland writes them: 4’478. */
export const num = (v, digits = 0) => {
  const [a, b] = Number(v).toFixed(digits).split(".");
  return a.replace("-", "−").replace(/\B(?=(\d{3})+(?!\d))/g, "’") + (b ? `.${b}` : "");
};
