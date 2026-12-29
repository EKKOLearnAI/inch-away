import * as T from 'three';
import { geometry, mat, col, vec, rand, pick, TAU } from '../../shared/lib.ts';
import { outdoorMaterial } from '../../shared/outdoor.ts';
import { Twigs } from '../../segment-03/src/botany.ts';
import { Leaves } from '../../segment-01/src/plants.ts';

function lathe(rows, sides, lobes, bend, grain) {
  const points = [],
    faces = [],
    colors = [];
  for (const [j, [radius, y, tint, wave, emit = 0]] of rows.entries()) {
    for (let i = 0; i < sides; i++) {
      const a = (i * TAU) / sides;
      const fold = Math.cos(a * lobes + 0.58 * y);
      const ripple = Math.sin(a * 6 + 0.81) + 0.5 * Math.sin(a * 11 + 3.5) + 0.26 * Math.sin(a * 17);
      const r = radius * (1 + 0.024 * ripple + 0.023 * Math.cos(3 * a) + wave * fold * 0.21);
      const z = r * Math.sin(a),
        x = r * Math.cos(a) + bend * Math.sin(y * 3.23);
      const h = y + radius * (wave * fold + 0.045 * ripple + 0.026 * Math.sin(4 * a)) + 0.12 * bend * x;
      const v = points.length / 3;
      points.push(x, h, z);
      const c = col(tint).multiplyScalar((1 + emit) * (1 + grain * fold + 0.11 * ripple));
      colors.push(c.r, c.g, c.b);
      if (j) {
        const next = v + (i === sides - 1 ? 1 - sides : 1);
        faces.push(v - sides, v, next, next, next - sides, v - sides);
      }
    }
  }
  return geometry(points, faces, colors);
}
function blossom() {
  return lathe(
    [
      [0.017, -0.62, 0xffe7a4, 0, 4],
      [0.11, -0.53, 0xffd87a, 0.051, 3],
      [0.115, -0.37, 0xffc05a, 0.04, 2],
      [0.278, -0.48, 0xff9946, 0.25, 0.43],
      [0.231, -0.28, 0xf98437, 0.2, 0.23],
      [0.18, -0.118, 0xe26c30, 0.093, 0.13],
      [0.081, -0.027, 0xa3a148, 0.068],
      [0.01, 0.023, 0x687632, 0],
    ],
    42,
    7,
    0,
    0.1,
  );
}

// Use the same curved blade, frond and petal geometry and transmitted
// leaf light as the grass at the cottage in the first stretch.
function plant(draw) {
  const group = new T.Group(),
    bed = new Leaves();
  draw(bed);
  bed.flush(group, false);
  const { geometry, material } = group.children[0] as T.Mesh;
  return [geometry, material];
}

function fern(g) {
  for (let j = 0; j < 4; j++) g.fern(0, -0.044, 0, j * 2.4, rand(0.65, 1.11), rand(0.29, 0.76));
}
function tuft(g) {
  for (let i = 0; i < 16; i++) {
    const tint = col(pick([0x92a441, 0x54701a, 0x74902c, 0x70851c, 0xa39b35]));
    g.grass(rand(-0.13, 0.13), -0.019, rand(-0.13, 0.13), rand(0, TAU), rand(0.19, 0.59), tint);
  }
}

function daisies(g) {
  const stem = col(0x718628);
  for (let i = 0; i < 4; i++) {
    const a = i * 2.4,
      d = rand(0.11, 0.36);
    const top = [Math.cos(a) * d, rand(0.41, 0.84), Math.sin(a) * d];
    const lean = rand(0, TAU),
      r = rand(0.062, 0.113);
    g.stem([0, -0.065, 0], top, 0.0064, stem);
    for (let j = 0; j < 2; j++) {
      const t = 0.22 + j * 0.25;
      g.blade(
        top[0] * t,
        (top[1] + 0.065) * t - 0.065,
        top[2] * t,
        a + j * 2.85,
        0.19,
        0.055,
        0.069,
        0.036,
        stem,
        3,
        rand(-0.48, 0.48),
      );
    }
    const cream = col(pick([0xfff7d1, 0xffefad, 0xffdc6b, 0xfff5dd])).multiplyScalar(2.07);
    for (let j = 0; j < 9; j++) {
      const ang = (j * TAU) / 9;
      g.blade(
        ...top,
        ang,
        r * rand(0.88, 1.06),
        r * (rand(0.06, 0.25) + Math.cos(lean + ang) * 0.6),
        r * 0.17,
        r * 0.264,
        cream,
        3,
        rand(-0.39, 0.39),
      );
    }
    for (let j = 0; j < 4; j++)
      g.blade(...top, (j * TAU) / 4, r * 0.34, r * 0.26, 0.009, r * 0.29, col(0xe99015), 2);
  }
}

// A cupped, bowed leaf with a midrib and a twisted tip. Keep the small
// veins visible on the larger leaves at the foot of the mushrooms.
function leaf(t, end, width, shade, edge, phase) {
  const across = vec(-end.z, 0, end.x).normalize();
  const rib = shade.clone().lerp(edge, 0.48);
  const bend = Math.sin(phase * 3.74);
  for (let j = 0; j <= 6; j++) {
    const u = j / 6;
    const w = width * (0.017 + Math.sin(u * Math.PI) ** 0.81 * (0.66 + 0.43 * u));
    const center = end.clone().multiplyScalar(u);
    center.y += 0.24 * Math.sin(Math.PI * u) - 0.066 - 0.121 * u * u;
    center.addScaledVector(across, bend * 0.19 * u * u);
    for (let k = -1; k <= 1; k++) {
      const p = center.clone().addScaledVector(across, k * w);
      p.y += k * w * bend * u * 0.86 - 0.27 * w * Math.abs(k);
      const i = t.points.length / 3;
      t.vertex(p, k ? shade : rib, 0.46 + u * 0.73);
      t.uv.push(k, u);
      if (k > -1 && j) t.faces.push(i - 4, i - 1, i, i - 4, i, i - 3);
    }
  }
}
function foliage() {
  const m = mat(0xffffff, 0.68, 0, { vertexColors: true, side: T.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.vertexShader =
      'varying vec2 blade;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n blade=uv;');
    s.fragmentShader =
      'varying vec2 blade;\n' +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      float ax=abs(blade.x);
      float line=blade.y-.23*ax+.025*sin(blade.y*21.+ax*2.);
      float ribs=pow(.5+.5*cos(77.*line),11.)*(1.-smoothstep(.015,.08,fwidth(line)));
      float stem=1.-smoothstep(0.,.044+fwidth(ax),ax);
      diffuseColor.rgb*=.83+.31*patchNoise(vOutside.xz*41.)+.21*ribs;
      diffuseColor.rgb+=vec3(.064,.077,.013)*(stem+.42*ribs)*(.31+.69*blade.y);
    `,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `
      #include <emissivemap_fragment>
      totalEmissiveRadiance+=diffuseColor.rgb*.044;
    `,
        );
  };
  outdoorMaterial(m, 'leaf');
  return m;
}

function herbs() {
  const t = new Twigs();
  t.uv = [];
  for (let j = 0; j < 12; j++) {
    const a = j * 2.4,
      d = rand(0.19, 0.51);
    const end = vec(d * Math.cos(a), rand(0.13, 0.62), d * Math.sin(a));
    const edge = col(pick([0x6b9226, 0x8ebb33, 0x469446, 0x79aa43]));
    leaf(t, end, rand(0.048, 0.105), col(0x355413), edge, j);
  }
  return geometry(t.points, t.faces, t.colors, t.uv);
}
export function species() {
  const lamp = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide });
  return {
    bell: [blossom(), lamp],
    fern: plant(fern),
    leaves: [herbs(), foliage()],
    bloom: plant(daisies),
    tuft: plant(tuft),
  };
}
