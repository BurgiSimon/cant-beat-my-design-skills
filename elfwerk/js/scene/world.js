import { Layer } from "./layer.js";
import { H, W, WATER } from "./geometry.js";
import { cloudSprites, drawSky } from "./sky.js";
import { drawJura } from "./jura.js";
import { drawPlain } from "./plain.js";
import { drawGround, drawOutskirts, drawParks, drawRow, planTown } from "./town.js";
import { drawBalustrade, drawPromenade, drawQuay } from "./quay.js";
import { LAMPS, SPOTS, WINDOWS, resetMarks } from "./marks.js";
import * as L_ from "./landmarks.js";

/**
 * Paint the world once, in the layers the living scene puts back together on every frame:
 *
 *   sky     the bare sky
 *   clouds  one sprite per cloud, to drift over the sky
 *   land    everything from the Jura to the quay, transparent where the sky shows through
 *   over    what stands over the river (the bridge), transparent elsewhere
 *   plain   the plain as painted, before the town covered most of it (the night lights its villages)
 *   flood   the floodlit landmarks alone (the night finds which of their pixels are still in sight)
 *
 * and the marks the painters left: windows, lamps and named spots.
 */
export function paintWorld() {
  resetMarks();
  const sky = new Layer(W, H);
  drawSky(sky);
  const clouds = cloudSprites();

  const land = new Layer(W, H);
  drawJura(land);
  drawPlain(land);
  const plain = new Layer(W, H);
  plain.d.set(land.d);
  drawGround(land);
  drawParks(land);

  const rows = planTown();
  for (const row of rows) {
    L_.before(land, row.z);
    drawRow(land, row);
  }
  drawOutskirts(land);
  L_.before(land, 0);
  drawQuay(land);
  L_.onQuay(land);
  drawBalustrade(land, 356, 436);
  drawBalustrade(land, 506, 697);
  drawBalustrade(land, 727, 1100);
  drawPromenade(land, [
    [362, 430, 22],
    [516, 684, 24],
    [742, 1100, 26],
  ]);
  L_.atWater(land);

  const over = new Layer(W, H);
  L_.onWater(over);

  const flood = new Layer(W, H);
  L_.floodlit(flood);

  return {
    sky,
    clouds,
    land,
    over,
    plain,
    flood,
    windows: WINDOWS.slice(),
    lamps: LAMPS.slice(),
    spots: { ...SPOTS },
  };
}

export { W, H, WATER };
