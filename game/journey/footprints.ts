import { bootMarks } from '../model-library/models/traveler.ts';
import { surface } from '../shared/accumulation.ts';
import { snowCover } from '../segment-03/src/snowpack.ts';
import type { Walker } from './walking.ts';
import type { Scene } from 'three';

export function footprints(scene: Scene, height: (x: number, z: number) => number) {
  const capacity = 112;
  const { mesh, position, stamp, time } = bootMarks(capacity);
  scene.add(mesh);
  let cursor = 0, count = 0, fading = 0;
  function reset() {
    cursor = count = fading = time.value = 0;
    mesh.geometry.setDrawRange(0, 0);
  }
  function update(p: Walker, beach: boolean, dt: number) {
    time.value += dt;
    const step = p?.step;
    if (!dt || !step) return time.value < fading;
    const { x, z, yaw } = step;
    const powder = snowCover(x, z);
    let kind = 0;
    if (step.depth > 0.002) {
      step.ground = 'water';
      p.wetSoles = 1;
    } else if (powder > 0.1 || (!beach && surface.value.z > 0.25)) {
      step.ground = 'snow';
      // The alpine snowpack already deforms and shades the actual boot.
      if (powder <= 0.1) kind = 2;
    } else if (beach) {
      step.ground = 'sand';
      kind = 1;
    } else if (p.wetSoles > 0.09) {
      kind = -p.wetSoles;
      p.wetSoles *= 0.66;
      fading = time.value + 8;
    }
    if (!kind) return time.value < fading;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    for (let j = 0; j <= 6; j++) {
      for (let i = 0; i <= 4; i++) {
        const u = (i - 2) * 0.053, v = (j - 3) * 0.05;
        const X = x + c * u + s * v, Z = z - s * u + c * v;
        const k = cursor * 35 + j * 5 + i;
        position.setXYZ(k, X, height(X, Z) + 0.009, Z);
        stamp.setXYZW(k, u, v, time.value, kind);
      }
    }
    count = Math.min(capacity, count + 1);
    cursor = (cursor + 1) % capacity;
    mesh.geometry.setDrawRange(0, count * 4 * 6 * 6);
    position.needsUpdate = stamp.needsUpdate = true;
    return time.value < fading;
  }
  return { reset, update };
}
