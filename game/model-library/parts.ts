import { Group, Matrix4, Vector3 } from 'three';
import { registry } from './registry.js';

// A root works both in an ordinary scene and as a child of batch().
export function modelRoot(id: keyof typeof registry, variant = '') {
  const root = new Group();
  root.name = registry[id].name;
  root.userData = { modelId: id, modelPart: root.name, variant };
  return root;
}

// Optional capture during world construction. Standalone games and frame
// exports never retain pre-batch geometries or model review data.
let collecting = false;
export const modelParts = new WeakMap();
export function collectParts(enabled) {
  collecting = enabled;
}

export function rememberParts(owner, name, build, separate = false) {
  if (!collecting) return;
  modelParts.set(owner, { name, parts: build(), separate });
}

// Preserve subassemblies before batch() collapses their materials.
export function rememberBatch(root) {
  if (!collecting) return;
  for (const child of root.children) {
    const name = child.userData.modelPart;
    if (!name) continue;
    rememberParts(
      child,
      name,
      () => {
        const local = child.matrixWorld.clone().invert();
        const parts = [];
        child.traverse((o) => {
          if (o.isMesh)
            parts.push({
              geometry: o.geometry,
              material: o.material,
              matrix: new Matrix4().multiplyMatrices(local, o.matrixWorld),
            });
        });
        return parts;
      },
      child.userData.variants,
    );
  }
}

// Reunite the timber and the lanterns that are drawn in separate batches.
// The input rows use the same orientation and scale as grove().
export function rememberTree(land, wood, bark, oaks, trunk, canopy, crowns, lamps, bells) {
  if (!collecting) return;
  const parts: { geometry: import('three').BufferGeometry; material: import('three').Material; matrix: Matrix4; name: string; color?: import('three').Color }[] = [{ geometry: wood.build(), material: bark, matrix: new Matrix4(), name: '挂灯枝' }];
  function include(name, geometry, material, rows) {
    for (const [x, y, z, w, h, angle, color] of rows) {
      const matrix = new Matrix4()
        .makeRotationY(angle)
        .scale(new Vector3(w, h, w))
        .setPosition(x, y, z);
      parts.push({ name, geometry, material, matrix, color });
    }
  }
  include('连根主干', oaks[2].full, bark, [trunk]);
  include('树冠', canopy[0], canopy[1], crowns);
  include('铃兰灯', lamps[0], lamps[1], bells);
  rememberParts(land, '千灯古树', () => parts, true);
}
