import { plantBatch } from '../../shared/roadside.ts';
import { fracture, stoneFinish } from '../../shared/stone.ts';
import { outdoorMaterial, outdoorSurfaces } from '../../shared/outdoor.ts';
import { forestPostOffice, mailbox } from '../../shared/post-office.ts';
import * as T from 'three';
import {
  TAU,
  vec,
  group,
  mesh,
  mat,
  box,
  cyl,
  rand,
  batch,
  smooth,
  setSeed,
  canvasMap,
  geometry,
  col,
} from './lib.ts';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { trunkCenter, growBoughs } from './boughs.ts';
import { n, lane, height } from './ground.ts';
import { postOfficeSite, treelineGateS } from './route.ts';

// Build Episode 1's forest post office, mailboxes, autumn broadleaf forest (s = 94..180),
// thinning subalpine treeline trees (s = 175..232), and the dramatic treeline boulder gate.
export function postOffice(scene, maps, obstacles) {
  const oak = mat(0xf6c591, 0.82, 0, { map: maps.rough_wood_diff });
  oak.color.multiplyScalar(2.17);
  forestPostOffice(scene, postOfficeSite, height, obstacles);
  const posts = group(scene);
  for (const [s, side] of [
    [110, -1],
    [116.6, 1],
  ]) {
    const z = -s,
      x = lane(z) + side * 2.16,
      y = height(x, z);
    const g = group(posts, x, y, z);
    g.rotation.y = -side * 0.48;
    box(g, oak, 0, 0.65, 0, 0.154, 1.61, 0.154, 0.018);
    mailbox(g);
    obstacles.push({ x, z, r: 0.23, top: y + 1.92, name: '邮筒' });
  }

  trailSign(posts, obstacles, oak);
  batch(posts);
  outdoorSurfaces(posts);
}

export function trailSign(posts, obstacles, oak = mat(0x946034, 0.82)) {
  // Trail signpost just past the post office pointing up toward the alpine ridge.
  const signZ = -132.5,
    signX = lane(signZ) + 2.42,
    signY = height(signX, signZ);
  const sign = group(posts, signX, signY, signZ);
  sign.name = '山路指路牌';
  sign.rotation.y = -0.32;
  box(sign, oak, 0, 0.9, 0, 0.13, 1.95, 0.13, 0.015);
  const signTex = canvasMap(256, 72, (c, w, h) => {
    c.fillStyle = '#e7cca0';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#6f4c28';
    c.lineWidth = 4;
    c.strokeRect(3, 3, w - 6, h - 6);
    c.fillStyle = '#3b2410';
    c.font = 'bold 28px system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('高山草甸 · 气象站 ↑', w / 2, h / 2 + 1);
  });
  const boardMat = mat(0xffffff, 0.8, 0, { map: signTex });
  box(sign, boardMat, -0.15, 1.54, 0.08, 1.18, 0.34, 0.06, 0.01);
  obstacles.push({ x: signX, z: signZ, r: 0.24, top: signY + 1.9, name: '指路牌' });
}

// Organic branching autumn trees for the forest corridor + thinning treeline trees.
export function treelineForest(scene, maps, obstacles, startZ = Infinity) {
  setSeed(9472611);
  const bark = mat(0xf4f0e3, 0.96, 0, {
    map: maps.bark_brown_02_diff,
    normalMap: maps.bark_brown_02_nor_gl,
    normalScale: new T.Vector2(1.42, 1.42),
    vertexColors: true,
  });
  const trees = group(scene);
  const trunks = [];

  function addTree(x, y, z, r, crownScale = 1, leanBias = 0) {
    const pts = [],
      colors = [],
      ids = [],
      uv = [],
      N = 22,
      H = 10;
    const tree = {
      x,
      y,
      z,
      r,
      hero: false,
      lean: rand(-0.11, 0.11) + leanBias,
      lean2: rand(-0.08, 0.08),
      crown: (9.8 + 3.4 * n(x * 1.24, z * 0.93) - r * 0.85) * crownScale,
      phase: TAU * n(x, z),
    };
    const replace = z < -126 && Math.abs(x - lane(z)) < 8.3 && (r < 0.695 || leanBias > 0.12);
    if (replace && z <= startZ) {
      const id = z < -189 ? 'pine' : x > lane(z) ? 'birch' : 'maple';
      const size = 4.7 + 5.6 * r;
      plantBatch(
        scene,
        id,
        [[x, height(x, z) - 0.18, z, size * 0.86, size, tree.phase, col(0xfff1cc)]],
        leanBias > 0.12 ? 2 : r < 0.48 ? 1 : 0,
        maps,
        height,
      );
      obstacles.push({ x, z, r: r * 1.07, name: '树干', top: Infinity });
    }
    if (replace || z > startZ) {
      // Skip bark construction but retain the layout of every tree uphill.
      for (let i = 0; i < (N + 1) * (H + 1); i++) rand();
      return;
    }
    trunks.push(tree);
    for (let j = 0; j <= H; j++) {
      const h = -1.8 + ((tree.crown + 1.8) * j) / H;
      const center = trunkCenter(tree, h);
      for (let i = 0; i <= N; i++) {
        const a = (i * TAU) / N;
        const s = Math.sin(a),
          c = Math.cos(a);
        const f = Math.exp(-1.1 * Math.max(0, h));
        const wave = n(s * 4 + x + h * 0.09, c * 4 + z + h * 0.13);
        const flare = r * (0.22 + 0.1 * Math.cos(a * 8)) * (1 - smooth(1.0, 3.1, h)) * f;
        const R = r * (1 - 0.014 * h + 0.06 * wave) + flare;
        const radius = R * (1 - 0.16 * smooth(0.35, 1, h / tree.crown));
        pts.push(center.x + radius * s, center.y, center.z + radius * c);
        const gr = smooth(0.3, 1.7, h + wave * 0.7);
        const b = (0.58 + 0.28 * gr + 0.14 * wave) * rand(0.72, 0.94);
        colors.push(b * (0.74 + 0.26 * gr), b, b * (0.59 + 0.41 * gr));
        uv.push((i / N) * Math.max(1, Math.round((TAU * r) / 4.7)), h / 5.5);
        const k = j * (N + 1) + i;
        if (i && j) ids.push(k - N - 2, k - N - 1, k, k - N - 2, k, k - 1);
      }
    }
    mesh(trees, growBoughs(tree, { pts, ids, colors, uv, N, angle: 0 }), bark);
    obstacles.push({ x, z, r: r * 1.07, name: '树干', top: Infinity });
  }

  // Dense autumn woodland around the post office & climb (s = 92..196), thinning naturally into the treeline.
  for (let row = 0; row <= 30; row++) {
    const sBase = 92 + row * 4.2;
    if (sBase > 224) break;
    const thinning = smooth(168, 224, sBase);
    for (const side of [-1, 1]) {
      const layers = sBase < 168 ? 5 : sBase < 200 ? 3 : 2;
      for (let i = 0; i < layers; i++) {
        if (thinning > 0.1 && rand() < thinning * (i === 0 ? 0.55 : 0.72)) continue;
        const z = -sBase + rand(-1.7, 1.7);
        const s = -z;
        // Keep clear around the post office cabin and front yard.
        if (s > 108 && s < 126 && side > 0 && i < 2) continue;
        if (s > 108 && s < 124 && i === 0) continue;
        const x = lane(z) + side * (rand(4.4, 6.8) + i * 3.8 + thinning * 1.6);
        if (Math.hypot(x - postOfficeSite.x, z - postOfficeSite.z) < 6.4) continue;
        const scale = 1 - 0.36 * thinning;
        const r = rand(0.42, 1.24) * scale;
        const windLean = thinning * 0.08 * side;
        addTree(x, height(x, z) - 0.42, z, r, scale, windLean);
      }
    }
  }

  // One iconic leaning treeline larch right beside the boulder gate (s = 217) framing the open meadow!
  const gateZ = -treelineGateS;
  const gateLarchX = lane(gateZ) - 4.7;
  addTree(gateLarchX, height(gateLarchX, gateZ) - 0.35, gateZ - 1.4, 0.56, 0.66, 0.14);

  // Batch trunks in Z-strips so off-screen forest is frustum culled once we climb into the alpine meadow.
  const buckets = new Map();
  for (const o of trees.children.slice() as import('three').Mesh[]) {
    const z = o.geometry.attributes.position.getZ(0);
    const key = Math.floor(z / 16);
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(o.geometry);
    trees.remove(o);
  }
  outdoorMaterial(bark);
  for (const geos of buckets.values()) {
    const merged = mergeGeometries(geos);
    merged.computeBoundingSphere();
    mesh(trees, merged, bark).name = '林线树干';
    for (const g of geos) g.dispose();
  }

  // Painted autumn/larch foliage canopy for all branching trees.
  buildCanopy(scene, maps, trunks);

  // Treeline Boulder Gate (出林岩门) at s = 216: mossy alpine granite monoliths marking the exit from the forest!
  const rockMat = stoneFinish(maps, 'forest');
  outdoorMaterial(rockMat);
  for (const [side, dz, r, hScale] of [
    [-1, 0.8, 2.35, 1.25],
    [1, -0.6, 2.65, 1.38],
    [1, 3.2, 1.55, 0.88],
    [-1, -3.5, 1.45, 0.82],
  ]) {
    const z = gateZ + dz;
    const x = lane(z) + side * (3.65 + r * 0.55);
    const y = height(x, z) + r * 0.36;
    const geo = fracture(x + dz, n, 9, 'rib');
    const rock = mesh(scene, geo, rockMat, x, y, z);
    rock.name = '山门苔岩';
    rock.scale.set(r * 1.08, r * hScale, r * 0.94);
    rock.rotation.set(rand(-0.2, 0.2), rand(0, TAU), rand(-0.2, 0.2));
    obstacles.push({ x, z, r: r * 0.85, top: y + r * hScale, name: '山门苔岩' });
  }
}

function buildCanopy(scene, maps, trees) {
  const leafTex = canvasMap(1024, 1024, (c, w, h) => {
    function twig(x, y, a, l, r, depth) {
      const dx = Math.sin(a),
        dy = -Math.cos(a);
      const endX = x + l * dx,
        endY = y + l * dy;
      c.lineCap = 'round';
      c.strokeStyle = depth ? '#392915' : '#57431e';
      c.lineWidth = r;
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + l * (dx * 0.38 + dy * 0.072), y + l * (dy * 0.38 - dx * 0.072), endX, endY);
      c.stroke();
      if (depth) {
        for (let i = 0; i < 7; i++) {
          const t = (i + 1) / 8,
            branch = a + (i % 2 ? 1 : -1) * rand(0.41, 1.15);
          const q = 2 * t * (1 - t);
          twig(
            x + l * (dx * (t - 0.12 * q) + dy * 0.072 * q),
            y + l * (dy * (t - 0.12 * q) - dx * 0.072 * q),
            branch,
            l * rand(0.27, 0.5) * (1.15 - 0.48 * t),
            r * 0.47,
            depth - 1,
          );
        }
      } else {
        for (let i = 0; i <= 5; i++) {
          const t = (i + 1) / 6;
          c.save();
          const q = 2 * t * (1 - t);
          c.translate(
            x + l * (dx * (t - 0.12 * q) + dy * 0.072 * q),
            y + l * (dy * (t - 0.12 * q) - dx * 0.072 * q),
          );
          c.rotate(a + (i % 2 ? 1 : -1) * rand(0.12, 1.39));
          const size = rand(21, 53);
          c.scale(size * rand(0.23, 0.47), size);
          const hue = rand(63, 102),
            sat = rand(42, 72),
            b = rand(22, 52);
          const fill = c.createLinearGradient(0, 0, 0, -1);
          fill.addColorStop(0, `hsl(${hue},${sat}%,${b * 0.53}%)`);
          fill.addColorStop(1, `hsl(${hue - 6},${sat}%,${b}%)`);
          c.fillStyle = fill;
          c.beginPath();
          c.moveTo(0, 0);
          c.bezierCurveTo(-1, -0.21, -0.75, -0.58, 0, -1);
          c.bezierCurveTo(0.54, -0.56, 1, -0.18, 0, 0);
          c.fill();
          c.restore();
        }
      }
    }
    for (const a of [-0.38, 0.27]) twig(0.5 * w, h, a, a > 0 ? 654 : 492, 16, 2);
  });

  const bark = mat(0xd8d0c0, 0.96, 0, {
    map: maps.bark_brown_02_diff,
    normalMap: maps.bark_brown_02_nor_gl,
  });
  const leaf = mat(0xffffff, 0.89, 0, {
    map: leafTex,
    alphaTest: 0.39,
    side: T.DoubleSide,
    vertexColors: true,
  });
  leaf.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      float skyLight = .5 + .5 * dot(normal, mat3(viewMatrix) * vec3(0.,1.,0.));
      outgoingLight = outgoingLight * .46 + diffuseColor.rgb * vec3(1.16,1.04,.63) * (.82 + .42 * skyLight);
      #include <opaque_fragment>
      `,
    );
  };

  outdoorMaterial(bark);
  outdoorMaterial(leaf, 'leaf');
  const strips = new Map();
  for (const tree of trees) {
    const key = Math.floor(tree.z / 16);
    if (!strips.has(key)) strips.set(key, []);
    strips.get(key).push(tree);
  }
  const up = vec(0, 1, 0);
  for (const strip of strips.values()) {
    const coords = [],
      indices = [],
      uv = [];
    const p = [],
      colors = [],
      uvs = [],
      faces = [];
    function limb(path, radius, sides, steps) {
      const spine = new T.CatmullRomCurve3(path).getPoints(steps);
      const start = coords.length / 3;
      const u = vec(1, 0, 0),
        v = vec(),
        dir = vec();
      let length = 0;
      for (let j = 0; j <= steps; j++) {
        const o = spine[j],
          t = j / steps;
        dir.subVectors(spine[Math.min(steps, j + 1)], spine[Math.max(0, j - 1)]).normalize();
        if (!j && Math.abs(dir.x) > 0.83) u.copy(up);
        u.addScaledVector(dir, -dir.dot(u)).normalize();
        v.crossVectors(dir, u);
        if (j) length += o.distanceTo(spine[j - 1]);
        const r = radius * ((1 - t) ** 1.13 * (1 + 0.24 * Math.sin(Math.PI * t))) + 0.022;
        for (let k = 0; k <= sides; k++) {
          const a = (k * TAU) / sides;
          const x = r * Math.cos(a),
            y = r * Math.sin(a);
          coords.push(o.x + x * u.x + y * v.x, o.y + x * u.y + y * v.y, o.z + x * u.z + y * v.z);
          uv.push((k / sides) * Math.max(0.48, radius * 1.4), length / 4.4);
          const i = start + j * (sides + 1) + k;
          if (k && j) indices.push(i - sides - 2, i - sides - 1, i, i - sides - 2, i, i - 1);
        }
      }
      return spine;
    }
    function spray(origin, angle, size, rise, tone) {
      const across = origin.x - lane(origin.z);
      const inward = -Math.sin(angle) * Math.sign(across);
      if (inward > 0 && Math.abs(across) < 4.5) {
        const along = Math.cos(angle) >= 0 ? 0 : Math.PI;
        const arc = Math.atan2(Math.sin(along - angle), Math.cos(along - angle));
        angle += arc * smooth(4.5, 1.05, Math.abs(across)) * 0.75;
      }
      const w = vec(Math.cos(angle), rand(-0.54, 0.54), -Math.sin(angle)).multiplyScalar(
        size * rand(0.9, 1.32),
      );
      const d = vec(Math.sin(angle) * size, rise * size, Math.cos(angle) * size);
      const start = p.length / 3;
      const s = -origin.z;
      // Transition from rich amber-red autumn leaves near the post office to golden-emerald treeline larch.
      const larch = smooth(165, 215, s);
      const tint = col(0xff8a32)
        .lerp(col(0xe8c948), larch)
        .multiplyScalar(tone * (1.62 - 0.35 * larch));
      const bow = rand(0.44, 1.12);
      for (let j = 0; j <= 3; j++) {
        for (let k = 0; k <= 2; k++) {
          const f = k / 2 - 0.5,
            t = j / 3;
          const q = origin.clone().addScaledVector(w, f).addScaledVector(d, t);
          q.y += size * (t * (1 - t) * bow - f * f * 0.72);
          p.push(q.x, q.y, q.z);
          uvs.push(f + 0.5, t);
          const bright = 0.44 + t * 0.95;
          colors.push(tint.r * bright, tint.g * bright, tint.b * bright);
          const i = start + j * 3 + k;
          if (k && j) faces.push(i - 4, i - 3, i, i - 4, i, i - 1);
        }
      }
    }
    for (const tree of strip) {
      const { x, z, shoots } = tree;
      const near = Math.abs(x - lane(z)) < 10.6;
      const shade = rand(0.84, 1.18);
      for (const { p: o, a, dir, length, radius } of shoots) {
        const size = rand(1.62, 2.35);
        if (!length) {
          for (let k = 0; k < 3; k++)
            spray(o, a + (k - 1) * 1.9, size * rand(0.82, 1.15), rand(-0.45, 0.65), shade);
          continue;
        }
        const reach = vec(Math.sin(a), rand(0.23, 0.95), Math.cos(a))
          .addScaledVector(dir, 0.95)
          .normalize()
          .multiplyScalar(length);
        const side = o.x - lane(o.z);
        if (reach.x * side < 0) reach.x *= 0.24 + 0.76 * smooth(1.6, 5.8, Math.abs(side));
        const bend = vec(reach.z, 0, -reach.x).multiplyScalar(rand(-0.2, 0.2));
        const base = o
          .clone()
          .addScaledVector(reach, 0.21)
          .addScaledVector(dir, length * 0.094);
        const elbow = o.clone().addScaledVector(reach, 0.64).add(bend);
        const tip = o.clone().add(reach);
        tip.y += length * rand(0.12, 0.38);
        const spine = limb([o, base, elbow, tip], radius, near ? 6 : 5, near ? 5 : 4);
        const ang = Math.atan2(reach.x, reach.z);
        for (let k = 0; k < (near ? 3 : 2); k++)
          spray(tip, ang + (k - 0.5) * 1.8, size * rand(0.82, 1.15), rand(-0.45, 0.65), shade);
        if (near && spine[3]) spray(spine[3], ang + 1.2, size * 0.74, rand(-0.2, 0.52), shade * 0.9);
      }
      delete tree.shoots;
    }
    const bg = geometry(coords, indices, null, uv);
    bg.computeBoundingSphere();
    mesh(scene, bg, bark).name = '林线树枝';
    const lg = geometry(p, faces, colors, uvs);
    lg.computeBoundingSphere();
    mesh(scene, lg, leaf).name = '林线树冠';
  }
}
