// Timber, plaster and fired tiles for the two roadside landmarks.
// The decorative grain has its own seed, independent of the driving world's layout.
import * as T from 'three';
import { PI, mat, group, mesh, geometry, box, ball, cyl, ring, rod, canvasMap } from './lib.ts';

function paintedMap(draw) {
  let seed = 803;
  const random = () => (seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296;
  const t = canvasMap(512, 512, (c) => draw(c, random));
  t.wrapS = t.wrapT = T.RepeatWrapping;
  return t;
}

function shingles(blue) {
  const map = paintedMap((c, rand) => {
    const colors = blue
      ? ['#29586b', '#347583', '#41668b', '#264868', '#328892']
      : ['#b1312a', '#d34c2d', '#ab3727', '#e05b38', '#a72924'];
    c.fillStyle = colors[0];
    c.fillRect(0, 0, 512, 512);
    for (let j = 0; j < 8; j++) {
      for (let i = 0; i < 6; i++) {
        const color = colors[Math.floor(rand() * colors.length)];
        const w = 512 / 6,
          x = w * (i + (j % 2) * 0.5),
          y = j * 64;
        for (const left of [x, x - 512]) {
          c.save();
          c.translate(left, y);
          c.fillStyle = color;
          c.fillRect(0, 0, w, 64);
          const wash = c.createLinearGradient(0, 0, 0, 64);
          wash.addColorStop(0, '#250c29a6');
          wash.addColorStop(0.44, '#37143714');
          wash.addColorStop(0.9, '#ffd89228');
          wash.addColorStop(1, '#ffe6aa82');
          c.fillStyle = wash;
          c.fillRect(0, 0, w, 64);
          c.fillStyle = '#361a2b8c';
          c.fillRect(0, 0, 3, 64);
          c.beginPath();
          c.moveTo(0, 52);
          c.lineTo(10, 64);
          c.lineTo(-7, 64);
          c.closePath();
          c.fill();
          c.restore();
        }
      }
    }
    for (let i = 0; i < 4600; i++) {
      c.fillStyle = i % 2 ? '#ffdfb112' : '#29122a10';
      c.fillRect(rand() * 512, rand() * 512, rand() * 6, rand() * 19);
    }
  });
  return mat(0xffffff, 0.76, 0, { map, bumpMap: map, bumpScale: 0.009, side: T.DoubleSide });
}

export function finishes(blue = false) {
  const grain = paintedMap((c, rand) => {
    c.fillStyle = '#dfd1bd';
    c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 1350; i++) {
      c.fillStyle = i % 2 ? '#fff7d226' : '#491d2430';
      c.fillRect(rand() * 512, rand() * 512, rand() * 7, rand() * 120);
    }
  });
  const wood = (color) => mat(color, 0.82, 0, { map: grain });
  return {
    frame: wood(blue ? 0x393153 : 0x612d26),
    oak: wood(blue ? 0x7c4850 : 0xac5833),
    wall: mat(blue ? 0xf4e5cb : 0xffdd9e, 0.95),
    tile: shingles(blue),
    paint: mat(blue ? 0x164069 : 0x0d5858, 0.64),
    trim: mat(blue ? 0x28a2a4 : 0xd54326, 0.65),
    gold: mat(0xffb849, 0.44, 0.34),
    pale: mat(0xffe4a6, 0.75),
    stone: mat(blue ? 0x6b7187 : 0x977568, 0.94),
    shade: mat(0x312339, 0.92),
    glass: mat(0xffb24c, 0.31, 0.05, { emissive: 0xff982c, emissiveIntensity: 1.6 }),
    leaf: mat(0x4d873e, 0.93),
    petal: mat(blue ? 0x7690ff : 0xff5671, 0.77),
  };
}

// Cut silhouettes in the plane of the facade, measured to the visible face.
export function panel(p, m, points, z, depth = 0.06) {
  const s = new T.Shape(points.map(([x, y]) => new T.Vector2(x, y)));
  return mesh(p, new T.ExtrudeGeometry(s, { depth, bevelEnabled: false }), m, 0, 0, z - depth);
}

export function beam(p, m, x, y, x1, y1, z, w = 0.1, d = 0.1) {
  const b = box(p, m, (x + x1) / 2, (y + y1) / 2, z, Math.hypot(x1 - x, y1 - y) + 0.012, w, d);
  b.rotation.z = Math.atan2(y1 - y, x1 - x);
  return b;
}

export function disc(p, m, x, y, z, r, d) {
  cyl(p, m, x, y, z, r, d, r, 32).rotation.x = PI / 2;
}

export function star(p, m, x, y, z, r) {
  const pts = [];
  for (let i = 0; i < 8; i++) {
    const t = (i * PI) / 4,
      size = i % 2 ? r * 0.25 : r;
    pts.push([x + Math.cos(t) * size * 0.73, y + Math.sin(t) * size]);
  }
  panel(p, m, pts, z, 0.035);
}

// Two swept roof slopes with stepped courses, edge caps and a carved bargeboard.
export function hall(p, f, width, depth, eave, peak) {
  const span = width + 0.52,
    end = depth + 0.56;
  const h = (t) => eave + (peak - eave) * (1 - t) ** 1.53 + 0.11 * t ** 15;
  const line = [];
  for (let i = 0; i <= 24; i++) {
    const x = width * (i / 12 - 1);
    line.push([x, h(Math.abs(x) / span) - 0.04]);
  }
  panel(p, f.wall, [[-width, -0.12], ...line, [width, -0.12]], depth, depth * 2);
  const rows = 12;
  for (const side of [-1, 1]) {
    const xyz = [],
      uv = [],
      idx = [];
    for (let i = 0; i < rows; i++) {
      const a = i / rows,
        b = (i + 1) / rows;
      for (const [t, lip] of [
        [a, 0],
        [b, 0.065],
        [b, 0],
      ]) {
        for (const sign of [-1, 1]) {
          xyz.push(side * t * span, h(t) + lip, sign * end);
          uv.push((sign * end) / 2.65, (rows - i - Number(t === b)) / 8);
        }
      }
      const k = i * 6;
      for (const j of [k, k + 2]) idx.push(j, j + 1, j + 2, j + 2, j + 1, j + 3);
    }
    mesh(p, geometry(xyz, idx, null, uv), f.tile);
    for (const face of [-1, 1]) {
      const z = face * end;
      for (let j = 0; j < rows; j++) {
        const a = j / rows,
          b = (j + 1) / rows;
        const edge = (m, dy, dz, w, d) =>
          beam(p, m, side * span * a, h(a) + dy, side * span * b, h(b) + dy, z + dz * face, w, d);
        edge(f.frame, -0.09, 0, 0.235, 0.21);
        edge(f.gold, 0.011, 0.112, 0.042, 0.047);
        edge(f.oak, -0.096, 0.11, 0.079, 0.04);
      }
      const x = side * span;
      box(p, f.paint, x, eave + 0.02, z, 0.23, 0.26, 0.26).rotation.z = PI / 4;
      star(p, f.gold, x, eave + 0.02, z + 0.15, 0.15);
    }
    box(p, f.frame, side * span, eave - 0.008, 0, 0.15, 0.24, 2 * end);
    box(p, f.gold, side * (span + 0.08), eave + 0.033, 0, 0.028, 0.047, 2 * end);
    for (const z of [-depth, 0, depth]) {
      box(p, f.frame, side * width, 1.35, z, 0.17, 2.85, 0.17);
      beam(p, f.frame, side * width, 2.15, side * (width + 0.44), eave - 0.06, z, 0.14, 0.14);
    }
    box(p, f.frame, side * width, 0.46, 0, 0.19, 0.16, depth * 2);
  }
  box(p, f.paint, 0, peak + 0.02, 0, 0.26, 0.235, 2 * end + 0.3);
  box(p, f.gold, 0, peak + 0.15, 0, 0.135, 0.04, 2 * end + 0.32);
  for (const z of [-end, end]) {
    cyl(p, f.gold, 0, peak + 0.22, z, 0.08, 0.44, 0.04, 8);
    ball(p, f.gold, 0, peak + 0.43, z, 0.103, 0.16, 0.103, 8);
    star(p, f.gold, 0, peak - 0.12, z + 0.166, 0.24);
  }
  for (const face of [-1, 1]) {
    const wall = group(p, 0, 0, face * depth);
    wall.rotation.y = face === 1 ? 0 : PI;
    for (const y of [0.42, 2.65]) box(wall, f.frame, 0, y, 0.07, 2 * width + 0.18, 0.18, 0.18);
    box(wall, f.oak, 0, 2.52, 0.077, 2 * width, 0.085, 0.12);
    for (const side of [-1, 1]) {
      beam(wall, f.frame, side * (width - 0.12), 2.61, side * 0.05, peak - 0.62, 0.06, 0.145, 0.16);
      beam(wall, f.frame, side * (width - 0.13), 2.55, side * (width - 0.66), 2.12, 0.07, 0.12, 0.13);
      box(wall, f.frame, side * 0.91, 1.36, 0.066, 0.166, 2.76, 0.18);
      box(wall, f.gold, side * 0.91, 2.37, 0.08, 0.2, 0.1, 0.2);
    }
    box(wall, f.frame, 0, (peak + 2.55) / 2, 0.05, 0.17, peak - 2.6, 0.15);
  }
  box(p, f.stone, 0, 0.09, 0, 2 * width + 0.16, 0.52, 2 * depth + 0.17);
  box(p, f.frame, 0, 0.05, 0, 2 * width + 0.21, 0.085, 2 * depth + 0.21);
}

function arch(p, m, r, spring, z, base = 0) {
  const pts = [
    [-r, base],
    [r, base],
  ];
  for (let i = 0; i <= 20; i++) pts.push([r * Math.cos((i * PI) / 20), spring + r * Math.sin((i * PI) / 20)]);
  panel(p, m, pts, z, 0.1);
}
export function windowBay(p, f, x, y, z, scale = 1, flowers = true) {
  const w = group(p, x, y, z);
  w.scale.setScalar(scale);
  arch(w, f.frame, 0.64, 0.94, 0.14, -0.06);
  arch(w, f.oak, 0.565, 0.94, 0.18);
  arch(w, f.glass, 0.483, 0.94, 0.205);
  for (const s of [-1, 1]) {
    box(w, f.frame, s * 0.185, 0.68, 0.231, 0.047, 1.36, 0.05);
    beam(w, f.frame, s * 0.47, 0.85, s * 0.18, 1.18, 0.23, 0.041, 0.045);
    beam(w, f.frame, 0, 1.05, s * 0.18, 0.86, 0.23, 0.042, 0.05);
  }
  for (const h of [0.43, 0.86]) box(w, f.frame, 0, h, 0.239, 1, 0.051, 0.06);
  star(w, f.gold, 0, 1.43, 0.24, 0.126);
  box(w, f.frame, 0, -0.057, 0.146, 1.54, 0.141, 0.41);
  box(w, f.oak, 0, -0.02, 0.365, 1.52, 0.06, 0.05);
  if (flowers) flowerBox(w, f, 0, -0.24, 0.29);
}
export function flowerBox(p, f, x, y, z) {
  const g = group(p, x, y, z);
  box(g, f.paint, 0, 0.12, 0, 1.36, 0.27, 0.33);
  box(g, f.gold, 0, 0.236, 0, 1.42, 0.052, 0.39);
  for (const s of [-1, 1]) box(g, f.frame, s * 0.51, 0.08, 0, 0.07, 0.37, 0.37);
  for (let i = 0; i < 13; i++) {
    const u = (i - 6) * 0.101,
      h = 0.28 + Math.sin(i * 2.81) * 0.062,
      v = Math.cos(4 * i) * 0.136;
    ball(g, f.leaf, u, h, v, 0.144, 0.097, 0.13, 6).rotation.z = i * 0.52;
    ball(g, i % 3 ? f.petal : f.pale, u, h + 0.1, v + 0.03, 0.084, 0.08, 0.075, 6);
    if (i % 3 === 0) ball(g, f.leaf, u, h - 0.126, 0.208, 0.065, 0.135, 0.045, 6).rotation.z = 0.23 * i;
  }
}

export function entrance(p, f, paint) {
  arch(p, f.frame, 0.826, 1.57, 0.16);
  arch(p, f.oak, 0.763, 1.57, 0.21);
  arch(p, f.gold, 0.695, 1.57, 0.23);
  arch(p, paint, 0.652, 1.57, 0.246);
  arch(p, f.glass, 0.57, 1.55, 0.264, 1.55);
  for (const a of [0, 1, 2, 3, 4]) {
    const angle = (a * PI) / 4;
    beam(p, f.frame, 0, 1.55, 0.58 * Math.cos(angle), 1.55 + 0.58 * Math.sin(angle), 0.291, 0.047, 0.037);
  }
  box(p, f.frame, 0, 1.53, 0.283, 1.28, 0.089, 0.074);
  for (const x of [-0.52, -0.26, 0, 0.26, 0.52]) box(p, f.frame, x, 0.78, 0.249, 0.012, 1.42, 0.012);
  for (const y of [0.26, 1.25]) {
    box(p, f.frame, -0.367, y, 0.282, 0.56, 0.07, 0.06);
    box(p, f.gold, -0.11, y, 0.306, 0.104, 0.104, 0.034).rotation.z = PI / 4;
  }
  disc(p, f.gold, 0.409, 0.83, 0.286, 0.099, 0.05);
  ring(p, f.gold, 0.409, 0.747, 0.354, 0.079, 0.021, 12);
  star(p, f.gold, 0, 1.57, 0.34, 0.19);
  box(p, f.oak, 0, 0.034, 0.14, 1.68, 0.125, 0.54);
}

export function lantern(p, f, x, y, z) {
  const lamp = group(p, x, y, z);
  box(lamp, f.frame, 0, 0.5, -0.22, 0.071, 0.08, 0.57);
  cyl(lamp, f.gold, 0, 0.342, 0, 0.019, 0.33, 0.019, 6);
  cyl(lamp, f.paint, 0, 0.19, 0, 0.224, 0.18, 0.078, 6);
  cyl(lamp, f.glass, 0, -0.026, 0, 0.131, 0.28, 0.178, 6);
  for (let i = 0; i < 6; i++) {
    const a = (i * PI) / 3,
      c = Math.cos(a),
      s = Math.sin(a);
    rod(lamp, f.frame, [s * 0.131, -0.17, c * 0.131], [s * 0.178, 0.114, c * 0.178], 0.015, 0.015, 5);
  }
  for (const y of [-0.18, 0.11]) cyl(lamp, f.gold, 0, y, 0, 0.186, 0.054, 0.186, 6);
  cyl(lamp, f.paint, 0, -0.282, 0, 0.027, 0.184, 0.166, 6);
}

export function pennant(p, f, x, y, z, cloth) {
  const flag = group(p, x, y, z);
  cyl(flag, f.gold, 0, 0, 0, 0.035, 1.48, 0.024, 8);
  ball(flag, f.gold, 0, 0.78, 0, 0.071, 0.099, 0.071, 8);
  panel(
    flag,
    cloth,
    [
      [0, 0.666],
      [0.35, 0.71],
      [0.74, 0.575],
      [1.29, 0.57],
      [0.954, 0.34],
      [1.23, 0.19],
      [0.59, 0.14],
      [0.32, 0.275],
      [0, 0.21],
    ],
    0.014,
    0.034,
  );
  star(flag, f.pale, 0.41, 0.444, 0.047, 0.18);
}
