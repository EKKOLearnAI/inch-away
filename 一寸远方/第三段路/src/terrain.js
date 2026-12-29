import { smooth } from '../../shared/lib.js';
import { section, colS, narrowing, bay } from './route.js';

// Spines run diagonally across the range. A steep face and a longer backslope
// meet at each ridge, with narrow saddles between the individual summits.
// x, distance north, top, west/east slopes, south/north slopes and strike
const crests = [
  [-113, 1076, 116, 0.64, 0.89, 0.86, 0.95, -0.32],
  [-65, 1058, 143, 1.41, 1.08, 1.39, 0.72, 0.68],
  [-41, 1069, 112, 1.06, 1.36, 1.16, 0.81, 0.44],
  [-13, 1024, 99, 1.24, 1.44, 1.21, 0.73, 0.53],
  [10, 1038, 128, 1.71, 2.03, 1.46, 0.82, 0.51],
  [19, 1043, 118, 1.35, 1.34, 1.3, 0.98, 0.23],
  [21, 991, 86, 0.81, 1.7, 0.68, 1.1, 0.6],
  [36, 1014, 98, 0.93, 1.31, 1.06, 0.85, 0.41],
  [52, 1055, 112, 1.35, 1.58, 0.99, 1.22, 0.46],
  [65, 1048, 101, 1.54, 1.4, 1.24, 0.96, 0.36],
  [74, 1059, 98, 1.9, 1.57, 1.36, 1.67, 0.29],
  [99, 1040, 106, 1.7, 1.54, 1.23, 1.48, 0.16],
  [117, 1055, 114, 1.48, 1.09, 0.97, 1.38, 0.39],
  [146, 1050, 128, 1.35, 0.86, 1.12, 1.22, 0.31],
  [195, 1035, 119, 1.38, 0.87, 0.7, 1.12, -0.28],
  [266, 1092, 165, 0.75, 0.91, 0.94, 0.84, 0.75],
  [183, 1145, 121, 1.07, 1.83, 0.81, 0.86, 0.33],
  [153, 1132, 110, 1.14, 1.51, 1.21, 0.91, 0.13],
  [128, 1162, 91, 0.93, 1.54, 1.27, 1.22, 0.4],
  [52, 1202, 96, 0.83, 1.72, 1.25, 1.21, -0.21],
  [-106, 1189, 147, 0.98, 1.14, 1.11, 1.23, -0.42],
  [-57, 1233, 145, 1.22, 0.75, 1.31, 1.05, 0.33],
  [-21, 1262, 135, 0.91, 1.34, 0.98, 1.54, 0.27],
  [8, 1248, 125, 1.26, 0.81, 0.83, 0.99, -0.51],
  [181, 1240, 116, 0.91, 1.18, 1.02, 0.93, -0.36],
  [230, 1215, 144, 1.23, 1.04, 0.82, 0.97, 0.66],
];

export function massif(x, z, base, n) {
  const s = -z;
  if (s < 860 || s > 1760 || x < -240 || x > 390) return base;
  const broad = n(0.013 * x, 0.011 * z);
  const crags = n(0.042 * x, 0.037 * z);
  const u = x + 6.4 * broad + 2.2 * crags;
  const v = s + 5 * n(0.009 * x, 0.018 * z) + 2.1 * n(0.044 * x, 0.035 * z);
  let h = 0;
  for (const [cx, cs, top, west, east, south, north, tilt] of crests) {
    const t = v - cs;
    if (Math.abs(t) > 132) continue;
    const a = u - cx - tilt * t;
    if (Math.abs(a) > 144) continue;
    const across = a < 0 ? -west * a : east * a;
    const along = t < 0 ? -south * t : north * t;
    {
      // A broad shoulder leads into a shorter broken summit. Flatten only
      // the pinched apex, retaining the elevation of the saddle below it.
      const rake = 0.48 + 0.25 * Math.sin(cx * 0.44 + cs);
      const u = Math.sqrt(across * across + 8) - 2.52,
        w = Math.sqrt(along * along + 14) - 3.34;
      const shoulder = top - 2.1 - Math.max(u, w * rake) - 0.34 * Math.min(u, w);
      const crest = top - Math.max(u, w) - 0.31 * Math.min(u, w);
      h = Math.max(h, crest, shoulder - 0.21 * w);
    }
  }
  // Folded flutes run down the bedding rather than across the ridgeline.
  const vein = u - 0.39 * v + 3.2 * crags + 0.6 * n(x * 0.092, z * 0.083);
  const rib = (f, k) => 0.43 - Math.abs(n(vein * f + k, v * f * 0.41));
  const spurs =
    10.7 * rib(0.028, 11) +
    5.1 * rib(0.062, 20) +
    2.6 * rib(0.135, 3) +
    1.07 * rib(0.296, 16) +
    0.39 * n(x * 0.37, z * 0.44);
  const saddle = 55 + 25 * smooth(-40, 68, x) - 18 * smooth(108, 185, x) + 3.2 * broad + 2.4 * crags;
  const col = smooth(924, 1010, s) * (1 - smooth(1066, 1130, s));
  const shoulder = 38 + 7 * broad + 0.21 * Math.min(100, Math.max(0, s - 909)) - 16 * smooth(1117, 1245, s);
  h -= Math.max(0, h - 85) * (0.37 * (1 - smooth(1110, 1185, s)));
  // Branching gullies on the west face cut across the near-horizontal
  // saddles. Let a few ribs run down past the snow into the scree.
  const westFace = (1 - smooth(14, 64, x)) * smooth(896, 972, s) * (1 - smooth(1030, 1118, s));
  const fault = u + 3.61 * crags + 0.27 * (v - 980);
  const gully = Math.abs(n(0.024 * fault, 0.008 * v));
  const groove = Math.abs(n(0.074 * (fault + 3.11 * broad), 0.009 * v));
  const relief =
    westFace *
    smooth(39, 78, h) *
    (1.3 * crags + 1.9 * gully - 6.8 * smooth(0.53, 0.09, gully) - 1.76 * smooth(0.38, 0.01, groove));
  const blur = 0.29 * smooth(35, 89, h);
  const rock =
    Math.max(h, shoulder + col * (saddle - shoulder)) + spurs * (1 - 0.27 * westFace - blur) + relief;
  // Shelter the final bend in a ring of wooded hills. Distant ridges stay
  // visible above the conifers when looking back up the winter road.
  const d = Math.hypot((x - bay.x) * 0.93, (s + bay.z) * 0.86);
  const rises = smooth(58, 177, d);
  const valley = bay.y + 4.7 + 6.7 * broad + 3.4 * crags + spurs * 0.38;
  const towers = 19 + 18 * n(u * 0.009, v * 0.016) + 10 * n(u * 0.022, v * 0.014) + 8 * rib(0.014, 11);
  const fold = 1 - Math.abs(n(u * 0.011, v * 0.014 + 13));
  const west = 1 - smooth(28, 118, Math.abs(x - 40 + 0.22 * (s - 1450)));
  const horizon = 1 - 0.55 * west * smooth(1437, 1535, s);
  // Leave a saddle behind the spring. Beyond the nearer forest, exposed
  // crests catch the light and break up the distant skyline.
  const range = smooth(136, 224, d) * smooth(1330, 1450, s);
  const ridge = 21 + 18 * fold + 0.62 * spurs + 14 * n(u * 0.029, v * 0.023);
  const foothill = valley + (rises * (towers + 17 * fold) + range * ridge) * horizon;
  const shelter = smooth(1210, 1314, s) * (1 - smooth(170, 329, d));
  const amount =
    smooth(864, 949, s) * smooth(-220, -94, x) * (1 - smooth(230, 390, x)) * (1 - smooth(1650, 1760, s));
  const saddleDrop = (1 - smooth(965, 1080, s)) * smooth(869, 962, s) * smooth(3, 39, Math.abs(x - 38)) * 5.9;
  return base + amount * (rock + (foothill - rock) * shelter - base - saddleDrop);
}

// Irregular coves, a shallow rim and two wooded islets at water level.
export function bayRadius(x, z, n) {
  const u = (x - bay.x) / bay.rx,
    v = (z - bay.z) / bay.rz;
  const headlands = 0.11 * Math.sin(v * 7.7) + 0.059 * n(x * 0.049, z * 0.051);
  const calm = 1 - smooth(79, 105, x);
  const rough = 0.019 * n(0.126 * x, 0.08 * z) + 0.006 * n(0.314 * x, 0.26 * z);
  return Math.hypot(u + headlands * calm, v) + rough + calm * 0.063 * n(x * 0.037, z * 0.032);
}
export function bayBed(x, z, h, d, n) {
  const margin = (d - 1) * bay.rx;
  const wave = n(0.135 * x, 0.131 * z);
  const rim = bay.y + margin * 0.38 + wave * 0.36 - 3.53 * smooth(-0.8, -12, margin);
  let bed = rim + (h - rim) * smooth(1.026, 1.41, d);
  for (const [cx, cs, rx, rz, rise] of [
    [17, 1378, 12, 8, 5.44],
    [90, 1452, 14, 9, 7.83],
    [49, 1466, 11, 6, 3.57],
  ]) {
    const u = (x - cx) / rx,
      v = (-z - cs) / rz;
    if (Math.abs(u) + Math.abs(v) > 3) continue;
    const r = Math.hypot(u + 0.34 * v, v) + 0.13 * wave;
    bed = Math.max(bed, bay.y + rise * (1 - r) + 0.57 * wave);
  }
  return bed;
}

// Project the slope onto the tangent so both tyres sit on a level
// cross-section on the long diagonal, even at the steepest part of the cut.
export function passFloor(x, z, base, n) {
  const s = -z,
    p = section(s);
  const u = (x - p.x) / p.width,
    a = Math.abs(u);
  const grade = p.y + (u * p.grade * p.slope) / p.width;
  const finish = smooth(1316, 1340, s);
  const notch = smooth(986, 1042, s) * (1 - smooth(colS, 1080, s));
  const rock = n(x * 0.193, z * 0.135);
  const drift = n(x * 0.061, z * 0.056);
  const sign = u > 0 ? 1 - smooth(2, 8, Math.abs(s - colS)) : 0;
  const narrow = narrowing(s);
  const buttressAmount = smooth(940, 988, s) * (1 - smooth(1214, 1296, s));
  const exposed = smooth(925, 962, s) * (1 - smooth(1250, 1300, s));
  const fall = n(x * 0.078 + z * 0.022, z * 0.062);
  const relief = 0.35 * rock + 0.57 * drift + 0.77 * fall;
  // One bank catches windblown snow while the opposite bank falls away.
  const lee = (u < 0 ? 1 : -1) * (0.68 * Math.sin(s * 0.091) + 0.33 * drift);
  const shelf = exposed * (relief + lee + 0.78 * notch);
  const cut = smooth(
    3.04 - 1.49 * narrow + 1.85 * finish + 2.8 * sign,
    5.2 - 2.17 * narrow + 2.4 * finish + 3.1 * sign,
    a + 0.32 * rock + 0.39 * drift * buttressAmount - shelf * smooth(1.42, 5, a),
  );
  const buttress =
    (u < 0 ? smooth(910, 965, s) : smooth(945, 1005, s)) * (1 - smooth(1060, 1094, s)) +
    smooth(1065, 1108, s) * (1 - smooth(1284, 1333, s)) * (u > 0 ? 0.86 : 0.21);
  const shoulder =
    (0.19 + 0.15 * drift + 0.09 * rock) * 0.85 +
    Math.max(0, a - 3.9 + 1.83 * narrow) *
      ((0.42 + 0.25 * drift + 0.25 * rock + notch * 0.21) * buttress - 0.32 * (1 - buttress) * (1 - finish));
  const snow = smooth(927, 960, s) * (1 - smooth(1210, 1242, s));
  const rut = (1 - snow) * (1 - smooth(0.05, 0.28, Math.abs(a - 0.704) + 0.032 * n(x * 4, z * 3)));
  const gravel = (0.018 * n(x * 0.96, z * 0.91) + 0.009 * n(x * 3.2, z * 3.1) - 0.034 * rut) * (1 - cut);
  const camber =
    Math.min(1.6, a) * (Math.sign(u) * (0.045 * Math.sin(s * 0.32) + 0.035 * drift) + 0.049 * rock - 0.018);
  // Alternating hummocks carry the eye around the bend. The centre stays
  // clear for the suspension, with a raised grassy seam between the ruts.
  const turf = 1 - smooth(904, 970, s) + smooth(1200, 1258, s) * (1 - finish);
  const bank = turf * (0.29 + 0.37 * drift + 0.17 * rock + 0.2 * Math.sin(0.34 * s + 1.42 * u));
  const lip = smooth(1.03, 2.48, a + 0.22 * rock) * (1 - smooth(3.4, 6.8, a));
  const driftHeight =
    (0.51 + 0.26 * drift + 0.135 * rock + 0.13 * Math.sin(0.6 * s + 2.1 * u)) *
    smooth(1.075, 2.18, a) *
    (1 - smooth(3.9, 6.4, a)) *
    (1 - finish);
  const flute = 0.53 - Math.abs(n(x * 0.59 + z * 0.29, z * 0.13));
  const folds = exposed * smooth(2.2, 7.9, a) * (0.55 * flute + 0.54 * fall + 0.25 * rock + 0.57 * drift);
  const verge =
    grade +
    cut * (shoulder + 0.18 * rock) +
    gravel +
    narrow * (1 - cut) * (camber - 0.033 * rut) +
    bank * lip +
    snow * driftHeight +
    folds;
  const blend = smooth(5.6 + 2.8 * finish, 27 - 10 * notch, a);
  const ground = verge + (base - verge) * blend;
  if (s < 1240) return ground;
  // The road is cut into the east bank. The last buttress hides the bay
  // until the turn. From there, leave a clear drop to the water on the left.
  const hill = smooth(1240, 1287, s);
  const reveal = smooth(1302, 1326, s);
  const wall = smooth(3, 10, a);
  const neck = smooth(1254, 1283, s) * (1 - smooth(1305, 1327, s));
  const onLeft = u < 0;
  const wallSize = onLeft ? 4.8 + 2.9 * Math.cos(0.128 * s) : 1.51 + 1.33 * Math.sin(0.171 * s);
  const spur = wallSize * wall * neck * (1 - smooth(11, 26, a));
  const fallaway = (u < 0 ? -1 : 1) * Math.max(0, a - 2.59);
  const roadBed =
    grade +
    gravel +
    0.052 * rock * lip +
    (0.13 + 0.15 * fall + 0.15 * rock) * lip +
    fallaway * ((u < 0 ? 0.71 : 0.54) + 0.16 * drift + 0.13 * rock);
  const shoulderY = grade + (0.49 + 0.12 * fall) * Math.max(a - 2, 0) + 1.33 * drift + 0.52 * rock;
  const skirt = smooth(1240, 1277, s) * (1 - smooth(1292, 1322, s));
  const high = base + Math.min(0, shoulderY - base) * skirt * (1 - smooth(13, 35, a));
  const cutFloor = roadBed + (high - roadBed) * smooth(3.49, (u < 0 ? 11.67 : 22) + 13 * skirt, a);
  const border = 1 - smooth(1383, 1405, s);
  const head = Math.hypot((x - 77 - (s - 1282) * 0.42) / 25, (s - 1282) / 32);
  let promontory = bay.y + 40.1 + 4.39 * drift + 2.9 * rock + 3.39 * fall - 16 * head * head;
  if (head < 1.27 && u < 0 && a > 3.75) {
    const strike = s + 0.36 * x + 0.79 * drift;
    const cut = Math.abs(n(x * 0.057, strike * 0.11));
    const joint = 1 - smooth(0.036, 0.25, cut);
    const ribs = 1.78 * (0.39 - Math.abs(n(x * 0.19, strike * 0.24))) - 3.71 * joint;
    promontory += ribs + 1.68 * Math.tanh(3 * drift + 1.5 * fall);
  }
  const westRock = u < 0 ? (1 - smooth(0.47, 1.27, head)) * smooth(3.75, 13, a) : 0;
  const north = cutFloor + spur + westRock * Math.max(0, promontory - cutFloor - spur);
  return (
    ground +
    hill * (base + (north - base) * border - ground) * smooth(1.59, 2.91, a) +
    hill * neck * (1 - reveal) * smooth(2.41, 6.1, a) * (1 - smooth(7.9, 12.8, a)) * (u < 0 ? 0.45 : 0.12)
  );
}
