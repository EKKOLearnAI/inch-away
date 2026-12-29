import { vec } from '../../shared/lib.js';
import { bay } from './route.js';

// Local +z points downstream. The rim, pool, jets and lake all use the same
// frame, including when the island is viewed through the planar mirror.
function island(x, s, y, rx, rz, depth, yaw, width = 0, speed = 0) {
  const across = vec(Math.cos(yaw), 0, -Math.sin(yaw));
  const along = vec(Math.sin(yaw), 0, Math.cos(yaw));
  const at = (u, h, v) =>
    vec(x, y + h, -s)
      .addScaledVector(across, u)
      .addScaledVector(along, v);
  const drop = y - bay.y;
  const flight = Math.sqrt((2 * drop) / 9.81);
  const reach = speed * flight;
  const drift = 0.12 * flight * flight;
  const impact = at(drift, -drop, rz + reach);
  return { at, rx, rz, depth, width, drop, flight, drift, reach, impact };
}

export const islands = [
  island(65.6, 1428, 59.1, 14.3, 11.4, 23.6, 0.43, 3.12, 1.81),
  island(96, 1445, 48.6, 6.2, 4.1, 8.2, 0.18, 0.87, 1.28),
  island(-9, 1433, 60.6, 5.8, 4.8, 13.9, 0.92),
  island(4, 1485, 51.8, 4.71, 2.3, 3.1, 1.4),
  island(135, 1468, 65, 4.47, 5.7, 9.62, -0.39),
  island(5, 1439, 51.2, 1.83, 1.63, 2.4, 0.31),
];
export const springs = islands.filter((isle) => isle.width > 0);

// Main-island shelves, with optional seep origins measured in the island
// frame. The same outcrop coordinates anchor the plants and the water.
export const shelves = [
  [-0.83, 0.31, -3.8, 3.6, 7.5],
  [-0.71, 0.39, -9.1, 2.55, 8.7, 0.16],
  [-0.38, 0.28, -16.6, 2.45, 9.2],
  [0.31, 0.42, -16.1, 1.83, 5.4],
  [0.72, 0.36, -7.1, 3.15, 7.6],
  [0.89, 0.1, -2.8, 3.71, 6.1],
  [0.46, 0.68, -8.9, 2.43, 8.9, 0.15],
];
