import * as T from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { col, geometry, mat, smooth, vec, TAU } from '../../shared/lib.js';
import { outdoorMaterial } from '../../shared/outdoor.js';
import { height, n } from '../../segment-02/src/ground.js';
import { section } from '../../segment-03/src/route.js';

// Carve the same joint planes into two resolutions. The bedding is tipped
// independently from the cut faces, so neighbouring boulders don't line up.
function block(seed, resolution) {
  const source = new T.IcosahedronGeometry(1, resolution);
  source.deleteAttribute('normal');
  source.deleteAttribute('uv');
  const g = mergeVertices(source);
  source.dispose();
  const attr = g.attributes.position,
    tint = [],
    point = vec();
  const planes = [];
  g.setAttribute('sphere', attr.clone());
  for (let i = 0; i < 7; i++) {
    const a = (i * TAU) / 7 + seed;
    const tilt = Math.sin(seed * 7 + 5 * i) * 0.52;
    const normal = vec(Math.cos(a), tilt, Math.sin(a)).normalize();
    planes.push([normal, 0.71 + 0.18 * Math.sin(seed + 12.8 * i)]);
  }
  planes.push([vec(0.19 * Math.sin(seed), 1, 0.17).normalize(), 0.73]);
  for (let i = 0; i < attr.count; i++) {
    point.fromBufferAttribute(attr, i);
    let radius = 1;
    for (const [normal, distance] of planes) {
      const dot = normal.dot(point);
      if (dot > 0) radius = Math.min(radius, distance / dot);
    }
    point.multiplyScalar(radius);
    const { x, y, z } = point;
    const layer = y + 0.165 * x - 0.12 * z + 0.041 * n(x * 3, z * 3 + seed);
    const split = Math.abs(layer - 0.27 * Math.cos(seed * 9));
    const seam = (1 - smooth(0, 0.1, split)) * smooth(-0.7, 0.4, z);
    const erosion = n(4 * x + y * 3, 5 * z - y * 2 + seed) * 0.049 + n(x * 13 - z, z * 9 + y * 7) * 0.018;
    point.multiplyScalar(1 + erosion - 0.148 * seam);
    point.x += 0.11 * y;
    point.y += 0.034 * n(x * 3, z * 4);
    point.z *= 0.76 + 0.18 * Math.sin(2 * seed);
    attr.setXYZ(i, point.x, point.y, point.z);
    const ao = (0.57 + 0.43 * smooth(-0.32, 0.67, y)) * (1 - 0.69 * seam) * (1 + erosion * 2.7);
    tint.push(ao, ao, ao);
  }
  g.setAttribute('color', new T.Float32BufferAttribute(tint, 3));
  g.computeVertexNormals();
  return g;
}

// Sample real triangle faces. Each cushion grows partway into its host;
// the darker skirt, irregular shoulders and bright filaments share a frame.
export function velvet(surface, seed, woody = false) {
  const { position } = surface.attributes,
    index = surface.index.array;
  let state = seed * 1e6;
  const random = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296;
  const verts = [],
    faces = [],
    colors = [];
  const a = vec(),
    b = vec(),
    c = vec(),
    up = vec(),
    p = vec(),
    u = vec(),
    v = vec(),
    q = vec();
  const shade = col(0x24320a),
    olive = col(0x6c8620),
    lime = col(0xb7bc47),
    sun = col(0xb99d3c);
  let tufts = 0,
    shoots = 0;
  function vertex(point, color, value) {
    verts.push(point.x, point.y, point.z);
    colors.push(color.r * value, color.g * value, color.b * value);
    return verts.length / 3 - 1;
  }
  function tuft(r, patch) {
    const wide = 0.48 + 0.56 * random(),
      h = r * (0.15 + 0.26 * random());
    const dye = olive
      .clone()
      .lerp(lime, 0.46 * random())
      .lerp(shade, 0.54 * random());
    const lit = 0.38 + 0.24 * patch + 0.39 * random();
    const start = verts.length / 3;
    const sides = 5;
    const phase = random() * TAU;
    for (let j = 0; j < 2; j++) {
      for (let i = 0; i < sides; i++) {
        const a = phase + (TAU * i) / sides;
        const d = r * (j ? 0.76 : 1.07) * (0.78 + random() * 0.44);
        q.copy(p)
          .addScaledVector(u, d * Math.cos(a))
          .addScaledVector(v, d * wide * Math.sin(a))
          .addScaledVector(up, h * (j ? 0.21 + random() * 0.59 : -0.86));
        const k = vertex(q, j ? dye : shade, lit * (j ? 0.59 + random() * 0.59 : 0.34));
        const next = i === sides - 1 ? k - sides + 1 : k + 1;
        if (j) faces.push(k - sides, next - sides, k, k, next - sides, next);
      }
    }
    const tip = vertex(q.copy(p).addScaledVector(up, h), dye, lit * 1.24);
    const last = start + sides;
    for (let i = 0; i < sides; i++) faces.push(last + i, last + ((i + 1) % sides), tip);
    tufts++;
    // Sparse longer sporophytes break the outline above dense, short leaves.
    const count = woody ? 8 : 14;
    for (let i = 0; i < count; i++) {
      const a = phase + 2.4 * i;
      const d = Math.sqrt(random()) * 0.96;
      const dx = Math.cos(a),
        dz = Math.sin(a);
      const long = i === 0 && random() < 0.22;
      const w = r * (long ? 0.018 : 0.029 + random() * 0.054);
      const len = r * (long ? 0.85 : 0.084 + 0.259 * random());
      const origin = q
        .copy(p)
        .addScaledVector(u, r * d * dx)
        .addScaledVector(v, r * d * wide * dz)
        .addScaledVector(up, h * (0.82 - 1.24 * d * d));
      const k = vertex(origin.addScaledVector(u, w * dz).addScaledVector(v, -w * dx), shade, lit * 0.86);
      vertex(q.addScaledVector(u, -2 * w * dz).addScaledVector(v, 2 * w * dx), shade, lit * 0.69);
      q.addScaledVector(up, len)
        .addScaledVector(u, dx * 0.22 * len)
        .addScaledVector(v, dz * 0.22 * len);
      vertex(q, long ? sun : lime, lit * (0.51 + 0.62 * random()));
      faces.push(k, k + 1, k + 2);
      if (long) {
        vertex(q.addScaledVector(u, -2 * w), sun, lit * 0.84);
        vertex(q.addScaledVector(u, 4 * w), sun, lit);
        vertex(q.addScaledVector(up, w * 6), sun, lit * 1.34);
        faces.push(k + 3, k + 4, k + 5);
      }
      shoots++;
    }
  }
  for (let i = 0; i < index.length; i += 3) {
    a.fromBufferAttribute(position, index[i]);
    if (!woody && a.y < -0.09) continue;
    b.fromBufferAttribute(position, index[i + 1]).sub(a);
    c.fromBufferAttribute(position, index[i + 2]).sub(a);
    up.crossVectors(b, c);
    const area = up.length();
    if (area < 0.00001 || up.y < area * (woody ? 0.42 : 0.16)) continue;
    up.multiplyScalar(1 / area);
    const k = woody ? 1.26 : 3.1;
    const patch = n(a.x * k + seed, a.z * k + a.y * 0.72) + 0.36 * n(a.x * k * 2.87, a.z * k * 3.02);
    const cover = patch + 0.89 * up.y;
    if (cover < 0.35) continue;
    const count = Math.min(8, Math.floor(random() + area * (woody ? 8.7 : 76) * cover));
    if (!count) continue;
    if (woody && (Math.abs(a.x - section(-a.z).x) > 10.7 || a.y < height(a.x, a.z) - 0.06)) continue;
    u.copy(b).normalize();
    v.crossVectors(up, u);
    for (let j = 0; j < count; j++) {
      const f = Math.sqrt(random()),
        g = random();
      p.copy(a)
        .addScaledVector(b, f * g)
        .addScaledVector(c, f * (1 - g));
      const r = (woody ? 0.124 : 0.093) * (0.28 + random() * 0.89);
      tuft(r, patch);
    }
  }
  if (!tufts) return null;
  const g = geometry(verts, faces, colors);
  g.userData = { tufts, shoots };
  return g;
}

// Interpolate two horizontal noise slices so ridges cannot turn into
// diagonal streaks when the camera looks across a near-vertical surface.
const mossNoise = `
float mossGrain(vec3 p) {
  float h=floor(p.y);
  vec2 uv=p.xz+mod(h,257.)*vec2(13.,7.);
  vec2 uvNext=p.xz+mod(h+1.,257.)*vec2(13.,7.);
  return mix(patchNoise(uv),patchNoise(uvNext),smoothstep(0.,1.,fract(p.y)));
}
`;

// Broken light at the scale of individual fronds, fading into the moss
// colour at a distance. Use the same grain on stone and on the root flares.
function mossMaterial() {
  const m = mat(0xffffff, 0.99, 0, { vertexColors: true, side: T.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.fragmentShader =
      mossNoise +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      vec3 fur=vOutside.xyz;
      float flecks=mossGrain(fur*81.);
      float pile=mossGrain(fur*33.+flecks*.46);
      float detail=1.-smoothstep(.015,.065,length(fwidth(fur)));
      diffuseColor.rgb*=mix(.89,.13+.86*pile*pile+1.24*flecks*flecks,detail);
      diffuseColor.rgb+=vec3(.046,.054,.005)*smoothstep(.65,.95,flecks)*detail;
    `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
      #include <normal_fragment_maps>
      normal=normalize(normal+mat3(viewMatrix)*vec3(pile-.5,flecks-.5,pile-flecks)*.83*detail);
    `,
        );
  };
  outdoorMaterial(m, 'leaf');
  return m;
}

// Sample stone at a fixed world scale on all three axes, including steep
// cuts next to the waterfall. Break the damp moss margin up with granular rock.
function stoneSurface(maps) {
  const m = mat(0xffffff, 0.9, 0, { vertexColors: true });
  m.onBeforeCompile = (s) => {
    s.uniforms.outcrop = { value: maps.mossy_rock_diff };
    s.uniforms.roughCut = { value: maps.mossy_rock_nor_gl };
    s.fragmentShader =
      mossNoise +
      'uniform sampler2D outcrop,roughCut;\n' +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      vec3 rockP=vOutside.xyz;
      vec3 norm=normalize(inverseTransformDirection(vNormal,viewMatrix));
      vec3 wt=pow(abs(norm),vec3(5.));
      wt/=max(.01,wt.x+wt.y+wt.z);
      vec3 q=rockP*.47;
      vec3 minerals=texture2D(outcrop,q.zy).rgb*wt.x+texture2D(outcrop,q.xz).rgb*wt.y+texture2D(outcrop,q.xy).rgb*wt.z;
      vec3 uvFine=rockP;
      vec3 vein=texture2D(outcrop,uvFine.zy*2.26).rgb*wt.x+texture2D(outcrop,uvFine.xz*2.26).rgb*wt.y+texture2D(outcrop,uvFine.xy*2.26).rgb*wt.z;
      float fleck=texture2D(roughCut,uvFine.zy*2.4).r*wt.x+texture2D(roughCut,uvFine.xz*2.4).r*wt.y+texture2D(roughCut,uvFine.xy*2.4).r*wt.z;
      vec3 velvet=texture2D(outcrop,q.zy*8.).rgb*wt.x+texture2D(outcrop,q.xz*8.).rgb*wt.y+texture2D(outcrop,q.xy*8.).rgb*wt.z;
      float grit=dot(minerals,vec3(.36,.48,.16));
      float stain=.58*mossGrain(uvFine*1.67)+.29*mossGrain(uvFine*6.1)+.13*mossGrain(uvFine*17.);
      float grains=mossGrain(uvFine*43.);
      float moss=smoothstep(.54,.81,.52*norm.y+stain*.89+vein.g*.76+.56*(fleck-.5)+.34*(grains-.5));
      float stripe=rockP.y+.14*rockP.x+.19*rockP.z+.25*stain+.13*grit;
      float crack=1.-smoothstep(.006,.026+fwidth(stripe),abs(fract(stripe*1.68)-.48));
      vec3 stone=mix(vec3(.59,.57,.51),vec3(1.18,1.04,.84),stain)*(.009+grit*.82)*(.69+1.74*vein.r)*(1.-crack*.44*(1.-smoothstep(.37,.65,stain)));
      vec3 growth=mix(vec3(.009,.018,.003),vec3(.096,.127,.018),clamp(vein.g*3.7+stain*.67-.18,0.,1.));
      growth*=.09+.57*fleck+1.6*grit+2.1*velvet.g;
      growth=mix(growth,vec3(.17,.204,.042)*(.72+velvet.g),smoothstep(.19,.47,velvet.g)*.6);
      float lichen=smoothstep(.72,.83,stain*.75+vein.r*.41+grit*.37+.13*fleck);
      stone=mix(stone,vec3(.172,.208,.111),lichen*.74);
      diffuseColor.rgb*=mix(stone,growth*(.42+grains*1.19),moss);
    `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
      #include <normal_fragment_maps>
      vec3 cut=texture2D(roughCut,q.zy).xyz*wt.x+texture2D(roughCut,q.xz).xyz*wt.y+texture2D(roughCut,q.xy).xyz*wt.z;
      vec3 grainNormal=vec3(cut.x-.5,(fleck-.5)*.88,cut.y-.5);
      normal=normalize(normal+mat3(viewMatrix)*grainNormal*1.27+mat3(viewMatrix)*vec3(grains-.5,fleck-.5,grains-fleck)*.76*moss);
    `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
      #include <roughnessmap_fragment>
      roughnessFactor=mix(.58+.21*stain,.97,moss);
    `,
        );
  };
  outdoorMaterial(m);
  return m;
}

export function ledges(maps) {
  const stone = stoneSurface(maps);
  const moss = mossMaterial();
  return [1.27, 3.62, 6.92].map((seed) => {
    const rock = block(seed, 7),
      far = block(seed, 3);
    // Both resolutions subdivide the same icosahedron. Find the host
    // triangle on the original sphere before applying erosion.
    const sphere = far.attributes.sphere,
      verts = far.attributes.position;
    const target = rock.attributes.position.clone();
    const triangle = new T.Triangle(),
      weights = vec(),
      p = vec(),
      q = vec(),
      dir = vec();
    const ray = new T.Ray(vec(), dir);
    for (let i = 0; i < target.count; i++) {
      dir.fromBufferAttribute(rock.attributes.sphere, i);
      for (let k = 0; k < far.index.count; k += 3) {
        const a = far.index.getX(k),
          b = far.index.getX(k + 1),
          c = far.index.getX(k + 2);
        triangle.setFromAttributeAndIndices(sphere, a, b, c);
        if (!ray.intersectTriangle(triangle.a, triangle.b, triangle.c, false, p)) continue;
        triangle.getBarycoord(p, weights);
        q.fromBufferAttribute(verts, a)
          .multiplyScalar(weights.x)
          .addScaledVector(p.fromBufferAttribute(verts, b), weights.y)
          .addScaledVector(p.fromBufferAttribute(verts, c), weights.z);
        target.setXYZ(i, q.x, q.y, q.z);
        break;
      }
    }
    rock.deleteAttribute('sphere');
    far.deleteAttribute('sphere');
    rock.setAttribute('distant', target);
    far.setAttribute('distant', verts);
    return { stone, rock, far, cushions: velvet(rock, seed), moss };
  });
}
