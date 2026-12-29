import { smooth } from '../../shared/lib.js';
import { section } from '../../segment-03/src/route.js';

// Water and its bed follow the very same curves. The stream stays below
// the left shoulder and widens around the ancient tree at the last bend.
export const courses = [
  [1412, 1502],
  [1566, 1642],
  [1693, 1852],
];
export function brook(s) {
  const size = smooth(1785, 1814, s);
  return -3.35 + 0.34 * Math.cos(0.215 * s) + 0.26 * Math.sin(0.37 * s) - size * 1.94;
}
export function streamWidth(s) {
  return 1.06 + 0.18 * Math.sin(0.47 * s) + 0.1 * Math.cos(0.243 * s) + 2.03 * smooth(1785, 1814, s);
}
export function waterY(s) {
  const a = section(s);
  return a.y + (brook(s) * a.grade * a.slope) / a.width - 0.116;
}

export function floor(x, z, n, basin) {
  const s = -z,
    p = section(s);
  const u = (x - p.x) / p.width,
    d = Math.abs(u);
  const lane = p.y + (u * p.grade * p.slope) / p.width;
  const rock = n(0.53 * x, 0.47 * z),
    hill = n(0.105 * x, 0.082 * z);
  const edge = smooth(1.38, 2.87, d + 0.22 * rock);
  const track = 1 - smooth(0.04, 0.27, Math.abs(d - 0.704) + 0.036 * n(3 * x, 2 * z));
  const bed = lane + 0.022 * n(x * 0.94, z * 0.98) + 0.011 * n(3 * x, 3 * z) - 0.032 * track;
  const bump = 0.24 + 0.18 * rock + 0.21 * hill + 0.087 * n(x * 2, z * 2);
  let y =
    bed +
    edge * (bump + Math.max(0, d - 3.65) * (0.24 + 0.16 * hill + 0.14 * Math.sin(0.091 * s + u * 0.19))) +
    smooth(3, 13, d) * (1.08 + 0.95 * hill + 0.41 * rock + Math.sin(s * 0.19 + u * 0.7));
  if (d < 2.4) y -= basin(x, z) * (0.059 + 0.018 * rock);
  if (u < -0.85) {
    for (const [lo, hi] of courses) {
      if (s < lo || s > hi) continue;
      const q = Math.abs(u - brook(s)) / streamWidth(s) + 0.078 * rock;
      const hollow = (1 - smooth(0.67, 1.53, q)) * smooth(lo, lo + 6, s) * smooth(hi, hi - 6, s);
      y += hollow * (waterY(s) - 0.32 + 0.072 * rock + 0.086 * hill + 0.06 * n(x * 3, z * 3) - y);
    }
  }
  return y;
}
