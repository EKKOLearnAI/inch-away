import { flexible } from '../../shared/plant-contact.ts';
import { plantBatch, vergePlants } from '../../shared/roadside.ts';
import { vergeStones } from '../../shared/stone.ts';
import { outdoorMaterial, outdoorSurfaces } from '../../shared/outdoor.ts';
import { forestPostOffice, mailbox } from '../../shared/post-office.ts';
import * as T from 'three';
import { PI, TAU, col, pick, rand, mat, group, box, cyl, rod, ball, batch, setSeed } from './lib.ts';
import { height, lane, n } from './ground.ts';
import { bridgeX, bridgeZ, span, deck, stationSite } from './route.ts';
import { runningWater } from './stream.ts';
import { Leaves } from './plants.ts';

// Share small plant meshes within each stretch of verge. The whole road stays
// in world coordinates when the car moves or reverses.
function plantShape(draw) {
  const g = new T.Group(),
    plant = new Leaves();
  draw(plant);
  plant.flush(g, false);
  return g.children[0] as import('three').Mesh;
}
const scatter = vergePlants(height, lane);
function verge(scene, maps, obstacles, endZ) {
  const tuft = plantShape((g) => {
    for (let i = 0; i < 12; i++)
      g.grass(
        rand(-0.1, 0.1),
        0,
        rand(-0.1, 0.1),
        rand(0, TAU),
        rand(0.24, 0.61),
        col(pick([0x82962c, 0xacac47, 0x72902a])),
      );
  });
  const shrub = plantShape((g) => {
    for (let i = 0; i < 15; i++)
      g.blade(
        0,
        0,
        0,
        rand(0, TAU),
        rand(0.35, 0.93),
        rand(-0.19, 0.82),
        0.31,
        rand(0.048, 0.15),
        col(pick([0x5d8225, 0x7b9c2c, 0x516837])),
        4,
        rand(-0.44, 0.45),
      );
  });
  flexible(shrub.material);
  const fern = plantShape((g) => {
    for (let i = 0; i < 6; i++) g.fern(0, 0, 0, (TAU * i) / 6, rand(0.79, 1.35), rand(0.5, 0.91));
  });
  const bloom = plantShape((g) => {
    for (let j = 0; j < 5; j++) {
      const top = [rand(-0.32, 0.32), rand(0.36, 0.88), rand(-0.34, 0.34)];
      g.stem([0, 0, 0], top, 0.009, col(0x677529));
      const size = rand(0.073, 0.134),
        a = rand(0, TAU);
      for (let k = 0; k < 9; k++) {
        const ang = (TAU * k) / 9;
        g.blade(
          ...top,
          ang,
          size,
          (0.25 + Math.cos(ang + a) * 0.61) * size,
          0.022,
          0.032,
          col(0xfff9d4).multiplyScalar(2.31),
          3,
        );
      }
      for (let i = 0; i < 4; i++) g.blade(...top, (PI * i) / 2, 0.037, 0.033, 0.01, 0.03, col(0xe08b09), 2);
    }
  });
  const renderStones = vergeStones(maps, n, true);
  const stone = new T.Mesh(new T.IcosahedronGeometry(1, 0), mat(0x776049, 0.96));
  outdoorMaterial(stone.material);
  const leaf = plantShape((g) => g.blade(0, 0.035, 0, 0, 0.26, 0, 0.054, 0.084, col(0xc17720), 5, 0.12));
  shrub.name = '林间灌丛';
  leaf.name = '林间落叶';
  stone.name = '路边砂砾';
  for (let block = 0; block < 12; block++) {
    const trimmed = -12 - 11 * block <= endZ;
    const grass = [],
      ferns = [],
      bushes = [],
      flowers = [],
      rocks = [],
      fallen = [],
      gravel = [];
    const pos = () => -12 - 11 * block - rand(0, 11);
    for (let j = 0; j < 1400; j++) {
      const z = pos(),
        s = -z;
      if (Math.abs(z - bridgeZ) < span - 0.06) continue;
      const field = s > 62 && s < 92;
      const gold = s >= 92;
      const side = pick([-1, 1]);
      const x = lane(z) + side * (1.74 + rand() ** 1.33 * (field ? 7.5 : 3.8));
      if (s > 115.6 && s < 125.2 && x > 1.08) continue;
      grass.push([x, z, rand(0.48, 1.14), gold ? 0xffae58 : field ? 0xffed86 : 0xc2e5a9]);
      if (j % 4 === 0)
        bushes.push([x + side * 0.57, z, rand(0.24, field ? 0.64 : 1.13), gold ? 0xf9b45f : 0xd7f7cc]);
      if (j % 41 === 0 && !field)
        ferns.push([x + side * 1.06, z, rand(0.57, 1.36), gold ? 0xe79737 : 0xeaffcf]);
      if (j % (field ? 4 : 32) === 0)
        flowers.push([
          x,
          z,
          rand(0.51, field ? 1.54 : 0.95),
          field ? pick([0xffb825, 0xffce35, 0xff8563, 0xfff5d4, 0xf0a1e8]) : gold ? 0xff9d34 : 0xfffbf4,
        ]);
      if (j % 20 === 0) {
        const r = rand(0.17, 1.22),
          rx = x + side * rand(1.58, 6.84);
        if (Math.hypot(rx - stationSite.x, z - stationSite.z) < 5.2) continue;
        rocks.push([rx, z, r, 0xffffff, 0.72]);
        if (!trimmed && r > 0.38)
          obstacles.push({ x: rx, z, r: r * 0.83, top: height(rx, z) + r * 0.72, name: '苔石' });
      }
    }
    for (let j = 0; j < 640; j++) {
      const z = pos(),
        x = lane(z) + rand(-3.13, 3.13);
      if (Math.abs(z - bridgeZ) < span) continue;
      if (j % 2 === 0) gravel.push([x, z, rand(0.018, 0.098), pick([0xffddb6, 0x8f8f7c, 0xab866e]), 0.58]);
      if (j % (-z > 90 ? 2 : 9) === 0)
        fallen.push([x, z, rand(0.32, 1.26), pick([0xffb639, 0xff7c37, 0xfcf674])]);
    }
    if (trimmed) {
      // Preserve the random stream of the mushrooms and windmill meadow.
      for (const items of [grass, bushes, ferns, flowers, rocks, gravel, fallen])
        for (let i = 0; i < items.length; i++) rand();
      continue;
    }
    const parent = group(scene);
    parent.userData.verge = true;
    scatter(parent, tuft, grass, false, 'grass');
    scatter(parent, shrub, bushes);
    scatter(parent, fern, ferns, true, 'fern');
    scatter(parent, bloom, flowers, true, 'flower');
    renderStones(parent, rocks, height, lane);
    scatter(parent, stone, gravel, false);
    scatter(parent, leaf, fallen, false);
  }
}
function mushrooms(scene, obstacles) {
  const caps = [[], [], []];
  for (const [s, side, size] of [
    [16, 1, 1.6],
    [20, -1, 2.05],
    [24, 1, 2.7],
    [28, -1, 1.9],
    [32, 1, 1.44],
    [36, -1, 2.5],
    [39, 1, 1.25],
    [60, -1, 0.77],
    [100, 1, 1.51],
  ]) {
    for (let i = 0; i < 4; i++) {
      const z = -s + (i ? rand(-1.16, 1.16) : 0);
      const x = lane(z) + side * (i ? rand(2.55, 3.71) : 3.35);
      const h = size * (i ? rand(0.22, 0.47) : 1),
        r = h * 0.53;
      const y = height(x, z) - 0.05;
      const lean = side * rand(0.06, 0.27);
      caps[i === 2 ? 2 : i % 2].push([x, y, z, h, h, 0, col(0xfff6e6), lean]);
      // The old 27 hand-placed spots used three samples each. Keep the same
      // stream for every subsequent stem, fence and windmill.
      for (let k = 0; k < 27 * 3; k++) rand();
      obstacles.push({ x, z, r: r * 0.59, top: y + h + 0.65 * r, name: '蘑菇' });
    }
  }
  caps.forEach((rows, variant) => plantBatch(scene, 'cap', rows, variant));
}
function creek(scene, maps, obstacles, oak, trim, iron, glass) {
  const bridge = group(scene, bridgeX, deck, bridgeZ);
  bridge.name = '溪流木桥';
  const rocks = [],
    piers = [];
  const plank = [oak, trim, mat(0xc69c61, 0.77, 0, { map: maps.rough_wood_diff })];
  for (const board of plank) outdoorMaterial(board);
  const count = 30;
  for (let i = 0; i < count; i++) {
    const z = ((i + 0.5) * span * 2) / count - span;
    box(bridge, pick(plank), 0, -0.092, z, 4.32 + rand(-0.05, 0.05), 0.18, 0.356, 0.018);
    for (const x of [-1.68, 1.68]) cyl(bridge, iron, x, -0.002, z, 0.026, 0.012, 0.026, 8);
  }
  for (const side of [-1, 1]) {
    const x = 1.99 * side;
    for (const y of [0.4, 0.86]) box(bridge, oak, x, y, 0, 0.13, 0.13, span * 2 + 0.18, 0.018);
    box(bridge, trim, x, -0.21, 0, 0.26, 0.48, span * 2);
    for (let j = -3; j <= 3; j++) {
      const z = (span * j) / 3;
      piers.push([x, z, 0.15]);
      box(bridge, oak, x, -0.12, z, 0.24, 2.34, 0.24, 0.022);
      box(bridge, iron, x, 1.05, z, 0.283, 0.088, 0.283, 0.015);
      if (j % 3 === 0) {
        box(bridge, glass, x, 1.26, z, 0.225, 0.36, 0.225, 0.016);
        cyl(bridge, iron, x, 1.5, z, 0.275, 0.18, 0.055, 4).rotation.y = PI / 4;
      }
    }
    for (let i = -14; i <= 14; i++)
      obstacles.push({ x: bridgeX + x, z: bridgeZ + i * 0.39, r: 0.125, top: deck + 0.99, name: '桥栏' });
    for (let i = 0; i < 47; i++) {
      const X = side * rand(2.52, 14.3),
        z = rand(-4.85, 4.85),
        r = rand(0.08, 0.51);
      rocks.push([X, z, r]);
    }
  }
  batch(bridge);
  return runningWater(bridge, maps, rocks, piers);
}

function meadow(scene, obstacles, oak, trim, iron, glass) {
  const fence = group(scene);
  fence.name = '花坡木栅栏';
  for (const [side, start, end] of [
    [-1, 64, 80],
    [1, 76, 91],
    [-1, 93, 102],
  ]) {
    let prev;
    for (let s = start; s <= end; s += 1.59) {
      const z = -s,
        x = lane(z) + side * 2.37,
        y = height(x, z);
      box(fence, trim, x, y + 0.26, z, 0.14, 1.03, 0.14, 0.015);
      if (prev)
        for (const dy of [0.18, 0.57]) {
          const [a, b, c] = prev;
          rod(fence, oak, [a, b + dy, c], [x, y + dy, z], 0.057);
        }
      obstacles.push({ x, z, r: 0.12, top: y + 0.81, name: '木栅栏' });
      if (prev)
        for (let j = 1; j < 4; j++)
          obstacles.push({
            x: prev[0] + ((x - prev[0]) * j) / 4,
            z: prev[2] + ((z - prev[2]) * j) / 4,
            r: 0.082,
            top: y + 0.68,
            name: '木栅栏',
          });
      prev = [x, y, z];
    }
  }
  batch(fence);
  const z = -82.4,
    x = lane(z) + 4.19,
    y = height(x, z) - 0.52;
  const mill = group(scene, x, y, z);
  mill.name = '花坡风车';
  mill.rotation.y = -0.27;
  mill.scale.setScalar(0.82);
  const plaster = mat(0xffe6ae, 0.85),
    roof = mat(0xb33817, 0.73);
  cyl(mill, plaster, 0, 1.94, 0, 1.62, 5.68, 1.045, 24);
  cyl(mill, roof, 0, 5.51, 0, 1.38, 1.72, 0.06, 24);
  ball(mill, trim, 0, 6.4, 0, 0.135);
  for (const h of [1.25, 2.68]) {
    const d = 1.4 - 0.1 * h;
    box(mill, trim, 0, h, d + 0.12, 0.72, 0.91, 0.16, 0.05);
    box(mill, glass, 0, h, d + 0.212, 0.54, 0.75, 0.065);
    box(mill, iron, 0, h, d + 0.261, 0.05, 0.75, 0.045);
    box(mill, iron, 0, h, d + 0.261, 0.55, 0.05, 0.045);
  }
  const fan = group(mill, 0, 4.21, 1.73);
  for (let j = 0; j < 4; j++) {
    const g = group(fan);
    g.rotation.z = PI * j * 0.5 + 0.66;
    box(g, oak, 0, 1.6, 0, 0.14, 3.37, 0.11);
    box(g, plaster, 0.31, 2.02, -0.037, 0.56, 2.28, 0.054);
    box(g, roof, 0.31, 3.02, 0.01, 0.56, 0.21, 0.087);
    for (let i = 0; i < 7; i++) box(g, trim, 0.31, 0.89 + i * 0.38, 0.012, 0.63, 0.034, 0.044);
    box(g, trim, 0.599, 2.02, 0.012, 0.04, 2.38, 0.045);
  }
  cyl(fan, iron, 0, 0, 0, 0.26, 0.55, 0.26).rotation.x = PI / 2;
  fan.removeFromParent();
  outdoorMaterial(roof, 'tile');
  batch(mill);
  batch(fan);
  mill.add(fan);
  scene.userData.sails = fan;
  obstacles.push({ x, z, r: 1.7, top: Infinity, name: '风车' });
}
function station(scene, obstacles, oak, iron, glass) {
  forestPostOffice(scene, stationSite, height, obstacles);
  const posts = group(scene);
  posts.name = '路灯与邮筒';
  for (const [s, side] of [
    [18, -1],
    [43, 1],
    [64, -1],
    [93, 1],
    [110, -1],
    [116.6, 1],
  ]) {
    const z = -s,
      x = lane(z) + side * 2.16,
      y = height(x, z);
    const g = group(posts, x, y, z);
    g.userData.modelPart = s >= 110 ? '林间邮筒' : '六角路灯';
    g.rotation.y = -side * 0.48;
    box(g, oak, 0, 0.65, 0, 0.154, 1.61, 0.154, 0.018);
    if (s >= 110) {
      mailbox(g);
    } else {
      const lamp = group(g, 0, 1.72);
      cyl(lamp, iron, 0, -0.25, 0, 0.235, 0.08, 0.27, 6);
      cyl(lamp, glass, 0, 0, 0, 0.171, 0.45, 0.22, 6);
      cyl(lamp, iron, 0, 0.31, 0, 0.337, 0.188, 0.049, 6);
    }
    obstacles.push({ x, z, r: 0.23, top: y + 1.92, name: s >= 110 ? '邮筒' : '路灯' });
  }
  batch(posts);
  outdoorSurfaces(posts);
}
export function valley(scene, maps, obstacles, endZ) {
  setSeed(3282004833); // First-edition layout of the valley, independent of the canopy.
  const oak = mat(0xf6c591, 0.82, 0, { map: maps.rough_wood_diff });
  oak.color.multiplyScalar(2.17);
  const trim = mat(0xf0bc7b, 0.74, 0, { map: maps.rough_wood_diff });
  trim.color.multiplyScalar(4.08);
  const iron = mat(0x453428, 0.58, 0.34);
  const glass = mat(0xffd387, 0.24, 0.04, { emissive: 0xffa43b, emissiveIntensity: 4.83 });
  const materials = [oak, trim, iron, glass] as const;
  verge(scene, maps, obstacles, endZ);
  mushrooms(scene, obstacles);
  const updateCreek = creek(scene, maps, obstacles, ...materials);
  meadow(scene, obstacles, ...materials);
  station(scene, obstacles, oak, iron, glass);
  return updateCreek;
}
