// The four pictures of our work, 56 pixels high: a portal, an order just before midnight, a sign at a bus stop, a plan of beds. And what
// stands in front of the house. They are painted with a few rectangles and stamps into the same rows of characters that faces.js turns
// into SVG (its PAINT has the colours). All that matters stands in the middle, in the columns 14 to 154; from there wall, sky and road go
// on to both sides, as far as the widest column of text needs, and a narrow one cuts them off.

const LEFT = -60, RIGHT = 228, WIDE = RIGHT - LEFT, HIGH = 56;

const DIGIT = { // 3 x 5
  0: "#### ## ## ####", 1: " # ##  #  # ###", 2: "##   # # #  ###", 3: "##   # #   ### ", 4: "# ## ####  #  #", 5: "####  ##   ### ", 8: "#### ##### ####", ":": "    #     #    ",
};

const GEAR = `
   yyy
 y yyy y
 yyyyyyy
yyyuuuyyy
yyyu uyyy
yyyuuuyyy
 yyyyyyy
 y yyy y
   yyy`;
const SMALL_GEAR = `
 g g 
ggggg
 g g 
ggggg
 g g `;
const PHONE = `
   rrrrrrrrrrrr
 rrrrrrrrrrrrrrrr
rrrRRRRRRRRRRRRrrr
rrr   rrrrrr   rrr
 R   rrwwwwrr   R
    rrwwKKwwrr
    rrwKwwKwrr
   rrrwwKKwwrrr
   rrrrwwwwrrrr
  rrrrrrrrrrrrrr
  RRRRRRRRRRRRRR`;
const CUP = `
 s  s
  s  s
 s  s
wwwwwwwt
wwwwwwwttt
wwwwwwwt t
wwwwwwwttt
 wwwwwtt
sssssssss`;
const LOUPE = `
 DDDDD
DDOwODD
DOwOOOD
DwOOOOD
DOOOOwD
DDOOwDD
 DDDDD`;
const VAN = `
wwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwt
wwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwtttttttt
wwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwtKKKKKKtt
wwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwtKOOOOKKtt
wwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwtKOOOOOKKt
wwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwtKOOOOOOKtt
wwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwtKKKKKKKKttt
wwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwtttttttttttttt
wwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwttttttStttttttt
yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyggggggggggggYY
wwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwttttttttttttYY
wwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwtttttttttttttt
wwwwwKKKKKwwwwwwwwwwwwwwwwwwwwwwwwtttKKKKKtttttt
sssKKKKKKKKKsssssssssssssssssssssssKKKKKKKKKssss
   KKKSSSKKK                       KKKSSSKKK
   KKKSwSKKK                       KKKSwSKKK
   KKKSSSKKK                       KKKSSSKKK
    KKKKKKK                         KKKKKKK
     KKKKK                           KKKKK`;
const GLASS = `
 wwwww
wwwwwww
wywywyw
yyYyyyyww
yyYyyyy w
yyYyyyy w
yyYyyyyww
yygyyyy
 yyyyy`;
const CRATE = `
 L  L  L  L
 L  L  L  L
mmmmmmmmmmmm
mxxxxxxxxxxm
mxxNNNNNNxxm
mxxxxxxxxxxm
nnnnnnnnnnnn`;
const BUS = `
 wwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwww
wwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwww
wKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKw
wKyyyyyKKOOOOOOOKOOOOOOOKOOOOOOOKOOOOOOOKOOKw
wKOOOOOKKOOOOOOOKOO44OOOKOOOOOOOKO22OOOOKOOKw
wKO33OOKKOO22OOOKO2222OOKOOOOOOOK2222OOOKOOKw
wKO333OKKO2222OOKO2222OOKOOOOOOOK2222OOOKOOKw
wKOaaaOKKOrrrrOOKObbbbOOKOOOOOOOKgggggOOKOOKw
wKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKw
wrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr
wrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr
YrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrR
YrrrrrrKKKKKrrrrrrrrrrrrrrrrrrrrrrrKKKKKrrrRR
RRRRRKKKKKKKKKRRRRRRRRRRRRRRRRRRRKKKKKKKKKRRR
SSSSSKKKSSSKKKSSSSSSSSSSSSSSSSSSSKKKSSSKKKSSS
     KKKSwSKKK                   KKKSwSKKK
     KKKSSSKKK                   KKKSSSKKK
      KKKKKKK                     KKKKKKK
       KKKKK                       KKKKK`;
const WAITING = `
  nnnn
 nnnnnn
 n2222n
 n2K2K
  2222
  222
 aaaaa
aaaaaaa
aaaaa2aw
aaaa 22w
aaaa
aaaaa
aaaaa
 BBBB
 BB B
 BB B
 BB B
 BB B
 KK KK`;
const ROLL = `
    HHHH
  HHggggHH
 HggHggHggH
HggHgggHgggH
HgHH    HHgH
 HH      HH`;

/** The sheet to paint on, its first column is `left`: r a rectangle, two colours for a checkered one; put a stamp; n a number; line and ring what they say. */
function sheet(ground, wide = WIDE, high = HIGH, left = LEFT) {
  const rows = Array.from({ length: high }, () => Array(wide).fill(ground));
  const dot = (x, y, c) => { if (rows[y] && x >= left && x < left + wide) rows[y][x - left] = c; };
  return {
    dot,
    r(x, y, w, h, c, other = c) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) dot(i, j, (i + j) & 1 ? other : c); },
    put(x, y, stamp) { stamp.slice(1).split("\n").forEach((row, j) => [...row].forEach((c, i) => c !== " " && dot(x + i, y + j, c))); },
    n(x, y, number, c, size = 1) {
      [...String(number)].forEach((d, k) => [...DIGIT[d]].forEach((on, i) => on === "#" && this.r(x + (k * 4 + (i % 3)) * size, y + Math.floor(i / 3) * size, size, size, c)));
    },
    line(x, y, x2, y2, c) {
      const n = Math.max(Math.abs(x2 - x), Math.abs(y2 - y));
      for (let i = 0; i <= n; i++) this.r(Math.round(x + ((x2 - x) * i) / n), Math.round(y + ((y2 - y) * i) / n), Math.abs(y2 - y) > Math.abs(x2 - x) ? 2 : 1, 1, c);
    },
    ring(x, y, r, c, inside) {
      for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const far = Math.hypot(i, j); if (far < r + 0.4) { if (far > r - 1.4) dot(x + i, y + j, c); else if (inside) dot(x + i, y + j, inside); } }
    },
    get text() { return `\n${rows.map((row) => row.join("")).join("\n")}`; },
  };
}

/** West: the portal follows a part past five stations, and the telephone sleeps. */
function parts() {
  const s = sheet("2");
  s.r(LEFT, 0, WIDE, 3, "3");
  s.r(LEFT, 3, WIDE, 2, "3", "2");
  s.r(LEFT, 45, WIDE, 2, "H");
  s.r(LEFT, 47, WIDE, 9, "h");
  for (let x = -62; x < RIGHT; x += 34) s.r(x, 50, 21, 1, "d");
  s.r(76, 38, 10, 6, "S");
  s.r(70, 43, 22, 2, "z");
  s.r(40, 4, 82, 35, "i");
  s.r(42, 6, 78, 31, "w");
  s.r(42, 6, 78, 5, "B");
  for (const x of [44, 47, 50]) s.r(x, 8, 2, 1, "O");
  s.r(46, 14, 26, 2, "z");
  s.r(46, 18, 16, 1, "s");
  s.r(48, 28, 48, 1, "a");
  s.r(96, 28, 18, 1, "s");
  [46, 62, 78, 94, 110].forEach((x, i) => {
    s.r(x, 25, 7, 7, i < 3 ? "a" : i < 4 ? "u" : "s");
    if (i < 3) s.put(x + 1, 26, "\n    w\n   w\nw w\n w");
    else s.r(x + 1, 26, 5, 5, i < 4 ? "y" : "w");
    s.r(x, 34, 7, 1, "s");
  });
  s.put(93, 14, GEAR);
  s.put(131, 34, PHONE);
  s.put(146, 26, "\nBBBB\n  B\n B\nBBBB");
  s.put(151, 18, "\nBBBBB\n   B\n  B\n B\nBBBBB");
  s.put(16, 38, LOUPE);
  s.put(24, 40, SMALL_GEAR);
  s.put(31, 39, SMALL_GEAR.replaceAll("g", "z"));
  return s.text;
}

/** North: two minutes before midnight somebody still orders; the van stands ready, and one day of the five is free. */
function beer() {
  const s = sheet("i");
  s.r(LEFT, 24, WIDE, 6, "i", "B");
  s.r(LEFT, 30, WIDE, 18, "B");
  for (const [x, y] of [[6, 5], [19, 11], [33, 4], [47, 9], [58, 3], [98, 6], [109, 13], [121, 4], [136, 9], [160, 6], [27, 15], [103, 3], [-9, 7], [-22, 13], [-36, 4], [-51, 10], [176, 13], [189, 5], [203, 11], [219, 3]]) s.dot(x, y, "Y");
  s.put(142, 4, "\n  YYY\n YYY\nYYY\nYYY\nYYYY  Y\n YYYYY\n  YYY");
  for (let x = LEFT; x < RIGHT; x++) s.r(x, Math.round(27 - 4 * Math.sin(x / 31 + 0.6) - 1.6 * Math.sin(x / 7)), 1, 30, "k");
  s.r(LEFT, 48, WIDE, 8, "z");
  s.r(LEFT, 48, WIDE, 1, "P");
  // five days, one of them back
  for (let i = 0; i < 5; i++) {
    const x = 15 + i * 9, free = i === 4;
    s.r(x, 26, 8, 10, free ? "y" : "t");
    s.r(x, 26, 8, 3, free ? "u" : "R");
    s.r(x + 2, 31, 4, 1, free ? "u" : "S");
    s.r(x + 2, 33, 4, 1, free ? "u" : "S");
  }
  s.put(16, 41, CRATE);
  s.put(29, 41, CRATE);
  s.put(42, 41, CRATE);
  s.r(64, 2, 32, 53, "K");
  s.r(66, 5, 28, 46, "w");
  s.n(71, 8, "23:58", "i");
  s.r(68, 16, 24, 1, "s");
  for (const [y, much] of [[19, 11], [26, 8], [33, 5]]) {
    s.r(68, y, 6, 5, "m");
    s.r(69, y, 4, 1, "L");
    s.r(76, y + 2, 7, 1, "S");
    s.n(much > 9 ? 84 : 88, y, much, "i");
  }
  s.r(68, 41, 24, 7, "y");
  s.r(68, 47, 24, 1, "u");
  s.r(75, 44, 10, 1, "i");
  s.put(104, 32, VAN);
  s.r(112, 32, 17, 10, "L");
  s.put(116, 33, GLASS);
  return s.text;
}

/** East: the sign at the stop counts the minutes, and the bus that comes is the one it means. */
function bus() {
  const s = sheet("o");
  s.r(LEFT, 14, WIDE, 4, "o", "O");
  s.r(LEFT, 18, WIDE, 30, "O");
  s.put(100, 5, "\n     wwwww\n   wwwwwwwww  www\n wwwwwwwwwwwwwwwwww\nwwwwwwwwwwwwwwwwwwww");
  for (const [x, y] of [[-44, 6], [16, 10], [187, 9]]) s.put(x, y, "\n   www\n wwwwwww\nwwwwwwwwwww");
  for (let x = LEFT; x < RIGHT; x++) {
    s.r(x, Math.round(28 - 4 * Math.sin(x / 26 + 2) - 1.2 * Math.sin(x / 6)), 1, 20, "e");
    s.r(x, Math.round(34 - 3 * Math.sin(x / 15) - Math.sin(x / 3.3)), 1, 14, "l");
  }
  s.r(LEFT, 44, WIDE, 12, "P");
  s.r(LEFT, 44, WIDE, 1, "t");
  for (let x = -62; x < RIGHT; x += 22) s.r(x, 50, 12, 1, "t");
  // the pole and its sign
  s.r(46, 4, 2, 50, "i");
  s.r(42, 53, 10, 2, "i");
  s.r(22, 4, 50, 19, "i");
  s.r(24, 6, 46, 15, "K");
  s.n(27, 9, "11", "w", 2);
  s.r(44, 8, 1, 11, "S");
  s.put(26, 35, WAITING);
  return s.text;
}

/** South: three houses, one plan, a quarter of an hour, and then coffee. */
function beds() {
  const s = sheet("O");
  s.r(LEFT, 0, WIDE, 2, "o");
  s.r(LEFT, 2, WIDE, 2, "o", "O");
  s.r(LEFT, 46, WIDE, 2, "H");
  s.r(LEFT, 48, WIDE, 8, "h");
  s.r(14, 3, 106, 41, "i");
  s.r(16, 5, 102, 37, "w");
  const roofs = ["x", "B", "L"], blanket = ["a", "b", "e"], change = [[1, 5], [0, 3], [2, 6]];
  for (let k = 0; k < 3; k++) {
    const y = 7 + k * 12;
    if (k) s.r(18, y - 2, 98, 1, "s");
    s.r(20, y + 3, 13, 6, "t");
    s.r(18, y + 2, 17, 1, roofs[k]);
    s.r(20, y + 1, 13, 1, roofs[k]);
    s.r(23, y, 7, 1, roofs[k]);
    for (const x of [22, 26, 30]) s.r(x, y + 5, 2, 2, "B");
    for (let i = 0; i < 8; i++) {
      const x = 37 + i * 10, free = change.some(([a, b]) => a === k && b === i);
      s.r(x, y + 1, 1, 7, "S");
      s.r(x + 8, y + 4, 1, 4, "S");
      s.r(x + 1, y + 4, 7, 2, free ? "y" : (i + k) % 4 ? blanket[k] : "s");
      s.r(x + 1, y + 3, 2, 2, "t");
      s.r(x + 1, y + 6, 7, 1, "s");
    }
  }
  // the clock, its quarter in gold
  for (let y = -11; y <= 11; y++) for (let x = -11; x <= 11; x++) {
    const far = Math.hypot(x, y);
    if (far < 11.4) s.dot(139 + x, 16 + y, far > 9.6 ? "i" : x >= 0 && y <= 0 && far < 8.4 ? "y" : "w");
  }
  for (const [x, y] of [[139, 7], [148, 16], [139, 25], [130, 16]]) s.dot(x, y, "i");
  s.r(139, 9, 1, 8, "i");
  s.r(139, 16, 7, 1, "i");
  s.put(126, 37, CUP);
  s.put(140, 41, ROLL);
  return s.text;
}

/** What stands on the pavement in front of the house: the letter box with the eleven, a bench with its cat, a bicycle. */
function street() {
  const s = sheet(" ", 128, 36, 0);
  // the letter box
  s.r(7, 18, 3, 18, "S");
  s.r(9, 18, 1, 18, "z");
  s.r(4, 34, 9, 2, "z");
  s.r(1, 2, 15, 17, "i");
  s.r(2, 1, 13, 1, "i");
  s.r(2, 3, 13, 15, "y");
  s.r(2, 2, 13, 1, "Y");
  s.r(2, 16, 13, 2, "u");
  s.r(4, 5, 9, 2, "i");
  s.n(5, 9, 11, "i");
  // the bench: two feet, three slats behind, two to sit on
  for (const x of [27, 65]) { s.r(x, 12, 2, 24, "z"); s.r(x, 27, 7, 2, "z"); s.r(x + 5, 27, 2, 9, "z"); }
  for (const [y, c] of [[12, "H"], [16, "h"], [20, "h"], [25, "H"], [26, "h"]]) s.r(24, y, 51, c === "H" && y > 20 ? 1 : 2, c);
  for (const y of [13, 17, 21, 27]) s.r(24, y, 51, 1, "d");
  s.put(33, 15, `
         w  w
         wwww
        wkwwkw
        wwwwws
         wrws
     wwwwwwws
  wwwttwwwwss
 wwwtttwwwwss
wwwwttwwwwsssst
twwwwwwwwwwsssttt
 ttttttttttttttt`);
  // the bicycle leans on its stand
  s.ring(88, 27, 8, "K", " ");
  s.ring(114, 27, 8, "K", " ");
  s.line(88, 27, 95, 14, "R");
  s.line(88, 27, 100, 27, "r");
  s.line(100, 27, 96, 13, "r");
  s.line(100, 27, 109, 15, "r");
  s.line(96, 16, 109, 14, "r");
  s.line(108, 11, 114, 27, "r");
  s.r(92, 11, 9, 2, "D");
  s.r(105, 9, 8, 1, "K");
  s.r(112, 9, 2, 2, "D");
  s.r(99, 26, 3, 3, "S");
  s.r(101, 29, 1, 4, "S");
  s.r(100, 32, 4, 1, "K");
  s.line(98, 28, 93, 35, "z");
  s.r(110, 13, 11, 7, "H");
  s.r(110, 13, 11, 1, "g");
  for (const x of [112, 115, 118]) s.r(x, 15, 1, 5, "h");
  s.put(111, 8, "\n  L  l\n lLl LL\nLLlLLlL\n rlxLlr\n xrLxrx");
  for (const x of [88, 114]) s.r(x, 27, 1, 1, "s");
  return s.text;
}

/** The minutes the sign shows, one under the other, 12 rows each. */
function minutes() {
  const s = sheet(" ", 6, 60, 0);
  [4, 3, 2, 1, 0].forEach((m, i) => s.n(0, i * 12, m, "y", 2));
  return s.text;
}

/** name -> { text, more }. more: what moves in the picture (style sheet), { name, x, y, text } and, where it shows only in part, w and h. */
export const SCENES = {
  parts: () => ({ text: parts() }),
  beer: () => ({ text: beer() }),
  bus: () => ({ text: bus(), more: [{ name: "bus", x: 76 - LEFT, y: 32, text: BUS }, { name: "minutes", x: 54 - LEFT, y: 9, w: 6, h: 10, text: minutes() }] }),
  beds: () => ({ text: beds() }),
  street: () => ({ text: street() }),
};
