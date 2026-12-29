import * as T from 'three';
import { oldOak, silhouette } from '../../model-library/models/valley-oak.js';
import { col, mat, rand, TAU, vec, pick } from '../../shared/lib.js';
import { outdoorMaterial, weatherNoise } from '../../shared/outdoor.js';
import { Tree, mapleLeaves, treeMaterial } from '../../segment-03/src/foliage.js';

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
  const applyBark = (shader, growth) => {
    shader.vertexShader =
      'attribute float fibre; attribute float rootGrowth; varying float vFibre; varying float vGrowth;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n vFibre=fibre;vGrowth=rootGrowth;',
      );
    shader.uniforms.barkGrowth = { value: growth };
    shader.fragmentShader =
      'varying float vFibre; varying float vGrowth; uniform sampler2D barkGrowth;\n' +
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
        // Damp root shoulders support continuous mats. Preserve the bark in
        // the incised grain, with fine pale tips above a dark green bed.
        float matting=0.;
        float tips=0.;
        if(vGrowth>.001){
          vec2 bed=bp.xy+vec2(.47,-.68)*bp.z;
          float lobes=patchNoise(bed*2.2)+.55*patchNoise(warpUV*5.1);
          float clumps=patchNoise(bed*15.3+lobes);
          tips=patchNoise(bed*97.+.71*clumps);
          float humidity= vGrowth*.5+.21*lobes+.15*clumps+.08*tips+.41*vOutside.w;
          matting=smoothstep(.71,.92,humidity+.13*cleft)*smoothstep(.02,.36,vGrowth);
          float glints=.14+.36*clumps+.39*tips+.47*bryophyte;
          vec3 felt=mix(vec3(.007,.019,.002),vec3(.075,.139,.012),smoothstep(.37,1.19,glints));
          felt+=vec3(.061,.071,.006)*smoothstep(1.02,1.21,glints);
          lichen=mix(lichen,felt,matting);
          moss=max(moss,matting*1.14);
        }
        diffuseColor.rgb=mix(diffuseColor.rgb,lichen,moss*.84);
      `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
        vec3 topNormal=normal;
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
        vec3 feltNormal=normalize(topNormal+vec3(tips-.5,bryophyte-.5,tips-bryophyte)*.62);
        normal=normalize(mix(normal,feltNormal,matting*.87));
      `,
        );
  };
  bark.customProgramCacheKey = () => 'valley-oak';
  bark.onBeforeCompile = (shader) => applyBark(shader, maps.mossy_rock_diff);
  // The isolated viewer has no landscape or weather uniforms. Use local
  // coordinates to keep the same grain and lichen at any preview scale.
  bark.userData.previewSurface = (copy, texture) => {
    const moss = texture(maps.mossy_rock_diff);
    copy.customProgramCacheKey = () => 'valley-oak-study';
    copy.onBeforeCompile = (shader) => {
      applyBark(shader, moss);
      const vary = 'varying vec4 vOutside;\n';
      shader.vertexShader =
        vary +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvOutside=vec4(position,max(normal.y,0.));',
        );
      shader.fragmentShader = vary + weatherNoise + shader.fragmentShader;
    };
  };
  outdoorMaterial(bark);
  const leaves = treeMaterial(maps);
  return { bark, leaves, bough: leafyBough(), oaks: [oldOak(0), oldOak(1), oldOak(2)] };
}
