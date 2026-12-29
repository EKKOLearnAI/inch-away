import * as T from 'three';
import { vec, TAU, smooth, geometry } from './lib.js';
import { lane } from './route.js';

export function trunkCenter(tree, h) {
  const { x, y, z, lean, lean2, phase, crown } = tree;
  const bend = smooth(3.4, crown, h) * (tree.hero ? 0.22 : 0.49);
  return vec(
    x + lean * h + bend * Math.sin(phase + h * 0.31),
    y + h,
    z + lean2 * h + bend * Math.cos(phase + h * 0.23),
  );
}

const up = vec(0, 1, 0);
const radial = (a) => vec(Math.sin(a), 0, Math.cos(a));
const along = (p, dir, length) => p.clone().addScaledVector(dir, length);
const mix = T.MathUtils.lerp;

// Split the last trunk ring into two arcs. The two new stems share the curved
// ridge between the ends of those arcs, so there is no cap or buried cone.
export function growBoughs(tree, { pts, ids, colors, uv, N, angle }) {
  const { x, z, hero, r, crown, phase } = tree;
  const across = x - lane(z);
  const near = Math.abs(across) < 10.6;
  const shoots = (tree.shoots = []);
  // Keep crown variations independent of the seeded layout of the road.
  let seed = (x * 219293 + z * 976933 + phase * 1e7) | 0;
  const random = (a, b) =>
    a + (b - a) * ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const seams = [];
  function vertex(p, u, v, light) {
    pts.push(p.x, p.y, p.z);
    uv.push(u, v);
    colors.push(light, light, light);
    return pts.length / 3 - 1;
  }
  const point = (i) => vec().fromArray(pts, i * 3);

  // Connect rings of different resolutions, reducing the detail towards the tips.
  function join(a, m, b, n) {
    let i = 0,
      j = 0;
    while (i < m || j < n) {
      if ((i + 1) * n <= (j + 1) * m) {
        ids.push(a + i, a + i + 1, b + j);
        i++;
      } else {
        ids.push(a + i, b + j + 1, b + j);
        j++;
      }
    }
  }

  // Ease both the geometry and the grain through the shoulder of the fork.
  function shoulder(root, target, count, axis, depart, steps, layers) {
    let prev = root;
    for (let j = 1; j < steps; j++) {
      const t = j / steps;
      const row = pts.length / 3;
      for (let k = 0; k <= count; k++) {
        const a = root + k,
          b = target + k;
        const start = point(a),
          end = point(b);
        const d = start.distanceTo(end) * 0.21;
        const p = start
          .lerp(end, t * t * (3 - 2 * t))
          .addScaledVector(axis, 3 * (1 - t) * (1 - t) * t * d)
          .addScaledVector(depart, -3 * t * t * (1 - t) * d);
        vertex(
          p,
          mix(uv[2 * a], uv[2 * b], t),
          mix(uv[2 * a + 1], uv[2 * b + 1], t),
          mix(colors[3 * a], colors[3 * b], t),
        );
      }
      seams.push(row, row + count);
      layers.push([row, count]);
      join(prev, count, row, count);
      prev = row;
    }
    join(prev, count, target, count);
  }
  // Relax the grain and outline together across changes in ring resolution.
  function fair(layers, rounds) {
    function sample([start, count], t, data, d, j) {
      const a = count * t;
      const i = Math.floor(a);
      const k = (start + i) * d + j;
      return i === count ? data[k] : mix(data[k], data[k + d], a - i);
    }
    for (let pass = 0; pass < rounds; pass++) {
      for (let i = 1; i < layers.length - 1; i++) {
        const [start, m] = layers[i];
        for (let k = 0; k <= m; k++) {
          for (let j = 0; j < 5; j++) {
            const data = j < 3 ? pts : uv,
              d = j < 3 ? 3 : 2,
              key = j < 3 ? j : j - 3;
            const a = sample(layers[i - 1], k / m, data, d, key);
            const b = sample(layers[i + 1], k / m, data, d, key);
            const offset = (start + k) * d + key;
            data[offset] = mix(data[offset], (a + b) * 0.5, 0.49);
          }
        }
      }
    }
  }
  function fork(base, depth, azimuth, length) {
    const { start, sides, o, axis, u, radius, repeats, height } = base;
    const v = vec().crossVectors(axis, u);
    const target = radial(azimuth);
    // Relative size and departure angle vary together. A smaller side limb
    // takes less of the circumference and leaves the parent more upright.
    const ratio = hero && depth === 3 ? 0.535 : random(0.43, 0.65);
    const span = Math.round(sides * (0.125 + ratio * 0.49));
    const middle = (Math.atan2(target.dot(v), target.dot(u)) * sides) / TAU;
    const cut = Math.round(middle - span / 2 + sides) % sides;
    const branchAngle = (TAU * (cut + span / 2)) / sides;
    const direction = u
      .clone()
      .multiplyScalar(Math.cos(branchAngle))
      .addScaledVector(v, Math.sin(branchAngle));
    const bridge = Math.max(3, Math.round(sides * 0.31));
    const first = point(start + cut),
      last = point(start + ((cut + span) % sides));
    const ridge = [],
      ridgeIndices = [];
    for (let k = 1; k < bridge; k++) {
      const t = k / bridge;
      const h = radius * 0.89 * Math.pow(Math.sin(t * Math.PI), 0.7);
      ridge.push(along(first.clone().lerp(last, t), axis, h));
    }

    // New UV seams lie inside the fork. The outer arc keeps the previous
    // ring's bark coordinates, including its phase across the wrap.
    for (const small of [true, false]) {
      const from = small ? cut : cut + span;
      const arc = small ? span : sides - span;
      const root = pts.length / 3;
      const u0 = uv[2 * start] + (from / sides) * repeats;
      const cover = (arc / sides) * repeats;
      const light = hero ? 0.87 : 0.71;
      const factor = small ? ratio : Math.sqrt(0.96 - ratio * ratio);
      const childR = radius * factor;
      const tiles = Math.max(Math.round((TAU * childR) / 4.7), Math.ceil(cover + 0.12));
      for (let k = 0; k <= arc; k++) {
        const index = start + ((from + k) % sides);
        const copy = vertex(point(index), u0 + (k / sides) * repeats, height, colors[index * 3]);
        seams.push(index, copy);
      }
      for (let k = 1; k < bridge; k++) {
        const p = ridge[small ? bridge - 1 - k : k - 1];
        const i = vertex(
          p,
          u0 + cover + ((tiles - cover) * k) / bridge,
          height + p.clone().sub(o).dot(axis) / 5.5,
          light * 0.79,
        );
        if (small) ridgeIndices[bridge - k] = i;
        else seams.push(ridgeIndices[k], i);
      }
      const count = arc + bridge;
      seams.push(root, vertex(point(root), u0 + tiles, height, colors[root * 3]));

      const outward = direction.clone().multiplyScalar(small ? 1 : -1);
      const cross = vec().crossVectors(axis, outward);
      const tilt = small ? (hero && depth === 3 ? 0.53 : 0.93 - ratio * 0.42) : ratio * 0.52;
      const depart = axis.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(outward, Math.sin(tilt));
      const distance = Math.max(length * (small ? random(0.83, 1.02) : random(1, 1.21)), radius * 2.08);
      const twist = random(-0.34, 0.34) * (depth === 3 ? 0.55 : 1);
      const rise = small ? random(0.43, 0.81) : random(0.16, 0.46);
      const end = along(o, depart, distance)
        .addScaledVector(cross, distance * twist * 0.51)
        .addScaledVector(up, rise * distance * 0.41);
      // Grow upward at the edge of a clearing. Neighbouring trees can still
      // overlap above the verge, without long straight limbs across the road.
      const bank = Math.sign(across);
      const clearance = bank * (end.x - lane(end.z)) + (hero ? 1.4 : 0);
      if (clearance < 3.7 && bank * depart.x < 0) {
        const shift = Math.min(3.7 - clearance, distance * 0.27);
        end.x += bank * shift;
        end.y += shift * 0.74;
        end.z += Math.sign(depart.z) * shift * 0.34;
      }
      const knuckle = along(o, depart, distance * 0.41).addScaledVector(cross, -twist * distance * 0.21);
      const tip = depart
        .clone()
        .addScaledVector(cross, twist * 1.45)
        .addScaledVector(up, rise)
        .normalize();
      const path = new T.CubicBezierCurve3(o, knuckle, along(end, tip, -distance * 0.31), end);
      const sway = distance * (depth === 1 ? 0.033 : 0.012);
      const steps = hero ? 15 : near ? 8 : 5;
      const sidesOut = hero
        ? Math.max(10, Math.round(childR * 20))
        : near
          ? Math.max(7, Math.round(childR * 15))
          : 6;
      const startAngle = (-Math.PI * arc) / count;
      const grain = random(0, TAU);
      const endR = childR * (depth > 1 ? random(0.69, 0.85) : 0.069);
      let prev = root,
        resolution = count,
        center = o,
        y = height;
      let xAxis = cross.clone(),
        ring;
      const spine = [],
        layers = [[root, count]];
      for (let j = 1; j <= steps; j++) {
        const t = mix(Math.min(0.57, (radius * 1.61) / distance), 1, (j - 1) / (steps - 1));
        const p = path.getPoint(t);
        p.addScaledVector(cross, Math.sin(t * TAU) * Math.sin(t * Math.PI) * sway);
        const dir = path
          .getTangent(t)
          .addScaledVector(
            cross,
            (sway / distance) *
              (TAU * Math.cos(t * TAU) * Math.sin(t * Math.PI) +
                Math.PI * Math.sin(t * TAU) * Math.cos(t * Math.PI)),
          )
          .normalize();
        y += center.distanceTo(p) / 5.5;
        center = p;
        xAxis.addScaledVector(dir, -dir.dot(xAxis)).normalize();
        const radialAxis = vec().crossVectors(xAxis, dir);
        const progress = (j - 1) / (steps - 1);
        const size = mix(childR, endR, depth > 1 ? progress : Math.pow(progress, 1.29));
        const m = j === 1 ? count : sidesOut;
        const at = pts.length / 3;
        for (let k = 0; k <= m; k++) {
          const a = startAngle + (TAU * k) / m;
          const ridge = Math.sin(grain + 3 * a + t * 2) * 0.056 + Math.cos(7 * a + grain - t) * 0.033;
          const scale = size * (1 + ridge);
          const w = along(p, radialAxis, scale * Math.cos(a)).addScaledVector(xAxis, scale * Math.sin(a));
          const index = vertex(w, u0 + (tiles * k) / m, y, light * (1 + ridge));
          if (k === m) seams.push(at, index);
        }
        if (j === 1 && near) shoulder(root, at, m, axis, dir, hero ? 6 : 3, layers);
        else join(prev, resolution, at, m);
        layers.push([at, m]);
        prev = at;
        resolution = m;
        spine.push({ p, dir, size });
        ring = {
          start: at,
          sides: m,
          o: p,
          axis: dir,
          u: along(vec(), radialAxis, Math.cos(startAngle)).addScaledVector(xAxis, Math.sin(startAngle)),
          radius: size,
          repeats: tiles,
          height: y,
        };
      }
      if (near) fair(layers, hero ? 6 : 2);
      const a = Math.atan2(tip.x, tip.z);
      if (depth > 1) {
        const turn = random(0.89, 2.19) * (small ? 1 : -1);
        fork(ring, depth - 1, a + turn, distance * random(0.65, 0.85));
      } else {
        shoots.push({ p: end, a, dir: tip, length: 0, radius: endR });
      }
      const twigs = depth === 1 ? (hero ? 5 : near ? 3 : 2) : hero ? 2 : near ? 1 : 0;
      for (let j = 0; j < twigs; j++) {
        const idx = Math.round((steps - 1) * (0.18 + (0.67 * (j + random(0, 0.5))) / twigs));
        const { p, dir, size } = spine[idx];
        const turn = (j % 2 === 0 ? 1 : -1) * random(0.61, 1.63);
        const reach = (hero ? random(2.9, 4.78) : random(1.32, 2.64)) + size;
        shoots.push({ p, a: a + turn, dir, length: reach, radius: Math.min(size * 0.42, 0.105 * reach) });
      }
    }
  }

  const o = trunkCenter(tree, crown);
  const start = pts.length / 3 - N - 1;
  const opening = near ? random(-0.65, 0.65) : random(-Math.PI, Math.PI);
  const azimuth = hero ? -2.0 : opening + (random(0, 1) < 0.5 ? Math.PI : 0);
  const depth = hero ? 3 : near ? 2 : 1;
  fork(
    {
      start,
      sides: N,
      o,
      axis: up,
      u: radial(angle),
      radius: r * (hero ? 0.81 : 0.72),
      repeats: uv[2 * (start + N)],
      height: crown / 5.5,
    },
    depth,
    azimuth,
    hero ? 6.98 : random(3.37, 5.06) + r * 0.76,
  );

  for (let j = 0; j <= start; j += N + 1) seams.push(j, j + N);
  const g = geometry(pts, ids, colors, uv);
  const normals = g.attributes.normal;
  const sum = vec(),
    other = vec();
  for (let i = 0; i < seams.length; i += 2) {
    const a = seams[i],
      b = seams[i + 1];
    sum.fromBufferAttribute(normals, a).add(other.fromBufferAttribute(normals, b)).normalize();
    normals.setXYZ(a, sum.x, sum.y, sum.z);
    normals.setXYZ(b, sum.x, sum.y, sum.z);
  }
  return g;
}
