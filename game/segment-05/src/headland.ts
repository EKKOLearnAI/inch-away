import * as T from 'three';
import {
  vec,
  mat,
  mesh,
  group,
  cyl,
  ball,
  box,
  rod,
  TAU,
  col,
  rand,
  pick,
  setSeed,
} from '../../shared/lib.ts';
import { broadleafMaterial, grove } from './forest.ts';
import { limestoneColor, limestoneRelief } from './limestone.ts';
import { Surface } from './sculpt.ts';
import { west, lane, smooth } from './route.ts';

// Build an asymmetric ridge with secondary spurs. A rocky intertidal
// platform, pale apron and continuous foliage meet along its contour.
function isle(radius, height, seed) {
  const g = new Surface();
  const { sin, cos, exp } = Math;
  setSeed(7524 + seed * 1657);
  const peak = rand(-0.32, 0.18),
    shift = rand(-0.15, 0.15),
    a0 = seed * 2.4;
  function shore(t, a) {
    const x = t * cos(a),
      z = t * sin(a);
    const bay = 1 + 0.098 * sin(a * 3 + a0) + 0.038 * sin(7 * a - a0) + 0.024 * sin(16 * a + 2.6);
    const ridge = exp(-((x - peak) ** 2 * 4.8 + (z - shift) ** 2 * 3.42));
    const spur = exp(-((x + 0.42) ** 2 * 9 + (z - 0.12) ** 2 * 8));
    const shelf = exp(-((x - 0.46) ** 2 * 11 + (z + 0.13) ** 2 * 5));
    const ledge =
      sin(x * 12 + z * 7 + a0) * 0.067 +
      0.046 * cos(z * 22 - x * 9) +
      0.016 * sin(33 * x + 29 * z) +
      0.009 * sin(51 * z - 62 * x + a0);
    const mass = 0.24 + 0.65 * ridge + 0.28 * spur + 0.26 * shelf + ledge;
    const y =
      height * (mass * (1 - t * t) * smooth(0.99, 0.65, t) + 0.061 * (1 - t)) -
      0.049 -
      0.36 * smooth(0.91, 1, t);
    return vec(x * radius * bay, y, z * radius * bay);
  }
  const near = seed === 3 || seed === 4;
  const count = near ? 110 : 34;
  const base = radius <= 8 && seed === 4;
  g.grid(count, count * 2, (t, u) => {
    const p = shore(t, u * TAU);
    const edge = t + 0.035 * sin(p.x * 2 + p.z) + 0.041 * sin(p.z * 0.84 - p.x * 0.46);
    const beach = smooth(0.73, 0.91, edge);
    const dye = col(0x163d32).lerp(col(0x857b62), smooth(0.61, 0.82, edge));
    dye.lerp(col(0xffead2), base ? 1 : beach);
    return [p, dye, 0.73 + 0.18 * sin(p.x + p.z) + 0.18 * beach];
  });
  const rockStart = g.points.length / 3;
  if (base) {
    const land = g.finish();
    land.setAttribute('mineral', new T.BufferAttribute(new Float32Array(rockStart).fill(0.72), 1));
    return { land };
  }

  // Exposed shelves break up into tilted slabs and smaller pieces of talus.
  // All fragments in an outcrop share its bedding plane and fracture direction.
  // Bake soft contact shade into the sand and exposed rock vertices.
  const shadows = [];
  const corner = (x) => Math.sign(x) * Math.abs(x) ** 0.63;
  for (let k = 0; k < (near ? 132 : 37); k++) {
    const a = rand(0, TAU),
      t = rand(0.65, 0.956);
    const bearing = a + rand(-0.69, 0.69);
    const scale = radius * rand(0.013, 0.071);
    const slope = rand(-0.4, 0.26),
      phase = rand(0, TAU);
    const warm = col(pick([0xe6ceb4, 0xecddca, 0xb9aa98, 0xcebdac, 0xfbe6c4]));
    for (let j = 0; j < (near ? 7 : 3); j++) {
      const r = scale * (j ? rand(0.09, 0.66) : 1);
      const p = shore(t + (j ? rand(0.012, 0.074) : 0), a + (j ? (rand(-1.2, 1.2) * scale) / radius : 0));
      const h = r * rand(0.43, 1.04),
        length = rand(0.69, 1.37);
      if (near) shadows.push([p, r]);
      const n = near && j < 3 ? 18 : 8;

      g.grid(n / 2, n, (v, u) => {
        const b = u * TAU,
          lat = (v - 0.5) * Math.PI;
        const size =
          corner(cos(lat)) *
          (0.94 +
            0.124 * sin(3 * b + phase) +
            0.088 * sin(5 * b + 2 * v - a) -
            0.135 * exp(-((cos(b + a) + 0.2 * v) ** 2) * 56));
        const x = corner(sin(b)) * size * length,
          z = corner(cos(b)) * size * 0.8,
          y =
            corner(sin(lat)) +
            slope * x +
            0.12 * z +
            0.095 * sin(8 * x + 3 * z + phase) -
            0.156 * exp(-((x + 0.16 * z + 0.134 * sin(b)) ** 2) * 65);
        const m = vec(r * x, h * (y - 0.14), r * (z + 0.22 * y));
        m.applyAxisAngle(vec(0, 1, 0), -bearing);
        return [m.add(p), warm, 0.26 + 0.74 * v + 0.07 * sin(b * 3 + v)];
      });
    }
  }

  const rockEnd = g.points.length / 3;
  const trees = grove(g, near);
  const countTrees = near ? Math.ceil(radius * radius * 0.96) : 416;
  for (let i = 0; i < countTrees; i++) {
    const a = rand(0, TAU),
      t = Math.sqrt(rand(0, 0.68)),
      p = shore(t, a);
    const clearing = sin(p.x * 0.57 + p.z) * 0.44 + cos(p.z * 0.43 - p.x * 0.23) * 0.52;
    if (t > 0.74 + 0.067 * clearing || p.y < 0.34) continue;
    const shrub = t > 0.62 + 0.082 * clearing || rand() < 0.23;
    const r = radius * (near ? (radius > 30 ? 0.035 : 0.052) : 0.067) * rand(0.62, 1.48) * (shrub ? 0.67 : 1);
    const c = col(pick([0x427854, 0x367556, 0x337064, 0x598547, 0x5b934c, 0x275e4a, 0x6b9356]));
    c.lerp(col(0x81ae68), 0.15 * (clearing + 1)).multiplyScalar(rand(0.76, 1.31));
    trees.tree(p, r, c, shrub);
    if (near) shadows.push([p, r * 1.23]);
  }
  if (near) {
    for (let j = 0; j < Math.floor(radius * 24); j++) {
      const a = rand(0, TAU),
        t = rand(0.61, 0.87) + 0.045 * sin(7 * a),
        p = shore(t, a);
      if (p.y < 0.14) continue;
      const r = rand(0.21, 0.58);
      trees.tree(p, r, col(pick([0x4f915b, 0x2f7868, 0x91ac5b, 0x4d8365])), true);
      shadows.push([p, r]);
    }
    contactShade(g, shadows);
  }
  const land = g.finish();
  const mask = new Float32Array(g.points.length / 3);
  mask.fill(1, rockStart, rockEnd);
  land.setAttribute('mineral', new T.BufferAttribute(mask, 1));
  return { land, foliage: trees.finish() };
}

function contactShade(g, shadows) {
  const cells = new Map();
  const cell = (x, z) => Math.floor(x) * 128 + Math.floor(z);
  for (const [p, r] of shadows) {
    for (let x = Math.floor(p.x - r * 1.47); x <= p.x + r * 1.47; x++) {
      for (let z = Math.floor(p.z - r * 1.47); z <= p.z + r * 1.47; z++) {
        const k = cell(x, z);
        if (!cells.has(k)) cells.set(k, []);
        cells.get(k).push([p, r]);
      }
    }
  }
  const v = g.points;
  for (let i = 0; i < v.length; i += 3) {
    const obstacles = cells.get(cell(v[i], v[i + 2]));
    if (!obstacles) continue;
    let shade = 0;
    for (const [p, r] of obstacles) {
      const d = ((v[i] - p.x) ** 2 + (v[i + 2] - p.z) ** 2 + 0.42 * (v[i + 1] - p.y) ** 2) / (r * r);
      shade += smooth(2.16, 0, d) * smooth(1.1, 0.12, (v[i + 1] - p.y) / r);
    }
    const a = 1 - Math.exp(-1.16 * shade);
    g.colors[i] *= 1 - 0.86 * a;
    g.colors[i + 1] *= 1 - 0.79 * a;
    g.colors[i + 2] *= 1 - 0.62 * a;
  }
}

function islandMaterial(grain) {
  const rock = new T.MeshStandardMaterial({ side: T.DoubleSide, vertexColors: true, roughness: 0.94 });
  rock.onBeforeCompile = (shader) => {
    shader.uniforms.grain = { value: grain };
    shader.vertexShader =
      'attribute float mineral; varying float stoneMask; varying vec3 outcrop;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\noutcrop=position;stoneMask=mineral;',
      );
    shader.fragmentShader =
      'varying float stoneMask;varying vec3 outcrop;uniform sampler2D grain;\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      vec3 site=outcrop;
      ${limestoneColor}
      diffuseColor.rgb*=.61+.39*smoothstep(-.07,.32,site.y);
    `,
        )
        .replace('#include <normal_fragment_maps>', limestoneRelief);
  };
  return rock;
}

export function headlands(parent, grain) {
  const rock = islandMaterial(grain),
    leaves = broadleafMaterial();
  for (const [i, [x, s, r, h]] of [
    [-78, 2296, 13.84, 11.04],
    [-73, 2425, 10.68, 7.38],
    [-43, 2395, 6.53, 4.86],
    [39, 2356, 42, 16],
    [36, 2312, 23, 11],
    [92, 2226, 18, 10.6],
    [-119, 2094, 15, 12],
    [-148, 2192, 10, 6.1],
    [-68, 1921, 19, 10],
    [54, 1937, 13, 12],
  ].entries()) {
    const { land, foliage } = isle(r, h, i);
    const island = mesh(parent, land, rock, west + x, 0, -s, false);
    island.name = '远海岛屿';
    const canopy = mesh(island, foliage, leaves, 0, 0, 0, false);
    canopy.name = '海岛阔叶林';
    canopy.layers.enable(6);
  }
  const tower = group(parent, lane(-2323) - 3.8, 0.24, -2323);
  tower.name = '潮汐灯塔';
  const coral = mat(0xde4833, 0.48),
    stone = mat(0xd9c3a5),
    milk = mat(0xfff7dc, 0.67),
    teal = mat(0x193f4b, 0.36, 0.48),
    gold = mat(0xfbac40, 0.36, 0.53);
  const light = new T.MeshStandardMaterial({ color: 0xffecaa, emissive: 0xffaa35, emissiveIntensity: 2.68 });
  const base = mesh(tower, isle(8, 2.2, 4).land, rock, 0, -0.38, 0);
  base.name = '灯塔基岩';
  cyl(tower, stone, 0, 0.49, 0, 2.76, 1.2, 2.52, 42);
  for (let j = 0; j < 5; j++)
    cyl(tower, j % 2 ? coral : milk, 0, 2.15 + 2.3 * j, 0, 2.16 - 0.16 * j, 2.31, 2 - 0.16 * j, 48);
  for (let i = 0; i < 4; i++) {
    const wall = group(tower);
    wall.rotation.y = i * Math.PI * 0.5;
    for (let k = 0; k < 3; k++) {
      const y = 3.86 + 3.01 * k,
        z = 1.99 - 0.213 * k;
      box(wall, teal, 0, y, z, 0.53, 1.12, 0.16, 0.07);
      box(wall, light, 0, y, z + 0.082, 0.34, 0.86, 0.05);
      box(wall, teal, 0, y, z + 0.135, 0.38, 0.061, 0.04);
    }
  }
  box(tower, teal, 0, 1.88, 2.14, 1.13, 2, 0.24, 0.1);
  box(tower, coral, 0, 1.84, 2.26, 0.87, 1.89, 0.08);
  cyl(tower, teal, 0, 12.64, 0, 1.45, 0.48, 2.08, 48);
  cyl(tower, coral, 0, 12.98, 0, 2.08, 0.21, 2.08, 48);
  for (let j = 0; j < 2; j++) {
    const ring = new T.Mesh(new T.TorusGeometry(1.98, 0.035, 6, 48), teal);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 13.55 + j * 0.41;
    tower.add(ring);
  }
  for (let i = 0; i < 16; i++) {
    const a = (i * TAU) / 16,
      x = Math.sin(a),
      z = Math.cos(a);
    cyl(tower, teal, 1.98 * x, 13.52, 1.98 * z, 0.038, 0.91);
    if (i % 2 === 0) cyl(tower, teal, 1.18 * x, 14.09, 1.18 * z, 0.082, 2.13);
  }
  cyl(tower, teal, 0, 13.26, 0, 1.24, 0.44);
  cyl(tower, light, 0, 14.25, 0, 0.86, 1.56);
  cyl(tower, teal, 0, 15.16, 0, 1.52, 0.28);
  cyl(tower, coral, 0, 15.96, 0, 1.55, 1.43, 0.09, 36);
  ball(tower, gold, 0, 16.67, 0, 0.17);
  rod(tower, teal, [0, 16.74, 0], [0, 17.91, 0], 0.044);
  for (let j = 0; j < 4; j++)
    box(tower, stone, 0, 0.09 + 0.178 * j, 3.83 - j * 0.41, 2.11 - 0.14 * j, 0.28, 0.58, 0.038);
  ball(tower, gold, 0.294, 1.76, 2.33, 0.081);
  const lamp = ball(tower, light, 0, 14.33, 1.18, 0.12);
  return (time) => {
    lamp.position.set(1.21 * Math.sin(time), 14.33, 1.21 * Math.cos(time));
  };
}
