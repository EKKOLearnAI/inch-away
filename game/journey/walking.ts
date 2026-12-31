import type { Pose, Ride, Obstacle } from '../shared/motion.ts';
import { localPoint } from './passage.ts';
import { itinerary } from './segments.ts';

export interface Footfall extends Pose {
  side: number;
  speed: number;
  depth: number;
  ground: 'earth' | 'snow' | 'sand' | 'water';
}

// The boot reaches the ground every half cycle. Use distance, not a timer,
// so stopping against an obstacle can't generate new splashes or prints.
export const pace = 0.34;
export const stance = 0.092;
export interface Walker extends Pose {
  elevation: number;
  distance: number;
  speed: number;
  stride: number;
  stamina: number;
  tired: boolean;
  haste: number;
  change?: { boarding: boolean; progress: number };
  step?: Footfall;
  immersion?: number;
  wetSoles?: number;
}

interface Ground {
  footing: (x: number, z: number) => number;
  nearby: (z: number) => readonly Obstacle[];
}

// Match the car's rounded bumper footprint, but let a pedestrian pass
// through gaps too narrow for a car.
function clearance(car: Pose, x: number, z: number) {
  const p = localPoint(car, x, z);
  return Math.hypot(Math.max(0, Math.abs(p.x) - 0.298), Math.max(0, Math.abs(p.z) - 1.159)) - 0.31;
}

export const canBoard = (car: Pose, p: Walker) => clearance(car, p.x, p.z) < 0.78;

const radius = 0.19;
function blocked(route: Ground, car: Ride, x: number, z: number) {
  const segment = itinerary.at(car.z);
  if (segment.blockedBy(x, z, 0, [], car.limit) || clearance(car, x, z) < radius) return true;
  for (const door of segment.doors) {
    if (Math.abs(z - door.source.z) < 16 && localPoint(door.source, x, z).z * door.sign < radius)
      return true;
  }
  for (const o of route.nearby(z)) {
    if ((o.x - x) ** 2 + (o.z - z) ** 2 < (o.r + radius) ** 2) return true;
  }
  return false;
}

export function leaveCar(route: Ground, car: Ride): Walker | null {
  if (car.speed) return null;
  const c = Math.cos(car.yaw), s = Math.sin(car.yaw);
  for (const [side, along] of [[-1.16, 0], [1.16, 0], [-1, 0.65], [1, 0.65], [0, 1.94], [0, -1.94]]) {
    const x = car.x + side * c + along * s, z = car.z - side * s + along * c;
    if (blocked(route, car, x, z)) continue;
    const elevation = route.footing(x, z);
    if (Math.abs(elevation - route.footing(car.x, car.z)) > 0.56) continue;
    return { x, z, yaw: car.yaw, elevation, distance: 0, speed: 0, stride: 0,
      stamina: 1, tired: false, haste: 0 };
  }
  return null;
}

export function walk(route: Ground, car: Ride, p: Walker, dt: number, spin: number, right: number, forward: number, hurry = false) {
  const heading = car.follow + spin;
  const length = Math.hypot(right, forward);
  const brisk = hurry && length > 0 && !p.tired;
  const paceTarget = brisk ? 1 : 0;
  p.haste += (paceTarget - p.haste) * (1 - Math.exp(-dt * 10));
  const travel = Math.min(1, length) * (1.23 + 0.42 * p.haste) * dt * (1 - 0.31 * (p.immersion ?? 0));
  p.step = null;
  const steps = Math.ceil(travel / 0.04);
  const before = p.distance;
  if (steps) {
    const angle = heading + Math.atan2(-right, forward);
    const dx = -Math.sin(angle) * travel / steps;
    const dz = -Math.cos(angle) * travel / steps;
    const delta = angle - p.yaw;
    p.yaw += Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-dt * 19));
    // Slide along a bumper or wall. Test the ground in both directions so
    // the player can always retrace a step up or down a bank.
    function step(x: number, z: number) {
      if (blocked(route, car, x, z)) return false;
      const elevation = route.footing(x, z);
      const distance = Math.hypot(x - p.x, z - p.z);
      if (Math.abs(elevation - p.elevation) > 0.018 + distance * 0.95) return false;
      p.distance += distance;
      Object.assign(p, { x, z, elevation });
      return true;
    }
    for (let i = 0; i < steps; i++) {
      if (step(p.x + dx, p.z + dz)) continue;
      if (Math.abs(dx) > 1e-6 && step(p.x + dx, p.z)) continue;
      if (Math.abs(dz) > 1e-6) step(p.x, p.z + dz);
    }
  }
  p.speed = dt ? (p.distance - before) / dt : 0;
  // A five-second effort, with a faster recovery at rest. A threshold
  // keeps the pace steady instead of oscillating when the meter empties.
  if (brisk && p.speed > 0.001) {
    p.stamina = Math.max(0, p.stamina - dt / 5);
    if (!p.stamina) p.tired = true;
  } else {
    p.stamina = Math.min(1, p.stamina + dt / (p.speed ? 9 : 6));
    if (p.stamina >= 0.4) p.tired = false;
    if (!p.speed) p.haste = 0;
  }
  p.stride += (Math.min(1, p.speed / 0.7) - p.stride) * (1 - Math.exp(-dt * 19));
  if (p.stride < 0.002) p.stride = 0;
  const index = Math.floor(p.distance / pace);
  if (index > Math.floor(before / pace)) {
    const side = index % 2 ? 1 : -1;
    const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
    const forward = (pace * 0.5 - (p.distance - index * pace)) * p.stride + 0.029;
    p.step = {
      x: p.x + c * side * stance - s * forward,
      z: p.z - s * side * stance - c * forward,
      yaw: p.yaw, side, speed: p.speed, depth: 0, ground: 'earth',
    };
  }
}
