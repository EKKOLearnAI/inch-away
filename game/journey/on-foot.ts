import type { traveler } from '../model-library/models/traveler.ts';
import { localPoint } from './passage.ts';
import { clamp, smooth, vec } from '../shared/lib.ts';
import { placeCamera } from '../shared/orbit.ts';
import { pace, type Walker } from './walking.ts';
import type { PerspectiveCamera } from 'three';

// Only ease the handoff between nearby subjects. Menu jumps, camera resets
// and cuts to a different viewing direction should snap immediately.
export function cameraHandoff(camera: PerspectiveCamera) {
  const from = camera.position.clone(), rotation = camera.quaternion.clone();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let onFoot = false, elapsed = 1, fov = 0, depth = 0;
  return {
    get active() { return elapsed < 1; },
    begin(walking: boolean, dt: number) {
      if (!dt || reduced.matches) elapsed = 1;
      else if (walking !== onFoot) {
        from.copy(camera.position);
        rotation.copy(camera.quaternion);
        fov = camera.fov;
        elapsed = 0;
      }
      onFoot = walking;
    },
    finish(focus: number, dt: number) {
      if (elapsed < 1 && camera.position.distanceTo(from) > 6) elapsed = 1;
      if (elapsed >= 1) return (depth = focus);
      elapsed = Math.min(1, elapsed + dt / 0.39);
      const weight = 1 - smooth(0, 1, elapsed);
      camera.position.lerp(from, weight);
      camera.quaternion.slerp(rotation, weight);
      camera.fov += (fov - camera.fov) * weight;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld(true);
      return focus + (depth - focus) * weight;
    },
  };
}

// A planted boot travels backwards by exactly the distance covered by the
// body. In the other half-cycle it swings forward and clears the ground.
export function poseTraveler(
  model: ReturnType<typeof traveler>,
  p: Walker,
  footing: (x: number, z: number) => number,
) {
  const { root, head, body, scarf, limbs } = model;
  root.position.set(p.x, p.elevation, p.z);
  root.rotation.y = p.yaw;
  const cycle = p.distance / (2 * pace);
  const sway = Math.cos(cycle * Math.PI * 2) * p.stride;
  const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
  const hip = 0.365 - 0.054 * sway * sway;
  body.position.y = hip;
  body.rotation.set(-0.078 * p.stride - 0.084 * p.haste, -0.109 * sway, 0.043 * sway);
  head.rotation.set(0.052 * p.stride + 0.06 * p.haste, 0.067 * sway, -0.028 * sway);
  scarf.rotation.x = -0.42 - 0.65 * p.stride - 0.21 * sway - 0.29 * p.haste;
  for (const { side, arm, leg, shin, boot, contact } of limbs) {
    const t = (cycle + (side > 0 ? 0.5 : 0)) % 1;
    const z = pace * (t < 0.5 ? t * 2 - 0.5 : 0.5 - smooth(0.5, 1, t)) * p.stride;
    const lift = Math.max(0, -Math.sin(2 * Math.PI * t)) * 0.083 * p.stride;
    const x = leg.position.x;
    const floor = footing(p.x + c * x + s * z, p.z - s * x + c * z) - p.elevation;
    contact.position.set(x, floor + 0.012, z);
    contact.material.opacity = 0.63 - lift * 5;
    // Solve the two leg segments for the ankle, then keep the sole level.
    const thigh = 0.172, calf = 0.128;
    const down = hip - 0.069 - floor - lift;
    const reach = clamp(Math.hypot(down, z), 0.07, thigh + calf);
    const knee = Math.acos(clamp((reach ** 2 - thigh ** 2 - calf ** 2) / (2 * thigh * calf), -1, 1));
    leg.position.y = hip;
    leg.rotation.x = Math.atan2(-z, down) + Math.atan2(calf * Math.sin(knee), thigh + calf * Math.cos(knee));
    shin.rotation.x = -knee;
    boot.rotation.x = knee - leg.rotation.x - lift * 2;
    arm.rotation.x = side * sway * (0.53 + 0.17 * p.haste);
  }
}

export function walkingCamera(camera, model, view, obstacles, route, dt) {
  // Orbit independently of the traveler's facing. Walking back toward the
  // lens should show the face, not spin the camera through half a turn.
  const { ride, walker } = view;
  const { position } = model;
  const portrait = innerHeight > innerWidth;
  const reach = portrait ? 3.45 : 4.85;
  const c = Math.cos(ride.follow), s = Math.sin(ride.follow);
  const eye = vec(s * reach, portrait ? 2.38 : 2.13, c * reach).add(position);
  const center = vec(0, portrait ? 0.86 : 0.88, 0).add(position);
  if (Math.hypot(ride.x - walker.x, ride.z - walker.z) < 7) {
    obstacles = [...obstacles];
    for (const d of [-0.89, 0, 0.89]) {
      obstacles.push({
        x: ride.x + Math.sin(ride.yaw) * d, z: ride.z + Math.cos(ride.yaw) * d,
        r: 0.61, top: ride.elevation + (d ? 0.96 : 1.37),
      });
    }
  }
  return placeCamera(camera, model, { ...view, ride: { ...walker, follow: ride.follow } }, obstacles,
    route.footing, { eye, center, reach }, dt);
}
