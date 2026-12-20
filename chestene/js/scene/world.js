import { Layer } from "./layer.js";
import { H, W } from "./geometry.js";
import { setSeason } from "./season.js";
import { cloudSprites, drawSky } from "./sky.js";
import { clipPeaks, drawAlps } from "./alps.js";
import { marchGround } from "./ground.js";
import { drawRoads, paintTerrain } from "./terrain.js";
import { castShadows } from "./shadows.js";
import { drawHedges, villageGround, villageThings } from "./village.js";
import { beginFields, drawGroundFog, fieldEdges, fieldGround, fieldThings } from "./fields.js";
import { drawPitchLines, pitchGround, pitchThings } from "./pitch.js";
import { churchThings, churchyardGround, towerSprite } from "./church.js";
import { drawForest } from "./forest.js";
import { rainThings } from "./rain.js";
import { chestnutCrown, drawChestnutTrunk } from "./chestnut.js";
import { lifeSprites } from "./life.js";
import { HIT, resetMarks, snapshot } from "./marks.js";

// The world, painted back to front: the sky and its clouds; then the land, all on one layer with its planes: the
// Alps and the Napf hills, the ground pixel by pixel (the pitch, the fields, the churchyard, the gardens, the meadows
// and the far farmland), the edges between the fields, the roads and the pitch's lines laid on it, the cast shadows of
// everything that stands, the Chilchban's wood, and then every house, tree, goal, mast, the church, the chapel and
// the barn from far to near, each hidden behind what nearer ground or thing is already there (the depth test); last
// the chestnut's trunk. The fog, the top of the church tower, the chestnut's crown and the living things are layers
// and sprites of their own; compose.js puts them together.

export function paintWorld(seasonKey = "autumn") {
  const season = setSeason(seasonKey);
  resetMarks();
  const sky = new Layer(W, H);
  drawSky(sky);
  const clouds = cloudSprites();
  const land = new Layer(W, H, true);
  land.g.hit.fill(HIT.SKY); // what no painter covers is the sky
  const ground = marchGround();
  drawAlps(land, ground);
  beginFields();
  // (the football ground and the parcels lie nearer than 625 m: further off only the churchyard and the gardens)
  paintTerrain(land, ground, (u, v, e, x, y, out) => (v < 625 && (pitchGround(u, v, e, x, y, out) || fieldGround(u, v, e, x, y, out))) || churchyardGround(u, v, e, x, y, out) || villageGround(u, v, e, x, y, out));
  fieldEdges(land);
  drawHedges(land, ground);
  land.zt = 4;
  drawRoads(land);
  drawPitchLines(land);
  const things = [...villageThings(), ...fieldThings(), ...pitchThings(), ...churchThings(), ...rainThings(ground)];
  castShadows(land, ground, things);
  drawForest(land, ground);
  things.sort((a, b) => b.d - a.d);
  land.zt = 6;
  for (const t of things) t.draw(land);
  land.zt = 0;
  drawChestnutTrunk(land);
  const fog = drawGroundFog(ground);
  const crown = chestnutCrown(land);
  clipPeaks(land);
  const marks = snapshot();
  return { season, sky, clouds, land, fog, weather: { fog: 0 }, tower: towerSprite(land), crown, life: lifeSprites(marks), marks };
}

export { W, H };
