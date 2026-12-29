import type { Obstacle } from '../../shared/motion.ts';
import { obstacleAt } from '../../shared/motion.ts';
import { inTurnout } from '../../segment-02/src/pass.ts';
import { exitZ, side, shoulderLimit } from './route.ts';

// The pull-off beside the observatory and the bayside bend are wider than
// the cut. Test the car in road coordinates, accounting for the diagonal.
export function blockedBy(x: number, z: number, yaw: number, obstacles: readonly Obstacle[], limit = exitZ) {
  if (z < limit) return '路段终点';
  if (Math.abs(side(x, z)) > shoulderLimit(-z) && !inTurnout(x, z)) return '山路边缘';
  return obstacleAt(x, z, yaw, obstacles);
}
