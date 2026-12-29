import { plantBatch } from '../../shared/roadside.js';
import { outdoorMaterial, outdoorSurfaces } from '../../shared/outdoor.js';
import * as T from 'three';
import {
  PI,
  TAU,
  group,
  mesh,
  mat,
  box,
  ball,
  cyl,
  ring,
  tube,
  rod,
  rand,
  geometry,
  batch,
  shade,
  smooth,
} from './lib.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { trunkCenter, growBoughs } from './boughs.js';
import { n, lane, height } from './ground.js';

const angle = -0.636,
  X = 4.48,
  Z = -3.78;
export function forest(scene, maps, trunks, obstacles) {
  const bark = mat(0xf4f0e3, 0.96, 0, {
    map: maps.bark_brown_02_diff,
    normalMap: maps.bark_brown_02_nor_gl,
    normalScale: new T.Vector2(1.42, 1.42),
    vertexColors: true,
  });
  outdoorMaterial(bark);
  const trees = group(scene);
  function tree(x, y, z, r, hero = false) {
    const pts = [],
      colors = [],
      ids = [],
      uv = [],
      N = hero ? 188 : 28,
      H = hero ? 68 : 12,
      lean = rand(-0.12, 0.12),
      lean2 = rand(-0.09, 0.09);
    const tree = {
      x,
      y,
      z,
      r,
      hero,
      lean: lean * (hero ? 0.2 : 1),
      lean2: lean2 * (hero ? 0.1 : 1),
      // Height of the first major fork. Older trees send out limbs lower down.
      crown: hero ? 6.45 : 10.8 + 3.85 * n(x * 1.24, z * 0.93) - r * 0.91,
      phase: TAU * n(x, z),
    };
    // Keep the giant treehouse and the old forest canopy. Give the smaller
    // foreground trees a species tied to the clearing, brook or flower banks.
    const s = -z;
    const flowers = s > 63 && s < 91;
    const limit = flowers ? 14.15 : 7.7;
    if (!hero && Math.abs(x - lane(z)) < limit && r < (flowers ? 1.32 : 0.86) && s > 9 && s < 108) {
      const id = s > 41 && s < 65 ? 'willow' : s >= 65 && s <= 92 ? 'cherry' : s > 92 ? 'maple' : 'oak';
      const size = 7.5 + 4.4 * r;
      plantBatch(
        scene,
        id,
        [[x, height(x, z) - 0.19, z, size * 0.79, size, tree.phase, new T.Color(0xfff1cf)]],
        r < 0.57 ? 1 : r > 0.78 ? 2 : 0,
        maps,
      );
      for (let i = 0; i < (N + 1) * (H + 1); i++) rand();
      obstacles.push({ x, z, r: r * 1.07, name: '树干', top: Infinity });
      return;
    }
    trunks.push(tree);
    for (let j = 0; j <= H; j++) {
      const h = hero ? -1 + (tree.crown + 1) * Math.pow(j / H, 1.8) : -2 + ((tree.crown + 2) * j) / H;
      const center = trunkCenter(tree, h);
      for (let i = 0; i <= N; i++) {
        const a = (i * TAU) / N,
          th = a + angle,
          s = Math.sin(th),
          c = Math.cos(th);
        const f = Math.exp(-1.2 * Math.max(0, h)),
          wave = n(s * 4 + x + h * 0.09, c * 4 + z + h * 0.13);
        const flare = r * (0.23 + 0.105 * Math.cos(a * 9 + 0.25)) * (1 - smooth(1.1, 3.4, h)) * f;
        const R =
          r * (1 - 0.012 * h + 0.066 * wave + 0.023 * n(s * 13 + h * 0.15, c * 13 + h * 0.05)) + flare;
        const damp = hero ? smooth(0.7, 0.29, Math.min(a, TAU - a)) * (1 - smooth(4, 8, h)) : 0;
        const radius =
          (R * (1 - damp) + damp * (3.02 + 0.048 * wave + 0.064 * f)) *
          (1 - (hero ? 0.07 : 0.135) * smooth(0.38, 1, h / tree.crown));
        pts.push(center.x + radius * s, center.y, center.z + radius * c);
        const gr = smooth(0.3, 1.77, h + wave * 0.7);
        const b = (0.58 + 0.29 * gr + 0.15 * wave) * (hero ? 1 : rand(0.69, 0.91));
        colors.push(b * (0.71 + 0.29 * gr), b, b * (0.57 + 0.43 * gr));
        uv.push((i / N) * Math.max(1, Math.round((TAU * r) / 4.7)), h / 5.5);
        const k = j * (N + 1) + i;
        if (i && j) ids.push(k - N - 2, k - N - 1, k, k - N - 2, k, k - 1);
      }
    }
    mesh(trees, growBoughs(tree, { pts, ids, colors, uv, N, angle }), bark);
  }
  tree(X, 0, Z, 3, true);
  for (let j = 0; j < 5; j++)
    for (let i = 0; i < 13; i++) {
      const z = -10 - j * 4.97 + rand(-2.97, 2.97),
        x = (i - 6) * 3.2 + rand(-1.51, 1.51);
      if (z > -14 && Math.abs(x - lane(z)) < 3.72) continue;
      const u = x - lane(z);
      const X = z <= -14 && Math.abs(u) < 4.45 ? lane(z) + Math.sign(u) * (4.45 + Math.abs(u) * 0.43) : x;
      tree(X, z < -14 ? height(X, z) - 0.35 : -0.48, z, rand(0.33, 1.32));
    }
  for (const [x, z, r] of [
    [-6, -3.2, 1.68],
    [-5.28, -8, 0.77],
    [6.11, -10.4, 1.72],
    [2.8, -11, 0.75],
    [-7.6, 3.3, 1.7],
  ])
    tree(x, 0.13, z, r);
  const rootMat = mat(0xbcb192, 0.94, 0, {
    map: maps.bark_brown_02_diff,
    normalMap: maps.bark_brown_02_nor_gl,
  });
  for (const side of [-1, 1])
    for (let j = 0; j < 4; j++) {
      const a = angle + side * (0.46 + j * 0.24);
      const p = [],
        u = [],
        idx = [];
      for (let i = 0; i <= 32; i++) {
        const t = i / 32,
          r = 2.53 + 3.56 * t,
          rr = (1 - t) * 0.64 + 0.05,
          h = 0.05 + 2.45 * (1 - t) ** 6;
        const bend = Math.sin(t * 6.3) * 0.237;
        if (i % 2 === 0 && h + rr > 0.32)
          obstacles.push({
            x: X + r * Math.sin(a) + bend * Math.cos(a),
            z: Z + r * Math.cos(a) - bend * Math.sin(a),
            r: rr,
            top: h + rr,
            name: '树根',
          });
        for (let k = 0; k <= 20; k++) {
          const b = (TAU * k) / 20,
            dx = rr * Math.cos(b) + bend;
          const x = X + r * Math.sin(a) + dx * Math.cos(a),
            z = Z + r * Math.cos(a) - dx * Math.sin(a);
          p.push(x, h + rr * Math.sin(b) * (1.13 + 0.31 * n(x, z)), z);
          u.push(k / 20, (i / 32) * 1.65);
          const m = i * 21 + k;
          if (i && k) idx.push(m - 22, m - 21, m, m - 22, m, m - 1);
        }
      }
      mesh(scene, geometry(p, idx, null, u), rootMat);
    }
  cottage(scene, maps);
  return () => {
    for (let j = 0; j < 14; j++) tree(7.94 + rand(-0.58, 2.42), -0.32, rand(-7, 1.7), rand(0.53, 1.12));
    // Successive layers beyond both banks and the approach to the house.
    for (let row = 0; row < 9; row++) {
      for (let i = -8; i <= 8; i++) {
        const x = i * 3.36 + rand(-1.2, 1.2),
          z = row * 3.98 - 5 + rand(-1.66, 1.66);
        if ((z < 1.4 && Math.abs(x) < 10.4) || (z < 8.7 && Math.abs(x) < 6.8)) continue;
        if (z < 20 && Math.abs(x - lane(z)) < 5.2) continue;
        tree(x, -0.7, z, rand(0.33, 1.39));
      }
    }
    for (const side of [-1, 1])
      for (let j = 0; j < 5; j++) {
        const z = 5.8 + j * 3.92 + rand(-1.2, 1.2);
        tree(lane(z) + side * rand(4.67, 6.25), -0.5, z, rand(0.56, 1.25));
      }
    return (endZ) => {
      for (let row = 0; row <= 31; row++) {
        for (const side of [-1, 1]) {
          for (let i = 0; i < 6; i++) {
            const z = -34 - row * 3.83 + rand(-1.47, 1.47),
              s = -z;
            if (z < endZ) continue;
            const meadow = s > 63 && s < 91;
            const river = Math.abs(s - 53) < 7.5;
            if ((meadow && i < 2) || (river && i < 3)) continue;
            if (s > 108 && s < 124 && (i === 0 || (i === 1 && side > 0))) continue;
            const x = lane(z) + side * (rand(4.45, 6.9) + i * 3.43);
            tree(x, height(x, z) - 0.37, z, rand(0.48, 1.44));
          }
        }
      }
      // Batch adjacent trunks. Their world positions and collision shapes stay fixed.
      const buckets = new Map();
      for (const o of trees.children.slice()) {
        const z = o.geometry.attributes.position.getZ(0);
        const key = Math.floor(z / 12);
        if (!buckets.has(key)) buckets.set(key, []);
        buckets.get(key).push(o.geometry);
        trees.remove(o);
      }
      for (const geos of buckets.values()) {
        mesh(trees, mergeGeometries(geos), bark);
        for (const g of geos) g.dispose();
      }
    };
  };
}
function cottage(scene, maps) {
  const root = group(scene, X, 0, Z);
  root.rotation.y = angle;
  const porch = group(root, 0, 0.12, 3.285);
  const wood = maps.rough_wood_diff.clone();
  wood.repeat.set(0.59, 0.65);
  wood.needsUpdate = true;
  const oak = mat(0xd39654, 0.81, 0, { map: wood, bumpMap: wood, bumpScale: 0.034 });
  oak.color.multiplyScalar(3.8);
  const red = mat(0xe3260c, 0.62, 0, { map: wood, bumpMap: wood, bumpScale: 0.026 });
  red.color.multiplyScalar(5.55);
  const walnut = mat(0x482312, 0.88),
    iron = mat(0x38291e, 0.46, 0.63),
    brass = mat(0xe7993a, 0.31, 0.61);
  const stone = mat(0xc5b197, 0.95, 0, { map: maps.mossy_rock_diff, normalMap: maps.mossy_rock_nor_gl });
  const e = mat(0xffc456, 0.55, 0.1, { emissive: 0xff982c, emissiveIntensity: 2.63 });
  const bulb = mat(0xffdf8b, 0.2, 0, { emissive: 0xffad37, emissiveIntensity: 7 });
  const spring = 1.336;
  function arch(r, m, z, depth, lip = 0.018) {
    const s = new T.Shape();
    s.moveTo(-r, -0.14);
    s.lineTo(-r, spring);
    s.absarc(0, spring, r, PI, 0, true);
    s.lineTo(r, -0.14);
    s.closePath();
    mesh(
      porch,
      new T.ExtrudeGeometry(s, {
        depth,
        bevelSegments: 3,
        bevelThickness: lip,
        bevelSize: lip,
        curveSegments: 36,
      }),
      m,
      0,
      0,
      z - depth,
    );
  }
  arch(0.94, walnut, -0.17, 1.16, 0.04);
  arch(0.91, oak, -0.092, 0.27, 0.042);
  arch(0.754, walnut, -0.055, 0.13, 0.026);
  arch(0.693, red, 0, 0.08, 0.012);
  const R = 0.693,
    d = (R * 2) / 8;
  for (let i = 1; i < 8; i++) {
    const x = i * d - R,
      h = spring + Math.sqrt(R * R - x * x);
    box(porch, walnut, x, h / 2, 0.014, 0.012, h, 0.006);
  }
  for (const h of [0.41, 1.43]) {
    box(porch, iron, 0.349, h, 0.044, 0.784, 0.076, 0.04, 0.018);
    cyl(porch, iron, 0.696, h, 0.077, 0.038, 0.16);
    for (const x of [0.044, 0.233, 0.55, 0.7]) ball(porch, brass, x, h, 0.072, 0.018, 0.018, 0.011, 10);
    box(porch, iron, -0.061, h, 0.039, 0.096, 0.096, 0.037, 0.009).rotation.z = 0.785;
  }
  ball(porch, iron, -0.475, 0.912, 0.053, 0.113, 0.153, 0.031);
  ball(porch, brass, -0.475, 0.936, 0.134, 0.089);
  cyl(porch, brass, -0.475, 0.936, 0.094, 0.033, 0.109).rotation.x = PI / 2;
  ball(porch, brass, -0.48, 0.824, 0.09, 0.013);
  // Small brass mail slot, weather strip and threshold.
  box(porch, brass, 0, 0.705, 0.036, 0.371, 0.115, 0.022, 0.01);
  box(porch, iron, 0, 0.712, 0.052, 0.313, 0.065, 0.013, 0.006);
  box(porch, brass, 0, 0.723, 0.061, 0.32, 0.049, 0.016, 0.008).rotation.x = 0.25;
  box(porch, oak, 0, 0.016, 0.067, 1.61, 0.14, 0.376, 0.05);
  const windowBase = group(root);
  windowBase.rotation.y = 0.645;
  const w = group(windowBase, 0, 1.81, 3.179);
  for (const [m, r, z, depth] of [
    [walnut, 0.687, -0.42, 1.08],
    [oak, 0.629, 0.061, 0.136],
    [iron, 0.51, 0.128, 0.031],
    [e, 0.47, 0.161, 0.029],
  ]) {
    cyl(w, m, 0, 0, z, r, depth, r, 64).rotation.x = PI / 2;
  }
  ring(w, oak, 0, 0, 0.18, 0.514, 0.057, 56);
  for (const a of [0, PI / 2]) box(w, walnut, 0, 0, 0.208, 0.995, 0.058, 0.091, 0.018).rotation.z = a;
  box(w, oak, 0, -0.59, 0.169, 1.445, 0.102, 0.46, 0.043);
  const post = group(porch, -1.147, 1.927, -0.354);
  tube(
    post,
    iron,
    [
      [0, 0, -0.61],
      [0, 0, 0.08],
      [0, 0.14, 0.394],
      [0, 0.026, 0.479],
      [0, -0.043, 0.429],
    ],
    0.033,
  );
  const lamp = group(post, 0, -0.359, 0.416);
  ring(lamp, iron, 0, 0.259, 0, 0.064, 0.012);
  cyl(lamp, iron, 0, 0.179, 0, 0.222, 0.134, 0.065, 8);
  cyl(lamp, bulb, 0, -0.012, 0, 0.123, 0.267, 0.167, 8);
  cyl(lamp, iron, 0, -0.157, 0, 0.103, 0.079, 0.163, 8);
  for (let i = 0; i < 4; i++) {
    const a = (i * PI) / 2 + PI / 4,
      x = Math.sin(a),
      z = Math.cos(a);
    rod(lamp, iron, [x * 0.124, -0.126, z * 0.124], [x * 0.171, 0.127, z * 0.171], 0.016);
  }
  const light = new T.PointLight(0xff952e, 2.96, 2.68, 1.83);
  lamp.add(light);
  light.position.z = 0.068;
  const windowGlow = new T.PointLight(0xffa532, 1.55, 1.94);
  w.add(windowGlow);
  windowGlow.position.z = 0.398;
  for (const [x, y, z, r, d, a] of [
    [0, -0.028, 0.374, 1, 0.423, 0.04],
    [-0.095, -0.049, 1.071, 0.866, 0.328, -0.088],
    [-0.15, -0.076, 1.695, 0.742, 0.35, 0.136],
    [-0.03, -0.125, 2.334, 0.522, 0.304, -0.11],
  ]) {
    const step = cyl(porch, stone, x, y, z, 1, 0.146, 0.968, 11);
    step.scale.set(r, 1, d);
    step.rotation.y = a;
    shade(porch, x, y - 0.024, z, 2.93 * r, 3.16 * d);
  }
  batch(root);
  outdoorSurfaces(root);
}
