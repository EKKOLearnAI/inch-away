import { skyUniforms } from '../../shared/sky.ts';
import * as T from 'three';
import { vec, col, TAU, smooth } from '../../shared/lib.ts';
import { Surface } from './sculpt.ts';

const { cos, sin, pow, exp } = Math;
const ivory = col(0xffe4c2),
  blush = col(0xffb8b0),
  ice = col(0x66a6ce),
  mauve = col(0xbf95d5);

// Thin nacre plates change hue as the reflected sky moves across the
// surface. The boundaries of the plates stay put, including on the spiral.
export function nacre(grain) {
  const mat = new T.MeshStandardMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    roughness: 0.178,
    metalness: 0.34,
  });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      shellGrain: { value: grain },
      solarDir: skyUniforms.solarDir,
      directSun: skyUniforms.directSun,
      atmosphere: skyUniforms.atmosphere,
    });
    shader.vertexShader =
      'varying vec3 layer;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nlayer=position;');
    shader.fragmentShader =
      'uniform sampler2D shellGrain; uniform vec3 solarDir; uniform float directSun; uniform vec4 atmosphere; varying vec3 layer;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      vec3 V=normalize(vViewPosition);
      vec3 R=inverseTransformDirection(reflect(-V,normal),viewMatrix);
      float ndv=clamp(abs(dot(normal,V)),0.,1.);
      vec2 st=layer.xy+vec2(.37,-.71)*layer.z;
      vec4 scale=texture2D(shellGrain,st*vec2(.083,.157));
      vec4 flake=texture2D(shellGrain,st*vec2(.265,.531)+scale.ab*.24);
      float thickness=scale.a*13.+scale.b*9.+flake.b*4.2;
      float a=7.4*ndv+2.7*R.y+thickness;
      vec3 opal=.5+.5*cos(a+vec3(.05,2.1,4.22));
      float edge=pow(1.-ndv,2.54);
      float plates=smoothstep(.59,.732,scale.b+.51*(flake.a-.48)+.144*(flake.g-.5));
      float daylight=1.-.72*atmosphere.x-.45*atmosphere.z;
      float sky=smoothstep(-.15,.42,R.y+.085*scale.x);
      float band=1.-smoothstep(.01,.19,abs(R.y+.16*R.x-.239-.092*scale.a));
      float sparkle=pow(max(0.,dot(R,normalize(vec3(-.58,.69,.44)))),54.);
      float sun=pow(max(0.,dot(R,solarDir)),128.)*directSun;
      vec3 reflected=mix(vec3(.98,.514,.268),vec3(.21,.57,.95),sky);
      float polished=.35+.33*edge+.55*plates;
      float glint=(.067*band+.26*pow(band,12.))*(.32+.68*scale.a);
      vec3 glints=vec3(1.,.85,.67)*(sun*4.1+sparkle*2.8+glint);
      vec3 film=pow(opal,vec3(1.35))*(.071+.33*plates+.061*edge);
      float pigment=smoothstep(.036,.52,diffuseColor.r+diffuseColor.g);
      float deep=smoothstep(.83,2.14,length(layer));
      float cool=smoothstep(.35,.82,R.y)*deep;
      outgoingLight=outgoingLight*(.74+.105*opal)*mix(vec3(1.),vec3(.65,.81,1.),cool)+daylight*(.13+.87*pigment)*(
        film*polished*(.23+.77*deep)+reflected*(.027+.085*edge)+glints+vec3(.94,.74,.62)*edge*.104);
      #include <opaque_fragment>`,
      );
  };
  return mat;
}

export function moonShell() {
  const g = new Surface(),
    turns = 3.05,
    radius = 0.656,
    origin = vec(0, 0, 0.55);
  g.grid(140, 24, (t, u) => {
    const a = (t - 1) * turns * TAU,
      b = u * TAU,
      r = radius * exp(0.173 * a);
    const lip = 0.56 + 0.026 * cos(5 * b + 0.58 * a) + 0.013 * cos(19 * b + 0.9 * a);
    const p = r * (1 + lip * cos(b)) * (1 + 0.008 * sin(12 * a + b));
    const point = vec(-p * cos(a), p * sin(a), r * (0.76 * sin(b) - 0.815)).add(origin);
    const dye = ivory
      .clone()
      .lerp(ice, 0.32 + 0.25 * sin(3 * b - 0.5 * a))
      .lerp(blush, 0.18 + 0.17 * cos(2 * a + b));
    return [
      point,
      dye,
      (0.69 + 0.26 * sin(b) + 0.085 * cos(a * 8 + b * 2)) * (0.78 + 0.22 * smooth(0, 0.9, t)),
    ];
  });
  g.oval(vec(0, 0, -0.135), [0.72, 0.71, 0.34], 0xfdd8ad, 20);
  return g.finish();
}

// The conch starts at the apex and grows clockwise, with the smaller
// whorls standing proud of the older suture. The last ring of this spiral
// also forms the first ring of the flared mantle over the road.
const turns = 3.82;
function whorl(a, b): [T.Vector3, T.Color, number] {
  const r = 2.88 * exp(0.135 * a),
    side = cos(b),
    front = sin(b);
  const ripple = cos(5 * b - 0.53 * a) + 0.38 * cos(11 * b - 0.8 * a);
  const rib = pow(0.5 + 0.5 * cos(10 * a + 0.57 * front), 4);
  const flare = smooth(-5.2, -0.44, a);
  const lip = 0.45 + 0.014 * ripple + flare * 0.072 * rib * pow(Math.max(0, side), 5);
  const p = r * (1 + lip * side);
  const pos = vec(-5.12 - p * cos(a), 2.27 + p * sin(a), 3.59 + r * (0.624 * front - 0.97 + 0.014 * ripple));
  const color = col(0xffd4b0)
    .lerp(ice, 0.41 + 0.22 * cos(2 * b + 0.68 * a))
    .lerp(mauve, 0.16 + 0.13 * sin(3 * b - a))
    .lerp(blush, 0.47 * flare * rib);
  return [
    pos,
    color,
    (0.08 + 0.81 * smooth(0.4, 0.98, front) + 0.049 * ripple) * (0.65 + 0.35 * smooth(-24, -13, a)),
  ];
}

export function archShell() {
  const g = new Surface();
  g.grid(386, 96, (t, u) => whorl((t - 1) * turns * TAU, u * TAU));
  g.oval(vec(-5.55, 2.28, -0.36), [2.87, 2.5, 1.91], 0xe7b59e, 44);

  // Two independent curves keep the heavy left shoulder high and offset
  // the opening to the right. The lower rail rolls into a smooth ivory lip.
  const rail = (points) => new T.CatmullRomCurve3(points.map(([x, y, z]) => vec(x, y, z)));
  const back = rail([
    [-9.3, 2.27, 0.84],
    [-9.34, 6.14, 0.62],
    [-7.22, 9.52, 0.28],
    [-3.74, 11.28, 0.04],
    [-0.14, 11.83, -0.07],
    [3.3, 11.37, 0.07],
    [6.06, 10.16, 0.03],
    [8.05, 7.52, -0.12],
    [8.59, 3.55, -0.44],
    [8.43, -1.35, -0.63],
  ]);
  const mouth = rail([
    [-6.69, 2.27, 0.84],
    [-4.38, 3.64, 0.61],
    [-2.32, 3.94, 0.32],
    [-1.64, 5.53, 0.33],
    [0.13, 6.82, 0.56],
    [2.32, 7.23, 0.56],
    [4.44, 6.69, 0.4],
    [5.65, 5.19, 0.14],
    [5.75, 2.81, -0.31],
    [5.63, -1.35, -0.63],
  ]);
  // Stagger the rounded, swept spines along the shoulder and down its
  // front face. Each spine grows out of the same surface as its saddle.
  const horns = [
    [0.078, 0.13, 0.031, 0.61, 1.14],
    [0.173, -0.093, 0.041, 0.71, 1.53],
    [0.286, 0.21, 0.046, 0.67, 1.84],
    [0.397, 0.055, 0.052, 0.82, 2.12],
    [0.556, 0.122, 0.054, 0.76, 1.51],
    [0.68, -0.046, 0.035, 0.66, 1.54],
    [0.78, 0.165, 0.043, 0.72, 1.02],
    [0.893, 0.063, 0.038, 0.68, 0.63],
    [0.17, 1.18, 0.043, 0.56, 0.69],
    [0.303, 0.992, 0.047, 0.628, 0.96],
    [0.466, 1.095, 0.054, 0.612, 1.14],
    [0.637, 1.28, 0.054, 0.55, 0.79],
    [0.761, 1.081, 0.045, 0.64, 0.63],
  ];
  const n = 384;
  const stations = Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n,
      outer = back.getPoint(t),
      inner = mouth.getPoint(t);
    return {
      outer,
      inner,
      axis: outer.clone().sub(inner).normalize(),
      spines: horns.filter((h) => Math.abs(h[0] - t) < h[2] * 2.3),
    };
  });
  g.grid(n, 128, (t, u) => {
    const { outer, inner, axis, spines } = stations[Math.round(t * n)];
    const b = u * TAU,
      side = cos(b),
      front = sin(b);
    const swell = smooth(0, 0.19, t),
      tail = smooth(0.43, 0.99, t);
    const belly = smooth(0.05, -0.78, side);
    const point = inner.clone().lerp(outer, 0.5 + 0.5 * side);
    const ridge = b * 5.0 + t * 14.5 + 0.44 * sin(t * 12 + b);
    const fold = TAU * (t * 6.2 - 0.66 * front + 0.143 * cos(b * 2 + t * 7) + 0.21 * sin(6 * t));
    const note = pow(0.5 + 0.5 * cos(fold), 8) * smooth(-0.6, 0.14, side) * swell;
    const seam = pow(0.5 + 0.5 * cos(ridge), 9);
    const flute = pow(0.5 + 0.5 * cos(b * 23 + 0.41 * sin(t * 12)), 2);
    const roll = exp(-(((side + 0.7) / 0.15) ** 2));
    let tip = 0;
    for (const [h, k, w, q, r] of spines) {
      const da = ((b - k + Math.PI * 3) % TAU) - Math.PI;
      const dist = ((t - h - 0.029 * da) / w) ** 2 + (da / q) ** 2;
      tip += r * (0.54 * exp(-4.68 * dist) + 0.46 * exp(-1.61 * dist));
    }
    const relief =
      0.128 * sin(ridge) -
      0.094 * seam +
      0.049 * sin(2.46 * ridge + 0.3 * sin(t * 17)) -
      0.232 * note +
      0.133 * sin(fold);
    const outside = (1 - belly) * swell;
    const extension = tip + outside * relief + belly * (0.074 * flute + 0.197 * roll);
    point.addScaledVector(axis, side * extension);
    point.z +=
      front * (1.91 + 1.17 * swell - 1.46 * tail + extension + 0.56 * roll + 0.076 * sin(7 * b + 6 * t));
    point.x += tip * (t - 0.54) * 0.54;
    point.y += tip * 0.125;
    const dye = col(0x548bac)
      .lerp(mauve, 0.33 + 0.24 * sin(2 * b + 7 * t))
      .lerp(ivory, 0.082 + 0.74 * belly + 0.074 * sin(2.54 * ridge))
      .lerp(blush, 0.92 * smooth(0.08, 1.36, tip));
    const value =
      (0.84 +
        outside * (0.114 * sin(ridge) - 0.284 * seam - 0.384 * note) +
        belly * (0.24 * flute + 0.21 * roll) +
        0.1 * tip +
        0.014 * cos(b * 91 + t * 14)) *
      (0.62 + 0.38 * smooth(0.28, 2.1, point.y));
    const join = smooth(0, 0.114, t);
    if (join < 1) {
      const [end, color, light] = whorl(0, b);
      end.y += (2.88 + 1.296 * side) * t * 9.4;
      end.x -= 3.58 * t;
      return [end.lerp(point, join), color.lerp(dye, join), light + (value - light) * join];
    }
    return [point, dye, value];
  });
  return g.finish();
}
export function scallop(small = false) {
  const g = new Surface();
  // Two valves with a scalloped edge, raised flutes and fine concentric lines.
  for (const sign of [-1, 1])
    g.grid(
      small ? 10 : 36,
      small ? 56 : 112,
      (v, u) => {
        const a = (u - 0.5) * 2.53,
          fold = 0.5 + 0.5 * cos(14 * TAU * u),
          r = v * (0.97 + 0.032 * fold);
        const thickness =
          pow(Math.max(0.001, sin(v * Math.PI)), 0.68) *
          (0.27 + 0.065 * fold) *
          (0.52 + 0.48 * sin(u * Math.PI));
        const tint = ivory
          .clone()
          .lerp(blush, 0.25 + 0.23 * cos(13 * u + 2 * v))
          .lerp(mauve, 0.19 * v);
        return [
          vec(r * sin(a), r * cos(a), sign * thickness),
          tint,
          (0.73 + 0.28 * fold + 0.035 * sin(v * 143)) * (0.69 + 0.31 * v),
        ];
      },
      false,
    );
  return g.finish();
}

export function seaStar(small = false) {
  const g = new Surface();
  const core = col(0xf57c9c),
    tip = col(0xffbec1);
  // Map a continuous, plump star surface around a central disk. Round
  // granules follow each arm and taper down with it.
  const radius = (a) => 0.235 + 0.765 * pow(0.185 / (1.185 - cos(5 * a)), 0.5);
  function site(a, v, side = 1) {
    const r = radius(a) * v,
      wave = a + 0.093 * sin(3 * a + 1.15) * r * r;
    const z = 0.196 * Math.sqrt(Math.max(0, 1 - v * v)) * (1 - 0.27 * v) + 0.025 * cos(5 * a) * v * (1 - v);
    return vec(sin(wave) * r, cos(wave) * r, side * z + 0.044 * sin(3 * a) * v * v);
  }
  g.grid(small ? 12 : 40, small ? 70 : 220, (t, u) => {
    const a = u * TAU,
      v = sin(Math.PI * t);
    return [
      site(a, v, t > 0.5 ? -1 : 1),
      core.clone().lerp(tip, v * 0.89),
      0.92 + 0.078 * cos(v * 36) + 0.03 * cos(a * 75),
    ];
  });
  if (!small)
    for (let arm = 0; arm < 5; arm++) {
      const a = (arm * TAU) / 5;
      for (let i = 0; i < 8; i++) {
        const v = 0.15 + 0.11 * i,
          r = 0.055 - 0.003 * i;
        g.oval(site(a, v), [r, r, r], i % 2 ? 0xff91ad : 0xffa2b6, 10);
        for (const sign of [-1, 1]) {
          const angle = a + sign * (0.044 + 0.28 * (1 - v) ** 2);
          const bead = site(angle, Math.min(0.965, (v * radius(a)) / radius(angle)));
          g.oval(bead, [0.016, 0.016, 0.016], 0xffe0c8, 6);
        }
      }
    }
  g.oval(vec(0, 0, 0.18), [0.094, 0.094, 0.08], 0xffadac, 14);
  return g.finish();
}
