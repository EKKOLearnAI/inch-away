import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fracture, stoneFinish } from '../../shared/stone.js';
import { clamp, col, mesh, rand, TAU } from './lib.js';
import { height, lane, n } from './ground.js';
import { overlookS } from './route.js';

const { sin, cos, min, max } = Math;
const slate = 0x6f829a, green = 0x82948e, granite = 0xc1c7d3, chalk = 0xfffbe8;
const ochre = 0xc7a37b, sand = 0xe4cba7, brown = 0x8d7b6a, shale = 0x776f78;
const scree = [slate, granite, sand, shale, green, granite, brown, chalk];

// A small height field local to the pile. Drop each stone onto the highest
// point of contact between its underside and the stones already in place.
function support(ground) {
  const scale = 52; // samples per world unit within a one-unit footprint
  const surface = new Map();
  function settle(g, embed, bed) {
    const p = g.attributes.position, index = g.index.array;
    const roof = new Map();
    let lift = -Infinity;
    for (let i = 0; i < index.length; i += 3) {
      const a = index[i], b = index[i + 1], c = index[i + 2];
      const x = p.getX(a) * scale, z = p.getZ(a) * scale;
      const bx = p.getX(b) * scale - x, bz = p.getZ(b) * scale - z;
      const cx = p.getX(c) * scale - x, cz = p.getZ(c) * scale - z;
      const det = bx * cz - cx * bz;
      if (Math.abs(det) < 1e-7) continue;
      for (let u = Math.ceil(x + min(0, bx, cx)); u <= x + max(0, bx, cx); u++) {
        for (let v = Math.ceil(z + min(0, bz, cz)); v <= z + max(0, bz, cz); v++) {
          const s = ((u - x) * cz - (v - z) * cx) / det;
          const t = ((v - z) * bx - (u - x) * bz) / det;
          if (s < 0 || t < 0 || s + t > 1) continue;
          const y = p.getY(a) * (1 - s - t) + p.getY(b) * s + p.getY(c) * t;
          const key = u * 128 + v;
          if (det > 0) {
            const below = bed.get(key) ?? ground(u / scale, v / scale) - embed;
            lift = max(lift, below - y);
          } else roof.set(key, max(y, roof.get(key) ?? -Infinity));
        }
      }
    }
    // Seat small surface irregularities into one another instead of
    // balancing an entire stone on a single sampled grain.
    lift -= 0.013;
    g.translate(0, lift, 0);
    for (const [key, h] of roof) surface.set(key, max(h + lift, surface.get(key) ?? -Infinity));
  }
  // Pieces beside one another sit on the preceding course, so a chip at
  // the edge cannot accidentally lift an entire neighbouring block.
  return (pieces) => {
    const bed = pieces.length > 1 ? new Map(surface) : surface;
    for (const [g, thickness] of pieces) settle(g, thickness * 0.35, bed);
  };
}

// Broad, worn blocks. A diagonal ochre wedge carries the darker stone;
// the pale cap and small rounded pebble finish the narrower end.
function blocks(layer, flip) {
  const sign = flip ? -1 : 1;
  function add(tint, x, rx, rz, thick, dip, turn, taper = 0) {
    layer([tint, x * sign, 0, rx, rz, thick, dip * sign, turn, taper * sign]);
  }
  add(green, -0.02, 0.38, 0.32, 0.32, 0.15, 0.1, 0.12);
  add(granite, -0.01, 0.36, 0.29, 0.265, 0.1, -0.18, -0.19);
  add(ochre, 0.015, 0.315, 0.26, 0.195, 0.335, 0.22, -0.33);
  add(brown, 0.034, 0.234, 0.218, 0.18, 0.1, -0.34, -0.25);
  add(flip ? green : granite, 0.072, 0.23, 0.185, 0.217, 0.18, 0.21, -0.02);
  add(sand, 0.096, 0.183, 0.146, 0.2, 0.28, -0.22, -0.38);
  add(chalk, 0.081, 0.157, 0.112, 0.083, 0.02, 0.04, -0.13);
  if (!flip) add(brown, 0.085, 0.104, 0.085, 0.058, -0.035, -0.2);
}

// A stepped, rubble-filled foot. A long slab across several small stones
// ties the next layer together. Alternate broken flakes with heavier caps.
function shards(layer, seed) {
  const noise = (i) => n(seed + i * 4.31, i * 0.76);
  let k = 0;
  for (const [count, radius, thick] of [
    [5, 0.26, 0.214], [5, 0.236, 0.167], [4, 0.207, 0.15], [4, 0.164, 0.127], [3, 0.149, 0.101],
  ]) {
    const row = [];
    if (count >= 4) row.push([brown, 0, 0, 0.126, 0.12, thick, 0.09, 0.3]);
    const phase = noise(k) * 3;
    for (let j = 0; j < count; j++, k++) {
      const angle = (j * TAU) / count + phase + noise(k + 1) * 0.12;
      const r = radius + noise(k + 2) * 0.034;
      const yaw = angle + Math.PI / 2 + noise(k + 3) * 0.49;
      row.push([
        scree[(k + seed) % scree.length], r * cos(angle), r * sin(angle),
        radius * 3.95 / count, radius * 0.83, thick * (1 + 0.27 * noise(k)),
        0.23 * noise(k + 5), yaw, 0.45 * noise(k + 8),
      ]);
    }
    layer(...row);
  }
  layer([granite, -0.02, 0, 0.303, 0.22, 0.102, 0.09, -0.25, 0.21]);
  if (seed === 614) {
    layer(
      [shale, -0.048, -0.054, 0.235, 0.178, 0.151, 0.09, 0.28, 0.18],
      [sand, 0.16, 0.086, 0.136, 0.098, 0.084, -0.23, -0.76],
      [slate, -0.129, 0.104, 0.168, 0.082, 0.073, 0.17, 0.4],
    );
  } else layer([shale, 0.033, -0.025, 0.24, 0.207, 0.136, -0.08, 0.4]);
  layer(
    [sand, -0.065, 0.058, 0.152, 0.136, 0.101, 0.12, 0.3],
    [slate, 0.098, -0.057, 0.148, 0.152, 0.063, -0.11, -1.1],
  );
  if (seed === 348) {
    layer([slate, -0.025, 0, 0.235, 0.198, 0.141, 0.08, 0.25, -0.3]);
    layer([chalk, -0.054, 0, 0.184, 0.152, 0.072, -0.06, -0.51]);
    layer([brown, -0.031, 0.015, 0.129, 0.126, 0.083, 0.14, 0.53]);
  } else {
    layer([granite, 0.026, 0, 0.251, 0.198, 0.106, -0.095, 0.08, 0.34]);
    layer([ochre, 0.013, -0.018, 0.182, 0.15, 0.124, -0.11, -0.24, 0.19]);
    if (seed === 614) {
      layer([shale, 0.008, 0, 0.201, 0.137, 0.054, -0.03, 0.3]);
      layer([slate, 0.041, 0.015, 0.151, 0.128, 0.162, -0.045, 1.17, -0.25]);
    } else {
      layer([sand, -0.031, 0.012, 0.162, 0.14, 0.103, 0.18, -0.68]);
    }
  }
}

const sites = [
  [226, 1, 0.48, 1.08], [348, -1, -0.52, 1.05], [474, 1, 0.85, 1.26],
  [614, -1, -0.84, 1.27], [744, 1, 1.23, 1.16],
].map(([s, side, angle, size]) => ({
  s, angle, size, z: -s, x: lane(-s) + side * (Math.abs(s - overlookS) < 12 ? 4.4 : 3.25),
}));

// Leave room for the loose stones, the spread of the clump and its wind sway.
export function nearCairn(x, z, scale, kind) {
  const clearance = kind === 'flower' ? 0.8 + 0.85 * scale : 0.54 + (kind === 'grass' ? 0.67 : 0.38) * scale;
  for (const site of sites) {
    if (Math.abs(z - site.z) > 2) continue;
    if (Math.hypot(x - site.x, z - site.z) < clearance) return true;
  }
  return false;
}

export function cairns(parent, maps, obstacles, patches) {
  const material = stoneFinish(maps, 'cairn');
  for (const { s, x, z, angle, size } of sites) {
    const y = height(x, z);
    const right = cos(angle), forward = sin(angle);
    const ground = (u, v) => height(x + u * right - v * forward, z + u * forward + v * right) - y;
    const settle = support(ground);
    const stones = [];
    const worn = s === 226 || s === 474;
    // Horizontal offsets and radii are local to the pile. Dip leans the
    // whole stone, while taper gives the two ends different thicknesses.
    function piece([tint, dx, dz, rx, rz, thick, dip, yaw, taper = 0], loose = false) {
      const seed = s * 0.37 + stones.length * 3.71;
      const rounded = worn && stones.length % 3 === 0;
      const g = fracture(seed, n, loose ? 1 : worn ? 3 : 2, rounded ? 'water' : 'granite');
      const { position, color } = g.attributes;
      const mineral = col(tint).multiplyScalar(worn ? 2.65 : 3.03);
      const c = cos(yaw), a = sin(yaw);
      const jointX = cos(seed), jointZ = sin(seed);
      for (let i = 0; i < position.count; i++) {
        const px = position.getX(i), pz = position.getZ(i);
        // Break a different corner off each slab. Carry the joint through
        // both faces so the outline reads even at a low grazing angle.
        const h = position.getY(i);
        const grain = n(seed + px * 2.7, pz * 3.8 + h * 1.6);
        const face = px * jointX + pz * jointZ;
        const cut = worn ? 1 : min(1, (0.64 + 0.068 * grain - 0.14 * h) / max(0.01, face));
        const edge = worn ? 1 : cut * (1 + 0.119 * grain);
        const p = px * rx * edge, q = pz * rz * edge;
        const u = p * c - q * a, v = p * a + q * c;
        const t = clamp(0.5 + h * (h < 0 ? 0.52 : 0.68) * (worn ? 1 : 1.19)) - 0.5;
        const chip = worn ? n(seed + p * 12, q * 12) * 0.049 : grain * 0.109;
        const wedge = max(0.4, 1 + taper * u / rx);
        position.setXYZ(i, dx + u, thick * (t * wedge + chip) + u * dip, dz + v);
        const shade = color.getX(i) * (0.87 + 0.25 * t + 0.09 * grain);
        color.setXYZ(i, mineral.r * shade, mineral.g * shade, mineral.b * shade);
      }
      if (loose) g.translate(0, ground(dx, dz) + thick * 0.13, 0);
      stones.push(g);
      return [g, thick];
    }
    const layer = (...specs) => settle(specs.map((spec) => piece(spec)));
    if (worn) blocks(layer, s === 226);
    else shards(layer, s);
    // Keep the meadow's 15 seeded draws per pile so flag colours stay put.
    for (const tint of [shale, granite, sand, green, slate]) {
      const a = rand(0, TAU), r = rand(0.34, 0.42), b = rand(0.06, 0.11);
      piece([tint, r * cos(a), r * sin(a), b, b * 0.64, b, 0.12, a + 1.2], true);
    }
    const pile = mergeGeometries(stones);
    pile.computeBoundingBox();
    pile.scale(1, size / pile.boundingBox.max.y, 1);
    pile.computeVertexNormals();
    const object = mesh(parent, pile, material, x, y, z);
    object.rotation.y = -angle;
    object.name = '玛尼堆';
    patches.push({ object, z, reach: 125 });
    obstacles.push({ x, z, r: 0.48, top: y + size, name: '垒石路标' });
  }
}
