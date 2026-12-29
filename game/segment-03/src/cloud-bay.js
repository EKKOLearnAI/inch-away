import * as T from 'three';
import { group, vec, col } from '../../shared/lib.js';
import { bay, colS, destination } from './route.js';
import { Twigs } from './botany.js';
import { cascades } from './cascades.js';
import { archipelago } from './islands.js';
import { gardens } from './gardens.js';

// A small flock skims the water in front of the falls. Keep the beak
// tangent to the curve and let the outer flight feathers lag the shoulders.
function gulls(parent) {
  const body = new Twigs();
  const white = col(0xfff6df).multiplyScalar(1.74),
    slate = col(0x72849b);
  const neck = vec(0, 0.035, -0.19),
    breast = vec(0, 0, -0.05),
    tail = vec(0, 0.023, 0.24);
  body.bud(neck, 0.069, white);
  body.branch(neck, breast, 0.055, 0.082, white, null, 7);
  body.branch(breast, tail, 0.082, 0.032, white, slate, 7);
  body.branch(neck, vec(0, 0.016, -0.34), 0.033, 0.004, col(0xffad3d));
  for (const side of [-1, 1]) {
    body.fan(tail, vec(0.057 * side, 0.028, 0.394), 0.062, white, slate, 0.016);
    for (const [span, lift, lead, back] of [
      [0.031, 0, -0.134, 0.109],
      [0.23, 0.064, -0.14, 0.128],
      [0.38, 0.129, -0.157, 0.074],
      [0.57, 0.106, -0.104, 0.069],
      [0.76, 0.036, 0.015, 0.104],
      [0.87, -0.041, 0.137, 0.137],
    ]) {
      const k = body.points.length / 3;
      const feather = span > 0.72 ? slate : white;
      body.vertex(vec(span * side, lift, lead), feather);
      body.vertex(vec(span * side, lift - 0.023, back), feather, 0.76);
      if (span > 0.031) body.faces.push(k - 2, k, k - 1, k - 1, k, k + 1);
    }
  }
  const time = { value: 0 };
  const plumage = new T.MeshBasicMaterial({ side: T.DoubleSide, vertexColors: true });
  plumage.onBeforeCompile = (shader) => {
    shader.uniforms.flight = time;
    shader.vertexShader =
      'uniform float flight;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      float span=abs(position.x);
      float phase=instanceMatrix[3].x*.49+flight*1.13;
      float beat=smoothstep(-.22,.58,sin(phase));
      float a=sin(flight*15.3+phase*.42-span*.91)*beat*.696;
      transformed.y+=span*sin(a);
      transformed.x*=cos(a);
    `,
      );
  };
  const offsets = [
    [0, 0, 0],
    [-2.4, 0.6, 1.8],
    [1.9, -0.4, 2.24],
    [4.5, 0.46, 4.55],
    [-5.26, -0.54, 5.68],
  ];
  const flock = new T.InstancedMesh(body.build(), plumage, offsets.length);
  flock.name = '湖上白鸥';
  flock.instanceMatrix.setUsage(T.DynamicDrawUsage);
  flock.boundingSphere = new T.Sphere(vec(60, bay.y + 5, -1385), 43);
  parent.add(flock);
  const pose = new T.Object3D();
  return (dt) => {
    time.value += dt;
    for (const [i, [offset, lift, trail]] of offsets.entries()) {
      const t = time.value,
        a = 1.03 + t * 0.148 - trail * 0.042;
      const rx = 25 + offset,
        rz = 15.6 + offset;
      const h = 5.75 + lift + 1.46 * Math.sin(2 * a) + 0.24 * Math.sin(t * 1.39 + i);
      pose.position.set(60 + rx * Math.cos(a), bay.y + h, -1385 + rz * Math.sin(a));
      pose.rotation.set(
        0.076 * Math.cos(2 * a),
        Math.atan2(rx * Math.sin(a), -rz * Math.cos(a)),
        0.14 * Math.sin(a),
        'YXZ',
      );
      pose.scale.setScalar(0.9 + 0.14 * Math.cos(i));
      pose.updateMatrix();
      flock.setMatrixAt(i, pose.matrix);
    }
    flock.instanceMatrix.needsUpdate = true;
  };
}

export function cloudBay(parent, maps, obstacles) {
  const root = group(parent);
  root.name = destination;
  const garden = gardens(root, maps, obstacles);
  const clock = { value: 0 };
  archipelago(root, maps, clock);
  cascades(root, clock);
  const fly = gulls(root);
  return (s, dt, car, ride) => {
    clock.value += dt;
    // The autumn slopes are already visible through the pass. Bring the
    // skyline in behind the ridge, before the first view down the valley.
    root.visible = s > colS - 64;
    if (root.visible) fly(dt);
    garden(s, dt, car, ride);
  };
}
