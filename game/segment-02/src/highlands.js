import { summitDistance, bayRanges } from '../../shared/landforms.js';
import { extended } from '../../segment-04/src/path.js';
import { massif, bayRadius, bayBed } from '../../segment-03/src/terrain.js';
import { section, bay } from '../../segment-03/src/route.js';
// Shared by the road shoulders and the surrounding alpine terrain.
// Negative z follows the road. Water surfaces stay horizontal across the whole valley.
import { SimplexNoise } from 'three/addons/math/SimplexNoise.js';
import { smooth } from './lib.js';

let seed = 231971;
const noise = new SimplexNoise({ random: () => (seed = Math.imul(seed, 16807) >>> 0) / 4294967296 });
const n = (x, z) => noise.noise(x, z);
export const lakes = [
  bay,
  { x: -9, z: -1177, rx: 41, rz: 55, y: 51 },
  { x: -66, z: -355, rx: 35, rz: 72, y: 5 },
  { x: 68, z: -603, rx: 43, rz: 114, y: 10 },
  { x: -71, z: -806, rx: 43, rz: 92, y: 14 },
];

export function lakeDistance(x, z, lake) {
  if (lake === bay) return bayRadius(x, z, n);
  const u = (x - lake.x) / lake.rx,
    v = (z - lake.z) / lake.rz;
  return (
    Math.hypot(u + 0.21 * Math.sin(v * 4.3) + 0.105 * n(0.032 * x, 0.032 * z), v) +
    0.16 * n(x * 0.022, z * 0.022) +
    0.062 * n(x * 0.079, z * 0.092) +
    0.027 * n(x * 0.18, z * 0.21)
  );
}

function lowland(x, z) {
  const floor = 9 + 8 * smooth(330, 830, -z);
  const h =
    floor + 7 * n(0.019 * x, 0.014 * z) + 2.9 * n(0.041 * x, 0.038 * z) + 1.1 * n(0.092 * x, 0.079 * z);
  return h;
}

export function valley(x, z) {
  return basinFloor(x, z, lowland(x, z));
}

// A submerged shelf, a narrow gravel apron and headlands separated by inlets.
// Carve the foothills as well as the valley so the opposite shore has a beach.
function basinFloor(x, z, h) {
  for (const lake of lakes) {
    if (Math.abs(lake.z - z) > lake.rz * 2.2 || Math.abs(lake.x - x) > lake.rx * 2.4) continue;
    const d = lakeDistance(x, z, lake);
    if (d >= 1.78) continue;
    if (lake === bay) {
      h = bayBed(x, z, h, d, n);
      continue;
    }
    if (lake.y > 50) {
      const shore = lake.y + (d - 1) * 37 + (0.7 + 2.6 * smooth(1, 1.36, d)) * n(x * 0.066, z * 0.051);
      h = shore + (h - shore) * smooth(1.02, 1.77, d);
      continue;
    }
    const ledge = n(x * 0.037 + 33, z * 0.051);
    const coarse = n(x * 0.174, z * 0.168);
    const bank = (d - 1) * lake.rx;
    const apron = 3.1 + 2.4 * ledge;
    const rim =
      lake.y +
      0.195 * bank +
      0.26 * coarse -
      6.4 * smooth(-2, -15, bank) +
      smooth(apron, apron + 10, bank) * (2.5 + ledge + coarse);
    const rise = smooth(1.04 + apron / lake.rx, 1.78, d);
    const gullies =
      2.3 * n(x * 0.068, z * 0.075) +
      1.6 * (0.47 - Math.abs(n(0.15 * x + 0.061 * z, 0.12 * z))) +
      0.35 * coarse;
    h += (rim - h) * (1 - rise) + gullies * smooth(1.09, 1.38, d) * (1 - smooth(1.46, 1.78, d));
  }
  return h;
}

// Elevation relative to the nearest waterline. Fade the gravel well before
// reaching unrelated parts of the terrain at the same altitude.
export function shoreHeight(x, y, z) {
  for (const lake of lakes) {
    if (Math.abs(x - lake.x) > lake.rx * 1.75 || Math.abs(z - lake.z) > lake.rz * 1.52) continue;
    const d = lakeDistance(x, z, lake);
    if (d < 1.28) return Math.max(y - lake.y, -2) + 5 * smooth(1.06, 1.28, d);
  }
  return 10;
}

const summits = [
  [-358, -331, 53, 136],
  [-293, -650, 58, 105],
  [-389, -788, 34, 132],
  [-309, -982, 42, 89],
  [324, -516, 51, 140],
  [369, -804, 54, 130],
  [291, -907, 61, 118],
  [110, -1264, 58, 112],
  [-56, -1232, 39, 87],
  [-161, -1268, 51, 102],
  [24, 256, 53, 142],
  [-244, 116, 38, 106],
];

// Three overlapping belts of foothills, broken slate ridges and a glaciated divide.
// The same field wraps around both ends so a reverse view has its own skyline.
export function mountainHeight(x, z) {
  const d = Math.hypot(x, Math.max(0, z + 105, -z - 898));
  if (d < 77) return z > -861 ? valley(x, z) : basinFloor(x, z, massif(x, z, lowland(x, z), n));
  const warp = 9 * n(x * 0.006, z * 0.006) + 2 * n(x * 0.016 + 81, z * 0.016);
  const r = d + warp;
  const crest = (cx, w) => Math.max(0, 1 - Math.abs((r - cx) / w));
  const ridge = (a, b) => 0.57 - Math.abs(n(a, b));
  const mass = n(0.0026 * x, 0.0026 * z);
  const folds =
    ridge(x * 0.006 + 5, z * 0.0048) * 12 +
    ridge(x * 0.013, z * 0.011 + 3) * 6 +
    ridge(x * 0.027, z * 0.024) * 3 +
    ridge(x * 0.059, z * 0.047) * 1.5 +
    0.7 * n(x * 0.085, z * 0.078);
  const foothill = crest(139, 91) * (17 + 8 * mass);
  const spur = crest(223, 134) * (35 + 19 * mass);
  const divide = crest(356, 196) * (63 + 31 * mass);
  const rear = crest(516, 172) * (80 + 33 * mass);
  let uplift = 0;
  for (const [px, pz, top, width] of summits) {
    const dx = x - px,
      dz = z - pz;
    if (Math.abs(dx) > width * 1.5 || Math.abs(dz) > width * 1.5) continue;
    const dist = summitDistance(dx, dz, warp, px, pz);
    uplift = Math.max(uplift, top * (1 - dist / width));
  }
  const rough = smooth(95, 320, d);
  const h =
    13 +
    Math.max(foothill, spur, divide, rear) +
    uplift +
    folds * (0.62 + rough * 0.88) +
    6 * mass +
    5 * n(x * 0.009, z * 0.009);
  if (d > 178) return basinFloor(x, z, massif(x, z, h, n));
  // Let valleys open gradually below the first ridge, leaving glacial terraces.
  const base = d < 170 ? h + (lowland(x, z) - h) * (1 - smooth(97, 170, d)) : h;
  return basinFloor(x, z, massif(x, z, base, n));
}

// The range grid dips below the road grid; use the same overlap when
// sampling the forest floor and water depth as when building the meshes.
export function rangeHeight(x, z) {
  const center = z < -876 ? section(-z).x : 0;
  const inset =
    (1 - smooth(36, 55, Math.abs(x - center))) * smooth(54, 95, -z) * (1 - smooth(1378, 1399, -z));
  let h = mountainHeight(x, z) - 38 * inset;
  if (extended && z < -1370) {
    const cap = section(-z).y - 6;
    const east = x >= center ? 1 : smooth(1386, 1425, -z);
    h -=
      Math.max(0, h - cap) *
      smooth(1370, 1382, -z) *
      (1 - smooth(3 + 9 * east, 8 + 21 * east, Math.abs(x - center)));
    // The mountain mesh extends to s=1728. Tuck its far edge under
    // the valley mesh instead of removing visible cliffs in one frame.
    return bayRanges(x, -z, center, h, n);
  }
  return h;
}
