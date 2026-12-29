import { fracture, stoneFinish } from '../../shared/stone.ts';
import { outdoorMaterial } from '../../shared/outdoor.ts';
import { freshRoad } from '../../shared/accumulation.ts';
import { skyUniforms } from '../../shared/sky.ts';
import * as T from 'three';
import { lane, bridgeZ, bridgeX, span, deck, exitZ, stationSite } from './route.ts';
export { lane } from './route.ts';
import { TAU, mat, col, geometry, mesh, smooth, rand, clamp, readDisplacement, setSeed } from './lib.ts';
import { SimplexNoise } from 'three/addons/math/SimplexNoise.js';
setSeed(1377);
const noise = new SimplexNoise({ random: rand });
export const n = (x, z) => noise.noise(x, z);
export const rut = (x, z) => Math.abs(Math.abs(x - lane(z)) - 0.704);
export const bank = (x, z) => smooth(1.42, 2.52, Math.abs(x - lane(z)) + 0.27 * n(x * 0.81, z * 0.81));
const startHill = (z) =>
  0.033 * Math.max(-z - 1, 0) +
  1.15 * smooth(3, 17, -z) +
  1.7 * smooth(10, 23, z) +
  0.13 * Math.sin(0.61 * z) * smooth(2, 9, Math.abs(z));
const hill = (z) => {
  const s = -z;
  if (s <= 13) return startHill(z);
  const ridge =
    1.38 + 0.6 * Math.sin((s - 13) * 0.194) + 0.64 * smooth(64, 82, s) - 0.44 * smooth(90, 106, s);
  const shore = smooth(11, span - 0.1, Math.abs(z - bridgeZ));
  return T.MathUtils.lerp(T.MathUtils.lerp(startHill(z), ridge, smooth(13, 21, s)), deck, shore);
};
// Puddles in the ruts. Keep the bridge and its ramps dry.
export const roadPools = [
  [5.19, -0.05, 1.22, 1.68],
  [-0.84, -0.54, 0.55, 1.05],
  [-2.61, 0.41, 0.75, 1.08],
  [-6.14, -0.15, 1.1, 1.09],
  [-16.7, 0.31, 0.89, 1.16],
  [-24.7, -0.12, 1.29, 2.14],
  [-31.6, -0.55, 0.66, 1.19],
  [-42.2, 0.08, 1.3, 1.52],
  [-61.9, -0.49, 0.81, 1.31],
  [-73.7, 0.42, 0.78, 1.05],
  [-84.14, -0.18, 1.15, 1.85],
  [-96.5, 0.04, 1.26, 1.57],
  [-105.1, 0.38, 0.87, 1.1],
];
function basinDistanceSq(x, z) {
  const u = x - lane(z);
  if (Math.abs(u) > 1.55) return 2;
  let d = 2;
  for (const [at, offset, w, h] of roadPools) {
    if (Math.abs(z - at) < h * 1.3) d = Math.min(d, ((u - offset) / w) ** 2 + ((z - at) / h) ** 2);
  }
  return d;
}
function basin(x, z, d = basinDistanceSq(x, z)) {
  if (d === 2) return 0;
  return smooth(1.25, 0.46, d + 0.125 * n(x * 2.4, z * 2.7) + 0.05 * n(x * 6, z * 6));
}
export const poolLevel = (z) => hill(z) - 0.006;
export function waterHeight(x, z, bed = height(x, z)) {
  if (z < -108 || Math.abs(z - bridgeZ) < span + 0.45) return bed;
  const pool = basin(x, z);
  const side = x > lane(z) ? 1 : -1;
  const rutLevel = -0.052 + 0.017 * Math.sin(3.12 * z + side * 3) + 0.007 * n(x, z);
  const fill = smooth(0, 0.64, pool);
  const coverage = Math.max(fill, 1 - smooth(0.14, 0.24, rut(x, z)));
  const level = T.MathUtils.lerp(hill(z) + rutLevel, poolLevel(z), fill);
  return bed + Math.max(0, level - bed) * coverage;
}
let textureHeight;
// The mesh follows the riverbed. Wheel contacts follow the planks above it.
export function height(x, z) {
  if (Math.abs(z - bridgeZ) <= span && Math.abs(x - bridgeX) < 2.16) return deck;
  return terrain(x, z);
}
export function terrain(x, z) {
  const ed = bank(x, z),
    far = smooth(1.5, 6, Math.abs(x - lane(z)));
  const t = rut(x, z),
    r = 1 - smooth(0.065, 0.288, t + 0.048 * n(x * 5, z * 3));
  const front = smooth(3.27, 1.92, Math.hypot(x - 2.78, (z - 0.01) * 0.84));
  const h =
    hill(z) +
    0.05 * n(0.7 * x, 0.7 * z) +
    0.033 * n(x * 1.84, z * 1.84) +
    0.012 * n(x * 5, z * 5) +
    0.07 * textureHeight(x / 4.75, -z / 4.75) -
    r * 0.082 +
    0.035 * (1 - smooth(0.2, 0.45, t)) +
    ed * (0.19 + 0.136 * n(x * 1.1, z * 1.1)) +
    far * (1.12 + 0.63 * n(x * 0.39, z * 0.39) + 0.4 * n(x * 0.14, z * 0.17));
  const natural = h * (1 - front) + front * (0.063 + 0.017 * n(x * 2, z * 2));
  const d = basinDistanceSq(x, z);
  const amount = basin(x, z, d);
  let floor = natural * (1 - amount) + amount * (hill(z) - 0.042 + 0.017 * n(x * 3, z * 3) - 0.014 * r);
  // Shape the depression independently of the noisy shoreline. The axles
  // roll down the sloping bed in turn, with the deepest part in the tracks.
  const hollow = smooth(1.12, 0.29, d);
  floor -= hollow * (0.046 + 0.014 * smooth(0.33, 0.065, t));
  const river = Math.abs(z - bridgeZ);
  if (river < span + 2) {
    const u = Math.abs(x - bridgeX);
    const bank = river + smooth(1.93, 5, u) * (0.48 * n(x * 0.64, z * 0.39) + 0.38 * n(x * 0.17, z));
    floor = T.MathUtils.lerp(
      floor,
      deck + 0.19 * n(x * 0.51, z * 0.6) * smooth(1.73, 3.3, u),
      smooth(span + 1.9, span, river),
    );
    // Narrow the creek into a bend before the far trees. Blend the shoals
    // into the original banks without moving the wheel surface or the ramps.
    const bend = smooth(8, 16, u);
    const shore = bank + bend * (1.9 + 1.55 * Math.sign(z - bridgeZ) * Math.sign(x - bridgeX));
    const channel = smooth(span - 0.03, span - 1.23 - 0.68 * smooth(2.2, 6, u), shore);
    const depth = 1.16 + 0.14 * n(x * 0.61, z * 0.9) - smooth(12.2, 14.6, u) * (1.22 + 0.3 * n(x, z));
    floor -= T.MathUtils.lerp(
      1.22 * smooth(span - 0.03, span - 1.23, bank),
      depth * channel,
      smooth(span, span - 0.65, river),
    );
  }
  if (z < -109)
    floor = T.MathUtils.lerp(
      floor,
      stationSite.y + 0.042 * n(x * 0.44, z * 0.32),
      smooth(5.9, 3.65, Math.hypot(x - stationSite.x, z - stationSite.z)),
    );
  return floor;
}
export function forestFinish(x, z, t, ed) {
  const wet = clamp(1.13 - smooth(0.05, 0.33, t) - 0.27 * n(4 * x, z) - 0.17 * n(16 * x, 14 * z)) * (1 - ed);
  const tint = (1 + 0.28 * n(0.325 * x, 0.325 * z) + 0.14 * n(1.64 * x, 1.64 * z)) * (1 - 0.52 * ed);
  return { wet, tint, litter: clamp(0.13 + ed + 0.19 * n(x, z)) };
}

export function prepareFloor(maps) {
  textureHeight = readDisplacement(maps);
  return textureHeight;
}
export function ground(scene, maps, onlyBlock?) {
  if (onlyBlock == null || !textureHeight) prepareFloor(maps);
  const park = new T.Vector4(),
    wheelOffset = new T.Vector2();
  const material = mat(0xffffff, 1, 0, {
    map: maps.brown_mud_02_diff,
    normalMap: maps.brown_mud_02_nor_gl,
    normalScale: new T.Vector2(1.21, 1.21),
    vertexColors: true,
  });
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, skyUniforms);
    s.uniforms.litter = { value: maps.mud_forest_diff };
    s.uniforms.park = { value: park };
    s.uniforms.wheelOffset = { value: wheelOffset };
    s.vertexShader =
      'attribute vec2 terrain; varying vec2 vTerrain;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvTerrain=terrain;');
    s.fragmentShader =
      'uniform vec4 packDepth;\n' +
      'varying vec2 vTerrain; uniform float rain; uniform sampler2D litter; uniform vec4 park; uniform vec2 wheelOffset;\n' +
      s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
    vec3 mud=texture2D(map,vMapUv).rgb;
    vec3 leaves=texture2D(litter,vMapUv*.84).rgb;
    diffuseColor.rgb*=mix(mud*vec3(1.57,1.21,.96),leaves*vec3(1.3,1.6,1.1),vTerrain.y);
    diffuseColor.rgb*=1.-.41*vTerrain.x;
    ${freshRoad}
    vec2 local=(vMapUv*vec2(4.75,-4.75)-park.xy);
    local=abs(mat2(park.z,park.w,-park.w,park.z)*local);
    float contact=length((local-wheelOffset)*vec2(1.22,1.));
    float shade=1.-smoothstep(.28,1.,length(local*vec2(1.09,.566)));
    diffuseColor.rgb*=1.-.83*max(shade,1.-smoothstep(.04,.33,contact));
   `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
    float roughnessFactor=mix(.86-.38*damp*(1.-fresh),.255,vTerrain.x);
   `,
        );
  };
  // Sample the tyre tracks densely. The shoulders fan out toward the horizon.
  // Rows overlap by one on both sides to give the joins identical normals.
  const dx = [];
  for (let i = -122; i <= 122; i++) {
    const k = Math.abs(i),
      edge = Math.max(0, k - 65);
    dx.push(Math.sign(i) * (k * 0.04 + edge * edge * 0.0018 + Math.max(0, k - 97) ** 2 * 0.046));
  }
  const cols = dx.length;
  for (let block = 0; block < 22; block++) {
    if (onlyBlock != null && block !== onlyBlock) continue;
    const pts = [],
      inds = [],
      uv = [],
      colors = [],
      extra = [];
    const base = exitZ - 42 + block * 10;
    const rows = base < -124 || base >= 21 ? 48 : 220;
    for (let j = -1; j <= rows + 1; j++) {
      const z = base + (j * 10) / rows,
        center = lane(z);
      for (let i = 0; i < cols; i++) {
        const x = center + dx[i],
          t = rut(x, z),
          ed = bank(x, z),
          y = terrain(x, z);
        const { wet, tint, litter } = forestFinish(x, z, t, ed);
        pts.push(x, y, z);
        colors.push(tint, tint * (1 + 0.22 * ed), tint);
        uv.push(x / 4.75, -z / 4.75);
        extra.push(wet, litter);
        const k = (j + 1) * cols + i;
        if (i && j >= 0) inds.push(k - cols - 1, k - 1, k, k - cols - 1, k, k - cols);
      }
    }
    const g = geometry(pts, inds, colors, uv);
    g.setDrawRange(6 * (cols - 1), rows * 6 * (cols - 1));
    g.setAttribute('terrain', new T.Float32BufferAttribute(extra, 2));
    mesh(scene, g, material, 0, 0, 0, false).name = 'Forest floor';
  }
  return (x, z, a, offset) => {
    park.set(x, z, Math.cos(a), Math.sin(a));
    wheelOffset.copy(offset);
  };
}
export function stones(scene, maps, obstacles) {
  const rock = stoneFinish(maps, 'forest');
  const pebble = mat(0xffffff, 0.83);
  outdoorMaterial(rock);
  outdoorMaterial(pebble);
  const dummy = new T.Object3D();
  for (let type = 0; type < 5; type++) {
    const geo = fracture(type * 4.37 + 0.16, n, type < 2 ? 1 : 4);
    const o = new T.InstancedMesh(geo, type < 2 ? pebble : rock, type < 2 ? 1150 : 144);
    let num = 0;
    for (let i = 0; i < o.count; i++) {
      const z = rand(-14, 6),
        x = lane(z) + rand(-1, 1) * (type < 2 ? 2.75 : 6),
        d = Math.abs(x - lane(z));
      if ((d < 1.6 && rand() < 0.73) || Math.hypot(x - 2.45, z) < 1.54) continue;
      if (
        type >= 2 &&
        (d < 1.95 || Math.hypot(x - 2.78, (z - 0.01) * 0.84) < 2.83 || (x > 1 && z > -0.5 && z < 4.5))
      )
        continue;
      const r =
        type < 2
          ? 0.011 + 0.103 * Math.pow(rand(), 4)
          : rand(0.045, 0.27) + Math.max(0, d - 2.22) * rand(0.01, 0.24);
      dummy.position.set(x, height(x, z) - r * 0.246 - 0.012, z);
      dummy.rotation.set(rand(-0.25, 0.25), rand(0, TAU), rand(-0.24, 0.24));
      dummy.scale.set(r, r * rand(0.38, 0.8), r * rand(0.62, 1.47));
      dummy.updateMatrix();
      if (type >= 2 && r > 0.22)
        obstacles.push({ x, z, r: r * 0.89, top: dummy.position.y + dummy.scale.y, name: '石块' });
      o.setMatrixAt(num, dummy.matrix);
      const color =
        type < 2 ? col(0x382417).lerp(col(0x8b6a4b), rand()) : col(0xbccb73).lerp(col(0xe9dabe), rand());
      o.setColorAt(num++, color.multiplyScalar(rand(0.32, 0.86)));
    }
    o.count = num;
    o.name = type < 2 ? '树屋碎石' : '树屋苔石';
    o.castShadow = o.receiveShadow = true;
    scene.add(o);
  }
}
