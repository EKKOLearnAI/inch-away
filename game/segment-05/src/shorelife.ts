import { BufferAttribute } from 'three';
import { vec, col, TAU, setSeed, rand } from '../../shared/lib.ts';
import { Surface } from './sculpt.ts';
const { sin, cos } = Math;

// Each blade along
// the midrib bends with gravity and has its own taper, twist and split tip.
export function palm(variant = 0) {
  const wood = new Surface(),
    fronds = new Surface();
  const bend = [1.45, 2.69, 1.02][variant];
  const centre = (t) =>
    vec(bend * t ** 1.8 + 0.27 * sin(t * 4.9), t * 9.13, 0.47 * sin(3.8 * t + variant) * t);
  const bark = col(0x543b31),
    cream = col(0xad9070);
  const rows = 282,
    cols = 23;
  wood.grid(rows, cols, (t, u) => {
    const a = TAU * u;
    const belt = TAU * (t * 55 + sin(t * 17) * 0.37 + 0.095 * sin(a + t * 37) + 0.062 * cos(3 * a - t * 48));
    const groove = (0.5 + 0.5 * cos(belt)) ** 4;
    const r =
      (0.224 -
        0.121 * t +
        0.142 * Math.exp(-14 * t) +
        0.088 * t ** 25 -
        0.004 * groove +
        0.005 * cos(21 * t)) *
      (1 + 0.032 * sin(5 * a + t * 9) + 0.018 * cos(11 * a - t * 14));
    const c = bark.clone().lerp(cream, 0.21 + 0.41 * t + 0.092 * sin(2 * a + 14 * t));
    return [
      centre(t).add(vec(r * cos(a), 0.014 * sin(a * 3 + t * 31) + 0.006 * cos(t * 155 + a), r * sin(a))),
      c,
      0.88 - 0.27 * groove + 0.14 * sin(belt) + 0.08 * sin(t * 445 + a) + 0.07 * cos(7 * a),
    ];
  });
  const top = centre(1);
  const count = 20 + variant;
  for (let i = 0; i < count; i++) {
    setSeed(7054 + variant * 139 + i * 317);
    const a = i * 2.399963 + variant + rand(-0.21, 0.21),
      dir = vec(sin(a), 0, cos(a)),
      across = vec(cos(a), 0, -sin(a));
    const f = i / (count - 1),
      L = rand(3.35, 5.67) * (1 - 0.53 * f ** 3);
    const lift = rand(0.3, 1.56) + 5.6 * f,
      drop = rand(2.8, 4.3) - 0.65 * f;
    const curl = rand(-0.75, 0.75),
      twist = rand(-0.23, 0.27);
    const point = (t) =>
      top
        .clone()
        .addScaledVector(dir, t * L)
        .addScaledVector(across, curl * t * t)
        .add(vec(0, lift * t - drop * t * t - 0.56 * t ** 4 - 0.22 * (1 - f), 0));
    const olive = col(0x175549).lerp(col(0x8eb437), f * 0.82 + rand(-0.04, 0.14));
    if (i < 2) olive.lerp(col(0xbc762c), i ? 0.31 : 0.77);
    const lime = olive.clone().lerp(col(0xffdd54), 0.37);
    const steps = 13;
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      wood.stem(
        point(t),
        point((k + 1) / steps),
        0.066 * (1 - t) ** 1.4 + 0.005,
        0.066 * (1 - (k + 1) / steps) ** 1.4 + 0.004,
        i < 2 ? 0x987031 : 0x99902f,
        5,
      );
    }
    const pieces = 50 + Math.floor(rand(-6, 8));
    for (const side of [-1, 1])
      for (let j = 1; j <= pieces; j++) {
        const t = 0.055 + ((j + rand(-0.24, 0.24)) * 0.896) / pieces;
        const gap = rand();
        if (gap < 0.044 && j > 3) continue;
        const root = point(t);
        const splay = sin(Math.PI * t) ** 0.72;
        const reach = (0.088 + 0.684 * splay) * rand(0.73, 1.18) * (1.09 - 0.41 * t);
        const forward = rand(0.28, 0.51) + t * (0.39 + 0.24 * f);
        const hang =
          rand(0.22, 0.42) + 0.28 * (1 - f) + 0.31 * (1 - splay) + 0.135 * sin(t * 15 + side) + side * twist;
        const breadth = 0.069 * (0.42 + 0.65 * splay) * rand(0.62, 1.32);
        const shade = rand(0.74, 1.19),
          lean = rand(-0.42, 0.37);
        const along = dir
          .clone()
          .multiplyScalar(reach)
          .addScaledVector(across, -side * forward)
          .normalize();
        const blade = olive.clone().lerp(lime, rand(0, 0.34));
        const rows = 4;
        fronds.grid(
          rows,
          1,
          (v, u) => {
            const edge = (u - 0.5) * breadth * (0.64 + 0.66 * sin(Math.PI * v)) * (1 - v ** 4);
            const p = root
              .clone()
              .addScaledVector(across, side * reach * v * (1 - 0.18 * v * v))
              .addScaledVector(dir, v * forward + edge * 0.38)
              .addScaledVector(along, edge);
            p.y +=
              (((lift - 2 * drop * t - 2.24 * t ** 3) * forward * v) / L) * 0.39 +
              0.079 * sin(Math.PI * v) -
              v ** 1.85 * hang +
              edge * (lean + 0.67 * v);
            return [p, blade.clone().lerp(lime, 0.63 * v * v), shade * (0.48 + 0.57 * v + 0.19 * u)];
          },
          false,
        );
      }
  }
  for (let k = 0; k < 24; k++) {
    const a = k * 2.4;
    const end = top.clone().add(vec(0.44 * cos(a), -0.62 + sin(k * 0.77) * 0.32, 0.44 * sin(a)));
    wood.stem(top, end, 0.088, 0.014, 0x866330, 5);
    if (k % 3 === 0) wood.oval(end, [0.157, 0.212, 0.17], k % 2 ? 0x9b902f : 0x706224, 11, 0.24 * sin(a));
  }
  const trunk = wood.finish();
  const scar = new BufferAttribute(new Float32Array(trunk.attributes.position.count * 3), 3);
  for (let j = 0; j <= rows; j++)
    for (let k = 0; k < cols; k++) {
      const a = (TAU * k) / cols;
      scar.setXYZ(j * cols + k, cos(a), sin(a), trunk.attributes.position.getY(j * cols + k));
    }
  trunk.setAttribute('scar', scar);
  return { wood: trunk, fronds: fronds.finish() };
}

// Each plant has its own foot on the sand and a single open head. Petals
// curve out from a recessed throat; individual styles share no root clump.
export function duneFlower(kind) {
  const g = new Surface();
  setSeed(6289 + kind * 83);
  const [count, radius, height, base, tip] = [
    [12, 0.157, 0.48, 0xe88991, 0xfff8ef],
    [8, 0.144, 0.39, 0xcd4668, 0xffbadb],
    [10, 0.101, 0.34, 0xde671d, 0xffe463],
    [5, 0.172, 0.32, 0xaf457f, 0xf6b8fa],
    [14, 0.094, 0.56, 0xf0ab61, 0xfffdf1],
  ][kind];
  const axis = vec(-0.19, 0.97, 0.29).normalize();
  const tangent = vec(0, 0, 1).cross(axis).normalize(),
    side = axis.clone().cross(tangent);
  const stalk = (t) => vec(0.093 * Math.sin(2.53 * t + kind) * t, height * t, 0.105 * t * t);
  const head = stalk(1);
  for (let i = 0; i < 4; i++)
    g.stem(stalk(i / 4), stalk((i + 1) / 4), 0.012 - i * 0.001, 0.011 - i * 0.001, 0x568846, 5);
  // Tapered folded leaves in opposed pairs, with a pale midrib.
  for (let i = 0; i < 7; i++) {
    const root = stalk(0.08 + i * 0.084),
      a = i * 2.39 + kind;
    const dir = vec(cos(a), 0, sin(a)),
      across = vec(-sin(a), 0, cos(a));
    const l = rand(0.19, 0.34) * (1 - i * 0.072),
      h = 0.103 + rand(-0.06, 0.07);
    const green = col(i % 2 ? 0x639857 : 0x368166);
    g.grid(
      6,
      4,
      (v, u) => {
        const edge = Math.abs(u * 2 - 1),
          blade = sin(v * Math.PI) ** 0.84;
        const p = root
          .clone()
          .addScaledVector(dir, l * v)
          .addScaledVector(across, (u - 0.5) * l * 0.53 * blade);
        p.y += h * v + 0.046 * blade - 0.022 * edge * blade;
        return [p, green, 0.54 + 0.7 * v + 0.33 * (1 - edge) ** 4];
      },
      false,
    );
  }
  for (let i = 0; i < count; i++) {
    const a = (i * TAU) / count + rand(-0.068, 0.068);
    const x = tangent.clone().multiplyScalar(cos(a)).addScaledVector(side, sin(a));
    const z = axis.clone().cross(x);
    const len = radius * rand(0.88, 1.09);
    const width = radius * (kind === 3 ? 0.78 : 4.36 / count);
    const cup = rand(0.12, 0.42) + (kind === 3 ? 0.23 : 0);
    g.grid(
      6,
      4,
      (v, u) => {
        const edge = u * 2 - 1;
        const span = sin(v * Math.PI) ** 0.49 * (0.58 + 0.59 * v);
        const twist = (kind === 3 ? 0.14 : 0.051) * v * v;
        const p = head.clone().addScaledVector(x, len * (0.104 + v * 0.896 - 0.051 * edge * edge * v));
        p.addScaledVector(z, width * (0.5 * edge * span + twist));
        p.addScaledVector(
          axis,
          len *
            (cup * v * v +
              0.088 * sin(Math.PI * v) +
              0.093 * edge * edge * span -
              0.055 * sin(v * 4.4) * edge),
        );
        const color = col(base).lerp(col(tip), Math.sqrt(v) * 0.97);
        return [p, color, 0.78 + 0.26 * v + 0.14 * edge * edge + 0.087 * cos(13 * edge + v)];
      },
      false,
    );
  }
  const core = head.clone().addScaledVector(axis, 0.018);
  g.oval(core, [radius * 0.226, 0.024, radius * 0.226], 0xf2a226, 10);
  for (let k = 0; k < 12; k++) {
    const d = 0.196 * radius * Math.sqrt((k + 0.5) / 12),
      a = k * 2.4;
    const p = core
      .clone()
      .addScaledVector(axis, 0.019)
      .addScaledVector(tangent, d * cos(a))
      .addScaledVector(side, d * sin(a));
    g.oval(p, [0.006, 0.009, 0.006], k % 3 ? 0xffdc56 : 0xc97715, 4);
  }
  return g.finish();
}
