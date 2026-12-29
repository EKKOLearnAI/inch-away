import { shoreFade } from './visibility.ts';
import * as T from 'three';
import { vec, col, TAU, smooth, mesh, group } from '../../shared/lib.ts';
import { Surface } from './sculpt.ts';
import { lane, sand } from './route.ts';

const { sin, cos, exp, abs } = Math;
const amber = 0xd95822,
  cream = 0xffca82,
  rust = 0x97291a;
const up = vec(0, 1, 0);

// A curved, tapered segment with a rounded shoulder. A darker seam sits
// where the chitin overlaps the next joint.
function segment(g, a, mid, b, r, tip, dye, light, steps = 10) {
  const curve = new T.QuadraticBezierCurve3(a, mid, b);
  const frames = curve.computeFrenetFrames(steps, false);
  g.grid(steps, 10, (v, u) => {
    const angle = TAU * u,
      i = Math.round(v * steps);
    const radius = (r + (tip - r) * v) * (0.74 + 0.26 * sin(Math.PI * v) ** 0.42);
    const p = curve
      .getPointAt(v)
      .addScaledVector(frames.normals[i], radius * cos(angle))
      .addScaledVector(frames.binormals[i], radius * 0.91 * sin(angle));
    const stripe = 0.16 + 0.55 * smooth(0.56, 0.94, v) + 0.27 * sin(angle * 2 + v * 3);
    return [p, col(dye).lerp(col(light), stripe), 0.71 + 0.32 * sin(Math.PI * v)];
  });
}

// A worn turban shell with a striped, conical spire and a rolled opening.
// The final whorl widens around the animal's shoulders and folds inside.
function home() {
  const g = new Surface();
  // The spire trails behind the shoulders. The last whorl expands into
  // a broad chamber, then turns down towards the head at the aperture.
  const curve = new T.CatmullRomCurve3(
    Array.from({ length: 113 }, (_, i) => {
      const t = i / 112,
        a = (t - 1) * TAU * 3.65;
      const scale = exp(0.16 * a);
      const around = a - 0.54;
      return vec(
        -0.43 + 0.51 * scale - 0.085 * cos(around) * scale,
        0.644 - 0.035 * scale - 0.216 * cos(around) * scale,
        -0.448 + 0.457 * scale + 0.24 * sin(around) * scale + 0.265 * smooth(0.95, 1, t),
      );
    }),
  );
  const n = 204,
    frames = curve.computeFrenetFrames(n, false);
  g.grid(n, 42, (v, u) => {
    const i = Math.round(n * v),
      t = curve.getUtoTmapping(v, undefined),
      b = TAU * u,
      a = (t - 1) * TAU * 3.65;
    const scale = exp(0.145 * a);
    const rib = powBump(13 * a + 0.91 * sin(b * 2));
    const groove = sin(a * 31 + 1.56 * sin(3 * b));
    const rim = smooth(0.964, 0.99, t),
      fold = smooth(0.99, 1, t);
    const radius = scale * (0.353 + 0.004 * groove + 0.014 * rib + 0.024 * rim - 0.068 * fold);
    const p = curve
      .getPoint(t)
      .addScaledVector(frames.normals[i], radius * cos(b))
      .addScaledVector(frames.binormals[i], radius * sin(b));
    const band = sin(8 * b + sin(3 * a + b) * 0.96 + sin(18 * a) * 0.22);
    const mottled = 0.45 + 0.16 * sin(a * 7 + 0.7 * cos(7 * b)) + 0.31 * band + 0.09 * cos(18 * b + a * 25);
    const dye = col(0x9a5835)
      .lerp(col(0xffdda3), smooth(0.06, 0.78, mottled))
      .lerp(col(0xffe8bb), rim)
      .lerp(col(0x652511), fold);
    return [p, dye, (0.8 + 0.057 * groove + 0.145 * rib) * (0.4 + 0.6 * smooth(0.2, 0.81, p.y))];
  });
  g.oval(vec(-0.033, 0.548, -0.182), [0.322, 0.309, 0.317], 0x995a37, 25);
  return g.finish();
}
function powBump(a) {
  return (0.5 + 0.5 * cos(a)) ** 5;
}

function face() {
  const g = new Surface();
  g.oval(vec(0, 0.345, 0.156), [0.222, 0.136, 0.248], 0xcc491b, 20);
  g.oval(vec(0, 0.311, 0.27), [0.181, 0.103, 0.154], 0xf67b3a, 16);
  for (const s of [-1, 1]) {
    const eye = vec(0.102 * s, 0.527, 0.402);
    segment(
      g,
      vec(0.057 * s, 0.365, 0.309),
      vec(0.073 * s, 0.498, 0.37),
      eye,
      0.042,
      0.029,
      0xf58934,
      0xffdea1,
    );
    g.oval(eye, [0.044, 0.056, 0.043], 0x321818, 14);
    g.oval(eye.clone().add(vec(0, 0.005, 0.019)), [0.037, 0.043, 0.035], 0x1d1417, 14);
    g.oval(eye.clone().add(vec(-0.012, 0.022, 0.049)), [0.011, 0.012, 0.008], 0xfff6da, 7);
    for (let k = 0; k < 3; k++) {
      const x = s * (0.016 + k * 0.024);
      segment(
        g,
        vec(x, 0.304, 0.361),
        vec(x * 1.42, 0.311, 0.427),
        vec(0.68 * x, 0.271, 0.44),
        0.016,
        0.004,
        amber,
        cream,
        6,
      );
    }
  }
  for (let i = 0; i < 28; i++) {
    const x = 0.166 * sin(i * 2.399),
      y = 0.328 + 0.031 * cos(i * 1.32);
    const z = 0.27 + 0.155 * Math.sqrt(Math.max(0.01, 1 - (x / 0.181) ** 2 - ((y - 0.311) / 0.103) ** 2));
    const r = 0.003 + 0.007 * powBump(i * 3.57);
    g.oval(vec(x, y, z), [r, r, r], 0xffbe72, 6);
  }
  return g.finish();
}

function feelers() {
  const g = new Surface();
  for (const s of [-1, 1]) {
    segment(
      g,
      vec(s * 0.104, 0, 0),
      vec(s * 0.17, 0.09, 0.157),
      vec(s * 0.31, 0.104, 0.36),
      0.009,
      0.0015,
      rust,
      cream,
    );
    segment(
      g,
      vec(s * 0.042, 0.007, 0),
      vec(s * 0.061, 0.109, 0.077),
      vec(s * 0.08, 0.156, 0.139),
      0.009,
      0.0024,
      0xe68a3a,
      cream,
    );
  }
  return g.finish();
}

function pincer(s) {
  const g = new Surface();
  segment(g, vec(), vec(0.15 * s, -0.03, 0.02), vec(0.133 * s, -0.105, 0.162), 0.057, 0.062, rust, amber);
  g.oval(vec(s * 0.081, -0.102, 0.247), [0.116, 0.082, 0.151], 0xe55f26, 16, s * 0.33);
  // Two hooked fingers taper from the broad flattened palm.
  for (const sign of [-1, 1]) {
    const x = sign * s;
    segment(
      g,
      vec(s * 0.069 + 0.048 * x, -0.114, 0.29),
      vec(0.031 * s + 0.123 * x, -0.132, 0.43),
      vec(0.014 * s + 0.021 * x, -0.109 + sign * 0.027, 0.485),
      sign > 0 ? 0.075 : 0.052,
      0.008,
      0xe16426,
      cream,
    );
  }
  for (let k = 0; k < 15; k++) {
    const a = k * 2.399,
      d = 0.089 * Math.sqrt(k / 15);
    const r = 0.006 + 0.005 * powBump(k * 1.83);
    g.oval(
      vec(s * 0.085 + cos(a) * d, -0.022 - 0.035 * (d / 0.089) ** 2, 0.25 + sin(a) * d),
      [r, r * 0.78, r],
      0xffbd70,
      5,
    );
  }
  return g.finish();
}

// The upper arm and lower leg pivot independently. A bent, pointed last
// segment touches the actual sand even on the sloping edge of a tide pool.
function limb(lower) {
  const g = new Surface();
  if (lower) {
    segment(g, vec(), vec(0.059, 0.31, 0.029), vec(0.04, 0.57, 0.013), 0.109, 0.076, amber, cream);
    g.oval(vec(0.04, 0.57, 0.013), [0.077, 0.073, 0.078], 0xe58943, 8);
    segment(
      g,
      vec(0.04, 0.564, 0.013),
      vec(0.114, 0.83, -0.012),
      vec(0, 1, 0),
      0.074,
      0.012,
      amber,
      0x853223,
    );
  } else {
    segment(g, vec(), vec(-0.087, 0.55, 0), vec(0, 1, 0), 0.119, 0.15, 0xe5712b, cream);
    g.oval(vec(0, 1, 0), [0.127, 0.123, 0.121], 0xf07a37, 10);
  }
  return g.finish();
}

function orient(part, a, b) {
  const dir = part.position.subVectors(b, a);
  part.scale.setScalar(dir.length());
  part.quaternion.setFromUnitVectors(up, dir.normalize());
  part.position.copy(a);
}

export function hermits(root, station) {
  const shell = home(),
    head = face(),
    whiskers = feelers(),
    claws = [pincer(-1), pincer(1)];
  const upper = limb(false),
    lower = limb(true);
  const cuticle = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.43 });
  const limestone = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.59 });
  shoreFade(cuticle, station, 28, 51);
  shoreFade(limestone, station, 28, 51);
  const residents = [];
  const contacts = { value: Array.from({ length: 4 }, () => new T.Vector3()) };
  function add(s, u, size) {
    const base = group(root);
    base.name = '寄居蟹';
    base.scale.setScalar(size);
    const body = group(base);
    const home = mesh(body, shell, limestone);
    home.name = '斑纹螺壳';
    mesh(body, head, cuticle);
    const sensors = mesh(body, whiskers, cuticle, 0, 0.399, 0.367);
    const arms = claws.map((geo, i) => {
      const item = mesh(body, geo, cuticle, (i ? 1 : -1) * 0.152, 0.32, 0.212);
      item.scale.setScalar(i ? 1.18 : 0.86);
      return item;
    });
    const legs = [];
    for (const sign of [-1, 1])
      for (const k of [0, 1]) {
        const shin = mesh(base, lower, cuticle);
        shin.name = '步足';
        legs.push({ sign, k, shin, arm: mesh(base, upper, cuticle), hip: vec(), knee: vec(), toe: vec() });
      }
    const yaw = -Math.sign(u) * (0.35 + 0.39 * powBump(s));
    const x = lane(-s) + u;
    base.rotation.y = yaw;
    function move(time) {
      const t = time * (0.79 + 0.22 * powBump(s * 2)) + s;
      const travel = smooth(-0.78, 0.78, sin(t));
      const stride = (travel - 0.5) * 0.96;
      const wx = x + size * stride * cos(yaw),
        wz = -s - size * stride * sin(yaw);
      base.position.set(wx, sand(wx, wz), wz);
      const pace = 4 * travel * (1 - travel);
      const breath = 0.008 * sin(3.1 * t);
      const rise = 0.015 * pace * sin((TAU * stride) / 0.16) + breath;
      body.position.y = rise;
      home.rotation.z = -0.073 + 0.041 * pace * sin((TAU * stride) / 0.32);
      sensors.rotation.y = sin(6.2 * t + 0.54 * sin(11 * t)) * 0.185;
      sensors.rotation.x = 0.12 * cos(t * 4.9);
      arms[0].rotation.x = 0.13 * sin(t * 4.5) + 0.063 * pace;
      arms[1].rotation.x = -0.095 + 0.08 * sin(t * 3.4);
      for (const { sign, k, arm, shin, hip, knee, toe } of legs) {
        // A planted foot travels opposite the body. The other diagonal
        // pair swings through, then settles before the next step.
        const phase = (stride / 0.32 + (sign > 0 ? 0.5 : 0) + k * 0.5 + 2) % 1;
        const swing = smooth(0.5, 1, phase);
        const step = 0.32 * (swing - phase + 0.25);
        const lift = 0.113 * sin(Math.PI * swing);
        hip.set(0.127 * sign, 0.294 + rise, 0.194 - 0.174 * k);
        toe.set(sign * (0.564 + 0.061 * k) + step, 0, 0.49 - 0.66 * k);
        const y = sand(
          wx + size * (toe.x * cos(yaw) + toe.z * sin(yaw)),
          wz + size * (toe.z * cos(yaw) - toe.x * sin(yaw)),
        );
        toe.y = (y - base.position.y) / size + lift - 0.006;
        knee.lerpVectors(hip, toe, 0.602);
        knee.y = 0.369 + rise + 0.48 * toe.y - 0.062 * k - 0.21 * sign * step;
        orient(arm, hip, knee);
        orient(shin, knee, toe);
      }
    }
    residents.push({ base, s, move });
    move(0);
  }
  function update(s, time) {
    let count = 0;
    for (const crab of residents) {
      crab.base.visible = abs(s - crab.s) < 53;
      if (crab.base.visible) crab.move(time);
      const distance = abs(s - crab.s);
      if (distance < 20 && count < contacts.value.length) {
        const p = crab.base.position;
        contacts.value[count++].set(p.x, p.z, crab.base.scale.x * smooth(20, 14, distance));
      }
    }
    for (; count < contacts.value.length; count++) contacts.value[count].set(0, 0, 0);
  }
  return { add, update, contacts };
}
