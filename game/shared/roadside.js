import { flexible } from './plant-contact.js';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { specimen } from '../plant-library/plants.js';
import { grove } from '../segment-03/src/botany.js';
import { viewRange } from '../segment-03/src/visibility.js';
import { col, mat, rand, TAU } from './lib.js';
import { skyUniforms } from './sky.js';
import { outdoorMaterial } from './outdoor.js';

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
const timber = new WeakMap();
function treeMaterial(maps) {
  if (!timber.has(maps)) {
    const m = foliage();
    m.map = maps.bark_brown_02_diff;
    m.onBeforeCompile = (s) => {
      s.vertexShader =
        'attribute float wood; varying float vWood;\n' +
        s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWood = wood;');
      s.fragmentShader =
        'varying float vWood;\n' +
        s.fragmentShader.replace(
          '#include <map_fragment>',
          `
        #ifdef USE_MAP
        if (vWood > .5) {
          vec3 grain = texture2D(map, vMapUv).rgb;
          if (vWood > 1.5) diffuseColor.rgb *= .74 + 1.6 * grain.r;
          else diffuseColor.rgb *= vec3(1.36,1.52,1.58) * grain;
        }
        #endif
      `,
        );
    };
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
  const pieces = source.children.map(({ geometry: g, name }) => {
    if (habitat) {
      const mask = name === 'paper' ? 2 : name === 'bark' || name === 'branches' ? 1 : 0;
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
  const result = { geometry, name: source.name, ...source.userData };
  models.set(key, result);
  return result;
}

// Rows use the same world-space transform as the existing forest batches:
// x,y,z, width, height, yaw, tint, lean. Tree height is measured to its tip.
export function plantBatch(parent, id, rows, variant = 0, maps) {
  if (!rows.length) return;
  const { geometry, name, ...info } = model(id, variant);
  const tree = Boolean(habitats[id]);
  const finish = tree ? treeMaterial(maps) : id === 'cap' ? caps : id === 'stone' ? moss : id === 'daisy' ? daisies : groundCover;
  const batch = grove(parent, name, geometry, finish, rows, tree || id === 'cap');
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

export function vergePlants(height, lane, excluded) {
  return (parent, shape, items, cast = false, kind) => {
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
    return grove(parent, '', shape.geometry, material, rows, cast);
  };
}
