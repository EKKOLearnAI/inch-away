import type { Pose } from '../shared/motion.ts';
import type { Door } from './segments.ts';

// Local +Z points back along the road, +X toward the right shoulder.
export function localPoint(anchor: Pose, x: number, z: number) {
  const c = Math.cos(anchor.yaw),
    s = Math.sin(anchor.yaw),
    dx = x - anchor.x,
    dz = z - anchor.z;
  return { x: c * dx - s * dz, z: s * dx + c * dz };
}

export function crossGate({ source, target }: Door, local: Pick<Pose, 'x' | 'z'>, yaw: number) {
  const c = Math.cos(target.yaw),
    s = Math.sin(target.yaw);
  return {
    x: target.x + c * local.x + s * local.z,
    z: target.z - s * local.x + c * local.z,
    yaw: yaw + target.yaw - source.yaw,
  };
}

export const radius = 2.42;
export const centre = 1.92;
export const rise = 2.94;
// The aperture narrows at the road. Allow for the brass rim at tyre height.
const clearance = radius * Math.sqrt(1 - ((centre - 0.2) / rise) ** 2) - 0.07;
export function fits(offset: number, relativeYaw: number) {
  // Include wheel arches and the swept corners of the 2.94-long body.
  const width = 0.61 * Math.abs(Math.cos(relativeYaw)) + 1.47 * Math.abs(Math.sin(relativeYaw));
  return Math.abs(offset) + width < clearance;
}
