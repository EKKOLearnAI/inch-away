import type { DriveInput, Ride } from '../shared/motion.ts';

type Lane = (z: number) => number;
const parkingGap = 0.55;

// The route runs toward -Z. A full turn of the wheel or a portal crossing
// can leave the accumulated yaw outside [-pi, pi].
function angle(a: number) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

export function cruiseCheck(ride: Ride, lane: Lane) {
  const { x, z, yaw, speed, limit } = ride;
  if (speed < 0) return '请先停稳再开启巡航';
  if (z - limit <= parkingGap + 0.1) return '已到终点附近';
  if (Math.abs(x - lane(z)) > 1.8) return '请先驶回路中间';
  const heading = Math.atan2(lane(z + 0.5) - lane(z - 0.5), 1);
  if (Math.cos(yaw - heading) < 0.55) return '请先将车头对准前方道路';
  return null;
}

// Aim a short distance ahead and use the next stretch to anticipate bends.
// Only send pedal and steering commands. The same tyres, drag, obstacles
// and swept portal tests as manual driving decide where the car ends up.
export function cruiseInput(ride: Ride, lane: Lane): DriveInput {
  const { x, z, yaw, steer, limit } = ride;
  const remaining = z - limit - parkingGap;
  if (remaining <= 0.05 || ride.speed ** 2 > 6 * remaining)
    return { gas: false, reverse: false, brake: true, turn: 0 };
  const ahead = lane(z - 2.3);
  const bearing = Math.atan2(x - ahead, 2.3);
  const error = angle(bearing - yaw);
  const turn = Math.max(-1, Math.min(1, (1.22 * error - steer) * 12));
  const next = Math.atan2(ahead - lane(z - 6.3), 4);
  const bend = Math.max(Math.abs(angle(next - bearing)), Math.abs(error), Math.abs(steer));
  const pace = Math.max(2.05, 4.2 - 3.8 * bend);
  // v² = 2as. Ease off early enough to stop short of the road boundary.
  const speedLimit = Math.min(pace, Math.sqrt(3.4 * remaining));
  return { gas: true, reverse: false, brake: false, turn, speedLimit };
}
