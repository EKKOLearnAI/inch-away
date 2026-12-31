import { sand } from '../segment-05/src/route.ts';
import { integrate, type Boundary, type Ride, type DriveInput, type Obstacle } from '../shared/motion.ts';
import { smooth } from '../shared/lib.ts';
import { crossGate, localPoint, fits } from './passage.ts';
import { itinerary } from './segments.ts';
import { height as forestHeight, terrain as forestFloor } from '../segment-01/src/ground.ts';
import { height as mountainHeight } from '../segment-02/src/ground.ts';
export { itinerary };
export { cruiseInput } from './cruise.ts';

// Both centre lines coincide through the post office. Keep the last forest
// puddle and first mountain puddle outside the blend, including wheel travel.
export const blend = (z: number) => smooth(108, 120, -z);
// The old post-office switchback is still a backdrop, even in the
// unused gap. Sample its own spline for the ground and the camera.
export const lane = (z: number) => {
  const segment = itinerary.at(z);
  if (segment.id === '01' && z < segment.handoff.z) return itinerary.list[1].lane(z);
  return segment.lane(z);
};
export const yaw = (z: number) => Math.atan2(lane(z + 0.05) - lane(z - 0.05), 0.1);
function surface(x: number, z: number, forest: (x: number, z: number) => number) {
  if (itinerary.at(z).id === '05') return sand(x, z);
  const t = blend(z);
  if (!t) return forest(x, z);
  if (t === 1) return mountainHeight(x, z);
  return forest(x, z) * (1 - t) + mountainHeight(x, z) * t;
}
export const height = (x: number, z: number) => surface(x, z, forestHeight);
export const terrain = (x: number, z: number) => surface(x, z, forestFloor);

// Intersect the swept path with the plane, not a circular proximity
// trigger. A car can stop, turn or reverse in front of a portal.
export function drive(
  ride: Ride, dt: number, input: DriveInput, obstacles: readonly Obstacle[],
  nearby: (z: number) => readonly Obstacle[] = () => obstacles,
) {
  const segment = itinerary.at(ride.z);
  const door = segment.doors.find((d) => Math.abs(ride.z - d.source.z) < 8);
  const before = door && localPoint(door.source, ride.x, ride.z);
  const block: Boundary = (x, z, yaw, items, limit) => {
    const hit = segment.blockedBy(x, z, yaw, items, limit);
    if (hit || !door) return hit;
    const local = localPoint(door.source, x, z);
    if (
      Math.abs(local.z) < 1.55 &&
      local.z * door.sign < before.z * door.sign &&
      !fits(local.x, yaw - door.source.yaw)
    )
      return '传送门边缘';
    if (local.z * door.sign <= 0) {
      const target = crossGate(door, local, yaw);
      const other = itinerary.at(target.z);
      return other.blockedBy(target.x, target.z, target.yaw, nearby(target.z), limit);
    }
    return null;
  };
  const hit = integrate(
    ride,
    dt,
    input,
    obstacles,
    block,
    segment.id === '05' ? { immersion: ride.immersion } : undefined,
  );
  if (door && before.z * door.sign >= 0) {
    const after = localPoint(door.source, ride.x, ride.z);
    if (after.z * door.sign < 0) {
      const dest = crossGate(door, after, ride.yaw);
      ride.follow += dest.yaw - ride.yaw;
      Object.assign(ride, dest, { elevation: height(dest.x, dest.z), transfer: door.key });
    }
  }
  return hit;
}

// The orbit rises above the bridge and the post office, then settles into
// the uphill follow shot. This also works when backing into the forest.
export function cameraLift(s: number) {
  return (
    0.49 * smooth(38, 58, s) * (1 - smooth(93, 98, s)) + 0.53 * smooth(97, 112, s) * (1 - smooth(114, 134, s))
  );
}
