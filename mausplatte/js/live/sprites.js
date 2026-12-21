// The small ones, pixel by pixel. "." is empty; every letter is a colour of the sprite's own palette.

const S = (pal, ...frames) => frames.map((f) => ({ pal, rows: f.split("/") }));

const GREY = { g: "#8d8a90", G: "#a9a4a8", p: "#d99a96", k: "#1c1a20", w: "#d9d5d2" };
export const MOUSE = S(GREY,
  "....pG../..gggGg./pggggggk/.pg..gp.",
  "....pG../..gggGg./pggggggk/..pggp..");

const CAT = { k: "#2b2a30", d: "#1b1a20", w: "#efeae2", g: "!#b9d26a", p: "#d99a96" };
export const CAT_SIT = S(CAT,
  "...k...k../...kkkkk../...kgkgk../...kwpwk../....wwwk../...kkwwk../..kkkwwk../..kkkkwk../k.kkkkwk../kkkkkkww..",
  "...k...k../...kkkkk../...kgkgk../...kwpwk../....wwwk../...kkwwk../..kkkwwk../..kkkkwk../..kkkkwk../.kkkkkww..",
  "...k...k../...kkkkk../...kdkdk../...kwpwk../....wwwk../...kkwwk../..kkkwwk../..kkkkwk../..kkkkwk../.kkkkkww..");
export const CAT_WALK = S(CAT,
  "k.......k.k./k.......kkkk/.k.kkkkkkgkg/.kkkkkkkkwpw/..kkkkkkkww./..k.k..k.w../.k..k..w..w.",
  "k.......k.k./k.......kkkk/.k.kkkkkkgkg/.kkkkkkkkwpw/..kkkkkkkww./...kk...kw../...k....w...");

const GOAT = { k: "#26232a", w: "#eee9de", W: "#d6cfc2", h: "#8b7f70", e: "!#d8a83c" };
export const GOAT_STAND = S(GOAT,
  "..h........../..hh........./.kkkk......../kkekkk......./kk.kkkkwwwww./...kkkkwwwwwW/...kkkkwwwwwW/...kkkkwwwww./...k..k.w..w./...k..k.w..w./...k..k.W..W.",
  "............./............./...hkkkwwwww./..hkkkkwwwwwW/.kkkkkkwwwwwW/kkekkkkwwwww./kkk.k.k.w..w./k..k..k.w..w./...k..k.W..W.");

const MAN = { o: "#e06a1c", O: "#b44e12", y: "#f0d36a", h: "#f2efe6", s: "#e6b48e", b: "#2c3550", B: "#1f263c", k: "#2a262a", t: "!#9fd6c8" };
export const HAND = S(MAN,
  "...hhhh.../..hhhhhh../..hssss.../...ssss.../....ss..../..ooooo.../.oooyoooo./.oooyoooos/.ooyyyoottt/.oooyoo.ttt/.oooyoo.../..oooo..../..bbbb..../..bbbbb.../..bb.bb.../..bb.bb.../..bb.bb.../..BB.BB.../..kkkkkk..",
  "...hhhh.../..hhhhhh../..hssss.../...ssss.../....ss..../..ooooo.../.oooyoooo./.oooyooooo/.ooyyyoosss/.oooyoo.ttt/.oooyoo.ttt/..oooo..../..bbbb..../..bbbbb.../..bb.bb.../..bb.bb.../..bb.bb.../..BB.BB.../..kkkkkk..");

export const SNOWMAN = S({ w: "#f4f5fb", W: "#cfd6e8", k: "#26242a", o: "#b8452e", h: "#4b5a72", b: "#6b4a34" },
  "...hhhh.../..hhhhhh../...wwww.../..wkwkww../..wwoooW../...wwww.../..wwkwwW../b.wwwwwWb./.bwwkwwWb../..wwwwww../.wwwwwwwW./wwwwkwwwwW/wwwwwwwwwW/.wwwwwwWW.");

export const HELI = S({ r: "#c8352c", R: "#962620", w: "#f2efe6", g: "#38455e", k: "#33323a", s: "#9aa3aa" },
  "......kkkkkkkk./.......k......./k....rrrrr...../rrrrrrwwggg..../k....RRrrrggr../......RRRRRR.../....s.s..s.s.../.....sssssss...",
  "..kkkkkkkk...../.......k......./.k...rrrrr...../rrrrrrwwggg..../.k...RRrrrggr../......RRRRRR.../....s.s..s.s.../.....sssssss...");

export const GLIDER = S({ a: "#d2453a", b: "#f0c43c", k: "#2a2a30" }, ".aabaa./aabbbaa/a.....a/.k...k./..k.k../...k.../...k...");
export const GLIDER2 = S({ a: "#2f74b8", b: "#f2efe6", k: "#2a2a30" }, ".aabaa./aabbbaa/a.....a/.k...k./..k.k../...k.../...k...");
export const CHOUGH = S({ k: "#1d1c22" }, "k...k/.k.k./..k..", "...../kk.kk/..k..");
