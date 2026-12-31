import type { Pose, Ride, Obstacle } from '../shared/motion.ts';
import { localPoint } from './passage.ts';
import { itinerary } from './segments.ts';
import type { SeatChange } from './seating.ts';

export interface Footfall extends Pose {
  side: number;
  speed: number;
  depth: number;
  ground: 'earth' | 'snow' | 'sand' | 'water';
}

// The boot reaches the ground every half cycle. Use distance, not a timer,
// so stopping against an obstacle can't generate new splashes or prints.
const walkSpeed = 1.23, runSpeed = 2.48;
const walkPace = 0.34, runPace = 0.54;
const stance = 0.092;
export interface Walker extends Pose {
  elevation: number;
  distance: number;
  speed: number;
  blocked: string | null;
  stride: number;
  stamina: number;
  tired: boolean;
  haste: number;
  phase: number;
  run: number;
  change?: SeatChange;
  step?: Footfall;
  immersion?: number;
  wetSoles?: number;
}

function ease(t: number) {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
}

// Phase counts steps. Each boot repeats after two steps, even when the
// distance between landings changes halfway through a stride.
export function bootPose(p: Walker, side: number) {
  const t = (p.phase + (side > 0 ? 1 : 0)) % 2;
  const walkZ = walkPace * (t <= 1 ? t - 0.5 : 0.5 - ease(t - 1));
  const walkLift = Math.max(0, -Math.sin(Math.PI * t)) * 0.083;
  // A running foot pushes off early. Continue backwards at ground speed,
  // fold the leg under the pack, then reach forward for the next landing.
  const swing = Math.max(0, (t - 0.6) / 1.4);
  const runZ = runPace * (t - 2 * ease(swing)) - 0.145;
  const push = ease((t - 0.38) / 0.24);
  const arc = Math.sin(Math.PI * swing);
  // Fold the heel behind the body, lower it as the knees pass, and
  // bring the toe over the ground before the next strike.
  const heel = 0.054 * push + 0.111 * ease((t - 0.6) / 0.36);
  const recovery = heel - 0.093 * ease((t - 0.95) / 0.36) + 0.03 * ease((t - 1.32) / 0.33);
  const runLift = recovery * (1 - Math.max(0, (t - 1.7) / 0.3) ** 1.7);
  const pitch = -(0.35 * push + 0.65 * arc) * (1 - ease((t - 1) / 0.72));
  return {
    z: (walkZ + (runZ - walkZ) * p.run) * p.stride,
    lift: (walkLift + (runLift - walkLift) * p.run) * p.stride,
    pitch: (pitch * p.run - 2 * walkLift * (1 - p.run)) * p.stride,
  };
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
function blockedBy(route: Ground, car: Ride, x: number, z: number) {
  const segment = itinerary.at(car.z);
  const boundary = segment.blockedBy(x, z, 0, [], car.limit);
  if (boundary) return boundary;
  if (clearance(car, x, z) < radius) return '小黄车';
  for (const door of segment.doors) {
    if (Math.abs(z - door.source.z) < 16 && localPoint(door.source, x, z).z * door.sign < radius)
      return '传送门';
  }
  for (const o of route.nearby(z)) {
    if ((o.x - x) ** 2 + (o.z - z) ** 2 < (o.r + radius) ** 2) return o.name || '障碍物';
  }
  return null;
}

export function leaveCar(route: Ground, car: Ride, seat: 'passenger' | 'driver' = 'passenger'): Walker | null {
  if (car.speed) return null;
  const c = Math.cos(car.yaw), s = Math.sin(car.yaw);
  const sideX = seat === 'passenger' ? 1 : -1;
  for (const [side, along] of [[1.16 * sideX, 0], [sideX, 0.65], [-1.16 * sideX, 0], [-sideX, 0.65], [0, 1.94], [0, -1.94]]) {
    const x = car.x + side * c + along * s, z = car.z - side * s + along * c;
    if (blockedBy(route, car, x, z)) continue;
    const elevation = route.footing(x, z);
    if (Math.abs(elevation - route.footing(car.x, car.z)) > 0.56) continue;
    return { x, z, yaw: car.yaw, elevation, distance: 0, speed: 0, blocked: null, stride: 0,
      stamina: 1, tired: false, haste: 0, phase: 0, run: 0 };
  }
  return null;
}

export function walk(route: Ground, car: Ride, p: Walker, dt: number, spin: number, right: number, forward: number, hurry = false) {
  const heading = car.follow + spin;
  const length = Math.hypot(right, forward);
  const brisk = hurry && length > 0 && !p.tired;
  const paceTarget = brisk ? 1 : 0;
  p.haste += (paceTarget - p.haste) * (1 - Math.exp(-dt * 10));
  const drag = 1 - 0.31 * (p.immersion ?? 0);
  const travel = Math.min(1, length) * (walkSpeed + (runSpeed - walkSpeed) * p.haste) * dt * drag;
  p.step = null;
  p.blocked = null;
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
      const hit = blockedBy(route, car, x, z);
      if (hit) return hit;
      const elevation = route.footing(x, z);
      const distance = Math.hypot(x - p.x, z - p.z);
      if (Math.abs(elevation - p.elevation) > 0.018 + distance * 0.95)
        return elevation > p.elevation ? '陡坡' : '陡坎';
      p.distance += distance;
      Object.assign(p, { x, z, elevation });
      return null;
    }
    for (let i = 0; i < steps; i++) {
      p.blocked = step(p.x + dx, p.z + dz);
      if (!p.blocked) continue;
      const start = p.distance;
      const slideX = Math.abs(dx) > 1e-6 && !step(p.x + dx, p.z);
      if (!slideX && Math.abs(dz) > 1e-6) step(p.x, p.z + dz);
      if (p.distance === start) break;
      // A glancing slide is fine. A tiny drift against a wall still feels stuck.
      if (p.distance - start >= 0.25 * travel / steps) p.blocked = null;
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
  // Partial stick travel and sliding against a wall can result in walking
  // speed even with Shift held. Keep the gait tied to actual travel.
  if (p.speed) p.run = Math.min(1, Math.max(0, (p.speed / drag - walkSpeed) / (runSpeed - walkSpeed)));
  else if (!p.stride) p.run = 0;
  const last = Math.floor(p.phase);
  p.phase += (p.distance - before) / (walkPace + (runPace - walkPace) * p.run);
  const index = Math.floor(p.phase);
  if (index > last) {
    const side = index % 2 ? 1 : -1;
    const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
    const forward = 0.029 - bootPose(p, side).z;
    p.step = {
      x: p.x + c * side * stance - s * forward,
      z: p.z - s * side * stance - c * forward,
      yaw: p.yaw, side, speed: p.speed, depth: 0, ground: 'earth',
    };
  }
}
