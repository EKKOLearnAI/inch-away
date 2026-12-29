import { geometry, vec, col, TAU } from '../../shared/lib.ts';

// Indexed strips. Closed rings share vertices at the seam so the pearl
// highlight can travel all the way around a whorl without a hard line.
export class Surface {
  points = [];
  colors = [];
  faces = [];
  grid(rows, cols, point, closed = true) {
    const n = cols + Number(!closed),
      base = this.points.length / 3;
    for (let i = 0; i <= rows; i++)
      for (let j = 0; j < n; j++) {
        const [p, c, k = 1] = point(i / rows, j / cols);
        this.points.push(p.x, p.y, p.z);
        this.colors.push(c.r * k, c.g * k, c.b * k);
        if (i && j < cols) {
          const a = base + (i - 1) * n + j,
            b = base + (i - 1) * n + ((j + 1) % n);
          this.faces.push(a, b, a + n, a + n, b, b + n);
        }
      }
  }
  oval(center, size, color, n = 10, rotation = 0) {
    const c = col(color),
      [x, y, z] = size;
    this.grid(Math.ceil(n * 0.62), n, (v, u) => {
      const t = (v - 0.5) * Math.PI,
        a = u * TAU,
        r = Math.cos(t);
      const p = vec(x * r * Math.cos(a), y * Math.sin(t), z * r * Math.sin(a));
      if (rotation) p.applyAxisAngle(vec(0, 0, 1), rotation);
      return [p.add(center), c, 0.77 + 0.26 * v];
    });
  }
  stem(start, end, r, tip, color, n = 7) {
    const c = col(color),
      d = end.clone().sub(start).normalize();
    const w = vec()
        .crossVectors(d, Math.abs(d.y) < 0.9 ? vec(0, 1, 0) : vec(0, 0, 1))
        .normalize(),
      h = vec().crossVectors(d, w);
    this.grid(1, n, (t, u) => {
      const a = u * TAU,
        m = t ? tip : r;
      return [
        start
          .clone()
          .lerp(end, t)
          .addScaledVector(w, m * Math.cos(a))
          .addScaledVector(h, m * Math.sin(a)),
        c,
      ];
    });
  }
  finish() {
    return geometry(this.points, this.faces, this.colors);
  }
}
