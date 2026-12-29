import { skyUniforms } from './sky.ts';
import { glacierShader } from '../../segment-03/src/glacier.ts';
import { shadeMap, reliefShader } from './relief.ts';
import * as T from 'three';
import { geometry, mesh } from './lib.ts';
import { foothills } from './foothills.ts';
import { shoreHeight, rangeHeight } from './highlands.ts';

// Snow settles on ledges and in gullies. Rock detail is projected across
// the slopes in world coordinates, so it stays put when the camera moves.
function rockMaterial(maps) {
  return new T.ShaderMaterial({
    uniforms: {
      ...skyUniforms,
      shadeMap,
      rock: { value: maps.mossy_rock_diff },
      soil: { value: maps.mud_forest_diff },
    },
    vertexShader: `
      attribute float beach; varying float shore;
      varying vec3 wp, N;
      void main(){
        wp = position;
        N = normal; shore=beach;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:
      reliefShader +
      glacierShader +
      `
      varying float shore; varying vec3 wp, N;
      uniform sampler2D rock, soil;
      void main(){
        vec3 norm = normalize(N);
        vec2 uv = vec2(wp.x+.53*wp.z,wp.y+.28*wp.z-.18*wp.x);
        float gravel = texture2D(rock,uv*.042).r;
        float band = texture2D(rock,wp.xz*.019+wp.yy*.004).g;
        float grain = texture2D(soil,wp.xz*.028).r;
        float stain = clamp(1.8*band+gravel+grain,0.,1.);
        float shelf = norm.y-.73;
        float altitude=wp.y + shelf*18. + 23.*(stain-.53);
        float breakUp=clamp(.5+stain*.55+norm.z*.46+norm.x*.19,0.,1.);
        float ice=smoothstep(71.,86.,altitude+9.*norm.z)
                 *smoothstep(.53,.83,norm.y+.32*(breakUp-.72)+.12*smoothstep(83.,120.,wp.y));
        float stone=smoothstep(32.,52.,altitude-50.*shelf);
        float sun = smoothstep(-.19,.87,mountainLight(norm)+stain*.28-.16);
        float dry = smoothstep(14.,44.,wp.y+stain*20.);
        vec3 turf = mix(vec3(.022,.056,.048),vec3(.25,.181,.083),dry);
        vec3 slate=mix(vec3(.039,.057,.094),vec3(.255,.252,.25),sun);
        vec3 peak=mix(vec3(.25,.39,.61),vec3(1.57,1.63,1.68),sun);
        vec3 ground=mix(turf*(.39+.86*sun),slate,stone)*(.54+.76*stain);
        float valley=smoothstep(1240.,1340.,-wp.z);
        float forest=smoothstep(.56,.83,norm.y)*smoothstep(34.,43.,wp.y)
                     *(1.-smoothstep(51.,73.,wp.y+8.*breakUp));
        vec3 lowland=mix(ground*vec3(.77,.9,1.08)+vec3(.012,.027,.032),
                         vec3(.024,.073,.045)*(.47+.74*stain+.42*sun),forest);
        ground=mix(ground,lowland,valley);
        float summit=smoothstep(84.,103.,altitude+7.*norm.z+6.*breakUp)
                     *smoothstep(.23,.69,norm.y+.24*stain);
        vec3 c=mix(ground,peak*(.85+.22*stain),mix(ice,summit,valley));
        float d=length(vec2(wp.x,max(0.,max(-wp.z-898.,wp.z+105.))));
        if(d<164.) c=mix(relief(wp.xz,wp.y,norm,shore,rock,soil),c,smoothstep(114.,164.,d));
        float cover=iceRegion(wp);
        if (cover>0.) c=mix(c,glacier(wp,norm,rock,soil),cover*smoothstep(2.,9.,shore));
        gl_FragColor=vec4(c,1.);
      }`,
  });
}

function ranges(scene, maps) {
  const material = rockMaterial(maps);
  // Adjacent tiles sample one extra row for matching normals at the shared edge.
  for (let ix = -4; ix < 4; ix++) {
    for (let iz = -9; iz < 3; iz++) {
      const inner = (ix === -1 || ix === 0) && iz >= -7 && iz <= -2;
      const step = inner ? 1 : 3,
        count = 192 / step,
        cols = count + 3;
      const p = [],
        beach = [],
        faces = [];
      for (let j = -1; j <= count + 1; j++) {
        const z = (iz * count + j) * step;
        for (let i = -1; i <= count + 1; i++) {
          const x = (ix * count + i) * step;
          let y = rangeHeight(x, z);
          // Stitch the fine lake tiles to the coarse grid at their perimeter.
          if (inner && Math.abs(x) === 192 && z % 3) {
            const a = Math.floor(z / 3) * 3;
            y = T.MathUtils.lerp(rangeHeight(x, a), rangeHeight(x, a + 3), (z - a) / 3);
          }
          if (inner && (z === -192 || z === -1344) && x % 3) {
            const a = Math.floor(x / 3) * 3;
            y = T.MathUtils.lerp(rangeHeight(a, z), rangeHeight(a + 3, z), (x - a) / 3);
          }
          beach.push(inner ? shoreHeight(x, y, z) : 10);
          const k = p.length / 3;
          p.push(x, y, z);
          if (i < 0 || j < 0) continue;
          faces.push(k - cols - 1, k - 1, k, k - cols - 1, k, k - cols);
        }
      }
      const g = geometry(p, faces);
      // Drop the ghost rows as well as the two outer columns of every row.
      const indices = [];
      for (let i = 1; i <= count; i++) {
        const start = (i * (count + 2) + 1) * 6;
        indices.push(...faces.slice(start, start + count * 6));
      }
      g.setIndex(indices);
      g.setAttribute('beach', new T.Float32BufferAttribute(beach, 1));
      const part = mesh(scene, g, material, 0, 0, 0, false);
      part.name = 'Alpine divide';
    }
  }
}

export function alpineScenery(scene, maps) {
  ranges(scene, maps);
  foothills(scene, maps);
}
