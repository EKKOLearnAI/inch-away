import type { BufferGeometry, Mesh } from 'three';

type Build = Generator<void, BufferGeometry>;
interface Tile {
  mesh: Mesh;
  center: number;
  distant: BufferGeometry;
  build: () => Build;
  work?: Build | null;
}

// The camera can turn around at any point. Prepare detail on both sides and
// use a wider eviction radius so reversing near a boundary does not thrash.
export function terrainWindow() {
  const tiles = new Map<number, Tile>();
  const active = new Set<Tile>();
  function register(mesh: Mesh, center: number, build: () => Build) {
    tiles.set(center, { mesh, center, build, distant: mesh.geometry });
  }

  function advance(tile: Tile) {
    tile.work ??= tile.build();
    const part = tile.work.next();
    if (part.done) {
      tile.mesh.geometry = part.value;
      tile.work = null;
    }
    return part.done;
  }

  let last = Infinity;
  let streaming = false;
  function select() {
    // The low-resolution road is always present. On a menu jump fill the
    // visible rows nearest the new car first, without blocking the click.
    streaming = true;
  }
  function update(z: number, gate?: { target: { z: number } }, transferred = false) {
    // At a portal, divide the same twelve-tile budget between the two
    // banks of the road. The far bank becomes the near one on crossing.
    const landing = gate?.target.z;
    const keep = gate ? 78 : 116;
    const cut = !transferred && Math.abs(z - last) > 1;
    last = z;
    for (const tile of active) {
      if (Math.abs(tile.center - z) <= keep || (gate && Math.abs(tile.center - landing) <= 39)) continue;
      if (tile.mesh.geometry !== tile.distant) tile.mesh.geometry.dispose();
      tile.mesh.geometry = tile.distant;
      tile.work = null;
      active.delete(tile);
    }
    // Centres are 20 units apart. Walking a fixed neighbourhood avoids
    // scanning the full route every frame, even on a long extension.
    const first = tiles.keys().next().value;
    if (first === undefined) return false;
    let pending: Tile | undefined,
      closest = Infinity;
    function prepare(center: number, reach: number, remote: boolean) {
      const middle = first + Math.round((center - first) / 20) * 20;
      const extent = Math.ceil(reach / 20);
      for (let i = -extent; i <= extent; i++) {
        const tile = tiles.get(middle + i * 20);
        if (!tile || tile.mesh.geometry !== tile.distant) continue;
        const distance = Math.abs(center - tile.center);
        if (distance > reach) continue;
        active.add(tile);
        if (!streaming && !remote && distance <= (cut ? 72 : 32)) {
          // Only explicit restarts and camera cuts fill the wider area at once.
          while (!advance(tile)) {}
        } else if (distance + (remote ? 32 : 0) < closest) {
          closest = distance + (remote ? 32 : 0);
          pending = tile;
        }
      }
    }
    prepare(z, gate ? 72 : 92, false);
    if (gate) prepare(landing, 39, true);
    // Use a short time slice even if a direct link starts close to the gate.
    if (pending) {
      if (!gate && !streaming) advance(pending);
      else {
        const deadline = performance.now() + (streaming ? 4 : 2.5);
        while (!advance(pending) && performance.now() < deadline) {}
      }
    } else streaming = false;
    return streaming;
  }
  return { register, select, update, active };
}
