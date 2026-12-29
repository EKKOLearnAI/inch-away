import { rememberTree } from '../../model-library/parts.ts';
import { flexible } from '../../shared/plant-contact.ts';
import { plantBatch, selectPlants } from '../../shared/roadside.ts';
import { brook, streamWidth, courses } from './valley.ts';
import { fieldOfView, understoryBatch, soften, morph, shadowOutline } from './detail.ts';
import { Timber, valleyOak, rootVelvet } from '../../model-library/models/valley-oak.ts';
import { Twigs } from '../../segment-03/src/botany.ts';
import { fungi } from './mushrooms.ts';
import { ledges } from './stone.ts';
import { butterflies } from './butterflies.ts';
import { group, mesh, setSeed, col, rand, TAU, smooth, pick } from '../../shared/lib.ts';
import { height, n } from '../../segment-02/src/ground.ts';
import { section } from '../../segment-03/src/route.ts';
import { grove } from '../../segment-03/src/botany.ts';
import { ancientArch, archMaterials } from '../../model-library/models/ancient-arch.ts';
import { oakSpecies } from './ancients.ts';
import { species } from './botany.ts';
import { waters, motes } from './water.ts';

// Composition measured from the centre of the trail. Keep clearings for the
// brook, the waterfall walls, the skylight at the last bend and the camera.
const gates = [
  [1396, 1, 6.32, 6.87],
  [1459, 1, 7.7, 6.1],
  [1519, 1, 7.4, 8.1],
  [1590, 1, 7.6, 6.9],
  [1608, -1, 8.65, 8.32],
  [1669, -1, 6.8, 6.7],
  [1736, -1, 7.6, 6.2],
  [1785, -1, 8.3, 8.48],
];
const parasols = [
  [1381, 3.8, 1.36],
  [1384, 4.1, 1.88],
  [1390, -4.2, 2.43],
  [1402, 4.37, 3.57],
  [1414, -4.7, 4.23],
  [1423, 3.95, 4.56],
  [1448, -4.41, 6.01],
  [1452, 3.73, 3.92],
  [1456, -3.9, 3.89],
  [1464, 4.34, 4.55],
  [1470, -4.51, 5.16],
  [1485, -3.7, 3.7],
  [1524, 4.6, 5.3],
  [1565, 3.9, 3.45],
  [1576, -4.64, 6.7],
  [1580, 3.66, 4.28],
  [1587, -4.97, 2.92],
  [1626, 4.73, 5.97],
  [1645, -4.7, 5.9],
  [1682, 4.73, 6.17],
  [1703, -4.64, 4.32],
  [1721, -4.92, 6.4],
  [1726, 3.74, 4.27],
  [1732, -4.1, 4.05],
  [1771, 4.45, 5.3],
  [1782, -4.72, 4.88],
  [1805, -4.9, 4.36],
  [1817, 6.12, 6.89],
];

export function enchantedForest(scene, maps, obstacles, environment) {
  const forest = group(scene);
  forest.name = '奇幻森林';
  const { oaks, bough, leaves, bark } = oakSpecies(maps);
  setSeed(7350125);
  const understory = species();
  const { skin, types, red, redSkin } = fungi();
  const plants = { ...understory, russet: [red, redSkin] };
  const stones = ledges(maps);
  const gateMaterials = archMaterials(bark, stones[0].moss, plants.bell);
  const trail = { value: 0 },
    view = fieldOfView();
  morph(skin, trail, 14, 27);
  morph(stones[0].stone, trail, 18, 24);
  soften(stones[0].moss, 7.8, 13.8);
  for (const key of ['fern', 'leaves', 'bloom', 'tuft', 'russet']) soften(plants[key][1], 17, 32, true);
  for (const key of ['fern', 'leaves', 'bloom', 'tuft']) flexible(plants[key][1]);
  const clock = { value: 0 },
    lights = [],
    cells = [];
  const names = {
    russet: '赤伞',
    bloom: '林下小花',
    tuft: '溪岸细草',
    fern: '溪谷蕨',
    leaves: '苔间草',
    bell: '铃兰灯',
  };
  const falls = waters(forest, environment, clock);
  for (let base = 1360; base < 1860; base += 20) {
    setSeed(base * 751 + 98);
    const land = group(forest);
    const tall = group(land),
      herbs = group(land);
    const trunks = oaks.map(() => []),
      crowns = [];
    const wood = new Timber();
    const pods = Object.fromEntries(Object.keys(plants).map((k) => [k, []]));
    const here = (s) => s >= base && s < base + 20;
    const put = (list, x, y, z, w, h, tint: import('three').ColorRepresentation = 0xffffff, tilt = 0) =>
      list.push([x, y, z, w, h, rand(0, TAU), col(tint), tilt]);
    const cluster = (x, y, z, r) =>
      put(crowns, x, y, z, r, r * rand(0.76, 1.34), pick([0xb3d383, 0xffffcc, 0xbcd1ad, 0xdeffae]));
    const glow = (x, y, z, r) => {
      put(pods.bell, x, y, z, r, r);
      lights.push([x, y - 0.42 * r, z, r * 0.8]);
    };
    const beds = stones.map(() => ({ large: [], chips: [] }));
    const rock = (x, y, z, r, h, tint) => {
      const v = beds[Math.floor(Math.abs(x * 57.31 + z * 122.3)) % beds.length];
      const d = Math.abs(x - section(-z).x);
      const big = r > 0.47 && d < 10.5;
      if (big && d < 7.5 && d > 1.86 && h > 0.32 && h < 3.4) {
        const radius = Math.min(0.91 * r, d / section(-z).width - 1.25);
        if (radius > 0.25)
          obstacles.push({ x, z, r: radius, top: y + 0.93 * h + 0.07 * r, dome: h, name: '溪石' });
      }
      const list = big ? v.large : v.chips;
      put(
        list,
        x,
        y,
        z,
        r * 1.04,
        h,
        col(tint).lerp(col(0xffffff), 0.78),
        rand(-0.29, 0.29) * (h > 2.5 ? 0.24 : 1),
      );
      // Smaller river stones weather low and long in the direction of
      // the brook. Keep the bank, cascades and collision boulders intact.
      if (!big && h < 0.86 && r < 0.51 && courses.some(([a, b]) => -z > a && -z < b)) {
        const path = section(-z);
        const distance = Math.abs((x - path.x) / path.width - brook(-z));
        const wash = 1 - smooth(0.38, 1.74, distance / streamWidth(-z));
        const chip = list[list.length - 1];
        chip[4] *= 1 - 0.34 * wash;
        chip[5] = chip[5] * (1 - wash) + wash * (1.57 - Math.atan(path.slope) + 0.32 * n(x, z));
        chip[7] *= 1 - 0.63 * wash;
        chip[6].multiplyScalar(1 - 0.23 * wash);
      }
    };
    const gate = gates.find(([s]) => here(s));
    // Preserve the original random sequence for the surrounding trees,
    // mushrooms and waterfall. Each old arch consumed 480 layout samples.
    if (gate) for (let i = 0; i < 480; i++) rand();
    for (const f of falls) if (here(f.s)) f.bank(rock, cluster);

    function tree(x, y, z, r, h, type, hero = false) {
      put(trunks[type], x, y, z, r, h, hero ? 0xf5e7bf : pick([0xe3ddbf, 0xdbcdab, 0xbac18d, 0xc5bbac]));
      if (Math.abs(x - section(-z).x) < 13)
        obstacles.push({ x, z, r: r * 1.93, top: Infinity, name: hero ? '千灯古树' : '老树' });
      // Use the same scale and yaw as the instanced trunk. A few larger
      // clusters grow back along the limbs; every terminal gets small sprays.
      const yaw = trunks[type].at(-1)[5],
        cs = Math.cos(yaw),
        sn = Math.sin(yaw);
      for (let i = 0; i < (hero ? 26 : 8); i++) {
        const tip = oaks[type].buds[hero ? i : i === 7 ? 0 : i * 3 + 1];
        const reach = rand(0.72, 1) * r;
        cluster(
          x + (tip.x * cs + tip.z * sn) * reach,
          y + h * (tip.y + rand(-0.22, 0.73)),
          z + (tip.z * cs - tip.x * sn) * reach,
          r * rand(1.12, 1.96),
        );
      }
    }
    for (let i = 0; i < 19; i++) {
      const side = i % 2 ? 1 : -1;
      const s = base + rand(0, 20);
      if (s < 1371 || (side < 0 && s < 1389)) continue;
      const p = section(s);
      const near = i < 6;
      const u = near ? rand(6.9, 10.59) : rand(11.84, 25);
      if (near && ((s > 1790 && s < 1826) || gates.some(([g]) => Math.abs(g - s) < 3.65))) continue;
      if (near && side > 0 && falls.some((f) => Math.abs(f.s - s) < 4.8)) continue;
      const r = rand(0.68, near ? 1.18 : 1.57) * smooth(1361, 1397, s);
      const x = p.x + side * u * p.width;
      const y = height(x, -s);
      if (y < 30 || (near && s > 1529 && s < 1551)) continue;
      tree(x, y - 0.47, -s, r, rand(0.82, 1.27) * r ** 0.51, i % 3 === 0 ? 1 : 0);
    }
    // Root lanterns encircle the old oak beyond the stopping point. A
    // fork remains visible to its right for a future continuation.
    let lantern;
    if (here(1828)) {
      const z = -1828,
        x = section(-z).x - 10.4,
        y = height(x, z) - 0.51;
      const lanternStart = crowns.length;
      tree(x, y, z, 3.55, 2.32, 2, true);
      // Retain the lantern placement after moving the roots into the trunk.
      for (let i = 0; i < 13; i++) rand();
      for (let j = 0; j < 12; j++) {
        const a = j * 2.4,
          reach = rand(9.4, 17.5),
          dx = reach * Math.sin(a),
          dz = reach * Math.cos(a);
        const h = y + rand(9.34, 18.2);
        const limb = wood.draw(
          [
            [x, h - 2.85, z, 1.96],
            [x + 0.37 * dx, h + 0.23, z + 0.42 * dz, 1.39],
            [x + 0.67 * dx, h - 0.56, z + 0.62 * dz, 0.81],
            [x + dx, h + 2.8, z + dz, 0.19],
          ],
          19,
          17,
          0xffe1c2,
          0.14,
          0.79,
        );
        cluster(x + dx, h + 2.88, z + dz, 2.38);
        for (let k = 0; k < 10; k++) {
          const q = limb.getPoint(rand(0.45, 1));
          const bottom = Math.max(50.7, q.y - rand(2.2, 8.28));
          wood.draw(
            [
              [q.x, q.y, q.z, 0.047],
              [q.x + 0.11, bottom, q.z + 0.09, 0.022],
            ],
            3,
            4,
            0xc9b671,
          );
          glow(q.x + 0.11, bottom, q.z + 0.09, rand(0.49, 1.31));
        }
      }
      oaks[2].finish(trunks[2][0], wood.grafts);
      wood.grafts = [];
      lantern = { crowns: crowns.slice(lanternStart), bells: pods.bell.slice() };
    }
    const caps = types.map(() => ({ big: [], small: [] }));
    function cap(s, u, h, hero = false) {
      const p = section(s);
      const x = p.x + u * p.width,
        y = height(x, -s);
      const w = h * rand(0.85, 1.39);
      if (!hero && ((s > 1529 && s < 1551) || (s > 1647 && s < 1680))) {
        put(pods.russet, x, y - 0.06 * h, -s, w * 0.86, h * 0.69, 0xfce4d3, rand(-0.19, 0.19));
        return;
      }
      const type = Math.floor(s * 31.717 + u * 12.7) % types.length;
      put(
        h > 1.44 && Math.abs(u) < 8.6 ? caps[type].big : caps[type].small,
        x,
        y - 0.04 * h,
        -s,
        w,
        h,
        pick([0xe2e2d1, 0xb3d9cb, 0xabc3b7, 0xd8c7b5]),
        rand(-0.13, 0.13),
      );
      if (h > 1.4 && Math.abs(u) < 7)
        obstacles.push({ x, y, z: -s, top: Infinity, r: 0.105 * h, crown: w * 0.38, name: '青玉菌伞' });
      if (!hero) return;
      // Leave the stipe exposed. Place young clusters to either side of
      // the parent's stem, respecting the width and lean of each small cap.
      for (let j = 0; j < 4; j++) {
        const at = s + rand(-0.28, 0.28) + (j < 2 ? -1 : 1) * h * (0.244 + 0.054 * j);
        const off = u + Math.sign(u) * (rand(-0.19, 0.19) + (j % 2 ? 0.27 : -0.07) * h);
        cap(at, off, h * rand(0.11, 0.31));
      }
    }
    for (const [s, u, h] of parasols) if (here(s)) cap(s, u, h, true);
    for (let j = 0; j < 15; j++) {
      const s = base + rand(0, 20),
        sign = j % 2 ? 1 : -1;
      if (s < 1391 || (s > 1791 && s < 1820) || (j % 2 && s > 1490 && s < 1570)) continue;
      const h = rand(0.41, 3.86) * (s > 1495 && s < 1560 ? 0.57 : 1);
      cap(s, sign * rand(3.18 + 0.28 * h, 11.39), h);
    }

    for (let j = 0; j < 625; j++) {
      const s = base + rand(0, 20),
        p = section(s),
        side = j % 2 ? 1 : -1;
      const t = smooth(1361, 1396, s);
      if (t < rand() || (side < 0 && s < 1374)) continue;
      const d = 1.49 + rand() ** 1.69 * 8.81 + (s < 1376 || s > 1795 ? 1 : 0);
      const x = p.x + side * d * p.width,
        z = -s,
        y = height(x, z);
      const patch = n(x * 0.69, s * 0.45) + 0.33 * n(x * 1.63, s * 1.96);
      const size = rand(0.24, 1.33) * (0.9 + 0.28 * patch) * smooth(1.22, 2.42, d);
      if (j < 165) {
        const r = rand(0.23, 1.08) * size * (d > 4 ? 1.79 : 1);
        rock(x, y - r * 0.29, z, r, r * rand(0.47, 1.43), pick([0x697441, 0x99ad58, 0x9abb6c, 0x717450]));
      } else if (j < 560) {
        if (patch < -0.64) continue;
        const list =
          j % 7 === 1
            ? pods.bloom
            : j % 6 === 0
              ? pods.fern
              : (d < 3.5 && j % 3 !== 0) || patch < -0.22
                ? pods.tuft
                : pods.leaves;
        put(
          list,
          x,
          y - 0.024,
          z,
          size,
          size * rand(0.68, 1.47),
          pick([0xfff5cb, 0xabce9d, 0xbad46d, 0xefffc9]),
        );
      } else if (j < 611) {
        if (patch < 0.05) continue;
        const r = rand(0.13, 0.72) * size;
        put(pods.russet, x, y - 0.012, z, r * 1.22, r, 0xffffff, rand(-0.29, 0.29));
      } else if (d < 4.1 && d > 1.98 && s > 1381) {
        const h = rand(1.08, 2.4);
        const q = wood.draw(
          [
            [x, y - 0.05, z, 0.031],
            [x - side * 0.21, y + h * 0.79, z + 0.04, 0.024],
            [x - side * 0.46, y + h, z, 0.019],
            [x - side * 0.63, y + h - 0.17, z, 0.011],
          ],
          12,
          6,
          0x96c73c,
        );
        const tip = q.getPoint(1);
        glow(tip.x, tip.y, tip.z, rand(0.28, 0.59));
      }
    }
    // A low carpet of flowers in the break between the arches.
    if (base >= 1500 && base <= 1560) {
      for (let j = 0; j < 460; j++) {
        const s = base + rand(0, 20);
        const q = smooth(1515, 1532, s) * smooth(1577, 1551, s);
        if (rand() > q) continue;
        const u = (j % 2 ? 1 : -1) * rand(1.68, 7.1);
        const x = section(s).x + u * section(s).width;
        const r = rand(0.32, 1.15);
        put(pods.bloom, x, height(x, -s) - 0.03, -s, r, r, pick([0xf9ad79, 0xffdf84, 0xfffffb, 0xff6c42]));
      }
    }
    // Creeping tufts follow damp banks in groups, with bare gaps on the
    // wheel side. Each point is seated independently, including on slopes.
    setSeed(33104 + base);
    for (let i = 0; i < 104; i++) {
      const at = base + rand(0, 20);
      if (at < 1374) continue;
      const side = i % 2 ? 1 : -1,
        offset = 1.52 + rand() ** 1.61 * 3.85;
      const patch = n(at * 0.41, side * offset * 1.23);
      if (patch < -0.28 || rand() > smooth(1374, 1404, at)) continue;
      for (let j = 0; j < 6; j++) {
        const z = -at + rand(-0.54, 0.54),
          path = section(-z);
        const d = offset + rand(-0.34, 0.34);
        if (d < 1.36) continue;
        const x = path.x + side * path.width * d,
          y = height(x, z);
        const r = rand(0.43, 1.18) * smooth(1.23, 2.25, d) * (0.89 + 0.4 * patch);
        put(
          pods.tuft,
          x,
          y - 0.034,
          z,
          r,
          r * rand(0.67, 1.33),
          pick([0xfff4cf, 0xb6d77a, 0xebd897, 0xd4dfae]),
        );
      }
    }
    const fungiOnWood = new Twigs();
    const rootMoss = [];
    if (wood.points.length) mesh(tall, wood.build(), bark).name = '铃兰茎与挂灯枝';
    // The tiny reflection on the car needs the shape of the canopy but
    // cannot resolve leaf ribs, gills or the fine flutes on the trunks.
    const reflection = group(land);
    reflection.name = '车窗林影';
    for (const [i, list] of trunks.entries()) {
      const oak = oaks[i];
      grove(reflection, '树影', oak.coarse ?? oak.full, bark, list, false);
      for (const back of [false, true]) {
        const row = list.filter(([x, , z]) => (i !== 2 && Math.abs(x - section(-z).x) > 9.55) === back);
        for (const specimen of row) {
          const tree = valleyOak(
            tall,
            oak,
            specimen,
            back,
            bark,
            leaves,
            back ? null : obstacles,
            fungiOnWood,
          );
          if (!back) {
            const rosettes = rootVelvet(tree.geometry, specimen[2]);
            if (rosettes)
              rootMoss.push(grove(herbs, '根脊绒苔', rosettes, stones[0].moss, [specimen], false));
          }
        }
        grove(tall, '枝梢新叶', oak.tips.coarse, leaves, row, false);
      }
    }
    if (fungiOnWood.points.length)
      mesh(herbs, fungiOnWood.build(), plants.fern[1], 0, 0, 0, false).name = '根侧层孔菌';
    if (lantern)
      rememberTree(
        land,
        wood,
        bark,
        oaks,
        trunks[2][0],
        [bough.coarse, leaves],
        lantern.crowns,
        plants.bell,
        lantern.bells,
      );
    // Never switch the sun's occluders en masse at a road coordinate.
    // Near leaf clusters retain curved blades; high sprays keep the atlas.
    grove(reflection, '叶影', bough.coarse, leaves, crowns, false);
    for (const high of [false, true]) {
      const row = crowns.filter(
        ([x, y, z]) => (y > section(-z).y + 8.7 || Math.abs(x - section(-z).x) > 8.9) === high,
      );
      const canopy = grove(tall, '翡翠树冠', high ? bough.coarse : bough.full, leaves, row);
      if (!high) shadowOutline(canopy, bough.full, bough.coarse.index);
    }
    // Swap whole clumps at their authored positions. The light-bearing
    // flowers and giant fungi still drive their original effects.
    const variant = (base / 20) % 2;
    const replacements = { fern: 'fern', tuft: 'sedge', leaves: 'sorrel', bloom: 'bell', russet: 'cap' };
    for (const [key, id] of Object.entries(replacements)) {
      const slots = new Set();
      pods[key] = selectPlants(
        herbs,
        pods[key],
        ([x, , z, w, , , tint]) => {
          const path = section(-z),
            u = (x - path.x) / path.width;
          if (Math.abs(u) < 1.65 || Math.abs(u) > 3.6 || w < 0.38) return;
          const site = Math.floor(-z / (key === 'tuft' ? 1.4 : 3)) * 2 + Number(u > 0);
          if (slots.has(site)) return;
          slots.add(site);
          const scale = key === 'bloom' ? 0.85 : key === 'leaves' ? 1.16 : 1;
          return [id, scale, key === 'bloom' ? col(0xfff8dd) : tint];
        },
        variant,
      );
    }
    const bedsInView = [];
    for (const [key, list] of Object.entries(pods)) {
      const plant = grove(key === 'bell' ? tall : herbs, names[key], plants[key][0], plants[key][1], list, false);
      if (plant && key !== 'bell') bedsInView.push(understoryBatch(plant, 32));
    }
    const profiles = [];
    for (const [i, { big, small }] of caps.entries()) {
      const { near, far } = types[i];
      const sprouts = grove(tall, '幼伞', far, skin, small, false);
      if (sprouts) bedsInView.push(understoryBatch(sprouts, 83));
      const mushroom = grove(tall, '青玉菌伞', far, skin, big);
      grove(reflection, '菌伞倒影', far, skin, big, false);
      shadowOutline(mushroom, near, types[i].outline);
      if (mushroom) {
        mushroom.userData.nearGeometry = near;
        profiles.push({ mushroom, near, far });
      }
    }
    const stonework = [];
    for (const [i, bed] of beds.entries()) {
      const { rock, far, stone, moss, cushions } = stones[i];
      // A moss pad needs a broad damp surface clear of the water.
      const chip = bed.chips.find(
        ([x, , z, w, h]) => w > 0.31 && w < 0.48 && h < w && Math.abs(x - section(-z).x) < 3.6,
      );
      if (chip) {
        bed.chips.splice(bed.chips.indexOf(chip), 1);
        const [x, , z, w, h, a] = chip;
        plantBatch(
          herbs,
          'stone',
          [[x, height(x, z) - 0.04, z, w * 1.9, h * 1.6, a, col(0xbbbca2)]],
          variant,
        );
      }
      const pebbles = grove(tall, '碎石', far, stone, bed.chips, false);
      if (pebbles) bedsInView.push(understoryBatch(pebbles, 83));
      if (!bed.large.length) continue;
      const outcrop = grove(tall, '长苔溪石', far, stone, bed.large);
      outcrop.userData.nearGeometry = rock;
      const growth = grove(tall, '苔垫与孢子梗', cushions, moss, bed.large, false);
      stonework.push({ outcrop, growth, rock, far, showMoss: understoryBatch(growth, 13.8, outcrop) });
    }
    for (const o of herbs.children)
      if (o.userData.plant && !o.castShadow) bedsInView.push(understoryBatch(o, 28));
    if (gate) {
      const [s, dir, span, rise] = gate;
      const arch = ancientArch({ s, dir, span, rise, materials: gateMaterials, obstacles, lights });
      tall.add(arch);
      rootMoss.push(arch.getObjectByName('拱门绒苔'));
    }
    cells.push({ land, tall, reflection, herbs, s: base + 10, stonework, profiles, rootMoss, bedsInView });
  }
  const fly = butterflies(forest, clock);
  const fireflies = motes(forest, lights, clock);
  forest.traverse((o) => {
    o.layers.set(2);
    if (o.name === '铃兰茎与挂灯枝' || o.name === '交错主干与板根') o.layers.enable(0);
    if (o.parent?.name === '车窗林影') o.layers.set(4);
  });
  return (s, dt, car, camera) => {
    forest.visible = s > 1250;
    if (!forest.visible) return;
    clock.value += dt;
    trail.value = s;
    const frustum = view(camera),
      eye = camera.position;
    for (const c of cells) {
      const gap = Math.abs(s - c.s);
      c.land.visible = gap < 111;
      c.reflection.visible = gap < 59;

      // Keep near opaque surfaces in front of distant overdraw.
      c.tall.renderOrder = c.herbs.renderOrder = gap;
      c.herbs.visible = gap < 55;
      if (c.land.visible) for (const pack of c.bedsInView) pack(frustum, eye);
      for (const moss of c.rootMoss) moss.visible = gap < 41;
      for (const { mushroom, near, far } of c.profiles) mushroom.geometry = gap < 39 ? near : far;
      for (const { outcrop, growth, rock, far, showMoss } of c.stonework) {
        const close = gap < 39;
        if (close) showMoss(frustum, eye);
        else growth.visible = false;
        outcrop.geometry = close ? rock : far;
      }
    }
    fireflies(s);
    fly(s, car);
  };
}
