import * as T from 'three';
import type { Obstacle } from '../shared/motion.ts';

type Margin<Item> = number | ((item: Item, lo: number) => number);

// Bin whole objects by their world-space extent, not their origin. Batched
// trunks and instanced flowers often have an origin of (0, 0, 0).
const step = 12;
function index<Item>(
  items: readonly Item[],
  bounds: (item: Item) => [number, number],
  margin: Margin<Item>,
) {
  const cells = new Map<number, Item[]>();
  for (const item of items) {
    const [lo, hi] = bounds(item);
    if (!Number.isFinite(lo) || !Number.isFinite(hi)) continue;
    const radius = typeof margin === 'function' ? margin(item, lo) : margin;
    for (let k = Math.floor((lo - radius) / step); k <= Math.floor((hi + radius) / step); k++) {
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k).push(item);
    }
  }
  const empty: Item[] = [];
  return (z: number) => cells.get(Math.floor(z / step)) ?? empty;
}

export function obstacleIndex(obstacles: readonly Obstacle[]) {
  // Camera arm, bumper, and one physics tick all fit inside this margin.
  return index(obstacles, (o) => [o.z - o.r, o.z + o.r], 16);
}

export function sceneryIndex(root: T.Object3D, reach: Margin<T.Object3D>) {
  const bounds = new T.Box3();
  root.updateMatrixWorld(true);
  const nearby = index(
    root.children,
    (object) => {
      bounds.setFromObject(object);
      return [bounds.min.z, bounds.max.z];
    },
    reach,
  );
  // Remove distant objects from the render tree, including shadow and mirror
  // passes. Keep authored transforms for a return trip.
  root.clear();
  const retiring = new Set<{ dispose(): void }>();
  let current: T.Object3D[] = [],
    last = Infinity;
  function update(z: number, transferred = false) {
    const next = nearby(z);
    // Disposing the entire treehouse in one tick can stall the graphics
    // driver. Drain a few buffers per frame, cancelling on a quick reversal.
    // A live jump should retire the old scenery over subsequent frames.
    const cut = !transferred && Math.abs(last - z) > 1;
    last = z;
    if (!cut) {
      let budget = 3;
      for (const resource of retiring) {
        resource.dispose();
        retiring.delete(resource);
        if (!--budget) break;
      }
    }
    if (current === next) return;
    // Free unique vertex and instance buffers when leaving a sector. Keep
    // shared materials, textures and the geometry of still-visible instances.
    for (const object of current) {
      if (next.includes(object)) continue;
      object.removeFromParent();
      object.traverse((o) => {
        if (o instanceof T.InstancedMesh) retiring.add(o);
        if ('geometry' in o && o.geometry instanceof T.BufferGeometry) retiring.add(o.geometry);
      });
    }
    for (const object of next) {
      object.traverse((o) => {
        if (o instanceof T.InstancedMesh) retiring.delete(o);
        if ('geometry' in o && o.geometry instanceof T.BufferGeometry) retiring.delete(o.geometry);
      });
      if (!object.parent) root.add(object);
    }
    if (cut) {
      for (const resource of retiring) resource.dispose();
      retiring.clear();
    }
    current = next;
  }
  // Portal views may need a different set of tiles. Borrow missing
  // objects without evicting or disposing anything in the main view.
  update.borrow = (z: number) => {
    const added = nearby(z).filter((o) => !o.parent);
    for (const o of added) root.add(o);
    return () => {
      for (const o of added) o.removeFromParent();
    };
  };
  return update;
}
