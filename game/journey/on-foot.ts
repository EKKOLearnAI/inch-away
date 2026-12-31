import type { scarfWind, traveler } from '../model-library/models/traveler.ts';
import { localPoint } from './passage.ts';
import { driverScale, driverSeat, passengerSeat } from './cockpit.ts';
import type { Seating } from './seating.ts';
import { clamp, smooth, vec } from '../shared/lib.ts';
import { placeCamera } from '../shared/orbit.ts';
import { bootPose, type Walker } from './walking.ts';
import type { Group, PerspectiveCamera } from 'three';

// Only ease the handoff between nearby subjects. Menu jumps, camera resets
// and cuts to a different viewing direction should snap immediately.
export function cameraHandoff(camera: PerspectiveCamera) {
  const from = camera.position.clone(), rotation = camera.quaternion.clone();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let onFoot = false, elapsed = 1, fov = 0, depth = 0;
  return {
    get active() { return elapsed < 1; },
    // Keep the cottage steps in focus from the starting spot on foot.
    // Ease the extra depth in and out with the camera move.
    get focusAhead() { return 7.6 * smooth(0, 1, onFoot ? elapsed : 1 - elapsed); },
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
  car: Group,
  wind: ReturnType<typeof scarfWind>,
  seats: Seating,
) {
  const { root, head, body, scarf, limbs } = model;
  root.position.set(p.x, p.elevation, p.z);
  root.rotation.y = p.yaw;
  root.scale.setScalar(1);
  let gust = 0, crouch = 0;
  if (p.change) {
    // Retrace the same arc in both directions. First shrink to pass through
    // the nearest window, then catch the wind outside the car.
    const phase = seats.flight;
    const seat = seats.outside === seats.driver ? driverSeat : passengerSeat;
    const seated = 1 - smooth(0, 0.16, phase);
    const t = Math.max(0, (phase - 0.16) / 0.84);
    const { x, z } = car.position;
    const local = localPoint({ x, z, yaw: car.rotation.y }, p.x, p.z);
    const side = Math.sign(local.x) || -1;
    // When departing from the far side, pass through the windscreen
    // instead of sending a shrinking traveler through the other person.
    const end = Math.abs(local.z) > 1.45 || side * seat.x < 0;
    const pane = vec(end ? seat.x : side * 0.59, 1.14, end ? (local.z > 1.45 ? 1.24 : -0.76) : -0.12);
    car.localToWorld(pane.lerp(seat, seated));
    const air = Math.min(1, t / 0.8);
    const arc = Math.sin(air * Math.PI);
    const size = 0.09 + (car.scale.x * driverScale - 0.09) * seated + 0.91 * smooth(0.08, 0.77, t) + 0.045 * arc;
    gust = Math.sin(Math.PI * t);
    crouch = Math.sin(Math.PI * smooth(0.75, 1, t));
    root.position.lerp(pane, 1 - smooth(0, 0.7, t));
    root.position.y = pane.y + (p.elevation - pane.y) * air * air + 0.18 * arc;
    root.scale.set(size, size * (1 + 0.08 * arc - 0.055 * crouch), size);
    const turn = car.rotation.y - p.yaw;
    root.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - smooth(0, 0.72, t)) - side * arc * 0.93;
    wind.motes.visible = true;
    wind.motes.position.copy(root.position);
    wind.motes.position.y -= 0.26 * (1 - size);
    wind.time.value = t;
  }
  const phase = Math.PI * p.phase;
  const sway = Math.cos(phase) * p.stride;
  const run = p.run * p.stride;
  const swing = Math.cos(phase + 0.32);
  const compression = Math.cos(2 * (phase - 0.3 * Math.PI));
  const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
  const walkHip = 0.365 - 0.054 * sway * sway;
  const hip = walkHip + (0.318 - 0.038 * compression - walkHip) * run - 0.064 * crouch - 0.021 * gust;
  body.position.y = hip;
  const twist = -0.109 * sway * (1 - p.run) + 0.19 * swing * run;
  body.rotation.set(-0.078 * p.stride - (0.22 + 0.028 * compression) * run - 0.23 * crouch,
    twist, 0.043 * sway + 0.046 * run * Math.sin(phase) + 0.14 * gust);
  head.rotation.set(0.052 * p.stride + 0.175 * run + 0.18 * gust, -0.65 * twist, -0.028 * sway - 0.12 * gust);
  // The ends follow the shoulders a little later than the roots. Fan the
  // plaits out past the sleeves and let the gust lift them on dismount.
  for (const { side, top, tip } of model.braids) {
    const lift = p.stride * (0.1 + 0.08 * Math.sin(phase * 2 - 0.45)) + 0.19 * run;
    top.rotation.x = -0.42 - lift - 0.55 * gust;
    top.rotation.z = side * (0.48 + 0.1 * run + 0.27 * gust) + 0.09 * sway;
    tip.rotation.x = 0.26 - 0.19 * Math.sin(phase * 2 - 1.4) * p.stride - 0.17 * run - 0.42 * gust;
    tip.rotation.z = -side * 0.25 + 0.16 * Math.cos(phase - 0.73) * p.stride;
  }
  scarf.rotation.x = -0.42 - 0.65 * p.stride - 0.21 * sway - (0.52 + 0.19 * compression) * run - 1.25 * gust;
  for (const { side, arm, elbow, leg, shin, boot, contact } of limbs) {
    const { z, lift, pitch } = bootPose(p, side);
    const x = leg.position.x;
    const floor = footing(p.x + c * x + s * z, p.z - s * x + c * z) - p.elevation;
    contact.position.set(x, floor + 0.012, z);
    contact.material.opacity = Math.max(0, 0.63 - lift * 5) * (1 - smooth(0, 0.135, root.position.y - p.elevation));
    // Solve the two leg segments for the ankle, then keep the sole level.
    const thigh = 0.172, calf = 0.128;
    const down = hip - 0.069 - floor - lift;
    const reach = clamp(Math.hypot(down, z), 0.07, thigh + calf);
    const knee = Math.acos(clamp((reach ** 2 - thigh ** 2 - calf ** 2) / (2 * thigh * calf), -1, 1));
    leg.position.y = hip;
    leg.rotation.x = Math.atan2(-z, down) + Math.atan2(calf * Math.sin(knee), thigh + calf * Math.cos(knee));
    shin.rotation.x = -knee;
    boot.rotation.x = knee - leg.rotation.x + pitch;
    const lead = side * swing;
    arm.rotation.x = side * sway * 0.53 * (1 - p.run) + (0.92 * lead - 0.14) * run - 0.39 * gust;
    arm.rotation.z = side * (0.15 + 0.17 * run + 0.94 * gust);
    elbow.rotation.x = (1.27 + 0.21 * lead) * run;
  }
}

export function walkingCamera(camera, model, view, obstacles, route, dt) {
  // Orbit independently of the traveler's facing. Walking back toward the
  // lens should show the face, not spin the camera through half a turn.
  const { ride, walker } = view;
  // Track the landing point, not the airborne character's arc.
  const position = walker.change ? vec(walker.x, walker.elevation, walker.z) : model.position;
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
  return placeCamera(camera, { position, rotation: model.rotation }, { ...view, ride: { ...walker, follow: ride.follow } }, obstacles,
    route.footing, { eye, center, reach }, dt);
}
