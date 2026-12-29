import { flexible } from '../../shared/plant-contact.ts';
import { fracture } from '../../shared/stone.ts';
import { plantBatch, selectPlants } from '../../shared/roadside.ts';
import { extended } from '../../segment-04/src/path.ts';
import { looseLeaves } from './leaf-kick.ts';
import { patches, viewRange } from './visibility.ts';
import * as T from 'three';
import { col, group, rand, pick, setSeed, smooth, TAU, vec, mat } from '../../shared/lib.ts';
import { firs, surfaceHeight } from '../../segment-02/src/foothills.ts';
import { height, n } from '../../segment-02/src/ground.ts';
import { grove, Twigs, rush, botanicalMaterial } from './botany.ts';
import { Tree, mapleLeaves, treeMaterial } from './foliage.ts';
import { section, bay } from './route.ts';

const move = (v, a, r, h) => vec(v.x + r * Math.sin(a), v.y + h, v.z + r * Math.cos(a));
const bark = col(0x4f2c26);
export const reds = [0x922719, 0xcc3816, 0xb8420a, 0xff601b, 0xff9a29];
export const golds = [0xa4550c, 0xdb860c, 0xf5a61a, 0xffbb29, 0xffdf65];
export const greens = [0x304328, 0x485029, 0x556936, 0x7f862b, 0x9b9c33];

// A crooked leader and spreading, tapered forks. Darker shoots hang under
// each fork while the uppermost stems catch the light.
export function maple(palette, distant = false) {
  const tree = new Tree();
  const bark = col(0xe7c2a2);
  const trunk = tree.limb(
    [
      vec(0, -0.13, 0),
      vec(-0.009, 0.09, 0.018),
      vec(-0.019, 0.21, 0.03),
      vec(0.033, 0.417, 0.004),
      vec(-0.03, 0.62, -0.02),
      vec(0.011, 0.83, 0.057),
    ],
    0.039,
    0.005,
    bark,
    distant ? 5 : 10,
    15,
  );
  if (!distant) {
    for (let j = 0; j < 6; j++) {
      const a = j * 2.4;
      tree.limb(
        [trunk[4], move(trunk[4], a, 0.041, -0.11), move(trunk[4], a + 0.24, 0.122, -0.22)],
        0.023,
        0.003,
        bark,
        5,
        4,
      );
    }
  }
  for (let j = 0; j < 11; j++) {
    const u = j / 11,
      a = j * 2.4 + rand(-0.36, 0.36);
    const base = trunk[5 + j];
    const r = (0.324 - 0.169 * u) * rand(0.78, 1.19);
    const elbow = move(base, a + 0.19, r * 0.58, 0.139 - 0.052 * u);
    const end = move(elbow, a - 0.35, r * 0.45, rand(0.061, 0.13));
    const bough = tree.limb([base, elbow, end], 0.019 - u * 0.012, 0.003, bark, distant ? 3 : 6, 6);
    for (let i = 0; i < (distant ? 3 : 6); i++) {
      const from = bough[distant ? 2 + 2 * i : i + 1];
      const d = a + (i % 2 ? 1 : -1) * rand(0.3, 1.86);
      const tip = move(from, d, rand(0.056, 0.16), rand(0.078, 0.159));
      tree.limb(
        [from, move(from.clone().lerp(tip, 0.5), d + 1.5, 0.017, -0.009), tip],
        0.0058,
        0.0014,
        bark,
        3,
        distant ? 1 : 2,
      );
      const light = rand(1.05, 1.56) * (0.93 + 0.32 * u);
      const shade = col(pick(palette.slice(0, 3))).multiplyScalar(light);
      const lit = col(pick(palette.slice(2))).multiplyScalar(light);
      const spread = rand(0.105, 0.16) * (distant ? 1.27 : 1);
      for (let k = 0; k < (distant ? 5 : 10); k++) {
        const spin = d + k * 2.4;
        const reach = spread * rand(0.61, 1.24);
        const lift = rand(-0.57, 0.6);
        const leaf = move(tip, spin, reach, reach * lift);
        const color = shade.clone().lerp(lit, rand(0.53, 0.85) + 0.24 * lift);
        tree.spray(
          mapleLeaves,
          tip,
          leaf,
          reach * rand(0.77, 1.18),
          reach * rand(0.08, 0.25),
          rand(-0.4, 0.4),
          shade,
          color.multiplyScalar(1.62),
        );
      }
    }
  }
  return tree.build();
}

function azalea() {
  const t = new Twigs();
  for (let j = 0; j < 21; j++) {
    const a = j * 2.4;
    const origin = vec(0, -0.137, 0);
    const tip = move(origin, a, rand(0.14, 0.56), rand(0.32, 0.74));
    const shade = col(pick(greens.slice(0, 3))),
      lit = col(pick(greens.slice(2)));
    t.branch(origin, tip, 0.024, 0.01, bark, null, 3);
    for (let i = 0; i < 6; i++) {
      const from = origin.clone().lerp(tip, 0.43 + i * 0.102);
      t.fan(from, move(from, a + i * 2.39, rand(0.13, 0.27), rand(0.027, 0.145)), 0.082, lit, shade, 0.069);
    }
    if (j % 3) {
      const petal = col(pick([0xfa9223, 0xfcd15d, 0xee6129, 0xf0b441]));
      for (let i = 0; i < 7; i++) t.bud(move(tip, i * 2.4, 0.072, rand(0.032, 0.088)), 0.047, petal, 0.76);
    }
  }
  return t.build();
}

function fallenMaple() {
  const t = new Twigs();
  const start = vec(0, 0.016, 0),
    warm = col(0xffb447),
    rust = col(0xbf4812);
  for (let j = -2; j <= 2; j++)
    t.fan(start, move(start, j * 0.74, 0.088 - 0.013 * Math.abs(j), 0.008), 0.022, warm, rust, 0.013);
  return t.build();
}

// Leaves start in the actual crowns and drift down the slope. Stagger
// release times and tumbling axes to avoid moving a flat curtain of leaves.
function breeze(parent, treeLists, leaf) {
  const leaves = [];
  setSeed(735195);
  for (const [x, y, z, w, h] of treeLists.slice(0, 2).flat()) {
    if (Math.abs(x - section(-z).x) > 11) continue;
    for (let j = 0; j < 9; j++) {
      leaves.push({
        x: x + rand(-0.29, 0.29) * w,
        y: y - 0.15,
        z: z + rand(-0.27, 0.31) * w,
        height: h * rand(0.54, 0.91),
        dx: rand(-5.24, -1.87),
        phase: rand(0, TAU),
        speed: rand(0.089, 0.154),
        size: rand(0.55, 1.23),
        shade: col(pick([0xff9451, 0xffbd49, 0xff5e24, 0xffdd6a])).multiplyScalar(rand(1.37, 2.41)),
      });
    }
  }
  const material = new T.MeshBasicMaterial({ side: T.DoubleSide });
  const swarm = new T.InstancedMesh(leaf, material, leaves.length);
  swarm.name = '风中枫叶';
  swarm.frustumCulled = false;
  swarm.instanceMatrix.setUsage(T.DynamicDrawUsage);
  swarm.layers.set(2);
  parent.add(swarm);
  leaves.forEach((l, i) => swarm.setColorAt(i, l.shade));
  const t = new T.Object3D();
  let age = 0;
  return (s, dt) => {
    age += dt;
    let count = 0;
    for (const a of leaves) {
      if (Math.abs(s + a.z) > 56) continue;
      const u = (a.phase / TAU + age * a.speed) % 1;
      const gust = u * 16 + a.phase,
        spin = 9 * u + a.phase;
      t.position.set(
        a.x + u * a.dx + 0.56 * Math.sin(gust),
        a.y + a.height * (1 - u) + 0.176 * Math.sin(2 * gust),
        a.z - 1.36 * u + 0.79 * Math.cos(spin),
      );
      t.rotation.set(0.19 + 1.16 * Math.sin(gust), spin + u * 3, 0.56 * Math.cos(2 * spin));
      t.scale.setScalar(
        a.size * smooth(0, 0.09, u) * smooth(1, 0.82, u) * smooth(1, 2.2, Math.abs(s + a.z - 8)),
      );
      t.updateMatrix();
      swarm.setMatrixAt(count, t.matrix);
      swarm.setColorAt(count++, a.shade);
    }
    swarm.count = count;
    swarm.instanceMatrix.needsUpdate = true;
    swarm.instanceColor.needsUpdate = true;
  };
}

function shore(parent, rock, stone) {
  const stones = [];
  setSeed(937046);
  // Loose skerries and larger blocks sit on the waterline at the feet
  // of the headlands. Moss changes colour along the damp edge.
  for (let i = 0; i < 9500; i++) {
    const x = bay.x + rand(-93, 93),
      z = bay.z + rand(-99, 93);
    if (extended && z < -1366 && Math.abs(x - section(-z).x) < 6) continue;
    const y = surfaceHeight(x, z),
      d = y - bay.y;
    if (d < -0.79 || d > 3.64 || n(x * 0.104, z * 0.116) < -0.28) continue;
    const scale = rand(0.36, 1.51) * (1.9 - 0.76 * smooth(0.25, 2.9, d));
    const h = scale * rand(0.58, 1.04);
    const color = col(pick([0x817e71, 0x9f9585, 0x8d775d, 0xb7ada1, 0x6f7639]));
    stones.push([x, y - 0.26 * h, z, scale, h, rand(0, TAU), color, rand(-0.44, 0.39)]);
  }
  grove(parent, '湖岸礁石', rock, stone, stones, false);
}

function forest(parent, foliage) {
  const distant = firs();
  const line = [];
  for (let i = 0; i < 16800; i++) {
    const x = bay.x + rand(-158, 154),
      z = -rand(1291, 1562);
    const diff = Math.abs(x - section(-z).x);
    if (diff < 14 && (extended || -z < 1393)) continue;
    const y = surfaceHeight(x, z);
    if (y < bay.y + 0.43 || y > 83 || Math.abs(surfaceHeight(x + 1, z) - y) > 1.4) continue;
    const stand = n(x * 0.042, z * 0.034) + 0.38 * n(x * 0.14, z * 0.12);
    const alpine = smooth(53, 86, y);
    if (stand < -0.81 + 0.87 * alpine) continue;
    const h = rand(2.7, 7.7) * (0.9 + 0.23 * stand - 0.42 * alpine) * smooth(bay.y - 0.82, bay.y + 3.2, y);
    const tone = n(x * 0.053, z * 0.048) + rand(-0.25, 0.23) - 0.36 * alpine;
    const tint = col(
      tone < 0.39
        ? pick([0x21483d, 0x34503c, 0x465637, 0x455e4f])
        : pick([0xbe7c34, 0x954c24, 0xba5127, 0xd6a450]),
    );
    line.push([
      x,
      y - h * 0.17 - 0.16,
      z,
      h * rand(0.78, tone > 0.39 ? 1.97 : 1.58),
      h,
      rand(0, TAU),
      tint.multiplyScalar(rand(0.75, 1.22)),
    ]);
  }
  // Keep the conifers on the bay side of the old shoreline.
  const belt = extended ? line.filter((p) => p[2] > -1440) : line;
  grove(parent, '秋谷林带', distant.g, distant.mat, belt, false);
  // Break up the fir silhouettes around the two low islets.
  const copses = [];
  for (const [x, s, h, tone] of [
    [13.8, 1376.8, 4.8, 0xffefba],
    [16, 1375, 3.5, 0xff9d66],
    [19.2, 1376, 2.8, 0xffbb74],
    [85.2, 1454.4, 4.4, 0xff8c60],
    [92.3, 1450.4, 5.3, 0xffcb76],
    [94, 1450.9, 3.6, 0xffefb1],
    [48.4, 1466.9, 4.1, 0xffca84],
  ]) {
    copses.push([x, surfaceHeight(x, -s) - 0.21, -s, 1.28 * h, h, rand(0, TAU), col(tone)]);
  }
  grove(parent, '湖心秋枫', maple(golds, true), foliage, copses, false);
}

export function gardens(parent, maps, obstacles) {
  const leavesAndBark = treeMaterial(maps);
  setSeed(57925);
  const g = group(parent),
    beds = group(parent);
  forest(g, leavesAndBark);
  const verge = viewRange(54, 80);
  const material = verge.apply(botanicalMaterial());
  const stems = flexible(verge.apply(botanicalMaterial()));
  setSeed(2725145318); // Keep the roadside crowns independent of the far bank.
  const shapes = [maple(reds), maple(golds), maple(greens)];
  // Resume the original planting layout, including the roadside obstacles.
  setSeed(50202978);
  const trees = shapes.map(() => []);
  const addTree = (u, s, h, type, spread = 1) => {
    const x = section(s).x + u,
      z = -s,
      y = surfaceHeight(x, z);
    if (
      y < bay.y + 0.11 ||
      Math.abs(surfaceHeight(x + 0.69, z) - y) > 0.81 ||
      Math.abs(surfaceHeight(x, z + 0.69) - y) > 0.81
    )
      return;
    const w = h * spread;
    const tint = col(0xfff5dd).multiplyScalar(rand(0.77, 1.22));
    trees[type].push([x, y - 0.06, z, w, h, rand(0, TAU), tint, rand(-0.082, 0.082)]);
    if (Math.abs(u) < 10)
      obstacles.push({ x, z, top: Infinity, r: 0.033 * h, crown: 0.37 * w, name: '溪谷枫树' });
  };
  // Window between these groups follows the last two bends to the water.
  for (const a of [
    [-7.1, 1247.6, 5.34, 1],
    [5.95, 1257, 6.47, 1],
    [-5.21, 1267, 5.87, 0],
    [6.14, 1282, 4.7, 1],
    [-5.34, 1292, 4.69, 1],
    [5.34, 1303, 5.35, 2],
    [-8.8, 1263, 5.1, 1],
    [9.2, 1278, 6.4, 2],
    [-7.1, 1284, 5.3, 1],
    [6.8, 1294, 5.9, 0],
    [-7.5, 1305, 5.7, 1],
    [9.4, 1317, 6.4, 1],
    [-10.7, 1318.9, 5.8, 0],
    [4.7, 1324, 5.49, 0],
    [-7.92, 1323, 7.74, 1],
    [-7.51, 1328, 7.62, 0, 1.07],
    [8.3, 1332.2, 6.67, 1],
    [-7.48, 1334.1, 5.46, 1],
    [8.2, 1338.2, 8.12, 0],
    [6.8, 1346.2, 4.91, 1, 0.99],
    [8.72, 1351.7, 6.23, 0, 1.1],
    [6.08, 1358.1, 6.02, 0],
    [4.7, 1364.1, 4.78, 1],
    [7.38, 1368.13, 7.06, 2],
    [6.5, 1373.84, 6.04, 0],
    [-4.81, 1375.8, 4.6, 1],
    [-4.13, 1385, 4.63, 0],
  ])
    addTree(...a as [number, number, number, number, number?]);
  for (let i = 0; i < 96; i++) {
    const s = rand(1263, 1416),
      u = (i % 2 ? 1 : -1) * rand(12.5, 32);
    if (s > 1315 && u < 0 && s < 1373) continue;
    addTree(u, s, rand(4.24, 9.2), pick([2, 2, 1, 1, 0]));
  }
  // The bank falls steeply just left of the final parking spot. Lean the
  // crown out over the lake so it frames the spring without covering it.
  const bankS = 1348.7,
    bankX = section(bankS).x - 6.38;
  const bankY = surfaceHeight(bankX, -bankS);
  trees[0].push([bankX, bankY - 0.22, -bankS, 5.89, 5.72, 0.05, col(0xffead0), 0.32]);
  obstacles.push({ x: bankX, z: -bankS, top: Infinity, r: 0.21, crown: 2.14, name: '湖边红枫' });
  // Retain the full tree list for falling leaves and collisions. Replace
  // individual close crowns, leaving openings onto the water unchanged.
  for (const [i, list] of trees.entries()) {
    const background = list.filter((row) => {
      const [x, , z, , h] = row;
      if (Math.abs(x - section(-z).x) > 8.5 || i === 2 || (i === 1 && h > 6.1)) return true;
      const variant = z === -bankS ? 2 : h < 5 ? 1 : 0;
      plantBatch(g, i === 0 ? 'maple' : 'birch', [row], variant, maps, surfaceHeight).layers.set(2);
      return false;
    });
    for (const patch of patches(background, 18))
      grove(g, ['朱枫', '金枫', '山毛榉'][i], shapes[i], leavesAndBark, patch).layers.set(2);
  }
  const brush = [azalea(), rush(false), fallenMaple(), fracture(22.4, n, 1, 'water')];
  const plots = brush.map(() => []);
  const stone = mat(0xffffff, 0.91, 0, { map: maps.mossy_rock_diff });
  for (let i = 0; i < 7330; i++) {
    const s = rand(1249, 1379),
      p = section(s);
    const u = rand() ** 1.39 * 16 * (i % 2 ? 1 : -1),
      dist = Math.abs(u);
    const x = p.x + u,
      z = -s;
    if ((s > 1370 && dist > 6) || height(x, z) < bay.y + 0.09) continue;
    const patch = n(0.41 * x, 0.41 * z) + 0.34 * n(0.19 * x, 0.14 * z);
    const path = 1.61 + 0.35 * smooth(1326, 1340, s);
    const k = dist < path ? 2 : pick([0, 1, 1, 1, 2, 3, 3, 3]);
    if (k === 2) {
      if (rand() < (dist < 1.21 ? 0.78 : 0.22) || dist > 5.73) continue;
    } else if (patch < -0.18 || (s > 1360 && dist > 4.3)) continue;
    const y = height(x, z);
    if (Math.abs(height(x + 0.18, z) - y) > 0.137 || Math.abs(height(x, z + 0.18) - y) > 0.145) continue;
    const r =
      k === 0
        ? rand(0.36, 1.04)
        : k === 1
          ? rand(0.42, 1.19)
          : k === 2
            ? rand(0.56, 1.29)
            : rand(0.048, 0.42);
    const tint = col(k === 2 ? pick([0xffa056, 0xff6534, 0xffec93, 0xffd06c]) : 0xffffff).multiplyScalar(
      rand(0.68, 1.21),
    );
    plots[k].push([
      x,
      y + (k === 2 ? 0.004 : k === 3 ? -r * 0.24 : -0.026),
      z,
      r * rand(0.79, 1.3),
      k === 3 ? r * 0.83 : r,
      rand(0, TAU),
      tint,
    ]);
  }
  for (const [u, s, r, lift] of [
    [-3.64, 1346.8, 0.73, 0.6],
    [-4.14, 1347.5, 0.98, 0.78],
    [-3.29, 1348.12, 0.39, 0.42],
    [-3.86, 1349.2, 0.64, 0.65],
    [-3.48, 1350.1, 0.42, 0.42],
  ]) {
    const x = section(s).x + u,
      y = surfaceHeight(x, -s);
    plots[3].push([x, y - lift * 0.26, -s, r, lift, s, col(0x98a76c)]);
    // Small pockets of warm flowers on the sheltered side of the rocks.
    const edge = x + r * 0.72;
    plots[0].push([edge, height(edge, -s) - 0.04, -s, r * 0.68, 0.58, s * 0.7, col(0xffe6bb)]);
  }
  // Juvenile shoots occur on the bank, away from the loose leaves on the lane.
  for (const patch of patches(plots[0], 18)) {
    const young = patch.find(([x, , z, , h]) => Math.abs(x - section(-z).x) < 3.55 && h > 0.53);
    if (young) {
      plots[0].splice(plots[0].indexOf(young), 1);
      plantBatch(beds, 'twig', [young]);
    }
  }
  plots[1] = Array.from(patches(plots[1], 18)).flatMap((patch) =>
    selectPlants(beds, patch, ([x, , z, , , a]) =>
      a < 0.49 && Math.abs(x - section(-z).x) < 3.3 ? ['tail', 0.58, col(0xffc47b)] : null,
    ),
  );
  const litter = looseLeaves();
  const gravel = verge.apply(stone.clone());
  for (const [i, list] of plots.entries())
    for (const patch of patches(list, 14)) {
      const instances = grove(
        beds,
        ['溪边花丛', '岸边枯穗', '枫叶', '溪石'][i],
        brush[i],
        i === 3 ? gravel : i === 2 ? material : stems,
        patch,
        i !== 2,
      );
      if (i === 2) litter.register(instances, patch);
    }
  beds.traverse((o) => o.layers.set(2));
  shore(parent, brush[3], stone);
  const leaves = breeze(beds, trees, brush[2]);
  return (s, dt, car, ride) => {
    litter.update(car, ride, dt);
    beds.visible = s > 1249 - verge.reach(0);
    if (beds.visible) leaves(s, dt);
  };
}
