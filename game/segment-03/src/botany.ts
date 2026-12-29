import * as T from 'three';
import { col, geometry, mat, pick, rand, vec, TAU } from '../../shared/lib.ts';
import { outdoorMaterial } from '../../shared/outdoor.ts';

// A single indexed mesh for each species. Neighbouring trees use differently
// oriented instances of the same branching structure, including the snow load.
export class Twigs {
  uv?: number[];
  points = [];
  colors = [];
  faces = [];
  vertex(p, tint, f = 1) {
    this.points.push(p.x, p.y, p.z);
    this.colors.push(tint.r * f, tint.g * f, tint.b * f);
  }
  // Join tapered rings in a frame normal to this twig, even for horizontal tips.
  branch(a, b, r, tip, color, coat = null, n = 4) {
    const d = b.clone().sub(a).normalize();
    const v = vec(-d.z, 0, d.x);
    if (v.lengthSq() < 0.0001) v.set(1, 0, 0);
    v.normalize();
    const u = vec().crossVectors(d, v);
    const k = this.points.length / 3;
    for (let i = 0; i < n; i++) {
      const t = (i * TAU) / n;
      const normal = u.clone().multiplyScalar(Math.cos(t)).addScaledVector(v, Math.sin(t));
      const c = coat && normal.y > -0.04 ? coat : color;
      this.vertex(a.clone().addScaledVector(normal, r), c, 0.87);
      this.vertex(b.clone().addScaledVector(normal, tip), c);
      const j = k + i * 2,
        l = k + ((i + 1) % n) * 2;
      this.faces.push(j, j + 1, l, l, j + 1, l + 1);
    }
  }
  // Low-poly berries and buds, coloured individually within a cluster.
  bud(p, r, tint, stretch = 1) {
    const k = this.points.length / 3;
    this.vertex(p.clone().add(vec(0, r * stretch, 0)), tint, 1.25);
    this.vertex(p.clone().sub(vec(0, r * stretch, 0)), tint, 0.45);
    for (let i = 0; i < 5; i++) {
      const a = (TAU * i) / 5;
      this.vertex(move(p, a, r, 0), tint);
      const j = k + 2 + i,
        l = k + 2 + ((i + 1) % 5);
      this.faces.push(k, l, j, k + 1, j, l);
    }
  }
  // Thin fans of needles. The ridge is brighter than the drooping edges.
  fan(a, b, w, tint, edge, arch) {
    const k = this.points.length / 3;
    const across = vec(b.z - a.z, 0, a.x - b.x).normalize();
    const mid = a.clone().lerp(b, 0.55);
    mid.y += arch;
    this.vertex(a, tint, 0.63);
    for (const dir of [-1, 1]) {
      const u = mid.clone().addScaledVector(across, w * dir);
      u.y -= w * 0.45;
      this.vertex(u, edge, 0.76);
    }
    this.vertex(mid, tint, 1.1);
    this.vertex(b, tint, 0.93);
    this.faces.push(k, k + 3, k + 1, k, k + 2, k + 3, k + 1, k + 3, k + 4, k + 2, k + 4, k + 3);
  }
  build() {
    return geometry(this.points, this.faces, this.colors);
  }
}

export function botanicalMaterial() {
  const m = mat(0xffffff, 0.89, 0, { vertexColors: true, side: T.DoubleSide });
  // At the edge of an orbit the lens can sit inside a spray of needles.
  // Dissolve only the spray nearest the lens, before the depth-of-field pass.
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <clipping_planes_fragment>',
      `
      #include <clipping_planes_fragment>
      if(vViewPosition.z<2.68) {
        float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
        if(grain>=smoothstep(1.55,2.68,vViewPosition.z))discard;
      }
    `,
    );
  };
  outdoorMaterial(m, 'leaf');
  return m;
}

const move = (a, angle, riseOut, riseUp) =>
  vec(a.x + Math.cos(angle) * riseOut, a.y + riseUp, a.z + Math.sin(angle) * riseOut);
const bark = col(0x583b34),
  frost = col(0xe6f7ff),
  shadow = col(0x91b1c5);

// The ascending forks turn back into the wind. Hoarfrost follows the upper
// face of the wood and grows into separate pale fingers at the fine ends.
export function alder(iced, berry = false) {
  const tree = new Twigs();
  function fork(a, azimuth, length, lean, depth, width) {
    const b = move(a, azimuth, length * lean, length * Math.sqrt(1 - lean * lean));
    b.x += length * 0.145;
    const bright = iced ? col(pick([0xe0eff8, 0xf8ffff, 0xbfdeee])) : col(0xb69a73);
    const tone = depth >= 2 ? bark : iced ? shadow : col(0x735645);
    let elbow;
    if (depth >= 2) {
      elbow = a.clone().lerp(b, 0.56);
      elbow.x += Math.cos(azimuth + 1.3) * length * 0.11;
      elbow.z += Math.sin(azimuth + 1.3) * length * 0.11;
      elbow.y -= length * 0.069;
      tree.branch(a, elbow, width, width * 0.79, tone, iced ? bright : null, 5);
      tree.branch(elbow, b, width * 0.79, width * 0.64, tone, iced ? bright : null, 5);
    } else tree.branch(a, b, width, width * (depth === 0 ? 0.12 : 0.64), tone, iced ? bright : null, 3);
    if (depth === 0) {
      if (berry && rand() < 0.24) {
        for (let j = 0; j < 4; j++)
          tree.bud(
            move(b, (TAU * j) / 4, 0.019, -rand(0.007, 0.048)),
            rand(0.014, 0.022),
            col(pick([0xb73324, 0xf66b23, 0xd73b16])),
          );
      } else if (iced) {
        for (let j = 0; j < 3; j++) {
          const end = move(b, azimuth + j * 1.76, rand(0.006, 0.028), rand(0.024, 0.052));
          end.x += 0.013;
          tree.fan(a.clone().lerp(b, 0.44 + j * 0.14), end, rand(0.005, 0.011), bright, frost, 0);
        }
      }
      return;
    }
    const count = depth === 1 ? 4 : 3;
    for (let j = 0; j < count; j++) {
      const leader = j === 0;
      const t = leader ? 1 : rand(0.29, 0.96);
      const c = !elbow
        ? a.clone().lerp(b, t)
        : t < 0.56
          ? a.clone().lerp(elbow, t / 0.56)
          : elbow.clone().lerp(b, (t - 0.56) / 0.44);
      const angle = azimuth + (leader ? rand(-0.57, 0.57) : (j % 2 ? 1 : -1) * rand(0.7, 2.9));
      const tilt = leader ? rand(0.17, 0.77) : rand(0.54, 0.97);
      fork(
        c,
        angle,
        length * (leader ? rand(0.72, 0.9) : rand(0.43, 0.81)),
        tilt,
        depth - 1,
        width * (leader ? 0.73 : 0.54),
      );
    }
  }
  const origin = vec(0, -0.15, 0);
  const trunk = vec(0.025, 0.25, -0.026);
  if (!berry) tree.branch(origin, trunk, 0.039, 0.027, bark, iced ? shadow : null, 7);
  const count = berry ? 7 : 6;
  for (let k = 0; k < count; k++) {
    const angle = k * 2.4;
    const a = berry ? vec(0, -0.13, 0) : origin.clone().lerp(trunk, k === 0 ? 1 : rand(0.53, 0.94));
    fork(
      a,
      angle,
      berry ? rand(0.31, 0.59) : rand(0.22, 0.37),
      k === 0 ? 0.18 : rand(0.41, 0.83),
      berry ? 2 : 3,
      berry ? 0.017 : 0.022,
    );
  }
  return tree.build();
}

export function rush(icy) {
  const g = new Twigs();
  for (let i = 0; i < 23; i++) {
    const a = rand(0, TAU);
    const base = move(vec(0, -0.08, 0), a, rand(0.006, 0.131), 0);
    const tip = move(base, a, rand(0.05, 0.33), rand(0.18, 0.5));
    tip.x += 0.12;
    const dry = col(pick([0x97724a, 0xb78e5e, 0xdbc690, 0x896147]));
    if (i % 4 === 0) {
      const seed = move(tip, a, 0.043, 0.147);
      g.branch(base, tip, 0.007, 0.004, bark, null, 3);
      g.branch(tip, seed, 0.016, 0.006, icy ? shadow : dry, icy ? frost : null, 4);
    } else
      g.fan(base, tip, rand(0.008, 0.022), icy ? dry.clone().lerp(frost, 0.72) : dry, dry, rand(0.024, 0.12));
  }
  return g.build();
}

export function grove(parent, name, shape, material, items, cast = true) {
  if (!items.length) return;
  const instances = new T.InstancedMesh(shape, material, items.length);
  const t = new T.Object3D();
  items.forEach(([x, y, z, w, h, a, tint, lean = 0], i) => {
    t.position.set(x, y, z);
    t.scale.set(w, h, w);
    t.rotation.set(0, a, lean, 'YXZ');
    t.updateMatrix();
    instances.setMatrixAt(i, t.matrix);
    instances.setColorAt(i, tint);
  });
  instances.name = name;
  instances.castShadow = cast;
  instances.receiveShadow = true;
  instances.computeBoundingSphere();
  parent.add(instances);
  return instances;
}
