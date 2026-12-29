import * as T from 'three';
import { geometry, mesh } from './lib.js';

// The road is a strip of triangles following the lane. Interpolate the bed on
// its actual diagonals, including the longer, coarser cells in the mountains.
// Subdivision adds vertices for wakes without lifting the shoreline off the bed.
export function puddleGrid(
  scene,
  material,
  { lane, height, waterHeight },
  { z0, rows, dz, dx, halfCols, subdivisions = 1, snow = 0, flow = 0 },
) {
  const positions = [],
    film = [],
    indices = [];
  const width = 2 * halfCols * subdivisions + 1;
  const bedRow = (z) => {
    const x = lane(z);
    const step = typeof dx === 'function' ? dx(z) : dx;
    const bed = Array.from({ length: 2 * halfCols + 1 }, (_, k) => height(x + (k - halfCols) * step, z));
    return { x, step, bed };
  };
  let a = bedRow(z0);
  for (let row = 0; row < rows; row++) {
    const b = bedRow(z0 + (row + 1) * dz);
    for (let j = row ? 1 : 0; j <= subdivisions; j++) {
      const v = j / subdivisions;
      const z = z0 + (row + v) * dz;
      for (let i = 0; i < width; i++) {
        const col = i / subdivisions;
        const k = Math.min(2 * halfCols - 1, Math.floor(col));
        const u = col - k;
        // The mountain road widens on diagonals. Use the same triangle
        // weights for x and bed height when adjacent row widths differ.
        const leftX = a.x + (k - halfCols) * a.step;
        const rightX = b.x + (k - halfCols) * b.step;
        const x = leftX + v * (rightX - leftX) + Math.min(u, v) * b.step + Math.max(0, u - v) * a.step;
        const bed =
          u < v
            ? (1 - v) * a.bed[k] + (v - u) * b.bed[k] + u * b.bed[k + 1]
            : (1 - u) * a.bed[k] + (u - v) * a.bed[k + 1] + v * b.bed[k + 1];
        const y = waterHeight(x, z, bed);
        const n = positions.length / 3;
        positions.push(x, y, z);
        film.push(y - bed, snow, flow);
        if (!i || n < width) continue;
        const left = n - width - 1;
        if (film[3 * left] > 0 || film[3 * (n - 1)] > 0 || film[3 * n] > 0) indices.push(left, n - 1, n);
        if (film[3 * left] > 0 || film[3 * n] > 0 || film[3 * (left + 1)] > 0)
          indices.push(left, n, left + 1);
      }
    }
    a = b;
  }
  if (!indices.length) return;
  const g = geometry(positions, indices);
  g.setAttribute('film', new T.Float32BufferAttribute(film, 3));
  g.computeBoundingSphere();
  const patch = mesh(scene, g, material, 0, 0, 0, false);
  patch.name = snow ? 'Snowmelt ford' : 'Rainwater';
  patch.layers.set(3); // Omit from the car’s environment probe and other mirrors.
  patch.renderOrder = -1;
}
