import type { Obstacle, Ride, DriveInput, Pose } from '../../shared/motion.ts';
import { vehicleState, obstacleAt, integrate } from '../../shared/motion.ts';
import { entryZ, exitZ, previewEndZ } from './route.ts';
export function startRide(from?: Partial<Pose>) {
  return vehicleState({ x: -0.46, z: 8.7, yaw: -0.137, ...from }, from ? previewEndZ : exitZ);
}
// A rounded rectangle approximates the fenders and bumpers. Test the candidate
// transform before committing it. No projection onto the road or sideways sliding.
export function blockedBy(x: number, z: number, yaw: number, obstacles: readonly Obstacle[], limit = exitZ) {
  if (z < limit || z > entryZ || Math.abs(x) > 11.6) return '林地边缘';
  return obstacleAt(x, z, yaw, obstacles);
}
export function drive(state: Ride, dt: number, input: DriveInput, obstacles: readonly Obstacle[]) {
  return integrate(state, dt, input, obstacles, blockedBy);
}
