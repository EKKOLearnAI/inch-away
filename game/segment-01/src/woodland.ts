import { stones } from './ground.ts';
import { valley } from './valley.ts';
import { canopy } from './canopy.ts';
import { forest } from './cottage.ts';
import { plants, understory, woodland } from './plants.ts';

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
