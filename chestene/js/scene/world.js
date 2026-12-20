import { Layer } from "./layer.js";
import { H, W } from "./geometry.js";
import { setSeason } from "./season.js";
import { cloudSprites, drawSky } from "./sky.js";
import { contours, drawFoot, drawJura } from "./jura.js";
import { HIT, resetMarks, snapshot } from "./marks.js";
import { drawFrontRow, drawVillage } from "./village.js";
import { drawChurch, towerSprite } from "./church.js";
import { drawRain } from "./rain.js";
import { chestnutCrown, drawChestnutTrunk } from "./chestnut.js";
import { lifeSprites } from "./life.js";
import { drawBrook, drawChaeppeli, drawChapel, drawDuennern, drawFieldTrees, drawFields, drawGroundFog } from "./plain.js";

export function paintWorld(seasonKey = "autumn") {
  const season = setSeason(seasonKey);
  resetMarks();
  const sky = new Layer(W, H);
  drawSky(sky);
  const clouds = cloudSprites();
  const land = new Layer(W, H, true);
  drawJura(land);
  drawFoot(land);
  drawDuennern(land);
  drawFields(land);
  drawBrook(land);
  drawFieldTrees(land);
  drawChaeppeli(land);
  drawChapel(land);
  drawVillage(land);
  drawChurch(land);
  drawFrontRow(land);
  drawRain(land);
  drawChestnutTrunk(land);
  const fog = new Layer(W, H);
  const hasFog = drawGroundFog(fog);
  const tower = towerSprite();
  const crown = chestnutCrown(land);
  // where the land leaves the sky open, a click means the sky (the weather, later)
  const g = land.g;
  for (let i = 0; i < g.hit.length; i++) if (land.d[i] >>> 24 === 0) g.hit[i] = HIT.SKY;
  const marks = snapshot();
  return { season, sky, clouds, land, fog: hasFog ? fog : null, weather: { fog: 0 }, tower, crown, life: lifeSprites(marks), marks, jura: contours() };
}

export { W, H };
