/* Small things, drawn by hand. A character is a pixel: KEY gives its ramp and step; anything else is nothing.

     name: { tall, sizes: [[frame, frame ...], ...] }

   tall   metres; the size whose height in pixels comes nearest to that is drawn, one picture pixel for one character. Nothing is
          ever scaled or turned. A little more than the truth, so that a walker is still a walker from the other bank.
   sizes  from large to small; every size has the same frames in the same order. Rows from the top.

   Everything looks to the right. */

import { figures } from "./figures.js";

export const KEY = {
  "#": ["ink", 1], "k": ["ink", 0], "w": ["cream", 4], "W": ["lime", 5], "r": ["shutRed", 3], "b": ["timber", 3], "B": ["timber", 1],
  "f": ["terra", 5], "t": ["terra", 3], "o": ["tile", 5], "s": ["slate", 3], "S": ["slate", 1], "e": ["sage", 3], "g": ["shutGreen", 3], "l": ["leaf", 4],
  "y": ["gold", 4], "Y": ["gold", 3], "d": ["slate", 4], "D": ["slate", 2], "p": ["pane", 2], "a": ["aare", 5], "A": ["aare", 4], "u": ["cloud", 4], "U": ["cloud", 3],
  "q": ["glow", 2], "*": ["glow", 4], "+": ["glow", 5],
  // the figures on the fountains: painted red and blue, gold, stone, bronze, hair and faces
  "m": ["shutRed", 4], "R": ["shutRed", 2], "v": ["shutRed", 1], "J": ["pane", 3], "G": ["gold", 2], "O": ["gold", 1],
  "T": ["stone", 4], "Z": ["stone", 2], "z": ["stone", 1], "E": ["copper", 4], "Q": ["copper", 3], "C": ["copper", 1],
  "x": ["cloud", 4], "X": ["cloud", 3], "j": ["ink", 2], "h": ["ink", 4], "N": ["timber", 0], "3": ["terra", 4],
};

// ---------------------------------------------------------------- people: two frames of walking, seven, five, three and two pixels high

const WALKER = [
  [`
.hh.
.hf.
.cc.
cccc
.cc.
.ll.
l..l`, `
.hh.
.hf.
.cc.
.cc.
.cc.
.ll.
.l..`],
  [`
.h.
.f.
.cc
.cc
l.l`, `
.h.
.f.
.cc
.cc
.l.`],
  [`
f.
c.
ll`, `
f
c
l`],
  [`
c
l`, `
c
l`],
];
const SKIRT = [
  [`
.hh.
.hf.
.cc.
ccc.
.cc.
cccc
.f.f`, `
.hh.
.hf.
.cc.
.cc.
.cc.
cccc
.ff.`],
  [`
.h.
.f.
.c.
ccc
f.f`, `
.h.
.f.
.c.
ccc
.f.`],
  [`
f.
c.
cc`, `
f
c
c`],
  [`
c
c`, `
c
c`],
];
const SITTER = [
  [`
.hh.
.hf.
.cc.
.ccl
...l`],
  [`
.f.
.c.
.ll`],
  [`
c
c`],
];
/* The same drawing in other clothes: hair, coat, legs */
const wear = (sizes, hair, coat, legs) => sizes.map((frames) => frames.map((rows) => rows.replace(/[hcl]/g, (c) => ({ h: hair, c: coat, l: legs })[c])));

// ---------------------------------------------------------------- cloth in the wind

/* Four frames of a flag on a pole: its columns go up and down, more so towards the free end. The pole is in the middle of the drawing. */
const wave = (cloth, pole) => [0, 1, 2, 3].map((f) => {
  const rows = cloth.trim().split("\n"), wide = rows[0].length, g = Array.from({ length: pole }, () => Array(wide + 1).fill("."));
  g.forEach((row) => { row[0] = "#"; });
  for (let x = 0; x < wide; x++) {
    const up = Math.round(Math.sin((x / wide) * 5.4 - f * Math.PI / 2) * Math.min(1, x / wide * 1.7) * Math.min(1, wide / 8)) + 1;
    rows.forEach((row, y) => { if (g[y + up]) g[y + up][x + 1] = row[x]; });
  }
  return g.map((row) => ".".repeat(wide) + row.join("")).join("\n");
});

/* The town's colours, red over white */
const redWhite = (wide, half) => [..."rW"].flatMap((c) => Array(half).fill(c.repeat(wide))).join("\n");

// ---------------------------------------------------------------- water that jumps

/* Three frames of a jet, h pixels high: a white core, and drops that fall beside it, first near and further down also far. Then the
   same three in the light of the lamps. */
const jet = (h) => [["W", "a", "A"], ["+", "*", "q"]].flatMap(([core, bright, dim]) => [0, 1, 2].map((f) => {
  if (h < 5) return Array.from({ length: h }, (_, y) => (y + f) % 3 ? bright : core).join("\n");
  const drop = (y, i) => [bright, bright, ".", dim, ".", "."][(y - f * 2 + i + 6) % 6];
  const rows = Array.from({ length: h - 1 }, (_, y) => {
    const near = y > h * 0.1, far = y > h * 0.45;
    return [far ? drop(y, 0) : ".", near ? drop(y, 2) : ".", core, near ? drop(y, 5) : ".", far ? drop(y, 3) : "."].join("");
  });
  return [...rows, `${bright}${bright}${core}${bright}${bright}`].join("\n");
}));
const JETS = [44, 30, 20, 13, 8, 5, 3, 2].map(jet);

/* The jet over the roofs: a core of three pixels, and a crown that opens at the top and falls back on both sides */
const spring = (h) => [["W", "a", "A"], ["+", "*", "q"]].flatMap(([core, bright, dim]) => [0, 1, 2].map((f) => {
  const half = Math.max(2, Math.round(h * 0.24)), wide = half * 2 + 3, rows = Array.from({ length: h }, () => Array(wide).fill("."));
  for (let x = 1; x <= half; x++) {
    const top = Math.round((x / half) ** 2 * h * 0.34), long = Math.round(h * (0.34 - 0.2 * x / half));
    for (let y = top; y < Math.min(h, top + long); y++) {
      const drop = (y - top < 2 ? core : [bright, bright, ".", dim, ".", "."][(y - f * 2 + x * 4 + 12) % 6]);
      rows[y][half + 1 + x] = rows[y][half + 1 - x] = drop;
    }
  }
  rows.forEach((row, y) => { row[half + 1] = core; row[half] = row[half + 2] = (y + f) % 5 ? core : bright; });
  return rows.map((row) => row.join("")).join("\n");
}));

/* Six frames of a ring that lies on the air and grows: closed, two pixels thick */
const ring = (h) => [1, 2, 3, 4, 5, 6].map((f) => {
  const b = h / 2, a = b * 2.3, r = (x, y, cut) => Math.hypot((x + 0.5 - a) / (a * f / 6 - cut), (y + 0.5 - b) / Math.max(0.5, b * f / 6 - cut * 0.75));
  return Array.from({ length: h }, (_, y) => Array.from({ length: Math.round(a * 2) }, (_, x) => r(x, y, 0) <= 1 && r(x, y, 2) > 1 ? (y < b ? "Y" : "y") : ".").join("")).join("\n");
});

/* What runs from a spout into the basin: a bow, h pixels high and a little wider, three frames by day and three in the light of the lamps */
const bow = (h) => [["W", "a"], ["+", "*"]].flatMap(([core, bright]) => [0, 1, 2].map((f) => {
  const wide = Math.round(h * 1.3), rows = Array.from({ length: h }, () => Array(wide).fill("."));
  for (let x = 0, last = 0; x < wide; x++) {
    const to = Math.round((x / (wide - 1)) ** 2 * (h - 1));
    for (let y = Math.min(last + 1, to); y <= to; y++) rows[y][x] = (x + y - f + 3) % 3 ? core : bright;
    last = to;
  }
  if (h > 6) rows[h - 1][wide - 2 - f % 2 * 2] = core; // and a drop that jumps back
  return rows.map((row) => row.join("")).join("\n");
}));
const BOWS = [24, 16, 11, 8, 5, 3, 2].map(bow);

const PIGEON = [
  [`
D.......D
dd.....dd
.ddd.ddd.
..dduddW.
...uuu...`, `
...uuu.W.
.ddduddd.
dd..u..dd
D.......D`],
  [`
d...d
.dDd.
..d..`, `
..d..
.dDd.
d...d`],
  [`
d.d
.d.`, `
.d.
d.d`],
  ["dd", "d."],
];

// ---------------------------------------------------------------- everything

export const SPRITES = {
  ...figures,
  walker1: { tall: 2.3, sizes: wear(WALKER, "B", "r", "S") },
  walker2: { tall: 2.3, sizes: wear(WALKER, "b", "p", "w") },
  walker3: { tall: 2.3, sizes: wear(WALKER, "k", "s", "B") },
  walker4: { tall: 2.3, sizes: wear(WALKER, "B", "y", "S") },
  walker5: { tall: 2.3, sizes: wear(SKIRT, "B", "o", "o") },
  walker6: { tall: 2.3, sizes: wear(SKIRT, "b", "e", "e") },
  walker7: { tall: 2.3, sizes: wear(WALKER, "w", "t", "b") },
  walker8: { tall: 2.3, sizes: wear(SKIRT, "k", "W", "W") },
  sitter1: { tall: 1.7, sizes: wear(SITTER, "B", "r", "S") },
  sitter2: { tall: 1.7, sizes: wear(SITTER, "b", "w", "s") },
  sitter3: { tall: 1.7, sizes: wear(SITTER, "k", "y", "B") },
  dog: { tall: 0.8, sizes: [
    [`
b...b.
.bbbbb
.bbbb.
.b..b.`, `
b...b.
.bbbbb
.bbbb.
b..b..`],
    [`
b.b
.bb`, `
b.b
bb.`],
    ["b", "b"],
  ] },
  cat: { tall: 1.2, sizes: [
    [`
k.....k.k
k.....kkk
.k....kkk
.kkkkkkk.
..kkkkkk.
..k.k.k.k`, `
.k....k.k
k.....kkk
k.....kkk
.kkkkkkk.
..kkkkkk.
..kk..kk.`],
    [`
k...k
kkkkk
.kkk.
.k.k.`, `
k...k
kkkkk
.kkk.
.kk..`],
    ["kk", "kk"],
  ] },

  /* Four strokes of the oar: in, through, out, back. The rower sits with the back to the bow. */
  boat: { tall: 2.3, sizes: [
    [`
.....hh..........
.ww..fh..........
.ff..rr..........
.ss.rrrw.........
WssWWrrWwwWWWWWWW
.rrrrrrrrrwwrrrr.
..BBBBBBBBBBwwB..
.............aww.`, `
.....hh..........
.ww..fh..........
.ff..rrr.........
.ss..rrrw........
WssWWrrWwWWWWWWWW
.rrrrrrrrwrrrrrr.
..BBBBBBBwBBBBB..
........awwa.....`, `
....hh...........
.ww.fh...........
.ff.rrr..........
.ss.rrww.........
WssWrwwWWWWWWWWWW
.rrrwrrrrrrrrrrr.
..BwwBBBBBBBBBB..
.awwa............`, `
....hh...........
.ww.fh...........
.ff.rrr..........
.ss.rrwwwwwwwww..
WssWWWWWWWWWWWWWW
.rrrrrrrrrrrrrrr.
..BBBBBBBBBBBBB..
.................`].map((f) => f.replace(/h/g, "B")),
    [`
...B......
.w.r......
WsrrwwWWWW
.rrrrrwwr.
..BBBBBBw.`, `
...B......
.w.r......
WsrrwWWWWW
.rrrrwrrr.
..BBBwBB..`, `
...B......
.w.r......
WsrwWWWWWW
.rrwrrrrr.
..wBBBBB..`, `
...B......
.w.rwwww..
WsrrWWWWWW
.rrrrrrrr.
..BBBBBB..`],
    [`
.w.r..
WrrrrW
.BBBB.`, `
.w.r..
WrrrrW
.BBBB.`, `
.w.r..
WrrrrW
.BBBB.`, `
.w.r..
WrrrrW
.BBBB.`],
  ] },
  /* What the boat leaves behind on the water. As wide as two boats and as high as one, so that both change their size together. */
  wake: { tall: 2.3, sizes: [
    [`
.................................................
.................................................
.................................................
.................................................
.................................................
....a.....a..aa..WW..............................
aa.....aa...WW..WWW.WWWW.........................
...aa.....a...aa...WWW...........................`, `
.................................................
.................................................
.................................................
.................................................
.................................................
...a....aa...aa.WW...............................
.....aa....WW..WWWW..WWW.........................
.a.....aa...a...WWW..............................`, `
.................................................
.................................................
.................................................
.................................................
.................................................
.aa.....a...aa..WWW..............................
....a.....aa..WW..WW.WWW.........................
....aa......aa..WW...............................`],
    [`
...............................
...............................
...............................
...a..aa.WW....................
.aa..a...WWW...................`, `
...............................
...............................
...............................
.aa..a..WWW....................
....aa..WW.W...................`, `
...............................
...............................
...............................
..a..aa..WW....................
a...a..WW.WW...................`],
    [`
................
................
.aa.WW..........`, `
................
................
a.aa.W..........`, `
................
................
..a.WW..........`],
  ] },
  /* The small white boat that lands at the quay */
  ferry: { tall: 3, sizes: [
    [`
.........##...........
.....WWWWWWWWWWW......
.....WppWppWppWW......
.....WppWppWppWW.yB...
.....WWWWWWWWWWW.yy...
WWWWWWWWWWWWWWWWWWWWWW
WrrrrrrrrrrrrrrrrrrrW.
.WWWWWWWWWWWWWWWWWWW..
..DDDDDDDDDDDDDDDDD...`],
    [`
....WWWWWW...
....WpWpWW.y.
WWWWWWWWWWWWW
WrrrrrrrrrrW.
.WWWWWWWWWW..`],
    [`
..WWW..
WWWWWWW
.rrrrr.`],
  ] },
  crate: { tall: 1.2, sizes: [[`
bbbb
bBBb
bbbb`], [`
bb
bb`], ["b"]] },
  /* The boat's lantern at night, and its light on the water */
  lantern: { tall: 3.4, sizes: [
    [`
.q.
q+q
*+*
q*q
.B.
.B.
.B.`], [`
.q.
q+q
.*.
.B.
.B.`], ["+"]] },
  glimmer: { tall: 3.4, sizes: [
    [`
.++..
.***.
.*...
..**.
...*.
.*...
...q.
.q...`, `
..++.
.***.
..**.
.*...
..*..
...*.
.q...
..q..`],
    [`
.+.
**.
.**
*..
.q.`, `
.+.
.**
*..
.*.
q..`],
    ["*", "*"],
  ] },
  swan: { tall: 1.3, sizes: [
    [`
.....WW.
.....WWo
.....W..
.WWW.W..
WWWWWWW.
.WWWWW..`, `
........
........
.....WW.
.WWW.WWo
WWWWWWW.
.WWWWW..`],
    [`
...Wo
...W.
WWWW.
.WWW.`, `
.....
.....
WWWWo
.WWW.`],
    [`
..W
WWW`, `
..W
WWW`],
    ["W", "W"],
  ] },
  cygnet: { tall: 0.6, sizes: [[`
..uo
uuu.
uuu.`, `
...o
uuuu
uuu.`], [`
.u
uu`, `
.u
uu`], ["u", "u"]] },
  /* A bather with the orange bag that keeps the clothes dry */
  bather: { tall: 0.8, sizes: [
    [`
.BB.oo
.ff.oo
afaaoo`, `
.BB..oo
.ff.ooo
aafa.oa`],
    [`
f.o
aao`, `
f.o
aoa`],
    ["fo", "fo"],
  ] },
  jackdaw: { tall: 1.6, sizes: [
    [`
#...#
.#.#.
..#..`, `
.....
#####
..#..`, `
..#..
.###.
#...#`],
    [`
#.#
.#.`, `
...
###`, `
.#.
#.#`],
    ["##", "##", "#."],
  ] },
  bat: { tall: 1.6, sizes: [
    [`
k...k
kk.kk
.kkk.`, `
.....
.kkk.
kk.kk`],
    [`
k.k
.k.`, `
.k.
k.k`],
  ] },
  pigeon: { tall: 1.1, sizes: PIGEON },
  pigeonLight: { tall: 1.1, sizes: PIGEON.map((size) => size.map((f) => f.replace(/d/g, "u"))) }, // over roofs
  pigeonSits: { tall: 0.6, sizes: [[`
..D
ddd
.d.`], [`
.D
dd`], ["d"]] },

  flagTown: { tall: 6.9, sizes: [wave(redWhite(20, 7), 34), wave(redWhite(14, 5), 24), wave(redWhite(9, 3), 14), wave(redWhite(6, 2), 8), wave(redWhite(3, 1), 5)] },
  /* Ours: gold with an 11 */
  flagOurs: { tall: 5, sizes: [
    wave(`
yyyyyyyyyyyyyyyyy
yyyyyyyyyyyyyyyyy
yyyyykyyyyyykyyyy
yyyykkyyyyykkyyyy
yyykkkyyyykkkyyyy
yyyykkyyyyykkyyyy
yyyykkyyyyykkyyyy
yyyykkyyyyykkyyyy
yyyykkyyyyykkyyyy
yyyyyyyyyyyyyyyyy
YYYYYYYYYYYYYYYYY`, 25),
    wave(`
yyyyyyyyyyy
yyyykyyykyy
yyykkyykkyy
yyyykyyykyy
yyyykyyykyy
yyyykyyykyy
yyyyyyyyyyy`, 16),
    wave(`
yyyyyyyyy
yykyyykyy
ykkyykkyy
yykyyykyy
yykyyykyy
yyyyyyyyy`, 12),
    wave(`
yyyyy
ykyky
yyyyy`, 7),
    wave(`
yyy
yyy`, 4),
  ] },

  parasol: { tall: 2.7, sizes: [
    [`
....W....
..WWWWW..
.WWwWWwW.
WWwWWWWwW
....b....
....b....
.bbbbbbb.
.b..b..b.`],
    [`
..W..
WWWWW
..b..
.bbb.`],
    [`
WWW
.b.`],
  ] },
  stallRed: { tall: 2.6, sizes: [
    [`
.rrWWrrWWrrWWr.
rrWWrrWWrrWWrrW
rrWWrrWWrrWWrrW
.b...........b.
.b.oooggeeyy.b.
bbbbbbbbbbbbbbb
bBBBBBBBBBBBBBb
bBBBBBBBBBBBBBb`],
    [`
.rWWrWWrW.
rWWrWWrWWr
.b......b.
.boogeeyb.
bBBBBBBBBb`],
    [`
rWrWr
b.o.b
bbbbb`],
  ] },
  stallGreen: { tall: 2.6, sizes: [
    [`
.ggWWggWWggWWg.
ggWWggWWggWWggW
ggWWggWWggWWggW
.b...........b.
.b.llorrllyy.b.
bbbbbbbbbbbbbbb
bBBBBBBBBBBBBBb
bBBBBBBBBBBBBBb`],
    [`
.gWWgWWgW.
gWWgWWgWWg
.b......b.
.bllorlyb.
bBBBBBBBBb`],
    [`
gWgWg
b.l.b
bbbbb`],
  ] },

  /* A piece of a train: put close together they make a whole one that can go round a bend */
  train: { tall: 4.4, sizes: [
    [`
WWWWWWWWWWWW
WWWWWWWWWWWW
WppWWppWWppW
WppWWppWWppW
rrrrrrrrrrrr
rrrrrrrrrrrr
DDDDDDDDDDDD
..##....##..`, `
.WWWWWWWWWWW
WWWWWWWWWWWW
pppWWppWWppW
pppWWppWWppW
rrrrrrrrrrrr
rrrrrrrrrrrr
DDDDDDDDDDDD
..##....##..`],
    [`
WWWWWW
pWppWp
rrrrrr
DDDDDD`, `
WWWWW.
pWpWpp
rrrrrr
DDDDDD`],
    [`
WWWW
prpp
rrrr`, `
WWW.
prpp
rrrr`],
  ] },
  bus: { tall: 3.6, sizes: [
    [`
.yyyyyyyyyyyyyyyyyyyy.
yppypppypppypppypppypp
yppypppypppypppypppypp
yppypppypppypppypppypp
WWWWWWWWWWWWWWWWWWWWWW
WWWWWWWWWWWWWWWWWWWWWW
yyyyyyyyyyyyyyyyyyyyyy
...##............##...`],
    [`
yyyyyyyyyyyy
yppyppyppypp
WWWWWWWWWWWW
yyyyyyyyyyyy
..#......#..`],
    [`
yyyyyyy
ppyppyp
WWWWWWW`],
  ] },

  /* Smoke grows old in five frames */
  smoke: { tall: 1.6, sizes: [
    [`
.xx.
xxX.
.X..`, `
.xx..
xxxX.
xxXX.
.XX..`, `
..xx..
.xxxx.
xxxxXX
.xxXX.
..XX..`, `
..xx..
.xx.X.
xx..XX
..XX..`, `
.xx...
....X.
x..X..`],
    ["xx\nX.", `
.xx
xxX
.X.`, `
.xx.
xxxX
xXX.
.X..`, `
.xx.
x.XX
.X..`, `
.x.
X.X`],
    ["x", "xx", "xX", "x.X", "X"],
  ] },
  geranium: { tall: 0.6, sizes: [[`
...r.m...
.mrrrmr..
rrmlrrmr.
lrlrmlrll
.lglrlgl.
..l.gl.l.`], [`
.rm.r
mrrmr
lrlrl
.gl.g`], [`
rm.
lrl`], ["r"]] },
  bow: { tall: 0.75, sizes: BOWS },
  bowHigh: { tall: 1.4, sizes: BOWS },
  jetHigh: { tall: 4.8, sizes: JETS },
  jetTop: { tall: 25, sizes: [54, 36, 26, 18, 12].map(spring) },
  ring: { tall: 21, sizes: [28, 20, 14, 10, 7].map(ring) },
};
