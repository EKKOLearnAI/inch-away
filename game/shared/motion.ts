export interface Pose { x: number; z: number; yaw: number }
export interface Obstacle { x: number; z: number; r: number; name: string }
export interface DriveInput { gas: boolean; reverse: boolean; turn: number; brake: boolean; speedLimit?: number }
export interface Ride extends Pose {
  limit: number;
  follow: number;
  elevation: number;
  speed: number;
  steer: number;
  distance: number;
  brake: boolean;
  blocked: string | null;
  transfer?: string | null;
  immersion?: number;
}
export type Boundary = (
  x: number, z: number, yaw: number, obstacles: readonly Obstacle[], limit: number,
) => string | null;

// Kinematic bicycle. Use the rear axle for translation and keep the camera on the body centre.
export const wheelbase = 1.731;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const approach = (v: number, t: number, d: number) => v + clamp(t - v, -d, d);
const maxSteer = 0.54;

// Scale speeds and rates together to preserve time to full throttle and time to stop.
const speedScale = 1.5;
const maxForwardSpeed = 3.15 * speedScale;
const maxReverseSpeed = 1.9 * speedScale;
export const speedFraction = (speed: number) => Math.min(1, Math.abs(speed) / maxForwardSpeed);
// The outside tyre can move faster than the rear axle in a turn.
export const maxTyreSpeed = 3.8 * speedScale;

export function vehicleState(pose: Pose, limit: number): Ride {
  const yaw = pose.yaw ?? 0;
  return {
    x: pose.x,
    z: pose.z,
    limit,
    yaw,
    follow: yaw,
    elevation: 0,
    speed: 0,
    steer: 0,
    distance: 0,
    brake: false,
    blocked: null,
  };
}

// The road supplies its own limits. The bumper footprint, steering and
// suspension geometry are properties of the same vehicle in every episode.
export function obstacleAt(x: number, z: number, yaw: number, obstacles: readonly Obstacle[]) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  for (const b of obstacles) {
    const dz = b.z - z;
    if (Math.abs(dz) > 1.72 + b.r) continue;
    const dx = b.x - x;
    if (Math.abs(dx) > 1.72 + b.r) continue;
    const across = Math.max(0, Math.abs(dx * c - dz * s) - 0.298);
    const along = Math.max(0, Math.abs(dx * s + dz * c) - 1.159);
    if (across * across + along * along < (b.r + 0.31) ** 2) return b.name;
  }
  return null;
}

// Episodes can change motor and brake limits without changing collision substeps.
export function integrate(
  r: Ride,
  dt: number,
  { gas, reverse, turn, brake, speedLimit }: DriveInput,
  obstacles: readonly Obstacle[],
  blockedBy: Boundary,
  {
    forward = maxForwardSpeed,
    acceleration = 2.45 * speedScale,
    braking = 6.8 * speedScale,
    coast = 1.72 * speedScale,
    immersion = 0,
  } = {},
) {
  // Partial submersion increases rolling resistance on either throttle direction.
  const pace = speedLimit == null ? forward : clamp(speedLimit, 0, forward);
  const target = brake || gas === reverse ? 0 : (gas ? pace : -maxReverseSpeed) * (1 - 0.21 * immersion);
  const prevSpeed = r.speed;
  const stopping = brake || target * r.speed < 0;
  r.speed = approach(
    r.speed,
    target,
    dt *
      (stopping ? braking : target ? acceleration * (1 - 0.32 * immersion) : coast * (1 + 0.7 * immersion)),
  );
  r.brake = brake || (reverse && prevSpeed >= 0);
  // Only the front wheels self-centre. The road never sets the heading.
  if (turn) r.steer = clamp(r.steer + turn * dt * 1.06, -maxSteer, maxSteer);
  else r.steer = approach(r.steer, 0, (0.42 + Math.abs(r.speed) * 0.17 + 2.87 * Math.abs(r.steer)) * dt);
  const travel = (prevSpeed + r.speed) * 0.5 * dt;
  const steps = Math.max(1, Math.ceil(Math.abs(travel) / 0.04));
  const d = travel / steps;
  const curvature = Math.tan(r.steer) / wheelbase;
  function proposal(step: number) {
    const yaw = r.yaw + step * curvature;
    const x =
      r.x - step * Math.sin((r.yaw + yaw) * 0.5) - (Math.sin(yaw) - Math.sin(r.yaw)) * wheelbase * 0.5;
    const z =
      r.z - step * Math.cos((r.yaw + yaw) * 0.5) - (Math.cos(yaw) - Math.cos(r.yaw)) * wheelbase * 0.5;
    return { x, z, yaw, distance: r.distance + step };
  }
  const collides = (p: Pose) => blockedBy(p.x, p.z, p.yaw, obstacles, r.limit);
  let stop: string | null = null;
  for (let i = 0; i < steps && d; i++) {
    const next = proposal(d);
    stop = collides(next);
    if (!stop) {
      Object.assign(r, next);
      continue;
    }
    let free = 0,
      blocked = d;
    for (let j = 0; j < 15; j++) {
      const mid = (free + blocked) * 0.5;
      if (collides(proposal(mid))) blocked = mid;
      else free = mid;
    }
    if (Math.abs(free) > 0.00001) Object.assign(r, proposal(free));
    r.speed = 0;
    r.brake = true;
    break;
  }
  r.follow += (r.yaw - r.follow) * (1 - Math.exp(-dt * 6));
  if (Math.abs(r.follow - r.yaw) < 0.0004) r.follow = r.yaw;
  const hit = stop && r.blocked !== stop;
  r.blocked = stop;
  return hit;
}
