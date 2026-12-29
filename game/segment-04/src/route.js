import { lane, side, section } from '../../segment-03/src/route.js';
import { smooth } from '../../segment-02/src/route.js';
import { obstacleAt } from '../../shared/motion.js';
import { exitZ } from './path.js';
export { lane, exitZ };
export const start = { x: lane(-1444), z: -1444, yaw: Math.atan(-section(1444).slope) };
export const handoff = { x: lane(-1801), z: -1801, yaw: 0 };
export const destination = '千灯古树';
export function width(s) {
  return 2.89 - 1.25 * smooth(1349, 1381, s) + 0.87 * smooth(1780, 1799, s);
}
export function blockedBy(x, z, yaw, obstacles, limit = exitZ) {
  if (z < limit) return '路段终点';
  if (Math.abs(side(x, z)) > width(-z)) return '林间路肩';
  return obstacleAt(x, z, yaw, obstacles);
}
