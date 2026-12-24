/* The colours. Every surface wears a ramp of six steps from dark to light. Step 0 to 2 are out of the light and 3 to 5 in it: by day and at
   dusk that is the sun, by night 0 to 2 are the moon and 3 to 5 the lamps. "haze" is what every ramp fades to with distance.

   One line a ramp: name and six colours. The order of the lines is the ramp's number in the shaders (R below), so all hours keep it. */

const DAY = `
haze      46709f 5583b2 6c9ac4 88b2d4 a6cade c4deea
sky       2c68ba 4283cd 62a0da 8abde4 b2d8ea d9ece6
cloud     6d92c4 93b2d6 b7cfe2 dbe6ea f6f3ea fffdf6
aare      082c40 0d4352 15606a 2b837f 62b4a0 cdeed8
wetStone  15485a 2c6470 5a8a8c 8fb3a6 bdd4bc e2ecd2
wetTile   14384a 2e3c4a 554650 7e5550 a36c58 c48c6c
wetLeaf   0a3040 0f4348 185a50 2a7256 4b8c5e 7aa86c
wetGlow   2b837f 62b4a0 8fb3a6 bdd4bc e2ecd2 f6f6e4
tile      4a2232 74303a 9a3c38 b9443a d9603e f08e52
tileBrown 3c2636 5c3638 80463a 9c5038 bd6b42 dc9458
tileDark  2c2840 463846 624a46 7c5046 9c6a4e c0906a
slate     262c50 3a466e 55648c 7487a4 9babbc c6d3d6
roofSlate 18203e 243354 33486e 465f86 637fa2 93acc2
copper    123e50 1b5c62 2d7d70 4ba488 7ecba4 c0ecc6
flat      525a72 787c88 9a9692 b2a9a6 cec3b4 e6dcc8
glass     1c3458 2c5478 4680a0 74aec0 aad6d8 e0f4ec
gold      6e3c2a a3602a d38f2c f4bf40 ffdc6c fff4b4
lime      62729a 98a4b8 c6c4c2 e4dacb f8efdc fffcf4
stone     5e6c8c 929aa8 bab4aa d8ccb8 efe4cc fdf8ea
cream     6a6a82 a4968e ceb496 e8cb9c f7e2b4 fff4d6
ochre     5e5468 94745a bc8c54 deaa5a f0c878 fbe3a4
rose      6a5872 a87c7c cc9286 e4a08e f3c0a8 fddcc6
sage      4a6272 76908e 9ab09a b6c69c d3deb6 ecf2d4
terra     56384a 884c46 b0604a cc7452 e4986c f6be90
grey      4c5a74 7c8492 a09e98 b9b0a6 d5cbba ece4d2
timber    36283a 583c38 7c523c 966846 b68a5e d4ae80
rubble    4c586c 747a84 98938a b0a592 cbbfa6 e4dabe
ink       14203c 1f3050 2e4464 48607c 6c8498 98aab4
pane      16244a 22386a 3a5a8c 6c9cbc a4cede dcf2ec
glow      7a4a2a c07a2e f0a83a ffcb52 ffe28a fff4c8
shutGreen 163446 1f4a50 2b6256 3c7c5c 5c9a6c 8ab888
shutRed   4c1e34 782a34 a03634 c4443a de6a4c f09a70
shutGrey  3c4a66 566a80 748a92 92a8a0 b2c4b2 d4e0c8
leaf      102e40 194a44 2a6a42 4c9046 80b24c bcd464
lime2     1c3e40 2c5e44 4a8044 76a648 a6c656 d8e27a
conifer   0e263e 153c46 1f564a 34744e 569258 86b068
grass     1a4648 2c6648 488846 72aa4a a0c658 d2e07a
meadow    2c5850 46784e 6a9a4c 94b852 bed264 e4e88a
field     5e5a64 80765e a69a5c ccb864 e4d482 f4ecaa
wood      15364a 1f5050 2f6c50 4a8a50 74a858 a6c66c
rock      546c8e 768aa2 9ca6b0 bab8b4 d8d0c0 f0e8d6
pave      5a5e7a 8a8892 b2a69a cebca2 e6d6b8 f6ecd4
road      465672 6a7484 8c9098 a4a2a4 c0bab2 dad2c4`;

const DUSK = `
haze      4a3a78 5a4480 70508a a0628a d8806e f6a868
sky       3c3478 6c4490 a8548e e2706e f89e5a ffd47e
cloud     5a4488 8a5298 c0628e ec8272 ffb06a ffdc94
aare      17184a 282560 48307a 854a84 dc7a6c ffc67c
wetStone  2a2a60 44386e 68487e b06a7c e89a74 ffce90
wetTile   221c50 3a2658 5c3060 8c4260 c05c58 e88858
wetLeaf   161a48 20264e 303456 58485c 94685c c89660
wetGlow   c07a2e e09a3a f0a83a ffcb52 ffe28a fff4c8
tile      2c1a4c 4c2860 74365e c04e4c ec7a48 ffae5c
tileBrown 281c4a 432a5a 643a5a a2504c d47a4c f4aa62
tileDark  221c48 382a56 523a5a 86504e b67850 dea46a
slate     1e2452 303a6c 4a5084 88688c c88c84 f4bc8c
roofSlate 1a1c48 28305e 3a4070 6c5880 a87482 dca088
copper    163256 24506c 38707a 8c946c c8b872 f4de90
flat      342e64 4e4478 6e5a86 b47a7c e4a074 ffc884
glass     1c2452 303c72 565a90 d0766c ffa85c ffdc8c
gold      7a4030 b06430 dc8c34 ffb840 ffda6c fff2b0
lime      44427e 625a98 8674a6 e29c80 ffc68a ffe8b4
stone     403e78 5c5490 7e6c9c d6907a f8bc82 ffe0a8
cream     4a3e7a 6c5492 946a96 ea9c6c ffc478 ffe4a0
ochre     483a72 684a82 8e5c7e e08c4c fcb65c ffda86
rose      4a387a 704c90 9a5e90 ea8674 ffae80 ffd6a2
sage      343e70 4a5684 687094 b89a7c ecc484 ffe4a4
terra     3e2a62 60386e 864870 cc6450 f28e58 ffbc74
grey      383a70 524e86 72669a c08a80 eab286 ffd8a0
timber    281e4a 3e2a56 5a3a5c 96584e c67e50 eaa868
rubble    36366a 4e4a80 6c608e bc8674 e8ae78 ffd694
ink       121640 1c2250 2c3264 5a4a72 98707a d49a80
pane      161a48 242a60 3e4080 b0607c f89a5c ffd884
glow      7a4a2a c07a2e f0a83a ffcb52 ffe28a fff4c8
shutGreen 16264e 20385a 2e4c64 6a6a5e 9e8c64 ccb474
shutRed   3a1a4c 5c2458 822e58 c23e48 ee6648 ff9a5c
shutGrey  2c3260 424a78 5e648a a4867e d4ac82 f8d298
leaf      142048 1e3452 2e4a58 6a6a4a a89650 e2c05c
lime2     1a284e 283e58 3c565a 7e7a4c bca254 eecc64
conifer   101a42 18284e 243c56 4e5650 807a50 b4a058
grass     1c2a54 2a405e 3e5864 86784e c09e54 ecc868
meadow    263260 384a6a 50626e 9a8456 d2aa5c f6d270
field     3a3464 544874 74607c c08c5e eab466 ffdc84
wood      161e4c 202e58 30425e 645c56 9c8254 d2aa5c
rock      3e3c78 5a5290 7a689c c48a84 f0b48a ffdaa4
pave      3e3874 584e8c 7a669a ca8a7a f2b47e ffdaa0
road      30306a 484480 645a90 ac7a7c da9e7e fcc894`;

const NIGHT = `
haze      0c1a40 102148 142852 1a305c 223a68 2c4674
sky       070f2e 0a1638 0f2046 162c58 20396a 2e4c80
cloud     14244e 1a2e5a 223a68 2c4878 3a5a8a 4c6e9c
aare      050c26 081634 0d2346 173660 2c5482 f0bc60
wetStone  0a1a3a 102648 1a365c a06c40 dca450 ffd888
wetTile   08122e 0c1a3a 142448 6c4440 a86a48 dc9c5c
wetLeaf   060f2a 091a36 0e2640 3c4c44 74784c b0a45c
wetGlow   7a4a2a a8682e d08c36 f0b448 ffd670 fff0b4
tile      161646 2c245a 443470 7a4440 b46a44 e8a05c
tileBrown 151643 272354 3d316a 6c4642 a46c48 dca062
tileDark  141844 262456 3c3468 5c4448 906850 c69a68
slate     0c1640 142252 203466 5a5a70 90847c c8b490
roofSlate 0a1238 12204e 1f3464 4c5068 7c7478 b0a084
copper    0a2044 123254 1e4a68 4c8470 88b484 d0e4a4
flat      121a46 1c285a 2a3a6c 746460 a89070 dcc08c
glass     0a1640 142858 24447a 6c7484 b8a87c f8dc98
gold      4a3440 7a502e b07c30 e8b040 ffd868 fff0b0
lime      18225a 263470 384a88 b48858 ecc078 fff0c0
stone     162056 222f6a 344580 a87e54 e2b470 fde8b0
cream     1a2054 2a306a 3e4680 b07e4c e8b268 ffe4a0
ochre     1a1e4e 2a2c60 3e3e70 a87040 dea254 fcd484
rose      1c1e52 2e2e68 44407c b07454 e6a470 fed49a
sage      142250 1e3264 2e487a 8c8258 c4b06c f0dc98
terra     1a1a48 2a2658 3e3466 985440 cc8050 f4b470
grey      141e50 1e2c64 304278 947860 ccaa78 f4dca4
timber    10143a 1a1e48 282a56 6c4a40 a0744c d4a468
rubble    141e4e 1e2c60 2e4074 947450 cca468 f2d494
ink       060c2a 0a1336 101e48 3c4058 706858 a89870
pane      081034 0c1844 142458 2a4474 4a6c98 80a4bc
glow      7a4a2a c07a2e f0a83a ffcb52 ffe28a fff4c8
shutGreen 0a1838 102446 1a3656 405048 6c7850 a4a468
shutRed   1c1440 30184a 482058 8c343c c05440 ec8854
shutGrey  101c48 1a2c5c 284070 6c6c68 a0987a d4c698
leaf      091a36 12294a 1e3e56 3e5440 74804a b8b45c
lime2     0c1c3a 163050 244860 4c5e42 848c4c c4bc60
conifer   060f2c 0a1a38 102644 34463e 5e6c46 949652
grass     0e2242 183654 264e62 505c42 868a4e c4b862
meadow    0c1c3e 142c4e 1e405c 5a6044 929050 ccbc64
field     121e44 1c2e56 2a4064 706444 a89456 dcc070
wood      0a1838 10284a 183858 344838 607044 989a50
rock      142050 1e3064 2c4478 746a64 a89678 dcc498
pave      162258 24336c 384a80 b07e4a d6a662 f6d68e
road      121e50 1e2e62 2e4274 9a744c c89a62 ecc886`;

/* The late afternoon is the day with a third of dusk in it, half as much where the light does not reach, but for these */
const LATE = `
sky       3f74b8 6c9ac8 a0bccb d3cfae f3d692 ffe6a8
cloud     7f8fbc a99fc0 d3aeb4 f2c3a0 ffdcaa fff0c8
aare      0c2a42 124058 1f5a68 4a7f7c b09a78 f8d690`;

const read = (table) => new Map(table.trim().split("\n").map((line) => {
  const [name, ...colours] = line.split(/\s+/);
  return [name, colours.map((c) => [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16)))];
}));

const day = read(DAY), dusk = read(DUSK), night = read(NIGHT), late = read(LATE);
for (const [name, ramp] of day) if (!late.has(name)) late.set(name, ramp.map((c, s) => c.map((v, i) => Math.round(v + (dusk.get(name)[s][i] - v) * (s < 3 ? 0.14 : 0.3)))));

export const NAMES = [...day.keys()].filter((name) => name !== "haze");
/* R.tile is the number of the ramp "tile" */
export const R = Object.fromEntries(NAMES.map((name, i) => [name, i]));
export const HOURS = ["day", "late", "dusk", "night"];

export const STEPS = 6, SHEETS = 5, ROWS = 48;
/* How much of the haze's colour is in each of its five sheets */
const FADE = [0, 0.2, 0.38, 0.54, 0.66];

/* All colours there are, as one picture: a column for every step in every sheet of haze, a row for every ramp in every hour */
export function palette() {
  const width = STEPS * SHEETS, height = ROWS * HOURS.length, data = new Uint8Array(width * height * 4);
  [day, late, dusk, night].forEach((hour, h) => NAMES.forEach((name, r) => {
    const ramp = hour.get(name), haze = hour.get("haze");
    for (let z = 0; z < SHEETS; z++) for (let s = 0; s < STEPS; s++) {
      const at = ((h * ROWS + r) * width + z * STEPS + s) * 4;
      for (let i = 0; i < 3; i++) data[at + i] = Math.round(ramp[s][i] * (1 - FADE[z]) + haze[s][i] * FADE[z]);
      data[at + 3] = 255;
    }
  }));
  return { width, height, data };
}
