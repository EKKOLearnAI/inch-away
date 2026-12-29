import { fracture, stoneFinish } from '../../shared/stone.ts';
import { plantBatch } from '../../shared/roadside.ts';
import { outdoorMaterial } from '../../shared/outdoor.ts';
import * as T from 'three';
import {
  PI,
  TAU,
  group,
  geometry,
  rand,
  col,
  pick,
  mat,
  mesh,
  smooth,
  ball,
  cyl,
  batch,
  setSeed,
} from './lib.ts';
import { height, n, lane } from './ground.ts';

// Form leaves from a bending midrib. The lighter tips approximate backlit tissue.
export class Leaves {
  p = [];
  c = [];
  i = [];
  v(x, y, z, color, f) {
    this.p.push(x, y, z);
    this.c.push(color.r * f, color.g * f, color.b * f);
  }
  blade(x, y, z, a, l, h, arch, w, c, steps, roll = 0) {
    const dx = Math.sin(a),
      dz = Math.cos(a),
      o = this.p.length / 3;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps,
        bend = t * (1 - t),
        ww = w * Math.pow(4 * bend, 0.72) * (0.84 + 0.21 * t);
      const q = l * t,
        y1 = y + t * h + arch * 4 * bend;
      const bright = 0.32 + 0.96 * t;
      for (const s of [-1, 0, 1])
        this.v(
          x + dx * q + dz * ww * s,
          y1 + ww * (s * roll + Math.abs(s) * 0.22),
          z + dz * q - dx * ww * s,
          c,
          bright * (s === 0 ? 1.36 : s < 0 ? 0.79 : 1.04),
        );
      const j = o + i * 3;
      if (i) this.i.push(j - 3, j - 2, j + 1, j - 3, j + 1, j, j - 2, j - 1, j + 2, j - 2, j + 2, j + 1);
    }
  }
  grass(x, y, z, a, r, c) {
    const o = this.p.length / 3,
      s = Math.sin(a),
      d = Math.cos(a),
      w = r * rand(0.014, 0.042),
      q = r * rand(0.29, 1.02);
    for (let k = 0; k <= 3; k++) {
      const t = k / 3 + 0.0001,
        b = w * (1 - t),
        h = r * (t * 1.42 - t * t * 0.49),
        l = q * t * t;
      this.v(x + s * l + d * b, y + h, z + d * l - s * b, c, 0.16 + 1.42 * t);
      this.v(x + s * l - d * b, y + h, z + d * l + s * b, c, 0.14 + 1.05 * t);
      let j = o + k * 2;
      if (k) this.i.push(j - 2, j - 1, j + 1, j - 2, j + 1, j);
    }
  }
  stem(a, b, r, c) {
    const o = this.p.length / 3;
    for (const [x, y, z] of [a, b])
      for (let i = 0; i < 3; i++)
        this.v(x + r * Math.cos((i * TAU) / 3), y, z + r * Math.sin((i * TAU) / 3), c, 1);
    for (let i = 0; i < 3; i++) {
      const j = (i + 1) % 3;
      this.i.push(o + i, o + j, o + j + 3, o + i, o + j + 3, o + i + 3);
    }
  }
  fern(x, y, z, a, size, up) {
    let h = size * up,
      l = size * rand(0.69, 1.06),
      dx = Math.sin(a),
      dz = Math.cos(a),
      last = [x, y, z];
    const base = col(pick([0x7b9d25, 0x768e1e, 0x668414, 0x608e17, 0x648516])).multiplyScalar(
      rand(0.76, 1.24),
    );
    const count = 18;
    for (let j = 1; j <= count; j++) {
      const t = j / count,
        q = l * (0.27 * t + 0.73 * t * t),
        y0 = y + t * h + size * 0.36 * 4 * t * (1 - t);
      const arr: XYZ = [x + dx * q, y0, z + dz * q];
      this.stem(last, arr, size * (0.009 - 0.006 * t), base);
      last = arr;
      if (j < 3) continue;
      for (const s of [-1, 1]) {
        const len = size * (0.154 * Math.pow(Math.sin(PI * (t - 0.05)), 0.72) + 0.013) * rand(0.85, 1.16);
        this.blade(
          ...arr,
          a + s * (1.27 - t * 0.46),
          len,
          len * (0.52 - t * 1.24 + rand(-0.1, 0.12)),
          len * 0.18,
          len * 0.119,
          base.clone().multiplyScalar(0.6 + 0.87 * t),
          5,
          s * (t - 0.25),
        );
      }
    }
  }
  flush(scene, casts = true, name = '林下草木') {
    if (!this.i.length) return;
    const m = mat(0xffffff, 0.82, 0, { vertexColors: true, side: T.DoubleSide });
    m.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace(
        '#include <lights_fragment_end>',
        `
   #include <lights_fragment_end>
   reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(.18,.165,.031);
  `,
      );
    };
    outdoorMaterial(m, 'leaf');
    mesh(scene, geometry(this.p, this.i, this.c), m, 0, 0, 0, casts).name = name;
    this.p = [];
    this.c = [];
    this.i = [];
  }
}
const plantColor = () =>
  col(pick([0x658621, 0x72952e, 0x6b751e, 0xa29537, 0x759132, 0x56721c, 0x7c8e18, 0x455913]));
export function plants(scene, obstacles) {
  const leaves = new Leaves();
  const clump = (x, z, r, count) => {
    const y = height(x, z),
      main = plantColor().multiplyScalar(rand(0.53, 1.3));
    for (let i = 0; i < count; i++) {
      const size = r * rand(0.6, 1.18),
        a = rand(0, TAU);
      leaves.grass(x + rand(-0.05, 0.05), y - 0.038, z + rand(-0.05, 0.05), a, size, main);
    }
  };
  const rosette = (x, z, size) => {
    const y = height(x, z) - 0.031;
    for (let i = 0; i < 9; i++) {
      const a = (TAU * i) / 9 + rand(-0.27, 0.27),
        l = size * rand(0.44, 1.03);
      leaves.blade(
        x,
        y,
        z,
        a,
        l,
        size * rand(0.29, 0.92),
        size * rand(0.08, 0.32),
        l * rand(0.09, 0.216),
        plantColor(),
        6,
        rand(-0.58, 0.58),
      );
    }
  };
  const ferns = [];
  function fern(x, z, r) {
    if (Math.abs(x - lane(z)) < 4.1) {
      const size = r * 0.94;
      ferns.push([x, height(x, z) - 0.042, z, size, size * 0.86, x * 13 + z, col(0xfff4bd)]);
      // Eight fronds, each with six base samples and two on each of 32 leaflets.
      for (let i = 0; i < 8 * (6 + 2 * 32); i++) rand();
      return;
    }
    for (let k = 0; k < 8; k++)
      leaves.fern(
        x,
        height(x, z) - 0.047,
        z,
        (k * TAU) / 8 + rand(-0.2, 0.2),
        r * rand(0.54, 1.04),
        rand(0.21, 0.95),
      );
  }
  const bankOK = (x, z) => {
    if (x > 0.92 && z > -0.77 && z < 2.3 && x < 3.34 - z * 0.56) return false;
    if (z > -0.34 && x > 1.03 && x < 2.74 && z < 2.38) return false;
    if (x > 1.18 && z < -1 && z > -6.31) return false;
    return Math.abs(x - lane(z)) > 1.63 + 0.22 * n(x * 1.6, z * 1.5);
  };
  for (let j = 0; j < 6700; j++) {
    const z = rand(-13, 7),
      x = lane(z) + rand(-5.2, 5.2);
    if (!bankOK(x, z)) continue;
    let patch = 0.5 + 0.5 * n(x * 2.1, z * 2.1);
    clump(x, z, 0.135 + 0.42 * patch * rand() + 0.144 * rand(), rand(5, 12));
    if (j % 1450 === 0) leaves.flush(scene);
  }
  leaves.flush(scene);
  for (let k = 0; k < 880; k++) {
    const z = rand(-13, 7),
      x = lane(z) + rand(-6.2, 6.2);
    if (!bankOK(x, z)) continue;
    let d = Math.abs(x - lane(z));
    rosette(x, z, rand(0.16, 0.78) * smooth(1.2, 3.1, d));
  }
  leaves.flush(scene);
  for (let k = 0; k < 102; k++) {
    const z = rand(-14, 6.4),
      x = lane(z) + pick([-1, 1]) * rand(2.7, 6.4);
    if (!bankOK(x, z) || (x > 0 && z > -2 && z < 3) || (z > 0.4 && z < 2.7 && x < 0 && x > -3.7)) continue;
    fern(x, z, rand(0.79, 2.12));
    if (k % 15 === 0) leaves.flush(scene);
  }
  for (const f of [
    [-3.73, -1.2, 1.73],
    [-4.49, -4.2, 2.3],
    [-3.46, 1.39, 0.89],
    [3.84, 1.3, 1.13],
    [3.26, 3.91, 1.44],
    [1.28, -5.93, 1.99],
    [-4.25, -7.56, 1.45],
    [-2.06, 4.31, 1.21],
    [3.3, 6.4, 1.65],
  ])
    fern(f[0], f[1], f[2]);
  plantBatch(scene, 'fern', ferns, 1);
  leaves.flush(scene);
  // Broad leaves and hanging runners mark the foot of the doorway.
  for (let i = 0; i < 145; i++) {
    const x = rand(0.8, 4.5),
      z = rand(-1.11, 2.85);
    if (x < 3.27 - z * 0.43 && x > 0.92 - 0.22 * z) continue;
    if (x < 1.2 && z > -0.37) continue;
    clump(x, z, rand(0.16, 0.41), 12);
    if (i % 3 === 0) rosette(x, z, rand(0.17, 0.48));
  }
  for (let i = 0; i < 12; i++) {
    const x = 3.92 + rand(-0.49, 0.58),
      z = 0.12 + rand(-0.09, 0.09);
    let v: XYZ = [x, 1.244, z];
    const len = rand(4, 14);
    for (let k = 0; k < len; k++) {
      const a = rand(-0.88, 0.45),
        b: XYZ = [v[0] + rand(-0.038, 0.04), v[1] - 0.073, v[2] - 0.025];
      leaves.stem(v, b, 0.009, col(0x525519));
      leaves.blade(
        ...v,
        a + 1.16 * (k % 2 ? 1 : -1),
        0.143,
        -0.11,
        0.037,
        0.064,
        plantColor(),
        5,
        rand(-1, 1),
      );
      v = b;
    }
  }
  // Distant understory breaks up the silhouettes between tree trunks.
  for (let j = 0; j < 130; j++) {
    const x = rand(-15, 13),
      z = rand(-23, -8),
      y = rand(0.78, 6.8),
      size = rand(0.42, 2.8);
    for (let k = 0; k < 84; k++) {
      const a = rand(0, TAU),
        l = rand(0, size);
      if (Math.abs(x) < 2.5 || z > -11) continue;
      leaves.blade(
        x + l * Math.sin(a) + Math.sign(x) * 4.25,
        y + rand(-0.6, 0.61),
        z + l * Math.cos(a),
        a,
        rand(0.24, 0.67),
        rand(-0.5, 0.34),
        0.11,
        rand(0.081, 0.188),
        plantColor(),
        3,
        rand(-1, 1),
      );
    }
  }
  leaves.flush(scene, false);
  mushrooms(scene, obstacles);
  wildflowers(scene, leaves);
  leaves.flush(scene);
}
function mushrooms(scene, obstacles) {
  const group0 = group(scene);
  group0.name = '树屋蘑菇群';
  const cap = mat(0xffeed3, 0.78, 0, { vertexColors: true, side: T.DoubleSide });
  const ivory = mat(0xffebc6, 0.76);
  function spawn(x, z, H, r, color = 0xd89c55) {
    const y = height(x, z) - 0.063,
      g = group(group0, x, y, z);
    g.userData.modelPart = '树屋蘑菇';
    g.userData.variants = true;
    if (H > 0.21) obstacles.push({ x, z, r: r * 0.78, top: y + H + r * 0.79, name: '蘑菇' });
    g.rotation.z = rand(-0.21, 0.22);
    cyl(g, ivory, 0, H * 0.48, 0, 0.083 * H, H, 0.046 * H, 13);
    const k = group(g, 0, H * 0.967, 0);
    k.rotation.z = rand(-0.18, 0.18);
    const p = [],
      c = [],
      idx = [],
      tint = col(color),
      m = 52;
    for (let i = 0; i <= m; i++) {
      const a = (TAU * i) / m,
        d = r * (1 + 0.067 * Math.sin(3 * a) + 0.028 * Math.sin(7 * a));
      const profile = [
        [0, -0.097],
        [0.87, -0.06],
        [0.98, 0],
        [1, 0.06],
        [0.936, 0.17],
        [0.82, 0.364],
        [0.667, 0.553],
        [0.529, 0.675],
        [0.27, 0.77],
        [0.14, 0.792],
        [0, 0.797],
      ];
      profile.forEach(([t, h], j) => {
        const v = t < 0.1 ? 0 : Math.sin(a * 4 + 0.7) * 0.052 * t;
        p.push(d * Math.cos(a) * t, r * (h + v), d * Math.sin(a) * t);
        const color0 = col(0xfff5db)
          .lerp(tint, smooth(2, 9, j))
          .multiplyScalar(i % 2 && j < 3 ? 0.69 : rand(0.94, 1.06));
        c.push(color0.r, color0.g, color0.b);
        const b = i * 11 + j;
        if (i && j) idx.push(b - 12, b - 1, b, b - 12, b, b - 11);
      });
    }
    mesh(k, geometry(p, idx, c), cap);
  }
  for (const [x, z, h, r, c] of [
    [-2.67, -0.245, 1.37, 0.38],
    [-2.302, 0.17, 1.14, 0.287],
    [-2.86, 0.82, 0.48, 0.17],
    [-2.53, 0.791, 0.36, 0.13],
    [-2.178, 1.16, 0.26, 0.1],
    [3.328, 0.527, 0.54, 0.215, 0xc4501b],
    [3.05, 0.42, 0.392, 0.153, 0xc86b2a],
    [3.451, 0.831, 0.28, 0.102],
    [1.38, -1.211, 0.47, 0.145],
    [1.142, -1.18, 0.33, 0.11],
    [-1.972, 3.037, 0.26, 0.12],
  ])
    spawn(x, z, h, r, c);
  for (let i = 0; i < 19; i++) {
    const z = rand(-11.4, -2.55),
      x = lane(z) + pick([-1, 1]) * rand(1.93, 2.82),
      h = rand(0.27, 1.25);
    spawn(x, z, h, h * rand(0.21, 0.36));
  }
  batch(group0);
}
function wildflowers(scene, leaves) {
  const g = group(scene),
    heart = mat(0xf7aa20),
    stem = col(0x74842b);
  for (const [cx, cz, h] of [
    [-2.293, 1.47, 0.41],
    [-3.46, -1.39, 0.75],
    [1.062, -1.09, 0.52],
    [3.12, 0.801, 0.37],
    [2.89, 2.12, 0.37],
    [-1.715, 3.3, 0.52],
    [-2.54, 5, 0.83],
    [2.46, 5.24, 0.74],
  ]) {
    for (let j = 0; j < 12; j++) {
      const x = cx + rand(-0.33, 0.33),
        z = cz + rand(-0.39, 0.39),
        y = height(x, z) - 0.064,
        hh = h * rand(0.61, 1.35),
        v: XYZ = [x + rand(-0.18, 0.18), y + hh, z];
      leaves.stem([x, y, z], v, 0.006, stem);
      const r = rand(0.04, 0.106),
        color = col(pick([0xffecb7, 0xfffaf2, 0xffedd1, 0xffdb69])).multiplyScalar(2.11);
      ball(g, heart, ...v, r * 0.284, r * 0.23, r * 0.284, 8);
      for (let k = 0; k < 9; k++) {
        const a = (k * TAU) / 9;
        leaves.blade(
          ...v,
          a,
          r,
          r * (-Math.cos(a) * 0.61 + rand(-0.11, 0.29)),
          r * 0.14,
          r * 0.251,
          color,
          3,
        );
      }
    }
  }
  batch(g);
  g.name = '林下花蕊';
}

// Trailing vines cling to the tree house. Overhead leaves all grow on the canopy branches.
export function understory(scene) {
  const leaves = new Leaves();
  for (let i = 0; i < 39; i++) {
    const a = rand(-1.32, 0.4),
      r = rand(3.06, 3.18);
    const rootY = rand(3.3, 6.01),
      wave = rand(0, TAU),
      dt = rand(0.067, 0.124);
    const f = Math.abs(a + 0.55);
    let prev,
      alo = rand(0.17, 0.31);
    for (let j = 0; j < 41; j++) {
      const h = rootY - j * dt;
      if (h < (f < 0.42 ? 2.54 : 2.63) + Math.cos(wave) * 0.54 + 0.27 * Math.cos(7 * a)) break;
      const angle = a + 0.025 * Math.sin(wave + j * 0.57),
        R = r + 0.052 * Math.cos(j * 0.53 + wave);
      const v: XYZ = [4.48 + R * Math.sin(angle), h, -3.78 + R * Math.cos(angle)];
      const anchor = prev ?? [4.48 + 2.5 * Math.sin(angle), h + 0.3, -3.78 + 2.5 * Math.cos(angle)];
      leaves.stem(anchor, v, 0.013, col(0x6b6620));
      const size = alo * (1 - (0.46 * j) / 41);
      leaves.blade(
        ...v,
        angle + (j % 2 ? 1 : -1) * rand(0.63, 1.65),
        size * 0.8,
        -size * 0.76,
        size * 0.23,
        size * 0.37,
        plantColor().multiplyScalar(rand(0.59, 1.66)),
        6,
        rand(-0.7, 0.6),
      );
      prev = v;
    }
  }
  leaves.flush(scene, true, '树屋垂藤');
  setSeed(3127053994); // Original forest floor after the old detached leaf clusters.
  // Fallen leaves sit directly on the sampled ground.
  for (let i = 0; i < 326; i++) {
    const z = rand(-8, 8),
      x = lane(z) + rand(-3, 3);
    if (Math.abs(x - lane(z)) < 1.61 && rand() < 0.72) continue;
    const a = rand(0, TAU),
      r = rand(0.058, 0.24);
    const y = height(x, z) + 0.004,
      y2 = height(x + r * Math.sin(a), z + r * Math.cos(a)) + 0.006;
    leaves.blade(
      x,
      y,
      z,
      a,
      r,
      y2 - y,
      0.021,
      r * 0.264,
      col(pick([0x8e480b, 0xac5d17, 0xcc8824, 0x723319, 0xb99522])),
      6,
      rand(-0.68, 0.68),
    );
  }
  leaves.flush(scene, true, '林地落叶');
  const vertices = [],
    tints = [];
  for (let i = 0; i < 184; i++) {
    const x = rand(-5.7, 5.5),
      y = rand(0.12, 4.8),
      z = rand(-10, 4.7);
    if (x > -0.9 && x < 2 && y < 2.06 && z > -0.1) continue;
    vertices.push(x, y, z);
    tints.push(rand(0.41, 2.6));
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  g.setAttribute('size', new T.Float32BufferAttribute(tints, 1));
  const dust = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { scale: { value: 1 } },
    vertexShader: `attribute float size;varying float light;uniform float scale;void main(){
   vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;
   gl_PointSize=max(1.,size*scale*16./(-p.z));light=size*.44;
  }`,
    fragmentShader: `varying float light;void main(){
   float v=length(gl_PointCoord-.5);
   gl_FragColor=vec4(1.65,1.21,.41,light*(1.-smoothstep(.0,.5,v)));
  }`,
  });
  scene.add(new T.Points(g, dust));
  for (let i = 0; i < 1380; i++) {
    const z = rand(7.1, 14.7),
      x = lane(z) + pick([-1, 1]) * rand(1.77, 4.24),
      y = height(x, z) - 0.03;
    for (let k = 0; k < 7; k++) leaves.grass(x, y, z, rand(0, TAU), rand(0.126, 0.58), plantColor());
  }
  leaves.flush(scene);
  return dust;
}

// Continue the wooded banks around the reverse side of the road. Reuse the
// leaf and mushroom shapes at a lower density outside the original clearing.
export function woodland(scene, maps, obstacles) {
  const green = new Leaves();
  const rocks = stoneFinish(maps, 'forest');
  const boulders = new T.InstancedMesh(fracture(14.7, n, 3), rocks, 185);
  const temp = new T.Object3D();
  for (let i = 0; i < boulders.count; i++) {
    const z = rand(-8, 23),
      x = lane(z) + pick([-1, 1]) * rand(z < 7 ? 4.27 : 2.24, 11);
    const r = rand(0.13, 1.16);
    temp.position.set(x, height(x, z) - r * 0.25, z);
    temp.rotation.set(rand(-0.39, 0.39), rand(0, TAU), rand(-0.39, 0.39));
    temp.scale.set(r, r * rand(0.48, 0.82), r * rand(0.77, 1.44));
    temp.updateMatrix();
    if (r > 0.3)
      obstacles.push({
        x,
        z,
        r: Math.max(temp.scale.x, temp.scale.z) * 0.88,
        top: temp.position.y + temp.scale.y,
        name: '岩石',
      });
    boulders.setMatrixAt(i, temp.matrix);
    boulders.setColorAt(i, col(0xe7e6b5).multiplyScalar(rand(0.37, 0.86)));
  }
  boulders.castShadow = boulders.receiveShadow = true;
  scene.add(boulders);
  boulders.name = '林地巨石';
  for (let k = 0; k < 1900; k++) {
    const z = rand(-14, 21),
      x = lane(z) + pick([-1, 1]) * rand(z < 7 ? 4.8 : 1.81, 11.42);
    const y = height(x, z) - 0.052,
      r = rand(0.24, 1.03),
      color = plantColor().multiplyScalar(rand(0.4, 1.05));
    for (let j = 0; j < 7; j++) {
      const a = (TAU * j) / 7 + rand(-0.3, 0.3);
      green.blade(
        x,
        y,
        z,
        a,
        r * rand(0.44, 1),
        r * rand(0.2, 1),
        0.18 * r,
        0.127 * r,
        color,
        4,
        rand(-0.4, 0.4),
      );
    }
  }
  green.flush(scene, false);
  for (let j = 0; j < 36; j++) {
    const z = rand(7.12, 17.8),
      x = lane(z) + pick([-1, 1]) * rand(2.5, 5);
    for (let i = 0; i < 6; i++)
      green.fern(
        x,
        height(x, z) - 0.024,
        z,
        (TAU * i) / 6 + rand(-0.21, 0.21),
        rand(0.78, 1.58),
        rand(0.34, 0.93),
      );
  }
  green.flush(scene, true, '林地蕨丛');
  setSeed(482279094); // Keep the original toadstools and trees along the route.
  const cluster = group(scene),
    ivory = mat(0xffedc4, 0.81),
    cap = mat(0xc84114, 0.52),
    gold = mat(0xe5822a, 0.61);
  function toadstool(x, z, h, r, m) {
    obstacles.push({ x, z, r: r * 0.75, top: height(x, z) + h + r * 0.7, name: '蘑菇' });
    const g = group(cluster, x, height(x, z) - 0.048, z);
    g.userData.modelPart = '林边伞菇';
    g.userData.variants = true;
    g.rotation.z = rand(-0.135, 0.135);
    cyl(g, ivory, 0, h * 0.49, 0, h * 0.103, h, h * 0.056);
    ball(g, ivory, 0, h * 0.76, 0, 0.17 * h, h * 0.038, 0.17 * h);
    const top = group(g, 0, h, 0);
    top.rotation.z = rand(-0.17, 0.17);
    ball(top, ivory, 0, -0.032 * r, 0, r * 0.967, r * 0.119, r, 25);
    mesh(top, new T.SphereGeometry(1, 32, 18, 0, TAU, 0, PI / 2), m).scale.set(r, 0.706 * r, r);
    for (let i = 0; i < 30; i++) {
      const a = rand(0, TAU),
        b = rand(0.02, 1.36),
        v = rand(0.027, 0.074) * r;
      const o = ball(
        top,
        ivory,
        r * Math.sin(a) * Math.sin(b),
        r * 0.707 * Math.cos(b),
        r * Math.cos(a) * Math.sin(b),
        v,
        v * 0.33,
        v,
        9,
      );
      o.rotation.set(b, a, 0, 'YXZ');
    }
  }
  for (const [z, side, r] of [
    [7.62, 1, 1.08],
    [10.17, -1, 0.94],
    [14.25, 1, 1.19],
    [-4.77, -1, 0.87],
    [3.15, -1, 0.46],
  ]) {
    const x = lane(z) + side * (z < 4 ? 3.18 : 2.41);
    toadstool(x, z, 1.37 * r, 0.519 * r, cap);
    toadstool(x - side * 0.31, z - 0.546, 0.79 * r, 0.325 * r, cap);
    toadstool(x - side * 0.44, z + 0.25, 0.56 * r, 0.22 * r, gold);
  }
  batch(cluster);
  cluster.name = '林边伞菇群';
}
