import { luggageSnow } from './luggage-snow.ts';
import { roadDirt } from './road-dirt.ts';
import { glazing, type GlazingOptions } from './glazing.ts';
import * as T from 'three';
import {
  PI,
  TAU,
  group,
  mesh,
  mat,
  rod,
  tube,
  box,
  cyl,
  ball,
  ring,
  canvasMap,
  batch,
  shade,
  geometry,
  vec,
  clamp,
  smooth,
} from './lib.ts';

// The car faces -Z. Each horizontal section describes the nose, tail and two
// shoulders. The separate exponents keep the hood round and the screens flatter.
const sections = [
  // height, front reach, rear reach, half breadth, front exponent, rear exponent
  [0.206, 1.59, 1.56, 0.556, 3.1, 3.3],
  [0.242, 1.734, 1.723, 0.597, 3.25, 3.2],
  [0.29, 1.846, 1.838, 0.618, 3.27, 3.12],
  [0.378, 1.91, 1.91, 0.639, 3.16, 3.07],
  [0.485, 1.909, 1.929, 0.657, 3.12, 3.05],
  [0.611, 1.837, 1.894, 0.673, 3.18, 3.06],
  [0.746, 1.68, 1.812, 0.682, 3.31, 3.14],
  [0.863, 1.411, 1.69, 0.679, 3.69, 3.18],
  [0.932, 1.11, 1.588, 0.667, 4.11, 3.27],
  [0.974, 0.895, 1.532, 0.655, 4.64, 3.38],
  [1.005, 0.823, 1.484, 0.647, 4.95, 3.52],
  [1.097, 0.773, 1.359, 0.631, 5.3, 3.69],
  [1.235, 0.7, 1.163, 0.607, 5.35, 3.76],
  [1.35, 0.633, 0.981, 0.584, 5.21, 3.55],
  [1.412, 0.579, 0.863, 0.559, 4.8, 3.32],
  [1.456, 0.51, 0.766, 0.522, 4.02, 3.13],
  [1.504, 0.383, 0.635, 0.446, 3.25, 2.89],
  [1.551, 0.179, 0.458, 0.332, 2.57, 2.52],
  [1.575, 0.007, 0.301, 0.18, 2.21, 2.23],
  [1.583, -0.105, 0.18, 0.052, 2, 2],
  [1.584, -0.14, 0.141, 0.001, 2, 2],
];
const y0 = sections[0][0],
  y1 = sections.at(-1)[0];
const slope = sections.map((a, i) => {
  const b = sections[i - 1],
    c = sections[i + 1];
  return a.map((v, j) => {
    const left = b ? (v - b[j]) / (a[0] - b[0]) : 0,
      right = c ? (c[j] - v) / (c[0] - a[0]) : 0;
    if (!b) return right;
    if (!c) return left;
    return left * right <= 0 ? 0 : (2 * left * right) / (left + right);
  });
});
function section(y) {
  y = clamp(y, y0, y1);
  let i = 0;
  while (i < sections.length - 2 && sections[i + 1][0] < y) i++;
  const a = sections[i],
    b = sections[i + 1],
    h = b[0] - a[0],
    t = (y - a[0]) / h;
  return a.map(
    (v, k) =>
      v + (b[k] - v) * t * t * (3 - 2 * t) + h * t * (1 - t) * ((1 - t) * slope[i][k] - t * slope[i + 1][k]),
  );
}
const reach = (ratio, p) => Math.pow(Math.max(0, 1 - Math.pow(Math.min(1, Math.abs(ratio)), p)), 1 / p);
function endPoint(end, x, y, offset = 0) {
  const [, f, r, w, p, q] = section(y),
    mid = 0.14 * smooth(1.25, 1.575, y);
  const z = mid + (end === 1 ? r - mid : -f - mid) * reach(x / w, end === 1 ? q : p);
  return [x, y, z + end * offset];
}
function sidePoint(side, z, y, offset = 0): XYZ {
  const [, f, r, w, p, q] = section(y),
    mid = 0.14 * smooth(1.25, 1.575, y);
  const x = w * reach((z - mid) / (z > mid ? r - mid : f + mid), z > mid ? q : p);
  return [side * (x + offset), y, z];
}
function sheet(root, m, U, V, point, reverse = false) {
  const positions = [],
    faces = [];
  for (let j = 0; j <= V; j++)
    for (let i = 0; i <= U; i++) {
      positions.push(...point(i / U, j / V));
      const d = j * (U + 1) + i,
        a = d - U - 2,
        b = a + 1,
        c = d - 1;
      if (i && j) {
        if (reverse) faces.push(a, d, b, a, c, d);
        else faces.push(a, b, d, a, d, c);
      }
    }
  return mesh(root, geometry(positions, faces), m);
}
function line(parent, m, points, r, closed = false) {
  const path = new T.CatmullRomCurve3(
    points.map((p) => vec(...p)),
    closed,
  );
  return mesh(parent, new T.TubeGeometry(path, Math.max(20, points.length * 2), r, 8, closed), m);
}
const samples = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n));
function shell(car, paint) {
  const body = sheet(car, paint, 144, 140, (u, v) => {
    const y = y0 + (y1 - y0) * Math.sin(v * PI * 0.5);
    const [, f, r, w, p, q] = section(y),
      mid = 0.14 * smooth(1.25, 1.575, y);
    const a = TAU * u,
      s = Math.sin(a),
      c = Math.cos(a),
      n = c > 0 ? q : p;
    const scale = Math.pow(Math.pow(Math.abs(s), n) + Math.pow(Math.abs(c), n), -1 / n);
    const axis = (x) => x * scale;
    return [w * axis(s), y, mid + (c > 0 ? r - mid : f + mid) * axis(c)];
  });
  // Smooth the weld along the middle of the rear panel.
  const normal = body.geometry.attributes.normal;
  if (paint.map) {
    const position = body.geometry.attributes.position;
    const uv = new T.BufferAttribute(new Float32Array(position.count * 2), 2);
    for (let k = 0; k < position.count; k++) {
      const a = Math.atan2(position.getX(k), position.getZ(k)) / TAU;
      uv.setXY(k, a < 0 ? a + 1 : a, (position.getY(k) - y0) / (y1 - y0));
    }
    body.geometry.setAttribute('uv', uv);
  }
  for (let k = 0; k < normal.count; k += 145) {
    const n = vec()
      .fromBufferAttribute(normal, k)
      .add(vec().fromBufferAttribute(normal, k + 144))
      .normalize();
    normal.setXYZ(k, ...n.toArray());
    normal.setXYZ(k + 144, ...n.toArray());
  }
}

// Project a curved window and its rubber and metal surrounds onto the same
// continuous shell. The trim stays flush when seen from a grazing angle.
function pane(car, project, outline, { glass, seal, chrome, skin }) {
  const shape = new T.CatmullRomCurve3(
    outline.map(([x, y]) => vec(x, y, 0)),
    true,
  );
  const rim = shape.getSpacedPoints(88).slice(0, -1);
  // Unwrap the exact projected rim into the shell's cylindrical UVs. The
  // rear pane crosses the seam, so punch both halves of it in the same mask.
  if (skin) {
    const canvas = skin.map.image;
    const ctx = canvas.getContext('2d');
    ctx.globalCompositeOperation = 'destination-out';
    const points = rim.map((p) => {
      const [x, y, z] = project(p.x, p.y, 0);
      return [Math.atan2(x, z) / TAU, (y1 - y) / (y1 - y0)];
    });
    for (const offset of [0, 1]) {
      ctx.beginPath();
      for (const [u, v] of points) {
        const angle = u - Math.round(u - points[0][0]);
        ctx.lineTo((angle + offset) * canvas.width, v * canvas.height);
      }
      ctx.fill();
    }
  }
  const center = rim.reduce((a, b) => a.add(b), vec()).multiplyScalar(1 / rim.length);
  sheet(car, glass, rim.length, 15, (t, u) => {
    const p = center.clone().lerp(rim[Math.round(t * rim.length) % rim.length], u);
    return project(p.x, p.y, 0.009 + 0.009 * (1 - u * u));
  });
  line(
    car,
    seal,
    rim.map((p) => project(p.x, p.y, 0.011)),
    0.023,
    true,
  );
  line(
    car,
    chrome,
    rim.map((p) => project(p.x, p.y, 0.03)),
    0.006,
    true,
  );
}
function cabin(car, finishes) {
  const { chrome, seal, seam, paint } = finishes;
  pane(
    car,
    (x, y, d) => endPoint(1, x, y, d),
    [
      [-0.446, 1.126],
      [-0.395, 1.082],
      [-0.211, 1.063],
      [0, 1.06],
      [0.211, 1.063],
      [0.395, 1.082],
      [0.446, 1.126],
      [0.435, 1.245],
      [0.394, finishes.skin ? 1.36 : 1.316],
      [0.316, finishes.skin ? 1.413 : 1.348],
      [0, finishes.skin ? 1.446 : 1.37],
      [-0.316, finishes.skin ? 1.413 : 1.348],
      [-0.394, finishes.skin ? 1.36 : 1.316],
      [-0.435, 1.245],
    ],
    finishes,
  );
  pane(
    car,
    (x, y, d) => endPoint(-1, x, y, d),
    [
      [-0.533, 1.061],
      [-0.494, 1.024],
      [0, 1.034],
      [0.494, 1.024],
      [0.533, 1.061],
      [0.482, 1.328],
      [0.44, 1.366],
      [0, 1.385],
      [-0.44, 1.366],
      [-0.482, 1.328],
    ],
    finishes,
  );
  for (const s of [-1, 1]) {
    const side = (z, y, d) => sidePoint(s, z, y, d);
    pane(
      car,
      side,
      [
        [-0.675, 1.04],
        [-0.632, 1.007],
        [-0.348, 1.003],
        [0.083, 1.006],
        [0.119, 1.046],
        [0.115, 1.349],
        [0.053, 1.385],
        [-0.231, 1.381],
        [-0.456, 1.351],
        [-0.504, 1.315],
      ],
      finishes,
    );
    pane(
      car,
      side,
      [
        [0.218, 1.043],
        [0.254, 1.009],
        [0.704, 1.01],
        [1.007, 1.028],
        [1.044, 1.081],
        [0.939, 1.198],
        [0.747, 1.317],
        [0.544, 1.369],
        [0.276, 1.387],
        [0.223, 1.351],
      ],
      finishes,
    );
    const divider = samples(9, (t) => side(-0.407 + 0.036 * t, 1.007 + 0.346 * t, 0.026));
    line(car, seal, divider, 0.014);
    line(
      car,
      chrome,
      divider.map(([x, y, z]) => [x + 0.011 * s, y, z]),
      0.008,
    );
    const gutter = [
      [-0.785, 0.958],
      [-0.709, 1.104],
      [-0.548, 1.369],
      [-0.443, 1.406],
      [-0.041, 1.455],
      [0.292, 1.454],
      [0.653, 1.396],
      [0.91, 1.261],
      [1.116, 1.066],
      [1.201, 0.95],
    ];
    line(
      car,
      paint,
      gutter.map(([z, y]) => side(z, y, 0.008)),
      0.018,
    );
    line(
      car,
      chrome,
      gutter.map(([z, y]) => side(z, y, 0.021)),
      0.007,
    );
    const shut = [
      [-0.704, 0.32],
      [-0.741, 0.548],
      [-0.745, 0.929],
      [-0.707, 1.005],
      [-0.526, 1.339],
      [-0.452, 1.383],
      [-0.108, 1.423],
      [0.131, 1.423],
      [0.165, 1.378],
      [0.169, 0.969],
      [0.175, 0.51],
      [0.168, 0.347],
      [0.136, 0.306],
      [-0.225, 0.303],
      [-0.649, 0.303],
    ];
    const curve = new T.CatmullRomCurve3(
      shut.map(([z, y]) => vec(z, y, 0)),
      true,
    );
    line(
      car,
      seam,
      curve
        .getSpacedPoints(128)
        .slice(0, -1)
        .map(({ x, y }) => side(x, y, 0.002)),
      0.005,
      true,
    );
    line(
      car,
      chrome,
      samples(47, (t) => side(-1.13 + 2.466 * t, 0.904 + 0.021 * t, 0.009)),
      0.013,
    );
    box(car, finishes.tyre, s * 0.696, 0.253, 0.004, 0.222, 0.075, 1.594, 0.028);
    for (let i = 0; i < 4; i++)
      box(car, finishes.tyre, s * (0.687 + 0.027 * i), 0.291, 0, 0.013, 0.009, 1.554, 0.004);
    box(car, chrome, s * 0.804, 0.251, 0.004, 0.024, 0.038, 1.58, 0.01);
    for (const y of [0.438, 0.887]) box(car, chrome, ...side(-0.747, y, 0.01), 0.026, 0.078, 0.04, 0.009);
    ball(car, seal, ...side(0.065, 0.837, 0.003), 0.012, 0.031, 0.079);
    tube(
      car,
      chrome,
      [
        side(0.116, 0.837, 0.008),
        side(0.093, 0.841, 0.059),
        side(-0.017, 0.841, 0.057),
        side(-0.054, 0.835, 0.038),
      ],
      0.013,
    );
    ball(car, chrome, ...side(0.121, 0.838, 0.022), 0.024, 0.026, 0.023);
    tube(
      car,
      chrome,
      [side(-0.716, 0.945, 0.006), [0.759 * s, 1.034, -0.728], [0.868 * s, 1.112, -0.69]],
      0.014,
    );
    const mirror = group(car, s * 0.875, 1.133, -0.678);
    mirror.rotation.y = -s * 0.34;
    ball(mirror, chrome, 0, 0, 0, 0.082, 0.073, 0.034);
    ball(mirror, finishes.glass, 0, 0, 0.019, 0.074, 0.065, 0.019);
    const rest = finishes.skin ? 0.047 : 0;
    const wiper = [
      endPoint(-1, 0.44 * s, 1.002, 0.029),
      endPoint(-1, s * 0.275, 1.088 - rest, 0.04),
      endPoint(-1, s * 0.189, 1.1 - rest, 0.04),
    ];
    line(car, chrome, wiper, 0.008);
    line(
      car,
      seal,
      samples(9, (t) => endPoint(-1, s * (0.048 + t * 0.323), 1.094 + 0.018 * t - rest, 0.042)),
      0.012,
    );
  }
}

const wheelX = 0.686,
  axle = 1.192,
  radius = 0.323;
function fenders(car, { paint, seal, seam, chrome, amber, stop, white }) {
  for (const s of [-1, 1])
    for (const e of [-1, 1]) {
      const wheelZ = e * axle;
      // Each wing rolls in from the wheel opening to the body. Its outer end
      // extends to house the light and the inner end sweeps down into the step.
      function wing(u, v) {
        const a = u * PI,
          h = Math.sin(a),
          l = Math.cos(a),
          outer = e * l;
        const offset = (v * 1.02 - 0.04) * PI * 0.961;
        const x = 0.852 - 0.238 * (1 - Math.cos(offset)) - 0.066 * l * l;
        const rise = e < 0 ? 0.558 : 0.534;
        const y = 0.286 + 0.039 * outer + h * (0.403 + (rise - 0.403) * Math.sin(offset)) + 0.012 * h * h;
        const z =
          wheelZ + l * (0.398 + (0.26 + outer * 0.069) * Math.sin(offset)) + 0.05 * e * h * Math.sin(offset);
        return [s * x, y, z];
      }
      sheet(car, paint, 72, 28, wing, s < 0);
      line(
        car,
        paint,
        samples(60, (t) => wing(t, 0)),
        0.015,
      );
      line(
        car,
        seam,
        samples(60, (t) => wing(t, 0.532)),
        0.007,
      );
      sheet(
        car,
        seal,
        56,
        6,
        (t, v) => {
          const [x, y, z] = wing(t, 0);
          return [x - s * 0.242 * v, y - 0.028 * v, z];
        },
        s < 0,
      );
      const well = group(car, s * 0.614, 0.313, wheelZ);
      mesh(well, new T.CircleGeometry(0.381, 48, 0, PI), seal).rotation.y = (s * PI) / 2;
      if (e > 0) {
        const lamp = group(car, s * 0.653, 0.578, 1.808);
        lamp.rotation.set(-0.26, 0.12 * s, 0);
        ball(lamp, paint, 0, 0, -0.089, 0.117, 0.174, 0.161);
        ball(lamp, seal, 0, 0, 0.025, 0.101, 0.147, 0.049);
        ball(lamp, chrome, 0, 0, 0.044, 0.098, 0.141, 0.043);
        ball(lamp, stop, 0, -0.004, 0.062, 0.086, 0.126, 0.052);
        ball(lamp, amber, 0, 0.059, 0.083, 0.073, 0.052, 0.031);
        for (let j = -2; j <= 1; j++)
          box(lamp, stop, 0, 0.024 * j - 0.032, 0.105, 0.125, 0.004, 0.006, 0.002);
        for (const h of [-0.094, 0.088]) ball(lamp, chrome, 0, h, 0.106, 0.007);
      } else {
        const lamp = group(car, s * 0.638, 0.637, -1.852);
        lamp.rotation.set(-0.402, PI - s * 0.113, 0, 'YXZ');
        sheet(lamp, paint, 44, 9, (a, v) => {
          const r = 0.16 + 0.014 * Math.sin(PI * v);
          return [r * Math.sin(TAU * a), r * Math.cos(TAU * a), -0.198 * v + 0.014];
        });
        ring(lamp, seal, 0, 0, 0.015, 0.148, 0.024);
        ring(lamp, chrome, 0, 0, 0.036, 0.145, 0.022);
        ball(lamp, white, 0, 0, 0.034, 0.131, 0.133, 0.054, 32);
        for (let i = -5; i <= 5; i++) {
          const y = 0.121 * Math.sqrt(1 - (i / 6) ** 2);
          line(
            lamp,
            white,
            samples(12, (t) => {
              const yy = y * (2 * t - 1),
                xx = i * 0.021;
              return [xx, yy, 0.034 + 0.054 * Math.sqrt(1 - (yy * yy + xx * xx) / 0.018)];
            }),
            0.003,
          );
        }
        ball(car, chrome, s * 0.661, 0.859, -1.312, 0.057, 0.042, 0.132);
        ball(car, amber, s * 0.661, 0.87, -1.36, 0.05, 0.044, 0.099);
      }
    }
}

const registration = 'ekko666';

function covers(car, { chrome, seal, seam, paint }) {
  const plate = canvasMap(448, 122, (c, w, h) => {
    c.fillStyle = '#152a29';
    c.fillRect(0, 0, w, h);
    c.fillStyle = c.strokeStyle = '#fffadf';
    c.lineWidth = 6;
    c.strokeRect(6, 6, w - 12, h - 12);
    c.font = 'bold 96px Arial, sans-serif';
    c.textAlign = 'center';
    const metrics = c.measureText(registration);
    const baseline = (h + metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) / 2;
    c.fillText(registration, w / 2, baseline, w - 46);
  });
  const ink = mat(0xffffff, 0.52, 0.12, { map: plate });
  for (const e of [-1, 1]) {
    const top = e === 1 ? 0.908 : 0.964;
    const panel = (t, u, offset = 0) => {
      const y = 0.352 + (top - 0.352) * u,
        w = (e > 0 ? 0.345 : 0.309) + (e > 0 ? 0.094 : 0.204) * smooth(0, 1, u);
      const lift =
        0.012 + Math.pow(Math.max(0, 1 - t * t), 0.64) * Math.sin(PI * u) * (e > 0 ? 0.063 : 0.046);
      return endPoint(e, t * w, y, lift + offset);
    };
    sheet(car, paint, 42, 36, (t, u) => panel(t * 2 - 1, u), e < 0);
    for (const s of [-1, 1])
      line(
        car,
        seam,
        samples(35, (u) => panel(s, u)),
        0.006,
      );
    for (const u of [0, 1])
      line(
        car,
        seam,
        samples(34, (t) => panel(t * 2 - 1, u)),
        0.007,
      );
    if (e === 1) {
      // The cooling slots follow the compound curve below the back glass.
      for (const s of [-1, 1])
        for (let i = 0; i < 15; i++) {
          const x = s * (0.034 + i * 0.024);
          line(
            car,
            seal,
            samples(6, (u) => endPoint(e, x, 0.947 + 0.068 * u, 0.004)),
            0.007,
          );
        }
      for (const s of [-1, 1])
        for (let k = 0; k < 5; k++) {
          const u = 0.694 + 0.052 * k;
          line(
            car,
            seam,
            samples(16, (t) => panel(s * (0.111 + 0.605 * t), u, 0.006)),
            0.009,
          );
          line(
            car,
            paint,
            samples(16, (t) => panel(s * (0.11 + 0.611 * t), u + 0.016, 0.009)),
            0.007,
          );
        }
      const mount = group(car, 0, 0.584, 1.972);
      mount.rotation.x = -0.215;
      box(mount, seal, 0, 0, -0.014, 0.476, 0.147, 0.055, 0.012);
      mesh(mount, new T.PlaneGeometry(0.465, 0.132), ink, 0, 0, 0.017);
      ball(car, paint, 0, 0.693, 1.902, 0.192, 0.058, 0.079);
      ball(car, chrome, 0, 0.684, 1.945, 0.169, 0.021, 0.029);
      ball(car, chrome, 0, 0.445, 1.985, 0.032);
      tube(
        car,
        chrome,
        [
          [-0.078, 0.443, 1.999],
          [0, 0.446, 2.012],
          [0.078, 0.443, 1.999],
        ],
        0.012,
      );
    } else {
      line(
        car,
        chrome,
        samples(43, (t) => panel(0, 0.164 + 0.814 * t, 0.009)),
        0.012,
      );
      tube(
        car,
        chrome,
        [
          [0, 0.46, -1.947],
          [0, 0.52, -2.019],
          [0, 0.633, -1.918],
          [0, 0.663, -1.874],
        ],
        0.022,
      );
      // A simple circular enamel badge sits at the crown of the bonnet.
      const badge = group(car, ...panel(0, 0.933, 0.011));
      badge.rotation.x = 1.304;
      ring(badge, chrome, 0, 0, 0, 0.058, 0.009);
      ball(badge, seal, 0, 0, 0, 0.054, 0.054, 0.008);
      ring(badge, chrome, 0, 0, 0, 0.032, 0.005);
    }
    // Chrome bumpers curve back around the wings.
    const surround = [
      [-0.811, 0.337, 1.57],
      [-0.765, 0.328, 1.829],
      [-0.61, 0.324, 1.973],
      [-0.346, 0.324, 2.037],
      [0, 0.324, 2.061],
      [0.346, 0.324, 2.037],
      [0.61, 0.324, 1.973],
      [0.765, 0.328, 1.829],
      [0.811, 0.337, 1.57],
    ].map(([x, y, z]) => vec(x, y, e * z));
    const arc = new T.CatmullRomCurve3(surround);
    sheet(car, chrome, 84, 18, (t, u) => {
      const p = arc.getPoint(t),
        dir = arc.getTangent(t),
        a = u * TAU;
      return [
        p.x - 0.036 * dir.z * Math.cos(a),
        p.y + 0.058 * Math.sin(a),
        p.z + 0.036 * dir.x * Math.cos(a),
      ];
    });
    for (const s of [-1, 1]) {
      box(car, chrome, s * 0.416, 0.37, e * 2.025, 0.069, 0.234, 0.108, 0.03).rotation.x = 0.103 * e;
      box(car, seal, s * 0.416, 0.38, e * 2.077, 0.045, 0.19, 0.024, 0.012).rotation.x = 0.103 * e;
      rod(car, seal, [s * 0.42, 0.313, e * 1.73], [s * 0.42, 0.328, e * 2.021], 0.024);
      tube(
        car,
        chrome,
        [
          [s * 0.436, 0.435, e * 2.02],
          [s * 0.611, 0.449, e * 1.979],
          [s * 0.74, 0.429, e * 1.869],
          [s * 0.796, 0.344, e * 1.708],
        ],
        0.016,
      );
      if (e === 1) {
        rod(car, chrome, [s * 0.262, 0.205, 1.602], [s * 0.262, 0.205, 2.013], 0.034);
        ball(car, seal, s * 0.262, 0.205, 2.014, 0.028, 0.028, 0.005);
      }
    }
    if (e < 0) {
      const mount = group(car, 0, 0.32, -2.104);
      mount.rotation.y = PI;
      mesh(mount, new T.PlaneGeometry(0.442, 0.119), ink);
    }
  }
}

function wheels(car, { paint, chrome, seal, tyre, ivory }) {
  const out = [];
  for (const s of [-1, 1])
    for (const e of [-1, 1]) {
      const hub = group(car, s * wheelX, radius, e * axle) as T.Group & { rim: T.Group };
      hub.rotation.y = (PI * s) / 2;
      const wheel = group(hub);
      wheel.name = '白边轮胎与轮毂';
      hub.rim = wheel;
      out.push(hub);
      ring(wheel, tyre, 0, 0, 0, 0.235, 0.088, 64);
      cyl(wheel, tyre, 0, 0, 0, 0.266, 0.14, 0.266, 48).rotation.x = PI / 2;
      for (let j = 0; j < 54; j++) {
        const a = (j * TAU) / 54;
        box(wheel, tyre, Math.sin(a) * 0.316, Math.cos(a) * 0.316, 0, 0.024, 0.015, 0.104).rotation.z = -a;
      }
      ring(wheel, tyre, 0, 0, 0.066, 0.268, 0.013);
      ring(wheel, ivory, 0, 0, 0.076, 0.221, 0.019, 48);
      ring(wheel, chrome, 0, 0, 0.085, 0.188, 0.011, 48);
      cyl(wheel, paint, 0, 0, 0.08, 0.182, 0.019, 0.182, 48).rotation.x = PI / 2;
      ring(wheel, paint, 0, 0, 0.092, 0.132, 0.021);
      for (let j = 0; j < 10; j++) {
        const a = (j * TAU) / 10;
        ball(
          wheel,
          seal,
          Math.sin(a) * 0.158,
          Math.cos(a) * 0.158,
          0.091,
          0.026,
          0.01,
          0.004,
          12,
        ).rotation.z = -a;
      }
      ball(wheel, chrome, 0, 0, 0.098, 0.126, 0.126, 0.054, 36);
      ring(wheel, chrome, 0, 0, 0.106, 0.122, 0.008);
      ring(wheel, chrome, 0, 0, 0.151, 0.035, 0.004);
      shade(hub, 0, -0.29, 0, 0.77, 0.49, 0.94);
      batch(wheel);
      // All parts of a wheel share one planar projection. Offset it per corner.
      for (const { geometry } of wheel.children as T.Mesh[]) {
        const { position, uv } = geometry.attributes;
        for (let i = 0; i < position.count; i++)
          uv.setXY(i, position.getX(i) + s * 0.23, position.getY(i) + e * 0.36);
      }
    }
  return out;
}

// Low chrome rack on four roof pads, with a strapped leather travelling case.
function luggage(car, { chrome, seal, ivory }) {
  const wood = mat(0x9e5d30, 0.68),
    leather = mat(0xb45b28, 0.52),
    trim = mat(0x552312, 0.46),
    brass = mat(0xffcb74, 0.26, 0.65),
    hide = mat(0x813710, 0.56);
  for (const z of [-0.236, 0.487]) {
    for (const s of [-1, 1]) {
      const foot = sidePoint(s, z, 1.458, 0.005);
      ball(car, seal, ...foot, 0.052, 0.032, 0.066, 12);
      rod(car, chrome, foot, [s * 0.556, 1.64, z], 0.026, 0.019);
      rod(car, chrome, [s * 0.556, 1.63, z], [s * 0.585, 1.735, z], 0.013);
    }
    box(car, chrome, 0, 1.632, z, 1.19, 0.048, 0.045, 0.021);
  }
  for (let i = -3; i <= 3; i++) box(car, wood, i * 0.146, 1.664, 0.125, 0.104, 0.026, 0.856, 0.01);
  for (const s of [-1, 1]) {
    const x = s * 0.585;
    tube(
      car,
      chrome,
      [
        [x, 1.64, -0.322],
        [x, 1.733, -0.292],
        [x, 1.74, 0.121],
        [x, 1.733, 0.544],
        [x, 1.64, 0.572],
      ],
      0.016,
      20,
    );
    rod(car, chrome, [x, 1.641, -0.333], [x, 1.641, 0.583], 0.017);
  }
  const bag = group(car, 0, 1.682, 0.12);
  bag.userData.modelPart = '车顶行李箱';
  box(bag, leather, 0, 0.114, 0, 1.059, 0.221, 0.686, 0.052);
  box(bag, hide, 0, 0.219, 0, 1.065, 0.038, 0.692, 0.018);
  box(bag, leather, 0, 0.276, 0, 1.062, 0.111, 0.689, 0.047);
  for (const s of [-1, 1]) {
    const x = s * 0.314;
    box(bag, trim, x, 0.17, 0, 0.071, 0.34, 0.704, 0.016);
    for (const d of [-1, 1]) {
      rod(bag, wood, [x + d * 0.026, 0.34, -0.325], [x + d * 0.026, 0.34, 0.325], 0.0023);
      rod(bag, wood, [x + d * 0.026, 0.027, 0.352], [x + d * 0.026, 0.313, 0.352], 0.0023);
      for (const y of [0.046, 0.289]) {
        box(bag, trim, s * 0.479, y, d * 0.298, 0.113, 0.092, 0.105, 0.032);
        ball(bag, brass, s * 0.472, y, d * 0.351, 0.01, 0.01, 0.005, 10);
        ball(bag, brass, s * 0.534, y, d * 0.299, 0.005, 0.01, 0.01, 10);
      }
      box(bag, brass, s * 0.144, 0.161, d * 0.346, 0.065, 0.057, 0.024, 0.007);
    }
    for (const y of [0.128, 0.214]) box(bag, brass, x, y, 0.358, 0.098, 0.014, 0.018, 0.004);
    for (const d of [-1, 1]) box(bag, brass, x + d * 0.043, 0.172, 0.358, 0.014, 0.099, 0.018, 0.004);
    rod(bag, brass, [x, 0.135, 0.368], [x, 0.178, 0.368], 0.006);
    box(bag, brass, s * 0.19, 0.214, 0.351, 0.052, 0.087, 0.018, 0.007);
    box(bag, trim, s * 0.19, 0.203, 0.363, 0.027, 0.019, 0.008, 0.003);
  }
  tube(
    bag,
    trim,
    [
      [-0.144, 0.164, 0.36],
      [-0.124, 0.138, 0.408],
      [0, 0.127, 0.419],
      [0.124, 0.138, 0.408],
      [0.144, 0.164, 0.36],
    ],
    0.017,
    22,
  );
  // Vintage mountain decal, offset to leave the two dark straps visible.
  const badge = canvasMap(192, 192, (c) => {
    c.fillStyle = '#ffe9aa';
    c.fillRect(0, 0, 192, 192);
    c.beginPath();
    c.arc(96, 96, 86, 0, TAU);
    c.clip();
    c.fillStyle = '#65aba5';
    c.fillRect(0, 0, 192, 192);
    c.fillStyle = '#ffad3d';
    c.beginPath();
    c.arc(125, 62, 28, 0, TAU);
    c.fill();
    for (const [x, y, r, tint] of [
      [52, 64, 90, '#265859'],
      [135, 91, 76, '#193e3c'],
    ] as const) {
      c.fillStyle = tint;
      c.beginPath();
      c.moveTo(x - r, 183);
      c.lineTo(x, y);
      c.lineTo(x + r, 183);
      c.fill();
      c.fillStyle = '#fff4dd';
      c.beginPath();
      c.moveTo(x - 20, y + 25);
      c.lineTo(x, y);
      c.lineTo(x + 20, y + 25);
      c.fill();
    }
    c.fillStyle = '#fff4dd';
    c.fillRect(28, 141, 136, 5);
  });
  const stamp = mesh(
    bag,
    new T.CircleGeometry(0.109, 32),
    mat(0xffffff, 0.78, 0, { map: badge }),
    -0.102,
    0.332,
    -0.046,
    false,
  );
  stamp.rotation.set(-PI / 2, 0, 0.26);
  const ticket = group(bag, 0.137, 0.333, 0.09);
  ticket.rotation.y = -0.36;
  box(ticket, ivory, 0, 0, 0, 0.128, 0.002, 0.078);
  for (const z of [-0.019, 0.007, 0.02]) box(ticket, hide, 0, 0.0015, z, 0.093, 0.001, 0.006);
}

export function beetle(scene: T.Scene, mudMap: T.Texture, environment: GlazingOptions = {}) {
  const car = group(scene) as T.Group & {
    reflect: (renderer: T.WebGLRenderer, dt: number) => void;
    surroundings: T.IUniform;
    setDirt: (amount: number) => void;
    updateSnow: () => void;
    motion: (distance?: number, steer?: number, brake?: boolean, lights?: number) => void;
    wheelOffset: T.Vector2;
    contacts: { side: number; front: boolean; x: number; y: number; z: number }[];
    tyreRadius: number;
    park: (x: number, z: number, yaw: number, ground: (x: number, z: number) => number) => void;
  };
  car.name = 'Acorn ' + registration;
  const both = { side: T.DoubleSide };
  const { material: glass, reflect } = glazing(scene, car, environment),
    paint = mat(0xffc704, 0.275, 0.18, both);
  const materials = {
    glass,
    paint,
    skin: environment.cabin ? paint.clone() : null,
    chrome: mat(0xe4e5ea, 0.146, 0.92, both),
    seam: mat(0x694413, 0.57),
    seal: mat(0x171712, 0.72, 0, both),
    tyre: mat(0x211f1c, 0.915),
    ivory: mat(0xf4e4bd, 0.69),
    amber: mat(0xff720a, 0.26, 0.26, { emissive: 0xff4700, emissiveIntensity: 0.24 }),
    stop: mat(0xdb0c03, 0.185, 0.32, { emissive: 0xee0201, emissiveIntensity: 0.21 }),
    white: mat(0xfbf3d2, 0.158, 0.38, { emissive: 0xffecaa, emissiveIntensity: 0.45 }),
  };
  car.reflect = reflect;
  car.surroundings = glass.uniforms.surroundings;
  const wheelMaterials = {} as Record<'paint' | 'chrome' | 'tyre' | 'seal' | 'ivory', T.MeshStandardMaterial>;
  for (const key of ['paint', 'chrome', 'tyre', 'seal', 'ivory'])
    wheelMaterials[key] = materials[key].clone();
  car.setDirt = roadDirt(materials, wheelMaterials, mudMap, axle, radius);

  const assembly = (name) => {
    const part = group(car);
    part.userData.modelPart = name;
    return part;
  };
  if (materials.skin) {
    materials.skin.map = canvasMap(2048, 512, (ctx, w, h) => {
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, w, h);
    });
    materials.skin.alphaTest = 0.5;
  }
  shell(assembly('车身外壳'), materials.skin ?? paint);
  box(car, materials.seal, 0, 0.226, 0, 1.17, 0.075, 3.32, 0.036);
  cabin(assembly('车厢与车窗'), materials);
  fenders(assembly('翼子板与车灯'), materials);
  covers(assembly('引擎盖与饰条'), materials);
  luggage(car, materials);
  shade(car, 0, 0.034, 0, 2.42, 4.9, 0.9);
  shade(car, 0, 0.051, 0, 2.02, 4.22, 0.83);
  batch(car);
  if (environment.cabin) {
    glass.transparent = true;
    glass.depthWrite = false;
    glass.forceSinglePass = true;
    car.traverse((o) => {
      if ('material' in o && o.material === glass) o.castShadow = false;
    });
  }
  car.updateSnow = luggageSnow(car);
  const suspension = wheels(car, wheelMaterials);
  car.motion = (distance = 0, steer = 0, brake = false, lights = 0) => {
    for (const hub of suspension) {
      const side = Math.sign(hub.position.x);
      hub.rotation.y = (side * PI) / 2 + (hub.position.z < 0 ? steer : 0);
      hub.rim.rotation.z = (-side * distance) / (radius * car.scale.x);
    }
    materials.stop.emissiveIntensity = brake ? 1.55 + lights : 0.21 + lights * 0.74;
    materials.white.emissiveIntensity = 0.45 + lights * 3;
  };
  car.wheelOffset = new T.Vector2();
  car.contacts = suspension.map((hub) => ({
    side: Math.sign(hub.position.x),
    front: hub.position.z < 0,
    x: 0,
    y: 0,
    z: 0,
  }));
  // Fit the sprung body to the average road plane. The wheels retain independent travel.
  car.park = (x, z, yaw, ground) => {
    const scale = 0.726;
    const s = Math.sin(yaw),
      c = Math.cos(yaw);
    const contacts = suspension.map(({ position: p }, i) => {
      const X = x + scale * (c * p.x + s * p.z),
        Z = z + scale * (c * p.z - s * p.x);
      car.contacts[i].x = X;
      car.contacts[i].z = Z;
      let y = ground(X, Z);
      for (const d of [-0.09, 0.09]) y = Math.max(y, ground(X + d * s, Z + d * c) - 0.018);
      car.contacts[i].y = y;
      return y - 0.019;
    });
    const mean = contacts.reduce((a, b) => a + b) / 4;
    const pitch = (contacts[0] - contacts[1] + contacts[2] - contacts[3]) / (4 * axle * scale);
    const roll = (contacts[2] + contacts[3] - contacts[0] - contacts[1]) / (4 * wheelX * scale);
    car.wheelOffset.set(wheelX * scale, axle * scale);
    car.tyreRadius = radius * scale;
    car.position.set(x, mean, z);
    car.scale.setScalar(scale);
    car.rotation.set(pitch, yaw, roll, 'YXZ');
    suspension.forEach(({ position: p }, i) => {
      p.y = radius + (contacts[i] - mean) / scale + pitch * p.z - roll * p.x;
    });
  };
  return car;
}
