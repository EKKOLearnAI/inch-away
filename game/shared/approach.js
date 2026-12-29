import { smooth } from './lib.js';

// Widen the follow shot on the approach. Free orbit, zoom and reverse still
// pivot on the car. Both editions frame the handoff from the same position.
export function framePost(center, ride, blend, portrait) {
  if (!ride) return 0;
  const s = -ride.z;
  const near = smooth(92, 107, s) * (1 - smooth(115, 126, s));
  const view = near * (1 - blend) * smooth(0.3, 0.98, Math.cos(ride.follow));
  center.x += view * (portrait ? 1.67 : 0.74);
  center.y += view * (portrait ? 0.56 : 0.926);
  return near;
}
