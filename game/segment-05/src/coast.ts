import { flexible } from '../../shared/plant-contact.ts';
import { shoreFade, batchRange } from './visibility.ts';
import * as T from 'three';
import { group, mesh, col, rand, setSeed, TAU, pick } from '../../shared/lib.ts';
import { lane, archS, sand, ford } from './route.ts';
import { nacre, archShell, scallop, moonShell, seaStar } from './shells.ts';
import { wheelWash } from './wash.ts';
import { skyUniforms } from '../../shared/sky.ts';
import { hermits } from './hermits.ts';
import { palm, duneFlower } from './shorelife.ts';
import { beachGlass, pebble, palmBark } from './finish.ts';
import { coastalNoise } from './noise.ts';
import { horizon } from './horizon.ts';
import { headlands } from './headland.ts';
import { reef } from './reef.ts';
import { tides } from './tide.ts';
import { imprints } from './imprints.ts';

export function shoreline(scene, car, mirror, obstacles, renderer, camera) {
  const root = group(scene);
  root.name = '珠光海岸';
  const grain = coastalNoise();
  const beacon = headlands(root, grain);
  const view = horizon(root, renderer, camera);
  const spray = wheelWash(root, car, grain);
  const station = { value: 2000 };
  const colony = hermits(root, station);
  const flow = tides(root, mirror, spray.uniforms, grain, view.uniforms, colony.contacts),
    marks = imprints(root, car);
  const pearl = nacre(grain),
    matte = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.64 });
  const glass = shoreFade(beachGlass(grain), station, 42, 75);
  const small = shoreFade(matte.clone(), station, 35, 62);
  const petals = flexible(shoreFade(matte.clone(), station, 35, 62));
  const arch = mesh(root, archShell(), pearl, lane(-archS), 0.14, -archS);
  arch.name = '珍珠母螺拱';
  arch.layers.enable(1);
  const star = mesh(root, seaStar(), matte, lane(-archS) + 5.15, 2.38, -archS + 2.29);
  star.scale.setScalar(3.25);
  star.rotation.set(-0.11, -0.38, -0.37);
  star.name = '蔷薇海星';
  star.layers.enable(1);
  for (const [dx, z, r, name] of [
    [-5.22, -archS + 1, 2.45, '螺壳'],
    [5.15, -archS + 2.29, 2.02, '海星'],
    [6.5, -archS, 1.5, '螺壳'],
  ] as const) {
    obstacles.push({ x: lane(-archS) + dx, z, r, name, top: Infinity });
  }
  const shell = moonShell(),
    clam = scallop(),
    blooms = [0, 1, 2, 3, 4].map(duneFlower),
    roots = [];
  const smallStar = seaStar(true),
    smallClam = scallop(true);
  const stone = pebble(),
    chip = new T.IcosahedronGeometry(1, 0);
  const trees = [palm(0), palm(1)];
  // Small, separated groups on the dune side. Leave the intertidal margin open.
  const palms: [number, number, number, number][] = [
    [2006, 6.77, 1.56, 2.44],
    [2013, -8.85, 1.51, 1.27],
    [2049, 5.11, 0.87, 2.75],
    [2052, 7.31, 1.15, 2.5],
    [2081, 6.42, 1.04, 3.62],
    [2118, 5.96, 0.49, 2.78],
    [2122, 7.36, 0.79, 3.38],
    [2179, 6.64, 0.96, 3.47],
    [2184, 7.91, 1.19, 2.59],
    [2224, 4.88, 0.77, 2.87],
    [2266, 7.1, 0.61, 3.5],
    [2306, 7.27, 0.67, 3.97],
  ];
  const clock = { value: 0 },
    canopy = matte.clone();
  const exposeReef = reef(root, grain, clock, station);
  const bark = palmBark(grain);
  canopy.onBeforeCompile = (shader) => {
    shader.uniforms.breeze = skyUniforms.windSpeed;
    shader.uniforms.palmTime = clock;
    shader.vertexShader =
      'uniform float breeze,palmTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      float bend=smoothstep(1.6,6.,length(position.xz));
      float wind=sin(palmTime*1.63+position.z*.45+instanceMatrix[3].z*.64+position.x*.78);
      transformed.y+=min(.28,breeze*.027)*bend*wind;
    `,
      );
  };
  const pods = [];
  const obj = new T.Object3D();
  const tint = [0x36c1af, 0x76dfdb, 0x2088a6, 0xf3cdb7, 0xa397dc, 0xffaf97];
  const shells = [0xffeee1, 0xffcca6, 0xffe0ee, 0xffd9b7];
  const occupied = [];
  const bank = (s, u) => sand(lane(-s) + u, -s);
  function hero(g, m, name, s, u, size, xrot, yrot, zrot, bury) {
    occupied.push({ s, x: lane(-s) + u, r: size * 0.78 });
    const p = mesh(root, g, m, lane(-s) + u, bank(s, u) - bury, -s);
    p.scale.setScalar(size);
    p.name = name;
    p.rotation.set(xrot, yrot, zrot);
    p.layers.enable(1);
    return p;
  }
  hero(smallStar, matte, '浅滩海星', 2112.4, 2.05, 0.706, -1.27, 0.14, -0.35, -0.12);
  hero(clam, pearl, '扇贝', 2115.9, 3.64, 1.73, -0.59, -0.47, 0.28, 0.11);
  hero(clam, pearl, '扇贝', 2011, 3.98, 2.32, -0.72, -0.74, -0.28, 0.17);
  hero(clam, pearl, '扇贝', 2019, -5.64, 1.62, -0.52, 0.4, 0.62, 0.22);
  hero(shell, pearl, '月亮螺', 2007, -3.37, 1.11, -0.19, 0.4, 0.2, -0.46);
  hero(smallStar, matte, '浅滩海星', 2015, -3.68, 1.12, -0.31, 0.26, -0.26, -0.51);
  function crab(s, u, r) {
    const x = lane(-s) + u;
    // Leave the walking track clear of shells and loose stones.
    occupied.push({ s, x, r: r * 1.21 });
    colony.add(s, u, r);
  }
  crab(2012, -1.56, 0.51);
  crab(2007.24, 1.39, 0.45);
  crab(2027, 2.2, 0.49);
  setSeed(49162);
  for (let start = 1960; start < 2340; start += 20) {
    const batches = new Map();
    function place(name, g, material, s, u, y, size: XYZ, rot: XYZ, color = 0xffffff, shadow = false) {
      if (g === smallStar || g === stone) {
        const x = lane(-s) + u;
        if (
          occupied.some((q) => Math.abs(s - q.s) < 2 && Math.hypot(x - q.x, s - q.s) < q.r + size[0] * 0.68)
        )
          return;
        occupied.push({ x, s, r: size[0] * 0.87 });
      }
      if (!batches.has(g)) batches.set(g, { list: [], name, material, shadow });
      const { list } = batches.get(g);
      obj.position.set(lane(-s) + u, y, -s);
      obj.rotation.set(...rot);
      obj.scale.set(...size);
      obj.updateMatrix();
      list.push([obj.matrix.clone(), col(color)]);
    }
    function plant(s, u, h, angle) {
      const y = bank(s, u),
        palm = pick(trees);
      if ((s > 2300 && u < 1) || s > 2316) return;
      if (y < -0.14) return;
      for (const [key, name] of [
        ['wood', '椰干'],
        ['fronds', '椰叶'],
      ])
        place(
          name,
          palm[key],
          key === 'fronds' ? canopy : bark,
          s,
          u,
          y - 0.27,
          [h, h, h],
          [0, angle, 0],
          0xffffff,
          true,
        );
      obstacles.push({ x: lane(-s) + u, z: -s, r: 0.43 * h, top: Infinity, name: '椰树' });
    }
    for (const spec of palms) if (spec[0] >= start && spec[0] < start + 20) plant(...spec);
    for (let j = 0; j < 6; j++) {
      const s = start + rand(0, 20);
      if (s < 2034 || s > 2319 || ford(s) > 0.3) continue;
      if (s > 2113 && s < 2118.35) continue;
      const u = rand(3.22, 5.9),
        y = bank(s, u);
      if (y < 0.04 || j % 2) continue;
      const size = rand(0.75, 1.91),
        rock = j % 3 === 0;
      place(
        rock ? '月亮螺' : '扇贝',
        rock ? shell : smallClam,
        pearl,
        s,
        u,
        y + (rock ? 0.18 : -0.095) * size,
        [size, size, size],
        [rand(-0.99, -0.21), rand(-1.2, 1.2), rand(-0.57, 0.57)],
        pick(shells),
        true,
      );
      obstacles.push({ x: lane(-s) + u, z: -s, r: size * 0.62, top: y + size, name: '海贝' });
    }
    if (start > 2020 && start < 2300 && start !== 2120 && start !== 2140)
      crab(start + 4, rand(1.63, 1.96) * (start % 40 ? -1 : 1), rand(0.36, 0.57));
    for (let j = 0; j < 195; j++) {
      const s = start + rand(0, 20),
        sign = j % 2 ? -1 : 1;
      const u = sign * (rand(1.56, 5.4) + 0.32 * sin(s * 0.98)),
        y = bank(s, u);
      if (y < -0.58 || (s > 2030 && sign < 0 && (j % 12 !== 1 || (s > 2095 && s < 2128)))) continue;
      const r = rand(0.075, 0.53) * (s < 2030 ? 1.53 : 1),
        yaw = rand(0, TAU);
      if (j < 85) {
        const size = r * rand(0.11, 0.31);
        place(
          '碎珊瑚',
          chip,
          glass,
          s,
          u,
          y,
          [size, size * 0.47, size * 0.776],
          [0.16, yaw, 0.1],
          pick(tint),
        );
      } else if (j < 142) {
        if (Math.abs(u) < 1.66 + r) continue;
        place(
          '潮池海玻璃',
          stone,
          glass,
          s,
          u,
          y - 0.026,
          [r, 0.62 * r, 0.96 * r],
          [0.18, yaw, -0.06],
          pick(tint),
          true,
        );
      } else if (j < 150) {
        if (y < -0.14) continue;
        place(
          '小海星',
          smallStar,
          small,
          s,
          u,
          y + 0.043,
          [1.42 * r, 1.42 * r, 1.42 * r],
          [-1.48, 0.1, yaw],
          pick(shells),
        );
      }
    }
    // Space individual stems along the dune line. Independent of pebble piles
    // and rooted at the sampled terrain rather than a single radial bouquet.
    const flower = (s, u, kind, size, twist) => {
      const y = bank(s, u);
      if (s < 2001 || s > 2319 || y < 0.052 || ford(s) > 0.28) return;
      const x = lane(-s) + u;
      if (palms.some(([p, v]) => Math.hypot(s - p, x - lane(-p) - v) < 1.24)) return;
      if (obstacles.some((o) => Math.abs(o.z + s) < 2 && Math.hypot(o.x - x, o.z + s) < o.r + 0.13)) return;
      const span = size * (kind === 2 || kind === 4 ? 0.11 : 0.18);
      if (occupied.some((q) => Math.abs(s - q.s) < 2 && Math.hypot(x - q.x, s - q.s) < q.r + span * 0.82))
        return;
      if (roots.some((p) => Math.abs(p.s - s) < 1 && Math.hypot(p.x - x, p.s - s) < p.span + span + 0.084))
        return;
      roots.push({ s, x, span });
      place(
        '沙丘野花',
        blooms[kind],
        petals,
        s,
        u,
        y - 0.029,
        [size * 1.13, size * (0.89 + 0.14 * sin(s * 3.1)), size * 1.13],
        [0.09 * sin(11 * u), twist, 0.13 * sin(s)],
        0xffffff,
        true,
      );
    };
    if (start >= 2000 && start <= 2300) {
      for (let j = 0; j < 108; j++) {
        const s = start + rand(0, 20);
        if (sin(0.85 * s) + 0.47 * sin(1.9 * s) < -0.53 && j % 5 !== 0) continue;
        const kind = pick([0, 0, 1, 1, 2, 2, 3, 4]);
        const u = 2.23 + 0.315 * sin(0.69 * s) + 0.22 * sin(2.5 * s) + rand(0, 1.47);
        const size = rand(0.65, 1.23) * (j % 4 ? 0.91 : 1.15);
        flower(s, s < 2018 && j % 4 === 0 ? -u : u, kind, size, rand(-1.94, 1.18));
      }
    }
    if (start === 2000) {
      for (const [s, u, r, k] of [
        [2006.7, -1.74, 0.57, 0],
        [2009, -2.23, 0.46, 2],
        [2010.8, 2.56, 0.49, 4],
        [2013, -2.54, 0.55, 1],
        [2014.3, -3.03, 0.96, 2],
        [2016.1, -2.48, 0.68, 0],
        [2015.4, 2.76, 0.67, 1],
        [2017.3, 3.13, 0.86, 4],
        [2019, -3.2, 0.94, 2],
      ]) {
        place(
          '潮池海玻璃',
          stone,
          glass,
          s,
          u,
          Math.max(-0.13, bank(s, u)),
          [r, r * 0.7, r * 0.76],
          [0.28 * sin(u), s, 0.16],
          tint[k],
          true,
        );
      }
      // Rounded, translucent-looking pebbles at the lip of the first pool.
      for (let j = 0; j < 102; j++) {
        const s = 2005 + 10 * ((j * 0.618) % 1),
          u = (j % 5 === 0 ? 1 : -1) * (1.69 + 0.63 * (1 + sin(j * 2.7)) + 0.32 * sin(s));
        const r = j % 9 === 0 ? 0.235 + 0.12 * sin(j) : 0.034 + 0.051 * (1 + sin(j));
        place(
          '潮池海玻璃',
          stone,
          glass,
          s,
          u,
          bank(s, u) + 0.024,
          [r, 0.63 * r, 1.24 * r],
          [0.22, j * 2.4, -0.13],
          tint[j % 5],
          true,
        );
      }
    }
    for (const [g, { name, material, list, shadow }] of batches) {
      const items = new T.InstancedMesh(g, material, list.length);
      items.name = name;
      items.receiveShadow = true;
      items.castShadow = shadow;
      for (const [i, [matrix, color]] of list.entries()) {
        items.setMatrixAt(i, matrix);
        items.setColorAt(i, color);
      }
      if (material === glass) items.renderOrder = -1;
      root.add(items);
      const tree = name === '椰叶' || name === '椰干';
      if (tree) items.layers.enable(1);
      else items.layers.set(2);
      // Palms and large shells keep their silhouettes at every distance.
      if (material === small || material === petals || material === glass)
        pods.push(batchRange(items, material === glass ? 75 : 62));
    }
  }
  let time = 0;
  function show(s) {
    root.visible = true;
    station.value = s;
    exposeReef(s);
    for (const { items, from, to } of pods) items.visible = s >= from && s <= to;
    colony.update(s, time);
    beacon(time);
  }
  function update(ride, dt, walker = null) {
    if (!ride) {
      marks.reset();
      spray.reset();
      return false;
    }
    time += dt;
    clock.value = time;
    const subject = walker ?? ride;
    show(-subject.z);
    flow(ride, dt, subject);
    spray.update(ride, dt, time, skyUniforms.windSpeed.value, walker);
    marks.update(ride);
    return true;
  }
  return { root, show, update, reflect: view.reflect };
}
const { sin } = Math;
