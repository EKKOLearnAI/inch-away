import { vec, col, rand, TAU, smooth, setSeed } from '../../shared/lib.js';
import { height, n } from '../../segment-02/src/ground.js';
import { section } from '../../segment-03/src/route.js';
import { Twigs } from '../../segment-03/src/botany.js';

// End rings are in world space. Sample at the rim, including the downslope
// side, and allow for the wider triangles of the distant valley mesh.
export function bury(wood, sides, kind, first = wood.points.length / 3 - sides - 1) {
  for (let i = first; i <= first + sides; i++) {
    const k = i * 3;
    const bed = height(wood.points[k], wood.points[k + 2]);
    wood.points[k + 1] = Math.min(wood.points[k + 1], bed - (kind === 'collar' ? 1.85 : 0.92));
  }
  wood.contacts.push([first, sides + 1, kind]);
}

// A continuous, fluted root flare closes the downhill side even on young
// trees and on banks seen between two exposed surface roots.
function collar(wood, x, y, z, r, h, phase, anchor) {
  const sides = r > 2 ? 64 : 32;
  const bark = col(0xe2c19c),
    lichen = col(0xb6c778);
  const rim = [0.82, 1.62, 1.91, 2.06, 2.19, 2.32];
  const shoulder = [2.76, 1.94, 1.18, 0.53, 0.11, -0.25];
  for (let j = 0; j < rim.length; j++) {
    const t = j / (rim.length - 1);
    const center = anchor(shoulder[j] * h);
    const stem = 1 - smooth(0, 0.54, t);
    for (let i = 0; i <= sides; i++) {
      const angle = (TAU * i) / sides;
      const a = angle + phase + 0.15 * Math.sin(3 * t + angle * 2);
      const groove = Math.sin(5 * a + Math.cos(3 * a)) * 0.78 + 0.22 * Math.sin(a * 11);
      const lobe = Math.max(0, groove) ** 2;
      const d = r * (rim[j] + (0.28 + 1.18 * t) * lobe + 0.11 * groove);
      const pz = z + (center.z - z) * stem + Math.sin(angle) * d,
        path = section(-pz);
      const side = x < path.x ? -1 : 1;
      const px =
        path.x +
        side * Math.max(2.45 * path.width, side * (x + (center.x - x) * stem + Math.cos(angle) * d - path.x));
      const ground = height(px, pz);
      const py =
        y +
        shoulder[j] * h +
        (ground - y) * smooth(0.12, 0.81, t) +
        0.39 * r * groove * Math.sin(t * Math.PI);
      const tone = bark
        .clone()
        .lerp(lichen, lobe * 0.77)
        .multiplyScalar((0.68 + 0.32 * groove) * smooth(-0.52, 0.32, py - ground));
      const k = wood.points.length / 3;
      wood.points.push(px, py, pz);
      wood.colors.push(tone.r, tone.g, tone.b);
      wood.uv.push((i / sides) * Math.ceil(r * 4.2), 1.26 * t * h);
      if (j && i) wood.faces.push(k - sides - 2, k - sides - 1, k, k - sides - 2, k, k - 1);
    }
  }
  bury(wood, sides, 'collar');
}

// Project the feet of the buttresses onto the same height field as the tyres.
// A deep, narrow web widens and forks as it flattens against the forest floor.
function buttress(wood, base, angle, length, girth, phase, side, anchor) {
  const x0 = base.x,
    z0 = base.z;
  const samples = 23,
    sides = 16;
  const points = [];
  const color = col(0xe2c19c),
    top = col(0xaece80);
  const crest = base.y + 3.48 * girth;
  const joint = anchor(3.48 * girth);
  let walk = 0;
  for (let i = 0; i <= samples; i++) {
    const t = i / samples,
      d = t * length;
    const curve = 0.51 * Math.sin(t * 5 + phase) * t + 0.18 * Math.sin(t * 12 + phase);
    const stem = 1 - smooth(0, 0.38, t);
    const z = z0 + stem * (joint.z - z0) + d * Math.sin(angle) + curve * Math.cos(angle);
    const p = section(-z);
    const minWidth = (2.5 + 0.48 * (1 - t)) * p.width;
    const x =
      p.x +
      side *
        Math.max(
          minWidth,
          side * (x0 + stem * (joint.x - x0) + d * Math.cos(angle) - curve * Math.sin(angle) - p.x),
        );
    const ground = height(x, z);
    const ridge = girth * (0.69 + 0.31 * Math.cos(t * 12 + phase) + 0.084 * n(x, z)) * Math.sqrt(1 - t);
    const depth = (1 - t) ** 2.6;
    const y = ground + (crest - ground) * depth + ridge * 0.62 - 0.57 * smooth(0.82, 1, t);
    points.push(vec(x, y, z));
    if (i > 0) walk += points[i].distanceTo(points[i - 1]);
    const across = 0.052 + girth * 0.52 * (1 - t) ** 0.75;
    const high = ((0.36 + 0.93 * depth) * girth * (1 - t) ** 0.63 + 0.057) * smooth(-0.03, 0.18, t);
    for (let j = 0; j <= sides; j++) {
      const a = (j * TAU) / sides;
      const flute = 0.13 * Math.sin(5 * a + 0.8 * Math.sin(t * 7) + phase) + 0.062 * Math.sin(9 * a - t * 12);
      const edge = Math.cos(a) * across * (1 + flute - 0.38 * Math.sin(a));
      const up = Math.sin(a);
      const rise = up * (high * (1 + flute) + Math.max(0, -up) * Math.max(0.21, y - ground));
      const k = wood.points.length / 3;
      const px = x - Math.sin(angle) * edge,
        pz = z + Math.cos(angle) * edge;
      const py = up < -0.52 ? Math.min(y + rise, height(px, pz) - 0.42) : y + rise;
      wood.points.push(px, py, pz);
      wood.uv.push((j / sides) * 2, walk * 0.54);
      const tone = color
        .clone()
        .lerp(top, smooth(0.33, 1, up) * 0.9)
        .multiplyScalar((0.57 + 0.29 * up + flute * 1.67) * smooth(-0.2, 0.36, y + rise - ground));
      wood.colors.push(tone.r, tone.g, tone.b);
      if (i && j) wood.faces.push(k - sides - 2, k - 1, k, k - sides - 2, k, k - sides - 1);
    }
  }
  bury(wood, sides, 'ridge');
  // Slender woody runners follow the spine, breaking off into the soil.
  for (const sign of [-1, 1]) {
    const strand = [];
    for (let j = 0; j <= 10; j++) {
      const index = j * 2 + 2,
        t = index / samples;
      const u = points[index];
      const offset = sign * girth * (0.28 * (1 - t) + 0.11 * Math.cos(6.4 * t + phase)) * smooth(0, 2, j);
      const lift = 0.49 * girth * (1 - t) ** 0.65 + 0.075 * Math.sin(t * 12 + phase);
      strand.push([
        u.x - offset * Math.sin(angle),
        u.y + lift * smooth(0, 2, j) - 0.57 * smooth(0.78, 1, t),
        u.z + offset * Math.cos(angle),
        0.121 * (1 - t) + 0.014,
      ]);
    }
    wood.draw(strand, 18, 7, 0xc4b686, 0.15);
    bury(wood, 7, 'runner');
  }
  for (const sign of [-1, 1]) {
    const pts = [],
      start = sign > 0 ? 9 : 13;
    for (let i = 0; i <= 6; i++) {
      const t = i / 6,
        p = points[start + Math.round(t * 9)];
      const v = angle + sign * 0.7 + 0.38 * Math.sin(7 * t + phase);
      const z = p.z + Math.sin(v) * 1.87 * t;
      const path = section(-z);
      const x = path.x + side * Math.max(2.12 * path.width, side * (p.x + Math.cos(v) * 1.87 * t - path.x));
      const y = height(x, z);
      pts.push([
        x,
        y + (p.y - y) * (1 - t) ** 2 + 0.14 * Math.sin(6 * t) - 0.52 * t ** 3,
        z,
        girth * (0.24 * (1 - t) ** 1.5 + 0.028),
      ]);
    }
    wood.draw(pts, 11, 7, 0xc7ad82, 0.19);
    bury(wood, 7, 'fork');
  }
  return points;
}

function blade(vine, petiole, angle, size, shade) {
  const across = vec(-Math.sin(angle), 0, Math.cos(angle));
  const axis = vec(Math.cos(angle) * 0.49, -0.8, Math.sin(angle) * 0.49);
  const origin = vine.points.length / 3;
  const rim = shade.clone().lerp(col(0xacc642), 0.26);
  for (let j = 0; j < 5; j++) {
    const t = j / 4;
    const p = petiole.clone().addScaledVector(axis, t * size);
    p.y += Math.sin(t * Math.PI) * 0.2 * size;
    const w = [0.08, 0.52, 0.43, 0.22, 0.008][j] * size;
    for (let i = -1; i <= 1; i++) {
      const q = p.clone().addScaledVector(across, w * i);
      if (i) q.y -= w * 0.28;
      vine.vertex(q, i ? shade : rim, 0.5 + 0.7 * t);
      const k = origin + j * 3 + i + 1;
      if (i > -1 && j) vine.faces.push(k - 4, k - 1, k, k - 4, k, k - 3);
    }
  }
}

// Long tendrils sag under the crossing limbs. Separate heart-shaped leaves
// turn away from the vine, with smaller, lighter pairs on the growing tip.
function hanging(wood, vine, arch) {
  const { root } = arch;
  // Trace the arch with interwoven lianas, thick at the host trunk and
  // disappearing into the canopy on the opposite side.
  for (let j = 0; j < 5; j++) {
    const pts = [];
    for (let k = 0; k <= 17; k++) {
      const t = 0.047 + 0.048 * k;
      const q = root.getPoint(t);
      const phi = 0.91 * Math.sin(j + 3.2 * t) + j * 1.31 + 0.56 * Math.sin(t * 11);
      const r = 1.12 + 0.25 * Math.cos(j + t * 15);
      pts.push([
        q.x + 0.21 * Math.cos(t * 11 + j),
        q.y + r * Math.cos(phi),
        q.z + r * Math.sin(phi),
        0.076 + 0.042 * Math.sin(t * 4 + j),
      ]);
    }
    const runner = wood.draw(pts, 42, 8, 0xa4a066, 0.13);
    for (let k = 0; k < 72; k++) {
      const t = rand(0.08, 0.89),
        q = runner.getPoint(t);
      blade(vine, q, k * 2.41, rand(0.12, 0.48), col(k % 2 ? 0x447514 : 0x54722e));
    }
  }
  for (let i = 0; i < 18; i++) {
    const a = rand(0.21, 0.82);
    const p = root.getPoint(a),
      drop = rand(1.56, 3.7);
    const q = root.getPoint(Math.min(0.91, a + 0.085));
    const spanHeight = section(-p.z).y;
    const loop = i % 3 === 0;
    const pts = [];
    for (let j = 0; j <= 6; j++) {
      const t = j / 6;
      const y = loop ? p.y + (q.y - p.y) * t - drop * Math.sin(t * Math.PI) : p.y - drop * t;
      const x = p.x + (loop ? q.x - p.x : 0.3) * t + 0.14 * Math.sin(i + t * 6);
      pts.push([
        x,
        Math.max(spanHeight + 3.16, y),
        p.z + 0.78 + (q.z - p.z) * t + 0.21 * Math.cos(i + t * 4),
        0.033 - 0.018 * t,
      ]);
    }
    const stem = wood.draw(pts, 17, 5, 0x809048, 0.08);
    for (let j = 0; j < 32; j++) {
      const t = rand(0.13, 1);
      const anchor = stem.getPoint(t);
      blade(
        vine,
        anchor,
        j * 2.4,
        rand(0.116, 0.32) * (loop ? 1 : 1.33 - 0.65 * t),
        col(j % 4 ? 0x385725 : 0x678832),
      );
    }
  }
}

// The shelf grows from one side of the bark, with fine bands on the upper
// surface and a thin pale growing edge. Layers share one attachment point.
function shelf(twigs, anchor, angle, radius) {
  const rings = [0, 0.34, 0.59, 0.74, 0.89, 0.965, 1, 0.94, 0];
  const shade = [0x472112, 0x853114, 0xbe501d, 0x94361c, 0xd76623, 0xeb9e51, 0xffdb99, 0xdbba89, 0x734522];
  const steps = 18;
  for (const [i, r] of rings.entries()) {
    for (let j = 0; j <= steps; j++) {
      const a = (j / steps - 0.5) * 2.85;
      const d = radius * r * (1 + 0.032 * Math.sin(a * 11));
      const y = 0.17 * Math.cos(r * 2.2) + Math.sin(6 * a) * r * 0.066 - (i >= 7 ? 0.106 : 0);
      const p = vec(Math.cos(angle + a) * d, y * radius, Math.sin(angle + a) * d);
      const k = twigs.points.length / 3;
      twigs.vertex(p.add(anchor), col(shade[i]), 0.75 + 0.19 * r);
      if (i && j) twigs.faces.push(k - steps - 2, k - 1, k, k - steps - 2, k, k - steps - 1);
    }
  }
}

// Locate the lower trunk centre at each joint height before bending a
// surface root away from it. Instanced trees can have nonuniform scales.
function along(path, y, limit) {
  let a = 0,
    b = limit;
  for (let j = 0; j < 9; j++) {
    const t = (a + b) * 0.5;
    if (path.getPoint(t).y < y) a = t;
    else b = t;
  }
  return path.getPoint((a + b) * 0.5);
}
export function roots(base, trunks, arches, wood, obstacles, oaks) {
  setSeed(50345 + base);
  const vine = new Twigs();
  const trees = [];
  for (const { a, b, root, host } of arches) {
    for (const [foot, path] of [
      [a, root],
      [b, host],
    ]) {
      const [x, y, z] = foot;
      const anchor = (dy) => along(path, y + dy, foot === a ? 0.19 : 0.41);
      trees.push([x, y, z, 1.45, anchor]);
      collar(wood, x, y, z, 1.24, 1.26, z, anchor);
    }
  }
  for (const [i, list] of trunks.entries())
    for (const [x, y, z, r, h, angle] of list) {
      const cs = Math.cos(angle) * r,
        sn = Math.sin(angle) * r;
      const anchor = (dy) => {
        const p = along(oaks[i].trunk, dy / h, 0.56);
        return vec(x + p.x * cs + p.z * sn, y + dy, z + p.z * cs - p.x * sn);
      };
      collar(wood, x, y, z, r, h, angle, anchor);
      const d = Math.abs(x - section(-z).x);
      if (d < 10.35 && r > 0.67 && r < 2) trees.push([x, y, z, r, anchor]);
    }
  for (const [x, y, z, r, anchor] of trees) {
    const side = Math.sign(x - section(-z).x);
    const center = vec(x, y, z);
    const target = side > 0 ? Math.PI : 0;
    for (let i = 0; i < 5; i++) {
      const a = target + (i - 2) * 0.71 + rand(-0.26, 0.26);
      const ridge = buttress(
        wood,
        center,
        a,
        rand(4.1, 6.8) * Math.sqrt(r),
        Math.sqrt(r) * rand(0.84, 1.33),
        rand(0, TAU),
        side,
        anchor,
      );
      // Include the new solid shoulders in the orbit camera's sightline.
      for (const step of [5, 9, 13, 17]) {
        const { x, y, z } = ridge[step];
        const r = 0.56 - 0.014 * step;
        if (Math.abs(x - section(-z).x) < 7.6 && y > height(x, z) + 0.14)
          obstacles.push({ x, z, r, top: Infinity, name: '板根' });
      }
      if ((i === 1 || i === 3) && Math.cos(x + z + i) < 0.74) {
        for (let j = 0; j < 6; j++) {
          const p = ridge[6 + j].clone();
          p.y += rand(0.11, 0.33);
          const dir = a + 1.46 * (i === 1 ? 1 : -1);
          shelf(vine, p, dir, rand(0.28, 0.64));
        }
      }
    }
  }
  for (const arch of arches) hanging(wood, vine, arch);
  return vine.points.length ? vine.build() : null;
}
