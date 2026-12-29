import { barkProjection, barkRelief, birchPaper } from '../model-library/tree-bark.ts';
import { flexible } from './plant-contact.ts';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { specimen } from '../plant-library/plants.ts';
import { grove } from '../segment-03/src/botany.ts';
import { viewRange } from '../segment-03/src/visibility.ts';
import { col, mat, rand, smooth, TAU } from './lib.ts';
import { skyUniforms } from './sky.ts';
import { outdoorMaterial } from './outdoor.ts';

// One cache per loaded world. Species share the review generators, never the
// plinth or its lights. The scene's RNG still owns the position of each stem.
const models = new Map();
const habitats = {
  oak: 'shade',
  cherry: 'edge',
  willow: 'bank',
  maple: 'edge',
  pine: 'ridge',
  fir: 'ridge',
  birch: 'edge',
};
const foliage = () => mat(0xffffff, 0.86, 0, { vertexColors: true, side: T.DoubleSide });
const range = viewRange(16, 27);
const moss = range.apply(foliage());
const caps = foliage();
const groundCover = foliage();
// Match the two gusts in the mountain meadow. Bend in world space so
// differently rotated clumps move together and their roots stay planted.
groundCover.onBeforeCompile = (s) => {
  s.uniforms.plantTime = skyUniforms.rainTime;
  s.uniforms.windSpeed = skyUniforms.windSpeed;
  s.vertexShader =
    'uniform float plantTime, windSpeed;\n' +
    s.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      vec3 base = instanceMatrix[3].xyz;
      float exposed = smoothstep(175.,235.,-base.z)*(1.-smoothstep(930.,1020.,-base.z));
      float t = plantTime;
      float gust = sin(t*2.1 + base.x*.35 + base.z*.28) + .45*sin(t*3.7 - base.z*.62);
      // A parked view in the sheltered woods is static, even after a full orbit.
      float flex = pow(max(position.y,0.),2.) * .086 * exposed * min(1.75,windSpeed*.25);
      vec3 drift = vec3(gust,0.,.5*cos(t*1.7 + base.x*.29));
      transformed += flex*vec3(dot(normalize(instanceMatrix[0].xyz),drift),0.,dot(normalize(instanceMatrix[2].xyz),drift));
    `,
    );
};
const daisies = foliage();
daisies.onBeforeCompile = groundCover.onBeforeCompile;
range.apply(flexible(daisies, true));
outdoorMaterial(daisies, 'leaf');
range.apply(flexible(groundCover));
outdoorMaterial(moss);
outdoorMaterial(groundCover, 'leaf');
outdoorMaterial(caps);

// Preserve the game's bark map without splitting each crown into draws
// for bark, twigs, foliage, fruit, snow, etc. Only wood has a positive mask.
function roadsideFinish(material) {
  material.customProgramCacheKey = () => 'roadside-wood';
  material.onBeforeCompile = (s) => {
    const vary = 'varying float vWood; varying vec3 rawP; varying vec3 rawN;\n';
    s.vertexShader =
      'attribute float wood;\n' +
      vary +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vWood = wood;
      #ifdef USE_INSTANCING
        // Project after yaw, lean and scale. Translation is excluded so a
        // tree keeps its grain when the scene moves between route sections.
        rawP = mat3(instanceMatrix) * position * .78;
        rawN = mat3(instanceMatrix) * normal;
      #else
        // Road prototypes have unit height in the catalogue.
        rawP = position * 7.;
        rawN = normal;
      #endif
    `,
      );
    s.fragmentShader =
      vary +
      'uniform mat4 modelMatrix;\n' +
      s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
        vec3 Q, M;
        if (vWood > 2.5) {
          ${barkProjection}
        } else if(vWood > 1.5) {
          ${birchPaper}
        } else if (vWood > .5) {
          diffuseColor.rgb *= vec3(1.02,1.04,1.08) * texture2D(map, vMapUv).rgb;
        }
      `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
        if (vWood > 2.5) {
          ${barkRelief}
        } else if (vWood > .5 && vWood < 1.5) {
          #include <normal_fragment_maps>
        }
      `,
        );
  };
}

const timber = new WeakMap();
function treeMaterial(maps) {
  if (!timber.has(maps)) {
    const m = foliage();
    m.map = maps.bark_brown_02_diff;
    m.normalMap = maps.bark_brown_02_nor_gl;
    roadsideFinish(m);
    m.userData.previewSurface = roadsideFinish;
    outdoorMaterial(m, 'leaf');
    timber.set(maps, m);
  }
  return timber.get(maps);
}

function model(id, variant) {
  const key = id + '-' + variant;
  if (models.has(key)) return models.get(key);
  const habitat = habitats[id];
  const age = variant === 1 ? 'young' : variant === 2 ? 'old' : 'mature';
  const source = specimen(id, {}, variant, false, 13 + 17 * variant, { road: true, habitat, age });
  const rootRanges = [];
  let start = 0;
  const pieces = (source.children as T.Mesh[]).map(({ geometry: g, name }) => {
    if (habitat) {
      const end = start + g.attributes.position.count;
      if (['bark', 'paper', 'velvet', 'moss'].includes(name)) rootRanges.push([start, end]);
      start = end;
      const mask = name === 'bark' ? 3 : name === 'paper' ? 2 : name === 'branches' ? 1 : 0;
      g.setAttribute(
        'wood',
        new T.BufferAttribute(new Uint8Array(g.attributes.position.count).fill(mask), 1),
      );
      const cover = g.attributes.mossCover;
      if (cover) {
        const colors = g.attributes.color;
        const tint = new T.Color(),
          mossTint = col(0x799842);
        for (let i = 0; i < cover.count; i++) {
          const moss = cover.getX(i);
          tint.fromBufferAttribute(colors, i).lerp(mossTint, moss * 0.8);
          colors.setXYZ(i, tint.r, tint.g, tint.b);
        }
        g.deleteAttribute('mossCover');
      }
    } else g.deleteAttribute('uv');
    return g;
  });
  const geometry = mergeGeometries(pieces);
  for (const part of pieces) part.dispose();
  if (habitat) {
    geometry.computeBoundingBox();
    const scale = 1 / geometry.boundingBox.max.y;
    geometry.scale(scale, scale, scale);
  }
  geometry.computeBoundingSphere();
  const result = { geometry, rootRanges, name: source.name, ...source.userData };
  models.set(key, result);
  return result;
}

// A tree in the library sits on level soil. In the scene only its root
// collar, root tips and moss follow the individual bank under that tree.
const prototypes = new WeakMap();
export const plantPrototype = (geometry) => prototypes.get(geometry) ?? geometry;

function settleRoots(batch, ranges, height) {
  const source = batch.geometry;
  const fitted = source.clone();
  // Keep the indices, UVs and colours shared across all sites of this tree.
  fitted.setIndex(source.index);
  for (const [name, attr] of Object.entries(source.attributes)) {
    if (name !== 'position' && name !== 'normal') fitted.setAttribute(name, attr);
  }
  const pos = fitted.attributes.position;
  const matrix = new T.Matrix4();
  batch.getMatrixAt(0, matrix);
  const inverse = matrix.clone().invert();
  const p = new T.Vector3();
  const rise = matrix.elements[5];
  for (const [first, end] of ranges) {
    for (let i = first; i < end; i++) {
      const y = pos.getY(i);
      if (y >= 0.15) continue;
      p.fromBufferAttribute(pos, i).applyMatrix4(matrix);
      const target = height(p.x, p.z) - 0.068 + y * rise;
      p.y += (target - p.y) * (1 - smooth(0.018, 0.15, y));
      p.applyMatrix4(inverse);
      pos.setXYZ(i, p.x, p.y, p.z);
    }
  }
  fitted.computeVertexNormals();
  fitted.computeBoundingBox();
  fitted.computeBoundingSphere();
  prototypes.set(fitted, source);
  batch.geometry = fitted;
  batch.computeBoundingSphere();
}

// Rows use the same world-space transform as the existing forest batches:
// x,y,z, width, height, yaw, tint, lean. Tree height is measured to its tip.
export function plantBatch(parent, id, rows, variant = 0, maps?, height?) {
  if (!rows.length) return;
  const { geometry, name, rootRanges, ...info } = model(id, variant);
  const tree = Boolean(habitats[id]);
  const finish = tree
    ? treeMaterial(maps)
    : id === 'cap'
      ? caps
      : id === 'stone'
        ? moss
        : id === 'daisy'
          ? daisies
          : groundCover;
  const batch = grove(parent, name, geometry, finish, rows, tree || id === 'cap');
  if (height && rows.length === 1 && ['oak', 'willow', 'cherry', 'birch'].includes(id))
    settleRoots(batch, rootRanges, height);
  batch.userData.plant = info;
  return batch;
}

// Keep unselected instances and their original transforms, including the median grass.
export function selectPlants(parent, items, choose, variant = 0) {
  const bySpecies = new Map();
  const kept = [];
  for (const row of items) {
    const pick = choose(row);
    if (!pick) {
      kept.push(row);
      continue;
    }
    const [id, scale = 1, paint = row[6]] = pick;
    if (!bySpecies.has(id)) bySpecies.set(id, []);
    const [x, y, z, w, h, a, , lean] = row;
    bySpecies.get(id).push([x, y, z, w * scale, h * scale, a, paint, lean]);
  }
  for (const [id, rows] of bySpecies) plantBatch(parent, id, rows, variant);
  return kept;
}

export function vergePlants(height, lane, excluded?) {
  return (parent, shape, items, cast = false, kind?) => {
    let rows = items.map(([x, z, scale, tint = 0xffffff, h = 1]) => [
      x,
      height(x, z) - 0.024,
      z,
      scale,
      scale * h,
      rand(0, TAU),
      col(tint),
    ]);
    // Keep the original rotation draw even for a clump cleared from a landmark.
    if (excluded) rows = rows.filter(([x, , z, scale]) => !excluded(x, z, scale, kind));
    if (kind && rows.length) {
      const occupied = new Set();
      rows = selectPlants(
        parent,
        rows,
        ([x, , z, w, , a, color]) => {
          const s = -z,
            offset = x - lane(z);
          if (Math.abs(offset) < 1.78 || Math.abs(offset) > (kind === 'fern' ? 4.3 : 3.55) || w < 0.43)
            return;
          const forest = s < 62 || (s > 92 && s < 215);
          const key = Math.floor(s / (kind === 'grass' ? 1.24 : 2.25)) * 2 + Number(offset > 0);
          if (occupied.has(key)) return;
          occupied.add(key);
          if (kind === 'fern') return ['fern', 1.14];
          if (kind === 'flower') {
            if (forest && a < 3) return ['bell', 1.04, col(0xfff3d7)];
            return ['daisy', forest ? 1.04 : 0.9, color.clone().lerp(col(0xfff6dc), 0.47)];
          }
          if (!forest && a < 2.6) return ['tail', 0.75, col(0xffdf98)];
          if (forest && a < 2.2) return ['sorrel', 1.48, col(0xfff6bf)];
          return ['sedge', forest ? 1.12 : 0.92, forest ? color : col(0xffce84)];
        },
        Math.floor(-rows[0][2] / 11) % 2,
      );
    }
    const material = kind ? flexible(shape.material) : shape.material;
    const name = { grass: '路边草丛', flower: '路边野花', fern: '路旁蕨丛' }[kind];
    return grove(parent, name || shape.name || '山坡短草', shape.geometry, material, rows, cast);
  };
}
