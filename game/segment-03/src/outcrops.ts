import { spur, stoneFinish } from '../../shared/stone.ts';
import * as T from 'three';
import { col, rand, setSeed } from '../../shared/lib.ts';
import { height, n } from '../../segment-02/src/ground.ts';
import { section } from './route.ts';
import { patches } from './visibility.ts';

export function outcrops(root, obstacles, maps) {
  setSeed(19347);
  // Keep the same two random draws per original profile.
  const shapes = [0, 1, 2].map(() => spur(rand(4, 127) + rand(-0.24, 0.24), n));
  const layers = stoneFinish(maps, 'rib');
  const t = new T.Object3D();
  const ribs = [[], [], []];
  // Stagger left and right cliffs so the road opens towards the next bend.
  for (const [s, sign, dist, length, size] of [
    [948, -1, 7, 7, 1.36],
    [963, 1, 8, 9, 1.43],
    [977, -1, 5.6, 11, 1.74],
    [990, 1, 6, 9, 1.14],
    [1007, -1, 6.4, 13, 1.91],
    [1018, 1, 5, 7, 1.23],
    [1031, -1, 5.95, 10, 1.35],
    [1047, 1, 7.7, 12, 1.94],
    [1056, -1, 5.4, 7, 1.15],
    [1067, 1, 6.8, 9, 1.89],
    [1083, 1, 8.3, 7, 2.04],
    [1109, 1, 6.1, 7, 1.42],
    [1143, -1, 7.1, 6, 1.21],
    [1180, 1, 7.7, 9, 1.56],
    [1211, -1, 5.4, 5, 1.21],
    [1240, 1, 6.7, 8, 1.64],
    [1255, -1, 6.7, 8, 2.16],
    [1269, 1, 7.6, 10, 2.23],
    [1282, -1, 6.8, 11, 2.71],
    [1295, 1, 7.86, 9, 1.92],
    [1307, -1, 7.7, 9, 2.21],
    [1318, 1, 7.28, 7, 1.66],
    [1348, 1, 9.61, 8, 2.09],
    [1259, -1, 16.2, 16, 2.95],
    [1264, -1, 11, 13, 2.55],
    [1278, -1, 14.7, 14, 2.92],
    [1280, -1, 22, 19, 2.53],
    [1292, -1, 20.8, 12, 3.29],
  ]) {
    for (let i = 0; i < length * 2.4; i++) {
      const crest = i < length;
      const v = s + rand(-0.61, 0.61) * length;
      const p = section(v);
      const w = size * rand(0.51, 1.18) * (crest ? 1 : 0.49),
        depth = w * rand(1.1, 2.18);
      const lateral = Math.max(2.29 + w * 1.38, dist + rand(-1.1, 1.8) - (crest ? 0 : 1.84));
      const x = p.x + sign * lateral * p.width;
      const yy = height(x, -v);
      const h = w * rand(0.55, 1.54) * (s > 1232 ? 1.41 : 1);
      t.position.set(x, yy - rand(0.12, 0.48) * h, -v);
      t.rotation.set(
        rand(-0.15, 0.12),
        -Math.atan(p.slope) + rand(-0.25, 0.25),
        -sign * rand(-0.09, 0.26),
        'YXZ',
      );

      // Larger embedded masses share the strike along a bend. The
      // smaller fallen blocks rotate away and rest further down the bank.
      const dip = n(x * 0.118, v * 0.09);
      t.rotation.y += crest ? 0.14 * dip : 0.64 * n(v, x);
      t.rotation.x += 0.18 * dip;
      t.rotation.z += crest ? -sign * 0.11 : 0.31 * dip;
      t.position.y -= (crest ? 0.064 : 0.138) * h;
      t.scale.set(w, h * (crest ? 1.04 : 0.88), depth * (crest ? 1.04 : 0.76));

      t.updateMatrix();
      const tint = col(0xffffff).multiplyScalar(rand(0.78, 1.07));
      // Retain the continuous rock face on the steepest cuts. Freestanding
      // blocks there used to hang out of the wall above their own shadows.
      const bank = dist > 10;
      if (
        bank &&
        (!crest ||
          i % 3 !== 0 ||
          Math.abs(height(x + 1, -v) - yy) > 0.59 ||
          Math.abs(height(x, -v + 1) - yy) > 0.63)
      )
        continue;
      ribs[i % 3].push([t.matrix.clone(), tint]);
      if (lateral < 7 && h > 0.74) obstacles.push({ x, z: -v, r: w, top: yy + h, name: '层岩' });
    }
  }
  ribs.forEach((instances, i) => {
    for (const list of patches(instances, 36, ([matrix]) => matrix.elements.slice(12, 15))) {
      const rock = new T.InstancedMesh(shapes[i], layers, list.length);
      list.forEach(([matrix, tint], j) => {
        rock.setMatrixAt(j, matrix);
        rock.setColorAt(j, tint);
      });
      rock.name = '垭口层岩';
      rock.castShadow = rock.receiveShadow = true;
      rock.layers.set(2);
      rock.computeBoundingSphere();
      root.add(rock);
    }
  });
}
