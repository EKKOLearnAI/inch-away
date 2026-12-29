import * as T from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { smooth, vec, mat, col, TAU, rand, geometry } from './lib.ts';
import { outdoorMaterial } from './outdoor.ts';

const { sin, cos, min, max, abs, hypot } = Math;

// Intersect radial samples with two joint families and a dipping roof.
// Each cleft tapers out before wrapping all the way around the block.
export function fracture(seed, noise, detail, kind = 'granite') {
  const water = kind === 'water';
  const raw = new T.IcosahedronGeometry(1, detail);
  raw.deleteAttribute('normal');
  raw.deleteAttribute('uv');
  const g = mergeVertices(raw);
  raw.dispose();
  const p = vec(),
    pos = g.attributes.position;
  const planes = [];
  const tilt = 0.17 * sin(seed * 37),
    strike = 0.13 * cos(seed * 11);
  for (let i = 0; i < 6; i++) {
    const a = seed + 0.91 * i + 0.21 * sin(seed * 31 + i);
    planes.push([
      vec(cos(a), 0.28 * sin(3 * seed + i * 1.67), sin(a)).normalize(),
      0.826 + 0.11 * cos(14 * seed + i * 3.86),
    ]);
  }
  planes.push([vec(tilt, 1, strike).normalize(), 0.725 + 0.104 * sin(seed * 23)]);
  planes.push([vec(-0.41, 0.86, -0.35).normalize(), 0.82 + 0.083 * cos(seed)]);
  const colours = [],
    uv = [];
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    let r = 1;
    for (const [normal, d] of planes) {
      const projection = p.dot(normal);
      if (projection > d) r = min(r, d / projection);
    }
    p.multiplyScalar(water ? 0.31 * r + 0.69 : r);
    const { x, y, z } = p;
    const rough = noise(seed + x * 3.6 + y * 1.9, z * 3.7 - y);
    const fault = y + tilt * x + strike * z + 0.047 * rough;
    const narrow = 1 - smooth(0.01, 0.115, abs(fault - 0.13 - 0.23 * sin(29 * seed)));
    const deep =
      (1 - smooth(0.012, 0.079, abs(0.8 * x + 0.44 * z - 0.28 * y + 0.05 * rough))) * smooth(0.24, 0.65, y);
    const seam = water ? 0 : narrow * smooth(-0.44, 0.68, noise(x + seed, z * 1.42)) + 0.74 * deep;
    const wear =
      0.069 * noise(x * 1.8 + seed, z * 1.93 + y) + 0.04 * rough + 0.017 * noise(x * 9 - y * 2, z * 7 + seed);
    const radius = 1 + wear - 0.137 * seam;
    // The base projects into the talus, including on steep road cuts.
    const rise = y < 0 ? 1.13 : 1;
    pos.setXYZ(
      i,
      x * radius + 0.095 * y * sin(seed * 3),
      y * rise * (1 + wear) - 0.082 * deep,
      z * radius * (water ? 0.98 : 0.9),
    );
    const ao = (0.69 + 0.31 * smooth(-0.36, 0.51, y)) * (1 - 0.42 * min(1, seam)) * (1 + 0.9 * wear);
    colours.push(ao, ao, ao);
    uv.push(0.46 * x + 0.19 * z, 0.38 * y + 0.36 * z);
  }
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new T.Float32BufferAttribute(colours, 3));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

// A tapering spur bounded by joint planes. Each joint carries its own
// offset through the full depth, with tilted, chipped seams between beds.
export function spur(seed, n) {
  const p = [],
    tri = [],
    colours = [];
  const count = 24,
    sides = [];
  for (let k = 0; k < 7; k++) {
    const a = (k * TAU) / 7 + 0.27 * sin(seed * 3 + k * 9.37);
    sides.push([cos(a), sin(a), 0.79 + 0.136 * sin(seed * 11.7 + k * 3.1), 0.21 * sin(seed * 0.67 + k * 23)]);
  }
  const lean = 0.15 * sin(seed * 5),
    dip = 0.196 * cos(seed * 1.1),
    rake = 0.24 * sin(seed * 4.7);
  const split = 0.32 + 0.17 * sin(seed * 3.34);
  const rows = [
    [-2.34, 1.03],
    [-0.64, 1.08],
    [-0.11, 1.02],
    [0.04, 0.99],
    [split - 0.081, 0.96],
    [split - 0.018, 0.78],
    [split + 0.03, 0.9],
    [0.63, 0.84],
    [0.77, 0.7],
    [0.796, 0.5],
    [0.808, 0.27],
  ];
  for (const [j, [y, r]] of rows.entries()) {
    for (let k = 0; k < count; k++) {
      const a = (TAU * k) / count,
        u = cos(a),
        v = sin(a);
      let edge = 1.14;
      for (const [a, b, c, d] of sides) {
        const dot = u * a + v * b;
        if (dot > 0) edge = min(edge, (c + d * max(-0.66, y)) / dot);
      }
      const tooth = n(3.42 * u + seed, 3.18 * v);
      const scar = 1 - smooth(0.021, 0.24, abs(n(seed + u * 1.85 + 0.22 * y, v * 1.97)));
      const cleft = j === 5 ? smooth(-0.59, 0.37, n(seed + 0.8 * u, v)) : 0;
      const size = edge * (j === 5 ? 0.935 - 0.184 * cleft : r);
      const radial = size * (1 + 0.096 * tooth + 0.047 * n(seed + 5 * u + y, 6 * v) - 0.165 * scar);
      const x = radial * u + lean * max(y, -0.7),
        z = radial * v;
      const ty = y + dip * x + rake * z + 0.067 * n(2.2 * x + seed, 2.26 * z) + 0.135 * tooth * r;
      const i = p.length / 3;
      p.push(x, ty, z);
      const ao = (1 - 0.53 * cleft - 0.19 * scar) * (0.49 + 0.51 * smooth(-0.48, 0.58, y));
      colours.push(ao, ao, ao);
      const next = j * count + ((k + 1) % count);
      if (j) tri.push(i - count, i, next, i - count, next, next - count);
    }
  }
  const top = p.length / 3;
  p.push(lean * 0.81, 0.818, 0, 0, -2.42, 0);
  colours.push(1, 1, 1, 0.28, 0.28, 0.28);
  for (let k = 0; k < count; k++) {
    const l = (k + 1) % count;
    tri.push(top, top - count + l, top - count + k, top + 1, k, l);
  }
  return geometry(p, tri, colours);
}

// Triplanar mineral colours have a fixed scale even for nonuniform instances.
// The second, finer octave and cleft shadows fade before becoming sub-pixel.
export function stoneFinish(maps, kind = 'granite') {
  // Cairns get their mineral colour from individual blocks. Keep the
  // triplanar grain and fine normal detail without painting moss over it.
  const finish = kind === 'cairn'
    ? 'vec3(.021+.71*dot(exposed,vec3(.28,.54,.18))+.091*grain)'
    : 'mix(exposed,lichen*(.35+3.*grain),plants*(1.-cold))';
  const rib = kind === 'rib',
    damp = kind === 'forest' || kind === 'creek';
  const m = mat(0xffffff, kind === 'creek' ? 0.56 : 0.91, 0, { vertexColors: true });
  m.customProgramCacheKey = () => 'fieldstone-' + kind;
  m.onBeforeCompile = (s) => {
    s.uniforms.minerals = { value: maps.mossy_rock_diff };
    s.uniforms.rockNormal = { value: maps.mossy_rock_nor_gl };
    s.vertexShader =
      'varying float vBed;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vBed=position.y;
    `,
      );
    s.fragmentShader =
      'uniform sampler2D minerals, rockNormal; varying float vBed;\n' +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
        #include <color_fragment>
        vec3 rockP=vOutside.xyz;
        vec3 faceN=normalize(inverseTransformDirection(vNormal,viewMatrix));
        vec3 weight=pow(abs(faceN),vec3(4.));
        weight/=max(.01,weight.x+weight.y+weight.z);
        vec3 q=rockP*.47;
        vec3 flecks=texture2D(minerals,q.zy).rgb*weight.x+texture2D(minerals,q.xz).rgb*weight.y+texture2D(minerals,q.xy).rgb*weight.z;
        float nearStone=1.-smoothstep(15.,57.,length(vViewPosition));
        float grain=texture2D(minerals,q.xz*4.8+q.y*vec2(.7,2.78)).r;
        float stains=patchNoise(rockP.xz*.92+vec2(.38,-.82)*rockP.y);
        float weathering=patchNoise(rockP.xy*vec2(.87,.34)+rockP.z*vec2(.85,.13));
        float strata=rockP.y+.237*rockP.x-.173*rockP.z+.24*weathering+.094*stains+.23*flecks.g;
        float fault=abs(fract(strata*.94+stains*.21)-.5);
        float split=(1.-smoothstep(.006,.039+fwidth(strata),fault))*smoothstep(.47,.82,stains+flecks.g)*nearStone;
        float bed=texture2D(minerals,vec2(dot(rockP.xz,vec2(.21,.27)),.82*strata)).r;
        float joint=patchNoise(vec2(dot(rockP.xz,vec2(2.91,2.47))-.86*rockP.y+.38*stains,rockP.y*.49));
        float fissure=1.-smoothstep(.012,.082+fwidth(joint),abs(joint-.48));
        float recess=(1.-.54*fissure*smoothstep(.29,.75,weathering))*(.48+1.45*bed+.37*joint+.33*weathering);
        float quartz=smoothstep(.09,.38,grain*.83+flecks.r);
        vec3 dry=mix(vec3(.038,.037,.034),vec3(.193,.161,.124),quartz);
        vec3 slate=mix(vec3(.038,.05,.077),vec3(.17,.195,.243),quartz);
        float cold=${rib ? '1.-smoothstep(1203.,1234.,-rockP.z)' : '0.'};
        vec3 exposed=mix(dry,slate,cold)*(.38+.49*stains+2.19*flecks.g)*(1.-.32*split)*recess;
        float plants=smoothstep(.82,1.21,stains*.61+.49*faceN.y+flecks.g+grain*.67+${damp ? '.28' : '0.'});
        vec3 lichen=mix(vec3(.032,.04,.014),vec3(.175,.181,.059),quartz);
        vec3 base=${finish};
        float frost=faceN.y+.59*(flecks.g-.13)+.58*(grain-.126)+.23*vBed+.21*(stains-.5);
        float mantle=cold*smoothstep(.45,.73,frost)*smoothstep(-.16,.31,vBed+.17*faceN.y);
        base*=.81+.32*smoothstep(-.37,.66,vBed);
        diffuseColor.rgb*=mix(base,vec3(.71,.8,.92)*(.89+.68*flecks.g),mantle);
      `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
        #include <normal_fragment_maps>
        vec2 embossed=texture2D(rockNormal,q.zy).rg*weight.x+texture2D(rockNormal,q.xz).rg*weight.y+texture2D(rockNormal,q.xy).rg*weight.z-.5;
        vec3 micro=vec3(embossed.x,embossed.y*(1.-weight.y),dot(embossed,weight.xy));
        vec3 facet=cross(dFdx(-vViewPosition),dFdy(-vViewPosition));
        float chisel=.34*(1.-mantle);
        normal=normalize(mix(normal,facet*inversesqrt(max(dot(facet,facet),1.e-16)),chisel)
                         +mat3(viewMatrix)*micro*nearStone*(1.-.87*mantle)*1.24);
      `,
        );
  };
  outdoorMaterial(m);
  return m;
}

// Keep the exact placement RNG budget of the existing verge; subsidiary
// fragments use coordinate noise and never perturb the next roadside feature.
export function vergeStones(maps, n, forest = false) {
  const shapes = [1.27, 3.79, 5.04].map((k) => fracture(k, n, 3));
  const chips = fracture(6.16, n, 1);
  const material = stoneFinish(maps, forest ? 'forest' : 'granite');
  return (parent, items, height, lane) => {
    const groups = [[], [], [], []];
    for (const [x, z, r, tint, h] of items) {
      const turn = rand(0, TAU);
      const a = n(x * 0.17, z * 0.081);
      const y = height(x, z);
      const h0 = height(x + 0.44 * r, z),
        h1 = height(x, z + 0.44 * r);
      const dip = Math.min(0.32, Math.hypot(h0 - y, h1 - y) / r);
      const angle = turn * 0.25 + 1.14 * a;
      const w = 0.87 + 0.13 * sin(turn * 9);
      const paint = col(tint).multiplyScalar((forest ? 0.77 : 1) * (0.92 + 0.18 * sin(turn * 2)));
      groups[Math.floor((turn * 3) / TAU)].push([
        x,
        y - 0.024 - r * (0.119 + 0.42 * dip),
        z,
        r * w,
        r * h,
        r * (1.06 + 0.14 * a),
        angle,
        paint,
        dip,
      ]);
      if (r < 0.37) continue;
      const fall = Math.atan2(y - h1, y - h0);
      for (let j = 0; j < 4; j++) {
        const bearing = fall + 1.13 * sin(j * 3.81 + turn);
        const dist = r * (0.78 + 0.206 * j + 0.09 * cos(turn));
        const u = x + dist * cos(bearing),
          v = z + dist * sin(bearing);
        const b = r * (0.22 - 0.042 * j) * (0.93 + 0.21 * sin(turn + 4 * j));
        if (abs(u - lane(v)) < 1.99 + b) continue;
        const ground = height(u, v);
        if (ground > y + 0.33 * r || ground < y - r * 0.81) continue;
        groups[3].push([
          u,
          ground - 0.15 * b,
          v,
          b,
          0.68 * b,
          1.26 * b,
          bearing + 2 * j,
          paint,
          0.16 * cos(turn + j),
        ]);
      }
    }
    const t = new T.Object3D();
    groups.forEach((group, i) => {
      if (!group.length) return;
      const g = new T.InstancedMesh(shapes[i] || chips, material, group.length);
      g.name = i === 3 ? '路肩碎砾' : '路肩风化岩';
      group.forEach(([x, y, z, w, h, d, a, c, dip], j) => {
        t.position.set(x, y, z);
        t.scale.set(w, h, d);
        t.rotation.set(dip, a, 0.14 * sin(x + z), 'YXZ');
        t.updateMatrix();
        g.setMatrixAt(j, t.matrix);
        g.setColorAt(j, c);
      });
      g.castShadow = i !== 3;
      g.receiveShadow = true;
      g.computeBoundingSphere();
      parent.add(g);
    });
  };
}
