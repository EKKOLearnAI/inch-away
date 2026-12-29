import { BufferGeometry, BufferAttribute, CatmullRomCurve3, Matrix4 } from 'three';
import { TAU, geometry, mesh, smooth, vec } from '../../shared/lib.ts';
import { modelRoot, rememberParts } from '../parts.ts';

const { cos, sin, exp } = Math;

// Angles are measured from the red door. Each path specifies the radial run,
// sideways drift and half-width. Forks start inside the parent, before a bend.
// The first roots descend towards the road, the last ones climb the far bank.
const roots: [number, number, number, XYZ[], XYZ[][]][] = [
  [
    -0.48,
    0.44,
    1.94,
    [
      [3.24, 0.01, 0.38],
      [3.76, 0.02, 0.33],
      [4.08, -0.06, 0.25],
      [4.41, 0.01, 0.192],
      [4.59, -0.12, 0.144],
      [4.72, -0.27, 0.112],
      [4.8, -0.51, 0.073],
      [4.85, -0.98, 0.012],
    ],
    [
      [
        [3.68, 0, 0.17],
        [4.03, -0.24, 0.145],
        [4.08, -0.49, 0.096],
        [4.39, -0.88, 0.081],
        [4.51, -1.32, 0.01],
      ],
      [
        [4.26, 0, 0.105],
        [4.53, 0.25, 0.09],
        [4.67, 0.55, 0.058],
        [4.94, 0.75, 0.012],
      ],
    ],
  ],
  [
    -0.91,
    0.62,
    3.13,
    [
      [3.16, 0.02, 0.53],
      [3.55, 0.13, 0.45],
      [3.93, 0.12, 0.32],
      [4.2, -0.05, 0.28],
      [4.49, -0.28, 0.21],
      [4.49, -0.65, 0.15],
      [4.6, -1.13, 0.106],
      [4.36, -1.77, 0.018],
    ],
    [
      [
        [3.64, 0.08, 0.24],
        [4.03, 0.27, 0.2],
        [4.39, 0.54, 0.14],
        [4.55, 0.87, 0.08],
        [4.78, 1.02, 0.02],
      ],
      [
        [4.18, -0.09, 0.14],
        [4.49, -0.16, 0.12],
        [4.73, 0.03, 0.07],
        [4.84, 0.42, 0.014],
      ],
    ],
  ],
  [
    -1.43,
    0.35,
    2.42,
    [
      [3.25, 0.01, 0.32],
      [3.68, -0.06, 0.28],
      [4.28, 0.07, 0.23],
      [4.63, 0.14, 0.18],
      [4.98, -0.02, 0.12],
      [5.11, -0.41, 0.105],
      [5.49, -0.94, 0.012],
    ],
    [
      [
        [4.1, 0, 0.16],
        [4.48, -0.22, 0.12],
        [4.74, -0.59, 0.08],
        [5.13, -0.77, 0.015],
      ],
    ],
  ],
  [
    0.43,
    0.34,
    1.21,
    [
      [3.21, 0, 0.29],
      [3.66, -0.12, 0.23],
      [4.01, -0.02, 0.21],
      [4.36, 0.18, 0.155],
      [4.82, 0.15, 0.123],
      [5.13, -0.04, 0.109],
      [5.64, 0.03, 0.07],
      [6.19, 0.24, 0.01],
    ],
    [
      [
        [4.06, 0.02, 0.12],
        [4.55, 0, 0.104],
        [4.94, -0.21, 0.077],
        [5.18, -0.47, 0.012],
      ],
      [
        [4.67, 0.12, 0.08],
        [5.09, 0.28, 0.085],
        [5.41, 0.64, 0.051],
        [5.49, 1.22, 0.01],
      ],
    ],
  ],
  [
    0.93,
    0.59,
    2.86,
    [
      [3.18, 0, 0.45],
      [3.66, -0.09, 0.39],
      [4.03, -0.25, 0.28],
      [4.59, -0.3, 0.24],
      [4.83, -0.49, 0.16],
      [5.23, -0.91, 0.1],
      [5.71, -1.06, 0.016],
    ],
    [
      [
        [3.72, -0.17, 0.21],
        [4.18, -0.04, 0.2],
        [4.55, 0.23, 0.14],
        [5.22, 0.29, 0.018],
      ],
      [
        [4.61, -0.35, 0.12],
        [4.97, -0.41, 0.095],
        [5.27, -0.36, 0.017],
      ],
    ],
  ],
  [
    1.56,
    0.46,
    2.13,
    [
      [3.22, 0, 0.38],
      [3.62, 0.08, 0.29],
      [4.11, 0.08, 0.22],
      [4.4, -0.14, 0.176],
      [4.81, -0.22, 0.126],
      [5.18, -0.19, 0.046],
      [5.56, -0.4, 0.01],
    ],
    [],
  ],
  [
    2.34,
    0.61,
    3.4,
    [
      [3.17, 0, 0.5],
      [3.76, -0.12, 0.42],
      [4.18, -0.08, 0.28],
      [4.44, 0.26, 0.25],
      [5.08, 0.48, 0.21],
      [5.53, 0.45, 0.13],
      [6.05, 0.23, 0.014],
    ],
    [
      [
        [4.16, -0.02, 0.21],
        [4.56, -0.16, 0.16],
        [5.16, -0.48, 0.1],
        [5.38, -0.79, 0.02],
      ],
    ],
  ],
  [
    3.11,
    0.38,
    2.12,
    [
      [3.3, 0.05, 0.31],
      [3.98, 0.06, 0.26],
      [4.35, -0.08, 0.18],
      [4.9, -0.33, 0.11],
      [5.52, -0.24, 0.016],
    ],
    [],
  ],
  [
    -2.38,
    0.56,
    3.55,
    [
      [3.22, 0.02, 0.5],
      [3.67, -0.14, 0.37],
      [4.18, -0.12, 0.28],
      [4.75, 0.15, 0.21],
      [5.05, 0.43, 0.15],
      [5.66, 0.53, 0.14],
      [6.17, 0.75, 0.016],
    ],
    [
      [
        [4.21, -0.1, 0.22],
        [4.65, -0.19, 0.17],
        [5.04, -0.46, 0.12],
        [5.56, -0.75, 0.02],
      ],
    ],
  ],
  [
    -1.91,
    0.37,
    2.66,
    [
      [3.3, 0, 0.36],
      [3.9, -0.1, 0.28],
      [4.34, 0.01, 0.17],
      [4.83, 0.22, 0.13],
      [5.09, 0.44, 0.02],
    ],
    [],
  ],
];

// Sculpt the existing stem rings. The buttresses share vertices, bark UVs
// and normals with the trunk instead of intersecting it with upright tubes.
export function rootFlare(a, h) {
  const y = Math.max(0, h);
  if (y >= 3.6) return 0;
  let relief = 0.19 * exp(-1.6 * y);
  for (const [axis, width, shoulder] of roots) {
    if (y >= shoulder) continue;
    const twist = 0.053 * sin(2.4 * axis + y * 1.83) * y;
    const d = (5.5 * sin(0.5 * (a - axis - twist))) / width;
    relief += (0.49 + width) * exp(-0.98 * d * d) * (1 - (y / shoulder) ** 0.67) ** 1.55;
  }
  return relief * smooth(-0.85, -0.04, h);
}

export function cottageRoots({ tree, angle, bark, trunk, sides, height, noise, lane, cover }) {
  const root = modelRoot('cottage-roots');
  root.position.set(tree.x, tree.y, tree.z);
  root.rotation.y = angle;
  root.updateMatrix();
  const pts = [],
    faces = [],
    colors = [],
    uv = [],
    seams = [],
    contacts = [];
  function sweep(axis, path, shoulder, seed, parent?) {
    const large = shoulder > 0;
    const curve = new CatmullRomCurve3(
      path.map(([run, offset, width]) =>
        vec(run * sin(axis) + offset * cos(axis), width, run * cos(axis) - offset * sin(axis)),
      ),
    );
    const steps = (path.length - 1) * (large ? 6 : 4);
    const count = large ? 22 : 12;
    const spine = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const { x, y: w, z } = curve.getPoint(t);
      const p = vec(x, 0, z).applyMatrix4(root.matrix);
      p.x = Math.max(p.x, lane(p.z) + 1.56 + w);
      const bed = height(p.x, p.z);
      const swell = 1 + 0.13 * sin(seed + t * 16) + 0.08 * noise(3.6 * p.x, 3.6 * p.z);
      const radius = Math.hypot(p.x - tree.x, p.z - tree.z);
      spine.push({ p, bed, radius, width: w * swell });
    }
    // A shoulder on the uphill side can disappear into the bank. A root
    // should never turn back up out of a hill just to track a noisy heightmap.
    const startPoint = spine[0].p;
    const gap = ({ p }) => (p.x - startPoint.x) ** 2 + (p.z - startPoint.z) ** 2;
    const anchor = parent?.reduce((best, r) => (gap(r) < gap(best) ? r : best));
    let distance = 0;
    for (let i = 0; i <= steps; i++) {
      const { p, bed, radius, width } = spine[i];
      const t = i / steps;
      const before = spine[Math.max(0, i - 1)],
        after = spine[Math.min(steps, i + 1)];
      const dir = after.p.clone().sub(before.p).setY(0).normalize();
      const base = (before.bed + 2 * bed + after.bed) * 0.25;
      const shoulderHeight = shoulder * 0.48 * (1 - smooth(2.28, 3.94, radius)) ** 1.52;
      const arch = 1.27 + 0.26 * sin(t * 11 + seed) + 0.18 * sin(t * 19 - seed);
      const ceiling = 1.08 * (1 - smooth(2.52, 5.2, radius)) + 0.17;
      const sink = smooth(0.71, 1, t);
      const ground = Math.min(base, ceiling);
      const web = 1 - smooth(2.85, 4.46, radius);
      let top = ground + width * arch + shoulderHeight;
      let bottom = Math.min(ground - width * 0.77, ground * (1 - web) - 0.23 * web);
      if (anchor) {
        const a = 1 - smooth(0, 0.51, t);
        top += a * (anchor.p.y + width * 0.54 - top);
        bottom += a * (anchor.p.y - width * 0.69 - bottom);
      }
      const drop = sink * (Math.max(0, ground) + 0.34);
      p.y = (top + bottom) / 2 - drop;
      const rise = (top - bottom) / 2;
      if (i) distance += p.distanceTo(before.p);
      if (large && i % 2 === 0 && top - drop - bed > 0.28 && radius > 3.14)
        contacts.push({ x: p.x, z: p.z, r: width * 0.93, top: top - drop, name: '树根' });
      const start = pts.length / 3;
      for (let j = 0; j <= count; j++) {
        const a = TAU * (j / count - 0.5);
        const twist = a + 0.33 * sin(t * 6 + seed) + 0.5 * t;
        const fold =
          1 +
          0.115 * cos(3 * twist + seed) +
          0.064 * sin(5 * twist + 0.46 * distance) +
          0.047 * noise(p.x * 4 + sin(a), p.z * 4 + cos(a));
        const side = width * sin(a) * fold * (1 - 0.23 * cos(a)) + 0.15 * width * cos(a) * sin(seed + t * 7);
        const x = p.x + dir.z * side,
          z = p.z - dir.x * side;
        const y = p.y + rise * cos(a) * fold;
        const contact = smooth(-0.05, 0.16, y - bed);
        const tone = (0.34 + contact * 0.41) * (1 + (fold - 1) * 1.28);
        colors.push(tone, tone * 0.97, tone * 0.88);
        const q = vec(x, y, z).applyMatrix4(inverse);
        pts.push(q.x, q.y, q.z);
        uv.push(j / count + 0.05 * sin(seed + 4 * t), seed - distance / (large ? 3.1 : 1.7));
        const k = start + j;
        if (i && j) faces.push(k - count - 2, k - 1, k, k - count - 2, k, k - count - 1);
      }
      seams.push([start, start + count]);
    }
    return spine;
  }
  const inverse = root.matrix.clone().invert();
  for (const [axis, width, shoulder, path, forks] of roots) {
    const main = sweep(axis, [[2.39, 0, width * 0.78], ...path], shoulder, axis * 7.43);
    forks.forEach((branch, i) => sweep(axis, branch, 0, axis * 5.1 + i, main));
  }
  const g = geometry(pts, faces, colors, uv);
  const normals = g.attributes.normal;
  for (const [a, b] of seams) {
    const normal = vec()
      .fromBufferAttribute(normals, a)
      .add(vec().fromBufferAttribute(normals, b))
      .normalize();
    normals.setXYZ(a, normal.x, normal.y, normal.z);
    normals.setXYZ(b, normal.x, normal.y, normal.z);
  }
  cover(g, noise);
  mesh(root, g, bark).name = '主根与侧根';
  // Show the actual lower stem in the isolated preview without drawing
  // the collar twice in the forest or in the complete cottage assembly.
  rememberParts(root, root.name, () => {
    const collar = new BufferGeometry();
    let rows = 0;
    while (trunk.attributes.position.getY((rows + 1) * (sides + 1)) < 3.58) rows++;
    for (const [key, attribute] of Object.entries<BufferAttribute>(trunk.attributes)) {
      const { array, itemSize } = attribute;
      collar.setAttribute(
        key,
        new BufferAttribute(array.subarray(0, (rows + 1) * (sides + 1) * itemSize), itemSize),
      );
    }
    collar.setIndex(new BufferAttribute(trunk.index.array.subarray(0, 6 * rows * sides), 1));
    return [
      { geometry: collar, material: bark, matrix: new Matrix4(), name: '根颈' },
      { geometry: g, material: bark, matrix: new Matrix4(), name: '主根与侧根' },
    ];
  });
  return { root, contacts };
}
