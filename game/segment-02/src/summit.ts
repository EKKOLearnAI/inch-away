import { smooth } from './lib.ts';
import { summitY, weatherSite } from './pass.ts';

// Distances in the rotated station frame, including the bottom step, the
// windsock footing and the separate instrument pad behind the dome.
const c = Math.cos(weatherSite.yaw),
  s = Math.sin(weatherSite.yaw);
export function foundationGap(x, z) {
  const dx = x - weatherSite.x,
    dz = z - weatherSite.z;
  const u = c * dx - s * dz,
    v = s * dx + c * dz;
  return Math.min(
    Math.max(Math.abs(u) - 3.55, Math.abs(v - 0.55) - 2.8),
    Math.max(Math.abs(u + 0.8) - 1.24, Math.abs(v - 3.83) - 0.68),
    Math.max(Math.abs(u + 4.1), Math.abs(v + 4.4)) - 1.97,
    Math.hypot(u - 4.15, v - 2.35) - 0.34,
  );
}

// The lightly worn footpath forks off the wheel tracks and ends at the steps.
export function pathGap(x, z) {
  return Math.abs(-z - 858.9 - x * 0.88 + 0.68 * Math.sin(x * 0.65)) * 0.75;
}

export function stationMeadow(x, z, offset, h, noise) {
  if (offset < 1.12 || x > 52) return h;
  // Round off the spur that carries the observatory. In the view from
  // the last turbine this slope is visible all the way down to the valley.
  const dx = Math.max(0, Math.abs(x - 10.4) - 2.65);
  const dz = Math.max(0, Math.abs(z + 865) - 6.3);
  const gap = Math.hypot(dx, dz) - 5.9;
  if (gap > 32) return h;
  const footing = foundationGap(x, z);
  const turf = noise(x * 0.137, z * 0.129);
  const knoll = noise(x * 0.064, z * 0.061);
  const path = 1 - smooth(0.48, 1.72, pathGap(x, z));
  const ground =
    summitY -
    1.04 * (1 - smooth(0.5, 9.7, x)) +
    (0.54 * knoll + 0.23 * turf + 0.044 * noise(x * 0.63, z * 0.63)) * (1 - 0.86 * path);
  const ribs = 0.47 - Math.abs(noise(0.17 * x + 0.07 * z, 0.061 * z));
  const fold = noise(0.089 * x, 0.094 * z + 0.026 * x);
  const bank = gap + smooth(-0.6, 8, gap) * (2.7 * knoll - 4.5 * ribs + 1.3 * turf + 3.7 * fold);
  const flank = ground - Math.max(0, bank) * smooth(0, 4.8, bank) * 0.93;
  const weight = smooth(1.12, 3.75, offset) * (1 - smooth(18, 32, gap));
  const crest = flank + smooth(1, 6, gap) * Math.max(0, h - flank);
  const meadow = h + weight * (crest - h);
  // Keep even the downhill edges of the two plinths embedded in the turf.
  return summitY + (meadow - summitY) * smooth(0.42, 3.3, footing);
}
