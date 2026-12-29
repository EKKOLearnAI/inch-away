import { ridgeFace } from '../../shared/landforms.ts';
import {
  driftUniforms,
  driftShader,
  driftVertex,
  driftNormal,
  driftColor,
} from '../../segment-03/src/snowpack.ts';
import { freshRoad } from '../../shared/accumulation.ts';
import { skyUniforms } from '../../shared/sky.ts';
import { glacierShader } from '../../segment-03/src/glacier.ts';
import { readDisplacement } from '../../shared/lib.ts';
import { apronGap, rise, station, summitStart } from './pass.ts';
import { pathGap, stationMeadow } from './summit.ts';
import { extended } from '../../segment-04/src/path.ts';
import { floor as forestValley } from '../../segment-04/src/valley.ts';
import { passFloor } from '../../segment-03/src/terrain.ts';
import { section, narrowing, snowStart, snowEnd, exitZ as endZ } from '../../segment-03/src/route.ts';
import { mountainHeight, valley, shoreHeight } from './highlands.ts';
import { reliefShader, shadeMap } from './relief.ts';
import * as T from 'three';
import {
  lane,
  entryZ,
  postOfficeSite,
  laneSlope,
  forestAmount,
  meadowAmount,
  ridgeAmount,
  openness,
  overlookS,
  roadPools,
  windTurbines,
} from './route.ts';
export { lane } from './route.ts';
import { TAU, vec, mat, col, geometry, mesh, smooth, rand, clamp, setSeed } from './lib.ts';
import { SimplexNoise } from 'three/addons/math/SimplexNoise.js';

setSeed(1377); // Same terrain noise even if the forest module was imported first.
const noise = new SimplexNoise({ random: rand });
export const n = (x, z) => noise.noise(x, z);
export const rut = (x, z) => Math.abs(Math.abs(x - lane(z)) - 0.704);
export const bank = (x, z) => smooth(1.42, 2.52, Math.abs(x - lane(z)) + 0.24 * n(x * 0.81, z * 0.81));

// Precompute wind turbine coordinates so terrain can sculpt solid mounting knolls beneath them.
const turbineKnolls = windTurbines.map(([s, offset, , , , , onRidgeKnoll]) => ({
  x: lane(-s) + offset,
  z: -s,
  s,
  offset,
  onRidgeKnoll,
}));

// Match Episode 1's exact hill height at s = 100..126, then climb through treeline,
// roll across the alpine meadow, and rise onto the high wind-turbine mountain ridge.
export function hill(z) {
  const s = -z;
  const ep1 = 1.58 + 0.6 * Math.sin((s - 13) * 0.194);
  if (s <= 126) return ep1;
  // Base elevation climb: treeline (126..230), alpine meadow (230..430), high ridge (430..850), then the pass
  const climbForest = 11.4 * smooth(126, 232, s);
  const climbMeadow = 12.2 * smooth(228, 434, s);
  const climbRidge = 19.6 * smooth(422, 836, s);

  // Natural alpine hills and ridge crests/saddles, flattened gently at fords and the summit weather station.
  const swell =
    1.15 * Math.sin((s - 220) * 0.052) * smooth(210, 260, s) * (1 - smooth(815, 855, s)) +
    2.15 * Math.sin((s - 430) * 0.036 + 0.4) * smooth(415, 480, s) * (1 - smooth(810, 852, s)) +
    0.72 * Math.sin((s - 140) * 0.115) * smooth(132, 170, s) * (1 - smooth(825, 860, s));
  // Gentle swales at the two meadow snowmelt crossings so water sits naturally in low spots.
  const fordDip = -0.55 * Math.exp(-(((s - 282) / 14) ** 2)) - 0.6 * Math.exp(-(((s - 368) / 15) ** 2));
  const target = 2.04 + climbForest + climbMeadow + climbRidge + swell + fordDip;
  const blend = smooth(126, 146, s);
  return T.MathUtils.lerp(T.MathUtils.lerp(ep1, target, blend), rise(s), smooth(800, summitStart, s));
}

function basinDistanceSq(x, z) {
  const u = x - lane(z);
  if (Math.abs(u) > 2.2) return 2;
  let d = 2;
  for (const [at, offset, w, h] of roadPools) {
    if (Math.abs(z - at) < h * 1.45) d = Math.min(d, ((u - offset) / w) ** 2 + ((z - at) / h) ** 2);
  }
  return d;
}

function basin(x, z, d = basinDistanceSq(x, z)) {
  if (d === 2) return 0;
  return smooth(1.25, 0.46, d + 0.12 * n(x * 2.2, z * 2.5) + 0.045 * n(x * 5.8, z * 5.8));
}

export function poolLevel(z) {
  if (z > station.z) return hill(z) - 0.03;
  const p = section(-z);
  // Water runs along the downhill rut and collects in its deeper pockets.
  return p.y + (0.64 * p.grade * p.slope) / (p.width * p.width) - 0.015;
}
// The merged edition retains the fine forest mesh through the post office.
export const blockLen = 20;
export function terrainRows(base, approach) {
  if (extended && base <= -1368) return 200;
  if (base < -915 && base > -1242) return 200;
  return approach && base > -128 && base <= 32 ? 440 : base > -135 ? 110 : 88;
}

export function waterHeight(x, z, bed = height(x, z)) {
  const coverage = smooth(0, 0.54, basin(x, z));
  if (!coverage) return bed;
  const level = poolLevel(z);
  return bed + Math.max(0, level - bed) * coverage;
}
let textureHeight: (x: number, z: number) => number = () => 0;

export function height(x, z) {
  return terrain(x, z);
}

// The gravel, tyre contacts and parking area all use the same surface.
function level(base, gap, y) {
  const blend = 1 - smooth(0.43, 5.4, gap);
  return T.MathUtils.lerp(base, y, blend);
}

function northSlope(x, z) {
  const p = section(-z);
  const margin = Math.abs(x - p.x);
  // Inside the cut the road has full weight. Skip the distant massif for
  // tyre, camera and snow-track samples on this part of the road.
  if (-z <= -endZ && margin <= (z < -1240 ? 3.48 : 5.6) * p.width) return passFloor(x, z, p.y, n);
  const outside = smooth(49, 65, margin);
  const floor = mountainHeight(x, z) - outside * 12 - 14 * smooth(1378, 1406, -z);
  return passFloor(x, z, floor, n);
}

// Make a small level bench under the entire octagonal footing. Leave room
// for the coarser valley triangles before blending back to the natural slope.
const turbineBeds = [];
const bedReach = 7;
export function terrain(x, z) {
  const h = hillside(x, z);
  const bed = turbineBeds[Math.floor(-z)];
  if (!bed || Math.abs(x - bed.x) >= bedReach) return h;
  const d = Math.hypot(x - bed.x, z - bed.z);
  if (d >= bedReach) return h;
  return T.MathUtils.lerp(h, bed.y + 0.05 * n(x, z), smooth(bedReach, 3.2, d));
}

function hillside(x, z) {
  const s = -z;
  if (z <= station.z) {
    if (extended && s > 1363) {
      const d = Math.abs(x - lane(z));
      const east = x >= lane(z) ? 1 : smooth(1386, 1425, s);
      const blend = smooth(1363, 1384, s) * (1 - smooth(3 + 18 * east, 8 + 41 * east, d));
      if (blend === 1) return forestValley(x, z, n, basin);
      if (blend > 0) return T.MathUtils.lerp(northSlope(x, z), forestValley(x, z, n, basin), blend);
    }
    let h = northSlope(x, z);
    if (s > 1229 && s < 1243) {
      const u = x - lane(z);
      const channel = smooth(0.61, 0.16, Math.abs(u - 0.63 + 0.094 * n(x, z)));
      h -= basin(x, z) * channel * (0.047 + 0.017 * n(x * 2, z * 2));
    }
    return s < 910 ? stationMeadow(x, z, x - lane(z), h, n) : h;
  }
  const u = x - lane(z);
  const ad = Math.abs(u);
  const ed = bank(x, z);
  const far = smooth(1.5, 6, ad);
  const t = rut(x, z);
  const r = 1 - smooth(0.065, 0.288, t + 0.046 * n(x * 5, z * 3));

  const f = forestAmount(s);
  const m = meadowAmount(s);
  const rg = ridgeAmount(s);
  const baseY = hill(z);

  // Micro detail along road + tyre ruts (softer ruts on gravel/alpine road than deep forest mud).
  const rutDepth = 0.082 * f + 0.048 * (1 - f);
  const crown = 0.035 * (1 - smooth(0.2, 0.45, t));
  let h =
    baseY +
    0.046 * n(0.7 * x, 0.7 * z) +
    0.028 * n(x * 1.84, z * 1.84) +
    0.01 * n(x * 5, z * 5) +
    0.062 * textureHeight(x / 4.75, -z / 4.75) -
    r * rutDepth +
    crown;

  // Forest cross-section (matches Episode 1's raised woodland shoulders).
  if (f > 0.001) {
    const forestBank =
      ed * (0.19 + 0.136 * n(x * 1.1, z * 1.1)) +
      far * (1.12 + 0.63 * n(x * 0.39, z * 0.39) + 0.4 * n(x * 0.14, z * 0.17));
    h += f * forestBank;
  }

  // Alpine meadow cross-section: gentle rolling hillside rising softly on one flank, opening on the other.
  if (m > 0.001) {
    const sideSlope = Math.sin(s * 0.024 + 0.6);
    const riseSide = sideSlope * u * 0.145 * smooth(2.1, 14, ad);
    const rolling =
      smooth(2.1, 18, ad) * (2.6 * n(x * 0.065, z * 0.065) + 1.1 * n(x * 0.15, z * 0.15)) -
      smooth(16, 65, ad) * 5.2;
    h += m * (riseSide + rolling + ed * 0.11);
  }

  // Dramatic mountain ridge cross-section: both sides plunge into deep alpine valleys!
  if (rg > 0.001) {
    const overlook = Math.exp(-(((s - overlookS) / 14) ** 2));
    const shelf = 2.25 + 2.4 * overlook;
    // Vary the width of the spine. Rock ribs cut across its contours.
    const flank = smooth(shelf + 0.8, 13, ad);
    const fault = n(x * 0.051 + z * 0.017, z * 0.049);
    const width = ad + flank * (3.6 * fault + 1.7 * n(0.081 * x, 0.113 * z));
    const dropNear = smooth(shelf, shelf + 15, width) * 8.6;
    const dropDeep = smooth(shelf + 9, shelf + 64, width) * 35.5;
    // Secondary alpine buttresses and rocky ribs down the valleys.
    const ribs =
      smooth(shelf + 3, shelf + 26, ad) * (3.4 * n(x * 0.055, z * 0.055) + 1.65 * n(x * 0.13, z * 0.13));
    // Local sculpted knolls for ridge wind turbines so every tower foundation sits naturally on high turf.
    let knollLift = 0;
    for (const k of turbineKnolls) {
      if (Math.abs(z - k.z) > 22) continue;
      const dist = Math.hypot(x - k.x, z - k.z);
      if (dist < 18) {
        const w = smooth(18, 3.2, dist);
        const liftTarget = k.onRidgeKnoll ? dropNear * 0.72 + dropDeep * 0.58 + 1.1 : dropDeep * 0.45 + 3.2;
        knollLift = Math.max(knollLift, w * liftTarget);
      }
    }
    h += rg * ridgeFace(x, z, u, n, knollLift);
    const ledges =
      flank * (1.6 * (0.43 - Math.abs(n(x * 0.124 + z * 0.044, z * 0.157))) + 0.36 * n(x * 0.29, z * 0.27));
    h += rg * (-dropNear - dropDeep + ribs + knollLift + ledges);
  }

  if (ad > 13 && s > 184) {
    const blend = smooth(13, 37, ad) * smooth(184, 228, s);
    const low = valley(x, z) - 10 * smooth(50, 64, Math.abs(x));
    h = T.MathUtils.lerp(h, low, blend);
  }

  // Shallow water depressions for forest puddle & snowmelt alpine fords.
  const d = basinDistanceSq(x, z);
  const amount = basin(x, z, d);
  if (amount > 0.001) {
    const hollow = smooth(1.14, 0.28, d);
    const floor = baseY - 0.065 + 0.015 * n(x * 3, z * 3) - 0.014 * r;
    h = h * (1 - amount) + amount * floor - hollow * (0.048 + 0.014 * smooth(0.33, 0.065, t));
  }

  // Level pad for Episode 1's post office at the start (exact match!).
  if (s < 134) {
    h = T.MathUtils.lerp(
      h,
      postOfficeSite.y + 0.042 * n(x * 0.44, z * 0.32),
      smooth(5.9, 3.65, Math.hypot(x - postOfficeSite.x, z - postOfficeSite.z)),
    );
  }

  if (s > summitStart - 3) {
    const offset = ad / Math.hypot(1, laneSlope(z));
    const narrow = narrowing(s);
    const road = level(h, offset - 3.35 + 2.12 * narrow, rise(s));
    h = T.MathUtils.lerp(h, road, smooth(summitStart - 3, summitStart, s));
    const gravel = 0.023 * n(x * 0.96, z * 0.91) - (0.028 + 0.036 * narrow) * r;
    h += gravel * (1 - smooth(1.3, 3.2, offset)) * smooth(summitStart - 3, summitStart + 2, s);
    h +=
      narrow *
      (0.24 + 0.32 * n(x * 0.14, z * 0.126) + 0.13 * n(x * 0.38, z * 0.26)) *
      smooth(1.06, 2.6, offset) *
      (1 - smooth(3.1, 6, offset));
    if (s > 850) h = T.MathUtils.lerp(h, northSlope(x, z), smooth(850, -station.z, s));
    if (s > 820) h = stationMeadow(x, z, u, h, n);
  }

  return h;
}

type Register = ReturnType<typeof import('../../journey/terrain.ts').terrainWindow>['register'];
interface Approach {
  lane(z: number): number;
  terrain(x: number, z: number): number;
  blend(z: number): number;
  forestFinish: typeof import('../../segment-01/src/ground.ts').forestFinish;
  displacement(x: number, z: number): number;
  mountainEnd?: number;
  itinerary: typeof import('../../journey/segments.ts').itinerary;
  register: Register;
}

export function ground(
  scene: T.Object3D, maps: Record<string, T.Texture>, approach: Approach | null,
  register: Register | undefined = approach?.register,
) {
  textureHeight = approach?.displacement ?? readDisplacement(maps);
  // Sample once after loading the displacement map. No two sites share a row.
  for (const { x, z, s } of turbineKnolls) {
    const bed = { x, z, y: hillside(x, z) - 0.05 * n(x, z) };
    for (let i = s - bedReach; i <= s + bedReach; i++) turbineBeds[i] = bed;
  }
  const park = new T.Vector4(),
    wheelOffset = new T.Vector2();
  const material = mat(0xffffff, 1, 0, {
    map: maps.brown_mud_02_diff,
    normalMap: maps.brown_mud_02_nor_gl,
    normalScale: new T.Vector2(1.18, 1.18),
    vertexColors: true,
  });
  material.onBeforeCompile = (s) => {
    s.uniforms.shadeMap = shadeMap;
    Object.assign(s.uniforms, skyUniforms, driftUniforms);
    s.uniforms.litter = { value: maps.mud_forest_diff };
    s.uniforms.rockTex = { value: maps.mossy_rock_diff };
    s.uniforms.park = { value: park };
    s.uniforms.wheelOffset = { value: wheelOffset };
    s.vertexShader =
      driftShader +
      'uniform vec4 park; attribute vec3 coarsePosition; attribute vec3 coarseNormal;\n' +
      'attribute vec2 across; varying float vAcross, vSlope; attribute vec4 terrain; attribute vec2 flank; varying vec4 vTerrain; varying vec2 vFlank; varying vec3 hillsideNormal; varying float slopeY;\n' +
      s.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          `
          #include <beginnormal_vertex>
          float coarse=smoothstep(32.,60.,abs(park.y-coarsePosition.z));
          objectNormal=mix(normal,coarseNormal,coarse);
          `,
        )
        .replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>
          transformed=mix(position,coarsePosition,coarse);
          vMapUv=transformed.xz*vec2(1.,-1.)/4.75;
          vNormalMapUv=vMapUv;
          vAcross=across.x; vSlope=across.y; vTerrain=terrain; vFlank=flank;
          hillsideNormal=objectNormal; slopeY=transformed.y;
          ` + driftVertex,
        );
    s.fragmentShader =
      driftShader +
      'uniform vec4 packDepth;\n' +
      reliefShader +
      glacierShader +
      'varying float vAcross, vSlope; varying vec2 vFlank; varying vec3 hillsideNormal; varying float slopeY; varying vec4 vTerrain; uniform sampler2D litter; uniform sampler2D rockTex; uniform vec4 park; uniform vec2 wheelOffset;\n' +
      s.fragmentShader
        .replace(
          '#include <normal_fragment_maps>',
          T.ShaderChunk.normal_fragment_maps.replace(
            'mapN.xy *= normalScale;',
            'mapN.xy *= normalScale * (1. - .66 * smoothstep(922.,966.,vMapUv.y*4.75) * (1. - smoothstep(1210.,1250.,vMapUv.y*4.75)));',
          ) + driftNormal,
        )
        .replace(
          '#include <opaque_fragment>',
          `if(vFlank.x>.001) {
            vec3 rockFace=relief(vMapUv*vec2(4.75,-4.75),slopeY,normalize(hillsideNormal),vFlank.y,rockTex,litter);
            vec3 wp=vec3(vMapUv.x*4.75,slopeY,-vMapUv.y*4.75);
            float snowRegion=iceRegion(wp);
            if(snowRegion>0.) rockFace=mix(rockFace,glacier(wp,normalize(hillsideNormal),rockTex,litter),snowRegion*smoothstep(2.,9.,vFlank.y));
            outgoingLight=mix(outgoingLight,rockFace,vFlank.x);
          }
          #include <opaque_fragment>`,
        )
        .replace(
          '#include <map_fragment>',
          `
    vec3 mud = texture2D(map, vMapUv).rgb;
    vec3 leaves = texture2D(litter, vMapUv * .84).rgb;
    vec3 rock = texture2D(rockTex, vMapUv * .55).rgb;
    // vTerrain: x = wet mud sheen, y = grass/litter blend, z = alpine openness (0=forest, 1=meadow/ridge), w = steep alpine rock
    vec3 forestRoad = mud * vec3(1.57, 1.21, .96);
    vec3 alpineRoad = mix(mud * vec3(1.62, 1.40, 1.12), rock * vec3(1.18, 1.12, 1.02), .36);
    vec3 roadCol = mix(forestRoad, alpineRoad, vTerrain.z);
    vec3 forestFloor = leaves * vec3(1.3, 1.6, 1.1);
    // Mix dry mat, ochre seed heads and weathered earth without square noise cells.
    float weave = texture2D(litter, vMapUv * 2.6).g;
    float patches = smoothstep(.07,.25, texture2D(rockTex, vMapUv * .17).g+.35*weave);
    vec3 thatch = mix(leaves, mud, .45) + weave * vec3(.42,.27,.12);
    vec3 alpineTurf = thatch * mix(vec3(1.07,1.15,.72),vec3(1.79,1.39,.77),patches);
    vec3 floorCol = mix(forestFloor, alpineTurf, vTerrain.z);
    vec3 baseCol = mix(roadCol, floorCol, vTerrain.y);
    vec3 cliffCol = rock * vec3(.89, .81, .74);
    baseCol = mix(baseCol, cliffCol, vTerrain.w);
    if(vMapUv.y*4.75>842.){
      float s=vMapUv.y*4.75;
      float road=abs(vAcross);
      float narrow=1.-smoothstep(1318.,1340.,s);
      float edge=smoothstep(1.34-.37*narrow,2.33-.65*narrow,road+weave*.87);
      float scree=smoothstep(893.,964.,s)*(1.-smoothstep(1190.,1258.,s));
      float track=1.-smoothstep(.07,.29,abs(road-.704)+.33*(weave-.13));
      vec3 path=mix(mud*vec3(2.1,1.72,1.42),rock*vec3(1.24,1.14,1.06),.48);
      path*=1.-.33*track;
      vec3 bank=mix(alpineTurf,rock*vec3(.94,.88,.83),scree);
      vec3 stone=mix(path,bank,edge);
      // Keep the dry grass, gravel and warm ridge light from the approach
      // until the soil gives way to scree. The spur only changes wear.
      baseCol=mix(baseCol,stone,smoothstep(872.,899.,s));
      baseCol *= mix(vec3(1.),vec3(1.27,1.10,.89),smoothstep(842.,865.,s)*(1.-scree));
      baseCol *= 1.-.54*track*(1.-smoothstep(1.5,2.4,road))*smoothstep(842.,868.,s);
      float drift=texture2D(rockTex,vMapUv*.294).g;
      // Wind scours the ruts first. The cold hollow on the far side of the
      // pass holds snow until the trees start to change colour.
      float season = smoothstep(918.,${snowStart.toFixed(1)},s)*(1.-smoothstep(${snowEnd.toFixed(1)},1250.,s));
      vec3 bankNormal=normalize(hillsideNormal);
      float wind = clamp((drift-.13)*1.21+(weave-.15)*.95+.08*bankNormal.x,-.20,.25);
      float powder=layer(vAcross,s);
      float passIce=season+wind-(.14*(1.-edge)+.12*track)*(1.-powder);
      float snow=smoothstep(.34,.67,passIce)*smoothstep(.34,.79,bankNormal.y+.38*(rock.g-.14)+.21*wind);
      float lightSnow=smoothstep(-.14,.21,wind+.23*bankNormal.x);
      vec3 crystals=mix(vec3(.48,.59,.78),vec3(.75,.85,.96),lightSnow)*(.96+.18*weave+.22*rock.r);
      // Slate shows through the snow on steep pitches. Keep its grain upright.
      vec2 split=vec2(vMapUv.y*2.7+vMapUv.x*.39,slopeY*.67+vMapUv.x-.74*vMapUv.y);
      float strata=texture2D(rockTex,split*vec2(.39,.79)).r;
      strata=.65*strata+.35*texture2D(rockTex,split.yx*.43+vMapUv*.46).g;
      float face=smoothstep(.10,.34,strata+.41*rock.r+.29*weave);
      vec3 slate=mix(vec3(.05,.072,.12),vec3(.34,.327,.313),face);
      float warm = smoothstep(1207.,1284.,s);
      baseCol=mix(baseCol,mix(alpineTurf*vec3(1.,1.02,.84),mud*vec3(1.84,1.49,1.08),1.-edge),warm);
      baseCol=mix(baseCol,slate,edge*smoothstep(.11,.7,season)*(1.-smoothstep(.58,.91,bankNormal.y)));
      baseCol=mix(baseCol,crystals*(1.-track*.36*(1.-powder)),max(snow,powder));
      baseCol *= 1.-.08*narrow*(1.-edge)*snow;
      diffuseColor.rgb=mix(diffuseColor.rgb, vec3(.90+.17*weave),snow);
      float woods=smoothstep(1363.,1406.,s);
      vec3 loam=mix(mud*vec3(1.73,1.34,1.05),rock*.88,.21)*(1.-.33*track);
      vec3 moss=mix(leaves,rock,.35)*mix(vec3(.54,.78,.32),vec3(.86,1.22,.37),patches);
      baseCol=mix(baseCol,mix(loam,moss,smoothstep(1.36,2.27,road+.41*(weave-.16)+.23*patches)),woods);
    }
    diffuseColor.rgb *= baseCol;
    diffuseColor.rgb *= 1. - .38 * vTerrain.x;
    ${freshRoad}
    ${driftColor}
    vec2 local = (vMapUv * vec2(4.75, -4.75) - park.xy);
    local = abs(mat2(park.z, park.w, -park.w, park.z) * local);
    float contact = length((local - wheelOffset) * vec2(1.22, 1.));
    float shade = 1. - smoothstep(.28, 1., length(local * vec2(1.09, .566)));
    diffuseColor.rgb *= 1. - .83 * max(shade, 1. - smoothstep(.04, .33, contact));
   `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
    float roughnessFactor = mix(.89-.38*damp*(1.-fresh), .26, vTerrain.x);
   `,
        );
  };

  // Adaptive cross-track grid: dense along wheel ruts & shoulders, expanding out to ±66u for alpine valleys.
  const dx = [];
  const halfCols = 89;
  for (let i = -halfCols; i <= halfCols; i++) {
    const k = Math.abs(i);
    let dist;
    if (k <= 24)
      dist = k * 0.1; // ±2.4u dense road & ruts
    else if (k <= 42)
      dist = 2.4 + (k - 24) * 0.34; // ±8.5u shoulders & verges
    else if (k <= 72) dist = 8.52 + (k - 42) * 0.87;
    else dist = 34.62 + (k - 72) * 1.88;
    dx.push(Math.sign(i) * dist);
  }
  const snowGrid = dx.flatMap((v, i) => (i > 0 && v > -2.4 && v <= 2.4 ? [(v + dx[i - 1]) * 0.5, v] : [v]));

  const startBase = approach ? 52 : entryZ + 12;
  const endBase = (approach?.mountainEnd ?? approach?.itinerary?.last.exitZ ?? endZ) - 60;
  const distantRows = 10;
  function* blockGeometry(base: number, rows: number, parent?: T.BufferGeometry): Generator<void, T.BufferGeometry> {
    const pass = base < -summitStart;
    const grid = pass && terrainRows(base, approach) === 200 ? snowGrid : dx;
    const cols = grid.length;
    const zMin = base - blockLen;
    // A distant tile and its detailed replacement share their columns.
    // Collapse new rows onto the nearest original row until the car is close
    // enough to separate them. The reverse trip folds them back before eviction.
    const morph = pass && !!parent;
    const coarsePosition = morph && new Float32Array((rows + 3) * cols * 3);
    const coarseNormal = morph && new Float32Array(coarsePosition.length);
    const pts = [],
      inds = [],
      uv = [],
      colors = [],
      flank = [],
      across = [],
      extra = [];
    // A single grid spans the join. Keep the forest's fine tyre sampling
    // and ease back to the alpine grid before the next block.
    const forestBlock = approach && base > -128;
    for (let j = -1; j <= rows + 1; j++) {
      if (j > 0 && j % 6 === 0) yield;
      if (morph) {
        const stride = 3 * cols;
        const source = (1 + Math.round((j * distantRows) / rows)) * stride;
        const target = (1 + j) * stride;
        const { position, normal } = parent.attributes;
        coarsePosition.set(position.array.subarray(source, source + stride), target);
        coarseNormal.set(normal.array.subarray(source, source + stride), target);
      }
      const z = zMin + (j * blockLen) / rows;
      const s = -z;
      const center = forestBlock ? approach.lane(z) : lane(z);
      const road = z < station.z ? section(s) : null;
      const width = road?.width ?? 1;
      const underTrees = forestBlock ? 1 - approach.blend(z) : 0;
      const open = openness(s);
      const rg = ridgeAmount(s);
      for (let i = 0; i < cols; i++) {
        let offset = grid[i] * (width + (1 - width) * smooth(4, 22, Math.abs(grid[i])));
        if (underTrees) {
          const k = i - halfCols;
          const edge = Math.max(0, Math.abs(k) - 60);
          const dense = 0.04 * k + Math.sign(k) * (0.012 * edge ** 2 + 0.0021 * edge ** 3);
          offset = T.MathUtils.lerp(offset, dense, underTrees);
        }
        const x = center + offset;
        const ad = Math.abs(grid[i]);
        const t = underTrees ? Math.abs(Math.abs(offset) - 0.704) : rut(x, z);
        const ed = underTrees
          ? smooth(1.42, 2.52, Math.abs(offset) + (0.24 + 0.03 * underTrees) * n(x * 0.81, z * 0.81))
          : bank(x, z);
        const y = forestBlock ? approach.terrain(x, z) : terrain(x, z);
        const k = (j + 1) * cols + i;
        if (i && j >= 0) inds.push(k - cols - 1, k - 1, k, k - cols - 1, k, k - cols);
        pts.push(x, y, z);
        across.push(offset / width, road?.slope ?? 0);
        uv.push(x / 4.75, -z / 4.75);
        const forest = underTrees ? approach.forestFinish(x, z, t, ed) : null;
        if (underTrees === 1) {
          colors.push(forest.tint, forest.tint * (1 + 0.22 * ed), forest.tint);
          extra.push(forest.wet, forest.litter, 0, 0);
          flank.push(0, 10);
          continue;
        }
        const f = forestAmount(s);
        // Wet sheen in forest ruts and near alpine snowmelt fords.
        const poolWet = basin(x, z);
        let wet = clamp(
          (1.1 - smooth(0.05, 0.33, t) - 0.27 * n(4 * x, z) - 0.17 * n(16 * x, 14 * z)) *
            (1 - ed) *
            (0.95 * f + 0.14 * (1 - f)) +
            poolWet * 0.92,
        );
        // Grass median grows softly between the two gravel tracks on the alpine road!
        const medianGrass = (1 - smooth(0.18, 0.56, ad)) * open * (0.45 + 0.25 * n(x * 1.4, z * 1.4));
        let grassMix = clamp(
          Math.max(medianGrass, (0.13 + ed + 0.17 * n(x * 0.7, z * 0.7)) * (1 - 0.22 * (1 - open))),
        );
        // Exposed alpine granite/slate on steep outer ridge drop-offs.
        const steepRock =
          rg *
          smooth(7.5, 24, ad) *
          clamp(0.32 + 0.58 * n(x * 0.12, z * 0.12) + 0.28 * n(x * 0.34, z * 0.34));
        // Natural organic tonal patches across alpine turf: warm sunlit ochre-olive & cool mossy hollows.
        const macroPatch = n(0.055 * x + 1.4, 0.055 * z - 0.8);
        const variation = 0.92 + 0.22 * n(0.26 * x, 0.26 * z) + 0.1 * n(1.3 * x, 1.3 * z) + 0.14 * macroPatch;
        const forestShade = 1 - 0.48 * ed * f;
        const valleyTint = 1 - 0.34 * smooth(12, 68, ad) * rg;
        let tint = variation * forestShade * valleyTint;
        if (forest) {
          tint = T.MathUtils.lerp(tint, forest.tint, underTrees);
          grassMix = T.MathUtils.lerp(grassMix, forest.litter, underTrees);
          wet = T.MathUtils.lerp(wet, forest.wet, underTrees);
        }
        const dryGold = smooth(-0.15, 0.65, macroPatch) * open * ed;
        colors.push(
          tint * (1 + 0.34 * dryGold + 0.05 * open * (1 - ed)),
          tint * (1 + 0.06 * ed * open + 0.22 * ed * f - 0.012 * dryGold),
          tint * (1 - 0.14 * ed * open - 0.08 * dryGold),
        );
        // Continue both wheel tracks up to the pass. An irregular worn arc
        // branches from the main track and widens into the grass by the steps.
        let clearing = 0;
        if (s > summitStart && s < 1396) {
          const distance = Math.abs(offset) / width;
          const shoulder = smooth(
            1.35 - 0.35 * narrowing(s),
            2.35 - 0.78 * narrowing(s),
            distance + 0.28 * n(0.67 * x, 0.67 * z),
          );
          const median = 1 - smooth(0.16, 0.68, distance);
          const trail = 0.1 + 0.86 * shoulder + median * (0.38 + 0.25 * n(x, z));
          const fork = pathGap(x, z) + 0.33 * n(x * 0.41, z * 0.41);
          const pullOff = smooth(1.19, 0.31, fork) * smooth(1.1, 2.3, x) * smooth(10, 8, x);
          const meadow = smooth(2.2, -0.6, apronGap(x, z) + 0.37 * n(x, z));
          clearing = Math.max(meadow, (1 - shoulder) * (1 - smooth(1377, 1393, s)));
          const dirt = Math.max(pullOff, 0.32 * meadow);
          const texture = T.MathUtils.lerp(trail, 0.16 + 0.2 * n(x * 0.58, z * 0.58), dirt);
          grassMix = T.MathUtils.lerp(grassMix, clamp(texture), smooth(summitStart, summitStart + 4, s));
          grassMix += (1 - grassMix) * smooth(1377, 1393, s);
        } else if (s >= 1396) grassMix = 1;
        extra.push(wet, grassMix, open, steepRock * (1 - clearing));
        flank.push(
          open *
            (1 - clearing) *
            smooth(4.5, 10, ad) *
            (1 - smooth(1290, 1335, s) * (1 - smooth(19, 36, ad))),
          ad > 5 ? shoreHeight(x, y, z) : 10,
        );
      }
    }
    const g = geometry(pts, inds, colors, uv);
    g.setDrawRange(6 * (cols - 1), rows * 6 * (cols - 1));
    g.setAttribute('across', new T.Float32BufferAttribute(across, 2));
    g.setAttribute('flank', new T.Float32BufferAttribute(flank, 2));
    g.setAttribute('terrain', new T.Float32BufferAttribute(extra, 4));
    g.setAttribute(
      'coarsePosition',
      morph ? new T.BufferAttribute(coarsePosition, 3) : g.attributes.position,
    );
    g.setAttribute('coarseNormal', morph ? new T.BufferAttribute(coarseNormal, 3) : g.attributes.normal);
    g.computeBoundingSphere();
    return g;
  }

  for (let base = startBase; base > endBase; base -= blockLen) {
    const rows = terrainRows(base, approach);
    // A sparse distant mesh keeps the road silhouette in the mountain views.
    // The two resolutions share all edge vertices, including the shoulders.
    const generator = blockGeometry(base, register ? distantRows : rows);
    let part = generator.next();
    while (!part.done) part = generator.next();
    const distant = part.value;
    const tile = mesh(scene, distant, material, 0, 0, 0, false);
    tile.name = 'Alpine floor';
    tile.userData.centerZ = base - blockLen / 2;
    if (register) {
      const build = () => blockGeometry(base, rows, distant);
      tile.userData.buildDetail = build;
      register(tile, base - blockLen / 2, build);
    }
  }
  return (x, z, a, offset) => {
    park.set(x, z, Math.cos(a), Math.sin(a));
    wheelOffset.copy(offset);
  };
}
