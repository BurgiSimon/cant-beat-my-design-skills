// Rolling figures, as on a mechanical counter: each digit is a column of 0–9 (and a blank, for a leading zero) that
// rolls to its place, the columns a beat apart. The element keeps its number as text for screen readers (a
// visually-hidden copy); the columns are aria-hidden. Under calm they jump.
//
//   const n = new Odometer(el, { digits: 2, decimals: 1, suffix: "%" });   // reads its first value from el's text
//   n.set(39.2, { delay: 0.06 });
import { calm } from "./core.js";

export class Odometer {
  constructor(el, { digits = 2, decimals = 1, suffix = "" } = {}) {
    this.el = el;
    this.digits = digits;
    this.decimals = decimals;
    this.suffix = suffix;
    const first = parseFloat(el.textContent.replace(/[^\d.]/g, "")) || 0;
    const face = document.createElement("span");
    face.className = "behind-odo";
    face.setAttribute("aria-hidden", "true");
    this.cols = [];
    for (let i = 0; i < digits + decimals; i++) {
      if (i === digits && decimals) face.append(span("behind-odo__pt", "."));
      const col = span("behind-odo__col", "");
      col.append(span("", " ")); // a figure space: the blank before a number under ten
      for (let n = 0; n < 10; n++) col.append(span("", String(n)));
      const win = span("behind-odo__win", "");
      win.append(col);
      face.append(win);
      this.cols.push(col);
    }
    if (suffix) face.append(span("behind-odo__unit", suffix));
    this.text = span("visually-hidden", "");
    el.replaceChildren(face, this.text);
    this.set(first, { instant: true });
  }

  /** Roll to a value. delay: seconds before the first column moves; the others follow 50 ms apart, right to left. */
  set(value, { delay = 0, instant = calm } = {}) {
    const s = value.toFixed(this.decimals).replace(".", "").padStart(this.digits + this.decimals, " ");
    const n = this.cols.length;
    this.cols.forEach((col, i) => {
      const ch = s[i];
      const idx = ch === " " ? 0 : +ch + 1; // the blank is the column's first place
      col.style.transitionDelay = instant ? "0s" : `${(delay + (n - 1 - i) * 0.05).toFixed(3)}s`;
      col.classList.toggle("is-instant", instant);
      col.style.setProperty("--i", idx);
    });
    this.text.textContent = `${value.toFixed(this.decimals)}${this.suffix}`;
    this.value = value;
  }
}

function span(cls, text) {
  const s = document.createElement("span");
  if (cls) s.className = cls;
  if (text) s.textContent = text;
  return s;
}
