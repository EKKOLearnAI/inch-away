import { plantBatch, selectPlants } from '../../shared/roadside.ts';
import { Matrix4 } from 'three';
import { boughSnow } from './spray.ts';
import { viewRange } from './visibility.ts';
import { alder, botanicalMaterial, grove, rush } from './botany.ts';
import { Tree, pine, powder, treeMaterial } from './foliage.ts';
import { firs, surfaceHeight } from '../../segment-02/src/foothills.ts';
import { height, n } from '../../segment-02/src/ground.ts';
import { col, group, rand, setSeed, smooth, TAU, vec } from '../../shared/lib.ts';
import { section, bay } from './route.ts';

// Frost appears on twigs before the road freezes. The lee of the col
// shelters much taller trees than the windward cut.
const rime = (s) => smooth(912, 965, s) * (1 - smooth(1183, 1252, s));
const shelter = (s) => 1 - 0.91 * smooth(948, 1001, s) * (1 - smooth(1051, 1113, s));
function outerWoods(root) {
  const distant = firs();
  for (let start = 910; start < 1294; start += 70) {
    const trees = [];
    for (let i = 0; i < 3300; i++) {
      const s = start + rand(0, 70),
        p = section(s);
      const side = i % 2 ? 1 : -1;
      const d = rand(9.5, 119);
      if (s > 1294) continue;
      const x = p.x + side * d,
        z = -s;
      const snowy = rime(s);
      const wood = n(0.08 * x, 0.067 * z) + 0.49 * n(0.023 * x, 0.024 * z);
      if (wood + rand(-0.3, 0.28) < (s > 1200 ? -0.31 : 0.04)) continue;
      if (rand() > shelter(s)) continue;
      const y = surfaceHeight(x, z);
      if (y > p.y + 12 + wood * 6 || (x < 55 && s > 1080 && s < 1260 && y < 51.3)) continue;
      const steep = Math.hypot(surfaceHeight(x + 1, z) - y, surfaceHeight(x, z + 1) - y);
      if (steep > 1.02 || y < bay.y + 0.5) continue;
      const ice = snowy * smooth(46, 69, y);
      const h = rand(2.9, 8.4) * (0.92 + 0.24 * wood) * (0.62 + 0.38 * shelter(s));
      const larch = wood > 0.66 && s > 1220;
      const tone = larch
        ? col(0xae5426).lerp(col(0xffbe58), rand())
        : col(0x1a3d35).lerp(col(0x839153), rand());
      tone.lerp(col(0xb9d9f9), ice * rand(0.51, 0.95)).multiplyScalar(rand(0.62, 1.26));
      trees.push([
        x,
        y - 0.17 * h - 0.19,
        z,
        h * rand(0.82, 1.26),
        h,
        rand(0, TAU),
        tone,
        rand(-0.057, 0.057),
      ]);
    }
    grove(root, '雪谷远林', distant.g, distant.mat, trees, false);
  }
}

const move = (p, a, r, h) => vec(p.x + Math.cos(a) * r, p.y + h, p.z + Math.sin(a) * r);

// Lower boughs bend under the snow. On each bowed stem the outer shoots
// turn up again, leaving dark gaps between the snowy ridges.
function spruce(load, shoots?) {
  const tree = new Tree();
  const bark = col(0xe1cbc0);
  const trunk = tree.limb(
    [vec(0, -0.13, 0), vec(0, 0.26, 0.01), vec(0.025, 0.69, 0), vec(0.019, 1, 0.01)],
    0.021,
    0.0007,
    bark,
    8,
    12,
  );
  const deep = col(0x103933),
    fir = col(0x477663),
    tips = col(0x92aa69);
  const ice = col(0x8aabc9),
    white = col(0xf4fdff);
  for (let i = 0; i < 68; i++) {
    const t = i / 68,
      angle = i * 2.398 + rand(-0.23, 0.23);
    const len = (0.041 + 0.19 * (1 - t) ** 0.7) * rand(0.72, 1.14);
    const k = 2.8 + 9.1 * t;
    const from = trunk[Math.floor(k)].clone().lerp(trunk[Math.ceil(k)], k % 1);
    const down = len * (rand(0.02, 0.38) + load * 0.21 - 0.86 * t ** 5);
    const elbow = move(from, angle, len * 0.55, -down * 0.78 - 0.05 * len);
    const end = move(from, angle + rand(-0.11, 0.11), len, -down + 0.08 * len);
    const wood = tree.limb([from, elbow, end], 0.035 * len, 0.006 * len, bark, 3, 4);
    const tone = deep
      .clone()
      .lerp(fir, rand(0.28, 1))
      .multiplyScalar(1.06 + 0.54 * t);
    const bud = fir
      .clone()
      .lerp(tips, rand(0.12, 0.8))
      .lerp(ice, load * 0.42);
    const pack = load * rand(0.75, 1.31);
    for (let j = 0; j < 9; j++) {
      const u = 0.09 + j * 0.092;
      const p = wood[Math.floor(4 * u)].clone().lerp(wood[Math.ceil(4 * u)], (4 * u) % 1);
      const a = angle + (j === 8 ? 0 : (j % 2 ? 1 : -1) * rand(0.59, 1.27));
      const r = len * rand(0.82, 1.16) * (0.51 - 0.245 * u + 0.19 * t ** 3);
      const rise = r * (rand(-0.79, -0.23) + 0.34 * u + 0.93 * t ** 5);
      const shoot = move(p, a, r, rise);
      const roll = rand(-0.24, 0.24);
      tree.spray(pine, p, shoot, r * 0.94, 0.07 * r, roll, tone, bud);
      if (pack > rand(0.15, 0.99)) {
        const top = move(p, a, r * 0.96, rise * 0.82 + 0.095 * r);
        if (shoots && top.y > 0.38 && top.y < 0.74 && j === 8) shoots.push(top);
        tree.spray(powder, p, top, r * 0.97, 0.19 * r, roll * 0.67, ice, white);
      }
    }
  }
  return tree.build();
}

export function treeline(root, obstacles, maps) {
  const crowns = viewRange(112, 148),
    ground = viewRange(43, 64);
  const needles = crowns.apply(treeMaterial(maps));
  setSeed(92673);
  const branches = crowns.apply(botanicalMaterial());
  const brush = ground.apply(botanicalMaterial());
  const tips = [],
    anchors = [];
  const conifers = [spruce(0), spruce(0.47), spruce(1, tips)];
  // Keep the existing birches and distant forest independent of needle detail.
  setSeed(1519875978);
  const species = [...conifers, alder(true), alder(true, true), alder(false, true), rush(true), rush(false)];
  const names = ['山地冷杉', '初雪冷杉', '负雪冷杉', '雾凇桦树', '霜果灌丛', '山莓', '霜草', '枯穗'];
  const groups = [];
  outerWoods(root);
  setSeed(969820);
  for (let start = 896; start < 1340; start += 24) {
    const trees = group(root),
      plants = group(root);
    const items = species.map(() => []);
    // A few uneven groups frame bends. Leave the line of sight through
    // the saddle open, with the taller trees down in the valley.
    for (let i = 0; i < 61; i++) {
      const s = start + rand(0, 24),
        p = section(s),
        side = i % 2 ? 1 : -1;
      if (s > 1320 || s < 907 || (s < 931 && side < 0) || (s > 1042 && s < 1062 && side > 0)) continue;
      const dist = 3.02 + rand() ** 1.28 * 12.8;
      const x = p.x + side * dist * p.width,
        z = -s;
      const field = n(x * 0.145, z * 0.12) + 0.37 * n(x * 0.046, z * 0.074);
      if (field < -0.09 || rand() > 0.83 * shelter(s)) continue;
      const y = height(x, z);
      const steep = Math.hypot(height(x + 0.43, z) - y, height(x, z + 0.43) - y);
      if (steep > 0.51 || y > p.y + 7) continue;
      const ice = rime(s);
      const birch = ice > 0.42 && rand() < 0.4;
      const kind = birch ? 3 : ice + rand(-0.24, 0.18) > 0.64 ? 2 : ice > 0.15 ? 1 : 0;
      const h = rand(2.6, 7.9) * (0.51 + 0.49 * shelter(s)) * smooth(1.64, 5.95, dist);
      const w = h * (birch ? 0.74 : 1) * rand(0.79, 1.23);
      if (h < 1.1 || dist - w * 0.24 < 2.14) continue;
      const tint = col(0xffffff).lerp(col(0x9dbee6), rand(0, 0.36)).multiplyScalar(rand(0.79, 1.08));
      items[kind].push([x, y - 0.043, z, w, h, rand(0, TAU), tint, rand(-0.14, 0.1)]);
      if (dist < 9.3 && h > 2.1)
        obstacles.push({
          x,
          y,
          z,
          r: 0.03 * h,
          crown: (birch ? 0.37 : 0.29) * w,
          top: Infinity,
          name: birch ? '雾凇桦树' : '冷杉',
        });
    }
    // Seed-heads on the inner bank and forked berry stems rooted a little
    // farther out. Individual patches follow small drifts and bare ground.
    for (let i = 0; i < 533; i++) {
      const s = start + rand(0, 24),
        p = section(s),
        side = i % 2 ? 1 : -1;
      if (s > 1325 || (s > 1051 && s < 1057 && side > 0 && i % 4)) continue;
      const dist = (s < 1314 ? 1.32 : 2.14) + rand() ** 1.63 * 4.9;
      const x = p.x + side * dist * p.width,
        z = -s;
      const patch = n(0.41 * x, 0.36 * z) + 0.52 * n(0.14 * x, 0.21 * z);
      const ice = rime(s);
      if (patch < 0.04 + 0.18 * ice || rand() < 0.42 * ice * (1 - shelter(s))) continue;
      const y = height(x, z);
      const frosty = ice > rand(0.05, 0.87);
      const bush = i % 6 === 0 && dist > 1.8;
      const kind = bush ? (frosty ? 4 : 5) : frosty ? 6 : 7;
      const h = rand(0.38, 1.17) * smooth(1.18, 1.94, dist) * (0.77 + 0.49 * patch) * (bush ? 1 : 0.91);
      if (h < 0.12) continue;
      const tint = col(0xffffff).multiplyScalar(rand(0.68, 1.12));
      items[kind].push([x, y - 0.025, z, h * rand(0.71, 1.09), h, rand(0, TAU), tint]);
    }
    // The heaviest roadside boughs remain the sources of falling snow.
    // Exchange one adjacent stand per bank for the layered needle model.
    for (const side of [-1, 1]) {
      const best = items[2].find(([x, , z, , h]) => {
        const d = (x - section(-z).x) * side;
        return d > 3.6 && d < 7.5 && h > 2.15;
      });
      if (!best) continue;
      items[2].splice(items[2].indexOf(best), 1);
      plantBatch(trees, 'fir', [best], best[4] < 3.8 ? 1 : 0, maps);
    }
    items[7] = selectPlants(plants, items[7], ([x, , z, , , a]) =>
      a < 0.72 && Math.abs(x - section(-z).x) < 3.35 ? ['tail', 0.57, col(0xffc67a)] : null,
    );
    for (const [i, list] of items.entries()) {
      const stand = grove(
        i < 4 ? trees : plants,
        names[i],
        species[i],
        i < 3 ? needles : i === 3 ? branches : brush,
        list,
        i < 6,
      );
      if (i !== 2 || !stand) continue;
      const transform = new Matrix4();
      for (const [index, [x, , z, , h]] of list.entries()) {
        const offset = x - section(-z).x;
        if (Math.abs(offset) > 7 || h < 3.1) continue;
        stand.getMatrixAt(index, transform);
        // Prefer the outward tip on the side that faces the road.
        let best,
          gap = Infinity;
        for (const tip of tips) {
          const p = tip.clone().applyMatrix4(transform);
          const distance = Math.abs(p.x - section(-p.z).x);
          if (distance < gap) {
            best = p;
            gap = distance;
          }
        }
        if (best) anchors.push(best);
      }
    }
    // The separate distant forest already supplies the reflected crowns.
    // Keep individual needles, twigs and seed heads in the main camera.
    trees.traverse((o) => o.layers.set(2));
    plants.traverse((o) => o.layers.set(2));
    groups.push({ trees, plants, s: start + 12 });
  }
  const shed = boughSnow(root, anchors, height);
  return (s, dt) => {
    shed(s, dt);
    for (const g of groups) {
      g.plants.visible = Math.abs(g.s - s) < ground.reach(12);
      g.trees.visible = Math.abs(g.s - s) < crowns.reach(12);
    }
  };
}
