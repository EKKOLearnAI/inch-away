import * as T from 'three';
import { canvasMap, col, geometry, rand, setSeed, TAU, vec } from '../../shared/lib.ts';

const { sin, cos, sqrt } = Math;

// Six sprays of paired leaves, with the upper leaflets catching more light.
// Cutout edges leave gaps between twigs when looking up through the crown.
export function broadleafMaterial() {
  setSeed(26310);
  const map = canvasMap(768, 512, (ctx) => {
    for (let k = 0; k < 6; k++) {
      ctx.save();
      ctx.translate(128 + (k % 3) * 256, 128 + Math.floor(k / 3) * 256);
      // A main leader with five crooked side twigs, transparent sky gaps
      // and hanging tips. Vary the spread, taper and lean per atlas tile.
      const lobes = [];
      const twig = (x, y, dx, dy, n) => {
        const bend = rand(-12, 13);
        ctx.strokeStyle = '#786441';
        ctx.lineWidth = 1.45;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + 0.44 * dx + bend, y + dy * 0.65, x + dx, y + dy);
        ctx.stroke();
        for (let j = 0; j < n; j++) {
          const t = (j + 0.32) / n;
          lobes.push({
            x: x + dx * t + bend * 2 * t * (1 - t),
            y: y + dy * t * (1.3 - 0.3 * t),
            shade: rand(-27, 24) - 0.41 * (y + dy * t),
            size: rand(0.63, 1.15),
          });
        }
      };
      const lean = rand(-32, 31);
      twig(0, 83, lean, -161, 8);
      for (let j = 0; j < 7; j++) {
        const sign = j % 2 ? -1 : 1,
          t = j / 8;
        const reach = rand(67, 97) * (1 - (k % 2 ? 0.61 : 0.11) * t);
        twig(lean * t, 68 - 128 * t, sign * reach, rand(-67, -12) + 15 * sin(k), 5);
      }
      for (const { x, y, shade, size } of lobes.sort((a, b) => a.shade - b.shade)) {
        for (let j = 0; j < 19; j++) {
          const a = j * 2.4 + k,
            r = 21 * sqrt(1 - j / 19) * size;
          const l = rand(6, 16) * size,
            w = l * rand(0.19, 0.47);
          const v = Math.min(255, 167 + shade + j * 1.72 + rand(-47, 38));
          ctx.save();
          ctx.translate(x + cos(a) * r, y + sin(a) * r);
          ctx.rotate(a + rand(-0.64, 0.64));
          ctx.fillStyle = `rgb(${v * (0.82 + v * 0.00087)},${v},${v * (1.27 - v * 0.00165)})`;
          ctx.beginPath();
          ctx.moveTo(-l, 0);
          ctx.bezierCurveTo(-w, -1.23 * w, w, -w, l, 0);
          ctx.bezierCurveTo(w, w, -w, 1.14 * w, -l, 0);
          ctx.fill();
          ctx.restore();
        }
      }
      ctx.restore();
    }
  });
  const material = new T.MeshLambertMaterial({
    map,
    vertexColors: true,
    side: T.DoubleSide,
    alphaTest: 0.48,
  });
  // The normal follows the volume of the crown on both sides of a leaf spray.
  material.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      `
      #include <normal_fragment_begin>
      normal *= faceDirection;
    `,
    );
  };
  return material;
}

// Staggered forks support overlapping lobes. Each curved leaf spray faces
// out from its own branch and stays fixed when the camera orbits the island.
export function grove(wood, detailed) {
  const points = [],
    colors = [],
    normals = [],
    faces = [],
    uv = [];
  function spray(p, a, tilt, w, h, c, shade) {
    const first = points.length / 3,
      tile = Math.floor(rand(0, 6)),
      twist = rand(-0.64, 0.61),
      ca = cos(a),
      sa = sin(a),
      ct = cos(tilt),
      st = sin(tilt);
    for (const [x, y] of [
      [0, 0],
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      const u = (cos(twist) * x - sin(twist) * y) * w;
      const v = (sin(twist) * x + cos(twist) * y) * h;
      const bulge = x === 0 ? w * 0.12 : 0;
      const radial = bulge * ct - v * st;
      points.push(p.x + ca * u + sa * radial, p.y + v * ct + bulge * st, p.z - sa * u + ca * radial);
      const n = vec(sa * ct + ca * x * 0.56, st + 0.58 + y * 0.54, ca * ct - sa * x * 0.56).normalize();
      normals.push(n.x, n.y, n.z);
      const f = shade * (1 + 0.34 * y);
      colors.push(c.r * f, c.g * f, c.b * f * 1.32 + 0.018);
      uv.push(((tile % 3) + 0.5 + x * 0.49) / 3, (Math.floor(tile / 3) + 0.5 + y * 0.49) / 2);
    }
    for (let j = 0; j < 4; j++) faces.push(first, first + j + 1, first + ((j + 1) % 4) + 1);
  }
  function tree(p, r, c, shrub) {
    // A leaning leader and staggered lateral limbs. Heights and extensions
    // are deliberately independent so the tips do not form a round envelope.
    const wind = rand(0.16, 0.62),
      h = r * (shrub ? 0.62 : rand(1.63, 2.82));
    const tall = rand() < 0.32;
    const top = p.clone().add(vec(r * wind, h, rand(-0.45, 0.39) * r));
    const fork = p
      .clone()
      .lerp(top, 0.36)
      .add(vec(-r * 0.11, 0, r * 0.08));
    const bark = 0x62493b;
    if (detailed) {
      wood.stem(p.clone().add(vec(0, -r * 0.54, 0)), fork, r * 0.069, r * 0.049, bark, 5);
      wood.stem(fork, top, r * 0.051, r * 0.012, bark, 4);
    }
    const count = detailed ? (shrub ? 4 : 6) : 4;
    const start = rand(0, TAU);
    for (let j = 0; j < count; j++) {
      const a = start + 2.4 * j + rand(-0.56, 0.56),
        t = (j + rand(0.07, 0.94)) / count;
      const d = r * rand(0.44, 1.13) * (tall ? 0.63 : 1.14) * (shrub ? 0.85 : 1);
      const pivot = fork.clone().lerp(top, t * 0.91);
      const end = pivot.clone().add(vec(sin(a) * d + wind * r * 0.35, r * rand(0.07, 0.42), cos(a) * d));
      const length = r * rand(0.67, 1.18) * (tall ? 0.84 : 1.14);
      if (detailed && !shrub) wood.stem(pivot, end, 0.029 * r, 0.009 * r, bark, 4);
      const shade = 0.63 + 0.91 * t;
      // Each fan has a horizontal branch and one upward pointing fork.
      spray(end, a + 1.51, rand(-0.21, 0.52), length, length * rand(0.42, 0.69), c, shade);
      const tip = end.clone().add(vec(0.37 * d * sin(a), r * rand(0.16, 0.56), 0.37 * d * cos(a)));
      spray(
        tip,
        a + rand(-1.34, 1.34),
        rand(0.23, 0.98),
        r * rand(0.41, 0.79),
        r * rand(0.34, tall ? 0.92 : 0.73),
        c,
        shade * 1.17,
      );
    }
    spray(top, start, 0.32, r * 0.64, r * (tall ? 1.14 : 0.78), c, 1.38);
  }
  function finish() {
    const g = geometry(points, faces, colors, uv);
    g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
    return g;
  }
  return { tree, finish };
}
