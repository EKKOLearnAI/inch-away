import { stones } from './ground.js';
import { valley } from './valley.js';
import { canopy } from './canopy.js';
import { forest } from './cottage.js';
import { plants, understory, woodland } from './plants.js';

export function woodlandScene(scene, maps, obstacles, endZ = -Infinity) {
  stones(scene, maps, obstacles);
  const trunks = [];
  const treeline = forest(scene, maps, trunks, obstacles);
  plants(scene, obstacles);
  const dust = understory(scene);
  const extend = treeline();
  woodland(scene, maps, obstacles);
  extend(endZ);
  for (const tree of trunks) {
    obstacles.push({
      x: tree.x,
      z: tree.z,
      r: tree.r * (tree.hero ? 1.14 : 1.07),
      name: tree.hero ? '树屋' : '树干',
      top: Infinity,
    });
  }
  canopy(scene, maps, trunks);
  const updateCreek = valley(scene, maps, obstacles, endZ);
  return { dust, updateCreek };
}
