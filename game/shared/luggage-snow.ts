import * as T from 'three';
import { surface } from './accumulation.ts';
import { mesh, mat, smooth } from './lib.ts';

// A shallow bank on the luggage, clipped by the actual lid, straps and badge.
// The edges are inset to follow the rounded leather rim. No shadow rebuilds.
export function luggageSnow(car) {
  const geo = new T.PlaneGeometry(1.064, 0.697, 60, 42);
  geo.rotateX(-Math.PI / 2);
  const point = geo.attributes.position;
  const heights = new Float32Array(point.count);
  const base = new Float32Array(point.count);
  for (let i = 0; i < point.count; i++) {
    const x = point.getX(i),
      z = point.getZ(i);
    const edge = Math.hypot(Math.max(0, Math.abs(x) - 0.48), Math.max(0, Math.abs(z) - 0.297));
    const grain =
      0.5 +
      0.17 * Math.sin(x * 19 + z * 3) +
      0.18 * Math.cos(z * 22 - x * 7) +
      0.08 * Math.cos(x * 63 + z * 69) +
      0.07 * Math.sin(x * 128 + z * 109);
    base[i] = -0.003 - 0.038 * (1 - grain) - 0.062 * smooth(0.006, 0.053, edge);
    heights[i] = (0.083 + 0.026 * grain) * (1 - 0.29 * smooth(0.0, 0.05, edge));
    point.setY(i, base[i] + heights[i]);
  }
  geo.computeVertexNormals();
  const snow = mesh(car, geo, mat(0xe8f3ff, 0.94), 0, 2.013, 0.12, false);
  snow.name = 'Snow on luggage';
  let previous = -1;
  return () => {
    const amount = surface.value.x;
    if (previous === amount) return;
    previous = amount;
    snow.visible = amount > 0.035;
    if (!snow.visible) return;
    for (let i = 0; i < point.count; i++) point.setY(i, base[i] + heights[i] * amount);
    point.needsUpdate = true;
  };
}
