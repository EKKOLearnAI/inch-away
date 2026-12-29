import { overlookBench } from '../../model-library/models/overlook-bench.ts';
import { ridgePost } from '../../model-library/models/ridge-post.ts';
import { flexible } from '../../shared/plant-contact.ts';
import { vergePlants } from '../../shared/roadside.ts';
import { cairns, nearCairn } from './cairns.ts';
import { vergeStones } from '../../shared/stone.ts';
import { outdoorMaterial } from '../../shared/outdoor.ts';
import { narrowing } from '../../segment-03/src/route.ts';
import { onApron, summitStart } from './pass.ts';
import { foundationGap, pathGap } from './summit.ts';
import * as T from 'three';
import {
  PI,
  TAU,
  col,
  pick,
  rand,
  mat,
  mesh,
  group,
  box,
  rod,
  batch,
  setSeed,
  smooth,
  geometry,
  canvasMap,
} from './lib.ts';
import { height, lane, n } from './ground.ts';
import {
  postOfficeSite,
  laneSlope,
  forestAmount,
  meadowAmount,
  ridgeAmount,
  openness,
  overlookS,
  roadPools,
} from './route.ts';

// Dry high-ridge grass continues across the observatory and up to the snow.
const ridgeTufts = [0xdbc690, 0xe4c587, 0xb2aa79, 0xf5d898];
function ridgeGrass(x, z, field) {
  const dry = smooth(-0.48, 0.64, n(x * 0.079, z * 0.073) + 0.4 * field + 0.16 * ridgeAmount(-z));
  return col(0x737049).lerp(col(0xc8a369), dry).multiplyScalar(rand(0.58, 1.13));
}

function clearRoad(x, z, margin = 0) {
  if (-z < summitStart - 0.6) return false;
  if (onApron(x, z, margin + 0.36)) return true;
  const distance = Math.abs(x - lane(z)) / Math.hypot(1, laneSlope(z));
  return distance < 3.35 + margin;
}

// Lightweight leaf/grass mesh builder with vertex wind sway support.
class FloraBuilder {
  tips?: number[];
  head?: XYZ;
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
      const bright = 0.34 + 0.94 * t;
      for (const s of [-1, 0, 1])
        this.v(
          x + dx * q + dz * ww * s,
          y1 + ww * (s * roll + Math.abs(s) * 0.22),
          z + dz * q - dx * ww * s,
          c,
          bright * (s === 0 ? 1.32 : s < 0 ? 0.8 : 1.04),
        );
      const j = o + i * 3;
      if (i) this.i.push(j - 3, j - 2, j + 1, j - 3, j + 1, j, j - 2, j - 1, j + 2, j - 2, j + 2, j + 1);
    }
  }
  grass(x, y, z, a, r, c) {
    const o = this.p.length / 3,
      s = Math.sin(a),
      d = Math.cos(a),
      w = r * rand(0.018, 0.046),
      q = r * rand(0.28, 0.96);
    for (let k = 0; k <= 3; k++) {
      const t = k / 3 + 0.0001,
        b = w * (1 - t),
        h = r * (t * 1.38 - t * t * 0.48),
        l = q * t * t;
      this.v(x + s * l + d * b, y + h, z + d * l - s * b, c, 0.22 + 1.35 * t);
      this.v(x + s * l - d * b, y + h, z + d * l + s * b, c, 0.18 + 1.02 * t);
      const j = o + k * 2;
      if (k) this.i.push(j - 2, j - 1, j + 1, j - 2, j + 1, j);
    }
  }
  stem(a, b, r, c) {
    const tip = (this.tips ??= []);
    // Finish the previous flower head before starting another stalk.
    if (this.head) this.finishHead();
    this.head = b;
    for (let ring = 0; ring <= 6; ring++) {
      const t = ring / 6;
      const [x, y, z] = a.map((v, i) => T.MathUtils.lerp(v, b[i], t));
      const o = this.p.length / 3;
      for (let i = 0; i < 3; i++) {
        this.v(x + r * Math.cos((i * TAU) / 3), y, z + r * Math.sin((i * TAU) / 3), c, 1);
        tip.push(...b, t);
        if (!ring) continue;
        const j = (i + 1) % 3;
        this.i.push(o + i - 3, o + j - 3, o + j, o + i - 3, o + j, o + i);
      }
    }
  }
  finishHead() {
    while (this.tips.length / 4 < this.p.length / 3) this.tips.push(...this.head, 1);
  }
  build(windUniform) {
    const g = geometry(this.p, this.i, this.c);
    if (this.head) {
      this.finishHead();
      g.setAttribute('stemTip', new T.Float32BufferAttribute(this.tips, 4));
    }
    const m = mat(0xffffff, 0.84, 0, { vertexColors: true, side: T.DoubleSide });
    m.onBeforeCompile = (s) => {
      s.uniforms.uWind = windUniform;
      s.vertexShader =
        'uniform float uWind;\n' +
        s.vertexShader.replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>
          #ifdef USE_INSTANCING
            vec3 wp = (instanceMatrix * vec4(0., 0., 0., 1.)).xyz;
          #else
            vec3 wp = vec3(0.);
          #endif
          // Stop tiny moving petals from turning into bright, subpixel points on far hills.
          float distanceFade = smoothstep(22., 57., distance(cameraPosition,wp));
          float sway = max(0., position.y) * max(0., position.y);
          float expose = smoothstep(175., 235., -wp.z);
          float gust = sin(uWind * 2.1 + wp.x * .35 + wp.z * .28) + .45 * sin(uWind * 3.7 - wp.z * .62);
          transformed.x += sway * gust * .24 * expose;
          transformed.z += sway * cos(uWind * 1.7 + wp.x * .29) * .12 * expose;
          transformed *= 1. - distanceFade;
          `,
        );
      s.fragmentShader = s.fragmentShader.replace(
        '#include <lights_fragment_end>',
        `
        #include <lights_fragment_end>
        reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(.16, .18, .05);
        `,
      );
    };
    if (this.head) flexible(m, true);
    outdoorMaterial(m, 'leaf');
    return { geometry: g, material: m };
  }
}

function makeShape(draw, windUniform) {
  const b = new FloraBuilder();
  draw(b);
  return b.build(windUniform);
}

const scatter = vergePlants(height, lane, nearCairn);

function nearFord(z) {
  for (const [at, , , h] of roadPools) {
    if (Math.abs(z - at) < h * 1.15) return true;
  }
  return false;
}

// Both sides of the pass use the same species, with independent placement.
export function meadowSpecies(uWind) {
  const tuft = makeShape((g) => {
    for (let i = 0; i < 11; i++)
      g.grass(
        rand(-0.12, 0.12),
        0,
        rand(-0.12, 0.12),
        rand(0, TAU),
        rand(0.24, 0.58),
        col(pick([0xc0a569, 0xd6ba86, 0x94854f, 0xd0ae64])),
      );
  }, uWind);

  const shrub = makeShape((g) => {
    for (let i = 0; i < 12; i++)
      g.blade(
        0,
        0,
        0,
        rand(0, TAU),
        rand(0.32, 0.84),
        rand(-0.15, 0.72),
        0.28,
        rand(0.045, 0.13),
        col(pick([0x867944, 0xaa904a, 0x746238])),
        4,
        rand(-0.4, 0.4),
      );
  }, uWind);

  // Alpine wildflower cluster (tall sunlit stems with bright blossoms)
  const bloom = makeShape((g) => {
    for (let j = 0; j < 5; j++) {
      const top = [rand(-0.28, 0.28), rand(0.32, 0.82), rand(-0.28, 0.28)];
      g.stem([0, 0, 0], top, 0.009, col(0x7e804b));
      const size = rand(0.072, 0.13),
        a = rand(0, TAU);
      for (let k = 0; k < 7; k++) {
        const ang = (TAU * k) / 7;
        g.blade(
          ...top,
          ang,
          size,
          (0.24 + Math.cos(ang + a) * 0.52) * size,
          0.02,
          0.032,
          col(0xffffff).multiplyScalar(1.17),
          3,
        );
      }
      for (let i = 0; i < 3; i++) g.blade(...top, (TAU * i) / 3, 0.035, 0.03, 0.01, 0.028, col(0xe69712), 2);
    }
  }, uWind);

  return { tuft, shrub, bloom };
}

export function meadow(scene, maps, obstacles, startZ = Infinity) {
  setSeed(73105921);
  const uWind = { value: 0 };

  const { tuft, shrub, bloom } = meadowSpecies(uWind);
  flexible(shrub.material);

  // Fallen autumn leaf (forest section)
  const leafShape = makeShape((g) => {
    g.blade(0, 0.032, 0, 0, 0.26, 0, 0.052, 0.082, col(0xd17922), 4, 0.1);
  }, uWind);

  const renderStones = vergeStones(maps, n);
  const pebble = {
    name: '山道砂砾',
    geometry: new T.IcosahedronGeometry(1, 0),
    material: mat(0x9e8c76, 0.94),
  };

  Object.assign(shrub, { name: '草甸灌丛' });
  Object.assign(leafShape, { name: '草甸落叶' });
  outdoorMaterial(pebble.material);

  // Sectorized flora across the full ~800-unit route (18 sectors x 45u, frustum-culled per sector!)
  const localPatches = [];
  const sectorLen = 45;
  for (let sec = 0; sec < 18; sec++) {
    const s0 = 96 + sec * sectorLen;
    const s1 = s0 + sectorLen;
    const parent = group(scene);
    const grass = [],
      bushes = [],
      flowers = [],
      rocks = [],
      fallen = [],
      gravel = [];

    const count = 780;
    for (let j = 0; j < count; j++) {
      const s = rand(s0, s1);
      const z = -s;
      const f = forestAmount(s);
      const m = meadowAmount(s);
      const rg = ridgeAmount(s);
      const open = openness(s);
      const side = pick([-1, 1]);
      // Spread wider in the open alpine meadow, tighter along the ridge shoulders.
      const spread = f > 0.5 ? 4.2 : m > 0.4 ? 10.5 : 8.2;
      const x = lane(z) + side * (1.72 + rand() ** 1.38 * spread);

      // Keep clear of post office front yard and weather station pad.
      if (s > 114 && s < 126 && x > 1.1) continue;
      if (clearRoad(x, z, 0.34)) continue;

      // Natural earthy highland meadow palette: autumn gold (forest) -> muted olive, sage & dry golden tussock (meadow/ridge).
      const grassTint =
        f > 0.45
          ? pick([0xffae58, 0xf2b95c, 0xc9d678])
          : rg > 0.5
            ? pick(ridgeTufts)
            : pick([0xbfba90, 0xd6c996, 0x9d9c69, 0xe6cb88]);
      grass.push([x, z, rand(0.46, 1.08) * (1 - 0.16 * rg), grassTint]);

      // Small median grass blades between wheel ruts on the alpine road!
      if (j % 7 === 0 && open > 0.35 && !nearFord(z) && s < summitStart - 0.6) {
        const mx = lane(z) + rand(-0.24, 0.24);
        grass.push([mx, z, rand(0.24, 0.44), pick([0xb09e6a, 0xc5b675])]);
      }

      if (j % (f > 0.4 ? 5 : 14) === 0) {
        bushes.push([
          x + side * 0.5,
          z,
          rand(0.26, f > 0.4 ? 0.96 : 0.62),
          f > 0.4 ? 0xf7b25c : pick([0xaea675, 0xbbb589]),
        ]);
      }

      // Rich wildflowers throughout the alpine meadow and along the ridge shoulders!
      if (j % (m > 0.35 ? 4 : rg > 0.4 ? 7 : 22) === 0) {
        const flTint =
          f > 0.5 ? 0xff9d34 : pick([0xfff9de, 0xffd236, 0x7cb4ff, 0xb996ff, 0xff9e78, 0xfff5d4, 0xffe44d]);
        flowers.push([x, z, rand(0.48, m > 0.35 ? 1.38 : 1.05), flTint]);
      }

      // Alpine granite rocks & roadside boulders (more visible along treeline & ridge outcrops).
      if (j % (rg > 0.45 ? 24 : 34) === 0) {
        const r = rand(0.18, rg > 0.45 ? 1.12 : 0.95);
        const rx = lane(z) + side * (2.55 + rand(0.4, rg > 0.45 ? 5.8 : 7.2));
        if (Math.hypot(rx - postOfficeSite.x, z - postOfficeSite.z) < 5.5 || clearRoad(rx, z, r + 0.25))
          continue;
        rocks.push([rx, z, r, 0xffffff, rand(0.56, 0.84)]);
        if (z <= startZ && r > 0.44 && Math.abs(rx - lane(z)) < 6.5) {
          obstacles.push({ x: rx, z, r: r * 0.82, top: height(rx, z) + r * 0.72, name: '山石' });
        }
      }
    }

    // Road gravel pebbles & autumn fallen leaves (forest)
    for (let j = 0; j < 260; j++) {
      const s = rand(s0, s1);
      const z = -s;
      const x = lane(z) + rand(-2.8, 2.8);
      const f = forestAmount(s);
      if (clearRoad(x, z, 0.05)) continue;
      if (j % 2 === 0) {
        gravel.push([x, z, rand(0.018, 0.088), pick([0xe6d4bc, 0xa89f92, 0xc9b498]), 0.55]);
      }
      if (f > 0.15 && j % 2 === 0) {
        fallen.push([x, z, rand(0.32, 1.18), pick([0xffb639, 0xff7c37, 0xfcf674])]);
      }
    }

    // Keep the original random sequence for the rest of the mountain.
    if (-s0 > startZ) {
      for (const items of [grass, bushes, flowers, rocks, gravel, fallen]) {
        let kept = 0;
        for (const item of items) {
          if (item[1] <= startZ) items[kept++] = item;
          else rand(); // rotation normally consumed by scatter()
        }
        items.length = kept;
      }
    }
    scatter(parent, tuft, grass, false, 'grass');
    scatter(parent, shrub, bushes, false);
    scatter(parent, bloom, flowers, false, 'flower');
    renderStones(scene, rocks, height, lane);
    localPatches.push({ object: parent, z: -(s0 + s1) * 0.5, reach: 95 });
    scatter(parent, pebble, gravel, false);
    scatter(parent, leafShape, fallen, false);
  }

  // Roadside alpine craftsmanship: pasture fences, ridge guard posts, cairns, overlook bench, and fluttering pennants!
  const oak = mat(0xdcb486, 0.84, 0, { map: maps.rough_wood_diff });
  oak.color.multiplyScalar(1.75);
  const darkWood = mat(0x9a754e, 0.86, 0, { map: maps.rough_wood_diff });
  const paintWhite = mat(0xf6f3ea, 0.55);
  const paintRed = mat(0xd94326, 0.48);

  const structures = group(scene);
  structures.name = '牧场围栏与护桩';

  // 1. Rustic meadow wooden fences along scenic bends
  for (const [side, start, end] of [
    [-1, 240, 272],
    [1, 308, 344],
    [-1, 382, 412],
  ]) {
    let prev;
    const fence = group(structures);
    fence.userData.modelPart = '牧场木栅栏';
    fence.userData.variants = true;
    for (let s = start; s <= end; s += 2.2) {
      const z = -s,
        x = lane(z) + side * 2.72,
        y = height(x, z);
      box(fence, darkWood, x, y + 0.34, z, 0.14, 1.02, 0.14, 0.014);
      if (prev) {
        for (const dy of [0.24, 0.62]) {
          rod(fence, oak, [prev[0], prev[1] + dy, prev[2]], [x, y + dy, z], 0.052);
        }
      }
      obstacles.push({ x, z, r: 0.14, top: y + 0.85, name: '木栅栏' });
      prev = [x, y, z];
    }
  }

  // 2. Mountain ridge low guard bollards along outer curves so the ridge edge reads crisply!
  for (let s = 442; s < summitStart - 2; s += 7.5) {
    if (Math.abs(s - overlookS) < 12) continue;
    const z = -s;
    for (const side of [-1, 1]) {
      // Place slightly staggered along both shoulders of the ridge.
      if ((Math.floor(s / 7.5) + (side > 0 ? 1 : 0)) % 2 !== 0) continue;
      const x = lane(z) + side * 2.68;
      const y = height(x, z);
      const post = ridgePost(darkWood, paintWhite, paintRed);
      post.position.set(x, y, z);
      structures.add(post);
      obstacles.push({ x, z, r: 0.14, top: y + 0.85, name: '山脊护桩' });
    }
  }

  // 3. Hand-stacked markers along the ridge.
  cairns(structures, maps, obstacles, localPatches);

  // 4. Mountain Ridge Overlook bench & altitude sign at s = 618 (best 360° pause spot!)
  const ovZ = -overlookS;
  const ovX = lane(ovZ) - 4.25;
  const ovY = height(ovX, ovZ);
  const bench = overlookBench(oak, darkWood);
  bench.position.set(ovX, ovY, ovZ);
  bench.rotation.y = 0.95;
  structures.add(bench);
  obstacles.push({ x: ovX, z: ovZ, r: 0.95, top: ovY + 1.0, name: '观景长椅' });

  const ovSignTex = canvasMap(256, 80, (c, w, h) => {
    c.fillStyle = '#f2e4c8';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#5c4228';
    c.lineWidth = 4;
    c.strokeRect(3, 3, w - 6, h - 6);
    c.fillStyle = '#2d2013';
    c.font = 'bold 26px system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('云脊观景台 · 2620m', w / 2, h / 2 + 1);
  });
  const ovSignZ = ovZ - 3.6;
  const ovSignX = lane(ovSignZ) - 4.1;
  const ovSignY = height(ovSignX, ovSignZ);
  const ovSign = group(structures, ovSignX, ovSignY, ovSignZ);
  ovSign.userData.modelPart = '海拔标牌';
  ovSign.rotation.y = 0.55;
  box(ovSign, darkWood, 0, 0.85, 0, 0.12, 1.8, 0.12, 0.012);
  box(ovSign, mat(0xffffff, 0.78, 0, { map: ovSignTex }), 0, 1.45, 0.07, 1.24, 0.38, 0.06, 0.01);
  obstacles.push({ x: ovSignX, z: ovSignZ, r: 0.25, top: ovSignY + 1.75, name: '海拔标牌' });

  batch(structures);

  // 5. Animated tapered triangular alpine pennants fluttering on slender timber poles along the ridge!
  const pennantColors = [0xe84b36, 0xffc83b, 0x3b86d6, 0xf7f2e6, 0x4ca66b];
  const flags = [];
  const triShape = new T.Shape();
  triShape.moveTo(0, 0.13);
  triShape.lineTo(0.68, 0);
  triShape.lineTo(0, -0.13);
  triShape.closePath();
  const triGeo = new T.ShapeGeometry(triShape);
  for (const [s, side] of [
    [452, -1],
    [536, 1],
    [624, -1],
    [718, -1],
    [792, 1],
  ]) {
    const z = -s;
    const x = lane(z) + side * 3.15;
    const y = height(x, z);
    const pole = group(scene, x, y, z);
    pole.name = '风旗木桩';
    box(pole, darkWood, 0, 1.45, 0, 0.08, 3.0, 0.08, 0.01);
    for (let k = 0; k < 3; k++) {
      const fm = mat(pick(pennantColors), 0.78, 0, { side: T.DoubleSide });
      const fMesh = mesh(pole, triGeo, fm, 0.04, 2.74 - k * 0.31, 0, false);
      fMesh.rotation.y = side * 0.4 + k * 0.15;
      flags.push({ mesh: fMesh, phase: s * 0.1 + k * 1.4, baseY: fMesh.rotation.y });
    }
    obstacles.push({ x, z, r: 0.16, top: y + 3.0, name: '风旗木桩' });
  }

  // Alpine flowers grow right up to the first patches of snow.
  setSeed(32362);
  for (let start = 876; start < 969; start += 25) {
    const grass = [],
      flowers = [],
      shrubs = [];
    for (let i = 0; i < 960; i++) {
      const z = -start - rand(0, 25);
      const u = (i % 2 ? 1 : -1) * (2.17 - 0.64 * narrowing(-z) + rand() ** 1.7 * 5.6);
      const x = lane(z) + u * Math.hypot(1, laneSlope(z));
      if (onApron(x, z, 1.8) || rand() < smooth(918, 965, -z)) continue;
      const patch = n(x * 0.22, z * 0.18);
      if (patch < -0.41) continue;
      grass.push([x, z, rand(0.45, 1.05), pick([0xa69966, 0xb3a668, 0xd3b381, 0x9f944e])]);
      if (i % 21 === 0) flowers.push([x, z, rand(0.46, 0.79), pick([0xfff1cd, 0x9685dc, 0xffd782])]);
      if (patch > 0.25 && i % 14 === 0)
        shrubs.push([x, z, rand(0.32, 0.79), pick([0x9b9657, 0xa69255, 0x7f8849])]);
    }
    const parent = group(scene);
    scatter(parent, tuft, grass, false, 'grass');
    scatter(parent, bloom, flowers, false, 'flower');
    scatter(parent, shrub, shrubs);
    // Keep the near edge through the 57-unit fade, including a reverse view.
    localPatches.push({ object: parent, z: -start - 12, reach: 80 });
  }
  // Follow the narrowing shoulders through the bend. Short straw grows in
  // broken patches with gaps of bare earth, like the preceding turbine ridge.
  setSeed(83123);
  const verge = group(scene),
    stems = [],
    blossoms = [],
    grit = [],
    stones = [],
    blades = [];
  for (let i = 0; i < 5800; i++) {
    const z = -rand(summitStart, 889);
    const u = rand(-3.65, 3.65),
      x = lane(z) + u * Math.hypot(1, laneSlope(z));
    if (i % 4 === 0) grit.push([x, z, rand(0.023, 0.097), 0xd9c0a2, 0.46]);
    const edge = Math.abs(u) - 1.72 + 0.49 * narrowing(-z) + 0.19 * n(x * 0.67, z * 0.59);
    if (edge < 0) {
      if (Math.abs(u) < 0.19 && n(x, z * 0.49) > 0.14) stems.push([x, z, rand(0.21, 0.38), pick(ridgeTufts)]);
      continue;
    }
    if (rand() < smooth(872, 889, -z)) continue;
    if (onApron(x, z, 0.22) || (x > 1 && pathGap(x, z) < 0.81)) continue;
    const patch = n(x * 0.31, z * 0.29);
    const size = rand(0.52, 1.07) * smooth(-0.18, 0.48, edge) * (1 + 0.16 * patch);
    if (patch > -0.22 && i % 3) blades.push([x, z, size * 1.27, ridgeGrass(x, z, patch)]);
    else if (patch > -0.54) stems.push([x, z, size, pick(ridgeTufts)]);
    if (edge > 0.28 && patch > 0.04 && i % 10 === 0)
      blossoms.push([x, z, size * 0.87, pick([0xfff5cc, 0xb29aff, 0xffbc36, 0x9cc0ed])]);
    if (edge > 1.28 && i % 29 === 0 && patch < 0.1)
      stones.push([x, z, rand(0.14, 0.69), 0xe7ddc1, rand(0.38, 0.74)]);
  }
  for (let i = 0; i < 2240; i++) {
    const x = rand(3.27, 19),
      z = rand(-879, -852.5);
    const foot = foundationGap(x, z);
    if (foot < 0.14) continue;
    if (i % 4 === 0) grit.push([x, z, rand(0.024, 0.095), 0xd9c0a2, 0.39]);
    if (pathGap(x, z) + 0.24 * n(x, z) < 0.82 && x < 9.1) continue;
    const patch = n(x * 0.32, z * 0.28);
    const size = rand(0.43, 1.03) * (1 + 0.22 * patch);
    if (i % 2 && patch > -0.18) blades.push([x, z, size * 1.33, ridgeGrass(x, z, patch)]);
    else if (patch > 0 || foot < 1.5) stems.push([x, z, size, pick(ridgeTufts)]);
    if ((patch > 0.19 || foot < 1.25) && i % 9 === 0)
      blossoms.push([x, z, size * 0.86, pick([0xb797ff, 0xffeda8, 0xffc348, 0xfff9de])]);
    if (foot < 1.1 && i % 8 === 0) stones.push([x, z, rand(0.19, 0.53), 0xc8b79d, 0.72]);
  }
  scatter(verge, shortGrass(uWind), blades);
  scatter(verge, tuft, stems, false, 'grass');
  scatter(verge, bloom, blossoms, false, 'flower');
  scatter(verge, pebble, grit);
  renderStones(verge, stones, height, lane);
  localPatches.push({ object: verge, z: -850, reach: 98 });
  grassPatches(scene, uWind, localPatches);
  return (dt, z) => {
    for (const patch of localPatches) patch.object.visible = Math.abs(patch.z - z) < patch.reach;
    uWind.value += dt;
    const t = uWind.value;
    for (const f of flags) {
      f.mesh.rotation.y = f.baseY + Math.sin(t * 4.2 + f.phase) * 0.28 + Math.sin(t * 7.5 + f.phase) * 0.12;
      f.mesh.rotation.z = Math.sin(t * 5.4 + f.phase) * 0.09;
    }
  };
}

// Short, wind-combed grass between the larger flowers. The seed is independent
// from the obstacle layout. Low blades follow the ground even on a steep bend.
export function shortGrass(wind) {
  const p = [],
    colors = [],
    idx = [];
  for (let i = 0; i < 20; i++) {
    const angle = i * 2.39996;
    const x = rand(-0.16, 0.16),
      z = rand(-0.14, 0.14),
      h = rand(0.085, 0.275),
      w = rand(0.007, 0.019);
    const a = Math.cos(angle),
      b = Math.sin(angle);
    const k = p.length / 3;
    p.push(
      x - a * w,
      -0.04,
      z - b * w,
      x + a * w,
      -0.04,
      z + b * w,
      x + h * (0.23 + 0.52 * b),
      h,
      z - 0.48 * a * h,
    );
    const top = rand(0.86, 1.5);
    colors.push(0.27, 0.28, 0.23, 0.34, 0.35, 0.32, top, top, top * 0.94);
    idx.push(k, k + 1, k + 2);
  }
  const g = geometry(p, idx, colors);
  const m = new T.MeshBasicMaterial({ color: 0xffffff, side: T.DoubleSide, vertexColors: true });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.windClock = wind;
    shader.vertexShader =
      'uniform float windClock;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        vec3 base=instanceMatrix[3].xyz;
        float gust=sin(base.z*.82+windClock*2.1+base.x*.57);
        transformed*=1.-smoothstep(19.,44.,length(cameraPosition-base));
        transformed.x+=max(0.,transformed.y)*gust*.18;
      `,
      );
  };
  return { geometry: g, material: flexible(m) };
}

function grassPatches(scene, wind, localPatches) {
  setSeed(259897);
  const { geometry: g, material: m } = shortGrass(wind);
  for (let s = 195; s < 900; s += 18) {
    const items = [];
    for (let i = 0; i < 3000; i++) {
      const z = -s - rand(0, 18),
        lateral = 1.55 + rand() ** 1.48 * 6.3;
      const x = lane(z) + (i % 2 ? lateral : -lateral);
      if (clearRoad(x, z, 0.04)) continue;
      const field = 0.58 * n(0.21 * x, 0.16 * z) + 0.26 * n(0.71 * x, 0.68 * z) + 0.16 * n(2 * x, 2 * z);
      if (field < -0.24 || rand() > 0.79 + field) continue;
      const size =
        rand(0.67, 1.57) * smooth(1.5, 2.38, lateral) * smooth(195, 226, -z) * (0.95 + field * 0.4);
      if (size < 0.28) continue;
      const tone = ridgeGrass(x, z, field);
      items.push([x, z, size, tone, rand(0.7, 1.22)]);
    }
    const patch = scatter(scene, { geometry: g, material: m }, items);
    if (!patch) continue;
    patch.name = 'Dry meadow';
    localPatches.push({ object: patch, z: -s - 9, reach: 68 });
  }
}
