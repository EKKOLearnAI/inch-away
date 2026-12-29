import * as T from 'three';
import { vec, col, rand, TAU, geometry, setSeed, smooth } from '../../shared/lib.js';
import { section } from '../../segment-03/src/route.js';

// A pair of scalloped wings with a dark margin and pale eyespots. Their
// common hinge follows the thorax even as the butterfly banks into a turn.
export function butterflies(parent, clock) {
  const pos = [],
    face = [],
    rgb = [];
  function wing(sign, fore) {
    const start = pos.length / 3;
    for (let j = 0; j <= 8; j++) {
      const r = j / 8;
      for (let i = 0; i <= 20; i++) {
        const t = i / 20,
          a = TAU * t;
        const scallop = 1 - 0.064 * Math.sin(7 * a);
        const x = sign * r * (0.58 + 0.46 * Math.cos(a) + 0.17 * Math.sin(a)) * scallop * (fore ? 1 : 0.75);
        const z = r * ((fore ? -0.49 : 0.32) + 0.44 * Math.sin(a) - 0.08 * Math.cos(a));
        const spot = j === 7 && [1, 4, 7, 10, 14, 18].includes(i);
        const color = col(spot ? 0xfaf5df : j > 6 || j < 2 ? 0x181c29 : fore ? 0x37dcff : 0x1672cd);
        color.multiplyScalar(i % 3 === 0 ? 0.49 : 1);
        pos.push(x, 0.06 * r, z);
        rgb.push(color.r, color.g, color.b);
        const k = start + j * 21 + i;
        if (i && j) face.push(k - 22, k - 21, k, k - 22, k, k - 1);
      }
    }
  }
  for (const side of [-1, 1]) {
    wing(side, true);
    wing(side, false);
  }
  const geo = geometry(pos, face, rgb);
  const material = new T.MeshBasicMaterial({ side: T.DoubleSide, vertexColors: true });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.clock = clock;
    shader.vertexShader =
      'uniform float clock;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      float phase=instanceMatrix[3].z*.72;
      float beat=.54+.46*sin(phase+clock*3.1);
      float a=.34+sin(phase*4.+clock*32.)*(.24+beat*.83);
      transformed.y+=abs(position.x)*sin(a);
      transformed.x*=cos(a);
    `,
      );
  };
  setSeed(45212);
  const insects = [];
  for (const [s, count] of [
    [1431, 3],
    [1537, 17],
    [1554, 6],
    [1681, 5],
    [1796, 4],
  ]) {
    for (let i = 0; i < count; i++) {
      const at = s + rand(-6, 6);
      const p = section(at);
      insects.push({
        pt: vec(p.x + rand(-2.7, 2.7), p.y + rand(0.82, 3.12), -at),
        phase: rand(0, TAU),
        rate: rand(0.72, 1.71),
        size: rand(0.074, 0.158),
      });
    }
  }
  const swarm = new T.InstancedMesh(geo, material, insects.length);
  swarm.name = '蓝翅蝶';
  swarm.frustumCulled = false;
  swarm.instanceMatrix.setUsage(T.DynamicDrawUsage);
  parent.add(swarm);
  const o = new T.Object3D();
  return (s, car) => {
    let k = 0;
    for (const { pt, phase, rate, size } of insects) {
      if (Math.abs(pt.z + s) > 34) continue;
      const a = clock.value * rate + phase;
      o.position
        .copy(pt)
        .add(
          vec(
            1.17 * Math.cos(a),
            0.52 * Math.sin(a * 2.4) + 0.14 * Math.sin(a * 7),
            0.69 * Math.sin(a * 1.28),
          ),
        );
      // The nearest butterflies rise over the luggage before the bonnet reaches them.
      // Use distance to the actual car so this also works when backing through the flowers.
      const gap = Math.hypot(o.position.x - car.x, o.position.z - car.z);
      const lift = (1 - smooth(1.83, 5.8, gap)) * Math.max(0, car.y + 2.25 - o.position.y);
      o.position.y += lift * (1.18 + 0.14 * Math.cos(a * 2));
      o.rotation.set(
        0.26 * Math.cos(2.4 * a),
        Math.atan2(Math.sin(a), -0.75 * Math.cos(1.28 * a)),
        0.37 * Math.sin(1.67 * a),
        'YXZ',
      );
      o.scale.setScalar(size * (1 - smooth(22, 34, Math.abs(pt.z + s))));
      o.updateMatrix();
      swarm.setMatrixAt(k++, o.matrix);
    }
    swarm.count = k;
    if (k) swarm.instanceMatrix.needsUpdate = true;
  };
}
