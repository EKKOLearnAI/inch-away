import * as T from 'three';
import { canvasMap, geometry, rand, setSeed, TAU, vec } from '../../shared/lib.js';
import { botanicalMaterial } from './botany.js';

// Each spray starts at the bottom centre of a tile. Keep the fine silhouettes
// in the colour map so the same gaps let sunlight through in the shadow pass.
function stroke(c, x, y, u, v, width, color) {
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(u, v);
  c.lineWidth = width;
  c.strokeStyle = color;
  c.stroke();
}

function mapleTwig(c) {
  // Five pointed lobes, small secondary teeth and a lighter central fold.
  const leaf = new Path2D();
  leaf.moveTo(0, 0);
  for (let i = -2; i <= 2; i++) {
    const a = 0.77 * i,
      r = 1 - 0.086 * i * i;
    for (const [angle, length] of [
      [-0.37, 0.39],
      [-0.34, 0.69],
      [-0.19, 0.61],
      [0, 1],
      [0.17, 0.64],
      [0.31, 0.72],
      [0.37, 0.39],
    ]) {
      leaf.lineTo(Math.sin(a + angle) * length * r, Math.cos(a + angle) * length * r);
    }
  }
  leaf.closePath();
  function blade(x, y, angle, size) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.scale(size * rand(0.74, 1.12), size);
    const light = rand(83, 100);
    const fill = c.createLinearGradient(-0.25, 0, 0.33, 0.94);
    fill.addColorStop(0, 'rgb(73%,68%,58%)');
    fill.addColorStop(0.53, 'hsl(36,35%,' + light * 0.91 + '%)');
    fill.addColorStop(1, 'white');
    c.fillStyle = fill;
    c.fill(leaf);
    for (let i = -1; i <= 1; i++) stroke(c, 0, 0, i * 0.46, i ? 0.49 : 0.88, 0.024, '#fff3c985');
    c.restore();
  }
  c.lineCap = 'round';
  stroke(c, 0, 0, 0, 420, 6, '#ab7558');
  for (let j = 0; j < 7; j++) {
    const dir = j % 2 ? 1 : -1;
    const start = 35 + j * 56;
    const dx = dir * rand(130, 180) * (1 - 0.46 * (j / 6) ** 2);
    const dy = rand(66, 115);
    stroke(c, 0, start, dx, start + dy, 4, '#c28b64');
    for (let k = 0; k < 4; k++) {
      const t = 0.19 + k * 0.265,
        a = -dir * ((k % 2 ? 1.56 : 0.37) + rand(-0.58, 0.58));
      blade(dx * t, start + dy * t, a, rand(35, 70));
    }
  }
  blade(0, 410, 0.16, 74);
}

// Needles flare out in pairs along side shoots. On the snow tile the same
// shoots carry small overlapping cushions with a cooler lip underneath.
function needles(c, snowy) {
  c.lineCap = 'round';
  stroke(c, 0, 0, 0, 458, snowy ? 23 : 12, snowy ? '#a9bdd0' : '#a89672');
  for (let j = 0; j < 24; j++) {
    const side = j % 2 ? 1 : -1,
      y = 15 + j * 17;
    const length = rand(140, 212) * (1 - 0.68 * (j / 24) ** 2);
    const a = side * rand(0.77, 1.4);
    c.save();
    c.translate(0, y);
    c.rotate(-a);
    stroke(c, 0, 0, 0, length, 8, '#839896');
    for (let i = 0; i < 38; i++) {
      const t = i / 38,
        f = (i % 2 ? 1 : -1) * rand(0.41, 1.37);
      const r = rand(24, 56) * (1 - 0.47 * t);
      const value = rand(68, 99) * (0.78 + t * 0.22);
      stroke(
        c,
        0,
        t * length,
        r * Math.sin(f),
        t * length + r * Math.cos(f),
        rand(2.2, 5.8),
        'hsl(82,18%,' + value + '%)',
      );
    }
    if (snowy) {
      for (let i = 8; i >= 0; i--) {
        const r = rand(16, 39) * (1 - i * 0.043);
        const x = rand(-9, 9),
          v = (length * i) / 9;
        const snow = c.createRadialGradient(x, v, 1, x, v, r);
        snow.addColorStop(0, '#ffffff');
        snow.addColorStop(0.72, '#eef7ff');
        snow.addColorStop(1, '#b4cbdc');
        c.fillStyle = snow;
        c.beginPath();
        c.arc(x, v, r, 0, TAU);
        c.fill();
      }
    }
    c.restore();
  }
}

export const pine = 0,
  powder = 1,
  mapleLeaves = 2;
let atlas;
export function treeMaterial(maps) {
  // Share one atlas and one draw per instanced species, including its wood.
  if (!atlas) {
    setSeed(42158);
    atlas = canvasMap(1024, 1024, (c) => {
      c.drawImage(maps.bark_brown_02_diff.image, 512, 0, 512, 512);
      for (const tile of [pine, powder, mapleLeaves]) {
        c.save();
        c.translate(256 + 512 * (tile % 2), tile === mapleLeaves ? 512 : 1024);
        c.scale(1, -1);
        c.beginPath();
        c.rect(-252, 0, 504, 505);
        c.clip();
        if (tile === mapleLeaves) mapleTwig(c);
        else needles(c, tile === powder);
        c.restore();
      }
    });
  }
  const material = botanicalMaterial();
  material.map = atlas;
  material.alphaTest = 0.31;
  return material;
}

export class Tree {
  points = [];
  colors = [];
  faces = [];
  uv = [];

  vertex(p, tint, f, u, v) {
    this.points.push(p.x, p.y, p.z);
    this.colors.push(tint.r * f, tint.g * f, tint.b * f);
    this.uv.push(u, v);
  }

  // Transport a ring along the bough. Adjacent segments share the ring,
  // including at the bends where separate cylinders would leave a gap.
  limb(path, base, tip, tint, sides, steps) {
    const curve = new T.CatmullRomCurve3(path);
    const spine = curve.getPoints(steps);
    const axis = vec(1, 0, 0),
      across = vec();
    for (let j = 0; j <= steps; j++) {
      const d = curve.getTangent(j / steps);
      if (!j && Math.abs(d.x) > 0.86) axis.set(0, 1, 0);
      axis.addScaledVector(d, -d.dot(axis)).normalize();
      across.crossVectors(d, axis);
      const r = tip + (base - tip) * (1 - j / steps);
      for (let i = 0; i <= sides; i++) {
        const a = (TAU * i) / sides;
        const p = spine[j]
          .clone()
          .addScaledVector(axis, r * Math.cos(a))
          .addScaledVector(across, r * Math.sin(a));
        const k = this.points.length / 3;
        this.vertex(
          p,
          tint,
          0.73 + (0.38 * j) / steps,
          0.52 + (0.46 * i) / sides,
          0.52 + (0.46 * j) / steps,
        );
        const prev = k - sides - 1;
        if (i && j) this.faces.push(prev - 1, prev, k, prev - 1, k, k - 1);
      }
    }
    return spine;
  }

  // A bent spray has a raised midrib, drooping sides and a twist towards
  // the light. Width is the full span, measured across the branch.
  spray(tile, from, end, width, arch, roll, shade, lit) {
    const across = vec(end.z - from.z, 0, from.x - end.x).normalize();
    for (let j = 0; j <= 2; j++) {
      const t = j * 0.5;
      const mid = from.clone().lerp(end, t);
      if (j === 1) mid.y += arch;
      const tint = shade.clone().lerp(lit, t);
      for (let i = -1; i <= 1; i++) {
        const p = mid.clone().addScaledVector(across, width * 0.5 * i);
        p.y += width * (i * roll - i * i * 0.16);
        const k = this.points.length / 3;
        this.vertex(
          p,
          tint,
          i ? 0.89 : 1.05,
          (tile % 2) * 0.5 + 0.25 + i * 0.247,
          (tile === mapleLeaves ? 0.5 : 0) + 0.002 + 0.496 * t,
        );
        if (j && i > -1) this.faces.push(k - 4, k - 3, k, k - 4, k, k - 1);
      }
    }
  }

  build() {
    return geometry(this.points, this.faces, this.colors, this.uv);
  }
}
