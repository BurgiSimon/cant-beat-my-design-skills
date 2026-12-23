// What the page remembers between two visits, all of it in this browser: elfwerk-theme, elfwerk-paused, elfwerk-fountains.
// Storage can be switched off or full, and then nothing is remembered.

export function read(key) {
  try { return localStorage.getItem(`elfwerk-${key}`); } catch { return null; }
}

export function write(key, value) {
  try { value === null ? localStorage.removeItem(`elfwerk-${key}`) : localStorage.setItem(`elfwerk-${key}`, value); } catch {}
}

/** The numbers of the fountains found so far, 1 to 11. */
export function found() {
  try { return new Set(JSON.parse(read("fountains") ?? "[]").filter((n) => n >= 1 && n <= 11)); } catch { return new Set(); }
}
