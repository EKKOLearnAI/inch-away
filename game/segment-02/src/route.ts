import { pools, falls, extended } from '../../segment-04/src/path.ts';
import { station, bendStart, roadAxis } from './pass.ts';
import { section } from '../../segment-03/src/route.ts';
export const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Negative Z is outbound. Episode 2 begins seamlessly at Episode 1's exit (z = -114),
// climbs out of the autumn forest across the treeline into an alpine meadow,
// rides a dramatic wind-turbine mountain ridge (~5 min drive), and ends at the summit weather station.
export const entryZ = -100;
export const startZ = -114;
// Arrive beside the station; leave a short open run to the departure bend.
export const exitZ = -bendStart;
export { exitZ as previewEndZ } from '../../segment-03/src/route.ts';

// Keep s = 94..145 identical to Episode 1 so the post office, bend, and wheel ruts match seamlessly.
const stops = [
  [94, -3.19],
  [108, 0.28],
  [114, 0.28],
  [128, -2.52],
  [145, 1.76],
  // Climbing through the thinning subalpine larch/fir treeline
  [168, -4.4],
  [196, 3.8],
  [224, -2.6],
  // Bursting out into the wide alpine meadow & wildflower slopes
  [260, 8.9],
  [302, -5.4],
  [346, 11.2],
  [392, -6.8],
  // Climbing onto the main mountain ridge spine
  [436, 9.4],
  [482, -10.5],
  [530, 12.6],
  [578, -9.8],
  // High panoramic ridge overlook (s ≈ 618)
  [618, 4.2],
  [664, -12.4],
  [712, 11.5],
  [760, -8.2],
  [808, 6.4],
  // Approach & departure at the summit weather station
  [829, -4.5],
  [850, roadAxis],
  [-station.z, roadAxis],
];

export function lane(z: number) {
  const s = -z;
  if (s > -station.z) return section(s).x;
  if (s <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i++) {
    const [b, x] = stops[i];
    if (s > b) continue;
    const [a, from] = stops[i - 1];
    return from + (x - from) * (0.5 - 0.5 * Math.cos((Math.PI * (s - a)) / (b - a)));
  }
  return stops[stops.length - 1][1];
}

export function laneSlope(z: number) {
  if (z < station.z) return section(-z).slope;
  const d = 0.05;
  return (lane(z - d) - lane(z + d)) / (2 * d);
}

export function laneYaw(z: number) {
  // Yaw = 0 points along -Z; positive yaw turns toward -X.
  return Math.atan2(-laneSlope(z), 1);
}

export function routeLength(from = startZ, to = exitZ) {
  let total = 0;
  const n = Math.ceil(Math.abs(to - from) * 40);
  let x = lane(from);
  for (let i = 1; i <= n; i++) {
    const next = lane(from + ((to - from) * i) / n);
    total += Math.hypot(x - next, (to - from) / n);
    x = next;
  }
  return total;
}

// Biome blend factors along s = -z.
export const forestAmount = (s: number) => 1 - smooth(176, 224, s);
export const meadowAmount = (s: number) => smooth(188, 232, s) * (1 - smooth(405, 468, s));
export const ridgeAmount = (s: number) => smooth(402, 468, s);
export const canopy = (s: number) => (extended ? smooth(1360, 1418, s) * (1 - smooth(1880, 1950, s)) : 0);
export const openness = (s: number) =>
  s >= 1950 ? 1 : smooth(186, 242, s) * (1 - 0.009 * smooth(1220, 1342, s)) * (1 - 0.948 * canopy(s));

// Episode 1 handoff (start of Episode 2) and Episode 1 post office kept intact behind/beside start.
export const episode1Handoff = { x: lane(startZ), z: startZ, yaw: 0 };
export const postOfficeSite = { x: 5.86, y: 2.01, z: -120.72, yaw: -0.92 };

// Episode 2 handoff (for Episode 3) and summit weather station beside the exit saddle.
export const handoff = station;
export { weatherSite } from './pass.ts';

// Key scenic milestones along s = -z.
export const treelineGateS = 216;
export const birdLevel = (s: number) => 1 - smooth(treelineGateS - 32, treelineGateS, s) + 0.67 * canopy(s);
export const waterfallLevel = (s: number) => {
  if (!extended || s < 1348) return smooth(1278, 1340, s);
  if (s >= 1950) return 0;
  let level = 1 - 0.84 * smooth(1348, 1390, s);
  for (const at of falls) level += 0.64 * smooth(27, 3, Math.abs(at - s));
  return level;
};
export const overlookS = 618;

// Snowmelt shallow alpine fords and damp road puddles.
// [z, lateralOffset, halfWidth, halfLength, clearAlpine, optional downhill speed]
export const roadPools = [
  [-129.5, -0.18, 1.05, 1.55, 0], // Forest autumn puddle shortly after post office
  [-282, 0.05, 1.55, 2.9, 1], // First alpine snowmelt ford across the meadow
  [-368, -0.05, 1.62, 3.1, 1], // Second snowmelt ford with pebble bars
  [-528, 0.14, 1.05, 1.8, 1], // Cloud-kissed ridge saddle puddle
  [-704, -0.12, 1.02, 1.65, 1], // High pass spring seepage
  ...(extended ? pools : []),
  [-1235.6, 0.64, 0.94, 4.42, 1, 0.42], // Runoff in the right rut below the snow line
];

// Alpine wind turbines along upper meadow crests and mountain ridge shoulders.
// [s, lateralOffsetFromLane, hubHeight, rotorRadius, speedRadPerSec, phase, onRidgeKnoll]
export const windTurbines = [
  // First distant meadow-ridge preview pair
  [355, 22, 17.5, 6.8, 0.56, 0.4, 1],
  [392, -19, 16.5, 6.4, 0.61, 2.1, 1],
  // Close hero turbines framing the climb onto the ridge
  [456, 13.5, 18.2, 7.2, 0.52, 1.2, 1],
  [504, -14.2, 19.0, 7.5, 0.58, 3.7, 1],
  [558, 15.8, 18.4, 7.1, 0.49, 0.9, 1],
  // Dramatic distant flankers across the valley for scale
  [585, -42, 22.0, 8.8, 0.44, 2.6, 0],
  [638, 38, 21.5, 8.6, 0.47, 4.9, 0],
  // Hero ridge-line row past the overlook
  [652, -13.4, 18.6, 7.3, 0.55, 1.8, 1],
  [714, 13.8, 19.2, 7.6, 0.51, 3.2, 1],
  [772, -14.6, 18.0, 7.0, 0.6, 5.1, 1],
  // Sentinel turbine framing the summit weather station
  [834, -17.5, 19.5, 7.6, 0.48, 0.7, 1],
  [892, 48.0, 20.5, 8.2, 0.46, 2.9, 0],
];
