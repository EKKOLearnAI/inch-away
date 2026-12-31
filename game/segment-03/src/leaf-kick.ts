import * as T from 'three';
import { height } from '../../segment-02/src/ground.ts';

// Keep the actual grounded leaf, its colour and its instance slot. A tyre
// can move it off the line of travel once; no second copy under the wheel.
export function looseLeaves() {
  type Leaf = {
    mesh: T.InstancedMesh; index: number; x: number; y: number; z: number;
    w: number; h: number; yaw: number; age?: number; vx?: number; vz?: number; lift?: number;
  };
  const rows = new Map<number, Leaf[]>();
  const flying = new Set<Leaf>();
  const moved = new Set<Leaf>();
  const dirty = new Set<T.InstancedMesh>();
  const pose = new T.Object3D();
  let previous;
  function register(mesh, items) {
    for (const [index, [x, y, z, w, h, yaw]] of items.entries()) {
      if (z < -1354) continue;
      const row = Math.floor(z);
      if (!rows.has(row)) rows.set(row, []);
      rows.get(row).push({ mesh, index, x, y, z, w, h, yaw });
    }
  }
  function place(leaf, x, y, z, roll, spin) {
    pose.position.set(x, y, z);
    pose.rotation.set(roll, leaf.yaw + spin, 0, 'YXZ');
    pose.scale.set(leaf.w, leaf.h, leaf.w);
    pose.updateMatrix();
    leaf.mesh.setMatrixAt(leaf.index, pose.matrix);
    dirty.add(leaf.mesh);
  }
  function update(car, ride, dt) {
    if (!previous && !moved.size && (!ride || ride.z >= -1240)) return;
    // Dismounting changes the observer, not the location of the parked
    // vehicle. Only a real cut should restore the original leaf positions.
    if (!ride || !previous || Math.hypot(previous.x - car.position.x, previous.z - car.position.z) > 1) {
      for (const l of moved) place(l, l.x, l.y, l.z, 0, 0);
      moved.clear();
      flying.clear();
    } else if (dt && ride.z < -1246 && (ride.step || (!('stride' in ride) && Math.abs(ride.speed) > 0.36))) {
      const boot = ride.step;
      for (const [i, w] of (boot ? [boot] : car.contacts).entries()) {
        const a = boot
          ? { x: w.x + Math.sin(w.yaw) * 0.23, z: w.z + Math.cos(w.yaw) * 0.23 }
          : previous.contacts[i],
          dx = w.x - a.x,
          dz = w.z - a.z;
        const length = Math.hypot(dx, dz);
        if (length < 0.001) continue;
        for (let j = Math.floor(w.z) - 1; j <= Math.floor(w.z) + 1; j++) {
          for (const leaf of rows.get(j) ?? []) {
            if (moved.has(leaf)) continue;
            const t = Math.max(
              0,
              Math.min(1, ((leaf.x - a.x) * dx + (leaf.z - a.z) * dz) / (length * length)),
            );
            if (Math.hypot(leaf.x - a.x - dx * t, leaf.z - a.z - dz * t) > 0.195) continue;
            const push = boot ? Math.min(0.56, boot.speed * 0.43) : Math.min(1, length / dt / 4.6);
            const forward = boot ? 1.36 : -0.64;
            leaf.vx = push * (w.side * Math.cos(ride.yaw) * 1.48 + (dx / length) * forward);
            leaf.vz = push * (-w.side * Math.sin(ride.yaw) * 1.48 + (dz / length) * forward);
            leaf.lift = (1.6 + 0.83 * leaf.w) * Math.sqrt(push);
            leaf.age = 0;
            flying.add(leaf);
            moved.add(leaf);
          }
        }
      }
    }
    for (const l of flying) {
      l.age += dt;
      const t = l.age;
      const flight = (1 - Math.exp(-1.6 * t)) / 1.6;
      const x = l.x + l.vx * flight,
        z = l.z + l.vz * flight;
      const floor = height(x, z) + 0.004;
      const y = l.y + t * (l.lift - 4.905 * t);
      const landed = y <= floor && t > 0.04;
      place(l, x, Math.max(y, floor), z, landed ? 0 : Math.sin(14 * t) * 1.24, t * 7.2);
      if (landed) flying.delete(l);
    }
    if (ride && ride.z < -1240) {
      previous ??= { contacts: car.contacts.map(() => ({})) };
      previous.x = car.position.x;
      previous.z = car.position.z;
      car.contacts.forEach(({ x, z }, i) => Object.assign(previous.contacts[i], { x, z }));
    } else previous = null;
    for (const mesh of dirty) mesh.instanceMatrix.needsUpdate = true;
    dirty.clear();
  }
  return { register, update };
}
