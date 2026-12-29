import { fracture } from '../../shared/stone.ts';
import { viewRange } from './visibility.ts';
import * as T from 'three';
import { treeline } from './treeline.ts';
import { cloudBay } from './cloud-bay.ts';
import { outcrops } from './outcrops.ts';
import { box, batch, cyl, group, mesh, mat, rand, setSeed, col, canvasMap } from '../../shared/lib.ts';
import { height, n } from '../../segment-02/src/ground.ts';
import { granite } from '../../segment-02/src/foothills.ts';
import { section, colS, narrowing } from './route.ts';

function marker(root, obstacles, s, offset, label, caption) {
  const p = section(s);
  const x = p.x + offset * p.width,
    z = -s,
    y = height(x, z);
  const post = group(root, x, y, z);
  post.name = label + '路牌';
  post.rotation.y = -Math.atan(p.slope) - 0.24 * Math.sign(offset);
  const oak = mat(0x693b20, 0.84),
    gold = mat(0xe9b66a, 0.5, 0.28);
  for (const k of [-0.76, 0.76]) {
    box(post, oak, k, 0.79, 0, 0.135, 2.37, 0.128);
    box(post, gold, k, 1.99, 0, 0.162, 0.096, 0.167);
    box(post, mat(0xf5f9ff), k, 2.06, 0, 0.173, 0.063, 0.18, 0.02);
  }
  box(post, oak, 0, 1.39, 0.023, 2.6, 1.02, 0.16, 0.04);
  const panel = canvasMap(768, 288, (c) => {
    c.fillStyle = '#103743';
    c.fillRect(0, 0, 768, 288);
    c.lineWidth = 6;
    c.strokeStyle = '#ecc485';
    c.strokeRect(10, 10, 748, 268);
    c.fillStyle = '#fff5d4';
    c.beginPath();
    c.moveTo(47, 190);
    c.lineTo(112, 86);
    c.lineTo(144, 121);
    c.lineTo(191, 54);
    c.lineTo(281, 190);
    c.fill();
    c.fillStyle = '#54929b';
    c.beginPath();
    c.moveTo(95, 190);
    c.lineTo(122, 142);
    c.lineTo(150, 166);
    c.lineTo(188, 111);
    c.lineTo(219, 190);
    c.fill();
    c.fillStyle = '#d1ecf3';
    c.fillRect(62, 208, 202, 6);
    c.fillStyle = '#fff4d6';
    c.textAlign = 'center';
    c.font = 'bold 87px sans-serif';
    c.fillText(label, 507, 146);
    c.font = 'bold 41px sans-serif';
    c.fillStyle = '#f8c275';
    c.fillText(caption, 507, 220);
  });
  mesh(post, new T.PlaneGeometry(2.51, 0.94), mat(0xffffff, 0.82, 0, { map: panel }), 0, 1.39, 0.107);
  obstacles.push({ x, z, r: 1.24, top: y + 2.1, name: label });
}

export function snowPass(scene, maps, obstacles) {
  setSeed(659221);
  const root = group(scene);
  root.name = '雪山垭口';
  marker(root, obstacles, colS, 3.42, '风雪垭口', 'SNOW PASS');

  // A few shared, fractured rock shapes, batched in short visible strips.
  const sizes = [0, 1, 3].map((detail) => {
    if (detail > 0) return fracture(3.7 * detail, n, detail);
    const g = granite(new T.IcosahedronGeometry(1, detail));
    // Blend neighbouring face normals along the eroded edges.
    const pos = g.attributes.position,
      norm = g.attributes.normal;
    const v = new T.Vector3(),
      radial = new T.Vector3();
    for (let i = 0; i < pos.count; i++) {
      radial.fromBufferAttribute(pos, i).normalize();
      v.fromBufferAttribute(norm, i).lerp(radial, 0.72).normalize();
      norm.setXYZ(i, v.x, v.y, v.z);
    }
    return g;
  });
  const rock = mat(0xffffff, 0.93, 0, { map: maps.mossy_rock_diff });
  rock.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying float dusting;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vec3 wn=normalize(mat3(instanceMatrix)*normal);
      vec3 wp=(instanceMatrix*vec4(position,1.)).xyz;
      dusting=smoothstep(57.,78.,wp.y)*smoothstep(.43,.79,wn.y+.17*position.y);
    `,
      );
    shader.fragmentShader =
      'varying float dusting;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      float ice=smoothstep(.23,.79,dusting+1.21*diffuseColor.r);
      diffuseColor.rgb=mix(mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb,vec3(.24,.65,.11)))*vec3(.83,.91,1.),.76)*1.90,vec3(.68,.78,.90),ice);
    `,
      );
  };
  const t = new T.Object3D();
  const stones = viewRange(68, 96);
  stones.apply(rock);
  const patches = [];
  for (let start = 864; start < 1315; start += 24) {
    const patch = group(root);
    for (let tier = 0; tier < 3; tier++) {
      const count = [580, 119, 28][tier],
        batchRock = new T.InstancedMesh(sizes[tier], rock, count);
      let j = 0;
      for (let i = 0; i < count; i++) {
        const s = rand(start, start + 24),
          p = section(s),
          sign = rand() > 0.5 ? 1 : -1;
        if (s < 877 && sign > 0) continue;
        const u =
          sign *
          [1.48 + rand() ** 1.27 * 2.8, 2.5 - 0.53 * narrowing(s) + rand() * 6, 4.77 + rand() ** 1.6 * 9][
            tier
          ];
        const x = p.x + u * p.width,
          z = -s;
        if (u > 0 && s > 1044 && s < 1059 && u < 8) continue;
        if (s > 1305 && Math.abs(u) < 2.3) continue;
        if (s < 883 && sign > 0 && u > 3.1) continue;
        const y = height(x, z);
        const steep = Math.max(Math.abs(height(x + 0.6, z) - y), Math.abs(height(x, z + 0.6) - y));
        const bias = n(x * 0.33, z * 0.24);
        if (bias < -0.42 || steep > (tier === 2 ? 0.46 : 0.64)) continue;
        const r = [rand(0.018, 0.089), rand(0.1, 0.46), rand(0.43, 1.58)][tier] * (1 + 0.43 * bias);
        const h = r * rand(0.49, 1.13);
        t.scale.set(r, h, r * rand(0.84, 1.78));
        t.position.set(x, y - h * 0.44 - steep * 0.64, z);
        t.rotation.set(rand(-0.4, 0.4), rand(-0.9, 1.4), rand(-0.47, 0.28));
        t.updateMatrix();
        batchRock.setMatrixAt(j, t.matrix);
        batchRock.setColorAt(
          j++,
          col(s > 949 && s < 1221 ? 0x838c9d : 0xb99e79).lerp(col(0xf9edda), rand() * 0.48),
        );
        if (tier === 2 && Math.abs(u) < 9 && r > 0.98)
          obstacles.push({ x, z, r: Math.min(r * 0.88, Math.abs(u) - 3.5), top: y + h * 0.7, name: '岩壁' });
      }
      batchRock.count = j;
      batchRock.name = ['山口碎砾', '雪坡山石', '山口岩壁'][tier];
      batchRock.castShadow = tier !== 0;
      batchRock.receiveShadow = true;
      batchRock.computeBoundingSphere();
      batchRock.layers.set(2);
      patch.add(batchRock);
    }
    patches.push({ patch, s: start + 12 });
  }
  outcrops(root, obstacles, maps);
  const woods = treeline(root, obstacles, maps);
  const bay = cloudBay(root, maps, obstacles);
  return (z, dt = 0, car, ride) => {
    woods(-z, dt);
    bay(-z, dt, car, ride);
    root.visible = z < -600;
    for (const { patch, s } of patches) patch.visible = Math.abs(z + s) < stones.reach(12);
  };
}
