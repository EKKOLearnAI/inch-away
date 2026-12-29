import * as T from 'three';
import { skin } from './wood-skin.js';
import { col, geometry, mat, rand, TAU, vec, pick } from '../../shared/lib.js';
import { outdoorMaterial } from '../../shared/outdoor.js';
import { Tree, mapleLeaves, treeMaterial } from '../../segment-03/src/foliage.js';
import { section } from '../../segment-03/src/route.js';
import { height } from '../../segment-02/src/ground.js';

// Vary the radius and spiral the flutes around a transported frame. Upper
// ridges catch moss; the same spine anchors shoots, roots and flower stems.
// Share vertex positions, normals and UVs between levels. Only the index
// buffer changes, so no trees move or rotate when switching detail.
function silhouette(full, indices) {
  const coarse = new T.BufferGeometry();
  for (const [key, attr] of Object.entries(full.attributes)) coarse.setAttribute(key, attr);
  coarse.setIndex(indices);
  return { full, coarse };
}

export class Timber {
  contacts = [];
  fibres = [];
  grafts = [];
  fuse(step) {
    skin(this, this.grafts, step);
    this.grafts = [];
  }
  points = [];
  colors = [];
  uv = [];
  faces = [];
  draw(nodes, rings, sides, tint = 0xffe1c2, rough = 0.14, weld = 0) {
    const path = new T.CatmullRomCurve3(nodes.map(([x, y, z]) => vec(x, y, z)));
    const frame = path.computeFrenetFrames(rings, false);
    const phase = rand(0, TAU);
    const wood = col(tint),
      lichen = col(0x9ec24e);
    const basis = nodes[0][3];
    const spine = [];
    let length = 0,
      prev;
    for (let j = 0; j <= rings; j++) {
      const t = j / rings;
      const center = path.getPointAt(t);
      const curve = path.getUtoTmapping(t) * (nodes.length - 1);
      const k = Math.min(nodes.length - 2, Math.floor(curve));
      const radius = T.MathUtils.lerp(nodes[k][3], nodes[k + 1][3], curve - k);
      if (prev) length += prev.distanceTo(center);
      prev = center;
      if (weld && t <= weld)
        spine.push({ center, r: radius, u: frame.normals[j], v: frame.binormals[j], distance: length });
      if (weld === 1 || (weld && (j + 1) / rings <= weld - 0.16)) continue;
      for (let i = 0; i <= sides; i++) {
        const a = (i / sides) * TAU + (basis > 2 ? 2.34 : 0.84) * t + 0.12 * Math.sin(6 * t + phase);
        const radial = frame.normals[j]
          .clone()
          .multiplyScalar(Math.cos(a))
          .addScaledVector(frame.binormals[j], Math.sin(a));
        const flute =
          0.66 * Math.cos(6 * a + (basis > 2 ? -11 : 2) * t) +
          0.44 * Math.sin(11 * a + phase + 5 * t) +
          0.47 * Math.sin(3 * a + t * 7);
        const r = radius * (1 + rough * flute);
        const point = center.clone().addScaledVector(radial, r);
        const side = radial.y + 0.22 * Math.sin(a * 7 + j * 0.62) + flute * 0.26;
        const tone = wood
          .clone()
          .lerp(lichen, Math.min(1, Math.max(0, side - 0.12) * 1.6))
          .multiplyScalar(0.75 + 0.24 * flute + 0.18 * radial.y);
        const v = this.points.length / 3;
        this.points.push(point.x, point.y, point.z);
        this.uv.push(
          (i / sides) * Math.max(1, Math.round(1.87 * basis)),
          length / (basis > 0.35 ? 4.25 : 1.83),
        );
        this.colors.push(tone.r, tone.g, tone.b);
        if (i && j && (!weld || (weld < 1 && t > weld - 0.16)))
          this.faces.push(v - sides - 2, v - sides - 1, v, v - sides - 2, v, v - 1);
      }
    }
    if (weld) this.grafts.push(spine);
    return path;
  }
  build() {
    const g = geometry(this.points, this.faces, this.colors, this.uv);
    const flow = new Float32Array(this.points.length / 3);
    this.fibres.forEach((v, i) => (flow[i] = v));
    g.setAttribute('fibre', new T.BufferAttribute(flow, 1));
    if (this.contacts.length) g.userData.contacts = this.contacts;
    return g;
  }
}

// Cluster the same surface for the second row of trees. A given tree
// retains its silhouette and its shadow for the entire drive.
function distantTree(full) {
  const grid = new Map(),
    pos = full.attributes.position;
  const ids = new Int32Array(pos.count),
    idx = [];
  for (let i = 0; i < pos.count; i++) {
    const key =
      Math.round(pos.getX(i) * 1.93) +
      Math.round(pos.getY(i) * 1.93) * 128 +
      Math.round(pos.getZ(i) * 1.93) * 16384;
    if (!grid.has(key)) grid.set(key, i);
    ids[i] = grid.get(key);
  }
  const src = full.index.array;
  for (let i = 0; i < src.length; i += 3) {
    const a = ids[src[i]],
      b = ids[src[i + 1]],
      c = ids[src[i + 2]];
    if (a !== b && a !== c && b !== c) idx.push(a, b, c);
  }
  return silhouette(full, idx).coarse;
}

// The stem leans, turns back into the light, then opens into three
// co-dominant limbs. The terminal sprays share each limb's actual endpoint.
function oldOak(type) {
  const oak = new Timber();
  const tips = new Tree(),
    sparse = [],
    buds = [];
  const sign = type ? 1 : -1;
  const turn = type === 2 ? 1.25 : type ? -0.82 : 1;
  const trunk = oak.draw(
    [
      [0, -3.3, 0, 2.13],
      [0, 0.45, 0, 1.98],
      [sign * 0.52, 2.38, -0.37 * turn, 1.61],
      [sign * 1.12, 4.23, 0.25 * turn, 1.34],
      [sign * 0.66, 5.88, 1.06 * turn, 1.21],
      [-sign * 0.61, 7.63, 1.18 * turn, 1.06],
      [-sign * 1.17, 9.45, -0.04 * turn, 1.02],
      [-sign * 0.48, 11.36, -0.7 * turn, 0.85],
      [sign * 0.66, 12.57, -0.43 * turn, 0.67],
      [sign * 1.69, 13.43, 0.37 * turn, 0.54],
      [sign * 2.95, 13.91, 1.78 * turn, 0.32],
      [sign * 3.66, 14.75, 2.4 * turn, 0.12],
    ],
    48,
    41,
    0xffe1c2,
    0.176,
    1,
  );
  function bud(limb, size) {
    const p = limb.getPoint(1);
    buds.push(p);
    const shade = col(0x2f471c);
    for (let j = 0; j < 11; j++) {
      const a = j * 2.4 + size * 3;
      const d = size * rand(0.68, 1.58);
      const end = p.clone().add(vec(d * Math.cos(a), rand(-0.53, 1.05) * size, d * Math.sin(a)));
      const k = tips.points.length / 3;
      sparse.push(k, k + 2, k + 8, k, k + 8, k + 6);
      tips.spray(
        mapleLeaves,
        p,
        end,
        1.08 * d,
        0.17,
        rand(-0.39, 0.39),
        shade,
        col(pick([0x749431, 0x526d23, 0x95b74d])),
      );
    }
  }
  bud(trunk, 1.53);
  for (let j = 0; j < 10; j++) {
    const upper = j >= 7;
    const angle = upper ? type * 0.74 + 1.83 + (j - 7) * 2.1 : j * 2.4 + type;
    const start = trunk.getPoint(upper ? 0.613 + (j - 7) * 0.068 : 0.429 + j * 0.03);
    const reach = upper ? rand(3.53, 5.42) : rand(4.15, 7.26);
    function branch(t, y, r, a = 0) {
      return [
        start.x + Math.cos(angle + a) * t * reach,
        start.y + y,
        start.z + Math.sin(angle + a) * t * reach,
        r,
      ];
    }
    const rise = upper ? rand(2.74, 4.16) : rand(2.34, 3.83);
    const limb = oak.draw(
      [
        branch(0, 0, upper ? 0.54 : 0.72),
        branch(0.25, 0.69, 0.49, 0.23),
        branch(0.53, rise * 0.34, 0.37, -0.06),
        branch(0.72, rise * 0.73, 0.23, -0.13),
        branch(0.88, rise * 0.81, 0.123, 0.014),
        branch(1, rise, 0.058, 0.12),
      ],
      15,
      11,
      0xffe1c2,
      0.11,
      0.74,
    );
    bud(limb, 1.32);
    for (let i = 0; i < 2; i++) {
      const p = limb.getPoint(0.34 + 0.23 * i),
        side = i ? 1 : -1;
      const fork = oak.draw(
        [
          [p.x, p.y, p.z, 0.24],
          branch(0.66, rise * 0.66, 0.144, side * 0.34),
          branch(0.78, rise * 0.88, 0.082, side * 0.52),
          branch(0.91, rise + rand(0.13, 1.14), 0.032, side * 0.56),
        ],
        7,
        6,
      );
      bud(fork, rand(0.88, 1.34));
    }
  }
  const shape = { trunk, buds, tips: silhouette(tips.build(), sparse) };
  if (type === 2) {
    // The lantern tree has unique roots and branches placed in the valley.
    // Bring those spines back into the same local field as the main trunk.
    shape.finish = ([x, y, z, r, h, yaw], limbs) => {
      const inv = new T.Matrix4()
        .makeRotationY(yaw)
        .scale(vec(r, h, r))
        .setPosition(x, y, z)
        .invert();
      for (const limb of limbs) {
        let length = 0;
        for (const [j, p] of limb.entries()) {
          p.center.applyMatrix4(inv);
          p.u.transformDirection(inv);
          p.v.transformDirection(inv);
          p.r /= Math.sqrt(h * r);
          if (j) length += p.center.distanceTo(limb[j - 1].center);
          p.distance = length;
        }
        oak.grafts.push(limb);
      }
      oak.fuse(0.137);
      shape.full = oak.build();
      shape.finish = null;
    };
  } else {
    oak.fuse(0.214);
    shape.full = oak.build();
    shape.coarse = distantTree(shape.full);
  }
  return shape;
}

// Fork both arch leaders above the hanging vines, out of the driver's view.
export function archCrowns(arches, wood, cluster) {
  for (const { root, host } of arches) {
    for (const leader of [root, host]) {
      const p = leader.getPoint(1);
      for (let j = 0; j < 4; j++) {
        const start = j < 2 ? p : leader.getPoint(0.93);
        const a = 1.57 * j + p.x,
          reach = rand(3.7, 6.35),
          rise = rand(1.45, 3.87);
        const limb = (t, y, r, turn) => [
          start.x + Math.cos(a + turn) * reach * t,
          start.y + rise * y,
          start.z + Math.sin(a + turn) * reach * t,
          r,
        ];
        const end = limb(1, 1, 0.082, 0.023);
        wood.draw(
          [limb(0, 0, 0.51, 0), limb(0.32, 0.46, 0.42, -0.26), limb(0.73, 0.57, 0.28, 0.08), end],
          13,
          9,
        );
        cluster(end[0], end[1], end[2], rand(1.33, 1.97));
      }
    }
  }
}

function leafyBough() {
  const tree = new Tree();
  const coarse = [];
  for (let j = 0; j < 21; j++) {
    const a = j * 2.4,
      d = rand(0.38, 1.85);
    const tip = vec(Math.sin(a) * d, rand(-0.64, 0.79), Math.cos(a) * d);
    const shade = col(pick([0x394a1e, 0x203b22, 0x244424, 0x314922]));
    tree.limb(
      [
        vec(),
        tip
          .clone()
          .multiplyScalar(0.6)
          .add(vec(0, 0.15, 0)),
        tip,
      ],
      0.048,
      0.013,
      col(0xd1a67a),
      4,
      2,
    );
    for (let i = 0; i < 6; i++) {
      const dir = a + i * 2.4,
        length = rand(0.72, 1.5);
      const end = tip.clone().add(vec(length * Math.cos(dir), rand(-0.76, 0.76), length * Math.sin(dir)));
      // Keep the painted silhouette of every spray, remove the small ribs.
      const k = tree.points.length / 3;
      coarse.push(k, k + 2, k + 8, k, k + 8, k + 6);
      tree.spray(
        mapleLeaves,
        tip,
        end,
        0.97 * length,
        0.16,
        rand(-0.4, 0.4),
        shade,
        col(pick([0x73933c, 0x749831, 0x3e6932, 0xa5ba51])),
      );
    }
  }
  return silhouette(tree.build(), coarse);
}

export function oakSpecies(maps) {
  const bark = mat(0xffffff, 0.93, 0, {
    vertexColors: true,
    map: maps.bark_brown_02_diff,
    normalMap: maps.bark_brown_02_nor_gl,
    normalScale: new T.Vector2(1.32, 1.32),
  });
  bark.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute float fibre; varying float vFibre;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vFibre=fibre;');
    shader.uniforms.barkGrowth = { value: maps.mossy_rock_diff };
    shader.fragmentShader =
      'varying float vFibre; uniform sampler2D barkGrowth;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
          vec2 cut=vMapUv;
          float crossWeight=0.;
          vec2 alt=cut;
          if(vFibre>.001){
            float along=vFibre*.211;
            cut=vec2(vMapUv.x*.53,along);
            alt=vec2(vMapUv.y*.53,along+.57);
            crossWeight=smoothstep(.13,.86,abs(vMapUv.x)/max(.02,length(vMapUv)));
          }
          vec3 barkTex=texture2D(map,cut).rgb;
          if(vFibre>.001)barkTex=mix(barkTex,texture2D(map,alt).rgb,crossWeight);
          diffuseColor.rgb*=barkTex;
        `,
        )
        .replace(
          '#include <color_fragment>',
          `
        #include <color_fragment>
        vec3 bp=vOutside.xyz;
        vec2 warpUV=bp.xz+vec2(.33,-.29)*bp.y;
        float knots=patchNoise(warpUV*.97);
        vec2 rings=cut*vec2(1.65,.74)+.09*knots;
        vec2 second=alt*vec2(1.65,.74)+.09*knots;
        vec3 roughBark=texture2D(map,rings).rgb;
        float crag=texture2D(map,rings*3.7).r;
        if(vFibre>.001){
          roughBark=mix(roughBark,texture2D(map,second).rgb,crossWeight);
          crag=mix(crag,texture2D(map,second*3.7).r,crossWeight);
        }
        float grain=smoothstep(.006,.168,roughBark.r);
        float cleft=smoothstep(.24,.55,.18*knots+.83*grain+.41*crag);
        diffuseColor.rgb*=mix(vec3(.26,.27,.24),vec3(.95,1.03,.97),cleft);
        vec3 tuft=texture2D(barkGrowth,warpUV*1.89).rgb;
        float moisture=.44*knots+.46*patchNoise(warpUV*3.3)+.23*tuft.g;
        float moss=smoothstep(.59,.87,moisture+.52*vOutside.w+.19*crag+.13*tuft.r);
        float bryophyte=patchNoise(warpUV*35.+tuft.r*2.);
        moss*=smoothstep(.17,.54,bryophyte*.62+crag*1.28+tuft.g*1.1);
        vec3 lichen=vec3(.29,.428,.056)*(.014+tuft.g*1.1+roughBark.g*.23)*(.44+bryophyte*1.22);
        diffuseColor.rgb=mix(diffuseColor.rgb,lichen,moss*.84);
      `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
        vec3 fissure=texture2D(normalMap,rings).xyz-.5;
        if(vFibre>.001) {
          fissure=mix(fissure,texture2D(normalMap,second).xyz-.5,crossWeight);
          vec3 bump=normalize(vec3(fissure.xy*normalScale*1.74,.89));
          vec3 faceA=getTangentFrame(-vViewPosition,normal,rings)*bump;
          vec3 faceB=getTangentFrame(-vViewPosition,normal,second)*bump;
          normal=normalize(mix(faceA,faceB,crossWeight));
        }else{
          #include <normal_fragment_maps>
        }
        normal=normalize(normal+vec3(fissure.xy*(.58+.52*crag+.58*moss),(bryophyte-.5)*moss));
      `,
        );
  };
  outdoorMaterial(bark);
  const leaves = treeMaterial(maps);
  return { bark, leaves, bough: leafyBough(), oaks: [oldOak(0), oldOak(1), oldOak(2)] };
}

// A living branch crosses the road and dives back into a second root mass.
// Define it in world space so its feet touch both banks on a sloping turn.
export function arch(s, dir, span, rise, wood, plant, bell, obstacles) {
  const p = section(s);
  function base(u, z) {
    const x = p.x + u * dir * span;
    return [x, height(x, -s + z) - 0.64, -s + z, 1.63];
  }
  const a = base(-1, 1.64),
    b = base(1, -1.9);
  const mid = p.y + rise;
  const sag = 0.82 * Math.sin(s);

  const root = wood.draw(
    [
      a,
      [a[0] + 0.62 * dir, mid - 2.88, a[2], 1.33],
      [p.x - dir * span * 0.55, mid - 0.41 + sag, -s + 1.5, 1.17],
      [p.x - dir * 0.42, mid - sag * 0.65, -s - 0.77, 1.04],
      [p.x + dir * span * 0.63, mid + 1.01 + sag, -s - 0.42, 1.33],
      [b[0], mid + 3.2, b[2], 1.82],
      [b[0] + dir * 1.33, mid + 8.6, b[2] + 0.63, 1.04],
    ],
    64,
    48,
    0xf9e1b6,
    0.19,
    1,
  );

  const host = wood.draw(
    [
      b,
      [b[0] + dir * 1.3, mid - 1, b[2] + 0.86, 2.41],
      [b[0], mid + 3.2, b[2], 1.96],
      [b[0] + dir * 3.6, mid + 10, b[2] + 1.5, 1.42],
      [b[0] + dir * 3.28, mid + 15, b[2] - 0.4, 0.41],
    ],
    35,
    39,
    0xffe1c2,
    0.14,
    1,
  );
  // Extend each supporting stem under its bank before joining the arch.
  for (const spine of wood.grafts) {
    const foot = spine[0];
    spine.unshift({ ...foot, center: foot.center.clone().add(vec(0, -2.6, 0)), distance: -2.6 });
  }
  const first = wood.points.length / 3;
  wood.fuse(0.198);
  for (const [x, , z] of [a, b]) {
    let closest = Infinity,
      low;
    for (let i = first; i < wood.points.length / 3; i++) {
      const dx = wood.points[3 * i] - x,
        dz = wood.points[3 * i + 2] - z;
      const score = wood.points[3 * i + 1] + dx * dx + dz * dz;
      if (score < closest) {
        closest = score;
        low = i;
      }
    }
    wood.contacts.push([low, 1, 'arch']);
  }
  for (const [x, y, z] of [a, b]) obstacles.push({ x, z, r: 1.66, top: Infinity, name: '古树根' });
  for (let j = 0; j < 3; j++) {
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const q = root.getPoint((i + 0.3) / 11);
      pts.push([
        q.x + 0.58 * Math.cos(i * 0.9 + j),
        q.y + 0.81 * Math.sin(i * 0.93 + j),
        q.z + 0.87 * Math.cos(i * 0.57 + j),
        0.29 - 0.021 * i,
      ]);
    }
    wood.draw(pts, 33, 8, 0xd6c68e);
  }
  for (let i = 0; i < 44; i++) {
    const t = rand(0.26, 0.79);
    const q = root.getPoint(t);
    const size = rand(0.2, 0.76);
    plant(q.x, q.y + 0.88, q.z + rand(-0.71, 0.71), size);
    if (i > 16) continue;
    const drop = rand(1.41, Math.max(1.7, q.y - p.y - 4.64));
    const [x, y, z] = q.toArray();
    const end = [x + 0.2, y - drop, z + 0.72, 0.014];
    wood.draw(
      [
        [x, y, z, 0.054],
        [x - 0.05, y - 0.73, z + 0.87, 0.038],
        [x + 0.16, y - drop * 0.76, z + 0.76, 0.019],
        end,
      ],
      9,
      5,
      0xb9bb65,
      0.03,
    );
    if (i % 3 === 1) bell(...end.slice(0, 3), rand(0.24, 0.54));
    else {
      for (let j = 1; j <= 5; j++) {
        const t = j * 0.2;
        plant(x + 0.2 * t, y - drop * t, z + 0.75, 0.073 + 0.028 * Math.sin(i * 3 + j));
      }
    }
  }
  return { root, host, a, b };
}
