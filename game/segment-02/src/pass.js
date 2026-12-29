// Only the footprint of the lodge and its instruments needs a level bed.
export const summitY = 48.6;
export const apron = { left: 3.5, right: 17.8, near: -853, far: -877 };
export const bendStart = 876;
export const summitStart = 812;
export const roadAxis = 0.5;
export const station = { x: roadAxis, z: -856, yaw: 0 };
export const weatherSite = { x: 11.9, z: -869.4, yaw: -0.72 };
export const apronGap = (x, z) => Math.max(apron.left - x, x - apron.right, z - apron.near, apron.far - z);
export const onApron = (x, z, margin = 0) => apronGap(x, z) <= margin;
export const inTurnout = (x, z) =>
  onApron(x, z, -0.95) || (x >= roadAxis && x < 5 && z <= -854 && z >= -bendStart);
export function rise(s) {
  const t = Math.min(1, Math.max(0, (s - 805) / 51));
  // Rise over a pair of broad folds, settling briefly at the shared start.
  const roll = (0.43 * Math.sin((s - 812) * 0.28) + 0.18 * Math.sin(s * 0.56)) * Math.sin(Math.PI * t) ** 2;
  return 44.3 + (summitY - 1.04 - 44.3) * t * t * (3 - 2 * t) + roll;
}
