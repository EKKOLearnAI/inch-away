import { CatmullRomCurve3, DoubleSide } from 'three';
import { TAU, vec, geometry, col, mesh, mat, canvasMap } from '../../shared/lib.ts';
import { outdoorMaterial } from '../../shared/outdoor.ts';
import { modelRoot } from '../parts.ts';
import { mossCover } from './cottage-trunk.ts';

// A vein pattern for one blade. Its silhouette, roll and midrib are geometry.
function leafSurface() {
  const map = canvasMap(128, 256, (ctx, w, h) => {
    const wash = ctx.createLinearGradient(0, h, 0, 0);
    wash.addColorStop(0, '#b3c28e');
    wash.addColorStop(0.61, '#e6f2cc');
    wash.addColorStop(1, '#ffffdc');
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#fffee987';
    for (let i = 0; i < 7; i++)
      for (const side of [-1, 1]) {
        ctx.beginPath();
        const y = h - 26 - i * 29 + (side < 0 ? 7 : 0);
        ctx.moveTo(64, y);
        ctx.quadraticCurveTo(64 + side * 35, y - 19, 64 + side * 64, y - 55);
        ctx.stroke();
      }
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(64, h);
    ctx.lineTo(64, 5);
    ctx.stroke();
  });
  const leaf = mat(0xffffff, 0.86, 0, { map, vertexColors: true, side: DoubleSide });
  leaf.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      // Transmitted light softens the shaded sides of the thin leaves.
      float sunThrough=clamp(dot(normal,mat3(viewMatrix)*normalize(vec3(-.5,1.,.26))),-1.,1.);
      outgoingLight=outgoingLight*.7+diffuseColor.rgb*vec3(.99,.94,.54)*(.4-.34*sunThrough);
      #include <opaque_fragment>
    `,
    );
  };
  outdoorMaterial(leaf, 'leaf');
  return leaf;
}

export function cottageCrown(tree, bark, noise) {
  const root = modelRoot('cottage-crown');
  root.position.set(tree.x, tree.y, tree.z);
  const { sin, cos } = Math;
  let state = 734412;
  function random(a, b) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return a + ((b - a) * state) / 4294967296;
  }
  const wood = [],
    finish = [],
    indices = [],
    grain = [];
  const blades = [],
    colors = [],
    faces = [],
    uv = [];
  const up = vec(0, 1, 0);
  const polar = (a, y) => vec(sin(a), y, cos(a));
  // Parallel-transport a section along the changing tangent. Keep its bark
  // grain lengthwise and thicken the joint before the branch tapers.
  function limb(path, base, end, steps, sides) {
    const points = new CatmullRomCurve3(path).getPoints(steps);
    const u = vec(1, 0, 0);
    const phase = random(0, TAU);
    let distance = 0;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps,
        p = points[i];
      const direction = points[Math.min(steps, i + 1)]
        .clone()
        .sub(points[Math.max(0, i - 1)])
        .normalize();
      if (!i && Math.abs(direction.x) > 0.78) u.copy(up);
      u.addScaledVector(direction, -u.dot(direction)).normalize();
      const v = vec().crossVectors(direction, u);
      if (i) distance += p.distanceTo(points[i - 1]);
      const radius =
        end + (base - end) * (1 - t) ** 0.87 * (1 + 0.22 * Math.exp(-t * 11) + 0.075 * sin(15 * t + phase));
      for (let j = 0; j <= sides; j++) {
        const a = (TAU * j) / sides;
        const r = radius * (1 + 0.067 * sin(5 * a + phase + t * 4) + 0.076 * cos(3 * a - t * 3));
        const q = p
          .clone()
          .addScaledVector(u, r * cos(a))
          .addScaledVector(v, r * sin(a));
        const k = wood.length / 3;
        wood.push(q.x, q.y, q.z);
        const light = 0.64 + 0.18 * t + 0.065 * cos(3 * a - t * 3);
        finish.push(light, light * 0.94, light * 0.82);
        grain.push(j / sides, phase + distance / Math.max(1.2, 4 * base));
        if (i && j) indices.push(k - sides - 2, k - sides - 1, k, k - sides - 2, k, k - 1);
      }
    }
    return points;
  }
  // Eight triangles per leaf. A central ridge and a turned tip break up the
  // silhouette when the camera passes underneath the canopy.
  function blade(p, a, size, shade) {
    const d = polar(a, random(-0.77, 0.74)).normalize().multiplyScalar(size);
    const across = vec(cos(a), random(-0.89, 0.9), -sin(a))
      .normalize()
      .multiplyScalar(size * random(0.22, 0.38));
    const tone = col(random(0, 1) < 0.25 ? 0x9ab549 : 0x628b29).multiplyScalar(random(0.62, 1.42) * shade);
    const k = blades.length / 3;
    function put(t, w, rise, b) {
      const q = p.clone().addScaledVector(d, t).addScaledVector(across, w);
      blades.push(q.x, q.y + size * rise, q.z);
      colors.push(tone.r * b, tone.g * b, tone.b * b);
      uv.push(0.5 + w * 0.5, t);
    }
    put(0, 0, 0, 0.55);
    put(0.35, -0.93, 0.037, 0.79);
    put(0.36, 0, 0.136, 1.14);
    put(0.37, 0.94, 0.061, 0.87);
    put(0.72, -0.78, 0.064, 0.98);
    put(0.7, 0, 0.123, 1.33);
    put(0.69, 0.76, 0.039, 1.14);
    put(1, 0, -0.031, 1.25);
    faces.push(
      k,
      k + 1,
      k + 2,
      k,
      k + 2,
      k + 3,
      k + 1,
      k + 4,
      k + 5,
      k + 1,
      k + 5,
      k + 2,
      k + 2,
      k + 5,
      k + 6,
      k + 2,
      k + 6,
      k + 3,
      k + 4,
      k + 7,
      k + 5,
      k + 5,
      k + 7,
      k + 6,
    );
  }
  function spray(origin, a, length, shade, amount = 5) {
    for (let i = 0; i < amount; i++) {
      const heading = a + (i - (amount - 1) / 2) * 0.91 + random(-0.39, 0.39);
      const reach = polar(heading, random(-0.3, 0.88)).multiplyScalar(length * random(0.61, 1.16));
      const elbow = origin
        .clone()
        .addScaledVector(reach, 0.53)
        .addScaledVector(up, length * random(0.02, 0.29));
      const tip = origin.clone().add(reach);
      const points = limb([origin, elbow, tip], length * 0.022, 0.005, 5, 4);
      const light = shade * random(0.76, 1.22);
      for (let j = 1; j <= 5; j++) {
        const scale = random(0.26, 0.46) * length * (1.17 - 0.064 * j);
        for (const side of [-1, 1]) {
          const node = points[j].clone().lerp(points[j - 1], side < 0 ? 0.37 : 0);
          blade(node, heading + side * random(0.57, 1.54), scale, light);
        }
      }
      blade(tip, heading, length * 0.34, light);
    }
  }
  function branch(nodes, radius, large) {
    const spine = limb(nodes, radius, large ? 0.11 : 0.035, large ? 16 : 8, large ? 15 : 7);
    const end = spine.length - 1;
    const n = large ? 7 : 3;
    for (let i = 0; i < n; i++) {
      const k = Math.round(end * (0.29 + (0.69 * i) / n));
      const from = spine[k],
        d = spine[k + 1].clone().sub(from);
      const a = Math.atan2(d.x, d.z) + (i % 2 ? 1 : -1) * random(0.57, 1.48);
      const length = random(1.03, 1.86) * (large ? 1.39 : 1);
      const reach = polar(a, random(0.1, 0.83)).multiplyScalar(length);
      const joint = from.clone().addScaledVector(reach, 0.47).addScaledVector(up, random(-0.24, 0.21));
      const tip = from.clone().add(reach);
      const secondary = limb([from, joint, tip], (large ? 0.143 : 0.057) * (1 - (0.56 * i) / n), 0.018, 6, 6);
      spray(tip, a, random(0.74, 1.16), 1);
      if (large) {
        const side = a + (i % 2 ? -1 : 1) * 1.23;
        const fork = secondary[3],
          bud = fork.clone().add(polar(side, random(-0.44, 0.58)).multiplyScalar(1.13));
        limb([fork, fork.clone().lerp(bud, 0.46).addScaledVector(up, 0.14), bud], 0.046, 0.012, 4, 5);
        spray(bud, side, random(0.71, 1.02), 0.92);
      }
    }
    const d = spine[end].clone().sub(spine[end - 1]);
    spray(spine[end], Math.atan2(d.x, d.z), 1.13, 1.13, 7);
  }

  // Long, low scaffold limbs leave a window of sky above the road. The
  // shortest one forks towards the light just above the cottage window.
  for (const [radius, ...nodes] of [
    [
      0.54,
      [-1.45, 4.48, 1.22],
      [-2.8, 5.4, 1.71],
      [-3.95, 5.88, 2.43],
      [-5.39, 5.81, 2.66],
      [-6.63, 6.55, 3.61],
    ],
    [
      0.43,
      [0.02, 5.15, 1.82],
      [0.23, 5.93, 3.19],
      [0.57, 6.58, 4.4],
      [-0.31, 6.74, 5.73],
      [-0.65, 7.47, 7.15],
    ],
    [0.39, [-1.41, 7.65, -0.4], [-2.35, 8.91, -1.18], [-3.92, 9.67, -1.58], [-5.04, 10.6, -2.79]],
    [0.34, [0.14, 8.8, 0.99], [1.39, 10.09, 2.22], [2.47, 10.51, 3.66], [3.54, 11.97, 3.92]],
  ] as const)
    branch(
      nodes.map((p) => vec(...p)),
      radius,
      true,
    );

  // Upper branches inherit the actual fork locations of this particular tree.
  for (const { p, a, dir, length, radius } of tree.shoots) {
    const start = p.clone().sub(root.position);
    const reach = polar(a, random(0.17, 0.84))
      .addScaledVector(dir, 0.57)
      .normalize()
      .multiplyScalar(length || 1.43);
    const elbow = start
      .clone()
      .addScaledVector(dir, (length || 1.43) * 0.29)
      .addScaledVector(reach, 0.29);
    const tip = start.clone().add(reach).addScaledVector(up, random(0.21, 0.89));
    if (!length) {
      limb([start, elbow, tip], radius, 0.02, 6, 6);
      spray(tip, a, 1.12, 1.14);
    } else branch([start, elbow, tip], radius, false);
  }
  const branches = geometry(wood, indices, finish, grain);
  mossCover(branches, noise, 0);
  mesh(root, branches, bark).name = '承重枝与分枝';
  mesh(root, geometry(blades, faces, colors, uv), leafSurface()).name = '叶簇';
  return root;
}
