import { vec, clamp, smooth } from '../../shared/lib.js';

// The first part of a bough and the trunk contribute to one distance
// field. Surface nets give a single ring of shared vertices through a fork.
// Only prototypes and the eight arches need a field, never individual trees.
export function skin(timber, spines, step) {
  const lo = vec(Infinity, Infinity, Infinity),
    hi = lo.clone().negate();
  for (const spine of spines)
    for (const { center, r } of spine) {
      const pad = r * 1.21 + step * 3;
      lo.min(center.clone().addScalar(-pad));
      hi.max(center.clone().addScalar(pad));
    }
  const dim = hi
    .clone()
    .sub(lo)
    .multiplyScalar(1 / step)
    .ceil()
    .addScalar(1);
  const nx = dim.x,
    plane = nx * dim.y,
    size = plane * dim.z;
  const field = new Float32Array(size).fill(10);
  const cross = new Float32Array(size),
    along = new Float32Array(size),
    depth = new Float32Array(size);
  const local = new Float32Array(size).fill(10),
    radial = new Float32Array(size),
    side = new Float32Array(size),
    travel = new Float32Array(size);
  const touched = [];
  const grid = (p) =>
    p
      .clone()
      .sub(lo)
      .multiplyScalar(1 / step);
  for (const [branch, spine] of spines.entries()) {
    // Min within a spine, smooth min only between spines. Closely spaced
    // samples must never accumulate into beads on a straight section.
    for (let j = 1; j < spine.length; j++) {
      const a = spine[j - 1],
        b = spine[j];
      const delta = b.center.clone().sub(a.center),
        len = delta.length();
      if (len < 1e-6) continue;
      const inv = 1 / (len * len);
      const pad = Math.max(a.r, b.r) * 1.18 + 0.57 + step;
      const l = grid(a.center.clone().min(b.center).addScalar(-pad)).floor().max(vec());
      const h = grid(a.center.clone().max(b.center).addScalar(pad)).ceil().min(dim.clone().addScalar(-1));
      const dx = b.u.clone().sub(a.u),
        dy = b.v.clone().sub(a.v);
      for (let z = l.z; z <= h.z; z++)
        for (let y = l.y; y <= h.y; y++) {
          const py = lo.y + y * step - a.center.y,
            pz = lo.z + z * step - a.center.z;
          const row = z * plane + y * nx;
          for (let x = l.x; x <= h.x; x++) {
            const px = lo.x + x * step - a.center.x,
              k = row + x;
            const t = clamp((px * delta.x + py * delta.y + pz * delta.z) * inv);
            const vx = px - t * delta.x,
              vy = py - t * delta.y,
              vz = pz - t * delta.z;
            const r = a.r + (b.r - a.r) * t;
            const d = Math.sqrt(vx * vx + vy * vy + vz * vz) - r;
            if (d >= local[k] || d > 0.76 + step) continue;
            if (local[k] === 10) touched.push(k);
            local[k] = d;
            radial[k] = (a.u.x + dx.x * t) * vx + (a.u.y + dx.y * t) * vy + (a.u.z + dx.z * t) * vz;
            side[k] = (a.v.x + dy.x * t) * vx + (a.v.y + dy.y * t) * vy + (a.v.z + dy.z * t) * vz;
            travel[k] = a.distance + len * t;
          }
        }
    }
    for (const k of touched) {
      const x = radial[k],
        y = side[k],
        length = travel[k],
        r = Math.sqrt(x * x + y * y);
      const a = Math.atan2(y, x) + 0.147 * length + 0.11 * Math.sin(length * 1.19 + branch);
      const flute =
        0.51 * Math.sin(5 * a + 0.34 * length) +
        0.34 * Math.cos(8 * a - 0.66 * length) +
        0.22 * Math.sin(13 * a + length);
      const d = local[k] - flute * Math.min(0.238, 0.17 * r);
      const smoothWidth = spine[0].r > 1 ? 1.17 : 0.71;
      const blend = clamp(0.5 + (0.5 * (field[k] - d)) / smoothWidth);
      field[k] += (d - field[k]) * blend - smoothWidth * blend * (1 - blend);
      // Carry the cross-section through the bend. Wood fibres merge
      // gradually, without an angular UV cut along the back of a tree.
      const twist = 0.118 * length + 0.067 * Math.sin(0.79 * length);
      const cs = Math.cos(twist),
        sn = Math.sin(twist);
      cross[k] += (x * cs - y * sn - cross[k]) * blend;
      depth[k] += (x * sn + y * cs - depth[k]) * blend;
      along[k] += (length - along[k]) * blend;
      local[k] = 10;
    }
    touched.length = 0;
  }
  const pos = timber.points,
    faces = timber.faces,
    uv = timber.uv;
  const first = pos.length / 3,
    start = faces.length;
  const index = new Int32Array(size);
  const steps = [1, nx, plane],
    corners = [0, 1, nx, 1 + nx, plane, plane + 1, plane + nx, plane + nx + 1];
  const edges = [];
  for (let i = 0; i < 8; i++) for (const axis of [1, 2, 4]) if (!(i & axis)) edges.push([i, i + axis]);
  for (let z = 0; z < dim.z - 1; z++)
    for (let y = 0; y < dim.y - 1; y++)
      for (let x = 0; x < nx - 1; x++) {
        const k = x + nx * y + plane * z;
        const inside = field[k] < 0;
        let i = 1;
        while (i < 8 && field[k + corners[i]] < 0 === inside) i++;
        if (i === 8) continue;
        let sx = 0,
          sy = 0,
          sz = 0,
          u = 0,
          v = 0,
          h = 0,
          count = 0;
        for (const [a, b] of edges) {
          const j = k + corners[a],
            l = k + corners[b];
          const f = field[j],
            g = field[l];
          if (f < 0 === g < 0) continue;
          const t = f / (f - g);
          sx += (a & 1) + t * ((b & 1) - (a & 1));
          sy += ((a >> 1) & 1) + t * (((b >> 1) & 1) - ((a >> 1) & 1));
          sz += (a >> 2) + t * ((b >> 2) - (a >> 2));
          u += cross[j] + t * (cross[l] - cross[j]);
          v += depth[j] + t * (depth[l] - depth[j]);
          h += along[j] + t * (along[l] - along[j]);
          count++;
        }
        const vertex = pos.length / 3;
        index[k] = vertex;
        pos.push(
          lo.x + (x + sx / count) * step,
          lo.y + (y + sy / count) * step,
          lo.z + (z + sz / count) * step,
        );
        uv.push(u / count, v / count);
        timber.fibres[vertex] = h / count + 4;
        const shade = 0.52 + 0.23 * smooth(0.42, 1.49, Math.hypot(u, v) / count);
        timber.colors.push(shade, shade * 0.81, shade * 0.61);
        for (let axis = 0; axis < 3; axis++) {
          if (field[k + steps[axis]] < 0 === inside) continue;
          const j = steps[(axis + 1) % 3],
            l = steps[(axis + 2) % 3];
          const a = index[k - j],
            b = index[k - j - l],
            c = index[k - l];
          if (inside) faces.push(vertex, a, b, vertex, b, c);
          else faces.push(vertex, c, b, vertex, b, a);
        }
      }
  // Relax just the fibre coordinates over the shared surface. This
  // removes sharp changes of tangent at the inside of a tight bend
  // without shrinking the silhouette or moving any ground contacts.
  const n = pos.length / 3 - first,
    average = new Float32Array(n * 3),
    weight = new Uint16Array(n);
  for (let pass = 0; pass < 3; pass++) {
    average.fill(0);
    weight.fill(0);
    for (let i = start; i < faces.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        const a = faces[i + k] - first,
          b = faces[i + ((k + 1) % 3)];
        weight[a]++;
        average[3 * a] += uv[2 * b];
        average[3 * a + 1] += uv[2 * b + 1];
        average[3 * a + 2] += timber.fibres[b];
      }
    }
    for (let i = 0; i < n; i++) {
      if (!weight[i]) continue;
      const j = i + first;
      uv[2 * j] += 0.54 * (average[3 * i] / weight[i] - uv[2 * j]);
      uv[2 * j + 1] += 0.54 * (average[3 * i + 1] / weight[i] - uv[2 * j + 1]);
      timber.fibres[j] += 0.54 * (average[3 * i + 2] / weight[i] - timber.fibres[j]);
    }
  }
}
