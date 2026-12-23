// The icons of the page, on the same square pixel as the picture. drawIcons() fills every [data-icon] with one.

const ICON = {
  moon: ["....###.", "..###...", ".###....", ".###....", ".###....", ".####..#", "..#####.", "...###.."],
  sun: ["...##...", ".#....#.", "...##...", "#.####.#", "#.####.#", "...##...", ".#....#.", "...##..."],
  pause: ["##..##", "##..##", "##..##", "##..##", "##..##", "##..##", "##..##"],
  play: ["##....", "####..", "#####.", "######", "#####.", "####..", "##...."],
  drone: ["###...###", ".#.....#.", ".#.###.#.", "..#####..", "..##.##..", "..#####..", ".#.....#.", "###...###"],
  dry: ["..#..", "..#..", ".#.#.", "#...#", "#...#", ".###."],
  running: ["..#..", "..#..", ".###.", "#####", "#####", ".###."],
  up: ["...#...", "..###..", ".#####.", "###.###", "##...##"],
  down: ["##...##", "###.###", ".#####.", "..###..", "...#..."],
  close: ["##...##", "###.###", ".#####.", "..###..", ".#####.", "###.###", "##...##"],
  tick: [".......##", "......###", "##...###.", "###.###..", ".#####...", "..###....", "...#....."],
  alert: ["###", "###", "###", "###", ".#.", "...", "###", "###"],
  menu: ["########", "........", "########", "........", "########"],
};

/** The pixels for which `on(x, y)` holds, as one SVG path: a rectangle for every run in a row, as high as the runs below it are equal. */
export function trace(w, h, on) {
  let d = "", open = new Map();
  for (let y = 0; y <= h; y++) {
    const row = new Map();
    if (y < h) for (let x = 0; x < w; x++) {
      if (!on(x, y)) continue;
      let end = x + 1;
      while (end < w && on(end, y)) end++;
      const key = x * 4096 + end;
      row.set(key, open.get(key) ?? y);
      x = end;
    }
    for (const [key, top] of open) if (!row.has(key)) d += `M${key >> 12} ${top}h${(key & 4095) - (key >> 12)}v${y - top}H${key >> 12}z`;
    open = row;
  }
  return d;
}

export function icon(name) {
  const rows = ICON[name], w = rows[0].length, h = rows.length;
  return `<svg class="icon" viewBox="0 0 ${w} ${h}" style="--w:${w};--h:${h}" aria-hidden="true" focusable="false" shape-rendering="crispEdges"><path fill="currentColor" d="${trace(w, h, (x, y) => rows[y][x] === "#")}"/></svg>`;
}

export function drawIcons(root = document) {
  for (const el of root.querySelectorAll("[data-icon]")) el.innerHTML = icon(el.dataset.icon);
}
