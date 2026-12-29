import * as T from 'three';
import { col, geometry, mat, TAU } from '../../shared/lib.ts';
import { outdoorMaterial } from '../../shared/outdoor.ts';

// Profile coordinates run from the soil, up the stipe and under the rim,
// then over the pileus. The same underside anchors the gill blades.
// [radius, elevation, surface colour, part: stem 0, underside 1, cap 2]
function parasol(type, detail, red = false) {
  const seed = type * 1.365;
  const flat = type === 1 ? 1 : type === 2 ? -0.56 : 0;
  const rim = red ? 0xffbc71 : 0xcad8bc;
  const crown = red ? 0xab270d : [0x9bbeb7, 0xb9c7b6, 0x73adab][type];
  const rows = [
    [0.089, -0.19, 0x735235, 0],
    [0.087, 0.019, 0x956847, 0],
    [0.069, 0.079, 0xc0976d, 0],
    [0.043, 0.23, 0xc9ab83, 0],
    [0.034, 0.42, 0xd8bb8b, 0],
    [0.035, 0.56, 0xe0bd8f, 0],
    [0.041, 0.627, 0x9a6b42, 0],
    [0.052, 0.671, 0x9b5b33, 1],
    [0.098, 0.711, 0xa9653d, 1],
    [0.161, 0.73, 0xc08158, 1],
    [0.237, 0.745, 0xab7454, 1],
    [0.308, 0.75, 0xae8663, 1],
    [0.368, 0.754, 0xc69d74, 1],
    [0.396, 0.758, 0xead0a4, 1],
    [0.409, 0.768, 0xffe5bf, 1],
    [0.415, 0.785, rim, 2],
    [0.416, 0.807, rim, 2],
    [0.408, 0.832, crown, 2],
    [0.391, 0.864, crown, 2],
    [0.338, 0.909, crown, 2],
    [0.262, 0.956, crown, 2],
    [0.172, 0.986, red ? 0xea6128 : 0x9ac6bc, 2],
    [0.098, 1.01, red ? 0xff9459 : 0xb9d4bf, 2],
    [0.031, 1.021, rim, 2],
    [0, 1.023, rim, 2],
  ];
  const vertices = [],
    faces = [],
    colors = [],
    uv = [],
    part = [];
  const paint = rows.map((row) => col(row[2]));
  const stipe = type === 1 ? -0.074 : type === 2 ? 0.039 : 0.064;
  const angle = (a, r) => a + 0.042 * Math.sin(5 * a + seed) * r + 0.092 * r;
  function point(a, j, hang = 0, offset = 0) {
    const [rad, y] = rows[j];
    const t = rad / 0.415;
    a = angle(a, t) + offset;
    const wave =
      0.53 * Math.sin(3 * a + seed) +
      0.32 * Math.sin(5 * a + 2.24) +
      0.29 * Math.sin(9 * a - seed) +
      0.14 * Math.sin(16 * a + 0.16);
    const flute = 0.5 + 0.5 * Math.cos(37 * a + seed + 0.75 * Math.sin(7 * a) + 0.14 * j);
    const petal = 0.31 * Math.sin(a * 20 + 1.7) + 0.18 * Math.sin(38 * a - seed);
    const tilt = 0.099 * Math.sin(a + seed) + 0.062 * Math.cos(2 * a + seed) + wave * 0.089;
    const torn = 0.63 * Math.pow(0.5 + 0.5 * Math.sin(7 * a + seed), 12) * Math.pow(t, 7);
    const r = rad * (1 + 0.069 * wave + 0.038 * Math.cos(2 * a) + 0.017 * flute - 0.084 * torn);
    const fold = j >= 7 ? rad * (tilt + 0.027 * petal + 0.014 * flute - 0.065 * torn) : 0.0017 * wave;
    const level = y + fold - hang + flat * (j >= 7 ? 0.025 * t - 0.04 * Math.max(0, (y - 0.813) * 5) : 0);
    const bend = stipe * Math.sin(3.2 * Math.min(y, 0.68)) + 0.043 * type * y;
    vertices.push(
      bend + r * Math.cos(a),
      level,
      0.04 * Math.sin(4.71 * Math.min(y, 0.68) + seed) + r * Math.sin(a) * 0.945,
    );
    uv.push(a / TAU, j / 24);
  }
  const sides = detail ? 156 : red ? 18 : 39;
  for (let j = 0; j < rows.length; j++) {
    for (let i = 0; i <= sides; i++) {
      const a = (i * TAU) / sides,
        k = vertices.length / 3;
      point(a, j);
      const v = paint[j],
        b = 0.94 + 0.059 * Math.sin(11 * a + seed) + 0.039 * Math.cos(21 * a + 1.52);
      colors.push(v.r * b, v.g * b, v.b * b);
      part.push(rows[j][3]);
      if (i && j) faces.push(k - sides - 2, k - 1, k, k - sides - 2, k, k - sides - 1);
    }
  }
  if (detail) {
    // Each lamella is a separate curved fold with a thin, light edge.
    // Shorter lamellulae fill the gaps towards the outer margin.
    const blades = 126 + type * 6;
    for (let i = 0; i < blades; i++) {
      const a = ((i + 0.14 * Math.sin(7.1 * i)) * TAU) / blades;
      const start = i % 3 === 0 ? 6 : i % 3 === 1 ? 8 : 9 + (i % 2);
      const depth = 0.039 + 0.009 * Math.sin(i * 3.91) + 0.009 * Math.sin(i * 7.63);
      for (let j = start; j <= 14; j++) {
        const band = (j - start) / (14 - start);
        const breadth = 0.019 - 0.011 * band;
        const arc = Math.sin(band * Math.PI) ** 0.75;
        const dip = 0.002 + depth * arc;
        const phi = a + 0.015 * Math.sin(4.7 * band + 3 * a) + 0.007 * Math.cos(band * 4 + i * 0.71);
        const k = part.length;
        for (let v = 0; v < 4; v++) {
          const lip = v === 1 || v === 2;
          const offset = (v < 2 ? -1 : 1) * breadth * (lip ? 0.16 : 1);
          point(phi, j, lip ? dip : -0.003, offset);
          const b = (lip ? 1 : 0.32) * (0.88 + 0.12 * Math.cos(9.6 * i));
          colors.push(b * (0.83 + 0.07 * band), b * (0.404 + 0.253 * band), b * (0.193 + 0.21 * band));
          part.push(1);
          if (j > start && v) {
            const l = k + v;
            faces.push(l - 5, l - 4, l, l - 5, l, l - 1);
          }
        }
      }
    }
  }
  const shape = geometry(vertices, faces, colors, uv);
  shape.setAttribute('organ', new T.Float32BufferAttribute(part, 1));
  // Close the seam without interpolating angular texture coordinates across it.
  const nor = shape.attributes.normal;
  for (let j = 0; j < rows.length; j++) {
    const i = j * (sides + 1),
      k = i + sides;
    const sum = new T.Vector3()
      .fromBufferAttribute(nor, i)
      .add(new T.Vector3().fromBufferAttribute(nor, k))
      .normalize();
    nor.setXYZ(i, ...sum.toArray());
    nor.setXYZ(k, ...sum.toArray());
  }
  return shape;
}

function cuticle() {
  const material = mat(0xffffff, 0.36, 0, { vertexColors: true, side: T.DoubleSide });
  material.onBeforeCompile = (s) => {
    s.vertexShader =
      'attribute float organ; varying vec4 tissue;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      tissue=vec4(uv,organ,fract(dot(instanceMatrix[3].xyz,vec3(.617,.417,.33))));
    `,
      );
    s.fragmentShader =
      'varying vec4 tissue;\n' +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      float a=tissue.x*6.283185, h=tissue.y;
      vec2 disk=vec2(cos(a),sin(a))*(1.-h);
      float rind=smoothstep(1.,2.,tissue.z);
      float under=(1.-rind)*smoothstep(.25,.9,tissue.z);
      float shift=21.*tissue.w;
      float warp=patchNoise(disk*23.+shift);
      float marbling=patchNoise(disk*55.+warp*2.7+shift);
      float stria=patchNoise(vec2(tissue.x*177.+warp*5.,h*7.+shift));
      float hair=patchNoise(vec2(tissue.x*361.-5.*marbling,h*23.));
      float vein=.78+.21*stria+.16*hair;
      float pores=patchNoise(disk*390.+shift);
      float bloom=smoothstep(.715,.89,pores*.6+marbling*.4);
      float spots=smoothstep(.76,.91,marbling*.39+.26*warp+.35*pores);
      vec3 pigment=diffuseColor.rgb;
      float edge=1.-smoothstep(.624,.724,h+.036*marbling-.047*stria);
      pigment=mix(pigment,vec3(.63,.65,.41),.43*edge);
      pigment*=mix(vec3(.86,1.,.98),vec3(.85,.92,.68),tissue.w);
      pigment*=.58+.49*marbling+.29*warp+.14*pores;
      pigment+=vec3(.41,.38,.25)*(bloom*.34+spots*.8);
      diffuseColor.rgb=mix(diffuseColor.rgb*vein,pigment,rind);
      diffuseColor.rgb*=.86+.21*stria+.13*(hair-.5);
    `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
      #include <roughnessmap_fragment>
      roughnessFactor=mix(.81,.173+.17*marbling+.083*pores,rind);
    `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
      #include <normal_fragment_maps>
      vec3 fiber=vec3(cos(a),0.,-sin(a))*(stria-.5);
      normal=normalize(normal+mat3(viewMatrix)*(fiber*.113+rind*(pores-.5)*vec3(.059,.03,.065)));
    `,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `
      #include <emissivemap_fragment>
      float grazing=pow(max(0.,1.-abs(dot(normalize(vViewPosition),normal))),3.);
      totalEmissiveRadiance+=diffuseColor.rgb*(.016+.098*grazing+.078*under);
      totalEmissiveRadiance+=rind*vec3(.036,.067,.055)*grazing;
    `,
        );
  };
  outdoorMaterial(material);
  return material;
}

export function fungi() {
  const skin = cuticle();
  const types: {near: T.BufferGeometry; far: T.BufferGeometry; outline?: T.BufferAttribute}[] = [0, 1, 2].map((i) => ({ near: parasol(i, true), far: parasol(i, false) }));
  // Four fine rim spans per distant span. The underside folds recede
  // into their host before switching to the identical unpleated contour.
  for (const type of types) {
    const { near, far } = type;
    const base = far.attributes.position;
    const stride = base.count / 25,
      fine = 4 * (stride - 1) + 1;
    type.outline = new T.Uint16BufferAttribute(
      far.index.array.map((i) => Math.floor(i / stride) * fine + (i % stride) * 4),
      1,
    );
    far.setAttribute('distant', base);
    const shell = near.attributes.position.clone();
    const a = new T.Vector3(),
      b = new T.Vector3();
    for (let i = 0; i < shell.count; i++) {
      if (i < 25 * fine) {
        const u = (i % fine) * 0.25,
          index = stride * Math.floor(i / fine) + Math.floor(u);
        a.fromBufferAttribute(base, index);
        if (u % 1) a.lerp(b.fromBufferAttribute(base, index + 1), u % 1);
      } else {
        a.fromBufferAttribute(shell, i);
        a.y += 0.062;
      }
      shell.setXYZ(i, a.x, a.y, a.z);
    }
    near.setAttribute('distant', shell);
  }
  return { skin, types, red: parasol(1, false, true), redSkin: cuticle() };
}
