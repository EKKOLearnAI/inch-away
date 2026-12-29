// The two short editions retain the original mountain backdrop. The fourth
// edition and the full trip share a single continuous height field instead.
export const extended = typeof __ENCHANTED__ === 'undefined' || __ENCHANTED__;

// Continue the lakeside spline after its right bend at 1386. Each row is
// distance north, easting, tangent, elevation, grade. The valley climbs
// beside a brook towards its spring. The last fork leaves room to park.
export const bends = [
  [1408, 134.1, 0.51, 32.24, 0.04],
  [1436, 141, -0.12, 34.2, 0.066],
  [1462, 134.4, -0.23, 34.68, 0.008],
  [1490, 135.2, 0.35, 35.21, 0.047],
  [1515, 146.3, 0.28, 37.84, 0.107],
  [1548, 145, -0.38, 38.8, -0.044],
  [1573, 134, -0.29, 37.35, -0.021],
  [1602, 136, 0.32, 37.7, 0.035],
  [1636, 146.74, 0.05, 39.2, 0.081],
  [1664, 139, -0.46, 42.83, 0.15],
  [1696, 132.6, 0.25, 45.26, 0.035],
  [1726, 146, 0.44, 45.63, 0.013],
  [1756, 149.4, -0.22, 46.12, 0.02],
  [1781, 141.84, -0.24, 46.25, 0],
  [1801, 139, 0, 46.22, 0],
  [1810, 139.09, 0.04, 46.22, 0],
  [1830, 145, 0.48, 46.7, 0.069],
  [1880, 169, 0.27, 52, 0.09],
];
export const exitZ = -1808;
export const pools = [
  [-1428, 0.56, 1.05, 2.14, 0, 0.12],
  [-1478, -0.21, 1.72, 2.1, 0, 0.16],
  [-1584, 0.08, 1.95, 3.3, 0, 0.22],
  [-1631, -0.66, 0.74, 1.38, 0, 0.15],
  [-1738, -0.23, 1.71, 2.67, 0, 0.13],
  [-1794, 0.63, 0.74, 1.82, 0, 0.08],
];
export const falls = [1455, 1582, 1730, 1824];
