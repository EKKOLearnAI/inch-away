import { outdoorMaterial } from '../../shared/outdoor.ts';
import * as T from 'three';
import { lane } from './route.ts';
import { TAU, mat, mesh, rand, setSeed, vec, col, canvasMap, geometry, smooth } from './lib.ts';

// Painted leaf sprays are bent around each twig; the limbs below them are solid tapered meshes.
function leaves() {
  return canvasMap(1024, 1024, (c, w, h) => {
    function twig(x, y, a, l, r, depth) {
      const dx = Math.sin(a),
        dy = -Math.cos(a);
      const endX = x + l * dx,
        endY = y + l * dy;
      c.lineCap = 'round';
      c.strokeStyle = depth ? '#392915' : '#57431e';
      c.lineWidth = r;
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + l * (dx * 0.38 + dy * 0.072), y + l * (dy * 0.38 - dx * 0.072), endX, endY);
      c.stroke();
      if (depth) {
        for (let i = 0; i < 7; i++) {
          const t = (i + 1) / 8,
            branch = a + (i % 2 ? 1 : -1) * rand(0.41, 1.15);
          const q = 2 * t * (1 - t);
          twig(
            x + l * (dx * (t - 0.12 * q) + dy * 0.072 * q),
            y + l * (dy * (t - 0.12 * q) - dx * 0.072 * q),
            branch,
            l * rand(0.27, 0.5) * (1.15 - 0.48 * t),
            r * 0.47,
            depth - 1,
          );
        }
      } else {
        for (let i = 0; i <= 5; i++) {
          const t = (i + 1) / 6;
          c.save();
          const q = 2 * t * (1 - t);
          c.translate(
            x + l * (dx * (t - 0.12 * q) + dy * 0.072 * q),
            y + l * (dy * (t - 0.12 * q) - dx * 0.072 * q),
          );
          c.rotate(a + (i % 2 ? 1 : -1) * rand(0.12, 1.39));
          const size = rand(21, 53);
          c.scale(size * rand(0.23, 0.47), size);
          const hue = rand(63, 102),
            sat = rand(42, 72),
            b = rand(22, 52);
          const fill = c.createLinearGradient(0, 0, 0, -1);
          fill.addColorStop(0, `hsl(${hue},${sat}%,${b * 0.53}%)`);
          fill.addColorStop(1, `hsl(${hue - 6},${sat}%,${b}%)`);
          c.fillStyle = fill;
          c.beginPath();
          c.moveTo(0, 0);
          c.bezierCurveTo(-1, -0.21, -0.75, -0.58, 0, -1);
          c.bezierCurveTo(0.54, -0.56, 1, -0.18, 0, 0);
          c.fill();
          c.strokeStyle = 'rgba(236,234,112,.42)';
          c.lineWidth = 0.038;
          c.beginPath();
          c.moveTo(0, 0);
          c.lineTo(0, -0.9);
          c.stroke();
          c.restore();
        }
      }
    }
    for (const a of [-0.38, 0.27]) twig(0.5 * w, h, a, a > 0 ? 654 : 492, 16, 2);
  });
}

export function canopy(scene, maps, trees) {
  const bark = mat(0xd8d0c0, 0.96, 0, {
    map: maps.bark_brown_02_diff,
    normalMap: maps.bark_brown_02_nor_gl,
  });
  const leaf = mat(0xffffff, 0.89, 0, {
    map: leaves(),
    alphaTest: 0.39,
    side: T.DoubleSide,
    vertexColors: true,
  });
  leaf.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      // Backlighting through thin leaves, with darker, overlapping undersides.
      float skyLight = .5 + .5 * dot(normal,mat3(viewMatrix) * vec3(0.,1.,0.));
      outgoingLight = outgoingLight*.46 + diffuseColor.rgb*vec3(1.16,1.04,.63)*(.82+.42*skyLight);
      #include <opaque_fragment>
      `,
    );
  };
  outdoorMaterial(bark);
  outdoorMaterial(leaf, 'leaf');
  // Each strip can be culled from both the main view and the sun pass.
  const strips = new Map();
  for (const tree of trees) {
    const key = Math.floor(tree.z / 14);
    if (!strips.has(key)) strips.set(key, []);
    strips.get(key).push(tree);
  }
  for (const strip of strips.values()) growStrip(scene, strip, bark, leaf);
}

function growStrip(scene, trees, bark, leaf) {
  const coords = [],
    indices = [],
    uv = [];
  const p = [],
    colors = [],
    uvs = [],
    faces = [];
  const up = vec(0, 1, 0);
  // Transport a ring along the curved spine. Rebuilding its frame from the
  // vertical at every step would twist the bark at every upright fork.
  function limb(path, radius, sides, steps) {
    const curve = new T.CatmullRomCurve3(path);
    const spine = curve.getPoints(steps);
    const start = coords.length / 3;
    const u = vec(1, 0, 0),
      v = vec(),
      dir = vec();
    let length = 0;
    for (let j = 0; j <= steps; j++) {
      const o = spine[j],
        t = j / steps;
      dir.subVectors(spine[Math.min(steps, j + 1)], spine[Math.max(0, j - 1)]).normalize();
      if (!j && Math.abs(dir.x) > 0.83) u.copy(up);
      u.addScaledVector(dir, -dir.dot(u)).normalize();
      v.crossVectors(dir, u);
      if (j) length += o.distanceTo(spine[j - 1]);
      const r = radius * ((1 - t) ** 1.13 * (1 + 0.24 * Math.sin(Math.PI * t))) + 0.022;
      for (let k = 0; k <= sides; k++) {
        const a = (k * TAU) / sides;
        const x = r * Math.cos(a),
          y = r * Math.sin(a);
        coords.push(o.x + x * u.x + y * v.x, o.y + x * u.y + y * v.y, o.z + x * u.z + y * v.z);
        uv.push((k / sides) * Math.max(0.48, radius * 1.4), length / 4.4);
        const i = start + j * (sides + 1) + k;
        if (k && j) indices.push(i - sides - 2, i - sides - 1, i, i - sides - 2, i, i - 1);
      }
    }
    return spine;
  }
  function spray(origin, angle, size, rise, tone) {
    // Shoots near the road turn along the opening instead of ending in a
    // straight hedge or a tiny leaf tuft at the end of a bare branch.
    const across = origin.x - lane(origin.z);
    const inward = -Math.sin(angle) * Math.sign(across);
    if (inward > 0 && Math.abs(across) < 4.5) {
      const along = Math.cos(angle) >= 0 ? 0 : Math.PI;
      const arc = Math.atan2(Math.sin(along - angle), Math.cos(along - angle));
      angle += arc * smooth(4.5, 1.05, Math.abs(across)) * 0.75;
    }
    const w = vec(Math.cos(angle), rand(-0.57, 0.57), -Math.sin(angle)).multiplyScalar(
      size * rand(0.91, 1.35),
    );
    const d = vec(Math.sin(angle) * size, rise * size, Math.cos(angle) * size);
    const start = p.length / 3;
    const autumn = origin.z < -91;
    const tint = col(autumn ? 0xff8a32 : 0xfffaca).multiplyScalar(tone * (autumn ? 1.67 : 1));
    const bow = rand(0.44, 1.14);
    for (let j = 0; j <= 3; j++) {
      for (let k = 0; k <= 2; k++) {
        const f = k / 2 - 0.5,
          t = j / 3;
        const q = origin.clone().addScaledVector(w, f).addScaledVector(d, t);
        q.y += size * (t * (1 - t) * bow - f * f * 0.72);
        p.push(q.x, q.y, q.z);
        uvs.push(f + 0.5, t);
        const bright = 0.44 + t * 0.95;
        colors.push(tint.r * bright, tint.g * bright, tint.b * bright);
        const i = start + j * 3 + k;
        if (k && j) faces.push(i - 4, i - 3, i, i - 4, i, i - 1);
      }
    }
  }
  for (const tree of trees) {
    if (tree.hero) {
      // Preserve the seeded placement of the surrounding forest after the
      // cottage canopy moved to its own generator.
      setSeed(1965038158);
      delete tree.shoots;
      continue;
    }
    const { x, z, shoots } = tree;
    const near = Math.abs(x - lane(z)) < 10.6;
    const shade = rand(0.84, 1.19);
    function tuft(o, angle, size, num) {
      const opening = Math.abs(o.x - lane(o.z));
      size *= 0.71 + 0.26 * smooth(1, 5, opening);
      for (let k = 0; k < num; k++) {
        spray(
          o,
          angle + (k - (num - 1) * 0.5) * 1.91 + rand(-0.41, 0.41),
          size * rand(0.82, 1.17),
          rand(-0.51, 0.69),
          shade * rand(0.8, 1.2),
        );
      }
    }
    for (const { p: o, a, dir, length, radius } of shoots) {
      const size = rand(1.7, 2.54);
      if (!length) {
        tuft(o, a, size, 3);
        continue;
      }
      const reach = vec(Math.sin(a), rand(0.23, 0.96), Math.cos(a))
        .addScaledVector(dir, 0.95)
        .normalize()
        .multiplyScalar(length);
      const side = o.x - lane(o.z);
      if (reach.x * side < 0) reach.x *= 0.24 + 0.76 * smooth(1.6, 5.8, Math.abs(side));
      const bend = vec(reach.z, 0, -reach.x).multiplyScalar(rand(-0.21, 0.21));
      const base = o
        .clone()
        .addScaledVector(reach, 0.21)
        .addScaledVector(dir, length * 0.094);
      const elbow = o.clone().addScaledVector(reach, 0.64).add(bend);
      const tip = o.clone().add(reach);
      tip.y += length * rand(0.12, 0.39);
      const spine = limb([o, base, elbow, tip], radius, near ? 6 : 5, near ? 6 : 4);
      const angle = Math.atan2(reach.x, reach.z);
      tuft(tip, angle, size, near ? 3 : 2);
      if (near) {
        const twig = angle + (rand() < 0.5 ? 1 : -1) * rand(0.79, 1.66);
        const bud = spine[4];
        const end = bud
          .clone()
          .add(vec(Math.sin(twig), rand(0.29, 0.91), Math.cos(twig)).multiplyScalar(length * 0.45));
        limb([bud, bud.clone().lerp(end, 0.48).addScaledVector(bend, 0.43), end], radius * 0.36, 5, 3);
        tuft(end, twig, size * 0.85, 1);
        spray(spine[4], 2 * angle - twig, size * 0.72, rand(-0.19, 0.56), shade * 0.87);
      }
    }
    delete tree.shoots;
  }
  mesh(scene, geometry(coords, indices, null, uv), bark).name = '林间树枝';
  mesh(scene, geometry(p, faces, colors, uvs), leaf).name = '林间树冠';
}
