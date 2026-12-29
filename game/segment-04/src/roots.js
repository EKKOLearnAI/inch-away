import { vec, col } from '../../shared/lib.js';

// The shelf grows from one side of the bark, with fine bands on the upper
// surface and a thin pale growing edge. Layers share one attachment point.
export function shelf(twigs, anchor, angle, radius) {
  const rings = [0, 0.34, 0.59, 0.74, 0.89, 0.965, 1, 0.94, 0];
  const shade = [0x472112, 0x853114, 0xbe501d, 0x94361c, 0xd76623, 0xeb9e51, 0xffdb99, 0xdbba89, 0x734522];
  const steps = 18;
  for (const [i, r] of rings.entries()) {
    for (let j = 0; j <= steps; j++) {
      const a = (j / steps - 0.5) * 2.85;
      const d = radius * r * (1 + 0.032 * Math.sin(a * 11));
      const y = 0.17 * Math.cos(r * 2.2) + Math.sin(6 * a) * r * 0.066 - (i >= 7 ? 0.106 : 0);
      const p = vec(Math.cos(angle + a) * d, y * radius, Math.sin(angle + a) * d);
      const k = twigs.points.length / 3;
      twigs.vertex(p.add(anchor), col(shade[i]), 0.75 + 0.19 * r);
      if (i && j) twigs.faces.push(k - steps - 2, k - 1, k, k - steps - 2, k, k - steps - 1);
    }
  }
}
