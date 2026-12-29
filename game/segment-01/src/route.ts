// Negative Z is outbound. These limits apply to the centre of the vehicle.
export const exitZ = -114;
export const entryZ = 13.5;
export const bridgeZ = -53;
export const span = 5.4;
export const deck = 1.46;
export const bridgeX = 0.75;
const stops = [
  [14.5, 0.636],
  [27, -2.85],
  [39, 1.95],
  [46, bridgeX],
  [60, bridgeX],
  [76, 3.54],
  [94, -3.19],
  [108, 0.28],
  [114, 0.28],
  [128, -2.52],
  [145, 1.76],
];
export function lane(z: number) {
  const s = -z;
  if (s < 14.5) return -0.74 + 1.24 * Math.sin(0.326 * z + 0.12) + 0.15 * Math.sin(0.78 * z);
  for (let i = 1; i < stops.length; i++) {
    const [b, x] = stops[i];
    if (s > b) continue;
    const [a, from] = stops[i - 1];
    return from + (x - from) * (0.5 - 0.5 * Math.cos((Math.PI * (s - a)) / (b - a)));
  }
  return stops[stops.length - 1][1];
}
export function routeLength(from = entryZ, to = exitZ) {
  let total = 0;
  const n = Math.ceil(Math.abs(to - from) * 100);
  let x = lane(from);
  for (let i = 1; i <= n; i++) {
    const next = lane(from + ((to - from) * i) / n);
    total += Math.hypot(x - next, (to - from) / n);
    x = next;
  }
  return total;
}

// The bend continues past the episode break. These coordinates also work on a fresh install.
export const handoff = { x: lane(exitZ), z: exitZ, yaw: 0 };
export const previewEndZ = exitZ - 14;
export const stationSite = { x: 5.86, y: 2.01, z: exitZ - 6.72, yaw: -0.92 };
