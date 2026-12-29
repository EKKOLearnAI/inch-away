import { plantBatch } from '../../shared/roadside.ts';
import { extended } from '../../segment-04/src/path.ts';
import { onApron } from './pass.ts';
import { side, section } from '../../segment-03/src/route.ts';
import * as T from 'three';
import { canvasMap, col, rand, setSeed, smooth, TAU, geometry } from './lib.ts';
import { valleyShade } from './relief.ts';
import { height, lane, n } from './ground.ts';
import { rangeHeight, shoreHeight } from './highlands.ts';

// The roadside grid gives way to the mountain tiles outside the central valley.
export function surfaceHeight(x, z) {
  if (z < -876) {
    if (extended && z < -1370 && Math.abs(x - lane(z)) < 22) return height(x, z);
    if (z < -1399 || Math.abs(x - lane(z)) >= 55) return rangeHeight(x, z);
    return Math.max(rangeHeight(x, z), height(x, z));
  }
  if (Math.abs(x) >= 55 || z < -1008) return rangeHeight(x, z);
  if (Math.abs(x) < 48 && z > -987) return height(x, z);
  return Math.max(rangeHeight(x, z), height(x, z));
}

// Three fir profiles. Draw individual sprays on drooping, unevenly spaced boughs.
// Crossed crowns keep their volume when seen from a turn or below in a lake.
export function firs() {
  const atlas = canvasMap(1152, 768, (c) => {
    c.scale(1.5, 1.5);
    function line(x, y, u, v, width, tint) {
      c.lineWidth = width;
      c.strokeStyle = tint;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(u, v);
      c.stroke();
    }
    c.lineCap = 'round';
    for (let tree = 0; tree < 3; tree++) {
      const x = 128 + tree * 256;
      line(x, 506, x, 64, 7, '#715544');
      line(x, 412, x, 8, 3, '#837267');
      for (let j = 0; j < 127; j++) {
        const v = rand(0.01, 1);
        const y = 12 + v * (394 + tree * 12);
        const side = rand() > 0.5 ? 1 : -1;
        const r = Math.pow(v, 0.72) * rand(34, 116) * (1 - 0.12 * (tree % 2));
        const slope = rand(0.04, 0.52) - 0.61 * (1 - v) ** 4;
        const lum = rand(0.48, 1.11) * (1 - 0.39 * v) * (side < 0 ? 1 : 0.83);
        const shade = (l) => `rgb(${l * 238},${l * 250},${l * 238})`;
        // Droop near the stem and turn up at the tip like the roadside boughs.
        const arc = (t) => y + r * t * (slope + 0.51 * (1 - t));
        line(x, y, x + 0.5 * r * side, arc(0.5), 2.4, shade(0.58 * lum));
        line(x + 0.5 * r * side, arc(0.5), x + r * side, arc(1), 1.4, shade(0.76 * lum));
        for (let k = 0; k < 52; k++) {
          const f = rand(),
            xx = x + r * side * f,
            yy = arc(f);
          const tail = rand(0.6, 1.32) * (6 + 9 * (1 - f));
          const up = rand(-0.66, 1.39) - 0.36 * f;
          line(
            xx,
            yy,
            xx + tail * side,
            yy + tail * up,
            rand(0.95, 3.1),
            shade(lum * (up < 0 ? 1.38 : 0.91)),
          );
        }
      }
    }
  });
  const mat = new T.MeshBasicMaterial({
    map: atlas,
    side: T.DoubleSide,
    alphaTest: 0.31,
    alphaToCoverage: true,
  });
  const p = [],
    uv = [],
    index = [];
  for (let j = 0; j < 3; j++) {
    const a = (Math.PI * j) / 3,
      dx = 0.25 * Math.cos(a),
      dz = 0.25 * Math.sin(a);
    const k = p.length / 3;
    p.push(-dx, 0, -dz, dx, 0, dz, dx, 1, dz, -dx, 1, -dz);
    uv.push(j / 3, 0, (j + 1) / 3, 0, (j + 1) / 3, 1, j / 3, 1);
    index.push(k, k + 1, k + 2, k + 2, k + 3, k);
  }
  return { g: geometry(p, index, null, uv), mat };
}

// Break the spherical silhouette. A clipped top and two fracture planes give
// partially buried rock shelves a different profile from loose fallen blocks.
export function granite(g) {
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i);
    const s = 1 + 0.16 * n(x * 2.3 + z * 1.4, y * 1.6);
    x *= s;
    y *= s;
    z *= s;
    pos.setXYZ(i, Math.min(0.74 - y * 0.23, x), Math.min(y, 0.56 + 0.27 * x - 0.21 * z), z * 0.77 + 0.13 * y);
  }
  g.computeVertexNormals();
  return g;
}

function populate(scene, shape, items, name) {
  if (!items.length) return;
  const obj = new T.InstancedMesh(shape.g, shape.mat, items.length);
  const t = new T.Object3D();
  items.forEach(([x, y, z, w, h, d, angle, tint, tilt], i) => {
    t.position.set(x, y, z);
    t.scale.set(w, h, d);
    t.rotation.set(tilt, angle, 0, 'YXZ');
    t.updateMatrix();
    obj.setMatrixAt(i, t.matrix);
    obj.setColorAt(i, tint);
  });
  obj.name = name;
  obj.computeBoundingSphere();
  scene.add(obj);
}

export function foothills(scene, maps) {
  setSeed(4481203);
  const shadow = valleyShade();
  const tree = firs();
  setSeed(607481);
  const stone = {
    g: granite(new T.IcosahedronGeometry(1, 0)),
    mat: new T.MeshStandardMaterial({
      map: maps.mossy_rock_diff,
      roughness: 1,
      flatShading: true,
    }),
  };
  for (let sector = 0; sector < 9; sector++) {
    const trees = [],
      rocks = [];
    const start = -223 - 80 * sector;
    for (let i = 0; i < 9400; i++) {
      const z = start - rand(0, 80);
      const x = (i % 2 ? -1 : 1) * rand(9, 158);
      const offset = Math.abs(x - lane(z));
      if (z < -824 && (onApron(x, z, 3) || (z < -869 && Math.abs(side(x, z)) < 6.5))) continue;
      if (offset < 12 && z > -883) continue;
      const y = surfaceHeight(x, z);
      const shore = shoreHeight(x, y, z);
      if (shore < -0.75) continue;
      const dx = surfaceHeight(x + 1, z) - y,
        dz = surfaceHeight(x, z + 1) - y;
      const steep = Math.hypot(dx, dz);
      const body =
        n(x * 0.036 + 14, z * 0.031) + n(x * 0.074, z * 0.081) * 0.43 + n(x * 0.014, z * 0.016) * 0.63;
      const grove = body + 0.43 * smooth(7, 1, shore) + 0.26 * dz;
      const treeline = smooth(40, 25, y - 9 * smooth(880, 930, -z) + 4 * n(x * 0.053, z * 0.033));
      if (shore > 0.61 && steep < 1.09 && grove + rand(-0.18, 0.37) > 0.04 && rand() < treeline) {
        const h =
          rand(1.25, 5.65) *
          (z < -883 ? 1 : smooth(11, 24, offset)) *
          (0.63 + 0.48 * smooth(0.09, 0.93, grove));
        if (h < 1.15) continue;
        const w = h * rand(0.76, 1.37);
        const larch = n(x * 0.024, z * 0.028 - 1) + 0.38 * body + rand(-0.31, 0.21) > 0.69;
        const tint = larch
          ? col(0x94663a).lerp(col(0xf6c366), rand())
          : col(0x264740).lerp(col(0x94a064), rand());
        tint.multiplyScalar(rand(0.6, 1.21) * (0.8 + 0.32 * dz));
        trees.push([x, y - 0.14 * h - 0.19, z, w, h, w, rand(0, TAU), tint, rand(-0.06, 0.06)]);
        shadow(x, z, h * 0.36, h * 0.38, 0.73);
        shadow(x + 0.045 * h, z + 0.45 * h, h * 0.24, h * 0.81, 0.64);
      } else if (
        (shore < 1.5 && rand() < 0.53) ||
        (steep > 0.55 && rand() < 0.115) ||
        (offset < 26 && rand() < 0.13)
      ) {
        const r = rand(0.3, 1.33) * (steep > 0.6 ? 1.08 : 1);
        const a = n(x * 0.04, z * 0.06) * 0.6;
        const group = rand(2, 6);
        for (let j = 0; j < group; j++) {
          const u = x + (j ? rand(-r, r) : 0),
            v = z + (j ? rand(-2 * r, 2 * r) : 0);
          const b = surfaceHeight(u, v),
            size = j ? r * rand(0.14, 0.65) : r;
          const tint = col(0xb9b7bc).lerp(col(0x888d97), rand()).multiplyScalar(rand(0.83, 1.32));
          if (z < -870 && (Math.abs(side(u, v)) < 4.3 + size || steep > 0.61)) continue;
          rocks.push([
            u,
            b - 0.28 * size,
            v,
            size * 1.14,
            size * rand(0.5, 1.36),
            size * 1.48,
            a + rand(-1.17, 1.17),
            tint,
            rand(-0.64, 0.61),
          ]);
          shadow(u, v + 0.26 * size, size * 1.51, size * 1.72, 0.79);
        }
      }
    }
    populate(scene, tree, trees, 'Alpine forest');
    // Rocks on the steep cuts must be part of the rock face. Loose scree
    // only rests on shelves wide enough to support its full footprint.
    const stable = rocks.filter(([x, , z, w]) => {
      if (z < -868 || Math.abs(x - lane(z)) > 38) return true;
      const delta = Math.max(0.48, w * 0.65);
      const climb = surfaceHeight(x + delta, z) - surfaceHeight(x - delta, z);
      const grade = surfaceHeight(x, z + delta) - surfaceHeight(x, z - delta);
      return Math.hypot(climb, grade) < 1.19 * delta;
    });
    populate(scene, stone, stable, 'Granite outcrops');
  }

  // Clumps of stunted firs give way to bare, wind-scoured slate.
  const firsAtPass = [],
    rockPines = new Set();
  setSeed(47227);
  for (let i = 0; i < 260; i++) {
    const s = rand(883, 982),
      z = -s;
    const u = (i % 3 === 0 ? 1 : -1) * (4.65 + rand() ** 1.45 * 19);
    const x = lane(z) + u * section(s).width;
    const y = surfaceHeight(x, z);
    const h = rand(1.9, 6.2) * (1 - smooth(57, 75, y));
    if (h < 1.2 || (u < 0 && s < 907) || n(x * 0.14, z * 0.092) < -0.16) continue;
    const tint = col(0x21403c).lerp(col(0x638073), rand());
    const yaw = rand(0, TAU),
      lean = rand(-0.04, 0.04);
    const site = Math.floor(s / 14);
    if (Math.abs(u) < 8 && h > 2.2 && s < 938 && !rockPines.has(site)) {
      rockPines.add(site);
      plantBatch(
        scene,
        'pine',
        [[x, y - 0.14, z, h * 0.81, h, yaw, col(0xf1f9eb), lean]],
        site % 2,
        maps,
      ).layers.set(2);
    } else firsAtPass.push([x, y - 0.46, z, h, h, h, yaw, tint, lean]);
  }
  // The high-pass trees are seen close up. Taper the crossed sprays to a
  // narrow leader at the tip instead of cutting off the crown at the atlas edge.
  const pos = [],
    uv = [],
    indices = [];
  for (let plane = 0; plane < 3; plane++) {
    const a = (plane * Math.PI) / 3;
    for (let j = -16; j <= 16; j++) {
      const t = j / 16,
        x = t * 0.25;
      const tip = 1 - 0.61 * Math.abs(t) ** 0.93;
      for (const y of [0, tip]) {
        pos.push(x * Math.cos(a), y, x * Math.sin(a));
        uv.push((plane + 0.5 + t * 0.497) / 3, y);
      }
      const k = pos.length / 3 - 2;
      if (j > -16) indices.push(k - 2, k, k + 1, k - 2, k + 1, k - 1);
    }
  }
  const crown = geometry(pos, indices, null, uv);
  populate(scene, { g: crown, mat: tree.mat }, firsAtPass, 'Pass firs');
}
