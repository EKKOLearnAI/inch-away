import type { Obstacle, Ride, DriveInput, Pose } from '../../shared/motion.ts';
import { vehicleState, obstacleAt, integrate } from '../../shared/motion.ts';
import { station, summitStart, inTurnout } from './pass.ts';
import { shoulderLimit } from '../../segment-03/src/route.ts';
import { blockedBy as passBoundary } from '../../segment-03/src/drive.ts';
import {
  entryZ,
  exitZ,
  previewEndZ,
  episode1Handoff,
  lane,
  laneSlope,
  overlookS,
  ridgeAmount,
  forestAmount,
} from './route.ts';

export function startRide(from: Pose = episode1Handoff, preview = false) {
  return vehicleState(from, preview ? previewEndZ : exitZ);
}
export function lateralLimit(z: number) {
  const s = -z;
  const ridge = ridgeAmount(s);
  const overlook = Math.exp(-(((s - overlookS) / 14) ** 2));
  return 10.2 * (1 - ridge) + (4.35 + 2.4 * overlook) * ridge;
}

// A rounded rectangle approximates the fenders and bumpers. Test the candidate
// transform before committing it. No projection onto the road or sideways sliding.
export function blockedBy(x: number, z: number, yaw: number, obstacles: readonly Obstacle[], limit = exitZ) {
  if (z <= station.z) return passBoundary(x, z, yaw, obstacles, limit);
  if (z < limit) return '路段终点';
  if (z > entryZ) return '林地边缘';
  if (-z >= summitStart) {
    const distance = Math.abs(x - lane(z)) / Math.hypot(1, laneSlope(z));
    if (distance > shoulderLimit(-z) && !inTurnout(x, z)) return '山路边缘';
  } else if (Math.abs(x - lane(z)) > lateralLimit(z)) {
    const s = -z;
    if (ridgeAmount(s) > 0.5) return '山脊边缘';
    if (forestAmount(s) > 0.4) return '林地边缘';
    return '草坡边缘';
  }
  return obstacleAt(x, z, yaw, obstacles);
}
export function drive(state: Ride, dt: number, input: DriveInput, obstacles: readonly Obstacle[]) {
  return integrate(state, dt, input, obstacles, blockedBy);
}
