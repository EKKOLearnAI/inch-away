import * as T from 'three';
import { clamp, smooth, vec } from './lib.ts';
import { framePost } from './approach.ts';

const up = vec(0, 1, 0);
const { lerp } = T.MathUtils;
const pivot = 0.66;

// Keep the lens on the road side of a bank or drop-off.
// Use the plane of the wheels so a steady uphill grade doesn't shorten the arm.
function lowReach(car, surface, obstacles, dx, dz, distance) {
  const { x, y, z } = car.position;
  const { x: pitch, y: yaw, z: roll } = car.rotation;
  const bearing = Math.atan2(dx, dz) - yaw;
  const grade = (a) => clamp(Math.sin(a) * roll - Math.cos(a) * pitch, -0.3, 0.3);
  const nearest = (a) => 1.82 + 0.85 * Math.abs(Math.cos(a));

  // A single ray can snap in and out of a rut while panning. Blend four
  // fixed bearings around the car, then check the actual sightline below.
  const step = Math.PI / 12;
  const index = bearing / step;
  let reach = 0;
  for (let i = Math.floor(index) - 1; i <= Math.floor(index) + 2; i++) {
    const a = i * step,
      sx = Math.sin(a + yaw),
      sz = Math.cos(a + yaw);
    const min = nearest(a),
      slope = grade(a);
    let radius = distance;
    for (let j = 1; j <= 10; j++) {
      const d = lerp(min, distance, j / 10);
      const rise = surface(x + d * sx, z + d * sz) - (y + slope * d);
      radius = Math.min(radius, lerp(distance, Math.max(min, d - 0.62), smooth(0.1, 0.38, Math.abs(rise))));
    }
    const t = Math.abs(i - index);
    const weight = t < 1 ? (4 - 6 * t * t + 3 * t ** 3) / 6 : (2 - t) ** 3 / 6;
    reach += weight * radius;
  }
  // Looking along the road, follow the grade with the boom instead of
  // zooming in and out as individual tyres cross a rut. Trees still win.
  reach = Math.max(reach, distance * smooth(0.58, 0.96, Math.abs(Math.cos(bearing))));
  const minReach = nearest(bearing);
  const slope = grade(bearing);
  // At wheel height avoid the actual trunk or rock, not the canopy.
  for (const o of obstacles) {
    const ox = o.x - x,
      oz = o.z - z;
    const d = ox * dx + oz * dz;
    if (d <= 0 || d > distance + o.r + 0.5) continue;
    const side = Math.abs(ox * dz - oz * dx);
    const margin = o.r + 0.26;
    const weight =
      smooth(margin + 1.45, margin, side) * smooth(0, 1, d) * smooth(0.12, 0.42, o.top - (y + slope * d));
    const limit = Math.max(o.top === Infinity ? 0.6 : minReach, d - margin);
    reach = Math.min(reach, lerp(distance, limit, weight));
  }
  return reach;
}

// At normal height retract before the camera reaches a trunk or a crown.
function clearReach(origin, dx, dz, distance, length, obstacles, turn, lead) {
  let reach = distance;
  for (const o of obstacles) {
    if (o.top !== Infinity) continue;
    const ox = o.x - origin.x,
      oz = o.z - origin.z;
    const d = ox * dx + oz * dz;
    const margin = o.r + 0.46 + (o.crown ?? 0) * turn;
    if (d <= 0 || d > distance + margin) continue;
    const side = Math.abs(ox * dz - oz * dx);
    const weight = smooth(margin + 1.94 + lead, margin + lead * 0.55, side) * smooth(0, 1.2, d);
    reach = Math.min(reach, lerp(length, Math.max(0.47, d - margin), weight));
  }
  return reach;
}

// Check the ray from the car to the chosen eye. A tight gap may require a
// higher shot. Measure the low limit from the surface under the lens.
function armHeight(origin, dx, dz, reach, surface, obstacles, high, low, snow) {
  const { x, y, z } = origin;
  const close = 1 - smooth(0.1, 4.7, reach);
  high = Math.max(high, 1.18 + close * 2.1);
  let floor = -Infinity;
  if (low < 1) {
    for (const t of [0.43, 0.57, 0.71, 0.85, 0.98]) {
      let ground = 0;
      for (const side of [-0.98, -0.49, 0, 0.49, 0.98]) {
        ground += surface(x + t * (reach * dx + side * dz), z + t * (reach * dz - side * dx)) * 0.2;
      }
      high = Math.max(high, (ground + 0.46 + t * 0.62 - y) / t);
    }
  }
  if (low > 0) {
    for (let i = 3; i <= 12; i++) {
      const t = i / 12;
      const ground = surface(x + t * reach * dx, z + t * reach * dz);
      floor = Math.max(floor, (ground + snow + 0.16 + t * 0.17 - y) / t);
    }
  }
  for (const o of obstacles) {
    if (o.top === Infinity) continue;
    const ox = o.x - x,
      oz = o.z - z;
    const d = ox * dx + oz * dz;
    if (d < 0.17 || d > reach + o.r + 0.9) continue;
    const side = Math.abs(ox * dz - oz * dx);
    const weight = smooth(o.r + 1.07, o.r + 0.14, side) * smooth(reach + o.r + 0.9, reach, d);
    if (!weight) continue;
    const above = ((o.top + 0.32 - y) * reach) / Math.max(1.3, d - o.r * 0.6);
    high = Math.max(high, weight * Math.min(5.3, above));
    if (!low) continue;
    let block = smooth(o.r + 0.54, o.r + 0.16, side) * smooth(reach + o.r + 0.25, reach, d);
    let top = o.top;
    if (o.dome) {
      // The wheel-height arm ends before many bank rocks. Only lift for
      // the rounded cross-section reached by the finite camera segment.
      const gap = Math.hypot(side, Math.max(0, d - reach));
      block = smooth(o.r + 0.23, o.r + 0.055, gap);
      const ratio = clamp(gap / (o.r + 0.12));
      top -= o.dome * (1 - Math.sqrt(1 - ratio * ratio)) * 0.62;
    }
    const minimum = (top + 0.19 - y) / clamp((d - o.r * 0.6) / reach, 0.23, 1);
    floor += block * Math.max(0, Math.min(5.3, minimum) - floor);
  }
  return low ? lerp(Math.max(high, floor), floor, low) : high;
}

const mounts = new WeakMap();

// A critically damped spring, evaluated with elapsed time. Never filter the
// vehicle's translation: delaying the whole camera makes the car surge ahead
// on acceleration and the lens catch up with it during braking.
function damp(mount, key, target, rate, dt) {
  const s = (mount[key] ??= { value: target, velocity: 0 });
  const error = s.value - target;
  const travel = (s.velocity + rate * error) * dt;
  const decay = Math.exp(-rate * dt);
  s.velocity = (s.velocity - rate * travel) * decay;
  s.value = target + (error + travel) * decay;
  return s.value;
}

function followMount(camera, view, dt) {
  const { ride, spin, lift, zoom } = view;
  if (!ride || !dt) {
    mounts.delete(camera);
    return;
  }
  let m = mounts.get(camera);
  if (!m || Math.hypot(m.x - ride.x, m.z - ride.z) > 1) {
    m = {};
    mounts.set(camera, m);
  }
  m.manual = spin !== m.spin || lift !== m.lift || zoom !== m.zoom;
  if (m.manual && !ride.speed) {
    mounts.delete(camera);
    return;
  }
  m.x = ride.x;
  m.z = ride.z;
  m.spin = spin;
  m.lift = lift;
  m.zoom = zoom;
  return m;
}

function stabilize(m, camera, ride, surface, low, snow, dt) {
  const { manual } = m;
  const p = camera.position;
  const dx = p.x - ride.x,
    dz = p.z - ride.z;
  const length = Math.hypot(dx, dz);
  const radius = damp(m, 'radius', length, manual ? 36 : length < m.radius?.value ? 15 : 8, dt);
  const scale = radius / Math.max(length, 0.001);
  p.x = ride.x + dx * scale;
  p.z = ride.z + dz * scale;
  // Look one spring response ahead at tyre height. This lets the lens rise
  // before the crest without following every small bump under it.
  const floor = (d) => surface(p.x - Math.sin(ride.yaw) * d, p.z - Math.cos(ride.yaw) * d) + snow;
  if (low) p.y = Math.max(p.y, floor(ride.speed / 6) + 0.34);
  p.y = Math.max(floor(0) + 0.2, damp(m, 'height', p.y, manual ? 36 : 12, dt));
  camera.rotation.reorder('YXZ');
  camera.rotation.x = damp(m, 'pitch', camera.rotation.x, manual ? 36 : 9, dt);
  camera.fov = damp(m, 'fov', camera.fov, manual ? 36 : 8, dt);
  camera.userData.proximity = damp(m, 'proximity', camera.userData.proximity, manual ? 36 : 8, dt);
}

// Each episode supplies its scenic follow composition. Manual pitch, bearing,
// clearance, zoom and focus all use the same camera in every edition.
export function placeCamera(camera, car, view, obstacles, surface, shot, dt = 0) {
  const { lift, zoom, ride } = view;
  const spin = view.spin % (Math.PI * 2);
  const { eye, center, reach, snow = 0, turnout = 1, widen = 1 } = shot;
  const portrait = innerWidth < innerHeight;
  // A generous band of vertical travel holds wheel height throughout a pan.
  // Further upward input tilts through the horizon from any bearing.
  const low = smooth(0, 2.45, -lift);
  const sky = smooth(4, 5.25, -lift);
  const manual = smooth(0, 1.65, Math.abs(lift));
  const turn = smooth(0.01, 0.88, 1 - Math.cos(spin));
  const follow = (1 - turn) * (1 - manual);
  const origin = car.position.clone();
  origin.y += pivot;
  const offset = eye.sub(origin);
  const length = Math.hypot(offset.x, offset.z);
  const mount = followMount(camera, view, dt);
  const yaw = ride?.follow ?? view.yaw;
  if (yaw != null) {
    offset.x = lerp(offset.x, Math.sin(yaw) * length, manual);
    offset.z = lerp(offset.z, Math.cos(yaw) * length, manual);
  }
  // Smooth steering separately from the player's orbit input. Unwrap the
  // heading at +/- pi so a U-turn cannot spin the camera all the way around.
  let bearing = spin;
  if (mount) {
    const heading = Math.atan2(offset.x, offset.z);
    const prev = mount.heading?.value ?? heading;
    const delta = heading - prev;
    const continuous = prev + Math.atan2(Math.sin(delta), Math.cos(delta));
    bearing += damp(mount, 'heading', continuous, 15, dt) - continuous;
  }
  offset.applyAxisAngle(up, bearing);
  const horizontal = Math.hypot(offset.x, offset.z);
  const dx = offset.x / horizontal,
    dz = offset.z / horizontal;
  // Pitch keeps the shot's boom and lens. Only terrain and obstacles can
  // shorten the arm, with extra field of view to compensate below.
  const normal = ride ? reach : length;
  const high = offset.y + Math.max(0, lift);
  const natural = Math.hypot(length, high);
  const lead = mount ? Math.abs(ride.speed * Math.sin(bearing)) * 0.32 : 0;
  const far = low === 1 ? normal : clearReach(origin, dx, dz, normal, length, obstacles, turn, lead);
  const near = low ? lowReach(car, surface, obstacles, dx, dz, normal) : normal;
  const distance = lerp(far, near, low);
  const fraction = distance / length;
  const amount = low * smooth(1.15, 1.8, distance);
  const height = armHeight(
    origin,
    dx,
    dz,
    distance,
    surface,
    obstacles,
    high * Math.sqrt(fraction),
    amount,
    snow,
  );
  offset.set(dx * distance, height, dz * distance);
  const focus = offset.length();
  const compensate = clamp(natural / focus, 1, 3);
  camera.position.copy(origin).add(offset);

  const post = view.walker ? 0 : framePost(center, ride ?? { z: car.position.z, follow: yaw ?? 0 }, 1 - follow, portrait);
  const target = center.sub(origin).applyAxisAngle(up, bearing);
  target.multiplyScalar(follow * fraction * smooth(0.49, 1, zoom));
  camera.lookAt(target.add(origin));
  if (sky > 0) {
    camera.rotation.reorder('YXZ');
    camera.rotation.x = lerp(camera.rotation.x, Math.PI * 0.488, sky);
  }
  camera.userData.lookingUp = smooth(0.04, 0.49, sky);
  camera.userData.proximity = compensate * (1 + 2.7 * post * (1 - manual));
  camera.aspect = innerWidth / innerHeight;
  const half = portrait
    ? Math.min(0.87, 0.369 / camera.aspect)
    : Math.max(0.249, Math.min(0.49, 0.29 + 0.112 * camera.aspect) / camera.aspect);
  // A short arm exaggerates the nearer bumper, especially on a narrow screen.
  const room = 1 + low * (portrait ? 0.2 : 0.055) * smooth(4.4, 2.1, distance);
  camera.fov = (2 * Math.atan(half * zoom * turnout * compensate * room) * 180) / Math.PI;
  camera.fov *= 1 + (portrait ? 0.15 : 0.422) * post;
  camera.fov = Math.min(116, camera.fov * widen);
  if (mount) stabilize(mount, camera, ride, surface, low, snow, dt);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);

  return lerp(
    -origin.applyMatrix4(camera.matrixWorldInverse).z - low * Math.abs(Math.cos(spin)),
    Math.max(11, focus) + sky * 5,
    camera.userData.lookingUp,
  );
}
