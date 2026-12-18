import { Layer } from "./layer.js";
import { H, W, WATER } from "./geometry.js";
import { drawSky, drawClouds } from "./sky.js";
import { drawJura } from "./jura.js";
import { drawPlain } from "./plain.js";
import { drawGround, drawOutskirts, drawParks, drawRow, planTown } from "./town.js";
import { drawBalustrade, drawPeople, drawPromenade, drawQuay } from "./quay.js";
import { drawWater } from "./water.js";
import * as L_ from "./landmarks.js";

/**
 * Paint the whole world once. Returns { land, world }: `land` holds everything above the waterline (the river
 * reflects it), `world` the finished picture.
 */
export function paintWorld() {
  const land = new Layer(W, H);
  drawSky(land);
  drawClouds(land);
  drawJura(land);
  drawPlain(land);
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
  drawPeople(land, [370, 384, 520, 548, 590, 700, 742]);
  L_.atWater(land);

  const world = new Layer(W, H);
  world.d.set(land.d);
  drawWater(world, land, 0);
  L_.onWater(world);
  return { land, world };
}

export { W, H, WATER };
